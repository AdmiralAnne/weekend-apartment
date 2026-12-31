import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Mail, X } from 'lucide-react';
import { useAudio } from '../audio/audioStore';
import {
  formatAtmosphereBadge,
  getRoomWallTint,
  getSnowTintConfig,
  getWindowFrameFilter,
  type TimeOfDay,
  type WeatherKind,
} from '../lib/atmosphere';
import { getWallTileTextMeta, mixHex, resolveWallId } from '../lib/palettes';
import { GIFT_BY_ID } from '../lib/gifts';
import { resolveUnitNowWatching } from '../lib/todos';
import {
  getWallTileOption,
  normalizeShelfDecor,
  SHELF_DECOR_OPTIONS,
  type AtmosphereMode,
  type HotspotId,
  type RoomPalette,
  type StormStrike,
  type Unit,
  type UnitGift,
} from '../lib/types';
import { getSpriteUrl, SPRITE_MANIFEST } from '../sprites/manifest';
import { AtmosphereIcon } from './AtmosphereIcon';
import {
  DropGiftPlusIcon,
  GiftSprite,
  PetSprite,
  PixelEnvelope,
  resolveShelfBooks,
  ShelfBookSprite,
  ShelfDecorSprite,
  SkyBackdrop,
  WindowSnowSill,
} from './PixelArt';
import { SpriteSlot } from './SpriteSlot';
import { PixelMicIcon } from './VoiceNoteModal';

interface RoomInteriorViewProps {
  unit: Unit;
  previewPalette?: RoomPalette | null;
  previewWallTile?: string | null;
  isOwner: boolean;
  atmosphere: AtmosphereMode;
  timeOfDay: TimeOfDay;
  weather: WeatherKind;
  stormStrike?: StormStrike | null;
  unreadCount: number;
  rentDueCount?: number;
  totalStampVisits: number;
  hasUnreadStamps: boolean;
  voiceNoteCount?: number;
  slideDir: 'up' | 'down' | null;
  onBack: () => void;
  onOpenWeatherMenu: () => void;
  onOpenEdit: (tab?: 'style' | 'room') => void;
  onSelectHotspot: (hotspot: HotspotId, options?: { shelfTab?: 'books' | 'decor' }) => void;
  onOpenVoiceNote: () => void;
  gifts?: UnitGift[];
  onOpenOwnerGift?: () => void;
  onOpenPeekGift?: () => void;
  onOpenDropGift?: () => void;
  nowWatching?: string;
  isGoogleLinked?: boolean;
  accountBusy?: boolean;
  onConnectGoogle?: () => void;
}

interface PetParticle {
  id: number;
  kind: 'heart' | 'sparkle' | 'bubble' | 'leaf';
  xOffset: number;
  driftX: number;
  delayMs: number;
}

function getParticleKind(pet: Unit['pet']): PetParticle['kind'] {
  if (pet === 'monstera' || pet === 'cactus' || pet === 'bonsai') return 'leaf';
  if (pet === 'goldfish' || pet === 'frog') return 'bubble';
  if (pet === 'mug' || pet === 'lava_lamp') return 'sparkle';
  return 'heart';
}

const ROOM_HINT_STORAGE_KEY = 'tiny_apts_room_hint_seen_v1';
const GUEST_NUDGE_STORAGE_KEY = 'tiny-apartments:guest-nudge-dismissed';

function getWindowCustomizedKey(unitId: string): string {
  return `tiny-apartments:customized-${unitId}`;
}

function readWindowCustomized(unitId: string): boolean {
  try {
    return window.localStorage.getItem(getWindowCustomizedKey(unitId)) === '1';
  } catch {
    return false;
  }
}

function writeWindowCustomized(unitId: string): void {
  try {
    window.localStorage.setItem(getWindowCustomizedKey(unitId), '1');
  } catch {
    // Ignore storage errors
  }
}

