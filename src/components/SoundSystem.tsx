import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { AMBIENCE_LAYERS, type AmbienceLayerId } from '../audio/ambience';
import { useAudio } from '../audio/audioStore';
import type { AtmosphereMode } from '../lib/types';
import { getSpriteUrl, SPRITE_MANIFEST } from '../sprites/manifest';

export type AudioIconName =
  | 'play'
  | 'pause'
  | 'next'
  | 'prev'
  | 'shuffle'
  | 'mute'
  | 'unmute'
  | 'mixer'
  | 'rain'
  | 'storm'
  | 'wind'
  | 'crackle';

const CONTROL_SPRITE_MAP: Partial<
  Record<AudioIconName, { id: 'audio_controls' | 'ambience_icons'; frame: number; flipX?: boolean }>
> = {
  play: { id: 'audio_controls', frame: 0 },
  pause: { id: 'audio_controls', frame: 1 },
  next: { id: 'audio_controls', frame: 2 },
  prev: { id: 'audio_controls', frame: 2, flipX: true },
  shuffle: { id: 'audio_controls', frame: 3 },
  unmute: { id: 'audio_controls', frame: 4 },
  mute: { id: 'audio_controls', frame: 5 },
  mixer: { id: 'audio_controls', frame: 6 },
  rain: { id: 'ambience_icons', frame: 0 },
  storm: { id: 'ambience_icons', frame: 1 },
  wind: { id: 'ambience_icons', frame: 2 },
  crackle: { id: 'ambience_icons', frame: 3 },
};

/**
 * Centralized control icon wrapper backed exclusively by audio_controls.png (112×16, 7f)
 * and ambience_icons.png (64×16, 4f) at crisp 1× (16×16) integer scaling.
 * Keeps a fixed-size transparent box on error so legacy icons never flash.
 */
function AudioIcon({
  name,
  scale = 1,
}: {
  name: AudioIconName;
  className?: string;
  scale?: 1 | 2;
}) {
  const [failed, setFailed] = useState(false);
  const mapping = CONTROL_SPRITE_MAP[name];

  if (!mapping) return null;

  const meta = SPRITE_MANIFEST[mapping.id];
  const displayW = meta.width * scale;
  const displayH = meta.height * scale;

  if (!meta.enabled || failed || mapping.frame >= meta.frames) {
    return (
      <span
        className="inline-block shrink-0 select-none"
        style={{ width: `${displayW}px`, height: `${displayH}px` }}
        aria-hidden="true"
      />
    );
  }

  const sheetW = meta.width * meta.frames * scale;
  const src = getSpriteUrl(meta.path);
  return (
    <span
      className="inline-block shrink-0 pixel-art select-none"
      aria-hidden="true"
      style={{
        width: `${displayW}px`,
        height: `${displayH}px`,
        backgroundImage: `url('${src}')`,
        backgroundRepeat: 'no-repeat',
        backgroundSize: `${sheetW}px ${displayH}px`,
        backgroundPosition: `${-mapping.frame * displayW}px 0px`,
        transform: mapping.flipX ? 'scaleX(-1)' : undefined,
        imageRendering: 'pixelated',
      }}
    >
      <img src={src} alt="" className="hidden" onError={() => setFailed(true)} />
    </span>
  );
}

const LAYER_DOT_COLORS: Record<AmbienceLayerId, string> = {
  rain: '#6CA6CD',
  storm: '#9B8EC4',
  wind: '#88B89A',
  crackle: '#E8924A',
};

/**
 * Animated cassette/player deck sprite (deck_player.png, 64×16 = 4× 16×16 frames)
 * rendered at crisp 2× (32×32px). Frame 0 when paused/idle or reduced motion;
 * loops cleanly through Frames 1–3 (~220ms/frame) while music is playing.
 */
