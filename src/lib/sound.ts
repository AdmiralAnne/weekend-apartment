// Procedural Web Audio API foley (zero external audio assets)
import type { AtmosphereMode } from './types';

let audioCtx: AudioContext | null = null;
let weatherCompressor: DynamicsCompressorNode | null = null;
let weatherMasterGain: GainNode | null = null;
let ambienceGain: GainNode | null = null;
let ambienceFilter: BiquadFilterNode | null = null;
let ambienceSource: AudioBufferSourceNode | null = null;
let ambienceLfo: OscillatorNode | null = null;
let ambienceLfoGain: GainNode | null = null;
let stormHissSource: AudioBufferSourceNode | null = null;
let stormHissFilter: BiquadFilterNode | null = null;
let stormHissGain: GainNode | null = null;
let windSource: AudioBufferSourceNode | null = null;
let windFilter: BiquadFilterNode | null = null;
let windGain: GainNode | null = null;
let ambienceStopTimer: number | null = null;
let dropletTimer: number | null = null;
let windGustTimer: number | null = null;
const activeThunderNodes = new Set<AudioBufferSourceNode>();
let currentAmbienceMode: AtmosphereMode | null = null;
let isMuted = false;

try {
  isMuted = localStorage.getItem('twu_muted') === '1';
} catch {
  isMuted = false;
}

export function getMuted(): boolean {
  return isMuted;
}

export function setMuted(muted: boolean): void {
  isMuted = muted;
  try {
    localStorage.setItem('twu_muted', muted ? '1' : '0');
  } catch {
    // ignore storage errors
  }
  if (muted) {
    stopRain();
  }
}

