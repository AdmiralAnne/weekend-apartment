import type { Timestamp } from 'firebase/firestore';
import type { GiftId } from './gifts';

export type UnitId = '1A' | '1B' | '2A' | '2B' | '3A' | '3B' | '4A' | '4B';

export type AtmosphereMode = 'DAY' | 'DUSK' | 'NIGHT' | 'RAIN' | 'SNOW' | 'STORM';

export interface StormStrike {
  id: number;
  kind: 'close' | 'distant';
  /** 0..100 horizontal percentage where distant pixel bolt streaks */
  xPct: number;
  /** Bolt geometry variation */
  variant: 0 | 1 | 2;
  /** Visual brightness pulse duration (ms) */
  durationMs: number;
}

export type PetType =
  | 'cat'
  | 'black_cat'
  | 'shiba'
  | 'dog'
  | 'bunny'
  | 'frog'
  | 'capybara'
  | 'goldfish'
  | 'bird'
  | 'bat'
  | 'mitski'
  | 'yuri'
  | 'ginger'
  | 'monstera'
  | 'cactus'
  | 'bonsai'
  | 'mug'
  | 'lava_lamp'
  | 'none';

export type VibeTrackId =
  | 'rainy_rhodes'
  | 'midnight_tape'
  | 'matcha_chip'
  | 'amber_keys'
  | 'rooftop_pluck'
  | 'music_box'
  | 'none';

export type ShelfKind = 'BOOK' | 'FILM' | 'SHOW' | 'ANIME';

export type HotspotId = 'desk' | 'music' | 'shelf' | 'window' | 'door';

export type ReactionKey = 'heart' | 'sparkle' | 'laugh';

export interface RoomPalette {
  wall: string;
  floor: string;
  accent: string;
  lamp: string;
}

export interface GameItem {
  title: string;
  note: string;
  playing: boolean;
}

export interface MusicItem {
  title: string;
  artist: string;
  url: string;
}

export interface ShelfItem {
  title: string;
  kind: ShelfKind;
  rating: number;
}

export interface Tower {
  code: string;
  name: string;
  subtitle: string;
  hostUid: string;
  createdAt: Timestamp | null;
}

