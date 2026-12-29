import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  DEFAULT_AMBIENCE_STATE,
  getAmbienceLoadStatus,
  subscribeAmbienceLoadStatus,
  syncAmbience,
  unlockAmbienceContext,
  type AmbienceLayerId,
  type AmbienceLayerLoadStatus,
  type AmbienceState,
} from './ambience';
import { ENABLED_TRACKS, type AudioTrack } from './tracks';
import type { AtmosphereMode } from '../lib/types';

const STORAGE_KEY = 'tiny_apts_audio_v1';
const FADE_STEPS = 16;
const AUTO_ADVANCE_FADE_MS = 500;
const MANUAL_PLAY_FADE_MS = 600;
const MANUAL_PAUSE_FADE_MS = 350;

interface PersistedAudioPrefs {
  musicVolume: number;
  activeTrackId: string | null;
  shuffle: boolean;
  muted: boolean;
  ambience: AmbienceState;
  weatherSync: boolean;
  cracklePinned: boolean;
}

function clamp01(v: number, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : fallback;
}

function formatDuration(seconds: number): string | undefined {
  if (!Number.isFinite(seconds) || seconds <= 0) return undefined;
  const totalSec = Math.round(seconds);
  const mins = Math.floor(totalSec / 60);
  const secs = String(totalSec % 60).padStart(2, '0');
  return `${mins}:${secs}`;
}

function isAnyAmbienceEnabled(state: AmbienceState): boolean {
  return (Object.keys(state) as AmbienceLayerId[]).some((k) => state[k].enabled);
}

function isAbortError(err: unknown): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    'name' in err &&
    (err as { name?: string }).name === 'AbortError'
  );
}

function updateMediaSession(track: AudioTrack | null, isPlayingAny: boolean): void {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
  try {
    const ms = navigator.mediaSession;
    if (track && 'MediaMetadata' in window) {
      ms.metadata = new window.MediaMetadata({
        title: track.title,
        artist: '',
        album: 'Tiny Apartments',
        artwork: [
          {
            src: '/icons/icon-192-v2.png',
            sizes: '192x192',
            type: 'image/png',
          },
        ],
      });
    }
    ms.playbackState = isPlayingAny ? 'playing' : 'paused';
  } catch {
    // Ignore MediaSession errors on older browsers
  }
}

function loadPrefs(): PersistedAudioPrefs {
  const defaults: PersistedAudioPrefs = {
    musicVolume: 0.75,
    activeTrackId: ENABLED_TRACKS[0]?.id ?? null,
    shuffle: false,
    muted: false,
    ambience: {
      rain: { ...DEFAULT_AMBIENCE_STATE.rain },
      storm: { ...DEFAULT_AMBIENCE_STATE.storm },
      wind: { ...DEFAULT_AMBIENCE_STATE.wind },
      crackle: { ...DEFAULT_AMBIENCE_STATE.crackle },
    },
    weatherSync: true,
    cracklePinned: false,
  };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<PersistedAudioPrefs>;
    const savedId = typeof parsed.activeTrackId === 'string' ? parsed.activeTrackId : null;
    const validTrack = ENABLED_TRACKS.find((t) => t.id === savedId)?.id ?? defaults.activeTrackId;

    const readLayer = (id: AmbienceLayerId) => {
      const candidate = parsed.ambience?.[id];
      return {
        enabled: Boolean(candidate?.enabled),
        volume: clamp01(candidate?.volume ?? NaN, DEFAULT_AMBIENCE_STATE[id].volume),
      };
    };

    return {
      musicVolume: clamp01(parsed.musicVolume ?? NaN, defaults.musicVolume),
      activeTrackId: validTrack,
      shuffle: Boolean(parsed.shuffle),
      muted: Boolean(parsed.muted),
      ambience: {
        rain: readLayer('rain'),
        storm: readLayer('storm'),
        wind: readLayer('wind'),
        crackle: readLayer('crackle'),
      },
      weatherSync: typeof parsed.weatherSync === 'boolean' ? parsed.weatherSync : true,
      cracklePinned: typeof parsed.cracklePinned === 'boolean' ? parsed.cracklePinned : false,
    };
  } catch {
    return defaults;
  }
}