export function ensureAudioUnlocked(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return null;
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function playBlip(freq = 520, duration = 0.055): void {
  if (isMuted) return;
  const ctx = ensureAudioUnlocked();
  if (!ctx) return;

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(freq, now);
  osc.frequency.exponentialRampToValueAtTime(freq * 1.18, now + duration);

  gain.gain.setValueAtTime(0.001, now);
  gain.gain.linearRampToValueAtTime(0.075, now + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.onended = () => {
    osc.disconnect();
    gain.disconnect();
  };
  osc.start(now);
  osc.stop(now + duration + 0.01);
}

export function playClaim(): void {
  if (isMuted) return;
  const ctx = ensureAudioUnlocked();
  if (!ctx) return;

  const notes = [440, 554.37, 659.25];
  notes.forEach((n, idx) => {
    const now = ctx.currentTime + idx * 0.07;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(n, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.06, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
    };
    osc.start(now);
    osc.stop(now + 0.18);
  });
}

export function playPetChirp(pet: string): void {
  if (isMuted) return;
  const ctx = ensureAudioUnlocked();
  if (!ctx) return;

  const now = ctx.currentTime;

  // Soft filtered rustle for plants
  if (pet === 'monstera' || pet === 'cactus' || pet === 'bonsai') {
    const dur = 0.09;
    const bufferSize = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * 0.45;
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1900, now);
    filter.Q.setValueAtTime(1.1, now);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.055, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.onended = () => {
      src.disconnect();
      filter.disconnect();
      gain.disconnect();
    };
    src.start(now);
    src.stop(now + dur + 0.01);
    return;
  }

  // Gentle soft purr pulse for cats/capybara
  if (pet === 'cat' || pet === 'black_cat' || pet === 'capybara') {
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(135, now);
    osc.frequency.linearRampToValueAtTime(155, now + 0.08);
    osc.frequency.linearRampToValueAtTime(125, now + 0.16);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(420, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.065, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.onended = () => {
      osc.disconnect();
      filter.disconnect();
      gain.disconnect();
    };
    osc.start(now);
    osc.stop(now + 0.18);
    return;
  }

  // Tiny water/lava bubble pop
  if (pet === 'goldfish' || pet === 'frog' || pet === 'lava_lamp') {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(760, now + 0.075);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.065, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
    };
    osc.start(now);
    osc.stop(now + 0.1);
    return;
  }

  // Cozy soft chirp/clink for bird, bat, bunny, shiba, mug
  const base = pet === 'bird' ? 880 : pet === 'bat' ? 740 : pet === 'mug' ? 587.33 : 520;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(base, now);
  osc.frequency.exponentialRampToValueAtTime(base * 1.24, now + 0.06);
  gain.gain.setValueAtTime(0.001, now);
  gain.gain.linearRampToValueAtTime(0.06, now + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.onended = () => {
    osc.disconnect();
    gain.disconnect();
  };
  osc.start(now);
  osc.stop(now + 0.11);
}

export function playKnock(): void {
  if (isMuted) return;
  const ctx = ensureAudioUnlocked();
  if (!ctx) return;

  // 3 resonant filtered wooden taps
  const offsets = [0, 0.14, 0.28];
  offsets.forEach((offset, idx) => {
    const now = ctx.currentTime + offset;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = 'triangle';
    const baseFreq = 165 - idx * 10;
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(72, now + 0.075);

    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(340, now);
    filter.Q.setValueAtTime(2.6, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.24, now + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.onended = () => {
      osc.disconnect();
      filter.disconnect();
      gain.disconnect();
    };
    osc.start(now);
    osc.stop(now + 0.095);
  });
}

export function playPaperSlide(): void {
  if (isMuted) return;
  const ctx = ensureAudioUnlocked();
  if (!ctx) return;

  const duration = 0.22;
  const bufferSize = Math.floor(ctx.sampleRate * duration);
  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) {
    data[i] = (Math.random() * 2 - 1) * 0.7;
  }

  const now = ctx.currentTime;
  const noise = ctx.createBufferSource();
  noise.buffer = buffer;

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(1400, now);
  filter.frequency.exponentialRampToValueAtTime(2600, now + duration);
  filter.Q.setValueAtTime(1.2, now);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.001, now);
  gain.gain.linearRampToValueAtTime(0.09, now + 0.04);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

  noise.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  noise.onended = () => {
    noise.disconnect();
    filter.disconnect();
    gain.disconnect();
  };
  noise.start(now);
  noise.stop(now + duration + 0.01);
}

export function playElevatorDing(): void {
  if (isMuted) return;
  const ctx = ensureAudioUnlocked();
  if (!ctx) return;

  const now = ctx.currentTime;

  // Soft mechanical click
  const clickOsc = ctx.createOscillator();
  const clickGain = ctx.createGain();
  clickOsc.type = 'triangle';
  clickOsc.frequency.setValueAtTime(140, now);
  clickGain.gain.setValueAtTime(0.04, now);
  clickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.025);
  clickOsc.connect(clickGain);
  clickGain.connect(ctx.destination);
  clickOsc.onended = () => {
    clickOsc.disconnect();
    clickGain.disconnect();
  };
  clickOsc.start(now);
  clickOsc.stop(now + 0.03);

  // Cozy bell ding
  const dingOsc = ctx.createOscillator();
  const overtone = ctx.createOscillator();
  const gain = ctx.createGain();

  dingOsc.type = 'sine';
  dingOsc.frequency.setValueAtTime(1046.5, now + 0.04);
  overtone.type = 'sine';
  overtone.frequency.setValueAtTime(2093, now + 0.04);

  const overGain = ctx.createGain();
  overGain.gain.setValueAtTime(0.022, now + 0.04);
  overGain.gain.exponentialRampToValueAtTime(0.0005, now + 0.42);

  gain.gain.setValueAtTime(0.001, now + 0.04);
  gain.gain.linearRampToValueAtTime(0.09, now + 0.055);
  gain.gain.exponentialRampToValueAtTime(0.0005, now + 0.65);

  dingOsc.connect(gain);
  overtone.connect(overGain);
  overGain.connect(gain);
  gain.connect(ctx.destination);

  dingOsc.onended = () => {
    dingOsc.disconnect();
    overtone.disconnect();
    overGain.disconnect();
    gain.disconnect();
  };

  dingOsc.start(now + 0.04);
  overtone.start(now + 0.04);
  dingOsc.stop(now + 0.7);
  overtone.stop(now + 0.7);
}

