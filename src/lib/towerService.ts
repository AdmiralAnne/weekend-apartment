import {
  addDoc,
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { sanitizeJoinedTowers } from './auth';
import { db, handleFirestoreError, OperationType } from './firebase';
import { isValidGiftId, type GiftId } from './gifts';
import { DEFAULT_VACANT_PALETTE, THEME_PRESETS } from './palettes';
import { pickRandomActiveStampCard } from './stampCards';
import { NOW_WATCHING_MAX_LENGTH, sanitizeTodoState, type TodoState } from './todos';
import {
  ALL_UNITS,
  APP_VERSION,
  CODE_ALPHABET,
  normalizeShelfDecor,
  normalizeStampId,
  normalizeWallTileId,
  sanitizeHttpsUrl,
  type FeedbackPlatform,
  type GameItem,
  type MusicItem,
  type PetType,
  type ReactionKey,
  type RentCategory,
  type RoomPalette,
  type SavedTower,
  type ShelfItem,
  type StampId,
  type Tower,
  type Unit,
  type UnitGift,
  type UnitId,
  type UnitStamp,
  type VibeTrackId,
} from './types';

export function normalizeTowerCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
}

export function generateTowerCode(): string {
  let code = '';
  const bytes = new Uint8Array(4);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
    for (let i = 0; i < 4; i++) {
      code += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
    }
  } else {
    for (let i = 0; i < 4; i++) {
      code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
    }
  }
  return code;
}

export function sanitizeDisplayName(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ').slice(0, 14);
}

function emptyUnitPayload(unitId: UnitId, floor: number, side: 'A' | 'B') {
  return {
    unitId,
    floor,
    side,
    occupied: false,
    ownerUid: '',
    ownerName: '',
    themeId: THEME_PRESETS[0].id,
    palette: { ...DEFAULT_VACANT_PALETTE },
    status: '',
    pet: 'none' as PetType,
    knocks: 0,
    lastKnockedAt: null,
    lastKnockedByName: '',
    vibeTrackId: 'rainy_rhodes' as VibeTrackId,
    games: [] as GameItem[],
    music: [] as MusicItem[],
    shelf: [] as ShelfItem[],
    updatedAt: serverTimestamp(),
  };
}

export async function createTower(
  hostUid: string,
  name: string,
  subtitle: string
): Promise<Tower> {
  const cleanName = name.trim().slice(0, 32);
  const cleanSubtitle = subtitle.trim().slice(0, 64);

  if (cleanName.length < 2) {
    throw new Error('Tower name must be at least 2 characters.');
  }

  for (let attempt = 0; attempt < 6; attempt++) {
    const code = generateTowerCode();
    const towerRef = doc(db, 'towers', code);
    try {
      const created = await runTransaction(db, async (tx) => {
        const snap = await tx.get(towerRef);
        if (snap.exists()) {
          return false;
        }
        tx.set(towerRef, {
          code,
          name: cleanName,
          subtitle: cleanSubtitle,
          hostUid,
          createdAt: serverTimestamp(),
        });
        for (const u of ALL_UNITS) {
          const uRef = doc(db, 'towers', code, 'units', u.unitId);
          tx.set(uRef, emptyUnitPayload(u.unitId, u.floor, u.side));
        }
        return true;
      });
      if (created) {
        return {
          code,
          name: cleanName,
          subtitle: cleanSubtitle,
          hostUid,
          createdAt: null,
        };
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `towers/${code}`);
    }
  }
  throw new Error('Could not generate a unique tower code. Please try again.');
}

export const DEFAULT_TOWER_NOTICE = 'Rent due Friday.';
export const DEFAULT_RENT_PROMPT =
  'Rent due Friday. Check below for detailed breakdown.';