function savePrefs(prefs: PersistedAudioPrefs): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

export interface AudioContextValue {
  tracks: AudioTrack[];
  activeTrack: AudioTrack | null;
  musicPlaying: boolean;
  musicVolume: number;
  shuffle: boolean;
  muted: boolean;
  ambience: AmbienceState;
  layerLoadStatus: Record<AmbienceLayerId, AmbienceLayerLoadStatus>;
  weatherSync: boolean;
  cracklePinned: boolean;
  anyAmbienceActive: boolean;
  anySoundActive: boolean;
  drawerOpen: boolean;
  setDrawerOpen: (open: boolean) => void;
  togglePlay: () => void;
  selectTrack: (trackId: string) => void;
  nextTrack: () => void;
  prevTrack: () => void;
  toggleShuffle: () => void;
  setMusicVolume: (volume: number) => void;
  toggleMuteAll: () => void;
  quickToggleActive: () => void;
  toggleAmbienceLayer: (id: AmbienceLayerId) => void;
  setAmbienceVolume: (id: AmbienceLayerId, volume: number) => void;
  applyWeatherPreset: (weather: AtmosphereMode) => void;
  setWeatherSync: (enabled: boolean, currentWeather?: AtmosphereMode) => void;
}

const AudioStoreContext = createContext<AudioContextValue | null>(null);

