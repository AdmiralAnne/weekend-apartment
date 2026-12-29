// Unified Web Audio ambience loop player backed by local audio files in public/audio/ambiance/.
// - Strict lazy fetch + decodeAudioData on first enable (zero pre-gesture downloads on page load)
// - Parallel user-gesture AudioContext unlock + fetch (never blocks gesture fetch on 'running')
// - Deduplicated in-flight promises, in-memory AudioBuffer cache, and manual OFF->ON retry
// - Content-Type / SPA-fallback guard + descriptive fetch/decode/context logging
// - Sample-accurate AudioBufferSourceNode looping with MP3 encoder-padding trim
// - Zero setInterval timers, zero requestAnimationFrame loops

export type AmbienceLayerId = 'rain' | 'storm' | 'wind' | 'crackle';
export type AmbienceLayerLoadStatus = 'idle' | 'loading' | 'ready' | 'error';

export interface AmbienceLayerState {
  enabled: boolean;
  volume: number; // 0..1
}

export type AmbienceState = Record<AmbienceLayerId, AmbienceLayerState>;

export const AMBIENCE_LAYERS: { id: AmbienceLayerId; label: string; desc: string }[] = [
  { id: 'rain', label: 'RAIN', desc: 'Recorded soft rain loop' },
  { id: 'storm', label: 'STORM', desc: 'Recorded storm & distant thunder' },
  { id: 'wind', label: 'WIND', desc: 'Recorded winter breeze loop' },
  { id: 'crackle', label: 'CRACKLE', desc: 'Recorded warm fireplace crackle' },
];

export const DEFAULT_AMBIENCE_STATE: AmbienceState = {
  rain: { enabled: false, volume: 0.55 },
  storm: { enabled: false, volume: 0.5 },
  wind: { enabled: false, volume: 0.45 },
  crackle: { enabled: false, volume: 0.35 },
};

// Matches the actual folder on disk: public/audio/ambiance/
const AMBIENCE_RELATIVE_PATHS: Record<AmbienceLayerId, string> = {
  rain: 'audio/ambiance/rain.mp3',
  storm: 'audio/ambiance/storm.mp3',
  wind: 'audio/ambiance/wind.mp3',
  crackle: 'audio/ambiance/crackle.mp3',
};

function resolveAmbienceUrl(id: AmbienceLayerId): string {
  const base = (import.meta.env.BASE_URL || '/').replace(/\/+$/, '');
  const cleanPath = AMBIENCE_RELATIVE_PATHS[id].replace(/^\/+/, '');
  return `${base}/${cleanPath}`;
}

// Normalized gain ceiling per real audio loop (easy to tweak so ambience sits cleanly under music)
const TARGET_GAIN: Record<AmbienceLayerId, number> = {
  rain: 0.85,
  storm: 0.9,
  wind: 0.85,
  crackle: 0.85,
};

const MUTE_OR_SLIDER_RAMP_SEC = 0.05;
const LAYER_TOGGLE_RAMP_SEC = 0.2;
const MP3_LOOP_PADDING_SEC = 0.06;

