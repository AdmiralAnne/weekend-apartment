export type NavView = 'home' | 'tower' | 'room' | 'rooftop';

export interface HistoryNavState {
  tinyWalkUp: true;
  depth: number;
  view: NavView;
  towerCode: string | null;
  unitId: string | null;
  modal: string | null;
  confirm: string | null;
}

export type NavPayload = Omit<HistoryNavState, 'tinyWalkUp' | 'depth'>;

export function createNavState(payload: NavPayload, depth: number): HistoryNavState {
  return {
    tinyWalkUp: true,
    depth: Math.max(0, Math.floor(depth)),
    view: payload.view,
    towerCode: payload.view === 'home' ? null : payload.towerCode,
    unitId: payload.view === 'room' ? payload.unitId : null,
    modal: payload.modal ?? null,
    confirm: payload.confirm ?? null,
  };
}

export function isHistoryNavState(raw: unknown): raw is HistoryNavState {
  if (!raw || typeof raw !== 'object') return false;
  const s = raw as Record<string, unknown>;
  return (
    s.tinyWalkUp === true &&
    typeof s.depth === 'number' &&
    Number.isFinite(s.depth) &&
    s.depth >= 0 &&
    (s.view === 'home' || s.view === 'tower' || s.view === 'room' || s.view === 'rooftop')
  );
}

export function readCurrentNavState(): HistoryNavState | null {
  try {
    const raw = window.history.state;
    return isHistoryNavState(raw) ? raw : null;
  } catch {
    return null;
  }
}

export function buildUrlForNav(payload: Pick<NavPayload, 'view' | 'towerCode'>): string {
  const url = new URL(window.location.href);
  if (payload.view === 'home' || !payload.towerCode) {
    url.searchParams.delete('tower');
  } else {
    url.searchParams.set('tower', payload.towerCode);
  }
  url.hash = '';
  return url.toString();
}

export function replaceNav(payload: NavPayload, explicitDepth?: number): HistoryNavState {
  const current = readCurrentNavState();
  const depth = explicitDepth !== undefined ? explicitDepth : current?.depth ?? 0;
  const next = createNavState(payload, depth);
  try {
    window.history.replaceState(next, '', buildUrlForNav(next));
  } catch {
    // ignore History API restrictions
  }
  return next;
}

export function pushNav(payload: NavPayload, baseDepth?: number): HistoryNavState {
  const current = readCurrentNavState();
  const prevDepth = baseDepth !== undefined ? baseDepth : current?.depth ?? 0;
  const next = createNavState(payload, prevDepth + 1);
  try {
    window.history.pushState(next, '', buildUrlForNav(next));
  } catch {
    // ignore History API restrictions
  }
  return next;
}

/**
 * Counts how many history entries sit above `view === 'tower'` in the current
 * Tiny Walk-Up stack (room/rooftop = +1, modal = +1, confirm = +1).
 * Used when returning directly from a nested room modal/confirm back to tower.
 */
export function stepsAboveTower(state: HistoryNavState | null): number {
  if (!state) return 0;
  let steps = 0;
  if (state.view === 'room' || state.view === 'rooftop') steps += 1;
  if (state.modal) steps += 1;
  if (state.confirm) steps += 1;
  return steps;
}

/**
 * Goes back `steps` entries if the current history entry is a pushed child entry
 * deep enough to support it. Otherwise runs `fallback()` (which should replaceState).
 */
export function popNavSteps(steps: number, fallback: () => void): boolean {
  const current = readCurrentNavState();
  if (steps > 0 && current && current.depth >= steps) {
    try {
      window.history.go(-steps);
      return true;
    } catch {
      // fall through to fallback
    }
  }
  fallback();
  return false;
}

/**
 * Pops `steps` entries and resolves once the resulting `popstate` fires
 * (or after a short safety timeout), preventing pushState/popstate races
 * for multi-step transitions like DisplayName confirm -> claim room.
 */
export function popNavStepsAsync(steps: number): Promise<boolean> {
  const current = readCurrentNavState();
  if (!(steps > 0 && current && current.depth >= steps)) {
    return Promise.resolve(false);
  }
  return new Promise((resolve) => {
    let settled = false;
    const finish = (popped: boolean) => {
      if (settled) return;
      settled = true;
      window.removeEventListener('popstate', onPop);
      window.clearTimeout(timer);
      resolve(popped);
    };
    const onPop = () => finish(true);
    const timer = window.setTimeout(() => finish(true), 160);
    window.addEventListener('popstate', onPop, { once: true });
    try {
      window.history.go(-steps);
    } catch {
      finish(false);
    }
  });
}
