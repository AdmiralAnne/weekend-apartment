import { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowUp, X, Trash2, RefreshCw, Check, Pencil, Plus, Receipt, Stamp } from 'lucide-react';
import { formatAtmosphereBadge, type TimeOfDay, type WeatherKind } from '../lib/atmosphere';
import { DEFAULT_RENT_PROMPT, sanitizeDisplayName } from '../lib/towerService';
import { GIFT_BY_ID, GIFT_CATALOG, type GiftId } from '../lib/gifts';
import {
  buildRentBillBreakdown,
  formatRentBillDate,
  getRentBillSeed,
  getRentBillWeekNumber,
  getRentPaidNote,
  parseRentBill,
  parseRentPayment,
  RENT_PAYMENT_MAX_LENGTH,
} from '../lib/rentBills';
import {
  addTodo,
  clearArchivedTodos,
  deleteArchivedTodo,
  deleteTodo,
  emptyTodoState,
  formatArchiveCountdown,
  formatShortArchiveDate,
  MAX_ACTIVE_TODOS,
  MAX_TODO_TEXT,
  moveTodo,
  NOW_WATCHING_MAX_LENGTH,
  restoreArchivedTodo,
  toggleTodo,
  updateTodoText,
  type TodoState,
} from '../lib/todos';
import {
  ACTIVE_STAMP_CARDS,
  getStampCardByKey,
  isTarotEntryNew,
  markTarotSeen,
  readSeenTarots,
} from '../lib/stampCards';
import {
  filterActiveStamps,
  formatMessageTimestamp,
  formatRelativeTime,
  MAX_SHELF_DECOR,
  normalizePetType,
  normalizeShelfDecor,
  NOTE_PROMPTS,
  PET_OPTIONS,
  SHELF_DECOR_OPTIONS,
  STATUS_PRESETS,
  type AtmosphereMode,
  type HotspotId,
  type PetType,
  type PrivateNote,
  type ShelfItem,
  type ShelfKind,
  type StampId,
  type Unit,
  type UnitGift,
  type UnitStamp,
} from '../lib/types';
import { SPRITE_MANIFEST } from '../sprites/manifest';
import {
  GiftSprite,
  PetSprite,
  PixelEnvelope,
  PixelStar,
  ShelfDecorSprite,
  SkyBackdrop,
  WindowSnowSill,
} from './PixelArt';
import { SpriteSlot } from './SpriteSlot';
import type { TarotRevealState } from './TarotRevealModal';
import { VoiceNoteInboxPanel } from './VoiceNoteModal';

export const WAITLIST_PROMPT = 'NO VACANCIES · WAITLIST';

/* ---------- Display Name Sheet ---------- */
export function DisplayNameSheet({
  actionLabel,
  initialName,
  onConfirm,
  onClose,
}: {
  actionLabel: string;
  initialName: string;
  onConfirm: (name: string) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(initialName);
  const [error, setError] = useState<string | null>(null);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const clean = sanitizeDisplayName(name);
    if (clean.length < 2) {
      setError('Use 2–14 characters.');
      return;
    }
    onConfirm(clean);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#1C1917]/60 p-3"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-[400px] bg-[#F6F1E3] zine-card p-5 animate-sheet-in">
        <div className="flex items-start justify-between gap-3 mb-3">
          <div>
            <p className="font-pixel text-[10px] text-[#6B625A] mb-1">WELCOME NEIGHBOR</p>
            <h2 className="font-pixel text-[11px] leading-snug">PICK A NAME</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="zine-btn-sm bg-[#EFE7D4] min-w-[44px] min-h-[44px] flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-[12px] text-[#4E4944] mb-3.5 leading-snug">
          No account or password needed. Enter a short name to {actionLabel}.
        </p>

        <form onSubmit={submit} className="flex flex-col gap-3">
          <input
            type="text"
            maxLength={14}
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setError(null);
            }}
            placeholder="e.g. Sam"
            className="zine-input w-full px-3 py-2.5 text-[17px] min-h-[48px]"
            autoFocus
          />
          {error && (
            <p className="text-[12px] text-[#A32F2B] font-bold whitespace-pre-wrap break-all overflow-x-auto" role="alert">
              {error}
            </p>
          )}
          <button
            type="submit"
            className="zine-btn bg-[#E8A849] text-[#1C1917] font-pixel text-[11px] min-h-[48px] w-full"
          >
            CONTINUE
          </button>
        </form>
      </div>
    </div>
  );
}

/* ---------- Host Menu Sheet ---------- */

