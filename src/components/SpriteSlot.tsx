import { useEffect, useState, type ReactNode } from 'react';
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
  fallback: ReactNode;
}

/**
 * Reusable fail-safe custom PNG swap slot.
 * - When manifest[id].enabled is false, renders `fallback` with zero network requests.
 * - When enabled is true, renders the authored PNG crisply with image-rendering: pixelated
 *   and zero CSS color filters.
 * - Automatically falls back to `fallback` (with one clean warning) if loading fails.
 */
export function SpriteSlot({
  id,
  width,
  height,
  frame: externalFrame,
  className = '',
  alt = '',
  fallback,
}: SpriteSlotProps) {
  const entry: SpriteEntry = SPRITE_MANIFEST[id];
  const [failed, setFailed] = useState(false);
  const [internalFrame, setInternalFrame] = useState(0);

  const shouldAnimate = entry.enabled && !failed && entry.frames === 2 && externalFrame === undefined;

  useEffect(() => {
    if (!shouldAnimate) return;
    const ms = Math.max(200, Math.round(1000 / Math.max(0.4, entry.fps ?? 1.5)));
    const timer = window.setInterval(() => {
      setInternalFrame((f) => (f === 0 ? 1 : 0));
    }, ms);
    return () => window.clearInterval(timer);
  }, [shouldAnimate, entry.fps]);

  if (!entry.enabled || failed) {
    return <>{fallback}</>;
  }

  const renderW = width ?? entry.width;
  const renderH = height ?? entry.height;
  const activeFrame = (externalFrame ?? internalFrame) % entry.frames;
  const src = getSpriteUrl(entry.path);

  const handleError = () => {
    if (!warnedSprites.has(id)) {
      warnedSprites.add(id);
      console.warn(`[SpriteSlot] Missing or unreadable custom sprite "${id}" at ${src}. Falling back to procedural art.`);
    }
    setFailed(true);
  };

  if (entry.frames === 2) {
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
          draggable={false}
          onError={handleError}
          className="block max-w-none pixel-art select-none"
          style={{
            width: `${renderW * 2}px`,
            height: `${renderH}px`,
            imageRendering: 'pixelated',
            transform: `translateX(${activeFrame === 1 ? -renderW : 0}px)`,
          }}
        />
      </span>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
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
