import React from 'react';
import { playBlip } from '../lib/sound';

interface InstallModalProps {
  isIOS: boolean;
  isInAppBrowser: boolean;
  onClose: () => void;
}

export const InstallModal: React.FC<InstallModalProps> = ({
  isIOS,
  isInAppBrowser,
  onClose,
}) => {
  return (
    <div
      className="fixed inset-0 z-50 bg-[#1C1917]/55 flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          playBlip(480, 0.04);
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
            <div className="text-[11px] font-bold tracking-[0.14em] uppercase text-[#6D645A]">
              HOME SCREEN APP
            </div>
            <h2
              id="install-modal-title"
              className="text-[16px] font-bold uppercase tracking-[0.06em] text-[#1C1917] leading-tight mt-0.5"
            >
              INSTALL TINY WALK-UP
            </h2>
          </div>
          <button
            type="button"
            onClick={() => {
              playBlip(480, 0.04);
              onClose();
            }}
            className="w-8 h-8 flex items-center justify-center border-2 border-[#1C1917] bg-[#EFE7D2] text-[#1C1917] font-bold text-[13px] active:translate-y-[1px]"
            style={{ boxShadow: '2px 2px 0 #1C1917' }}
            aria-label="Close install instructions"
          >
            ✕
          </button>
        </div>

        <p className="text-[12px] text-[#3B352F] leading-snug">
          Add Tiny Walk-Up to your home screen so it opens full-screen and jumps straight back to your apartment.
        </p>

        {isInAppBrowser ? (
          <div className="bg-[#FCEFD2] border-2 border-[#1C1917] p-3 text-[12px] text-[#1C1917] leading-snug">
            <div className="font-bold uppercase tracking-[0.08em] text-[10px] mb-1 text-[#8C4B16]">
              IN-APP BROWSER DETECTED
            </div>
            Open this page in <strong>Chrome</strong> or <strong>Safari</strong> first to install it to your home screen.
          </div>
        ) : isIOS ? (
          <div className="bg-[#EFE7D2] border-2 border-[#1C1917] p-3 flex flex-col gap-2 text-[12px] text-[#1C1917]">
            <div className="flex items-start gap-2">
              <span className="shrink-0 w-5 h-5 border-2 border-[#1C1917] bg-[#F6F1E3] text-[10px] font-bold flex items-center justify-center">
                1
              </span>
              <span className="leading-snug">
                Tap the <strong>Share</strong> button in Safari&apos;s toolbar.
              </span>
            </div>
            <div className="flex items-start gap-2">
              <span className="shrink-0 w-5 h-5 border-2 border-[#1C1917] bg-[#F6F1E3] text-[10px] font-bold flex items-center justify-center">
                2
              </span>
              <span className="leading-snug">
                Scroll down and tap <strong>Add to Home Screen</strong>.
              </span>
            </div>
          </div>
        ) : (
          <div className="bg-[#EFE7D2] border-2 border-[#1C1917] p-3 text-[12px] text-[#1C1917] leading-snug">
            Open your browser menu (<strong>⋮</strong> or <strong>⋯</strong>) and choose{' '}
            <strong>Install app</strong> or <strong>Add to Home screen</strong>.
          </div>
        )}

        <button
          type="button"
          onClick={() => {
            playBlip(480, 0.04);
            onClose();
          }}
          className="w-full py-2.5 border-2 border-[#1C1917] bg-[#1C1917] text-[#F6F1E3] text-[12px] font-bold uppercase tracking-[0.12em] active:translate-y-[1px]"
          style={{ boxShadow: '2px 2px 0 #8E8476' }}
        >
          GOT IT
        </button>
      </div>
    </div>
  );
};
