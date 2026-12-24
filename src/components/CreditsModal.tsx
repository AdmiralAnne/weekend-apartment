import { useEffect } from 'react';
import { ExternalLink, X } from 'lucide-react';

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
}

export function CreditsModal({ open, onClose }: CreditsModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const sourceUrl = CREDITS_CONFIG.musicSource.url.trim();
  const sourceNote = CREDITS_CONFIG.musicSource.note.trim();

  const linkItems = [
    { label: 'Portfolio', url: CREDITS_CONFIG.links.portfolioUrl.trim(), accent: true },
    { label: 'GitHub', url: CREDITS_CONFIG.links.githubUrl.trim(), accent: false },
    { label: 'Socials', url: CREDITS_CONFIG.links.socialsUrl.trim(), accent: false },
  ].filter((item) => item.url.length > 0);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#1C1917]/55 p-3"
      role="dialog"
      aria-modal="true"
      aria-labelledby="credits-modal-title"
      onClick={onClose}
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
            onClick={onClose}
            aria-label="Close credits"
            className="zine-btn-sm bg-[#FFFDF7] text-[#1C1917] min-w-[36px] min-h-[36px] flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="p-3 overflow-y-auto zine-scroll flex flex-col gap-3">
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
                        <p className="font-pixel text-[9px] text-[#1C1917] leading-snug break-words">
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
        </div>
      </div>
    </div>
  );
}