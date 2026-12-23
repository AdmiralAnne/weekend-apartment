import { useState } from 'react';
import { Download, X } from 'lucide-react';
import { playBlip } from '../lib/sound';
import { normalizeTowerCode } from '../lib/towerService';
import type { SavedTower } from '../lib/types';
import { PixelTowerLogo, SkyBackdrop } from './PixelArt';
import { LoadingSprite } from './SpriteSlot';

interface LandingViewProps {
  initialCode?: string;
  notFoundCode?: string | null;
  authError?: string | null;
  busy: boolean;
  savedTowers: SavedTower[];
  missingSavedTower?: SavedTower | null;
  canShowInstall?: boolean;
  onOpenInstall?: () => void;
  onEnterSavedTower: (saved: SavedTower, goToUnit: boolean) => Promise<void>;
  onRemoveSavedTower: (towerId: string) => void;
  onCreateTower: (name: string, subtitle: string) => Promise<void>;
  onJoinTower: (code: string) => Promise<void>;
  onRetryAuth?: () => void;
}

export function LandingView({
  initialCode = '',
  notFoundCode,
  authError,
  busy,
  savedTowers,
  missingSavedTower,
  canShowInstall = false,
  onOpenInstall,
  onEnterSavedTower,
  onRemoveSavedTower,
  onCreateTower,
  onJoinTower,
  onRetryAuth,
}: LandingViewProps) {
  const [mode, setMode] = useState<'home' | 'create' | 'join'>(notFoundCode ? 'join' : 'home');
  const [name, setName] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [code, setCode] = useState(initialCode || notFoundCode || '');
  const [error, setError] = useState<string | null>(
    notFoundCode ? `No tower found for code "${notFoundCode}".` : null
  );

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (name.trim().length < 2) {
      setError('Give your tower a name (2–32 chars).');
      return;
    }
    try {
      playBlip(580, 0.06);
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
      playBlip(520, 0.06);
      await onJoinTower(clean);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not find that tower.');
    }
  }

  return (
    <div className="relative w-full h-full flex flex-col justify-center items-center p-4 sm:p-5 overflow-y-auto zine-scroll">
      <SkyBackdrop mode="DAY" />

      {canShowInstall && onOpenInstall && (
        <button
          type="button"
          onClick={() => {
            playBlip(540, 0.05);
            onOpenInstall();
          }}
          aria-label="Install Tiny Apartments"
          className="fixed top-3 right-3 z-20 zine-btn-sm bg-[#FFE194] text-[#1C1917] font-pixel text-[9px] px-2.5 min-h-[36px] flex items-center gap-1.5 whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5 shrink-0" />
          <span>INSTALL</span>
        </button>
      )}

      <div className="relative z-10 w-full max-w-[388px] bg-[#F6F1E3] zine-card p-4 sm:p-5 paper-grain my-auto">
        {/* Zine Masthead */}
        <div className="flex flex-col items-center text-center border-b-2 border-[#1C1917] pb-3.5 mb-4">
          <LoadingSprite
            scale={4}
            durationSec={1.2}
            reducedMotionFrame="last"
            fallback={<PixelTowerLogo size={50} />}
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
                playBlip(420);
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
                              playBlip(420, 0.04);
                              onRemoveSavedTower(s.towerId);
                            }}
                            className="min-w-[32px] min-h-[32px] flex items-center justify-center border border-transparent hover:border-[#1C1917] hover:bg-[#EFE7D4] text-[#5C554F] hover:text-[#1C1917] shrink-0"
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
                                playBlip(580, 0.05);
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
                                playBlip(500, 0.045);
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
                              playBlip(520, 0.05);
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

            <button
              type="button"
              disabled={busy || Boolean(authError)}
              onClick={() => {
                playBlip(560);
                setError(null);
                setMode('create');
              }}
              className="zine-btn bg-[#E8A849] text-[#1C1917] font-pixel text-[12px] min-h-[48px] px-4 w-full"
            >
              CREATE TOWER
            </button>

            <button
              type="button"
              disabled={busy || Boolean(authError)}
              onClick={() => {
                playBlip(480);
                setError(null);
                setMode('join');
              }}
              className="zine-btn bg-[#FFFDF7] text-[#1C1917] font-pixel text-[12px] min-h-[48px] px-4 w-full"
            >
              JOIN BY CODE
            </button>

            <p className="text-[12.5px] sm:text-[13px] text-[#5C554F] text-center mt-1 leading-relaxed">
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
                className="zine-input w-full px-3 py-2.5 text-[15px] min-h-[46px]"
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
                  playBlip(420);
                  setMode('home');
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
                  playBlip(420);
                  setError(null);
                  setMode('home');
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
        <p className="mt-4 pt-3 border-t border-[#1C1917]/15 font-pixel text-[8px] sm:text-[9px] tracking-wider text-[#6B625A] text-center uppercase leading-relaxed">
          8 rooms · nosy neighbors · rent due weekly
        </p>
      </div>
    </div>
  );
}
