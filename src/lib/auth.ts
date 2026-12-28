import {
  GoogleAuthProvider,
  linkWithPopup,
  signInAnonymously,
  signInWithCredential,
  signOut,
  type OAuthCredential,
  type User,
  type UserCredential,
} from 'firebase/auth';
import { auth } from './firebase';
import { ALL_UNITS, type SavedTower, type UnitId } from './types';

export const MAX_JOINED_TOWERS = 25;

const VALID_UNIT_IDS = new Set<string>(ALL_UNITS.map((u) => u.unitId));

function createGoogleProvider(): GoogleAuthProvider {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  return provider;
}

/**
 * Reliable check for whether a Firebase Auth user is linked to Google
 * (handles cases where top-level isAnonymous or email lag after linkWithPopup).
 */
export function isGoogleLinked(user: User | null | undefined): boolean {
  if (!user) return false;
  return Boolean(
    !user.isAnonymous ||
      user.providerData?.some((provider) => provider.providerId === 'google.com')
  );
}

/**
 * Extracts the Google email from providerData first, falling back to top-level user.email.
 */
export function getGoogleEmail(user: User | null | undefined): string | null {
  if (!user) return null;
  const googleProviderEmail = user.providerData?.find(
    (provider) => provider.providerId === 'google.com' && Boolean(provider.email)
  )?.email;
  return googleProviderEmail || user.email || null;
}

let pendingAnonSignIn: Promise<User> | null = null;

/**
 * Hydrates persisted Firebase Auth state first (`auth.authStateReady()`) and only falls
 * back to `signInAnonymously(auth)` when no persisted session exists. Guarded by a
 * module-level single-flight promise so React StrictMode double-mounts cannot race.
 */
export async function ensureSignedIn(): Promise<User> {
  await auth.authStateReady();
  if (auth.currentUser) {
    return auth.currentUser;
  }
  if (!pendingAnonSignIn) {
    pendingAnonSignIn = signInAnonymously(auth)
      .then((cred) => cred.user)
      .finally(() => {
        pendingAnonSignIn = null;
      });
  }
  return pendingAnonSignIn;
}

/**
 * Initiates Google account linking on the current anonymous user.
 * MUST be invoked synchronously inside a click handler (zero prior awaits)
 * so iOS Safari and mobile browsers do not block the popup.
 */
export function startGoogleLink(user: User): Promise<UserCredential> {
  return linkWithPopup(user, createGoogleProvider());
}

/**
 * Extracts a pending Google OAuthCredential from an auth/credential-already-in-use error.
 * Keep the returned credential strictly in memory (e.g. a React ref), never localStorage.
 */
export function extractCredentialFromLinkError(error: unknown): OAuthCredential | null {
  if (!error || typeof error !== 'object') return null;
  try {
    return GoogleAuthProvider.credentialFromError(error as Parameters<typeof GoogleAuthProvider.credentialFromError>[0]);
  } catch {
    return null;
  }
}

export function extractEmailFromLinkError(error: unknown): string | null {
  if (!error || typeof error !== 'object') return null;
  const customData = (error as { customData?: { email?: unknown } }).customData;
  if (customData && typeof customData.email === 'string' && customData.email.trim()) {
    return customData.email.trim();
  }
  return null;
}

/**
 * Switches the active Firebase Auth session to an existing Google account
 * using an in-memory credential. Never deletes the prior anonymous user.
 */
export function completeAccountSwitch(credential: OAuthCredential): Promise<UserCredential> {
  return signInWithCredential(auth, credential);
}

/**
 * Signs out of the current Google-linked session and starts a fresh anonymous guest session.
 * Never deletes the prior account.
 */
export async function signOutToAnonymous(): Promise<User> {
  await signOut(auth);
  const cred = await signInAnonymously(auth);
  return cred.user;
}

/**
 * Returns a plain-language message for Firebase Auth popup/link errors,
 * or null when the user intentionally closed/cancelled the popup.
 */
