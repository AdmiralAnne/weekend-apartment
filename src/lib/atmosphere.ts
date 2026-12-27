import type { AtmosphereMode } from './types';

export type TimeMode = 'auto' | 'morning' | 'dusk' | 'night';
export type TimeOfDay = 'morning' | 'dusk' | 'night';
export type WeatherKind = 'clear' | 'rain' | 'storm' | 'snow';

export interface AtmosphereState {
  timeMode: TimeMode;
  weather: WeatherKind;
}

export const TIME_MODES: readonly TimeMode[] = ['auto', 'morning', 'dusk', 'night'];
export const TIME_OF_DAY_OPTIONS: readonly TimeOfDay[] = ['morning', 'dusk', 'night'];
export const WEATHER_OPTIONS: readonly WeatherKind[] = ['clear', 'rain', 'storm', 'snow'];

export const ATMOSPHERE_STORAGE_KEY = 'tiny_apts_atmosphere_v2';

const LEGACY_STORAGE_KEYS = ['tiny_apts_atmosphere', 'twu_atmosphere', 'atmosphere'] as const;

function isTimeMode(value: unknown): value is TimeMode {
  return value === 'auto' || value === 'morning' || value === 'dusk' || value === 'night';
}

function isWeatherKind(value: unknown): value is WeatherKind {
  return value === 'clear' || value === 'rain' || value === 'storm' || value === 'snow';
}

/**
 * Resolves the local clock hour into one of the three sky phases:
 * - Morning: 05:00–16:59
 * - Dusk:    17:00–19:59
 * - Night:   20:00–04:59
 */
export function resolveLocalTimeOfDay(date: Date = new Date()): TimeOfDay {
  const hour = date.getHours();
  if (hour >= 5 && hour < 17) return 'morning';
  if (hour >= 17 && hour < 20) return 'dusk';
  return 'night';
}

export function resolveTimeOfDay(timeMode: TimeMode, date: Date = new Date()): TimeOfDay {
  return timeMode === 'auto' ? resolveLocalTimeOfDay(date) : timeMode;
}

/**
 * Returns milliseconds until the next local phase boundary (05:00, 17:00, or 20:00)
 * plus a small safety cushion so the clock has ticked past the hour mark.
 */
export function msUntilNextTimeBoundary(date: Date = new Date()): number {
  const next = new Date(date.getTime());
  const hour = date.getHours();
  if (hour < 5) {
    next.setHours(5, 0, 0, 250);
  } else if (hour < 17) {
    next.setHours(17, 0, 0, 250);
  } else if (hour < 20) {
    next.setHours(20, 0, 0, 250);
  } else {
    next.setDate(next.getDate() + 1);
    next.setHours(5, 0, 0, 250);
  }
  return Math.max(1000, next.getTime() - date.getTime());
}

/**
 * Migrates any legacy single-string AtmosphereMode preset into decoupled state.
 */
export function migrateLegacyAtmosphere(raw: string | null | undefined): AtmosphereState | null {
  if (!raw) return null;
  switch (raw.trim().toUpperCase()) {
    case 'DAY':
    case 'MORNING':
      return { timeMode: 'morning', weather: 'clear' };
    case 'DUSK':
      return { timeMode: 'dusk', weather: 'clear' };
    case 'NIGHT':
      return { timeMode: 'night', weather: 'clear' };
    case 'RAIN':
      return { timeMode: 'auto', weather: 'rain' };
    case 'STORM':
      return { timeMode: 'auto', weather: 'storm' };
    case 'SNOW':
      return { timeMode: 'auto', weather: 'snow' };
    default:
      return null;
  }
}

export function getDefaultAtmosphereState(date: Date = new Date()): AtmosphereState {
  return {
    timeMode: 'auto',
    weather: date.getMonth() === 11 ? 'snow' : 'clear',
  };
}

