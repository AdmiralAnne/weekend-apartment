// Unified Web Audio ambience synthesizer (no external assets, no ScriptProcessorNode, no AudioWorklet)
// Shared AudioContext is created & resumed lazily inside user gesture handlers and auto-recovers
// cleanly from browser suspension/interruption while ambience is enabled.

export type AmbienceLayerId = 'rain' | 'storm' | 'wind' | 'crackle';

export interface AmbienceLayerState {
  enabled: boolean;
  volume: number; // 0..1
}

export type AmbienceState = Record<AmbienceLayerId, AmbienceLayerState>;

export const AMBIENCE_LAYERS: { id: AmbienceLayerId; label: string; desc: string }[] = [
  { id: 'rain', label: 'RAIN', desc: 'Soft pink-noise drizzle' },
  { id: 'storm', label: 'STORM', desc: 'Deep bed + distant thunder' },
  { id: 'wind', label: 'WIND', desc: 'Slow drifting winter breeze' },
  { id: 'crackle', label: 'CRACKLE', desc: 'Warm subtle hiss & pops' },
];

export const DEFAULT_AMBIENCE_STATE: AmbienceState = {
  rain: { enabled: false, volume: 0.55 },
  storm: { enabled: false, volume: 0.5 },
  wind: { enabled: false, volume: 0.45 },
  crackle: { enabled: false, volume: 0.35 },
};

const TARGET_GAIN: Record<AmbienceLayerId, number> = {
  rain: 0.22,
  storm: 0.28,
  wind: 0.26,
  crackle: 0.2,
};

const MUTE_OR_SLIDER_RAMP_SEC = 0.05;
const LAYER_TOGGLE_RAMP_SEC = 0.2;
const INITIAL_THUNDER_MIN_MS = 8000;
const INITIAL_THUNDER_MAX_MS = 18000;
const NEXT_THUNDER_MIN_MS = 12000;
const NEXT_THUNDER_MAX_MS = 28000;

interface LayerGraph {
  gain: GainNode;
  sources: AudioScheduledSourceNode[];
}

interface ThunderHandle {
  src: AudioBufferSourceNode;
  lp: BiquadFilterNode;
  gain: GainNode;
  cleaned: boolean;
}

function cloneState(s: AmbienceState): AmbienceState {
  return {
    rain: { ...s.rain },
    storm: { ...s.storm },
    wind: { ...s.wind },
    crackle: { ...s.crackle },
  };
}

function hasAnyEnabled(s: AmbienceState): boolean {
  return (Object.keys(s) as AmbienceLayerId[]).some((k) => s[k].enabled);
}

let ctx: AudioContext | null = null;
let ambienceBus: GainNode | null = null;
let compressor: DynamicsCompressorNode | null = null;
let masterGain: GainNode | null = null;
const graphs: Partial<Record<AmbienceLayerId, LayerGraph>> = {};

let desiredState: AmbienceState = cloneState(DEFAULT_AMBIENCE_STATE);
let prevAppliedState: AmbienceState = cloneState(DEFAULT_AMBIENCE_STATE);
let currentMasterMuted = false;

let stormThunderTimer: number | null = null;
let stormActiveForThunder = false;
const activeThunders = new Set<ThunderHandle>();

let stateListenerCtx: AudioContext | null = null;
let recoveryListenersBound = false;
let resumeInFlight = false;

function clamp01(v: number): number {
  return Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0;
}

function shouldAmbienceRun(): boolean {
  return !currentMasterMuted && hasAnyEnabled(desiredState);
}

function isContextRunning(audioCtx: AudioContext): boolean {
  return audioCtx.state === 'running';
}

function isContextRecoverable(audioCtx: AudioContext): boolean {
  const state = String(audioCtx.state);
  return state === 'suspended' || state === 'interrupted';
}

/**
 * Click-free anchored linear ramp. Always anchors at current param value first
 * to eliminate discontinuities when toggling, sliding, or resuming.
 */
function rampParam(
  param: AudioParam,
  target: number,
  rampSec: number,
  audioCtx: AudioContext
): void {
  const now = audioCtx.currentTime;
  const safeTarget = Number.isFinite(target) ? Math.max(0, target) : 0;
  const currentVal = Number.isFinite(param.value) ? Math.max(0, param.value) : 0;
  param.cancelScheduledValues(now);
  param.setValueAtTime(currentVal, now);
  param.linearRampToValueAtTime(safeTarget, now + Math.max(0.01, rampSec));
}

