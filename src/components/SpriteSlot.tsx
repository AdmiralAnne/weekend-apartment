import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { getSpriteUrl, SPRITE_MANIFEST, type SpriteEntry, type SpriteId } from '../sprites/manifest';

const warnedSprites = new Set<string>();

interface SpriteSlotProps {
  id: SpriteId;
  /** Rendered width in CSS pixels (defaults to manifest single-frame width) */
  width?: number;
  /** Rendered height in CSS pixels (defaults to manifest single-frame height) */
  height?: number;
  /** Optional shared frame index (0 or 1) for 2-frame horizontal strip PNGs */
  frame?: number;
  className?: string;
  alt?: string;
  /** Optional native image loading priority hint */
  loading?: 'eager' | 'lazy';
  /** Optional native image decoding mode */
  decoding?: 'sync' | 'async' | 'auto';
  /** Optional fallback rendered ONLY for disabled slots (or when explicitly provided) */
  fallback?: ReactNode;
}

/**
 * Reusable custom PNG sprite slot.
 * - When manifest[id].enabled is false, renders `fallback` (if any) with zero network requests.
 * - When enabled is true, renders the authored PNG crisply with image-rendering: pixelated
 *   and zero CSS color filters.
 * - On error for enabled sprites with no fallback, keeps a fixed-size transparent box so
 *   layout never shifts and legacy SVGs never flash.
 */
