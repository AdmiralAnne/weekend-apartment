import type { AtmosphereMode, PetType } from '../lib/types';

export type SpriteCategory = 'pets' | 'room' | 'exterior' | 'rooftop' | 'ui';

export interface SpriteEntry {
  /** Path relative to public/sprites/ (e.g. "pets/orange_tabby.png") */
  path: string;
  /** Flip to true once your custom PNG is saved at public/sprites/{path} */
  enabled: boolean;
  /** Single-frame width in native art pixels */
  width: number;
  /** Single-frame height in native art pixels */
  height: number;
  /** 1 for static PNG, 2 for horizontal strip (width * 2 x height) */
  frames: 1 | 2;
  /** Playback speed in frames per second for 2-frame strips */
  fps?: number;
  /** Short artist note describing usage & styling tips */
  note: string;
}

export const SPRITE_MANIFEST = {
  // === PETS / COMPANIONS (14) ===
  orange_tabby: {
    path: 'pets/orange_tabby.png',
    enabled: true,
    width: 16,
    height: 16,
    frames: 2,
    fps: 1.4,
    note: 'Sleeping tabby cat. 2-frame strip: tail twitch + zZz drift.',
  },
  black_cat: {
    path: 'pets/black_cat.png',
    enabled: true,
    width: 16,
    height: 16,
    frames: 2,
    fps: 1.4,
    note: 'Black cat with collar. 2-frame strip: golden eye blink + tail.',
  },
  shiba_pup: {
    path: 'pets/shiba_pup.png',
    enabled: true,
    width: 16,
    height: 16,
    frames: 2,
    fps: 1.8,
    note: 'Shiba puppy. 2-frame strip: tail wag, ear twitch, tongue bob.',
  },
  lop_bunny: {
    path: 'pets/lop_bunny.png',
    enabled: true,
    width: 16,
    height: 16,
    frames: 2,
    fps: 1.4,
    note: 'Lop-eared bunny. 2-frame strip: ear twitch + cotton tail.',
  },
  sleepy_frog: {
    path: 'pets/sleepy_frog.png',
    enabled: true,
    width: 16,
    height: 16,
    frames: 2,
    fps: 1.2,
    note: 'Sleepy frog. 2-frame strip: eyelid blink + sleepy bubble.',
  },
  capybara: {
    path: 'pets/capybara.png',
    enabled: true,
    width: 16,
    height: 16,
    frames: 2,
    fps: 1.2,
    note: 'Capybara with yuzu citrus. 2-frame strip: citrus bob + zZz.',
  },
  goldfish_bowl: {
    path: 'pets/goldfish_bowl.png',
    enabled: true,
    width: 16,
    height: 16,
    frames: 2,
    fps: 1.6,
    note: 'Glass bowl with goldfish. 2-frame strip: swim + rising bubble.',
  },
  tiny_bird: {
    path: 'pets/tiny_bird.png',
    enabled: true,
    width: 16,
    height: 16,
    frames: 2,
    fps: 2,
    note: 'Small perched bird. 2-frame strip: quick hop + head bob.',
  },
  night_bat: {
    path: 'pets/night_bat.png',
    enabled: true,
    width: 16,
    height: 16,
    frames: 2,
    fps: 2.2,
    note: 'Cozy night bat. 2-frame strip: soft wing flutter.',
  },
  monstera_plant: {
    path: 'pets/monstera_plant.png',
    enabled: true,
    width: 16,
    height: 16,
    frames: 2,
    fps: 1,
    note: 'Potted monstera desk buddy. 2-frame strip: gentle leaf sway.',
  },
  flowering_cactus: {
    path: 'pets/flowering_cactus.png',
    enabled: true,
    width: 16,
    height: 16,
    frames: 2,
    fps: 1,
    note: 'Terracotta cactus. 2-frame strip: tiny flower bob.',
  },
  pixel_bonsai: {
    path: 'pets/pixel_bonsai.png',
    enabled: true,
    width: 16,
    height: 16,
    frames: 2,
    fps: 1,
    note: 'Mini bonsai in ceramic tray. 2-frame strip: canopy sway.',
  },
  steaming_mug: {
    path: 'pets/steaming_mug.png',
    enabled: true,
    width: 16,
    height: 16,
    frames: 2,
    fps: 1.4,
    note: 'Warm tea mug. 2-frame strip: curling pixel steam.',
  },
  lava_lamp: {
    path: 'pets/lava_lamp.png',
    enabled: true,
    width: 16,
    height: 16,
    frames: 2,
    fps: 1,
    note: 'Mini lava lamp. 2-frame strip: slow rising warm blob.',
  },

  // === ROOM INTERIOR PROPS (7) ===
  pc_desk: {
    path: 'room/pc_desk.png',
    enabled: false,
    width: 96,
    height: 52,
    frames: 1,
    note: 'Optional overlay frame for the foreground PC monitor + desk slab.',
  },
  bookshelf_frame: {
    path: 'room/bookshelf_frame.png',
    enabled: false,
    width: 96,
    height: 24,
    frames: 1,
    note: 'Optional wall-mounted shelf plank frame (keeps book spines live).',
  },
  window_frame: {
    path: 'room/window_frame.png',
    enabled: false,
    width: 96,
    height: 56,
    frames: 1,
    note: 'Optional window frame overlay (transparent center for live sky).',
  },
  mail_slot: {
    path: 'room/mail_slot.png',
    enabled: false,
    width: 24,
    height: 16,
    frames: 1,
    note: 'Small brass/wood mail slot icon inside the floor Mail bar.',
  },
  lofi_cassette: {
    path: 'room/lofi_cassette.png',
    enabled: false,
    width: 20,
    height: 14,
    frames: 2,
    fps: 2,
    note: 'Mini cassette/reel graphic for the bottom Lo-Fi player strip.',
  },
  desk_lamp: {
    path: 'room/desk_lamp.png',
    enabled: false,
    width: 24,
    height: 14,
    frames: 1,
    note: 'Optional hanging ceiling lamp shade sprite overlay.',
  },
  room_backdrop: {
    path: 'room/room_backdrop.png',
    enabled: false,
    width: 128,
    height: 160,
    frames: 1,
    note: 'Optional subtle transparent wall grain/molding overlay (preserves swatches).',
  },

  // === EXTERIOR FACADE (8) ===
  window_closed: {
    path: 'exterior/window_closed.png',
    enabled: true,
    width: 18,
    height: 16,
    frames: 1,
    note: 'Optional overlay for each occupied unit mini window pane (36×32px at 2×).',
  },
  window_snow: {
    path: 'exterior/window_snow.png',
    enabled: true,
    width: 18,
    height: 16,
    frames: 1,
    note: 'Optional SNOW-only overlay matching window_closed (36×32px at 2×, anchored flush at inset-0).',
  },
  mailbox_flag: {
    path: 'exterior/mailbox_flag.png',
    enabled: false,
    width: 12,
    height: 12,
    frames: 2,
    fps: 2,
    note: 'Tiny mailbox flag accent next to unread badges (12×12px at 1×).',
  },
  envelope_badge: {
    path: 'exterior/envelope_badge.png',
    enabled: false,
    width: 14,
    height: 10,
    frames: 1,
    note: 'Unread private-mail pixel envelope badge (14×10px at 1×).',
  },
  knock_bubble: {
    path: 'exterior/knock_bubble.png',
    enabled: false,
    width: 16,
    height: 14,
    frames: 1,
    note: 'Optional knock bubble emblem next to owner knock alert (16×14px at 1×).',
  },
  sidewalk_shrub: {
    path: 'exterior/sidewalk_shrub.png',
    enabled: false,
    width: 16,
    height: 12,
    frames: 1,
    note: 'Potted shrub along the tower sidewalk footer (32×24px at 2×).',
  },
  parapet_cornice: {
    path: 'exterior/parapet_cornice.png',
    enabled: true,
    width: 94,
    height: 4,
    frames: 1,
    note: 'Tileable horizontal parapet cornice strip (40×8px at 2×, 10 tiles clipped).',
  },
  parapet_snow: {
    path: 'exterior/parapet_snow.png',
    enabled: true,
    width: 94,
    height: 6,
    frames: 1,
    note: 'Optional SNOW-only roof cap overlay (2× 188×12px tiles = 376px width; covers cornice + 4px drip onto top bar edge).',
  },
  unit_wall_tile: {
    path: 'exterior/unit_wall_tile.png',
    enabled: false,
    width: 16,
    height: 16,
    frames: 1,
    note: 'Seamless transparent wall texture tile (32×32px at 2×, keep low-opacity over swatches).',
  },
  side_trim_tile: {
    path: 'exterior/side_trim_tile.png',
    enabled: false,
    width: 4,
    height: 16,
    frames: 1,
    note: 'Vertical outer edge trim/quoin tile (8×32px at 2×, mirrored on right wall).',
  },

  // === ROOFTOP (2) ===
  rooftop_plant: {
    path: 'rooftop/rooftop_plant.png',
    enabled: true,
    width: 16,
    height: 16,
    frames: 1,
    note: 'Terrace potted plant on the exterior Rooftop header (32×32px at 2×).',
  },
  string_lights: {
    path: 'rooftop/string_lights.png',
    enabled: true,
    width: 64,
    height: 12,
    frames: 2,
    fps: 1.2,
    note: '3× 128×24px tiles overlapped -2px (380px total, uniform 2px posts, synced 2-frame strip).',
  },

  // === UI ICONS (19) ===
  icon_heart: {
    path: 'ui/icon_heart.png',
    enabled: false,
    width: 12,
    height: 12,
    frames: 1,
    note: 'Rooftop reaction + floating pet heart particle.',
  },
  icon_sparkle: {
    path: 'ui/icon_sparkle.png',
    enabled: false,
    width: 12,
    height: 12,
    frames: 1,
    note: 'Rooftop sparkle reaction + desk buddy pet sparkle.',
  },
  icon_laugh: {
    path: 'ui/icon_laugh.png',
    enabled: false,
    width: 12,
    height: 12,
    frames: 1,
    note: 'Rooftop laugh reaction icon.',
  },
  icon_mail: {
    path: 'ui/icon_mail.png',
    enabled: false,
    width: 16,
    height: 16,
    frames: 1,
    note: 'Private mail / Slip Note button icon.',
  },
  icon_knock: {
    path: 'ui/icon_knock.png',
    enabled: false,
    width: 16,
    height: 16,
    frames: 1,
    note: 'Door Knock button icon.',
  },
  icon_star_filled: {
    path: 'ui/icon_star_filled.png',
    enabled: false,
    width: 10,
    height: 10,
    frames: 1,
    note: 'Filled rating star in Bookshelf modal.',
  },
  icon_star_empty: {
    path: 'ui/icon_star_empty.png',
    enabled: false,
    width: 10,
    height: 10,
    frames: 1,
    note: 'Empty rating star in Bookshelf modal.',
  },
  icon_weather_day: {
    path: 'ui/icon_weather_day.png',
    enabled: false,
    width: 16,
    height: 16,
    frames: 1,
    note: 'Header weather toggle icon: DAY.',
  },
  icon_weather_dusk: {
    path: 'ui/icon_weather_dusk.png',
    enabled: false,
    width: 16,
    height: 16,
    frames: 1,
    note: 'Header weather toggle icon: DUSK.',
  },
  icon_weather_night: {
    path: 'ui/icon_weather_night.png',
    enabled: false,
    width: 16,
    height: 16,
    frames: 1,
    note: 'Header weather toggle icon: NIGHT.',
  },
  icon_weather_rain: {
    path: 'ui/icon_weather_rain.png',
    enabled: false,
    width: 16,
    height: 16,
    frames: 1,
    note: 'Header weather toggle icon: RAIN.',
  },
  icon_weather_snow: {
    path: 'ui/icon_weather_snow.png',
    enabled: false,
    width: 16,
    height: 16,
    frames: 1,
    note: 'Header weather toggle icon: SNOW.',
  },
  icon_weather_storm: {
    path: 'ui/icon_weather_storm.png',
    enabled: false,
    width: 16,
    height: 16,
    frames: 1,
    note: 'Header weather toggle icon: STORM.',
  },
  icon_sound_on: {
    path: 'ui/icon_sound_on.png',
    enabled: false,
    width: 16,
    height: 16,
    frames: 1,
    note: 'Header audio toggle icon when unmuted.',
  },
  icon_sound_off: {
    path: 'ui/icon_sound_off.png',
    enabled: false,
    width: 16,
    height: 16,
    frames: 1,
    note: 'Header audio toggle icon when muted.',
  },
  icon_palette: {
    path: 'ui/icon_palette.png',
    enabled: false,
    width: 16,
    height: 16,
    frames: 1,
    note: 'Room palette customize button icon.',
  },
  icon_music: {
    path: 'ui/icon_music.png',
    enabled: false,
    width: 16,
    height: 16,
    frames: 1,
    note: 'Lo-Fi vibe picker button icon.',
  },
  icon_elevator_up: {
    path: 'ui/icon_elevator_up.png',
    enabled: false,
    width: 16,
    height: 16,
    frames: 1,
    note: 'Room elevator UP arrow button icon.',
  },
  icon_elevator_down: {
    path: 'ui/icon_elevator_down.png',
    enabled: false,
    width: 16,
    height: 16,
    frames: 1,
    note: 'Room elevator DOWN arrow button icon.',
  },
} satisfies Record<string, SpriteEntry>;

