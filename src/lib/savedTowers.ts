import { ALL_UNITS, type SavedTower, type UnitId } from './types';

const STORAGE_KEY = 'twu_saved_towers';
const MAX_SAVED_TOWERS = 25;

const VALID_UNIT_IDS = new Set<string>(ALL_UNITS.map((u) => u.unitId));

function sortSavedTowers(list: SavedTower[]): SavedTower[] {
  return [...list].sort((a, b) => {
    const aPriority = a.unitId || a.isHost ? 1 : 0;
    const bPriority = b.unitId || b.isHost ? 1 : 0;
    if (aPriority !== bPriority) return bPriority - aPriority;
    return b.lastVisitedAt - a.lastVisitedAt;
  });
}

function persist(list: SavedTower[]): SavedTower[] {
  const sorted = sortSavedTowers(list).slice(0, MAX_SAVED_TOWERS);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(sorted));
  } catch {
    // ignore storage quota errors
  }
  return sorted;
}

export function loadSavedTowers(): SavedTower[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const valid: SavedTower[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const towerId = typeof item.towerId === 'string' ? item.towerId.trim().toUpperCase() : '';
      const code = typeof item.code === 'string' ? item.code.trim().toUpperCase() : towerId;
      const name = typeof item.name === 'string' ? item.name.trim().slice(0, 32) : '';
      if (!towerId || !name || seen.has(towerId)) continue;
      seen.add(towerId);
      const unitId =
        typeof item.unitId === 'string' && VALID_UNIT_IDS.has(item.unitId)
          ? (item.unitId as UnitId)
          : null;
      valid.push({
        towerId,
        code,
        name,
        unitId,
        ownerName: typeof item.ownerName === 'string' && item.ownerName.trim() ? item.ownerName.trim().slice(0, 14) : null,
        isHost: Boolean(item.isHost),
        lastVisitedAt: typeof item.lastVisitedAt === 'number' ? item.lastVisitedAt : Date.now(),
      });
    }
    return sortSavedTowers(valid).slice(0, MAX_SAVED_TOWERS);
  } catch {
    return [];
  }
}

export function upsertSavedTower(
  entry: {
    towerId: string;
    code: string;
    name: string;
    unitId?: UnitId | null;
    ownerName?: string | null;
    isHost?: boolean;
    lastVisitedAt?: number;
  },
  existingList?: SavedTower[]
): SavedTower[] {
  const list = existingList ?? loadSavedTowers();
  const key = entry.towerId.trim().toUpperCase();
  const prev = list.find((t) => t.towerId === key);
  const nextItem: SavedTower = {
    towerId: key,
    code: entry.code.trim().toUpperCase(),
    name: entry.name.trim().slice(0, 32),
    unitId: entry.unitId !== undefined ? entry.unitId : prev?.unitId ?? null,
    ownerName: entry.ownerName !== undefined ? entry.ownerName : prev?.ownerName ?? null,
    isHost: entry.isHost !== undefined ? entry.isHost : prev?.isHost ?? false,
    lastVisitedAt: entry.lastVisitedAt ?? Date.now(),
  };
  const rest = list.filter((t) => t.towerId !== key);
  return persist([nextItem, ...rest]);
}

export function clearSavedTowerUnit(towerId: string, existingList?: SavedTower[]): SavedTower[] {
  const list = existingList ?? loadSavedTowers();
  const key = towerId.trim().toUpperCase();
  const next = list.map((t) =>
    t.towerId === key ? { ...t, unitId: null, ownerName: null } : t
  );
  return persist(next);
}

export function removeSavedTower(towerId: string, existingList?: SavedTower[]): SavedTower[] {
  const list = existingList ?? loadSavedTowers();
  const key = towerId.trim().toUpperCase();
  return persist(list.filter((t) => t.towerId !== key));
}

export function replaceSavedTowers(nextList: SavedTower[]): SavedTower[] {
  return persist(nextList);
}

export function clearSavedTowers(): SavedTower[] {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore storage quota errors
  }
  return [];
}

const SEEN_KNOCKS_KEY = 'twu_seen_knocks';

function loadSeenKnocksMap(): Record<string, number> {
  try {
    const raw = localStorage.getItem(SEEN_KNOCKS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    return parsed as Record<string, number>;
  } catch {
    return {};
  }
}

export function getLastSeenKnocks(towerId: string, unitId: UnitId): number {
  const map = loadSeenKnocksMap();
  const key = `${towerId.trim().toUpperCase()}_${unitId}`;
  const val = map[key];
  return typeof val === 'number' && Number.isFinite(val) ? val : 0;
}

export function setLastSeenKnocks(towerId: string, unitId: UnitId, knocks: number): void {
  try {
    const map = loadSeenKnocksMap();
    const key = `${towerId.trim().toUpperCase()}_${unitId}`;
    map[key] = Math.max(0, Math.floor(knocks));
    localStorage.setItem(SEEN_KNOCKS_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

const LAST_SESSION_KEY = 'tiny-apartments:last-session';

export interface LastSession {
  towerCode: string;
  unitId: UnitId | null;
}

export function loadLastSession(): LastSession | null {
  try {
    const raw = localStorage.getItem(LAST_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { towerCode?: unknown; unitId?: unknown } | null;
    if (!parsed || typeof parsed !== 'object') return null;
    const towerCode =
      typeof parsed.towerCode === 'string' ? parsed.towerCode.trim().toUpperCase() : '';
    if (!towerCode) return null;
    const unitId =
      typeof parsed.unitId === 'string' && VALID_UNIT_IDS.has(parsed.unitId)
        ? (parsed.unitId as UnitId)
        : null;
    return { towerCode, unitId };
  } catch {
    return null;
  }
}

export function saveLastSession(towerCode: string, unitId: UnitId | null): void {
  const cleanCode = towerCode.trim().toUpperCase();
  if (!cleanCode) return;
  try {
    localStorage.setItem(
      LAST_SESSION_KEY,
      JSON.stringify({
        towerCode: cleanCode,
        unitId: unitId && VALID_UNIT_IDS.has(unitId) ? unitId : null,
      })
    );
  } catch {
    // ignore storage errors
  }
}

export function clearLastSession(): void {
  try {
    localStorage.removeItem(LAST_SESSION_KEY);
  } catch {
    // ignore storage errors
  }
}