function getOrCreateWeatherBus(ctx: AudioContext): { input: AudioNode; gain: GainNode } {
  if (weatherCompressor && weatherMasterGain) {
    return { input: weatherCompressor, gain: weatherMasterGain };
  }
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.setValueAtTime(-14, ctx.currentTime);
  comp.knee.setValueAtTime(12, ctx.currentTime);
  comp.ratio.setValueAtTime(4, ctx.currentTime);
  comp.attack.setValueAtTime(0.008, ctx.currentTime);
  comp.release.setValueAtTime(0.18, ctx.currentTime);

  const master = ctx.createGain();
  master.gain.setValueAtTime(weatherDucked ? 0.48 : 1, ctx.currentTime);

  comp.connect(master);
  master.connect(ctx.destination);
  weatherCompressor = comp;
  weatherMasterGain = master;
  return { input: comp, gain: master };
}

let weatherDucked = false;

/**
 * Smoothly lowers weather ambience below the Lo-Fi music bus while a room loop is playing.
 */
export function setWeatherDucking(ducked: boolean): void {
  weatherDucked = ducked;
  if (!weatherMasterGain || !audioCtx) return;
  try {
    const now = audioCtx.currentTime;
    const target = ducked ? 0.48 : 1;
    weatherMasterGain.gain.cancelScheduledValues(now);
    weatherMasterGain.gain.setValueAtTime(Math.max(0.01, weatherMasterGain.gain.value), now);
    weatherMasterGain.gain.linearRampToValueAtTime(target, now + 0.25);
  } catch {
    // ignore if audio context torn down
  }
}

function createNoiseBuffer(ctx: AudioContext, seconds: number, brownFactor: number): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    if (brownFactor <= 0) {
      data[i] = white * 0.7;
    } else {
      last = (last + brownFactor * white) / (1 + brownFactor);
      data[i] = Math.max(-1, Math.min(1, last * 2.6));
    }
  }
  return buffer;
}

function scheduleDropletTick(): void {
  if (dropletTimer !== null) {
    window.clearTimeout(dropletTimer);
    dropletTimer = null;
  }
  if (isMuted || currentAmbienceMode !== 'RAIN') return;
  const delay = 480 + Math.random() * 820;
  dropletTimer = window.setTimeout(() => {
    dropletTimer = null;
    if (isMuted || currentAmbienceMode !== 'RAIN') return;
    const ctx = audioCtx;
    if (!ctx || ctx.state !== 'running') {
      scheduleDropletTick();
      return;
    }

    const { input } = getOrCreateWeatherBus(ctx);
    const now = ctx.currentTime;
    const dur = 0.016 + Math.random() * 0.018;
    const src = ctx.createBufferSource();
    src.buffer = createNoiseBuffer(ctx, dur, 0);

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(2200 + Math.random() * 1600, now);
    filter.Q.setValueAtTime(4.2, now);

    const gain = ctx.createGain();
    const peak = 0.012 + Math.random() * 0.012;
    gain.gain.setValueAtTime(0.0005, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.0005, now + dur);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(input);
    src.onended = () => {
      src.disconnect();
      filter.disconnect();
      gain.disconnect();
    };
    src.start(now);
    src.stop(now + dur + 0.01);

    scheduleDropletTick();
  }, delay);
}

function scheduleWindGust(): void {
  if (windGustTimer !== null) {
    window.clearTimeout(windGustTimer);
    windGustTimer = null;
  }
  if (isMuted || currentAmbienceMode !== 'STORM' || !windFilter || !windGain || !audioCtx) return;

  const gustWait = 3800 + Math.random() * 3200;
  windGustTimer = window.setTimeout(() => {
    windGustTimer = null;
    if (isMuted || currentAmbienceMode !== 'STORM' || !windFilter || !windGain || !audioCtx) return;
    if (audioCtx.state !== 'running') {
      scheduleWindGust();
      return;
    }

    const now = audioCtx.currentTime;
    const rise = 1.4 + Math.random() * 1.1;
    const fall = 1.8 + Math.random() * 1.4;
    const peakFreq = 440 + Math.random() * 140;
    const peakGain = 0.062 + Math.random() * 0.022;

    try {
      windFilter.frequency.cancelScheduledValues(now);
      windFilter.frequency.setValueAtTime(Math.max(190, windFilter.frequency.value), now);
      windFilter.frequency.exponentialRampToValueAtTime(peakFreq, now + rise);
      windFilter.frequency.exponentialRampToValueAtTime(220, now + rise + fall);

      windGain.gain.cancelScheduledValues(now);
      windGain.gain.setValueAtTime(Math.max(0.012, windGain.gain.value), now);
      windGain.gain.linearRampToValueAtTime(peakGain, now + rise * 0.9);
      windGain.gain.linearRampToValueAtTime(0.018, now + rise + fall);
    } catch {
      // ignore if torn down
    }

    scheduleWindGust();
  }, gustWait);
}

