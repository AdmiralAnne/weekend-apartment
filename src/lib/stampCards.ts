import type { StampId } from './types';

export interface StampCard {
  key: StampId;
  spriteId: StampId;
  active: boolean;
  romanNumeral: string;
  title: string;
  keyword: string;
  accentColor: string;
  fortune: string;
}

export const STAMP_CARDS: readonly StampCard[] = [
  {
    key: 'stamp_1',
    spriteId: 'stamp_1',
    active: true,
    romanNumeral: 'I',
    title: 'The Watcher',
    keyword: 'CLARITY',
    accentColor: '#C49A6C',
    fortune:
      "A familiar worry isn't as big as its shadow. Flip on the hall light and take a closer look - you'll spot an easy way through.",
  },
  {
    key: 'stamp_2',
    spriteId: 'stamp_2',
    active: true,
    romanNumeral: 'II',
    title: 'The Spire',
    keyword: 'FOCUS',
    accentColor: '#34D399',
    fortune:
      'Late-night focus pays off sooner than expected. Follow the weird curiosity detour - it leads somewhere bright.',
  },
  {
    key: 'stamp_3',
    spriteId: 'stamp_3',
    active: true,
    romanNumeral: 'III',
    title: 'The Ember',
    keyword: 'SPARK',
    accentColor: '#EA580C',
    fortune:
      'A tiny spark of impulse shakes up a slow week. Say yes to the spontaneous plan before your calendar talks you out of it.',
  },
  {
    key: 'stamp_4',
    spriteId: 'stamp_4',
    active: true,
    romanNumeral: 'IV',
    title: 'The Hermit',
    keyword: 'STILLNESS',
    accentColor: '#D97706',
    fortune:
      'Good timing beats rushing. Carry your own small light, take one quiet hour to yourself, and the next step shows up clearly.',
  },
  {
    key: 'stamp_5',
    spriteId: 'stamp_5',
    active: true,
    romanNumeral: 'V',
    title: 'The Blade',
    keyword: 'PATIENCE',
    accentColor: '#6B8E4E',
    fortune:
      "You don't need to force an answer today. Old friction softens when you set the argument down for a bit - let the dust settle before you swing.",
  },
  {
    key: 'stamp_6',
    spriteId: 'stamp_6',
    active: true,
    romanNumeral: 'VI',
    title: 'The Candle',
    keyword: 'WARMTH',
    accentColor: '#EAB308',
    fortune:
      "Keep your small flame steady tonight. Even a quiet hour of comfort counts as progress - you don't have to light up the whole block at once.",
  },
  {
    key: 'stamp_7',
    spriteId: 'stamp_7',
    active: true,
    romanNumeral: 'VII',
    title: 'The Oracle',
    keyword: 'WONDER',
    accentColor: '#4338CA',
    fortune:
      "Weird ideas tend to show up right when you stop chasing them. Pay attention to the random spark tonight - it's pointing somewhere interesting.",
  },
];

export const ACTIVE_STAMP_CARDS: readonly StampCard[] = STAMP_CARDS.filter((c) => c.active);

export function pickRandomActiveStampCard(): StampCard {
  const pool = ACTIVE_STAMP_CARDS;
  const idx = Math.floor(Math.random() * pool.length);
  return pool[idx];
}

export function getStampCardByKey(key: string | null | undefined): StampCard {
  if (typeof key === 'string') {
    const exact = ACTIVE_STAMP_CARDS.find((c) => c.key === key);
    if (exact) return exact;
  }
  const raw = typeof key === 'string' && key.length > 0 ? key : 'stamp_1';
  let hash = 0;
  for (let i = 0; i < raw.length; i++) {
    hash = (hash * 31 + raw.charCodeAt(i)) >>> 0;
  }
  return ACTIVE_STAMP_CARDS[hash % ACTIVE_STAMP_CARDS.length];
}

export const SEEN_TAROTS_STORAGE_KEY = 'tiny_apts_seen_tarots_v1';

export function getTarotEntryKey(unitId: string, visitorUid: string): string {
  return `${unitId}_${visitorUid}`;
}

export function readSeenTarots(): Record<string, number> {
  try {
    const raw = localStorage.getItem(SEEN_TAROTS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    const out: Record<string, number> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof v === 'number' && Number.isFinite(v)) {
        out[k] = v;
      }
    }
    return out;
  } catch {
    return {};
  }
}

export function markTarotSeen(
  unitId: string,
  visitorUid: string,
  visitedAtMs: number
): Record<string, number> {
  const current = readSeenTarots();
  const entryKey = getTarotEntryKey(unitId, visitorUid);
  const stampTs = Math.max(visitedAtMs || 0, Date.now());
  const next = { ...current, [entryKey]: stampTs };
  try {
    localStorage.setItem(SEEN_TAROTS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
  return next;
}

export function isTarotEntryNew(
  seenMap: Record<string, number>,
  unitId: string,
  visitorUid: string,
  visitedAtMs: number
): boolean {
  const entryKey = getTarotEntryKey(unitId, visitorUid);
  if (!(entryKey in seenMap)) return true;
  return visitedAtMs > 0 && seenMap[entryKey] < visitedAtMs;
}
