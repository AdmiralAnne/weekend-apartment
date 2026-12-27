import { useEffect, useState } from 'react';
import { Copy, Download, MoreHorizontal } from 'lucide-react';
import { getWallTileTextMeta, resolveWallId } from '../lib/palettes';
import { getWallTileOption, type AtmosphereMode, type StormStrike, type Tower, type Unit, type UnitId } from '../lib/types';
import { getSpriteUrl, SPRITE_MANIFEST } from '../sprites/manifest';
import { AtmosphereIcon } from './AtmosphereIcon';
import { CreditsModal } from './CreditsModal';
import { PetSprite, PixelEnvelope, SkyBackdrop } from './PixelArt';
import { SpriteSlot, StringLightsStrip, TiledSpriteOverlay } from './SpriteSlot';

const SHOW_ROOFTOP_NOTE_COUNT = true;
const CREDITS_FRAME_MS = 800;

interface TowerExteriorViewProps {
  tower: Tower;
  units: Unit[];
  myUnitId: UnitId | null;
  unreadCount: number;
  rentDueCount?: number;
  unreadStampCount?: number;
  rooftopCount: number;
  atmosphere: AtmosphereMode;
  stormStrike?: StormStrike | null;
  isHost: boolean;
  showInstall?: boolean;
  currentUid?: string | null;
  displayName?: string;
  isStandalone?: boolean;
  onOpenInstall?: () => void;
  onCycleAtmosphere: () => void;
  onCopyInvite: () => void;
  onOpenHostMenu: () => void;
  onOpenRooftop: () => void;
  onVisitUnit: (unit: Unit) => void;
  onClaimUnit: (unitId: UnitId) => void;
  onClaimNextOpen: () => void;
  onOpenWaitlist?: () => void;
  onGoHome: () => void;
}

let warnedWindowSprite = false;
let warnedWindowSnowSprite = false;

function ExteriorUnitWindow({
  windowBg,
  lampGlow,
  isSnow,
}: {
  windowBg: string;
  lampGlow: string;
  isSnow: boolean;
}) {
  const entry = SPRITE_MANIFEST.window_closed;
  const snowEntry = SPRITE_MANIFEST.window_snow;
  const [imgFailed, setImgFailed] = useState(false);
  const [snowImgFailed, setSnowImgFailed] = useState(false);
  const useCustom = entry.enabled && !imgFailed;

  if (!useCustom) {
    return (
      <div
        className="absolute right-2 top-2 w-9 h-8 border-2 border-[#1C1917] flex items-center justify-center overflow-hidden z-10"
        style={{ backgroundColor: windowBg, boxShadow: lampGlow }}
      >
        <div className="absolute inset-y-0 left-1/2 w-[1px] bg-[#1C1917]/60" />
        <div className="absolute inset-x-0 top-1/2 h-[1px] bg-[#1C1917]/60" />
      </div>
    );
  }

  const renderW = entry.width * 2;
  const renderH = entry.height * 2;
  const src = getSpriteUrl(entry.path);
  const showSnowOverlay = isSnow && entry.enabled && snowEntry.enabled && !snowImgFailed;
  const snowSrc = getSpriteUrl(snowEntry.path);

  return (
    <div
      className="absolute right-2 top-2 z-10 border-0 p-0 overflow-hidden pointer-events-none"
      style={{
        width: `${renderW}px`,
        height: `${renderH}px`,
        boxSizing: 'content-box',
        boxShadow: lampGlow,
      }}
      aria-hidden="true"
    >
      {/* Inset glow fill 2px inside the sprite's opaque ink border */}
      <div
        className="absolute inset-[2px] pointer-events-none"
        style={{ backgroundColor: windowBg }}
      />
      <img
        src={src}
        alt=""
        draggable={false}
        width={renderW}
        height={renderH}
        onError={() => {
          if (!warnedWindowSprite) {
            warnedWindowSprite = true;
            console.warn(
              `[SpriteSlot] Missing or unreadable custom sprite "window_closed" at ${src}. Falling back to procedural window.`
            );
          }
          setImgFailed(true);
        }}
        className="relative block max-w-none pixel-art select-none"
        style={{
          width: `${renderW}px`,
          height: `${renderH}px`,
          imageRendering: 'pixelated',
        }}
      />
      {showSnowOverlay && (
        <img
          src={snowSrc}
          alt=""
          draggable={false}
          width={renderW}
          height={renderH}
          onError={() => {
            if (!warnedWindowSnowSprite) {
              warnedWindowSnowSprite = true;
              console.warn(
                `[SpriteSlot] Missing or unreadable custom sprite "window_snow" at ${snowSrc}. Hiding snow overlay.`
              );
            }
            setSnowImgFailed(true);
          }}
          className="absolute inset-0 w-full h-full pointer-events-none pixel-art select-none"
          style={{ imageRendering: 'pixelated' }}
        />
      )}
    </div>
  );
}

