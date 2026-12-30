import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, ExternalLink, X } from 'lucide-react';
import {
  isHistoryNavState,
  popNavSteps,
  pushNav,
  readCurrentNavState,
} from '../lib/historyNav';
import { submitAppFeedback } from '../lib/towerService';
import {
  FEEDBACK_PLATFORM_OPTIONS,
  type FeedbackPlatform,
} from '../lib/types';
import { getSpriteUrl, SPRITE_MANIFEST } from '../sprites/manifest';

export interface MusicArtistEntry {
  name: string;
  note: string;
  url: string;
}

/**
 * Single editable config for Tower Exterior Credits & Info modal.
 * Leave optional string fields as "" to hide them cleanly (no placeholders or dead links).
 */
export const CREDITS_CONFIG = {
  creator: {
    name: 'Marji',
    role: 'Concept, UI/UX, code, and hand-drawn pixel art sprites.',
  },
  musicSource: {
    label: 'Chosic',
    note: '',
    url: 'https://www.chosic.com/free-music/all/',
  },
  musicArtists: [
    {
      name: 'Ghostrifter Official',
      note: '',
      url: 'https://www.chosic.com/free-music/all/?keyword=Ghostrifter%20Official&artist',
    },
    {
      name: 'Purrple Cat',
      note: '',
      url: 'https://www.chosic.com/free-music/all/?keyword=Purrple%20Cat&artist',
    },
  ] as MusicArtistEntry[],
  specialThanks: 'Thanks to all the friends testing Tiny Apartments.',
  links: {
    portfolioUrl: 'https://marjidesigns.super.site',
    githubUrl: 'https://github.com/AdmiralAnne',
    socialsUrl: 'https://www.instagram.com/jamirmars',
  },
};

interface CreditsModalProps {
  open: boolean;
  onClose: () => void;
  currentUid?: string | null;
  displayName?: string;
  isStandalone?: boolean;
}

const FEEDBACK_COOLDOWN_MS = 30_000;
const FEEDBACK_COOLDOWN_KEY = 'tiny_walkup_feedback_cd_ts';

function readFeedbackCooldownTs(): number {
  try {
    return Number(localStorage.getItem(FEEDBACK_COOLDOWN_KEY)) || 0;
  } catch {
    return 0;
  }
}

function writeFeedbackCooldownTs(ts: number): void {
  try {
    localStorage.setItem(FEEDBACK_COOLDOWN_KEY, String(ts));
  } catch {
    // ignore storage errors
  }
}

function detectFeedbackPlatform(): FeedbackPlatform {
  if (typeof navigator === 'undefined') return 'other';
  const ua = navigator.userAgent || '';
  const platform = navigator.platform || '';
  const isIPadOS = platform === 'MacIntel' && (navigator.maxTouchPoints || 0) > 1;
  const isIOS = /iPhone|iPad|iPod/i.test(ua) || isIPadOS;
  if (isIOS) {
    return /CriOS/i.test(ua) ? 'ios_chrome' : 'ios_safari';
  }
  if (/Android/i.test(ua)) return 'android';
  if (/Mac|Win|Linux|X11/i.test(platform + ' ' + ua)) return 'desktop';
  return 'other';
}

function TipJarSprite({
  scale = 4,
  durationSec = 4.0,
  reducedMotionFrame = 'last',
}: {
  scale?: number;
  durationSec?: number;
  reducedMotionFrame?: 'first' | 'last';
}) {
  const entry = SPRITE_MANIFEST.tip_jar;
  const [failed, setFailed] = useState(false);

  if (!entry.enabled || failed) return null;

  const src = getSpriteUrl(entry.path);
  const frameW = entry.width * scale;
  const frameH = entry.height * scale;
  const stripW = entry.width * entry.frames * scale;
  const reducedX =
    reducedMotionFrame === 'last' && entry.frames > 1
      ? -(entry.width * (entry.frames - 1) * scale)
      : 0;

  return (
    <div
      className="pixel-art animate-loading-sprite shrink-0"
      role="img"
      aria-label="Marji looking shocked at a coin"
      style={{
        width: `${frameW}px`,
        height: `${frameH}px`,
        backgroundImage: `url("${src}")`,
        backgroundRepeat: 'no-repeat',
        backgroundPosition: '0px 0px',
        backgroundSize: `${stripW}px ${frameH}px`,
        imageRendering: 'pixelated',
        ['--loading-strip-end' as string]: `-${stripW}px`,
        ['--loading-strip-dur' as string]: `${durationSec}s`,
        ['--loading-strip-frames' as string]: `${entry.frames}`,
        ['--loading-strip-reduced-x' as string]: `${reducedX}px`,
      }}
    >
      <img
        src={src}
        alt=""
        className="hidden"
        onError={() => setFailed(true)}
      />
    </div>
  );
}

