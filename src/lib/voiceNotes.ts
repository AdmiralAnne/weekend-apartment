import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getCountFromServer,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  Timestamp,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import type { UnitId } from './types';

export const VOICE_NOTE_MAX_DURATION_SEC = 20;
export const VOICE_NOTE_TTL_MS = 24 * 60 * 60 * 1000;
/** Target low bitrate (24 kbps) keeps a 20s recording around ~60 KB (~80 KB base64). */
export const VOICE_NOTE_AUDIO_BPS = 24_000;
/** Hard ceiling well beneath Firestore's 1 MiB document size limit. */
export const VOICE_NOTE_MAX_AUDIO_CHARS = 650_000;
export const VOICE_NOTE_QUERY_LIMIT = 25;

export const VOICE_NOTE_MIME_CANDIDATES = [
  'audio/webm;codecs=opus',
  'audio/webm',
  'audio/mp4',
] as const;

const IOS_SAFARI_MIME_CANDIDATES = [
  'audio/mp4',
  'audio/webm;codecs=opus',
  'audio/webm',
] as const;

export function isIosOrSafariBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isIosDevice =
    /iPad|iPhone|iPod/i.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (isIosDevice) return true;
  return /AppleWebKit/i.test(ua) && !/Chrome|Chromium|Android/i.test(ua);
}

export function getVoiceMimeCandidates(): readonly string[] {
  return isIosOrSafariBrowser() ? IOS_SAFARI_MIME_CANDIDATES : VOICE_NOTE_MIME_CANDIDATES;
}

export interface VoiceNoteDoc {
  id: string;
  roomId: UnitId;
  senderId: string;
  senderName: string;
  audioData: string;
  mimeType: string;
  durationSec: number;
  createdAt: Timestamp | null;
  expireAt: Timestamp | null;
}

export function pickSupportedVoiceMimeType(): string | null {
  if (typeof window === 'undefined' || typeof MediaRecorder === 'undefined') {
    return null;
  }
  if (typeof MediaRecorder.isTypeSupported !== 'function') {
    return '';
  }
  for (const candidate of getVoiceMimeCandidates()) {
    try {
      if (MediaRecorder.isTypeSupported(candidate)) {
        return candidate;
      }
    } catch {
      // Ignore browser quirks and continue fallback probing
    }
  }
  return '';
}

export function normalizeVoiceMimeType(raw: string): string {
  const compact = String(raw ?? '')
    .trim()
    .toLowerCase()
    .replace(/["']/g, '')
    .replace(/\s*;\s*/g, ';')
    .replace(/\s*=\s*/g, '=')
    .replace(/\s+/g, '');

  if (!compact || compact === 'application/octet-stream' || compact.startsWith('video/')) {
    if (compact.includes('webm') || compact.includes('opus')) {
      return 'audio/webm';
    }
    return 'audio/mp4';
  }

  const match = compact.match(
    /^(audio\/[a-z0-9.+-]+)(?:;([a-z0-9.,=_-]+(?:;[a-z0-9.,=_-]+)*))?$/
  );
  if (match) {
    const base = match[1];
    const params = match[2];
    const candidate = params ? `${base};${params}` : base;
    if (candidate.length >= 6 && candidate.length <= 64) {
      return candidate;
    }
    return base.slice(0, 64);
  }

  if (compact.includes('webm') || compact.includes('opus')) {
    return 'audio/webm';
  }
  if (compact.includes('mp4') || compact.includes('m4a') || compact.includes('aac')) {
    return 'audio/mp4';
  }
  if (compact.startsWith('audio/')) {
    const baseOnly = compact.split(';')[0];
    if (/^audio\/[a-z0-9.+-]+$/.test(baseOnly)) {
      return baseOnly.slice(0, 64);
    }
  }
  return 'audio/mp4';
}

export function normalizeAudioDataUrl(dataUrl: string, fallbackMimeType = 'audio/mp4'): string {
  if (typeof dataUrl !== 'string') return '';
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1 || !/^data:/i.test(dataUrl)) return dataUrl;
  const header = dataUrl.slice(5, commaIdx);
  if (!/;\s*base64$/i.test(header)) return dataUrl;
  const rawMime = header.replace(/;\s*base64$/i, '').trim();
  const normalizedMime = normalizeVoiceMimeType(rawMime || fallbackMimeType);
  const payload = dataUrl.slice(commaIdx + 1).replace(/\s+/g, '');
  return `data:${normalizedMime};base64,${payload}`;
}

export function isValidAudioDataUrl(dataUrl: string): boolean {
  if (typeof dataUrl !== 'string') return false;
  if (dataUrl.length < 32 || dataUrl.length > VOICE_NOTE_MAX_AUDIO_CHARS) return false;
  return /^data:audio\/[a-zA-Z0-9.+-]+(?:;[a-zA-Z0-9.,=_-]+)*;base64,[A-Za-z0-9+/=]+$/.test(
    dataUrl
  );
}

export function blobToBase64DataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not encode audio recording.'));
      }
    };
    reader.onerror = () => reject(new Error('Could not read audio recording.'));
    reader.readAsDataURL(blob);
  });
}

