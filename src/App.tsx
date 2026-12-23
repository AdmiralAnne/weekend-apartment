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
import {
  ensureAudioUnlocked,
  getMuted,
  playBlip,
  playClaim,
  playElevatorDing,
  playKnock,
  playPaperSlide,
  setMuted as persistMuted,
  setWeatherAmbience,
  stopActiveThunder,
  stopRain,
  triggerStormThunder,
} from './lib/sound';
import {
  getCurrentVibeTrack,
  getLofiVolume,
  setLofiVolume,
  startVibeTrack,
  stopVibeTrack,
} from './lib/lofi';
import { usePWAInstall } from './lib/usePWAInstall';
import {
  clearSavedTowerUnit,
  getLastSeenKnocks,
  loadSavedTowers,
  removeSavedTower,
  setLastSeenKnocks,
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
  deleteRooftopNote,
  fetchTower,
  fetchUnitOwner,
  hostEvictUnit,
  knockOnDoor,
  markPrivateNoteRead,
  moveOutUnit,
  normalizeTowerCode,
  payRentNote,
  postRooftopNote,
  slipPrivateNote,
  toggleRooftopReaction,
  updateUnitGames,
  updateUnitPet,
  updateUnitRoom,
  updateUnitShelf,
  updateUnitStatus,
  updateUnitVibeTrack,
} from './lib/towerService';
import {
  resolveVibeTrackId,
  UNIT_ORDER_BOTTOM_UP,
  type AtmosphereMode,
  type HotspotId,
  type PrivateNote,
  type ReactionKey,
  type RentCategory,
  type RooftopNote,
  type SavedTower,
  type StormStrike,
  type Tower,
  type Unit,
  type UnitId,
  type VibeTrackId,
} from './lib/types';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LandingView } from './components/LandingView';
import { TowerExteriorView } from './components/TowerExteriorView';
import { RoomInteriorView } from './components/RoomInteriorView';
import { RooftopView } from './components/RooftopView';
import { CustomizeSheet, type RoomDraft } from './components/CustomizeSheet';
import {
  DisplayNameSheet,
  HostMenuSheet,
  HotspotModal,
  WAITLIST_PROMPT,
  WaitlistModal,
} from './components/SheetsAndModals';
import { InstallModal } from './components/InstallModal';
import { SpriteContactSheet } from './components/SpriteContactSheet';
import { LoadingSprite } from './components/SpriteSlot';

type ViewMode = 'loading' | 'landing' | 'tower' | 'room' | 'rooftop';

type PendingAction =
  | { type: 'claim'; unitId: UnitId }
  | { type: 'knock'; unitId: UnitId }
  | { type: 'slipNote'; unit: Unit; prompt: string; body: string }
  | { type: 'rooftopNote'; color: string; body: string };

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

const ATMOSPHERE_CYCLE: AtmosphereMode[] = ['DAY', 'DUSK', 'NIGHT', 'RAIN', 'SNOW', 'STORM'];

const getInitialAtmosphere = (): AtmosphereMode =>
  new Date().getMonth() === 11 ? 'SNOW' : 'DAY';