export function HostMenuSheet({
  units,
  towerCode,
  hostUid,
  sentNotes,
  confirmUnit,
  collectRentOpen,
  onOpenCollectRent,
  onCancelCollectRent,
  onCollectRent,
  onRequestEvict,
  onCancelEvict,
  onEvict,
  onClose,
}: {
  units: Unit[];
  towerCode: string;
  hostUid: string;
  sentNotes: PrivateNote[];
  confirmUnit: Unit | null;
  collectRentOpen: boolean;
  onOpenCollectRent: () => void;
  onCancelCollectRent: () => void;
  onCollectRent: (targetUnits: Unit[], promptBody: string) => Promise<void>;
  onRequestEvict: (unit: Unit) => void;
  onCancelEvict: () => void;
  onEvict: (unit: Unit) => Promise<void>;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [evictError, setEvictError] = useState<string | null>(null);
  const [selectedUnitIds, setSelectedUnitIds] = useState<Set<string>>(new Set());
  const [rentPrompt, setRentPrompt] = useState(DEFAULT_RENT_PROMPT);
  const [rentError, setRentError] = useState<string | null>(null);

  const occupied = units.filter((u) => u.occupied);
  const rentSlipsSent = sentNotes.filter((n) => n.kind === 'rent');
  const paidRentCount = rentSlipsSent.filter((n) => n.rentStatus === 'paid').length;
  const dueUnitIds = new Set(
    rentSlipsSent.filter((n) => n.rentStatus === 'due').map((n) => n.unitId)
  );

  useEffect(() => {
    if (!confirmUnit) {
      setEvictError(null);
      setBusy(false);
    }
  }, [confirmUnit]);

  useEffect(() => {
    if (collectRentOpen) {
      const defaults = occupied
        .filter((u) => u.ownerUid !== hostUid && !dueUnitIds.has(u.unitId))
        .map((u) => u.unitId);
      setSelectedUnitIds(new Set(defaults));
      setRentPrompt(DEFAULT_RENT_PROMPT);
      setRentError(null);
      setBusy(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [collectRentOpen]);

  async function confirmEvict() {
    if (!confirmUnit) return;
    setEvictError(null);
    setBusy(true);
    try {
      await onEvict(confirmUnit);
    } catch (err) {
      setEvictError(err instanceof Error ? err.message : 'Could not reset unit. Check your connection.');
    } finally {
      setBusy(false);
    }
  }

  function toggleUnitSelection(unitId: string) {
    setSelectedUnitIds((prev) => {
      const next = new Set(prev);
      if (next.has(unitId)) next.delete(unitId);
      else next.add(unitId);
      return next;
    });
  }

  function toggleSelectAll() {
    if (selectedUnitIds.size === occupied.length) {
      setSelectedUnitIds(new Set());
    } else {
      setSelectedUnitIds(new Set(occupied.map((u) => u.unitId)));
    }
  }

  async function submitCollectRent(e: React.FormEvent) {
    e.preventDefault();
    setRentError(null);
    const targets = occupied.filter((u) => selectedUnitIds.has(u.unitId));
    if (targets.length === 0) {
      setRentError('Select at least one occupied unit.');
      return;
    }
    const cleanPrompt = rentPrompt.trim().slice(0, 100);
    if (!cleanPrompt) {
      setRentError('Enter a short rent prompt.');
      return;
    }
    setBusy(true);
    try {
      await onCollectRent(targets, cleanPrompt);
    } catch (err) {
      setRentError(err instanceof Error ? err.message : 'Could not send rent slips.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#1C1917]/60 p-3"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-[410px] bg-[#F6F1E3] zine-card p-5 animate-sheet-in max-h-[82dvh] flex flex-col">
        <div className="flex items-start justify-between gap-2 pb-3 border-b-2 border-[#1C1917]">
          <div>
            <p className="font-pixel text-[10px] text-[#6B625A]">SUPERINTENDENT · {towerCode}</p>
            <h2 className="font-pixel text-[11px] mt-1">
              {collectRentOpen ? 'COLLECT RENT' : 'HOST MENU'}
            </h2>
            <p className="text-[12px] text-[#5C554F] mt-1">
              Landlord / Host verified · UID {hostUid.slice(0, 6)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="zine-btn-sm bg-[#EFE7D4] min-w-[44px] min-h-[44px] flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="overflow-y-auto zine-scroll py-3 flex-1">
          {collectRentOpen ? (
            <form onSubmit={submitCollectRent} className="flex flex-col gap-3">
              {rentSlipsSent.length > 0 && (
                <div className="bg-[#EFE7D4] border-2 border-[#1C1917] px-3 py-2 flex items-center justify-between text-[12px]">
                  <span className="font-bold">RENT LEDGER</span>
                  <span className="font-pixel text-[10px] tabular-nums">
                    {paidRentCount} / {rentSlipsSent.length} PAID
                  </span>
                </div>
              )}

              <div>
                <label htmlFor="rent-prompt" className="block font-pixel text-[9px] text-[#5C554F] mb-1">
                  RENT SLIP MESSAGE
                </label>
                <input
                  id="rent-prompt"
                  type="text"
                  maxLength={100}
                  value={rentPrompt}
                  onChange={(e) => {
                    setRentPrompt(e.target.value);
                    setRentError(null);
                  }}
                  placeholder={DEFAULT_RENT_PROMPT}
                  className="zine-input w-full px-2.5 py-2 text-[16px] sm:text-[14px] min-h-[42px]"
                />
                <p className="text-[12px] text-[#6B625A] text-right mt-0.5 tabular-nums">
                  {rentPrompt.length}/100
                </p>
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="font-pixel text-[9px] text-[#5C554F]">
                  SELECT UNITS ({selectedUnitIds.size}/{occupied.length})
                </span>
                {occupied.length > 0 && (
                  <button
                    type="button"
                    onClick={toggleSelectAll}
                    className="font-pixel text-[9px] underline text-[#1C1917] min-h-[36px]"
                  >
                    {selectedUnitIds.size === occupied.length ? 'Clear All' : 'Select All'}
                  </button>
                )}
              </div>

              {occupied.length === 0 ? (
                <p className="text-[12px] text-center text-[#6B625A] py-4">
                  No occupied apartments to bill yet.
                </p>
              ) : (
                <div className="flex flex-col gap-1.5">
                  {occupied.map((u) => {
                    const checked = selectedUnitIds.has(u.unitId);
                    const isHostOwn = u.ownerUid === hostUid;
                    const alreadyDue = dueUnitIds.has(u.unitId);
                    return (
                      <label
                        key={u.unitId}
                        className={`flex items-center justify-between gap-2 border-2 border-[#1C1917] px-3 py-2 cursor-pointer select-none ${
                          checked ? 'bg-[#FFE194]' : 'bg-[#FFFDF7]'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleUnitSelection(u.unitId)}
                            className="w-4 h-4 accent-[#1C1917] shrink-0"
                          />
                          <span className="font-pixel text-[10px] shrink-0">{u.unitId}</span>
                          <span className="text-[12px] truncate">{u.ownerName}</span>
                          {isHostOwn && (
                            <span className="font-pixel text-[7px] bg-[#EFE7D4] border border-[#1C1917] px-1 py-0.5 shrink-0">
                              YOU
                            </span>
                          )}
                        </div>
                        {alreadyDue && (
                          <span className="font-pixel text-[7px] bg-[#F7DFCF] text-[#8C2D28] border border-[#1C1917] px-1.5 py-0.5 shrink-0 whitespace-nowrap">
                            Already due
                          </span>
                        )}
                      </label>
                    );
                  })}
                </div>
              )}

              {rentError && (
                <p
                  className="text-[12px] font-bold text-[#99332E] bg-[#F2E0E0] border-2 border-[#1C1917] p-2 whitespace-pre-wrap break-all overflow-x-auto"
                  role="alert"
                >
                  {rentError}
                </p>
              )}

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  disabled={busy}
                  onClick={onCancelCollectRent}
                  className="zine-btn-sm bg-[#F6F1E3] font-pixel text-[10px] px-3 min-h-[44px] flex-1"
                >
                  BACK
                </button>
                <button
                  type="submit"
                  disabled={busy || occupied.length === 0}
                  className="zine-btn-sm bg-[#E8A849] text-[#1C1917] font-pixel text-[10px] px-3 min-h-[44px] flex-1"
                >
                  {busy ? 'SENDING...' : `SEND (${selectedUnitIds.size})`}
                </button>
              </div>
            </form>
          ) : (
            <>
              {/* Collect Rent primary Host action */}
              <div className="bg-[#FAF0CA] zine-card-sm p-3 mb-3 flex items-center justify-between gap-2.5">
                <div className="min-w-0">
                  <p className="font-pixel text-[10px] text-[#1C1917]">RENT SLIPS</p>
                  <p className="text-[12px] text-[#4E4944] mt-0.5 leading-snug">
                    {rentSlipsSent.length > 0
                      ? `${paidRentCount} / ${rentSlipsSent.length} paid · Send a rec prompt`
                      : 'Ask tenants for 1 rec to pay rent'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onOpenCollectRent();
                  }}
                  className="zine-btn-sm bg-[#E8A849] text-[#1C1917] font-pixel text-[9px] px-2.5 min-h-[40px] inline-flex items-center gap-1 shrink-0 whitespace-nowrap"
                >
                  <Receipt className="w-3.5 h-3.5 shrink-0" />
                  <span>COLLECT RENT</span>
                </button>
              </div>

              <p className="text-[12px] text-[#4E4944] mb-3 leading-snug">
                If a friend switched phones or lost their browser session, you can reset their unit back to FOR RENT.
              </p>
              <p className="text-[12px] bg-[#EFE7D4] border-2 border-[#1C1917] p-2.5 mb-3 leading-snug">
                Privacy note: Evicting a unit does <strong>not</strong> expose anyone&apos;s private under-the-door notes.
              </p>

              {evictError && (
                <p className="text-[12px] font-bold text-[#99332E] bg-[#F2E0E0] border-2 border-[#1C1917] p-2 mb-3 whitespace-pre-wrap break-all overflow-x-auto" role="alert">
                  {evictError}
                </p>
              )}

              {confirmUnit ? (
                <div className="bg-[#F7DFCF] zine-card-sm p-3.5">
                  <p className="font-pixel text-[11px] mb-1.5">RESET UNIT {confirmUnit.unitId}?</p>
                  <p className="text-[12px] mb-3 leading-snug">
                    This frees {confirmUnit.ownerName}&apos;s apartment back to FOR RENT so it can be claimed again.
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setEvictError(null);
                        onCancelEvict();
                      }}
                      className="zine-btn-sm bg-[#F6F1E3] font-pixel text-[10px] px-3 min-h-[44px] flex-1"
                    >
                      CANCEL
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={confirmEvict}
                      className="zine-btn-sm bg-[#D9534F] text-[#FFFDF7] font-pixel text-[10px] px-3 min-h-[44px] flex-1"
                    >
                      {busy ? 'RESETTING...' : 'FORCE VACATE'}
                    </button>
                  </div>
                </div>
              ) : occupied.length === 0 ? (
                <p className="text-[12px] text-center text-[#6B625A] py-5">All 8 units are currently vacant.</p>
              ) : (
                <div className="flex flex-col gap-2">
                  {occupied.map((u) => (
                    <div
                      key={u.unitId}
                      className="flex items-center justify-between gap-2 bg-[#FFFDF7] border-2 border-[#1C1917] px-3 py-2"
                    >
                      <div className="min-w-0">
                        <span className="font-pixel text-[11px] mr-2">{u.unitId}</span>
                        <span className="text-[12px] truncate">{u.ownerName}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setEvictError(null);
                          onRequestEvict(u);
                        }}
                        className="zine-btn-sm bg-[#F2E0E0] text-[#7D1F1C] font-pixel text-[10px] px-3 min-h-[40px] shrink-0"
                      >
                        VACATE
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/* ---------- Hotspot Modal ---------- */
const SHELF_KINDS: ShelfKind[] = ['BOOK', 'FILM', 'SHOW', 'ANIME'];
function getRentHiddenKey(towerId: string, unitId: string, noteId: string): string {
  return `tiny_apts_rent_receipt_hidden_${towerId || 'LOCAL'}_${unitId}_${noteId}`;
}

function getRentPaidKey(towerId: string, unitId: string, noteId: string): string {
  return `tiny_apts_rent_paid_${towerId || 'LOCAL'}_${unitId}_${noteId}`;
}

function readLocalFlag(storageKey: string): boolean {
  try {
    return window.localStorage.getItem(storageKey) === '1';
  } catch {
    return false;
  }
}

function writeLocalFlag(storageKey: string, enabled: boolean): void {
  try {
    if (enabled) {
      window.localStorage.setItem(storageKey, '1');
    } else {
      window.localStorage.removeItem(storageKey);
    }
  } catch {
    // ignore storage errors
  }
}

function readLocalString(storageKey: string): string {
  try {
    return window.localStorage.getItem(storageKey) || '';
  } catch {
    return '';
  }
}

function writeLocalString(storageKey: string, value: string): void {
  try {
    if (value) {
      window.localStorage.setItem(storageKey, value);
    } else {
      window.localStorage.removeItem(storageKey);
    }
  } catch {
    // ignore storage errors
  }
}

export function HotspotModal({
  hotspot,
  unit,
  units,
  towerId = '',
  isOwner,
  nowWatching = '',
  onSaveNowWatching,
  todoState: syncedTodoState,
  todoSyncError = null,
  todoSaving = false,
  onCommitTodoState,
  onCheckTodoArchive,
  atmosphere,
  timeOfDay = 'morning',
  weather = 'clear',
  inboxNotes,
  sentNotes,
  stamps = [],
  initialMailTab = 'inbox',
  hasUnreadStamps = false,
  voiceNoteCount = 0,
  voiceNoteUnreadCount = 0,
  onVoiceNoteCountsChange,
  onMarkStampsSeen,
  onDeleteStamp,
  stampBusy,
  lastLeftStampId: _lastLeftStampId = null,
  onLeaveStamp,
  onRevealTarot,
  onSlipNote,
  onPayRent,
  onMarkRead,
  onDeleteNote,
  onVisitSender,
  onSaveShelf,
  onSaveShelfDecor,
  initialShelfTab = 'books',
  onSaveStatus,
  onSavePet,
  onClose,
}: {
  hotspot: HotspotId;
  unit: Unit;
  units?: Unit[];
  towerId?: string;
  isOwner: boolean;
  nowWatching?: string;
  onSaveNowWatching: (value: string) => Promise<boolean>;
  todoState?: TodoState;
  todoSyncError?: string | null;
  todoSaving?: boolean;
  onCommitTodoState?: (next: TodoState) => Promise<boolean>;
  onCheckTodoArchive?: () => void;
  atmosphere: AtmosphereMode;
  timeOfDay?: TimeOfDay;
  weather?: WeatherKind;
  inboxNotes: PrivateNote[];
  sentNotes: PrivateNote[];
  stamps?: UnitStamp[];
  initialMailTab?: 'inbox' | 'stamps' | 'voice' | 'sent';
  hasUnreadStamps?: boolean;
  voiceNoteCount?: number;
  voiceNoteUnreadCount?: number;
  onVoiceNoteCountsChange?: (counts: { total: number; unplayed: number }) => void;
  onMarkStampsSeen?: () => void;
  onDeleteStamp?: (visitorUid: string) => Promise<void>;
  stampBusy: boolean;
  lastLeftStampId?: StampId | null;
  onLeaveStamp: () => Promise<void>;
  onRevealTarot?: (reveal: TarotRevealState) => void;
  onSlipNote: (prompt: string, body: string) => Promise<boolean>;
  onPayRent?: (billNote: PrivateNote, answer: string, landlordUnit: Unit | null) => Promise<void>;
  onMarkRead: (note: PrivateNote) => Promise<void>;
  onDeleteNote: (noteId: string) => Promise<void>;
  onVisitSender?: (unit: Unit) => void;
  onSaveShelf: (shelf: ShelfItem[]) => Promise<void>;
  onSaveShelfDecor?: (decor: string[]) => Promise<void>;
  initialShelfTab?: 'books' | 'decor';
  onSaveStatus: (status: string) => Promise<void>;
  onSavePet: (pet: PetType) => Promise<void>;
  onClose: () => void;
}) {
  const [mailTab, setMailTab] = useState<'inbox' | 'stamps' | 'voice' | 'sent'>(initialMailTab);
  const [localVoiceCounts, setLocalVoiceCounts] = useState<{ total: number; unplayed: number } | null>(null);
  const displayedVoiceTotal = localVoiceCounts ? localVoiceCounts.total : voiceNoteCount;
  const displayedVoiceUnread = localVoiceCounts ? localVoiceCounts.unplayed : voiceNoteUnreadCount;
  const [seenTarots, setSeenTarots] = useState<Record<string, number>>(() => readSeenTarots());
  const [hiddenBills, setHiddenBills] = useState<Record<string, boolean>>({});
  const [optimisticPaidBills, setOptimisticPaidBills] = useState<Record<string, string>>({});
  const billIdsKey = inboxNotes
    .filter((n) => n.unitId === unit.unitId && parseRentBill(n))
    .map((n) => n.id)
    .join(',');
  useEffect(() => {
    if (!billIdsKey) {
      setHiddenBills({});
      setOptimisticPaidBills({});
      return;
    }
    const ids = billIdsKey.split(',');
    const nextHidden: Record<string, boolean> = {};
    const nextPaid: Record<string, string> = {};
    for (const id of ids) {
      if (readLocalFlag(getRentHiddenKey(towerId, unit.unitId, id))) {
        nextHidden[id] = true;
      }
      const cachedPaid = readLocalString(getRentPaidKey(towerId, unit.unitId, id));
      if (cachedPaid) {
        nextPaid[id] = cachedPaid;
      }
    }
    setHiddenBills(nextHidden);
    setOptimisticPaidBills(nextPaid);
  }, [towerId, unit.unitId, billIdsKey]);
  const [promptIdx, setPromptIdx] = useState(() =>
    Math.floor(Math.random() * NOTE_PROMPTS.length)
  );
  const [noteBody, setNoteBody] = useState('');
  const [sending, setSending] = useState(false);
  const [noteError, setNoteError] = useState<string | null>(null);
  const [sentSuccess, setSentSuccess] = useState(false);

  // Per-note inline Rent Payment drafts
  const [rentDraftAns, setRentDraftAns] = useState<Record<string, string>>({});
  const [rentPayingId, setRentPayingId] = useState<string | null>(null);
  const [rentPayError, setRentPayError] = useState<Record<string, string>>({});

  // Inline CRUD state (shelf)
  const [editingIndex, setEditingIndex] = useState<number | 'new' | null>(null);
  const [crudBusy, setCrudBusy] = useState(false);
  const [crudError, setCrudError] = useState<string | null>(null);

  // DESK & PC state: single Firestore-synced NOW WATCHING + owner-only synced TO-DO & Archive
  const todoState = syncedTodoState ?? emptyTodoState();
  const [watchingDraft, setWatchingDraft] = useState(nowWatching);
  const [watchingSaving, setWatchingSaving] = useState(false);
  const [watchingSavedFlash, setWatchingSavedFlash] = useState(false);
  const [watchingError, setWatchingError] = useState<string | null>(null);
  const [deskView, setDeskView] = useState<'main' | 'archive'>('main');
  const [todoInput, setTodoInput] = useState('');
  const [todoLocalError, setTodoLocalError] = useState<string | null>(null);
  const [editingTodoId, setEditingTodoId] = useState<string | null>(null);
  const [editingTodoText, setEditingTodoText] = useState('');
  const [confirmClearArchive, setConfirmClearArchive] = useState(false);
  const todoEditCancelRef = useRef(false);

  // Shelf draft
  const [shelfTab, setShelfTab] = useState<'books' | 'decor'>(initialShelfTab);
  const [decorBusy, setDecorBusy] = useState(false);
  const [shelfTitle, setShelfTitle] = useState('');
  const [shelfKind, setShelfKind] = useState<ShelfKind>('BOOK');
  const [shelfRating, setShelfRating] = useState(4);

  // Windowsill status draft
  const [statusInput, setStatusInput] = useState(unit.status);

  useEffect(() => {
    setEditingIndex(null);
    setCrudError(null);
    setCrudBusy(false);
    setDecorBusy(false);
    setShelfTab(initialShelfTab);
    setDeskView('main');
    setWatchingDraft(nowWatching);
    setWatchingSaving(false);
    setWatchingSavedFlash(false);
    setWatchingError(null);
    setTodoInput('');
    setTodoLocalError(null);
    setEditingTodoId(null);
    setEditingTodoText('');
    setConfirmClearArchive(false);
    setShelfTitle('');
    setShelfKind('BOOK');
    setShelfRating(4);
    setStatusInput(unit.status);
    setNoteError(null);
  }, [hotspot, unit.unitId, isOwner, initialShelfTab]);

  useEffect(() => {
    setWatchingDraft(nowWatching);
  }, [nowWatching]);

  useEffect(() => {
    setStatusInput(unit.status);
  }, [unit.status]);

  const currentPrompt = NOTE_PROMPTS[promptIdx].replace('{unitId}', unit.unitId);
  const myRoomInbox = inboxNotes.filter((n) => n.unitId === unit.unitId);
  const unreadCount = myRoomInbox.filter((n) => !n.isRead).length;

  function cancelInlineEdit() {
    setEditingIndex(null);
    setCrudError(null);
  }

  /* ----- DESK & PC: NOW WATCHING + Owner TO-DO ----- */
  const trimmedWatchingDraft = watchingDraft.trim().slice(0, NOW_WATCHING_MAX_LENGTH);
  const watchingDirty = trimmedWatchingDraft !== nowWatching;
  const activeFull = todoState.active.length >= MAX_ACTIVE_TODOS;

  async function commitNowWatching(nextRaw: string) {
    if (watchingSaving) return;
    const clean = nextRaw.trim().slice(0, NOW_WATCHING_MAX_LENGTH);
    setWatchingError(null);
    setWatchingSaving(true);
    setWatchingDraft(clean);
    try {
      const ok = await onSaveNowWatching(clean);
      if (ok) {
        setWatchingSavedFlash(true);
        window.setTimeout(() => setWatchingSavedFlash(false), 1200);
      } else {
        setWatchingDraft(nowWatching);
        setWatchingError('Could not save. Check connection.');
      }
    } finally {
      setWatchingSaving(false);
    }
  }

  function applyTodoUpdate(updater: (prev: TodoState) => TodoState) {
    if (!onCommitTodoState) return;
    setTodoLocalError(null);
    const next = updater(todoState);
    if (next === todoState) return;
    void onCommitTodoState(next);
  }

  function handleAddTodo(e: React.FormEvent) {
    e.preventDefault();
    if (activeFull) {
      setTodoLocalError(`Active list is full (${MAX_ACTIVE_TODOS} / ${MAX_ACTIVE_TODOS}).`);
      return;
    }
    const clean = todoInput.trim().slice(0, MAX_TODO_TEXT);
    if (!clean) return;
    setTodoLocalError(null);
    applyTodoUpdate((prev) => addTodo(prev, clean));
    setTodoInput('');
  }

  function startEditTodo(id: string, text: string) {
    todoEditCancelRef.current = false;
    setEditingTodoId(id);
    setEditingTodoText(text);
  }

  function commitEditTodo(id: string) {
    if (todoEditCancelRef.current) {
      todoEditCancelRef.current = false;
      setEditingTodoId(null);
      setEditingTodoText('');
      return;
    }
    const clean = editingTodoText.trim().slice(0, MAX_TODO_TEXT);
    if (clean) {
      applyTodoUpdate((prev) => updateTodoText(prev, id, clean));
    }
    setEditingTodoId(null);
    setEditingTodoText('');
  }

  function handleRestoreArchived(id: string) {
    const res = restoreArchivedTodo(todoState, id);
    if (!res.restored) {
      if (res.error) setTodoLocalError(res.error);
      return;
    }
    setTodoLocalError(null);
    if (onCommitTodoState) {
      void onCommitTodoState(res.state);
    }
  }

  function handleOpenArchive() {
    setEditingTodoId(null);
    setTodoLocalError(null);
    setConfirmClearArchive(false);
    onCheckTodoArchive?.();
    setDeskView('archive');
  }

  /* ----- Shelf CRUD ----- */
  function startAddShelf() {
    setCrudError(null);
    setShelfTitle('');
    setShelfKind('BOOK');
    setShelfRating(4);
    setEditingIndex('new');
  }

  function startEditShelf(idx: number) {
    const s = unit.shelf[idx];
    if (!s) return;
    setCrudError(null);
    setShelfTitle(s.title);
    setShelfKind(s.kind);
    setShelfRating(s.rating);
    setEditingIndex(idx);
  }

  async function submitShelf(e: React.FormEvent) {
    e.preventDefault();
    const title = shelfTitle.trim().slice(0, 40);
    if (!title) {
      setCrudError('Enter a title.');
      return;
    }
    setCrudError(null);
    setCrudBusy(true);
    try {
      const entry: ShelfItem = {
        title,
        kind: shelfKind,
        rating: Math.max(1, Math.min(5, shelfRating)),
      };
      const next =
        editingIndex === 'new'
          ? [...unit.shelf, entry]
          : unit.shelf.map((s, i) => (i === editingIndex ? entry : s));
      await onSaveShelf(next.slice(0, 4));
      setEditingIndex(null);
    } catch (err) {
      setCrudError(err instanceof Error ? err.message : 'Could not save pick.');
    } finally {
      setCrudBusy(false);
    }
  }

  async function deleteShelf(idx: number) {
    setCrudError(null);
    setCrudBusy(true);
    try {
      const next = unit.shelf.filter((_, i) => i !== idx);
      await onSaveShelf(next);
      if (editingIndex === idx) setEditingIndex(null);
    } catch (err) {
      setCrudError(err instanceof Error ? err.message : 'Could not remove pick.');
    } finally {
      setCrudBusy(false);
    }
  }

  async function saveDecorSelection(nextDecor: string[]) {
    if (!onSaveShelfDecor) return;
    setCrudError(null);
    setDecorBusy(true);
    try {
      await onSaveShelfDecor(nextDecor);
    } catch (err) {
      setCrudError(err instanceof Error ? err.message : 'Could not update shelf decor.');
    } finally {
      setDecorBusy(false);
    }
  }

  async function toggleDecor(decorId: string) {
    const current = normalizeShelfDecor(unit.shelfDecor);
    if (current.includes(decorId)) {
      await saveDecorSelection(current.filter((id) => id !== decorId));
    } else if (current.length < MAX_SHELF_DECOR) {
      await saveDecorSelection([...current, decorId]);
    }
  }

  /* ----- Windowsill CRUD ----- */
  async function saveStatus(nextStatus: string) {
    setCrudError(null);
    setCrudBusy(true);
    try {
      await onSaveStatus(nextStatus.trim().slice(0, 24));
    } catch (err) {
      setCrudError(err instanceof Error ? err.message : 'Could not update status.');
    } finally {
      setCrudBusy(false);
    }
  }

  async function savePet(nextPet: PetType) {
    setCrudError(null);
    setCrudBusy(true);
    try {
      await onSavePet(nextPet);
    } catch (err) {
      setCrudError(err instanceof Error ? err.message : 'Could not update companion.');
    } finally {
      setCrudBusy(false);
    }
  }

  async function handleSendNote(e: React.FormEvent) {
    e.preventDefault();
    setNoteError(null);
    const trimmed = noteBody.trim();
    if (!trimmed) {
      setNoteError('Write a quick note before slipping it under the door.');
      return;
    }
    setSending(true);
    try {
      const sent = await onSlipNote(currentPrompt, trimmed);
      if (sent) {
        setNoteBody('');
        setSentSuccess(true);
        setTimeout(() => setSentSuccess(false), 2600);
      }
    } catch (err) {
      setNoteError(err instanceof Error ? err.message : 'Could not send note.');
    } finally {
      setSending(false);
    }
  }

  const titles: Record<HotspotId, string> = {
    desk: 'DESK & PC',
    music: 'SOUND SYSTEM',
    shelf: 'BOOKSHELF',
    window: 'WINDOWSILL',
    door: isOwner ? 'MAIL SLOT' : 'FRONT DOOR',
  };

  const currentPet = normalizePetType(unit.pet);
  const petLabel = PET_OPTIONS.find((p) => p.id === currentPet)?.label || 'None';
  const critters = PET_OPTIONS.filter((p) => p.group === 'critter');
  const buddies = PET_OPTIONS.filter((p) => p.group === 'buddy');
  const noneOpt = PET_OPTIONS.find((p) => p.group === 'none');

  return (
    <div
      className="fixed inset-0 z-40 flex items-end sm:items-center justify-center bg-[#1C1917]/55 p-3"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-[410px] bg-[#F6F1E3] zine-card animate-sheet-in max-h-[82dvh] flex flex-col">
        {/* Header */}
        <div
          className="flex items-center justify-between gap-2 px-4 py-3 border-b-2 border-[#1C1917]"
          style={{ backgroundColor: unit.palette.accent, color: isLightHex(unit.palette.accent) ? '#1C1917' : '#FFFDF7' }}
        >
          <div className="min-w-0">
            <p className="font-pixel text-[10px] opacity-90">
              {unit.unitId} · {unit.ownerName}
            </p>
            <h2 className="font-pixel text-[11px] truncate mt-0.5">{titles[hotspot]}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="zine-btn-sm bg-[#F6F1E3] text-[#1C1917] min-w-[42px] min-h-[42px] flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="overflow-y-auto zine-scroll p-4 flex-1">
          {crudError && (
            <p className="text-[12px] font-bold text-[#99332E] bg-[#F2E0E0] border-2 border-[#1C1917] p-2 mb-3 whitespace-pre-wrap break-all overflow-x-auto" role="alert">
              {crudError}
            </p>
          )}

          {hotspot === 'desk' && (
            deskView === 'archive' && isOwner ? (
              <div className="flex flex-col gap-3">
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmClearArchive(false);
                      setTodoLocalError(null);
                      setDeskView('main');
                    }}
                    className="zine-btn-sm bg-[#EFE7D4] text-[#1C1917] font-pixel text-[9px] px-2.5 min-h-[36px] inline-flex items-center gap-1 shrink-0"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" /> BACK
                  </button>
                  <span className="font-mono text-[11px] text-[#5C554F] tabular-nums text-right">
                    {todoState.allTimeCompleted > todoState.archived.length
                      ? `${todoState.archived.length} saved · ${todoState.allTimeCompleted} all-time`
                      : `${todoState.archived.length} completed`}
                  </span>
                </div>

                {(todoLocalError || todoSyncError) && (
                  <p
                    className="text-[12px] font-bold text-[#99332E] bg-[#F2E0E0] border-2 border-[#1C1917] px-2.5 py-1.5"
                    role="alert"
                  >
                    {todoLocalError || todoSyncError}
                  </p>
                )}

                {todoState.archived.length === 0 ? (
                  <div className="bg-[#EFE7D4] border-2 border-[#1C1917] p-4 text-center">
                    <p className="text-[12px] text-[#5C554F]">
                      No archived tasks yet. Done items move here after 12h.
                    </p>
                  </div>
                ) : (
                  <ul className="flex flex-col gap-1.5">
                    {todoState.archived.map((item) => (
                      <li
                        key={item.id}
                        className="bg-[#FFFDF7] border-2 border-[#1C1917] px-2.5 py-2 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="text-[12px] text-[#4E4944] line-through decoration-[#6B625A]/70 leading-snug break-words">
                            {item.text}
                          </p>
                          <p className="font-mono text-[10px] text-[#6B625A] mt-0.5 tabular-nums">
                            {formatShortArchiveDate(item.completedAt)}
                          </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={activeFull}
                            onClick={() => handleRestoreArchived(item.id)}
                            title={activeFull ? `Active list is full (${MAX_ACTIVE_TODOS}/${MAX_ACTIVE_TODOS})` : undefined}
                            className="zine-btn-sm bg-[#EFE7D4] text-[#1C1917] font-pixel text-[8px] px-2 min-h-[36px] whitespace-nowrap disabled:opacity-45"
                          >
                            Restore
                          </button>
                          <button
                            type="button"
                            aria-label={`Delete archived task ${item.text}`}
                            onClick={() =>
                              applyTodoUpdate((prev) => deleteArchivedTodo(prev, item.id))
                            }
                            className="zine-btn-sm bg-[#F2E0E0] text-[#7D1F1C] min-w-[36px] min-h-[36px] flex items-center justify-center"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}

                {todoState.archived.length > 0 && (
                  <div className="pt-1 flex items-center justify-end gap-2">
                    {confirmClearArchive ? (
                      <>
                        <span className="text-[12px] text-[#7D1F1C] font-bold">Clear all?</span>
                        <button
                          type="button"
                          onClick={() => {
                            applyTodoUpdate((prev) => clearArchivedTodos(prev));
                            setConfirmClearArchive(false);
                          }}
                          className="font-mono text-[11px] font-bold text-[#7D1F1C] underline min-h-[36px] px-1 cursor-pointer"
                        >
                          Yes, clear
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmClearArchive(false)}
                          className="font-mono text-[11px] text-[#5C554F] underline min-h-[36px] px-1 cursor-pointer"
                        >
                          Cancel
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmClearArchive(true)}
                        className="font-mono text-[11px] text-[#6B625A] hover:text-[#7D1F1C] underline min-h-[36px] px-1 cursor-pointer"
                      >
                        Clear archive
                      </button>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div className="flex flex-col gap-4">
                {/* Section 1: Single NOW WATCHING slot */}
                <section className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-pixel text-[9px] text-[#5C554F] tracking-wider">
                      NOW WATCHING
                    </span>
                    {isOwner && watchingSavedFlash && (
                      <span className="font-mono text-[10px] text-[#2D5940] font-bold">
                        Saved
                      </span>
                    )}
                  </div>

                  {isOwner ? (
                    <>
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          void commitNowWatching(watchingDraft);
                        }}
                        className="flex items-center gap-1.5"
                      >
                        <input
                          type="text"
                          maxLength={NOW_WATCHING_MAX_LENGTH}
                          value={watchingDraft}
                          disabled={watchingSaving}
                          onChange={(e) => {
                            setWatchingDraft(e.target.value);
                            setWatchingSavedFlash(false);
                            setWatchingError(null);
                          }}
                          placeholder="What are you watching or playing?"
                          aria-label="Now watching or playing"
                          className="zine-input flex-1 min-w-0 px-2.5 py-1.5 text-[16px] sm:text-[14px] min-h-[38px]"
                        />
                        {watchingDirty && (
                          <button
                            type="submit"
                            disabled={watchingSaving}
                            className="zine-btn-sm bg-[#5A7D5B] text-[#FFFDF7] font-pixel text-[9px] px-2.5 min-h-[38px] shrink-0 whitespace-nowrap"
                          >
                            {watchingSaving ? '...' : 'SAVE'}
                          </button>
                        )}
                        {(watchingDraft.length > 0 || nowWatching.length > 0) && (
                          <button
                            type="button"
                            disabled={watchingSaving}
                            aria-label="Clear now watching"
                            onClick={() => void commitNowWatching('')}
                            className="zine-btn-sm bg-[#EFE7D4] text-[#5C554F] min-w-[36px] min-h-[38px] flex items-center justify-center shrink-0"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </form>
                      {watchingError && (
                        <p className="text-[12px] font-bold text-[#99332E]" role="alert">
                          {watchingError}
                        </p>
                      )}
                    </>
                  ) : (
                    <div className="bg-[#FFFDF7] border-2 border-[#1C1917] px-3 py-2.5">
                      {nowWatching ? (
                        <p className="text-[12px] font-bold text-[#1C1917] leading-snug break-words">
                          {nowWatching}
                        </p>
                      ) : (
                        <p className="text-[12px] text-[#6B625A] italic">
                          Nothing set right now.
                        </p>
                      )}
                    </div>
                  )}
                </section>

                {/* Section 2: Owner-only private TO-DO list (completely hidden from visitors) */}
                {isOwner && (
                  <section className="flex flex-col gap-2 pt-3 border-t-2 border-[#1C1917]/15">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-pixel text-[9px] text-[#5C554F] tracking-wider">
                        TO-DO
                      </span>
                      <span className="font-mono text-[10px] text-[#6B625A] tabular-nums">
                        {activeFull
                          ? `${MAX_ACTIVE_TODOS}/${MAX_ACTIVE_TODOS} full`
                          : todoSaving
                            ? 'Syncing…'
                            : todoState.active.length >= 40
                              ? `${todoState.active.length}/${MAX_ACTIVE_TODOS} · Synced`
                              : 'Private · Synced'}
                      </span>
                    </div>

                    {(todoLocalError || todoSyncError) && (
                      <p
                        className="text-[12px] font-bold text-[#99332E] bg-[#F2E0E0] border-2 border-[#1C1917] px-2.5 py-1.5"
                        role="alert"
                      >
                        {todoLocalError || todoSyncError}
                      </p>
                    )}

                    {/* Quick Add row */}
                    <form onSubmit={handleAddTodo} className="flex items-center gap-1.5">
                      <input
                        type="text"
                        maxLength={MAX_TODO_TEXT}
                        disabled={activeFull}
                        value={todoInput}
                        onChange={(e) => {
                          setTodoInput(e.target.value);
                          setTodoLocalError(null);
                        }}
                        placeholder={
                          activeFull
                            ? `List full (${MAX_ACTIVE_TODOS}/${MAX_ACTIVE_TODOS}) — finish a task`
                            : 'Add a task...'
                        }
                        aria-label="Add a task"
                        className="zine-input flex-1 min-w-0 px-2.5 py-1.5 text-[16px] sm:text-[14px] min-h-[38px] disabled:opacity-60"
                      />
                      <button
                        type="submit"
                        disabled={activeFull || todoInput.trim().length === 0}
                        aria-label="Add task"
                        className="zine-btn-sm bg-[#E8A849] text-[#1C1917] min-w-[38px] min-h-[38px] flex items-center justify-center shrink-0"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </form>

                    {todoState.active.length === 0 ? (
                      <p className="text-[12px] text-[#6B625A] py-2 text-center bg-[#EFE7D4]/60 border border-dashed border-[#1C1917]/25">
                        Clear list for now.
                      </p>
                    ) : (
                      <ul className="flex flex-col gap-1.5">
                        {todoState.active.map((item, idx) => {
                          const isEditing = editingTodoId === item.id;
                          return (
                            <li
                              key={item.id}
                              className={`border-2 border-[#1C1917] px-1.5 py-1 flex items-center gap-1 ${
                                item.done ? 'bg-[#EFE7D4]/80' : 'bg-[#FFFDF7]'
                              }`}
                            >
                              {/* Crisp pixel checkbox */}
                              <button
                                type="button"
                                role="checkbox"
                                aria-checked={item.done}
                                aria-label={item.done ? `Mark "${item.text}" incomplete` : `Complete "${item.text}"`}
                                onClick={() =>
                                  applyTodoUpdate((prev) => toggleTodo(prev, item.id))
                                }
                                className="min-w-[36px] min-h-[36px] flex items-center justify-center shrink-0 cursor-pointer focus-ring"
                              >
                                <span
                                  className={`w-4 h-4 border-2 border-[#1C1917] flex items-center justify-center ${
                                    item.done ? 'bg-[#5A7D5B] text-[#FFFDF7]' : 'bg-[#FFFDF7]'
                                  }`}
                                >
                                  {item.done && <Check className="w-3 h-3 stroke-[3]" />}
                                </span>
                              </button>

                              {/* Task text / inline edit */}
                              <div className="min-w-0 flex-1 py-0.5">
                                {isEditing ? (
                                  <input
                                    type="text"
                                    maxLength={MAX_TODO_TEXT}
                                    autoFocus
                                    value={editingTodoText}
                                    onChange={(e) => setEditingTodoText(e.target.value)}
                                    onBlur={() => commitEditTodo(item.id)}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') {
                                        e.preventDefault();
                                        commitEditTodo(item.id);
                                      } else if (e.key === 'Escape') {
                                        e.preventDefault();
                                        todoEditCancelRef.current = true;
                                        setEditingTodoId(null);
                                        setEditingTodoText('');
                                      }
                                    }}
                                    aria-label="Edit task"
                                    className="zine-input w-full px-1.5 py-1 text-[16px] sm:text-[13.5px] min-h-[34px]"
                                  />
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => startEditTodo(item.id, item.text)}
                                    className="w-full text-left min-h-[34px] flex flex-col justify-center cursor-pointer focus-ring rounded-sm px-0.5"
                                  >
                                    <span
                                      className={`text-[12px] leading-snug break-words ${
                                        item.done
                                          ? 'line-through text-[#6B625A] decoration-[#6B625A]/80'
                                          : 'text-[#1C1917]'
                                      }`}
                                    >
                                      {item.text}
                                    </span>
                                    {item.done && item.completedAt !== null && (
                                      <span className="font-mono text-[9.5px] text-[#6B625A]/90 leading-tight mt-0.5">
                                        {formatArchiveCountdown(item.completedAt)}
                                      </span>
                                    )}
                                  </button>
                                )}
                              </div>

                              {/* Minimal reorder + delete controls */}
                              <div className="flex items-center shrink-0">
                                <button
                                  type="button"
                                  disabled={idx === 0}
                                  aria-label={`Move "${item.text}" up`}
                                  onClick={() =>
                                    applyTodoUpdate((prev) => moveTodo(prev, idx, -1))
                                  }
                                  className="min-w-[28px] min-h-[36px] flex items-center justify-center text-[#5C554F] disabled:opacity-25 cursor-pointer disabled:cursor-default focus-ring"
                                >
                                  <ArrowUp className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={idx === todoState.active.length - 1}
                                  aria-label={`Move "${item.text}" down`}
                                  onClick={() =>
                                    applyTodoUpdate((prev) => moveTodo(prev, idx, 1))
                                  }
                                  className="min-w-[28px] min-h-[36px] flex items-center justify-center text-[#5C554F] disabled:opacity-25 cursor-pointer disabled:cursor-default focus-ring"
                                >
                                  <ArrowDown className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  aria-label={`Delete "${item.text}"`}
                                  onClick={() =>
                                    applyTodoUpdate((prev) => deleteTodo(prev, item.id))
                                  }
                                  className="min-w-[32px] min-h-[36px] flex items-center justify-center text-[#7D1F1C]/80 hover:text-[#7D1F1C] cursor-pointer focus-ring"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </section>
                )}
              </div>
            )
          )}

          {hotspot === 'music' && (
            <div className="bg-[#EFE7D4] border-2 border-[#1C1917] p-4 text-center flex flex-col gap-2">
              <p className="font-pixel text-[10px] text-[#1C1917]">USE THE SOUND SYSTEM BAR</p>
              <p className="text-[12px] text-[#4E4944] leading-snug">
                Tap <strong>MIXER</strong> at the bottom of the screen to adjust Radio and Room Sounds.
              </p>
            </div>
          )}

          {hotspot === 'shelf' && (() => {
            const currentDecor = normalizeShelfDecor(unit.shelfDecor);
            const placedDecorOptions = currentDecor
              .map((id) => SHELF_DECOR_OPTIONS.find((opt) => opt.id === id))
              .filter((opt): opt is (typeof SHELF_DECOR_OPTIONS)[number] => Boolean(opt));
            const atDecorLimit = currentDecor.length >= MAX_SHELF_DECOR;

            return (
              <div className="flex flex-col gap-3">
                {/* 2-tab bar for owners (Books / Decor) */}
                {isOwner && (
                  <div className="grid grid-cols-2 gap-1.5" role="tablist" aria-label="Bookshelf sections">
                    <button
                      type="button"
                      role="tab"
                      aria-selected={shelfTab === 'books'}
                      onClick={() => {
                        setShelfTab('books');
                        setCrudError(null);
                      }}
                      className={`font-pixel text-[9px] min-h-[36px] border-2 border-[#1C1917] whitespace-nowrap cursor-pointer ${
                        shelfTab === 'books' ? 'bg-[#FFE194]' : 'bg-[#EFE7D4] text-[#5C554F]'
                      }`}
                    >
                      BOOKS ({unit.shelf.length}/4)
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={shelfTab === 'decor'}
                      onClick={() => {
                        setShelfTab('decor');
                        setEditingIndex(null);
                        setCrudError(null);
                      }}
                      className={`font-pixel text-[9px] min-h-[36px] border-2 border-[#1C1917] whitespace-nowrap cursor-pointer ${
                        shelfTab === 'decor' ? 'bg-[#FFE194]' : 'bg-[#EFE7D4] text-[#5C554F]'
                      }`}
                    >
                      DECOR ({currentDecor.length}/{MAX_SHELF_DECOR})
                    </button>
                  </div>
                )}

                {(!isOwner || shelfTab === 'books') && (
                  <>
                    {/* Count + Add bar */}
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-pixel text-[10px] text-[#5C554F] tabular-nums">
                        {unit.shelf.length >= 4 && isOwner
                          ? '4 / 4 full — remove one to add'
                          : `${unit.shelf.length} / 4 PICKS`}
                      </span>
                      {isOwner && editingIndex === null && unit.shelf.length < 4 && (
                        <button
                          type="button"
                          disabled={crudBusy}
                          onClick={startAddShelf}
                          className="zine-btn-sm bg-[#E8A849] text-[#1C1917] font-pixel text-[10px] px-2.5 min-h-[38px] inline-flex items-center gap-1 shrink-0"
                        >
                          <Plus className="w-3.5 h-3.5" /> ADD PICK
                        </button>
                      )}
                    </div>

                    {/* Inline Add / Edit Form anchored at top */}
                    {isOwner && editingIndex !== null && (
                      <form
                        onSubmit={submitShelf}
                        className="bg-[#EFE7D4] zine-card-sm p-3 flex flex-col gap-2.5"
                      >
                        <p className="font-pixel text-[9px] text-[#5C554F]">
                          {editingIndex === 'new' ? 'NEW PICK' : 'EDIT PICK'}
                        </p>
                        <input
                          type="text"
                          maxLength={40}
                          autoFocus
                          value={shelfTitle}
                          onChange={(e) => {
                            setShelfTitle(e.target.value);
                            setCrudError(null);
                          }}
                          placeholder="Title"
                          className="zine-input w-full px-2.5 py-2 text-[16px] sm:text-[15px] min-h-[42px]"
                        />
                        <div className="grid grid-cols-4 gap-1.5">
                          {SHELF_KINDS.map((k) => (
                            <button
                              key={k}
                              type="button"
                              onClick={() => {
                                setShelfKind(k);
                              }}
                              className={`font-pixel text-[9px] min-h-[36px] border-2 border-[#1C1917] ${
                                shelfKind === k ? 'bg-[#FFE194]' : 'bg-[#FFFDF7]'
                              }`}
                            >
                              {k}
                            </button>
                          ))}
                        </div>
                        <div className="flex items-center justify-between gap-2 bg-[#FFFDF7] border-2 border-[#1C1917] px-2.5 py-1.5">
                          <span className="font-pixel text-[9px] text-[#5C554F]">RATING</span>
                          <div className="flex items-center gap-1">
                            {[1, 2, 3, 4, 5].map((n) => (
                              <button
                                key={n}
                                type="button"
                                aria-label={`Rate ${n} out of 5`}
                                onClick={() => {
                                  setShelfRating(n);
                                }}
                                className="p-1 min-w-[36px] min-h-[36px] flex items-center justify-center"
                              >
                                <PixelStar filled={n <= shelfRating} size={20} />
                              </button>
                            ))}
                          </div>
                        </div>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            disabled={crudBusy}
                            onClick={cancelInlineEdit}
                            className="zine-btn-sm bg-[#F6F1E3] font-pixel text-[10px] min-h-[42px] px-3 flex-1"
                          >
                            CANCEL
                          </button>
                          <button
                            type="submit"
                            disabled={crudBusy}
                            className="zine-btn-sm bg-[#5A7D5B] text-[#FFFDF7] font-pixel text-[10px] min-h-[42px] px-3 flex-1"
                          >
                            {crudBusy ? 'SAVING...' : 'SAVE'}
                          </button>
                        </div>
                      </form>
                    )}

                    {unit.shelf.length === 0 ? (
                      editingIndex === null && (
                        <div className="bg-[#EFE7D4] border-2 border-[#1C1917] p-4 text-center">
                          <p className="text-[12px] text-[#4E4944]">
                            {isOwner ? 'The bookshelf is empty.' : 'No books, films, or shows shelved yet.'}
                          </p>
                        </div>
                      )
                    ) : (
                      unit.shelf.map((s, idx) => (
                        <div
                          key={`${s.title}-${idx}`}
                          className={`zine-card-sm p-3 ${editingIndex === idx ? 'bg-[#FAF0CA]' : 'bg-[#FFFDF7]'}`}
                        >
                          <div className="flex items-start justify-between gap-2 mb-1.5">
                            <p className="font-bold text-[12px] leading-snug break-words flex-1">{s.title}</p>
                            <span className="font-pixel text-[9px] text-[#4E4944] bg-[#EFE7D4] border border-[#1C1917] px-1.5 py-0.5 shrink-0">
                              {s.kind}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1" aria-label={`${s.rating} out of 5 stars`}>
                              {[1, 2, 3, 4, 5].map((n) => (
                                <PixelStar key={n} filled={n <= s.rating} size={17} />
                              ))}
                            </div>
                            {isOwner && (
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  disabled={crudBusy}
                                  aria-label={`Edit ${s.title}`}
                                  onClick={() => startEditShelf(idx)}
                                  className="zine-btn-sm bg-[#EFE7D4] min-w-[36px] min-h-[36px] flex items-center justify-center"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={crudBusy}
                                  aria-label={`Delete ${s.title}`}
                                  onClick={() => deleteShelf(idx)}
                                  className="zine-btn-sm bg-[#F2E0E0] text-[#7D1F1C] min-w-[36px] min-h-[36px] flex items-center justify-center"
                                >
                                  <X className="w-4 h-4" />
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      ))
                    )}

                    {/* Visitor read-only view of placed decor sprites */}
                    {!isOwner && placedDecorOptions.length > 0 && (
                      <div className="pt-2 border-t border-[#1C1917]/20 flex flex-col gap-2">
                        <span className="font-pixel text-[9px] text-[#5C554F]">ON THE SHELF</span>
                        <div className="flex items-end gap-3 bg-[#EFE7D4] border-2 border-[#1C1917] p-3">
                          {placedDecorOptions.map((opt) => (
                            <div key={opt.id} className="flex flex-col items-center gap-1">
                              <ShelfDecorSprite decorId={opt.id} />
                              <span className="font-pixel text-[8px] text-[#4E4944]">{opt.label}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </>
                )}

                {isOwner && shelfTab === 'decor' && (
                  <div className="flex flex-col gap-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-pixel text-[10px] text-[#5C554F] tabular-nums">
                        Selected ({currentDecor.length}/{MAX_SHELF_DECOR})
                      </span>
                      {currentDecor.length > 0 && (
                        <button
                          type="button"
                          disabled={decorBusy}
                          onClick={() => saveDecorSelection([])}
                          className="zine-btn-sm bg-[#F2E0E0] text-[#7D1F1C] font-pixel text-[9px] px-2.5 min-h-[36px] shrink-0"
                        >
                          CLEAR
                        </button>
                      )}
                    </div>

                    {atDecorLimit && (
                      <p className="text-[12px] text-[#5C554F] bg-[#EFE7D4] border border-[#1C1917]/30 px-2.5 py-1.5 leading-snug">
                        Remove one to swap
                      </p>
                    )}

                    {SHELF_DECOR_OPTIONS.length === 0 ? (
                      <div className="bg-[#EFE7D4] border-2 border-[#1C1917] p-4 text-center">
                        <p className="text-[12px] text-[#4E4944]">More shelf items coming soon</p>
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                        {SHELF_DECOR_OPTIONS.map((opt) => {
                          const selected = currentDecor.includes(opt.id);
                          const disabled = decorBusy || (!selected && atDecorLimit);
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              disabled={disabled}
                              onClick={() => toggleDecor(opt.id)}
                              aria-pressed={selected}
                              className={`relative min-h-[68px] p-2 border-2 border-[#1C1917] flex flex-col items-center justify-center gap-1.5 transition-colors ${
                                selected
                                  ? 'bg-[#FFE194] shadow-[2px_2px_0_#1C1917]'
                                  : disabled
                                  ? 'bg-[#EFE7D4]/60 opacity-55 cursor-not-allowed'
                                  : 'bg-[#FFFDF7] hover:bg-[#FAF0CA] cursor-pointer'
                              }`}
                            >
                              {selected && (
                                <span
                                  className="absolute top-1 right-1 w-4 h-4 bg-[#1C1917] text-[#FFE194] flex items-center justify-center"
                                  aria-hidden="true"
                                >
                                  <Check className="w-3 h-3" />
                                </span>
                              )}
                              <div className="h-[44px] flex items-end justify-center">
                                <ShelfDecorSprite decorId={opt.id} />
                              </div>
                              <span className="font-pixel text-[8px] text-[#1C1917] text-center leading-tight">
                                {opt.label}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })()}

          {hotspot === 'window' && (() => {
            const useCustomPreviewSkyline =
              SPRITE_MANIFEST.skyline_base.enabled && SPRITE_MANIFEST.skyline_lights.enabled;

            return (
            <div className="flex flex-col gap-3.5">
              {useCustomPreviewSkyline ? (
                <div className="relative w-[260px] max-w-full mx-auto border-[3px] border-[#A95A32] bg-[#A95A32] overflow-hidden">
                  {/* Exact 254×112 inner glass opening (2× native skyline width 127×2 = 254px) */}
                  <div className="relative w-full h-[112px] overflow-hidden">
                    <SkyBackdrop
                      mode={atmosphere}
                      timeOfDay={timeOfDay}
                      weather={weather}
                      compact
                      insideWindow
                      useCustomSkyline
                    />
                  </div>
                  {/* Matching bottom wood sill rail (#C9754A flush beneath glass & skyline) */}
                  <div className="w-full h-[10px] bg-[#C9754A]" aria-hidden="true" />
                  {/* SNOW sill drift reusing rooftop parapet_snow.png with dusk/night masked tint */}
                  {weather === 'snow' && (
                    <WindowSnowSill
                      timeOfDay={timeOfDay}
                      className="pointer-events-none absolute inset-x-0 z-[11]"
                      style={{ bottom: '8px' }}
                    />
                  )}
                  {unit.pet !== 'none' && (
                    <div className="absolute bottom-[10px] right-3 z-30 flex flex-col items-center">
                      <PetSprite pet={unit.pet} size={64} />
                      <span
                        className="w-12 h-[4px] -mt-[3px] bg-[#1C1917]/25 pointer-events-none"
                        aria-hidden="true"
                      />
                    </div>
                  )}
                </div>
              ) : (
                <div className="relative h-[126px] border-2 border-[#1C1917] overflow-hidden">
                  <SkyBackdrop
                    mode={atmosphere}
                    timeOfDay={timeOfDay}
                    weather={weather}
                    compact
                    insideWindow
                  />
                  {/* Pixel window panes */}
                  <div className="absolute inset-0 pointer-events-none border-4 border-[#F6F1E3]/15">
                    <div className="absolute left-1/2 top-0 bottom-0 w-1 -translate-x-1/2 bg-[#1C1917]" />
                    <div className="absolute top-1/2 left-0 right-0 h-1 -translate-y-1/2 bg-[#1C1917]" />
                  </div>
                  {unit.pet !== 'none' && (
                    <div className="absolute bottom-2 right-4 z-10 flex flex-col items-center">
                      <PetSprite pet={unit.pet} size={64} />
                      <span
                        className="w-12 h-[4px] -mt-[3px] bg-[#1C1917]/25 pointer-events-none"
                        aria-hidden="true"
                      />
                    </div>
                  )}
                </div>
              )}

              {isOwner ? (
                <>
                  {/* Door Status editor */}
                  <div className="bg-[#FFFDF7] zine-card-sm p-3 flex flex-col gap-2.5">
                    <p className="font-pixel text-[10px] text-[#5C554F]">DOOR STATUS</p>
                    <div className="flex flex-wrap gap-1.5">
                      {STATUS_PRESETS.map((preset) => {
                        const active = unit.status === preset;
                        return (
                          <button
                            key={preset}
                            type="button"
                            disabled={crudBusy}
                            onClick={() => saveStatus(preset)}
                            className={`border-2 border-[#1C1917] px-2 py-1 text-[12px] font-bold min-h-[36px] ${
                              active ? 'bg-[#FFE194]' : 'bg-[#EFE7D4]'
                            }`}
                          >
                            {preset}
                          </button>
                        );
                      })}
                    </div>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        saveStatus(statusInput);
                      }}
                      className="flex gap-2"
                    >
                      <input
                        type="text"
                        maxLength={24}
                        value={statusInput}
                        onChange={(e) => setStatusInput(e.target.value)}
                        placeholder="Custom status..."
                        className="zine-input flex-1 px-2.5 py-1.5 text-[16px] sm:text-[14px] min-h-[40px] min-w-0"
                      />
                      <button
                        type="submit"
                        disabled={crudBusy}
                        className="zine-btn-sm bg-[#5A7D5B] text-[#FFFDF7] font-pixel text-[10px] px-3 min-h-[40px] shrink-0"
                      >
                        SAVE
                      </button>
                    </form>
                  </div>

                  {/* 14 Corner Companion picker grouped cleanly */}
                  <div className="bg-[#FFFDF7] zine-card-sm p-3 flex flex-col gap-3">
                    <div>
                      <p className="font-pixel text-[9px] text-[#5C554F] mb-1.5">CRITTERS ({critters.length})</p>
                      <div className="grid grid-cols-3 gap-1.5">
                        {critters.map((opt) => {
                          const active = currentPet === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              disabled={crudBusy}
                              onClick={() => savePet(opt.id)}
                              className={`border-2 border-[#1C1917] p-1.5 flex flex-col items-center justify-center gap-1 min-h-[64px] ${
                                active ? 'bg-[#FFE194] shadow-[2px_2px_0_#1C1917]' : 'bg-[#EFE7D4]'
                              }`}
                            >
                              <PetSprite pet={opt.id} size={32} />
                              <span className="text-[10px] font-bold leading-tight text-center truncate w-full">
                                {opt.shortLabel}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="border-t border-[#1C1917]/20 pt-2.5">
                      <p className="font-pixel text-[9px] text-[#5C554F] mb-1.5">DESK BUDDIES (5)</p>
                      <div className="grid grid-cols-3 gap-1.5">
                        {buddies.map((opt) => {
                          const active = currentPet === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              disabled={crudBusy}
                              onClick={() => savePet(opt.id)}
                              className={`border-2 border-[#1C1917] p-1.5 flex flex-col items-center justify-center gap-1 min-h-[64px] ${
                                active ? 'bg-[#FFE194] shadow-[2px_2px_0_#1C1917]' : 'bg-[#EFE7D4]'
                              }`}
                            >
                              <PetSprite pet={opt.id} size={32} />
                              <span className="text-[10px] font-bold leading-tight text-center truncate w-full">
                                {opt.shortLabel}
                              </span>
                            </button>
                          );
                        })}
                        {noneOpt && (
                          <button
                            type="button"
                            disabled={crudBusy}
                            onClick={() => savePet(noneOpt.id)}
                            className={`border-2 border-[#1C1917] p-1.5 flex flex-col items-center justify-center gap-1 min-h-[64px] ${
                              currentPet === 'none'
                                ? 'bg-[#FFE194] shadow-[2px_2px_0_#1C1917]'
                                : 'bg-[#EFE7D4]'
                            }`}
                          >
                            <span className="font-pixel text-[11px] py-1">Ø</span>
                            <span className="text-[10px] font-bold leading-tight text-center">
                              None
                            </span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="bg-[#FFFDF7] zine-card-sm p-3">
                      <p className="font-pixel text-[9px] text-[#6B625A] mb-1">COMPANION</p>
                      <p className="text-[12px] font-bold">{petLabel}</p>
                    </div>
                    <div className="bg-[#FFFDF7] zine-card-sm p-3">
                      <p className="font-pixel text-[9px] text-[#6B625A] mb-1">OUTSIDE</p>
                      <p className="text-[12px] font-bold">{formatAtmosphereBadge(timeOfDay, weather)}</p>
                    </div>
                  </div>

                  <div className="bg-[#FFFDF7] zine-card-sm p-3">
                    <p className="font-pixel text-[9px] text-[#6B625A] mb-1">DOOR STATUS</p>
                    <p className="text-[12px] font-bold">{unit.status || 'No status posted'}</p>
                  </div>
                </>
              )}
            </div>
            );
          })()}

          {hotspot === 'door' && !isOwner && (
            <div className="flex flex-col gap-4">
              {/* Door tarot fortune card */}
              <div className="bg-[#FFFDF7] zine-card-sm p-3.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  {/* Stacked miniature blind-draw deck preview */}
                  <div
                    className="relative w-[42px] h-[48px] shrink-0 select-none"
                    aria-hidden="true"
                  >
                    <span className="block absolute left-[2px] top-[5px] w-[24px] h-[38px] bg-[#3E352E] border-2 border-[#1C1917] -rotate-6 shadow-[1px_1px_0px_#1C1917]" />
                    <span className="block absolute left-[15px] top-[5px] w-[24px] h-[38px] bg-[#4A3B2D] border-2 border-[#1C1917] rotate-6 shadow-[1px_1px_0px_#1C1917]" />
                    <span className="absolute left-[9px] top-[2px] w-[24px] h-[38px] bg-[#2A241E] border-2 border-[#1C1917] shadow-[1px_1px_0px_#1C1917] flex items-center justify-center">
                      <span className="w-[16px] h-[30px] border border-[#FFE194]/80 flex items-center justify-center font-pixel text-[10px] text-[#FFE194] leading-none">
                        ?
                      </span>
                    </span>
                  </div>
                  <div className="min-w-0">
                    <p className="font-pixel text-[10px] text-[#6B625A]">DOOR TAROT</p>
                    <p className="text-[12px] text-[#3E3934] leading-snug mt-0.5">
                      Leave a random tarot fortune on their door.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={stampBusy}
                  onClick={onLeaveStamp}
                  className="zine-btn bg-[#E8A849] text-[#1C1917] font-pixel text-[10px] px-3 min-h-[48px] shrink-0 whitespace-nowrap inline-flex items-center gap-1.5"
                >
                  <Stamp className="w-4 h-4 shrink-0" />
                  <span>{stampBusy ? 'DRAWING...' : 'LEAVE TAROT'}</span>
                </button>
              </div>

              {/* Strictly private note form */}
              <form onSubmit={handleSendNote} className="bg-[#EFE7D4] zine-card-sm p-3.5 flex flex-col gap-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <PixelEnvelope size={16} hasUnread />
                    <span className="font-pixel text-[10px]">SLIP UNDER DOOR</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setPromptIdx((i) => (i + 1) % NOTE_PROMPTS.length);
                    }}
                    className="inline-flex items-center gap-1 font-pixel text-[9px] text-[#4E4944] hover:text-[#1C1917] min-h-[36px] px-1"
                    title="Swap prompt"
                  >
                    <RefreshCw className="w-3 h-3" /> PROMPT
                  </button>
                </div>

                <p className="text-[12px] italic text-[#3E3934]">{currentPrompt}</p>

                <textarea
                  rows={3}
                  maxLength={140}
                  value={noteBody}
                  onChange={(e) => {
                    setNoteBody(e.target.value);
                    setNoteError(null);
                  }}
                  placeholder="Only the tenant can read this..."
                  className="zine-input w-full p-2.5 text-[16px] sm:text-[15px] resize-none"
                />

                <div className="flex items-center justify-between text-[12px] text-[#5C554F]">
                  <span>Strictly private</span>
                  <span className="tabular-nums">{noteBody.length}/140</span>
                </div>

                {noteError && (
                  <p className="text-[12px] text-[#A32F2B] font-bold whitespace-pre-wrap break-all overflow-x-auto" role="alert">
                    {noteError}
                  </p>
                )}

                {sentSuccess && (
                  <p className="text-[12px] text-[#2D5940] font-bold flex items-center gap-1">
                    <Check className="w-4 h-4" /> Slipped under {unit.unitId}&apos;s door.
                  </p>
                )}

                <button
                  type="submit"
                  disabled={sending}
                  className="zine-btn bg-[#2D5D9B] text-[#FFFDF7] font-pixel text-[11px] min-h-[48px] w-full"
                >
                  {sending ? 'SLIPPING...' : 'SLIP UNDER DOOR'}
                </button>
              </form>
            </div>
          )}

          {hotspot === 'door' && isOwner && (
            <div className="flex flex-col gap-3">
              {/* Inbox / Tarot / Voice / Sent segmented tabs */}
              <div className="grid grid-cols-4 gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setMailTab('inbox');
                  }}
                  className={`zine-btn-sm font-pixel text-[7.5px] min-[380px]:text-[8.5px] min-h-[36px] px-0.5 whitespace-nowrap flex items-center justify-center gap-1 ${
                    mailTab === 'inbox' ? 'bg-[#FFE194]' : 'bg-[#EFE7D4]'
                  }`}
                >
                  {unreadCount > 0 && (
                    <span className="w-1.5 h-1.5 bg-[#D9534F] border border-[#1C1917] shrink-0" aria-hidden="true" />
                  )}
                  <span>MAIL {myRoomInbox.length}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMailTab('stamps');
                    onMarkStampsSeen?.();
                  }}
                  className={`zine-btn-sm font-pixel text-[7.5px] min-[380px]:text-[8.5px] min-h-[36px] px-0.5 whitespace-nowrap flex items-center justify-center gap-1 ${
                    mailTab === 'stamps' ? 'bg-[#FFE194]' : 'bg-[#EFE7D4]'
                  }`}
                >
                  {hasUnreadStamps && (
                    <span className="w-1.5 h-1.5 bg-[#D9534F] border border-[#1C1917] shrink-0" aria-hidden="true" />
                  )}
                  <span>TAROT {stamps.length}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMailTab('voice');
                  }}
                  className={`zine-btn-sm font-pixel text-[7.5px] min-[380px]:text-[8.5px] min-h-[36px] px-0.5 whitespace-nowrap flex items-center justify-center gap-1 ${
                    mailTab === 'voice' ? 'bg-[#FFE194]' : 'bg-[#EFE7D4]'
                  }`}
                >
                  {displayedVoiceUnread > 0 && (
                    <span className="w-1.5 h-1.5 bg-[#D9534F] border border-[#1C1917] shrink-0" aria-hidden="true" />
                  )}
                  <span>VOICE {displayedVoiceTotal}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMailTab('sent');
                  }}
                  className={`zine-btn-sm font-pixel text-[7.5px] min-[380px]:text-[8.5px] min-h-[36px] px-0.5 whitespace-nowrap flex items-center justify-center gap-1 ${
                    mailTab === 'sent' ? 'bg-[#FFE194]' : 'bg-[#EFE7D4]'
                  }`}
                >
                  <span>SENT {sentNotes.length}</span>
                </button>
              </div>

              {mailTab !== 'stamps' && mailTab !== 'voice' && (
                <p className="text-[12px] text-[#5C554F]">
                  Private mail is visible only to you and the sender.
                </p>
              )}

              {mailTab === 'inbox' && (
                myRoomInbox.length === 0 ? (
                  <div className="bg-[#EFE7D4] border-2 border-[#1C1917] p-5 text-center text-[12px] text-[#4E4944]">
                    No notes under your door yet.
                  </div>
                ) : (
                  <div className="flex flex-col gap-2.5">
                    {myRoomInbox.map((note) => {
                      const rentBill = parseRentBill(note);
                      const draftAns = rentDraftAns[note.id] || '';
                      const payErr = rentPayError[note.id];
                      const paying = rentPayingId === note.id;

                      if (rentBill) {
                        const landlordUnit =
                          units?.find((u) => u.occupied && u.ownerUid === note.authorUid) || null;
                        const matchedSent = getRentPaidNote(note, sentNotes);
                        const optimisticText = optimisticPaidBills[note.id] || '';
                        const paidText =
                          (note.rentStatus === 'paid' && note.rentAnswer?.trim()) ||
                          matchedSent?.text ||
                          optimisticText;
                        const isPaid =
                          note.rentStatus === 'paid' ||
                          Boolean(matchedSent) ||
                          Boolean(optimisticText);
                        const isHidden = Boolean(hiddenBills[note.id]);
                        const weekNum = getRentBillWeekNumber(note.createdAt);
                        const billDate = formatRentBillDate(note.createdAt);
                        const breakdown = buildRentBillBreakdown(getRentBillSeed(note));
                        const hiddenKey = getRentHiddenKey(towerId, unit.unitId, note.id);
                        const paidKey = getRentPaidKey(towerId, unit.unitId, note.id);

                        if (isHidden) {
                          return (
                            <button
                              key={note.id}
                              type="button"
                              onClick={() => {
                                setHiddenBills((prev) => ({ ...prev, [note.id]: false }));
                                writeLocalFlag(hiddenKey, false);
                              }}
                              className="w-full min-h-[36px] border-2 border-dashed border-[#1C1917]/60 bg-[#F6F1E3] hover:bg-[#EFE7D4] px-2.5 py-1.5 flex items-center justify-between gap-2 text-left cursor-pointer"
                            >
                              <span className="font-pixel text-[8px] text-[#5C554F] truncate">
                                ▸ RENT BILL · WK {weekNum} · {isPaid ? 'PAID' : 'UNPAID'}
                              </span>
                              <span className="font-pixel text-[7.5px] text-[#1C1917] underline shrink-0">
                                SHOW
                              </span>
                            </button>
                          );
                        }

                        return (
                          <div
                            key={note.id}
                            className={`border-2 border-dashed border-[#1C1917]/75 px-3 py-2.5 flex flex-col gap-2 ${
                              isPaid ? 'bg-[#EFF4E8]' : 'bg-[#FAF4E4]'
                            }`}
                            aria-label={`Rent bill week ${weekNum}`}
                          >
                            {/* Receipt Header */}
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  {!note.isRead && !isPaid && (
                                    <span
                                      className="w-2 h-2 bg-[#D9534F] border border-[#1C1917] shrink-0"
                                      title="Unread"
                                    />
                                  )}
                                  <span className="font-pixel text-[8px] text-[#1C1917] inline-flex items-center gap-1">
                                    <Receipt className="w-3 h-3 shrink-0" />
                                    RENT BILL · WK {weekNum}
                                  </span>
                                  <span
                                    className={`font-pixel text-[7px] px-1.5 py-[2px] border border-[#1C1917] whitespace-nowrap ${
                                      isPaid
                                        ? 'bg-[#DCE5CE] text-[#1C1917]'
                                        : 'bg-[#FFE194] text-[#1C1917]'
                                    }`}
                                  >
                                    {isPaid ? 'PAID' : 'UNPAID'}
                                  </span>
                                </div>
                                <p className="text-[12px] text-[#5C554F] mt-0.5 tabular-nums">
                                  {billDate} · From {note.authorName}
                                  {landlordUnit ? ` · Unit ${landlordUnit.unitId}` : ''}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  setHiddenBills((prev) => ({ ...prev, [note.id]: true }));
                                  writeLocalFlag(hiddenKey, true);
                                }}
                                className="shrink-0 font-pixel text-[7.5px] px-2 min-h-[36px] border border-[#1C1917]/60 bg-[#FFFDF7] hover:bg-[#EFE7D4] text-[#5C554F] cursor-pointer"
                              >
                                HIDE
                              </button>
                            </div>

                            {/* Landlord's actual rent-slip message */}
                            <p className="text-[12px] leading-snug text-[#1C1917] break-words">
                              {rentBill.message}
                            </p>

                            {/* Deterministic playful fake-cost breakdown */}
                            <div className="border-t border-dashed border-[#1C1917]/35 pt-1.5 flex flex-col gap-0.5 font-mono text-[11.5px] text-[#3E3934]">
                              {breakdown.items.map((item) => (
                                <div key={item.label} className="flex items-baseline justify-between gap-3">
                                  <span className="truncate">{item.label}</span>
                                  <span className="tabular-nums shrink-0">{item.amount} coins</span>
                                </div>
                              ))}
                              <div className="border-t border-dashed border-[#1C1917]/35 mt-1 pt-1 flex items-baseline justify-between gap-3 font-bold text-[#1C1917]">
                                <span>TOTAL</span>
                                <span className="tabular-nums shrink-0">{breakdown.total} coins</span>
                              </div>
                              <p className="font-sans text-[10.5px] italic text-[#6B625A] mt-0.5">
                                Just for show — pay with 1 rec below.
                              </p>
                            </div>

                            {/* Inline payment area (no VISIT button on rent bills) */}
                            {isPaid ? (
                              <div className="border border-[#5A7D5B]/60 bg-[#FFFDF7] px-2.5 py-2 flex items-start gap-1.5">
                                <Check className="w-3.5 h-3.5 text-[#3F6340] shrink-0 mt-0.5" />
                                <p className="text-[12px] leading-snug text-[#2F4A30] break-words">
                                  <span className="font-pixel text-[7.5px] mr-1">PAID WITH:</span>
                                  &ldquo;{paidText}&rdquo;
                                </p>
                              </div>
                            ) : !landlordUnit ? (
                              <p className="text-[12px] italic text-[#6B625A] border-t border-dashed border-[#1C1917]/25 pt-1.5">
                                Landlord moved out — bill waived.
                              </p>
                            ) : (
                              <form
                                onSubmit={async (e) => {
                                  e.preventDefault();
                                  if (!onPayRent) return;
                                  const trimmed = draftAns.trim().slice(0, RENT_PAYMENT_MAX_LENGTH);
                                  if (!trimmed) return;
                                  setRentPayError((prev) => ({ ...prev, [note.id]: '' }));
                                  setRentPayingId(note.id);
                                  try {
                                    await onPayRent(note, trimmed, landlordUnit);
                                    writeLocalString(paidKey, trimmed);
                                    setOptimisticPaidBills((prev) => ({
                                      ...prev,
                                      [note.id]: trimmed,
                                    }));
                                    setRentDraftAns((prev) => ({ ...prev, [note.id]: '' }));
                                    if (note.kind !== 'rent' && !note.isRead) {
                                      await onMarkRead(note);
                                    }
                                  } catch (err) {
                                    setRentPayError((prev) => ({
                                      ...prev,
                                      [note.id]:
                                        err instanceof Error ? err.message : 'Could not pay bill.',
                                    }));
                                  } finally {
                                    setRentPayingId(null);
                                  }
                                }}
                                className="flex flex-col gap-1.5 border-t border-dashed border-[#1C1917]/30 pt-2"
                              >
                                <label
                                  htmlFor={`rent-pay-${note.id}`}
                                  className="font-pixel text-[7.5px] text-[#5C554F] uppercase"
                                >
                                  PAY WITH A REC
                                </label>
                                <div className="flex items-stretch gap-1.5">
                                  <input
                                    id={`rent-pay-${note.id}`}
                                    type="text"
                                    maxLength={RENT_PAYMENT_MAX_LENGTH}
                                    value={draftAns}
                                    onChange={(e) => {
                                      setRentDraftAns((prev) => ({
                                        ...prev,
                                        [note.id]: e.target.value,
                                      }));
                                      if (payErr) {
                                        setRentPayError((prev) => ({ ...prev, [note.id]: '' }));
                                      }
                                    }}
                                    placeholder="Movie, game, song or other rec..."
                                    className="zine-input flex-1 min-w-0 px-2.5 py-1.5 text-base sm:text-xs min-h-[38px]"
                                  />
                                  <button
                                    type="submit"
                                    disabled={paying || !draftAns.trim()}
                                    className="zine-btn-sm bg-[#1C1917] text-[#FFE194] font-pixel text-[8px] px-2.5 min-h-[38px] whitespace-nowrap shrink-0 disabled:opacity-45"
                                  >
                                    {paying ? '...' : 'PAY BILL'}
                                  </button>
                                </div>
                                {payErr && (
                                  <p
                                    className="text-[12px] font-bold text-[#99332E] bg-[#F2E0E0] border border-[#1C1917] p-1.5 whitespace-pre-wrap break-all overflow-x-auto"
                                    role="alert"
                                  >
                                    {payErr}
                                  </p>
                                )}
                              </form>
                            )}

                            {/* Footer controls: Mark Read/Unread + Delete */}
                            <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-dashed border-[#1C1917]/25">
                              <button
                                type="button"
                                onClick={() => onMarkRead(note)}
                                className="font-pixel text-[9px] underline min-h-[36px] px-1 text-[#3E3934] cursor-pointer"
                              >
                                {note.isRead ? 'MARK UNREAD' : 'MARK READ'}
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteNote(note.id)}
                                aria-label="Delete bill"
                                className="zine-btn-sm bg-[#F2E0E0] text-[#7D1F1C] min-w-[36px] min-h-[36px] flex items-center justify-center"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        );
                      }

                      // Ordinary neighbor note (and incoming RENT PAID replies)
                      const rentPayment = parseRentPayment(note);
                      const isWaitlist = note.prompt === WAITLIST_PROMPT;

                      let senderUnit: Unit | null = null;
                      if (!isWaitlist && units && onVisitSender) {
                        const byUid = units.find(
                          (u) => u.occupied && u.ownerUid === note.authorUid
                        );
                        if (byUid) {
                          senderUnit = byUid;
                        } else if (note.authorName.trim()) {
                          const targetName = note.authorName.trim().toLowerCase();
                          senderUnit =
                            units.find(
                              (u) => u.occupied && u.ownerName.trim().toLowerCase() === targetName
                            ) || null;
                        }
                        if (senderUnit && senderUnit.unitId === unit.unitId) {
                          senderUnit = null;
                        }
                      }

                      return (
                        <div
                          key={note.id}
                          className={`zine-card-sm p-3 ${
                            rentPayment
                              ? note.isRead
                                ? 'bg-[#F4F8EE]'
                                : 'bg-[#EDF4E7]'
                              : isWaitlist
                              ? note.isRead
                                ? 'bg-[#F5F2EB]'
                                : 'bg-[#EAE6DC]'
                              : note.isRead
                              ? 'bg-[#FFFDF7]'
                              : 'bg-[#FAF0CA]'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2 mb-1">
                            <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                              {rentPayment && (
                                <span className="font-pixel text-[7.5px] bg-[#DCE5CE] text-[#1C1917] border border-[#1C1917] px-1.5 py-0.5 shrink-0 whitespace-nowrap">
                                  RENT PAID
                                </span>
                              )}
                              {isWaitlist && (
                                <span className="font-pixel text-[8px] bg-[#D8D3C8] text-[#1C1917] border border-[#1C1917] px-1.5 py-0.5 shrink-0 whitespace-nowrap">
                                  NO VACANCIES · WAITLIST
                                </span>
                              )}
                              {!note.isRead && (
                                <span className="w-2.5 h-2.5 bg-[#D9534F] border border-[#1C1917] shrink-0" title="Unread" />
                              )}
                              {!isWaitlist && (
                                <span className="font-bold text-[12px] truncate">{note.authorName}</span>
                              )}
                            </div>
                            <span className="text-[12px] text-[#5C554F] shrink-0 whitespace-nowrap pt-0.5">
                              {formatMessageTimestamp(note.createdAt)}
                            </span>
                          </div>

                          {!rentPayment && !isWaitlist && note.prompt && (
                            <p className="text-[12px] italic text-[#5C554F] mb-1">{note.prompt}</p>
                          )}

                          <p className={`text-[12px] leading-snug mb-2 break-words ${isWaitlist ? 'font-bold' : ''}`}>
                            {rentPayment ? rentPayment.text : note.body}
                          </p>

                          <div className="flex items-center justify-between gap-2 flex-wrap pt-1.5 border-t border-[#1C1917]/20">
                            <button
                              type="button"
                              onClick={() => onMarkRead(note)}
                              className="font-pixel text-[10px] underline min-h-[38px] px-1"
                            >
                              {note.isRead ? 'MARK UNREAD' : 'MARK READ'}
                            </button>
                            <div className="flex items-center gap-1.5 shrink-0">
                              {senderUnit && onVisitSender && (
                                <button
                                  type="button"
                                  onClick={() => onVisitSender(senderUnit!)}
                                  className="zine-btn-sm bg-[#FFE194] text-[#1C1917] font-pixel text-[9px] px-2 min-h-[38px] whitespace-nowrap inline-flex items-center"
                                >
                                  VISIT {senderUnit.unitId} →
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => onDeleteNote(note.id)}
                                aria-label="Delete note"
                                className="zine-btn-sm bg-[#F2E0E0] text-[#7D1F1C] min-w-[40px] min-h-[40px] flex items-center justify-center"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )
              )}

              {mailTab === 'stamps' && (() => {
                const visibleStamps = filterActiveStamps(stamps, unit.claimedAt);
                const totalVisits = visibleStamps.reduce((sum, s) => sum + s.visits, 0);
                const collectedCardKeys = new Set(
                  visibleStamps.map((s) => getStampCardByKey(s.stampId).key)
                );
                const collectedCount = collectedCardKeys.size;
                const resolveVisitorUnit = (stamp: UnitStamp): Unit | null => {
                  if (!units) return null;
                  let found = units.find((u) => u.occupied && u.ownerUid === stamp.byUid) || null;
                  if (!found && stamp.byName.trim()) {
                    const targetName = stamp.byName.trim().toLowerCase();
                    found =
                      units.find(
                        (u) => u.occupied && u.ownerName.trim().toLowerCase() === targetName
                      ) || null;
                  }
                  if (found && found.unitId === unit.unitId) return null;
                  return found;
                };
                const seenVisitorUids = new Set<string>();
                const recentVisitors = [...visibleStamps]
                  .sort(
                    (a, b) =>
                      (b.visitedAt?.toMillis() ?? 0) - (a.visitedAt?.toMillis() ?? 0)
                  )
                  .filter((s) => {
                    if (seenVisitorUids.has(s.byUid)) return false;
                    seenVisitorUids.add(s.byUid);
                    return true;
                  })
                  .slice(0, 6);
                return (
                  <div className="flex flex-col gap-2.5">
                    <div className="bg-[#EFE7D4] border-2 border-[#1C1917] px-3 py-2 flex items-center justify-between gap-2 flex-wrap">
                      <div className="min-w-0">
                        <p className="font-mono text-[10.5px] font-bold text-[#1C1917]">
                          {totalVisits} {totalVisits === 1 ? 'visit' : 'visits'} · {visibleStamps.length}{' '}
                          {visibleStamps.length === 1 ? 'neighbor' : 'neighbors'}
                        </p>
                        <p className="text-[12px] text-[#5C554F] mt-0.5">
                          One tarot card per neighbor — updates on repeat drop-ins.
                        </p>
                      </div>
                      <span className="font-pixel text-[8px] bg-[#FFE194] text-[#1C1917] border border-[#1C1917] px-2 py-1 shrink-0 whitespace-nowrap tabular-nums">
                        {collectedCount} / {ACTIVE_STAMP_CARDS.length} COLLECTED
                      </span>
                    </div>

                    {recentVisitors.length > 0 && (
                      <div
                        className="bg-[#FAF4E4] border-2 border-[#1C1917]/75 px-2.5 py-2"
                        aria-label="Recent visitors"
                      >
                        <p className="font-pixel text-[7.5px] text-[#5C554F] mb-1.5 tracking-wide">
                          RECENT VISITORS
                        </p>
                        <div className="flex flex-col gap-1.5">
                          {recentVisitors.map((stamp) => {
                            const visitorUnit = resolveVisitorUnit(stamp);
                            const initial = (stamp.byName.trim()[0] || '?').toUpperCase();
                            return (
                              <div
                                key={stamp.byUid}
                                className="flex items-center justify-between gap-2 min-w-0 text-[12px]"
                              >
                                <div className="flex items-center gap-1.5 min-w-0">
                                  {/* Isolated avatar slot: ready for optional custom friend face icons later */}
                                  <span
                                    className="w-[18px] h-[18px] border border-[#1C1917] bg-[#EFE7D4] text-[#1C1917] font-pixel text-[7px] inline-flex items-center justify-center shrink-0 select-none"
                                    data-visitor-uid={stamp.byUid}
                                    aria-hidden="true"
                                  >
                                    {initial}
                                  </span>
                                  <span className="font-bold text-[#1C1917] truncate">
                                    {stamp.byName}
                                  </span>
                                  {visitorUnit && (
                                    <span className="font-pixel text-[7px] text-[#5C554F] shrink-0">
                                      · {visitorUnit.unitId}
                                    </span>
                                  )}
                                </div>
                                <span className="text-[10.5px] text-[#6B625A] shrink-0 whitespace-nowrap tabular-nums">
                                  {formatRelativeTime(stamp.visitedAt)}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {visibleStamps.length === 0 ? (
                      <div className="bg-[#EFE7D4] border-2 border-[#1C1917] p-5 text-center text-[12px] text-[#4E4944] leading-snug">
                        No tarot fortunes yet. When a neighbor visits, their card shows up here.
                      </div>
                    ) : (
                      <div className="flex flex-col gap-2.5">
                        {visibleStamps.map((stamp) => {
                          const card = getStampCardByKey(stamp.stampId);
                          const visitedMs = stamp.visitedAt?.toMillis?.() ?? 0;
                          const isNew = isTarotEntryNew(
                            seenTarots,
                            unit.unitId,
                            stamp.byUid,
                            visitedMs
                          );
                          const visitorUnit = resolveVisitorUnit(stamp);
                          const timestampLabel = formatMessageTimestamp(stamp.visitedAt);

                          return (
                            <article
                              key={stamp.byUid}
                              className="bg-[#FFFDF7] zine-card-sm overflow-hidden"
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  const nextSeen = markTarotSeen(
                                    unit.unitId,
                                    stamp.byUid,
                                    visitedMs
                                  );
                                  setSeenTarots(nextSeen);
                                  onRevealTarot?.({
                                    mode: 'received',
                                    senderLabel: visitorUnit
                                      ? `${stamp.byName} (${visitorUnit.unitId})`
                                      : stamp.byName,
                                    timestampLabel,
                                    card,
                                  });
                                }}
                                className="w-full text-left p-2.5 flex items-start gap-2.5 active:translate-y-[1px] transition-transform cursor-pointer"
                                aria-label={`Reveal ${card.romanNumeral} · ${card.title} tarot from ${stamp.byName}`}
                              >
                                <div
                                  className="shrink-0 border-2 border-[#1C1917] p-[2px] shadow-[1px_1px_0px_#1C1917]"
                                  style={{ backgroundColor: card.accentColor }}
                                >
                                  <div className="bg-[#1C1917] p-[1px]">
                                    <SpriteSlot
                                      id={card.spriteId}
                                      width={54}
                                      height={84}
                                      alt={`${card.romanNumeral} · ${card.title}`}
                                      className="pixel-art"
                                    />
                                  </div>
                                </div>

                                <div className="min-w-0 flex-1 flex flex-col gap-1">
                                  <div className="flex items-start justify-between gap-1.5 flex-wrap">
                                    <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                                      <span className="font-pixel text-[9.5px] text-[#1C1917] uppercase leading-snug">
                                        {card.romanNumeral} · {card.title}
                                      </span>
                                      {isNew && (
                                        <span className="font-pixel text-[7px] bg-[#D9534F] text-[#FFFDF7] border border-[#1C1917] px-1 py-0.5 shrink-0 leading-none">
                                          NEW
                                        </span>
                                      )}
                                      {stamp.visits > 1 && (
                                        <span className="font-pixel text-[7.5px] bg-[#FFE194] text-[#1C1917] border border-[#1C1917] px-1 py-0.5 shrink-0 whitespace-nowrap tabular-nums leading-none">
                                          ×{stamp.visits}
                                        </span>
                                      )}
                                    </div>
                                  </div>

                                  <p className="text-[11px] text-[#5C554F] leading-snug break-words">
                                    <span className="font-bold text-[#1C1917]">{stamp.byName}</span>
                                    {visitorUnit ? ` · ${visitorUnit.unitId}` : ''} · {timestampLabel}
                                  </p>

                                  <p className="text-[12px] leading-snug text-[#3E3934] break-words">
                                    {card.fortune}
                                  </p>

                                  <span className="font-pixel text-[7px] text-[#6B625A] tracking-wide mt-0.5">
                                    TAP TO REVEAL
                                  </span>
                                </div>
                              </button>

                              {((visitorUnit && onVisitSender) || onDeleteStamp) && (
                                <div className="flex items-center justify-end gap-1.5 px-2.5 pb-2 pt-1.5 border-t border-[#1C1917]/15">
                                  {visitorUnit && onVisitSender && (
                                    <button
                                      type="button"
                                      onClick={() => onVisitSender(visitorUnit!)}
                                      className="zine-btn-sm bg-[#FFE194] text-[#1C1917] font-pixel text-[8.5px] px-2 min-h-[34px] whitespace-nowrap inline-flex items-center"
                                    >
                                      VISIT {visitorUnit.unitId} →
                                    </button>
                                  )}
                                  {onDeleteStamp && (
                                    <button
                                      type="button"
                                      onClick={() => onDeleteStamp(stamp.byUid)}
                                      aria-label={`Delete tarot card from ${stamp.byName}`}
                                      className="zine-btn-sm bg-[#F2E0E0] text-[#7D1F1C] min-w-[34px] min-h-[34px] flex items-center justify-center shrink-0"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>
                              )}
                            </article>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })()}

              {mailTab === 'voice' && towerId && (
                <VoiceNoteInboxPanel
                  towerId={towerId}
                  roomId={unit.unitId}
                  claimedAt={unit.claimedAt}
                  onCountsChange={(counts) => {
                    setLocalVoiceCounts(counts);
                    onVoiceNoteCountsChange?.(counts);
                  }}
                />
              )}

              {mailTab === 'sent' && (
                sentNotes.length === 0 ? (
                  <div className="bg-[#EFE7D4] border-2 border-[#1C1917] p-5 text-center text-[12px] text-[#4E4944]">
                    You haven&apos;t slipped any notes under neighbors&apos; doors yet.
                  </div>
                ) : (
                  <div className="flex flex-col gap-2.5">
                    {sentNotes.map((note) => {
                      const isRent = note.kind === 'rent';
                      const isRentPaid = isRent && note.rentStatus === 'paid';
                      const sentPayment = !isRent ? parseRentPayment(note) : null;
                      return (
                        <div
                          key={note.id}
                          className={`zine-card-sm p-3 ${
                            isRentPaid || sentPayment ? 'bg-[#EDF4E7]' : 'bg-[#FFFDF7]'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2 mb-1">
                            <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                              <span className="font-pixel text-[10px] text-[#4E4944]">
                                TO {note.unitId} · {note.recipientName}
                              </span>
                              {isRent && (
                                <span
                                  className={`font-pixel text-[7px] px-1.5 py-0.5 border border-[#1C1917] whitespace-nowrap ${
                                    isRentPaid
                                      ? 'bg-[#5A7D5B] text-[#FFFDF7]'
                                      : 'bg-[#D9534F] text-[#FFFDF7]'
                                  }`}
                                >
                                  {isRentPaid ? 'PAID ✓' : 'DUE'}
                                </span>
                              )}
                              {sentPayment && (
                                <span className="font-pixel text-[7px] px-1.5 py-0.5 border border-[#1C1917] whitespace-nowrap bg-[#DCE5CE] text-[#1C1917]">
                                  RENT PAID
                                </span>
                              )}
                            </div>
                            <span className="text-[12px] text-[#5C554F] shrink-0 whitespace-nowrap">
                              {formatMessageTimestamp(note.createdAt)}
                            </span>
                          </div>
                          <p className="text-[12px] leading-snug mb-2 break-words">
                            {sentPayment
                              ? sentPayment.text
                              : isRent
                              ? note.body.trim() || DEFAULT_RENT_PROMPT
                              : note.body}
                          </p>
                          {isRentPaid && (
                            <div className="bg-[#FFFDF7] border border-[#1C1917] p-2 mb-2">
                              <p className="font-sans font-bold text-[11px] text-[#3F6340] break-words">
                                PAID · {note.rentAnswer}
                              </p>
                              {note.paidAt && (
                                <p className="text-[12px] text-[#5C554F] mt-0.5">
                                  Paid {formatMessageTimestamp(note.paidAt)}
                                </p>
                              )}
                            </div>
                          )}
                          <div className="flex justify-end">
                            <button
                              type="button"
                              onClick={() => onDeleteNote(note.id)}
                              className="font-pixel text-[10px] text-[#7D1F1C] underline min-h-[36px] px-1"
                            >
                              DELETE
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )
              )}
            </div>
          )}
        </div>

        {hotspot === 'desk' && isOwner && deskView === 'main' && (
          <div className="px-4 py-2 bg-[#F6F1E3] border-t border-[#1C1917]/15 flex items-center justify-end shrink-0">
            <button
              type="button"
              onClick={handleOpenArchive}
              className="font-mono text-[11px] text-[#6B625A] hover:text-[#1C1917] underline decoration-[#6B625A]/50 underline-offset-2 tabular-nums cursor-pointer min-h-[28px] px-1 focus-ring"
            >
              Archive · {todoState.allTimeCompleted} done
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function isLightHex(hex: string): boolean {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return true;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.56;
}

/* ---------- No Vacancies Waitlist Modal ---------- */
export function WaitlistModal({
  onSubmit,
  onClose,
}: {
  onSubmit: (name: string) => Promise<void>;
  onClose: () => void;
}) {
  const [name, setName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const trimmed = name.trim().slice(0, 40);
    if (trimmed.length < 2) {
      setError('Please enter your name (at least 2 characters).');
      return;
    }
    setSubmitting(true);
    try {
      await onSubmit(trimmed);
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not join waitlist right now.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-40 bg-[#1C1917]/65 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="No Vacancies Waitlist"
    >
      <div className="bg-[#F6F1E3] zine-card w-full max-w-[360px] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 bg-[#D8D3C8] border-b-2 border-[#1C1917]">
          <h2 className="font-pixel text-[11px] text-[#1C1917]">NO VACANCIES</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="zine-btn-sm bg-[#FFFDF7] text-[#1C1917] min-w-[36px] min-h-[36px] flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 flex flex-col gap-3">
          {done ? (
            <>
              <p className="text-[12px] leading-snug text-[#2F2924]">
                You&apos;re on the list! Thanks — I&apos;ll reach out soon.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="zine-btn bg-[#FFE194] text-[#1C1917] font-pixel text-[11px] min-h-[44px] w-full"
              >
                DONE
              </button>
            </>
          ) : (
            <form onSubmit={handleSubmit} className="flex flex-col gap-3">
              <p className="text-[12px] leading-snug text-[#3E3934]">
                We&apos;re all full right now! Leave your name below and I&apos;ll reach out when a new apartment opens up.
              </p>

              <label className="flex flex-col gap-1">
                <span className="font-pixel text-[9px] text-[#5C554F]">YOUR NAME</span>
                <input
                  type="text"
                  maxLength={40}
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="Your name"
                  className="zine-input w-full px-3 py-2 text-[16px] sm:text-[15px] min-h-[44px]"
                />
              </label>

              {error && (
                <p
                  className="text-[12px] font-bold text-[#99332E] bg-[#F2E0E0] border border-[#1C1917] p-2 whitespace-pre-wrap break-all overflow-x-auto"
                  role="alert"
                >
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="zine-btn bg-[#E8A849] text-[#1C1917] font-pixel text-[11px] min-h-[44px] w-full"
              >
                {submitting ? 'JOINING...' : 'JOIN WAITLIST'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

/* ---------- Desk Gifts: Visitor Picker Modal (3×4 grid) ---------- */
export function DropGiftModal({
  unit,
  currentGiftId,
  busy = false,
  onSelectGift,
  onClose,
}: {
  unit: Unit;
  currentGiftId?: GiftId | null;
  busy?: boolean;
  onSelectGift: (giftId: GiftId) => Promise<void> | void;
  onClose: () => void;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#1C1917]/60 p-3"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div className="w-full max-w-[400px] bg-[#F6F1E3] zine-card flex flex-col max-h-[84dvh] animate-sheet-in">
        <div className="flex items-start justify-between gap-3 px-4 py-3 border-b-2 border-[#1C1917] bg-[#EFE7D4]">
          <div className="min-w-0">
            <p className="font-pixel text-[9px] text-[#6B625A] mb-0.5">
              {unit.unitId} · {unit.ownerName.toUpperCase()}
            </p>
            <h2 className="font-pixel text-[11px] leading-snug">DROP GIFT</h2>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            aria-label="Close"
            className="zine-btn-sm bg-[#F6F1E3] min-w-[40px] min-h-[40px] flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="overflow-y-auto zine-scroll p-3.5">
          <div className="grid grid-cols-3 gap-1.5">
            {GIFT_CATALOG.map((item) => {
              const active = currentGiftId === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={busy}
                  onClick={() => onSelectGift(item.id)}
                  className={`border-2 border-[#1C1917] p-1.5 flex flex-col items-center justify-center gap-1 min-h-[68px] cursor-pointer active:translate-y-[1px] transition-transform motion-reduce:transition-none focus-ring ${
                    active ? 'bg-[#FFE194] shadow-[2px_2px_0_#1C1917]' : 'bg-[#EFE7D4] hover:bg-[#FAF0CA]'
                  }`}
                >
                  <GiftSprite giftId={item.id} size={32} />
                  <span className="text-[10px] font-bold leading-tight text-center truncate w-full text-[#1C1917]">
                    {item.label}
                  </span>
                </button>
              );
            })}
          </div>

          <p className="text-[12px] text-[#6B625A] text-center mt-3">
            One gift per visitor — swap anytime.
          </p>
        </div>
      </div>
    </div>
  );
}

/* ---------- Desk Gifts: Owner Consume / Visitor Peek Modal ---------- */
export function OwnerGiftModal({
  gift,
  queueCount,
  busy = false,
  mode = 'owner',
  isOwnGift = false,
  hasActiveGift = false,
  onConsume,
  onOpenDropPicker,
  onClose,
}: {
  gift: UnitGift;
  queueCount: number;
  busy?: boolean;
  mode?: 'owner' | 'visitor';
  isOwnGift?: boolean;
  hasActiveGift?: boolean;
  onConsume?: (gift: UnitGift) => Promise<void> | void;
  onOpenDropPicker?: () => void;
  onClose: () => void;
}) {
  const meta = GIFT_BY_ID[gift.giftId];
  const createdTs =
    gift.createdAt && typeof gift.createdAt === 'object' && 'toMillis' in gift.createdAt
      ? gift.createdAt
      : null;
  const isVisitor = mode === 'visitor';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#1C1917]/60 p-3"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div className="w-full max-w-[360px] bg-[#F6F1E3] zine-card animate-sheet-in overflow-hidden">
        <div className="flex items-start justify-between gap-3 px-4 py-3 border-b-2 border-[#1C1917] bg-[#EFE7D4]">
          <div className="min-w-0">
            <p className="font-pixel text-[9px] text-[#6B625A] mb-0.5">
              {queueCount > 1
                ? `DESK GIFT · 1 OF ${queueCount}`
                : isVisitor
                ? 'ON THEIR DESK'
                : 'ON YOUR DESK'}
            </p>
            <h2 className="font-pixel text-[11px] leading-snug truncate">{meta.label}</h2>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            aria-label="Close"
            className="zine-btn-sm bg-[#F6F1E3] min-w-[40px] min-h-[40px] flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 flex flex-col items-center text-center gap-3">
          <div className="w-24 h-24 bg-[#DCE5CE] border-2 border-[#1C1917] shadow-[2px_2px_0_#1C1917] flex items-center justify-center">
            <GiftSprite giftId={gift.giftId} size={64} />
          </div>

          <p className="text-[12px] text-[#3E3934] leading-snug max-w-[260px]">
            {meta.flavorLine}
          </p>

          <p className="text-[12px] font-bold text-[#5C554F]">
            From {gift.fromName}
            {gift.fromUnitId ? ` (${gift.fromUnitId})` : ''}
            {createdTs ? ` · ${formatRelativeTime(createdTs)}` : ''}
          </p>

          {isVisitor && isOwnGift && (
            <p className="text-[10.5px] font-bold text-[#5A7D5B] -mt-1">
              You left this one
            </p>
          )}

          {isVisitor ? (
            <div className="w-full flex flex-col gap-2 pt-1">
              <button
                type="button"
                onClick={onOpenDropPicker}
                className="zine-btn w-full min-h-[46px] bg-[#FFE194] text-[#1C1917] font-pixel text-[11px] tracking-wide"
              >
                {hasActiveGift ? 'SWAP GIFT' : 'DROP A GIFT'}
              </button>
            </div>
          ) : (
            <div className="w-full flex flex-col gap-2 pt-1">
              <button
                type="button"
                disabled={busy}
                onClick={() => onConsume?.(gift)}
                className="zine-btn w-full min-h-[46px] bg-[#D9534F] text-[#FFFDF7] font-pixel text-[11px] tracking-wide"
              >
                {busy ? 'TAKING...' : meta.actionLabel}
              </button>
              <p className="text-[10.5px] text-[#6B625A]">
                Gone for good once you take it.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