export function CreditsModal({
  open,
  onClose,
  currentUid = null,
  displayName = '',
  isStandalone = false,
}: CreditsModalProps) {
  const [tab, setTab] = useState<'credits' | 'feedback' | 'support'>('credits');
  const [platform, setPlatform] = useState<FeedbackPlatform>(() => detectFeedbackPlatform());
  const [note, setNote] = useState('');
  const [sending, setSending] = useState(false);
  const [sentOk, setSentOk] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const pushedHistoryRef = useRef(false);
  const closingViaHistoryRef = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const handleRequestClose = useCallback(() => {
    if (closingViaHistoryRef.current) return;
    const cur = readCurrentNavState();
    if (pushedHistoryRef.current && cur?.modal === 'credits') {
      closingViaHistoryRef.current = true;
      popNavSteps(1, () => {
        pushedHistoryRef.current = false;
        closingViaHistoryRef.current = false;
        onCloseRef.current();
      });
      return;
    }
    pushedHistoryRef.current = false;
    onCloseRef.current();
  }, []);

  useEffect(() => {
    if (!open) return;
    setTab('credits');
    setPlatform(detectFeedbackPlatform());
    setNote('');
    setSending(false);
    setSentOk(false);
    setErrorMsg(null);
  }, [open]);

  // Mirror CustomizeSheet history pattern: push a modal: 'credits' entry on open
  // so phone/browser Back closes only Credits and keeps the user on the same screen.
  useEffect(() => {
    if (!open) {
      pushedHistoryRef.current = false;
      closingViaHistoryRef.current = false;
      return;
    }

    const cur = readCurrentNavState();
    if (cur) {
      if (cur.modal === 'credits') {
        pushedHistoryRef.current = true;
      } else {
        pushNav({
          view: cur.view,
          towerCode: cur.towerCode,
          unitId: cur.unitId,
          modal: 'credits',
          confirm: null,
        });
        pushedHistoryRef.current = true;
      }
    } else {
      pushedHistoryRef.current = false;
    }

    const onPopState = (e: PopStateEvent) => {
      if (!pushedHistoryRef.current) return;
      if (!isHistoryNavState(e.state) || e.state.modal !== 'credits') {
        pushedHistoryRef.current = false;
        closingViaHistoryRef.current = false;
        onCloseRef.current();
      }
    };

    window.addEventListener('popstate', onPopState);
    return () => {
      window.removeEventListener('popstate', onPopState);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleRequestClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, handleRequestClose]);

  if (!open) return null;

  const sourceUrl = CREDITS_CONFIG.musicSource.url.trim();
  const sourceNote = CREDITS_CONFIG.musicSource.note.trim();

  const linkItems = [
    { label: 'Portfolio', url: CREDITS_CONFIG.links.portfolioUrl.trim(), accent: true },
    { label: 'GitHub', url: CREDITS_CONFIG.links.githubUrl.trim(), accent: false },
    { label: 'Socials', url: CREDITS_CONFIG.links.socialsUrl.trim(), accent: false },
  ].filter((item) => item.url.length > 0);

  async function handleSubmitFeedback(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    if (!currentUid) {
      setErrorMsg('Still connecting — try again in a second.');
      return;
    }
    const cleanNote = note.trim();
    if (cleanNote.length === 0) {
      setErrorMsg('Write a short note first.');
      return;
    }
    const elapsed = Date.now() - readFeedbackCooldownTs();
    if (elapsed < FEEDBACK_COOLDOWN_MS) {
      const waitSec = Math.max(1, Math.ceil((FEEDBACK_COOLDOWN_MS - elapsed) / 1000));
      setErrorMsg(`Hang on ${waitSec}s before sending another note.`);
      return;
    }
    setSending(true);
    try {
      await submitAppFeedback({
        uid: currentUid,
        name: displayName,
        platform,
        note: cleanNote,
        isStandalone,
      });
      writeFeedbackCooldownTs(Date.now());
      setSentOk(true);
      setNote('');
    } catch {
      setErrorMsg('Could not send right now. Check connection and try again.');
    } finally {
      setSending(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#1C1917]/55 p-3"
      role="dialog"
      aria-modal="true"
      aria-labelledby="credits-modal-title"
      onClick={handleRequestClose}
    >
      <div
        className="w-full max-w-[392px] max-h-[86dvh] bg-[#F6F1E3] zine-card flex flex-col overflow-hidden animate-sheet-in"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header — recessed espresso bar matching SOUND SYSTEM */}
        <div className="bg-[#2A241E] border-b-2 border-[#1C1917] px-3 py-2.5 flex items-center justify-between gap-2 shrink-0">
          <h2 id="credits-modal-title" className="font-pixel text-[11px] text-[#FFE194] truncate">
            CREDITS &amp; INFO
          </h2>
          <button
            type="button"
            onClick={handleRequestClose}
            aria-label="Close credits"
            className="zine-btn-sm bg-[#FFFDF7] text-[#1C1917] min-w-[36px] min-h-[36px] flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 3-Tab Bar */}
        <div className="grid grid-cols-3 gap-1.5 px-3 pt-2.5 pb-1 shrink-0 bg-[#F6F1E3]">
          <button
            type="button"
            onClick={() => setTab('credits')}
            className={`zine-btn-sm font-pixel text-[8px] sm:text-[8.5px] min-h-[36px] min-w-0 px-1 whitespace-nowrap flex items-center justify-center ${
              tab === 'credits' ? 'bg-[#FFE194] text-[#1C1917]' : 'bg-[#EFE7D4] text-[#1C1917]'
            }`}
          >
            CREDITS
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('feedback');
              setErrorMsg(null);
            }}
            className={`zine-btn-sm font-pixel text-[8px] sm:text-[8.5px] min-h-[36px] min-w-0 px-1 whitespace-nowrap flex items-center justify-center ${
              tab === 'feedback' ? 'bg-[#FFE194] text-[#1C1917]' : 'bg-[#EFE7D4] text-[#1C1917]'
            }`}
          >
            FEEDBACK
          </button>
          <button
            type="button"
            onClick={() => setTab('support')}
            className={`zine-btn-sm font-pixel text-[8px] sm:text-[8.5px] min-h-[36px] min-w-0 px-1 whitespace-nowrap flex items-center justify-center ${
              tab === 'support' ? 'bg-[#FFE194] text-[#1C1917]' : 'bg-[#EFE7D4] text-[#1C1917]'
            }`}
          >
            SUPPORT
          </button>
        </div>

        {/* Scrollable body */}
        <div className="p-3 min-h-0 flex-1 overflow-y-auto zine-scroll [scrollbar-width:thin] [scrollbar-color:rgba(28,25,23,0.35)_transparent] flex flex-col gap-3">
          {tab === 'credits' ? (
            <>
          {/* Dev & Pixel Art */}
          <section className="flex flex-col gap-1.5">
            <div className="bg-[#2A241E] border-2 border-[#1C1917] shadow-[inset_0_2px_0_rgba(0,0,0,0.4)] px-2.5 py-1.5">
              <span className="font-pixel text-[9px] text-[#FFE194] tracking-wider">
                DEV &amp; PIXEL ART
              </span>
            </div>
            <div className="bg-[#FFFDF7] border-2 border-[#1C1917] px-2.5 py-2">
              <p className="font-bold text-[13.5px] text-[#1C1917] leading-tight">
                {CREDITS_CONFIG.creator.name}
              </p>
              <p className="text-[12.5px] text-[#4E4944] leading-snug mt-0.5">
                {CREDITS_CONFIG.creator.role}
              </p>
            </div>
          </section>

          {/* Music Credits */}
          <section className="flex flex-col gap-1.5">
            <div className="bg-[#2A241E] border-2 border-[#1C1917] shadow-[inset_0_2px_0_rgba(0,0,0,0.4)] px-2.5 py-1.5">
              <span className="font-pixel text-[9px] text-[#FFE194] tracking-wider">
                MUSIC CREDITS
              </span>
            </div>
            <div className="bg-[#FFFDF7] border-2 border-[#1C1917] divide-y divide-[#1C1917]/15">
              {/* Source site row */}
              <div className="bg-[#F6F1E3]/70 px-2.5 py-2 flex items-center justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <p className="text-[12px] text-[#4E4944] leading-snug">
                    All tracks via{' '}
                    <span className="font-bold text-[#1C1917]">
                      {CREDITS_CONFIG.musicSource.label}
                    </span>
                  </p>
                  {sourceNote && (
                    <p className="text-[11px] text-[#5C554F] leading-snug mt-0.5 break-words">
                      {sourceNote}
                    </p>
                  )}
                </div>
                {sourceUrl && (
                  <a
                    href={sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="zine-btn-sm bg-[#EFE7D4] text-[#1C1917] font-pixel text-[7.5px] px-2 py-1 inline-flex items-center gap-1 shrink-0 whitespace-nowrap"
                  >
                    <span>SITE</span>
                    <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                  </a>
                )}
              </div>

              {/* Artists list */}
              <ul className="divide-y divide-[#1C1917]/15">
                {CREDITS_CONFIG.musicArtists.map((artist) => {
                  const note = artist.note.trim();
                  const url = artist.url.trim();
                  return (
                    <li
                      key={artist.name}
                      className="px-2.5 py-2 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="font-sans font-bold text-[12px] text-[#1C1917] leading-snug break-words">
                          {artist.name}
                        </p>
                        {note && (
                          <p className="text-[11px] text-[#5C554F] leading-snug mt-0.5 break-words">
                            {note}
                          </p>
                        )}
                      </div>
                      {url && (
                        <a
                          href={url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="zine-btn-sm bg-[#EFE7D4] text-[#1C1917] font-pixel text-[7.5px] px-2 py-1 inline-flex items-center gap-1 shrink-0 whitespace-nowrap"
                        >
                          <span>LINK</span>
                          <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                        </a>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          </section>

          {/* Special Thanks */}
          <section className="flex flex-col gap-1.5">
            <div className="bg-[#2A241E] border-2 border-[#1C1917] shadow-[inset_0_2px_0_rgba(0,0,0,0.4)] px-2.5 py-1.5">
              <span className="font-pixel text-[9px] text-[#FFE194] tracking-wider">
                SPECIAL THANKS
              </span>
            </div>
            <div className="bg-[#FFFDF7] border-2 border-[#1C1917] px-2.5 py-2">
              <p className="text-[12.5px] text-[#3E3934] leading-snug">
                {CREDITS_CONFIG.specialThanks}
              </p>
            </div>
          </section>

          {/* Links Row (auto-hides empty URLs) */}
          {linkItems.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              {linkItems.map((item) => (
                <a
                  key={item.label}
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`zine-btn-sm font-pixel text-[8.5px] px-3 min-h-[38px] inline-flex items-center justify-center gap-1.5 whitespace-nowrap ${
                    item.accent
                      ? 'bg-[#FFE194] text-[#1C1917]'
                      : 'bg-[#FFFDF7] text-[#1C1917]'
                  }`}
                >
                  <span>{item.label}</span>
                  <ExternalLink className="w-3 h-3 shrink-0" />
                </a>
              ))}
            </div>
          )}

            </>
          ) : tab === 'support' ? (
            <section
              aria-labelledby="support-fund-heading"
              className="shrink-0 bg-[#FFFDF7] zine-card-sm overflow-hidden"
            >
              <div className="bg-[#FFE194]/60 border-b-2 border-dashed border-[#1C1917]/35 px-3 py-1.5 flex flex-col items-center justify-center text-center">
                <div className="flex justify-center mb-1.5">
                  <TipJarSprite scale={4} durationSec={3.0} reducedMotionFrame="last" />
                </div>
                <h3
                  id="support-fund-heading"
                  className="font-pixel text-[9.5px] sm:text-[10px] text-[#1C1917] tracking-wider leading-snug"
                >
                  BUILDING MAINTENANCE FUND~
                </h3>
              </div>

              <div className="px-3 py-3 flex flex-col gap-3">
                <p className="text-[12.5px] text-[#3E3934] leading-snug">
                  Every coffee goes straight to the 'building maintenance fund' - keeping our servers running, the lights on, and the virtual water flowing. Thanks for being a great neighbor :3
                </p>

                <div className="grid grid-cols-2 gap-2.5">
                  <a
                    href="https://rzp.io/rzp/qsMnMrnb"
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Support via Razorpay: ₹49 for coffee (opens in a new tab)"
                    className="zine-btn-sm bg-[#FFE194] text-[#1C1917] min-h-[54px] px-2 py-2 flex flex-col items-center justify-center gap-0.5 text-center"
                  >
                    <span className="font-pixel text-[13px] text-[#1C1917] leading-none tabular-nums">
                      ₹49
                    </span>
                    <span className="font-pixel text-[7.5px] text-[#1C1917] tracking-wide uppercase leading-tight">
                      COFFEE
                    </span>
                  </a>
                  <a
                    href="https://rzp.io/rzp/atR7Miu7"
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Support via Razorpay: ₹149 for electricity bill (opens in a new tab)"
                    className="zine-btn-sm bg-[#FFE194] text-[#1C1917] min-h-[54px] px-2 py-2 flex flex-col items-center justify-center gap-0.5 text-center"
                  >
                    <span className="font-pixel text-[13px] text-[#1C1917] leading-none tabular-nums">
                      ₹149
                    </span>
                    <span className="font-pixel text-[7.5px] text-[#1C1917] tracking-wide uppercase leading-tight">
                      ELECTRICITY BILL
                    </span>
                  </a>
                </div>

                <a
                  href="https://razorpay.me/@marjiba"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Support via Razorpay: custom amount (opens in a new tab)"
                  className="zine-btn-sm bg-[#FAF6EC] text-[#1C1917] font-pixel text-[8px] min-h-[42px] w-full px-2.5 py-2 flex items-center justify-center text-center leading-tight"
                >
                  CUSTOM · CHIP IN ANY AMOUNT →
                </a>

                <p className="text-[11px] text-[#6B625A] leading-snug text-center">
                  Opens Razorpay in a new tab. Virtual rent stays ₹0 forever - no evictions here.
                </p>
              </div>
            </section>
          ) : (
            <form onSubmit={handleSubmitFeedback} className="flex flex-col gap-2.5">
              <p className="text-[12.5px] text-[#3E3934] leading-snug">
                Found a bug, hit a snag, or have an idea? Tell me what happened.
              </p>

              <div className="flex flex-col gap-1">
                <span className="font-pixel text-[8.5px] text-[#5C554F]">DEVICE / BROWSER</span>
                <div className="grid grid-cols-2 gap-1.5">
                  {FEEDBACK_PLATFORM_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setPlatform(opt.id);
                        setSentOk(false);
                      }}
                      className={`zine-btn-sm font-pixel text-[8.5px] min-h-[36px] px-2 whitespace-nowrap ${
                        platform === opt.id ? 'bg-[#FFE194] text-[#1C1917]' : 'bg-[#FFFDF7] text-[#1C1917]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="feedback-note" className="font-pixel text-[8.5px] text-[#5C554F]">
                    NOTE
                  </label>
                  <span className="text-[11px] text-[#5C554F] tabular-nums">{note.length}/300</span>
                </div>
                <textarea
                  id="feedback-note"
                  rows={3}
                  maxLength={300}
                  value={note}
                  onChange={(e) => {
                    setNote(e.target.value);
                    setSentOk(false);
                    setErrorMsg(null);
                  }}
                  placeholder="What worked, looked weird, or got stuck?"
                  className="zine-input w-full p-2.5 text-[16px] leading-snug resize-none"
                />
              </div>

              <p className="text-[11px] text-[#6B625A] leading-snug">
                Browser &amp; screen size are attached to help debug.
              </p>

              {errorMsg && (
                <p
                  className="text-[12.5px] font-bold text-[#99332E] bg-[#F2E0E0] border-2 border-[#1C1917] px-2.5 py-1.5"
                  role="alert"
                >
                  {errorMsg}
                </p>
              )}

              {sentOk && (
                <p className="text-[13px] font-bold text-[#2D5940] bg-[#EDF4E7] border-2 border-[#1C1917] px-2.5 py-1.5 flex items-center gap-1.5">
                  <Check className="w-4 h-4 shrink-0" />
                  <span>Sent! Thanks for helping test.</span>
                </p>
              )}

              <button
                type="submit"
                disabled={sending || note.trim().length === 0}
                className="zine-btn bg-[#2D5D9B] text-[#FFFDF7] font-pixel text-[10px] min-h-[42px] w-full"
              >
                {sending ? 'SENDING...' : 'SEND FEEDBACK'}
              </button>
            </form>
          )}
        </div>

        {/* Quiet version footer */}
        <div className="px-3 py-1.5 bg-[#F6F1E3] border-t border-[#1C1917]/15 flex items-center justify-end shrink-0">
          <span className="font-mono text-[10px] text-[#6B625A]/80 tabular-nums select-none">
            v{__APP_VERSION__}
          </span>
        </div>
      </div>
    </div>
  );
}