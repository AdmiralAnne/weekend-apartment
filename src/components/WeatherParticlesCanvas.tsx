import { useEffect, useRef } from 'react';
import { getSnowTintConfig, type TimeOfDay } from '../lib/atmosphere';
import { getSpriteUrl, SPRITE_MANIFEST, type SpriteId } from '../sprites/manifest';

/** One-line seasonal toggle for Christmas fireworks in SNOW mode. */
export const CHRISTMAS_FIREWORKS_ENABLED = true;

export type WeatherParticleMode = 'SNOW' | 'RAIN' | 'STORM';

type FireworkVariantId = 'gold' | 'coral' | 'rose' | 'mint';

interface FireworkVariantSpec {
  id: FireworkVariantId;
  spriteId: SpriteId;
  core: string;
  mid: string;
  deep: string;
}

const FIREWORK_VARIANTS: FireworkVariantSpec[] = [
  { id: 'gold', spriteId: 'firework_gold', core: '#FFFDF0', mid: '#FFD166', deep: '#E08E26' },
  { id: 'coral', spriteId: 'firework_coral', core: '#FFF5F0', mid: '#FF6B6B', deep: '#C93B4B' },
  { id: 'rose', spriteId: 'firework_rose', core: '#FFF5FA', mid: '#F472B6', deep: '#9D3670' },
  { id: 'mint', spriteId: 'firework_mint', core: '#F4FFF8', mid: '#6EE7B7', deep: '#227A5A' },
];

const BURST_FRAME_TIMINGS_MS = [80, 90, 90, 110, 140, 160, 180];
const BURST_TOTAL_SEC = BURST_FRAME_TIMINGS_MS.reduce((sum, ms) => sum + ms, 0) / 1000;
const MAX_ACTIVE_FIREWORKS = 3;

interface LoadedFireworkAsset {
  spec: FireworkVariantSpec;
  img: HTMLImageElement;
  frameW: number;
  frameH: number;
  frames: number;
  frameCumSec: number[];
  totalSec: number;
}

interface FizzSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  maxAge: number;
  color: string;
}

interface ActiveRocket {
  variant: FireworkVariantId;
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  age: number;
  duration: number;
  scale: 1 | 2 | 3;
  alpha: number;
  fizzCooldown: number;
  fizz: FizzSpark[];
}

interface ActiveBurst {
  variant: FireworkVariantId;
  x: number;
  y: number;
  age: number;
  scale: 1 | 2 | 3;
  alpha: number;
}

interface SnowParticle {
  x: number;
  y: number;
  vy: number;
  swayAmp: number;
  swayFreq: number;
  swayPhase: number;
  frame: 0 | 1 | 2 | 3;
  scale: 1 | 2;
  alpha: number;
}

interface RainParticle {
  x: number;
  y: number;
  vy: number;
  frame: 0 | 1 | 2;
  scale: 1 | 2;
  alpha: number;
}

interface SplashParticle {
  x: number;
  yOffset: number;
  age: number;
  frameDur: number;
  scale: 1 | 2;
  alpha: number;
}

interface WeatherParticlesCanvasProps {
  mode: WeatherParticleMode;
  timeOfDay?: TimeOfDay;
  compact?: boolean;
  insideWindow?: boolean;
  onLoadError?: (mode: WeatherParticleMode) => void;
}

