import type { Timestamp } from 'firebase/firestore';
import { DEFAULT_RENT_PROMPT } from './towerService';
import type { PrivateNote } from './types';

export interface RentBillLineItem {
  label: string;
  amount: number;
}

export interface RentBillBreakdown {
  items: RentBillLineItem[];
  total: number;
  currency: 'coins';
}

export interface ParsedRentBill {
  isRentBill: true;
  message: string;
}

export interface ParsedRentPayment {
  billShortId: string | null;
  text: string;
}

export const RENT_BILL_TAG_PREFIX = '[RENT_BILL]';
export const RENT_PAID_PROMPT = 'RENT PAID';
export const RENT_SHORT_ID_LEN = 6;
/** Leaves room for `[PAID:xxxxxx] ` (13 chars) within firestore.rules' 140-char note body & 120-char rentAnswer limits. */
export const RENT_PAYMENT_MAX_LENGTH = 120;

const RENT_BILL_ITEM_POOL = [
  'Pet damage cost',
  'Water usage (long showers)',
  'Door replacement (stamping)',
  'Floor creaking tax',
  'Late-night microwave fee',
  'Rain & lo-fi ambience',
  'Stairwell vibe upkeep',
  'Rooftop plant watering',
  'Lost spare key fee',
  'Hallway echo maintenance',
] as const;

const SHORT_MONTHS = [
  'JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN',
  'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC',
] as const;

function hashString(input: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

function createSeededRng(seed: string): () => number {
  let state = hashString(seed) || 1;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randInt(rng: () => number, min: number, max: number): number {
  return min + Math.floor(rng() * (max - min + 1));
}

/**
 * Generates deterministic, playful fake-cost line items for a rent bill.
 * Keyed by bill note ID (or unit+timestamp fallback) so numbers never flicker across reloads.
 */
export function buildRentBillBreakdown(seed: string): RentBillBreakdown {
  const rng = createSeededRng(seed || 'tiny-rent-bill');
  const pool = [...RENT_BILL_ITEM_POOL];
  const picked: RentBillLineItem[] = [];

  for (let i = 0; i < 3 && pool.length > 0; i++) {
    const idx = Math.floor(rng() * pool.length);
    const [label] = pool.splice(idx, 1);
    picked.push({ label, amount: randInt(rng, 5, 65) });
  }

  const items: RentBillLineItem[] = [
    { label: 'Rent', amount: randInt(rng, 25, 80) },
    ...picked,
  ];
  const total = items.reduce((sum, item) => sum + item.amount, 0);

  return { items, total, currency: 'coins' };
}

export function getRentBillSeed(note: Pick<PrivateNote, 'id' | 'unitId' | 'createdAt'>): string {
  if (note.id) return note.id;
  const ms =
    note.createdAt && typeof note.createdAt === 'object' && 'toMillis' in note.createdAt
      ? note.createdAt.toMillis()
      : 0;
  return `${note.unitId}_${ms}`;
}

export function getRentBillShortId(noteId: string): string {
  return noteId.slice(0, RENT_SHORT_ID_LEN);
}

export function getRentBillWeekNumber(createdAt: Timestamp | null | undefined): number {
  const date =
    createdAt && typeof createdAt === 'object' && 'toDate' in createdAt
      ? createdAt.toDate()
      : new Date();
  const utc = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const dayNum = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  return Math.ceil((((utc.getTime() - yearStart.getTime()) / 86_400_000) + 1) / 7);
}

export function formatRentBillDate(createdAt: Timestamp | null | undefined): string {
  const date =
    createdAt && typeof createdAt === 'object' && 'toDate' in createdAt
      ? createdAt.toDate()
      : new Date();
  return `${SHORT_MONTHS[date.getMonth()]} ${date.getDate()}`;
}

/**
 * Classifies a privateNote as a real rent bill.
 * Primary check uses Firestore's native `kind === 'rent'` schema; also supports a legacy/text prefix fallback.
 */
export function parseRentBill(note: Pick<PrivateNote, 'kind' | 'body'>): ParsedRentBill | null {
  if (note.kind === 'rent') {
    const cleaned = note.body.replace(/^\[RENT_BILL\]\s*/i, '').trim();
    return {
      isRentBill: true,
      message: cleaned || DEFAULT_RENT_PROMPT,
    };
  }
  const match = note.body.match(/^\[RENT_BILL\]\s*([\s\S]*)$/i);
  if (!match) return null;
  return {
    isRentBill: true,
    message: match[1].trim() || DEFAULT_RENT_PROMPT,
  };
}

/**
 * Formats a resident's inline bill payment reply so it fits cleanly under firestore.rules' 140-char body cap.
 */
export function formatRentPaymentBody(billId: string, recText: string): string {
  const shortId = getRentBillShortId(billId);
  const prefix = `[PAID:${shortId}] `;
  const maxRec = Math.max(0, 140 - prefix.length);
  const cleanRec = recText.trim().slice(0, Math.min(RENT_PAYMENT_MAX_LENGTH, maxRec));
  return `${prefix}${cleanRec}`;
}

/**
 * Parses an incoming or sent rent payment note and strips the internal `[PAID:{shortId}]` tag for display.
 */
export function parseRentPayment(
  note: Pick<PrivateNote, 'prompt' | 'body' | 'kind'>
): ParsedRentPayment | null {
  if (note.kind === 'rent') return null;
  const bodyMatch = note.body.match(/^\[PAID:([a-zA-Z0-9_-]{1,16})\]\s*([\s\S]*)$/);
  if (bodyMatch) {
    return {
      billShortId: bodyMatch[1],
      text: bodyMatch[2].trim(),
    };
  }
  if (note.prompt.trim().toUpperCase() === RENT_PAID_PROMPT) {
    return {
      billShortId: null,
      text: note.body.trim(),
    };
  }
  return null;
}

/**
 * Finds a matching payment reply in the tenant's `sentNotes` for cross-device paid detection.
 */
export function getRentPaidNote(
  billNote: Pick<PrivateNote, 'id'>,
  sentNotes: PrivateNote[]
): { note: PrivateNote; text: string } | null {
  const shortId = getRentBillShortId(billNote.id);
  for (const sent of sentNotes) {
    const parsed = parseRentPayment(sent);
    if (!parsed || !parsed.billShortId) continue;
    if (parsed.billShortId === shortId || parsed.billShortId === billNote.id) {
      return { note: sent, text: parsed.text };
    }
  }
  return null;
}
