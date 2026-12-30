import { useCallback, useEffect, useRef, useState } from 'react';
import {
  normalizePetType,
  SHELF_DECOR_OPTIONS,
  STAMP_META,
  type AtmosphereMode,
  type PetType,
  type ShelfItem,
  type ShelfKind,
  type StampId,
  type StampMotif,
  type StormStrike,
} from '../lib/types';
import {
  getCloudTonePalette,
  getSkylineBaseFilter,
  getSkylineLightsOpacityClass,
  getSkyPalette,
  getSnowTintConfig,
  type TimeOfDay,
  type WeatherKind,
} from '../lib/atmosphere';
import { GIFT_BY_ID, type GiftId } from '../lib/gifts';
import { getSpriteUrl, PET_TO_SPRITE_ID, SPRITE_MANIFEST, type SpriteId } from '../sprites/manifest';
import { SpriteSlot } from './SpriteSlot';
import { WeatherParticlesCanvas, type WeatherParticleMode } from './WeatherParticlesCanvas';

/** One-line toggle to hide drifting clouds in NIGHT mode. */
const SHOW_NIGHT_CLOUDS = true;

type CloudSpriteKey = 'cloud_small' | 'cloud_large';

interface CloudPalette {
  highlight: string;
  mid: string;
  shadow: string;
}

const CLOUD_PALETTES: Record<AtmosphereMode, CloudPalette> = {
  DAY: { highlight: '#FFFDF7', mid: '#F3EEE2', shadow: '#E6DCC8' },
  DUSK: { highlight: '#FFE0C2', mid: '#E6A895', shadow: '#9E7088' },
  NIGHT: { highlight: '#474368', mid: '#383457', shadow: '#2A2742' },
  RAIN: { highlight: '#C4CDD6', mid: '#B2BEC9', shadow: '#8F9EAD' },
  SNOW: { highlight: '#EBF2F7', mid: '#DCE6F0', shadow: '#BCCBDB' },
  STORM: { highlight: '#495270', mid: '#363E59', shadow: '#262C42' },
};

interface CloudInstance {
  key: string;
  sprite: CloudSpriteKey;
  scale: 1 | 2;
  top: string;
  durationSec: number;
  delayFrac: number;
  opacity: number;
  staticLeft: string;
}

function deriveTimeAndWeather(mode: AtmosphereMode): { timeOfDay: TimeOfDay; weather: WeatherKind } {
  switch (mode) {
    case 'DUSK':
      return { timeOfDay: 'dusk', weather: 'clear' };
    case 'NIGHT':
      return { timeOfDay: 'night', weather: 'clear' };
    case 'RAIN':
      return { timeOfDay: 'morning', weather: 'rain' };
    case 'SNOW':
      return { timeOfDay: 'morning', weather: 'snow' };
    case 'STORM':
      return { timeOfDay: 'night', weather: 'storm' };
    case 'DAY':
    default:
      return { timeOfDay: 'morning', weather: 'clear' };
  }
}

function getCloudLayout(
  timeOfDay: TimeOfDay,
  weather: WeatherKind,
  isWindow: boolean
): CloudInstance[] {
  if (timeOfDay === 'night' && weather === 'clear' && !SHOW_NIGHT_CLOUDS) return [];

  const isNightClear = timeOfDay === 'night' && weather === 'clear';
  const isNightSnow = timeOfDay === 'night' && weather === 'snow';
  const duskDim = timeOfDay === 'dusk' ? 0.92 : 1;

  if (isWindow) {
    if (weather === 'storm') {
      return [
        { key: 't-s0', sprite: 'cloud_small', scale: 2, top: '18%', durationSec: 46, delayFrac: 0.12, opacity: 0.85, staticLeft: '10%' },
        { key: 't-s1', sprite: 'cloud_small', scale: 2, top: '25%', durationSec: 40, delayFrac: 0.54, opacity: 0.88, staticLeft: '58%' },
        { key: 't-l0', sprite: 'cloud_large', scale: 2, top: '31%', durationSec: 30, delayFrac: 0.28, opacity: 0.93, staticLeft: '24%' },
        { key: 't-l1', sprite: 'cloud_large', scale: 1, top: '42%', durationSec: 25, delayFrac: 0.76, opacity: 0.95, staticLeft: '66%' },
      ];
    }
    if (weather === 'rain') {
      return [
        { key: 'r-s0', sprite: 'cloud_small', scale: 2, top: '18%', durationSec: 72, delayFrac: 0.14, opacity: 0.78, staticLeft: '12%' },
        { key: 'r-s1', sprite: 'cloud_small', scale: 2, top: '27%', durationSec: 60, delayFrac: 0.58, opacity: 0.84, staticLeft: '62%' },
        { key: 'r-l0', sprite: 'cloud_large', scale: 2, top: '33%', durationSec: 46, delayFrac: 0.82, opacity: 0.9, staticLeft: '28%' },
      ];
    }
    if (weather === 'snow') {
      const snowAlphaScale = isNightSnow ? 0.76 : duskDim;
      return [
        { key: 's-s0', sprite: 'cloud_small', scale: 2, top: '19%', durationSec: 106, delayFrac: 0.18, opacity: Number((0.62 * snowAlphaScale).toFixed(2)), staticLeft: '16%' },
        { key: 's-s1', sprite: 'cloud_small', scale: 2, top: '28%', durationSec: 90, delayFrac: 0.6, opacity: Number((0.68 * snowAlphaScale).toFixed(2)), staticLeft: '64%' },
        { key: 's-l0', sprite: 'cloud_large', scale: 1, top: '39%', durationSec: 70, delayFrac: 0.38, opacity: Number((0.76 * snowAlphaScale).toFixed(2)), staticLeft: '36%' },
      ];
    }
    if (isNightClear) {
      return [
        { key: 'n-s0', sprite: 'cloud_small', scale: 2, top: '24%', durationSec: 136, delayFrac: 0.32, opacity: 0.28, staticLeft: '40%' },
      ];
    }
    if (timeOfDay === 'dusk') {
      return [
        { key: 'u-s0', sprite: 'cloud_small', scale: 2, top: '21%', durationSec: 108, delayFrac: 0.24, opacity: 0.78, staticLeft: '16%' },
        { key: 'u-l0', sprite: 'cloud_large', scale: 1, top: '36%', durationSec: 78, delayFrac: 0.64, opacity: 0.88, staticLeft: '56%' },
      ];
    }
    return [
      { key: 'd-s0', sprite: 'cloud_small', scale: 2, top: '20%', durationSec: 112, delayFrac: 0.18, opacity: 0.85, staticLeft: '18%' },
      { key: 'd-l0', sprite: 'cloud_large', scale: 1, top: '34%', durationSec: 84, delayFrac: 0.62, opacity: 0.92, staticLeft: '58%' },
    ];
  }

  // Full Tower Exterior / Rooftop mode (strictly below ~58px header)
  if (weather === 'storm') {
    return [
      { key: 't-s0', sprite: 'cloud_small', scale: 2, top: '68px', durationSec: 48, delayFrac: 0.12, opacity: 0.85, staticLeft: '8%' },
      { key: 't-s1', sprite: 'cloud_small', scale: 2, top: '86px', durationSec: 42, delayFrac: 0.46, opacity: 0.87, staticLeft: '48%' },
      { key: 't-s2', sprite: 'cloud_small', scale: 2, top: '108px', durationSec: 36, delayFrac: 0.78, opacity: 0.89, staticLeft: '76%' },
      { key: 't-l0', sprite: 'cloud_large', scale: 2, top: '112px', durationSec: 32, delayFrac: 0.24, opacity: 0.91, staticLeft: '18%' },
      { key: 't-l1', sprite: 'cloud_large', scale: 2, top: '142px', durationSec: 28, delayFrac: 0.6, opacity: 0.93, staticLeft: '56%' },
      { key: 't-l2', sprite: 'cloud_large', scale: 2, top: '176px', durationSec: 25, delayFrac: 0.86, opacity: 0.95, staticLeft: '34%' },
    ];
  }
  if (weather === 'rain') {
    return [
      { key: 'r-s0', sprite: 'cloud_small', scale: 2, top: '68px', durationSec: 74, delayFrac: 0.14, opacity: 0.78, staticLeft: '10%' },
      { key: 'r-s1', sprite: 'cloud_small', scale: 2, top: '88px', durationSec: 64, delayFrac: 0.48, opacity: 0.82, staticLeft: '52%' },
      { key: 'r-s2', sprite: 'cloud_small', scale: 2, top: '110px', durationSec: 56, delayFrac: 0.82, opacity: 0.84, staticLeft: '78%' },
      { key: 'r-l0', sprite: 'cloud_large', scale: 2, top: '118px', durationSec: 48, delayFrac: 0.28, opacity: 0.88, staticLeft: '22%' },
      { key: 'r-l1', sprite: 'cloud_large', scale: 2, top: '154px', durationSec: 43, delayFrac: 0.7, opacity: 0.9, staticLeft: '58%' },
    ];
  }
  if (weather === 'snow') {
    const snowAlphaScale = isNightSnow ? 0.78 : duskDim;
    return [
      { key: 's-s0', sprite: 'cloud_small', scale: 2, top: '72px', durationSec: 108, delayFrac: 0.18, opacity: Number((0.62 * snowAlphaScale).toFixed(2)), staticLeft: '14%' },
      { key: 's-s1', sprite: 'cloud_small', scale: 2, top: '96px', durationSec: 92, delayFrac: 0.64, opacity: Number((0.67 * snowAlphaScale).toFixed(2)), staticLeft: '64%' },
      { key: 's-l0', sprite: 'cloud_large', scale: 2, top: '120px', durationSec: 76, delayFrac: 0.36, opacity: Number((0.73 * snowAlphaScale).toFixed(2)), staticLeft: '30%' },
      { key: 's-l1', sprite: 'cloud_large', scale: 2, top: '158px', durationSec: 68, delayFrac: 0.82, opacity: Number((0.78 * snowAlphaScale).toFixed(2)), staticLeft: '58%' },
    ];
  }
  if (isNightClear) {
    return [
      { key: 'n-s0', sprite: 'cloud_small', scale: 2, top: '78px', durationSec: 142, delayFrac: 0.22, opacity: 0.26, staticLeft: '20%' },
      { key: 'n-l0', sprite: 'cloud_large', scale: 2, top: '126px', durationSec: 108, delayFrac: 0.64, opacity: 0.34, staticLeft: '54%' },
    ];
  }
  if (timeOfDay === 'dusk') {
    return [
      { key: 'u-s0', sprite: 'cloud_small', scale: 2, top: '70px', durationSec: 112, delayFrac: 0.2, opacity: 0.78, staticLeft: '18%' },
      { key: 'u-s1', sprite: 'cloud_small', scale: 2, top: '104px', durationSec: 92, delayFrac: 0.68, opacity: 0.82, staticLeft: '68%' },
      { key: 'u-l0', sprite: 'cloud_large', scale: 2, top: '130px', durationSec: 74, delayFrac: 0.42, opacity: 0.88, staticLeft: '32%' },
    ];
  }
  return [
    { key: 'd-s0', sprite: 'cloud_small', scale: 2, top: '72px', durationSec: 118, delayFrac: 0.18, opacity: 0.85, staticLeft: '14%' },
    { key: 'd-s1', sprite: 'cloud_small', scale: 2, top: '98px', durationSec: 98, delayFrac: 0.62, opacity: 0.88, staticLeft: '66%' },
    { key: 'd-l0', sprite: 'cloud_large', scale: 2, top: '124px', durationSec: 80, delayFrac: 0.38, opacity: 0.92, staticLeft: '34%' },
  ];
}

type RGB = [number, number, number];

function parseHexRGB(hex: string): RGB {
  const clean = hex.replace('#', '');
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function mixRGB(a: RGB, b: RGB, t: number): RGB {
  return [
    Math.round(a[0] + (b[0] - a[0]) * t),
    Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t),
  ];
}

const cloudSourceImages: Partial<Record<CloudSpriteKey, HTMLImageElement>> = {};
const cloudSourceStatus: Partial<Record<CloudSpriteKey, 'loading' | 'ok' | 'error'>> = {};
const cloudSourceWaiters: Partial<Record<CloudSpriteKey, Set<() => void>>> = {};
const CLOUD_TINT_CACHE = new Map<string, string>();

function loadCloudSource(key: CloudSpriteKey, onDone: () => void) {
  const meta = SPRITE_MANIFEST[key];
  if (!meta.enabled || cloudSourceStatus[key] === 'error') return;
  if (cloudSourceStatus[key] === 'ok') {
    onDone();
    return;
  }
  if (!cloudSourceWaiters[key]) cloudSourceWaiters[key] = new Set();
  cloudSourceWaiters[key]!.add(onDone);
  if (cloudSourceStatus[key] === 'loading') return;

  cloudSourceStatus[key] = 'loading';
  const img = new Image();
  img.decoding = 'async';
  img.onload = () => {
    cloudSourceImages[key] = img;
    cloudSourceStatus[key] = 'ok';
    cloudSourceWaiters[key]?.forEach((fn) => fn());
    cloudSourceWaiters[key]?.clear();
  };
  img.onerror = () => {
    cloudSourceStatus[key] = 'error';
    cloudSourceWaiters[key]?.forEach((fn) => fn());
    cloudSourceWaiters[key]?.clear();
  };
  img.src = getSpriteUrl(meta.path);
}

function getTintedCloudDataUrl(
  key: CloudSpriteKey,
  timeOfDay: TimeOfDay,
  weather: WeatherKind
): string | null {
  const cacheKey = `${key}:${timeOfDay}:${weather}`;
  const cached = CLOUD_TINT_CACHE.get(cacheKey);
  if (cached) return cached;

  const img = cloudSourceImages[key];
  if (!img || typeof document === 'undefined') return null;

  const w = img.naturalWidth || SPRITE_MANIFEST[key].width;
  const h = img.naturalHeight || SPRITE_MANIFEST[key].height;
  if (w <= 0 || h <= 0) return null;

  const off = document.createElement('canvas');
  off.width = w;
  off.height = h;
  const ctx = off.getContext('2d');
  if (!ctx) return null;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, 0, 0);

  const imageData = ctx.getImageData(0, 0, w, h);
  const data = imageData.data;

  // Measure actual luminance range of opaque pixels (handles 3- or 4-tone neutral PNGs)
  let minLum = 255;
  let maxLum = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 16) continue;
    const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    if (lum < minLum) minLum = lum;
    if (lum > maxLum) maxLum = lum;
  }
  const range = Math.max(1, maxLum - minLum);

  const palette = getCloudTonePalette(timeOfDay, weather);
  const shadow = parseHexRGB(palette.shadow);
  const mid = parseHexRGB(palette.mid);
  const midHi = mixRGB(mid, parseHexRGB(palette.highlight), 0.55);
  const hi = parseHexRGB(palette.highlight);

  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 16) continue;
    const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    const norm = (lum - minLum) / range;
    const out = norm < 0.25 ? shadow : norm < 0.62 ? mid : norm < 0.88 ? midHi : hi;
    data[i] = out[0];
    data[i + 1] = out[1];
    data[i + 2] = out[2];
  }

  ctx.putImageData(imageData, 0, 0);
  const url = off.toDataURL('image/png');
  CLOUD_TINT_CACHE.set(cacheKey, url);
  return url;
}