function setParamZeroImmediate(param: AudioParam, audioCtx: AudioContext): void {
  const now = audioCtx.currentTime;
  param.cancelScheduledValues(now);
  param.setValueAtTime(0, now);
}

function applyDesiredGains(audioCtx: AudioContext, useLayerToggleRamp: boolean): void {
  const bus = ensureMasterBus(audioCtx);
  const running = isContextRunning(audioCtx);

  const wantsSound = shouldAmbienceRun();
  const busTarget = wantsSound ? 1 : 0;
  const masterTarget = currentMasterMuted ? 0 : 1;

  if (running) {
    rampParam(bus.gain, busTarget, MUTE_OR_SLIDER_RAMP_SEC, audioCtx);
    if (masterGain) {
      rampParam(masterGain.gain, masterTarget, MUTE_OR_SLIDER_RAMP_SEC, audioCtx);
    }
  } else {
    // Hold silent while suspended/interrupted so no burst happens before resume finishes
    setParamZeroImmediate(bus.gain, audioCtx);
    if (masterGain) setParamZeroImmediate(masterGain.gain, audioCtx);
  }

  (Object.keys(desiredState) as AmbienceLayerId[]).forEach((id) => {
    const layer = desiredState[id];
    const shouldSound = layer.enabled && !currentMasterMuted;
    const toggled = prevAppliedState[id].enabled !== layer.enabled;

    if (shouldSound && !graphs[id]) {
      graphs[id] = buildLayerGraph(audioCtx, id, bus);
    }

    const graph = graphs[id];
    if (graph) {
      const target = shouldSound ? clamp01(layer.volume) * TARGET_GAIN[id] : 0;
      if (running) {
        const rampSec = toggled || useLayerToggleRamp ? LAYER_TOGGLE_RAMP_SEC : MUTE_OR_SLIDER_RAMP_SEC;
        rampParam(graph.gain.gain, target, rampSec, audioCtx);
      } else {
        setParamZeroImmediate(graph.gain.gain, audioCtx);
      }
    }
  });

  prevAppliedState = cloneState(desiredState);
  syncThunderScheduler();
}

function attemptResumeAndResync(): void {
  if (!ctx || !shouldAmbienceRun() || !isContextRecoverable(ctx) || resumeInFlight) {
    return;
  }
  const targetCtx = ctx;
  resumeInFlight = true;
  targetCtx
    .resume()
    .then(() => {
      if (ctx === targetCtx && isContextRunning(targetCtx)) {
        applyDesiredGains(targetCtx, true);
      }
    })
    .catch(() => {
      // Browser may require a fresh user gesture; passive pointerdown listener retries automatically
    })
    .finally(() => {
      resumeInFlight = false;
    });
}

function bindContextStateListener(audioCtx: AudioContext): void {
  if (stateListenerCtx === audioCtx) return;
  stateListenerCtx = audioCtx;
  audioCtx.addEventListener('statechange', () => {
    if (ctx !== audioCtx) return;
    if (shouldAmbienceRun()) {
      if (isContextRecoverable(audioCtx)) {
        attemptResumeAndResync();
      } else if (isContextRunning(audioCtx)) {
        applyDesiredGains(audioCtx, false);
      }
    }
  });
}

function bindGlobalRecoveryListeners(): void {
  if (recoveryListenersBound || typeof window === 'undefined') return;
  recoveryListenersBound = true;

  const recoverIfNeeded = () => {
    if (!shouldAmbienceRun()) return;
    if (ctx && isContextRecoverable(ctx)) {
      attemptResumeAndResync();
    }
  };

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) recoverIfNeeded();
  });
  window.addEventListener('focus', recoverIfNeeded);
  window.addEventListener('pointerdown', recoverIfNeeded, { passive: true });
}

function getOrCreateContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  bindGlobalRecoveryListeners();

  if (!ctx) {
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    ctx = new Ctor();
    bindContextStateListener(ctx);
  }
  if (isContextRecoverable(ctx)) {
    attemptResumeAndResync();
  }
  return ctx;
}