function DeckPlayerSprite({ playing }: { playing: boolean }) {
  const [failed, setFailed] = useState(false);
  const meta = SPRITE_MANIFEST.deck_player;
  const displayW = meta.width * 2;
  const displayH = meta.height * 2;

  if (!meta.enabled || failed) {
    return (
      <span
        className="inline-block shrink-0 select-none"
        style={{ width: `${displayW}px`, height: `${displayH}px` }}
        aria-hidden="true"
      />
    );
  }

  const sheetW = meta.width * meta.frames * 2;
  const src = getSpriteUrl(meta.path);

  return (
    <span
      className={`inline-block shrink-0 pixel-art select-none ${playing ? 'animate-deck-player' : ''}`}
      aria-hidden="true"
      style={{
        width: `${displayW}px`,
        height: `${displayH}px`,
        backgroundImage: `url('${src}')`,
        backgroundRepeat: 'no-repeat',
        backgroundSize: `${sheetW}px ${displayH}px`,
        backgroundPositionX: playing ? undefined : '0px',
        backgroundPositionY: '0px',
        imageRendering: 'pixelated',
      }}
    >
      <img src={src} alt="" className="hidden" onError={() => setFailed(true)} />
    </span>
  );
}

/**
 * Slim shelf-matched collapsed bottom audio bar:
 *   [Retro Recessed Display] [Play/Pause] [Next] [Mixer]
 * Fits comfortably on 360–412px mobile screens with zero horizontal overflow.
 */
