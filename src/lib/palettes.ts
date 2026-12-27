import { normalizeWallTileId, type ThemePreset, type WallTileId } from './types';

export const THEME_PRESETS: ThemePreset[] = [
  {
    id: 'archival-cobalt',
    name: 'Archival Cream & Cobalt',
    palette: { wall: '#F6F1E3', floor: '#C8A984', accent: '#2D5D9B', lamp: '#FFE194' },
  },
  {
    id: 'matcha-walnut',
    name: 'Matcha & Walnut',
    palette: { wall: '#DCE5CE', floor: '#7D5A44', accent: '#5A7D5B', lamp: '#F6E2A3' },
  },
  {
    id: 'midnight-amber',
    name: 'Midnight Indigo & Amber',
    palette: { wall: '#323552', floor: '#4A3A31', accent: '#C67B30', lamp: '#F4C97A' },
  },
  {
    id: 'terracotta-linen',
    name: 'Terracotta & Linen',
    palette: { wall: '#F1E8DA', floor: '#B58463', accent: '#C46246', lamp: '#FFD6A5' },
  },
  {
    id: 'gameboy-sage',
    name: 'Game Boy Sage',
    palette: { wall: '#CBD4AF', floor: '#7C8A64', accent: '#3F5237', lamp: '#E9F2C9' },
  },
  {
    id: 'peach-espresso',
    name: 'Peach & Espresso',
    palette: { wall: '#F7DFCF', floor: '#5E4034', accent: '#D07A5B', lamp: '#FFE8B6' },
  },
  {
    id: 'rainy-slate',
    name: 'Rainy Slate & Gold',
    palette: { wall: '#CFD6DC', floor: '#6E665E', accent: '#486075', lamp: '#F2C96B' },
  },
  {
    id: 'dusty-rose',
    name: 'Dusty Rose & Cream',
    palette: { wall: '#F2E0E0', floor: '#A8826E', accent: '#A8646C', lamp: '#FBE6C2' },
  },
  {
    id: 'coastal-teal',
    name: 'Coastal Teal & Sand',
    palette: { wall: '#DFECEA', floor: '#D5C3A1', accent: '#3C7E82', lamp: '#FFF0C2' },
  },
  {
    id: 'lavender-plum',
    name: 'Lavender Dusk & Plum',
    palette: { wall: '#E4DEEC', floor: '#7B666B', accent: '#6E5078', lamp: '#F8D8B0' },
  },
  {
    id: 'ink-zine-mono',
    name: 'Ink Zine Mono',
    palette: { wall: '#EFECE4', floor: '#ABA69B', accent: '#363330', lamp: '#FFF8DC' },
  },
  {
    id: 'buttercream-forest',
    name: 'Buttercream & Forest',
    palette: { wall: '#FAF0CA', floor: '#9E734B', accent: '#2D5940', lamp: '#FFE89E' },
  },
];

// 32 curated designer swatches (warm neutrals, muted pastels, earthy woods, jewel accents, twilight tones)
export const SWATCH_PALETTE_32: string[] = [
  // Row 1: Warm neutrals & archival papers
  '#F6F1E3', '#EFECE4', '#FAF0CA', '#F1E8DA', '#E6DBC6', '#D5C3A1', '#C8A984', '#ABA69B',
  // Row 2: Muted pastels
  '#F7DFCF', '#F2E0E0', '#E4DEEC', '#DFECEA', '#DCE5CE', '#CBD4AF', '#CFD6DC', '#D8E2EC',
  // Row 3: Earthy woods & warm tones
  '#B58463', '#9E734B', '#7D5A44', '#5E4034', '#4A3A31', '#6E665E', '#C46246', '#D07A5B',
  // Row 4: Jewel accents, twilight & lamp glows
  '#2D5D9B', '#3C7E82', '#2D5940', '#5A7D5B', '#6E5078', '#323552', '#FFE194', '#F4C97A',
];