export function formatVoiceDuration(seconds: number): string {
  const safe = Math.max(0, Math.min(VOICE_NOTE_MAX_DURATION_SEC, Math.round(seconds)));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function getVoiceNoteExpireMs(note: Pick<VoiceNoteDoc, 'expireAt' | 'createdAt'>): number {
  if (note.expireAt && typeof note.expireAt.toMillis === 'function') {
    return note.expireAt.toMillis();
  }
  if (note.createdAt && typeof note.createdAt.toMillis === 'function') {
    return note.createdAt.toMillis() + VOICE_NOTE_TTL_MS;
  }
  return 0;
}

export function formatVoiceExpiryLeft(expireMs: number, nowMs = Date.now()): string {
  const remainingMs = expireMs - nowMs;
  if (remainingMs <= 0) return 'Expired';
  const totalMinutes = Math.ceil(remainingMs / 60_000);
  if (totalMinutes < 60) {
    return `${totalMinutes}m left`;
  }
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  return mins === 0 ? `${hours}h left` : `${hours}h ${mins}m left`;
}

export function filterActiveVoiceNotes(
  notes: VoiceNoteDoc[],
  nowMs = Date.now(),
  claimedAt?: Timestamp | null
): VoiceNoteDoc[] {
  const claimedMs =
    claimedAt && typeof claimedAt.toMillis === 'function' ? claimedAt.toMillis() : null;
  return notes.filter((note) => {
    const expireMs = getVoiceNoteExpireMs(note);
    if (expireMs <= nowMs) return false;
    if (claimedMs !== null && note.createdAt && typeof note.createdAt.toMillis === 'function') {
      if (note.createdAt.toMillis() < claimedMs) return false;
    }
    return isValidAudioDataUrl(note.audioData);
  });
}

export async function saveVoiceNote(
  towerId: string,
  roomId: UnitId,
  payload: {
    senderId: string;
    senderName: string;
    audioData: string;
    mimeType: string;
    durationSec: number;
  }
): Promise<string> {
  const cleanName = payload.senderName.trim().replace(/\s+/g, ' ').slice(0, 14);
  if (cleanName.length < 1) {
    throw new Error('Add a short name before sending.');
  }

  const safeDuration = Number.isFinite(payload.durationSec)
    ? Math.max(1, Math.min(VOICE_NOTE_MAX_DURATION_SEC, Math.round(payload.durationSec)))
    : 1;
  const safeMime = normalizeVoiceMimeType(payload.mimeType);
  const safeAudioData = normalizeAudioDataUrl(payload.audioData, safeMime);

  if (!isValidAudioDataUrl(safeAudioData)) {
    if (safeAudioData.length > VOICE_NOTE_MAX_AUDIO_CHARS) {
      throw new Error('Recording is too large. Try a shorter voice note.');
    }
    throw new Error('Invalid audio recording format.');
  }

  const expireAt = Timestamp.fromMillis(Date.now() + VOICE_NOTE_TTL_MS);
  const colPath = `towers/${towerId}/units/${roomId}/voiceNotes`;

  try {
    const ref = await addDoc(collection(db, 'towers', towerId, 'units', roomId, 'voiceNotes'), {
      roomId,
      senderId: payload.senderId,
      senderName: cleanName,
      audioData: safeAudioData,
      mimeType: safeMime,
      durationSec: safeDuration,
      createdAt: serverTimestamp(),
      expireAt,
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, colPath);
  }
}

export async function loadRoomVoiceNotes(
  towerId: string,
  roomId: UnitId,
  claimedAt?: Timestamp | null
): Promise<VoiceNoteDoc[]> {
  const colPath = `towers/${towerId}/units/${roomId}/voiceNotes`;
  try {
    const q = query(
      collection(db, 'towers', towerId, 'units', roomId, 'voiceNotes'),
      orderBy('createdAt', 'desc'),
      limit(VOICE_NOTE_QUERY_LIMIT)
    );
    const snap = await getDocs(q);
    const raw: VoiceNoteDoc[] = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        roomId: (data.roomId as UnitId) ?? roomId,
        senderId: String(data.senderId ?? ''),
        senderName: String(data.senderName ?? 'Neighbor'),
        audioData: String(data.audioData ?? ''),
        mimeType: String(data.mimeType ?? 'audio/webm'),
        durationSec: Number(data.durationSec ?? 0),
        createdAt: data.createdAt instanceof Timestamp ? data.createdAt : null,
        expireAt: data.expireAt instanceof Timestamp ? data.expireAt : null,
      };
    });
    return filterActiveVoiceNotes(raw, Date.now(), claimedAt);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, colPath);
  }
}