function rand(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function randInt(min: number, max: number): number {
  return Math.floor(rand(min, max + 1));
}

function buildFrameCumSec(frameCount: number): { cum: number[]; total: number } {
  if (frameCount === BURST_FRAME_TIMINGS_MS.length) {
    let acc = 0;
    const cum = BURST_FRAME_TIMINGS_MS.map((ms) => {
      acc += ms / 1000;
      return acc;
    });
    return { cum, total: acc };
  }
  const perFrame = BURST_TOTAL_SEC / Math.max(1, frameCount);
  const cum = Array.from({ length: frameCount }, (_, i) => (i + 1) * perFrame);
  return { cum, total: BURST_TOTAL_SEC };
}

function createSnowParticle(width: number, height: number, compact: boolean, randomY: boolean): SnowParticle {
  const r = Math.random();
  let frame: 0 | 1 | 2 | 3;
  let scale: 1 | 2;
  let alpha: number;
  let vy: number;
  let swayAmp: number;

  if (r < 0.34) {
    // Background tiny spec (Frame 0, 1×)
    frame = 0;
    scale = 1;
    alpha = rand(0.48, 0.6);
    vy = compact ? rand(10, 16) : rand(13, 21);
    swayAmp = compact ? rand(4, 9) : rand(6, 13);
  } else if (r < 0.62) {
    // Background soft flake (Frame 1, 1×)
    frame = 1;
    scale = 1;
    alpha = rand(0.52, 0.65);
    vy = compact ? rand(12, 20) : rand(16, 26);
    swayAmp = compact ? rand(5, 11) : rand(8, 16);
  } else if (r < 0.82) {
    // Light sprinkling of Frame 2 — strictly 1× scale only
    frame = 2;
    scale = 1;
    alpha = rand(0.8, 0.94);
    vy = compact ? rand(15, 23) : rand(20, 30);
    swayAmp = compact ? rand(6, 13) : rand(10, 20);
  } else {
    // Occasional crystal flake (Frame 3, 1× or 2× max = 16×16px)
    frame = 3;
    scale = Math.random() < 0.45 ? 2 : 1;
    alpha = rand(0.85, 1);
    vy = compact
      ? scale === 2 ? rand(18, 26) : rand(15, 22)
      : scale === 2 ? rand(24, 34) : rand(19, 28);
    swayAmp = compact ? rand(7, 14) : rand(12, 22);
  }

  return {
    x: rand(-8, width + 8),
    y: randomY ? rand(-16, height) : rand(-18, -8),
    vy,
    swayAmp,
    swayFreq: rand(0.55, 1.35),
    swayPhase: rand(0, Math.PI * 2),
    frame,
    scale,
    alpha,
  };
}

function createRainParticle(
  width: number,
  height: number,
  isStorm: boolean,
  compact: boolean,
  randomY: boolean
): RainParticle {
  const r = Math.random();
  let frame: 0 | 1 | 2;
  let scale: 1 | 2;
  let alpha: number;
  let vy: number;

  if (r < 0.4) {
    frame = 0;
    scale = 1;
    alpha = 0.35;
    vy = isStorm
      ? compact ? rand(220, 290) : rand(290, 360)
      : compact ? rand(135, 185) : rand(180, 230);
  } else if (r < 0.75) {
    frame = 1;
    scale = Math.random() < (isStorm ? 0.38 : 0.28) ? 2 : 1;
    alpha = 0.55;
    vy = isStorm
      ? compact ? rand(290, 370) : rand(380, 470)
      : compact ? rand(185, 245) : rand(250, 320);
  } else {
    frame = 2;
    scale = Math.random() < (isStorm ? 0.48 : 0.32) ? 2 : 1;
    alpha = 0.75;
    vy = isStorm
      ? compact ? rand(360, 450) : rand(480, 580)
      : compact ? rand(245, 315) : rand(340, 420);
  }

  // Spawn slightly past the right edge so down-left drift fills the frame evenly
  const horizontalMargin = Math.max(48, Math.round(height * (isStorm ? 0.6 : 0.5)));

  return {
    x: randomY ? rand(-16, width + horizontalMargin) : rand(0, width + horizontalMargin),
    y: randomY ? rand(-16, height) : rand(-20, -8),
    vy,
    frame,
    scale,
    alpha,
  };
}

function createSplashParticle(width: number, isStorm: boolean, compact: boolean): SplashParticle {
  return {
    x: rand(4, Math.max(12, width - 16)),
    yOffset: Math.round(rand(0, compact ? 1 : 2)),
    age: 0,
    frameDur: isStorm ? rand(0.065, 0.085) : rand(0.075, 0.1),
    scale: Math.random() < (isStorm ? 0.42 : 0.28) && !compact ? 2 : 1,
    alpha: isStorm ? rand(0.5, 0.65) : rand(0.45, 0.6),
  };
}

function buildTintedSnowSheet(img: HTMLImageElement, tintColor: string): HTMLCanvasElement | HTMLImageElement {
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  if (w <= 0 || h <= 0 || typeof document === 'undefined') return img;
  const off = document.createElement('canvas');
  off.width = w;
  off.height = h;
  const octx = off.getContext('2d');
  if (!octx) return img;
  octx.imageSmoothingEnabled = false;
  octx.drawImage(img, 0, 0);
  octx.globalCompositeOperation = 'source-atop';
  octx.fillStyle = tintColor;
  octx.fillRect(0, 0, w, h);
  octx.globalCompositeOperation = 'source-over';
  return off;
}

export function WeatherParticlesCanvas({
  mode,
  timeOfDay = 'morning',
  compact = false,
  insideWindow = false,
  onLoadError,
}: WeatherParticlesCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const onLoadErrorRef = useRef(onLoadError);
  onLoadErrorRef.current = onLoadError;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const isSnow = mode === 'SNOW';
    const isStorm = mode === 'STORM';
    const isWindowMode = insideWindow || compact;
    const fireworksActive = isSnow && CHRISTMAS_FIREWORKS_ENABLED;
    const primaryMeta = isSnow ? SPRITE_MANIFEST.snow_particles : SPRITE_MANIFEST.rain_particles;
    const splashMeta = SPRITE_MANIFEST.rain_splash;

    if (!primaryMeta.enabled) {
      onLoadErrorRef.current?.(mode);
      return;
    }

    let cancelled = false;
    let rafId = 0;
    let lastTime = 0;
    let elapsed = 0;
    let width = 0;
    let height = 0;
    let splashSpawnCooldown = rand(0.08, 0.24);

    let primaryImg: HTMLImageElement | null = null;
    let snowDrawSource: HTMLImageElement | HTMLCanvasElement | null = null;
    let splashImg: HTMLImageElement | null = null;
    const snowTint = isSnow ? getSnowTintConfig(timeOfDay).particleTint : null;

    // Lazy-loaded seasonal firework assets (only populated when mode === 'SNOW' && CHRISTMAS_FIREWORKS_ENABLED)
    const fireworkAssets = new Map<FireworkVariantId, LoadedFireworkAsset>();
    let rockets: ActiveRocket[] = [];
    let bursts: ActiveBurst[] = [];
    let volleyRemaining = 0;
    let volleyCooldown = rand(1.2, 2.5);
    let lastVariant: FireworkVariantId | null = null;
    let nextIsDoublePop = false;

    let snowParticles: SnowParticle[] = [];
    let rainParticles: RainParticle[] = [];
    let splashes: SplashParticle[] = [];

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    let reducedMotion = motionQuery.matches;

    const resetFireworks = () => {
      rockets = [];
      bursts = [];
      volleyRemaining = 0;
      volleyCooldown = rand(1.2, 2.5);
      lastVariant = null;
      nextIsDoublePop = false;
    };

    const getCounts = () => {
      if (reducedMotion) {
        if (isSnow) return compact ? 8 : 16;
        if (isStorm) return compact ? 14 : 30;
        return compact ? 10 : 22;
      }
      if (isSnow) return compact ? 22 : 42;
      if (isStorm) return compact ? 42 : 94;
      return compact ? 26 : 58;
    };

    const getMaxSplashes = () => {
      if (reducedMotion || isSnow) return 0;
      if (isStorm) return compact ? 6 : 10;
      return compact ? 4 : 7;
    };

    const seedParticles = () => {
      const count = getCounts();
      if (width <= 0 || height <= 0) return;

      if (isSnow) {
        snowParticles = Array.from({ length: count }, () =>
          createSnowParticle(width, height, compact, true)
        );
        rainParticles = [];
        splashes = [];
      } else {
        rainParticles = Array.from({ length: count }, () =>
          createRainParticle(width, height, isStorm, compact, true)
        );
        snowParticles = [];
        splashes = [];
      }
    };

    const pickFireworkVariant = (allowRepeat: boolean): LoadedFireworkAsset | null => {
      const loaded = [...fireworkAssets.values()];
      if (loaded.length === 0) return null;
      const pool =
        !allowRepeat && loaded.length > 1 && lastVariant
          ? loaded.filter((a) => a.spec.id !== lastVariant)
          : loaded;
      return pool[Math.floor(Math.random() * pool.length)];
    };

    const spawnRocket = (isDoublePop: boolean) => {
      if (!fireworksActive || reducedMotion || width <= 0 || height <= 0) return;
      if (rockets.length + bursts.length >= MAX_ACTIVE_FIREWORKS) return;

      const asset = pickFireworkVariant(isDoublePop);
      if (!asset) return;

      const isMint = asset.spec.id === 'mint';
      let scale: 1 | 2 | 3;
      let targetX: number;
      let targetY: number;
      let startY: number;
      let drift: number;

      if (isWindowMode) {
        // Window mode: 25% 1× (32×32) / 75% 2× (64×64)
        const allow2x = width >= 150 && height >= 110;
        scale = allow2x && Math.random() >= 0.25 ? 2 : 1;
        let halfBurst = Math.ceil((asset.frameW * scale) / 2);
        let minX = Math.max(halfBurst + 2, Math.round(width * 0.2));
        let maxX = Math.min(width - halfBurst - 2, Math.round(width * 0.8));
        if (scale === 2 && maxX <= minX) {
          scale = 1;
          halfBurst = Math.ceil((asset.frameW * scale) / 2);
          minX = Math.max(halfBurst + 2, Math.round(width * 0.2));
          maxX = Math.max(minX, Math.min(width - halfBurst - 2, Math.round(width * 0.8)));
        }
        const safeMinX = minX;
        const safeMaxX = Math.max(safeMinX, maxX);

        const baseMinY = Math.max(
          scale === 2 ? Math.min(Math.round(height * 0.26), halfBurst + 4) : 0,
          Math.round(height * 0.22)
        );
        const baseMaxY = Math.max(baseMinY + 6, Math.round(height * 0.46));
        const maxY = isMint ? Math.round(baseMinY + (baseMaxY - baseMinY) * 0.45) : baseMaxY;

        targetX = Math.round(rand(safeMinX, safeMaxX));
        targetY = Math.round(rand(baseMinY, Math.max(baseMinY, maxY)));

        // Nudge slightly below top-left SNOW badge (left-6 top-2)
        if (targetX < width * 0.36 && targetY < height * 0.28) {
          targetY = Math.min(baseMaxY, Math.max(targetY, Math.round(height * 0.32)));
        }

        // Launch strictly above the distant skyline edge (~62–68% window height)
        startY = Math.round(rand(height * 0.62, height * 0.68));
        drift = (Math.random() < 0.5 ? -1 : 1) * rand(6, 12);
      } else {
        // Full mode: 15% 1× (32×32) / 50% 2× (64×64) / 35% 3× (96×96)
        const sr = Math.random();
        scale = sr < 0.15 ? 1 : sr < 0.65 ? 2 : 3;
        if (scale === 3 && (width < 260 || height < 340)) {
          scale = 2;
        }
        let padX = Math.ceil((asset.frameW * scale) / 2) + 4;
        if (scale === 3 && width - padX <= padX) {
          scale = 2;
          padX = Math.ceil((asset.frameW * scale) / 2) + 4;
        }
        const safeMinX = Math.min(width / 2, padX);
        const safeMaxX = Math.max(safeMinX, width - padX);

        // Nudge 3× bursts down slightly so a 96×96 bloom stays mostly clear of the ~58px top header
        const baseMinY =
          scale === 3
            ? Math.max(106, Math.round(height * 0.16))
            : Math.max(82, Math.round(height * 0.14));
        const baseMaxY = Math.max(baseMinY + 20, Math.round(height * 0.36));
        const maxY = isMint ? Math.round(baseMinY + (baseMaxY - baseMinY) * 0.45) : baseMaxY;

        targetX = Math.round(rand(safeMinX, safeMaxX));
        targetY = Math.round(rand(baseMinY, Math.max(baseMinY, maxY)));

        const riseDist = rand(height * 0.28, height * 0.48);
        startY = Math.round(Math.min(height - 8, targetY + riseDist));
        drift = (Math.random() < 0.5 ? -1 : 1) * rand(10, 20);
      }

      const startX = Math.round(Math.max(4, Math.min(width - 4, targetX - drift)));
      const alpha = scale === 3 ? 1 : scale === 2 ? 0.95 : rand(0.78, 0.85);

      rockets.push({
        variant: asset.spec.id,
        startX,
        startY,
        targetX,
        targetY,
        age: 0,
        duration: rand(0.45, 0.7),
        scale,
        alpha,
        fizzCooldown: rand(0.06, 0.12),
        fizz: [],
      });
      lastVariant = asset.spec.id;
    };

    const syncSize = () => {
      const rect = canvas.getBoundingClientRect();
      const nextW = Math.max(0, Math.round(rect.width));
      const nextH = Math.max(0, Math.round(rect.height));
      if (nextW === 0 || nextH === 0) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const changed = nextW !== width || nextH !== height;
      width = nextW;
      height = nextH;

      canvas.width = Math.max(1, Math.round(width * dpr));
      canvas.height = Math.max(1, Math.round(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      // Always re-apply after every canvas resize
      ctx.imageSmoothingEnabled = false;

      if (changed || (snowParticles.length === 0 && rainParticles.length === 0)) {
        seedParticles();
      }
      if (reducedMotion && primaryImg) {
        drawFrame();
      }
    };

    const drawFireworks = () => {
      if (!fireworksActive || reducedMotion) return;

      // Phase 1: Procedural rising rockets (behind bursts & snow)
      for (let i = 0; i < rockets.length; i++) {
        const r = rockets[i];
        const asset = fireworkAssets.get(r.variant);
        if (!asset) continue;
        const { core, mid, deep } = asset.spec;
        const headSize = r.scale;
        const headOff = Math.floor(headSize / 2);
        const t = Math.min(1, r.age / r.duration);

        // Trailing dots (mid -> deep -> fade), thicker/taller for 2× and 3× rockets
        const trailCount = r.scale === 3 ? 6 : 5;
        const trailStep = r.scale === 3 ? 0.048 : 0.045;
        for (let k = trailCount; k >= 1; k--) {
          const tt = Math.max(0, t - k * trailStep);
          if (tt <= 0) continue;
          const easedT = 1 - Math.pow(1 - tt, 2);
          const tx = Math.round(r.startX + (r.targetX - r.startX) * easedT);
          const ty = Math.round(r.startY + (r.targetY - r.startY) * easedT);
          const fade = 1 - k / (trailCount + 1);
          ctx.globalAlpha = r.alpha * fade * 0.88;
          ctx.fillStyle = k <= 2 ? mid : deep;
          const dotW = r.scale >= 2 && k <= (r.scale === 3 ? 4 : 2) ? 2 : 1;
          const dotH = r.scale === 3 && k <= 2 ? 3 : dotW;
          ctx.fillRect(tx - Math.floor(dotW / 2), ty - Math.floor(dotH / 2), dotW, dotH);
        }

        // Occasional falling fizz spark (1×1, or 1×2 on 3× rockets)
        for (let f = 0; f < r.fizz.length; f++) {
          const sp = r.fizz[f];
          const life = 1 - sp.age / sp.maxAge;
          ctx.globalAlpha = Math.max(0, life * r.alpha * 0.72);
          ctx.fillStyle = sp.color;
          ctx.fillRect(Math.round(sp.x), Math.round(sp.y), 1, r.scale === 3 ? 2 : 1);
        }

        // Head dot (core color)
        const eased = 1 - Math.pow(1 - t, 2);
        const hx = Math.round(r.startX + (r.targetX - r.startX) * eased);
        const hy = Math.round(r.startY + (r.targetY - r.startY) * eased);
        ctx.globalAlpha = r.alpha;
        ctx.fillStyle = core;
        ctx.fillRect(hx - headOff, hy - headOff, headSize, headSize);
      }

      // Phase 2: Sprite bursts
      for (let i = 0; i < bursts.length; i++) {
        const b = bursts[i];
        const asset = fireworkAssets.get(b.variant);
        if (!asset) continue;

        let frameIdx = asset.frames - 1;
        for (let f = 0; f < asset.frameCumSec.length; f++) {
          if (b.age < asset.frameCumSec[f]) {
            frameIdx = f;
            break;
          }
        }

        const dw = asset.frameW * b.scale;
        const dh = asset.frameH * b.scale;
        const drawX = Math.round(b.x - dw / 2);
        const drawY = Math.round(b.y - dh / 2);
        ctx.globalAlpha = b.alpha;
        ctx.drawImage(
          asset.img,
          frameIdx * asset.frameW,
          0,
          asset.frameW,
          asset.frameH,
          drawX,
          drawY,
          dw,
          dh
        );
      }

      // Reset alpha so snow particles remain completely unaffected
      ctx.globalAlpha = 1;
    };

    const drawFrame = () => {
      if (width <= 0 || height <= 0) return;
      ctx.clearRect(0, 0, width, height);

      // Draw seasonal fireworks behind falling snow
      if (isSnow) {
        drawFireworks();
      }

      if (!primaryImg) return;

      const fw = primaryMeta.width;
      const fh = primaryMeta.height;

      if (isSnow) {
        const flakeSheet = snowDrawSource ?? primaryImg;
        for (let i = 0; i < snowParticles.length; i++) {
          const p = snowParticles[i];
          const drawX = Math.round(
            p.x + (reducedMotion ? 0 : Math.sin(elapsed * p.swayFreq + p.swayPhase) * p.swayAmp)
          );
          const drawY = Math.round(p.y);
          const dw = fw * p.scale;
          const dh = fh * p.scale;
          ctx.globalAlpha = p.alpha;
          ctx.drawImage(flakeSheet, p.frame * fw, 0, fw, fh, drawX, drawY, dw, dh);
        }
      } else {
        for (let i = 0; i < rainParticles.length; i++) {
          const p = rainParticles[i];
          const drawX = Math.round(p.x);
          const drawY = Math.round(p.y);
          const dw = fw * p.scale;
          const dh = fh * p.scale;
          ctx.globalAlpha = p.alpha;
          ctx.drawImage(primaryImg, p.frame * fw, 0, fw, fh, drawX, drawY, dw, dh);
        }

        if (splashImg && splashes.length > 0) {
          const sfw = splashMeta.width;
          const sfh = splashMeta.height;
          for (let i = 0; i < splashes.length; i++) {
            const s = splashes[i];
            const frame = Math.min(splashMeta.frames - 1, Math.floor(s.age / s.frameDur));
            const dw = sfw * s.scale;
            const dh = sfh * s.scale;
            const drawX = Math.round(s.x);
            const drawY = Math.round(height - dh - s.yOffset);
            ctx.globalAlpha = s.alpha;
            ctx.drawImage(splashImg, frame * sfw, 0, sfw, sfh, drawX, drawY, dw, dh);
          }
        }
      }

      ctx.globalAlpha = 1;
    };

    const stepFireworks = (dt: number) => {
      if (!fireworksActive || reducedMotion) return;

      // Update active rockets & promote finished rockets to bursts
      for (let i = rockets.length - 1; i >= 0; i--) {
        const r = rockets[i];
        r.age += dt;

        // Lightweight falling 1×1 fizz spark
        const t = Math.min(1, r.age / r.duration);
        r.fizzCooldown -= dt;
        if (r.fizzCooldown <= 0 && t < 0.9 && r.fizz.length < 3) {
          const eased = 1 - Math.pow(1 - t, 2);
          const hx = r.startX + (r.targetX - r.startX) * eased;
          const hy = r.startY + (r.targetY - r.startY) * eased;
          const asset = fireworkAssets.get(r.variant);
          if (asset) {
            r.fizz.push({
              x: hx + rand(-1.5, 1.5),
              y: hy + 2,
              vx: rand(-8, 8),
              vy: rand(16, 32),
              age: 0,
              maxAge: rand(0.18, 0.3),
              color: Math.random() < 0.5 ? asset.spec.mid : asset.spec.deep,
            });
          }
          r.fizzCooldown = rand(0.08, 0.16);
        }
        for (let f = r.fizz.length - 1; f >= 0; f--) {
          const sp = r.fizz[f];
          sp.age += dt;
          sp.x += sp.vx * dt;
          sp.y += sp.vy * dt;
          if (sp.age >= sp.maxAge) r.fizz.splice(f, 1);
        }

        if (r.age >= r.duration) {
          rockets.splice(i, 1);
          bursts.push({
            variant: r.variant,
            x: r.targetX,
            y: r.targetY,
            age: 0,
            scale: r.scale,
            alpha: r.alpha,
          });
        }
      }

      // Update active bursts
      for (let i = bursts.length - 1; i >= 0; i--) {
        const b = bursts[i];
        const asset = fireworkAssets.get(b.variant);
        b.age += dt;
        if (!asset || b.age >= asset.totalSec) {
          bursts.splice(i, 1);
        }
      }

      // Cozy volley & pause scheduler (only once at least one sprite is loaded)
      if (fireworkAssets.size === 0) return;

      volleyCooldown -= dt;
      if (volleyCooldown <= 0) {
        if (volleyRemaining <= 0) {
          volleyRemaining = randInt(3, 6);
          nextIsDoublePop = false;
        }
        if (rockets.length + bursts.length < MAX_ACTIVE_FIREWORKS) {
          spawnRocket(nextIsDoublePop);
          volleyRemaining -= 1;
          if (volleyRemaining > 0) {
            const doDouble = !nextIsDoublePop && Math.random() < 0.28;
            nextIsDoublePop = doDouble;
            volleyCooldown = doDouble ? rand(0.3, 0.6) : rand(0.7, 2.2);
          } else {
            nextIsDoublePop = false;
            volleyCooldown = rand(10, 22);
          }
        } else {
          // Wait gently until a slot opens (hard cap: 3 active)
          volleyCooldown = 0.2;
        }
      }
    };

    const stepSimulation = (dt: number) => {
      elapsed += dt;
      if (isSnow) {
        stepFireworks(dt);
        for (let i = 0; i < snowParticles.length; i++) {
          const p = snowParticles[i];
          p.y += p.vy * dt;
          if (p.y > height + 10) {
            snowParticles[i] = createSnowParticle(width, height, compact, false);
          }
        }
      } else {
        // Down-left slant drift: rain uses exact vx = -0.5 * vy; storm pushes steeper
        const slantFactor = isStorm ? -0.56 : -0.5;
        for (let i = 0; i < rainParticles.length; i++) {
          const p = rainParticles[i];
          p.y += p.vy * dt;
          p.x += slantFactor * p.vy * dt;
          if (p.y > height + 16 || p.x < -24) {
            rainParticles[i] = createRainParticle(width, height, isStorm, compact, false);
          }
        }

        if (splashImg) {
          for (let i = splashes.length - 1; i >= 0; i--) {
            const s = splashes[i];
            s.age += dt;
            if (s.age >= s.frameDur * splashMeta.frames) {
              splashes.splice(i, 1);
            }
          }

          splashSpawnCooldown -= dt;
          const maxSplashes = getMaxSplashes();
          if (splashSpawnCooldown <= 0 && splashes.length < maxSplashes) {
            splashes.push(createSplashParticle(width, isStorm, compact));
            splashSpawnCooldown = isStorm ? rand(0.05, 0.14) : rand(0.11, 0.28);
          }
        }
      }
    };

    const tick = (now: number) => {
      if (cancelled || document.hidden || reducedMotion || !primaryImg) {
        rafId = 0;
        return;
      }
      if (lastTime === 0) lastTime = now;
      const dt = Math.min(Math.max((now - lastTime) / 1000, 0), 0.05);
      lastTime = now;

      stepSimulation(dt);
      drawFrame();
      rafId = window.requestAnimationFrame(tick);
    };

    const startLoop = () => {
      if (cancelled || document.hidden || !primaryImg) return;
      if (reducedMotion) {
        drawFrame();
        return;
      }
      if (!rafId) {
        lastTime = 0;
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const stopLoop = () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      lastTime = 0;
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        stopLoop();
        resetFireworks();
      } else {
        // Clear any queued bursts/rockets so resuming never fires a pile-up
        resetFireworks();
        startLoop();
      }
    };

    const handleMotionChange = (e: MediaQueryListEvent) => {
      reducedMotion = e.matches;
      stopLoop();
      resetFireworks();
      seedParticles();
      if (reducedMotion) {
        drawFrame();
      } else {
        startLoop();
      }
    };

    const ro = new ResizeObserver(() => syncSize());
    ro.observe(canvas);
    syncSize();

    document.addEventListener('visibilitychange', handleVisibilityChange);
    motionQuery.addEventListener('change', handleMotionChange);

    // Load primary weather sprite sheet
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      if (cancelled) return;
      primaryImg = img;
      snowDrawSource = isSnow && snowTint ? buildTintedSnowSheet(img, snowTint) : img;
      ctx.imageSmoothingEnabled = false;
      drawFrame();
      startLoop();
    };
    img.onerror = () => {
      if (cancelled) return;
      onLoadErrorRef.current?.(mode);
    };
    img.src = getSpriteUrl(primaryMeta.path);

    // Independently load splash strip for rain/storm modes
    if (!isSnow && splashMeta.enabled) {
      const sImg = new Image();
      sImg.decoding = 'async';
      sImg.onload = () => {
        if (cancelled) return;
        splashImg = sImg;
      };
      sImg.onerror = () => {
        // Optional splash failure leaves primary rain canvas active
        splashImg = null;
      };
      sImg.src = getSpriteUrl(splashMeta.path);
    }

    // Lazy-load seasonal firework sprite strips strictly in SNOW mode when enabled
    if (fireworksActive) {
      for (const spec of FIREWORK_VARIANTS) {
        const meta = SPRITE_MANIFEST[spec.spriteId];
        if (!meta.enabled) continue;
        const fImg = new Image();
        fImg.decoding = 'async';
        fImg.onload = () => {
          if (cancelled) return;
          const frameH = fImg.naturalHeight || meta.height;
          const frameW =
            fImg.naturalWidth % meta.width === 0 && meta.width > 0 ? meta.width : frameH;
          const frames = Math.max(1, Math.floor(fImg.naturalWidth / frameW));
          const { cum, total } = buildFrameCumSec(frames);
          fireworkAssets.set(spec.id, {
            spec,
            img: fImg,
            frameW,
            frameH,
            frames,
            frameCumSec: cum,
            totalSec: total,
          });
        };
        fImg.onerror = () => {
          // Gracefully skip this variant with no crash or retry loop
          fireworkAssets.delete(spec.id);
        };
        fImg.src = getSpriteUrl(meta.path);
      }
    }

    return () => {
      cancelled = true;
      stopLoop();
      resetFireworks();
      fireworkAssets.clear();
      ro.disconnect();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      motionQuery.removeEventListener('change', handleMotionChange);
    };
  }, [mode, timeOfDay, compact, insideWindow]);

  return (
    <canvas
      ref={canvasRef}
      className="absolute inset-0 w-full h-full pointer-events-none select-none"
      style={{ imageRendering: 'pixelated' }}
      aria-hidden="true"
    />
  );
}
