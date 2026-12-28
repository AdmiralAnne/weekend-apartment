import { useEffect, useState } from 'react';
import { X } from 'lucide-react';

export interface LeavingTowerSummary {
  towerId: string;
  code: string;
  name: string;
  isHost: boolean;
  unitId: string | null;
  ownerName: string | null;
}

export function PixelGoogleG({ className = '' }: { className?: string }) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 16 16"
      shapeRendering="crispEdges"
      className={`pixel-art block shrink-0 select-none ${className}`}
      aria-hidden="true"
    >
      {/* Red top arc */}
      <rect x="5" y="2" width="6" height="2" fill="#EA4335" />
      <rect x="4" y="3" width="2" height="2" fill="#EA4335" />
      <rect x="10" y="3" width="2" height="2" fill="#EA4335" />
      <rect x="3" y="4" width="2" height="2" fill="#EA4335" />
      {/* Yellow left arc */}
      <rect x="2" y="5" width="2" height="6" fill="#FBBC05" />
      <rect x="3" y="4" width="1" height="2" fill="#FBBC05" />
      <rect x="3" y="10" width="2" height="2" fill="#FBBC05" />
      {/* Green bottom arc */}
      <rect x="5" y="12" width="6" height="2" fill="#34A853" />
      <rect x="4" y="11" width="2" height="2" fill="#34A853" />
      <rect x="10" y="11" width="2" height="2" fill="#34A853" />
      {/* Blue right arm & crossbar */}
      <rect x="8" y="7" width="6" height="2" fill="#4285F4" />
      <rect x="12" y="9" width="2" height="2" fill="#4285F4" />
      <rect x="11" y="10" width="2" height="2" fill="#4285F4" />
    </svg>
  );
}

export interface AccountSyncCardProps {
  authReady: boolean;
  hasUser: boolean;
  isGoogleLinked: boolean;
  email: string | null;
  busy: boolean;
  error: string | null;
  onConnectGoogle: () => void;
  onRequestSignOut: () => void;
  variant?: 'landing' | 'settings';
}

export function AccountSyncCard({
  authReady,
  hasUser,
  isGoogleLinked,
  email,
  busy,
  error,
  onConnectGoogle,
  onRequestSignOut,
  variant = 'landing',
}: AccountSyncCardProps) {
  const canConnect = authReady && hasUser && !busy;

  return (
    <div className="flex flex-col gap-1.5">
      {!authReady ? (
        <div
          aria-live="polite"
          className={`bg-[#EFE7D4] text-[#5C554F] font-pixel flex items-center justify-center gap-2 w-full border-2 border-[#1C1917] ${
            variant === 'landing'
              ? 'text-[10px] min-h-[46px] px-4'
              : 'text-[9.5px] min-h-[44px] px-3'
          }`}
        >
          <span className="truncate">CHECKING ACCOUNT...</span>
        </div>
      ) : isGoogleLinked ? (
        <div className="bg-[#FFFDF7] border-2 border-[#1C1917] shadow-[2px_2px_0_#1C1917] px-2.5 py-2 flex items-center justify-between gap-2 min-h-[44px]">
          <div className="min-w-0 flex-1 flex items-center gap-2">
            <span
              className="inline-block w-2 h-2 bg-[#5A7D5B] border border-[#1C1917] shrink-0"
              aria-hidden="true"
            />
            <div className="min-w-0 flex-1">
              <p className="font-pixel text-[8px] text-[#5A7D5B] leading-none">
                SYNCED
              </p>
              <p className="text-[12px] font-bold text-[#1C1917] truncate leading-tight mt-0.5">
                {email || 'Google account'}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onRequestSignOut}
            className="zine-btn-sm bg-[#F6F1E3] text-[#1C1917] font-pixel text-[8.5px] px-2.5 min-h-[36px] shrink-0 whitespace-nowrap"
          >
            {busy ? '...' : 'SIGN OUT'}
          </button>
        </div>
      ) : (
        <button
          type="button"
          disabled={!canConnect}
          onClick={onConnectGoogle}
          className={`bg-[#FFFDF7] text-[#1C1917] font-pixel flex items-center justify-center gap-2 w-full ${
            variant === 'landing'
              ? 'zine-btn text-[11px] min-h-[46px] px-4'
              : 'zine-btn-sm text-[10px] min-h-[44px] px-3'
          }`}
        >
          <PixelGoogleG />
          <span className="truncate">
            {busy ? 'CONNECTING...' : 'CONNECT ACCOUNT'}
          </span>
        </button>
      )}

      {!isGoogleLinked && variant === 'settings' && (
        <p className="text-[11.5px] text-[#5C554F] leading-snug">
          Link Google to sync your apartments and To-Dos across devices.
        </p>
      )}

      {error && (
        <p
          role="alert"
          className="text-[11.5px] font-bold text-[#7D1F1C] bg-[#F2E0E0] border-2 border-[#1C1917] px-2.5 py-1.5 leading-snug"
        >
          {error}
        </p>
      )}
    </div>
  );
}

