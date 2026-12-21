import type { Timestamp } from 'firebase/firestore';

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
  | 'bunny'
  | 'frog'
  | 'capybara'
  | 'goldfish'
  | 'bird'
  | 'bat'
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
  music: MusicItem[];
  shelf: ShelfItem[];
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
  { id: 'cat', label: 'Orange Tabby Cat', shortLabel: 'Tabby', group: 'critter' },
  { id: 'black_cat', label: 'Black Cat', shortLabel: 'Black Cat', group: 'critter' },
  { id: 'shiba', label: 'Shiba Pup', shortLabel: 'Shiba', group: 'critter' },
  { id: 'bunny', label: 'Lop-Eared Bunny', shortLabel: 'Bunny', group: 'critter' },
  { id: 'frog', label: 'Sleepy Frog', shortLabel: 'Frog', group: 'critter' },
  { id: 'capybara', label: 'Capybara', shortLabel: 'Capybara', group: 'critter' },
  { id: 'goldfish', label: 'Goldfish Bowl', shortLabel: 'Goldfish', group: 'critter' },
  { id: 'bird', label: 'Tiny Bird', shortLabel: 'Bird', group: 'critter' },
  { id: 'bat', label: 'Night Bat', shortLabel: 'Night Bat', group: 'critter' },
  { id: 'monstera', label: 'Monstera Plant', shortLabel: 'Monstera', group: 'buddy' },
  { id: 'cactus', label: 'Flowering Cactus', shortLabel: 'Cactus', group: 'buddy' },
  { id: 'bonsai', label: 'Pixel Bonsai', shortLabel: 'Bonsai', group: 'buddy' },
  { id: 'mug', label: 'Steaming Tea Mug', shortLabel: 'Tea Mug', group: 'buddy' },
  { id: 'lava_lamp', label: 'Mini Lava Lamp', shortLabel: 'Lava Lamp', group: 'buddy' },
  { id: 'none', label: 'None', shortLabel: 'None', group: 'none' },
];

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