export async function updateTowerSubtitle(
  towerCode: string,
  subtitle: string
): Promise<string> {
  const clean = normalizeTowerCode(towerCode);
  const cleanSubtitle = subtitle.trim().slice(0, 64);
  const path = `towers/${clean}`;
  try {
    await updateDoc(doc(db, 'towers', clean), {
      subtitle: cleanSubtitle,
    });
    return cleanSubtitle;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchTower(code: string): Promise<Tower | null> {
  const clean = normalizeTowerCode(code);
  if (clean.length !== 4) return null;
  const path = `towers/${clean}`;
  try {
    const snap = await getDoc(doc(db, 'towers', clean));
    if (!snap.exists()) return null;
    return snap.data() as Tower;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function claimUnit(
  towerId: string,
  unitId: UnitId,
  uid: string,
  displayName: string
): Promise<void> {
  const cleanName = sanitizeDisplayName(displayName);
  if (cleanName.length < 2) {
    throw new Error('Display name must be 2–14 characters.');
  }

  // Give each claimed unit a charming distinct default preset based on its index
  const idx = ALL_UNITS.findIndex((u) => u.unitId === unitId);
  const starterPreset = THEME_PRESETS[(idx >= 0 ? idx : 0) % THEME_PRESETS.length];

  const unitRef = doc(db, 'towers', towerId, 'units', unitId);
  const tenantRef = doc(db, 'towers', towerId, 'tenants', uid);

  try {
    await runTransaction(db, async (tx) => {
      const [unitSnap, tenantSnap] = await Promise.all([tx.get(unitRef), tx.get(tenantRef)]);
      if (!unitSnap.exists()) {
        throw new Error('That apartment does not exist.');
      }
      if (tenantSnap.exists()) {
        const existingUnit = tenantSnap.data().unitId as UnitId;
        throw new Error(`You already live in ${existingUnit}.`);
      }
      if (unitSnap.data().occupied) {
        throw new Error(`Unit ${unitId} was just claimed by someone else.`);
      }

      tx.set(tenantRef, {
        unitId,
        displayName: cleanName,
        joinedAt: serverTimestamp(),
      });

      tx.update(unitRef, {
        occupied: true,
        ownerUid: uid,
        ownerName: cleanName,
        themeId: starterPreset.id,
        palette: { ...starterPreset.palette },
        status: 'Open for chat',
        pet: 'cat',
        knocks: 0,
        lastKnockedAt: null,
        lastKnockedByName: '',
        vibeTrackId: 'rainy_rhodes',
        games: [],
        music: [],
        shelf: [],
        claimedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    if (error instanceof Error && (error.message.includes('already live') || error.message.includes('just claimed') || error.message.includes('does not exist'))) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `towers/${towerId}/units/${unitId}`);
  }
}

export async function updateUnitRoom(
  towerId: string,
  unitId: UnitId,
  uid: string,
  data: {
    ownerName: string;
    themeId: string;
    palette: RoomPalette;
    status?: string;
    wallTile?: string | null;
  },
  previousOwnerName?: string
): Promise<void> {
  const cleanName = sanitizeDisplayName(data.ownerName);
  if (cleanName.length < 2) {
    throw new Error('Display name must be 2–14 characters.');
  }

  const unitRef = doc(db, 'towers', towerId, 'units', unitId);
  const payload: Record<string, unknown> = {
    ownerName: cleanName,
    themeId: data.themeId.slice(0, 40),
    palette: {
      wall: data.palette.wall,
      floor: data.palette.floor,
      accent: data.palette.accent,
      lamp: data.palette.lamp,
    },
    updatedAt: serverTimestamp(),
  };

  if (data.status !== undefined) {
    payload.status = data.status.trim().slice(0, 24);
  }
  if (data.wallTile !== undefined) {
    payload.wallTile = data.wallTile === null ? null : normalizeWallTileId(data.wallTile);
  }

  try {
    await updateDoc(unitRef, payload);

    if (previousOwnerName !== undefined && previousOwnerName !== cleanName) {
      await updateDoc(doc(db, 'towers', towerId, 'tenants', uid), {
        displayName: cleanName,
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `towers/${towerId}/units/${unitId}`);
  }
}

export async function updateUnitGames(
  towerId: string,
  unitId: UnitId,
  games: GameItem[]
): Promise<void> {
  const cleanGames: GameItem[] = games
    .slice(0, 4)
    .map((g) => ({
      title: g.title.trim().slice(0, 40),
      note: g.note.trim().slice(0, 60),
      playing: Boolean(g.playing),
    }))
    .filter((g) => g.title.length > 0);
  const path = `towers/${towerId}/units/${unitId}`;
  try {
    await updateDoc(doc(db, 'towers', towerId, 'units', unitId), {
      games: cleanGames,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Writes the single authoritative nowWatching string on the unit doc.
 * Clearing MUST write explicit "" (never deleteField()) so legacy games[0] does not resurrect.
 */
export async function updateUnitNowWatching(
  towerId: string,
  unitId: UnitId,
  value: string
): Promise<void> {
  const clean = value.trim().slice(0, NOW_WATCHING_MAX_LENGTH);
  const path = `towers/${towerId}/units/${unitId}`;
  try {
    await updateDoc(doc(db, 'towers', towerId, 'units', unitId), {
      nowWatching: clean,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateUnitMusic(
  towerId: string,
  unitId: UnitId,
  music: MusicItem[]
): Promise<void> {
  const cleanMusic: MusicItem[] = music
    .slice(0, 4)
    .map((m) => ({
      title: m.title.trim().slice(0, 40),
      artist: m.artist.trim().slice(0, 40),
      url: sanitizeHttpsUrl(m.url),
    }))
    .filter((m) => m.title.length > 0);
  const path = `towers/${towerId}/units/${unitId}`;
  try {
    await updateDoc(doc(db, 'towers', towerId, 'units', unitId), {
      music: cleanMusic,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateUnitShelf(
  towerId: string,
  unitId: UnitId,
  shelf: ShelfItem[]
): Promise<void> {
  const cleanShelf: ShelfItem[] = shelf
    .slice(0, 4)
    .map((s) => ({
      title: s.title.trim().slice(0, 40),
      kind: s.kind,
      rating: Math.max(1, Math.min(5, Math.round(Number(s.rating) || 3))),
    }))
    .filter((s) => s.title.length > 0);
  const path = `towers/${towerId}/units/${unitId}`;
  try {
    await updateDoc(doc(db, 'towers', towerId, 'units', unitId), {
      shelf: cleanShelf,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateUnitShelfDecor(
  towerId: string,
  unitId: UnitId,
  shelfDecor: string[]
): Promise<void> {
  const cleanDecor = normalizeShelfDecor(shelfDecor);
  const path = `towers/${towerId}/units/${unitId}`;
  try {
    await updateDoc(doc(db, 'towers', towerId, 'units', unitId), {
      shelfDecor: cleanDecor,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateUnitStatus(
  towerId: string,
  unitId: UnitId,
  status: string
): Promise<void> {
  const path = `towers/${towerId}/units/${unitId}`;
  try {
    await updateDoc(doc(db, 'towers', towerId, 'units', unitId), {
      status: status.trim().slice(0, 24),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateUnitPet(
  towerId: string,
  unitId: UnitId,
  pet: PetType
): Promise<void> {
  const path = `towers/${towerId}/units/${unitId}`;
  try {
    await updateDoc(doc(db, 'towers', towerId, 'units', unitId), {
      pet,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateUnitVibeTrack(
  towerId: string,
  unitId: UnitId,
  vibeTrackId: VibeTrackId
): Promise<void> {
  const path = `towers/${towerId}/units/${unitId}`;
  try {
    await updateDoc(doc(db, 'towers', towerId, 'units', unitId), {
      vibeTrackId,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchUnitOwner(
  towerId: string,
  unitId: UnitId
): Promise<{ occupied: boolean; ownerUid: string; ownerName: string } | null> {
  const path = `towers/${towerId}/units/${unitId}`;
  try {
    const snap = await getDoc(doc(db, 'towers', towerId, 'units', unitId));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      occupied: Boolean(data.occupied),
      ownerUid: String(data.ownerUid || ''),
      ownerName: String(data.ownerName || ''),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

/**
 * @deprecated Replaced by leaveDoorStamp() which writes to the stamps subcollection
 * without touching the parent units/{unitId} document. Kept for backward compatibility.
 */
export async function knockOnDoor(
  towerId: string,
  unitId: UnitId,
  knockerName = ''
): Promise<void> {
  const unitRef = doc(db, 'towers', towerId, 'units', unitId);
  const cleanKnocker = sanitizeDisplayName(knockerName);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(unitRef);
      if (!snap.exists() || !snap.data().occupied) return;
      const currentKnocks = Number(snap.data().knocks) || 0;
      tx.update(unitRef, {
        knocks: currentKnocks + 1,
        lastKnockedAt: serverTimestamp(),
        lastKnockedByName: cleanKnocker,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `towers/${towerId}/units/${unitId}`);
  }
}

export async function leaveDoorStamp(
  towerId: string,
  unitId: UnitId,
  visitorUid: string,
  visitorName: string
): Promise<{ stampId: StampId; visits: number }> {
  const stampId = pickRandomActiveStampCard().key;
  const cleanName = sanitizeDisplayName(visitorName) || 'Neighbor';
  const stampPath = `towers/${towerId}/units/${unitId}/stamps/${visitorUid}`;
  const stampRef = doc(db, 'towers', towerId, 'units', unitId, 'stamps', visitorUid);
  const unitRef = doc(db, 'towers', towerId, 'units', unitId);

  try {
    const visits = await runTransaction(db, async (tx) => {
      const [snap, unitSnap] = await Promise.all([tx.get(stampRef), tx.get(unitRef)]);
      const unitData = unitSnap.exists() ? unitSnap.data() : null;
      const shouldTouchUnitKnock =
        Boolean(unitData) &&
        unitData!.occupied === true &&
        unitData!.ownerUid !== visitorUid;

      let nextVisits = 1;
      if (snap.exists()) {
        const prevData = snap.data();
        const unitClaimedAt = unitData ? unitData.claimedAt : null;
        const prevVisitedAt = prevData.visitedAt ?? null;
        const staleFromPriorTenant =
          Boolean(unitClaimedAt) &&
          typeof unitClaimedAt.toMillis === 'function' &&
          Boolean(prevVisitedAt) &&
          typeof prevVisitedAt.toMillis === 'function' &&
          prevVisitedAt.toMillis() < unitClaimedAt.toMillis();

        const prevVisits = Number(prevData.visits) || 0;
        nextVisits = staleFromPriorTenant ? 1 : Math.min(1000000, prevVisits + 1);
        tx.update(stampRef, {
          byUid: visitorUid,
          byName: cleanName,
          stampId,
          visits: nextVisits,
          visitedAt: serverTimestamp(),
        });
      } else {
        tx.set(stampRef, {
          byUid: visitorUid,
          byName: cleanName,
          stampId,
          visits: 1,
          visitedAt: serverTimestamp(),
        });
      }

      if (shouldTouchUnitKnock) {
        const currentKnocks = Number(unitData!.knocks) || 0;
        tx.update(unitRef, {
          knocks: Math.min(1000000, currentKnocks + 1),
          lastKnockedAt: serverTimestamp(),
          lastKnockedByName: cleanName,
          updatedAt: serverTimestamp(),
        });
      }

      return nextVisits;
    });
    return { stampId, visits };
  } catch (error) {
    const errObj = error as { code?: unknown; message?: unknown } | null;
    console.warn(
      '[leaveDoorStamp] failed:',
      errObj?.code ?? 'unknown',
      errObj?.message ?? String(error)
    );
    handleFirestoreError(error, OperationType.WRITE, stampPath);
  }
}

export function subscribeToUnitStamps(
  towerId: string,
  unitId: UnitId,
  onUpdate: (stamps: UnitStamp[]) => void,
  onError?: (error: unknown) => void
): () => void {
  const stampsPath = `towers/${towerId}/units/${unitId}/stamps`;
  const q = query(
    collection(db, 'towers', towerId, 'units', unitId, 'stamps'),
    orderBy('visitedAt', 'desc'),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items: UnitStamp[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          byUid: String(data.byUid || d.id),
          byName: String(data.byName || 'Neighbor'),
          stampId: normalizeStampId(data.stampId),
          visits: Math.max(1, Number(data.visits) || 1),
          visitedAt: data.visitedAt ?? null,
        };
      });
      onUpdate(items);
    },
    (err) => {
      if (onError) {
        onError(err);
      } else {
        handleFirestoreError(err, OperationType.LIST, stampsPath);
      }
    }
  );
}

export async function deleteUnitStamp(
  towerId: string,
  unitId: UnitId,
  visitorUid: string
): Promise<void> {
  const stampPath = `towers/${towerId}/units/${unitId}/stamps/${visitorUid}`;
  try {
    await deleteDoc(doc(db, 'towers', towerId, 'units', unitId, 'stamps', visitorUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, stampPath);
  }
}

export function subscribeUnitGifts(
  towerId: string,
  unitId: UnitId,
  onUpdate: (gifts: UnitGift[]) => void,
  onError?: (error: unknown) => void
): () => void {
  const giftsPath = `towers/${towerId}/units/${unitId}/gifts`;
  const q = query(
    collection(db, 'towers', towerId, 'units', unitId, 'gifts'),
    orderBy('createdAt', 'asc'),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items: UnitGift[] = [];
      snap.docs.forEach((d) => {
        const data = d.data();
        if (!isValidGiftId(data.giftId)) return;
        items.push({
          id: d.id,
          giftId: data.giftId,
          fromUid: String(data.fromUid || d.id),
          fromName: String(data.fromName || 'Neighbor'),
          fromUnitId: typeof data.fromUnitId === 'string' && data.fromUnitId ? data.fromUnitId : null,
          createdAt: data.createdAt ?? null,
        });
      });
      onUpdate(items);
    },
    (err) => {
      if (onError) {
        onError(err);
      } else {
        handleFirestoreError(err, OperationType.LIST, giftsPath);
      }
    }
  );
}

export async function dropGift(
  towerId: string,
  unitId: UnitId,
  giftId: GiftId,
  sender: { uid: string; name: string; unitId?: string | null }
): Promise<void> {
  if (!isValidGiftId(giftId)) {
    throw new Error('Invalid gift selection.');
  }
  const cleanName = (sender.name.trim().replace(/\s+/g, ' ') || 'Neighbor').slice(0, 40);
  const giftPath = `towers/${towerId}/units/${unitId}/gifts/${sender.uid}`;
  const validUnitIds: string[] = ALL_UNITS.map((u) => u.unitId);
  const fromUnitId =
    sender.unitId && validUnitIds.includes(sender.unitId) ? sender.unitId : null;

  try {
    await setDoc(doc(db, 'towers', towerId, 'units', unitId, 'gifts', sender.uid), {
      giftId,
      fromUid: sender.uid,
      fromName: cleanName,
      fromUnitId,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, giftPath);
  }
}

export async function consumeGift(
  towerId: string,
  unitId: UnitId,
  giftDocId: string
): Promise<void> {
  const giftPath = `towers/${towerId}/units/${unitId}/gifts/${giftDocId}`;
  try {
    await deleteDoc(doc(db, 'towers', towerId, 'units', unitId, 'gifts', giftDocId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, giftPath);
  }
}

export async function moveOutUnit(
  towerId: string,
  unitId: UnitId,
  floor: number,
  side: 'A' | 'B',
  uid: string
): Promise<void> {
  const unitRef = doc(db, 'towers', towerId, 'units', unitId);
  const tenantRef = doc(db, 'towers', towerId, 'tenants', uid);

  try {
    // 1. Delete the moving-out tenant's own received privateNotes in batched chunks first
    const maxBatches = 10;
    for (let i = 0; i < maxBatches; i++) {
      const inboxQuery = query(
        collection(db, 'towers', towerId, 'privateNotes'),
        where('recipientUid', '==', uid),
        limit(100)
      );
      const inboxSnap = await getDocs(inboxQuery);
      if (inboxSnap.empty) break;
      const batch = writeBatch(db);
      inboxSnap.docs.forEach((d) => batch.delete(d.ref));
      await batch.commit();
      if (inboxSnap.size < 100) break;
    }

    // 1b. Delete this unit's collected door stamps while ownerUid is still set
    for (let i = 0; i < maxBatches; i++) {
      const stampsQuery = query(
        collection(db, 'towers', towerId, 'units', unitId, 'stamps'),
        limit(100)
      );
      const stampsSnap = await getDocs(stampsQuery);
      if (stampsSnap.empty) break;
      const batch = writeBatch(db);
      stampsSnap.docs.forEach((d) => batch.delete(d.ref));
      await batch.commit();
      if (stampsSnap.size < 100) break;
    }

    // 1c. Delete this unit's desk gifts while ownerUid is still set
    for (let i = 0; i < maxBatches; i++) {
      const giftsQuery = query(
        collection(db, 'towers', towerId, 'units', unitId, 'gifts'),
        limit(100)
      );
      const giftsSnap = await getDocs(giftsQuery);
      if (giftsSnap.empty) break;
      const batch = writeBatch(db);
      giftsSnap.docs.forEach((d) => batch.delete(d.ref));
      await batch.commit();
      if (giftsSnap.size < 100) break;
    }

    // 2. Atomically delete tenant record and reset unit back to FOR RENT
    await runTransaction(db, async (tx) => {
      const unitSnap = await tx.get(unitRef);
      if (!unitSnap.exists()) return;
      tx.delete(tenantRef);
      tx.update(unitRef, {
        occupied: false,
        ownerUid: '',
        ownerName: '',
        themeId: THEME_PRESETS[0].id,
        palette: { ...DEFAULT_VACANT_PALETTE },
        status: '',
        pet: 'none',
        knocks: 0,
        lastKnockedAt: null,
        lastKnockedByName: '',
        vibeTrackId: 'rainy_rhodes',
        games: [],
        nowWatching: '',
        music: [],
        shelf: [],
        shelfDecor: [],
        wallTile: null,
        claimedAt: null,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `towers/${towerId}/units/${unitId}`);
  }
  void floor;
  void side;
}

export async function hostEvictUnit(
  towerId: string,
  unitId: UnitId,
  targetOwnerUid: string
): Promise<void> {
  const unitRef = doc(db, 'towers', towerId, 'units', unitId);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(unitRef);
      if (!snap.exists() || !snap.data().occupied) return;
      const actualOwnerUid = String(snap.data().ownerUid || targetOwnerUid || '');
      tx.update(unitRef, {
        occupied: false,
        ownerUid: '',
        ownerName: '',
        themeId: THEME_PRESETS[0].id,
        palette: { ...DEFAULT_VACANT_PALETTE },
        status: '',
        pet: 'none',
        knocks: 0,
        lastKnockedAt: null,
        lastKnockedByName: '',
        vibeTrackId: 'rainy_rhodes',
        games: [],
        nowWatching: '',
        music: [],
        shelf: [],
        shelfDecor: [],
        wallTile: null,
        claimedAt: null,
        updatedAt: serverTimestamp(),
      });
      if (actualOwnerUid) {
        tx.delete(doc(db, 'towers', towerId, 'tenants', actualOwnerUid));
      }
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `towers/${towerId}/units/${unitId}`);
  }
}

export async function slipPrivateNote(
  towerId: string,
  payload: {
    unitId: UnitId;
    recipientUid: string;
    recipientName: string;
    authorUid: string;
    authorName: string;
    prompt: string;
    body: string;
  }
): Promise<void> {
  const cleanBody = payload.body.trim().slice(0, 140);
  if (!cleanBody) {
    throw new Error('Write a short note first.');
  }
  const cleanAuthor = sanitizeDisplayName(payload.authorName);
  if (cleanAuthor.length < 2) {
    throw new Error('Display name must be 2–14 characters.');
  }

  const colPath = `towers/${towerId}/privateNotes`;
  try {
    await addDoc(collection(db, 'towers', towerId, 'privateNotes'), {
      unitId: payload.unitId,
      recipientUid: payload.recipientUid,
      recipientName: payload.recipientName.slice(0, 14),
      authorUid: payload.authorUid,
      authorName: cleanAuthor,
      prompt: payload.prompt.slice(0, 64),
      body: cleanBody,
      createdAt: serverTimestamp(),
      isRead: false,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, colPath);
  }
}

export async function markPrivateNoteRead(
  towerId: string,
  noteId: string,
  isRead: boolean
): Promise<void> {
  const path = `towers/${towerId}/privateNotes/${noteId}`;
  try {
    await updateDoc(doc(db, 'towers', towerId, 'privateNotes', noteId), { isRead });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deletePrivateNote(towerId: string, noteId: string): Promise<void> {
  const path = `towers/${towerId}/privateNotes/${noteId}`;
  try {
    await deleteDoc(doc(db, 'towers', towerId, 'privateNotes', noteId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function collectRentBatch(
  towerId: string,
  hostUid: string,
  hostName: string,
  targetUnits: Unit[],
  promptBody: string
): Promise<number> {
  const cleanBody = (promptBody.trim() || DEFAULT_RENT_PROMPT).slice(0, 100);
  const cleanHost = sanitizeDisplayName(hostName) || 'Host';
  const validTargets = targetUnits.filter((u) => u.occupied && u.ownerUid);
  if (validTargets.length === 0) {
    throw new Error('Select at least one occupied unit.');
  }

  const colRef = collection(db, 'towers', towerId, 'privateNotes');
  const colPath = `towers/${towerId}/privateNotes`;
  try {
    const batch = writeBatch(db);
    validTargets.forEach((u) => {
      const noteRef = doc(colRef);
      batch.set(noteRef, {
        unitId: u.unitId,
        recipientUid: u.ownerUid,
        recipientName: (u.ownerName || 'Tenant').slice(0, 14),
        authorUid: hostUid,
        authorName: cleanHost.length >= 2 ? cleanHost : 'Host',
        prompt: 'RENT DUE',
        body: cleanBody,
        kind: 'rent',
        rentStatus: 'due',
        createdAt: serverTimestamp(),
        isRead: false,
      });
    });
    await batch.commit();
    return validTargets.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, colPath);
  }
}

export async function payRentNote(
  towerId: string,
  noteId: string,
  category: RentCategory,
  answer: string
): Promise<void> {
  const cleanAnswer = answer.trim().slice(0, 120);
  if (!cleanAnswer) {
    throw new Error('Enter a recommendation to pay rent.');
  }
  const path = `towers/${towerId}/privateNotes/${noteId}`;
  try {
    await updateDoc(doc(db, 'towers', towerId, 'privateNotes', noteId), {
      rentStatus: 'paid',
      rentCategory: category,
      rentAnswer: cleanAnswer,
      paidAt: serverTimestamp(),
      isRead: true,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function postRooftopNote(
  towerId: string,
  payload: {
    authorUid: string;
    authorName: string;
    unitId: string;
    color: string;
    body: string;
  }
): Promise<void> {
  const cleanBody = payload.body.trim().slice(0, 140);
  if (!cleanBody) {
    throw new Error('Write something to pin to the board.');
  }
  const cleanAuthor = sanitizeDisplayName(payload.authorName);
  if (cleanAuthor.length < 2) {
    throw new Error('Display name must be 2–14 characters.');
  }

  const colPath = `towers/${towerId}/rooftopNotes`;
  try {
    await addDoc(collection(db, 'towers', towerId, 'rooftopNotes'), {
      authorUid: payload.authorUid,
      authorName: cleanAuthor,
      unitId: payload.unitId || 'GUEST',
      color: payload.color,
      body: cleanBody,
      reactions: {
        heart: [],
        sparkle: [],
        laugh: [],
      },
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, colPath);
  }
}

export async function toggleRooftopReaction(
  towerId: string,
  noteId: string,
  reaction: ReactionKey,
  uid: string,
  currentlyActive: boolean
): Promise<void> {
  const path = `towers/${towerId}/rooftopNotes/${noteId}`;
  try {
    await updateDoc(doc(db, 'towers', towerId, 'rooftopNotes', noteId), {
      [`reactions.${reaction}`]: currentlyActive ? arrayRemove(uid) : arrayUnion(uid),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteRooftopNote(towerId: string, noteId: string): Promise<void> {
  const path = `towers/${towerId}/rooftopNotes/${noteId}`;
  try {
    await deleteDoc(doc(db, 'towers', towerId, 'rooftopNotes', noteId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function buildInviteUrl(code: string): string {
  return `${window.location.origin}${window.location.pathname}?tower=${encodeURIComponent(code)}`;
}

export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fall through to textarea fallback
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export async function submitAppFeedback(payload: {
  uid: string;
  name: string;
  platform: FeedbackPlatform;
  note: string;
  isStandalone: boolean;
}): Promise<void> {
  const allowedPlatforms: FeedbackPlatform[] = ['ios_safari', 'ios_chrome', 'android', 'desktop', 'other'];
  const cleanPlatform: FeedbackPlatform = allowedPlatforms.includes(payload.platform)
    ? payload.platform
    : 'other';
  const cleanNote = payload.note.trim().slice(0, 300);

  if (cleanNote.length === 0) {
    throw new Error('Write a short note first.');
  }

  const viewport =
    typeof window !== 'undefined'
      ? `${window.innerWidth}x${window.innerHeight}`.slice(0, 20)
      : 'unknown';
  const userAgent =
    typeof navigator !== 'undefined' ? (navigator.userAgent || '').slice(0, 240) : '';

  try {
    await addDoc(collection(db, 'appFeedback'), {
      uid: payload.uid,
      name: sanitizeDisplayName(payload.name || ''),
      platform: cleanPlatform,
      note: cleanNote,
      isStandalone: Boolean(payload.isStandalone),
      viewport,
      userAgent,
      appVersion: APP_VERSION.slice(0, 24),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'appFeedback');
  }
}

/* ---------- Per-user global private TO-DOs (/users/{userId}/private/todos) ---------- */

export interface PrivateTodosSnapshot {
  exists: boolean;
  fromCache: boolean;
  data: unknown;
}

export function subscribePrivateTodos(
  userId: string,
  onData: (snapshot: PrivateTodosSnapshot) => void,
  onError?: (err: Error) => void
): () => void {
  const path = `users/${userId}/private/todos`;
  const ref = doc(db, 'users', userId, 'private', 'todos');
  return onSnapshot(
    ref,
    (snap) => {
      onData({
        exists: snap.exists(),
        fromCache: snap.metadata.fromCache,
        data: snap.data(),
      });
    },
    (error) => {
      if (onError) {
        onError(error instanceof Error ? error : new Error('Could not load tasks.'));
        return;
      }
      handleFirestoreError(error, OperationType.GET, path);
    }
  );
}

export async function savePrivateTodos(
  userId: string,
  state: TodoState
): Promise<void> {
  const safe = sanitizeTodoState(state);
  const path = `users/${userId}/private/todos`;
  try {
    await setDoc(doc(db, 'users', userId, 'private', 'todos'), {
      active: safe.active,
      archived: safe.archived,
      allTimeCompleted: safe.allTimeCompleted,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/* ---------- Per-user global private profile (/users/{userId}/private/profile) ---------- */

export interface PrivateProfileSnapshot {
  exists: boolean;
  fromCache: boolean;
  joinedTowers: SavedTower[];
}

export function subscribePrivateProfile(
  userId: string,
  onData: (snapshot: PrivateProfileSnapshot) => void,
  onError?: (err: Error) => void
): () => void {
  const path = `users/${userId}/private/profile`;
  const ref = doc(db, 'users', userId, 'private', 'profile');
  return onSnapshot(
    ref,
    (snap) => {
      const raw = snap.exists() ? snap.data()?.joinedTowers : [];
      onData({
        exists: snap.exists(),
        fromCache: snap.metadata.fromCache,
        joinedTowers: sanitizeJoinedTowers(raw),
      });
    },
    (error) => {
      if (onError) {
        onError(error instanceof Error ? error : new Error('Could not sync apartments.'));
        return;
      }
      handleFirestoreError(error, OperationType.GET, path);
    }
  );
}

export async function savePrivateProfile(
  userId: string,
  joinedTowers: SavedTower[]
): Promise<void> {
  const safe = sanitizeJoinedTowers(joinedTowers);
  const path = `users/${userId}/private/profile`;
  try {
    await setDoc(doc(db, 'users', userId, 'private', 'profile'), {
      joinedTowers: safe,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
