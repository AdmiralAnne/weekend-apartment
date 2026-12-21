import type { ReactNode } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CloudLightning,
  CloudRain,
  Hand,
  Mail,
  Moon,
  Music,
  Palette,
  Snowflake,
  Sun,
  Sunset,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { PET_TO_SPRITE_ID, SPRITE_IDS, SPRITE_MANIFEST, type SpriteId } from '../sprites/manifest';
import type { PetType } from '../lib/types';
import { PetSprite, PixelEnvelope, PixelReactionIcon, PixelStar } from './PixelArt';
import { SpriteSlot } from './SpriteSlot';

const SPRITE_TO_PET = Object.fromEntries(
  Object.entries(PET_TO_SPRITE_ID).map(([pet, spriteId]) => [spriteId, pet])
) as Partial<Record<SpriteId, Exclude<PetType, 'none'>>>;

function renderFallback(id: SpriteId, scale: number): ReactNode {
  const entry = SPRITE_MANIFEST[id];
  const w = entry.width * scale;
  const h = entry.height * scale;
  const petKey = SPRITE_TO_PET[id];
  if (petKey) {
    return <PetSprite pet={petKey} size={w} />;
  }

  switch (id) {
    case 'icon_heart':
      return <PixelReactionIcon kind="heart" size={w} />;
    case 'icon_sparkle':
      return <PixelReactionIcon kind="sparkle" size={w} />;
    case 'icon_laugh':
      return <PixelReactionIcon kind="laugh" size={w} />;
    case 'icon_mail':
      return <Mail style={{ width: w, height: h }} className="text-[#1C1917]" />;
    case 'icon_knock':
      return <Hand style={{ width: w, height: h }} className="text-[#1C1917]" />;
    case 'icon_star_filled':
      return <PixelStar filled size={w} />;
    case 'icon_star_empty':
      return <PixelStar filled={false} size={w} />;
    case 'icon_weather_day':
      return <Sun style={{ width: w, height: h }} className="text-[#1C1917]" />;
    case 'icon_weather_dusk':
      return <Sunset style={{ width: w, height: h }} className="text-[#1C1917]" />;
    case 'icon_weather_night':
      return <Moon style={{ width: w, height: h }} className="text-[#1C1917]" />;
    case 'icon_weather_rain':
      return <CloudRain style={{ width: w, height: h }} className="text-[#1C1917]" />;
    case 'icon_weather_snow':
      return <Snowflake style={{ width: w, height: h }} className="text-[#1C1917]" />;
    case 'icon_weather_storm':
      return <CloudLightning style={{ width: w, height: h }} className="text-[#1C1917]" />;
    case 'icon_sound_on':
      return <Volume2 style={{ width: w, height: h }} className="text-[#1C1917]" />;
    case 'icon_sound_off':
      return <VolumeX style={{ width: w, height: h }} className="text-[#1C1917]" />;
    case 'icon_palette':
      return <Palette style={{ width: w, height: h }} className="text-[#1C1917]" />;
    case 'icon_music':
      return <Music style={{ width: w, height: h }} className="text-[#1C1917]" />;
    case 'icon_elevator_up':
      return <ArrowUp style={{ width: w, height: h }} className="text-[#1C1917]" />;
    case 'icon_elevator_down':
      return <ArrowDown style={{ width: w, height: h }} className="text-[#1C1917]" />;
    case 'envelope_badge':
    case 'mail_slot':
      return <PixelEnvelope size={Math.min(w, 42)} hasUnread />;
    case 'rooftop_cat':
      return <PetSprite pet="black_cat" size={w} />;
    case 'rooftop_bird':
      return <PetSprite pet="bird" size={w} />;
    case 'sidewalk_shrub':
      return (
        <svg className="pixel-art" width={w} height={h} viewBox="0 0 12 9" shapeRendering="crispEdges">
          <rect x="2" y="2" width="8" height="6" fill="#1C1917" />
          <rect x="1" y="4" width="10" height="4" fill="#1C1917" />
          <rect x="3" y="3" width="6" height="4" fill="#5A7D5B" />
          <rect x="2" y="5" width="8" height="2" fill="#466948" />
        </svg>
      );
    case 'rooftop_plant':
      return (
        <svg className="pixel-art" width={w} height={h} viewBox="0 0 12 12" shapeRendering="crispEdges">
          <rect x="2" y="7" width="8" height="4" fill="#1C1917" />
          <rect x="3" y="8" width="6" height="2" fill="#C46246" />
          <rect x="4" y="3" width="4" height="4" fill="#5A7D5B" />
          <rect x="3" y="4" width="2" height="2" fill="#689B67" />
          <rect x="7" y="4" width="2" height="2" fill="#689B67" />
        </svg>
      );
    default:
      return (
        <span
          className="inline-flex items-center justify-center border border-dashed border-[#1C1917]/50 bg-[#EFE7D4] text-[#5C554F] font-pixel text-[8px] px-1 text-center"
          style={{ width: `${Math.min(w, 120)}px`, height: `${Math.min(h, 54)}px` }}
        >
          CSS/SVG
        </span>
      );
  }
}