export function SoundSystemPill({
  onDrawerOpenChange,
}: {
  onDrawerOpenChange?: (open: boolean) => void;
} = {}) {
  const {
    audioMode,
    tracks,
    activeTrack,
    activeStation,
    radioStatus,
    musicPlaying,
    muted,
    ambience,
    drawerOpen,
    setDrawerOpen,
    togglePlay,
    nextTrack,
  } = useAudio();
  const updateDrawerOpen = onDrawerOpenChange ?? setDrawerOpen;

  const isRadio = audioMode === 'radio';
  const canPlay = isRadio || tracks.length > 0;
  const displayTitle = isRadio
    ? activeStation.title
    : activeTrack
    ? activeTrack.title
    : 'RADIO';
  const deckPlaying = musicPlaying && !muted;

  return (
    <div
      className="relative z-30 shrink-0 bg-[#EFE7D4] border-t-2 border-[#1C1917] px-2 pt-1.5 flex items-center gap-1.5"
      style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 0.375rem)' }}
      aria-label="Sound system controls"
    >
      {/* Left: Retro recessed espresso display */}
      <button
        type="button"
        onClick={() => updateDrawerOpen(!drawerOpen)}
        aria-label="Open Sound System mixer"
        className="min-w-0 flex-1 bg-[#2A241E] border-2 border-[#1C1917] shadow-[inset_0_2px_0_rgba(0,0,0,0.45)] px-1.5 py-0.5 min-h-[40px] flex items-center justify-between gap-1.5 text-left cursor-pointer active:translate-y-[1px] transition-transform"
      >
        <div className="min-w-0 flex-1 flex items-center gap-2">
          <DeckPlayerSprite playing={deckPlaying} />
          <div className="min-w-0 flex-1">
            <p
              className={`font-sans font-bold text-[10.5px] truncate leading-none ${
                muted ? 'text-[#8F8478]' : musicPlaying ? 'text-[#FFE194]' : 'text-[#EFE7D4]'
              }`}
            >
              {displayTitle}
            </p>
            <div className="flex items-center gap-1.5 mt-1" aria-label="Active ambient sounds">
              {(Object.keys(LAYER_DOT_COLORS) as AmbienceLayerId[]).map((id) => {
                const isOn = ambience[id].enabled && !muted;
                return (
                  <span
                    key={id}
                    title={`${id.toUpperCase()}: ${isOn ? 'ON' : muted && ambience[id].enabled ? 'MUTED' : 'OFF'}`}
                    className="inline-block w-[6px] h-[6px] border shrink-0"
                    style={{
                      backgroundColor: isOn ? LAYER_DOT_COLORS[id] : 'transparent',
                      borderColor: isOn
                        ? '#1C1917'
                        : ambience[id].enabled && muted
                        ? '#73685D'
                        : '#574E45',
                    }}
                  />
                );
              })}
              {isRadio && !muted && (
                <span
                  className={`font-pixel text-[6px] leading-none px-1 py-[2px] border border-[#1C1917] shrink-0 ${
                    radioStatus === 'playing'
                      ? 'bg-[#D9534F] text-[#FFFDF7]'
                      : radioStatus === 'connecting'
                      ? 'bg-[#E5B85B] text-[#1C1917]'
                      : radioStatus === 'error'
                      ? 'bg-[#8B2626] text-[#FFFDF7]'
                      : 'bg-[#4A4138] text-[#EFE7D4]'
                  }`}
                >
                  {radioStatus === 'connecting'
                    ? '...'
                    : radioStatus === 'error'
                    ? 'ERR'
                    : radioStatus === 'playing'
                    ? 'LIVE'
                    : 'OFF'}
                </span>
              )}
              {muted && (
                <span className="font-pixel text-[6px] text-[#A89E91] leading-none tracking-wide">
                  MUTED
                </span>
              )}
            </div>
          </div>
        </div>
      </button>

      {/* Right: 3 compact shelf-matched tactile pixel buttons */}
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          disabled={!canPlay}
          onClick={togglePlay}
          aria-label={
            isRadio
              ? musicPlaying
                ? 'Stop radio'
                : 'Play radio'
              : musicPlaying
              ? 'Pause music'
              : 'Play music'
          }
          title={
            isRadio
              ? musicPlaying
                ? 'Stop radio'
                : 'Play radio'
              : musicPlaying
              ? 'Pause music'
              : 'Play music'
          }
          className={`zine-btn-sm min-w-[36px] min-h-[40px] flex items-center justify-center ${
            deckPlaying ? 'bg-[#E5B85B] text-[#1C1917]' : 'bg-[#E6DEC8] text-[#1C1917]'
          }`}
        >
          <AudioIcon name={musicPlaying ? 'pause' : 'play'} className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          disabled={!canPlay}
          onClick={nextTrack}
          aria-label={isRadio ? 'Next station' : 'Next track'}
          title={isRadio ? 'Next station' : 'Next track'}
          className="zine-btn-sm bg-[#E6DEC8] text-[#1C1917] min-w-[36px] min-h-[40px] flex items-center justify-center"
        >
          <AudioIcon name="next" className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={() => updateDrawerOpen(!drawerOpen)}
          aria-label="Open mixer"
          title="Open mixer"
          className={`zine-btn-sm font-pixel text-[8px] px-2 min-h-[40px] inline-flex items-center justify-center gap-1 whitespace-nowrap ${
            drawerOpen ? 'bg-[#E5B85B] text-[#1C1917]' : 'bg-[#E6DEC8] text-[#1C1917]'
          }`}
        >
          <AudioIcon name="mixer" className="w-3.5 h-3.5 shrink-0" />
          <span className="inline min-[380px]:hidden">MIX</span>
          <span className="hidden min-[380px]:inline">MIXER</span>
        </button>
      </div>
    </div>
  );
}

/**
 * Expanded pixel-styled Sound System drawer/modal (RADIO + ROOM SOUNDS).
 * Closes on backdrop click or Esc key; fits cleanly at 360–412px with zero horizontal scroll.
 */