export function SpriteSlot({
  id,
  width,
  height,
  frame: externalFrame,
  className = '',
  alt = '',
  loading,
  decoding,
  fallback = null,
}: SpriteSlotProps) {
  const entry: SpriteEntry = SPRITE_MANIFEST[id];
  const [failed, setFailed] = useState(false);
  const [internalFrame, setInternalFrame] = useState(0);

  const renderW = width ?? entry.width;
  const renderH = height ?? entry.height;
  const shouldAnimate = entry.enabled && !failed && entry.frames > 1 && externalFrame === undefined;

  useEffect(() => {
    if (!shouldAnimate) return;
    const ms = Math.max(200, Math.round(1000 / Math.max(0.4, entry.fps ?? 1.5)));
    const timer = window.setInterval(() => {
      setInternalFrame((f) => (f + 1) % entry.frames);
    }, ms);
    return () => window.clearInterval(timer);
  }, [shouldAnimate, entry.fps, entry.frames]);

  if (!entry.enabled) {
    return <>{fallback}</>;
  }

  if (failed) {
    if (fallback != null) {
      return <>{fallback}</>;
    }
    return (
      <span
        className={`inline-block shrink-0 ${className}`}
        style={{
          width: `${renderW}px`,
          height: `${renderH}px`,
        }}
        aria-hidden="true"
      />
    );
  }

  const activeFrame = (externalFrame ?? internalFrame) % entry.frames;
  const src = getSpriteUrl(entry.path);

  const handleError = () => {
    if (!warnedSprites.has(id)) {
      warnedSprites.add(id);
      console.warn(
        `[SpriteSlot] Missing or unreadable custom sprite "${id}" at ${src}.${
          fallback != null ? ' Falling back to procedural art.' : ''
        }`
      );
    }
    setFailed(true);
  };

  if (entry.frames > 1) {
    return (
      <span
        className={`relative inline-block overflow-hidden shrink-0 ${className}`}
        style={{
          width: `${renderW}px`,
          height: `${renderH}px`,
        }}
        role={alt ? 'img' : undefined}
        aria-label={alt || undefined}
        aria-hidden={alt ? undefined : true}
      >
        <img
          src={src}
          alt=""
          loading={loading}
          decoding={decoding}
          draggable={false}
          onError={handleError}
          className="block max-w-none pixel-art select-none"
          style={{
            width: `${renderW * entry.frames}px`,
            height: `${renderH}px`,
            imageRendering: 'pixelated',
            transform: `translateX(${-activeFrame * renderW}px)`,
          }}
        />
      </span>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading={loading}
      decoding={decoding}
      aria-hidden={alt ? undefined : true}
      draggable={false}
      onError={handleError}
      width={renderW}
      height={renderH}
      className={`block shrink-0 pixel-art select-none ${className}`}
      style={{
        width: `${renderW}px`,
        height: `${renderH}px`,
        imageRendering: 'pixelated',
      }}
    />
  );
}

/**
 * Renders 3 side-by-side 2× native (128×24px for 64×12) string-lights strip tiles
 * overlapped by 2px on Tiles 2 and 3 (128 + 126 + 126 = 380px total, uniform 2px posts)
 * inside an overflow-hidden row, animating both strip frames in sync.
 */
export function StringLightsStrip({
  fallback = null,
  tiles = 3,
  tileWidth = 128,
  tileHeight = 24,
  overlapPx = 2,
  loading,
  decoding,
  className = 'items-end',
}: {
  fallback?: ReactNode;
  tiles?: number;
  tileWidth?: number;
  tileHeight?: number;
  overlapPx?: number;
  loading?: 'eager' | 'lazy';
  decoding?: 'sync' | 'async' | 'auto';
  className?: string;
}) {
  const entry: SpriteEntry = SPRITE_MANIFEST.string_lights;
  const [failed, setFailed] = useState(false);
  const [frame, setFrame] = useState(0);

  const shouldAnimate = entry.enabled && !failed && entry.frames === 2;

  useEffect(() => {
    if (!shouldAnimate) return;
    const ms = Math.max(200, Math.round(1000 / Math.max(0.4, entry.fps ?? 1.2)));
    const timer = window.setInterval(() => {
      setFrame((f) => (f === 0 ? 1 : 0));
    }, ms);
    return () => window.clearInterval(timer);
  }, [shouldAnimate, entry.fps]);

  if (!entry.enabled || failed) {
    return fallback != null ? <>{fallback}</> : null;
  }

  const src = getSpriteUrl(entry.path);
  const handleError = () => {
    if (!warnedSprites.has('string_lights')) {
      warnedSprites.add('string_lights');
      console.warn(
        `[SpriteSlot] Missing or unreadable custom sprite "string_lights" at ${src}.${
          fallback != null ? ' Falling back to procedural art.' : ''
        }`
      );
    }
    setFailed(true);
  };

  return (
    <div
      className={`absolute left-0 right-0 top-0 bottom-0 overflow-hidden flex flex-nowrap pointer-events-none ${className}`}
      aria-hidden="true"
    >
      {Array.from({ length: tiles }).map((_, idx) => (
        <span
          key={idx}
          className="relative inline-block overflow-hidden shrink-0"
          style={{
            width: `${tileWidth}px`,
            height: `${tileHeight}px`,
            marginLeft: idx > 0 && overlapPx > 0 ? `${-overlapPx}px` : undefined,
          }}
        >
          <img
            src={src}
            alt=""
            loading={loading}
            decoding={decoding}
            draggable={false}
            onError={handleError}
            className="block max-w-none pixel-art select-none"
            style={{
              width: `${tileWidth * 2}px`,
              height: `${tileHeight}px`,
              imageRendering: 'pixelated',
              transform: `translateX(${frame === 1 ? -tileWidth : 0}px)`,
            }}
          />
        </span>
      ))}
    </div>
  );
}

/**
 * Fail-safe integer-scaled repeating tile overlay (`x`, `y`, or `both`).
 * Uses explicit clipped <img> tiles for `x`/`y` strips and background-repeat + hidden
 * probe <img> for `both` (wall texture).
 */
export function TiledSpriteOverlay({
  id,
  tileWidth,
  tileHeight,
  axis,
  count = 1,
  className = '',
  flipX = false,
  loading,
  decoding,
  fallback = null,
}: {
  id: SpriteId;
  tileWidth: number;
  tileHeight: number;
  axis: 'x' | 'y' | 'both';
  count?: number;
  className?: string;
  flipX?: boolean;
  loading?: 'eager' | 'lazy';
  decoding?: 'sync' | 'async' | 'auto';
  fallback?: ReactNode;
}) {
  const entry: SpriteEntry = SPRITE_MANIFEST[id];
  const [failed, setFailed] = useState(false);

  if (!entry.enabled || failed) {
    return fallback != null ? <>{fallback}</> : null;
  }

  const src = getSpriteUrl(entry.path);
  const handleError = () => {
    if (!warnedSprites.has(id)) {
      warnedSprites.add(id);
      console.warn(
        `[SpriteSlot] Missing or unreadable custom sprite "${id}" at ${src}.${
          fallback != null ? ' Falling back to procedural art.' : ''
        }`
      );
    }
    setFailed(true);
  };

  if (axis === 'both') {
    return (
      <div
        className={`pointer-events-none ${className}`}
        style={{
          backgroundImage: `url("${src}")`,
          backgroundRepeat: 'repeat',
          backgroundSize: `${tileWidth}px ${tileHeight}px`,
          imageRendering: 'pixelated',
        }}
        aria-hidden="true"
      >
        <img src={src} alt="" className="hidden" onError={handleError} />
      </div>
    );
  }

  return (
    <div
      className={`pointer-events-none overflow-hidden flex ${
        axis === 'x' ? 'flex-row flex-nowrap' : 'flex-col flex-nowrap'
      } ${flipX ? 'scale-x-[-1]' : ''} ${className}`}
      aria-hidden="true"
    >
      {Array.from({ length: count }).map((_, idx) => (
        <img
          key={idx}
          src={src}
          alt=""
          loading={loading}
          decoding={decoding}
          draggable={false}
          onError={handleError}
          width={tileWidth}
          height={tileHeight}
          className="block shrink-0 pixel-art select-none"
          style={{
            width: `${tileWidth}px`,
            height: `${tileHeight}px`,
            imageRendering: 'pixelated',
          }}
        />
      ))}
    </div>
  );
}

/**
 * CSS steps()-animated horizontal sprite-sheet loader for the startup screen.
 * Scales integer 3× (48×48px viewport for 16×16 frames) and pauses on Frame 0 under
 * prefers-reduced-motion. When no fallback is passed, keeps a fixed-size transparent
 * box on error so the layout never shifts.
 */
export function LoadingSprite({
  scale = 3,
  durationSec,
  reducedMotionFrame = 'first',
  fallback = null,
}: {
  scale?: number;
  durationSec?: number;
  reducedMotionFrame?: 'first' | 'last';
  fallback?: ReactNode;
}) {
  const entry: SpriteEntry = SPRITE_MANIFEST.loading_icon;
  const [failed, setFailed] = useState(false);

  const frameW = entry.width * scale;
  const frameH = entry.height * scale;

  if (!entry.enabled) {
    return fallback != null ? <>{fallback}</> : null;
  }

  if (failed) {
    if (fallback != null) {
      return <>{fallback}</>;
    }
    return (
      <div
        className="shrink-0"
        style={{ width: `${frameW}px`, height: `${frameH}px` }}
        aria-hidden="true"
      />
    );
  }

  const src = getSpriteUrl(entry.path);
  const stripW = entry.width * entry.frames * scale;
  const loopSec =
    durationSec ??
    (entry.fps && entry.fps > 0 ? Number((entry.frames / entry.fps).toFixed(3)) : 0.8);
  const reducedX =
    reducedMotionFrame === 'last' && entry.frames > 1
      ? -(entry.width * (entry.frames - 1) * scale)
      : 0;

  const handleError = () => {
    if (!warnedSprites.has('loading_icon')) {
      warnedSprites.add('loading_icon');
      console.warn(
        `[SpriteSlot] Missing or unreadable custom sprite "loading_icon" at ${src}.${
          fallback != null ? ' Falling back to procedural loader.' : ''
        }`
      );
    }
    setFailed(true);
  };

  const animStyle = {
    width: `${frameW}px`,
    height: `${frameH}px`,
    backgroundImage: `url("${src}")`,
    backgroundRepeat: 'no-repeat',
    backgroundPosition: '0px 0px',
    backgroundSize: `${stripW}px ${frameH}px`,
    imageRendering: 'pixelated' as const,
    '--loading-strip-end': `-${stripW}px`,
    '--loading-strip-dur': `${loopSec}s`,
    '--loading-strip-frames': `${entry.frames}`,
    '--loading-strip-reduced-x': `${reducedX}px`,
  } as CSSProperties;

  return (
    <div className="pixel-art animate-loading-sprite shrink-0" style={animStyle} aria-hidden="true">
      <img src={src} alt="" className="hidden" onError={handleError} />
    </div>
  );
}
