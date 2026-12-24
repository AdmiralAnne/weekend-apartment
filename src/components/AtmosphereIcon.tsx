import { useEffect, useState } from 'react';
import { CloudLightning, CloudRain, Moon, Snowflake, Sun, Sunset } from 'lucide-react';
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

let probeStatus: 'idle' | 'loading' | 'ok' | 'error' = 'idle';
const listeners = new Set<(status: 'ok' | 'error') => void>();

function useAtmosphereStripReady(): boolean {
  const entry = SPRITE_MANIFEST.atmosphere_icons;
  const [ready, setReady] = useState(() => entry.enabled && probeStatus === 'ok');

  useEffect(() => {
    if (!entry.enabled) {
      setReady(false);
      return;
    }
    if (probeStatus === 'ok') {
      setReady(true);
      return;
    }
    if (probeStatus === 'error') {
      setReady(false);
      return;
    }

    const onResult = (status: 'ok' | 'error') => setReady(status === 'ok');
    listeners.add(onResult);

    if (probeStatus === 'idle') {
      probeStatus = 'loading';
      const img = new Image();
      img.onload = () => {
        probeStatus = 'ok';
        listeners.forEach((fn) => fn('ok'));
        listeners.clear();
      };
      img.onerror = () => {
        probeStatus = 'error';
        listeners.forEach((fn) => fn('error'));
        listeners.clear();
      };
      img.src = getSpriteUrl(entry.path);
    }

    return () => {
      listeners.delete(onResult);
    };
  }, [entry.enabled, entry.path]);

  return entry.enabled && ready;
}

/**
 * Shared top-right weather/atmosphere icon backed by public/sprites/ui/atmosphere_icons.png
 * (96×16 horizontal strip = 6× 16×16 frames), rendered at crisp integer scale with Lucide fallback.
 */
export function AtmosphereIcon({
  atmosphere,
  scale = 1,
  fallbackClassName = 'w-4 h-4',
}: {
  atmosphere: AtmosphereMode;
  scale?: 1 | 2;
  fallbackClassName?: string;
}) {
  const stripReady = useAtmosphereStripReady();
  const entry = SPRITE_MANIFEST.atmosphere_icons;
  const frame = ATMOSPHERE_FRAME_INDEX[atmosphere];

  if (stripReady && frame < entry.frames) {
    const displayW = entry.width * scale;
    const displayH = entry.height * scale;
    const sheetW = entry.width * entry.frames * scale;
    return (
      <span
        className="inline-block shrink-0 pixel-art select-none"
        aria-hidden="true"
        style={{
          width: `${displayW}px`,
          height: `${displayH}px`,
          backgroundImage: `url('${getSpriteUrl(entry.path)}')`,
          backgroundRepeat: 'no-repeat',
          backgroundSize: `${sheetW}px ${displayH}px`,
          backgroundPosition: `${-frame * displayW}px 0px`,
          imageRendering: 'pixelated',
        }}
      />
    );
  }

  switch (atmosphere) {
    case 'DAY':
      return <Sun className={fallbackClassName} aria-hidden="true" />;
    case 'DUSK':
      return <Sunset className={fallbackClassName} aria-hidden="true" />;
    case 'NIGHT':
      return <Moon className={fallbackClassName} aria-hidden="true" />;
    case 'SNOW':
      return <Snowflake className={fallbackClassName} aria-hidden="true" />;
    case 'STORM':
      return <CloudLightning className={fallbackClassName} aria-hidden="true" />;
    case 'RAIN':
    default:
      return <CloudRain className={fallbackClassName} aria-hidden="true" />;
  }
}