export interface Unit {
  unitId: UnitId;
  floor: number;
  side: 'A' | 'B';
  occupied: boolean;
  ownerUid: string;
  ownerName: string;
  themeId: string;
  palette: RoomPalette;
  status: string;
  pet: PetType;
  knocks: number;
  lastKnockedAt: Timestamp | null;
  lastKnockedByName?: string;
  vibeTrackId?: VibeTrackId;
  games: GameItem[];
  nowWatching?: string;
  music: MusicItem[];
  shelf: ShelfItem[];
  shelfDecor?: string[];
  wallTile?: string | null;
  claimedAt?: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface TenantRecord {
  unitId: UnitId;
  displayName: string;
  joinedAt: Timestamp | null;
}

export type PrivateNoteKind = 'note' | 'rent';
export type RentStatus = 'due' | 'paid';
export type RentCategory = 'movie' | 'book' | 'game' | 'music';

export interface PrivateNote {
  id: string;
  unitId: UnitId;
  recipientUid: string;
  recipientName: string;
  authorUid: string;
  authorName: string;
  prompt: string;
  body: string;
  createdAt: Timestamp | null;
  isRead: boolean;
  kind?: PrivateNoteKind;
  rentStatus?: RentStatus;
  rentCategory?: RentCategory;
  rentAnswer?: string;
  paidAt?: Timestamp | null;
}

export interface RooftopNote {
  id: string;
  authorUid: string;
  authorName: string;
  unitId: string;
  color: string;
  body: string;
  reactions: {
    heart: string[];
    sparkle: string[];
    laugh: string[];
  };
  createdAt: Timestamp | null;
}

export interface ThemePreset {
  id: string;
  name: string;
  palette: RoomPalette;
}

export interface SavedTower {
  towerId: string;
  code: string;
  name: string;
  unitId: UnitId | null;
  ownerName: string | null;
  isHost: boolean;
  lastVisitedAt: number;
}

export const ALL_UNITS: { unitId: UnitId; floor: number; side: 'A' | 'B' }[] = [
  { unitId: '4A', floor: 4, side: 'A' },
  { unitId: '4B', floor: 4, side: 'B' },
  { unitId: '3A', floor: 3, side: 'A' },
  { unitId: '3B', floor: 3, side: 'B' },
  { unitId: '2A', floor: 2, side: 'A' },
  { unitId: '2B', floor: 2, side: 'B' },
  { unitId: '1A', floor: 1, side: 'A' },
  { unitId: '1B', floor: 1, side: 'B' },
];

export const UNIT_ORDER_BOTTOM_UP: UnitId[] = ['1A', '1B', '2A', '2B', '3A', '3B', '4A', '4B'];

export const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export const PET_OPTIONS: { id: PetType; label: string; shortLabel: string; group: 'critter' | 'buddy' | 'none' }[] = [
  { id: 'cat', label: 'Suki', shortLabel: 'Suki', group: 'critter' },
  { id: 'black_cat', label: 'Loki', shortLabel: 'Loki', group: 'critter' },
  { id: 'shiba', label: 'Shiba Pup', shortLabel: 'Shiba', group: 'critter' },
  { id: 'dog', label: 'Dog', shortLabel: 'Dog', group: 'critter' },
  { id: 'bunny', label: 'Lop-Eared Bunny', shortLabel: 'Bunny', group: 'critter' },
  { id: 'frog', label: 'Sleepy Frog', shortLabel: 'Frog', group: 'critter' },
  { id: 'capybara', label: 'Capybara', shortLabel: 'Capybara', group: 'critter' },
  { id: 'goldfish', label: 'Goldfish Bowl', shortLabel: 'Goldfish', group: 'critter' },
  { id: 'bird', label: 'Tiny Bird', shortLabel: 'Bird', group: 'critter' },
  { id: 'bat', label: 'Night Bat', shortLabel: 'Night Bat', group: 'critter' },
  { id: 'mitski', label: 'Mitski', shortLabel: 'Mitski', group: 'critter' },
  { id: 'yuri', label: 'Yuri', shortLabel: 'Yuri', group: 'critter' },
  { id: 'ginger', label: 'Ginger', shortLabel: 'Ginger', group: 'critter' },
  { id: 'monstera', label: 'Monstera Plant', shortLabel: 'Monstera', group: 'buddy' },
  { id: 'cactus', label: 'Flowering Cactus', shortLabel: 'Cactus', group: 'buddy' },
  { id: 'bonsai', label: 'Pixel Bonsai', shortLabel: 'Bonsai', group: 'buddy' },
  { id: 'mug', label: 'Steaming Tea Mug', shortLabel: 'Tea Mug', group: 'buddy' },
  { id: 'lava_lamp', label: 'Mini Lava Lamp', shortLabel: 'Lava Lamp', group: 'buddy' },
  { id: 'none', label: 'None', shortLabel: 'None', group: 'none' },
];

/**
 * Safe read-time normalizer for legacy saved pet IDs (maps 'tabby'/'calico' -> 'cat').
 * Always write canonical PetType IDs ('cat', 'dog', etc.) when saving.
 */
export function normalizePetType(raw: string | null | undefined): PetType {
  if (!raw) return 'none';
  const lower = raw.toLowerCase();
  if (lower === 'tabby' || lower === 'calico') return 'cat';
  if (PET_OPTIONS.some((opt) => opt.id === lower)) return lower as PetType;
  return 'none';
}

export const MAX_SHELF_DECOR = 2;

export interface ShelfDecorOption {
  id: string;
  label: string;
  spriteId: string;
}

/**
 * Editable display labels for confirmed shelf decor sprites under public/sprites/room/decor/.
 * Keep canonical lowercase slug IDs matching ^[a-z0-9_]+$.
 */
export const SHELF_DECOR_OPTIONS: ShelfDecorOption[] = [
  { id: 'room_decor_1', label: 'Book and Plant', spriteId: 'room_decor_1' },
  { id: 'room_decor_2', label: 'GamePad x Sword', spriteId: 'room_decor_2' },
];

const DECOR_ID_PATTERN = /^[a-z0-9_]+$/;

export function normalizeShelfDecor(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const clean = item.trim().toLowerCase();
    if (!clean || clean.length > 32 || !DECOR_ID_PATTERN.test(clean)) continue;
    if (seen.has(clean)) continue;
    seen.add(clean);
    out.push(clean);
    if (out.length >= MAX_SHELF_DECOR) break;
  }
  return out;
}

