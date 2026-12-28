import { useEffect, useState } from 'react';
import { Download, X } from 'lucide-react';
import { normalizeTowerCode } from '../lib/towerService';
import type { SavedTower } from '../lib/types';
import { getSpriteUrl, SPRITE_MANIFEST } from '../sprites/manifest';
import { AccountSyncCard } from './AccountModals';
import { CreditsModal } from './CreditsModal';
import { LoadingSprite } from './SpriteSlot';

type LandingCloudSpriteKey = 'cloud_small' | 'cloud_large';

interface LandingCloudConfig {
  key: string;
  sprite: LandingCloudSpriteKey;
  scale: 2;
  top: string;
  durationSec: number;
  delayFrac: number;
  opacity: number;
  staticLeft: string;
}

const LANDING_DAY_SKY = {
  deep: '#9EC6E3',
  band: '#CBE2F2',
  bg: '#E8F2F8',
};

const LANDING_DAY_CLOUD_PALETTE = {
  highlight: '#FFFDF7',
  mid: '#F3EEE2',
  shadow: '#E6DCC8',
};

const LANDING_CLOUDS: LandingCloudConfig[] = [
  { key: 'landing-s0', sprite: 'cloud_small', scale: 2, top: '8px', durationSec: 64, delayFrac: 0.24, opacity: 0.9, staticLeft: '28%' },
  { key: 'landing-l0', sprite: 'cloud_large', scale: 2, top: '16px', durationSec: 46, delayFrac: 0.56, opacity: 0.92, staticLeft: '48%' },
  { key: 'landing-s1', sprite: 'cloud_small', scale: 2, top: '30px', durationSec: 54, delayFrac: 0.84, opacity: 0.88, staticLeft: '78%' },
  { key: 'landing-s2', sprite: 'cloud_small', scale: 2, top: '76%', durationSec: 40, delayFrac: 0.66, opacity: 0.85, staticLeft: '74%' },
  { key: 'landing-l1', sprite: 'cloud_large', scale: 2, top: '84%', durationSec: 58, delayFrac: 0.16, opacity: 0.9, staticLeft: '14%' },
];

const landingCloudTintCache = new Map<LandingCloudSpriteKey, string>();
const landingCloudStatus: Partial<Record<LandingCloudSpriteKey, 'loading' | 'ok' | 'error'>> = {};
const landingCloudWaiters: Partial<Record<LandingCloudSpriteKey, Set<() => void>>> = {};

function parseHexRGB(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function mixRGB(
  a: [number, number, number],
  b: [number, number, number],
  t: number
): [number, number, number] {
  return [
    Math.round(a[0] + (b[0] - a[0]) * t),
    Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t),
  ];
}

function loadTintedLandingCloud(key: LandingCloudSpriteKey, onDone: () => void) {
  const meta = SPRITE_MANIFEST[key];
  if (!meta.enabled || landingCloudStatus[key] === 'error') return;
  if (landingCloudStatus[key] === 'ok') {
    onDone();
    return;
  }
  if (!landingCloudWaiters[key]) landingCloudWaiters[key] = new Set();
  landingCloudWaiters[key]!.add(onDone);
  if (landingCloudStatus[key] === 'loading') return;

  landingCloudStatus[key] = 'loading';
  const img = new Image();
  img.decoding = 'async';
  img.onload = () => {
    try {
      const w = img.naturalWidth || meta.width;
      const h = img.naturalHeight || meta.height;
      const off = document.createElement('canvas');
      off.width = w;
      off.height = h;
      const ctx = off.getContext('2d');
      if (ctx) {
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(img, 0, 0);
        const imageData = ctx.getImageData(0, 0, w, h);
        const data = imageData.data;

        let minLum = 255;
        let maxLum = 0;
        for (let i = 0; i < data.length; i += 4) {
          if (data[i + 3] < 16) continue;
          const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
          if (lum < minLum) minLum = lum;
          if (lum > maxLum) maxLum = lum;
        }
        const range = Math.max(1, maxLum - minLum);
        const shadow = parseHexRGB(LANDING_DAY_CLOUD_PALETTE.shadow);
        const mid = parseHexRGB(LANDING_DAY_CLOUD_PALETTE.mid);
        const hi = parseHexRGB(LANDING_DAY_CLOUD_PALETTE.highlight);
        const midHi = mixRGB(mid, hi, 0.55);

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
        landingCloudTintCache.set(key, off.toDataURL('image/png'));
      }
      landingCloudStatus[key] = 'ok';
    } catch {
      landingCloudStatus[key] = 'error';
    }
    landingCloudWaiters[key]?.forEach((fn) => fn());
    landingCloudWaiters[key]?.clear();
  };
  img.onerror = () => {
    landingCloudStatus[key] = 'error';
    landingCloudWaiters[key]?.forEach((fn) => fn());
    landingCloudWaiters[key]?.clear();
  };
  img.src = getSpriteUrl(meta.path);
}

