// Built-in procedural Web Audio API lo-fi music engine (zero external links)
// Shares the single unlocked AudioContext from sound.ts for reliable iOS Safari playback.
// Signal path: track voices -> masterFilter -> lofiGain -> compressor -> masterGain -> destination
import { ensureAudioUnlocked, getMuted, setWeatherDucking } from './sound';
import type { VibeTrackId } from './types';

const VOLUME_STORAGE_KEY = 'twu_lofi_volume';
const DEFAULT_VOLUME_PCT = 85;

let masterFilter: BiquadFilterNode | null = null;
let lofiGain: GainNode | null = null;
let lofiCompressor: DynamicsCompressorNode | null = null;
let masterGain: GainNode | null = null;
let loopTimer: number | null = null;
let fadeTimer: number | null = null;
let activeTrack: VibeTrackId | null = null;
let stepIndex = 0;

function readInitialVolume(): number {
  try {
    const raw = localStorage.getItem(VOLUME_STORAGE_KEY);
    if (raw === null) return DEFAULT_VOLUME_PCT;
    const parsed = Number(raw);
    if (Number.isFinite(parsed)) {
      return Math.max(0, Math.min(100, Math.round(parsed)));
    }
  } catch {
    // ignore storage errors
  }
  return DEFAULT_VOLUME_PCT;
}

let userVolumePct = readInitialVolume();

// Track all active oscillators / noise sources so stopping leaves zero leaks
const activeSources = new Set<AudioScheduledSourceNode>();

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function volumePctToGain(pct: number): number {
  // Perceptual curve with strong headroom; 85% -> ~0.95 into compressor/master
  const norm = Math.max(0, Math.min(1, pct / 100));
  if (norm <= 0) return 0.0001;
  return Math.max(0.0001, Math.pow(norm, 1.15) * 1.15);
}

export function getLofiVolume(): number {
  return userVolumePct;
}

export function setLofiVolume(pct: number): void {
  const clamped = Math.max(0, Math.min(100, Math.round(pct)));
  userVolumePct = clamped;
  try {
    localStorage.setItem(VOLUME_STORAGE_KEY, String(clamped));
  } catch {
    // ignore storage errors
  }
  if (lofiGain && activeTrack && activeTrack !== 'none' && !getMuted()) {
    try {
      const ctx = lofiGain.context as AudioContext;
      const now = ctx.currentTime;
      lofiGain.gain.cancelScheduledValues(now);
      lofiGain.gain.setValueAtTime(Math.max(0.0001, lofiGain.gain.value), now);
      lofiGain.gain.linearRampToValueAtTime(volumePctToGain(clamped), now + 0.08);
    } catch {
      // ignore
    }
  }
}

function registerSource(src: AudioScheduledSourceNode, onDone?: () => void) {
  activeSources.add(src);
  src.onended = () => {
    activeSources.delete(src);
    try {
      src.disconnect();
    } catch {
      // ignore
    }
    onDone?.();
  };
}

function ensureMasterBus(ctx: AudioContext): { gain: GainNode; filter: BiquadFilterNode } {
  if (!masterFilter || !lofiGain || !lofiCompressor || !masterGain) {
    masterFilter = ctx.createBiquadFilter();
    masterFilter.type = 'lowpass';
    masterFilter.frequency.setValueAtTime(2100, ctx.currentTime);
    masterFilter.Q.setValueAtTime(0.55, ctx.currentTime);

    lofiGain = ctx.createGain();
    lofiGain.gain.setValueAtTime(0.0001, ctx.currentTime);

    lofiCompressor = ctx.createDynamicsCompressor();
    lofiCompressor.threshold.setValueAtTime(-16, ctx.currentTime);
    lofiCompressor.knee.setValueAtTime(14, ctx.currentTime);
    lofiCompressor.ratio.setValueAtTime(3.5, ctx.currentTime);
    lofiCompressor.attack.setValueAtTime(0.01, ctx.currentTime);
    lofiCompressor.release.setValueAtTime(0.22, ctx.currentTime);

    masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(1.35, ctx.currentTime);

    masterFilter.connect(lofiGain);
    lofiGain.connect(lofiCompressor);
    lofiCompressor.connect(masterGain);
    masterGain.connect(ctx.destination);
  }
  return { gain: lofiGain, filter: masterFilter };
}