function trackThunderNode(
  src: AudioBufferSourceNode,
  cleanupNodes: AudioNode[],
  onDone?: () => void
): void {
  activeThunderNodes.add(src);
  src.onended = () => {
    activeThunderNodes.delete(src);
    try {
      src.disconnect();
      cleanupNodes.forEach((n) => n.disconnect());
    } catch {
      // ignore
    }
    onDone?.();
  };
}

/**
 * Trigger a speaker-friendly thunder strike synced to the shared STORM lightning controller.
 * - 'close': crisp mid-high crack/snap (700–1500 Hz) + two staggered rolling rumble swells (380→120 Hz)
 * - 'distant': warm low-mid roll (280→110 Hz) + soft secondary echo bump
 */
export function triggerStormThunder(kind: 'close' | 'distant'): void {
  if (isMuted || currentAmbienceMode !== 'STORM') return;
  const ctx = audioCtx;
  if (!ctx || ctx.state !== 'running') return;

  const { input } = getOrCreateWeatherBus(ctx);
  const now = ctx.currentTime;

  if (kind === 'close') {
    // 1. Crisp crack/snap (clearly audible on phone/laptop speakers)
    const crackDur = 0.28;
    const crackSrc = ctx.createBufferSource();
    crackSrc.buffer = createNoiseBuffer(ctx, crackDur, 0.04);

    const crackFilter = ctx.createBiquadFilter();
    crackFilter.type = 'bandpass';
    crackFilter.frequency.setValueAtTime(1180, now);
    crackFilter.frequency.exponentialRampToValueAtTime(620, now + crackDur);
    crackFilter.Q.setValueAtTime(0.85, now);

    const crackGain = ctx.createGain();
    crackGain.gain.setValueAtTime(0.001, now);
    crackGain.gain.linearRampToValueAtTime(0.22, now + 0.015);
    crackGain.gain.exponentialRampToValueAtTime(0.0008, now + crackDur);

    crackSrc.connect(crackFilter);
    crackFilter.connect(crackGain);
    crackGain.connect(input);
    trackThunderNode(crackSrc, [crackFilter, crackGain]);
    crackSrc.start(now);
    crackSrc.stop(now + crackDur + 0.02);

    // 2. Two staggered rolling rumble swells (380 Hz -> 120 Hz)
    const waves = [
      { offset: 0.04, dur: 2.6, startFreq: 380, endFreq: 120, peak: 0.2 },
      { offset: 0.48, dur: 3.1, startFreq: 310, endFreq: 112, peak: 0.14 },
    ];
    waves.forEach((w) => {
      const src = ctx.createBufferSource();
      src.buffer = createNoiseBuffer(ctx, w.dur, 0.08);
      const t0 = now + w.offset;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(w.startFreq, t0);
      filter.frequency.exponentialRampToValueAtTime(w.endFreq, t0 + w.dur);
      filter.Q.setValueAtTime(1.1, t0);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0008, t0);
      gain.gain.linearRampToValueAtTime(w.peak, t0 + 0.18);
      gain.gain.exponentialRampToValueAtTime(0.0008, t0 + w.dur);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(input);
      trackThunderNode(src, [filter, gain]);
      src.start(t0);
      src.stop(t0 + w.dur + 0.04);
    });
  } else {
    // Distant roll + soft secondary echo bump
    const rolls = [
      { offset: 0, dur: 2.9, startFreq: 285, endFreq: 115, peak: 0.14 },
      { offset: 0.95, dur: 2.8, startFreq: 230, endFreq: 108, peak: 0.085 },
    ];
    rolls.forEach((r) => {
      const src = ctx.createBufferSource();
      src.buffer = createNoiseBuffer(ctx, r.dur, 0.1);
      const t0 = now + r.offset;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(r.startFreq, t0);
      filter.frequency.exponentialRampToValueAtTime(r.endFreq, t0 + r.dur);
      filter.Q.setValueAtTime(0.85, t0);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0008, t0);
      gain.gain.linearRampToValueAtTime(r.peak, t0 + 0.42);
      gain.gain.exponentialRampToValueAtTime(0.0008, t0 + r.dur);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(input);
      trackThunderNode(src, [filter, gain]);
      src.start(t0);
      src.stop(t0 + r.dur + 0.04);
    });
  }
}