export function SoundSystemDrawer({
  currentWeather,
  onDrawerOpenChange,
}: {
  currentWeather: AtmosphereMode;
  onDrawerOpenChange?: (open: boolean) => void;
}) {
  const {
    audioMode,
    tracks,
    activeTrack,
    radioStations,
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
    toggleAmbienceLayer,
    setAmbienceVolume,
    setWeatherSync,
  } = useAudio();
  const updateDrawerOpen = onDrawerOpenChange ?? setDrawerOpen;

  const sliderClass = SPRITE_MANIFEST.slider_knob.enabled
    ? 'pixel-slider'
    : 'pixel-slider pixel-slider-fallback';

  useEffect(() => {
    if (!drawerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') updateDrawerOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [drawerOpen, updateDrawerOpen]);

  if (!drawerOpen) return null;

  const isRadio = audioMode === 'radio';
  const hasTracks = tracks.length > 0;
  const canPlay = isRadio || hasTracks;
  const deckPlaying = musicPlaying && !muted;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#1C1917]/55 p-3"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sound-system-title"
      onClick={() => updateDrawerOpen(false)}
    >
      <div
        className="w-full max-w-[392px] max-h-[86dvh] bg-[#F6F1E3] zine-card flex flex-col overflow-hidden animate-sheet-in"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-[#EFE7D4] border-b-2 border-[#1C1917] px-3 py-2.5 flex items-center justify-between gap-2 shrink-0">
          <h2 id="sound-system-title" className="font-pixel text-[11px] text-[#1C1917] truncate">
            SOUND SYSTEM
          </h2>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setWeatherSync(!weatherSync, currentWeather)}
              aria-pressed={weatherSync}
              title={weatherSync ? 'Weather sync ON' : 'Weather sync OFF'}
              className={`zine-btn-sm font-pixel text-[7.5px] px-2 min-w-[36px] min-h-[36px] whitespace-nowrap inline-flex items-center gap-1 ${
                weatherSync ? 'bg-[#E5B85B] text-[#1C1917]' : 'bg-[#D8CFBC] text-[#4E4944]'
              }`}
            >
              <span>SYNC</span>
              <span>{weatherSync ? 'ON' : 'OFF'}</span>
            </button>
            <button
              type="button"
              onClick={toggleMuteAll}
              className={`zine-btn-sm font-pixel text-[8px] px-2 min-w-[36px] min-h-[36px] whitespace-nowrap inline-flex items-center gap-1 ${
                muted ? 'bg-[#E5B85B] text-[#1C1917]' : 'bg-[#FFFDF7] text-[#1C1917]'
              }`}
            >
              <AudioIcon name={muted ? 'mute' : 'unmute'} className="w-3.5 h-3.5" />
              <span>{muted ? 'MUTED' : 'MUTE ALL'}</span>
            </button>
            <button
              type="button"
              onClick={() => updateDrawerOpen(false)}
              aria-label="Close sound system"
              className="zine-btn-sm bg-[#FFFDF7] text-[#1C1917] min-w-[36px] min-h-[36px] flex items-center justify-center"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-3 overflow-y-auto zine-scroll flex flex-col gap-3">
          {/* SECTION 1 — TRACKS / LIVE RADIO */}
          <section className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-pixel text-[9px] text-[#5C554F] tracking-wider">
                {isRadio ? 'LIVE RADIO' : 'MUSIC'}
              </span>
              <div
                className="inline-flex border-2 border-[#1C1917] bg-[#EFE7D4] shrink-0"
                role="tablist"
                aria-label="Audio source mode"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={!isRadio}
                  onClick={() => setAudioMode('tracks')}
                  className={`font-pixel text-[7.5px] px-2.5 min-h-[28px] cursor-pointer transition-colors ${
                    !isRadio
                      ? 'bg-[#E5B85B] text-[#1C1917]'
                      : 'bg-transparent text-[#5C554F] hover:text-[#1C1917]'
                  }`}
                >
                  TRACKS
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={isRadio}
                  onClick={() => setAudioMode('radio')}
                  className={`font-pixel text-[7.5px] px-2.5 min-h-[28px] border-l-2 border-[#1C1917] cursor-pointer transition-colors ${
                    isRadio
                      ? 'bg-[#E5B85B] text-[#1C1917]'
                      : 'bg-transparent text-[#5C554F] hover:text-[#1C1917]'
                  }`}
                >
                  RADIO
                </button>
              </div>
            </div>

            {/* Inset screen */}
            <div className="bg-[#2A241E] text-[#F6F1E3] border-2 border-[#1C1917] shadow-[inset_0_2px_0_rgba(0,0,0,0.45)] px-2.5 py-2">
              {isRadio ? (
                <div className="flex flex-col gap-1">
                  <div className="flex items-center justify-between gap-2 min-w-0">
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <DeckPlayerSprite playing={deckPlaying && radioStatus === 'playing'} />
                      <div className="min-w-0 flex-1">
                        <p className="font-sans font-bold text-[12px] text-[#FFE194] truncate leading-tight">
                          {activeStation.title}
                        </p>
                        <p className="font-mono text-[10px] text-[#D8D0C4] leading-tight mt-0.5 truncate">
                          {radioStatus === 'connecting'
                            ? 'Connecting...'
                            : radioStatus === 'playing'
                            ? 'Live Stream'
                            : radioStatus === 'error'
                            ? 'Stream unavailable'
                            : activeStation.subtitle}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`font-pixel text-[7px] px-1.5 py-0.5 border border-[#1C1917] shrink-0 leading-none ${
                        radioStatus === 'playing'
                          ? 'bg-[#D9534F] text-[#FFFDF7]'
                          : radioStatus === 'connecting'
                          ? 'bg-[#E5B85B] text-[#1C1917]'
                          : radioStatus === 'error'
                          ? 'bg-[#8B2626] text-[#FFFDF7]'
                          : 'bg-[#4A4138] text-[#EFE7D4]'
                      }`}
                    >
                      {radioStatus === 'connecting'
                        ? 'WAIT'
                        : radioStatus === 'error'
                        ? 'ERR'
                        : radioStatus === 'playing'
                        ? 'LIVE'
                        : 'OFF'}
                    </span>
                  </div>
                  {radioError && (
                    <p
                      className="font-mono text-[10px] text-[#F7B08A] leading-snug pt-1 border-t border-[#4A4138]"
                      role="status"
                    >
                      {radioError}
                    </p>
                  )}
                </div>
              ) : hasTracks && activeTrack ? (
                <div className="flex items-center justify-between gap-2 min-w-0">
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <DeckPlayerSprite playing={deckPlaying} />
                    <p className="font-sans font-bold text-[12px] text-[#FFE194] truncate">
                      {activeTrack.title}
                    </p>
                  </div>
                  {activeTrack.duration && (
                    <span className="font-mono text-[10px] text-[#D8D0C4] tabular-nums shrink-0">
                      {activeTrack.duration}
                    </span>
                  )}
                </div>
              ) : (
                <div className="text-center py-1">
                  <p className="font-pixel text-[10px] text-[#FFE194]">NO TRACKS YET</p>
                  <p className="text-[11px] text-[#C8C0B4] mt-1 leading-snug">
                    Ambience works below while tracks are added.
                  </p>
                </div>
              )}
            </div>

            {/* Transport row */}
            <div className={`grid gap-2 ${isRadio ? 'grid-cols-3' : 'grid-cols-4'}`}>
              <button
                type="button"
                disabled={!canPlay}
                onClick={prevTrack}
                aria-label={isRadio ? 'Previous station' : 'Previous track'}
                className="zine-btn-sm bg-[#E6DEC8] text-[#1C1917] min-h-[40px] flex items-center justify-center"
              >
                <AudioIcon name="prev" className="w-4 h-4" />
              </button>
              <button
                type="button"
                disabled={!canPlay}
                onClick={togglePlay}
                aria-label={
                  isRadio
                    ? musicPlaying
                      ? 'Stop radio'
                      : 'Play radio'
                    : musicPlaying
                    ? 'Pause music'
                    : 'Play music'
                }
                className={`zine-btn-sm min-h-[40px] flex items-center justify-center ${
                  canPlay
                    ? musicPlaying
                      ? 'bg-[#E5B85B] text-[#1C1917]'
                      : 'bg-[#E6DEC8] text-[#1C1917]'
                    : 'bg-[#C9C4BA] text-[#5C554F]'
                }`}
              >
                <AudioIcon name={musicPlaying ? 'pause' : 'play'} className="w-4 h-4" />
              </button>
              <button
                type="button"
                disabled={!canPlay}
                onClick={nextTrack}
                aria-label={isRadio ? 'Next station' : 'Next track'}
                className="zine-btn-sm bg-[#E6DEC8] text-[#1C1917] min-h-[40px] flex items-center justify-center"
              >
                <AudioIcon name="next" className="w-4 h-4" />
              </button>
              {!isRadio && (
                <button
                  type="button"
                  disabled={!hasTracks}
                  onClick={toggleShuffle}
                  aria-label="Toggle shuffle"
                  className={`zine-btn-sm min-h-[40px] font-pixel text-[8px] flex items-center justify-center gap-1 ${
                    shuffle && hasTracks ? 'bg-[#E5B85B] text-[#1C1917]' : 'bg-[#E6DEC8] text-[#1C1917]'
                  }`}
                >
                  <AudioIcon name="shuffle" className="w-3.5 h-3.5" />
                  <span>SHUF</span>
                </button>
              )}
            </div>

            {/* Music volume slider */}
            <div className="bg-[#FFFDF7] zine-card-sm px-2.5 py-2.5 flex items-center gap-2.5">
              <span className="font-pixel text-[8px] text-[#5C554F] w-10 shrink-0">VOL</span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.02}
                disabled={!canPlay}
                value={musicVolume}
                onChange={(e) => setMusicVolume(Number(e.target.value))}
                aria-label={isRadio ? 'Live radio volume' : 'Music volume'}
                className={`${sliderClass} flex-1 min-w-0`}
              />
              <span className="font-pixel text-[9px] text-[#1C1917] tabular-nums w-8 text-right shrink-0">
                {Math.round(musicVolume * 100)}%
              </span>
            </div>

            {/* Tracklist or Radio station presets */}
            {isRadio ? (
              <div className="flex flex-col gap-1.5">
                {radioStations.map((station) => {
                  const selected = activeStation.id === station.id;
                  const isLive = selected && radioStatus === 'playing' && !muted;
                  return (
                    <button
                      key={station.id}
                      type="button"
                      onClick={() => selectStation(station.id)}
                      className={`w-full text-left px-2.5 py-2 border-2 border-[#1C1917] flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                        selected ? 'bg-[#FFE194]' : 'bg-[#FFFDF7] hover:bg-[#FAF0CA]'
                      }`}
                    >
                      <span className="min-w-0 flex-1 flex flex-col">
                        <span className="text-[12px] font-bold text-[#1C1917] truncate leading-tight">
                          {station.title}
                        </span>
                        <span className="font-mono text-[10px] text-[#5C554F] leading-tight mt-0.5">
                          {station.subtitle}
                        </span>
                      </span>
                      <span
                        className={`font-pixel text-[7px] px-1.5 py-0.5 border border-[#1C1917] shrink-0 leading-none ${
                          isLive
                            ? 'bg-[#D9534F] text-[#FFFDF7]'
                            : selected && radioStatus === 'connecting'
                            ? 'bg-[#E5B85B] text-[#1C1917]'
                            : 'bg-[#EFE7D4] text-[#5C554F]'
                        }`}
                      >
                        {isLive
                          ? 'LIVE'
                          : selected && radioStatus === 'connecting'
                          ? '...'
                          : 'PLAY'}
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              hasTracks && (
                <div className="flex flex-col gap-1.5 max-h-[162px] overflow-y-auto zine-scroll pr-0.5">
                  {tracks.map((track) => {
                    const selected = activeTrack?.id === track.id;
                    return (
                      <button
                        key={track.id}
                        type="button"
                        onClick={() => selectTrack(track.id)}
                        className={`w-full text-left px-2.5 py-2 border-2 border-[#1C1917] flex items-center justify-between gap-2 transition-colors ${
                          selected ? 'bg-[#FFE194]' : 'bg-[#FFFDF7] hover:bg-[#FAF0CA]'
                        }`}
                      >
                        <span className="min-w-0 flex-1 text-[12px] font-bold text-[#1C1917] truncate leading-tight">
                          {track.title}
                        </span>
                        {track.duration && (
                          <span className="font-pixel text-[8px] text-[#5C554F] tabular-nums shrink-0">
                            {track.duration}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )
            )}
          </section>

          {/* SECTION 2 — ROOM SOUNDS (Ambience Mixer) */}
          <section className="flex flex-col gap-2 pt-2 border-t-2 border-[#1C1917]/20">
            <span className="font-pixel text-[9px] text-[#5C554F] tracking-wider">ROOM SOUNDS</span>

            <div className="flex flex-col gap-1.5">
              {AMBIENCE_LAYERS.map((meta) => {
                const layer = ambience[meta.id];
                const isActive = layer.enabled && !muted;
                const isPinnedCrackle = meta.id === 'crackle' && cracklePinned;
                const loadState = layerLoadStatus[meta.id];
                const showLoading = isActive && loadState === 'loading';
                const showError = layer.enabled && loadState === 'error';
                return (
                  <div
                    key={meta.id}
                    className={`border-2 border-[#1C1917] px-2.5 py-2.5 flex items-center gap-2 transition-colors ${
                      layer.enabled ? 'bg-[#FFFDF7]' : 'bg-[#EFE7D4]/75'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => toggleAmbienceLayer(meta.id)}
                      aria-pressed={layer.enabled}
                      title={
                        showError
                          ? `${meta.label} failed to load — tap OFF then ON to retry`
                          : showLoading
                          ? `${meta.label} loading...`
                          : isPinnedCrackle
                          ? 'Crackle manually set (stays independent of weather)'
                          : `${meta.label} ${layer.enabled ? 'ON' : 'OFF'}`
                      }
                      className={`font-pixel text-[8px] border-2 border-[#1C1917] px-2 min-w-[98px] min-h-[36px] shrink-0 inline-flex items-center justify-center gap-1 transition-colors ${
                        layer.enabled
                          ? isActive
                            ? 'bg-[#E5B85B] text-[#1C1917]'
                            : 'bg-[#E6DEC8]/80 text-[#4E4944]'
                          : 'bg-[#D8CFBC] text-[#5C554F]'
                      }`}
                    >
                      <span className={isActive ? 'opacity-100' : 'opacity-50'}>
                        <AudioIcon name={meta.id} className="w-3.5 h-3.5 shrink-0" />
                      </span>
                      <span className={isActive ? 'opacity-100' : 'opacity-70'}>{meta.label}</span>
                      {showLoading && (
                        <span
                          className="font-pixel text-[6px] opacity-75 shrink-0 leading-none"
                          aria-label="Loading"
                        >
                          ...
                        </span>
                      )}
                      {showError && (
                        <span
                          className="font-pixel text-[7px] text-[#8B2626] shrink-0 leading-none"
                          aria-label="Load failed"
                        >
                          !
                        </span>
                      )}
                      {isPinnedCrackle && !showError && !showLoading && (
                        <span
                          className="inline-block w-[5px] h-[5px] bg-[#1C1917] shrink-0"
                          aria-label="Manual"
                        />
                      )}
                    </button>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.02}
                      value={layer.volume}
                      onChange={(e) => setAmbienceVolume(meta.id, Number(e.target.value))}
                      aria-label={`${meta.label} volume`}
                      className={`${sliderClass} flex-1 min-w-0 ${isActive ? '' : 'opacity-50'}`}
                    />
                    <span
                      className={`font-pixel text-[8px] tabular-nums w-7 text-right shrink-0 ${
                        isActive ? 'text-[#1C1917]' : 'text-[#7A7168]'
                      }`}
                    >
                      {Math.round(layer.volume * 100)}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