export const ROOFTOP_NOTE_COLORS: { hex: string; name: string }[] = [
  { hex: '#FAF0CA', name: 'Butter' },
  { hex: '#F7DFCF', name: 'Peach' },
  { hex: '#DCE5CE', name: 'Matcha' },
  { hex: '#DFECEA', name: 'Mint' },
  { hex: '#F2E0E0', name: 'Blush' },
  { hex: '#E4DEEC', name: 'Lilac' },
];

export const DEFAULT_VACANT_PALETTE = {
  wall: '#4A4644',
  floor: '#373432',
  accent: '#635E5B',
  lamp: '#3F3B39',
};

export const DEFAULT_WALL_TILE_ID: WallTileId = 'wall_1';

export interface WallTileTextMeta {
  /** Dominant/average color measured from public/sprites/room/walls/wall_*.png */
  avgColor: string;
  /** Primary display ink paired to the tile's luminance */
  textInk: string;
  /** Secondary status ink paired to the tile's luminance */
  subtextInk: string;
  /** Flat-edged contrast scrim strictly behind exterior card text blocks (zero blur) */
  scrimBg: string;
}

export const WALL_TILE_TEXT_META: Record<WallTileId, WallTileTextMeta> = {
  wall_1: {
    avgColor: '#A9A499',
    textInk: '#1C1917',
    subtextInk: '#2F2A25',
    scrimBg: 'rgba(246, 241, 227, 0.78)',
  },
  wall_2: {
    avgColor: '#97A497',
    textInk: '#1C1917',
    subtextInk: '#242B24',
    scrimBg: 'rgba(246, 241, 227, 0.84)',
  },
  wall_3: {
    avgColor: '#EBC69C',
    textInk: '#1C1917',
    subtextInk: '#3E3124',
    scrimBg: 'rgba(255, 248, 236, 0.58)',
  },
  wall_4: {
    avgColor: '#1F1F40',
    textInk: '#F8F4EC',
    subtextInk: '#D8D6E6',
    scrimBg: 'rgba(20, 20, 44, 0.62)',
  },
  wall_5: {
    avgColor: '#9C5D39',
    textInk: '#F8F4EC',
    subtextInk: '#F0DFCE',
    scrimBg: 'rgba(42, 22, 12, 0.64)',
  },
};

/**
 * Shared wall resolver for both TowerExteriorView and RoomInteriorView.
 * Valid wall_1..wall_5 IDs pass through; missing, null, unknown, or legacy
 * palette-only rooms always default strictly to wall_1 (ignoring palette.wall).
 */
export function resolveWallId(
  unitOrRaw?: { wallTile?: string | null } | string | null
): WallTileId {
  const raw =
    typeof unitOrRaw === 'string' || unitOrRaw == null
      ? unitOrRaw
      : unitOrRaw.wallTile;
  return normalizeWallTileId(raw) ?? DEFAULT_WALL_TILE_ID;
}

export function getWallTileTextMeta(wallId: WallTileId): WallTileTextMeta {
  return WALL_TILE_TEXT_META[wallId] ?? WALL_TILE_TEXT_META[DEFAULT_WALL_TILE_ID];
}

export function getContrastText(hex: string): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return '#1C1917';
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance < 0.52 ? '#FAF6EE' : '#1C1917';
}

export function mixHex(hex: string, targetHex: string, amount: number): string {
  const c1 = hex.replace('#', '');
  const c2 = targetHex.replace('#', '');
  if (c1.length !== 6 || c2.length !== 6) return hex;
  const r = Math.round(parseInt(c1.slice(0, 2), 16) * (1 - amount) + parseInt(c2.slice(0, 2), 16) * amount);
  const g = Math.round(parseInt(c1.slice(2, 4), 16) * (1 - amount) + parseInt(c2.slice(2, 4), 16) * amount);
  const b = Math.round(parseInt(c1.slice(4, 6), 16) * (1 - amount) + parseInt(c2.slice(4, 6), 16) * amount);
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}