export const WALL_TILE_IDS = [
  'wall_1',
  'wall_2',
  'wall_3',
  'wall_4',
  'wall_5',
] as const;

export type WallTileId = (typeof WALL_TILE_IDS)[number];

export interface WallTileOption {
  id: WallTileId;
  label: string;
  fallbackColor: string;
  fallbackCssPattern: string;
}

function makePixelTileDataUrl(svgBody: string): string {
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='32' height='32' viewBox='0 0 32 32' shape-rendering='crispEdges'>${svgBody}</svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

export const WALL_TILE_OPTIONS: WallTileOption[] = [
  {
    id: 'wall_1',
    label: 'Warm Panel',
    fallbackColor: '#ABA69B',
    fallbackCssPattern: makePixelTileDataUrl(
      "<rect width='32' height='32' fill='#ABA69B'/>" +
        "<rect x='0' y='0' width='1' height='32' fill='#A19C91'/>" +
        "<rect x='8' y='0' width='1' height='32' fill='#A19C91'/>" +
        "<rect x='16' y='0' width='1' height='32' fill='#A19C91'/>" +
        "<rect x='24' y='0' width='1' height='32' fill='#A19C91'/>" +
        "<rect x='3' y='5' width='1' height='3' fill='#A39E94'/>" +
        "<rect x='12' y='14' width='1' height='4' fill='#A39E94'/>" +
        "<rect x='20' y='8' width='1' height='3' fill='#A39E94'/>" +
        "<rect x='28' y='21' width='1' height='4' fill='#A39E94'/>"
    ),
  },
  {
    id: 'wall_2',
    label: 'Wall 2',
    fallbackColor: '#BA8573',
    fallbackCssPattern: makePixelTileDataUrl(
      "<rect width='32' height='32' fill='#9E6F60'/>" +
        "<rect x='0' y='0' width='15' height='7' fill='#BC8876'/><rect x='0' y='0' width='15' height='1' fill='#CA9988'/><rect x='1' y='2' width='3' height='1' fill='#AE7A69'/>" +
        "<rect x='16' y='0' width='15' height='7' fill='#B37F6E'/><rect x='16' y='0' width='15' height='1' fill='#C18F7E'/><rect x='23' y='4' width='4' height='1' fill='#A67363'/>" +
        "<rect x='0' y='8' width='7' height='7' fill='#B58170'/><rect x='0' y='8' width='7' height='1' fill='#C49281'/>" +
        "<rect x='8' y='8' width='15' height='7' fill='#C28F7C'/><rect x='8' y='8' width='15' height='1' fill='#CFA08E'/><rect x='11' y='12' width='3' height='1' fill='#B48170'/>" +
        "<rect x='24' y='8' width='8' height='7' fill='#B58170'/><rect x='24' y='8' width='8' height='1' fill='#C49281'/>" +
        "<rect x='0' y='16' width='15' height='7' fill='#B27D6C'/><rect x='0' y='16' width='15' height='1' fill='#C08E7D'/><rect x='9' y='19' width='2' height='1' fill='#A77363'/>" +
        "<rect x='16' y='16' width='15' height='7' fill='#BE8B79'/><rect x='16' y='16' width='15' height='1' fill='#CC9C8A'/><rect x='19' y='20' width='4' height='1' fill='#B07D6C'/>" +
        "<rect x='0' y='24' width='7' height='7' fill='#BE8B79'/><rect x='0' y='24' width='7' height='1' fill='#CC9C8A'/>" +
        "<rect x='8' y='24' width='15' height='7' fill='#B68271'/><rect x='8' y='24' width='15' height='1' fill='#C59382'/><rect x='14' y='27' width='3' height='1' fill='#A87564'/>" +
        "<rect x='24' y='24' width='8' height='7' fill='#BE8B79'/><rect x='24' y='24' width='8' height='1' fill='#CC9C8A'/>"
    ),
  },
  {
    id: 'wall_3',
    label: 'Wall 3',
    fallbackColor: '#D8BD96',
    fallbackCssPattern: makePixelTileDataUrl(
      "<rect width='32' height='32' fill='#D8BD96'/>" +
        "<rect x='0' y='0' width='32' height='1' fill='#E4CCA8'/><rect x='0' y='7' width='32' height='1' fill='#B2946C'/>" +
        "<rect x='4' y='3' width='8' height='1' fill='#CEB188'/><rect x='20' y='5' width='7' height='1' fill='#DFC6A1'/>" +
        "<rect x='26' y='0' width='1' height='7' fill='#B89B74'/>" +
        "<rect x='0' y='8' width='32' height='8' fill='#D2B68E'/>" +
        "<rect x='0' y='8' width='32' height='1' fill='#E0C7A1'/><rect x='0' y='15' width='32' height='1' fill='#AA8C64'/>" +
        "<rect x='12' y='11' width='9' height='1' fill='#C6A87E'/><rect x='2' y='13' width='5' height='1' fill='#DBC29D'/>" +
        "<rect x='9' y='8' width='1' height='7' fill='#B1946C'/>" +
        "<rect x='0' y='16' width='32' height='1' fill='#E5CFAF'/><rect x='0' y='23' width='32' height='1' fill='#B2946C'/>" +
        "<rect x='16' y='19' width='10' height='1' fill='#CEB188'/><rect x='5' y='21' width='6' height='1' fill='#E2CBA8'/>" +
        "<rect x='20' y='16' width='1' height='7' fill='#B89B74'/>" +
        "<rect x='0' y='24' width='32' height='8' fill='#D4B891'/>" +
        "<rect x='0' y='24' width='32' height='1' fill='#E2C9A4'/><rect x='0' y='31' width='32' height='1' fill='#AA8C64'/>" +
        "<rect x='6' y='27' width='7' height='1' fill='#C8AA81'/><rect x='22' y='28' width='6' height='1' fill='#DFC6A1'/>" +
        "<rect x='3' y='24' width='1' height='7' fill='#B1946C'/>"
    ),
  },
  {
    id: 'wall_4',
    label: 'Wall 4',
    fallbackColor: '#8B98A6',
    fallbackCssPattern: makePixelTileDataUrl(
      "<rect width='32' height='32' fill='#6E7B8A'/>" +
        "<rect x='0' y='0' width='18' height='10' fill='#8E9BA8'/><rect x='0' y='0' width='18' height='1' fill='#A0ACB8'/><rect x='2' y='6' width='5' height='1' fill='#818E9B'/>" +
        "<rect x='19' y='0' width='12' height='10' fill='#84919F'/><rect x='19' y='0' width='12' height='1' fill='#96A3B0'/>" +
        "<rect x='0' y='11' width='9' height='10' fill='#8592A0'/><rect x='0' y='11' width='9' height='1' fill='#98A5B2'/>" +
        "<rect x='10' y='11' width='14' height='10' fill='#929FAD'/><rect x='10' y='11' width='14' height='1' fill='#A4B1BE'/><rect x='15' y='16' width='4' height='1' fill='#84919F'/>" +
        "<rect x='25' y='11' width='7' height='10' fill='#8996A4'/><rect x='25' y='11' width='7' height='1' fill='#9CA9B6'/>" +
        "<rect x='0' y='22' width='13' height='9' fill='#909DAA'/><rect x='0' y='22' width='13' height='1' fill='#A2AFB9'/>" +
        "<rect x='14' y='22' width='17' height='9' fill='#8693A1'/><rect x='14' y='22' width='17' height='1' fill='#99A6B3'/><rect x='22' y='26' width='4' height='1' fill='#7A8795'/>"
    ),
  },
  {
    id: 'wall_5',
    label: 'Wall 5',
    fallbackColor: '#B8C7B2',
    fallbackCssPattern: makePixelTileDataUrl(
      "<rect width='32' height='32' fill='#B8C7B2'/>" +
        "<rect x='0' y='0' width='1' height='32' fill='#93A58C'/>" +
        "<rect x='1' y='0' width='1' height='32' fill='#C9D6C3'/>" +
        "<rect x='3' y='3' width='10' height='26' fill='#C2D0BC'/>" +
        "<rect x='4' y='4' width='8' height='24' fill='#B4C4AE'/>" +
        "<rect x='4' y='4' width='8' height='1' fill='#A4B59E'/>" +
        "<rect x='4' y='4' width='1' height='24' fill='#A4B59E'/>" +
        "<rect x='16' y='0' width='1' height='32' fill='#93A58C'/>" +
        "<rect x='17' y='0' width='1' height='32' fill='#C9D6C3'/>" +
        "<rect x='19' y='3' width='10' height='26' fill='#C2D0BC'/>" +
        "<rect x='20' y='4' width='8' height='24' fill='#B4C4AE'/>" +
        "<rect x='20' y='4' width='8' height='1' fill='#A4B59E'/>" +
        "<rect x='20' y='4' width='1' height='24' fill='#A4B59E'/>"
    ),
  },
];

const WALL_TILE_PATTERN = /^wall_[a-z0-9_]{1,24}$/;

export function normalizeWallTileId(raw: unknown): WallTileId | null {
  if (typeof raw !== 'string') return null;
  const clean = raw.trim();
  if (!WALL_TILE_PATTERN.test(clean)) return null;
  return WALL_TILE_OPTIONS.some((opt) => opt.id === clean) ? (clean as WallTileId) : null;
}

export function getWallTileOption(raw: unknown): WallTileOption | null {
  const id = normalizeWallTileId(raw);
  if (!id) return null;
  return WALL_TILE_OPTIONS.find((opt) => opt.id === id) ?? null;
}

export const VIBE_TRACKS: { id: VibeTrackId; title: string; subtitle: string }[] = [
  { id: 'rainy_rhodes', title: 'Rainy Rhodes', subtitle: 'Warm electric-piano m7 chords' },
  { id: 'midnight_tape', title: 'Midnight Tape', subtitle: 'Dreamy pad swells & vinyl crackle' },
  { id: 'matcha_chip', title: 'Matcha Chiptune', subtitle: 'Cozy triangle lullaby arpeggio' },
  { id: 'amber_keys', title: 'Amber Keys', subtitle: 'Dusk chord groove & soft brush pulse' },
  { id: 'rooftop_pluck', title: 'Rooftop Pluck', subtitle: 'Sparse acoustic-style night plucks' },
  { id: 'music_box', title: 'Moonlit Box', subtitle: 'Delicate sine chimes with soft tail' },
  { id: 'none', title: 'Quiet Room', subtitle: 'No music — just weather & room calm' },
];

export function resolveVibeTrackId(raw: string | undefined): VibeTrackId {
  if (raw && VIBE_TRACKS.some((t) => t.id === raw)) {
    return raw as VibeTrackId;
  }
  return 'rainy_rhodes';
}

export const STATUS_PRESETS: string[] = [
  'Open for chat',
  'Studying',
  'Gaming',
  'Listening to vinyl',
  'Away',
  'Night owl',
];

export const NOTE_PROMPTS: string[] = [
  'Song rec for this tenant:',
  'Borrowing sugar because…',
  'First impression of {unitId}:',
  'Secret question:',
  'Best game they should try:',
];

export const STAMP_IDS = [
  'stamp_1',
  'stamp_2',
  'stamp_3',
  'stamp_4',
  'stamp_5',
  'stamp_6',
  'stamp_7',
  'stamp_8',
  'stamp_9',
  'stamp_10',
] as const;

export type StampId = (typeof STAMP_IDS)[number];

export type StampMotif =
  | 'sun'
  | 'leaf'
  | 'moon'
  | 'heart'
  | 'wave'
  | 'star'
  | 'mushroom'
  | 'cloud'
  | 'key'
  | 'cat';

export interface StampMeta {
  id: StampId;
  num: string;
  label: string;
  bg: string;
  ink: string;
  accent: string;
  motif: StampMotif;
}

export const STAMP_META: Record<StampId, StampMeta> = {
  stamp_1: { id: 'stamp_1', num: '01', label: 'Sunny Post', bg: '#F4CE7C', ink: '#4A2C0A', accent: '#C86D26', motif: 'sun' },
  stamp_2: { id: 'stamp_2', num: '02', label: 'Botanical', bg: '#7E9F7B', ink: '#1D331E', accent: '#E8F2DF', motif: 'leaf' },
  stamp_3: { id: 'stamp_3', num: '03', label: 'Midnight', bg: '#3E4C7A', ink: '#FFF4D4', accent: '#F2C14E', motif: 'moon' },
  stamp_4: { id: 'stamp_4', num: '04', label: 'Love Note', bg: '#D66863', ink: '#FFF5F0', accent: '#FFD6CF', motif: 'heart' },
  stamp_5: { id: 'stamp_5', num: '05', label: 'Harbor', bg: '#5B8EA8', ink: '#F2F9FC', accent: '#CBE7F2', motif: 'wave' },
  stamp_6: { id: 'stamp_6', num: '06', label: 'Lucky Star', bg: '#6B527A', ink: '#FFE599', accent: '#F4B860', motif: 'star' },
  stamp_7: { id: 'stamp_7', num: '07', label: 'Forest Cap', bg: '#B95B48', ink: '#FFF5EB', accent: '#F4E4C8', motif: 'mushroom' },
  stamp_8: { id: 'stamp_8', num: '08', label: 'Overcast', bg: '#8FA2B3', ink: '#1F2C38', accent: '#FFFFFF', motif: 'cloud' },
  stamp_9: { id: 'stamp_9', num: '09', label: 'Passkey', bg: '#C69955', ink: '#2B1F0F', accent: '#FFF1C9', motif: 'key' },
  stamp_10: { id: 'stamp_10', num: '10', label: 'Alley Cat', bg: '#4E4448', ink: '#FFE4B5', accent: '#E8A849', motif: 'cat' },
};

export interface UnitStamp {
  byUid: string;
  byName: string;
  stampId: StampId;
  visits: number;
  visitedAt: Timestamp | null;
}

export interface UnitGift {
  /** Firestore doc ID (= visitorUid; one active gift per visitor per unit) */
  id: string;
  giftId: GiftId;
  fromUid: string;
  fromName: string;
  fromUnitId?: string | null;
  createdAt: Timestamp | number | null;
}

const STAMP_ID_PATTERN = /^stamp_([1-9]|10)$/;

export function normalizeStampId(raw: unknown): StampId {
  if (typeof raw === 'string' && STAMP_ID_PATTERN.test(raw)) {
    return raw as StampId;
  }
  return 'stamp_1';
}

export function pickRandomStampId(): StampId {
  const idx = Math.floor(Math.random() * STAMP_IDS.length);
  return STAMP_IDS[idx];
}

export const STAMP_VISITOR_TOASTS: string[] = [
  "Stamp left. Your neighbor has been alerted of your nosy business.",
  "Marked your territory. They'll know you snooped.",
  "Left a stamp on their door and tiptoed away.",
  "Officially spotted loitering outside their unit.",
  "Stamp dropped. Zero subtlety achieved.",
];

export function pickVisitorStampToast(): string {
  return STAMP_VISITOR_TOASTS[Math.floor(Math.random() * STAMP_VISITOR_TOASTS.length)];
}

export function getStampResidentLine(name: string, byUid: string, visits: number): string {
  const who = name.trim() || 'A neighbor';
  const templates = [
    `Your neighbor ${who} was poking around your door.`,
    `${who} snooped by earlier and left this.`,
    `${who} stopped by without saying a word.`,
    `${who} rattled the doorframe and bolted.`,
    `${who} left proof of their hallway lurking.`,
  ];
  let hash = Math.max(1, visits) * 31;
  for (let i = 0; i < byUid.length; i++) {
    hash = (hash * 33 + byUid.charCodeAt(i)) >>> 0;
  }
  return templates[hash % templates.length];
}

export function filterActiveStamps(
  stamps: UnitStamp[],
  claimedAt?: Timestamp | null
): UnitStamp[] {
  if (!claimedAt || typeof claimedAt.toMillis !== 'function') return stamps;
  const claimedMs = claimedAt.toMillis();
  return stamps.filter((s) => !s.visitedAt || s.visitedAt.toMillis() >= claimedMs);
}

export const APP_VERSION = 'v0.1';

export type FeedbackPlatform = 'ios_safari' | 'ios_chrome' | 'android' | 'desktop' | 'other';

export const FEEDBACK_PLATFORM_OPTIONS: { id: FeedbackPlatform; label: string }[] = [
  { id: 'ios_safari', label: 'iOS Safari' },
  { id: 'ios_chrome', label: 'iOS Chrome' },
  { id: 'android', label: 'Android' },
  { id: 'desktop', label: 'Desktop' },
];

export interface AppFeedback {
  uid: string;
  name: string;
  platform: FeedbackPlatform;
  note: string;
  isStandalone: boolean;
  viewport: string;
  userAgent: string;
  appVersion: string;
  createdAt: Timestamp | null;
}

export function formatRelativeTime(ts: Timestamp | null | undefined): string {
  if (!ts) return 'just now';
  try {
    const ms = Date.now() - ts.toMillis();
    const sec = Math.floor(ms / 1000);
    if (sec < 60) return 'just now';
    const min = Math.floor(sec / 60);
    if (min < 60) return `${min}m ago`;
    const hr = Math.floor(min / 60);
    if (hr < 24) return `${hr}h ago`;
    const days = Math.floor(hr / 24);
    if (days < 7) return `${days}d ago`;
    return ts.toDate().toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  } catch {
    return 'just now';
  }
}

export function formatMessageTimestamp(
  ts: Timestamp | number | Date | null | undefined
): string {
  if (!ts) return 'just now';
  try {
    let date: Date;
    if (ts instanceof Date) {
      date = ts;
    } else if (typeof ts === 'number') {
      date = new Date(ts);
    } else if (typeof (ts as Timestamp).toDate === 'function') {
      date = (ts as Timestamp).toDate();
    } else {
      return 'just now';
    }
    if (Number.isNaN(date.getTime())) return 'just now';
    const datePart = date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    const timePart = date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
    return `${datePart} · ${timePart}`;
  } catch {
    return 'just now';
  }
}

export function sanitizeHttpsUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:') {
      return parsed.toString().slice(0, 200);
    }
    return '';
  } catch {
    return '';
  }
}
