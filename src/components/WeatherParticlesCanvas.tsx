import { useEffect, useRef } from 'react';
import { getSpriteUrl, SPRITE_MANIFEST } from '../sprites/manifest';

export type WeatherParticleMode = 'SNOW' | 'RAIN' | 'STORM';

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
  compact?: boolean;
  onLoadError?: (mode: WeatherParticleMode) => void;
}

function rand(min: number, max: number): number {
  return min + Math.random() * (max - min);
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

export function WeatherParticlesCanvas({
  mode,
  compact = false,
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
    let splashImg: HTMLImageElement | null = null;

    let snowParticles: SnowParticle[] = [];
    let rainParticles: RainParticle[] = [];
    let splashes: SplashParticle[] = [];

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    let reducedMotion = motionQuery.matches;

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

    const drawFrame = () => {
      if (width <= 0 || height <= 0) return;
      ctx.clearRect(0, 0, width, height);
      if (!primaryImg) return;

      const fw = primaryMeta.width;
      const fh = primaryMeta.height;

      if (isSnow) {
        for (let i = 0; i < snowParticles.length; i++) {
          const p = snowParticles[i];
          const drawX = Math.round(
            p.x + (reducedMotion ? 0 : Math.sin(elapsed * p.swayFreq + p.swayPhase) * p.swayAmp)
          );
          const drawY = Math.round(p.y);
          const dw = fw * p.scale;
          const dh = fh * p.scale;
          ctx.globalAlpha = p.alpha;
          ctx.drawImage(primaryImg, p.frame * fw, 0, fw, fh, drawX, drawY, dw, dh);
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

    const stepSimulation = (dt: number) => {
      elapsed += dt;
      if (isSnow) {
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
      } else {
        startLoop();
      }
    };

    const handleMotionChange = (e: MediaQueryListEvent) => {
      reducedMotion = e.matches;
      stopLoop();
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

    return () => {
      cancelled = true;
      stopLoop();
      ro.disconnect();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      motionQuery.removeEventListener('change', handleMotionChange);
    };
  }, [mode, compact]);

  return (
    <canvas
      ref={canvasRef}
      className="absolute inset-0 w-full h-full pointer-events-none select-none"
      style={{ imageRendering: 'pixelated' }}
      aria-hidden="true"
    />
  );
}
