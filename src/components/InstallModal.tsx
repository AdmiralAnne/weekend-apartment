import React, { useEffect, useMemo } from 'react';

interface InstallModalProps {
  isIOS: boolean;
  isInAppBrowser: boolean;
  onClose: () => void;
}

type IOSBrowserKind = 'chrome' | 'other' | 'safari';

function detectIOSBrowser(): IOSBrowserKind {
  if (typeof window === 'undefined') return 'safari';
  const ua = window.navigator.userAgent || '';
  if (/CriOS/i.test(ua)) return 'chrome';
  if (/FxiOS|EdgiOS|OPiOS|DuckDuckGo|YaBrowser/i.test(ua)) return 'other';
  if (/Safari/i.test(ua)) return 'safari';
  return 'other';
}

function StepRow({ number, children }: { number: number; children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-2">
      <span className="shrink-0 w-5 h-5 border-2 border-[#1C1917] bg-[#F6F1E3] text-[10px] font-bold flex items-center justify-center">
        {number}
      </span>
      <span className="leading-snug">{children}</span>
    </div>
  );
}

export const InstallModal: React.FC<InstallModalProps> = ({
  isIOS,
  isInAppBrowser,
  onClose,
}) => {
  const iosBrowser = useMemo(() => (isIOS ? detectIOSBrowser() : 'safari'), [isIOS]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 bg-[#1C1917]/55 flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        className="w-full max-w-[340px] bg-[#F6F1E3] border-2 border-[#1C1917] p-4 flex flex-col gap-3"
        style={{ boxShadow: '4px 4px 0 #1C1917' }}
        role="dialog"
        aria-modal="true"
        aria-labelledby="install-modal-title"
      >
        <div className="flex items-start justify-between gap-2 border-b-2 border-[#1C1917] pb-2">
          <div>
            <div className="text-[12px] font-bold tracking-[0.14em] uppercase text-[#6D645A]">
              HOME SCREEN APP
            </div>
            <h2
              id="install-modal-title"
              className="text-[12px] font-bold uppercase tracking-[0.06em] text-[#1C1917] leading-tight mt-0.5"
            >
              INSTALL TINY APARTMENTS
            </h2>
          </div>
          <button
            type="button"
            onClick={() => {
              onClose();
            }}
            className="w-9 h-9 min-w-[36px] min-h-[36px] flex items-center justify-center border-2 border-[#1C1917] bg-[#EFE7D2] text-[#1C1917] font-bold text-[12px] active:translate-y-[1px] shrink-0"
            style={{ boxShadow: '2px 2px 0 #1C1917' }}
            aria-label="Close install instructions"
          >
            ✕
          </button>
        </div>

        <p className="text-[12px] text-[#3B352F] leading-snug">
          Add Tiny Apartments to your home screen so it opens full-screen and jumps straight back to your apartment.
        </p>

        {isIOS && iosBrowser === 'safari' && !isInAppBrowser && (
          <div className="bg-[#FFE194] border-2 border-[#1C1917] px-3 py-2 text-[12px] font-bold text-[#1C1917] leading-snug">
            On iPhone: tap Share (↑) in Safari → Add to Home Screen.
          </div>
        )}

        {isInAppBrowser ? (
          <div className="bg-[#FCEFD2] border-2 border-[#1C1917] p-3 flex flex-col gap-2 text-[12px] text-[#1C1917]">
            <div className="font-bold uppercase tracking-[0.08em] text-[10px] text-[#8C4B16]">
              IN-APP BROWSER DETECTED
            </div>
            <StepRow number={1}>
              Tap the <strong>•••</strong> / menu button and choose{' '}
              <strong>Open in Safari</strong> (or <strong>Chrome</strong>).
            </StepRow>
            <StepRow number={2}>
              Then tap <strong>Share</strong> → <strong>Add to Home Screen</strong>.
            </StepRow>
          </div>
        ) : isIOS && iosBrowser === 'chrome' ? (
          <div className="bg-[#EFE7D2] border-2 border-[#1C1917] p-3 flex flex-col gap-2 text-[12px] text-[#1C1917]">
            <StepRow number={1}>
              Tap the <strong>Share</strong> icon (square with ↑) at the top-left or top-right of Chrome&apos;s address bar.
            </StepRow>
            <StepRow number={2}>
              Scroll all the way down past <strong>Print</strong> and tap <strong>Add to Home Screen</strong>, then tap <strong>Add</strong>.
            </StepRow>
            <p className="text-[12px] text-[#5C554F] leading-snug pt-1 border-t border-[#1C1917]/15">
              Don&apos;t see it or want full-screen? Open this link in Safari and use Safari&apos;s Share menu instead.
            </p>
          </div>
        ) : isIOS && iosBrowser === 'other' ? (
          <div className="bg-[#EFE7D2] border-2 border-[#1C1917] p-3 flex flex-col gap-2 text-[12px] text-[#1C1917]">
            <StepRow number={1}>
              Tap the <strong>Share</strong> icon (square with ↑) in your browser&apos;s address bar or menu.
            </StepRow>
            <StepRow number={2}>
              Scroll all the way down past <strong>Print</strong> and tap <strong>Add to Home Screen</strong> (or open this link in Safari for best results).
            </StepRow>
          </div>
        ) : isIOS ? (
          <div className="bg-[#EFE7D2] border-2 border-[#1C1917] p-3 flex flex-col gap-2 text-[12px] text-[#1C1917]">
            <StepRow number={1}>
              Tap the <strong>Share</strong> button in Safari&apos;s toolbar.
            </StepRow>
            <StepRow number={2}>
              Scroll down and tap <strong>Add to Home Screen</strong>.
            </StepRow>
          </div>
        ) : (
          <div className="bg-[#EFE7D2] border-2 border-[#1C1917] p-3 flex flex-col gap-2 text-[12px] text-[#1C1917] leading-snug">
            <p>
              Open your browser menu (<strong>⋮</strong> or <strong>⋯</strong>) and choose{' '}
              <strong>Install app</strong> or <strong>Add to Home screen</strong>.
            </p>
            <p className="text-[12px] text-[#5C554F] pt-1.5 border-t border-[#1C1917]/15">
              On desktop, resize the installed window narrow beside your work and pin it with an OS utility (e.g., PowerToys Always on Top on Windows).
            </p>
          </div>
        )}

        <div className="flex flex-col gap-1.5">
          {isIOS && !isInAppBrowser && (
            <p className="text-[12px] text-[#5C554F] text-center leading-snug">
              Close this popup first, then tap Share above.
            </p>
          )}
          <button
            type="button"
            onClick={() => {
              onClose();
            }}
            className="w-full py-2.5 border-2 border-[#1C1917] bg-[#1C1917] text-[#F6F1E3] text-[12px] font-bold uppercase tracking-[0.12em] active:translate-y-[1px]"
            style={{ boxShadow: '2px 2px 0 #8E8476' }}
          >
            GOT IT
          </button>
        </div>
      </div>
    </div>
  );
};