export type SpriteId = keyof typeof SPRITE_MANIFEST;

export const SPRITE_IDS = Object.keys(SPRITE_MANIFEST) as SpriteId[];

export const PET_TO_SPRITE_ID: Record<Exclude<PetType, 'none'>, SpriteId> = {
  cat: 'orange_tabby',
  black_cat: 'black_cat',
  shiba: 'shiba_pup',
  bunny: 'lop_bunny',
  frog: 'sleepy_frog',
  capybara: 'capybara',
  goldfish: 'goldfish_bowl',
  bird: 'tiny_bird',
  bat: 'night_bat',
  monstera: 'monstera_plant',
  cactus: 'flowering_cactus',
  bonsai: 'pixel_bonsai',
  mug: 'steaming_mug',
  lava_lamp: 'lava_lamp',
};

export const WEATHER_TO_SPRITE_ID: Record<AtmosphereMode, SpriteId> = {
  DAY: 'icon_weather_day',
  DUSK: 'icon_weather_dusk',
  NIGHT: 'icon_weather_night',
  RAIN: 'icon_weather_rain',
  SNOW: 'icon_weather_snow',
  STORM: 'icon_weather_storm',
};

export function getSpriteUrl(path: string): string {
  const base = (import.meta.env.BASE_URL || '/').replace(/\/+$/, '');
  const cleanPath = path.replace(/^\/+/, '');
  return `${base}/sprites/${cleanPath}`;
}
