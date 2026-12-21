import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { SWATCH_PALETTE_32, THEME_PRESETS } from '../lib/palettes';
import { playBlip } from '../lib/sound';
import { sanitizeDisplayName } from '../lib/towerService';
import type { RoomPalette, Unit } from '../lib/types';

export interface RoomDraft {
  ownerName: string;
  themeId: string;
  palette: RoomPalette;
}

export function CustomizeSheet({
  unit,
  draft,
  initialTab = 'palette',
  confirmMoveOut,
  onRequestMoveOut,
  onCancelMoveOut,
  onChangeDraft,
  onSave,
  onMoveOut,
  onClose,
}: {
  unit: Unit;
  draft: RoomDraft;
  initialTab?: 'palette' | 'room';
  confirmMoveOut: boolean;
  onRequestMoveOut: () => void;
  onCancelMoveOut: () => void;
  onChangeDraft: (next: RoomDraft) => void;
  onSave: () => Promise<void>;
  onMoveOut: () => Promise<void>;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<'palette' | 'room'>(initialTab);
  const [activeSwatch, setActiveSwatch] = useState<keyof RoomPalette>('wall');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [movingOut, setMovingOut] = useState(false);

  useEffect(() => {
    if (!confirmMoveOut) {
      setError(null);
      setMovingOut(false);
    }
  }, [confirmMoveOut]);

  const swatchLabels: { key: keyof RoomPalette; label: string }[] = [
    { key: 'wall', label: 'Walls' },
    { key: 'floor', label: 'Floor' },
    { key: 'accent', label: 'Accent' },
    { key: 'lamp', label: 'Lamp' },
  ];

  async function handleSave() {
    setError(null);
    const cleanName = sanitizeDisplayName(draft.ownerName);
    if (cleanName.length < 2) {
      setTab('room');
      setError('Display name must be 2–14 characters.');
      return;
    }

    setSaving(true);
    try {
      await onSave();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save room.');
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmMoveOut() {
    setError(null);
    setMovingOut(true);
    try {
      await onMoveOut();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not move out right now. Please try again.');
    } finally {
      setMovingOut(false);
    }
  }

  return (
    <div className="fixed inset-x-0 bottom-0 z-40 flex justify-center pointer-events-none">
      <div className="pointer-events-auto w-full max-w-[440px] bg-[#F6F1E3] border-t-2 border-x-2 border-[#1C1917] shadow-[0_-4px_0_rgba(28,25,23,0.18)] flex flex-col max-h-[64dvh] animate-sheet-in">
        {/* Top bar */}
        <div className="flex items-center justify-between px-3.5 py-2.5 border-b-2 border-[#1C1917] bg-[#EFE7D4]">
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-pixel text-[11px] bg-[#1C1917] text-[#F6F1E3] px-1.5 py-0.5 shrink-0">
              {unit.unitId}
            </span>
            <h2 className="font-pixel text-[11px] truncate">CUSTOMIZE ROOM</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close customization"
            className="zine-btn-sm bg-[#F6F1E3] min-w-[40px] min-h-[40px] flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 2 Tabs: Palette & Room */}
        <div className="grid grid-cols-2 border-b-2 border-[#1C1917] bg-[#EFE7D4]">
          {(['palette', 'room'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => {
                playBlip(520);
                setTab(t);
              }}
              className={`font-pixel text-[10px] min-h-[44px] border-r-2 last:border-r-0 border-[#1C1917] transition-colors ${
                tab === t ? 'bg-[#FFE194] text-[#1C1917]' : 'bg-[#F6F1E3] text-[#5C554F]'
              }`}
            >
              {t === 'palette' ? 'PALETTE' : 'ROOM'}
            </button>
          ))}
        </div>

        {/* Scrollable body */}
        <div className="overflow-y-auto zine-scroll p-3.5 flex-1">
          {error && (
            <p className="text-[13px] font-bold text-[#99332E] bg-[#F2E0E0] border-2 border-[#1C1917] p-2 mb-3 whitespace-pre-wrap break-all overflow-x-auto" role="alert">
              {error}
            </p>
          )}

          {tab === 'palette' && (
            <div className="flex flex-col gap-4">
              {/* 12 Curated Presets */}
              <div>
                <p className="font-pixel text-[10px] text-[#5C554F] mb-2">12 PRESET THEMES</p>
                <div className="grid grid-cols-2 gap-2">
                  {THEME_PRESETS.map((preset) => {
                    const active = draft.themeId === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          playBlip(600, 0.04);
                          onChangeDraft({
                            ...draft,
                            themeId: preset.id,
                            palette: { ...preset.palette },
                          });
                        }}
                        className={`text-left border-2 border-[#1C1917] p-2 transition-transform active:translate-x-[1px] active:translate-y-[1px] ${
                          active ? 'bg-[#FFE194] shadow-[2px_2px_0_#1C1917]' : 'bg-[#FFFDF7]'
                        }`}
                      >
                        <div className="flex gap-1 mb-1.5">
                          {(['wall', 'floor', 'accent', 'lamp'] as const).map((k) => (
                            <span
                              key={k}
                              className="h-4 flex-1 border border-[#1C1917]"
                              style={{ backgroundColor: preset.palette[k] }}
                            />
                          ))}
                        </div>
                        <p className="text-[12px] font-bold leading-tight truncate">{preset.name}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 4 Custom 32-Color Swatch Pickers */}
              <div className="border-t-2 border-[#1C1917] pt-3">
                <p className="font-pixel text-[10px] text-[#5C554F] mb-2">CUSTOM SWATCHES (32 COLORS)</p>
                <div className="grid grid-cols-4 gap-1.5 mb-2.5">
                  {swatchLabels.map(({ key, label }) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => {
                        playBlip(500, 0.04);
                        setActiveSwatch(key);
                      }}
                      className={`border-2 border-[#1C1917] px-1 py-1.5 flex flex-col items-center gap-1 min-h-[48px] ${
                        activeSwatch === key ? 'bg-[#FFE194] shadow-[2px_2px_0_#1C1917]' : 'bg-[#FFFDF7]'
                      }`}
                    >
                      <span
                        className="w-6 h-4 border border-[#1C1917]"
                        style={{ backgroundColor: draft.palette[key] }}
                      />
                      <span className="font-pixel text-[8px]">{label}</span>
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-8 gap-1.5">
                  {SWATCH_PALETTE_32.map((hex) => {
                    const selected = draft.palette[activeSwatch].toUpperCase() === hex.toUpperCase();
                    return (
                      <button
                        key={hex}
                        type="button"
                        aria-label={`Set ${activeSwatch} to ${hex}`}
                        onClick={() => {
                          playBlip(640, 0.035);
                          onChangeDraft({
                            ...draft,
                            themeId: 'custom',
                            palette: {
                              ...draft.palette,
                              [activeSwatch]: hex,
                            },
                          });
                        }}
                        className={`aspect-square w-full min-h-[38px] border-2 ${
                          selected
                            ? 'border-[#1C1917] ring-2 ring-[#1C1917] scale-105 z-10'
                            : 'border-[#1C1917]/60'
                        }`}
                        style={{ backgroundColor: hex }}
                      />
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {tab === 'room' && (
            <div className="flex flex-col gap-4">
              <div>
                <label htmlFor="edit-display-name" className="block font-pixel text-[10px] text-[#5C554F] mb-1.5">
                  DISPLAY NAME (2–14 CHARS)
                </label>
                <input
                  id="edit-display-name"
                  type="text"
                  maxLength={14}
                  value={draft.ownerName}
                  onChange={(e) => onChangeDraft({ ...draft, ownerName: e.target.value })}
                  className="zine-input w-full px-3 py-2 text-[16px] min-h-[46px]"
                />
              </div>

              <p className="text-[13px] text-[#5C554F] bg-[#EFE7D4] border-2 border-[#1C1917] p-2.5 leading-snug">
                Tap the Desk, Turntable, Bookshelf, or Windowsill directly inside your room to edit your stuff.
              </p>

              <div className="border-t-2 border-[#1C1917] pt-4">
                <p className="font-pixel text-[10px] text-[#7D1F1C] mb-1.5">MOVE OUT</p>
                {!confirmMoveOut ? (
                  <button
                    type="button"
                    onClick={onRequestMoveOut}
                    className="zine-btn-sm bg-[#F2E0E0] text-[#7D1F1C] font-pixel text-[11px] px-4 min-h-[46px] w-full"
                  >
                    MOVE OUT OF {unit.unitId}
                  </button>
                ) : (
                  <div className="bg-[#F2E0E0] border-2 border-[#1C1917] p-3">
                    <p className="text-[14px] leading-snug mb-3">
                      Moving out clears your room data, deletes your private inbox notes, and puts {unit.unitId} back FOR RENT.
                    </p>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={movingOut}
                        onClick={() => {
                          setError(null);
                          onCancelMoveOut();
                        }}
                        className="zine-btn-sm bg-[#F6F1E3] font-pixel text-[10px] min-h-[44px] flex-1"
                      >
                        CANCEL
                      </button>
                      <button
                        type="button"
                        disabled={movingOut}
                        onClick={handleConfirmMoveOut}
                        className="zine-btn-sm bg-[#D9534F] text-[#FFFDF7] font-pixel text-[10px] min-h-[44px] flex-1"
                      >
                        {movingOut ? 'CLEARING...' : 'CONFIRM'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Sticky Footer Save */}
        <div className="p-3 border-t-2 border-[#1C1917] bg-[#EFE7D4] flex gap-2">
          <button
            type="button"
            onClick={onClose}
            className="zine-btn-sm bg-[#F6F1E3] font-pixel text-[11px] min-h-[46px] px-4"
          >
            CANCEL
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="zine-btn-sm bg-[#5A7D5B] text-[#FFFDF7] font-pixel text-[11px] min-h-[46px] px-4 flex-1"
          >
            {saving ? 'SAVING...' : 'SAVE ROOM'}
          </button>
        </div>
      </div>
    </div>
  );
}
