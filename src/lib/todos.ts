import type { Unit } from './types';

export const MAX_ACTIVE_TODOS = 50;
export const MAX_ARCHIVED_TODOS = 200;
export const MAX_TODO_TEXT = 80;
export const AUTO_ARCHIVE_MS = 12 * 60 * 60 * 1000;
export const NOW_WATCHING_MAX_LENGTH = 60;

export interface TodoItem {
  id: string;
  text: string;
  done: boolean;
  createdAt: number;
  completedAt: number | null;
}

export interface ArchivedTodoItem {
  id: string;
  text: string;
  completedAt: number;
  archivedAt: number;
}

export interface TodoState {
  active: TodoItem[];
  archived: ArchivedTodoItem[];
  allTimeCompleted: number;
}

export function emptyTodoState(): TodoState {
  return { active: [], archived: [], allTimeCompleted: 0 };
}

export function getTodoCacheKey(userId: string): string {
  return `tiny_apts_todos_cache_v1_${userId}`;
}

export function getTodoMigratedKey(userId: string): string {
  return `tiny_apts_todos_migrated_v1_${userId}`;
}

export function getLegacyUnitTodosKey(towerId: string, unitId: string): string {
  return `tiny_apts_todos_v1_${towerId}_${unitId}`;
}

export function getNowWatchingLegacyKey(towerId: string, unitId: string): string {
  return `tiny_apts_now_watching_${towerId}_${unitId}`;
}

export function getNowWatchingMigratedKey(towerId: string, unitId: string): string {
  return `tiny_apts_now_watching_migrated_v1_${towerId}_${unitId}`;
}

