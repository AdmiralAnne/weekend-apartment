/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInAnonymously, type User } from 'firebase/auth';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType, testConnection } from './lib/firebase';
import { usePWAInstall } from './lib/usePWAInstall';
import {
  clearSavedTowerUnit,
  loadSavedTowers,
  removeSavedTower,
  upsertSavedTower,
} from './lib/savedTowers';
import {
  isHistoryNavState,
  popNavSteps,
  popNavStepsAsync,
  pushNav,
  readCurrentNavState,
  replaceNav,
  stepsAboveTower,
} from './lib/historyNav';
import {
  buildInviteUrl,
  claimUnit,
  collectRentBatch,
  copyToClipboard,
  createTower,
  deletePrivateNote,
  consumeGift,
  deleteRooftopNote,
  deleteUnitStamp,
  dropGift,
  fetchTower,
  fetchUnitOwner,
  hostEvictUnit,
  leaveDoorStamp,
  markPrivateNoteRead,
  moveOutUnit,
  normalizeTowerCode,
  payRentNote,
  postRooftopNote,
  slipPrivateNote,
  subscribeToUnitStamps,
  subscribeUnitGifts,
  toggleRooftopReaction,
  updateTowerSubtitle,
  updateUnitGames,
  updateUnitPet,
  updateUnitRoom,
  updateUnitShelf,
  updateUnitShelfDecor,
  updateUnitStatus,
} from './lib/towerService';
import { filterActiveGifts, GIFT_BY_ID, type GiftId } from './lib/gifts';
import {
  filterActiveStamps,
  normalizeWallTileId,
  pickVisitorStampToast,
  UNIT_ORDER_BOTTOM_UP,
  type AtmosphereMode,
  type HotspotId,
  type PrivateNote,
  type ReactionKey,
  type RentCategory,
  type RooftopNote,
  type SavedTower,
  type StampId,
  type StormStrike,
  type Tower,
  type Unit,
  type UnitGift,
  type UnitId,
  type UnitStamp,
} from './lib/types';
import {
  loadAtmosphereState,
  msUntilNextTimeBoundary,
  resolveTimeOfDay,
  saveAtmosphereState,
  toLegacyAtmosphereMode,
  type AtmosphereState,
  type TimeMode,
  type WeatherKind,
} from './lib/atmosphere';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LandingView } from './components/LandingView';
import { TowerExteriorView } from './components/TowerExteriorView';
import { RoomInteriorView } from './components/RoomInteriorView';
import { RooftopView } from './components/RooftopView';
import { CustomizeSheet, type RoomDraft } from './components/CustomizeSheet';
import {
  DisplayNameSheet,
  DropGiftModal,
  HostMenuSheet,
  HotspotModal,
  OwnerGiftModal,
  WAITLIST_PROMPT,
  WaitlistModal,
} from './components/SheetsAndModals';
import { InstallModal } from './components/InstallModal';
import { WeatherMenu } from './components/WeatherMenu';
import { SpriteContactSheet } from './components/SpriteContactSheet';
import { LoadingSprite } from './components/SpriteSlot';
import { AudioProvider, useAudio } from './audio/audioStore';
import { SoundSystemDrawer, SoundSystemPill } from './components/SoundSystem';

type ViewMode = 'loading' | 'landing' | 'tower' | 'room' | 'rooftop';

type PendingAction =
  | { type: 'claim'; unitId: UnitId }
  | { type: 'stamp'; unitId: UnitId }
  | { type: 'gift'; unitId: UnitId; giftId: GiftId; wasSwap: boolean }
  | { type: 'slipNote'; unit: Unit; prompt: string; body: string }
  | { type: 'rooftopNote'; color: string; body: string };

const STAMP_COOLDOWN_MS = 15_000;

function readStampCooldown(towerCode: string, unitId: UnitId): number {
  try {
    return Number(localStorage.getItem(`tiny_walkup_stamp_cd_${towerCode}_${unitId}`)) || 0;
  } catch {
    return 0;
  }
}

function writeStampCooldown(towerCode: string, unitId: UnitId, ts: number): void {
  try {
    localStorage.setItem(`tiny_walkup_stamp_cd_${towerCode}_${unitId}`, String(ts));
  } catch {
    // ignore storage errors
  }
}

function readLastSeenStampsAt(towerCode: string, unitId: UnitId): number {
  try {
    return Number(localStorage.getItem(`tiny_walkup_last_seen_stamps_${towerCode}_${unitId}`)) || 0;
  } catch {
    return 0;
  }
}

function writeLastSeenStampsAt(towerCode: string, unitId: UnitId, ts: number): void {
  try {
    localStorage.setItem(`tiny_walkup_last_seen_stamps_${towerCode}_${unitId}`, String(ts));
  } catch {
    // ignore storage errors
  }
}