function playSoftTone(
  ctx: AudioContext,
  dest: AudioNode,
  freq: number,
  startTime: number,
  duration: number,
  volume: number,
  type: OscillatorType = 'triangle',
  attack = 0.03,
  detune = 0
) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, startTime);
  if (detune) osc.detune.setValueAtTime(detune, startTime);

  gain.gain.setValueAtTime(0.0001, startTime);
  gain.gain.linearRampToValueAtTime(volume, startTime + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

  osc.connect(gain);
  gain.connect(dest);
  registerSource(osc, () => {
    try {
      gain.disconnect();
    } catch {
      // ignore
    }
  });
  osc.start(startTime);
  osc.stop(startTime + duration + 0.04);
}

function playSoftChord(
  ctx: AudioContext,
  dest: AudioNode,
  midiNotes: number[],
  startTime: number,
  duration: number,
  volumePerNote: number,
  type: OscillatorType = 'triangle',
  attack = 0.045,
  strum = 0.025
) {
  midiNotes.forEach((m, i) => {
    const t = startTime + i * strum;
    playSoftTone(ctx, dest, midiToFreq(m), t, duration, volumePerNote, type, attack, i % 2 === 0 ? -3 : 3);
  });
}

function playVinylCrackle(ctx: AudioContext, dest: AudioNode, startTime: number) {
  const dur = 0.025;
  const size = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, size, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < size; i++) {
    data[i] = Math.random() < 0.08 ? (Math.random() * 2 - 1) * 0.5 : (Math.random() * 2 - 1) * 0.04;
  }
  const src = ctx.createBufferSource();
  src.buffer = buffer;

  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.setValueAtTime(1900, startTime);

  const g = ctx.createGain();
  g.gain.setValueAtTime(0.08, startTime);
  g.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);

  src.connect(hp);
  hp.connect(g);
  g.connect(dest);
  registerSource(src, () => {
    try {
      hp.disconnect();
      g.disconnect();
    } catch {
      // ignore
    }
  });
  src.start(startTime);
}

function playBrushHat(ctx: AudioContext, dest: AudioNode, startTime: number) {
  const dur = 0.065;
  const size = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, size, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < size; i++) {
    data[i] = (Math.random() * 2 - 1) * 0.6;
  }
  const src = ctx.createBufferSource();
  src.buffer = buffer;

  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(4800, startTime);
  bp.Q.setValueAtTime(1.1, startTime);

  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, startTime);
  g.gain.linearRampToValueAtTime(0.12, startTime + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);

  src.connect(bp);
  bp.connect(g);
  g.connect(dest);
  registerSource(src, () => {
    try {
      bp.disconnect();
      g.disconnect();
    } catch {
      // ignore
    }
  });
  src.start(startTime);
}

export function getCurrentVibeTrack(): VibeTrackId | null {
  return activeTrack;
}

export function stopVibeTrack(): void {
  activeTrack = null;
  setWeatherDucking(false);
  if (loopTimer !== null) {
    window.clearInterval(loopTimer);
    loopTimer = null;
  }
  if (fadeTimer !== null) {
    window.clearTimeout(fadeTimer);
    fadeTimer = null;
  }

  const gain = lofiGain;
  if (gain) {
    try {
      const ctx = gain.context as AudioContext;
      const now = ctx.currentTime;
      gain.gain.cancelScheduledValues(now);
      gain.gain.setValueAtTime(Math.max(0.0001, gain.gain.value), now);
      gain.gain.linearRampToValueAtTime(0.0001, now + 0.12);
    } catch {
      // ignore
    }
  }

  fadeTimer = window.setTimeout(() => {
    fadeTimer = null;
    if (activeTrack !== null) return;
    activeSources.forEach((src) => {
      try {
        src.stop();
      } catch {
        // ignore if already ended
      }
      try {
        src.disconnect();
      } catch {
        // ignore
      }
    });
    activeSources.clear();
  }, 150);
}