function TinyWalkUpApp() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [view, setView] = useState<ViewMode>('loading');
  const [tower, setTower] = useState<Tower | null>(null);
  const [notFoundCode, setNotFoundCode] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [units, setUnits] = useState<Unit[]>([]);
  const [myUnitId, setMyUnitId] = useState<UnitId | null>(null);
  const [inboxNotes, setInboxNotes] = useState<PrivateNote[]>([]);
  const [sentNotes, setSentNotes] = useState<PrivateNote[]>([]);
  const [rooftopNotes, setRooftopNotes] = useState<RooftopNote[]>([]);

  const [activeUnitId, setActiveUnitId] = useState<UnitId | null>(null);
  const [activeHotspot, setActiveHotspot] = useState<HotspotId | null>(null);
  const [customizeTab, setCustomizeTab] = useState<'palette' | 'room' | null>(null);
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
  const [lofiVolume, setLofiVolumeState] = useState<number>(() => getLofiVolume());

  const [displayName, setDisplayName] = useState<string>(() => {
    try {
      return localStorage.getItem('twu_display_name') || '';
    } catch {
      return '';
    }
  });
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);

  const [atmosphere, setAtmosphere] = useState<AtmosphereMode>(getInitialAtmosphere);
  const [stormStrike, setStormStrike] = useState<StormStrike | null>(null);
  const [muted, setMutedState] = useState<boolean>(() => getMuted());
  const mutedRef = useRef(muted);
  const stormSeqRef = useRef(0);

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  // Weather ambience loop follows atmosphere + mute
  useEffect(() => {
    if (!muted) {
      setWeatherAmbience(atmosphere);
    } else {
      stopRain();
    }
    return () => {
      stopRain();
    };
  }, [atmosphere, muted]);

  // Shared STORM event controller: syncs visual lightning flash/bolt with delayed thunder audio
  useEffect(() => {
    if (atmosphere !== 'STORM') {
      setStormStrike(null);
      stopActiveThunder();
      return;
    }

    let cancelled = false;
    let nextTimer: number | null = null;
    let clearBoltTimer: number | null = null;
    let thunderDelayTimer: number | null = null;
    let clusterPending = false;

    const clearAll = () => {
      if (nextTimer !== null) window.clearTimeout(nextTimer);
      if (clearBoltTimer !== null) window.clearTimeout(clearBoltTimer);
      if (thunderDelayTimer !== null) window.clearTimeout(thunderDelayTimer);
      nextTimer = null;
      clearBoltTimer = null;
      thunderDelayTimer = null;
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

      // Physical lightning-to-thunder delay (close: 0.12–0.35s, distant: 0.6–1.4s)
      const thunderDelay = isClose
        ? 120 + Math.random() * 230
        : 600 + Math.random() * 800;

      if (thunderDelayTimer !== null) window.clearTimeout(thunderDelayTimer);
      thunderDelayTimer = window.setTimeout(() => {
        thunderDelayTimer = null;
        if (!cancelled && !mutedRef.current) {
          triggerStormThunder(kind);
        }
      }, thunderDelay);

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
      stopActiveThunder();
    };
  }, [atmosphere]);
  const [playingTrackId, setPlayingTrackId] = useState<VibeTrackId | null>(null);
  const lofiPlaying = playingTrackId !== null && playingTrackId !== 'none';
  const [seenKnocksVersion, setSeenKnocksVersion] = useState(0);
  const [knockWiggle, setKnockWiggle] = useState(false);
  const [knockBusy, setKnockBusy] = useState(false);
  const [slideDir, setSlideDir] = useState<'up' | 'down' | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const toastTimerRef = useRef<number | null>(null);
  const unitsLoadedRef = useRef(false);
  const inboxLoadedRef = useRef(false);
  const prevMyKnocksRef = useRef<number | null>(null);
  const prevUnreadIdsRef = useRef<Set<string>>(new Set());
  const initialHistorySeededRef = useRef(false);
  const handlingPopStateRef = useRef(false);
  const movingOutRef = useRef(false);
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
    setPlayingTrackId(null);
    stopVibeTrack();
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

  // Unlock Web Audio on first gesture
  useEffect(() => {
    const unlock = () => ensureAudioUnlocked();
    window.addEventListener('pointerdown', unlock, { once: true });
    return () => window.removeEventListener('pointerdown', unlock);
  }, []);

  // Startup Firestore connection check
  useEffect(() => {
    testConnection();
  }, []);

  // Clean up lo-fi engine on unmount
  useEffect(() => {
    return () => {
      stopVibeTrack();
    };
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
          return;
        }
        setActiveHotspot(null);
        setPendingAction(null);
        setCustomizeTab((prev) => prev ?? 'palette');
        setRoomDraft(
          (prev) =>
            prev ??
            (targetUnit
              ? {
                  ownerName: targetUnit.ownerName,
                  themeId: targetUnit.themeId,
                  palette: { ...targetUnit.palette },
                }
              : null)
        );
        setConfirmMoveOut(navState.confirm === 'moveOut');
      } else if (navState.modal === 'name') {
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
    unitsLoadedRef.current = false;
    inboxLoadedRef.current = false;
    prevMyKnocksRef.current = null;
    prevUnreadIdsRef.current = new Set();

    if (!authReady || !uid || !towerCode) {
      setUnits([]);
      setMyUnitId(null);
      setInboxNotes([]);
      setSentNotes([]);
      setRooftopNotes([]);
      return;
    }

    const unitsUnsub = onSnapshot(
      collection(db, 'towers', towerCode, 'units'),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as Unit);
        setUnits(list);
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

  const newKnockCount = useMemo(() => {
    if (!towerCode || !myUnit) return 0;
    const seen = getLastSeenKnocks(towerCode, myUnit.unitId);
    return Math.max(0, myUnit.knocks - seen);
  }, [towerCode, myUnit, seenKnocksVersion]);

  // Clear active knock alert when viewing your own room or inbox
  useEffect(() => {
    if (!towerCode || !myUnit) return;
    if (view === 'room' && activeUnitId === myUnit.unitId) {
      const seen = getLastSeenKnocks(towerCode, myUnit.unitId);
      if (myUnit.knocks > seen) {
        setLastSeenKnocks(towerCode, myUnit.unitId, myUnit.knocks);
        setSeenKnocksVersion((v) => v + 1);
      }
    }
  }, [towerCode, myUnit, view, activeUnitId]);

  // Live toast + subtle wooden knock sound when a new knock arrives after initial load
  useEffect(() => {
    if (!towerCode || !myUnit) {
      prevMyKnocksRef.current = null;
      return;
    }
    if (!unitsLoadedRef.current) {
      unitsLoadedRef.current = true;
      prevMyKnocksRef.current = myUnit.knocks;
      return;
    }
    const prev = prevMyKnocksRef.current;
    prevMyKnocksRef.current = myUnit.knocks;
    if (prev !== null && myUnit.knocks > prev) {
      const who = myUnit.lastKnockedByName?.trim();
      showToast(who ? `${who} knocked on ${myUnit.unitId}!` : `Someone knocked on ${myUnit.unitId}!`);
      playKnock();
      setKnockWiggle(true);
      window.setTimeout(() => setKnockWiggle(false), 380);
    }
  }, [towerCode, myUnit, showToast]);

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
      playPaperSlide();
    }
  }, [towerCode, uid, inboxNotes, myUnitId, showToast]);

  // Keep lifted lo-fi audio playing across Room <-> Tower <-> Rooftop without duplicate loops
  useEffect(() => {
    if (muted || !playingTrackId || playingTrackId === 'none') {
      stopVibeTrack();
      return;
    }
    if (getCurrentVibeTrack() === playingTrackId) {
      return;
    }
    startVibeTrack(playingTrackId);
  }, [muted, playingTrackId]);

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
        playClaim();
        setLastSeenKnocks(tower.code, action.unitId, 0);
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
    } else if (action.type === 'knock') {
      setKnockBusy(true);
      setKnockWiggle(true);
      playKnock();
      window.setTimeout(() => setKnockWiggle(false), 380);
      try {
        await knockOnDoor(tower.code, action.unitId, nameToUse);
        showToast(`Knock knock on ${action.unitId}!`);
      } catch {
        showToast('Could not knock right now.');
      } finally {
        setKnockBusy(false);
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
    playBlip(620, 0.05);
    const url = buildInviteUrl(tower.code);
    const ok = await copyToClipboard(url);
    showToast(ok ? `Copied invite link (${tower.code})` : `Code: ${tower.code}`);
  }

  function handleCycleAtmosphere() {
    playBlip(460, 0.045);
    setAtmosphere((curr) => ATMOSPHERE_CYCLE[(ATMOSPHERE_CYCLE.indexOf(curr) + 1) % ATMOSPHERE_CYCLE.length]);
  }

  function handleToggleMute() {
    const next = !muted;
    setMutedState(next);
    persistMuted(next);
    if (next) {
      stopVibeTrack();
      stopRain();
    } else {
      ensureAudioUnlocked();
      playBlip(600, 0.045);
      setWeatherAmbience(atmosphere);
    }
  }

  function handleToggleLofi() {
    ensureAudioUnlocked();
    if (lofiPlaying) {
      setPlayingTrackId(null);
      stopVibeTrack();
      return;
    }
    if (!activeUnit) return;
    const trackId = resolveVibeTrackId(activeUnit.vibeTrackId);
    if (trackId === 'none') {
      setPlayingTrackId(null);
      stopVibeTrack();
      return;
    }
    if (muted) {
      setMutedState(false);
      persistMuted(false);
      setWeatherAmbience(atmosphere);
    }
    setPlayingTrackId(trackId);
    startVibeTrack(trackId);
  }

  function handleChangeLofiVolume(pct: number) {
    setLofiVolumeState(pct);
    setLofiVolume(pct);
  }

  async function handleOpenInstall() {
    playBlip(560, 0.045);
    if (pwa.canNativePrompt) {
      const result = await pwa.triggerInstall();
      if (result === 'accepted') {
        showToast('Tiny Walk-Up installed!');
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
    playBlip(540, 0.045);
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
    playBlip(540, 0.05);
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
    playBlip(560, 0.045);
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
    playBlip(560, 0.045);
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
    playElevatorDing();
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

  function handleOpenEdit(tab: 'palette' | 'room' = 'palette') {
    if (!activeUnit) return;
    playBlip(580, 0.045);
    setRoomDraft({
      ownerName: activeUnit.ownerName,
      themeId: activeUnit.themeId,
      palette: { ...activeUnit.palette },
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

  function handleOpenHotspot(h: HotspotId) {
    playBlip(560, 0.045);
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
    playBlip(480);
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
    playBlip(460);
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
    playBlip(440);
    popNavSteps(1, () => {
      replaceNav({ view: 'home', towerCode: null, unitId: null, modal: null, confirm: null }, 0);
      resetToHomeState();
    });
  }

  function handleOpenRooftop() {
    playBlip(580);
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
    playBlip(680, 0.06);
    handleCloseCustomize();
    showToast(`Saved ${activeUnit.unitId}!`);
  }

  async function handleMoveOut() {
    if (!tower || !activeUnit || !uid) return;
    const movedUnitId = activeUnit.unitId;
    movingOutRef.current = true;
    try {
      await moveOutUnit(tower.code, movedUnitId, activeUnit.floor, activeUnit.side, uid);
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
    await hostEvictUnit(tower.code, target.unitId, target.ownerUid);
    if (uid && target.ownerUid === uid) {
      setSavedTowers((prev) => clearSavedTowerUnit(tower.code, prev));
    }
    handleCancelEvict();
    showToast(`Reset ${target.unitId} to FOR RENT.`);
  }

  async function handleCollectRent(targetUnits: Unit[], promptBody: string) {
    if (!tower || !isHost || !uid) return;
    const hostName = myUnit?.ownerName || displayName.trim() || 'Landlord';
    await collectRentBatch(tower.code, uid, hostName, targetUnits, promptBody);
    playPaperSlide();
    handleCancelCollectRent();
    showToast(`Sent ${targetUnits.length} rent slip${targetUnits.length === 1 ? '' : 's'}!`);
  }

  const pendingActionLabel =
    pendingAction?.type === 'claim'
      ? `claim Unit ${pendingAction.unitId}`
      : pendingAction?.type === 'knock'
      ? `knock on ${pendingAction.unitId}`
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
              fallback={<div className="w-10 h-10 border-4 border-[#1C1917] bg-[#FFE194] animate-pulse" />}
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
            newKnockCount={newKnockCount}
            rooftopCount={rooftopNotes.length}
            atmosphere={atmosphere}
            stormStrike={stormStrike}
            muted={muted}
            isHost={isHost}
            showInstall={!pwa.isStandalone}
            onOpenInstall={handleOpenInstall}
            onCycleAtmosphere={handleCycleAtmosphere}
            onToggleMute={handleToggleMute}
            onCopyInvite={handleCopyInvite}
            onOpenHostMenu={handleOpenHostMenu}
            onOpenRooftop={handleOpenRooftop}
            onVisitUnit={handleVisitUnit}
            onClaimUnit={handleClaimUnit}
            onClaimNextOpen={handleClaimNextOpen}
            onOpenWaitlist={handleOpenWaitlist}
            onGoHome={handleGoHome}
          />
        )}

        {view === 'room' && tower && activeUnit && (
          <RoomInteriorView
            unit={activeUnit}
            previewPalette={roomDraft?.palette ?? null}
            isOwner={isOwnerOfActive}
            atmosphere={atmosphere}
            stormStrike={stormStrike}
            muted={muted}
            unreadCount={unreadCount}
            rentDueCount={isOwnerOfActive ? rentDueCount : 0}
            newKnockCount={isOwnerOfActive ? newKnockCount : 0}
            knockBusy={knockBusy}
            knockWiggle={knockWiggle}
            lofiPlaying={lofiPlaying}
            activeTrackId={playingTrackId}
            slideDir={slideDir}
            canGoUp={canGoUp}
            canGoDown={canGoDown}
            onBack={handleBackToTower}
            onElevator={handleElevator}
            onCycleAtmosphere={handleCycleAtmosphere}
            onToggleMute={handleToggleMute}
            onToggleLofi={handleToggleLofi}
            onOpenEdit={handleOpenEdit}
            onSelectHotspot={handleOpenHotspot}
            onQuickKnock={() => {
              playBlip(540, 0.045);
              runOrAskName({ type: 'knock', unitId: activeUnit.unitId });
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
              playBlip(640, 0.04);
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
            inboxNotes={inboxNotes}
            sentNotes={sentNotes}
            knockBusy={knockBusy}
            lofiPlaying={lofiPlaying}
            lofiVolume={lofiVolume}
            onChangeLofiVolume={handleChangeLofiVolume}
            onToggleLofi={handleToggleLofi}
            onVisitSender={handleVisitSenderFromNote}
            onSelectVibeTrack={async (trackId: VibeTrackId) => {
              await updateUnitVibeTrack(tower.code, activeUnit.unitId, trackId);
              playBlip(640, 0.05);
              if (trackId === 'none') {
                setPlayingTrackId(null);
                stopVibeTrack();
              } else {
                ensureAudioUnlocked();
                if (muted) {
                  setMutedState(false);
                  persistMuted(false);
                  setWeatherAmbience(atmosphere);
                }
                setPlayingTrackId(trackId);
                startVibeTrack(trackId);
              }
              showToast('Saved!');
            }}
            onKnock={() => runOrAskName({ type: 'knock', unitId: activeUnit.unitId })}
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
              playClaim();
              showToast('Rent paid! Receipt stamped.');
            }}
            onMarkRead={async (note) => {
              playBlip(520, 0.04);
              await markPrivateNoteRead(tower.code, note.id, !note.isRead);
            }}
            onDeleteNote={async (noteId) => {
              await deletePrivateNote(tower.code, noteId);
              showToast('Note deleted.');
            }}
            onSaveGames={async (games) => {
              await updateUnitGames(tower.code, activeUnit.unitId, games);
              playBlip(640, 0.05);
              showToast('Saved!');
            }}
            onSaveShelf={async (shelf) => {
              await updateUnitShelf(tower.code, activeUnit.unitId, shelf);
              playBlip(640, 0.05);
              showToast('Saved!');
            }}
            onSaveStatus={async (status) => {
              await updateUnitStatus(tower.code, activeUnit.unitId, status);
              playBlip(640, 0.05);
              showToast('Saved!');
            }}
            onSavePet={async (pet) => {
              await updateUnitPet(tower.code, activeUnit.unitId, pet);
              playBlip(640, 0.05);
              showToast('Saved!');
            }}
            onClose={handleCloseHotspot}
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
      </div>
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
      <TinyWalkUpApp />
    </ErrorBoundary>
  );
}