export function AudioProvider({ children }: { children: ReactNode }) {
  const initial = useMemo(() => loadPrefs(), []);
  const [musicVolume, setMusicVolumeState] = useState(initial.musicVolume);
  const [activeTrackId, setActiveTrackId] = useState<string | null>(initial.activeTrackId);
  const [shuffle, setShuffle] = useState(initial.shuffle);
  const [muted, setMuted] = useState(initial.muted);
  const [ambience, setAmbience] = useState<AmbienceState>(initial.ambience);
  const [layerLoadStatus, setLayerLoadStatus] = useState<
    Record<AmbienceLayerId, AmbienceLayerLoadStatus>
  >(() => getAmbienceLoadStatus());
  const [weatherSync, setWeatherSyncState] = useState<boolean>(initial.weatherSync);
  const [cracklePinned, setCracklePinned] = useState<boolean>(initial.cracklePinned);
  const [musicPlaying, setMusicPlaying] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [loadedDurations, setLoadedDurations] = useState<Record<string, string>>({});

  // Persistent refs kept synchronously in sync with state so DOM events never read stale closures
  const enabledTracksRef = useRef<AudioTrack[]>(ENABLED_TRACKS);
  const activeTrackIdRef = useRef<string | null>(initial.activeTrackId);
  const shuffleRef = useRef<boolean>(initial.shuffle);
  const musicVolumeRef = useRef<number>(initial.musicVolume);
  const mutedRef = useRef<boolean>(initial.muted);
  const ambienceRef = useRef<AmbienceState>(initial.ambience);
  const weatherSyncRef = useRef<boolean>(initial.weatherSync);
  const cracklePinnedRef = useRef<boolean>(initial.cracklePinned);
  const currentWeatherRef = useRef<AtmosphereMode | null>(null);
  const musicPlayingRef = useRef<boolean>(false);
  const shouldPlayRef = useRef<boolean>(false);
  const isSwitchingRef = useRef<boolean>(false);
  const playRequestIdRef = useRef<number>(0);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioCleanupRef = useRef<(() => void) | null>(null);
  const fadeTimerRef = useRef<number | null>(null);
  const retryTimerRef = useRef<number | null>(null);
  const retriedTrackRef = useRef<string | null>(null);

  useEffect(() => {
    savePrefs({
      musicVolume,
      activeTrackId,
      shuffle,
      muted,
      ambience,
      weatherSync,
      cracklePinned,
    });
  }, [musicVolume, activeTrackId, shuffle, muted, ambience, weatherSync, cracklePinned]);

  useEffect(() => subscribeAmbienceLoadStatus(setLayerLoadStatus), []);

  const tracks = useMemo(
    () =>
      ENABLED_TRACKS.map((t) => {
        const dynamicDur = loadedDurations[t.id];
        return dynamicDur && !t.duration ? { ...t, duration: dynamicDur } : t;
      }),
    [loadedDurations]
  );

  const activeTrack = useMemo(
    () => tracks.find((t) => t.id === activeTrackId) ?? tracks[0] ?? null,
    [tracks, activeTrackId]
  );

  const clearFade = useCallback(() => {
    if (fadeTimerRef.current !== null) {
      window.clearInterval(fadeTimerRef.current);
      fadeTimerRef.current = null;
    }
  }, []);

  const clearRetry = useCallback(() => {
    if (retryTimerRef.current !== null) {
      window.clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
  }, []);

  const fadeAudioTo = useCallback(
    (el: HTMLAudioElement, targetVol: number, durationMs: number, onDone?: () => void) => {
      clearFade();
      const safeTarget = clamp01(targetVol, 0);
      const startVol = clamp01(el.volume, 0);
      if (durationMs <= 40 || Math.abs(safeTarget - startVol) < 0.01) {
        el.volume = safeTarget;
        onDone?.();
        return;
      }
      const stepMs = Math.max(20, Math.round(durationMs / FADE_STEPS));
      let step = 0;
      fadeTimerRef.current = window.setInterval(() => {
        step += 1;
        const t = Math.min(1, step / FADE_STEPS);
        el.volume = Math.max(0, Math.min(1, startVol + (safeTarget - startVol) * t));
        if (t >= 1) {
          clearFade();
          onDone?.();
        }
      }, stepMs);
    },
    [clearFade]
  );

  const getAdjacentTrack = useCallback((currentId: string | null, dir: 1 | -1): AudioTrack | null => {
    const list = enabledTracksRef.current;
    if (list.length === 0) return null;
    if (list.length === 1) return list[0];

    const currentIndex = list.findIndex((t) => t.id === currentId);
    if (shuffleRef.current) {
      const pool =
        currentIndex >= 0 ? list.filter((_, idx) => idx !== currentIndex) : list.slice();
      return pool[Math.floor(Math.random() * pool.length)] ?? list[0];
    }

    const nextIndex =
      currentIndex === -1 ? 0 : (currentIndex + dir + list.length) % list.length;
    return list[nextIndex];
  }, []);

  const startTrackRef = useRef<
    | ((
        track: AudioTrack,
        opts: {
          autoPlay: boolean;
          fromUserGesture: boolean;
          unmuteIfNeeded: boolean;
          fadeInMs: number;
        }
      ) => void)
    | null
  >(null);

  const ensureAudioElement = useCallback((): HTMLAudioElement => {
    if (audioRef.current) return audioRef.current;

    const el = new Audio();
    el.loop = false;
    el.preload = 'none';
    el.volume = 0;

    const handleLoadedMetadata = () => {
      const trackId = el.getAttribute('data-track-id');
      const formatted = formatDuration(el.duration);
      if (trackId && formatted) {
        setLoadedDurations((prev) =>
          prev[trackId] === formatted ? prev : { ...prev, [trackId]: formatted }
        );
      }
    };

    const handlePause = () => {
      // Ignore transient pauses caused by track endings or programmatic src swaps
      if (el.ended || isSwitchingRef.current) return;
      if (shouldPlayRef.current || musicPlayingRef.current) {
        shouldPlayRef.current = false;
        musicPlayingRef.current = false;
        setMusicPlaying(false);
        const current =
          enabledTracksRef.current.find((t) => t.id === activeTrackIdRef.current) ?? null;
        updateMediaSession(
          current,
          !mutedRef.current && isAnyAmbienceEnabled(ambienceRef.current)
        );
      }
    };

    const handleEnded = () => {
      // Advance immediately and synchronously — never delay on setTimeout fade-out
      // and never touch AudioContext / ambience.
      if (!shouldPlayRef.current) return;
      const next = getAdjacentTrack(activeTrackIdRef.current, 1);
      if (next && startTrackRef.current) {
        startTrackRef.current(next, {
          autoPlay: true,
          fromUserGesture: false,
          unmuteIfNeeded: false,
          fadeInMs: AUTO_ADVANCE_FADE_MS,
        });
      } else {
        shouldPlayRef.current = false;
        musicPlayingRef.current = false;
        setMusicPlaying(false);
      }
    };

    const handleError = () => {
      if (!shouldPlayRef.current || isSwitchingRef.current) return;
      const currentId = activeTrackIdRef.current;
      const current = enabledTracksRef.current.find((t) => t.id === currentId);
      if (!current) return;

      const skipToNext = () => {
        const skip = getAdjacentTrack(current.id, 1);
        if (skip && skip.id !== current.id && startTrackRef.current) {
          startTrackRef.current(skip, {
            autoPlay: true,
            fromUserGesture: false,
            unmuteIfNeeded: false,
            fadeInMs: AUTO_ADVANCE_FADE_MS,
          });
        } else {
          shouldPlayRef.current = false;
          musicPlayingRef.current = false;
          setMusicPlaying(false);
        }
      };

      if (retriedTrackRef.current !== current.id) {
        retriedTrackRef.current = current.id;
        clearRetry();
        retryTimerRef.current = window.setTimeout(() => {
          retryTimerRef.current = null;
          if (!shouldPlayRef.current || activeTrackIdRef.current !== current.id) return;
          isSwitchingRef.current = true;
          try {
            el.load();
            el.volume = 0;
            const p = el.play();
            if (p && typeof p.then === 'function') {
              p.then(() => {
                isSwitchingRef.current = false;
                retriedTrackRef.current = null;
                fadeAudioTo(
                  el,
                  mutedRef.current ? 0 : musicVolumeRef.current,
                  AUTO_ADVANCE_FADE_MS
                );
              }).catch((err) => {
                isSwitchingRef.current = false;
                if (isAbortError(err)) return;
                skipToNext();
              });
            } else {
              isSwitchingRef.current = false;
            }
          } catch {
            isSwitchingRef.current = false;
            skipToNext();
          }
        }, 900);
      } else {
        retriedTrackRef.current = null;
        skipToNext();
      }
    };

    el.addEventListener('loadedmetadata', handleLoadedMetadata);
    el.addEventListener('pause', handlePause);
    el.addEventListener('ended', handleEnded);
    el.addEventListener('error', handleError);

    audioCleanupRef.current = () => {
      el.removeEventListener('loadedmetadata', handleLoadedMetadata);
      el.removeEventListener('pause', handlePause);
      el.removeEventListener('ended', handleEnded);
      el.removeEventListener('error', handleError);
    };

    audioRef.current = el;
    return el;
  }, [clearRetry, fadeAudioTo, getAdjacentTrack]);

  const startTrackNow = useCallback(
    (
      track: AudioTrack,
      opts: {
        autoPlay: boolean;
        fromUserGesture: boolean;
        unmuteIfNeeded: boolean;
        fadeInMs: number;
      }
    ) => {
      if (!track.enabled) return;
      clearRetry();
      clearFade();

      // Only touch AudioContext / ambience on explicit user gestures (never on MP3 end/switch)
      if (opts.fromUserGesture) {
        unlockAmbienceContext();
      }
      if (opts.unmuteIfNeeded && mutedRef.current) {
        mutedRef.current = false;
        setMuted(false);
        syncAmbience(ambienceRef.current, false, true);
      }

      const el = ensureAudioElement();
      const requestId = ++playRequestIdRef.current;
      const needsLoad = el.getAttribute('data-track-id') !== track.id || !el.src;

      activeTrackIdRef.current = track.id;
      setActiveTrackId(track.id);

      isSwitchingRef.current = true;
      el.loop = false;

      if (needsLoad) {
        el.setAttribute('data-track-id', track.id);
        el.src = track.src;
        el.load();
      }

      if (!opts.autoPlay) {
        shouldPlayRef.current = false;
        musicPlayingRef.current = false;
        setMusicPlaying(false);
        el.volume = 0;
        isSwitchingRef.current = false;
        updateMediaSession(
          track,
          !mutedRef.current && isAnyAmbienceEnabled(ambienceRef.current)
        );
        return;
      }

      shouldPlayRef.current = true;
      musicPlayingRef.current = true;
      setMusicPlaying(true);

      const targetVol = mutedRef.current ? 0 : musicVolumeRef.current;
      el.volume = 0;
      updateMediaSession(track, !mutedRef.current);

      const p = el.play();
      if (p && typeof p.then === 'function') {
        p.then(() => {
          if (requestId !== playRequestIdRef.current) return;
          isSwitchingRef.current = false;
          retriedTrackRef.current = null;
          fadeAudioTo(el, mutedRef.current ? 0 : musicVolumeRef.current, opts.fadeInMs);
        }).catch((err) => {
          if (requestId !== playRequestIdRef.current) return;
          isSwitchingRef.current = false;
          // Fast manual skips abort the prior play promise — ignore silently
          if (isAbortError(err)) return;
          shouldPlayRef.current = false;
          musicPlayingRef.current = false;
          setMusicPlaying(false);
          updateMediaSession(
            track,
            !mutedRef.current && isAnyAmbienceEnabled(ambienceRef.current)
          );
        });
      } else {
        isSwitchingRef.current = false;
        fadeAudioTo(el, targetVol, opts.fadeInMs);
      }
    },
    [clearFade, clearRetry, ensureAudioElement, fadeAudioTo]
  );

  startTrackRef.current = startTrackNow;

  const togglePlay = useCallback(() => {
    if (enabledTracksRef.current.length === 0) return;
    unlockAmbienceContext();

    if (shouldPlayRef.current) {
      shouldPlayRef.current = false;
      musicPlayingRef.current = false;
      setMusicPlaying(false);
      clearRetry();
      const el = audioRef.current;
      if (el) {
        isSwitchingRef.current = true;
        fadeAudioTo(el, 0, MANUAL_PAUSE_FADE_MS, () => {
          if (!shouldPlayRef.current) {
            el.pause();
          }
          isSwitchingRef.current = false;
        });
      }
      const current =
        enabledTracksRef.current.find((t) => t.id === activeTrackIdRef.current) ?? null;
      updateMediaSession(
        current,
        !mutedRef.current && isAnyAmbienceEnabled(ambienceRef.current)
      );
      return;
    }

    const target =
      enabledTracksRef.current.find((t) => t.id === activeTrackIdRef.current) ??
      enabledTracksRef.current[0];
    if (target) {
      startTrackNow(target, {
        autoPlay: true,
        fromUserGesture: true,
        unmuteIfNeeded: true,
        fadeInMs: MANUAL_PLAY_FADE_MS,
      });
    }
  }, [clearRetry, fadeAudioTo, startTrackNow]);

  const selectTrack = useCallback(
    (trackId: string) => {
      const target = enabledTracksRef.current.find((t) => t.id === trackId);
      if (!target) return;
      startTrackNow(target, {
        autoPlay: true,
        fromUserGesture: true,
        unmuteIfNeeded: true,
        fadeInMs: AUTO_ADVANCE_FADE_MS,
      });
    },
    [startTrackNow]
  );

  const nextTrack = useCallback(() => {
    const next = getAdjacentTrack(activeTrackIdRef.current, 1);
    if (!next) return;
    startTrackNow(next, {
      autoPlay: shouldPlayRef.current,
      fromUserGesture: true,
      unmuteIfNeeded: false,
      fadeInMs: AUTO_ADVANCE_FADE_MS,
    });
  }, [getAdjacentTrack, startTrackNow]);

  const prevTrack = useCallback(() => {
    const prev = getAdjacentTrack(activeTrackIdRef.current, -1);
    if (!prev) return;
    startTrackNow(prev, {
      autoPlay: shouldPlayRef.current,
      fromUserGesture: true,
      unmuteIfNeeded: false,
      fadeInMs: AUTO_ADVANCE_FADE_MS,
    });
  }, [getAdjacentTrack, startTrackNow]);

  const toggleShuffle = useCallback(() => {
    const next = !shuffleRef.current;
    shuffleRef.current = next;
    setShuffle(next);
  }, []);

  const setMusicVolume = useCallback(
    (vol: number) => {
      const clamped = clamp01(vol, 0.75);
      musicVolumeRef.current = clamped;
      setMusicVolumeState(clamped);
      const el = audioRef.current;
      if (el && !mutedRef.current && shouldPlayRef.current) {
        clearFade();
        el.volume = clamped;
      }
    },
    [clearFade]
  );

  const toggleMuteAll = useCallback(() => {
    const nextMuted = !mutedRef.current;
    mutedRef.current = nextMuted;
    setMuted(nextMuted);
    syncAmbience(ambienceRef.current, nextMuted, !nextMuted);
    const el = audioRef.current;
    if (el) {
      fadeAudioTo(
        el,
        nextMuted ? 0 : shouldPlayRef.current ? musicVolumeRef.current : 0,
        220
      );
    }
  }, [fadeAudioTo]);

  const toggleAmbienceLayer = useCallback((id: AmbienceLayerId) => {
    const curr = ambienceRef.current;
    const nextLayer = { ...curr[id], enabled: !curr[id].enabled };
    const nextState: AmbienceState = { ...curr, [id]: nextLayer };
    ambienceRef.current = nextState;

    // Unlock AudioContext synchronously inside the tap handler before React state flushes
    if (nextLayer.enabled) {
      unlockAmbienceContext();
    }

    setAmbience(nextState);

    // Option A: manual toggle of crackle pins it so future SNOW presets respect the user's choice
    if (id === 'crackle' && !cracklePinnedRef.current) {
      cracklePinnedRef.current = true;
      setCracklePinned(true);
    }

    const shouldUnmute = nextLayer.enabled && mutedRef.current;
    if (shouldUnmute) {
      mutedRef.current = false;
      setMuted(false);
    }
    syncAmbience(nextState, shouldUnmute ? false : mutedRef.current, true);
  }, []);

  const setAmbienceVolume = useCallback((id: AmbienceLayerId, volume: number) => {
    const clamped = clamp01(volume, DEFAULT_AMBIENCE_STATE[id].volume);
    const curr = ambienceRef.current;
    const nextState: AmbienceState = { ...curr, [id]: { ...curr[id], volume: clamped } };
    ambienceRef.current = nextState;
    setAmbience(nextState);
    syncAmbience(nextState, mutedRef.current, nextState[id].enabled);
  }, []);

  const applyWeatherPreset = useCallback((weather: AtmosphereMode) => {
    currentWeatherRef.current = weather;
    if (!weatherSyncRef.current) return;

    const curr = ambienceRef.current;
    const nextState: AmbienceState = {
      rain: { ...curr.rain },
      storm: { ...curr.storm },
      wind: { ...curr.wind },
      crackle: { ...curr.crackle },
    };

    switch (weather) {
      case 'RAIN':
        nextState.rain.enabled = true;
        nextState.storm.enabled = false;
        nextState.wind.enabled = false;
        break;
      case 'STORM':
        nextState.storm.enabled = true;
        nextState.rain.enabled = false;
        nextState.wind.enabled = false;
        break;
      case 'SNOW':
        nextState.wind.enabled = true;
        nextState.rain.enabled = false;
        nextState.storm.enabled = false;
        if (!cracklePinnedRef.current) {
          nextState.crackle.enabled = true;
        }
        break;
      case 'DAY':
      case 'DUSK':
      case 'NIGHT':
      default:
        nextState.rain.enabled = false;
        nextState.storm.enabled = false;
        nextState.wind.enabled = false;
        break;
    }

    ambienceRef.current = nextState;
    setAmbience(nextState);

    // Strictly respect MUTE ALL and avoid pre-gesture AudioContext/fetch on initial mount
    if (!mutedRef.current) {
      const hasGesture =
        typeof navigator !== 'undefined' &&
        'userActivation' in navigator &&
        Boolean((navigator as Navigator & { userActivation?: { isActive?: boolean } }).userActivation?.isActive);
      syncAmbience(nextState, false, hasGesture);
    }
  }, []);

  const setWeatherSync = useCallback(
    (enabled: boolean, currentWeather?: AtmosphereMode) => {
      const wasEnabled = weatherSyncRef.current;
      weatherSyncRef.current = enabled;
      setWeatherSyncState(enabled);
      if (currentWeather) {
        currentWeatherRef.current = currentWeather;
      }
      if (!wasEnabled && enabled) {
        const targetWeather = currentWeather ?? currentWeatherRef.current;
        if (targetWeather) {
          applyWeatherPreset(targetWeather);
        }
      }
    },
    [applyWeatherPreset]
  );

  const anyAmbienceActive = useMemo(
    () => isAnyAmbienceEnabled(ambience),
    [ambience]
  );

  const anySoundActive = !muted && (musicPlaying || anyAmbienceActive);

  const quickToggleActive = useCallback(() => {
    if (mutedRef.current || musicPlayingRef.current || isAnyAmbienceEnabled(ambienceRef.current)) {
      toggleMuteAll();
    } else {
      setDrawerOpen(true);
    }
  }, [toggleMuteAll]);

  // Keep Media Session metadata & playbackState synced with React state
  useEffect(() => {
    updateMediaSession(activeTrack, !muted && (musicPlaying || anyAmbienceActive));
  }, [activeTrack, anyAmbienceActive, musicPlaying, muted]);

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    const ms = navigator.mediaSession;
    const bind = (action: MediaSessionAction, handler: MediaSessionActionHandler | null) => {
      try {
        ms.setActionHandler(action, handler);
      } catch {
        // Unsupported action handler
      }
    };
    bind('play', () => {
      if (enabledTracksRef.current.length > 0 && !shouldPlayRef.current) togglePlay();
    });
    bind('pause', () => {
      if (shouldPlayRef.current) togglePlay();
    });
    bind('previoustrack', enabledTracksRef.current.length > 0 ? prevTrack : null);
    bind('nexttrack', enabledTracksRef.current.length > 0 ? nextTrack : null);
    return () => {
      bind('play', null);
      bind('pause', null);
      bind('previoustrack', null);
      bind('nexttrack', null);
    };
  }, [nextTrack, prevTrack, togglePlay]);

  useEffect(() => {
    return () => {
      clearFade();
      clearRetry();
      if (audioCleanupRef.current) {
        audioCleanupRef.current();
        audioCleanupRef.current = null;
      }
      if (audioRef.current) {
        isSwitchingRef.current = true;
        audioRef.current.pause();
        audioRef.current.src = '';
        audioRef.current = null;
      }
      isSwitchingRef.current = false;
      shouldPlayRef.current = false;
      musicPlayingRef.current = false;
    };
  }, [clearFade, clearRetry]);

  const value = useMemo<AudioContextValue>(
    () => ({
      tracks,
      activeTrack,
      musicPlaying,
      musicVolume,
      shuffle,
      muted,
      ambience,
      layerLoadStatus,
      weatherSync,
      cracklePinned,
      anyAmbienceActive,
      anySoundActive,
      drawerOpen,
      setDrawerOpen,
      togglePlay,
      selectTrack,
      nextTrack,
      prevTrack,
      toggleShuffle,
      setMusicVolume,
      toggleMuteAll,
      quickToggleActive,
      toggleAmbienceLayer,
      setAmbienceVolume,
      applyWeatherPreset,
      setWeatherSync,
    }),
    [
      tracks,
      activeTrack,
      ambience,
      layerLoadStatus,
      weatherSync,
      cracklePinned,
      anyAmbienceActive,
      anySoundActive,
      drawerOpen,
      musicPlaying,
      musicVolume,
      muted,
      nextTrack,
      prevTrack,
      quickToggleActive,
      selectTrack,
      setAmbienceVolume,
      setMusicVolume,
      shuffle,
      toggleAmbienceLayer,
      toggleMuteAll,
      togglePlay,
      toggleShuffle,
      applyWeatherPreset,
      setWeatherSync,
    ]
  );

  return <AudioStoreContext.Provider value={value}>{children}</AudioStoreContext.Provider>;
}

export function useAudio(): AudioContextValue {
  const ctx = useContext(AudioStoreContext);
  if (!ctx) throw new Error('useAudio must be used inside <AudioProvider>');
  return ctx;
}