/**
 * Signal chain:
 *   layers -> ambienceBus -> DynamicsCompressorNode (safety limiter) -> masterGain -> ctx.destination
 * All gains are initialized to 0 before connecting downstream nodes.
 */
function ensureMasterBus(audioCtx: AudioContext): GainNode {
  if (!ambienceBus || !compressor || !masterGain) {
    const now = audioCtx.currentTime;

    ambienceBus = audioCtx.createGain();
    ambienceBus.gain.setValueAtTime(0, now);

    compressor = audioCtx.createDynamicsCompressor();
    compressor.threshold.setValueAtTime(-12, now);
    compressor.knee.setValueAtTime(12, now);
    compressor.ratio.setValueAtTime(8, now);
    compressor.attack.setValueAtTime(0.005, now);
    compressor.release.setValueAtTime(0.15, now);

    masterGain = audioCtx.createGain();
    masterGain.gain.setValueAtTime(0, now);

    ambienceBus.connect(compressor);
    compressor.connect(masterGain);
    masterGain.connect(audioCtx.destination);
  }
  return ambienceBus;
}

function removeDcOffset(data: Float32Array): void {
  if (data.length === 0) return;
  let sum = 0;
  for (let i = 0; i < data.length; i++) {
    sum += data[i];
  }
  const mean = sum / data.length;
  if (Math.abs(mean) < 1e-7) return;
  for (let i = 0; i < data.length; i++) {
    data[i] -= mean;
  }
}

function normalizePeak(data: Float32Array, targetPeak: number): void {
  let maxAbs = 0;
  for (let i = 0; i < data.length; i++) {
    const a = Math.abs(data[i]);
    if (a > maxAbs) maxAbs = a;
  }
  if (maxAbs < 1e-5) return;
  const scale = targetPeak / maxAbs;
  for (let i = 0; i < data.length; i++) {
    data[i] *= scale;
  }
}

/**
 * Produces a seamless looping buffer by generating `fadeSamples` extra samples
 * and equal-power crossfading the overflow tail into the head.
 */
function finalizeLoopingBuffer(
  audioCtx: AudioContext,
  raw: Float32Array,
  len: number,
  fadeSamples: number,
  targetPeak: number
): AudioBuffer {
  const buffer = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
  const data = buffer.getChannelData(0);

  for (let i = 0; i < fadeSamples; i++) {
    const t = i / fadeSamples;
    const fadeOut = Math.cos(t * Math.PI * 0.5);
    const fadeIn = Math.sin(t * Math.PI * 0.5);
    data[i] = raw[len + i] * fadeOut + raw[i] * fadeIn;
  }
  for (let i = fadeSamples; i < len; i++) {
    data[i] = raw[i];
  }

  removeDcOffset(data);
  normalizePeak(data, targetPeak);
  return buffer;
}