export function startVibeTrack(trackId: VibeTrackId): void {
  if (trackId === 'none' || getMuted()) {
    stopVibeTrack();
    return;
  }

  const ctx = ensureAudioUnlocked();
  if (!ctx) return;

  // Cleanly stop previous loop timers without race-canceling new track
  if (loopTimer !== null) {
    window.clearInterval(loopTimer);
    loopTimer = null;
  }
  if (fadeTimer !== null) {
    window.clearTimeout(fadeTimer);
    fadeTimer = null;
  }
  activeSources.forEach((src) => {
    try {
      src.stop();
      src.disconnect();
    } catch {
      // ignore
    }
  });
  activeSources.clear();

  activeTrack = trackId;
  stepIndex = 0;
  setWeatherDucking(true);

  const { gain, filter } = ensureMasterBus(ctx);
  const now = ctx.currentTime;

  // Raised warm cutoffs (~1450–2200 Hz, Music Box clear at 3600 Hz) for phone speaker presence
  const cutoff =
    trackId === 'midnight_tape'
      ? 1450
      : trackId === 'music_box'
      ? 3600
      : trackId === 'matcha_chip'
      ? 2200
      : trackId === 'rooftop_pluck'
      ? 2150
      : trackId === 'amber_keys'
      ? 2100
      : 2050;
  filter.frequency.setValueAtTime(cutoff, now);

  gain.gain.cancelScheduledValues(now);
  gain.gain.setValueAtTime(Math.max(0.0001, gain.gain.value), now);
  gain.gain.linearRampToValueAtTime(volumePctToGain(userVolumePct), now + 0.22);

  if (trackId === 'rainy_rhodes') {
    // Warm mellow m7/maj7 electric piano chords at ~70 BPM
    const chords = [
      [53, 57, 60, 64, 67], // Fmaj9
      [52, 55, 59, 62],     // Em7
      [50, 53, 57, 60, 64], // Dm9
      [48, 52, 55, 59, 62], // Cmaj9
    ];
    const playStep = () => {
      if (activeTrack !== 'rainy_rhodes') return;
      const t = ctx.currentTime + 0.02;
      const c = chords[stepIndex % chords.length];
      playSoftChord(ctx, filter, c, t, 3.1, 0.175, 'sine', 0.035, 0.032);
      // Warm Rhodes bell harmonic on top note
      playSoftTone(ctx, filter, midiToFreq(c[c.length - 1] + 12), t + 0.14, 1.8, 0.058, 'triangle', 0.02);
      stepIndex++;
    };
    playStep();
    loopTimer = window.setInterval(playStep, 3420);
  } else if (trackId === 'midnight_tape') {
    // Soft detuned dreamy pad swells + vinyl crackle
    const pads = [
      [57, 60, 64, 67, 71], // Am9
      [53, 57, 60, 64, 69], // Fmaj7
      [50, 53, 57, 60, 64], // Dm9
      [52, 55, 59, 62, 66], // Em9
    ];
    const playStep = () => {
      if (activeTrack !== 'midnight_tape') return;
      const t = ctx.currentTime + 0.02;
      if (stepIndex % 4 === 0) {
        const p = pads[Math.floor(stepIndex / 4) % pads.length];
        playSoftChord(ctx, filter, p, t, 3.9, 0.145, 'triangle', 0.55, 0.038);
      }
      if (Math.random() < 0.72) {
        playVinylCrackle(ctx, filter, t + Math.random() * 0.6);
      }
      stepIndex++;
    };
    playStep();
    loopTimer = window.setInterval(playStep, 920);
  } else if (trackId === 'matcha_chip') {
    // Cozy triangle-wave lullaby arpeggio (warm low-pass, crisp on tiny speakers)
    const pattern = [
      60, 64, 67, 71, 67, 64,
      57, 60, 64, 67, 64, 60,
      53, 57, 60, 64, 60, 57,
      55, 59, 62, 65, 62, 59,
    ];
    const playStep = () => {
      if (activeTrack !== 'matcha_chip') return;
      const t = ctx.currentTime + 0.015;
      const note = pattern[stepIndex % pattern.length];
      playSoftTone(ctx, filter, midiToFreq(note), t, 0.42, 0.21, 'triangle', 0.012);
      if (stepIndex % 6 === 0) {
        playSoftTone(ctx, filter, midiToFreq(note - 12), t, 1.5, 0.16, 'sine', 0.025);
      }
      stepIndex++;
    };
    playStep();
    loopTimer = window.setInterval(playStep, 310);
  } else if (trackId === 'amber_keys') {
    // Relaxed dusk chord groove with soft brushed hat pulse
    const chords = [
      [55, 59, 62, 66], // Gmaj7
      [52, 55, 59, 62], // Em7
      [48, 52, 55, 59], // Cmaj7
      [50, 54, 57, 60], // D7
    ];
    const playStep = () => {
      if (activeTrack !== 'amber_keys') return;
      const t = ctx.currentTime + 0.015;
      const beat = stepIndex % 4;
      if (beat === 0) {
        const c = chords[Math.floor(stepIndex / 4) % chords.length];
        playSoftChord(ctx, filter, c, t, 1.65, 0.16, 'triangle', 0.025, 0.02);
      } else if (beat === 2) {
        const c = chords[Math.floor(stepIndex / 4) % chords.length];
        playSoftChord(ctx, filter, c.slice(1), t, 0.9, 0.12, 'sine', 0.02, 0.022);
      }
      if (beat === 1 || beat === 3) {
        playBrushHat(ctx, filter, t);
      }
      stepIndex++;
    };
    playStep();
    loopTimer = window.setInterval(playStep, 480);
  } else if (trackId === 'rooftop_pluck') {
    // Warm plucked acoustic-style notes
    const motif = [64, 0, 67, 71, 0, 69, 64, 0, 60, 0, 62, 64, 0, 67, 62, 0];
    const bass = [48, 0, 0, 0, 45, 0, 0, 0, 41, 0, 0, 0, 43, 0, 0, 0];
    const playStep = () => {
      if (activeTrack !== 'rooftop_pluck') return;
      const t = ctx.currentTime + 0.015;
      const idx = stepIndex % motif.length;
      if (motif[idx]) {
        playSoftTone(ctx, filter, midiToFreq(motif[idx]), t, 0.65, 0.22, 'triangle', 0.008);
        playSoftTone(ctx, filter, midiToFreq(motif[idx]), t, 0.45, 0.095, 'sine', 0.006);
      }
      if (bass[idx]) {
        playSoftTone(ctx, filter, midiToFreq(bass[idx]), t, 1.8, 0.185, 'sine', 0.02);
      }
      stepIndex++;
    };
    playStep();
    loopTimer = window.setInterval(playStep, 520);
  } else if (trackId === 'music_box') {
    // Delicate high sine chime melody with warm presence
    const chimes = [72, 76, 79, 83, 79, 76, 74, 79, 81, 79, 76, 72, 0, 74, 76, 71];
    const playStep = () => {
      if (activeTrack !== 'music_box') return;
      const t = ctx.currentTime + 0.015;
      const n = chimes[stepIndex % chimes.length];
      if (n) {
        playSoftTone(ctx, filter, midiToFreq(n), t, 1.35, 0.18, 'sine', 0.008);
        playSoftTone(ctx, filter, midiToFreq(n + 12), t, 0.6, 0.05, 'sine', 0.008);
      }
      stepIndex++;
    };
    playStep();
    loopTimer = window.setInterval(playStep, 600);
  }
}
