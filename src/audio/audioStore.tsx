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
import {
  RADIO_STATIONS,
  type AudioMode,
  type RadioStation,
  type RadioStatus,
} from './radioStations';
import type { AtmosphereMode } from '../lib/types';

const STORAGE_KEY = 'tiny_apts_audio_v1';
const FADE_STEPS = 16;
const AUTO_ADVANCE_FADE_MS = 500;
const MANUAL_PLAY_FADE_MS = 600;
const MANUAL_PAUSE_FADE_MS = 350;
const RADIO_ERROR_MESSAGE = 'Stream unavailable — try next station';

interface PersistedAudioPrefs {
  musicVolume: number;
  activeTrackId: string | null;
  activeStationId: string;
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

function updateMediaSession(
  title: string | null,
  artist: string,
  isPlayingAny: boolean
): void {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
  try {
    const ms = navigator.mediaSession;
    if (title && 'MediaMetadata' in window) {
      ms.metadata = new window.MediaMetadata({
        title,
        artist,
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
    activeStationId: RADIO_STATIONS[0].id,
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
    const savedStationId =
      typeof parsed.activeStationId === 'string' ? parsed.activeStationId : null;
    const validStation =
      RADIO_STATIONS.find((s) => s.id === savedStationId)?.id ?? defaults.activeStationId;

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
      activeStationId: validStation,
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
  audioMode: AudioMode;
  tracks: AudioTrack[];
  activeTrack: AudioTrack | null;
  radioStations: readonly RadioStation[];
  activeStation: RadioStation;
  radioStatus: RadioStatus;
  radioError: string | null;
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
  setAudioMode: (mode: AudioMode) => void;
  togglePlay: () => void;
  selectTrack: (trackId: string) => void;
  selectStation: (stationId: string) => void;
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
  // Always start in local 'tracks' mode so initial load stays instant with zero stream buffering
  const [audioMode, setAudioModeState] = useState<AudioMode>('tracks');
  const [musicVolume, setMusicVolumeState] = useState(initial.musicVolume);
  const [activeTrackId, setActiveTrackId] = useState<string | null>(initial.activeTrackId);
  const [activeStationId, setActiveStationId] = useState<string>(initial.activeStationId);
  const [radioStatus, setRadioStatus] = useState<RadioStatus>('idle');
  const [radioError, setRadioError] = useState<string | null>(null);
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
  const audioModeRef = useRef<AudioMode>('tracks');
  const enabledTracksRef = useRef<AudioTrack[]>(ENABLED_TRACKS);
  const activeTrackIdRef = useRef<string | null>(initial.activeTrackId);
  const activeStationIdRef = useRef<string>(initial.activeStationId);
  const radioStatusRef = useRef<RadioStatus>('idle');
  const radioShouldPlayRef = useRef<boolean>(false);
  const radioTriedFallbackRef = useRef<string | null>(null);
  const isRadioStoppingRef = useRef<boolean>(false);
  const radioRequestIdRef = useRef<number>(0);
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
  const radioAudioRef = useRef<HTMLAudioElement | null>(null);
  const radioCleanupRef = useRef<(() => void) | null>(null);
  const fadeTimerRef = useRef<number | null>(null);
  const retryTimerRef = useRef<number | null>(null);
  const retriedTrackRef = useRef<string | null>(null);

  useEffect(() => {
    savePrefs({
      musicVolume,
      activeTrackId,
      activeStationId,
      shuffle,
      muted,
      ambience,
      weatherSync,
      cracklePinned,
    });
  }, [
    musicVolume,
    activeTrackId,
    activeStationId,
    shuffle,
    muted,
    ambience,
    weatherSync,
    cracklePinned,
  ]);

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

  const activeStation = useMemo(
    () => RADIO_STATIONS.find((s) => s.id === activeStationId) ?? RADIO_STATIONS[0],
    [activeStationId]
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
    el.muted = mutedRef.current;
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
          current?.title ?? null,
          '',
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
            el.muted = mutedRef.current;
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

  const stopRadioElement = useCallback(
    (nextStatus: RadioStatus = 'idle', nextError: string | null = null) => {
      radioRequestIdRef.current += 1;
      radioShouldPlayRef.current = false;
      radioStatusRef.current = nextStatus;
      setRadioStatus(nextStatus);
      setRadioError(nextError);

      const el = radioAudioRef.current;
      if (el) {
        isRadioStoppingRef.current = true;
        try {
          el.pause();
          el.removeAttribute('src');
          el.load();
        } catch {
          // Ignore unload errors on older browsers
        }
        isRadioStoppingRef.current = false;
      }
    },
    []
  );

  const pauseLocalTrackImmediate = useCallback(() => {
    playRequestIdRef.current += 1;
    clearRetry();
    clearFade();
    shouldPlayRef.current = false;
    const el = audioRef.current;
    if (el) {
      isSwitchingRef.current = true;
      try {
        el.pause();
        el.volume = 0;
      } catch {
        // Ignore pause errors
      }
      isSwitchingRef.current = false;
    }
  }, [clearFade, clearRetry]);

  const startRadioStreamRef = useRef<
    | ((station: RadioStation, opts: { fromUserGesture: boolean; useFallback?: boolean }) => void)
    | null
  >(null);

  const ensureRadioAudioElement = useCallback((): HTMLAudioElement => {
    if (radioAudioRef.current) return radioAudioRef.current;

    const el = new Audio();
    // Explicitly omit crossOrigin so CORS-less Shoutcast/Icecast streams play reliably
    el.preload = 'none';
    el.loop = false;
    el.muted = mutedRef.current;
    el.volume = mutedRef.current ? 0 : musicVolumeRef.current;

    const handlePlaying = () => {
      if (isRadioStoppingRef.current || !radioShouldPlayRef.current) return;
      radioStatusRef.current = 'playing';
      setRadioStatus('playing');
      setRadioError(null);
      musicPlayingRef.current = true;
      setMusicPlaying(true);
      const station =
        RADIO_STATIONS.find((s) => s.id === activeStationIdRef.current) ?? RADIO_STATIONS[0];
      updateMediaSession(station.title, station.subtitle, !mutedRef.current);
    };

    const handleWaiting = () => {
      if (isRadioStoppingRef.current || !radioShouldPlayRef.current) return;
      radioStatusRef.current = 'connecting';
      setRadioStatus('connecting');
    };

    const handlePause = () => {
      if (isRadioStoppingRef.current) return;
      if (radioShouldPlayRef.current || audioModeRef.current === 'radio') {
        radioShouldPlayRef.current = false;
        radioStatusRef.current = 'idle';
        setRadioStatus('idle');
        musicPlayingRef.current = false;
        setMusicPlaying(false);
        const station =
          RADIO_STATIONS.find((s) => s.id === activeStationIdRef.current) ?? RADIO_STATIONS[0];
        updateMediaSession(
          station.title,
          station.subtitle,
          !mutedRef.current && isAnyAmbienceEnabled(ambienceRef.current)
        );
      }
    };

    const handleError = () => {
      if (isRadioStoppingRef.current || !radioShouldPlayRef.current) return;
      const station =
        RADIO_STATIONS.find((s) => s.id === activeStationIdRef.current) ?? RADIO_STATIONS[0];
      if (station.fallbackUrl && radioTriedFallbackRef.current !== station.id) {
        radioTriedFallbackRef.current = station.id;
        startRadioStreamRef.current?.(station, { fromUserGesture: false, useFallback: true });
        return;
      }
      radioTriedFallbackRef.current = null;
      stopRadioElement('error', RADIO_ERROR_MESSAGE);
      musicPlayingRef.current = false;
      setMusicPlaying(false);
      updateMediaSession(
        station.title,
        station.subtitle,
        !mutedRef.current && isAnyAmbienceEnabled(ambienceRef.current)
      );
    };

    el.addEventListener('playing', handlePlaying);
    el.addEventListener('waiting', handleWaiting);
    el.addEventListener('pause', handlePause);
    el.addEventListener('error', handleError);

    radioCleanupRef.current = () => {
      el.removeEventListener('playing', handlePlaying);
      el.removeEventListener('waiting', handleWaiting);
      el.removeEventListener('pause', handlePause);
      el.removeEventListener('error', handleError);
    };

    radioAudioRef.current = el;
    return el;
  }, [stopRadioElement]);

  const startRadioStream = useCallback(
    (station: RadioStation, opts: { fromUserGesture: boolean; useFallback?: boolean }) => {
      // Guarantee local tracks and live radio never overlap
      pauseLocalTrackImmediate();

      if (opts.fromUserGesture) {
        unlockAmbienceContext();
        radioTriedFallbackRef.current = null;
      }
      if (opts.fromUserGesture && mutedRef.current) {
        mutedRef.current = false;
        setMuted(false);
        syncAmbience(ambienceRef.current, false, true);
      }

      audioModeRef.current = 'radio';
      setAudioModeState('radio');
      activeStationIdRef.current = station.id;
      setActiveStationId(station.id);

      const el = ensureRadioAudioElement();
      const requestId = ++radioRequestIdRef.current;
      const streamUrl = opts.useFallback && station.fallbackUrl ? station.fallbackUrl : station.url;

      isRadioStoppingRef.current = true;
      try {
        el.pause();
        el.src = streamUrl;
        el.muted = mutedRef.current;
        el.volume = mutedRef.current ? 0 : musicVolumeRef.current;
        el.load();
      } catch {
        // Ignore load errors and handle below
      }
      isRadioStoppingRef.current = false;

      radioShouldPlayRef.current = true;
      radioStatusRef.current = 'connecting';
      setRadioStatus('connecting');
      setRadioError(null);
      musicPlayingRef.current = true;
      setMusicPlaying(true);
      updateMediaSession(station.title, station.subtitle, !mutedRef.current);

      const p = el.play();
      if (p && typeof p.then === 'function') {
        p.catch((err) => {
          if (requestId !== radioRequestIdRef.current || isRadioStoppingRef.current) return;
          if (isAbortError(err)) return;
          if (station.fallbackUrl && radioTriedFallbackRef.current !== station.id) {
            radioTriedFallbackRef.current = station.id;
            startRadioStreamRef.current?.(station, { fromUserGesture: false, useFallback: true });
            return;
          }
          radioTriedFallbackRef.current = null;
          stopRadioElement('error', RADIO_ERROR_MESSAGE);
          musicPlayingRef.current = false;
          setMusicPlaying(false);
          updateMediaSession(
            station.title,
            station.subtitle,
            !mutedRef.current && isAnyAmbienceEnabled(ambienceRef.current)
          );
        });
      }
    },
    [ensureRadioAudioElement, pauseLocalTrackImmediate, stopRadioElement]
  );

  startRadioStreamRef.current = startRadioStream;

  const getAdjacentStation = useCallback((currentId: string, dir: 1 | -1): RadioStation => {
    const idx = RADIO_STATIONS.findIndex((s) => s.id === currentId);
    const nextIdx = idx === -1 ? 0 : (idx + dir + RADIO_STATIONS.length) % RADIO_STATIONS.length;
    return RADIO_STATIONS[nextIdx];
  }, []);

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
      // Guarantee live radio stops and unloads before any local track plays
      stopRadioElement('idle', null);
      audioModeRef.current = 'tracks';
      setAudioModeState('tracks');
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
        el.muted = mutedRef.current;
        el.volume = 0;
        isSwitchingRef.current = false;
        updateMediaSession(
          track.title,
          '',
          !mutedRef.current && isAnyAmbienceEnabled(ambienceRef.current)
        );
        return;
      }

      shouldPlayRef.current = true;
      musicPlayingRef.current = true;
      setMusicPlaying(true);

      const targetVol = mutedRef.current ? 0 : musicVolumeRef.current;
      el.muted = mutedRef.current;
      el.volume = 0;
      updateMediaSession(track.title, '', !mutedRef.current);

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
            track.title,
            '',
            !mutedRef.current && isAnyAmbienceEnabled(ambienceRef.current)
          );
        });
      } else {
        isSwitchingRef.current = false;
        fadeAudioTo(el, targetVol, opts.fadeInMs);
      }
    },
    [clearFade, clearRetry, ensureAudioElement, fadeAudioTo, stopRadioElement]
  );

  startTrackRef.current = startTrackNow;

  const setAudioMode = useCallback(
    (nextMode: AudioMode) => {
      if (nextMode === audioModeRef.current) return;
      if (nextMode === 'radio') {
        pauseLocalTrackImmediate();
        musicPlayingRef.current = false;
        setMusicPlaying(false);
        radioStatusRef.current = 'idle';
        setRadioStatus('idle');
        setRadioError(null);
        audioModeRef.current = 'radio';
        setAudioModeState('radio');
        const station =
          RADIO_STATIONS.find((s) => s.id === activeStationIdRef.current) ?? RADIO_STATIONS[0];
        updateMediaSession(
          station.title,
          station.subtitle,
          !mutedRef.current && isAnyAmbienceEnabled(ambienceRef.current)
        );
      } else {
        stopRadioElement('idle', null);
        musicPlayingRef.current = false;
        setMusicPlaying(false);
        audioModeRef.current = 'tracks';
        setAudioModeState('tracks');
        const current =
          enabledTracksRef.current.find((t) => t.id === activeTrackIdRef.current) ??
          enabledTracksRef.current[0] ??
          null;
        updateMediaSession(
          current?.title ?? null,
          '',
          !mutedRef.current && isAnyAmbienceEnabled(ambienceRef.current)
        );
      }
    },
    [pauseLocalTrackImmediate, stopRadioElement]
  );

  const togglePlay = useCallback(() => {
    if (audioModeRef.current === 'radio') {
      unlockAmbienceContext();
      if (
        radioShouldPlayRef.current ||
        radioStatusRef.current === 'connecting' ||
        radioStatusRef.current === 'playing'
      ) {
        stopRadioElement('idle', null);
        musicPlayingRef.current = false;
        setMusicPlaying(false);
        const station =
          RADIO_STATIONS.find((s) => s.id === activeStationIdRef.current) ?? RADIO_STATIONS[0];
        updateMediaSession(
          station.title,
          station.subtitle,
          !mutedRef.current && isAnyAmbienceEnabled(ambienceRef.current)
        );
        return;
      }
      const station =
        RADIO_STATIONS.find((s) => s.id === activeStationIdRef.current) ?? RADIO_STATIONS[0];
      startRadioStream(station, { fromUserGesture: true });
      return;
    }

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
        current?.title ?? null,
        '',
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
  }, [clearRetry, fadeAudioTo, startRadioStream, startTrackNow, stopRadioElement]);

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

  const selectStation = useCallback(
    (stationId: string) => {
      const station = RADIO_STATIONS.find((s) => s.id === stationId);
      if (!station) return;
      startRadioStream(station, { fromUserGesture: true });
    },
    [startRadioStream]
  );

  const nextTrack = useCallback(() => {
    if (audioModeRef.current === 'radio') {
      const next = getAdjacentStation(activeStationIdRef.current, 1);
      if (radioShouldPlayRef.current || radioStatusRef.current === 'error') {
        startRadioStream(next, { fromUserGesture: true });
      } else {
        activeStationIdRef.current = next.id;
        setActiveStationId(next.id);
        setRadioError(null);
        updateMediaSession(
          next.title,
          next.subtitle,
          !mutedRef.current && isAnyAmbienceEnabled(ambienceRef.current)
        );
      }
      return;
    }

    const next = getAdjacentTrack(activeTrackIdRef.current, 1);
    if (!next) return;
    startTrackNow(next, {
      autoPlay: shouldPlayRef.current,
      fromUserGesture: true,
      unmuteIfNeeded: false,
      fadeInMs: AUTO_ADVANCE_FADE_MS,
    });
  }, [getAdjacentStation, getAdjacentTrack, startRadioStream, startTrackNow]);

  const prevTrack = useCallback(() => {
    if (audioModeRef.current === 'radio') {
      const prev = getAdjacentStation(activeStationIdRef.current, -1);
      if (radioShouldPlayRef.current || radioStatusRef.current === 'error') {
        startRadioStream(prev, { fromUserGesture: true });
      } else {
        activeStationIdRef.current = prev.id;
        setActiveStationId(prev.id);
        setRadioError(null);
        updateMediaSession(
          prev.title,
          prev.subtitle,
          !mutedRef.current && isAnyAmbienceEnabled(ambienceRef.current)
        );
      }
      return;
    }

    const prev = getAdjacentTrack(activeTrackIdRef.current, -1);
    if (!prev) return;
    startTrackNow(prev, {
      autoPlay: shouldPlayRef.current,
      fromUserGesture: true,
      unmuteIfNeeded: false,
      fadeInMs: AUTO_ADVANCE_FADE_MS,
    });
  }, [getAdjacentStation, getAdjacentTrack, startRadioStream, startTrackNow]);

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
      const radioEl = radioAudioRef.current;
      if (radioEl && !mutedRef.current) {
        radioEl.volume = clamped;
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
      el.muted = nextMuted;
      fadeAudioTo(
        el,
        nextMuted ? 0 : shouldPlayRef.current ? musicVolumeRef.current : 0,
        220
      );
    }
    const radioEl = radioAudioRef.current;
    if (radioEl) {
      radioEl.muted = nextMuted;
      radioEl.volume = nextMuted ? 0 : musicVolumeRef.current;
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
    if (audioMode === 'radio') {
      updateMediaSession(
        activeStation.title,
        activeStation.subtitle,
        !muted && (musicPlaying || anyAmbienceActive)
      );
    } else {
      updateMediaSession(
        activeTrack?.title ?? null,
        '',
        !muted && (musicPlaying || anyAmbienceActive)
      );
    }
  }, [activeStation, activeTrack, anyAmbienceActive, audioMode, musicPlaying, muted]);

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
      const canPlay = audioModeRef.current === 'radio' || enabledTracksRef.current.length > 0;
      if (canPlay && !musicPlayingRef.current) togglePlay();
    });
    bind('pause', () => {
      if (musicPlayingRef.current) togglePlay();
    });
    bind('previoustrack', prevTrack);
    bind('nexttrack', nextTrack);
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
      if (radioCleanupRef.current) {
        radioCleanupRef.current();
        radioCleanupRef.current = null;
      }
      if (radioAudioRef.current) {
        isRadioStoppingRef.current = true;
        radioAudioRef.current.pause();
        radioAudioRef.current.removeAttribute('src');
        radioAudioRef.current.load();
        radioAudioRef.current = null;
      }
      isSwitchingRef.current = false;
      isRadioStoppingRef.current = false;
      shouldPlayRef.current = false;
      radioShouldPlayRef.current = false;
      musicPlayingRef.current = false;
    };
  }, [clearFade, clearRetry]);

  const value = useMemo<AudioContextValue>(
    () => ({
      audioMode,
      tracks,
      activeTrack,
      radioStations: RADIO_STATIONS,
      activeStation,
      radioStatus,
      radioError,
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
      setAudioMode,
      togglePlay,
      selectTrack,
      selectStation,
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
      audioMode,
      tracks,
      activeTrack,
      activeStation,
      radioStatus,
      radioError,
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
      selectStation,
      setAudioMode,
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