function createPinkNoiseBuffer(audioCtx: AudioContext, seconds: number, targetPeak = 0.6): AudioBuffer {
  const sr = audioCtx.sampleRate;
  const len = Math.floor(sr * seconds);
  const fadeSamples = Math.min(Math.floor(len * 0.12), Math.floor(sr * 0.2));
  const raw = new Float32Array(len + fadeSamples);

  // Paul Kellet's 7-pole pink noise approximation
  let b0 = 0,
    b1 = 0,
    b2 = 0,
    b3 = 0,
    b4 = 0,
    b5 = 0,
    b6 = 0;
  for (let i = 0; i < raw.length; i++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.99886 * b0 + white * 0.0555179;
    b1 = 0.99332 * b1 + white * 0.0750759;
    b2 = 0.96900 * b2 + white * 0.1538520;
    b3 = 0.86650 * b3 + white * 0.3104856;
    b4 = 0.55000 * b4 + white * 0.5329522;
    b5 = -0.7616 * b5 - white * 0.0168980;
    raw[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
    b6 = white * 0.115926;
  }

  removeDcOffset(raw);
  return finalizeLoopingBuffer(audioCtx, raw, len, fadeSamples, targetPeak);
}

function createBrownNoiseBuffer(
  audioCtx: AudioContext,
  seconds: number,
  targetPeak = 0.5,
  looping = true
): AudioBuffer {
  const sr = audioCtx.sampleRate;
  const len = Math.floor(sr * seconds);
  const fadeSamples = looping ? Math.min(Math.floor(len * 0.12), Math.floor(sr * 0.22)) : 0;
  const raw = new Float32Array(len + fadeSamples);

  let last = 0;
  for (let i = 0; i < raw.length; i++) {
    const white = Math.random() * 2 - 1;
    last = (last + 0.028 * white) / 1.028;
    raw[i] = last;
  }

  removeDcOffset(raw);
  if (looping) {
    return finalizeLoopingBuffer(audioCtx, raw, len, fadeSamples, targetPeak);
  }

  const buffer = audioCtx.createBuffer(1, len, sr);
  const data = buffer.getChannelData(0);
  data.set(raw);
  normalizePeak(data, targetPeak);
  return buffer;
}

function createCrackleBuffer(audioCtx: AudioContext, seconds: number): AudioBuffer {
  const sr = audioCtx.sampleRate;
  const len = Math.floor(sr * seconds);
  const fadeSamples = Math.min(Math.floor(len * 0.12), Math.floor(sr * 0.2));
  const raw = new Float32Array(len + fadeSamples);

  // Subtle warm hiss bed
  let last = 0;
  for (let i = 0; i < raw.length; i++) {
    const white = Math.random() * 2 - 1;
    last = (last + 0.25 * white) / 1.25;
    raw[i] = last * 0.085;
  }

  // Sparse soft randomized micro-pops — strictly after the first 160ms and away from loop tail
  const safeStart = Math.max(fadeSamples, Math.floor(sr * 0.16));
  const safeEnd = Math.max(safeStart + 100, len - Math.floor(sr * 0.2));
  const popCount = Math.floor(seconds * 5);
  for (let p = 0; p < popCount; p++) {
    const start = safeStart + Math.floor(Math.random() * (safeEnd - safeStart));
    const popLen = Math.floor(sr * (0.002 + Math.random() * 0.0045));
    const amp = 0.14 + Math.random() * 0.24;
    for (let j = 0; j < popLen && start + j < len; j++) {
      const env = Math.exp(-j / (popLen * 0.28));
      raw[start + j] += (Math.random() * 2 - 1) * amp * env;
    }
  }

  removeDcOffset(raw);
  return finalizeLoopingBuffer(audioCtx, raw, len, fadeSamples, 0.45);
}

function buildLayerGraph(audioCtx: AudioContext, id: AmbienceLayerId, dest: AudioNode): LayerGraph {
  const now = audioCtx.currentTime;
  const gain = audioCtx.createGain();
  // Always pin layer gain to 0 BEFORE connecting sources or starting playback
  gain.gain.setValueAtTime(0, now);
  gain.connect(dest);

  if (id === 'rain') {
    const src = audioCtx.createBufferSource();
    src.buffer = createPinkNoiseBuffer(audioCtx, 4, 0.6);
    src.loop = true;

    const lp = audioCtx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1450, now);
    lp.Q.setValueAtTime(0.5, now);

    const bp = audioCtx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(920, now);
    bp.Q.setValueAtTime(0.45, now);

    const swellGain = audioCtx.createGain();
    swellGain.gain.setValueAtTime(0.88, now);

    const lfo = audioCtx.createOscillator();
    const lfoDepth = audioCtx.createGain();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(0.09, now);
    lfoDepth.gain.setValueAtTime(0.14, now);
    lfo.connect(lfoDepth);
    lfoDepth.connect(swellGain.gain);

    src.connect(lp);
    lp.connect(bp);
    bp.connect(swellGain);
    swellGain.connect(gain);

    src.start(now);
    lfo.start(now);
    return { gain, sources: [src, lfo] };
  }

  if (id === 'storm') {
    const brownSrc = audioCtx.createBufferSource();
    brownSrc.buffer = createBrownNoiseBuffer(audioCtx, 4.5, 0.5, true);
    brownSrc.loop = true;

    const brownLp = audioCtx.createBiquadFilter();
    brownLp.type = 'lowpass';
    brownLp.frequency.setValueAtTime(420, now);
    brownLp.Q.setValueAtTime(0.6, now);

    const pinkSrc = audioCtx.createBufferSource();
    pinkSrc.buffer = createPinkNoiseBuffer(audioCtx, 4, 0.5);
    pinkSrc.loop = true;

    const pinkLp = audioCtx.createBiquadFilter();
    pinkLp.type = 'lowpass';
    pinkLp.frequency.setValueAtTime(1050, now);
    pinkLp.Q.setValueAtTime(0.55, now);

    const pinkMix = audioCtx.createGain();
    pinkMix.gain.setValueAtTime(0.55, now);

    brownSrc.connect(brownLp);
    brownLp.connect(gain);

    pinkSrc.connect(pinkLp);
    pinkLp.connect(pinkMix);
    pinkMix.connect(gain);

    brownSrc.start(now);
    pinkSrc.start(now);
    return { gain, sources: [brownSrc, pinkSrc] };
  }

  if (id === 'wind') {
    const src = audioCtx.createBufferSource();
    src.buffer = createBrownNoiseBuffer(audioCtx, 5, 0.5, true);
    src.loop = true;

    const lp = audioCtx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(340, now);
    lp.Q.setValueAtTime(1.15, now);

    const lfo = audioCtx.createOscillator();
    const lfoGain = audioCtx.createGain();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(0.1, now); // ~0.08–0.12 Hz slow winter drift
    lfoGain.gain.setValueAtTime(135, now);
    lfo.connect(lfoGain);
    lfoGain.connect(lp.frequency);

    src.connect(lp);
    lp.connect(gain);

    src.start(now);
    lfo.start(now);
    return { gain, sources: [src, lfo] };
  }

  // crackle
  const src = audioCtx.createBufferSource();
  src.buffer = createCrackleBuffer(audioCtx, 4);
  src.loop = true;

  const hp = audioCtx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.setValueAtTime(1400, now);
  hp.Q.setValueAtTime(0.7, now);

  const lp = audioCtx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(5200, now);
  lp.Q.setValueAtTime(0.7, now);

  src.connect(hp);
  hp.connect(lp);
  lp.connect(gain);

  src.start(now);
  return { gain, sources: [src] };
}