export function SwitchAccountModal({
  email,
  leavingTowers,
  busy,
  onConfirm,
  onCancel,
}: {
  email: string;
  leavingTowers: LeavingTowerSummary[];
  busy: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const hasOwnershipAtRisk = leavingTowers.length > 0;
  const [acknowledged, setAcknowledged] = useState(false);

  // Always reset acknowledgment checkbox whenever modal opens/targets change or unmounts.
  useEffect(() => {
    setAcknowledged(false);
    return () => setAcknowledged(false);
  }, [email, leavingTowers.length]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) {
        onCancel();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [busy, onCancel]);

  const canConfirm = !busy && (!hasOwnershipAtRisk || acknowledged);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="switch-account-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) {
          onCancel();
        }
      }}
    >
      <div className="w-full max-w-[360px] bg-[#F8F4EC] border-2 border-[#1C1917] shadow-[5px_5px_0_#1C1917] flex flex-col max-h-[88dvh]">
        <div className="flex items-center justify-between px-3.5 py-2.5 border-b-2 border-[#1C1917] bg-[#EFE7D4] shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <PixelGoogleG />
            <h2 id="switch-account-title" className="font-pixel text-[10.5px] truncate">
              SWITCH ACCOUNT
            </h2>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            aria-label="Cancel switch account"
            className="zine-btn-sm bg-[#F8F4EC] min-w-[40px] min-h-[40px] flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3.5 flex flex-col gap-3 overflow-y-auto zine-scroll">
          <p className="text-[13px] text-[#1C1917] leading-snug">
            <strong className="break-all">{email}</strong> is already linked to another Tiny Apartments account.
          </p>

          {hasOwnershipAtRisk ? (
            <>
              <div className="bg-[#FCE9DF] border-2 border-[#A63A2E] p-2.5 flex flex-col gap-2">
                <p className="font-pixel text-[9px] text-[#7D1F1C] leading-snug">
                  You are leaving this anonymous session{leavingTowers.length > 1 ? ` (${leavingTowers.length})` : ''}:
                </p>
                <div className="max-h-[144px] overflow-y-auto zine-scroll pr-0.5 flex flex-col gap-1.5">
                  {leavingTowers.map((t) => {
                    const trimmedOwner = t.ownerName?.trim() || '';
                    const unitBadge = t.unitId
                      ? trimmedOwner
                        ? `${t.unitId} · ${trimmedOwner}`
                        : t.unitId
                      : null;

                    return (
                      <div
                        key={t.towerId}
                        className="bg-[#FFFDF7] border-2 border-[#1C1917] px-2 py-1.5 flex flex-col gap-1"
                      >
                        <div className="flex items-baseline justify-between gap-2 min-w-0">
                          <span className="text-[12.5px] font-bold text-[#1C1917] truncate">
                            {t.name}
                          </span>
                          <span className="font-mono text-[10.5px] font-bold text-[#5C554F] shrink-0">
                            {t.code}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {t.isHost && (
                            <span className="font-pixel text-[8px] px-1.5 py-0.5 border border-[#1C1917] bg-[#1C1917] text-[#FFE194] leading-none">
                              HOST
                            </span>
                          )}
                          {unitBadge && (
                            <span className="font-pixel text-[8px] px-1.5 py-0.5 border border-[#1C1917] bg-[#FFE194] text-[#1C1917] leading-none max-w-full truncate">
                              {unitBadge}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-col gap-1 text-[12px] text-[#5C554F] leading-snug">
                <p>
                  Your rooms and tower stay saved in Firestore, but this browser won&apos;t be able to reopen them as the owner unless you linked this anonymous account first.
                </p>
                <p className="font-bold text-[#1C1917]">
                  Want to keep both? Cancel and link a different Google account.
                </p>
              </div>

              <label
                htmlFor="confirm-leave-anonymous"
                className="flex items-center gap-2.5 min-h-[40px] px-2 py-1.5 bg-[#FFFDF7] border-2 border-[#1C1917] cursor-pointer select-none"
              >
                <input
                  id="confirm-leave-anonymous"
                  type="checkbox"
                  checked={acknowledged}
                  disabled={busy}
                  onChange={(e) => setAcknowledged(e.target.checked)}
                  className="w-4 h-4 accent-[#C94436] shrink-0 cursor-pointer"
                />
                <span className="text-[12px] font-bold text-[#1C1917] leading-tight">
                  I understand I&apos;m leaving this anonymous session
                </span>
              </label>
            </>
          ) : (
            <p className="text-[12.5px] text-[#5C554F] bg-[#FFFDF7] border-2 border-[#1C1917] p-2.5 leading-snug">
              No rooms or hosted towers detected on this browser. Switching loads your Google account&apos;s apartments cleanly.
            </p>
          )}

          <div className="flex gap-2 pt-0.5">
            <button
              type="button"
              disabled={busy}
              onClick={onCancel}
              className="zine-btn-sm bg-[#FFFDF7] text-[#1C1917] font-pixel text-[10px] min-h-[44px] px-3 flex-1"
            >
              CANCEL
            </button>
            <button
              type="button"
              disabled={!canConfirm}
              onClick={onConfirm}
              className={`zine-btn-sm font-pixel text-[9.5px] min-h-[44px] px-3 flex-1 whitespace-nowrap ${
                hasOwnershipAtRisk
                  ? 'bg-[#C94436] text-[#FFFDF7] disabled:bg-[#E0CFCB] disabled:text-[#7A6B66]'
                  : 'bg-[#E8A849] text-[#1C1917]'
              }`}
            >
              {busy ? 'SWITCHING...' : 'SWITCH ACCOUNT'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function SignOutModal({
  email,
  busy,
  onConfirm,
  onCancel,
}: {
  email: string | null;
  busy: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sign-out-title"
    >
      <div className="w-full max-w-[360px] bg-[#F6F1E3] border-2 border-[#1C1917] shadow-[5px_5px_0_#1C1917] flex flex-col">
        <div className="flex items-center justify-between px-3.5 py-2.5 border-b-2 border-[#1C1917] bg-[#EFE7D4]">
          <div className="flex items-center gap-2 min-w-0">
            <PixelGoogleG />
            <h2 id="sign-out-title" className="font-pixel text-[10.5px] truncate">
              SIGN OUT
            </h2>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            aria-label="Cancel sign out"
            className="zine-btn-sm bg-[#F6F1E3] min-w-[40px] min-h-[40px] flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3.5 flex flex-col gap-3">
          <p className="text-[13.5px] text-[#1C1917] leading-snug">
            Sign out of <strong className="break-all">{email || 'your Google account'}</strong>?
          </p>
          <p className="text-[12.5px] text-[#5C554F] leading-snug">
            Your linked rooms and To-Dos stay safely attached to your Google account. This device will start a fresh anonymous guest session.
          </p>

          <div className="flex gap-2 pt-1">
            <button
              type="button"
              disabled={busy}
              onClick={onCancel}
              className="zine-btn-sm bg-[#F6F1E3] text-[#1C1917] font-pixel text-[10px] min-h-[42px] px-3 flex-1"
            >
              CANCEL
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={onConfirm}
              className="zine-btn-sm bg-[#D9534F] text-[#FFFDF7] font-pixel text-[10px] min-h-[42px] px-3 flex-1"
            >
              {busy ? 'SIGNING OUT...' : 'SIGN OUT'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