function LandingDaySky() {
  const [, setTintVersion] = useState(0);

  useEffect(() => {
    let active = true;
    const bump = () => {
      if (active) setTintVersion((v) => v + 1);
    };
    loadTintedLandingCloud('cloud_small', bump);
    loadTintedLandingCloud('cloud_large', bump);
    return () => {
      active = false;
    };
  }, []);

  return (
    <div
      className="absolute inset-0 z-0 overflow-hidden pointer-events-none select-none"
      style={{
        background: `linear-gradient(180deg, ${LANDING_DAY_SKY.deep} 0%, ${LANDING_DAY_SKY.band} 44%, ${LANDING_DAY_SKY.bg} 100%)`,
      }}
      aria-hidden="true"
    >
      {/* Yellow pixel sun placed in open upper-left sky, clear of INSTALL and the card */}
      <svg
        className="absolute left-5 top-3 pixel-art"
        width={36}
        height={36}
        viewBox="0 0 12 12"
        shapeRendering="crispEdges"
      >
        <rect x="4" y="1" width="4" height="10" fill="#F4C97A" />
        <rect x="1" y="4" width="10" height="4" fill="#F4C97A" />
        <rect x="2" y="2" width="8" height="8" fill="#FBE6A2" />
        <rect x="3" y="3" width="6" height="6" fill="#FFE680" />
      </svg>

      {/* Hand-drawn drifting pixel clouds reusing cloud_small.png & cloud_large.png */}
      <div
        className="absolute inset-0 overflow-hidden pointer-events-none select-none"
        style={{ containerType: 'inline-size' }}
      >
        {LANDING_CLOUDS.map((c) => {
          const meta = SPRITE_MANIFEST[c.sprite];
          const w = meta.width * c.scale;
          const h = meta.height * c.scale;
          const src = landingCloudTintCache.get(c.sprite) ?? getSpriteUrl(meta.path);
          return (
            <div
              key={c.key}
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
              <img
                src={src}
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
            </div>
          );
        })}
      </div>
    </div>
  );
}

interface LandingViewProps {
  initialCode?: string;
  notFoundCode?: string | null;
  authError?: string | null;
  busy: boolean;
  savedTowers: SavedTower[];
  missingSavedTower?: SavedTower | null;
  canShowInstall?: boolean;
  currentUid?: string | null;
  displayName?: string;
  isStandalone?: boolean;
  onOpenInstall?: () => void;
  onEnterSavedTower: (saved: SavedTower, goToUnit: boolean) => Promise<void>;
  onRemoveSavedTower: (towerId: string) => void;
  onCreateTower: (name: string, subtitle: string) => Promise<void>;
  onJoinTower: (code: string) => Promise<void>;
  onRetryAuth?: () => void;
  mode?: 'home' | 'create' | 'join';
  onModeChange?: (mode: 'home' | 'create' | 'join') => void;
  authReady?: boolean;
  isGoogleLinked?: boolean;
  accountEmail?: string | null;
  accountBusy?: boolean;
  accountError?: string | null;
  onConnectGoogle?: () => void;
  onRequestSignOut?: () => void;
}

function LandingCreditsIconSprite() {
  const entry = SPRITE_MANIFEST.credits_icon;
  const [imgFailed, setImgFailed] = useState(false);
  const src = getSpriteUrl(entry.path);
  const useCustom = entry.enabled && !imgFailed;

  useEffect(() => {
    if (!useCustom) return;
    const img = new Image();
    img.onerror = () => setImgFailed(true);
    img.src = src;
  }, [useCustom, src]);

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
  const frameDurationSec = entry.fps ? entry.frames / entry.fps : entry.frames * 0.8;

  return (
    <span
      className="block shrink-0 pixel-art select-none animate-loading-sprite"
      aria-hidden="true"
      style={{
        width: `${displayW}px`,
        height: `${displayH}px`,
        backgroundImage: `url('${src}')`,
        backgroundRepeat: 'no-repeat',
        backgroundSize: `${sheetW}px ${displayH}px`,
        backgroundPositionY: '0px',
        imageRendering: 'pixelated',
        ['--loading-strip-end' as string]: `${-sheetW}px`,
        ['--loading-strip-dur' as string]: `${frameDurationSec}s`,
        ['--loading-strip-frames' as string]: String(entry.frames),
        ['--loading-strip-reduced-x' as string]: '0px',
      }}
    />
  );
}

