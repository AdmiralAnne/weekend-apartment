import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { sanitizeDisplayName } from '../lib/towerService';
import {
  normalizeWallTileId,
  STATUS_PRESETS,
  WALL_TILE_OPTIONS,
  type RoomPalette,
  type Unit,
  type WallTileId,
} from '../lib/types';
import { getSpriteUrl, SPRITE_MANIFEST } from '../sprites/manifest';

export interface RoomDraft {
  ownerName: string;
  themeId: string;
  palette: RoomPalette;
  status: string;
  wallTile?: WallTileId | null;
}

export function CustomizeSheet({
  unit,
  draft,
  initialTab = 'style',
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
  initialTab?: 'style' | 'room';
  confirmMoveOut: boolean;
  onRequestMoveOut: () => void;
  onCancelMoveOut: () => void;
  onChangeDraft: (next: RoomDraft) => void;
  onSave: () => Promise<void>;
  onMoveOut: () => Promise<void>;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<'style' | 'room'>(initialTab);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [movingOut, setMovingOut] = useState(false);

  useEffect(() => {
    if (!confirmMoveOut) {
      setError(null);
      setMovingOut(false);
    }
  }, [confirmMoveOut]);

  const selectedWallTile = normalizeWallTileId(draft.wallTile);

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

        {/* 2 Tabs: STYLE & ROOM */}
        <div className="grid grid-cols-2 border-b-2 border-[#1C1917] bg-[#EFE7D4]">
          {(['style', 'room'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`font-pixel text-[10px] min-h-[44px] border-r-2 last:border-r-0 border-[#1C1917] transition-colors ${
                tab === t ? 'bg-[#FFE194] text-[#1C1917]' : 'bg-[#F6F1E3] text-[#5C554F]'
              }`}
            >
              {t === 'style' ? 'STYLE' : 'ROOM'}
            </button>
          ))}
        </div>

        {/* Scrollable body */}
        <div className="overflow-y-auto zine-scroll p-3.5 flex-1">
          {error && (
            <p
              className="text-[13px] font-bold text-[#99332E] bg-[#F2E0E0] border-2 border-[#1C1917] p-2 mb-3 whitespace-pre-wrap break-all overflow-x-auto"
              role="alert"
            >
              {error}
            </p>
          )}

          {tab === 'style' && (
            <div className="flex flex-col gap-3.5">
              <div>
                <p className="font-pixel text-[10px] text-[#5C554F] mb-2">WALLS</p>
                <div className="grid grid-cols-2 gap-2">
                  {WALL_TILE_OPTIONS.map((tile) => {
                    const active = selectedWallTile === tile.id;
                    const manifestEntry = SPRITE_MANIFEST[tile.id];
                    const bgImage = manifestEntry.enabled
                      ? `url(${getSpriteUrl(manifestEntry.path)}?v=1)`
                      : tile.fallbackCssPattern;
                    const tileSize = `${manifestEntry.width * 2}px ${manifestEntry.height * 2}px`;

                    return (
                      <button
                        key={tile.id}
                        type="button"
                        onClick={() => {
                          onChangeDraft({
                            ...draft,
                            wallTile: tile.id,
                          });
                        }}
                        aria-pressed={active}
                        className={`text-left border-2 border-[#1C1917] p-1.5 min-h-[44px] flex flex-col gap-1.5 transition-transform active:translate-x-[1px] active:translate-y-[1px] cursor-pointer ${
                          active ? 'bg-[#FFE194] shadow-[2px_2px_0_#1C1917]' : 'bg-[#FFFDF7]'
                        }`}
                      >
                        <div
                          className="w-full h-16 border-2 border-[#1C1917] pixel-art"
                          style={{
                            backgroundColor: tile.fallbackColor,
                            backgroundImage: bgImage,
                            backgroundRepeat: 'repeat',
                            backgroundSize: tileSize,
                            imageRendering: 'pixelated',
                          }}
                          aria-hidden="true"
                        />
                        <div className="flex items-center justify-between gap-1 px-0.5">
                          <span className="font-pixel text-[8.5px] text-[#1C1917] truncate">
                            {tile.label}
                          </span>
                          {active && (
                            <span className="font-pixel text-[7px] bg-[#1C1917] text-[#FFE194] px-1 py-0.5 shrink-0">
                              ON
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <p className="text-[12px] text-[#6B625A] text-center pt-1">
                More styles coming soon — windows &amp; floors.
              </p>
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

              {/* Relocated Status Editor */}
              <div className="border-t-2 border-[#1C1917] pt-3.5">
                <label htmlFor="edit-room-status" className="block font-pixel text-[10px] text-[#5C554F] mb-1.5">
                  STATUS (MAX 24 CHARS)
                </label>
                <input
                  id="edit-room-status"
                  type="text"
                  maxLength={24}
                  value={draft.status}
                  onChange={(e) => onChangeDraft({ ...draft, status: e.target.value })}
                  placeholder="Custom status..."
                  className="zine-input w-full px-3 py-2 text-[16px] min-h-[46px]"
                />
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {STATUS_PRESETS.map((preset) => {
                    const active = draft.status.trim() === preset;
                    return (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => onChangeDraft({ ...draft, status: preset })}
                        className={`border-2 border-[#1C1917] px-2 py-1 text-[12px] font-bold min-h-[36px] cursor-pointer ${
                          active ? 'bg-[#FFE194]' : 'bg-[#EFE7D4]'
                        }`}
                      >
                        {preset}
                      </button>
                    );
                  })}
                </div>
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