let warnedCreditsSprite = false;

function CreditsIconSprite() {
  const entry = SPRITE_MANIFEST.credits_icon;
  const [imgFailed, setImgFailed] = useState(false);
  const [frame, setFrame] = useState(0);
  const [reducedMotion, setReducedMotion] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false
  );

  const src = getSpriteUrl(entry.path);
  const useCustom = entry.enabled && !imgFailed;

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    setReducedMotion(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    if (!useCustom) return;
    const img = new Image();
    img.onerror = () => {
      if (!warnedCreditsSprite) {
        warnedCreditsSprite = true;
        console.warn(
          `[SpriteSlot] Missing or unreadable custom sprite "credits_icon" at ${src}. Using pixel "i" fallback.`
        );
      }
      setImgFailed(true);
    };
    img.src = src;
  }, [useCustom, src]);

  useEffect(() => {
    if (!useCustom || entry.frames <= 1 || reducedMotion) {
      setFrame(0);
      return;
    }
    const timer = window.setInterval(() => {
      setFrame((prev) => (prev + 1) % entry.frames);
    }, CREDITS_FRAME_MS);
    return () => window.clearInterval(timer);
  }, [useCustom, entry.frames, reducedMotion]);

  if (!useCustom) {
    return (
      <svg
        className="pixel-art block shrink-0 select-none"
        width="32"
        height="32"
        viewBox="0 0 16 16"
        shapeRendering="crispEdges"
        aria-hidden="true"
      >
        <rect x="2" y="2" width="12" height="12" fill="#1C1917" />
        <rect x="3" y="3" width="10" height="10" fill="#FFE194" />
        <rect x="7" y="5" width="2" height="2" fill="#1C1917" />
        <rect x="7" y="8" width="2" height="4" fill="#1C1917" />
      </svg>
    );
  }

  const scale = 2;
  const displayW = entry.width * scale;
  const displayH = entry.height * scale;
  const sheetW = entry.width * entry.frames * scale;

  return (
    <span
      className="block shrink-0 pixel-art select-none"
      aria-hidden="true"
      style={{
        width: `${displayW}px`,
        height: `${displayH}px`,
        backgroundImage: `url('${src}')`,
        backgroundRepeat: 'no-repeat',
        backgroundSize: `${sheetW}px ${displayH}px`,
        backgroundPosition: `${-frame * displayW}px 0px`,
        imageRendering: 'pixelated',
      }}
    />
  );
}

