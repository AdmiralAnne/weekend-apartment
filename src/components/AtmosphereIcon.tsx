import { useState } from 'react';
import type { AtmosphereMode } from '../lib/types';
import { getSpriteUrl, SPRITE_MANIFEST } from '../sprites/manifest';

const ATMOSPHERE_FRAME_INDEX: Record<AtmosphereMode, number> = {
  DAY: 0,
  DUSK: 1,
  NIGHT: 2,
  RAIN: 3,
  SNOW: 4,
  STORM: 5,
};

/**
 * Shared top-right weather/atmosphere icon backed exclusively by
 * public/sprites/ui/atmosphere_icons.png (96×16 horizontal strip = 6× 16×16 frames),
 * rendered at crisp integer scale with no legacy icon flash while loading.
 */
export function AtmosphereIcon({
  atmosphere,
  scale = 1,
}: {
  atmosphere: AtmosphereMode;
  scale?: 1 | 2;
  fallbackClassName?: string;
}) {
  const entry = SPRITE_MANIFEST.atmosphere_icons;
  const [failed, setFailed] = useState(false);
  const frame = ATMOSPHERE_FRAME_INDEX[atmosphere];
  const displayW = entry.width * scale;
  const displayH = entry.height * scale;

  if (!entry.enabled || failed || frame >= entry.frames) {
    return (
      <span
        className="inline-block shrink-0 select-none"
        style={{ width: `${displayW}px`, height: `${displayH}px` }}
        aria-hidden="true"
      />
    );
  }

  const sheetW = entry.width * entry.frames * scale;
  const src = getSpriteUrl(entry.path);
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
        backgroundPosition: `${-frame * displayW}px 0px`,
        imageRendering: 'pixelated',
      }}
    >
      <img src={src} alt="" className="hidden" onError={() => setFailed(true)} />
    </span>
  );
}
