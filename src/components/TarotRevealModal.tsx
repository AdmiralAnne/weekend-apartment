import { useEffect, useMemo, type CSSProperties } from 'react';
import { X } from 'lucide-react';
import type { StampCard } from '../lib/stampCards';
import { SpriteSlot } from './SpriteSlot';

export type TarotRevealState =
  | { mode: 'sent'; targetLabel: string; card: StampCard }
  | { mode: 'received'; senderLabel: string; timestampLabel: string; card: StampCard };

interface SparkleSpec {
  id: string;
  size: number;
  tx: number;
  ty: number;
  delayMs: number;
  colorIdx: 0 | 1 | 2;
}

const SPARKLE_BURST: readonly SparkleSpec[] = [
  { id: 's0', size: 6, tx: -62, ty: -64, delayMs: 60, colorIdx: 0 },
  { id: 's1', size: 4, tx: 0, ty: -82, delayMs: 110, colorIdx: 1 },
  { id: 's2', size: 6, tx: 60, ty: -62, delayMs: 80, colorIdx: 2 },
  { id: 's3', size: 5, tx: 76, ty: -18, delayMs: 140, colorIdx: 0 },
  { id: 's4', size: 4, tx: 70, ty: 32, delayMs: 170, colorIdx: 1 },
  { id: 's5', size: 6, tx: 48, ty: 68, delayMs: 90, colorIdx: 2 },
  { id: 's6', size: 4, tx: -4, ty: 78, delayMs: 150, colorIdx: 0 },
  { id: 's7', size: 6, tx: -52, ty: 64, delayMs: 100, colorIdx: 2 },
  { id: 's8', size: 5, tx: -76, ty: 20, delayMs: 160, colorIdx: 1 },
  { id: 's9', size: 5, tx: -72, ty: -26, delayMs: 120, colorIdx: 0 },
  { id: 's10', size: 4, tx: 34, ty: -76, delayMs: 190, colorIdx: 0 },
  { id: 's11', size: 4, tx: -34, ty: -74, delayMs: 210, colorIdx: 2 },
];

export function TarotRevealModal({
  reveal,
  onClose,
}: {
  reveal: TarotRevealState | null;
  onClose: () => void;
}) {
  useEffect(() => {
    if (!reveal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [reveal, onClose]);

  const spriteScale = useMemo(() => {
    if (typeof window === 'undefined') return 4;
    return window.innerWidth >= 400 && window.innerHeight >= 680 ? 5 : 4;
  }, [reveal]);

  if (!reveal) return null;

  const { card } = reveal;
  const spriteW = 18 * spriteScale;
  const spriteH = 28 * spriteScale;
  const revealKey =
    reveal.mode === 'sent'
      ? `sent-${reveal.targetLabel}-${card.key}`
      : `recv-${reveal.senderLabel}-${reveal.timestampLabel}-${card.key}`;
  const sparkleColors: [string, string, string] = ['#FFE194', '#FFFDF7', card.accentColor];
  const contextLine =
    reveal.mode === 'sent'
      ? `Fortune left on ${reveal.targetLabel}'s door`
      : `Left by ${reveal.senderLabel} · ${reveal.timestampLabel}`;
  const buttonLabel = reveal.mode === 'received' ? 'KEEP CARD' : 'CLOSE';

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-[#1C1917]/75 p-3"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tarot-reveal-title"
      onClick={onClose}
    >
      <div
        key={revealKey}
        className="animate-tarot-reveal relative w-full max-w-[336px] max-h-[90dvh] overflow-y-auto zine-scroll [scrollbar-width:thin] [scrollbar-color:rgba(28,25,23,0.35)_transparent] bg-[#FFFDF7] border-2 border-[#1C1917] shadow-[4px_4px_0px_#1C1917] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="h-2.5 w-full border-b-2 border-[#1C1917] shrink-0"
          style={{ backgroundColor: card.accentColor }}
          aria-hidden="true"
        />

        <button
          type="button"
          onClick={onClose}
          aria-label="Close tarot reveal"
          className="zine-btn-sm absolute top-4 right-2.5 z-10 bg-[#F6F1E3] text-[#1C1917] min-w-[34px] min-h-[34px] flex items-center justify-center"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="px-4 pt-5 pb-4 flex flex-col items-center gap-3">
          {/* Hero Tarot sprite + pixel sparkle burst */}
          <div className="relative flex items-center justify-center py-1">
            {SPARKLE_BURST.map((sp) => (
              <span
                key={sp.id}
                aria-hidden="true"
                className="tarot-sparkle pointer-events-none absolute top-1/2 left-1/2"
                style={
                  {
                    width: `${sp.size}px`,
                    height: `${sp.size}px`,
                    marginLeft: `${-sp.size / 2}px`,
                    marginTop: `${-sp.size / 2}px`,
                    backgroundColor: sparkleColors[sp.colorIdx],
                    border: '1px solid #1C1917',
                    '--tx': `${sp.tx}px`,
                    '--ty': `${sp.ty}px`,
                    '--delay': `${sp.delayMs}ms`,
                  } as CSSProperties
                }
              />
            ))}

            <div
              className="relative z-[1] border-2 border-[#1C1917] p-1 shadow-[3px_3px_0px_#1C1917]"
              style={{ backgroundColor: card.accentColor }}
            >
              <div className="bg-[#1C1917] p-0.5">
                <SpriteSlot
                  id={card.spriteId}
                  width={spriteW}
                  height={spriteH}
                  alt={`${card.romanNumeral} · ${card.title}`}
                  className="pixel-art"
                  fallback={
                    <div
                      className="flex flex-col items-center justify-center bg-[#F6F1E3] border border-[#1C1917] font-pixel text-[#1C1917]"
                      style={{ width: `${spriteW}px`, height: `${spriteH}px` }}
                    >
                      <span className="text-[16px] leading-none">{card.romanNumeral}</span>
                    </div>
                  }
                />
              </div>
            </div>
          </div>

          <div className="flex flex-col items-center gap-1.5 text-center">
            <h2
              id="tarot-reveal-title"
              className="font-pixel text-[12px] sm:text-[13px] text-[#1C1917] tracking-wide leading-snug uppercase"
            >
              {card.romanNumeral} · {card.title}
            </h2>
            <span className="font-pixel text-[8px] tracking-wider uppercase px-2 py-0.5 border border-[#1C1917] bg-[#FFE194] text-[#1C1917]">
              {card.keyword}
            </span>
          </div>

          <p className="text-[13.5px] leading-relaxed text-[#3E3934] text-center break-words">
            {card.fortune}
          </p>

          <p className="text-[11px] text-[#6B625A] text-center leading-snug border-t border-dashed border-[#1C1917]/25 pt-2 w-full">
            {contextLine}
          </p>

          <button
            type="button"
            onClick={onClose}
            className="zine-btn bg-[#E8A849] text-[#1C1917] font-pixel text-[10px] min-h-[42px] w-full"
          >
            {buttonLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