export function stopActiveThunder(): void {
  activeThunderNodes.forEach((src) => {
    try {
      src.stop();
      src.disconnect();
    } catch {
      // ignore if already stopped
    }
  });
  activeThunderNodes.clear();
}

export function setWeatherAmbience(mode: AtmosphereMode): void {
  const wantsAmbience = mode === 'RAIN' || mode === 'STORM' || mode === 'SNOW';
  if (isMuted || !wantsAmbience) {
    stopRain();
    return;
  }

  if (currentAmbienceMode === mode && ambienceSource) {
    return;
  }

  // Tear down any previous weather bed cleanly before switching
  stopRain();

  const ctx = ensureAudioUnlocked();
  if (!ctx) return;

  const { input } = getOrCreateWeatherBus(ctx);
  currentAmbienceMode = mode;

  if (ambienceStopTimer !== null) {
    window.clearTimeout(ambienceStopTimer);
    ambienceStopTimer = null;
  }

  const now = ctx.currentTime;

  if (mode === 'SNOW') {
    const source = ctx.createBufferSource();
    source.buffer = createNoiseBuffer(ctx, 2.5, 0.025);
    source.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(360, now);
    filter.Q.setValueAtTime(0.8, now);

    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(0.14, now);
    lfoGain.gain.setValueAtTime(95, now);
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    lfo.start(now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.026, now + 0.65);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(input);
    source.start();

    ambienceSource = source;
    ambienceFilter = filter;
    ambienceGain = gain;
    ambienceLfo = lfo;
    ambienceLfoGain = lfoGain;
    return;
  }

  if (mode === 'STORM') {
    // Layer 1: Heavier mid rain body (~780 Hz)
    const rainBodySrc = ctx.createBufferSource();
    rainBodySrc.buffer = createNoiseBuffer(ctx, 2.5, 0.06);
    rainBodySrc.loop = true;

    const rainBodyFilter = ctx.createBiquadFilter();
    rainBodyFilter.type = 'bandpass';
    rainBodyFilter.frequency.setValueAtTime(780, now);
    rainBodyFilter.Q.setValueAtTime(0.36, now);

    const rainBodyGain = ctx.createGain();
    rainBodyGain.gain.setValueAtTime(0.001, now);
    rainBodyGain.gain.linearRampToValueAtTime(0.052, now + 0.45);

    rainBodySrc.connect(rainBodyFilter);
    rainBodyFilter.connect(rainBodyGain);
    rainBodyGain.connect(input);
    rainBodySrc.start();

    // Layer 2: Brighter rain hiss (~2050 Hz, fills 600–2800 Hz wall)
    const hissSrc = ctx.createBufferSource();
    hissSrc.buffer = createNoiseBuffer(ctx, 2.2, 0.02);
    hissSrc.loop = true;

    const hissFilter = ctx.createBiquadFilter();
    hissFilter.type = 'bandpass';
    hissFilter.frequency.setValueAtTime(2050, now);
    hissFilter.Q.setValueAtTime(0.46, now);

    const hissGain = ctx.createGain();
    hissGain.gain.setValueAtTime(0.001, now);
    hissGain.gain.linearRampToValueAtTime(0.032, now + 0.5);

    hissSrc.connect(hissFilter);
    hissFilter.connect(hissGain);
    hissGain.connect(input);
    hissSrc.start();

    // Layer 3: Audible wind gust swell (200 -> 520 -> 240 Hz every ~4–7s)
    const wSrc = ctx.createBufferSource();
    wSrc.buffer = createNoiseBuffer(ctx, 3.0, 0.14);
    wSrc.loop = true;

    const wFilter = ctx.createBiquadFilter();
    wFilter.type = 'bandpass';
    wFilter.frequency.setValueAtTime(230, now);
    wFilter.Q.setValueAtTime(1.5, now);

    const wGain = ctx.createGain();
    wGain.gain.setValueAtTime(0.001, now);
    wGain.gain.linearRampToValueAtTime(0.022, now + 0.6);

    wSrc.connect(wFilter);
    wFilter.connect(wGain);
    wGain.connect(input);
    wSrc.start();

    ambienceSource = rainBodySrc;
    ambienceFilter = rainBodyFilter;
    ambienceGain = rainBodyGain;
    stormHissSource = hissSrc;
    stormHissFilter = hissFilter;
    stormHissGain = hissGain;
    windSource = wSrc;
    windFilter = wFilter;
    windGain = wGain;

    scheduleWindGust();
    return;
  }

  // RAIN (cozy & calm): gentle filtered noise (~1120 Hz) + soft occasional droplet ticks
  const source = ctx.createBufferSource();
  source.buffer = createNoiseBuffer(ctx, 2.5, 0.055);
  source.loop = true;

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(1120, now);
  filter.Q.setValueAtTime(0.55, now);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.001, now);
  gain.gain.linearRampToValueAtTime(0.036, now + 0.45);

  source.connect(filter);
  filter.connect(gain);
  gain.connect(input);
  source.start();

  ambienceSource = source;
  ambienceFilter = filter;
  ambienceGain = gain;
  scheduleDropletTick();
}