export async function countActiveRoomVoiceNotes(
  towerId: string,
  roomId: UnitId
): Promise<number> {
  const colPath = `towers/${towerId}/units/${roomId}/voiceNotes`;
  try {
    const q = query(
      collection(db, 'towers', towerId, 'units', roomId, 'voiceNotes'),
      where('expireAt', '>', Timestamp.fromMillis(Date.now()))
    );
    const snap = await getCountFromServer(q);
    return snap.data().count;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, colPath);
  }
}

export async function deleteVoiceNote(
  towerId: string,
  roomId: UnitId,
  noteId: string
): Promise<void> {
  const path = `towers/${towerId}/units/${roomId}/voiceNotes/${noteId}`;
  try {
    await deleteDoc(doc(db, 'towers', towerId, 'units', roomId, 'voiceNotes', noteId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/* ---------- Client-side played/read tracking (localStorage, auto-pruned by expireAt) ---------- */

export type PlayedVoiceNotesMap = Record<string, number>;

export function getVoiceReadStorageKey(towerId: string, unitId: UnitId): string {
  return `tiny-apartments:voice-read:${towerId}:${unitId}`;
}

export function readPlayedVoiceNotes(
  towerId: string,
  unitId: UnitId,
  nowMs = Date.now()
): PlayedVoiceNotesMap {
  try {
    const raw = window.localStorage.getItem(getVoiceReadStorageKey(towerId, unitId));
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    const clean: PlayedVoiceNotesMap = {};
    let pruned = false;
    for (const [id, expireMs] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof expireMs === 'number' && Number.isFinite(expireMs) && expireMs > nowMs) {
        clean[id] = expireMs;
      } else {
        pruned = true;
      }
    }
    if (pruned) {
      writePlayedVoiceNotes(towerId, unitId, clean);
    }
    return clean;
  } catch {
    return {};
  }
}

function writePlayedVoiceNotes(
  towerId: string,
  unitId: UnitId,
  map: PlayedVoiceNotesMap
): void {
  try {
    window.localStorage.setItem(getVoiceReadStorageKey(towerId, unitId), JSON.stringify(map));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function markVoiceNotePlayed(
  towerId: string,
  unitId: UnitId,
  noteId: string,
  expireAtMs: number
): PlayedVoiceNotesMap {
  const nowMs = Date.now();
  const current = readPlayedVoiceNotes(towerId, unitId, nowMs);
  const safeExpireMs =
    Number.isFinite(expireAtMs) && expireAtMs > nowMs ? expireAtMs : nowMs + VOICE_NOTE_TTL_MS;
  const next: PlayedVoiceNotesMap = { ...current, [noteId]: safeExpireMs };
  writePlayedVoiceNotes(towerId, unitId, next);
  return next;
}

export function removePlayedVoiceNote(
  towerId: string,
  unitId: UnitId,
  noteId: string
): PlayedVoiceNotesMap {
  const current = readPlayedVoiceNotes(towerId, unitId);
  if (!(noteId in current)) return current;
  const next: PlayedVoiceNotesMap = { ...current };
  delete next[noteId];
  writePlayedVoiceNotes(towerId, unitId, next);
  return next;
}

export function prunePlayedVoiceNotes(
  towerId: string,
  unitId: UnitId,
  activeNotes: VoiceNoteDoc[]
): PlayedVoiceNotesMap {
  const nowMs = Date.now();
  const current = readPlayedVoiceNotes(towerId, unitId, nowMs);
  const activeById = new Map<string, number>();
  for (const note of activeNotes) {
    activeById.set(note.id, getVoiceNoteExpireMs(note));
  }
  const next: PlayedVoiceNotesMap = {};
  let changed = false;
  for (const [id, storedExpire] of Object.entries(current)) {
    const activeExpire = activeById.get(id);
    if (activeExpire !== undefined && activeExpire > nowMs) {
      next[id] = activeExpire;
      if (activeExpire !== storedExpire) changed = true;
    } else {
      changed = true;
    }
  }
  if (changed) {
    writePlayedVoiceNotes(towerId, unitId, next);
  }
  return next;
}

export function countUnplayedVoiceNotes(
  notes: VoiceNoteDoc[],
  playedMap: PlayedVoiceNotesMap
): number {
  let count = 0;
  for (const note of notes) {
    if (!(note.id in playedMap)) {
      count += 1;
    }
  }
  return count;
}