function readGuestNudgeDismissed(): boolean {
  try {
    return window.localStorage.getItem(GUEST_NUDGE_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function writeGuestNudgeDismissed(): void {
  try {
    window.localStorage.setItem(GUEST_NUDGE_STORAGE_KEY, '1');
  } catch {
    // Ignore storage errors
  }
}

// Exact transparent inner glass bounds inside window_frame.png (166×92 native = 332×184 at 2×):
// left curtain x=0..17 (18px / 36px), right curtain x=145..165 (21px / 42px),
// top rod/header y=0..11 (12px / 24px), bottom wood rail y=85..91 (7px / 14px).
const WINDOW_GLASS_BOUNDS = {
  left: '10.8434%',
  right: '12.6506%',
  top: '13.0435%',
  bottom: '7.6087%',
} as const;

// Window frame weather filter is computed via getWindowFrameFilter(timeOfDay, weather).

// Inner screen cutout strictly inside pc_monitor.png bezel (96×56 native = 192×112 at 2×):
// visible cutout x=19..75, y=4..36 (57×33 native = 114×66 at 2×); tucked 2px (1 native px)
// beneath the 4px-native (8px) opaque bezel ring on all 4 sides to seal rounded corners.
const PC_MONITOR_SCREEN_BOUNDS = {
  left: '36px',
  top: '6px',
  width: '118px',
  height: '70px',
} as const;

const PC_EQ_BARS = [
  { dur: '0.55s', delay: '0s', staticScale: '0.38' },
  { dur: '0.72s', delay: '-0.22s', staticScale: '0.72' },
  { dur: '0.63s', delay: '-0.41s', staticScale: '0.50' },
  { dur: '0.88s', delay: '-0.14s', staticScale: '0.85' },
  { dur: '0.69s', delay: '-0.35s', staticScale: '0.42' },
] as const;

function formatLocalHHMM(date = new Date()): string {
  const h = String(date.getHours()).padStart(2, '0');
  const m = String(date.getMinutes()).padStart(2, '0');
  return `${h}:${m}`;
}

function readRoomHintSeen(): boolean {
  try {
    return window.localStorage.getItem(ROOM_HINT_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function writeRoomHintSeen(): void {
  try {
    window.localStorage.setItem(ROOM_HINT_STORAGE_KEY, '1');
  } catch {
    // Ignore storage errors (e.g. restricted private browsing)
  }
}

export function RoomInteriorView({
  unit,
  previewPalette,
  previewWallTile,
  isOwner,
  atmosphere,
  timeOfDay,
  weather,
  stormStrike = null,
  unreadCount,
  rentDueCount = 0,
  totalStampVisits,
  hasUnreadStamps,
  voiceNoteCount = 0,
  slideDir,
  onBack,
  onOpenWeatherMenu,
  onOpenEdit,
  onSelectHotspot,
  onOpenVoiceNote,
  gifts = [],
  onOpenOwnerGift,
  onOpenPeekGift,
  onOpenDropGift,
  nowWatching,
  isGoogleLinked = true,
  accountBusy = false,
  onConnectGoogle,
}: RoomInteriorViewProps) {
  const palette = previewPalette || unit.palette;
  const activeWallTileId = resolveWallId(previewWallTile !== undefined ? previewWallTile : unit);
  const activeWallTile = getWallTileOption(activeWallTileId);
  const activeWallManifest = SPRITE_MANIFEST[activeWallTileId];
  const activeWallMeta = getWallTileTextMeta(activeWallTileId);
  const wallBgColor = activeWallMeta.avgColor;
  const wallBgImage = activeWallManifest.enabled
    ? `url(${getSpriteUrl(activeWallManifest.path)}?v=1)`
    : activeWallTile?.fallbackCssPattern;
  const wallBgSize = `${activeWallManifest.width * 2}px ${activeWallManifest.height * 2}px`;
  const wallText = activeWallMeta.textInk;
  const floorDark = mixHex(palette.floor, '#1C1917', 0.22);
  const accentDark = mixHex(palette.accent, '#1C1917', 0.22);
  const weatherTint = getRoomWallTint(timeOfDay, weather);
  const snowTint = getSnowTintConfig(timeOfDay);
  const isSnow = weather === 'snow';
  const isStorm = weather === 'storm';
  const isLampLit = timeOfDay !== 'morning';
  const badgeLabel = formatAtmosphereBadge(timeOfDay, weather);
  const displayWatching =
    nowWatching !== undefined ? nowWatching.trim() : resolveUnitNowWatching(unit).trim();
  const { musicPlaying, muted } = useAudio();
  const isMusicPlaying = musicPlaying && !muted;
  const [clockText, setClockText] = useState<string>(() => formatLocalHHMM());

  // Client-side only tap-to-pet state (zero Firestore writes)
  const [petBounceKey, setPetBounceKey] = useState(0);
  const [petBouncing, setPetBouncing] = useState(false);
  const [particles, setParticles] = useState<PetParticle[]>([]);
  const [hintSeen, setHintSeen] = useState<boolean>(() => readRoomHintSeen());
  const [windowCustomized, setWindowCustomized] = useState<boolean>(() =>
    readWindowCustomized(unit.unitId)
  );
  const [guestNudgeDismissed, setGuestNudgeDismissed] = useState<boolean>(() =>
    readGuestNudgeDismissed()
  );
  const [windowFrameFailed, setWindowFrameFailed] = useState(false);
  const [pcMonitorFailed, setPcMonitorFailed] = useState(false);
  const [pcDeskFailed, setPcDeskFailed] = useState(false);
  const [dropGiftButtonFailed, setDropGiftButtonFailed] = useState(false);
  const particleSeqRef = useRef(0);
  const cleanupTimersRef = useRef<number[]>([]);
  const windowFrameEntry = SPRITE_MANIFEST.window_frame;
  const useCustomWindowFrame = windowFrameEntry.enabled && !windowFrameFailed;
  const pcMonitorEntry = SPRITE_MANIFEST.pc_monitor;
  const useCustomPcMonitor = pcMonitorEntry.enabled && !pcMonitorFailed;
  const pcDeskEntry = SPRITE_MANIFEST.pc_desk;
  const useCustomPcDesk = pcDeskEntry.enabled && !pcDeskFailed;
  const dropGiftButtonEntry = SPRITE_MANIFEST.drop_gift_button;
  const useCustomDropGiftButton = dropGiftButtonEntry.enabled && !dropGiftButtonFailed;
  const dropGiftButtonWidth = dropGiftButtonEntry.width * 2;
  const dropGiftButtonHeight = dropGiftButtonEntry.height * 2;

  // Single minute-aligned setTimeout for idle PC clock (zero setInterval)
  useEffect(() => {
    if (displayWatching) return;
    let timerId = 0;
    const scheduleNext = () => {
      const now = new Date();
      setClockText(formatLocalHHMM(now));
      const msToNextMinute = (60 - now.getSeconds()) * 1000 - now.getMilliseconds();
      timerId = window.setTimeout(scheduleNext, Math.max(250, msToNextMinute));
    };
    scheduleNext();
    return () => window.clearTimeout(timerId);
  }, [displayWatching]);

  function dismissRoomHint() {
    if (hintSeen) return;
    setHintSeen(true);
    writeRoomHintSeen();
  }

  useEffect(() => {
    const timers = cleanupTimersRef.current;
    return () => {
      timers.forEach((id) => window.clearTimeout(id));
      timers.length = 0;
    };
  }, []);

  function markWindowCustomized() {
    if (!isOwner) return;
    setWindowCustomized(true);
    writeWindowCustomized(unit.unitId);
  }

  function dismissGuestNudge() {
    setGuestNudgeDismissed(true);
    writeGuestNudgeDismissed();
  }

  useEffect(() => {
    setPetBouncing(false);
    setParticles([]);
    setWindowCustomized(readWindowCustomized(unit.unitId));
  }, [unit.unitId]);

  function handlePetTap(e: React.MouseEvent<HTMLButtonElement>) {
    e.stopPropagation();
    dismissRoomHint();
    setPetBounceKey((k) => k + 1);
    setPetBouncing(true);

    const kind = getParticleKind(unit.pet);
    const idA = ++particleSeqRef.current;
    const idB = ++particleSeqRef.current;
    const burst: PetParticle[] = [
      { id: idA, kind, xOffset: -10, driftX: -6, delayMs: 0 },
      { id: idB, kind, xOffset: 10, driftX: 8, delayMs: 90 },
    ];
    setParticles((prev) => [...prev.slice(-4), ...burst]);

    const t1 = window.setTimeout(() => setPetBouncing(false), 400);
    const t2 = window.setTimeout(() => {
      setParticles((prev) => prev.filter((p) => p.id !== idA && p.id !== idB));
    }, 1050);
    cleanupTimersRef.current.push(t1, t2);
  }

  // Minimal client-side status mood cue detection (reads existing unit.status only)
  const statusLower = (unit.status || '').trim().toLowerCase();
  const isMoodSleep = statusLower.includes('asleep') || statusLower.includes('night owl') || statusLower.includes('sleep');
  const isMoodGaming = statusLower.includes('gaming');
  const isMoodStudying = statusLower.includes('studying') || statusLower.includes('study');
  const isMoodOpenChat = statusLower.includes('open for chat');

  const slideClass =
    slideDir === 'up'
      ? 'animate-elevator-up'
      : slideDir === 'down'
      ? 'animate-elevator-down'
      : '';

  const isCozyGlow = timeOfDay === 'night' || timeOfDay === 'dusk';
  const showStampAlert = isOwner && hasUnreadStamps;
  const showMailAlert = isOwner && unreadCount > 0;
  const showVoiceAlert = isOwner && voiceNoteCount > 0;
  const showRentAlert = isOwner && rentDueCount > 0;
  const hasOwnerAlert = showMailAlert || showStampAlert || showVoiceAlert || showRentAlert;

  return (
    <div className="relative w-full flex-1 min-h-0 flex flex-col bg-[#F6F1E3] overflow-hidden">
      {/* Top Bar */}
      <header
        className="relative z-20 px-2 pb-2 flex items-center justify-between gap-1.5 bg-[#F6F1E3] border-b-2 border-[#1C1917] shrink-0"
        style={{ paddingTop: 'calc(env(safe-area-inset-top) + 0.5rem)' }}
      >
        <button
          type="button"
          onClick={onBack}
          className="zine-btn-sm bg-[#EFE7D4] text-[#1C1917] font-pixel text-[9px] px-2 min-h-[40px] flex items-center gap-1 shrink-0 whitespace-nowrap"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>TOWER</span>
        </button>

        <div className="min-w-0 flex-1 text-center px-0.5">
          <div className="flex items-center justify-center gap-1">
            <span className="font-pixel text-[9px] bg-[#1C1917] text-[#F6F1E3] px-1.5 py-0.5 shrink-0">
              {unit.unitId}
            </span>
            <span className="font-bold text-[12px] truncate">{unit.ownerName}</span>
          </div>
          {unit.status && (
            <p className="text-[10px] text-[#5C554F] truncate leading-tight mt-0.5 inline-flex items-center justify-center gap-1 max-w-full">
              {isMoodOpenChat && (
                <span
                  className="inline-block w-[5px] h-[5px] bg-[#5A7D5B] border border-[#1C1917] shrink-0 animate-chat-dot"
                  aria-hidden="true"
                />
              )}
              <span className="truncate">{unit.status}</span>
            </p>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onOpenWeatherMenu}
            aria-label={`Atmosphere: ${badgeLabel}. Tap to open menu.`}
            title={`Sky: ${badgeLabel}`}
            className="zine-btn-sm bg-[#FFFDF7] text-[#1C1917] min-w-[36px] min-h-[40px] flex items-center justify-center"
          >
            <AtmosphereIcon atmosphere={atmosphere} scale={1} fallbackClassName="w-3.5 h-3.5" />
          </button>
          {isOwner && (
            <button
              type="button"
              onClick={() => onOpenEdit('style')}
              aria-label="Room settings"
              title="Room settings"
              className="zine-btn-sm bg-[#FFE194] min-w-[36px] min-h-[40px] flex items-center justify-center"
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 16 16"
                shapeRendering="crispEdges"
                className="pixel-art block shrink-0 select-none"
                aria-hidden="true"
              >
                {/* Teeth */}
                <rect x="6" y="1" width="4" height="2" fill="#1C1917" />
                <rect x="6" y="13" width="4" height="2" fill="#1C1917" />
                <rect x="1" y="6" width="2" height="4" fill="#1C1917" />
                <rect x="13" y="6" width="2" height="4" fill="#1C1917" />
                <rect x="3" y="3" width="2" height="2" fill="#1C1917" />
                <rect x="11" y="3" width="2" height="2" fill="#1C1917" />
                <rect x="3" y="11" width="2" height="2" fill="#1C1917" />
                <rect x="11" y="11" width="2" height="2" fill="#1C1917" />
                {/* Outer body */}
                <rect x="4" y="3" width="8" height="10" fill="#1C1917" />
                <rect x="3" y="4" width="10" height="8" fill="#1C1917" />
                {/* Warm metal inner fill */}
                <rect x="7" y="2" width="2" height="1" fill="#F6F1E3" />
                <rect x="7" y="13" width="2" height="1" fill="#F6F1E3" />
                <rect x="2" y="7" width="1" height="2" fill="#F6F1E3" />
                <rect x="13" y="7" width="1" height="2" fill="#F6F1E3" />
                <rect x="5" y="4" width="6" height="8" fill="#F6F1E3" />
                <rect x="4" y="5" width="8" height="6" fill="#F6F1E3" />
                {/* Center ring & cutout */}
                <rect x="6" y="5" width="4" height="6" fill="#1C1917" />
                <rect x="5" y="6" width="6" height="4" fill="#1C1917" />
                <rect x="6" y="6" width="4" height="4" fill="#FFE194" />
              </svg>
            </button>
          )}
        </div>
      </header>

      {isOwner && !hintSeen && (
        <div className="relative z-20 px-2 py-1 bg-[#F6F1E3] border-b border-[#1C1917]/15 flex items-center justify-center shrink-0">
          <button
            type="button"
            onClick={dismissRoomHint}
            aria-label="Dismiss room editing hint"
            className="w-full max-w-[360px] min-h-[28px] px-2.5 py-1 bg-[#EFE7D4]/85 hover:bg-[#FAF0CA] border border-[#1C1917]/25 text-[#4E4944] text-[10.5px] leading-tight flex items-center justify-center gap-1.5 cursor-pointer focus-ring"
          >
            <span className="truncate">Tap the shelf, PC, window, or pet to edit</span>
            <X className="w-3 h-3 shrink-0 opacity-75" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Cozy Layered "Desk-Nook" Cutaway Diorama */}
      <main
        key={unit.unitId}
        className={`relative flex-1 min-h-0 flex flex-col overflow-hidden ${activeWallTile ? 'pixel-art ' : ''}${slideClass}`}
        style={{
          backgroundColor: wallBgColor,
          backgroundImage: wallBgImage,
          backgroundRepeat: activeWallTile ? 'repeat' : undefined,
          backgroundSize: wallBgSize,
          imageRendering: activeWallTile ? 'pixelated' : undefined,
          color: wallText,
        }}
      >
        {/* Optional custom backdrop texture overlay (preserves live swatch color beneath) */}
        <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden" aria-hidden="true">
          <SpriteSlot id="room_backdrop" width={440} height={660} className="w-full h-full object-cover opacity-35" fallback={null} />
        </div>

        {/* Subtle ambient weather tint over walls */}
        <div
          className="pointer-events-none absolute inset-0 z-0 transition-colors duration-300"
          style={{ backgroundColor: weatherTint }}
          aria-hidden="true"
        />

        {/* UPPER WALL + WINDOW + DESK (Cohesive Vertical Diorama) */}
        <div className="relative z-10 flex-1 min-h-0 flex flex-col justify-between px-3.5 pt-0">
          {/* Hanging Ceiling Lamp (31×20 × 2f @ 2× = 62×40, topPad: 0 flush to header; static ON/OFF state aligned with resolvedTimeOfDay) */}
          <div className="relative flex justify-center shrink-0">
            {isLampLit && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 w-[600px] h-[440px] -z-10"
              >
                <div
                  className="w-full h-full animate-lamp-glow transition-opacity duration-300"
                  style={{
                    transformOrigin: '50% 36px',
                    backgroundImage:
                      timeOfDay === 'night'
                        ? 'radial-gradient(95px 72px at 50% 36px, rgba(255, 228, 154, 0.44) 0%, rgba(253, 205, 71, 0.16) 45%, transparent 100%), radial-gradient(280px 210px at 50% 72px, rgba(253, 205, 71, 0.24) 0%, rgba(251, 152, 14, 0.11) 42%, rgba(251, 152, 14, 0.03) 72%, transparent 100%)'
                        : 'radial-gradient(95px 72px at 50% 36px, rgba(255, 228, 154, 0.30) 0%, rgba(253, 205, 71, 0.10) 45%, transparent 100%), radial-gradient(280px 210px at 50% 72px, rgba(253, 205, 71, 0.15) 0%, rgba(251, 152, 14, 0.06) 42%, transparent 85%)',
                  }}
                />
              </div>
            )}
            <SpriteSlot
              id="ceiling_lamp"
              width={62}
              height={40}
              frame={isLampLit ? 1 : 0}
              loading="eager"
              decoding="sync"
              alt=""
            />
          </div>

          {/* 1. TOP WALL: Mounted Floating Bookshelf (144×16 @ 2× = 288×32) */}
          {(() => {
            const resolvedBooks = resolveShelfBooks(unit.shelf.slice(0, 4));
            const placedDecor = normalizeShelfDecor(unit.shelfDecor).filter((id) =>
              SHELF_DECOR_OPTIONS.some((opt) => opt.id === id)
            );
            const bothEmpty = resolvedBooks.length === 0 && placedDecor.length === 0;

            return (
              <div className="relative flex flex-col items-center mt-2 shrink-0">
                <div className="relative w-[288px] flex flex-col items-center">
                  {/* Top surface items row — flush at 0px gap directly onto plank row y=0 */}
                  <div className="relative w-full h-[54px] flex items-end justify-between px-2 pb-0 pointer-events-none">
                    {/* Left zone: tinted 4-tone books (up to 4) */}
                    <div className="flex items-end gap-1.5 min-w-0">
                      {resolvedBooks.map((b, idx) => (
                        <ShelfBookSprite
                          key={`${b.item.title}-${idx}`}
                          bookSpriteId={b.bookSpriteId}
                          swatch={b.swatch}
                          title={b.item.title}
                        />
                      ))}
                      {!bothEmpty && resolvedBooks.length === 0 && isOwner && (
                        <span className="font-pixel text-[8px] opacity-55 mb-2 px-1.5 py-0.5 border border-dashed border-current whitespace-nowrap">
                          + BOOKS
                        </span>
                      )}
                    </div>

                    {/* Right zone: pre-colored decor sprites (up to 2) */}
                    <div className="flex items-end gap-2 shrink-0">
                      {placedDecor.map((decorId) => (
                        <ShelfDecorSprite key={decorId} decorId={decorId} />
                      ))}
                      {!bothEmpty && placedDecor.length === 0 && isOwner && (
                        <span className="font-pixel text-[8px] opacity-55 mb-2 px-1.5 py-0.5 border border-dashed border-current whitespace-nowrap">
                          + DECOR
                        </span>
                      )}
                    </div>

                    {/* Centered empty-shelf cue when both zones are empty */}
                    {bothEmpty && (
                      <div className="absolute inset-0 flex items-end justify-center pb-2">
                        <span className="font-pixel text-[9px] opacity-65 px-1.5 py-0.5 border border-dashed border-current whitespace-nowrap">
                          {isOwner ? 'EMPTY SHELF · TAP' : 'EMPTY SHELF'}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Wooden plank + brackets (custom 144×16 @ 2× = 288×32, top row y=0 flush under items) */}
                  <div className="relative w-full pointer-events-none">
                    <SpriteSlot
                      id="bookshelf_frame"
                      width={288}
                      height={32}
                      loading="eager"
                      decoding="sync"
                      alt=""
                    />
                  </div>

                  {/* Tap targets: split left (Books) / right (Decor) for owners; single read-only target for visitors */}
                  {isOwner ? (
                    <div className="absolute inset-0 z-10 flex">
                      <button
                        type="button"
                        onClick={() => {
                          dismissRoomHint();
                          onSelectHotspot('shelf', { shelfTab: 'books' });
                        }}
                        aria-label="Edit bookshelf books"
                        className="flex-1 h-full bg-transparent border-0 p-0 cursor-pointer focus-ring"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          dismissRoomHint();
                          onSelectHotspot('shelf', { shelfTab: 'decor' });
                        }}
                        aria-label="Edit shelf decor"
                        className="flex-1 h-full bg-transparent border-0 p-0 cursor-pointer focus-ring"
                      />
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        dismissRoomHint();
                        onSelectHotspot('shelf');
                      }}
                      aria-label="Open Bookshelf"
                      className="absolute inset-0 z-10 w-full h-full bg-transparent border-0 p-0 cursor-pointer focus-ring"
                    />
                  )}
                </div>
              </div>
            );
          })()}

          {/* 2. MID-BACK + 3. CENTER HERO: Wide Framed Window Behind Overlapping PC Desk */}
          <div
            className={`relative flex-1 min-h-[210px] [@media(max-height:660px)]:min-h-[168px] flex flex-col justify-end ${
              useCustomPcDesk ? 'mt-1 mb-0' : 'my-1'
            }`}
          >
            {/* Window container locked to 332×184 (166×92 at 2×) wraps BOTH window picker button AND independent tap-to-pet button */}
            <div className="relative w-[332px] max-w-full aspect-[166/92] mx-auto shrink-0">
              {/* One-time subtle pixel tooltip badge for owners who haven't customized their window/pet yet */}
              {isOwner && !windowCustomized && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    dismissRoomHint();
                    markWindowCustomized();
                    onSelectHotspot('window');
                  }}
                  aria-label="Tap to edit pet and status"
                  className="absolute -top-3.5 right-[9%] z-30 bg-[#FFE194] hover:bg-[#FAF0CA] text-[#1C1917] border-2 border-[#1C1917] shadow-[2px_2px_0_#1C1917] px-2 py-1 font-pixel text-[7.5px] leading-none tracking-[0.02em] whitespace-nowrap cursor-pointer focus-ring active:translate-y-[1px]"
                >
                  <span>TAP TO EDIT PET &amp; STATUS</span>
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute -bottom-[5px] right-4 w-2 h-2 bg-[#FFE194] border-r-2 border-b-2 border-[#1C1917] rotate-45"
                  />
                </button>
              )}

              {/* Main Window Button -> Opens Status & Companion picker */}
              <button
                type="button"
                onClick={() => {
                  dismissRoomHint();
                  markWindowCustomized();
                  onSelectHotspot('window');
                }}
                className={`group relative w-full h-full overflow-hidden focus-ring cursor-pointer block ${
                  useCustomWindowFrame
                    ? 'bg-transparent border-0 p-0'
                    : 'border-[3px] border-[#1C1917] shadow-[3px_3px_0_#1C1917]'
                }`}
                aria-label="Open Windowsill, Weather Status, and Companion"
              >
                {/* Sky, clouds, skyline, weather particles, raindrops & z-[5] tints clipped strictly to inner glass panes */}
                <div
                  className="pointer-events-none absolute overflow-hidden"
                  style={useCustomWindowFrame ? WINDOW_GLASS_BOUNDS : { inset: 0 }}
                >
                  <SkyBackdrop
                    mode={atmosphere}
                    timeOfDay={timeOfDay}
                    weather={weather}
                    compact
                    insideWindow
                    stormStrike={stormStrike}
                    useCustomSkyline={useCustomWindowFrame}
                  />

                  {/* Flat-stepped window lighting details */}
                  {timeOfDay === 'morning' && weather === 'clear' && (
                    <div className="pointer-events-none absolute inset-0 overflow-hidden z-[5]" aria-hidden="true">
                      <div
                        className="absolute -top-6 left-[18%] w-8 h-[240px] bg-[#FFF8DC]/24"
                        style={{ transform: 'rotate(22deg)' }}
                      />
                      <div
                        className="absolute -top-6 left-[34%] w-3.5 h-[240px] bg-[#FFF8DC]/20"
                        style={{ transform: 'rotate(22deg)' }}
                      />
                    </div>
                  )}

                  {timeOfDay === 'dusk' && (weather === 'clear' || weather === 'snow') && (
                    <div
                      className={`pointer-events-none absolute inset-x-0 ${
                        useCustomWindowFrame ? 'bottom-0' : 'bottom-5'
                      } h-7 bg-[#F5B084]/22 z-[5]`}
                      aria-hidden="true"
                    />
                  )}

                  {isStorm && stormStrike && (
                    <div
                      key={`win-flash-${stormStrike.id}`}
                      className={`pointer-events-none absolute inset-0 z-[5] ${
                        stormStrike.kind === 'close' ? 'animate-storm-flash-double' : 'animate-storm-flash-single'
                      }`}
                      style={{
                        backgroundColor: stormStrike.kind === 'close' ? '#FFF8DF' : '#DCE8FF',
                      }}
                      aria-hidden="true"
                    />
                  )}
                </div>

                {useCustomWindowFrame ? (
                  <>
                    {/* Custom 166×92 window frame + curtains + center mullion + bottom wood rail (2× = 332×184) */}
                    <img
                      src={`${getSpriteUrl(windowFrameEntry.path)}?v=1`}
                      alt=""
                      aria-hidden="true"
                      draggable={false}
                      width={332}
                      height={184}
                      onError={() => setWindowFrameFailed(true)}
                      className="pointer-events-none absolute inset-0 z-10 w-full h-full pixel-art select-none transition-[filter] duration-300"
                      style={{
                        imageRendering: 'pixelated',
                        filter: getWindowFrameFilter(timeOfDay, weather),
                      }}
                    />

                    {/* SNOW sill drift reusing rooftop parapet_snow.png with dusk/night masked tint */}
                    {isSnow && (
                      <WindowSnowSill
                        timeOfDay={timeOfDay}
                        className="pointer-events-none absolute z-[11]"
                        style={{
                          left: WINDOW_GLASS_BOUNDS.left,
                          right: WINDOW_GLASS_BOUNDS.right,
                          bottom: `calc(${WINDOW_GLASS_BOUNDS.bottom} - 2px)`,
                        }}
                      />
                    )}
                  </>
                ) : (
                  <>
                    {/* Fallback CSS curtains, mullions & sill when custom window_frame PNG is unavailable */}
                    <div
                      className="absolute inset-y-0 left-0 w-4 border-r-2 border-[#1C1917] z-10"
                      style={{
                        backgroundColor: palette.accent,
                        backgroundImage: `linear-gradient(90deg, transparent 0 40%, ${accentDark}40 40% 100%)`,
                      }}
                    />
                    <div
                      className="absolute inset-y-0 right-0 w-4 border-l-2 border-[#1C1917] z-10"
                      style={{
                        backgroundColor: palette.accent,
                        backgroundImage: `linear-gradient(270deg, transparent 0 40%, ${accentDark}40 40% 100%)`,
                      }}
                    />

                    <div
                      className="absolute left-1/2 top-0 bottom-5 w-[3px] -translate-x-1/2 z-10 pointer-events-none"
                      style={{
                        backgroundColor: '#1C1917',
                        boxShadow:
                          isSnow
                            ? `2px 0 0 ${snowTint.proceduralBorder}`
                            : isStorm && stormStrike
                            ? '2px 0 0 rgba(255,248,223,0.45)'
                            : 'none',
                      }}
                    />
                    <div
                      className="absolute inset-x-0 top-[46%] h-[3px] z-10 pointer-events-none"
                      style={{
                        backgroundColor: '#1C1917',
                        boxShadow:
                          isSnow
                            ? `0 -2px 0 ${snowTint.proceduralBorder}`
                            : isStorm && stormStrike
                            ? '0 -2px 0 rgba(255,248,223,0.45)'
                            : 'none',
                      }}
                    />

                    <div
                      className="absolute inset-x-0 bottom-0 h-5 border-t-2 border-[#1C1917] z-10"
                      style={{
                        backgroundColor: '#E6DBC6',
                        borderTopColor: isSnow ? snowTint.proceduralBorder : '#1C1917',
                        boxShadow:
                          timeOfDay === 'dusk' && weather === 'clear'
                            ? 'inset 0 3px 0 #F5B084'
                            : isSnow
                            ? `inset 0 3px 0 ${snowTint.proceduralTop}`
                            : 'none',
                      }}
                    />
                  </>
                )}

                {/* Tiny weather badge tucked inside upper-left glass pane clearing curtain & top rod */}
                <span
                  className={`absolute z-20 font-pixel text-[8px] bg-[#F6F1E3]/90 text-[#1C1917] border border-[#1C1917] px-1.5 py-0.5 ${
                    useCustomWindowFrame ? 'left-[13.253%] top-[16.3043%]' : 'left-6 top-2'
                  }`}
                >
                  {badgeLabel}
                </span>
              </button>

              {/* Occasional slow rising pixel zZz for Asleep / Night owl mood */}
              {isMoodSleep && (
                <span
                  className={`pointer-events-none absolute z-30 font-pixel text-[9px] text-[#1C1917] bg-[#FFFDF7]/90 border border-[#1C1917] px-1 py-0.5 animate-mood-zzz ${
                    useCustomWindowFrame ? 'bottom-[80px] right-[96px]' : 'bottom-[86px] right-[72px]'
                  }`}
                  aria-hidden="true"
                >
                  zZz
                </span>
              )}

              {/* Independent Tap-to-Pet companion button (never triggers Firestore writes or picker modal) */}
              {unit.pet !== 'none' && (
                <button
                  type="button"
                  onClick={handlePetTap}
                  aria-label="Pet companion"
                  className={`absolute z-30 min-w-[64px] min-h-[64px] flex flex-col items-center justify-end cursor-pointer focus-ring bg-transparent border-0 p-0 ${
                    useCustomWindowFrame ? 'bottom-[7.6087%] right-[13.253%]' : 'bottom-[20px] right-5'
                  }`}
                >
                  {/* Floating tap-to-pet pixel particles */}
                  {particles.map((pt) => (
                    <span
                      key={pt.id}
                      className="pointer-events-none absolute -top-2 animate-pet-particle z-40"
                      style={{
                        left: `calc(50% + ${pt.xOffset}px)`,
                        animationDelay: `${pt.delayMs}ms`,
                        ['--pt-x' as string]: `${pt.driftX}px`,
                      }}
                      aria-hidden="true"
                    >
                      {pt.kind === 'heart' && (
                        <svg className="pixel-art" width="12" height="12" viewBox="0 0 7 6" shapeRendering="crispEdges">
                          <rect x="1" y="0" width="2" height="1" fill="#D9534F" />
                          <rect x="4" y="0" width="2" height="1" fill="#D9534F" />
                          <rect x="0" y="1" width="7" height="2" fill="#D9534F" />
                          <rect x="1" y="3" width="5" height="1" fill="#D9534F" />
                          <rect x="2" y="4" width="3" height="1" fill="#D9534F" />
                          <rect x="3" y="5" width="1" height="1" fill="#D9534F" />
                        </svg>
                      )}
                      {pt.kind === 'leaf' && (
                        <svg className="pixel-art" width="10" height="10" viewBox="0 0 6 6" shapeRendering="crispEdges">
                          <rect x="2" y="0" width="3" height="2" fill="#5A7D5B" />
                          <rect x="1" y="1" width="3" height="3" fill="#82B57B" />
                          <rect x="1" y="4" width="1" height="2" fill="#365938" />
                        </svg>
                      )}
                      {pt.kind === 'bubble' && (
                        <svg className="pixel-art" width="10" height="10" viewBox="0 0 5 5" shapeRendering="crispEdges">
                          <rect x="1" y="0" width="3" height="5" fill="#1C1917" />
                          <rect x="0" y="1" width="5" height="3" fill="#1C1917" />
                          <rect x="1" y="1" width="3" height="3" fill="#CBE7F2" />
                          <rect x="1" y="1" width="1" height="1" fill="#FFFFFF" />
                        </svg>
                      )}
                      {pt.kind === 'sparkle' && (
                        <svg className="pixel-art" width="10" height="10" viewBox="0 0 5 5" shapeRendering="crispEdges">
                          <rect x="2" y="0" width="1" height="5" fill="#E8A849" />
                          <rect x="0" y="2" width="5" height="1" fill="#E8A849" />
                          <rect x="2" y="2" width="1" height="1" fill="#FFFDF7" />
                        </svg>
                      )}
                    </span>
                  ))}

                  <div
                    key={petBounceKey}
                    className={`relative flex flex-col items-center ${petBouncing ? 'animate-pet-bounce' : ''}`}
                    style={{ transformOrigin: 'bottom center' }}
                  >
                    <PetSprite pet={unit.pet} size={64} />
                    <span
                      className="w-12 h-[4px] -mt-[3px] bg-[#1C1917]/25 pointer-events-none"
                      aria-hidden="true"
                    />
                  </div>
                </button>
              )}
            </div>

            {/* Foreground PC & Desk Slab overlapping bottom edge of window frame */}
            <div className="relative z-20 -mt-12 flex flex-col items-center pointer-events-none">
              <div
                className={`relative w-full ${
                  useCustomPcMonitor ? 'max-w-[332px]' : 'max-w-[286px]'
                }`}
              >
              <button
                type="button"
                onClick={() => {
                  dismissRoomHint();
                  onSelectHotspot('desk');
                }}
                className={`pointer-events-auto group relative flex flex-col focus-ring cursor-pointer w-full bg-transparent border-0 p-0 ${
                  useCustomPcMonitor ? 'items-start' : 'items-center'
                }`}
                aria-label="Open Desk and PC"
              >
                {/* Legacy overlay slot kept guarded out while custom pc_monitor or pc_desk PNG is active */}
                {!useCustomPcMonitor && !useCustomPcDesk && (
                  <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center" aria-hidden="true">
                    <SpriteSlot id="pc_desk" width={286} height={136} fallback={null} />
                  </div>
                )}

                {useCustomPcMonitor ? (
                  <>
                    {/* Soft steady amber focus glint near top-left monitor bezel when Studying */}
                    {isMoodStudying && (
                      <span
                        className="pointer-events-none absolute top-0 left-[24px] w-2.5 h-2.5 bg-[#FFE194] border border-[#1C1917] z-30"
                        aria-hidden="true"
                      />
                    )}

                    {/* Retro PC monitor + baked-in keyboard (96×56 native → exact 192×112 at 2×),
                        left-offset inside 332px (x=10..202) to stay clear of right-sill pet (x=224..288) */}
                    <div className="relative z-10 ml-[10px] w-[192px] h-[112px] shrink-0 group-active:translate-y-[1px] transition-transform">
                      {/* Layer 0: Live screen masked strictly behind inner bezel cutout (no bleed past bezel or keyboard) */}
                      <div
                        className={`pointer-events-none absolute z-0 overflow-hidden px-2.5 pt-1.5 flex flex-col justify-center items-center text-center ${
                          isMusicPlaying ? 'pb-[14px]' : 'pb-[6px]'
                        }`}
                        style={{
                          ...PC_MONITOR_SCREEN_BOUNDS,
                          backgroundColor: displayWatching ? '#21383B' : '#322E2B',
                        }}
                      >
                        {isMoodGaming && (
                          <div
                            className="pointer-events-none absolute inset-0 bg-[#A7F3D0] animate-pc-flicker"
                            aria-hidden="true"
                          />
                        )}
                        {/* Subtle 1px horizontal CRT scanlines inside screen cutout only */}
                        <div
                          className="pointer-events-none absolute inset-0 z-[1]"
                          style={{
                            backgroundImage:
                              'repeating-linear-gradient(to bottom, rgba(0,0,0,0.08) 0px, rgba(0,0,0,0.08) 1px, transparent 1px, transparent 3px)',
                          }}
                          aria-hidden="true"
                        />
                        {displayWatching ? (
                          <>
                            <span className="relative z-10 font-pixel text-[7px] text-[#8EE08D] tracking-wider mb-[3px] leading-none">
                              NOW WATCHING
                            </span>
                            <span className="relative z-10 font-sans font-bold text-[9.5px] text-[#F1F5CF] leading-[1.15] line-clamp-2 break-words max-w-full">
                              {displayWatching}
                            </span>
                          </>
                        ) : (
                          <>
                            <span className="relative z-10 font-pixel text-[7px] text-[#8EE08D]/85 tracking-wider leading-none mb-[3px]">
                              PC IDLE
                            </span>
                            <span className="relative z-10 inline-flex items-center justify-center gap-[3px] font-pixel text-[12px] text-[#F1F5CF] tabular-nums leading-none tracking-tight">
                              <span>{clockText}</span>
                              <span
                                className="inline-block w-[5px] h-[10px] bg-[#F1F5CF] animate-pc-cursor shrink-0"
                                aria-hidden="true"
                              />
                            </span>
                            {isOwner && (
                              <span className="relative z-10 font-pixel text-[7px] text-[#F1F5CF]/60 tracking-wider mt-[3px] leading-none">
                                TAP
                              </span>
                            )}
                          </>
                        )}

                        {/* 5 tiny GPU-only equalizer bars along bottom cutout edge when tower audio is playing */}
                        {isMusicPlaying && (
                          <div
                            className="pointer-events-none absolute bottom-[6px] left-1/2 -translate-x-1/2 z-10 flex items-end gap-[2px] h-[8px]"
                            aria-hidden="true"
                          >
                            {PC_EQ_BARS.map((bar, idx) => (
                              <span
                                key={idx}
                                className="block w-[3px] h-[8px] bg-[#D6E2C5]/75 animate-pc-eq-bar"
                                style={{
                                  ['--pc-eq-dur' as string]: bar.dur,
                                  ['--pc-eq-delay' as string]: bar.delay,
                                  ['--pc-eq-static' as string]: bar.staticScale,
                                }}
                              />
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Layer 1: Custom pixel monitor bezel + keyboard PNG sealing rounded screen corners */}
                      <img
                        src={`${getSpriteUrl(pcMonitorEntry.path)}?v=1`}
                        alt=""
                        aria-hidden="true"
                        draggable={false}
                        width={192}
                        height={112}
                        onError={() => setPcMonitorFailed(true)}
                        className="pointer-events-none absolute inset-0 z-10 w-full h-full pixel-art select-none"
                        style={{ imageRendering: 'pixelated' }}
                      />
                    </div>

                    {/* Custom wood desk strip (166×16 native → 332×32 at 2×) or brown CSS fallback */}
                    {useCustomPcDesk ? (
                      <div className="relative z-0 w-[332px] max-w-full aspect-[166/16] shrink-0">
                        {/* Future LEAVE A TREAT perch: right-side band above green snack cloth (x=109..159 native = 218..318px at 2×, resting flush on y=0 top rim). */}
                        <img
                          src={`${getSpriteUrl(pcDeskEntry.path)}?v=1`}
                          alt=""
                          aria-hidden="true"
                          draggable={false}
                          width={332}
                          height={32}
                          onError={() => setPcDeskFailed(true)}
                          className="pointer-events-none block w-full h-full pixel-art select-none"
                          style={{ imageRendering: 'pixelated' }}
                        />
                      </div>
                    ) : (
                      <div
                        className="relative z-0 w-full h-11 -mt-[1px] border-[3px] border-[#1C1917] shadow-[3px_3px_0_#1C1917] flex items-center justify-end px-3"
                        style={{ backgroundColor: '#A67C58' }}
                      >
                        <span className="font-pixel text-[9px] bg-[#F6F1E3] text-[#1C1917] border border-[#1C1917] px-2 py-0.5 shadow-[1px_1px_0_#1C1917]">
                          DESK &amp; PC
                        </span>
                      </div>
                    )}
                  </>
                ) : (
                  <>
                    {/* Soft steady amber focus glint near desk corner when Studying */}
                    {isMoodStudying && (
                      <span
                        className="pointer-events-none absolute -top-2 left-[18%] w-2.5 h-2.5 bg-[#FFE194] border border-[#1C1917] z-30"
                        aria-hidden="true"
                      />
                    )}

                    {/* Legacy CSS PC Monitor (focal point) */}
                    <div className="flex items-end gap-3 -mb-[2px]">
                      <div className="relative flex flex-col items-center">
                        <div className="w-[138px] h-[80px] bg-[#E6DBC6] border-[3px] border-[#1C1917] p-1.5 shadow-[3px_3px_0_#1C1917] group-active:translate-x-[1px] group-active:translate-y-[1px] transition-transform">
                          <div
                            className="relative w-full h-full border-2 border-[#1C1917] px-2 py-1 flex flex-col justify-center items-center text-center overflow-hidden"
                            style={{ backgroundColor: displayWatching ? '#21383B' : '#322E2B' }}
                          >
                            {/* Subtle gentle pixel screen-flicker highlight for Gaming status */}
                            {isMoodGaming && (
                              <div
                                className="pointer-events-none absolute inset-0 bg-[#A7F3D0] animate-pc-flicker"
                                aria-hidden="true"
                              />
                            )}
                            {displayWatching && (
                              <span className="relative z-10 font-pixel text-[7px] text-[#8EE08D] tracking-wider mb-0.5">
                                NOW WATCHING
                              </span>
                            )}
                            <span className={`relative z-10 ${displayWatching ? 'font-sans font-bold text-[9.5px]' : 'font-pixel text-[9px]'} text-[#F1F5CF] leading-tight line-clamp-2`}>
                              {displayWatching || 'PC IDLE'}
                            </span>
                            {!displayWatching && isOwner && (
                              <span className="relative z-10 font-pixel text-[7px] text-[#F1F5CF]/60 tracking-wider mt-1">
                                TAP
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="w-10 h-3 bg-[#9E9589] border-x-2 border-[#1C1917]" />
                      </div>

                      {/* Tiny speaker / desk lamp cup beside monitor */}
                      <div className="hidden sm:flex flex-col items-center mb-1" aria-hidden="true">
                        <div className="w-7 h-10 bg-[#3C3734] border-2 border-[#1C1917] p-1 flex flex-col items-center justify-between shadow-[2px_2px_0_#1C1917]">
                          <span className="w-3 h-3 rounded-full border border-[#1C1917]" style={{ backgroundColor: palette.accent }} />
                          <span className="w-4 h-4 rounded-full bg-[#1C1917] border border-[#6B625A]" />
                        </div>
                      </div>
                    </div>

                    {/* Desk Slab */}
                    <div
                      className="w-full h-11 border-[3px] border-[#1C1917] shadow-[3px_3px_0_#1C1917] flex items-center justify-between px-3"
                      style={{ backgroundColor: '#A67C58' }}
                    >
                      <div className="flex items-center gap-1.5">
                        <div className="w-12 h-3.5 bg-[#EFE7D4] border-2 border-[#1C1917]" />
                        <div
                          className="w-4 h-4 rounded-full border-2 border-[#1C1917]"
                          style={{ backgroundColor: palette.accent }}
                        />
                      </div>
                      <span className="font-pixel text-[9px] bg-[#F6F1E3] text-[#1C1917] border border-[#1C1917] px-2 py-0.5 shadow-[1px_1px_0_#1C1917]">
                        DESK &amp; PC
                      </span>
                    </div>
                  </>
                )}
              </button>

              {/* Desk Gifts / Treats green snack cloth slot (sibling of PC button — zero nested buttons).
                  Exact measured bounds on pc_desk.png (166×16 native = 332×32 at 2×):
                  x = 109..159 (51px native = 218..320px at 2×), top rim flush at y = 0. */}
              {useCustomPcMonitor && useCustomPcDesk && (() => {
                const visibleStack = gifts.slice(0, 3);
                const frontGift = visibleStack[0] ?? null;
                const frontMeta = frontGift ? GIFT_BY_ID[frontGift.giftId] : null;
                const stackCount = visibleStack.length;

                // Product rule 1: Owner with empty cloth renders NOTHING.
                if (isOwner && !frontGift) return null;

                // Exact opaque 32×32 (2×) bottom-flush bundle slots for 1, 2, or 3 visible FIFO gifts.
                // Index 0 (oldest/front) stays at full brightness; rear silhouettes use brightness() only.
                const stackSlots =
                  stackCount === 1
                    ? [{ x: 0, bottom: 0, z: 30, brightness: 1 }]
                    : stackCount === 2
                    ? [
                        { x: -14, bottom: 0, z: 30, brightness: 1 },
                        { x: 14, bottom: 0, z: 20, brightness: 0.92 },
                      ]
                    : [
                        { x: 0, bottom: 0, z: 30, brightness: 1 },
                        { x: -18, bottom: 0, z: 20, brightness: 0.9 },
                        { x: 18, bottom: 0, z: 10, brightness: 0.84 },
                      ];

                const bundleWidthPx = stackCount === 1 ? 44 : stackCount === 2 ? 64 : 72;

                const giftSparkles = frontGift ? (
                  <span className="pointer-events-none absolute inset-0 z-40" aria-hidden="true">
                    {/* Sparkle A: 3×3 warm dot, outer upper-left flank, rises 15px (17px below window frame) */}
                    <span
                      className="gift-sparkle-a absolute w-[3px] h-[3px] bg-[#FFF4C7]"
                      style={{ top: '12px', left: '-2px' }}
                    />
                    {/* Sparkle B: 5×5 crisp pixel 4-point +, outer upper-right flank, rises 18px (14px below window frame) */}
                    <svg
                      width="5"
                      height="5"
                      viewBox="0 0 5 5"
                      shapeRendering="crispEdges"
                      className="gift-sparkle-b absolute pixel-art"
                      style={{ top: '12px', right: '-2px' }}
                    >
                      <rect x="2" y="0" width="1" height="5" fill="#FFE082" />
                      <rect x="0" y="2" width="5" height="1" fill="#FFE082" />
                    </svg>
                    {/* Sparkle C: 3×3 cream dot, upper-center above flat 32px gifts, rises 13px (15px below window frame) */}
                    <span
                      className="gift-sparkle-c absolute w-[3px] h-[3px] bg-[#F8F4EC]"
                      style={{ top: '8px', left: '50%', marginLeft: '-1px' }}
                    />
                  </span>
                ) : null;

                const giftStackNodes = visibleStack.map((gift, idx) => {
                  const slot = stackSlots[idx];
                  return (
                    <span
                      key={gift.id}
                      className="pointer-events-none absolute bottom-0 left-1/2 -ml-[16px] w-[32px] h-[32px] min-w-[32px] max-w-none shrink-0 block leading-none"
                      style={{
                        bottom: `${slot.bottom}px`,
                        zIndex: slot.z,
                        transform: `translateX(${slot.x}px)`,
                        filter: slot.brightness < 1 ? `brightness(${slot.brightness})` : undefined,
                      }}
                    >
                      <GiftSprite giftId={gift.giftId} size={32} />
                    </span>
                  );
                });

                return (
                  <div
                    className="pointer-events-none absolute inset-x-0 bottom-0 z-20 aspect-[166/16]"
                  >
                    <div
                      className="pointer-events-none absolute bottom-full flex items-end justify-center"
                      style={{
                        left: '65.6627%',
                        width: '30.7229%',
                      }}
                    >
                      {isOwner && frontGift && frontMeta ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            dismissRoomHint();
                            onOpenOwnerGift?.();
                          }}
                          aria-label={`Open ${frontMeta.label} from ${frontGift.fromName}${
                            gifts.length > 1 ? ` (1 of ${gifts.length})` : ''
                          }`}
                          style={{ width: `${bundleWidthPx}px` }}
                          className="pointer-events-auto relative min-h-[44px] overflow-visible flex items-end justify-center bg-transparent border-0 p-0 cursor-pointer focus-ring active:translate-y-[1px] transition-transform motion-reduce:transition-none"
                        >
                          {giftStackNodes}
                          {giftSparkles}
                        </button>
                      ) : !isOwner && frontGift && frontMeta ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            dismissRoomHint();
                            onOpenPeekGift?.();
                          }}
                          aria-label={`View ${frontMeta.label} left by ${frontGift.fromName}${
                            gifts.length > 1 ? ` (1 of ${gifts.length})` : ''
                          }`}
                          style={{ width: `${bundleWidthPx}px` }}
                          className="pointer-events-auto relative min-h-[44px] overflow-visible flex items-end justify-center bg-transparent border-0 p-0 cursor-pointer focus-ring hover:brightness-105 active:translate-y-[1px] transition-transform motion-reduce:transition-none"
                        >
                          {giftStackNodes}
                          {giftSparkles}
                        </button>
                      ) : useCustomDropGiftButton ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            dismissRoomHint();
                            onOpenDropGift?.();
                          }}
                          aria-label="Drop a gift"
                          className="pointer-events-auto relative min-h-[36px] mb-[2px] flex items-center justify-center bg-transparent border-0 shadow-none p-0 cursor-pointer focus-ring hover:brightness-105 active:translate-y-[1px] transition-transform motion-reduce:transition-none"
                          style={{
                            width: `${dropGiftButtonWidth}px`,
                            height: `${dropGiftButtonHeight}px`,
                          }}
                        >
                          <img
                            src={`${getSpriteUrl(dropGiftButtonEntry.path)}?v=1`}
                            width={dropGiftButtonWidth}
                            height={dropGiftButtonHeight}
                            alt=""
                            aria-hidden="true"
                            draggable={false}
                            onError={() => setDropGiftButtonFailed(true)}
                            className="pixel-art pointer-events-none select-none block"
                            style={{ imageRendering: 'pixelated' }}
                          />
                          {/* Flat face zone measured on drop_gift_button.png (48×18 native):
                              x=3..44, y=3..14 (42×12 native = 84×24px at 2×), #454A4F slate (lum 0.067). */}
                          <span
                            aria-hidden="true"
                            className="pointer-events-none absolute flex items-center justify-center font-pixel text-[9px] leading-none tracking-[0.03em] whitespace-nowrap uppercase select-none"
                            style={{
                              left: '6px',
                              top: '6px',
                              width: '84px',
                              height: '24px',
                              color: '#F8F4EC',
                            }}
                          >
                            DROP GIFT
                          </span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            dismissRoomHint();
                            onOpenDropGift?.();
                          }}
                          aria-label="Drop gift"
                          className="pointer-events-auto min-h-[36px] px-1.5 mb-[2px] flex items-center justify-center gap-1 bg-[#F6F1E3]/95 hover:bg-[#FFE194] text-[#1C1917] border-2 border-[#1C1917] shadow-[2px_2px_0_#1C1917] cursor-pointer focus-ring active:translate-y-[1px] transition-transform motion-reduce:transition-none whitespace-nowrap"
                        >
                          <DropGiftPlusIcon size={12} />
                          <span className="font-pixel text-[7px] leading-none">DROP GIFT</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })()}
              </div>
            </div>
          </div>
        </div>

        {/* 4. FLOOR + DEDICATED MAIL & DOOR BAR */}
        <div
          className="relative z-20 px-3 pt-3 pb-3 border-t-2 border-[#1C1917] shrink-0"
          style={{
            backgroundColor: palette.floor,
            backgroundImage: `repeating-linear-gradient(90deg, transparent 0 38px, ${floorDark}44 38px 40px)`,
          }}
        >
          {isOwner && !isGoogleLinked && !guestNudgeDismissed && onConnectGoogle && (
            <div className="mb-2 px-2.5 py-1.5 bg-[#FAF0CA] border-2 border-[#1C1917] shadow-[2px_2px_0_#1C1917] flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-[#1C1917] leading-tight min-w-0 truncate">
                Guest session · Link Google to keep your room
              </span>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  disabled={accountBusy}
                  onClick={onConnectGoogle}
                  className="zine-btn-sm bg-[#FFE194] text-[#1C1917] font-pixel text-[8px] px-2 py-1 whitespace-nowrap disabled:opacity-60"
                >
                  {accountBusy ? '...' : 'LINK'}
                </button>
                <button
                  type="button"
                  onClick={dismissGuestNudge}
                  aria-label="Dismiss Google link reminder"
                  className="w-6 h-6 flex items-center justify-center border border-[#1C1917] bg-[#F6F1E3] text-[#1C1917] hover:bg-[#EFE7D4] cursor-pointer focus-ring"
                >
                  <X className="w-3 h-3" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}

          {isOwner ? (
            <button
              type="button"
              onClick={() => onSelectHotspot('door')}
              className={`zine-btn w-full min-h-[54px] px-3 py-2 flex items-center justify-between gap-2 text-left ${
                hasOwnerAlert ? 'bg-[#FAF0CA]' : 'bg-[#F6F1E3]'
              }`}
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <SpriteSlot
                    id="mail_slot"
                    width={20}
                    height={14}
                    fallback={<PixelEnvelope size={16} hasUnread={showMailAlert || showVoiceAlert || showRentAlert} />}
                  />
                  <span className="font-pixel text-[10px] text-[#1C1917]">
                    {showMailAlert ? `${unreadCount} NEW MAIL` : 'MAIL SLOT'}
                  </span>
                  {showStampAlert && (
                    <span
                      className="w-2.5 h-2.5 bg-[#D9534F] border border-[#1C1917] shrink-0"
                      title="New tarot fortune"
                      aria-label="New tarot fortune"
                    />
                  )}
                  {showVoiceAlert && (
                    <span
                      className="w-2.5 h-2.5 bg-[#D9534F] border border-[#1C1917] shrink-0"
                      title={`${voiceNoteCount} voice ${voiceNoteCount === 1 ? 'note' : 'notes'}`}
                      aria-label={`${voiceNoteCount} voice ${voiceNoteCount === 1 ? 'note' : 'notes'}`}
                    />
                  )}
                  {showRentAlert && (
                    <span className="font-pixel text-[8px] bg-[#D9534F] text-[#FFFDF7] border border-[#1C1917] px-1.5 py-0.5 whitespace-nowrap">
                      RENT DUE
                    </span>
                  )}
                </div>
                <p className="text-[12px] text-[#4E4944] truncate mt-0.5">
                  {showRentAlert
                    ? `${rentDueCount} rent slip${rentDueCount > 1 ? 's' : ''} waiting for 1 rec`
                    : showVoiceAlert
                    ? `${voiceNoteCount} voice ${voiceNoteCount === 1 ? 'note' : 'notes'} · Private inbox`
                    : totalStampVisits > 0
                    ? `${totalStampVisits} ${totalStampVisits === 1 ? 'visit' : 'visits'} · Private inbox`
                    : 'No tarot cards yet · Private inbox'}
                </p>
              </div>
              <span
                className={`font-pixel text-[9px] px-2.5 py-2 border-2 border-[#1C1917] shrink-0 whitespace-nowrap ${
                  hasOwnerAlert ? 'bg-[#D9534F] text-[#FFFDF7]' : 'bg-[#FFE194] text-[#1C1917]'
                }`}
              >
                OPEN INBOX
              </span>
            </button>
          ) : (
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={onOpenVoiceNote}
                className="zine-btn w-full bg-[#E8A849] text-[#1C1917] font-pixel text-[9.5px] min-[380px]:text-[10.5px] min-h-[50px] px-2 flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <PixelMicIcon className="w-4 h-4 shrink-0" />
                <span>VOICE NOTE</span>
              </button>
              <button
                type="button"
                onClick={() => onSelectHotspot('door')}
                className="zine-btn w-full bg-[#2D5D9B] text-[#FFFDF7] font-pixel text-[9.5px] min-[380px]:text-[10.5px] min-h-[50px] px-2 flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <SpriteSlot id="icon_mail" width={16} height={16} fallback={<Mail className="w-4 h-4 shrink-0" />} />
                <span>SLIP NOTE</span>
              </button>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