export function startRain(): void {
  setWeatherAmbience('RAIN');
}

export function stopRain(): void {
  const src = ambienceSource;
  const filter = ambienceFilter;
  const gain = ambienceGain;
  const lfo = ambienceLfo;
  const lfoGain = ambienceLfoGain;
  const hissSrc = stormHissSource;
  const hissFilter = stormHissFilter;
  const hissGain = stormHissGain;
  const wSrc = windSource;
  const wFilter = windFilter;
  const wGain = windGain;

  ambienceSource = null;
  ambienceFilter = null;
  ambienceGain = null;
  ambienceLfo = null;
  ambienceLfoGain = null;
  stormHissSource = null;
  stormHissFilter = null;
  stormHissGain = null;
  windSource = null;
  windFilter = null;
  windGain = null;
  currentAmbienceMode = null;

  if (dropletTimer !== null) {
    window.clearTimeout(dropletTimer);
    dropletTimer = null;
  }
  if (windGustTimer !== null) {
    window.clearTimeout(windGustTimer);
    windGustTimer = null;
  }
  if (ambienceStopTimer !== null) {
    window.clearTimeout(ambienceStopTimer);
    ambienceStopTimer = null;
  }

  stopActiveThunder();

  if (!src && !hissSrc && !wSrc && !lfo) return;

  if (audioCtx) {
    const now = audioCtx.currentTime;
    [gain, hissGain, wGain].forEach((g) => {
      if (!g) return;
      try {
        g.gain.cancelScheduledValues(now);
        g.gain.setValueAtTime(g.gain.value, now);
        g.gain.linearRampToValueAtTime(0.0001, now + 0.16);
      } catch {
        // ignore
      }
    });
  }

  ambienceStopTimer = window.setTimeout(() => {
    ambienceStopTimer = null;
    [src, hissSrc, wSrc, lfo].forEach((node) => {
      try {
        node?.stop();
      } catch {
        // ignore if already stopped
      }
    });
    [src, filter, gain, lfo, lfoGain, hissSrc, hissFilter, hissGain, wSrc, wFilter, wGain].forEach(
      (node) => {
        try {
          node?.disconnect();
        } catch {
          // ignore
        }
      }
    );
  }, 200);
}
