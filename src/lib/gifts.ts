import type { Timestamp } from 'firebase/firestore';

export type GiftKind = 'food' | 'gift';

export const GIFT_IDS = [
  // Food & drinks (kind: 'food', button: 'EAT IT')
  'gift_juice',
  'gift_coffee',
  'gift_soju',
  'gift_fries',
  'gift_pizza',
  'gift_sushi',
  // Quirky objects (kind: 'gift', button: 'CONFISCATE IT')
  'gift_bomb',
  'gift_shroom',
  'gift_sock',
  'gift_cash',
  'gift_cone',
  'gift_box',
] as const;

export type GiftId = (typeof GIFT_IDS)[number];

export interface GiftMeta {
  id: GiftId;
  label: string;
  kind: GiftKind;
  actionLabel: 'EAT IT' | 'CONFISCATE IT';
  flavorLine: string;
  actionToast: (fromName: string) => string;
}

function cleanSender(fromName: string): string {
  const s = fromName.trim();
  return s || 'a neighbor';
}

export const GIFT_CATALOG: GiftMeta[] = [
  // Food & drinks
  {
    id: 'gift_juice',
    label: 'Citrus Juice',
    kind: 'food',
    actionLabel: 'EAT IT',
    flavorLine: 'Bright, cold, and balanced with a bendy straw.',
    actionToast: (from) => `Drank ${cleanSender(from)}'s Citrus Juice — gone in seconds.`,
  },
  {
    id: 'gift_coffee',
    label: 'Cold Coffee',
    kind: 'food',
    actionLabel: 'EAT IT',
    flavorLine: 'Sweating on the desk cloth. Pure desk fuel.',
    actionToast: (from) => `Gulped ${cleanSender(from)}'s Cold Coffee — not a drop left.`,
  },
  {
    id: 'gift_soju',
    label: 'Soju Bottle',
    kind: 'food',
    actionLabel: 'EAT IT',
    flavorLine: 'Chilled green bottle left quietly beside the PC.',
    actionToast: (from) => `Claimed ${cleanSender(from)}'s Soju Bottle — vanished cleanly.`,
  },
  {
    id: 'gift_fries',
    label: 'French Fries',
    kind: 'food',
    actionLabel: 'EAT IT',
    flavorLine: 'Still crispy enough to vanish before you notice.',
    actionToast: (from) => `Ate ${cleanSender(from)}'s French Fries — not a fry survived.`,
  },
  {
    id: 'gift_pizza',
    label: 'Pizza Slice',
    kind: 'food',
    actionLabel: 'EAT IT',
    flavorLine: 'One lonely slice left for late-night stamina.',
    actionToast: (from) => `Ate ${cleanSender(from)}'s Pizza Slice — no regrets.`,
  },
  {
    id: 'gift_sushi',
    label: 'Sushi Roll',
    kind: 'food',
    actionLabel: 'EAT IT',
    flavorLine: 'Freshly tucked on the cloth. Zero chopsticks included.',
    actionToast: (from) => `Ate ${cleanSender(from)}'s Sushi Roll — gone in one bite.`,
  },

  // Quirky objects
  {
    id: 'gift_bomb',
    label: 'Tiny Bomb',
    kind: 'gift',
    actionLabel: 'CONFISCATE IT',
    flavorLine: 'Suspiciously cute fuse. Probably just confetti inside.',
    actionToast: (from) => `Confiscated ${cleanSender(from)}'s Tiny Bomb — crisis averted.`,
  },
  {
    id: 'gift_shroom',
    label: 'Red Shroom',
    kind: 'gift',
    actionLabel: 'CONFISCATE IT',
    flavorLine: 'Bright red cap, polka dots, and questionable origins.',
    actionToast: (from) => `Confiscated ${cleanSender(from)}'s Red Shroom — safely bagged.`,
  },
  {
    id: 'gift_sock',
    label: 'Lone Sock',
    kind: 'gift',
    actionLabel: 'CONFISCATE IT',
    flavorLine: 'Clean? Probably. Missing its mate.',
    actionToast: (from) => `Confiscated ${cleanSender(from)}'s Lone Sock — still no match.`,
  },
  {
    id: 'gift_cash',
    label: 'Cash Stack',
    kind: 'gift',
    actionLabel: 'CONFISCATE IT',
    flavorLine: 'Crisp banded bills left casually beside the laptop.',
    actionToast: (from) => `Confiscated ${cleanSender(from)}'s Cash Stack — tucked out of sight.`,
  },
  {
    id: 'gift_cone',
    label: 'Tiny Cone',
    kind: 'gift',
    actionLabel: 'CONFISCATE IT',
    flavorLine: 'Reserving this exact corner of your desk.',
    actionToast: (from) => `Confiscated ${cleanSender(from)}'s Tiny Cone — desk reopened.`,
  },
  {
    id: 'gift_box',
    label: 'Gift Box',
    kind: 'gift',
    actionLabel: 'CONFISCATE IT',
    flavorLine: 'Wrapped tight with a big ribbon and zero return address.',
    actionToast: (from) => `Confiscated ${cleanSender(from)}'s Gift Box — claimed for good.`,
  },
];

export const GIFT_BY_ID: Record<GiftId, GiftMeta> = Object.fromEntries(
  GIFT_CATALOG.map((item) => [item.id, item])
) as Record<GiftId, GiftMeta>;

export function isValidGiftId(raw: unknown): raw is GiftId {
  return typeof raw === 'string' && Object.prototype.hasOwnProperty.call(GIFT_BY_ID, raw);
}

/**
 * Ignores leftover gifts created before the current tenant claimed the unit.
 */
export function filterActiveGifts<T extends { createdAt: Timestamp | number | null }>(
  gifts: T[],
  claimedAt?: Timestamp | null
): T[] {
  if (!claimedAt || typeof claimedAt.toMillis !== 'function') return gifts;
  const claimedMs = claimedAt.toMillis();
  return gifts.filter((g) => {
    if (!g.createdAt) return true;
    const ms =
      typeof g.createdAt === 'number'
        ? g.createdAt
        : typeof g.createdAt.toMillis === 'function'
        ? g.createdAt.toMillis()
        : null;
    return ms === null || ms >= claimedMs;
  });
}