function clearStormThunderTimer(): void {
  if (stormThunderTimer !== null) {
    window.clearTimeout(stormThunderTimer);
    stormThunderTimer = null;
  }
}

function cleanupThunderHandle(handle: ThunderHandle): void {
  if (handle.cleaned) return;
  handle.cleaned = true;
  activeThunders.delete(handle);
  try {
    handle.src.disconnect();
  } catch {
    // ignore
  }
  try {
    handle.lp.disconnect();
  } catch {
    // ignore
  }
  try {
    handle.gain.disconnect();
  } catch {
    // ignore
  }
}

function stopThunderNodes(): void {
  const audioCtx = ctx;
  activeThunders.forEach((handle) => {
    if (audioCtx && isContextRunning(audioCtx)) {
      const now = audioCtx.currentTime;
      rampParam(handle.gain.gain, 0, 0.06, audioCtx);
      try {
        handle.src.stop(now + 0.07);
      } catch {
        cleanupThunderHandle(handle);
      }
      window.setTimeout(() => cleanupThunderHandle(handle), 100);
    } else {
      try {
        handle.src.stop();
      } catch {
        // ignore
      }
      cleanupThunderHandle(handle);
    }
  });
}

function playDistantThunder(): void {
  const audioCtx = ctx;
  const stormGraph = graphs.storm;
  if (
    !audioCtx ||
    !isContextRunning(audioCtx) ||
    !stormGraph ||
    currentMasterMuted ||
    !stormActiveForThunder
  ) {
    return;
  }

  const now = audioCtx.currentTime;
  const dur = 3.2 + Math.random() * 1.4;
  const src = audioCtx.createBufferSource();
  src.buffer = createBrownNoiseBuffer(audioCtx, dur, 0.5, false);

  const lp = audioCtx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(210 + Math.random() * 70, now);
  lp.Q.setValueAtTime(0.85, now);

  const g = audioCtx.createGain();
  // Pin to 0 before connecting or starting
  g.gain.setValueAtTime(0, now);

  src.connect(lp);
  lp.connect(g);
  g.connect(stormGraph.gain);

  const handle: ThunderHandle = { src, lp, gain: g, cleaned: false };
  activeThunders.add(handle);

  src.onended = () => {
    cleanupThunderHandle(handle);
  };

  // Schedule smooth anchored envelope: 0 -> gentle swell -> smooth decay -> 0
  const peak = 0.36 + Math.random() * 0.2;
  const attackEnd = now + 0.45 + Math.random() * 0.25;
  const holdEnd = now + dur * 0.48;
  const fadeEnd = now + dur - 0.05;

  lp.frequency.exponentialRampToValueAtTime(82, now + dur);
  g.gain.linearRampToValueAtTime(peak, attackEnd);
  g.gain.linearRampToValueAtTime(peak * 0.72, holdEnd);
  g.gain.linearRampToValueAtTime(0, fadeEnd);

  src.start(now);
  src.stop(now + dur + 0.05);
}