function useCloudTintedUrls(
  timeOfDay: TimeOfDay,
  weather: WeatherKind
): Record<CloudSpriteKey, string | null> {
  const [, setVersion] = useState(0);

  useEffect(() => {
    let active = true;
    const bump = () => {
      if (active) setVersion((v) => v + 1);
    };
    loadCloudSource('cloud_small', bump);
    loadCloudSource('cloud_large', bump);
    return () => {
      active = false;
    };
  }, [timeOfDay, weather]);

  return {
    cloud_small: SPRITE_MANIFEST.cloud_small.enabled
      ? getTintedCloudDataUrl('cloud_small', timeOfDay, weather)
      : null,
    cloud_large: SPRITE_MANIFEST.cloud_large.enabled
      ? getTintedCloudDataUrl('cloud_large', timeOfDay, weather)
      : null,
  };
}

function CloudFallbackSvg({
  sprite,
  width,
  height,
  palette,
}: {
  sprite: CloudSpriteKey;
  width: number;
  height: number;
  palette: CloudPalette;
}) {
  if (sprite === 'cloud_small') {
    return (
      <svg className="block pixel-art" width={width} height={height} viewBox="0 0 24 12" shapeRendering="crispEdges">
        <rect x="6" y="3" width="7" height="3" fill={palette.highlight} />
        <rect x="12" y="4" width="5" height="3" fill={palette.highlight} />
        <rect x="3" y="6" width="18" height="4" fill={palette.mid} />
        <rect x="5" y="9" width="14" height="1" fill={palette.shadow} />
      </svg>
    );
  }
  return (
    <svg className="block pixel-art" width={width} height={height} viewBox="0 0 48 20" shapeRendering="crispEdges">
      <rect x="12" y="4" width="12" height="5" fill={palette.highlight} />
      <rect x="22" y="6" width="12" height="4" fill={palette.highlight} />
      <rect x="6" y="9" width="34" height="7" fill={palette.mid} />
      <rect x="8" y="15" width="30" height="2" fill={palette.shadow} />
    </svg>
  );
}

export function usePixelFrame(intervalMs = 680): number {
  const [frame, setFrame] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setFrame((f) => (f === 0 ? 1 : 0)), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);
  return frame;
}

export function getSkyConfig(mode: AtmosphereMode) {
  switch (mode) {
    case 'DUSK':
      return {
        bg: '#F2B588',
        band: '#D9866C',
        deep: '#6D4C6E',
        windowGlass: '#C98A7A',
        text: '#1C1917',
        headerBg: '#F6E7D1',
        starOpacity: 0.4,
      };
    case 'NIGHT':
      return {
        bg: '#222034',
        band: '#2F2C4A',
        deep: '#191726',
        windowGlass: '#26243D',
        text: '#F6F1E3',
        headerBg: '#F6F1E3',
        starOpacity: 1,
      };
    case 'RAIN':
      return {
        bg: '#8C9AA8',
        band: '#6F7E8D',
        deep: '#556270',
        windowGlass: '#6A7B8C',
        text: '#1C1917',
        headerBg: '#EAECEF',
        starOpacity: 0,
      };
    case 'SNOW':
      return {
        bg: '#B9CBE0',
        band: '#8DA4BF',
        deep: '#5F7796',
        windowGlass: '#9BB4CF',
        text: '#1C1917',
        headerBg: '#EDF3F8',
        starOpacity: 0.25,
      };
    case 'STORM':
      return {
        bg: '#2F3654',
        band: '#252B45',
        deep: '#171B2E',
        windowGlass: '#2D3452',
        text: '#F6F1E3',
        headerBg: '#E7E9F0',
        starOpacity: 0,
      };
    case 'DAY':
    default:
      return {
        bg: '#E8F2F8',
        band: '#CBE2F2',
        deep: '#9EC6E3',
        windowGlass: '#B9D6E8',
        text: '#1C1917',
        headerBg: '#F6F1E3',
        starOpacity: 0,
      };
  }
}

export function getRoomWeatherTint(mode: AtmosphereMode): string {
  switch (mode) {
    case 'DUSK':
      return 'rgba(229, 134, 86, 0.14)';
    case 'NIGHT':
      return 'rgba(28, 25, 56, 0.24)';
    case 'RAIN':
      return 'rgba(65, 86, 108, 0.14)';
    case 'SNOW':
      return 'rgba(165, 200, 232, 0.16)';
    case 'STORM':
      return 'rgba(26, 32, 62, 0.28)';
    case 'DAY':
    default:
      return 'rgba(255, 245, 214, 0.08)';
  }
}

function PixelLightningBolt({ variant, compact }: { variant: 0 | 1 | 2; compact: boolean }) {
  const height = compact ? 74 : 170;
  const width = compact ? 22 : 34;
  // 3 crisp stepped 1-2px jagged bolt shapes (crisp integer rects)
  const segments =
    variant === 0
      ? [
          [7, 0, 2, 5], [6, 5, 2, 5], [8, 9, 2, 4], [7, 13, 2, 6],
          [5, 19, 2, 5], [7, 23, 2, 6], [6, 29, 1, 7], [9, 14, 1, 4],
        ]
      : variant === 1
      ? [
          [8, 0, 2, 4], [9, 4, 2, 5], [7, 8, 2, 5], [6, 13, 2, 5],
          [8, 17, 2, 5], [6, 22, 2, 6], [5, 28, 1, 8], [4, 15, 1, 5],
        ]
      : [
          [6, 0, 2, 6], [8, 5, 2, 5], [7, 10, 2, 4], [9, 14, 2, 5],
          [7, 19, 2, 6], [8, 25, 1, 6], [7, 31, 1, 5], [10, 18, 1, 4],
        ];

  return (
    <svg
      className="pixel-art animate-storm-bolt"
      width={width}
      height={height}
      viewBox="0 0 14 36"
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      {/* Subtle pale slate-blue glow halo behind bolt */}
      {segments.map(([x, y, w, h], i) => (
        <rect key={`g-${i}`} x={x - 1} y={y} width={w + 2} height={h} fill="#B8D4F5" opacity="0.45" />
      ))}
      {/* Crisp pale-cream lightning core */}
      {segments.map(([x, y, w, h], i) => (
        <rect key={`c-${i}`} x={x} y={y} width={w} height={h} fill="#FFFDF0" />
      ))}
    </svg>
  );
}

const SKYLINE_BASE_WEATHER_FILTER: Record<AtmosphereMode, string> = {
  DAY: 'brightness(1) saturate(1)',
  DUSK: 'brightness(0.88) saturate(0.92)',
  RAIN: 'brightness(0.86) saturate(0.82)',
  SNOW: 'brightness(0.86) saturate(0.82)',
  NIGHT: 'brightness(0.75) saturate(0.80)',
  STORM: 'brightness(0.75) saturate(0.80)',
};

const SKYLINE_LIGHTS_OPACITY: Record<AtmosphereMode, string> = {
  DAY: 'opacity-0',
  DUSK: 'opacity-[0.55]',
  RAIN: 'opacity-[0.80]',
  SNOW: 'opacity-[0.80]',
  NIGHT: 'opacity-100',
  STORM: 'opacity-100',
};

/**
 * Shared SNOW-only window sill drift reusing the existing rooftop `parapet_snow.png`
 * asset (94×6 native, tiled horizontally at 2× integer scale = 188×12px, zero stretching),
 * with masked dusk/night tint overlays (zero PNG edits, zero blur).
 */
export function WindowSnowSill({
  timeOfDay = 'morning',
  className = '',
  style,
}: {
  timeOfDay?: TimeOfDay;
  className?: string;
  style?: React.CSSProperties;
}) {
  const entry = SPRITE_MANIFEST.parapet_snow;
  const [failed, setFailed] = useState(false);
  const tint = getSnowTintConfig(timeOfDay);

  if (!entry.enabled || failed) {
    return (
      <div
        aria-hidden="true"
        className={`h-2 border-t ${className}`}
        style={{
          backgroundColor: tint.proceduralTop,
          borderTopColor: tint.proceduralBorder,
          backgroundImage: `repeating-linear-gradient(90deg, ${tint.proceduralTop} 0 14px, ${tint.proceduralStripe} 14px 20px)`,
          ...style,
        }}
      />
    );
  }

  const src = `${getSpriteUrl(entry.path)}?v=1`;
  const tileW = entry.width * 2;
  const tileH = entry.height * 2;

  return (
    <div
      aria-hidden="true"
      className={`pixel-art ${className}`}
      style={{
        height: `${tileH}px`,
        backgroundImage: `url("${src}")`,
        backgroundRepeat: 'repeat-x',
        backgroundPosition: 'left bottom',
        backgroundSize: `${tileW}px ${tileH}px`,
        imageRendering: 'pixelated',
        filter: tint.sillFilter,
        ...style,
      }}
    >
      {tint.overlayBg !== 'transparent' && (
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none"
          style={{
            backgroundColor: tint.overlayBg,
            maskImage: `url("${src}")`,
            WebkitMaskImage: `url("${src}")`,
            maskRepeat: 'repeat-x',
            WebkitMaskRepeat: 'repeat-x',
            maskPosition: 'left bottom',
            WebkitMaskPosition: 'left bottom',
            maskSize: `${tileW}px ${tileH}px`,
            WebkitMaskSize: `${tileW}px ${tileH}px`,
          }}
        />
      )}
      <img src={src} alt="" className="hidden" onError={() => setFailed(true)} />
    </div>
  );
}