function readCodeFromUrl(): string {
  try {
    const params = new URLSearchParams(window.location.search);
    const q = params.get('tower');
    if (q) return normalizeTowerCode(q);
    if (window.location.hash.includes('tower=')) {
      const hashPart = window.location.hash.replace(/^#/, '');
      const hp = new URLSearchParams(hashPart);
      const h = hp.get('tower');
      if (h) return normalizeTowerCode(h);
    }
  } catch {
    // ignore
  }
  return '';
}

function isSpriteSheetMode(): boolean {
  try {
    return new URLSearchParams(window.location.search).get('sprites') === '1';
  } catch {
    return false;
  }
}

// Decoupled Time of Day × Weather state helpers live in src/lib/atmosphere.ts.

function TinyWalkUpApp() {
  const { applyWeatherPreset } = useAudio();
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [view, setView] = useState<ViewMode>('loading');
  const [tower, setTower] = useState<Tower | null>(null);
  const [notFoundCode, setNotFoundCode] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [units, setUnits] = useState<Unit[]>([]);
  const [unitsTowerCode, setUnitsTowerCode] = useState<string | null>(null);
  const [myUnitId, setMyUnitId] = useState<UnitId | null>(null);
  const [tenantTowerCode, setTenantTowerCode] = useState<string | null>(null);
  const [inboxNotes, setInboxNotes] = useState<PrivateNote[]>([]);
  const [sentNotes, setSentNotes] = useState<PrivateNote[]>([]);
  const [myStamps, setMyStamps] = useState<UnitStamp[]>([]);
  const [rooftopNotes, setRooftopNotes] = useState<RooftopNote[]>([]);

  const [activeUnitId, setActiveUnitId] = useState<UnitId | null>(null);
  const [activeHotspot, setActiveHotspot] = useState<HotspotId | null>(null);
  const [mailTab, setMailTab] = useState<'inbox' | 'stamps' | 'sent'>('inbox');
  const [shelfTab, setShelfTab] = useState<'books' | 'decor'>('books');
  const [customizeTab, setCustomizeTab] = useState<'style' | 'room' | null>(null);
  const [roomDraft, setRoomDraft] = useState<RoomDraft | null>(null);
  const [confirmMoveOut, setConfirmMoveOut] = useState(false);
  const pwa = usePWAInstall();
  const [showHostMenu, setShowHostMenu] = useState(false);
  const [showCollectRent, setShowCollectRent] = useState(false);
  const [showInstallModal, setShowInstallModal] = useState(false);
  const [showWaitlistModal, setShowWaitlistModal] = useState(false);
  const [confirmEvictUnitId, setConfirmEvictUnitId] = useState<UnitId | null>(null);
  const [savedTowers, setSavedTowers] = useState<SavedTower[]>(() => loadSavedTowers());
  const [missingSavedTower, setMissingSavedTower] = useState<SavedTower | null>(null);

  const [displayName, setDisplayName] = useState<string>(() => {
    try {
      return localStorage.getItem('twu_display_name') || '';
    } catch {
      return '';
    }
  });
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);

  const [atmosphereState, setAtmosphereState] = useState<AtmosphereState>(() => loadAtmosphereState());
  const [clockTick, setClockTick] = useState(0);
  const [weatherMenuOpen, setWeatherMenuOpen] = useState(false);

  const resolvedTimeOfDay = useMemo(
    () => resolveTimeOfDay(atmosphereState.timeMode),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [atmosphereState.timeMode, clockTick]
  );
  const weather = atmosphereState.weather;
  const atmosphere: AtmosphereMode = toLegacyAtmosphereMode(resolvedTimeOfDay, weather);

  const [stormStrike, setStormStrike] = useState<StormStrike | null>(null);
  const stormSeqRef = useRef(0);

  // Persist decoupled { timeMode, weather } preferences locally
  useEffect(() => {
    saveAtmosphereState(atmosphereState);
  }, [atmosphereState]);

  // Keep audio weather preset synced whenever effective atmosphere changes
  useEffect(() => {
    applyWeatherPreset(atmosphere);
  }, [atmosphere, applyWeatherPreset]);

  // AUTO time-of-day sync aligned to the next clock phase boundary (05:00 / 17:00 / 20:00)
  // plus visibilitychange re-check — zero setInterval polling.
  useEffect(() => {
    if (atmosphereState.timeMode !== 'auto') return;

    let timer: number | null = null;
    let cancelled = false;

    const scheduleNextBoundary = () => {
      if (timer !== null) {
        window.clearTimeout(timer);
        timer = null;
      }
      if (cancelled) return;
      const waitMs = msUntilNextTimeBoundary();
      timer = window.setTimeout(() => {
        timer = null;
        if (cancelled) return;
        setClockTick((t) => t + 1);
        scheduleNextBoundary();
      }, waitMs);
    };

    const handleVisibility = () => {
      if (!document.hidden) {
        setClockTick((t) => t + 1);
        scheduleNextBoundary();
      }
    };

    scheduleNextBoundary();
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      cancelled = true;
      if (timer !== null) window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [atmosphereState.timeMode]);

  // Shared STORM visual lightning flash/bolt controller (active across all 3 times of day)
  useEffect(() => {
    if (weather !== 'storm') {
      setStormStrike(null);
      return;
    }

    let cancelled = false;
    let nextTimer: number | null = null;
    let clearBoltTimer: number | null = null;
    let clusterPending = false;

    const clearAll = () => {
      if (nextTimer !== null) window.clearTimeout(nextTimer);
      if (clearBoltTimer !== null) window.clearTimeout(clearBoltTimer);
      nextTimer = null;
      clearBoltTimer = null;
    };

    const scheduleNext = (delayMs: number) => {
      if (cancelled) return;
      nextTimer = window.setTimeout(() => {
        nextTimer = null;
        fireStrike(false);
      }, delayMs);
    };

    const fireStrike = (isOpening: boolean) => {
      if (cancelled) return;
      const isClose = !isOpening && Math.random() < 0.35;
      const kind: 'close' | 'distant' = isClose ? 'close' : 'distant';
      const onLeft = Math.random() < 0.5;
      const xPct = onLeft ? 8 + Math.random() * 15 : 77 + Math.random() * 15;
      const variant = Math.floor(Math.random() * 3) as 0 | 1 | 2;
      const durationMs = isClose ? 260 : 220;

      setStormStrike({
        id: ++stormSeqRef.current,
        kind,
        xPct,
        variant,
        durationMs,
      });

      if (clearBoltTimer !== null) window.clearTimeout(clearBoltTimer);
      clearBoltTimer = window.setTimeout(() => {
        clearBoltTimer = null;
        if (!cancelled) setStormStrike(null);
      }, durationMs + 40);

      // Schedule next strike irregularly every 4.5–9.5s (with occasional moody 2-strike cluster)
      if (clusterPending) {
        clusterPending = false;
        scheduleNext(7400 + Math.random() * 2200);
      } else if (!isOpening && Math.random() < 0.28) {
        clusterPending = true;
        scheduleNext(2600 + Math.random() * 1200);
      } else {
        scheduleNext(4500 + Math.random() * 5000);
      }
    };

    // Immediate opening strike (1.2–2.0s) so switching into STORM feels dramatic right away
    const openingDelay = 1200 + Math.random() * 800;
    nextTimer = window.setTimeout(() => {
      nextTimer = null;
      fireStrike(true);
    }, openingDelay);

    return () => {
      cancelled = true;
      clearAll();
      setStormStrike(null);
    };
  }, [weather]);
  const [seenStampsVersion, setSeenStampsVersion] = useState(0);
  const [stampBusy, setStampBusy] = useState(false);
  const [floatingStamp, setFloatingStamp] = useState<{ key: number; stampId: StampId } | null>(null);
  const [lastLeftStampByUnit, setLastLeftStampByUnit] = useState<Record<string, StampId>>({});
  const [activeUnitGifts, setActiveUnitGifts] = useState<UnitGift[]>([]);
  const [dropGiftModalOpen, setDropGiftModalOpen] = useState(false);
  const [ownerGiftModalOpen, setOwnerGiftModalOpen] = useState(false);
  const [peekGiftModalOpen, setPeekGiftModalOpen] = useState(false);
  const [giftBusy, setGiftBusy] = useState(false);
  const [slideDir, setSlideDir] = useState<'up' | 'down' | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const toastTimerRef = useRef<number | null>(null);
  const floatingStampTimerRef = useRef<number | null>(null);
  const inboxLoadedRef = useRef(false);
  const prevUnreadIdsRef = useRef<Set<string>>(new Set());
  const initialHistorySeededRef = useRef(false);
  const handlingPopStateRef = useRef(false);
  const movingOutRef = useRef(false);
  const stampsUnsubRef = useRef<(() => void) | null>(null);
  const giftsUnsubRef = useRef<(() => void) | null>(null);
  const towerRef = useRef<Tower | null>(null);
  const unitsRef = useRef<Unit[]>([]);
  const uidRef = useRef<string | null>(null);
  const pendingActionRef = useRef<PendingAction | null>(null);
  const popFetchTokenRef = useRef(0);
  const openFrontDoorOnEnterRef = useRef(false);

  towerRef.current = tower;
  unitsRef.current = units;
  uidRef.current = user?.uid ?? null;
  pendingActionRef.current = pendingAction;

  const resetToHomeState = useCallback(() => {
    openFrontDoorOnEnterRef.current = false;
    setTower(null);
    setActiveUnitId(null);
    setActiveHotspot(null);
    setCustomizeTab(null);
    setRoomDraft(null);
    setConfirmMoveOut(false);
    setShowHostMenu(false);
    setShowCollectRent(false);
    setShowInstallModal(false);
    setShowWaitlistModal(false);
    setWeatherMenuOpen(false);
    setConfirmEvictUnitId(null);
    setPendingAction(null);
    setSlideDir(null);
    setNotFoundCode(null);
    setMissingSavedTower(null);
    setSavedTowers(loadSavedTowers());
    setView('landing');
  }, []);

  const resetToTowerState = useCallback(() => {
    openFrontDoorOnEnterRef.current = false;
    setActiveUnitId(null);
    setActiveHotspot(null);
    setCustomizeTab(null);
    setRoomDraft(null);
    setConfirmMoveOut(false);
    setShowHostMenu(false);
    setShowCollectRent(false);
    setShowInstallModal(false);
    setShowWaitlistModal(false);
    setWeatherMenuOpen(false);
    setConfirmEvictUnitId(null);
    setPendingAction(null);
    setSlideDir(null);
    setView('tower');
  }, []);

  const resetToRooftopState = useCallback(() => {
    openFrontDoorOnEnterRef.current = false;
    setActiveUnitId(null);
    setActiveHotspot(null);
    setCustomizeTab(null);
    setRoomDraft(null);
    setConfirmMoveOut(false);
    setShowHostMenu(false);
    setShowCollectRent(false);
    setShowInstallModal(false);
    setShowWaitlistModal(false);
    setWeatherMenuOpen(false);
    setConfirmEvictUnitId(null);
    setPendingAction(null);
    setSlideDir(null);
    setView('rooftop');
  }, []);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2800);
  }, []);

  // Startup Firestore connection check
  useEffect(() => {
    testConnection();
  }, []);

  // Anonymous Auth initialization
  const initAuth = useCallback(async () => {
    setAuthError(null);
    if (auth.currentUser) {
      setUser(auth.currentUser);
      setAuthReady(true);
      return;
    }
    try {
      await signInAnonymously(auth);
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/operation-not-allowed' || code === 'auth/configuration-not-found') {
        setAuthError(
          'Anonymous sign-in is disabled. Enable it in Firebase Console → Authentication → Sign-in method → Anonymous.'
        );
      } else {
        setAuthError('Could not connect to guest sign-in. Check your connection and retry.');
      }
      setAuthReady(true);
      if (!initialHistorySeededRef.current) {
        initialHistorySeededRef.current = true;
        replaceNav({ view: 'home', towerCode: null, unitId: null, modal: null, confirm: null }, 0);
      }
      setView('landing');
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (fbUser) => {
      setUser(fbUser);
      if (fbUser) {
        setAuthError(null);
        setAuthReady(true);
      }
    });
    initAuth();
    return unsub;
  }, [initAuth]);

  // Initial URL tower code lookup once signed in (seeds depth: 0 history entry)
  // Also handles PWA standalone auto-reopen to most recent owned/hosted tower when no ?tower= is present.
  useEffect(() => {
    if (!authReady || !user || initialHistorySeededRef.current) return;
    const code = readCodeFromUrl();
    if (!code) {
      const savedList = loadSavedTowers();
      const autoCandidate = pwa.isStandalone
        ? savedList.find((s) => Boolean(s.unitId || s.isHost)) ?? null
        : null;

      if (!autoCandidate) {
        initialHistorySeededRef.current = true;
        replaceNav({ view: 'home', towerCode: null, unitId: null, modal: null, confirm: null }, 0);
        setView((prev) => (prev === 'loading' ? 'landing' : prev));
        return;
      }

      let cancelledAuto = false;
      (async () => {
        try {
          const found = await fetchTower(autoCandidate.code);
          if (cancelledAuto) return;
          initialHistorySeededRef.current = true;
          replaceNav({ view: 'home', towerCode: null, unitId: null, modal: null, confirm: null }, 0);
          if (!found) {
            setMissingSavedTower(autoCandidate);
            setView('landing');
            return;
          }
          setTower(found);
          setNotFoundCode(null);
          setMissingSavedTower(null);
          setSavedTowers((prev) =>
            upsertSavedTower(
              {
                towerId: found.code,
                code: found.code,
                name: found.name,
                isHost: found.hostUid === user.uid,
                lastVisitedAt: Date.now(),
              },
              prev
            )
          );
          const towerEntry = pushNav(
            { view: 'tower', towerCode: found.code, unitId: null, modal: null, confirm: null },
            0
          );
          if (autoCandidate.unitId) {
            const unitOwner = await fetchUnitOwner(found.code, autoCandidate.unitId);
            if (!cancelledAuto && unitOwner && unitOwner.occupied && unitOwner.ownerUid === user.uid) {
              setActiveUnitId(autoCandidate.unitId);
              pushNav(
                {
                  view: 'room',
                  towerCode: found.code,
                  unitId: autoCandidate.unitId,
                  modal: null,
                  confirm: null,
                },
                towerEntry.depth
              );
              setView('room');
              return;
            }
          }
          setView('tower');
        } catch {
          if (!cancelledAuto) {
            initialHistorySeededRef.current = true;
            replaceNav({ view: 'home', towerCode: null, unitId: null, modal: null, confirm: null }, 0);
            setView('landing');
          }
        }
      })();
      return () => {
        cancelledAuto = true;
      };
    }

    let cancelled = false;
    (async () => {
      try {
        const found = await fetchTower(code);
        if (cancelled) return;
        initialHistorySeededRef.current = true;
        if (found) {
          setTower(found);
          setNotFoundCode(null);
          setMissingSavedTower(null);
          setSavedTowers((prev) =>
            upsertSavedTower(
              {
                towerId: found.code,
                code: found.code,
                name: found.name,
                isHost: found.hostUid === user.uid,
                lastVisitedAt: Date.now(),
              },
              prev
            )
          );
          replaceNav(
            { view: 'tower', towerCode: found.code, unitId: null, modal: null, confirm: null },
            0
          );
          setView('tower');
        } else {
          setNotFoundCode(code);
          replaceNav({ view: 'home', towerCode: null, unitId: null, modal: null, confirm: null }, 0);
          setView('landing');
        }
      } catch {
        if (!cancelled) {
          initialHistorySeededRef.current = true;
          setNotFoundCode(code);
          replaceNav({ view: 'home', towerCode: null, unitId: null, modal: null, confirm: null }, 0);
          setView('landing');
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [authReady, user, pwa.isStandalone]);

  // Single popstate listener keeping mobile Back / iOS swipe-back synced with React state
  useEffect(() => {
    const applyTowerNav = (
      navState: {
        depth: number;
        view: 'tower' | 'room' | 'rooftop';
        towerCode: string;
        unitId: string | null;
        modal: string | null;
        confirm: string | null;
      },
      knownUnits: Unit[]
    ) => {
      if (navState.view === 'tower') {
        resetToTowerState();
        if (navState.modal === 'install') {
          setShowInstallModal(true);
        } else if (navState.modal === 'waitlist') {
          setShowWaitlistModal(true);
        } else if (navState.modal === 'atmosphere') {
          setWeatherMenuOpen(true);
        } else if (navState.modal === 'host') {
          setShowHostMenu(true);
          setShowCollectRent(navState.confirm === 'collectRent');
          setConfirmEvictUnitId(
            navState.confirm && navState.confirm.startsWith('evict:')
              ? (navState.confirm.slice(6) as UnitId)
              : null
          );
        } else if (navState.modal === 'name') {
          if (!pendingActionRef.current) {
            replaceNav(
              { view: 'tower', towerCode: navState.towerCode, unitId: null, modal: null, confirm: null },
              navState.depth
            );
          }
        }
        return;
      }

      if (navState.view === 'rooftop') {
        resetToRooftopState();
        if (navState.modal === 'name' && !pendingActionRef.current) {
          replaceNav(
            { view: 'rooftop', towerCode: navState.towerCode, unitId: null, modal: null, confirm: null },
            navState.depth
          );
        }
        return;
      }

      // view === 'room'
      const targetUnit = navState.unitId
        ? knownUnits.find((u) => u.unitId === navState.unitId) ?? null
        : null;

      if (knownUnits.length > 0 && (!targetUnit || !targetUnit.occupied)) {
        // Room was vacated/evicted since the history entry was pushed
        replaceNav(
          { view: 'tower', towerCode: navState.towerCode, unitId: null, modal: null, confirm: null },
          navState.depth
        );
        resetToTowerState();
        return;
      }

      setSlideDir(null);
      setShowHostMenu(false);
      setConfirmEvictUnitId(null);
      setActiveUnitId(navState.unitId as UnitId | null);
      setView('room');

      if (navState.modal && navState.modal.startsWith('hotspot:')) {
        const h = navState.modal.slice(8) as HotspotId;
        setActiveHotspot(h);
        setCustomizeTab(null);
        setRoomDraft(null);
        setConfirmMoveOut(false);
        setPendingAction(null);
        setDropGiftModalOpen(false);
        setOwnerGiftModalOpen(false);
        setPeekGiftModalOpen(false);
      } else if (navState.modal === 'customize') {
        const canEdit =
          !targetUnit || (uidRef.current !== null && targetUnit.ownerUid === uidRef.current);
        if (!canEdit) {
          replaceNav(
            {
              view: 'room',
              towerCode: navState.towerCode,
              unitId: navState.unitId,
              modal: null,
              confirm: null,
            },
            navState.depth
          );
          setActiveHotspot(null);
          setCustomizeTab(null);
          setRoomDraft(null);
          setConfirmMoveOut(false);
          setPendingAction(null);
          setDropGiftModalOpen(false);
          setOwnerGiftModalOpen(false);
          setPeekGiftModalOpen(false);
          return;
        }
        setActiveHotspot(null);
        setPendingAction(null);
        setDropGiftModalOpen(false);
        setOwnerGiftModalOpen(false);
        setPeekGiftModalOpen(false);
        setCustomizeTab((prev) => prev ?? 'style');
        setRoomDraft(
          (prev) =>
            prev ??
            (targetUnit
              ? {
                  ownerName: targetUnit.ownerName,
                  themeId: targetUnit.themeId,
                  palette: { ...targetUnit.palette },
                  status: targetUnit.status || '',
                  wallTile: normalizeWallTileId(targetUnit.wallTile) ?? undefined,
                }
              : null)
        );
        setConfirmMoveOut(navState.confirm === 'moveOut');
      } else if (navState.modal === 'atmosphere') {
        setActiveHotspot(null);
        setCustomizeTab(null);
        setRoomDraft(null);
        setConfirmMoveOut(false);
        setPendingAction(null);
        setDropGiftModalOpen(false);
        setOwnerGiftModalOpen(false);
        setPeekGiftModalOpen(false);
        setWeatherMenuOpen(true);
      } else if (
        navState.modal === 'gift:drop' ||
        navState.modal === 'gift:owner' ||
        navState.modal === 'gift:peek'
      ) {
        setActiveHotspot(null);
        setCustomizeTab(null);
        setRoomDraft(null);
        setConfirmMoveOut(false);
        setPendingAction(null);
        setWeatherMenuOpen(false);
        setDropGiftModalOpen(navState.modal === 'gift:drop');
        setOwnerGiftModalOpen(navState.modal === 'gift:owner');
        setPeekGiftModalOpen(navState.modal === 'gift:peek');
      } else if (navState.modal === 'name') {
        setWeatherMenuOpen(false);
        setDropGiftModalOpen(false);
        setOwnerGiftModalOpen(false);
        setPeekGiftModalOpen(false);
        if (!pendingActionRef.current) {
          replaceNav(
            {
              view: 'room',
              towerCode: navState.towerCode,
              unitId: navState.unitId,
              modal: null,
              confirm: null,
            },
            navState.depth
          );
          setActiveHotspot(null);
          setCustomizeTab(null);
          setRoomDraft(null);
          setConfirmMoveOut(false);
        }
      } else {
        setActiveHotspot(null);
        setCustomizeTab(null);
        setRoomDraft(null);
        setConfirmMoveOut(false);
        setPendingAction(null);
        setWeatherMenuOpen(false);
        setDropGiftModalOpen(false);
        setOwnerGiftModalOpen(false);
        setPeekGiftModalOpen(false);
      }
    };

    const onPopState = (e: PopStateEvent) => {
      if (handlingPopStateRef.current) return;
      if (!isHistoryNavState(e.state)) return;

      handlingPopStateRef.current = true;
      const next = e.state;
      const token = ++popFetchTokenRef.current;

      try {
        if (next.view === 'home' || !next.towerCode) {
          resetToHomeState();
          if (next.modal === 'install') {
            setShowInstallModal(true);
          }
          return;
        }

        const currentTower = towerRef.current;
        if (currentTower && currentTower.code === next.towerCode) {
          applyTowerNav(
            {
              depth: next.depth,
              view: next.view,
              towerCode: next.towerCode,
              unitId: next.unitId,
              modal: next.modal,
              confirm: next.confirm,
            },
            unitsRef.current
          );
          return;
        }

        // Restoring a different tower (e.g., browser Forward from Home)
        const targetView = next.view;
        setView('loading');
        fetchTower(next.towerCode)
          .then((found) => {
            if (popFetchTokenRef.current !== token) return;
            if (!found) {
              replaceNav({ view: 'home', towerCode: null, unitId: null, modal: null, confirm: null }, 0);
              resetToHomeState();
              showToast('That tower no longer exists.');
              return;
            }
            setTower(found);
            setNotFoundCode(null);
            setMissingSavedTower(null);
            applyTowerNav(
              {
                depth: next.depth,
                view: targetView,
                towerCode: found.code,
                unitId: next.unitId,
                modal: next.modal,
                confirm: next.confirm,
              },
              []
            );
          })
          .catch(() => {
            if (popFetchTokenRef.current !== token) return;
            replaceNav({ view: 'home', towerCode: null, unitId: null, modal: null, confirm: null }, 0);
            resetToHomeState();
          });
      } finally {
        handlingPopStateRef.current = false;
      }
    };

    window.addEventListener('popstate', onPopState);
    return () => {
      window.removeEventListener('popstate', onPopState);
    };
  }, [resetToHomeState, resetToTowerState, resetToRooftopState, showToast]);

  // Live Firestore listeners scoped to active tower
  const towerCode = tower?.code ?? null;
  const uid = user?.uid ?? null;

  useEffect(() => {
    inboxLoadedRef.current = false;
    prevUnreadIdsRef.current = new Set();

    setUnits([]);
    setUnitsTowerCode(null);
    setMyUnitId(null);
    setTenantTowerCode(null);
    setInboxNotes([]);
    setSentNotes([]);
    setMyStamps([]);
    giftsUnsubRef.current?.();
    giftsUnsubRef.current = null;
    setActiveUnitGifts([]);
    setDropGiftModalOpen(false);
    setOwnerGiftModalOpen(false);
    setPeekGiftModalOpen(false);
    setRooftopNotes([]);

    if (!authReady || !uid || !towerCode) {
      return;
    }

    const unitsUnsub = onSnapshot(
      collection(db, 'towers', towerCode, 'units'),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as Unit);
        setUnits(list);
        setUnitsTowerCode(towerCode);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `towers/${towerCode}/units`)
    );

    const tenantUnsub = onSnapshot(
      doc(db, 'towers', towerCode, 'tenants', uid),
      (snap) => {
        if (snap.exists()) {
          setMyUnitId(snap.data().unitId as UnitId);
        } else {
          setMyUnitId(null);
        }
        setTenantTowerCode(towerCode);
      },
      (err) => handleFirestoreError(err, OperationType.GET, `towers/${towerCode}/tenants/${uid}`)
    );

    const inboxQuery = query(
      collection(db, 'towers', towerCode, 'privateNotes'),
      where('recipientUid', '==', uid),
      limit(50)
    );
    const inboxUnsub = onSnapshot(
      inboxQuery,
      (snap) => {
        const items = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<PrivateNote, 'id'>) }))
          .sort((a, b) => (b.createdAt?.toMillis() ?? Date.now()) - (a.createdAt?.toMillis() ?? Date.now()));
        setInboxNotes(items);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `towers/${towerCode}/privateNotes`)
    );

    const sentQuery = query(
      collection(db, 'towers', towerCode, 'privateNotes'),
      where('authorUid', '==', uid),
      limit(50)
    );
    const sentUnsub = onSnapshot(
      sentQuery,
      (snap) => {
        const items = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<PrivateNote, 'id'>) }))
          .sort((a, b) => (b.createdAt?.toMillis() ?? Date.now()) - (a.createdAt?.toMillis() ?? Date.now()));
        setSentNotes(items);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `towers/${towerCode}/privateNotes`)
    );

    const roofQuery = query(
      collection(db, 'towers', towerCode, 'rooftopNotes'),
      limit(60)
    );
    const roofUnsub = onSnapshot(
      roofQuery,
      (snap) => {
        const items = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<RooftopNote, 'id'>) }))
          .sort((a, b) => (b.createdAt?.toMillis() ?? Date.now()) - (a.createdAt?.toMillis() ?? Date.now()));
        setRooftopNotes(items);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `towers/${towerCode}/rooftopNotes`)
    );

    return () => {
      unitsUnsub();
      tenantUnsub();
      inboxUnsub();
      sentUnsub();
      roofUnsub();
    };
  }, [authReady, uid, towerCode]);

  const activeUnit = useMemo(
    () => units.find((u) => u.unitId === activeUnitId) ?? null,
    [units, activeUnitId]
  );

  // If the room we're viewing becomes vacant (e.g. host evicted), return to tower exterior cleanly
  useEffect(() => {
    if (movingOutRef.current) return;
    if (view === 'room' && activeUnit && !activeUnit.occupied) {
      const cur = readCurrentNavState();
      const steps = cur?.view === 'room' ? stepsAboveTower(cur) : 0;
      const fallback = () => {
        if (tower) {
          replaceNav({ view: 'tower', towerCode: tower.code, unitId: null, modal: null, confirm: null });
        }
        resetToTowerState();
      };
      if (steps > 0) {
        popNavSteps(steps, fallback);
      } else {
        fallback();
      }
    }
  }, [view, activeUnit, tower, resetToTowerState]);

  // Keep savedTowers synced with live tower/unit ownership without bumping lastVisitedAt
  useEffect(() => {
    if (!tower || !uid || units.length === 0) return;
    const myUnit = myUnitId ? units.find((u) => u.unitId === myUnitId) : null;
    const nextUnitId = myUnit && myUnit.occupied && myUnit.ownerUid === uid ? myUnit.unitId : null;
    const nextOwnerName = nextUnitId && myUnit ? myUnit.ownerName : null;
    const nextIsHost = tower.hostUid === uid;

    setSavedTowers((prev) => {
      const existing = prev.find((t) => t.towerId === tower.code);
      if (
        existing &&
        existing.name === tower.name &&
        existing.unitId === nextUnitId &&
        existing.ownerName === nextOwnerName &&
        existing.isHost === nextIsHost
      ) {
        return prev;
      }
      return upsertSavedTower(
        {
          towerId: tower.code,
          code: tower.code,
          name: tower.name,
          unitId: nextUnitId,
          ownerName: nextOwnerName,
          isHost: nextIsHost,
          lastVisitedAt: existing?.lastVisitedAt ?? Date.now(),
        },
        prev
      );
    });
  }, [tower, uid, units, myUnitId]);

  const occupiedSortedBottomUp = useMemo(
    () =>
      UNIT_ORDER_BOTTOM_UP.map((id) => units.find((u) => u.unitId === id)).filter(
        (u): u is Unit => Boolean(u && u.occupied)
      ),
    [units]
  );

  const activeOccIndex = occupiedSortedBottomUp.findIndex((u) => u.unitId === activeUnitId);
  const canGoUp = activeOccIndex >= 0 && occupiedSortedBottomUp.length > 1;
  const canGoDown = activeOccIndex >= 0 && occupiedSortedBottomUp.length > 1;

  const unreadCount = useMemo(
    () => inboxNotes.filter((n) => !n.isRead && (!myUnitId || n.unitId === myUnitId)).length,
    [inboxNotes, myUnitId]
  );

  const rentDueCount = useMemo(
    () =>
      inboxNotes.filter(
        (n) => n.kind === 'rent' && n.rentStatus === 'due' && (!myUnitId || n.unitId === myUnitId)
      ).length,
    [inboxNotes, myUnitId]
  );

  const myUnit = useMemo(
    () => (myUnitId ? units.find((u) => u.unitId === myUnitId) ?? null : null),
    [units, myUnitId]
  );

  // Subscribe to door stamps strictly for the user's own occupied unit in the current tower
  const myUnitClaimed = Boolean(
    unitsTowerCode === towerCode &&
      tenantTowerCode === towerCode &&
      myUnit &&
      myUnit.occupied &&
      myUnit.ownerUid === uid
  );
  useEffect(() => {
    stampsUnsubRef.current?.();
    stampsUnsubRef.current = null;
    if (!authReady || !uid || !towerCode || !myUnitId || !myUnitClaimed || movingOutRef.current) {
      setMyStamps([]);
      return;
    }
    const unsub = subscribeToUnitStamps(
      towerCode,
      myUnitId,
      (items) => setMyStamps(items),
      (err) => {
        setMyStamps([]);
        const code = (err as { code?: string } | null)?.code;
        if (code === 'permission-denied' && movingOutRef.current) return;
        console.error('Could not subscribe to door stamps:', err);
      }
    );
    stampsUnsubRef.current = unsub;
    return () => {
      unsub();
      if (stampsUnsubRef.current === unsub) {
        stampsUnsubRef.current = null;
      }
    };
  }, [authReady, uid, towerCode, myUnitId, myUnitClaimed]);

  // Clear floating stamp timer on unmount
  useEffect(() => {
    return () => {
      if (floatingStampTimerRef.current !== null) {
        window.clearTimeout(floatingStampTimerRef.current);
      }
    };
  }, []);

  // Subscribe to desk gifts while viewing an occupied room interior in the current tower
  const activeUnitOccupied = Boolean(
    unitsTowerCode === towerCode &&
      tenantTowerCode === towerCode &&
      activeUnit &&
      activeUnit.occupied
  );
  useEffect(() => {
    giftsUnsubRef.current?.();
    giftsUnsubRef.current = null;
    setDropGiftModalOpen(false);
    setOwnerGiftModalOpen(false);
    setPeekGiftModalOpen(false);
    if (
      view !== 'room' ||
      !authReady ||
      !uid ||
      !towerCode ||
      !activeUnitId ||
      !activeUnitOccupied ||
      movingOutRef.current
    ) {
      setActiveUnitGifts([]);
      return;
    }
    const unsub = subscribeUnitGifts(
      towerCode,
      activeUnitId,
      (items) => setActiveUnitGifts(items),
      (err) => {
        setActiveUnitGifts([]);
        const code = (err as { code?: string } | null)?.code;
        if (code === 'permission-denied' && movingOutRef.current) return;
        console.error('Could not subscribe to desk gifts:', err);
      }
    );
    giftsUnsubRef.current = unsub;
    return () => {
      unsub();
      if (giftsUnsubRef.current === unsub) {
        giftsUnsubRef.current = null;
      }
    };
  }, [view, authReady, uid, towerCode, activeUnitId, activeUnitOccupied]);

  const visibleUnitGifts = useMemo(
    () => filterActiveGifts(activeUnitGifts, activeUnit?.claimedAt),
    [activeUnitGifts, activeUnit?.claimedAt]
  );

  const myPlacedGiftId: GiftId | null = useMemo(() => {
    if (!uid) return null;
    const mine = visibleUnitGifts.find((g) => g.fromUid === uid || g.id === uid);
    return mine ? mine.giftId : null;
  }, [visibleUnitGifts, uid]);

  const activeStamps = useMemo(
    () => filterActiveStamps(myStamps, myUnit?.claimedAt),
    [myStamps, myUnit?.claimedAt]
  );

  const totalStampVisits = useMemo(
    () => activeStamps.reduce((sum, s) => sum + s.visits, 0),
    [activeStamps]
  );

  const unreadStampCount = useMemo(() => {
    if (!towerCode || !myUnitId || activeStamps.length === 0) return 0;
    const seenAt = readLastSeenStampsAt(towerCode, myUnitId);
    return activeStamps.filter((s) => (s.visitedAt?.toMillis?.() ?? 0) > seenAt).length;
  }, [towerCode, myUnitId, activeStamps, seenStampsVersion]);

  const hasUnreadStamps = unreadStampCount > 0;

  const markStampsSeen = useCallback(() => {
    if (!towerCode || !myUnitId) return;
    const newestMs = activeStamps.reduce(
      (max, s) => Math.max(max, s.visitedAt?.toMillis?.() ?? 0),
      0
    );
    writeLastSeenStampsAt(towerCode, myUnitId, Math.max(Date.now(), newestMs));
    setSeenStampsVersion((v) => v + 1);
  }, [towerCode, myUnitId, activeStamps]);

  // Live toast + paper-slide foley when a new unread private note arrives after initial load
  useEffect(() => {
    if (!towerCode || !uid) return;
    const currentUnread = inboxNotes.filter((n) => !n.isRead && (!myUnitId || n.unitId === myUnitId));
    if (!inboxLoadedRef.current) {
      inboxLoadedRef.current = true;
      prevUnreadIdsRef.current = new Set(currentUnread.map((n) => n.id));
      return;
    }
    const prevIds = prevUnreadIdsRef.current;
    const newlyArrived = currentUnread.filter((n) => !prevIds.has(n.id));
    prevUnreadIdsRef.current = new Set(currentUnread.map((n) => n.id));
    if (newlyArrived.length > 0) {
      const targetUnit = newlyArrived[0].unitId || myUnitId || 'your room';
      if (newlyArrived.some((n) => n.kind === 'rent')) {
        showToast(`Rent due slip under ${targetUnit}!`);
      } else {
        showToast(`New note slipped under ${targetUnit}`);
      }
    }
  }, [towerCode, uid, inboxNotes, myUnitId, showToast]);

  // One-time auto-open of the pre-existing FRONT DOOR modal when jumping via VISIT [UNIT]
  useEffect(() => {
    if (openFrontDoorOnEnterRef.current && view === 'room' && activeUnitId) {
      openFrontDoorOnEnterRef.current = false;
      setActiveHotspot('door');
    }
  }, [view, activeUnitId]);

  const isHost = Boolean(tower && uid && tower.hostUid === uid);
  const isOwnerOfActive = Boolean(activeUnit && uid && activeUnit.ownerUid === uid);

  function saveDisplayName(name: string) {
    setDisplayName(name);
    try {
      localStorage.setItem('twu_display_name', name);
    } catch {
      // ignore
    }
  }

  async function executePendingAction(action: PendingAction, nameToUse: string) {
    if (!tower || !uid) return;
    if (action.type === 'claim') {
      try {
        await claimUnit(tower.code, action.unitId, uid, nameToUse);
        writeLastSeenStampsAt(tower.code, action.unitId, 0);
        setSavedTowers((prev) =>
          upsertSavedTower(
            {
              towerId: tower.code,
              code: tower.code,
              name: tower.name,
              unitId: action.unitId,
              ownerName: nameToUse,
              isHost: tower.hostUid === uid,
              lastVisitedAt: Date.now(),
            },
            prev
          )
        );
        showToast(`Moved into ${action.unitId}!`);
        setActiveUnitId(action.unitId);
        setActiveHotspot(null);
        setCustomizeTab(null);
        setRoomDraft(null);
        setConfirmMoveOut(false);
        setSlideDir(null);
        pushNav({
          view: 'room',
          towerCode: tower.code,
          unitId: action.unitId,
          modal: null,
          confirm: null,
        });
        setView('room');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Could not claim unit.');
      }
    } else if (action.type === 'stamp') {
      const lastTs = readStampCooldown(tower.code, action.unitId);
      if (Date.now() - lastTs < STAMP_COOLDOWN_MS) {
        showToast('Easy there — give their doorframe a breather.');
        return;
      }
      setStampBusy(true);
      try {
        const result = await leaveDoorStamp(tower.code, action.unitId, uid, nameToUse);
        writeStampCooldown(tower.code, action.unitId, Date.now());
        setLastLeftStampByUnit((prev) => ({
          ...prev,
          [`${tower.code}_${action.unitId}`]: result.stampId,
        }));
        setFloatingStamp({ key: Date.now(), stampId: result.stampId });
        if (floatingStampTimerRef.current !== null) {
          window.clearTimeout(floatingStampTimerRef.current);
        }
        floatingStampTimerRef.current = window.setTimeout(() => {
          setFloatingStamp(null);
          floatingStampTimerRef.current = null;
        }, 950);
        showToast(pickVisitorStampToast());
      } catch {
        showToast('Could not leave a stamp right now.');
      } finally {
        setStampBusy(false);
      }
    } else if (action.type === 'gift') {
      setGiftBusy(true);
      try {
        await dropGift(tower.code, action.unitId, action.giftId, {
          uid,
          name: nameToUse,
          unitId: myUnitId,
        });
        closeGiftModal();
        const label = GIFT_BY_ID[action.giftId].label;
        showToast(
          action.wasSwap
            ? `Swapped your gift to ${label}!`
            : `Dropped ${label} on ${action.unitId}'s desk!`
        );
      } catch {
        showToast('Could not drop a gift right now.');
      } finally {
        setGiftBusy(false);
      }
    } else if (action.type === 'slipNote') {
      await slipPrivateNote(tower.code, {
        unitId: action.unit.unitId,
        recipientUid: action.unit.ownerUid,
        recipientName: action.unit.ownerName,
        authorUid: uid,
        authorName: nameToUse,
        prompt: action.prompt,
        body: action.body,
      });
      showToast(`Note slipped under ${action.unit.unitId}.`);
    } else if (action.type === 'rooftopNote') {
      await postRooftopNote(tower.code, {
        authorUid: uid,
        authorName: nameToUse,
        unitId: myUnitId || 'GUEST',
        color: action.color,
        body: action.body,
      });
      showToast('Pinned to the rooftop board.');
    }
  }

  function openDisplayNameSheet(action: PendingAction) {
    setPendingAction(action);
    if (tower) {
      const navView = view === 'room' ? 'room' : view === 'rooftop' ? 'rooftop' : 'tower';
      pushNav({
        view: navView,
        towerCode: tower.code,
        unitId: navView === 'room' ? activeUnitId : null,
        modal: 'name',
        confirm: null,
      });
    }
  }

  async function runOrAskName(action: PendingAction) {
    if (displayName.trim().length >= 2) {
      await executePendingAction(action, displayName.trim());
    } else {
      openDisplayNameSheet(action);
    }
  }

  async function handleCreateTower(name: string, subtitle: string) {
    if (!uid) return;
    setBusy(true);
    try {
      const created = await createTower(uid, name, subtitle);
      setTower(created);
      setNotFoundCode(null);
      setMissingSavedTower(null);
      setSavedTowers((prev) =>
        upsertSavedTower(
          {
            towerId: created.code,
            code: created.code,
            name: created.name,
            unitId: null,
            ownerName: null,
            isHost: true,
            lastVisitedAt: Date.now(),
          },
          prev
        )
      );
      pushNav({
        view: 'tower',
        towerCode: created.code,
        unitId: null,
        modal: null,
        confirm: null,
      });
      setView('tower');
      showToast(`Tower ${created.code} built!`);
    } finally {
      setBusy(false);
    }
  }

  async function handleJoinTower(code: string) {
    setBusy(true);
    try {
      const found = await fetchTower(code);
      if (!found) {
        throw new Error(`No tower found for code "${code}".`);
      }
      setTower(found);
      setNotFoundCode(null);
      setMissingSavedTower(null);
      setSavedTowers((prev) =>
        upsertSavedTower(
          {
            towerId: found.code,
            code: found.code,
            name: found.name,
            isHost: Boolean(uid && found.hostUid === uid),
            lastVisitedAt: Date.now(),
          },
          prev
        )
      );
      pushNav({
        view: 'tower',
        towerCode: found.code,
        unitId: null,
        modal: null,
        confirm: null,
      });
      setView('tower');
      showToast(`Welcome to ${found.name}!`);
    } finally {
      setBusy(false);
    }
  }

  async function handleEnterSavedTower(saved: SavedTower, goToUnit: boolean) {
    if (!uid) return;
    setBusy(true);
    setMissingSavedTower(null);
    setNotFoundCode(null);
    try {
      const found = await fetchTower(saved.code);
      if (!found) {
        setMissingSavedTower(saved);
        replaceNav({ view: 'home', towerCode: null, unitId: null, modal: null, confirm: null }, 0);
        setView('landing');
        return;
      }

      if (goToUnit && saved.unitId) {
        const unitOwner = await fetchUnitOwner(found.code, saved.unitId);
        if (unitOwner && unitOwner.occupied && unitOwner.ownerUid === uid) {
          setTower(found);
          setActiveUnitId(saved.unitId);
          setActiveHotspot(null);
          setCustomizeTab(null);
          setRoomDraft(null);
          setConfirmMoveOut(false);
          setSlideDir(null);
          setSavedTowers((prev) =>
            upsertSavedTower(
              {
                towerId: found.code,
                code: found.code,
                name: found.name,
                unitId: saved.unitId,
                ownerName: unitOwner.ownerName,
                isHost: found.hostUid === uid,
                lastVisitedAt: Date.now(),
              },
              prev
            )
          );
          // Seed tower underneath so Back from unit lands on Tower Exterior first, then Home
          const towerEntry = pushNav({
            view: 'tower',
            towerCode: found.code,
            unitId: null,
            modal: null,
            confirm: null,
          });
          pushNav(
            {
              view: 'room',
              towerCode: found.code,
              unitId: saved.unitId,
              modal: null,
              confirm: null,
            },
            towerEntry.depth
          );
          setView('room');
          return;
        }
        // Unit is no longer owned by this session
        setSavedTowers((prev) => clearSavedTowerUnit(saved.towerId, prev));
        setTower(found);
        setActiveUnitId(null);
        pushNav({
          view: 'tower',
          towerCode: found.code,
          unitId: null,
          modal: null,
          confirm: null,
        });
        setView('tower');
        showToast(`Unit ${saved.unitId} is no longer yours.`);
        return;
      }

      setTower(found);
      setActiveUnitId(null);
      setSavedTowers((prev) =>
        upsertSavedTower(
          {
            towerId: found.code,
            code: found.code,
            name: found.name,
            isHost: found.hostUid === uid,
            lastVisitedAt: Date.now(),
          },
          prev
        )
      );
      pushNav({
        view: 'tower',
        towerCode: found.code,
        unitId: null,
        modal: null,
        confirm: null,
      });
      setView('tower');
    } catch {
      showToast('Could not open that tower right now.');
    } finally {
      setBusy(false);
    }
  }

  function handleRemoveSavedTower(towerId: string) {
    setSavedTowers((prev) => removeSavedTower(towerId, prev));
    setMissingSavedTower((curr) => (curr && curr.towerId === towerId ? null : curr));
  }

  async function handleCopyInvite() {
    if (!tower) return;
    const url = buildInviteUrl(tower.code);
    const ok = await copyToClipboard(url);
    showToast(ok ? `Copied invite link (${tower.code})` : `Code: ${tower.code}`);
  }

  async function handleUpdateTowerNotice(nextSubtitle: string) {
    if (!tower || !isHost) return;
    const saved = await updateTowerSubtitle(tower.code, nextSubtitle);
    setTower((prev) => (prev && prev.code === tower.code ? { ...prev, subtitle: saved } : prev));
    showToast(saved ? 'Tower notice updated' : 'Notice reset to default');
  }

  function handleOpenWeatherMenu() {
    setWeatherMenuOpen(true);
    const cur = readCurrentNavState();
    if (cur) {
      if (cur.modal !== 'atmosphere') {
        pushNav({
          view: cur.view,
          towerCode: cur.towerCode,
          unitId: cur.unitId,
          modal: 'atmosphere',
          confirm: null,
        });
      }
    } else if (tower && (view === 'tower' || view === 'room' || view === 'rooftop')) {
      pushNav({
        view,
        towerCode: tower.code,
        unitId: view === 'room' ? activeUnitId : null,
        modal: 'atmosphere',
        confirm: null,
      });
    }
  }

  function handleCloseWeatherMenu() {
    popNavSteps(1, () => {
      if (view === 'room' && tower && activeUnitId) {
        replaceNav({ view: 'room', towerCode: tower.code, unitId: activeUnitId, modal: null, confirm: null });
      } else if (view === 'tower' && tower) {
        replaceNav({ view: 'tower', towerCode: tower.code, unitId: null, modal: null, confirm: null });
      } else if (view === 'rooftop' && tower) {
        replaceNav({ view: 'rooftop', towerCode: tower.code, unitId: null, modal: null, confirm: null });
      } else {
        replaceNav({ view: 'home', towerCode: null, unitId: null, modal: null, confirm: null });
      }
      setWeatherMenuOpen(false);
    });
  }

  function openGiftModal(kind: 'gift:drop' | 'gift:owner' | 'gift:peek', replace = false) {
    setDropGiftModalOpen(kind === 'gift:drop');
    setOwnerGiftModalOpen(kind === 'gift:owner');
    setPeekGiftModalOpen(kind === 'gift:peek');
    if (!tower || view !== 'room' || !activeUnitId) return;
    const cur = readCurrentNavState();
    const payload = {
      view: 'room' as const,
      towerCode: tower.code,
      unitId: activeUnitId,
      modal: kind,
      confirm: null,
    };
    if (replace || cur?.modal === kind) {
      replaceNav(payload, cur?.depth);
    } else {
      pushNav(payload);
    }
  }

  function closeGiftModal() {
    const cur = readCurrentNavState();
    if (cur?.modal && cur.modal.startsWith('gift:')) {
      popNavSteps(1, () => {
        if (view === 'room' && tower && activeUnitId) {
          replaceNav({
            view: 'room',
            towerCode: tower.code,
            unitId: activeUnitId,
            modal: null,
            confirm: null,
          });
        }
        setDropGiftModalOpen(false);
        setOwnerGiftModalOpen(false);
        setPeekGiftModalOpen(false);
      });
    } else {
      setDropGiftModalOpen(false);
      setOwnerGiftModalOpen(false);
      setPeekGiftModalOpen(false);
    }
  }

  function handleSelectTimeMode(nextTimeMode: TimeMode) {
    setAtmosphereState((prev) =>
      prev.timeMode === nextTimeMode ? prev : { ...prev, timeMode: nextTimeMode }
    );
    if (nextTimeMode === 'auto') {
      setClockTick((t) => t + 1);
    }
  }

  function handleSelectWeather(nextWeather: WeatherKind) {
    setAtmosphereState((prev) =>
      prev.weather === nextWeather ? prev : { ...prev, weather: nextWeather }
    );
  }

  async function handleOpenInstall() {
    if (pwa.canNativePrompt) {
      const result = await pwa.triggerInstall();
      if (result === 'accepted') {
        showToast('Tiny Apartments installed!');
      }
      return;
    }
    setShowInstallModal(true);
    pushNav({
      view: view === 'tower' && tower ? 'tower' : view === 'room' && tower ? 'room' : view === 'rooftop' && tower ? 'rooftop' : 'home',
      towerCode: view !== 'landing' && tower ? tower.code : null,
      unitId: view === 'room' ? activeUnitId : null,
      modal: 'install',
      confirm: null,
    });
  }

  function handleCloseInstall() {
    popNavSteps(1, () => {
      if (view === 'tower' && tower) {
        replaceNav({ view: 'tower', towerCode: tower.code, unitId: null, modal: null, confirm: null });
      } else {
        replaceNav({ view: 'home', towerCode: null, unitId: null, modal: null, confirm: null });
      }
      setShowInstallModal(false);
    });
  }

  function handleOpenWaitlist() {
    setShowWaitlistModal(true);
    if (tower) {
      pushNav({
        view: 'tower',
        towerCode: tower.code,
        unitId: null,
        modal: 'waitlist',
        confirm: null,
      });
    }
  }

  function handleCloseWaitlist() {
    popNavSteps(1, () => {
      if (tower) {
        replaceNav({ view: 'tower', towerCode: tower.code, unitId: null, modal: null, confirm: null });
      }
      setShowWaitlistModal(false);
    });
  }

  async function handleSubmitWaitlist(name: string) {
    if (!tower || !uid) {
      throw new Error('Still connecting — please try again in a moment.');
    }
    const hostUnit = units.find((u) => u.occupied && u.ownerUid === tower.hostUid) || null;
    if (!hostUnit) {
      throw new Error("This building's host doesn't have an apartment inbox open yet.");
    }
    if (hostUnit.ownerUid === uid) {
      throw new Error("You're the host — waitlist signups from guests appear in your Inbox.");
    }
    const trimmed = name.trim().slice(0, 40);
    await slipPrivateNote(tower.code, {
      unitId: hostUnit.unitId,
      recipientUid: hostUnit.ownerUid,
      recipientName: hostUnit.ownerName,
      authorUid: uid,
      authorName: trimmed,
      prompt: WAITLIST_PROMPT,
      body: trimmed,
    });
  }

  function handleClaimUnit(unitId: UnitId) {
    if (myUnitId) {
      showToast(`You already live in ${myUnitId}.`);
      return;
    }
    runOrAskName({ type: 'claim', unitId });
  }

  function handleClaimNextOpen() {
    const open = UNIT_ORDER_BOTTOM_UP.find((id) => {
      const u = units.find((x) => x.unitId === id);
      return u && !u.occupied;
    });
    if (open) {
      handleClaimUnit(open);
    } else {
      showToast('All 8 units are occupied.');
    }
  }

  function handleVisitUnit(unit: Unit) {
    openFrontDoorOnEnterRef.current = false;
    setActiveUnitId(unit.unitId);
    setActiveHotspot(null);
    setCustomizeTab(null);
    setRoomDraft(null);
    setConfirmMoveOut(false);
    setSlideDir(null);
    if (tower) {
      pushNav({
        view: 'room',
        towerCode: tower.code,
        unitId: unit.unitId,
        modal: null,
        confirm: null,
      });
    }
    setView('room');
  }

  function handleVisitSenderFromNote(targetUnit: Unit) {
    setCustomizeTab(null);
    setRoomDraft(null);
    setConfirmMoveOut(false);
    setShowHostMenu(false);
    setShowCollectRent(false);
    setShowInstallModal(false);
    setConfirmEvictUnitId(null);
    setSlideDir(null);
    openFrontDoorOnEnterRef.current = true;
    setActiveHotspot(null);
    setActiveUnitId(targetUnit.unitId);
    if (tower) {
      pushNav({
        view: 'room',
        towerCode: tower.code,
        unitId: targetUnit.unitId,
        modal: null,
        confirm: null,
      });
      pushNav({
        view: 'room',
        towerCode: tower.code,
        unitId: targetUnit.unitId,
        modal: 'hotspot:door',
        confirm: null,
      });
    }
    setView('room');
  }

  function handleElevator(dir: 'up' | 'down') {
    if (occupiedSortedBottomUp.length < 2 || activeOccIndex < 0) return;
    const len = occupiedSortedBottomUp.length;
    const nextIdx =
      dir === 'up' ? (activeOccIndex + 1) % len : (activeOccIndex - 1 + len) % len;
    const nextUnitId = occupiedSortedBottomUp[nextIdx].unitId;
    setSlideDir(dir);
    setActiveUnitId(nextUnitId);
    setActiveHotspot(null);
    setCustomizeTab(null);
    setRoomDraft(null);
    setConfirmMoveOut(false);
    if (tower) {
      // replaceState keeps the same depth so hopping floors never stacks extra Back steps
      replaceNav({
        view: 'room',
        towerCode: tower.code,
        unitId: nextUnitId,
        modal: null,
        confirm: null,
      });
    }
  }

  function handleOpenEdit(tab: 'style' | 'room' = 'style') {
    if (!activeUnit) return;
    setRoomDraft({
      ownerName: activeUnit.ownerName,
      themeId: activeUnit.themeId,
      palette: { ...activeUnit.palette },
      status: activeUnit.status || '',
      wallTile: normalizeWallTileId(activeUnit.wallTile) ?? undefined,
    });
    setConfirmMoveOut(false);
    setCustomizeTab(tab);
    if (tower) {
      pushNav({
        view: 'room',
        towerCode: tower.code,
        unitId: activeUnit.unitId,
        modal: 'customize',
        confirm: null,
      });
    }
  }

  function handleCloseCustomize() {
    const steps = confirmMoveOut ? 2 : 1;
    popNavSteps(steps, () => {
      if (tower && activeUnitId) {
        replaceNav({
          view: 'room',
          towerCode: tower.code,
          unitId: activeUnitId,
          modal: null,
          confirm: null,
        });
      }
      setConfirmMoveOut(false);
      setCustomizeTab(null);
      setRoomDraft(null);
    });
  }

  function handleRequestMoveOut() {
    setConfirmMoveOut(true);
    if (tower && activeUnitId) {
      pushNav({
        view: 'room',
        towerCode: tower.code,
        unitId: activeUnitId,
        modal: 'customize',
        confirm: 'moveOut',
      });
    }
  }

  function handleCancelMoveOut() {
    popNavSteps(1, () => {
      if (tower && activeUnitId) {
        replaceNav({
          view: 'room',
          towerCode: tower.code,
          unitId: activeUnitId,
          modal: 'customize',
          confirm: null,
        });
      }
      setConfirmMoveOut(false);
    });
  }

  function handleOpenHotspot(h: HotspotId, options?: { shelfTab?: 'books' | 'decor' }) {
    if (h === 'shelf') {
      setShelfTab(options?.shelfTab ?? 'books');
    }
    if (h === 'door' && isOwnerOfActive) {
      const nextTab = hasUnreadStamps && unreadCount === 0 ? 'stamps' : 'inbox';
      setMailTab(nextTab);
      if (nextTab === 'stamps') {
        markStampsSeen();
      }
    }
    setActiveHotspot(h);
    if (tower && activeUnitId) {
      pushNav({
        view: 'room',
        towerCode: tower.code,
        unitId: activeUnitId,
        modal: `hotspot:${h}`,
        confirm: null,
      });
    }
  }

  function handleCloseHotspot() {
    popNavSteps(1, () => {
      if (tower && activeUnitId) {
        replaceNav({
          view: 'room',
          towerCode: tower.code,
          unitId: activeUnitId,
          modal: null,
          confirm: null,
        });
      }
      setActiveHotspot(null);
    });
  }

  function handleOpenHostMenu() {
    setConfirmEvictUnitId(null);
    setShowCollectRent(false);
    setShowHostMenu(true);
    if (tower) {
      pushNav({
        view: 'tower',
        towerCode: tower.code,
        unitId: null,
        modal: 'host',
        confirm: null,
      });
    }
  }

  function handleCloseHostMenu() {
    const steps = confirmEvictUnitId || showCollectRent ? 2 : 1;
    popNavSteps(steps, () => {
      if (tower) {
        replaceNav({
          view: 'tower',
          towerCode: tower.code,
          unitId: null,
          modal: null,
          confirm: null,
        });
      }
      setConfirmEvictUnitId(null);
      setShowCollectRent(false);
      setShowHostMenu(false);
    });
  }

  function handleOpenCollectRent() {
    setConfirmEvictUnitId(null);
    setShowCollectRent(true);
    if (tower) {
      pushNav({
        view: 'tower',
        towerCode: tower.code,
        unitId: null,
        modal: 'host',
        confirm: 'collectRent',
      });
    }
  }

  function handleCancelCollectRent() {
    popNavSteps(1, () => {
      if (tower) {
        replaceNav({
          view: 'tower',
          towerCode: tower.code,
          unitId: null,
          modal: 'host',
          confirm: null,
        });
      }
      setShowCollectRent(false);
    });
  }

  function handleRequestEvict(unit: Unit) {
    setShowCollectRent(false);
    setConfirmEvictUnitId(unit.unitId);
    if (tower) {
      pushNav({
        view: 'tower',
        towerCode: tower.code,
        unitId: null,
        modal: 'host',
        confirm: `evict:${unit.unitId}`,
      });
    }
  }

  function handleCancelEvict() {
    popNavSteps(1, () => {
      if (tower) {
        replaceNav({
          view: 'tower',
          towerCode: tower.code,
          unitId: null,
          modal: 'host',
          confirm: null,
        });
      }
      setConfirmEvictUnitId(null);
    });
  }

  function handleCloseDisplayName() {
    popNavSteps(1, () => {
      if (tower) {
        const navView = view === 'room' ? 'room' : view === 'rooftop' ? 'rooftop' : 'tower';
        replaceNav({
          view: navView,
          towerCode: tower.code,
          unitId: navView === 'room' ? activeUnitId : null,
          modal: activeHotspot ? `hotspot:${activeHotspot}` : null,
          confirm: null,
        });
      }
      setPendingAction(null);
    });
  }

  async function handleBackToTower() {
    const cur = readCurrentNavState();
    const steps = cur ? Math.max(1, stepsAboveTower(cur)) : 1;
    const popped = await popNavStepsAsync(steps);
    const after = readCurrentNavState();
    if (!popped || !after || after.view !== 'tower' || (tower && after.towerCode !== tower.code)) {
      if (tower) {
        replaceNav({ view: 'tower', towerCode: tower.code, unitId: null, modal: null, confirm: null });
      }
      resetToTowerState();
    }
  }

  function handleGoHome() {
    popNavSteps(1, () => {
      replaceNav({ view: 'home', towerCode: null, unitId: null, modal: null, confirm: null }, 0);
      resetToHomeState();
    });
  }

  function handleOpenRooftop() {
    if (tower) {
      pushNav({
        view: 'rooftop',
        towerCode: tower.code,
        unitId: null,
        modal: null,
        confirm: null,
      });
    }
    setView('rooftop');
  }

  async function handleSaveRoom() {
    if (!tower || !activeUnit || !uid || !roomDraft) return;
    const cleanName = roomDraft.ownerName.trim().slice(0, 14);
    await updateUnitRoom(tower.code, activeUnit.unitId, uid, roomDraft, activeUnit.ownerName);
    saveDisplayName(cleanName);
    setSavedTowers((prev) =>
      upsertSavedTower(
        {
          towerId: tower.code,
          code: tower.code,
          name: tower.name,
          unitId: activeUnit.unitId,
          ownerName: cleanName,
          isHost: tower.hostUid === uid,
          lastVisitedAt: prev.find((t) => t.towerId === tower.code)?.lastVisitedAt ?? Date.now(),
        },
        prev
      )
    );
    handleCloseCustomize();
    showToast(`Saved ${activeUnit.unitId}!`);
  }

  async function handleMoveOut() {
    if (!tower || !activeUnit || !uid) return;
    const movedUnitId = activeUnit.unitId;
    movingOutRef.current = true;
    stampsUnsubRef.current?.();
    stampsUnsubRef.current = null;
    setMyStamps([]);
    giftsUnsubRef.current?.();
    giftsUnsubRef.current = null;
    setActiveUnitGifts([]);
    setDropGiftModalOpen(false);
    setOwnerGiftModalOpen(false);
    setPeekGiftModalOpen(false);
    try {
      await moveOutUnit(tower.code, movedUnitId, activeUnit.floor, activeUnit.side, uid);
      setMyUnitId(null);
      setSavedTowers((prev) => clearSavedTowerUnit(tower.code, prev));
      const cur = readCurrentNavState();
      const steps = cur?.view === 'room' ? stepsAboveTower(cur) : 0;
      const popped = await popNavStepsAsync(steps);
      const after = readCurrentNavState();
      if (!popped || !after || after.view !== 'tower' || after.towerCode !== tower.code) {
        replaceNav({ view: 'tower', towerCode: tower.code, unitId: null, modal: null, confirm: null });
      }
      resetToTowerState();
      showToast(`Moved out of ${movedUnitId}.`);
    } finally {
      movingOutRef.current = false;
    }
  }

  async function handleHostEvict(target: Unit) {
    if (!tower || !isHost) return;
    if (uid && target.ownerUid === uid) {
      movingOutRef.current = true;
      stampsUnsubRef.current?.();
      stampsUnsubRef.current = null;
      setMyStamps([]);
      giftsUnsubRef.current?.();
      giftsUnsubRef.current = null;
      setActiveUnitGifts([]);
      setDropGiftModalOpen(false);
      setOwnerGiftModalOpen(false);
      setPeekGiftModalOpen(false);
    }
    try {
      await hostEvictUnit(tower.code, target.unitId, target.ownerUid);
      if (uid && target.ownerUid === uid) {
        setMyUnitId(null);
        setSavedTowers((prev) => clearSavedTowerUnit(tower.code, prev));
      }
      handleCancelEvict();
      showToast(`Reset ${target.unitId} to FOR RENT.`);
    } finally {
      if (uid && target.ownerUid === uid) {
        movingOutRef.current = false;
      }
    }
  }

  async function handleCollectRent(targetUnits: Unit[], promptBody: string) {
    if (!tower || !isHost || !uid) return;
    const hostName = myUnit?.ownerName || displayName.trim() || 'Landlord';
    await collectRentBatch(tower.code, uid, hostName, targetUnits, promptBody);
    handleCancelCollectRent();
    showToast(`Sent ${targetUnits.length} rent slip${targetUnits.length === 1 ? '' : 's'}!`);
  }

  const pendingActionLabel =
    pendingAction?.type === 'claim'
      ? `claim Unit ${pendingAction.unitId}`
      : pendingAction?.type === 'stamp'
      ? `leave a stamp on ${pendingAction.unitId}`
      : pendingAction?.type === 'gift'
      ? `drop a gift in ${pendingAction.unitId}`
      : pendingAction?.type === 'slipNote'
      ? `slip a note under ${pendingAction.unit.unitId}`
      : 'pin a rooftop note';

  return (
    <div className="min-h-dvh w-full bg-[#2C2824] flex items-center justify-center sm:p-4 overflow-hidden">
      {/* Handheld Portrait Frame on desktop (>480px), full 100dvh on mobile */}
      <div
        className="relative w-full h-dvh sm:max-w-[440px] sm:h-[min(880px,95dvh)] sm:border-[3px] sm:border-[#1C1917] sm:shadow-[8px_8px_0px_#14110F] bg-[#F6F1E3] overflow-hidden flex flex-col"
        style={{
          paddingTop: 'env(safe-area-inset-top)',
          paddingBottom: 'env(safe-area-inset-bottom)',
        }}
      >
        {view === 'loading' && (
          <div className="flex-1 flex flex-col items-center justify-center gap-3 p-6 bg-[#F6F1E3]">
            <LoadingSprite
              scale={3}
              fallback={
                <img
                  src="/icons/favicon-32.png"
                  alt=""
                  width={48}
                  height={48}
                  className="block shrink-0 pixel-art select-none"
                  style={{ imageRendering: 'pixelated' }}
                />
              }
            />
            <p className="font-pixel text-[11px] tracking-wider">OPENING TOWER...</p>
          </div>
        )}

        {view === 'landing' && (
          <LandingView
            notFoundCode={notFoundCode}
            authError={authError}
            busy={busy}
            savedTowers={savedTowers}
            missingSavedTower={missingSavedTower}
            canShowInstall={!pwa.isStandalone}
            currentUid={uid}
            displayName={displayName}
            isStandalone={pwa.isStandalone}
            onOpenInstall={handleOpenInstall}
            onEnterSavedTower={handleEnterSavedTower}
            onRemoveSavedTower={handleRemoveSavedTower}
            onCreateTower={handleCreateTower}
            onJoinTower={handleJoinTower}
            onRetryAuth={initAuth}
          />
        )}

        {view === 'tower' && tower && (
          <TowerExteriorView
            tower={tower}
            units={units}
            myUnitId={myUnitId}
            unreadCount={unreadCount}
            rentDueCount={rentDueCount}
            unreadStampCount={unreadStampCount}
            rooftopCount={rooftopNotes.length}
            atmosphere={atmosphere}
            timeOfDay={resolvedTimeOfDay}
            weather={weather}
            stormStrike={stormStrike}
            isHost={isHost}
            showInstall={!pwa.isStandalone}
            currentUid={uid}
            displayName={displayName}
            isStandalone={pwa.isStandalone}
            onOpenInstall={handleOpenInstall}
            onOpenWeatherMenu={handleOpenWeatherMenu}
            onCopyInvite={handleCopyInvite}
            onOpenHostMenu={handleOpenHostMenu}
            onOpenRooftop={handleOpenRooftop}
            onVisitUnit={handleVisitUnit}
            onClaimUnit={handleClaimUnit}
            onClaimNextOpen={handleClaimNextOpen}
            onOpenWaitlist={handleOpenWaitlist}
            onGoHome={handleGoHome}
            onUpdateTowerNotice={isHost ? handleUpdateTowerNotice : undefined}
          />
        )}

        {view === 'room' && tower && activeUnit && (
          <RoomInteriorView
            unit={activeUnit}
            previewPalette={roomDraft?.palette ?? null}
            previewWallTile={roomDraft?.wallTile}
            isOwner={isOwnerOfActive}
            atmosphere={atmosphere}
            timeOfDay={resolvedTimeOfDay}
            weather={weather}
            stormStrike={stormStrike}
            unreadCount={unreadCount}
            rentDueCount={isOwnerOfActive ? rentDueCount : 0}
            totalStampVisits={isOwnerOfActive ? totalStampVisits : 0}
            hasUnreadStamps={isOwnerOfActive ? hasUnreadStamps : false}
            stampBusy={stampBusy}
            floatingStamp={floatingStamp}
            slideDir={slideDir}
            canGoUp={canGoUp}
            canGoDown={canGoDown}
            onBack={handleBackToTower}
            onElevator={handleElevator}
            onOpenWeatherMenu={handleOpenWeatherMenu}
            onOpenEdit={handleOpenEdit}
            onSelectHotspot={handleOpenHotspot}
            onLeaveStamp={() => {
              runOrAskName({ type: 'stamp', unitId: activeUnit.unitId });
            }}
            gifts={visibleUnitGifts}
            onOpenOwnerGift={() => {
              if (visibleUnitGifts.length > 0) openGiftModal('gift:owner');
            }}
            onOpenPeekGift={() => {
              if (visibleUnitGifts.length > 0) openGiftModal('gift:peek');
            }}
            onOpenDropGift={() => {
              if (!uid) {
                showToast('Sign in first to drop a gift.');
                initAuth();
                return;
              }
              openGiftModal('gift:drop');
            }}
          />
        )}

        {view === 'rooftop' && tower && (
          <RooftopView
            tower={tower}
            units={units}
            notes={rooftopNotes}
            currentUid={uid}
            myUnitId={myUnitId}
            isHost={isHost}
            atmosphere={atmosphere}
            timeOfDay={resolvedTimeOfDay}
            weather={weather}
            stormStrike={stormStrike}
            onBack={handleBackToTower}
            onCopyInvite={handleCopyInvite}
            onPostNote={async (color, body) => {
              if (displayName.trim().length < 2) {
                openDisplayNameSheet({ type: 'rooftopNote', color, body });
                return false;
              }
              await executePendingAction({ type: 'rooftopNote', color, body }, displayName.trim());
              return true;
            }}
            onToggleReaction={async (note, rKey: ReactionKey) => {
              if (!uid) return;
              const list = note.reactions?.[rKey] || [];
              await toggleRooftopReaction(tower.code, note.id, rKey, uid, list.includes(uid));
            }}
            onDeleteNote={async (noteId) => {
              await deleteRooftopNote(tower.code, noteId);
              showToast('Note removed.');
            }}
            onVisitUnit={handleVisitUnit}
            onClaimUnit={handleClaimUnit}
          />
        )}

        {/* Hotspot Modal */}
        {activeHotspot && activeUnit && tower && (
          <HotspotModal
            key={`${activeUnit.unitId}-${activeHotspot}`}
            hotspot={activeHotspot}
            unit={activeUnit}
            units={units}
            isOwner={isOwnerOfActive}
            atmosphere={atmosphere}
            timeOfDay={resolvedTimeOfDay}
            weather={weather}
            inboxNotes={inboxNotes}
            sentNotes={sentNotes}
            stamps={isOwnerOfActive ? activeStamps : []}
            initialMailTab={mailTab}
            hasUnreadStamps={isOwnerOfActive ? hasUnreadStamps : false}
            onMarkStampsSeen={markStampsSeen}
            onDeleteStamp={async (visitorUid) => {
              await deleteUnitStamp(tower.code, activeUnit.unitId, visitorUid);
              showToast('Stamp removed.');
            }}
            stampBusy={stampBusy}
            lastLeftStampId={lastLeftStampByUnit[`${tower.code}_${activeUnit.unitId}`] ?? null}
            onVisitSender={handleVisitSenderFromNote}
            onLeaveStamp={() => runOrAskName({ type: 'stamp', unitId: activeUnit.unitId })}
            onSlipNote={async (prompt, body) => {
              if (displayName.trim().length < 2) {
                openDisplayNameSheet({ type: 'slipNote', unit: activeUnit, prompt, body });
                return false;
              }
              await executePendingAction(
                { type: 'slipNote', unit: activeUnit, prompt, body },
                displayName.trim()
              );
              return true;
            }}
            onPayRent={async (noteId: string, category: RentCategory, answer: string) => {
              await payRentNote(tower.code, noteId, category, answer);
              showToast('Rent paid! Receipt stamped.');
            }}
            onMarkRead={async (note) => {
              await markPrivateNoteRead(tower.code, note.id, !note.isRead);
            }}
            onDeleteNote={async (noteId) => {
              await deletePrivateNote(tower.code, noteId);
              showToast('Note deleted.');
            }}
            onSaveGames={async (games) => {
              await updateUnitGames(tower.code, activeUnit.unitId, games);
              showToast('Saved!');
            }}
            initialShelfTab={shelfTab}
            onSaveShelf={async (shelf) => {
              await updateUnitShelf(tower.code, activeUnit.unitId, shelf);
              showToast('Saved!');
            }}
            onSaveShelfDecor={async (decor) => {
              await updateUnitShelfDecor(tower.code, activeUnit.unitId, decor);
              showToast('Saved!');
            }}
            onSaveStatus={async (status) => {
              await updateUnitStatus(tower.code, activeUnit.unitId, status);
              showToast('Saved!');
            }}
            onSavePet={async (pet) => {
              await updateUnitPet(tower.code, activeUnit.unitId, pet);
              showToast('Saved!');
            }}
            onClose={handleCloseHotspot}
          />
        )}

        {/* Desk Gifts: Visitor Picker Modal */}
        {dropGiftModalOpen && activeUnit && !isOwnerOfActive && tower && (
          <DropGiftModal
            unit={activeUnit}
            currentGiftId={myPlacedGiftId}
            busy={giftBusy}
            onSelectGift={(giftId) =>
              runOrAskName({
                type: 'gift',
                unitId: activeUnit.unitId,
                giftId,
                wasSwap: myPlacedGiftId !== null,
              })
            }
            onClose={closeGiftModal}
          />
        )}

        {/* Desk Gifts: Visitor Peek Modal (reuses OwnerGiftModal layout, zero delete controls) */}
        {peekGiftModalOpen && activeUnit && !isOwnerOfActive && tower && visibleUnitGifts[0] && (
          <OwnerGiftModal
            mode="visitor"
            gift={visibleUnitGifts[0]}
            queueCount={visibleUnitGifts.length}
            isOwnGift={Boolean(
              uid && (visibleUnitGifts[0].fromUid === uid || visibleUnitGifts[0].id === uid)
            )}
            hasActiveGift={myPlacedGiftId !== null}
            onOpenDropPicker={() => {
              if (!uid) {
                closeGiftModal();
                showToast('Sign in first to drop a gift.');
                initAuth();
                return;
              }
              openGiftModal('gift:drop', true);
            }}
            onClose={closeGiftModal}
          />
        )}

        {/* Desk Gifts: Owner Inspection / Permanent Delete Modal */}
        {ownerGiftModalOpen && activeUnit && isOwnerOfActive && tower && visibleUnitGifts[0] && (
          <OwnerGiftModal
            gift={visibleUnitGifts[0]}
            queueCount={visibleUnitGifts.length}
            busy={giftBusy}
            onConsume={async (gift) => {
              setGiftBusy(true);
              try {
                await consumeGift(tower.code, activeUnit.unitId, gift.id);
                closeGiftModal();
                showToast(GIFT_BY_ID[gift.giftId].actionToast(gift.fromName));
              } catch {
                showToast('Could not take that gift right now.');
              } finally {
                setGiftBusy(false);
              }
            }}
            onClose={closeGiftModal}
          />
        )}

        {/* Owner Customize Bottom Sheet */}
        {customizeTab && activeUnit && isOwnerOfActive && roomDraft && (
          <CustomizeSheet
            unit={activeUnit}
            draft={roomDraft}
            initialTab={customizeTab}
            confirmMoveOut={confirmMoveOut}
            onRequestMoveOut={handleRequestMoveOut}
            onCancelMoveOut={handleCancelMoveOut}
            onChangeDraft={setRoomDraft}
            onSave={handleSaveRoom}
            onMoveOut={handleMoveOut}
            onClose={handleCloseCustomize}
          />
        )}

        {/* Host Eviction & Collect Rent Menu */}
        {showHostMenu && tower && isHost && uid && (
          <HostMenuSheet
            units={units}
            towerCode={tower.code}
            hostUid={uid}
            sentNotes={sentNotes}
            collectRentOpen={showCollectRent}
            onOpenCollectRent={handleOpenCollectRent}
            onCancelCollectRent={handleCancelCollectRent}
            onCollectRent={handleCollectRent}
            confirmUnit={
              confirmEvictUnitId
                ? units.find((u) => u.unitId === confirmEvictUnitId && u.occupied) ?? null
                : null
            }
            onRequestEvict={handleRequestEvict}
            onCancelEvict={handleCancelEvict}
            onEvict={handleHostEvict}
            onClose={handleCloseHostMenu}
          />
        )}

        {/* PWA Install Instructions Modal */}
        {showInstallModal && (
          <InstallModal
            isIOS={pwa.isIOS}
            isInAppBrowser={pwa.isInAppBrowser}
            onClose={handleCloseInstall}
          />
        )}

        {/* Full Tower Waitlist Modal */}
        {showWaitlistModal && tower && (
          <WaitlistModal
            onSubmit={handleSubmitWaitlist}
            onClose={handleCloseWaitlist}
          />
        )}

        {/* Decoupled Time of Day × Weather Menu */}
        <WeatherMenu
          open={weatherMenuOpen}
          timeMode={atmosphereState.timeMode}
          resolvedTimeOfDay={resolvedTimeOfDay}
          weather={weather}
          onSelectTimeMode={handleSelectTimeMode}
          onSelectWeather={handleSelectWeather}
          onClose={handleCloseWeatherMenu}
        />

        {/* View-first, name-second sheet */}
        {pendingAction && (
          <DisplayNameSheet
            actionLabel={pendingActionLabel}
            initialName={displayName}
            onConfirm={async (name) => {
              saveDisplayName(name);
              const action = pendingAction;
              setPendingAction(null);
              await popNavStepsAsync(1);
              await executePendingAction(action, name);
            }}
            onClose={handleCloseDisplayName}
          />
        )}

        {/* Crisp Toast */}
        {toast && (
          <div
            role="status"
            aria-live="polite"
            className="animate-toast absolute bottom-16 left-1/2 -translate-x-1/2 z-50 bg-[#1C1917] text-[#F6F1E3] border-2 border-[#FFE194] px-3.5 py-2 font-pixel text-[10px] whitespace-nowrap max-w-[90%] truncate shadow-[3px_3px_0_rgba(0,0,0,0.35)] pointer-events-none"
          >
            {toast}
          </div>
        )}
        {/* Persistent non-overlapping Sound System pill */}
        <SoundSystemPill />
      </div>

      {/* Expanded Sound System Drawer / Mixer */}
      <SoundSystemDrawer currentWeather={atmosphere} />
    </div>
  );
}

export default function App() {
  if (isSpriteSheetMode()) {
    return (
      <ErrorBoundary>
        <SpriteContactSheet />
      </ErrorBoundary>
    );
  }
  return (
    <ErrorBoundary>
      <AudioProvider>
        <TinyWalkUpApp />
      </AudioProvider>
    </ErrorBoundary>
  );
}