function scheduleNextThunder(isInitial: boolean): void {
  clearStormThunderTimer();
  if (!stormActiveForThunder || currentMasterMuted) return;

  const minMs = isInitial ? INITIAL_THUNDER_MIN_MS : NEXT_THUNDER_MIN_MS;
  const maxMs = isInitial ? INITIAL_THUNDER_MAX_MS : NEXT_THUNDER_MAX_MS;
  const delayMs = minMs + Math.random() * (maxMs - minMs);

  stormThunderTimer = window.setTimeout(() => {
    stormThunderTimer = null;
    if (!stormActiveForThunder || currentMasterMuted) return;
    playDistantThunder();
    scheduleNextThunder(false);
  }, delayMs);
}

function syncThunderScheduler(): void {
  const wantsThunder = desiredState.storm.enabled && !currentMasterMuted;
  if (wantsThunder && !stormActiveForThunder) {
    stormActiveForThunder = true;
    // Never fire thunder at t=0 — wait 8–18s first
    scheduleNextThunder(true);
  } else if (!wantsThunder && stormActiveForThunder) {
    stormActiveForThunder = false;
    clearStormThunderTimer();
    stopThunderNodes();
  }
}

/**
 * Unlocks / resumes the shared Web Audio context. Call strictly from user tap/click handlers.
 */
export function unlockAmbienceContext(): AudioContext | null {
  return getOrCreateContext();
}

/**
 * Smoothly updates all 4 ambience layers and master mute state.
 * Pass `fromUserGesture = true` whenever triggered by a button/toggle so AudioContext can be created/resumed safely.
 */
export function syncAmbience(
  state: AmbienceState,
  masterMuted: boolean,
  fromUserGesture = false
): void {
  const prevState = desiredState;
  const prevMuted = currentMasterMuted;

  desiredState = cloneState(state);
  currentMasterMuted = masterMuted;

  const anyEnabled = hasAnyEnabled(desiredState);
  const anyLayerToggled = (Object.keys(desiredState) as AmbienceLayerId[]).some(
    (id) => prevState[id].enabled !== desiredState[id].enabled
  );

  if (!ctx && (!fromUserGesture || !anyEnabled || masterMuted)) {
    prevAppliedState = cloneState(desiredState);
    syncThunderScheduler();
    return;
  }

  const audioCtx = fromUserGesture ? getOrCreateContext() : ctx;
  if (!audioCtx) return;

  ensureMasterBus(audioCtx);

  if (isContextRunning(audioCtx)) {
    const muteChanged = prevMuted !== masterMuted;
    applyDesiredGains(audioCtx, anyLayerToggled && !muteChanged);
  } else {
    // Keep silent until resume resolves, then smoothly ramp up
    applyDesiredGains(audioCtx, anyLayerToggled);
    if (shouldAmbienceRun() && isContextRecoverable(audioCtx)) {
      attemptResumeAndResync();
    }
  }
}

export function disposeAmbience(): void {
  stormActiveForThunder = false;
  clearStormThunderTimer();
  stopThunderNodes();

  (Object.keys(graphs) as AmbienceLayerId[]).forEach((id) => {
    const g = graphs[id];
    if (!g) return;
    g.sources.forEach((s) => {
      try {
        s.stop();
        s.disconnect();
      } catch {
        // ignore
      }
    });
    try {
      g.gain.disconnect();
    } catch {
      // ignore
    }
    delete graphs[id];
  });
}
