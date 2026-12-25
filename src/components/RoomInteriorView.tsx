import { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowUp, Mail, Palette, Stamp, X } from 'lucide-react';
import { getContrastText, mixHex } from '../lib/palettes';
import {
  normalizeShelfDecor,
  SHELF_DECOR_OPTIONS,
  type AtmosphereMode,
  type HotspotId,
  type RoomPalette,
  type StampId,
  type StormStrike,
  type Unit,
} from '../lib/types';
import { AtmosphereIcon } from './AtmosphereIcon';
import {
  getRoomWeatherTint,
  PetSprite,
  PixelEnvelope,
  resolveShelfBooks,
  ShelfBookSprite,
  ShelfDecorSprite,
  SkyBackdrop,
  StampSprite,
} from './PixelArt';
import { SpriteSlot } from './SpriteSlot';

interface RoomInteriorViewProps {
  unit: Unit;
  previewPalette?: RoomPalette | null;
  isOwner: boolean;
  atmosphere: AtmosphereMode;
  stormStrike?: StormStrike | null;
  unreadCount: number;
  rentDueCount?: number;
  totalStampVisits: number;
  hasUnreadStamps: boolean;
  stampBusy: boolean;
  floatingStamp: { key: number; stampId: StampId } | null;
  slideDir: 'up' | 'down' | null;
  canGoUp: boolean;
  canGoDown: boolean;
  onBack: () => void;
  onElevator: (dir: 'up' | 'down') => void;
  onCycleAtmosphere: () => void;
  onOpenEdit: (tab?: 'palette' | 'room') => void;
  onSelectHotspot: (hotspot: HotspotId, options?: { shelfTab?: 'books' | 'decor' }) => void;
  onLeaveStamp: () => void;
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
  isOwner,
  atmosphere,
  stormStrike = null,
  unreadCount,
  rentDueCount = 0,
  totalStampVisits,
  hasUnreadStamps,
  stampBusy,
  floatingStamp,
  slideDir,
  canGoUp,
  canGoDown,
  onBack,
  onElevator,
  onCycleAtmosphere,
  onOpenEdit,
  onSelectHotspot,
  onLeaveStamp,
}: RoomInteriorViewProps) {
  const palette = previewPalette || unit.palette;
  const wallText = getContrastText(palette.wall);
  const floorDark = mixHex(palette.floor, '#1C1917', 0.22);
  const accentDark = mixHex(palette.accent, '#1C1917', 0.22);
  const weatherTint = getRoomWeatherTint(atmosphere);
  const playingGame = unit.games.find((g) => g.playing) || unit.games[0];

  // Client-side only tap-to-pet state (zero Firestore writes)
  const [petBounceKey, setPetBounceKey] = useState(0);
  const [petBouncing, setPetBouncing] = useState(false);
  const [particles, setParticles] = useState<PetParticle[]>([]);
  const [hintSeen, setHintSeen] = useState<boolean>(() => readRoomHintSeen());
  const particleSeqRef = useRef(0);
  const cleanupTimersRef = useRef<number[]>([]);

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

  useEffect(() => {
    setPetBouncing(false);
    setParticles([]);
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

  const isCozyGlow = atmosphere === 'NIGHT' || atmosphere === 'DUSK' || atmosphere === 'STORM';
  const showStampAlert = isOwner && hasUnreadStamps;
  const showMailAlert = isOwner && unreadCount > 0;
  const showRentAlert = isOwner && rentDueCount > 0;
  const hasOwnerAlert = showMailAlert || showStampAlert || showRentAlert;

  return (
    <div className="relative w-full h-full flex flex-col bg-[#F6F1E3] overflow-hidden">
      {/* Top Bar */}
      <header className="relative z-20 px-2 py-2 flex items-center justify-between gap-1.5 bg-[#F6F1E3] border-b-2 border-[#1C1917] shrink-0">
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
            <span className="font-bold text-[14px] truncate">{unit.ownerName}</span>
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
            onClick={onCycleAtmosphere}
            aria-label={`Weather: ${atmosphere}. Tap to change.`}
            title={`Sky: ${atmosphere}`}
            className="zine-btn-sm bg-[#FFFDF7] text-[#1C1917] min-w-[36px] min-h-[40px] flex items-center justify-center"
          >
            <AtmosphereIcon atmosphere={atmosphere} scale={1} fallbackClassName="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            disabled={!canGoUp}
            onClick={() => onElevator('up')}
            aria-label="Elevator up"
            className="zine-btn-sm bg-[#FFFDF7] min-w-[36px] min-h-[40px] flex items-center justify-center"
          >
            <SpriteSlot id="icon_elevator_up" width={16} height={16} fallback={<ArrowUp className="w-3.5 h-3.5" />} />
          </button>
          <button
            type="button"
            disabled={!canGoDown}
            onClick={() => onElevator('down')}
            aria-label="Elevator down"
            className="zine-btn-sm bg-[#FFFDF7] min-w-[36px] min-h-[40px] flex items-center justify-center"
          >
            <SpriteSlot id="icon_elevator_down" width={16} height={16} fallback={<ArrowDown className="w-3.5 h-3.5" />} />
          </button>
          {isOwner && (
            <button
              type="button"
              onClick={() => onOpenEdit('palette')}
              aria-label="Customize room palette"
              className="zine-btn-sm bg-[#FFE194] min-w-[36px] min-h-[40px] flex items-center justify-center"
            >
              <SpriteSlot id="icon_palette" width={16} height={16} fallback={<Palette className="w-3.5 h-3.5" />} />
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
        className={`relative flex-1 min-h-0 flex flex-col overflow-hidden ${slideClass}`}
        style={{ backgroundColor: palette.wall, color: wallText }}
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
          {/* Hanging Ceiling Lamp (31×20 × 2f @ 2× = 62×40, topPad: 0 flush to header; static ON/OFF state) */}
          <div className="relative flex justify-center shrink-0">
            {atmosphere !== 'DAY' && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 w-[600px] h-[440px] -z-10"
              >
                <div
                  className="w-full h-full animate-lamp-glow transition-opacity duration-300"
                  style={{
                    transformOrigin: '50% 36px',
                    backgroundImage:
                      atmosphere === 'NIGHT' || atmosphere === 'STORM'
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
              frame={atmosphere === 'DAY' ? 0 : 1}
              alt=""
              fallback={
                <div className="flex flex-col items-center">
                  <div className="w-[2px] h-3.5 bg-[#1C1917]" />
                  <div
                    className="w-16 h-5 border-2 border-[#1C1917]"
                    style={{
                      backgroundColor: palette.lamp,
                      boxShadow: isCozyGlow ? `0 3px 0 ${palette.lamp}66` : 'none',
                    }}
                  />
                </div>
              }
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
                      alt=""
                      fallback={
                        <div className="w-full">
                          <div className="w-full h-3 bg-[#8A6548] border-2 border-[#1C1917] shadow-[2px_2px_0_#1C1917]" />
                          <div className="w-[82%] mx-auto flex justify-between px-2">
                            <div className="w-2.5 h-2.5 bg-[#5E4034] border-x-2 border-b-2 border-[#1C1917]" />
                            <div className="w-2.5 h-2.5 bg-[#5E4034] border-x-2 border-b-2 border-[#1C1917]" />
                          </div>
                        </div>
                      }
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
          <div className="relative flex-1 min-h-[210px] [@media(max-height:660px)]:min-h-[168px] flex flex-col justify-end my-1">
            {/* Window container wraps BOTH window picker button AND independent tap-to-pet button */}
            <div className="relative w-full flex-1 min-h-[164px] [@media(max-height:660px)]:min-h-[140px] max-h-[246px]">
              {/* Main Window Button -> Opens Status & Companion picker */}
              <button
                type="button"
                onClick={() => {
                  dismissRoomHint();
                  onSelectHotspot('window');
                }}
                className="group relative w-full h-full border-[3px] border-[#1C1917] overflow-hidden shadow-[3px_3px_0_#1C1917] focus-ring cursor-pointer block"
                aria-label="Open Windowsill, Weather Status, and Companion"
              >
                <SkyBackdrop mode={atmosphere} compact insideWindow stormStrike={stormStrike} />

                {/* Flat-stepped window lighting details */}
                {atmosphere === 'DAY' && (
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

                {atmosphere === 'DUSK' && (
                  <div className="pointer-events-none absolute inset-x-0 bottom-5 h-7 bg-[#F5B084]/26 z-[5]" aria-hidden="true" />
                )}

                {atmosphere === 'STORM' && stormStrike && (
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

                {/* Side curtains matching accent */}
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

                {/* Window crossbars (+ pale frost-blue mullions in SNOW, crisp rim on STORM flash) */}
                <div
                  className="absolute left-1/2 top-0 bottom-5 w-[3px] -translate-x-1/2 z-10 pointer-events-none"
                  style={{
                    backgroundColor: '#1C1917',
                    boxShadow:
                      atmosphere === 'SNOW'
                        ? '2px 0 0 rgba(220,238,255,0.65)'
                        : atmosphere === 'STORM' && stormStrike
                        ? '2px 0 0 rgba(255,248,223,0.45)'
                        : 'none',
                  }}
                />
                <div
                  className="absolute inset-x-0 top-[46%] h-[3px] z-10 pointer-events-none"
                  style={{
                    backgroundColor: '#1C1917',
                    boxShadow:
                      atmosphere === 'SNOW'
                        ? '0 -2px 0 rgba(220,238,255,0.65)'
                        : atmosphere === 'STORM' && stormStrike
                        ? '0 -2px 0 rgba(255,248,223,0.45)'
                        : 'none',
                  }}
                />

                {/* Optional custom window frame overlay (center transparent) */}
                <div className="pointer-events-none absolute inset-0 z-10" aria-hidden="true">
                  <SpriteSlot id="window_frame" width={362} height={190} className="w-full h-full object-fill" fallback={null} />
                </div>

                {/* Tiny weather badge tucked in upper-left glass pane */}
                <span className="absolute left-6 top-2 z-20 font-pixel text-[8px] bg-[#F6F1E3]/90 text-[#1C1917] border border-[#1C1917] px-1.5 py-0.5">
                  {atmosphere}
                </span>

                {/* Wooden windowsill + optional dusk/snow highlight edge */}
                <div
                  className="absolute inset-x-0 bottom-0 h-5 border-t-2 border-[#1C1917] z-10"
                  style={{
                    backgroundColor: '#E6DBC6',
                    borderTopColor: atmosphere === 'SNOW' ? '#DCEEFF' : '#1C1917',
                    boxShadow:
                      atmosphere === 'DUSK'
                        ? 'inset 0 3px 0 #F5B084'
                        : atmosphere === 'SNOW'
                        ? 'inset 0 3px 0 #FFFDF7'
                        : 'none',
                  }}
                />
              </button>

              {/* Dedicated corner STATUS / EDIT pill on left sill (prevents tapping conflict with pet) */}
              <button
                type="button"
                onClick={() => {
                  dismissRoomHint();
                  onSelectHotspot('window');
                }}
                className="absolute bottom-[3px] left-6 z-30 font-pixel text-[7px] bg-[#F6F1E3] text-[#1C1917] border border-[#1C1917] px-2 py-[3px] shadow-[1px_1px_0_#1C1917] active:translate-y-[1px] cursor-pointer"
                aria-label={isOwner ? 'Edit status and companion' : 'View status and companion'}
              >
                {isOwner ? 'STATUS · EDIT' : 'STATUS'}
              </button>

              {/* Occasional slow rising pixel zZz for Asleep / Night owl mood */}
              {isMoodSleep && (
                <span
                  className="pointer-events-none absolute bottom-[86px] right-[72px] z-30 font-pixel text-[9px] text-[#1C1917] bg-[#FFFDF7]/90 border border-[#1C1917] px-1 py-0.5 animate-mood-zzz"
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
                  className="absolute bottom-[20px] right-5 z-30 min-w-[64px] min-h-[64px] flex flex-col items-center justify-end cursor-pointer focus-ring bg-transparent border-0 p-0"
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
              <button
                type="button"
                onClick={() => {
                  dismissRoomHint();
                  onSelectHotspot('desk');
                }}
                className="pointer-events-auto group relative flex flex-col items-center focus-ring cursor-pointer w-full max-w-[286px]"
                aria-label="Open Desk and PC games"
              >
                {/* Optional custom PC+desk PNG overlay (renders nothing unless enabled) */}
                <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center" aria-hidden="true">
                  <SpriteSlot id="pc_desk" width={286} height={136} fallback={null} />
                </div>

                {/* Soft steady amber focus glint near desk corner when Studying */}
                {isMoodStudying && (
                  <span
                    className="pointer-events-none absolute -top-2 left-[18%] w-2.5 h-2.5 bg-[#FFE194] border border-[#1C1917] z-30"
                    aria-hidden="true"
                  />
                )}

                {/* Crisp PC Monitor (focal point) */}
                <div className="flex items-end gap-3 -mb-[2px]">
                  <div className="relative flex flex-col items-center">
                    <div className="w-[138px] h-[80px] bg-[#E6DBC6] border-[3px] border-[#1C1917] p-1.5 shadow-[3px_3px_0_#1C1917] group-active:translate-x-[1px] group-active:translate-y-[1px] transition-transform">
                      <div
                        className="relative w-full h-full border-2 border-[#1C1917] px-2 py-1 flex flex-col justify-center items-center text-center overflow-hidden"
                        style={{ backgroundColor: playingGame ? '#21383B' : '#322E2B' }}
                      >
                        {/* Subtle gentle pixel screen-flicker highlight for Gaming status */}
                        {isMoodGaming && (
                          <div
                            className="pointer-events-none absolute inset-0 bg-[#A7F3D0] animate-pc-flicker"
                            aria-hidden="true"
                          />
                        )}
                        {playingGame && (
                          <span className="relative z-10 font-pixel text-[7px] text-[#8EE08D] tracking-wider mb-0.5">
                            {playingGame.playing ? 'NOW PLAYING' : 'FAVORITE'}
                          </span>
                        )}
                        <span className="relative z-10 font-pixel text-[9px] text-[#F1F5CF] leading-tight line-clamp-2">
                          {playingGame ? playingGame.title : 'PC IDLE'}
                        </span>
                        {!playingGame && isOwner && (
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
                    PC ({unit.games.length}/4)
                  </span>
                </div>
              </button>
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
                    fallback={<PixelEnvelope size={16} hasUnread={showMailAlert || showRentAlert} />}
                  />
                  <span className="font-pixel text-[10px] text-[#1C1917]">
                    {showMailAlert ? `${unreadCount} NEW MAIL` : 'MAIL SLOT'}
                  </span>
                  {showStampAlert && (
                    <span
                      className="w-2.5 h-2.5 bg-[#D9534F] border border-[#1C1917] shrink-0"
                      title="New door stamp"
                      aria-label="New door stamp"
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
                    : totalStampVisits > 0
                    ? `${totalStampVisits} ${totalStampVisits === 1 ? 'visit' : 'visits'} · Private inbox`
                    : 'No stamps yet · Private inbox'}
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
              <div className="relative">
                {floatingStamp && (
                  <div
                    key={floatingStamp.key}
                    className="pointer-events-none absolute left-1/2 -top-2 z-30 animate-stamp-float"
                    aria-hidden="true"
                  >
                    <StampSprite stampId={floatingStamp.stampId} />
                  </div>
                )}
                <button
                  type="button"
                  disabled={stampBusy}
                  onClick={onLeaveStamp}
                  className="zine-btn w-full bg-[#E8A849] text-[#1C1917] font-pixel text-[9.5px] min-[380px]:text-[10.5px] min-h-[50px] px-2 flex items-center justify-center gap-1.5 whitespace-nowrap"
                >
                  <Stamp className="w-4 h-4 shrink-0" />
                  <span>{stampBusy ? 'STAMPING...' : 'LEAVE STAMP'}</span>
                </button>
              </div>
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
