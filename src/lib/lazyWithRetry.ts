import { lazy, type ComponentType } from 'react';

const RETRY_DELAY_MS = 250;
const RELOAD_GUARD_KEY = 'tiny-apartments:lazy-reload';

function isChunkLoadError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  return (
    /failed to fetch dynamically imported module/i.test(msg) ||
    /importing a module script failed/i.test(msg) ||
    /error loading dynamically imported module/i.test(msg) ||
    /loading chunk [\w-]+ failed/i.test(msg) ||
    /load failed/i.test(msg)
  );
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function reloadOnceForStaleChunk(): boolean {
  try {
    if (window.sessionStorage.getItem(RELOAD_GUARD_KEY) === '1') {
      return false;
    }
    window.sessionStorage.setItem(RELOAD_GUARD_KEY, '1');
    window.location.reload();
    return true;
  } catch {
    return false;
  }
}

export function clearLazyReloadGuard(): void {
  try {
    window.sessionStorage.removeItem(RELOAD_GUARD_KEY);
  } catch {
    // ignore storage errors
  }
}

/**
 * Wraps React.lazy() with a single automatic retry and a guarded one-time reload
 * for stale chunk hashes or transient dynamic-import fetch failures.
 */
export function lazyWithRetry<T extends ComponentType<any>>(
  factory: () => Promise<{ default: T }>
) {
  return lazy(async () => {
    try {
      const mod = await factory();
      clearLazyReloadGuard();
      return mod;
    } catch (firstErr) {
      if (!isChunkLoadError(firstErr)) {
        throw firstErr;
      }
      await wait(RETRY_DELAY_MS);
      try {
        const mod = await factory();
        clearLazyReloadGuard();
        return mod;
      } catch (secondErr) {
        if (isChunkLoadError(secondErr) && reloadOnceForStaleChunk()) {
          // Keep the promise pending while the browser reloads to avoid flashing ErrorBoundary.
          return new Promise<{ default: T }>(() => {});
        }
        throw secondErr;
      }
    }
  });
}