export function SpriteContactSheet() {
  const groups: { title: string; prefix: string }[] = [
    { title: 'PETS / COMPANIONS', prefix: 'pets/' },
    { title: 'ROOM INTERIOR PROPS', prefix: 'room/' },
    { title: 'EXTERIOR FACADE', prefix: 'exterior/' },
    { title: 'ROOFTOP', prefix: 'rooftop/' },
    { title: 'UI ICONS', prefix: 'ui/' },
  ];

  const customCount = SPRITE_IDS.filter((id) => SPRITE_MANIFEST[id].enabled).length;

  return (
    <div className="min-h-dvh w-full bg-[#2C2824] p-4 overflow-y-auto">
      <div className="max-w-[920px] mx-auto bg-[#F6F1E3] zine-card p-5 text-[#1C1917]">
        <header className="flex flex-wrap items-end justify-between gap-3 pb-3 border-b-2 border-[#1C1917]">
          <div>
            <p className="font-pixel text-[10px] text-[#5C554F]">READ-ONLY QA CONTACT SHEET (?sprites=1)</p>
            <h1 className="font-pixel text-[16px] mt-1">TINY WALK-UP SPRITES</h1>
          </div>
          <div className="flex items-center gap-2 font-pixel text-[10px]">
            <span className="bg-[#EFE7D4] border-2 border-[#1C1917] px-2.5 py-1">
              {SPRITE_IDS.length} SLOTS
            </span>
            <span className="bg-[#FFE194] border-2 border-[#1C1917] px-2.5 py-1">
              {customCount} CUSTOM
            </span>
            <a
              href={window.location.pathname}
              className="zine-btn-sm bg-[#FFFDF7] px-2.5 py-1 text-[#1C1917] no-underline"
            >
              EXIT
            </a>
          </div>
        </header>

        <div className="flex flex-col gap-6 mt-5">
          {groups.map(({ title, prefix }) => {
            const ids = SPRITE_IDS.filter((id) => SPRITE_MANIFEST[id].path.startsWith(prefix));
            return (
              <section key={prefix}>
                <h2 className="font-pixel text-[11px] mb-2.5 text-[#3E3934]">
                  {title} ({ids.length})
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {ids.map((id) => {
                    const entry = SPRITE_MANIFEST[id];
                    const previewScale = entry.width > 32 ? 1 : 3;
                    return (
                      <div key={id} className="bg-[#FFFDF7] border-2 border-[#1C1917] p-2.5 flex flex-col gap-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-pixel text-[9px] truncate">{id}</span>
                          <span
                            className={`font-pixel text-[7px] px-1.5 py-0.5 border border-[#1C1917] shrink-0 ${
                              entry.enabled ? 'bg-[#5A7D5B] text-[#FFFDF7]' : 'bg-[#EFE7D4] text-[#4E4944]'
                            }`}
                          >
                            {entry.enabled ? 'CUSTOM PNG' : 'FALLBACK'}
                          </span>
                        </div>

                        <div className="flex items-end gap-3 bg-[#E9E2D0] border border-[#1C1917]/40 p-2 min-h-[68px] overflow-x-auto">
                          <div className="flex flex-col items-center gap-1 shrink-0">
                            <SpriteSlot
                              id={id}
                              width={entry.width}
                              height={entry.height}
                              fallback={renderFallback(id, 1)}
                            />
                            <span className="font-pixel text-[7px] text-[#5C554F]">1×</span>
                          </div>
                          <div className="flex flex-col items-center gap-1 shrink-0">
                            <SpriteSlot
                              id={id}
                              width={Math.min(entry.width * previewScale, 120)}
                              height={Math.min(entry.height * previewScale, 60)}
                              fallback={renderFallback(id, previewScale)}
                            />
                            <span className="font-pixel text-[7px] text-[#5C554F]">
                              {previewScale}×
                            </span>
                          </div>
                        </div>

                        <p className="text-[10px] text-[#5C554F] truncate" title={entry.path}>
                          {entry.path} · {entry.width}×{entry.height}
                          {entry.frames === 2 ? ` (2f strip)` : ''}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}