export function mapAuthErrorMessage(error: unknown): string | null {
  const code = (error as { code?: string })?.code || '';
  if (
    code === 'auth/popup-closed-by-user' ||
    code === 'auth/cancelled-popup-request' ||
    code === 'auth/user-cancelled'
  ) {
    return null;
  }
  if (code === 'auth/popup-blocked') {
    return 'Popup was blocked. Allow popups for this site and try again.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Network error while connecting to Google. Check your connection and retry.';
  }
  if (code === 'auth/operation-not-allowed' || code === 'auth/configuration-not-found') {
    return 'Google sign-in is not enabled yet in Firebase Console.';
  }
  if (code === 'auth/unauthorized-domain') {
    return 'This domain is not authorized in Firebase Auth settings yet.';
  }
  if (code === 'auth/account-exists-with-different-credential') {
    return 'An account already exists with a different sign-in method.';
  }
  if (code === 'auth/provider-already-linked') {
    return 'This guest session is already linked to a Google account.';
  }
  return 'Could not connect Google account right now. Please try again.';
}

export function sortJoinedTowers(list: SavedTower[]): SavedTower[] {
  return [...list].sort((a, b) => {
    const aPriority = a.unitId || a.isHost ? 1 : 0;
    const bPriority = b.unitId || b.isHost ? 1 : 0;
    if (aPriority !== bPriority) return bPriority - aPriority;
    return b.lastVisitedAt - a.lastVisitedAt;
  });
}

export function sanitizeJoinedTowers(raw: unknown): SavedTower[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const valid: SavedTower[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const towerId = typeof obj.towerId === 'string' ? obj.towerId.trim().toUpperCase() : '';
    const code = typeof obj.code === 'string' && obj.code.trim() ? obj.code.trim().toUpperCase() : towerId;
    const name = typeof obj.name === 'string' ? obj.name.trim().slice(0, 32) : '';
    if (!towerId || !name || seen.has(towerId)) continue;
    seen.add(towerId);
    const unitId =
      typeof obj.unitId === 'string' && VALID_UNIT_IDS.has(obj.unitId)
        ? (obj.unitId as UnitId)
        : null;
    const ownerName =
      typeof obj.ownerName === 'string' && obj.ownerName.trim()
        ? obj.ownerName.trim().slice(0, 14)
        : null;
    const lastVisitedAt =
      typeof obj.lastVisitedAt === 'number' && Number.isFinite(obj.lastVisitedAt) && obj.lastVisitedAt > 0
        ? Math.floor(obj.lastVisitedAt)
        : Date.now();
    valid.push({
      towerId,
      code,
      name,
      unitId,
      ownerName,
      isHost: Boolean(obj.isHost),
      lastVisitedAt,
    });
  }
  return sortJoinedTowers(valid).slice(0, MAX_JOINED_TOWERS);
}

/**
 * Merges remote Google-profile towers with local anonymous towers when linking in-place
 * (same uid), keeping the fresher metadata per towerId and capping at MAX_JOINED_TOWERS.
 */
export function mergeJoinedTowers(remote: SavedTower[], local: SavedTower[]): SavedTower[] {
  const byId = new Map<string, SavedTower>();
  for (const entry of sanitizeJoinedTowers(remote)) {
    byId.set(entry.towerId, entry);
  }
  for (const entry of sanitizeJoinedTowers(local)) {
    const existing = byId.get(entry.towerId);
    if (!existing) {
      byId.set(entry.towerId, entry);
      continue;
    }
    const localNewer = entry.lastVisitedAt >= existing.lastVisitedAt;
    byId.set(entry.towerId, {
      towerId: existing.towerId,
      code: localNewer ? entry.code : existing.code,
      name: localNewer ? entry.name : existing.name,
      unitId: entry.unitId ?? existing.unitId,
      ownerName: entry.ownerName ?? existing.ownerName,
      isHost: existing.isHost || entry.isHost,
      lastVisitedAt: Math.max(existing.lastVisitedAt, entry.lastVisitedAt),
    });
  }
  return sortJoinedTowers(Array.from(byId.values())).slice(0, MAX_JOINED_TOWERS);
}