export function loadAtmosphereState(): AtmosphereState {
  try {
    const raw = window.localStorage.getItem(ATMOSPHERE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AtmosphereState> | null;
      if (parsed && isTimeMode(parsed.timeMode) && isWeatherKind(parsed.weather)) {
        return { timeMode: parsed.timeMode, weather: parsed.weather };
      }
      // Handle accidental plain string written under v2 key
      if (typeof parsed === 'string') {
        const migrated = migrateLegacyAtmosphere(parsed);
        if (migrated) return migrated;
      }
    }

    for (const key of LEGACY_STORAGE_KEYS) {
      const legacy = window.localStorage.getItem(key);
      if (!legacy) continue;
      let candidate = legacy;
      try {
        const parsedLegacy = JSON.parse(legacy);
        if (typeof parsedLegacy === 'string') candidate = parsedLegacy;
      } catch {
        // plain string value
      }
      const migrated = migrateLegacyAtmosphere(candidate);
      if (migrated) {
        saveAtmosphereState(migrated);
        return migrated;
      }
    }
  } catch {
    // ignore storage errors
  }

  return getDefaultAtmosphereState();
}

export function saveAtmosphereState(state: AtmosphereState): void {
  try {
    window.localStorage.setItem(ATMOSPHERE_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage errors
  }
}

/**
 * Maps decoupled { timeOfDay, weather } to the legacy 6-mode enum used by
 * atmosphere_icons.png (96×16, 6 frames) and audioStore weather ambience sync.
 */
export function toLegacyAtmosphereMode(timeOfDay: TimeOfDay, weather: WeatherKind): AtmosphereMode {
  if (weather === 'rain') return 'RAIN';
  if (weather === 'storm') return 'STORM';
  if (weather === 'snow') return 'SNOW';
  if (timeOfDay === 'dusk') return 'DUSK';
  if (timeOfDay === 'night') return 'NIGHT';
  return 'DAY';
}

export function formatTimeOfDayLabel(timeOfDay: TimeOfDay): string {
  switch (timeOfDay) {
    case 'dusk':
      return 'DUSK';
    case 'night':
      return 'NIGHT';
    case 'morning':
    default:
      return 'MORNING';
  }
}

export function formatWeatherLabel(weather: WeatherKind): string {
  switch (weather) {
    case 'rain':
      return 'RAIN';
    case 'storm':
      return 'STORM';
    case 'snow':
      return 'SNOW';
    case 'clear':
    default:
      return 'CLEAR';
  }
}

export function formatAtmosphereBadge(timeOfDay: TimeOfDay, weather: WeatherKind): string {
  if (weather === 'clear') {
    return formatTimeOfDayLabel(timeOfDay);
  }
  return `${formatTimeOfDayLabel(timeOfDay)} · ${formatWeatherLabel(weather)}`;
}

export interface SkyPalette {
  bg: string;
  band: string;
  deep: string;
  windowGlass: string;
  text: string;
  headerBg: string;
  starOpacity: number;
}

export function getSkyPalette(timeOfDay: TimeOfDay, weather: WeatherKind): SkyPalette {
  if (weather === 'clear') {
    if (timeOfDay === 'dusk') {
      return {
        bg: '#F2B588',
        band: '#D9866C',
        deep: '#6D4C6E',
        windowGlass: '#C98A7A',
        text: '#1C1917',
        headerBg: '#F6E7D1',
        starOpacity: 0.4,
      };
    }
    if (timeOfDay === 'night') {
      return {
        bg: '#222034',
        band: '#2F2C4A',
        deep: '#191726',
        windowGlass: '#26243D',
        text: '#F6F1E3',
        headerBg: '#F6F1E3',
        starOpacity: 1,
      };
    }
    return {
      bg: '#E8F2F8',
      band: '#CBE2F2',
      deep: '#9EC6E3',
      windowGlass: '#B9D6E8',
      text: '#1C1917',
      headerBg: '#F6F1E3',
      starOpacity: 0,
    };
  }

  if (weather === 'snow') {
    if (timeOfDay === 'dusk') {
      return {
        bg: '#D6A49B',
        band: '#A67282',
        deep: '#5C4468',
        windowGlass: '#997080',
        text: '#1C1917',
        headerBg: '#F1E2E0',
        starOpacity: 0.35,
      };
    }
    if (timeOfDay === 'night') {
      return {
        bg: '#2B3A63',
        band: '#1E2A4D',
        deep: '#121A33',
        windowGlass: '#223055',
        text: '#F6F1E3',
        headerBg: '#E6EBF5',
        starOpacity: 0.85,
      };
    }
    return {
      bg: '#B9CBE0',
      band: '#8DA4BF',
      deep: '#5F7796',
      windowGlass: '#9BB4CF',
      text: '#1C1917',
      headerBg: '#EDF3F8',
      starOpacity: 0.25,
    };
  }

  if (weather === 'rain') {
    if (timeOfDay === 'dusk') {
      return {
        bg: '#7D6A7A',
        band: '#5E4D63',
        deep: '#3D3B56',
        windowGlass: '#5C5068',
        text: '#F6F1E3',
        headerBg: '#EAE4EB',
        starOpacity: 0,
      };
    }
    if (timeOfDay === 'night') {
      return {
        bg: '#323F57',
        band: '#232D42',
        deep: '#181E2E',
        windowGlass: '#29344A',
        text: '#F6F1E3',
        headerBg: '#E2E7F0',
        starOpacity: 0,
      };
    }
    return {
      bg: '#8C9AA8',
      band: '#6F7E8D',
      deep: '#556270',
      windowGlass: '#6A7B8C',
      text: '#1C1917',
      headerBg: '#EAECEF',
      starOpacity: 0,
    };
  }

  // weather === 'storm'
  if (timeOfDay === 'dusk') {
    return {
      bg: '#52405D',
      band: '#3B2F4D',
      deep: '#24233C',
      windowGlass: '#3C3250',
      text: '#F6F1E3',
      headerBg: '#E8E3ED',
      starOpacity: 0,
    };
  }
  if (timeOfDay === 'morning') {
    return {
      bg: '#616E8A',
      band: '#4C5873',
      deep: '#38435C',
      windowGlass: '#4B5670',
      text: '#F6F1E3',
      headerBg: '#E6E9F0',
      starOpacity: 0,
    };
  }
  return {
    bg: '#2F3654',
    band: '#252B45',
    deep: '#171B2E',
    windowGlass: '#2D3452',
    text: '#F6F1E3',
    headerBg: '#E7E9F0',
    starOpacity: 0,
  };
}

export interface CloudTonePalette {
  highlight: string;
  mid: string;
  shadow: string;
}

export function getCloudTonePalette(timeOfDay: TimeOfDay, weather: WeatherKind): CloudTonePalette {
  if (weather === 'snow') {
    if (timeOfDay === 'dusk') {
      return { highlight: '#F0D5DC', mid: '#CFAAB8', shadow: '#9B758B' };
    }
    if (timeOfDay === 'night') {
      return { highlight: '#8FA3C4', mid: '#6E82A6', shadow: '#4B5D80' };
    }
    return { highlight: '#EBF2F7', mid: '#DCE6F0', shadow: '#BCCBDB' };
  }

  if (weather === 'rain') {
    if (timeOfDay === 'dusk') {
      return { highlight: '#A894A6', mid: '#8A768C', shadow: '#63536B' };
    }
    if (timeOfDay === 'night') {
      return { highlight: '#5B6882', mid: '#45506B', shadow: '#2E374F' };
    }
    return { highlight: '#C4CDD6', mid: '#B2BEC9', shadow: '#8F9EAD' };
  }

  if (weather === 'storm') {
    if (timeOfDay === 'dusk') {
      return { highlight: '#6E5E7B', mid: '#534561', shadow: '#382E47' };
    }
    if (timeOfDay === 'morning') {
      return { highlight: '#7D8AA3', mid: '#64718C', shadow: '#4A5670' };
    }
    return { highlight: '#495270', mid: '#363E59', shadow: '#262C42' };
  }

  // weather === 'clear'
  if (timeOfDay === 'dusk') {
    return { highlight: '#FFE0C2', mid: '#E6A895', shadow: '#9E7088' };
  }
  if (timeOfDay === 'night') {
    return { highlight: '#474368', mid: '#383457', shadow: '#2A2742' };
  }
  return { highlight: '#FFFDF7', mid: '#F3EEE2', shadow: '#E6DCC8' };
}

export interface SnowTintConfig {
  overlayBg: string;
  sillFilter: string;
  proceduralTop: string;
  proceduralStripe: string;
  proceduralBorder: string;
  particleTint: string | null;
  fallbackFlakeBg: string;
}

export function getSnowTintConfig(timeOfDay: TimeOfDay): SnowTintConfig {
  switch (timeOfDay) {
    case 'dusk':
      return {
        overlayBg: 'rgba(96, 58, 86, 0.24)',
        sillFilter: 'brightness(0.84) saturate(0.90)',
        proceduralTop: '#EAD3DC',
        proceduralStripe: '#C9B0C0',
        proceduralBorder: '#9A788E',
        particleTint: 'rgba(218, 178, 204, 0.44)',
        fallbackFlakeBg: '#EFE0E8',
      };
    case 'night':
      return {
        overlayBg: 'rgba(16, 26, 54, 0.44)',
        sillFilter: 'brightness(0.70) saturate(0.92)',
        proceduralTop: '#9DB4D6',
        proceduralStripe: '#6F87B0',
        proceduralBorder: '#4A5F85',
        particleTint: 'rgba(116, 146, 198, 0.58)',
        fallbackFlakeBg: '#9DB4D6',
      };
    case 'morning':
    default:
      return {
        overlayBg: 'transparent',
        sillFilter: 'brightness(0.92) saturate(0.94)',
        proceduralTop: '#FFFDF7',
        proceduralStripe: '#E4EFF7',
        proceduralBorder: '#C4D6E8',
        particleTint: null,
        fallbackFlakeBg: '#FFFDF7',
      };
  }
}

export function getRoomWallTint(timeOfDay: TimeOfDay, weather: WeatherKind): string {
  if (timeOfDay === 'night') {
    if (weather === 'storm') return 'rgba(24, 30, 60, 0.30)';
    if (weather === 'snow') return 'rgba(24, 34, 64, 0.24)';
    if (weather === 'rain') return 'rgba(26, 32, 58, 0.26)';
    return 'rgba(28, 25, 56, 0.24)';
  }
  if (timeOfDay === 'dusk') {
    if (weather === 'storm') return 'rgba(66, 44, 78, 0.24)';
    if (weather === 'snow') return 'rgba(156, 102, 118, 0.16)';
    if (weather === 'rain') return 'rgba(98, 78, 96, 0.18)';
    return 'rgba(229, 134, 86, 0.14)';
  }
  // morning
  if (weather === 'storm') return 'rgba(42, 54, 78, 0.20)';
  if (weather === 'snow') return 'rgba(165, 200, 232, 0.16)';
  if (weather === 'rain') return 'rgba(65, 86, 108, 0.14)';
  return 'rgba(255, 245, 214, 0.08)';
}

export function getWindowFrameFilter(timeOfDay: TimeOfDay, weather: WeatherKind): string {
  if (timeOfDay === 'night') {
    return weather === 'clear'
      ? 'brightness(0.72) saturate(0.78)'
      : 'brightness(0.68) saturate(0.78)';
  }
  if (timeOfDay === 'dusk') {
    return weather === 'storm'
      ? 'brightness(0.76) saturate(0.82)'
      : weather === 'clear'
      ? 'brightness(0.88) saturate(0.92)'
      : 'brightness(0.82) saturate(0.84)';
  }
  // morning
  if (weather === 'storm') return 'brightness(0.80) saturate(0.80)';
  if (weather === 'rain' || weather === 'snow') return 'brightness(0.88) saturate(0.84)';
  return 'brightness(1) saturate(1)';
}

export function getSkylineBaseFilter(timeOfDay: TimeOfDay, weather: WeatherKind): string {
  if (timeOfDay === 'night') {
    return 'brightness(0.72) saturate(0.80)';
  }
  if (timeOfDay === 'dusk') {
    return weather === 'storm'
      ? 'brightness(0.78) saturate(0.82)'
      : 'brightness(0.86) saturate(0.90)';
  }
  // morning
  if (weather === 'storm') return 'brightness(0.80) saturate(0.80)';
  if (weather === 'rain' || weather === 'snow') return 'brightness(0.88) saturate(0.84)';
  return 'brightness(1) saturate(1)';
}

export function getSkylineLightsOpacityClass(timeOfDay: TimeOfDay, weather: WeatherKind): string {
  if (timeOfDay === 'night') return 'opacity-100';
  if (timeOfDay === 'dusk') return 'opacity-[0.72]';
  // morning
  if (weather === 'storm') return 'opacity-[0.50]';
  if (weather === 'rain' || weather === 'snow') return 'opacity-[0.28]';
  return 'opacity-0';
}