export function LandingView({
  initialCode = '',
  notFoundCode,
  authError,
  busy,
  savedTowers,
  missingSavedTower,
  canShowInstall = false,
  currentUid = null,
  displayName = '',
  isStandalone = false,
  onOpenInstall,
  onEnterSavedTower,
  onRemoveSavedTower,
  onCreateTower,
  onJoinTower,
  onRetryAuth,
  mode: controlledMode,
  onModeChange,
  authReady = false,
  isGoogleLinked = false,
  accountEmail = null,
  accountBusy = false,
  accountError = null,
  onConnectGoogle,
  onRequestSignOut,
}: LandingViewProps) {
  const [localMode, setLocalMode] = useState<'home' | 'create' | 'join'>(notFoundCode ? 'join' : 'home');
  const mode = controlledMode ?? localMode;
  const updateMode = onModeChange ?? setLocalMode;
  const [name, setName] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [code, setCode] = useState(initialCode || notFoundCode || '');
  const [creditsOpen, setCreditsOpen] = useState(false);
  const [error, setError] = useState<string | null>(
    notFoundCode ? `No tower found for code "${notFoundCode}".` : null
  );

  useEffect(() => {
    if (mode === 'home') {
      setError(null);
    }
  }, [mode]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (name.trim().length < 2) {
      setError('Give your tower a name (2–32 chars).');
      return;
    }
    try {
      await onCreateTower(name, subtitle);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create tower.');
    }
  }

  async function handleJoin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const clean = normalizeTowerCode(code);
    if (clean.length !== 4) {
      setError('Enter a 4-character tower code.');
      return;
    }
    try {
      await onJoinTower(clean);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not find that tower.');
    }
  }

  return (
    <div className="relative w-full flex-1 min-h-0 overflow-hidden">
      <LandingDaySky />

      {canShowInstall && onOpenInstall && (
        <button
          type="button"
          onClick={() => {
            onOpenInstall();
          }}
          aria-label="Install Tiny Apartments"
          className="fixed z-20 zine-btn-sm bg-[#FFE194] text-[#1C1917] font-pixel text-[9px] px-2.5 min-h-[36px] flex items-center gap-1.5 whitespace-nowrap"
          style={{
            top: 'calc(env(safe-area-inset-top) + 0.75rem)',
            right: 'calc(env(safe-area-inset-right) + 0.75rem)',
          }}
        >
          <Download className="w-3.5 h-3.5 shrink-0" />
          <span>INSTALL</span>
        </button>
      )}

      <div className="relative z-10 w-full h-full flex flex-col justify-start items-center pt-14 pb-8 px-4 sm:px-5 overflow-y-auto zine-scroll">
        <div className="relative z-10 w-full max-w-[388px] shrink-0 my-auto bg-[#F6F1E3] zine-card p-4 sm:p-5 paper-grain">
        {/* Zine Masthead */}
        <div className="flex flex-col items-center text-center border-b-2 border-[#1C1917] pb-3.5 mb-4">
          <LoadingSprite
            scale={4}
            durationSec={1.2}
            reducedMotionFrame="last"
            fallback={
              <img
                src="/icons/favicon-32.png"
                alt=""
                width={64}
                height={64}
                className="block shrink-0 pixel-art select-none"
                style={{ imageRendering: 'pixelated' }}
              />
            }
          />
          <h1 className="font-pixel text-[17px] sm:text-[18px] tracking-wide mt-2.5 text-[#1C1917] leading-snug uppercase">
            Tiny Apartments
          </h1>
          <p className="text-[13.5px] sm:text-[14px] text-[#4E4944] mt-1.5 leading-snug max-w-[280px]">
            For friends who can't live close to each other yet..
          </p>
        </div>

        {authError && (
          <div className="mb-4 bg-[#F7DFCF] zine-card-sm p-3 text-[14px] leading-snug">
            <p className="font-pixel text-[10px] mb-1 text-[#99332E]">SETUP NEEDED</p>
            <p className="mb-2">{authError}</p>
            {onRetryAuth && (
              <button
                type="button"
                onClick={onRetryAuth}
                className="zine-btn-sm bg-[#F6F1E3] font-pixel text-[10px] px-3 min-h-[40px]"
              >
                RETRY
              </button>
            )}
          </div>
        )}

        {mode === 'home' && missingSavedTower && (
          <div className="mb-4 bg-[#F7DFCF] zine-card-sm p-3 text-[14px] leading-snug">
            <p className="font-pixel text-[10px] mb-1 text-[#99332E]">TOWER NOT FOUND</p>
            <p className="mb-2.5">
              <strong>{missingSavedTower.name}</strong> ({missingSavedTower.code}) no longer exists.
            </p>
            <button
              type="button"
              onClick={() => {
                onRemoveSavedTower(missingSavedTower.towerId);
              }}
              className="zine-btn-sm bg-[#F6F1E3] text-[#7D1F1C] font-pixel text-[10px] px-3 min-h-[40px] w-full"
            >
              REMOVE FROM LIST
            </button>
          </div>
        )}

        {mode === 'home' && (
          <div className="flex flex-col gap-3">
            {savedTowers.length > 0 && (
              <section className="pb-3 border-b-2 border-[#1C1917]" aria-label="Your apartments">
                <p className="font-pixel text-[10px] text-[#5C554F] mb-2">YOUR APARTMENTS</p>
                <div className="flex flex-col gap-2 max-h-[240px] overflow-y-auto zine-scroll pr-0.5">
                  {savedTowers.map((s) => {
                    const badge = s.unitId ? `UNIT ${s.unitId}` : s.isHost ? 'HOST' : 'VISITED';
                    const badgeBg = s.unitId
                      ? 'bg-[#DCE5CE]'
                      : s.isHost
                      ? 'bg-[#FFE194]'
                      : 'bg-[#EFE7D4]';

                    return (
                      <div key={s.towerId} className="bg-[#FFFDF7] zine-card-sm p-2.5 flex flex-col gap-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <p className="font-bold text-[15px] leading-tight truncate text-[#1C1917]">
                              {s.name}
                            </p>
                            <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                              <span
                                className={`font-pixel text-[9px] px-1.5 py-0.5 border border-[#1C1917] whitespace-nowrap ${badgeBg}`}
                              >
                                {badge}
                              </span>
                              <span className="font-pixel text-[9px] text-[#6B625A]">{s.code}</span>
                            </div>
                          </div>
                          <button
                            type="button"
                            aria-label={`Remove ${s.name} from saved list`}
                            onClick={() => {
                              onRemoveSavedTower(s.towerId);
                            }}
                            className="min-w-[36px] min-h-[36px] flex items-center justify-center border border-transparent hover:border-[#1C1917] hover:bg-[#EFE7D4] text-[#5C554F] hover:text-[#1C1917] shrink-0"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>

                        {s.unitId ? (
                          <div className="flex gap-2">
                            <button
                              type="button"
                              disabled={busy || Boolean(authError)}
                              onClick={() => {
                                onEnterSavedTower(s, true);
                              }}
                              className="zine-btn-sm bg-[#E8A849] text-[#1C1917] font-pixel text-[10px] min-h-[40px] px-3 flex-1"
                            >
                              ENTER {s.unitId}
                            </button>
                            <button
                              type="button"
                              disabled={busy || Boolean(authError)}
                              onClick={() => {
                                onEnterSavedTower(s, false);
                              }}
                              className="zine-btn-sm bg-[#FFFDF7] text-[#1C1917] font-pixel text-[10px] min-h-[40px] px-3 shrink-0"
                            >
                              TOWER
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={busy || Boolean(authError)}
                            onClick={() => {
                              onEnterSavedTower(s, false);
                            }}
                            className="zine-btn-sm bg-[#FFE194] text-[#1C1917] font-pixel text-[10px] min-h-[40px] px-3 w-full"
                          >
                            OPEN TOWER
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {savedTowers.length === 0 && isGoogleLinked && (
              <section className="pb-3 border-b-2 border-[#1C1917]" aria-label="Your apartments">
                <p className="font-pixel text-[10px] text-[#5C554F] mb-1.5">YOUR APARTMENTS</p>
                <p className="text-[12.5px] text-[#5C554F] bg-[#FFFDF7] border-2 border-[#1C1917] p-2.5 leading-snug">
                  No apartments synced yet. Create a tower or join with an invite code to save it to your account.
                </p>
              </section>
            )}

            <button
              type="button"
              disabled={busy || Boolean(authError)}
              onClick={() => {
                setError(null);
                updateMode('create');
              }}
              className="zine-btn bg-[#E8A849] text-[#1C1917] font-pixel text-[12px] min-h-[48px] px-4 w-full"
            >
              CREATE TOWER
            </button>

            <button
              type="button"
              disabled={busy || Boolean(authError)}
              onClick={() => {
                setError(null);
                updateMode('join');
              }}
              className="zine-btn bg-[#FFFDF7] text-[#1C1917] font-pixel text-[12px] min-h-[48px] px-4 w-full"
            >
              JOIN BY CODE
            </button>

            {onConnectGoogle && onRequestSignOut && (
              <div className="pt-1 border-t-2 border-[#1C1917]/15">
                <AccountSyncCard
                  authReady={authReady}
                  hasUser={Boolean(currentUid)}
                  isGoogleLinked={isGoogleLinked}
                  email={accountEmail}
                  busy={accountBusy}
                  error={accountError}
                  onConnectGoogle={onConnectGoogle}
                  onRequestSignOut={onRequestSignOut}
                  variant="landing"
                />
              </div>
            )}

            <p className="text-[12.5px] sm:text-[13px] text-[#5C554F] text-center mt-0.5 leading-relaxed">
              Have an invite code? Join a pre-existing apartment or create one of your own!
            </p>
          </div>
        )}

        {mode === 'create' && (
          <form onSubmit={handleCreate} className="flex flex-col gap-3.5">
            <div>
              <label htmlFor="tower-name" className="block font-pixel text-[10px] mb-1.5">
                TOWER NAME
              </label>
              <input
                id="tower-name"
                type="text"
                maxLength={32}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Maple Street 42"
                className="zine-input w-full px-3 py-2.5 text-[16px] min-h-[46px]"
                autoFocus
              />
            </div>

            <div>
              <label htmlFor="tower-sub" className="block font-pixel text-[10px] mb-1.5">
                SUBTITLE (OPTIONAL)
              </label>
              <input
                id="tower-sub"
                type="text"
                maxLength={64}
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                placeholder="Tea drinkers & late-night gamers"
                className="zine-input w-full px-3 py-2.5 text-[16px] sm:text-[15px] min-h-[46px]"
              />
            </div>

            {error && (
              <p className="text-[14px] text-[#A32F2B] font-bold" role="alert">
                {error}
              </p>
            )}

            <div className="flex gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  updateMode('home');
                }}
                className="zine-btn bg-[#EFE7D4] font-pixel text-[11px] min-h-[48px] px-4 shrink-0"
              >
                BACK
              </button>
              <button
                type="submit"
                disabled={busy}
                className="zine-btn bg-[#E8A849] font-pixel text-[11px] min-h-[48px] px-4 flex-1"
              >
                {busy ? 'BUILDING...' : 'BUILD TOWER'}
              </button>
            </div>
          </form>
        )}

        {mode === 'join' && (
          <form onSubmit={handleJoin} className="flex flex-col gap-3.5">
            <div>
              <label htmlFor="tower-code" className="block font-pixel text-[10px] mb-1.5">
                4-LETTER TOWER CODE
              </label>
              <input
                id="tower-code"
                type="text"
                maxLength={4}
                value={code}
                onChange={(e) => setCode(normalizeTowerCode(e.target.value))}
                placeholder="PINE"
                className="zine-input w-full px-3 py-2.5 text-[22px] font-pixel tracking-[0.25em] text-center uppercase min-h-[52px]"
                autoFocus
              />
            </div>

            {error && (
              <p className="text-[14px] text-[#A32F2B] font-bold" role="alert">
                {error}
              </p>
            )}

            <div className="flex gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  updateMode('home');
                }}
                className="zine-btn bg-[#EFE7D4] font-pixel text-[11px] min-h-[48px] px-4 shrink-0"
              >
                BACK
              </button>
              <button
                type="submit"
                disabled={busy || normalizeTowerCode(code).length !== 4}
                className="zine-btn bg-[#2D5D9B] text-[#FFFDF7] font-pixel text-[11px] min-h-[48px] px-4 flex-1"
              >
                {busy ? 'CHECKING...' : 'VISIT TOWER'}
              </button>
            </div>
          </form>
        )}
        <div className="mt-4 pt-3 border-t border-[#1C1917]/15 flex items-center justify-between gap-2.5">
          <p className="font-pixel text-[8px] sm:text-[9px] tracking-wider text-[#6B625A] text-left uppercase leading-relaxed min-w-0">
            8 rooms · nosy neighbors · rent due weekly
          </p>
          <button
            type="button"
            onClick={() => setCreditsOpen(true)}
            aria-label="Open credits"
            title="Credits"
            className="shrink-0 w-[36px] h-[36px] flex items-center justify-center bg-transparent border-0 p-0 hover:-translate-y-0.5 active:translate-y-0.5 transition-transform motion-reduce:transition-none cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#1C1917]"
          >
            <LandingCreditsIconSprite />
          </button>
        </div>
        </div>
      </div>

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