export function TowerExteriorView({
  tower,
  units,
  myUnitId,
  unreadCount,
  rentDueCount = 0,
  unreadStampCount = 0,
  rooftopCount,
  atmosphere,
  stormStrike = null,
  isHost,
  showInstall = false,
  currentUid = null,
  displayName = '',
  isStandalone = false,
  onOpenInstall,
  onCycleAtmosphere,
  onCopyInvite,
  onOpenHostMenu,
  onOpenRooftop,
  onVisitUnit,
  onClaimUnit,
  onClaimNextOpen,
  onOpenWaitlist,
  onGoHome,
}: TowerExteriorViewProps) {
  const [creditsOpen, setCreditsOpen] = useState(false);
  const occupiedCount = units.filter((u) => u.occupied).length;
  const hasVacant = occupiedCount < 8;
  const isDarkSky = atmosphere === 'NIGHT' || atmosphere === 'STORM';
  const isSnow = atmosphere === 'SNOW';

  const unitMap = new Map(units.map((u) => [u.unitId, u]));
  const floors: [UnitId, UnitId][] = [
    ['4A', '4B'],
    ['3A', '3B'],
    ['2A', '2B'],
    ['1A', '1B'],
  ];

  return (
    <div className="relative w-full h-full flex flex-col overflow-hidden">
      <SkyBackdrop mode={atmosphere} stormStrike={stormStrike} starBottomClip="568px" />

      {/* Compact Top Header */}
      <header className="relative z-20 px-2.5 pt-2.5 pb-2 flex items-center justify-between gap-1.5 bg-[#F6F1E3]/95 border-b-2 border-[#1C1917] shrink-0">
        <button
          type="button"
          onClick={onGoHome}
          className="min-w-0 text-left flex-1 focus-ring"
          title="Back to lobby"
        >
          <div className="flex items-center gap-1.5 min-w-0">
            <h1 className="font-pixel text-[11px] leading-tight truncate text-[#1C1917]">
              {tower.name}
            </h1>
            {isHost && (
              <span
                className="font-pixel text-[7px] px-1 py-[2px] border border-[#1C1917] bg-[#FFE194] text-[#1C1917] shrink-0 leading-none"
                title="You are the verified Landlord / Host of this tower"
              >
                HOST
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5 text-[11px] text-[#5C554F] mt-0.5 tabular-nums">
            <span className="font-bold text-[#1C1917]">{occupiedCount} / 8</span>
            <span aria-hidden="true">·</span>
            <span>{tower.code}</span>
          </div>
        </button>

        <div className="flex items-center gap-1 shrink-0">
          {showInstall && onOpenInstall && (
            <button
              type="button"
              onClick={onOpenInstall}
              aria-label="Install app"
              title="Install app"
              className="zine-btn-sm bg-[#DCE5CE] text-[#1C1917] font-pixel text-[8px] px-1.5 min-w-[36px] min-h-[38px] flex items-center justify-center gap-1 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden min-[420px]:inline">INSTALL</span>
            </button>
          )}

          <button
            type="button"
            onClick={onCopyInvite}
            aria-label="Copy invite link"
            className="zine-btn-sm bg-[#FFE194] text-[#1C1917] font-pixel text-[8px] px-2 min-h-[38px] flex items-center gap-1 whitespace-nowrap"
          >
            <Copy className="w-3.5 h-3.5 shrink-0" />
            <span>INVITE</span>
          </button>

          <button
            type="button"
            onClick={onCycleAtmosphere}
            aria-label={`Atmosphere: ${atmosphere}. Tap to change.`}
            title={`Sky: ${atmosphere}`}
            className="zine-btn-sm bg-[#FFFDF7] text-[#1C1917] min-w-[36px] min-h-[38px] flex items-center justify-center"
          >
            <AtmosphereIcon atmosphere={atmosphere} scale={1} fallbackClassName="w-4 h-4" />
          </button>

          {isHost && (
            <button
              type="button"
              onClick={onOpenHostMenu}
              aria-label="Host menu"
              className="zine-btn-sm bg-[#EFE7D4] text-[#1C1917] min-w-[36px] min-h-[38px] flex items-center justify-center"
            >
              <MoreHorizontal className="w-4 h-4" />
            </button>
          )}
        </div>
      </header>

      {/* Main Cutaway Tower Column */}
      <div className="relative z-10 flex-1 min-h-0 flex flex-col justify-end px-[5px] pt-2 overflow-y-auto overflow-x-clip zine-scroll">
        <div className="w-full max-w-[380px] mx-auto flex flex-col">
          {/* ROOFTOP (Always Accessible Shared Space) + Sibling Floating Credits Trigger */}
          <div className="relative w-full">
            {/* String lights above roof (subtle 1px stepped sway in RAIN/STORM) */}
            <div
              className={`relative z-30 h-7 overflow-hidden flex items-end justify-between px-4 -mb-1 pointer-events-none ${
                atmosphere === 'RAIN' || atmosphere === 'STORM' ? 'light-sway-rain' : 'light-sway'
              }`}
            >
              <StringLightsStrip
                fallback={
                  <>
                    <div className="absolute inset-x-3 top-2 h-[2px] bg-[#1C1917]" />
                    {[0, 1, 2, 3, 4, 5, 6].map((i) => (
                      <span
                        key={i}
                        className="relative z-10 w-2.5 h-2.5 border border-[#1C1917] mb-1"
                        style={{
                          backgroundColor: i % 2 === 0 ? '#FFE194' : '#F7B08A',
                          boxShadow: isDarkSky ? '0 0 8px 2px rgba(255,225,148,0.85)' : 'none',
                        }}
                      />
                    ))}
                  </>
                }
              />
            </div>

            {/* Terrace deck with two sibling interactive buttons (no nested buttons) */}
            <div className="relative bg-[#C8A984] border-x-2 border-t-2 border-[#1C1917] pl-3 pr-1.5 pt-2 pb-1 flex items-center justify-between gap-2">
              {/* Snow dusting along rooftop parapet (fallback only when neither custom cornice nor snow PNG is enabled) */}
              {isSnow && !SPRITE_MANIFEST.parapet_cornice.enabled && !SPRITE_MANIFEST.parapet_snow.enabled && (
                <div
                  className="absolute -top-[7px] -inset-x-[2px] h-[10px] bg-[#FFFDF7] border-2 border-[#1C1917] z-20 pointer-events-none"
                  style={{
                    backgroundImage: 'repeating-linear-gradient(90deg, #FFFDF7 0 14px, #E4EFF7 14px 20px)',
                  }}
                />
              )}

              {/* Parapet cornice strip (10× 40×8px 2× tiles or striped CSS fallback) */}
              <TiledSpriteOverlay
                id="parapet_cornice"
                tileWidth={40}
                tileHeight={8}
                axis="x"
                count={10}
                className="absolute inset-x-0 top-0 h-2 z-10 pointer-events-none"
                fallback={
                  <div
                    className="absolute inset-x-0 top-0 h-2 border-b-2 border-[#1C1917] opacity-40 pointer-events-none"
                    style={{
                      backgroundImage: 'repeating-linear-gradient(90deg, #1C1917 0 2px, transparent 2px 10px)',
                    }}
                  />
                }
              />

              {/* Optional SNOW-only roof cap overlay (2× 188×12px tiles = 376px; disabled by default) */}
              {isSnow && SPRITE_MANIFEST.parapet_snow.enabled && (
                <TiledSpriteOverlay
                  id="parapet_snow"
                  tileWidth={188}
                  tileHeight={12}
                  axis="x"
                  count={2}
                  className="absolute left-0 right-0 top-0 h-3 overflow-hidden pointer-events-none z-[15]"
                  fallback={null}
                />
              )}

              {/* Sibling 1: Rooftop entry button */}
              <button
                type="button"
                onClick={onOpenRooftop}
                className="relative z-20 flex-1 min-w-0 flex items-center gap-2 pt-1 pb-1 text-left cursor-pointer active:translate-y-[1px] transition-transform focus-ring"
                aria-label={`Open Rooftop board (${rooftopCount} ${rooftopCount === 1 ? 'note' : 'notes'})`}
              >
                <SpriteSlot
                  id="rooftop_plant"
                  width={32}
                  height={32}
                  fallback={
                    <svg className="pixel-art shrink-0" width="32" height="32" viewBox="0 0 12 12" shapeRendering="crispEdges" aria-hidden="true">
                      <rect x="2" y="7" width="8" height="4" fill="#1C1917" />
                      <rect x="3" y="8" width="6" height="2" fill="#C46246" />
                      <rect x="4" y="3" width="4" height="4" fill="#5A7D5B" />
                      <rect x="3" y="4" width="2" height="2" fill="#689B67" />
                      <rect x="7" y="4" width="2" height="2" fill="#689B67" />
                    </svg>
                  }
                />
                <div className="min-w-0 flex-1">
                  <p className="font-pixel text-[10px] min-[390px]:text-[11px] leading-tight text-[#1C1917] truncate">
                    {SHOW_ROOFTOP_NOTE_COUNT && rooftopCount > 0
                      ? `ROOFTOP · ${rooftopCount} ${rooftopCount === 1 ? 'NOTE' : 'NOTES'}`
                      : 'ROOFTOP'}
                  </p>
                  <p className="text-[12px] text-[#2F2924] truncate">
                    Shared board · Tap to hang out
                  </p>
                </div>
              </button>

              {/* Sibling 2: Floating Credits icon trigger (no card border or background box) */}
              <button
                type="button"
                onClick={() => setCreditsOpen(true)}
                aria-label="Credits & Info"
                title="Credits & Info"
                className="shrink-0 self-end relative z-20 w-[44px] h-[44px] flex items-end justify-end bg-transparent border-0 p-0 hover:-translate-y-0.5 active:translate-y-0.5 transition-transform cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#1C1917]"
              >
                <CreditsIconSprite />
              </button>
            </div>
          </div>

          {/* 4 Residential Floors (4A/4B down to 1A/1B) */}
          <div className="relative border-x-2 border-t-2 border-[#1C1917] bg-[#1C1917] flex flex-col gap-[2px] pb-[2px]">
            {/* Optional outer edge trim / quoin strips (8×32px 2× tiles, hidden below 400px) */}
            <TiledSpriteOverlay
              id="side_trim_tile"
              tileWidth={8}
              tileHeight={32}
              axis="y"
              count={13}
              className="hidden min-[400px]:flex absolute -left-[10px] top-0 bottom-0 w-2 z-20"
            />
            <TiledSpriteOverlay
              id="side_trim_tile"
              tileWidth={8}
              tileHeight={32}
              axis="y"
              count={13}
              flipX
              className="hidden min-[400px]:flex absolute -right-[10px] top-0 bottom-0 w-2 z-20"
            />
            {floors.map(([leftId, rightId], floorIdx) => (
              <div key={leftId} className="grid grid-cols-2 gap-[2px] bg-[#1C1917]">
                {[leftId, rightId].map((uId) => {
                  const unit = unitMap.get(uId);
                  if (!unit) return null;
                  const isMine = myUnitId === unit.unitId;
                  const floorNumber = 4 - floorIdx;

                  if (!unit.occupied) {
                    return (
                      <button
                        key={uId}
                        type="button"
                        onClick={() => onClaimUnit(uId)}
                        className="relative h-[100px] bg-[#363230] hover:bg-[#413C39] active:brightness-95 p-2 flex flex-col justify-between text-left transition-colors focus-ring cursor-pointer"
                        style={{
                          backgroundImage:
                            'repeating-linear-gradient(0deg, rgba(255,255,255,0.03) 0 4px, transparent 4px 10px)',
                        }}
                        aria-label={`Unit ${uId} vacant, tap to claim`}
                      >
                        <div className="flex items-center justify-between w-full">
                          <span className="font-pixel text-[10px] bg-[#1C1917] text-[#C8C0B4] px-1.5 py-0.5">
                            {uId}
                          </span>
                          <span className="text-[11px] text-[#8E857D] font-pixel">{floorNumber}F</span>
                        </div>
                        <div className="self-center my-auto bg-[#F6F1E3] border-2 border-[#1C1917] px-2.5 py-1 shadow-[2px_2px_0_#1C1917]">
                          <span className="font-pixel text-[10px] text-[#1C1917] whitespace-nowrap">
                            FOR RENT
                          </span>
                        </div>
                        <span className="text-[10px] text-[#A89F96] text-center w-full">
                          {myUnitId ? 'Vacant' : 'Tap to claim'}
                        </span>
                      </button>
                    );
                  }

                  const wallId = resolveWallId(unit);
                  const wallManifest = SPRITE_MANIFEST[wallId];
                  const wallOption = getWallTileOption(wallId);
                  const wallMeta = getWallTileTextMeta(wallId);
                  const wallBgImage = wallManifest.enabled
                    ? `url(${getSpriteUrl(wallManifest.path)}?v=1)`
                    : wallOption?.fallbackCssPattern;
                  const lampGlow =
                    atmosphere === 'NIGHT' || atmosphere === 'STORM'
                      ? `0 0 18px 2px ${unit.palette.lamp}`
                      : atmosphere === 'DUSK'
                      ? `0 0 10px 1px ${unit.palette.lamp}`
                      : 'none';
                  const stampBadgeText = `${unreadStampCount} ${unreadStampCount === 1 ? 'stamp' : 'stamps'}`;
                  const stampBadgeTitle = `${unreadStampCount} new door ${unreadStampCount === 1 ? 'stamp' : 'stamps'}`;

                  return (
                    <button
                      key={uId}
                      type="button"
                      onClick={() => onVisitUnit(unit)}
                      className="relative h-[100px] p-2 flex flex-col justify-between text-left overflow-hidden pixel-art active:brightness-95 transition-all focus-ring cursor-pointer"
                      style={{
                        backgroundColor: wallMeta.avgColor,
                        backgroundImage: wallBgImage,
                        backgroundRepeat: 'repeat',
                        backgroundSize: `${wallManifest.width}px ${wallManifest.height}px`,
                        imageRendering: 'pixelated',
                        color: wallMeta.textInk,
                      }}
                      aria-label={`Visit ${uId} - ${unit.ownerName}`}
                    >
                      {/* Night/Dusk/Storm window pane glow */}
                      <ExteriorUnitWindow
                        windowBg={
                          atmosphere === 'DAY'
                            ? '#DCECF5'
                            : atmosphere === 'RAIN'
                            ? '#7E8E9E'
                            : atmosphere === 'SNOW'
                            ? '#B5CCE0'
                            : unit.palette.lamp
                        }
                        lampGlow={lampGlow}
                        isSnow={isSnow}
                      />

                      {/* Badge row */}
                      <div className="relative z-10 flex items-center gap-1 flex-wrap">
                        <span
                          className="font-pixel text-[10px] px-1.5 py-0.5 border border-[#1C1917]"
                          style={{
                            backgroundColor: isMine ? '#FFE194' : '#FFFDF7',
                            color: '#1C1917',
                          }}
                        >
                          {uId}
                        </span>
                        {isMine && rentDueCount > 0 && (
                          <span
                            className="animate-mail-bob inline-flex items-center bg-[#D9534F] text-[#FFFDF7] border border-[#1C1917] px-1 py-0.5 font-pixel text-[7px] whitespace-nowrap"
                            title={`${rentDueCount} rent slip${rentDueCount > 1 ? 's' : ''} due`}
                          >
                            RENT DUE
                          </span>
                        )}
                        {isMine && unreadCount > 0 && (
                          <span
                            className="animate-mail-bob inline-flex items-center gap-0.5 bg-[#D9534F] text-[#FFFDF7] border border-[#1C1917] px-1 py-0.5 font-pixel text-[8px]"
                            title={`${unreadCount} unread private note${unreadCount > 1 ? 's' : ''}`}
                          >
                            <SpriteSlot id="mailbox_flag" width={12} height={12} fallback={null} />
                            <PixelEnvelope size={14} hasUnread />
                            {unreadCount}
                          </span>
                        )}
                        {isMine && unreadStampCount > 0 && (
                          <span
                            className="animate-knock-bubble inline-flex items-center gap-0.5 bg-[#FFE194] text-[#1C1917] border border-[#1C1917] px-1 py-0.5 font-pixel text-[7px] max-w-[126px] truncate"
                            title={stampBadgeTitle}
                            aria-label={stampBadgeTitle}
                          >
                            <SpriteSlot id="knock_bubble" width={16} height={14} fallback={null} />
                            <span className="truncate">{stampBadgeText}</span>
                          </span>
                        )}
                      </div>

                      {/* Owner name + status with compact flat-edged scrim strictly behind text block */}
                      <div
                        className={`relative z-10 flex items-end justify-between gap-1 ${
                          unit.pet !== 'none' ? 'pr-[38px]' : ''
                        }`}
                      >
                        <div
                          className="min-w-0 w-fit max-w-full px-1.5 py-[1px]"
                          style={{ backgroundColor: wallMeta.scrimBg }}
                        >
                          <p
                            className="font-bold text-[13.5px] leading-tight truncate"
                            style={{ color: wallMeta.textInk }}
                          >
                            {unit.ownerName}
                          </p>
                          {unit.status && (
                            <p
                              className="text-[11px] truncate leading-tight"
                              style={{ color: wallMeta.subtextInk }}
                            >
                              {unit.status}
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Exterior pet sprite grounded cleanly on bottom padding */}
                      {unit.pet !== 'none' && (
                        <div className="pointer-events-none absolute right-2 bottom-2 z-10 w-8 h-8">
                          <PetSprite pet={unit.pet} size={32} />
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Compact Sidewalk Strip */}
      <footer className="relative z-20 bg-[#D8CFBC] border-t-2 border-[#1C1917] shrink-0">
        {myUnitId ? (
          <div className="flex items-center justify-between gap-3 p-3 w-full max-w-[380px] mx-auto box-border">
            <div className="min-w-0 flex-1">
              <p className="text-[13px] text-[#3E3934] truncate">
                {`Home: ${myUnitId}`}
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                const mine = unitMap.get(myUnitId);
                if (mine) onVisitUnit(mine);
              }}
              className="zine-btn-sm bg-[#FFE194] text-[#1C1917] font-pixel text-[10px] px-3.5 min-h-[44px] whitespace-nowrap shrink-0"
            >
              MY ROOM ({myUnitId})
            </button>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-3 p-3 w-full max-w-[380px] mx-auto box-border">
            <div className="min-w-0 flex-1">
              <p className="text-[12.5px] leading-snug text-[#3E3934] break-words">
                {tower.subtitle || 'Pick a unit to move in'}
              </p>
              <p className="mt-1 font-pixel text-[10px] leading-none text-[#1C1917] opacity-65 tabular-nums">
                {hasVacant ? `${occupiedCount} / 8 OPEN` : 'FULL (8/8)'}
              </p>
            </div>

            {hasVacant ? (
              <button
                type="button"
                onClick={onClaimNextOpen}
                className="zine-btn-sm bg-[#E8A849] text-[#1C1917] font-pixel text-[9px] shrink-0 w-[31%] min-w-[108px] max-w-[136px] min-h-[44px] px-2 py-2.5 text-center leading-tight whitespace-nowrap"
              >
                CLAIM OPEN
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenWaitlist}
                className="zine-btn-sm bg-[#C9C4BA] text-[#2F2924] font-pixel text-[9px] shrink-0 w-[31%] min-w-[108px] max-w-[136px] min-h-[44px] px-2 py-2.5 text-center leading-tight whitespace-nowrap"
              >
                NO VACANCIES
              </button>
            )}
          </div>
        )}
      </footer>

      <CreditsModal
        open={creditsOpen}
        onClose={() => setCreditsOpen(false)}
        currentUid={currentUid}
        displayName={displayName}
        isStandalone={isStandalone}
      />
    </div>
  );
}