export function SkyBackdrop({
  mode,
  timeOfDay: timeOfDayProp,
  weather: weatherProp,
  compact = false,
  insideWindow = false,
  stormStrike = null,
  starBottomClip,
  useCustomSkyline = false,
  hideFallbackSkyline = false,
}: {
  mode: AtmosphereMode;
  timeOfDay?: TimeOfDay;
  weather?: WeatherKind;
  compact?: boolean;
  insideWindow?: boolean;
  stormStrike?: StormStrike | null;
  starBottomClip?: string;
  useCustomSkyline?: boolean;
  hideFallbackSkyline?: boolean;
}) {
  const fallback = deriveTimeAndWeather(mode);
  const resolvedTime: TimeOfDay = timeOfDayProp ?? fallback.timeOfDay;
  const resolvedWeather: WeatherKind = weatherProp ?? fallback.weather;
  const isRain = resolvedWeather === 'rain';
  const isStorm = resolvedWeather === 'storm';
  const isSnow = resolvedWeather === 'snow';
  const isClear = resolvedWeather === 'clear';
  const isDarkSky = resolvedTime === 'night' || isStorm;

  const sky = getSkyPalette(resolvedTime, resolvedWeather);
  const cloudUrls = useCloudTintedUrls(resolvedTime, resolvedWeather);
  const cloudPalette = getCloudTonePalette(resolvedTime, resolvedWeather);
  const cloudLayout = getCloudLayout(resolvedTime, resolvedWeather, compact || insideWindow);
  const snowTint = getSnowTintConfig(resolvedTime);
  const [failedWeatherModes, setFailedWeatherModes] = useState<
    Partial<Record<WeatherParticleMode, boolean>>
  >({});
  const [skylineBaseFailed, setSkylineBaseFailed] = useState(false);
  const [skylineLightsFailed, setSkylineLightsFailed] = useState(false);
  const handleWeatherLoadError = useCallback((failedMode: WeatherParticleMode) => {
    setFailedWeatherModes((prev) => (prev[failedMode] ? prev : { ...prev, [failedMode]: true }));
  }, []);

  // Single-flyer ambient scheduler (strictly one flyer at a time, zero setInterval/rAF)
  type ActiveFlyer = {
    id: number;
    kind: 'plane' | 'birds';
    topPercent: number;
    durationSec: number;
  };
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(() =>
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
  const [activeFlyer, setActiveFlyer] = useState<ActiveFlyer | null>(null);
  const lastKindRef = useRef<'plane' | 'birds' | null>(null);
  const nextFlyerIdRef = useRef(0);
  const flyerTimeoutRef = useRef<number | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches);
    setPrefersReducedMotion(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const isSmallSky = compact || insideWindow;
  const planeEligible =
    !prefersReducedMotion &&
    (resolvedTime === 'morning' || resolvedTime === 'dusk') &&
    (isClear || isSnow) &&
    !isSmallSky;
  const birdsEligible =
    !prefersReducedMotion && resolvedTime === 'morning' && isClear;

  const clearFlyerTimer = useCallback(() => {
    if (flyerTimeoutRef.current !== null) {
      window.clearTimeout(flyerTimeoutRef.current);
      flyerTimeoutRef.current = null;
    }
  }, []);

  const scheduleNextFlyer = useCallback(
    (minMs: number, maxMs: number) => {
      clearFlyerTimer();
      const eligible: Array<'plane' | 'birds'> = [];
      if (planeEligible) eligible.push('plane');
      if (birdsEligible) eligible.push('birds');
      if (eligible.length === 0) return;

      const delayMs = minMs + Math.random() * (maxMs - minMs);
      flyerTimeoutRef.current = window.setTimeout(() => {
        flyerTimeoutRef.current = null;
        let kind: 'plane' | 'birds';
        if (eligible.length === 1) {
          kind = eligible[0];
        } else if (lastKindRef.current && Math.random() < 0.7) {
          kind = lastKindRef.current === 'plane' ? 'birds' : 'plane';
        } else {
          kind = eligible[Math.floor(Math.random() * eligible.length)];
        }

        const topPercent =
          kind === 'plane'
            ? 12 + Math.random() * 14 // 12%–26% (clears header & upper UI)
            : isSmallSky
            ? 18 + Math.random() * 26 // 18%–44% inside window
            : 13 + Math.random() * 15; // 13%–28% full-height

        const durationSec =
          kind === 'plane'
            ? 18 + Math.random() * 6 // 18–24s calm crossing
            : isSmallSky
            ? 16 + Math.random() * 6 // 16–22s inside narrower window
            : 28 + Math.random() * 8; // 28–36s calm glide

        nextFlyerIdRef.current += 1;
        lastKindRef.current = kind;
        setActiveFlyer({
          id: nextFlyerIdRef.current,
          kind,
          topPercent: Number(topPercent.toFixed(1)),
          durationSec: Number(durationSec.toFixed(2)),
        });
      }, delayMs);
    },
    [birdsEligible, clearFlyerTimer, isSmallSky, planeEligible]
  );

  useEffect(() => {
    clearFlyerTimer();
    setActiveFlyer(null);
    if (planeEligible || birdsEligible) {
      scheduleNextFlyer(4000, 14000);
    }
    return clearFlyerTimer;
  }, [birdsEligible, clearFlyerTimer, planeEligible, resolvedTime, resolvedWeather, scheduleNextFlyer]);

  const handleFlyerAnimationEnd = useCallback(
    (e: React.AnimationEvent<HTMLDivElement>) => {
      if (e.target !== e.currentTarget) return;
      setActiveFlyer(null);
      if (isSmallSky) {
        scheduleNextFlyer(14000, 30000);
      } else {
        scheduleNextFlyer(18000, 42000);
      }
    },
    [isSmallSky, scheduleNextFlyer]
  );

  const skylineBaseMeta = SPRITE_MANIFEST.skyline_base;
  const skylineLightsMeta = SPRITE_MANIFEST.skyline_lights;
  const showCustomSkyline =
    useCustomSkyline && skylineBaseMeta.enabled && !skylineBaseFailed;
  const showCustomSkylineLights =
    showCustomSkyline && skylineLightsMeta.enabled && !skylineLightsFailed;

  const useSpriteRain =
    (isRain || isStorm) &&
    SPRITE_MANIFEST.rain_particles.enabled &&
    !failedWeatherModes[isStorm ? 'STORM' : 'RAIN'];
  const useSpriteSnow =
    isSnow && SPRITE_MANIFEST.snow_particles.enabled && !failedWeatherModes.SNOW;

  const rainCount = isStorm ? (compact ? 22 : 34) : compact ? 10 : 18;
  const rainDrops = Array.from({ length: rainCount }, (_, i) => ({
    left: `${(i * 17 + 4) % 98}%`,
    top: `${(i * 21) % 55}%`,
    dur:
      isStorm
        ? `${(0.36 + (i % 4) * 0.045).toFixed(2)}s`
        : `${(0.78 + (i % 4) * 0.12).toFixed(2)}s`,
    delay: `${((i % 7) * (isStorm ? 0.065 : 0.11)).toFixed(2)}s`,
    h: isStorm ? (compact ? 15 : 22) : compact ? 10 : 14,
  }));

  const snowCount = compact ? 14 : 26;
  const snowFlakes = Array.from({ length: snowCount }, (_, i) => ({
    left: `${(i * 13 + 3) % 96}%`,
    top: `${(i * 19) % 45}%`,
    dur: `${(compact ? 3.8 : 5.4) + (i % 5) * 0.65}s`,
    delay: `${-((i * 0.7) % 5)}s`,
    size: i % 3 === 0 ? 4 : 3,
  }));

  return (
    <div
      className="absolute inset-0 z-0 overflow-hidden pointer-events-none select-none transition-colors duration-300"
      style={{
        background: `linear-gradient(180deg, ${sky.deep} 0%, ${sky.band} 44%, ${sky.bg} 100%)`,
      }}
      aria-hidden="true"
    >
      {/* Synced pixel-stepped lightning flash & distant jagged bolt */}
      {isStorm && stormStrike && (
        <>
          <div
            key={`flash-${stormStrike.id}`}
            className={`absolute inset-0 pointer-events-none ${
              stormStrike.kind === 'close' ? 'animate-storm-flash-double' : 'animate-storm-flash-single'
            }`}
            style={{
              backgroundColor: stormStrike.kind === 'close' ? '#FFF8DF' : '#DCE8FF',
            }}
          />
          <div
            key={`bolt-${stormStrike.id}`}
            className="absolute top-0 pointer-events-none -translate-x-1/2"
            style={{ left: `${stormStrike.xPct}%` }}
          >
            <PixelLightningBolt variant={stormStrike.variant} compact={compact} />
          </div>
        </>
      )}

      {/* Pixel stars */}
      {sky.starOpacity > 0 && (
        <div
          className="absolute inset-0 z-0"
          style={{
            opacity: sky.starOpacity,
            clipPath: starBottomClip ? `inset(0 0 ${starBottomClip} 0)` : undefined,
          }}
        >
          {[
            [8, 12], [22, 24], [37, 9], [52, 28], [67, 14], [81, 22], [91, 11],
            [15, 42], [44, 38], [73, 40], [88, 48], [28, 52],
          ].map(([x, y], idx) => (
            <span
              key={idx}
              className="absolute bg-[#FFF7D6] animate-twinkle"
              style={{
                left: `${x}%`,
                top: `${y}%`,
                width: idx % 3 === 0 ? '4px' : '3px',
                height: idx % 3 === 0 ? '4px' : '3px',
                animationDelay: `${idx * 0.25}s`,
              }}
            />
          ))}
        </div>
      )}

      {/* Sun / Moon — static 1× (24×24px) manifest sprites, behind clouds/curtains/rain/snow/fireworks */}
      {resolvedTime === 'morning' && resolvedWeather !== 'storm' && (
        <>
          <div
            className={`absolute z-0 pointer-events-none select-none ${
              compact || insideWindow ? 'right-3 top-2' : 'right-5 top-[68px]'
            } ${
              resolvedWeather === 'clear'
                ? 'opacity-100'
                : resolvedWeather === 'snow'
                ? 'opacity-80'
                : 'opacity-40'
            }`}
            aria-hidden="true"
          >
            <CelestialSprite kind="sun" scale={1} />
          </div>
          {insideWindow && isClear && (
            <div
              className="absolute inset-0 opacity-25 pointer-events-none"
              style={{
                background:
                  'linear-gradient(125deg, transparent 15%, rgba(255,248,204,0.85) 36%, transparent 56%)',
              }}
            />
          )}
        </>
      )}

      {resolvedTime === 'dusk' && resolvedWeather !== 'storm' && (
        <div
          className={`absolute z-0 pointer-events-none select-none ${
            compact || insideWindow ? 'right-4 top-3' : 'right-6 top-[78px]'
          } ${
            resolvedWeather === 'clear'
              ? 'opacity-100'
              : resolvedWeather === 'snow'
              ? 'opacity-80'
              : 'opacity-40'
          }`}
          aria-hidden="true"
        >
          <CelestialSprite kind="sun" scale={1} />
        </div>
      )}

      {resolvedTime === 'night' && resolvedWeather !== 'storm' && (
        <div
          className={`absolute z-0 pointer-events-none select-none ${
            compact || insideWindow ? 'right-3 top-2' : 'right-5 top-[68px]'
          } ${
            resolvedWeather === 'clear'
              ? 'opacity-100'
              : resolvedWeather === 'snow'
              ? 'opacity-80'
              : 'opacity-40'
          }`}
          aria-hidden="true"
        >
          <CelestialSprite kind="moon" scale={1} />
        </div>
      )}

      {/* Ambient sky elements (z-0, behind clouds/curtains/rain/snow/fireworks; hidden in rain & storm) */}
      {!isRain && !isStorm && (
        <>
          {/* Single active flyer (strictly off-screen left entry, randomized lane & quiet gap) */}
          {activeFlyer && !prefersReducedMotion && (
            <div
              key={activeFlyer.id}
              onAnimationEnd={handleFlyerAnimationEnd}
              className="ambient-flyer-track pointer-events-none select-none absolute left-0 right-0 z-0"
              style={{
                top: `${activeFlyer.topPercent}%`,
                animationDuration: `${activeFlyer.durationSec}s`,
              }}
              aria-hidden="true"
            >
              {activeFlyer.kind === 'plane' && planeEligible && (
                <div className="absolute top-0" style={{ left: '-56px' }}>
                  <div className="ambient-plane-bob" style={{ opacity: 0.95 }}>
                    <SpriteSlot
                      id="sky_paper_airplane"
                      width={24}
                      height={16}
                      fallback={
                        <svg
                          width="24"
                          height="16"
                          viewBox="0 0 24 16"
                          fill="none"
                          className="pixel-art shrink-0"
                          aria-hidden="true"
                        >
                          <rect x="2" y="7" width="18" height="2" fill="#FFFDF7" />
                          <rect x="10" y="5" width="8" height="2" fill="#F6F1E3" />
                          <rect x="16" y="6" width="5" height="2" fill="#FFFDF7" />
                          <rect x="20" y="7" width="2" height="2" fill="#EFE7D4" />
                          <rect x="4" y="9" width="10" height="2" fill="#DED3BC" />
                          <rect x="6" y="11" width="5" height="1" fill="#C7B99D" />
                          <rect x="6" y="4" width="5" height="2" fill="#EFE7D4" />
                          <rect x="4" y="3" width="3" height="1" fill="#D5C8AF" />
                        </svg>
                      }
                    />
                  </div>
                </div>
              )}

              {activeFlyer.kind === 'birds' &&
                birdsEligible &&
                (() => {
                  const birdsFallback = (
                    <svg
                      width="24"
                      height="16"
                      viewBox="0 0 24 16"
                      fill="none"
                      className="pixel-art shrink-0"
                      aria-hidden="true"
                    >
                      <g className="ambient-bird-flap">
                        <rect x="2" y="4" width="2" height="1" fill="#3D4C5C" />
                        <rect x="4" y="5" width="2" height="1" fill="#2A3644" />
                        <rect x="6" y="4" width="2" height="1" fill="#3D4C5C" />
                      </g>
                      <g className="ambient-bird-flap" style={{ animationDelay: '-0.3s' }}>
                        <rect x="11" y="8" width="2" height="1" fill="#465668" />
                        <rect x="13" y="9" width="1" height="1" fill="#2A3644" />
                        <rect x="14" y="8" width="2" height="1" fill="#465668" />
                      </g>
                      <g className="ambient-bird-flap" style={{ animationDelay: '-0.6s' }}>
                        <rect x="18" y="3" width="1" height="1" fill="#526275" />
                        <rect x="19" y="4" width="1" height="1" fill="#32404F" />
                        <rect x="20" y="3" width="1" height="1" fill="#526275" />
                      </g>
                    </svg>
                  );
                  return (
                    <div
                      className={`absolute top-0 ${isSmallSky ? 'opacity-80' : ''}`}
                      style={{ left: '-56px' }}
                    >
                      <div className="ambient-birds-bob relative w-[24px] h-[16px]">
                        {/* Lead bird: 0.65× (15.6×10.4px), opacity 0.72 */}
                        <span
                          className="absolute left-0 top-0 inline-block origin-center"
                          style={{
                            opacity: 0.72,
                            transform: 'scale(0.65)',
                            imageRendering: 'pixelated',
                          }}
                        >
                          <SpriteSlot
                            id="sky_birds"
                            width={24}
                            height={16}
                            fallback={birdsFallback}
                          />
                        </span>

                        {/* Companion 1 (behind & higher): 0.46× (11.0×7.4px), opacity 0.45 */}
                        <span
                          className="absolute inline-block origin-center"
                          style={{
                            left: '-22px',
                            top: '-9px',
                            opacity: 0.45,
                            transform: 'scale(0.46)',
                            imageRendering: 'pixelated',
                          }}
                        >
                          <SpriteSlot
                            id="sky_birds"
                            width={24}
                            height={16}
                            fallback={birdsFallback}
                          />
                        </span>

                        {/* Companion 2 (trailing & lower, full-height only): 0.38× (9.1×6.1px), opacity 0.30 */}
                        {!isSmallSky && (
                          <span
                            className="absolute inline-block origin-center"
                            style={{
                              left: '-40px',
                              top: '6px',
                              opacity: 0.3,
                              transform: 'scale(0.38)',
                              imageRendering: 'pixelated',
                            }}
                          >
                            <SpriteSlot
                              id="sky_birds"
                              width={24}
                              height={16}
                              fallback={birdsFallback}
                            />
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })()}
            </div>
          )}

          {/* Shooting star: night clear/snow (45° down-right; subtle in window) */}
          {resolvedTime === 'night' && (isClear || isSnow) && (
            <div
              className={`pointer-events-none select-none absolute z-0 ${
                compact || insideWindow
                  ? 'top-[14%] left-[18%] scale-75 origin-top-left'
                  : 'top-[76px] left-[20%]'
              }`}
              aria-hidden="true"
            >
              <div
                className={
                  compact || insideWindow
                    ? 'ambient-shooting-star-compact'
                    : 'ambient-shooting-star'
                }
              >
                <SpriteSlot
                  id="sky_shooting_star"
                  width={24}
                  height={24}
                  fallback={
                    <svg
                      width="24"
                      height="24"
                      viewBox="0 0 24 24"
                      fill="none"
                      className="pixel-art shrink-0"
                      aria-hidden="true"
                    >
                      <rect x="2" y="2" width="2" height="2" fill="#FFF7D6" fillOpacity="0.25" />
                      <rect x="5" y="5" width="2" height="2" fill="#FFF7D6" fillOpacity="0.45" />
                      <rect x="8" y="8" width="2" height="2" fill="#FFF7D6" fillOpacity="0.65" />
                      <rect x="11" y="11" width="2" height="2" fill="#FFF7D6" fillOpacity="0.85" />
                      <rect x="14" y="14" width="2" height="2" fill="#FFFDF7" />
                      <rect x="16" y="16" width="3" height="3" fill="#FFFDF7" />
                      <rect x="17" y="14" width="1" height="7" fill="#FFF7D6" fillOpacity="0.9" />
                      <rect x="14" y="17" width="7" height="1" fill="#FFF7D6" fillOpacity="0.9" />
                    </svg>
                  }
                />
              </div>
            </div>
          )}
        </>
      )}

      {/* Distant pixel skyline (opt-in PNG layers for window_frame.png, procedural rectangles elsewhere) */}
      {showCustomSkyline ? (
        <div
          className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-center"
          aria-hidden="true"
        >
          <div className="relative w-full aspect-[127/44]">
            <img
              src={`${getSpriteUrl(skylineBaseMeta.path)}?v=1`}
              alt=""
              aria-hidden="true"
              draggable={false}
              width={skylineBaseMeta.width * 2}
              height={skylineBaseMeta.height * 2}
              onError={() => setSkylineBaseFailed(true)}
              className="pointer-events-none absolute inset-0 w-full h-full pixel-art select-none transition-[filter] duration-300 motion-reduce:transition-none"
              style={{
                imageRendering: 'pixelated',
                filter: getSkylineBaseFilter(resolvedTime, resolvedWeather),
              }}
            />
            {showCustomSkylineLights && (
              <img
                src={`${getSpriteUrl(skylineLightsMeta.path)}?v=1`}
                alt=""
                aria-hidden="true"
                draggable={false}
                width={skylineLightsMeta.width * 2}
                height={skylineLightsMeta.height * 2}
                onError={() => setSkylineLightsFailed(true)}
                className={`pointer-events-none absolute inset-0 w-full h-full pixel-art select-none transition-opacity duration-500 motion-reduce:transition-none ${getSkylineLightsOpacityClass(resolvedTime, resolvedWeather)}`}
                style={{ imageRendering: 'pixelated' }}
              />
            )}
          </div>
        </div>
      ) : (
        !hideFallbackSkyline && (isDarkSky || insideWindow) && (
          <div className="absolute inset-x-0 bottom-0 h-[36%] flex items-end justify-between px-1 opacity-85 pointer-events-none">
            {[
              { w: 18, h: 48, lit: [1, 3] },
              { w: 22, h: 68, lit: [0, 2, 4] },
              { w: 16, h: 42, lit: [1] },
              { w: 26, h: 78, lit: [1, 3, 5] },
              { w: 20, h: 52, lit: [0, 2] },
              { w: 24, h: 64, lit: [2, 4] },
            ].map((b, i) => (
              <div
                key={i}
                className="relative flex-1 mx-[1px]"
                style={{
                  height: `${b.h}%`,
                  backgroundColor:
                    resolvedTime === 'night'
                      ? isStorm
                        ? '#15192B'
                        : '#161424'
                      : resolvedTime === 'dusk'
                      ? '#523850'
                      : isSnow
                      ? '#5B708A'
                      : isRain
                      ? '#4B5866'
                      : isStorm
                      ? '#3A445C'
                      : '#8CB0CA',
                }}
              >
                {(resolvedTime === 'night' || resolvedTime === 'dusk' || isStorm) && (
                  <div className="grid grid-cols-2 gap-[3px] p-[4px]">
                    {[0, 1, 2, 3, 4, 5].map((wi) => (
                      <span
                        key={wi}
                        className={`h-[3px] w-full ${b.lit.includes(wi) ? 'animate-twinkle' : ''}`}
                        style={{
                          backgroundColor: b.lit.includes(wi)
                            ? resolvedTime === 'dusk'
                              ? '#FFD185'
                              : '#FFE194'
                            : 'transparent',
                          animationDelay: `${(i * 0.4 + wi * 0.35).toFixed(2)}s`,
                        }}
                      />
                    ))}
                  </div>
                )}
                {/* Quiet distant blinking skyline beacon dots (night & storm only) */}
                {isDarkSky && (i === 1 || i === 3 || i === 5) && (
                  <span
                    className="absolute -top-[4px] left-1/2 -translate-x-1/2 w-[3px] h-[3px] animate-skyline-beacon"
                    style={{
                      backgroundColor: i === 3 ? '#D9534F' : '#E8A849',
                      ['--beacon-dur' as string]: i === 1 ? '4.8s' : i === 3 ? '5.6s' : '6.4s',
                      ['--beacon-delay' as string]: `${i * 0.9}s`,
                    }}
                  />
                )}
              </div>
            ))}
          </div>
        )
      )}

      {/* Drifting palette-tinted pixel clouds (behind weather particles & fireworks) */}
      {cloudLayout.length > 0 && (
        <div
          className="absolute inset-0 overflow-hidden pointer-events-none select-none"
          style={{ containerType: 'inline-size' }}
        >
          {cloudLayout.map((c) => {
            const meta = SPRITE_MANIFEST[c.sprite];
            const w = meta.width * c.scale;
            const h = meta.height * c.scale;
            const tintedUrl = cloudUrls[c.sprite];
            return (
              <div
                key={`${resolvedTime}-${resolvedWeather}-${c.key}`}
                className="absolute cloud-drift-ltr"
                style={{
                  top: c.top,
                  width: `${w}px`,
                  height: `${h}px`,
                  opacity: c.opacity,
                  ['--cloud-duration' as string]: `${c.durationSec}s`,
                  ['--cloud-delay' as string]: `${-(c.delayFrac * c.durationSec).toFixed(2)}s`,
                  ['--cloud-static-left' as string]: c.staticLeft,
                }}
              >
                {tintedUrl ? (
                  <img
                    src={tintedUrl}
                    alt=""
                    width={w}
                    height={h}
                    draggable={false}
                    className="block max-w-none pixel-art select-none"
                    style={{
                      width: `${w}px`,
                      height: `${h}px`,
                      imageRendering: 'pixelated',
                    }}
                  />
                ) : (
                  <CloudFallbackSvg sprite={c.sprite} width={w} height={h} palette={cloudPalette} />
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Diagonal pixel rain/storm streaks (sprite canvas with CSS fallback) */}
      {(isRain || isStorm) &&
        (useSpriteRain ? (
          <WeatherParticlesCanvas
            mode={isStorm ? 'STORM' : 'RAIN'}
            compact={compact}
            onLoadError={handleWeatherLoadError}
          />
        ) : (
          <div className="absolute inset-0 overflow-hidden">
            {rainDrops.map((d, i) => (
              <span
                key={i}
                className={`absolute ${
                  isStorm
                    ? 'rain-streak-storm bg-[#D2E2F7]'
                    : 'rain-streak bg-[#DCE7F2]'
                }`}
                style={{
                  left: d.left,
                  top: d.top,
                  width: '2px',
                  height: `${d.h}px`,
                  transform: isStorm ? 'rotate(29deg)' : 'rotate(18deg)',
                  ['--rain-dur' as string]: d.dur,
                  ['--rain-delay' as string]: d.delay,
                }}
              />
            ))}
          </div>
        ))}

      {/* Swaying pixel snowflakes (sprite canvas with CSS fallback) */}
      {isSnow &&
        (useSpriteSnow ? (
          <WeatherParticlesCanvas
            mode="SNOW"
            timeOfDay={resolvedTime}
            compact={compact}
            insideWindow={insideWindow}
            onLoadError={handleWeatherLoadError}
          />
        ) : (
          <div className="absolute inset-0 overflow-hidden">
            {snowFlakes.map((s, i) => (
              <span
                key={i}
                className={`absolute ${compact ? 'snow-flake' : 'snow-flake-tall'}`}
                style={{
                  left: s.left,
                  top: s.top,
                  width: `${s.size}px`,
                  height: `${s.size}px`,
                  backgroundColor: snowTint.fallbackFlakeBg,
                  boxShadow: '0 0 0 1px rgba(28,25,23,0.12)',
                  ['--snow-dur' as string]: s.dur,
                  ['--snow-delay' as string]: s.delay,
                }}
              />
            ))}
          </div>
        ))}

      {/* Delicate snow dusting along bottom sill of window (legacy fallback when custom skyline/sill is inactive) */}
      {insideWindow && isSnow && !useCustomSkyline && (
        <div
          className="absolute inset-x-0 bottom-0 h-2 border-t"
          style={{
            backgroundColor: snowTint.proceduralTop,
            borderTopColor: snowTint.proceduralBorder,
            backgroundImage: `repeating-linear-gradient(90deg, ${snowTint.proceduralTop} 0 14px, ${snowTint.proceduralStripe} 14px 20px)`,
          }}
        />
      )}
    </div>
  );
}

export function PetSprite({ pet, size = 32, frame: externalFrame }: { pet: PetType; size?: number; frame?: number }) {
  const internalFrame = usePixelFrame(700);
  const f = externalFrame ?? internalFrame;
  const normalizedPet = normalizePetType(pet);

  if (normalizedPet === 'none') return null;

  const prefersReducedMotion =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const pixelStyle = { imageRendering: 'pixelated' as const };
  const spriteId = PET_TO_SPRITE_ID[normalizedPet];
  const resolvedFrame = externalFrame ?? (prefersReducedMotion && normalizedPet === 'dog' ? 0 : undefined);

  const renderProceduralPet = () => {
    switch (normalizedPet) {
    /* ===== CRITTERS (10) ===== */
    case 'cat':
      return (
        <svg className="pixel-art block" style={pixelStyle} width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges" aria-label="Suki">
          {/* Body */}
          <rect x="3" y="9" width="10" height="5" fill="#1C1917" />
          <rect x="4" y="10" width="8" height="3" fill="#E39B5A" />
          <rect x="6" y="10" width="2" height="2" fill="#C4793B" />
          <rect x="9" y="10" width="1" height="2" fill="#C4793B" />
          {/* Tail twitch */}
          <rect x="12" y={f === 0 ? 11 : 10} width="3" height="2" fill="#1C1917" />
          <rect x="13" y={f === 0 ? 12 : 11} width="1" height="1" fill="#E39B5A" />
          {/* Head + subtle ear twitch */}
          <rect x="2" y="6" width="6" height="5" fill="#1C1917" />
          <rect x="3" y={f === 0 ? 5 : 4} width="1" height={f === 0 ? 2 : 3} fill="#1C1917" />
          <rect x="6" y="5" width="1" height="2" fill="#1C1917" />
          <rect x="3" y="7" width="4" height="3" fill="#E39B5A" />
          <rect x="3" y="7" width="2" height="1" fill="#F2B87E" />
          {/* Eyes closed */}
          <rect x="4" y="8" width="1" height="1" fill="#1C1917" />
          <rect x="6" y="8" width="1" height="1" fill="#1C1917" />
          {/* Drifting pixel zZz */}
          {f === 0 ? (
            <>
              <rect x="8" y="4" width="2" height="1" fill="#1C1917" />
              <rect x="9" y="5" width="1" height="1" fill="#1C1917" />
              <rect x="8" y="6" width="2" height="1" fill="#1C1917" />
            </>
          ) : (
            <>
              <rect x="10" y="1" width="3" height="1" fill="#1C1917" />
              <rect x="11" y="2" width="1" height="1" fill="#1C1917" />
              <rect x="10" y="3" width="3" height="1" fill="#1C1917" />
              <rect x="8" y="4" width="2" height="1" fill="#1C1917" opacity="0.55" />
            </>
          )}
        </svg>
      );

    case 'black_cat':
      return (
        <svg className="pixel-art block" style={pixelStyle} width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges" aria-label="Loki">
          {/* Tail */}
          <rect x="11" y={f === 0 ? 7 : 6} width="2" height="5" fill="#1C1917" />
          <rect x="12" y={f === 0 ? 6 : 5} width="2" height="2" fill="#1C1917" />
          {/* Body */}
          <rect x="4" y="8" width="8" height="6" fill="#1C1917" />
          <rect x="5" y="9" width="6" height="4" fill="#322E38" />
          {/* Head */}
          <rect x="3" y="4" width="7" height="5" fill="#1C1917" />
          <rect x="3" y="2" width="2" height="2" fill="#1C1917" />
          <rect x="8" y="2" width="2" height="2" fill="#1C1917" />
          <rect x="4" y="5" width="5" height="3" fill="#3B3544" />
          <rect x="4" y="5" width="2" height="1" fill="#524A5E" />
          {/* Golden blinking eyes */}
          <rect x="4" y="6" width="2" height="1" fill={f === 0 ? '#FFE194' : '#1C1917'} />
          <rect x="7" y="6" width="2" height="1" fill={f === 0 ? '#FFE194' : '#1C1917'} />
          {/* Collar */}
          <rect x="4" y="8" width="6" height="1" fill="#D9534F" />
          <rect x="6" y="9" width="1" height="1" fill="#FFE194" />
        </svg>
      );

    case 'shiba':
      return (
        <svg className="pixel-art block" style={pixelStyle} width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges" aria-label="Shiba Pup">
          {/* Tail wag */}
          <rect x="12" y={f === 0 ? 7 : 6} width="2" height="3" fill="#1C1917" />
          <rect x="12" y={f === 0 ? 8 : 7} width="1" height="2" fill="#E8A95E" />
          <rect x="14" y={f === 0 ? 7 : 5} width="1" height="1" fill="#FAF2E4" />
          {/* Body */}
          <rect x="4" y="9" width="8" height="5" fill="#1C1917" />
          <rect x="5" y="10" width="6" height="3" fill="#E8A95E" />
          <rect x="5" y="11" width="3" height="2" fill="#FAF2E4" />
          {/* Head + subtle ear twitch */}
          <rect x="2" y="4" width="7" height="6" fill="#1C1917" />
          <rect x="2" y={f === 0 ? 2 : 1} width="2" height={f === 0 ? 2 : 3} fill="#1C1917" />
          <rect x="7" y="2" width="2" height="2" fill="#1C1917" />
          <rect x="3" y="5" width="5" height="4" fill="#E8A95E" />
          <rect x="4" y="7" width="3" height="2" fill="#FAF2E4" />
          <rect x="4" y="6" width="1" height="1" fill="#1C1917" />
          <rect x="6" y="6" width="1" height="1" fill="#1C1917" />
          {/* Happy tongue */}
          <rect x="5" y="8" width="1" height={f === 0 ? 1 : 2} fill="#D9534F" />
          {/* Collar */}
          <rect x="4" y="9" width="5" height="1" fill="#D9534F" />
        </svg>
      );

    case 'dog':
      return (
        <svg className="pixel-art block" style={pixelStyle} width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges" aria-label="Dog">
          {/* Tail wag */}
          <rect x="12" y={f === 0 ? 8 : 7} width="2" height="3" fill="#1C1917" />
          <rect x="12" y={f === 0 ? 9 : 8} width="1" height="1" fill="#C9A27E" />
          {/* Body */}
          <rect x="4" y="9" width="8" height="6" fill="#1C1917" />
          <rect x="5" y="10" width="6" height="4" fill="#C9A27E" />
          <rect x="5" y="12" width="4" height="2" fill="#F2E4D1" />
          {/* Head + floppy ears */}
          <rect x="3" y="4" width="7" height="6" fill="#1C1917" />
          <rect x="2" y={f === 0 ? 5 : 4} width="2" height="4" fill="#1C1917" />
          <rect x="9" y={f === 0 ? 5 : 4} width="2" height="4" fill="#1C1917" />
          <rect x="4" y="5" width="5" height="4" fill="#C9A27E" />
          <rect x="5" y="7" width="3" height="2" fill="#F2E4D1" />
          <rect x="5" y="6" width="1" height="1" fill="#1C1917" />
          <rect x="7" y="6" width="1" height="1" fill="#1C1917" />
          <rect x="6" y="7" width="1" height="1" fill="#1C1917" />
        </svg>
      );

    case 'bunny':
      return (
        <svg className="pixel-art block" style={pixelStyle} width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges" aria-label="Lop-Eared Bunny">
          {/* Body */}
          <rect x="4" y="9" width="8" height="5" fill="#1C1917" />
          <rect x="5" y="10" width="6" height="3" fill="#F2EBE0" />
          <rect x="5" y="10" width="2" height="1" fill="#FFFDF7" />
          {/* Cotton tail */}
          <rect x="12" y={f === 0 ? 11 : 10} width="2" height="2" fill="#1C1917" />
          <rect x="12" y="11" width="1" height="1" fill="#FFFDF7" />
          {/* Head */}
          <rect x="3" y="4" width="7" height="6" fill="#1C1917" />
          <rect x="4" y="5" width="5" height="4" fill="#F2EBE0" />
          <rect x="4" y="5" width="2" height="1" fill="#FFFDF7" />
          {/* Lop ears (gentle twitch) */}
          <rect x="2" y={f === 0 ? 5 : 6} width="2" height="4" fill="#1C1917" />
          <rect x="2" y={f === 0 ? 6 : 7} width="1" height="2" fill="#E3C8C2" />
          <rect x="9" y={f === 0 ? 5 : 4} width="2" height="4" fill="#1C1917" />
          <rect x="10" y={f === 0 ? 6 : 5} width="1" height="2" fill="#E3C8C2" />
          {/* Eyes & pink nose */}
          <rect x="5" y="6" width="1" height="1" fill="#1C1917" />
          <rect x="7" y="6" width="1" height="1" fill="#1C1917" />
          <rect x="6" y="7" width="1" height="1" fill="#E5989B" />
        </svg>
      );

    case 'frog':
      return (
        <svg className="pixel-art block" style={pixelStyle} width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges" aria-label="Sleepy Frog">
          {/* Eye bumps */}
          <rect x="3" y="5" width="3" height="3" fill="#1C1917" />
          <rect x="10" y="5" width="3" height="3" fill="#1C1917" />
          <rect x="4" y="6" width="1" height="1" fill="#8CC077" />
          <rect x="11" y="6" width="1" height="1" fill="#8CC077" />
          {/* Sleepy eyelids */}
          <rect x="4" y={f === 0 ? 6 : 7} width="1" height="1" fill="#1C1917" />
          <rect x="11" y={f === 0 ? 6 : 7} width="1" height="1" fill="#1C1917" />
          {/* Body */}
          <rect x="2" y="7" width="12" height="6" fill="#1C1917" />
          <rect x="3" y="8" width="10" height="4" fill="#6AA85E" />
          <rect x="4" y="8" width="4" height="1" fill="#92C982" />
          {/* Belly */}
          <rect x="5" y="10" width="6" height="2" fill="#E8E4B7" />
          {/* Rosy cheeks */}
          <rect x="3" y="9" width="1" height="1" fill="#E5989B" />
          <rect x="12" y="9" width="1" height="1" fill="#E5989B" />
          {/* Feet */}
          <rect x="2" y="13" width="3" height="1" fill="#1C1917" />
          <rect x="11" y="13" width="3" height="1" fill="#1C1917" />
          {/* Crisp integer-pixel sleepy bubble */}
          {f === 1 && (
            <>
              <rect x="12" y="2" width="3" height="3" fill="#1C1917" />
              <rect x="13" y="3" width="1" height="1" fill="#CBE7F2" />
            </>
          )}
        </svg>
      );

    case 'capybara':
      return (
        <svg className="pixel-art block" style={pixelStyle} width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges" aria-label="Capybara">
          {/* Yuzu citrus on head */}
          <rect x="4" y={f === 0 ? 3 : 2} width="3" height="3" fill="#1C1917" />
          <rect x="5" y={f === 0 ? 4 : 3} width="1" height="1" fill="#F29E38" />
          <rect x="6" y={f === 0 ? 2 : 1} width="1" height="1" fill="#5A7D5B" />
          {/* Slow drifting pixel zZz */}
          {f === 0 ? (
            <>
              <rect x="11" y="4" width="2" height="1" fill="#1C1917" />
              <rect x="12" y="5" width="1" height="1" fill="#1C1917" />
              <rect x="11" y="6" width="2" height="1" fill="#1C1917" />
            </>
          ) : (
            <>
              <rect x="12" y="1" width="3" height="1" fill="#1C1917" />
              <rect x="13" y="2" width="1" height="1" fill="#1C1917" />
              <rect x="12" y="3" width="3" height="1" fill="#1C1917" />
            </>
          )}
          {/* Body */}
          <rect x="3" y="8" width="11" height="6" fill="#1C1917" />
          <rect x="4" y="9" width="9" height="4" fill="#A67C52" />
          <rect x="5" y="9" width="6" height="1" fill="#BF956B" />
          {/* Head / snout */}
          <rect x="2" y="5" width="7" height="5" fill="#1C1917" />
          <rect x="3" y="6" width="5" height="3" fill="#A67C52" />
          <rect x="2" y="7" width="2" height="2" fill="#7D5A3B" />
          {/* Chill closed eye */}
          <rect x="5" y="7" width="2" height="1" fill="#1C1917" />
          {/* Ear (gentle twitch) */}
          <rect x="7" y={f === 0 ? 4 : 3} width="2" height="2" fill="#1C1917" />
          <rect x="8" y={f === 0 ? 5 : 4} width="1" height="1" fill="#8C6643" />
          {/* Paws */}
          <rect x="4" y="13" width="2" height="1" fill="#5C4028" />
          <rect x="10" y="13" width="2" height="1" fill="#5C4028" />
        </svg>
      );

    case 'goldfish':
      return (
        <svg className="pixel-art block" style={pixelStyle} width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges" aria-label="Goldfish Bowl">
          <rect x="3" y="5" width="10" height="9" fill="#1C1917" />
          <rect x="4" y="4" width="8" height="2" fill="#1C1917" />
          <rect x="4" y="6" width="8" height="7" fill="#CBE7F2" />
          <rect x="5" y="5" width="6" height="1" fill="#EBF7FC" />
          <rect x="4" y="11" width="8" height="2" fill="#C9B08A" />
          <rect x="10" y="8" width="1" height="4" fill="#5A7D5B" />
          <rect x="9" y="9" width="1" height="2" fill="#779E74" />
          <rect x={f === 0 ? 5 : 6} y={f === 0 ? 8 : 7} width="3" height="2" fill="#EB7B3D" />
          <rect x={f === 0 ? 4 : 5} y={f === 0 ? 8 : 7} width="1" height="2" fill="#F29E5E" />
          <rect x={f === 0 ? 7 : 8} y={f === 0 ? 8 : 7} width="1" height="1" fill="#1C1917" />
          {/* Tiny rising pixel water bubble */}
          {f === 0 ? (
            <>
              <rect x="8" y="6" width="1" height="1" fill="#FFFFFF" />
              <rect x="9" y="4" width="1" height="1" fill="#CBE7F2" />
            </>
          ) : (
            <>
              <rect x="9" y="5" width="1" height="1" fill="#FFFFFF" />
              <rect x="8" y="2" width="1" height="1" fill="#FFFFFF" />
              <rect x="7" y="1" width="1" height="1" fill="#CBE7F2" />
            </>
          )}
        </svg>
      );

    case 'bird':
      return (
        <svg className="pixel-art block" style={pixelStyle} width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges" aria-label="Tiny Bird">
          {/* Perch */}
          <rect x="3" y="13" width="10" height="1" fill="#7D5A44" />
          {/* Body + quick hop/head bob */}
          <rect x="4" y={f === 0 ? 6 : 4} width="7" height="6" fill="#1C1917" />
          <rect x="5" y={f === 0 ? 7 : 5} width="5" height="4" fill="#6DA4C4" />
          <rect x="6" y={f === 0 ? 9 : 7} width="3" height="2" fill="#FAF2E4" />
          <rect x="6" y={f === 0 ? 8 : 5} width="3" height="2" fill="#467696" />
          <rect x="3" y={f === 0 ? 7 : 5} width="1" height="2" fill="#E8A849" />
          <rect x="5" y={f === 0 ? 7 : 5} width="1" height="1" fill="#1C1917" />
          <rect x="11" y={f === 0 ? 7 : 5} width="2" height="2" fill="#467696" />
          <rect x="6" y={f === 0 ? 12 : 10} width="1" height={f === 0 ? 1 : 2} fill="#1C1917" />
          <rect x="9" y={f === 0 ? 12 : 10} width="1" height={f === 0 ? 1 : 2} fill="#1C1917" />
        </svg>
      );

    case 'bat':
      return (
        <svg className="pixel-art block" style={pixelStyle} width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges" aria-label="Night Bat">
          {/* Soft wing flutter */}
          <rect x="1" y={f === 0 ? 7 : 4} width="4" height="4" fill="#1C1917" />
          <rect x="2" y={f === 0 ? 8 : 5} width="2" height="2" fill="#5D4E75" />
          <rect x="0" y={f === 0 ? 8 : 3} width="1" height="2" fill="#1C1917" />
          <rect x="11" y={f === 0 ? 7 : 4} width="4" height="4" fill="#1C1917" />
          <rect x="12" y={f === 0 ? 8 : 5} width="2" height="2" fill="#5D4E75" />
          <rect x="15" y={f === 0 ? 8 : 3} width="1" height="2" fill="#1C1917" />
          {/* Body */}
          <rect x="5" y={f === 0 ? 6 : 5} width="6" height="6" fill="#1C1917" />
          <rect x="5" y={f === 0 ? 4 : 3} width="2" height="2" fill="#1C1917" />
          <rect x="9" y={f === 0 ? 4 : 3} width="2" height="2" fill="#1C1917" />
          <rect x="6" y={f === 0 ? 7 : 6} width="4" height="4" fill="#4B3E63" />
          {/* Cute glowing eyes + tiny fang */}
          <rect x="6" y={f === 0 ? 8 : 7} width="1" height="1" fill="#FFE194" />
          <rect x="9" y={f === 0 ? 8 : 7} width="1" height="1" fill="#FFE194" />
          <rect x="7" y={f === 0 ? 10 : 9} width="1" height="1" fill="#FFFDF7" />
        </svg>
      );

    /* ===== DESK BUDDIES (5) ===== */
    case 'monstera':
      return (
        <svg className="pixel-art block" style={pixelStyle} width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges" aria-label="Monstera Plant">
          <rect x="2" y={f === 0 ? 4 : 3} width="5" height="4" fill="#1C1917" />
          <rect x="3" y={f === 0 ? 5 : 4} width="3" height="2" fill="#4E7A50" />
          <rect x="8" y={f === 0 ? 2 : 3} width="6" height="5" fill="#1C1917" />
          <rect x="9" y={f === 0 ? 3 : 4} width="4" height="3" fill="#689B67" />
          <rect x="10" y={f === 0 ? 4 : 5} width="1" height="1" fill="#365938" />
          <rect x="6" y="7" width="1" height="3" fill="#365938" />
          <rect x="9" y="7" width="1" height="3" fill="#365938" />
          <rect x="4" y="10" width="8" height="1" fill="#1C1917" />
          <rect x="5" y="11" width="6" height="4" fill="#1C1917" />
          <rect x="6" y="11" width="4" height="3" fill="#C46246" />
          <rect x="5" y="10" width="6" height="1" fill="#D97B5E" />
        </svg>
      );

    case 'cactus':
      return (
        <svg className="pixel-art block" style={pixelStyle} width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges" aria-label="Flowering Cactus">
          {/* Flower bob */}
          <rect x="6" y={f === 0 ? 2 : 1} width="4" height="3" fill="#1C1917" />
          <rect x="7" y={f === 0 ? 2 : 1} width="2" height="2" fill="#E57A8A" />
          <rect x="7" y={f === 0 ? 3 : 2} width="1" height="1" fill="#FFE194" />
          {/* Cactus arms + body */}
          <rect x="5" y="4" width="6" height="7" fill="#1C1917" />
          <rect x="6" y="5" width="4" height="5" fill="#5A8C56" />
          <rect x="6" y="5" width="1" height="4" fill="#82B57B" />
          <rect x="3" y="6" width="2" height="3" fill="#1C1917" />
          <rect x="4" y="7" width="1" height="1" fill="#5A8C56" />
          <rect x="11" y="5" width="2" height="4" fill="#1C1917" />
          <rect x="11" y="6" width="1" height="2" fill="#5A8C56" />
          {/* Terracotta pot */}
          <rect x="4" y="10" width="8" height="1" fill="#1C1917" />
          <rect x="5" y="11" width="6" height="4" fill="#1C1917" />
          <rect x="6" y="11" width="4" height="3" fill="#C46246" />
        </svg>
      );

    case 'bonsai':
      return (
        <svg className="pixel-art block" style={pixelStyle} width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges" aria-label="Pixel Bonsai">
          {/* Canopy */}
          <rect x="2" y={f === 0 ? 4 : 3} width="7" height="4" fill="#1C1917" />
          <rect x="3" y={f === 0 ? 5 : 4} width="5" height="2" fill="#5A7D5B" />
          <rect x="4" y={f === 0 ? 5 : 4} width="2" height="1" fill="#88B084" />
          <rect x="7" y={f === 0 ? 2 : 3} width="7" height="4" fill="#1C1917" />
          <rect x="8" y={f === 0 ? 3 : 4} width="5" height="2" fill="#689B67" />
          <rect x="9" y={f === 0 ? 3 : 4} width="2" height="1" fill="#9BC297" />
          {/* Gnarled trunk */}
          <rect x="6" y="7" width="2" height="4" fill="#1C1917" />
          <rect x="8" y="6" width="2" height="2" fill="#1C1917" />
          <rect x="7" y="7" width="1" height="3" fill="#8C6245" />
          {/* Shallow ceramic tray */}
          <rect x="3" y="11" width="10" height="3" fill="#1C1917" />
          <rect x="4" y="12" width="8" height="1" fill="#3B6978" />
          <rect x="4" y="14" width="2" height="1" fill="#1C1917" />
          <rect x="10" y="14" width="2" height="1" fill="#1C1917" />
        </svg>
      );

    case 'mug':
      return (
        <svg className="pixel-art block" style={pixelStyle} width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges" aria-label="Steaming Tea Mug">
          {/* Gentle curling steam pixels */}
          {f === 0 ? (
            <>
              <rect x="5" y="4" width="1" height="2" fill="#FFFDF7" />
              <rect x="6" y="2" width="1" height="2" fill="#EFE7D4" />
              <rect x="8" y="3" width="1" height="2" fill="#FFFDF7" />
              <rect x="9" y="1" width="1" height="2" fill="#EFE7D4" />
            </>
          ) : (
            <>
              <rect x="6" y="4" width="1" height="2" fill="#FFFDF7" />
              <rect x="5" y="2" width="1" height="2" fill="#EFE7D4" />
              <rect x="9" y="3" width="1" height="2" fill="#FFFDF7" />
              <rect x="8" y="1" width="1" height="2" fill="#EFE7D4" />
            </>
          )}
          <rect x="3" y="7" width="8" height="7" fill="#1C1917" />
          <rect x="11" y="8" width="2" height="4" fill="#1C1917" />
          <rect x="11" y="9" width="1" height="2" fill="#EFE7D4" />
          <rect x="4" y="8" width="6" height="5" fill="#F6F1E3" />
          <rect x="4" y="8" width="6" height="1" fill="#6E4736" />
          <rect x="5" y="10" width="4" height="1" fill="#C46246" />
          <rect x="2" y="14" width="10" height="1" fill="#1C1917" />
        </svg>
      );

    case 'lava_lamp':
      return (
        <svg className="pixel-art block" style={pixelStyle} width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges" aria-label="Mini Lava Lamp">
          {/* Cap */}
          <rect x="6" y="2" width="4" height="2" fill="#1C1917" />
          <rect x="7" y="2" width="2" height="1" fill="#9E9589" />
          {/* Glass body */}
          <rect x="5" y="4" width="6" height="7" fill="#1C1917" />
          <rect x="6" y="5" width="4" height="5" fill="#3B2E58" />
          {/* Slow rising warm pixel blob */}
          <rect x="7" y={f === 0 ? 8 : 5} width="2" height="2" fill="#F2796B" />
          <rect x="6" y={f === 0 ? 6 : 8} width="2" height="2" fill="#FFE194" />
          <rect x="8" y={f === 0 ? 5 : 9} width="1" height="1" fill="#FFE194" />
          {/* Base */}
          <rect x="4" y="11" width="8" height="4" fill="#1C1917" />
          <rect x="5" y="12" width="6" height="2" fill="#7D756C" />
          <rect x="5" y="12" width="2" height="1" fill="#B5ADA2" />
        </svg>
      );

    case 'mitski':
      return (
        <svg className="pixel-art block" style={pixelStyle} width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges" aria-label="Mitski">
          <rect x="4" y="6" width="8" height="9" fill="#222034" />
          <rect x="5" y="7" width="6" height="7" fill="#FFFFFF" />
          <rect x="5" y={f === 0 ? 4 : 3} width="2" height="3" fill="#222034" />
          <rect x="9" y={f === 0 ? 4 : 3} width="2" height="3" fill="#222034" />
          <rect x="6" y="9" width="1" height="1" fill="#222034" />
          <rect x="9" y="9" width="1" height="1" fill="#222034" />
          <rect x="7" y="10" width="2" height="1" fill="#E8C4DD" />
          <rect x="5" y="12" width="6" height="2" fill="#A6A6A6" />
        </svg>
      );

    case 'yuri':
      return (
        <svg className="pixel-art block" style={pixelStyle} width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges" aria-label="Yuri">
          <rect x="4" y={f === 0 ? 3 : 4} width="4" height="3" fill="#B81D24" />
          <rect x="5" y={f === 0 ? 2 : 3} width="2" height="1" fill="#E63946" />
          <rect x="3" y={f === 0 ? 6 : 7} width="8" height="8" fill="#D98A3A" />
          <rect x="4" y={f === 0 ? 7 : 8} width="6" height="6" fill="#F2B15D" />
          <rect x="5" y={f === 0 ? 8 : 9} width="1" height="1" fill="#1C1917" />
          <rect x="8" y={f === 0 ? 8 : 9} width="1" height="1" fill="#1C1917" />
          <rect x="6" y={f === 0 ? 9 : 10} width="2" height="1" fill="#F7C6D0" />
          <rect x="4" y={f === 0 ? 11 : 12} width="6" height="1" fill="#2D5D9B" />
          <rect x="11" y={f === 0 ? 6 : 7} width="2" height="6" fill="#D98A3A" />
        </svg>
      );

    case 'ginger':
      return (
        <svg className="pixel-art block" style={pixelStyle} width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges" aria-label="Ginger">
          <rect x="4" y={f === 0 ? 5 : 6} width="8" height="9" fill="#AC8A62" />
          <rect x="5" y={f === 0 ? 6 : 7} width="6" height="7" fill="#F9C57E" />
          <rect x="5" y={f === 0 ? 3 : 4} width="2" height="2" fill="#E39F49" />
          <rect x="9" y={f === 0 ? 3 : 4} width="2" height="2" fill="#E39F49" />
          <rect x="6" y={f === 0 ? 8 : 9} width="1" height="1" fill="#1C1917" />
          <rect x="9" y={f === 0 ? 8 : 9} width="1" height="1" fill="#1C1917" />
          <rect x="7" y={f === 0 ? 9 : 10} width="2" height="1" fill="#FBF418" />
          <rect x="5" y={f === 0 ? 11 : 12} width="6" height="1" fill="#C0D0D9" />
          <rect x="11" y={f === 0 ? 7 : 8} width="2" height="5" fill="#E39F49" />
        </svg>
      );
      }
  };

  return (
    <SpriteSlot
      id={spriteId}
      width={size}
      height={size}
      frame={resolvedFrame}
      fallback={renderProceduralPet()}
    />
  );
}

export function PixelStar({ filled, size = 18 }: { filled: boolean; size?: number }) {
  return (
    <SpriteSlot
      id={filled ? 'icon_star_filled' : 'icon_star_empty'}
      width={size}
      height={size}
      fallback={
        <svg className="pixel-art shrink-0" width={size} height={size} viewBox="0 0 10 10" shapeRendering="crispEdges">
          <path
            d="M4 1h2v2h3v2H7v2h1v2H6V8H4v1H2V7h1V5H1V3h3V1z"
            fill={filled ? '#E8A849' : '#DFD8C8'}
            stroke="#1C1917"
            strokeWidth="0.6"
          />
        </svg>
      }
    />
  );
}

export function PixelEnvelope({ size = 16, hasUnread = false }: { size?: number; hasUnread?: boolean }) {
  return (
    <SpriteSlot
      id="envelope_badge"
      width={size}
      height={Math.max(10, Math.round((size * 10) / 14))}
      fallback={
        <svg className="pixel-art shrink-0" width={size} height={size} viewBox="0 0 14 10" shapeRendering="crispEdges">
          <rect x="0" y="0" width="14" height="10" fill="#1C1917" />
          <rect x="1" y="1" width="12" height="8" fill={hasUnread ? '#FFE194' : '#FAF6EE'} />
          <rect x="2" y="2" width="2" height="1" fill="#1C1917" />
          <rect x="4" y="3" width="2" height="1" fill="#1C1917" />
          <rect x="6" y="4" width="2" height="1" fill="#1C1917" />
          <rect x="8" y="3" width="2" height="1" fill="#1C1917" />
          <rect x="10" y="2" width="2" height="1" fill="#1C1917" />
          {hasUnread && <rect x="6" y="4" width="2" height="2" fill="#D9534F" />}
        </svg>
      }
    />
  );
}

export function PixelReactionIcon({ kind, size = 16 }: { kind: 'heart' | 'sparkle' | 'laugh'; size?: number }) {
  if (kind === 'heart') {
    return (
      <SpriteSlot
        id="icon_heart"
        width={size}
        height={size}
        fallback={
          <svg className="pixel-art shrink-0" width={size} height={size} viewBox="0 0 11 10" shapeRendering="crispEdges">
            <path
              d="M2 1h2v1h1v1h1V2h1V1h2v1h1v3H9v1H8v1H7v1H6v1H5V8H4V7H3V6H2V5H1V2h1V1z"
              fill="#D9534F"
              stroke="#1C1917"
              strokeWidth="0.6"
            />
          </svg>
        }
      />
    );
  }
  if (kind === 'sparkle') {
    return (
      <SpriteSlot
        id="icon_sparkle"
        width={size}
        height={size}
        fallback={
          <svg className="pixel-art shrink-0" width={size} height={size} viewBox="0 0 11 11" shapeRendering="crispEdges">
            <rect x="5" y="1" width="1" height="9" fill="#E8A849" />
            <rect x="1" y="5" width="9" height="1" fill="#E8A849" />
            <rect x="4" y="4" width="3" height="3" fill="#FFE680" />
            <rect x="5" y="5" width="1" height="1" fill="#FFFDF7" />
          </svg>
        }
      />
    );
  }
  return (
    <SpriteSlot
      id="icon_laugh"
      width={size}
      height={size}
      fallback={
        <svg className="pixel-art shrink-0" width={size} height={size} viewBox="0 0 11 11" shapeRendering="crispEdges">
          <rect x="2" y="1" width="7" height="9" fill="#1C1917" />
          <rect x="1" y="2" width="9" height="7" fill="#1C1917" />
          <rect x="2" y="2" width="7" height="7" fill="#FFE194" />
          <rect x="3" y="4" width="2" height="1" fill="#1C1917" />
          <rect x="6" y="4" width="2" height="1" fill="#1C1917" />
          <rect x="3" y="6" width="5" height="2" fill="#1C1917" />
          <rect x="4" y="7" width="3" height="1" fill="#D9534F" />
        </svg>
      }
    />
  );
}

export function PixelTowerLogo({ size = 48 }: { size?: number }) {
  return (
    <svg className="pixel-art shrink-0" width={size} height={size} viewBox="0 0 24 24" shapeRendering="crispEdges" aria-hidden="true">
      {/* String lights */}
      <rect x="4" y="2" width="16" height="1" fill="#1C1917" />
      <rect x="6" y="3" width="2" height="2" fill="#FFE194" />
      <rect x="11" y="3" width="2" height="2" fill="#D9534F" />
      <rect x="16" y="3" width="2" height="2" fill="#FFE194" />
      {/* Building body */}
      <rect x="4" y="5" width="16" height="17" fill="#1C1917" />
      <rect x="5" y="6" width="14" height="15" fill="#F6F1E3" />
      {/* Roof parapet */}
      <rect x="3" y="5" width="18" height="2" fill="#2D5D9B" />
      <rect x="3" y="5" width="18" height="1" fill="#1C1917" />
      {/* Windows */}
      <rect x="7" y="8" width="4" height="3" fill="#FFE194" />
      <rect x="13" y="8" width="4" height="3" fill="#DCE5CE" />
      <rect x="7" y="13" width="4" height="3" fill="#F7DFCF" />
      <rect x="13" y="13" width="4" height="3" fill="#FFE194" />
      {/* Door */}
      <rect x="10" y="18" width="4" height="4" fill="#C46246" />
      <rect x="13" y="20" width="1" height="1" fill="#FFE194" />
      {/* Shrubs */}
      <rect x="1" y="20" width="3" height="2" fill="#5A7D5B" />
      <rect x="20" y="20" width="3" height="2" fill="#5A7D5B" />
      {/* Ground */}
      <rect x="0" y="22" width="24" height="2" fill="#1C1917" />
    </svg>
  );
}

/* ---------- Bookshelf: 3-tone Borderless Cached Vintage Book Tinting & Decor Helper ---------- */

export type BookSpriteKey = 'book_1' | 'book_2' | 'book_3' | 'book_4';

const BOOK_SPRITE_KEYS: readonly BookSpriteKey[] = ['book_1', 'book_2', 'book_3', 'book_4'];

export interface BookSwatch {
  id: string;
  shadow: string;
  mid: string;
  highlight: string;
}

export const BOOK_SWATCHES: readonly BookSwatch[] = [
  { id: 'cobalt', shadow: '#1E3F6B', mid: '#2D5D9B', highlight: '#6E95C7' },
  { id: 'forest', shadow: '#355036', mid: '#527353', highlight: '#89A88A' },
  { id: 'oxblood', shadow: '#5C2220', mid: '#8A3330', highlight: '#BF6763' },
  { id: 'terracotta', shadow: '#8C3F28', mid: '#C46246', highlight: '#E5967E' },
  { id: 'ochre', shadow: '#A66F20', mid: '#D99A3B', highlight: '#F2C779' },
  { id: 'espresso', shadow: '#3F2B23', mid: '#634436', highlight: '#967262' },
  { id: 'slate_teal', shadow: '#264A50', mid: '#3B6E75', highlight: '#76A6AC' },
  { id: 'olive', shadow: '#4B5028', mid: '#727841', highlight: '#A8AD75' },
  { id: 'denim', shadow: '#344861', mid: '#4E6B8F', highlight: '#88A3C4' },
  { id: 'plum', shadow: '#47294A', mid: '#6E4273', highlight: '#A579AA' },
  { id: 'dusty_rose', shadow: '#7E454E', mid: '#B06A74', highlight: '#DBA2AA' },
  { id: 'cream_linen', shadow: '#A89B84', mid: '#D4C7AF', highlight: '#F2EBDC' },
];

const KIND_SWATCH_OFFSET: Record<ShelfKind, number> = {
  BOOK: 0,
  FILM: 3,
  SHOW: 6,
  ANIME: 9,
};

function hashShelfSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export interface ResolvedShelfBook {
  item: ShelfItem;
  bookSpriteId: BookSpriteKey;
  swatch: BookSwatch;
}

/**
 * Deterministically assigns each saved shelf item (up to 4) a distinct book silhouette
 * and a distinct vintage tint swatch clustered loosely by item kind.
 */
export function resolveShelfBooks(items: ShelfItem[]): ResolvedShelfBook[] {
  const usedShapes = new Set<number>();
  const usedSwatches = new Set<number>();
  const result: ResolvedShelfBook[] = [];

  for (const item of items.slice(0, 4)) {
    const hash = hashShelfSeed(`${item.title.trim().toLowerCase()}|${item.kind}`);

    let shapeIdx = hash % BOOK_SPRITE_KEYS.length;
    for (let step = 0; step < BOOK_SPRITE_KEYS.length; step++) {
      const candidate = (shapeIdx + step) % BOOK_SPRITE_KEYS.length;
      if (!usedShapes.has(candidate)) {
        shapeIdx = candidate;
        break;
      }
    }
    usedShapes.add(shapeIdx);

    const kindOffset = KIND_SWATCH_OFFSET[item.kind] ?? 0;
    let swatchIdx = (kindOffset + (hash % 3)) % BOOK_SWATCHES.length;
    for (let step = 0; step < BOOK_SWATCHES.length; step++) {
      const candidate = (swatchIdx + step) % BOOK_SWATCHES.length;
      if (!usedSwatches.has(candidate)) {
        swatchIdx = candidate;
        break;
      }
    }
    usedSwatches.add(swatchIdx);

    result.push({
      item,
      bookSpriteId: BOOK_SPRITE_KEYS[shapeIdx],
      swatch: BOOK_SWATCHES[swatchIdx],
    });
  }

  return result;
}

const bookSourceImages: Partial<Record<BookSpriteKey, HTMLImageElement>> = {};
const bookSourceStatus: Partial<Record<BookSpriteKey, 'loading' | 'ok' | 'error'>> = {};
const bookSourceWaiters: Partial<Record<BookSpriteKey, Set<() => void>>> = {};
const BOOK_TINT_CACHE = new Map<string, string>();
const BOOK_OUTLINE_RGB: RGB = parseHexRGB('#1C1917');

function loadBookSource(key: BookSpriteKey, onDone: () => void) {
  const meta = SPRITE_MANIFEST[key];
  if (!meta.enabled || bookSourceStatus[key] === 'error') return;
  if (bookSourceStatus[key] === 'ok') {
    onDone();
    return;
  }
  if (!bookSourceWaiters[key]) bookSourceWaiters[key] = new Set();
  bookSourceWaiters[key]!.add(onDone);
  if (bookSourceStatus[key] === 'loading') return;

  bookSourceStatus[key] = 'loading';
  const img = new Image();
  img.decoding = 'async';
  img.onload = () => {
    bookSourceImages[key] = img;
    bookSourceStatus[key] = 'ok';
    bookSourceWaiters[key]?.forEach((fn) => fn());
    bookSourceWaiters[key]?.clear();
  };
  img.onerror = () => {
    bookSourceStatus[key] = 'error';
    bookSourceWaiters[key]?.forEach((fn) => fn());
    bookSourceWaiters[key]?.clear();
  };
  const baseUrl = getSpriteUrl(meta.path);
  img.src = baseUrl.includes('?') ? `${baseUrl}&v=2` : `${baseUrl}?v=2`;
}

function getTintedBookDataUrl(key: BookSpriteKey, swatch: BookSwatch): string | null {
  const cacheKey = `${key}:${swatch.id}:v3`;
  const cached = BOOK_TINT_CACHE.get(cacheKey);
  if (cached) return cached;

  const img = bookSourceImages[key];
  if (!img || typeof document === 'undefined') return null;

  const w = img.naturalWidth || SPRITE_MANIFEST[key].width;
  const h = img.naturalHeight || SPRITE_MANIFEST[key].height;
  if (w <= 0 || h <= 0) return null;

  const off = document.createElement('canvas');
  off.width = w;
  off.height = h;
  const ctx = off.getContext('2d');
  if (!ctx) return null;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, 0, 0);

  const imageData = ctx.getImageData(0, 0, w, h);
  const data = imageData.data;

  const shadow = parseHexRGB(swatch.shadow);
  const mid = parseHexRGB(swatch.mid);
  const highlight = parseHexRGB(swatch.highlight);

  // Maps 3-tone borderless books (#666666 -> shadow, #B3B3B3 -> mid, #FFFFFF -> highlight); keeps <65 outline guard for legacy 4-tone PNGs
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    const out =
      lum < 65
        ? BOOK_OUTLINE_RGB
        : lum < 140
        ? shadow
        : lum < 217
        ? mid
        : highlight;
    data[i] = out[0];
    data[i + 1] = out[1];
    data[i + 2] = out[2];
  }

  ctx.putImageData(imageData, 0, 0);
  const url = off.toDataURL('image/png');
  BOOK_TINT_CACHE.set(cacheKey, url);
  return url;
}

export function ShelfBookSprite({
  bookSpriteId,
  swatch,
  title,
  scale = 2,
}: {
  bookSpriteId: BookSpriteKey;
  swatch: BookSwatch;
  title: string;
  scale?: number;
}) {
  const meta = SPRITE_MANIFEST[bookSpriteId];
  const [, setVersion] = useState(0);

  useEffect(() => {
    let active = true;
    const bump = () => {
      if (active) setVersion((v) => v + 1);
    };
    loadBookSource(bookSpriteId, bump);
    return () => {
      active = false;
    };
  }, [bookSpriteId, swatch.id]);

  const width = meta.width * scale;
  const height = meta.height * scale;
  const tintedUrl = meta.enabled ? getTintedBookDataUrl(bookSpriteId, swatch) : null;

  if (!tintedUrl) {
    return (
      <div
        className="shrink-0 border-2 border-[#1C1917] flex flex-col justify-between items-center py-0.5 select-none"
        style={{ width: `${width}px`, height: `${height}px`, backgroundColor: swatch.mid }}
        title={title}
        aria-label={title}
      >
        <span className="w-full h-[2px]" style={{ backgroundColor: swatch.highlight }} />
        <span className="w-full h-[2px]" style={{ backgroundColor: swatch.shadow }} />
      </div>
    );
  }

  return (
    <img
      src={tintedUrl}
      alt={title}
      title={title}
      draggable={false}
      width={width}
      height={height}
      className="block shrink-0 pixel-art select-none"
      style={{
        width: `${width}px`,
        height: `${height}px`,
        imageRendering: 'pixelated',
      }}
    />
  );
}

/**
 * Renders a pre-colored right-side shelf decor sprite at exact integer 2× scale.
 * Reuses SpriteSlot for any 2-frame horizontal strips and holds Frame 0 under prefers-reduced-motion.
 */
export function ShelfDecorSprite({
  decorId,
  scale = 2,
}: {
  decorId: string;
  scale?: number;
}) {
  const opt = SHELF_DECOR_OPTIONS.find((d) => d.id === decorId);
  if (!opt || !(opt.spriteId in SPRITE_MANIFEST)) return null;
  const spriteId = opt.spriteId as SpriteId;
  const entry = SPRITE_MANIFEST[spriteId];
  if (!entry || !entry.enabled) return null;

  const prefersReducedMotion =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const frame = entry.frames > 1 && prefersReducedMotion ? 0 : undefined;

  return (
    <span className="inline-flex items-end shrink-0" title={opt.label}>
      <SpriteSlot
        id={spriteId}
        width={entry.width * scale}
        height={entry.height * scale}
        frame={frame}
        alt={opt.label}
        fallback={null}
      />
    </span>
  );
}

function renderStampMotif(motif: StampMotif, ink: string, accent: string) {
  switch (motif) {
    case 'sun':
      return (
        <>
          <rect x="6" y="4" width="2" height="1" fill={accent} />
          <rect x="6" y="11" width="2" height="1" fill={accent} />
          <rect x="3" y="7" width="1" height="2" fill={accent} />
          <rect x="10" y="7" width="1" height="2" fill={accent} />
          <rect x="4" y="5" width="1" height="1" fill={accent} />
          <rect x="9" y="5" width="1" height="1" fill={accent} />
          <rect x="4" y="10" width="1" height="1" fill={accent} />
          <rect x="9" y="10" width="1" height="1" fill={accent} />
          <rect x="5" y="6" width="4" height="4" fill={ink} />
          <rect x="6" y="7" width="2" height="2" fill={accent} />
        </>
      );
    case 'leaf':
      return (
        <>
          <rect x="7" y="3" width="3" height="2" fill={accent} />
          <rect x="5" y="5" width="6" height="4" fill={ink} />
          <rect x="4" y="7" width="5" height="3" fill={ink} />
          <rect x="6" y="6" width="3" height="2" fill={accent} />
          <rect x="3" y="10" width="2" height="1" fill={ink} />
          <rect x="5" y="9" width="1" height="2" fill={ink} />
          <rect x="7" y="4" width="1" height="1" fill={accent} />
        </>
      );
    case 'moon':
      return (
        <>
          <rect x="4" y="4" width="5" height="7" fill={ink} />
          <rect x="5" y="3" width="4" height="1" fill={ink} />
          <rect x="5" y="11" width="4" height="1" fill={ink} />
          <rect x="6" y="5" width="4" height="5" fill="#3E4C7A" />
          <rect x="7" y="4" width="3" height="1" fill="#3E4C7A" />
          <rect x="10" y="4" width="1" height="1" fill={accent} />
          <rect x="11" y="7" width="1" height="1" fill={accent} />
          <rect x="9" y="10" width="1" height="1" fill={accent} />
        </>
      );
    case 'heart':
      return (
        <>
          <rect x="3" y="5" width="3" height="3" fill={ink} />
          <rect x="8" y="5" width="3" height="3" fill={ink} />
          <rect x="4" y="4" width="2" height="1" fill={ink} />
          <rect x="8" y="4" width="2" height="1" fill={ink} />
          <rect x="4" y="6" width="6" height="3" fill={ink} />
          <rect x="5" y="9" width="4" height="1" fill={ink} />
          <rect x="6" y="10" width="2" height="1" fill={ink} />
          <rect x="4" y="5" width="1" height="1" fill={accent} />
        </>
      );
    case 'wave':
      return (
        <>
          <rect x="2" y="5" width="3" height="2" fill={ink} />
          <rect x="5" y="4" width="4" height="2" fill={ink} />
          <rect x="9" y="5" width="3" height="2" fill={ink} />
          <rect x="2" y="9" width="3" height="2" fill={accent} />
          <rect x="5" y="8" width="4" height="2" fill={accent} />
          <rect x="9" y="9" width="3" height="2" fill={accent} />
        </>
      );
    case 'star':
      return (
        <>
          <rect x="6" y="3" width="2" height="2" fill={ink} />
          <rect x="3" y="6" width="8" height="2" fill={ink} />
          <rect x="5" y="5" width="4" height="4" fill={ink} />
          <rect x="4" y="9" width="2" height="2" fill={ink} />
          <rect x="8" y="9" width="2" height="2" fill={ink} />
          <rect x="6" y="6" width="2" height="2" fill={accent} />
        </>
      );
    case 'mushroom':
      return (
        <>
          <rect x="4" y="4" width="6" height="2" fill={ink} />
          <rect x="3" y="6" width="8" height="2" fill={ink} />
          <rect x="5" y="5" width="1" height="1" fill={accent} />
          <rect x="8" y="6" width="1" height="1" fill={accent} />
          <rect x="5" y="8" width="4" height="4" fill={accent} />
          <rect x="6" y="9" width="1" height="2" fill={ink} />
        </>
      );
    case 'cloud':
      return (
        <>
          <rect x="5" y="4" width="4" height="2" fill={accent} />
          <rect x="3" y="6" width="8" height="3" fill={accent} />
          <rect x="2" y="7" width="10" height="2" fill={accent} />
          <rect x="4" y="10" width="1" height="2" fill={ink} />
          <rect x="7" y="10" width="1" height="2" fill={ink} />
          <rect x="10" y="10" width="1" height="1" fill={ink} />
        </>
      );
    case 'key':
      return (
        <>
          <rect x="4" y="4" width="4" height="4" fill={ink} />
          <rect x="5" y="5" width="2" height="2" fill="#C69955" />
          <rect x="8" y="5" width="4" height="2" fill={ink} />
          <rect x="10" y="7" width="1" height="2" fill={ink} />
          <rect x="12" y="7" width="1" height="1" fill={ink} />
          <rect x="3" y="9" width="3" height="1" fill={accent} />
        </>
      );
    case 'cat':
      return (
        <>
          <rect x="3" y="4" width="2" height="2" fill={ink} />
          <rect x="9" y="4" width="2" height="2" fill={ink} />
          <rect x="3" y="6" width="8" height="5" fill={ink} />
          <rect x="5" y="8" width="1" height="1" fill={accent} />
          <rect x="8" y="8" width="1" height="1" fill={accent} />
          <rect x="6" y="9" width="2" height="1" fill="#4E4448" />
        </>
      );
  }
}

/**
 * Renders a door postage stamp sprite at exact 2× integer size (36×56px).
 * Uses the custom PNG via SpriteSlot when enabled in manifest, otherwise renders
 * a crisp vintage coded postage-stamp fallback with zero network requests.
 */
export function StampSprite({
  stampId,
  className = '',
}: {
  stampId: StampId;
  className?: string;
}) {
  const meta = STAMP_META[stampId] || STAMP_META.stamp_1;
  const entry = SPRITE_MANIFEST[stampId];

  const fallback = (
    <div
      className="relative w-[36px] h-[56px] shrink-0 select-none bg-[#FFFDF7] border-2 border-[#1C1917] p-[2px] flex flex-col"
      style={{
        imageRendering: 'pixelated',
        boxShadow: '1px 1px 0px #1C1917',
      }}
      title={meta.label}
      aria-label={meta.label}
    >
      {/* Subtle perforated edge ticks */}
      <span className="absolute -top-[2px] left-[7px] w-[2px] h-[2px] bg-[#1C1917]" aria-hidden="true" />
      <span className="absolute -top-[2px] left-[16px] w-[2px] h-[2px] bg-[#1C1917]" aria-hidden="true" />
      <span className="absolute -top-[2px] left-[25px] w-[2px] h-[2px] bg-[#1C1917]" aria-hidden="true" />
      <span className="absolute -bottom-[2px] left-[7px] w-[2px] h-[2px] bg-[#1C1917]" aria-hidden="true" />
      <span className="absolute -bottom-[2px] left-[16px] w-[2px] h-[2px] bg-[#1C1917]" aria-hidden="true" />
      <span className="absolute -bottom-[2px] left-[25px] w-[2px] h-[2px] bg-[#1C1917]" aria-hidden="true" />

      <div
        className="flex-1 w-full border border-dashed flex flex-col items-center justify-between py-1"
        style={{ backgroundColor: meta.bg, borderColor: meta.ink }}
      >
        <span
          className="font-pixel text-[6px] leading-none tracking-tight"
          style={{ color: meta.ink }}
        >
          {meta.num}
        </span>
        <svg
          width={24}
          height={24}
          viewBox="0 0 14 14"
          shapeRendering="crispEdges"
          className="pixel-art block"
          aria-hidden="true"
        >
          {renderStampMotif(meta.motif, meta.ink, meta.accent)}
        </svg>
        <span
          className="block w-4 h-[2px]"
          style={{ backgroundColor: meta.ink, opacity: 0.7 }}
          aria-hidden="true"
        />
      </div>
    </div>
  );

  if (!entry || !entry.enabled) {
    return <span className={`inline-flex shrink-0 ${className}`}>{fallback}</span>;
  }

  return (
    <span className={`inline-flex shrink-0 w-[36px] h-[56px] ${className}`}>
      <SpriteSlot
        id={stampId}
        width={36}
        height={56}
        alt={meta.label}
        fallback={fallback}
      />
    </span>
  );
}

/* ---------- Desk Gifts & Treats (16×16 native pixel art) ---------- */

/**
 * Generic crisp 16×16 pixel "+" icon for the visitor DROP GIFT trigger.
 * Automatically swaps to public/sprites/ui/drop_gift_plus.png (?v=1) once
 * drop_gift_plus.enabled is flipped to true in src/sprites/manifest.ts.
 */
export function DropGiftPlusIcon({
  size = 16,
  className = '',
}: {
  size?: number;
  className?: string;
}) {
  const entry = SPRITE_MANIFEST.drop_gift_plus;
  const [failed, setFailed] = useState(false);

  if (entry.enabled && !failed) {
    return (
      <img
        src={`${getSpriteUrl(entry.path)}?v=1`}
        alt=""
        aria-hidden="true"
        draggable={false}
        width={size}
        height={size}
        onError={() => setFailed(true)}
        className={`block shrink-0 pixel-art select-none ${className}`}
        style={{ width: `${size}px`, height: `${size}px`, imageRendering: 'pixelated' }}
      />
    );
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      shapeRendering="crispEdges"
      className={`block shrink-0 pixel-art select-none ${className}`}
      aria-hidden="true"
    >
      {/* Crisp dark-outlined bold pixel plus */}
      <rect x="6" y="2" width="4" height="12" fill="#1C1917" />
      <rect x="2" y="6" width="12" height="4" fill="#1C1917" />
      <rect x="7" y="3" width="2" height="10" fill="#FFE194" />
      <rect x="3" y="7" width="10" height="2" fill="#FFE194" />
      <rect x="7" y="7" width="2" height="2" fill="#FFFDF7" />
    </svg>
  );
}

function renderGiftFallbackRects(giftId: GiftId) {
  switch (giftId) {
    case 'gift_juice':
      return (
        <>
          {/* Bendy straw */}
          <rect x="10" y="1" width="5" height="1" fill="#1C1917" />
          <rect x="9" y="2" width="1" height="4" fill="#1C1917" />
          {/* Glass outline */}
          <rect x="3" y="5" width="9" height="10" fill="#1C1917" />
          <rect x="4" y="6" width="7" height="8" fill="#F29E38" />
          <rect x="4" y="6" width="7" height="2" fill="#FFD166" />
          {/* Citrus wedge */}
          <rect x="1" y="3" width="4" height="3" fill="#1C1917" />
          <rect x="2" y="4" width="2" height="1" fill="#FFE194" />
          <rect x="4" y="15" width="7" height="1" fill="#1C1917" />
        </>
      );
    case 'gift_coffee':
      return (
        <>
          {/* Straw */}
          <rect x="8" y="1" width="2" height="4" fill="#1C1917" />
          <rect x="9" y="1" width="1" height="4" fill="#D9534F" />
          {/* Lid */}
          <rect x="3" y="4" width="10" height="2" fill="#1C1917" />
          <rect x="4" y="5" width="8" height="1" fill="#FFFDF7" />
          {/* Cup body */}
          <rect x="4" y="6" width="8" height="9" fill="#1C1917" />
          <rect x="5" y="6" width="6" height="3" fill="#E6CEB5" />
          <rect x="5" y="9" width="6" height="5" fill="#7D4F34" />
          {/* Ice cubes */}
          <rect x="6" y="7" width="2" height="2" fill="#FFFDF7" />
          <rect x="9" y="8" width="2" height="2" fill="#DCECF5" />
          <rect x="5" y="14" width="6" height="1" fill="#593522" />
          {/* Bottom flush y=15 */}
          <rect x="4" y="15" width="8" height="1" fill="#1C1917" />
        </>
      );
    case 'gift_soju':
      return (
        <>
          {/* Cap */}
          <rect x="6" y="0" width="4" height="2" fill="#1C1917" />
          <rect x="7" y="1" width="2" height="1" fill="#DCECF5" />
          {/* Neck */}
          <rect x="6" y="2" width="4" height="6" fill="#1C1917" />
          <rect x="7" y="2" width="2" height="6" fill="#5A9E6F" />
          {/* Body + label */}
          <rect x="4" y="8" width="8" height="7" fill="#1C1917" />
          <rect x="5" y="8" width="6" height="6" fill="#4C8F61" />
          <rect x="5" y="10" width="6" height="3" fill="#F6F1E3" />
          <rect x="6" y="11" width="4" height="1" fill="#5A7D5B" />
          <rect x="5" y="15" width="6" height="1" fill="#1C1917" />
        </>
      );
    case 'gift_fries':
      return (
        <>
          {/* Fries */}
          <rect x="3" y="1" width="2" height="6" fill="#FFD166" />
          <rect x="6" y="0" width="2" height="7" fill="#F4CE7C" />
          <rect x="9" y="1" width="2" height="6" fill="#FFD166" />
          <rect x="11" y="2" width="2" height="5" fill="#E8A849" />
          {/* Red carton */}
          <rect x="2" y="6" width="12" height="9" fill="#1C1917" />
          <rect x="3" y="7" width="10" height="7" fill="#D9534F" />
          <rect x="3" y="7" width="10" height="2" fill="#E66C67" />
          <rect x="3" y="15" width="10" height="1" fill="#1C1917" />
        </>
      );
    case 'gift_pizza':
      return (
        <>
          {/* Crust top */}
          <rect x="2" y="3" width="12" height="3" fill="#1C1917" />
          <rect x="3" y="4" width="10" height="2" fill="#C98A4B" />
          {/* Triangle slice body */}
          <rect x="3" y="6" width="10" height="3" fill="#1C1917" />
          <rect x="4" y="9" width="8" height="3" fill="#1C1917" />
          <rect x="6" y="12" width="4" height="3" fill="#1C1917" />
          <rect x="7" y="14" width="2" height="1" fill="#FFE194" />
          <rect x="4" y="6" width="8" height="3" fill="#F4CE7C" />
          <rect x="5" y="9" width="6" height="3" fill="#F4CE7C" />
          <rect x="7" y="12" width="2" height="2" fill="#F4CE7C" />
          {/* Pepperoni dots */}
          <rect x="5" y="6" width="2" height="2" fill="#C93B4B" />
          <rect x="9" y="7" width="2" height="2" fill="#C93B4B" />
          <rect x="7" y="10" width="2" height="2" fill="#C93B4B" />
          {/* Bottom plate edge y=15 */}
          <rect x="3" y="15" width="10" height="1" fill="#1C1917" />
        </>
      );
    case 'gift_sushi':
      return (
        <>
          {/* Nori roll */}
          <rect x="2" y="4" width="12" height="10" fill="#1C1917" />
          <rect x="3" y="5" width="10" height="8" fill="#2F3B36" />
          {/* Rice top ring */}
          <rect x="3" y="4" width="10" height="4" fill="#FFFDF7" />
          {/* Salmon + avocado center */}
          <rect x="5" y="5" width="3" height="2" fill="#F27E66" />
          <rect x="8" y="5" width="3" height="2" fill="#7FB069" />
          <rect x="2" y="14" width="12" height="2" fill="#1C1917" />
        </>
      );
    case 'gift_bomb':
      return (
        <>
          {/* Spark & fuse */}
          <rect x="11" y="0" width="2" height="2" fill="#FFE082" />
          <rect x="9" y="2" width="2" height="2" fill="#A6825A" />
          {/* Cap */}
          <rect x="6" y="3" width="4" height="2" fill="#1C1917" />
          {/* Round iron body */}
          <rect x="4" y="5" width="8" height="2" fill="#1C1917" />
          <rect x="2" y="7" width="12" height="6" fill="#1C1917" />
          <rect x="4" y="13" width="8" height="3" fill="#1C1917" />
          <rect x="4" y="6" width="8" height="7" fill="#3C3734" />
          <rect x="4" y="13" width="8" height="2" fill="#2A2624" />
          {/* Highlight */}
          <rect x="5" y="7" width="2" height="2" fill="#8C857E" />
          <rect x="5" y="9" width="1" height="1" fill="#635D57" />
        </>
      );
    case 'gift_sock':
      return (
        <>
          {/* Cuff */}
          <rect x="5" y="2" width="6" height="3" fill="#1C1917" />
          <rect x="6" y="3" width="4" height="2" fill="#FFFDF7" />
          {/* Stripe ankle */}
          <rect x="5" y="5" width="6" height="6" fill="#1C1917" />
          <rect x="6" y="5" width="4" height="2" fill="#D9534F" />
          <rect x="6" y="7" width="4" height="2" fill="#FFFDF7" />
          <rect x="6" y="9" width="4" height="2" fill="#4A709C" />
          {/* Foot turning right, bottom flush y=15 */}
          <rect x="5" y="11" width="9" height="4" fill="#1C1917" />
          <rect x="6" y="11" width="7" height="3" fill="#4A709C" />
          <rect x="11" y="11" width="2" height="3" fill="#D9534F" />
          <rect x="6" y="15" width="8" height="1" fill="#1C1917" />
        </>
      );
    case 'gift_cone':
      return (
        <>
          {/* Tip */}
          <rect x="6" y="2" width="4" height="3" fill="#1C1917" />
          <rect x="7" y="3" width="2" height="2" fill="#E87A35" />
          {/* Middle bands */}
          <rect x="5" y="5" width="6" height="3" fill="#1C1917" />
          <rect x="6" y="5" width="4" height="2" fill="#FFFDF7" />
          <rect x="4" y="8" width="8" height="4" fill="#1C1917" />
          <rect x="5" y="8" width="6" height="2" fill="#E87A35" />
          <rect x="5" y="10" width="6" height="2" fill="#FFFDF7" />
          {/* Wide base flush y=15 */}
          <rect x="2" y="12" width="12" height="4" fill="#1C1917" />
          <rect x="3" y="13" width="10" height="2" fill="#C96024" />
        </>
      );
    case 'gift_shroom':
      return (
        <>
          {/* Red spotted cap */}
          <rect x="4" y="2" width="8" height="2" fill="#1C1917" />
          <rect x="2" y="4" width="12" height="5" fill="#1C1917" />
          <rect x="4" y="3" width="8" height="2" fill="#D9453A" />
          <rect x="3" y="5" width="10" height="3" fill="#D9453A" />
          <rect x="5" y="4" width="2" height="2" fill="#FFFDF7" />
          <rect x="9" y="5" width="2" height="2" fill="#FFFDF7" />
          {/* Cream stem flush y=15 */}
          <rect x="4" y="9" width="8" height="7" fill="#1C1917" />
          <rect x="5" y="9" width="6" height="6" fill="#F6E9D0" />
          <rect x="5" y="9" width="6" height="1" fill="#DCC9AA" />
        </>
      );
    case 'gift_box':
      return (
        <>
          {/* Bow */}
          <rect x="5" y="2" width="6" height="3" fill="#1C1917" />
          <rect x="6" y="3" width="1" height="1" fill="#D9534F" />
          <rect x="9" y="3" width="1" height="1" fill="#D9534F" />
          {/* Cardboard box */}
          <rect x="2" y="5" width="12" height="11" fill="#1C1917" />
          <rect x="3" y="6" width="10" height="2" fill="#D8B384" />
          <rect x="3" y="8" width="10" height="7" fill="#B58A59" />
          {/* Vertical ribbon + question mark */}
          <rect x="7" y="5" width="2" height="10" fill="#D9534F" />
          <rect x="3" y="10" width="10" height="2" fill="#D9534F" />
          <rect x="7" y="10" width="2" height="2" fill="#FFE194" />
        </>
      );
    case 'gift_cash':
      return (
        <>
          {/* Stacked green bills flush y=15 */}
          <rect x="1" y="5" width="14" height="11" fill="#1C1917" />
          <rect x="2" y="6" width="12" height="5" fill="#77B86E" />
          <rect x="2" y="11" width="12" height="2" fill="#528A4B" />
          <rect x="2" y="13" width="12" height="2" fill="#3D6B37" />
          {/* Cream band */}
          <rect x="6" y="6" width="4" height="9" fill="#F2E4C4" />
          <rect x="6" y="11" width="4" height="4" fill="#D9C8A2" />
          {/* Corner bill dots */}
          <rect x="3" y="7" width="2" height="2" fill="#9AD48E" />
          <rect x="11" y="7" width="2" height="2" fill="#9AD48E" />
        </>
      );
  }
}

/**
 * Renders a desk gift / treat sprite at exact integer pixel size (default 32×32 = 2×).
 * Automatically loads public/sprites/gifts/{giftId}.png (?v=1) once that slot is
 * enabled in src/sprites/manifest.ts; otherwise renders a distinct 16×16 pixel SVG.
 */
export function GiftSprite({
  giftId,
  size = 32,
  className = '',
}: {
  giftId: GiftId;
  size?: number;
  className?: string;
}) {
  const entry = SPRITE_MANIFEST[giftId];
  const meta = GIFT_BY_ID[giftId];
  const [failed, setFailed] = useState(false);

  if (entry && entry.enabled && !failed) {
    return (
      <img
        src={`${getSpriteUrl(entry.path)}?v=1`}
        alt={meta?.label || giftId}
        draggable={false}
        width={size}
        height={size}
        onError={() => setFailed(true)}
        className={`block shrink-0 max-w-none object-contain pixel-art select-none ${className}`}
        style={{
          width: `${size}px`,
          height: `${size}px`,
          minWidth: `${size}px`,
          maxWidth: 'none',
          imageRendering: 'pixelated',
        }}
      />
    );
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      shapeRendering="crispEdges"
      className={`block shrink-0 pixel-art select-none ${className}`}
      role="img"
      aria-label={meta?.label || giftId}
    >
      {renderGiftFallbackRects(giftId)}
    </svg>
  );
}

const CELESTIAL_TO_SPRITE_ID = {
  sun: 'sky_sun',
  moon: 'sky_moon',
} as const satisfies Record<'sun' | 'moon', SpriteId>;

/**
 * Renders a pre-colored celestial sprite (`sky_sun` or `sky_moon`) via SpriteSlot
 * at strict integer pixel scaling (`24px` at 1×, `48px` at 2×, `72px` at 3×).
 * Renders nothing with zero network requests/warnings while the slot is disabled.
 */
export function CelestialSprite({
  kind,
  scale = 2,
  className = '',
}: {
  kind: 'sun' | 'moon';
  scale?: 1 | 2 | 3;
  className?: string;
}) {
  const spriteId = CELESTIAL_TO_SPRITE_ID[kind];
  const entry = SPRITE_MANIFEST[spriteId];
  const width = entry.width * scale;
  const height = entry.height * scale;

  return (
    <SpriteSlot
      id={spriteId}
      width={width}
      height={height}
      className={`pointer-events-none select-none ${className}`}
      fallback={null}
    />
  );
}