interface LayerGraph {
  gain: GainNode;
  source: AudioBufferSourceNode;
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
const decodedBuffers: Partial<Record<AmbienceLayerId, AudioBuffer>> = {};
const loadingPromises: Partial<Record<AmbienceLayerId, Promise<AudioBuffer | null>>> = {};
const failedLayers = new Set<AmbienceLayerId>();

const layerStatus: Record<AmbienceLayerId, AmbienceLayerLoadStatus> = {
  rain: 'idle',
  storm: 'idle',
  wind: 'idle',
  crackle: 'idle',
};
const statusListeners = new Set<(status: Record<AmbienceLayerId, AmbienceLayerLoadStatus>) => void>();

let desiredState: AmbienceState = cloneState(DEFAULT_AMBIENCE_STATE);
let prevAppliedState: AmbienceState = cloneState(DEFAULT_AMBIENCE_STATE);
let currentMasterMuted = false;

let stateListenerCtx: AudioContext | null = null;
let recoveryListenersBound = false;
let resumeInFlight = false;
let silentUnlockPlayed = false;

function notifyLayerStatus(): void {
  const snapshot = { ...layerStatus };
  statusListeners.forEach((fn) => fn(snapshot));
}

function setLayerLoadStatus(id: AmbienceLayerId, status: AmbienceLayerLoadStatus): void {
  if (layerStatus[id] === status) return;
  layerStatus[id] = status;
  notifyLayerStatus();
}

export function getAmbienceLoadStatus(): Record<AmbienceLayerId, AmbienceLayerLoadStatus> {
  return { ...layerStatus };
}

export function subscribeAmbienceLoadStatus(
  listener: (status: Record<AmbienceLayerId, AmbienceLayerLoadStatus>) => void
): () => void {
  statusListeners.add(listener);
  listener({ ...layerStatus });
  return () => {
    statusListeners.delete(listener);
  };
}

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

/**
 * Signal chain:
 *   AudioBufferSourceNode (loop) -> layer GainNode -> ambienceBus -> DynamicsCompressorNode -> masterGain -> ctx.destination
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

/**
 * Classic mobile Web Audio hardware wake: play one silent sample synchronously inside
 * the first real user gesture so Android Chrome / iOS Safari route audio immediately.
 */
function playSilentUnlockSample(audioCtx: AudioContext): void {
  if (silentUnlockPlayed) return;
  try {
    const buf = audioCtx.createBuffer(1, 1, audioCtx.sampleRate || 22050);
    const src = audioCtx.createBufferSource();
    src.buffer = buf;
    src.connect(audioCtx.destination);
    src.start(0);
    silentUnlockPlayed = true;
  } catch {
    // Ignore if blocked; ctx.resume() handles standard unlock
  }
}

function createLoopingLayerGraph(
  audioCtx: AudioContext,
  id: AmbienceLayerId,
  buffer: AudioBuffer,
  dest: AudioNode
): LayerGraph {
  const now = audioCtx.currentTime;
  const gain = audioCtx.createGain();
  gain.gain.setValueAtTime(0, now);
  gain.connect(dest);

  const source = audioCtx.createBufferSource();
  source.buffer = buffer;
  source.loop = true;

  // Trim encoder padding on MP3 files to avoid clicks/gaps at the loop seam
  const url = resolveAmbienceUrl(id);
  if (url.toLowerCase().endsWith('.mp3') && buffer.duration > 1) {
    source.loopStart = MP3_LOOP_PADDING_SEC;
    source.loopEnd = Math.max(0.1, buffer.duration - MP3_LOOP_PADDING_SEC);
  } else {
    source.loopStart = 0;
    source.loopEnd = buffer.duration;
  }

  source.connect(gain);
  source.start(now);

  return { gain, source };
}

function loadLayerBuffer(audioCtx: AudioContext, id: AmbienceLayerId): Promise<AudioBuffer | null> {
  const cached = decodedBuffers[id];
  if (cached) {
    setLayerLoadStatus(id, 'ready');
    return Promise.resolve(cached);
  }

  const inFlight = loadingPromises[id];
  if (inFlight) return inFlight;

  if (failedLayers.has(id)) return Promise.resolve(null);

  const url = resolveAmbienceUrl(id);
  setLayerLoadStatus(id, 'loading');

  const promise = (async () => {
    let stage: 'fetch' | 'content-type' | 'decode' = 'fetch';
    let httpStatus: number | undefined;
    let contentType = '';
    try {
      const res = await fetch(url);
      httpStatus = res.status;
      contentType = res.headers.get('content-type') || '';
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} (${res.statusText || 'request failed'})`);
      }
      if (contentType.toLowerCase().includes('text/html')) {
        stage = 'content-type';
        throw new Error(`Unexpected text/html response (possible SPA fallback)`);
      }
      const arrayBuf = await res.arrayBuffer();
      if (arrayBuf.byteLength === 0) {
        stage = 'decode';
        throw new Error('Empty audio payload (0 bytes)');
      }
      stage = 'decode';
      // Pass a detached copy for cross-browser decodeAudioData safety (older WebKit/Chromium)
      const decoded = await audioCtx.decodeAudioData(arrayBuf.slice(0));
      decodedBuffers[id] = decoded;
      failedLayers.delete(id);
      setLayerLoadStatus(id, 'ready');
      return decoded;
    } catch (err) {
      failedLayers.add(id);
      setLayerLoadStatus(id, 'error');
      console.warn(
        `[Ambience] Failed to load "${id}" (${stage}) from ${url} [status=${httpStatus ?? 'n/a'}, content-type="${contentType || 'n/a'}", ctx=${audioCtx.state}]:`,
        err
      );
      return null;
    } finally {
      delete loadingPromises[id];
    }
  })();

  loadingPromises[id] = promise;
  return promise;
}

function ensureLayerStarted(
  audioCtx: AudioContext,
  id: AmbienceLayerId,
  bus: GainNode,
  allowFetchWhileSuspended: boolean
): void {
  if (graphs[id]) return;

  const running = isContextRunning(audioCtx);
  const cached = decodedBuffers[id];
  if (cached) {
    // Only spin up looping source nodes once AudioContext clock is running
    if (running) {
      graphs[id] = createLoopingLayerGraph(audioCtx, id, cached, bus);
    }
    return;
  }

  // On user gestures, fetch + decode immediately in parallel with ctx.resume()
  if (!running && !allowFetchWhileSuspended) return;
  if (loadingPromises[id] || failedLayers.has(id)) return;

  void loadLayerBuffer(audioCtx, id).then((buffer) => {
    if (!buffer) return;
    // Stale-toggle / mute / suspended safety: leave cached silently until running & enabled
    if (
      ctx !== audioCtx ||
      !isContextRunning(audioCtx) ||
      currentMasterMuted ||
      !desiredState[id].enabled
    ) {
      return;
    }
    const currentBus = ensureMasterBus(audioCtx);
    if (!graphs[id]) {
      graphs[id] = createLoopingLayerGraph(audioCtx, id, buffer, currentBus);
    }
    const graph = graphs[id];
    if (graph) {
      const target = clamp01(desiredState[id].volume) * TARGET_GAIN[id];
      rampParam(currentBus.gain, 1, MUTE_OR_SLIDER_RAMP_SEC, audioCtx);
      if (masterGain) {
        rampParam(masterGain.gain, 1, MUTE_OR_SLIDER_RAMP_SEC, audioCtx);
      }
      rampParam(graph.gain.gain, target, LAYER_TOGGLE_RAMP_SEC, audioCtx);
    }
  });
}

function applyDesiredGains(
  audioCtx: AudioContext,
  useLayerToggleRamp: boolean,
  allowFetchWhileSuspended = false
): void {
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
      ensureLayerStarted(audioCtx, id, bus, allowFetchWhileSuspended);
    }

    const graph = graphs[id];
    if (graph) {
      const target = shouldSound ? clamp01(layer.volume) * TARGET_GAIN[id] : 0;
      if (running) {
        const rampSec =
          toggled || useLayerToggleRamp ? LAYER_TOGGLE_RAMP_SEC : MUTE_OR_SLIDER_RAMP_SEC;
        rampParam(graph.gain.gain, target, rampSec, audioCtx);
      } else {
        setParamZeroImmediate(graph.gain.gain, audioCtx);
      }
    }
  });

  prevAppliedState = cloneState(desiredState);
}

function attemptResumeAndResync(fromUserGesture = false): void {
  if (!ctx || !isContextRecoverable(ctx)) return;
  if (!fromUserGesture && !shouldAmbienceRun()) return;
  if (resumeInFlight && !fromUserGesture) return;

  const targetCtx = ctx;
  if (fromUserGesture) {
    playSilentUnlockSample(targetCtx);
  }
  resumeInFlight = true;
  targetCtx
    .resume()
    .then(() => {
      if (ctx === targetCtx && isContextRunning(targetCtx)) {
        applyDesiredGains(targetCtx, true, false);
      }
    })
    .catch((err) => {
      if (fromUserGesture) {
        console.warn('[Ambience] AudioContext.resume() failed on user gesture:', err);
      }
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
    if (isContextRunning(audioCtx)) {
      // Always re-run full sync on transition -> 'running' (starts decoded buffers + fetches enabled layers)
      applyDesiredGains(audioCtx, true, false);
    } else if (shouldAmbienceRun() && isContextRecoverable(audioCtx)) {
      attemptResumeAndResync(false);
    }
  });
}

function bindGlobalRecoveryListeners(): void {
  if (recoveryListenersBound || typeof window === 'undefined') return;
  recoveryListenersBound = true;

  const recoverIfNeeded = (fromGesture: boolean) => {
    if (!shouldAmbienceRun()) return;
    if (ctx && isContextRecoverable(ctx)) {
      attemptResumeAndResync(fromGesture);
    }
  };

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) recoverIfNeeded(false);
  });
  window.addEventListener('focus', () => recoverIfNeeded(false));
  window.addEventListener('pointerdown', () => recoverIfNeeded(true), { passive: true });
}

function getOrCreateContext(fromUserGesture = false): AudioContext | null {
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
    attemptResumeAndResync(fromUserGesture);
  } else if (fromUserGesture) {
    playSilentUnlockSample(ctx);
  }
  return ctx;
}

/**
 * Unlocks / resumes the shared Web Audio context. Call strictly from user tap/click handlers.
 */
export function unlockAmbienceContext(): AudioContext | null {
  return getOrCreateContext(true);
}

/**
 * Smoothly updates all 4 ambience layers and master mute state.
 * Pass `fromUserGesture = true` whenever triggered by a button/toggle so AudioContext can be
 * created/resumed synchronously and enabled layer files start fetching in parallel.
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
  let anyLayerToggled = false;
  (Object.keys(desiredState) as AmbienceLayerId[]).forEach((id) => {
    const turnedOn = !prevState[id].enabled && desiredState[id].enabled;
    if (prevState[id].enabled !== desiredState[id].enabled) {
      anyLayerToggled = true;
    }
    // Allow manual OFF -> ON toggle to retry previously failed layers
    if (fromUserGesture && turnedOn && failedLayers.has(id)) {
      failedLayers.delete(id);
      setLayerLoadStatus(id, 'idle');
    }
  });

  if (!ctx && (!fromUserGesture || !anyEnabled || masterMuted)) {
    prevAppliedState = cloneState(desiredState);
    return;
  }

  const audioCtx = fromUserGesture ? getOrCreateContext(true) : ctx;
  if (!audioCtx) return;

  ensureMasterBus(audioCtx);

  if (isContextRunning(audioCtx)) {
    const muteChanged = prevMuted !== masterMuted;
    applyDesiredGains(audioCtx, anyLayerToggled && !muteChanged, fromUserGesture);
  } else {
    // Allow user-gesture fetches to run in parallel with ctx.resume(); keep gains at 0 until running
    applyDesiredGains(audioCtx, anyLayerToggled, fromUserGesture);
    if (shouldAmbienceRun() && isContextRecoverable(audioCtx)) {
      attemptResumeAndResync(fromUserGesture);
    }
  }
}

export function disposeAmbience(): void {
  (Object.keys(graphs) as AmbienceLayerId[]).forEach((id) => {
    const g = graphs[id];
    if (!g) return;
    try {
      g.source.stop();
      g.source.disconnect();
    } catch {
      // ignore
    }
    try {
      g.gain.disconnect();
    } catch {
      // ignore
    }
    delete graphs[id];
  });
}