function createTodoId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `td_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function sanitizeActiveItem(raw: unknown): TodoItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const id =
    typeof r.id === 'string' && r.id.trim().length > 0
      ? r.id.trim().slice(0, 64)
      : createTodoId();
  const text = typeof r.text === 'string' ? r.text.trim().slice(0, MAX_TODO_TEXT) : '';
  if (!text) return null;
  const done = Boolean(r.done);
  const createdAt =
    typeof r.createdAt === 'number' && Number.isFinite(r.createdAt) ? Math.floor(r.createdAt) : Date.now();
  const completedAt =
    done && typeof r.completedAt === 'number' && Number.isFinite(r.completedAt)
      ? Math.floor(r.completedAt)
      : done
        ? createdAt
        : null;
  return { id, text, done, createdAt, completedAt };
}

function sanitizeArchivedItem(raw: unknown): ArchivedTodoItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const id =
    typeof r.id === 'string' && r.id.trim().length > 0
      ? r.id.trim().slice(0, 64)
      : createTodoId();
  const text = typeof r.text === 'string' ? r.text.trim().slice(0, MAX_TODO_TEXT) : '';
  if (!text) return null;
  const archivedAt =
    typeof r.archivedAt === 'number' && Number.isFinite(r.archivedAt)
      ? Math.floor(r.archivedAt)
      : Date.now();
  const completedAt =
    typeof r.completedAt === 'number' && Number.isFinite(r.completedAt)
      ? Math.floor(r.completedAt)
      : archivedAt;
  return { id, text, completedAt, archivedAt };
}

/**
 * Defensively validates and bounds arbitrary local/Firestore todo payloads.
 */
export function sanitizeTodoState(raw: unknown): TodoState {
  if (!raw || typeof raw !== 'object') return emptyTodoState();
  const r = raw as Record<string, unknown>;
  const active = Array.isArray(r.active)
    ? r.active
        .map(sanitizeActiveItem)
        .filter((item): item is TodoItem => item !== null)
        .slice(0, MAX_ACTIVE_TODOS)
    : [];
  const archived = Array.isArray(r.archived)
    ? r.archived
        .map(sanitizeArchivedItem)
        .filter((item): item is ArchivedTodoItem => item !== null)
        .slice(0, MAX_ARCHIVED_TODOS)
    : [];
  const rawTotal = r.allTimeCompleted;
  const parsedTotal =
    typeof rawTotal === 'number' && Number.isFinite(rawTotal) && rawTotal >= 0
      ? Math.floor(rawTotal)
      : 0;
  const allTimeCompleted = Math.max(parsedTotal, archived.length);
  return { active, archived, allTimeCompleted };
}

/**
 * Pure lazy 12-hour auto-archive helper (zero timers / rAF).
 * Moves completed active items >= 12h old to the front of archived (newest-first),
 * increments allTimeCompleted by exact count moved, and caps archived at MAX_ARCHIVED_TODOS
 * without reducing allTimeCompleted.
 */
export function archiveExpiredTodos(
  state: TodoState,
  now = Date.now()
): { state: TodoState; changed: boolean } {
  const remaining: TodoItem[] = [];
  const newlyArchived: ArchivedTodoItem[] = [];

  for (const item of state.active) {
    if (item.done && item.completedAt !== null && now - item.completedAt >= AUTO_ARCHIVE_MS) {
      newlyArchived.push({
        id: item.id,
        text: item.text,
        completedAt: item.completedAt,
        archivedAt: now,
      });
    } else {
      remaining.push(item);
    }
  }

  if (newlyArchived.length === 0 && state.archived.length <= MAX_ARCHIVED_TODOS) {
    return { state, changed: false };
  }

  newlyArchived.sort((a, b) => b.completedAt - a.completedAt);
  const nextArchived = [...newlyArchived, ...state.archived].slice(0, MAX_ARCHIVED_TODOS);
  const nextAllTime = Math.max(
    state.allTimeCompleted + newlyArchived.length,
    nextArchived.length
  );

  return {
    state: {
      active: remaining,
      archived: nextArchived,
      allTimeCompleted: nextAllTime,
    },
    changed: true,
  };
}

export function addTodo(state: TodoState, rawText: string, now = Date.now()): TodoState {
  if (state.active.length >= MAX_ACTIVE_TODOS) return state;
  const text = rawText.trim().slice(0, MAX_TODO_TEXT);
  if (!text) return state;
  const item: TodoItem = {
    id: createTodoId(),
    text,
    done: false,
    createdAt: now,
    completedAt: null,
  };
  return {
    ...state,
    active: [...state.active, item],
  };
}

export function toggleTodo(state: TodoState, id: string, now = Date.now()): TodoState {
  return {
    ...state,
    active: state.active.map((item) => {
      if (item.id !== id) return item;
      const nextDone = !item.done;
      return {
        ...item,
        done: nextDone,
        completedAt: nextDone ? now : null,
      };
    }),
  };
}

export function updateTodoText(state: TodoState, id: string, rawText: string): TodoState {
  const text = rawText.trim().slice(0, MAX_TODO_TEXT);
  if (!text) return state;
  return {
    ...state,
    active: state.active.map((item) => (item.id === id ? { ...item, text } : item)),
  };
}

export function moveTodo(state: TodoState, index: number, delta: -1 | 1): TodoState {
  const target = index + delta;
  if (index < 0 || index >= state.active.length || target < 0 || target >= state.active.length) {
    return state;
  }
  const active = [...state.active];
  const [moved] = active.splice(index, 1);
  active.splice(target, 0, moved);
  return { ...state, active };
}

export function deleteTodo(state: TodoState, id: string): TodoState {
  return {
    ...state,
    active: state.active.filter((item) => item.id !== id),
  };
}

export function restoreArchivedTodo(
  state: TodoState,
  id: string,
  now = Date.now()
): { state: TodoState; restored: boolean; error?: string } {
  const found = state.archived.find((item) => item.id === id);
  if (!found) return { state, restored: false };
  if (state.active.length >= MAX_ACTIVE_TODOS) {
    return {
      state,
      restored: false,
      error: `Active list is full (${MAX_ACTIVE_TODOS} / ${MAX_ACTIVE_TODOS}). Finish or delete a task first.`,
    };
  }
  return {
    state: {
      active: [
        ...state.active,
        {
          id: found.id,
          text: found.text,
          done: false,
          createdAt: now,
          completedAt: null,
        },
      ],
      archived: state.archived.filter((item) => item.id !== id),
      allTimeCompleted: Math.max(0, state.allTimeCompleted - 1),
    },
    restored: true,
  };
}

export function deleteArchivedTodo(state: TodoState, id: string): TodoState {
  return {
    ...state,
    archived: state.archived.filter((item) => item.id !== id),
  };
}

export function clearArchivedTodos(state: TodoState): TodoState {
  return { ...state, archived: [] };
}

export function formatArchiveCountdown(completedAt: number, now = Date.now()): string {
  const remainingMs = Math.max(0, AUTO_ARCHIVE_MS - (now - completedAt));
  if (remainingMs <= 0) return 'Archives soon';
  const hours = Math.ceil(remainingMs / (60 * 60 * 1000));
  return hours <= 1 ? 'Archives in <1h' : `Archives in ${hours}h`;
}

export function formatShortArchiveDate(ts: number): string {
  try {
    return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  } catch {
    return '';
  }
}

/* ---------- User-keyed instant-paint cache (display only) ---------- */

export function readTodoCache(userId: string): TodoState | null {
  if (!userId) return null;
  try {
    const raw = window.localStorage.getItem(getTodoCacheKey(userId));
    if (!raw) return null;
    const sanitized = sanitizeTodoState(JSON.parse(raw));
    return archiveExpiredTodos(sanitized).state;
  } catch {
    return null;
  }
}

export function writeTodoCache(userId: string, state: TodoState): void {
  if (!userId) return;
  try {
    window.localStorage.setItem(getTodoCacheKey(userId), JSON.stringify(state));
  } catch {
    // Ignore storage errors
  }
}

export function readLegacyUnitTodos(towerId: string, unitId: string): TodoState | null {
  if (!towerId || !unitId) return null;
  try {
    const raw = window.localStorage.getItem(getLegacyUnitTodosKey(towerId, unitId));
    if (!raw) return null;
    const sanitized = sanitizeTodoState(JSON.parse(raw));
    if (sanitized.active.length === 0 && sanitized.archived.length === 0) return null;
    const archived = archiveExpiredTodos(sanitized).state;
    return {
      ...archived,
      allTimeCompleted: archived.archived.length,
    };
  } catch {
    return null;
  }
}

/* ---------- NOW WATCHING single authoritative source ---------- */

export function legacyFirstGameLabel(unit: Unit): string {
  const legacyGame = unit.games?.find((g) => g.playing) || unit.games?.[0];
  return legacyGame?.title ? legacyGame.title.trim().slice(0, NOW_WATCHING_MAX_LENGTH) : '';
}

/**
 * Explicit definedness check:
 * - If unit.nowWatching is defined (including ""), use it verbatim so explicit "" stays empty.
 * - Fall back to legacy unit.games[0] only when unit.nowWatching === undefined.
 */
export function resolveUnitNowWatching(unit: Unit): string {
  return unit.nowWatching !== undefined ? unit.nowWatching : legacyFirstGameLabel(unit);
}
