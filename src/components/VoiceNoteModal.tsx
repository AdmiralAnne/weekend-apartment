import { useCallback, useEffect, useRef, useState } from 'react';
import { RefreshCw, Send, Square, Trash2, X } from 'lucide-react';
import {
  blobToBase64DataUrl,
  countUnplayedVoiceNotes,
  deleteVoiceNote,
  filterActiveVoiceNotes,
  formatVoiceDuration,
  formatVoiceExpiryLeft,
  getVoiceNoteExpireMs,
  isValidAudioDataUrl,
  loadRoomVoiceNotes,
  markVoiceNotePlayed,
  normalizeAudioDataUrl,
  normalizeVoiceMimeType,
  pickSupportedVoiceMimeType,
  prunePlayedVoiceNotes,
  readPlayedVoiceNotes,
  removePlayedVoiceNote,
  saveVoiceNote,
  VOICE_NOTE_AUDIO_BPS,
  VOICE_NOTE_MAX_AUDIO_CHARS,
  VOICE_NOTE_MAX_DURATION_SEC,
  type PlayedVoiceNotesMap,
  type VoiceNoteDoc,
} from '../lib/voiceNotes';
import type { Timestamp } from 'firebase/firestore';
import type { UnitId } from '../lib/types';

/** Crisp 16x16 inline pixel microphone icon matching the style of the SLIP NOTE envelope icon. */
export function PixelMicIcon({ className = 'w-4 h-4 shrink-0' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="currentColor"
      className={className}
      aria-hidden="true"
      shapeRendering="crispEdges"
    >
      <rect x="6" y="1" width="4" height="2" />
      <rect x="5" y="2" width="6" height="6" />
      <rect x="6" y="8" width="4" height="1" />
      <rect x="3" y="6" width="2" height="3" />
      <rect x="11" y="6" width="2" height="3" />
      <rect x="4" y="9" width="2" height="2" />
      <rect x="10" y="9" width="2" height="2" />
      <rect x="5" y="10" width="6" height="1" />
      <rect x="7" y="11" width="2" height="3" />
      <rect x="5" y="13" width="6" height="2" />
    </svg>
  );
}

type RecorderPhase = 'idle' | 'requesting' | 'recording' | 'preview' | 'sending' | 'sent';

function formatMicError(err: unknown): string {
  const name = (err as { name?: string } | null)?.name || '';
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    return 'Microphone access was denied. Allow mic permission in your browser settings and try again.';
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return 'No microphone was found on this device.';
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return 'Your microphone is busy in another app. Close it and try again.';
  }
  if (name === 'SecurityError') {
    return 'Voice recording requires a secure HTTPS connection.';
  }
  return 'Could not start recording on this browser. Try Safari, Chrome, or Firefox.';
}

export function VoiceNoteModal({
  towerId,
  roomId,
  roomOwnerName,
  senderUid,
  initialSenderName,
  onSaveSenderName,
  onSent,
  onClose,
}: {
  towerId: string;
  roomId: UnitId;
  roomOwnerName: string;
  senderUid: string | null;
  initialSenderName: string;
  onSaveSenderName: (name: string) => void;
  onSent: () => void;
  onClose: () => void;
}) {
  const [phase, setPhase] = useState<RecorderPhase>('idle');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [recordedDurationSec, setRecordedDurationSec] = useState(0);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewDataUrl, setPreviewDataUrl] = useState<string | null>(null);
  const [previewMimeType, setPreviewMimeType] = useState('audio/webm');
  const [senderNameDraft, setSenderNameDraft] = useState(initialSenderName);
  const [isStopping, setIsStopping] = useState(false);
  const [hasInterruptedError, setHasInterruptedError] = useState(false);
  const [supported] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    return (
      typeof MediaRecorder !== 'undefined' &&
      typeof navigator !== 'undefined' &&
      Boolean(navigator.mediaDevices?.getUserMedia)
    );
  });

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const activeTrackRef = useRef<MediaStreamTrack | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerTimeoutRef = useRef<number | null>(null);
  const recordingStartedAtRef = useRef<number>(0);
  const stopTimeoutRef = useRef<number | null>(null);
  const stopWatchdogRef = useRef<number | null>(null);
  const recordingMimeRef = useRef<string>('');
  const finalizedRef = useRef<boolean>(false);
  const isStartingOrStoppingRef = useRef<boolean>(false);
  const previewUrlRef = useRef<string | null>(null);
  const mountedRef = useRef(true);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const stopTimerLoops = useCallback(() => {
    if (timerTimeoutRef.current !== null) {
      window.clearTimeout(timerTimeoutRef.current);
      timerTimeoutRef.current = null;
    }
    if (stopTimeoutRef.current !== null) {
      window.clearTimeout(stopTimeoutRef.current);
      stopTimeoutRef.current = null;
    }
  }, []);

  const clearStopWatchdog = useCallback(() => {
    if (stopWatchdogRef.current !== null) {
      window.clearTimeout(stopWatchdogRef.current);
      stopWatchdogRef.current = null;
    }
  }, []);

  const clearAllTimers = useCallback(() => {
    stopTimerLoops();
    clearStopWatchdog();
  }, [clearStopWatchdog, stopTimerLoops]);

  const releaseStream = useCallback(() => {
    if (activeTrackRef.current) {
      activeTrackRef.current.onended = null;
      activeTrackRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        try {
          track.onended = null;
          track.stop();
        } catch {
          // Ignore track stop errors
        }
      }
      streamRef.current = null;
    }
  }, []);

  const clearPreview = useCallback(() => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    setPreviewUrl(null);
    setPreviewDataUrl(null);
    setRecordedDurationSec(0);
    setElapsedSec(0);
  }, []);

  const detachRecorderHandlers = useCallback((rec: MediaRecorder) => {
    rec.ondataavailable = null;
    rec.onstop = null;
    rec.onerror = null;
  }, []);

  const hardStopRecorder = useCallback(() => {
    finalizedRef.current = true;
    clearAllTimers();
    const rec = mediaRecorderRef.current;
    mediaRecorderRef.current = null;
    if (rec) {
      detachRecorderHandlers(rec);
      if (rec.state !== 'inactive') {
        try {
          rec.stop();
        } catch {
          // Ignore stop errors during teardown
        }
      }
    }
    chunksRef.current = [];
    releaseStream();
    isStartingOrStoppingRef.current = false;
  }, [clearAllTimers, detachRecorderHandlers, releaseStream]);

  useEffect(() => {
    mountedRef.current = true;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCloseRef.current();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      mountedRef.current = false;
      window.removeEventListener('keydown', onKeyDown);
      hardStopRecorder();
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
        previewUrlRef.current = null;
      }
    };
  }, [hardStopRecorder]);

  const interruptRecording = useCallback(
    (message = 'Recording was interrupted. Please try again.') => {
      if (finalizedRef.current) return;
      finalizedRef.current = true;
      clearAllTimers();
      const rec = mediaRecorderRef.current;
      mediaRecorderRef.current = null;
      if (rec) {
        detachRecorderHandlers(rec);
        if (rec.state !== 'inactive') {
          try {
            rec.stop();
          } catch {
            // Ignore stop errors after interruption
          }
        }
      }
      chunksRef.current = [];
      releaseStream();
      isStartingOrStoppingRef.current = false;
      if (!mountedRef.current) return;
      setIsStopping(false);
      setHasInterruptedError(true);
      setPhase('idle');
      setErrorMsg(message);
    },
    [clearAllTimers, detachRecorderHandlers, releaseStream]
  );

  const finalizeFromChunks = useCallback(
    async (mimeHint: string, recordedMime: string) => {
      if (finalizedRef.current) return;
      finalizedRef.current = true;
      clearAllTimers();
      const rec = mediaRecorderRef.current;
      mediaRecorderRef.current = null;
      if (rec) {
        detachRecorderHandlers(rec);
        if (rec.state !== 'inactive') {
          try {
            rec.stop();
          } catch {
            // Ignore stop errors during watchdog finalization
          }
        }
      }
      releaseStream();
      isStartingOrStoppingRef.current = false;

      const chunks = chunksRef.current;
      chunksRef.current = [];

      if (!mountedRef.current) return;
      setIsStopping(false);

      const elapsedMs =
        recordingStartedAtRef.current > 0 ? Date.now() - recordingStartedAtRef.current : 1000;
      const rawDuration = Math.max(
        1,
        Math.min(VOICE_NOTE_MAX_DURATION_SEC, Math.round(elapsedMs / 1000))
      );
      const detectedMime =
        recordedMime.trim() || mimeHint.trim() || chunks[0]?.type?.trim() || '';
      const chosenMime = normalizeVoiceMimeType(detectedMime);
      const blob = new Blob(chunks, { type: chosenMime });

      if (blob.size < 32) {
        setHasInterruptedError(true);
        setPhase('idle');
        setErrorMsg('No audio was captured. Try recording a little longer.');
        return;
      }

      try {
        const rawDataUrl = await blobToBase64DataUrl(blob);
        const dataUrl = normalizeAudioDataUrl(rawDataUrl, chosenMime);
        if (!mountedRef.current) return;

        if (dataUrl.length < 32) {
          setHasInterruptedError(true);
          setPhase('idle');
          setErrorMsg('No audio was captured. Try recording a little longer.');
          return;
        }

        if (dataUrl.length > VOICE_NOTE_MAX_AUDIO_CHARS) {
          setHasInterruptedError(true);
          setPhase('idle');
          setErrorMsg('That clip was a bit too large. Try recording a shorter voice note.');
          return;
        }

        if (!isValidAudioDataUrl(dataUrl)) {
          setHasInterruptedError(true);
          setPhase('idle');
          setErrorMsg(`Invalid audio recording format. (${detectedMime || 'empty'})`);
          return;
        }

        const objUrl = URL.createObjectURL(blob);
        if (previewUrlRef.current) {
          URL.revokeObjectURL(previewUrlRef.current);
        }
        previewUrlRef.current = objUrl;
        setHasInterruptedError(false);
        setPreviewUrl(objUrl);
        setPreviewDataUrl(dataUrl);
        setPreviewMimeType(chosenMime);
        setRecordedDurationSec(rawDuration);
        setElapsedSec(rawDuration);
        setPhase('preview');
      } catch {
        if (!mountedRef.current) return;
        setHasInterruptedError(true);
        setPhase('idle');
        setErrorMsg('Could not prepare your recording. Please try again.');
      }
    },
    [clearAllTimers, detachRecorderHandlers, releaseStream]
  );

  const stopRecording = useCallback(() => {
    if (finalizedRef.current) return;
    stopTimerLoops();
    const rec = mediaRecorderRef.current;
    if (!rec || rec.state === 'inactive') {
      if (chunksRef.current.length > 0) {
        void finalizeFromChunks(recordingMimeRef.current, rec?.mimeType || '');
      } else {
        interruptRecording('Recording was interrupted. Please try again.');
      }
      return;
    }

    isStartingOrStoppingRef.current = true;
    setIsStopping(true);
    clearStopWatchdog();
    stopWatchdogRef.current = window.setTimeout(() => {
      stopWatchdogRef.current = null;
      if (finalizedRef.current) return;
      if (chunksRef.current.length > 0) {
        void finalizeFromChunks(recordingMimeRef.current, rec.mimeType || '');
      } else {
        interruptRecording('Recording was interrupted. Please try again.');
      }
    }, 1500);

    try {
      if (typeof rec.requestData === 'function' && rec.state === 'recording') {
        rec.requestData();
      }
    } catch {
      // Ignore requestData quirks before stop
    }

    try {
      rec.stop();
    } catch {
      if (chunksRef.current.length > 0) {
        void finalizeFromChunks(recordingMimeRef.current, rec.mimeType || '');
      } else {
        interruptRecording('Recording was interrupted. Please try again.');
      }
    }
  }, [clearStopWatchdog, finalizeFromChunks, interruptRecording, stopTimerLoops]);

  const handleStartRecording = async () => {
    if (
      isStartingOrStoppingRef.current ||
      phase === 'requesting' ||
      phase === 'recording' ||
      phase === 'sending'
    ) {
      return;
    }
    const existingRecorder = mediaRecorderRef.current;
    if (existingRecorder && existingRecorder.state !== 'inactive') {
      return;
    }

    clearAllTimers();
    releaseStream();
    setErrorMsg(null);
    setHasInterruptedError(false);
    setIsStopping(false);
    clearPreview();

    if (!supported) {
      setErrorMsg('Voice recording is not supported in this browser.');
      return;
    }

    isStartingOrStoppingRef.current = true;
    finalizedRef.current = false;
    setPhase('requesting');

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
    } catch (err) {
      isStartingOrStoppingRef.current = false;
      if (!mountedRef.current) return;
      setHasInterruptedError(true);
      setPhase('idle');
      setErrorMsg(formatMicError(err));
      return;
    }

    if (!mountedRef.current) {
      isStartingOrStoppingRef.current = false;
      for (const track of stream.getTracks()) {
        track.onended = null;
        track.stop();
      }
      return;
    }

    streamRef.current = stream;
    chunksRef.current = [];

    const audioTrack = stream.getAudioTracks()[0] ?? null;
    activeTrackRef.current = audioTrack;
    if (audioTrack) {
      audioTrack.onended = () => {
        if (finalizedRef.current || !mountedRef.current) return;
        interruptRecording('Recording was interrupted. Please try again.');
      };
    }

    const preferredMime = pickSupportedVoiceMimeType();
    recordingMimeRef.current = preferredMime || '';
    let recorder: MediaRecorder | null = null;
    let lastInitErr: unknown = null;
    const initAttempts: Array<MediaRecorderOptions | undefined> = [];
    if (preferredMime) {
      initAttempts.push({ mimeType: preferredMime, audioBitsPerSecond: VOICE_NOTE_AUDIO_BPS });
      initAttempts.push({ mimeType: preferredMime });
    }
    initAttempts.push({ audioBitsPerSecond: VOICE_NOTE_AUDIO_BPS });
    initAttempts.push(undefined);

    for (const opts of initAttempts) {
      try {
        recorder = opts ? new MediaRecorder(stream, opts) : new MediaRecorder(stream);
        break;
      } catch (err) {
        lastInitErr = err;
      }
    }

    if (!recorder) {
      releaseStream();
      isStartingOrStoppingRef.current = false;
      setHasInterruptedError(true);
      setPhase('idle');
      setErrorMsg(formatMicError(lastInitErr));
      return;
    }

    mediaRecorderRef.current = recorder;

    recorder.ondataavailable = (ev: BlobEvent) => {
      if (ev.data && ev.data.size > 0) {
        chunksRef.current.push(ev.data);
      }
    };

    recorder.onerror = () => {
      if (!mountedRef.current) return;
      interruptRecording('Recording was interrupted. Please try again.');
    };

    recorder.onstop = () => {
      void finalizeFromChunks(preferredMime || '', recorder?.mimeType || '');
    };

    try {
      recorder.start(250);
    } catch {
      try {
        recorder.start();
      } catch (err) {
        detachRecorderHandlers(recorder);
        releaseStream();
        mediaRecorderRef.current = null;
        isStartingOrStoppingRef.current = false;
        setHasInterruptedError(true);
        setPhase('idle');
        setErrorMsg(formatMicError(err));
        return;
      }
    }

    isStartingOrStoppingRef.current = false;
    recordingStartedAtRef.current = Date.now();
    setElapsedSec(0);
    setPhase('recording');

    const tick = () => {
      if (!mountedRef.current || finalizedRef.current) return;
      const secs = (Date.now() - recordingStartedAtRef.current) / 1000;
      setElapsedSec(Math.min(VOICE_NOTE_MAX_DURATION_SEC, secs));
      if (secs >= VOICE_NOTE_MAX_DURATION_SEC) {
        stopRecording();
        return;
      }
      timerTimeoutRef.current = window.setTimeout(tick, 100);
    };
    timerTimeoutRef.current = window.setTimeout(tick, 100);

    stopTimeoutRef.current = window.setTimeout(() => {
      stopRecording();
    }, VOICE_NOTE_MAX_DURATION_SEC * 1000 + 250);
  };

  const handleSend = async () => {
    setErrorMsg(null);
    if (!senderUid) {
      setErrorMsg('Please wait a moment while you sign in, then try sending again.');
      return;
    }
    const cleanName = senderNameDraft.trim().replace(/\s+/g, ' ').slice(0, 14);
    if (cleanName.length < 2) {
      setErrorMsg('Enter a short display name (2–14 characters) before sending.');
      return;
    }
    if (!previewDataUrl) {
      setErrorMsg('Record a voice note first.');
      return;
    }

    setPhase('sending');
    try {
      if (cleanName !== initialSenderName.trim()) {
        onSaveSenderName(cleanName);
      }
      await saveVoiceNote(towerId, roomId, {
        senderId: senderUid,
        senderName: cleanName,
        audioData: previewDataUrl,
        mimeType: previewMimeType,
        durationSec: recordedDurationSec || 1,
      });
      if (!mountedRef.current) return;
      setPhase('sent');
      onSent();
    } catch (err) {
      if (!mountedRef.current) return;
      setPhase('preview');
      const msg = err instanceof Error ? err.message : 'Could not send voice note.';
      setErrorMsg(
        msg.includes('permission-denied') || msg.includes('PERMISSION_DENIED')
          ? 'Could not deliver voice note yet. Please try again shortly.'
          : msg
      );
    }
  };

  const progressPct = Math.min(100, (elapsedSec / VOICE_NOTE_MAX_DURATION_SEC) * 100);
  const secondsLeft = Math.max(0, Math.ceil(VOICE_NOTE_MAX_DURATION_SEC - elapsedSec));
  const needsName = initialSenderName.trim().length < 2;
  const approxKb = previewDataUrl ? Math.max(1, Math.round((previewDataUrl.length * 0.75) / 1024)) : 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C1917]/70 p-3"
      role="dialog"
      aria-modal="true"
      aria-labelledby="voice-note-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[348px] bg-[#FFFDF7] border-2 border-[#1C1917] shadow-[4px_4px_0px_#1C1917] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-[#E8A849] border-b-2 border-[#1C1917] px-3.5 py-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <PixelMicIcon className="w-4 h-4 text-[#1C1917] shrink-0" />
            <h2
              id="voice-note-modal-title"
              className="font-pixel text-[10.5px] text-[#1C1917] truncate"
            >
              VOICE NOTE · {roomId}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close voice note modal"
            className="zine-btn-sm bg-[#F6F1E3] text-[#1C1917] min-w-[34px] min-h-[34px] flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 flex flex-col gap-3 bg-[#F6F1E3]">
          <p className="text-[12px] text-[#3E3934] leading-snug">
            Leave a quick voice note for <span className="font-bold text-[#1C1917]">{roomOwnerName || roomId}</span>.
            Up to {VOICE_NOTE_MAX_DURATION_SEC}s — automatically vanishes after 24 hours.
          </p>

          {!supported && (
            <div className="bg-[#FCEAEA] border-2 border-[#A32F2B] p-3 text-[12px] text-[#7A1F1C]">
              Voice recording isn&apos;t supported in this browser. Try opening Tiny Apartments in Chrome, Safari, or Firefox.
            </div>
          )}

          {/* Idle / Requesting */}
          {(phase === 'idle' || phase === 'requesting') && supported && (
            <div className="bg-[#FFFDF7] zine-card-sm p-4 flex flex-col items-center gap-3 text-center">
              <div className="w-12 h-12 bg-[#FAF0CA] border-2 border-[#1C1917] flex items-center justify-center">
                <PixelMicIcon className="w-6 h-6 text-[#1C1917]" />
              </div>
              <p className="font-pixel text-[9px] text-[#5C554F]">
                {phase === 'requesting' ? 'WAITING FOR MIC...' : `MAX ${VOICE_NOTE_MAX_DURATION_SEC} SECONDS`}
              </p>
              <button
                type="button"
                disabled={phase === 'requesting'}
                onClick={handleStartRecording}
                className="zine-btn w-full min-h-[48px] bg-[#D9534F] text-[#FFFDF7] font-pixel text-[10px] inline-flex items-center justify-center gap-2"
              >
                <span className="w-2.5 h-2.5 bg-[#FFFDF7] border border-[#1C1917]" aria-hidden="true" />
                <span>
                  {phase === 'requesting'
                    ? 'OPENING MIC...'
                    : hasInterruptedError
                    ? 'TRY AGAIN'
                    : 'START RECORDING'}
                </span>
              </button>
            </div>
          )}

          {/* Recording */}
          {phase === 'recording' && (
            <div className="bg-[#1C1917] text-[#F6F1E3] border-2 border-[#1C1917] p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <span className="font-pixel text-[9.5px] text-[#FF8A80] inline-flex items-center gap-2">
                  <span className="w-2.5 h-2.5 bg-[#D9534F] border border-[#FFFDF7] animate-pulse" aria-hidden="true" />
                  REC
                </span>
                <span className="font-pixel text-[11px] text-[#FFE194] tabular-nums">
                  {formatVoiceDuration(elapsedSec)} / {formatVoiceDuration(VOICE_NOTE_MAX_DURATION_SEC)}
                </span>
              </div>

              {/* Progress bar */}
              <div
                className="w-full h-3 bg-[#3E352E] border-2 border-[#F6F1E3] overflow-hidden"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={VOICE_NOTE_MAX_DURATION_SEC}
                aria-valuenow={Math.round(elapsedSec)}
                aria-label="Recording progress"
              >
                <div
                  className="h-full bg-[#E8A849]"
                  style={{ width: `${progressPct}%` }}
                />
              </div>

              <div className="flex items-center justify-between text-[11.5px] text-[#D8CFC0]">
                <span>Speak clearly into your mic</span>
                <span className="tabular-nums">{secondsLeft}s left</span>
              </div>

              <button
                type="button"
                disabled={isStopping}
                onClick={stopRecording}
                className="zine-btn w-full min-h-[48px] bg-[#E8A849] text-[#1C1917] font-pixel text-[10px] inline-flex items-center justify-center gap-2 disabled:opacity-75"
              >
                <Square className="w-3.5 h-3.5 fill-current shrink-0" />
                <span>{isStopping ? 'FINISHING...' : 'STOP'}</span>
              </button>
            </div>
          )}

          {/* Preview / Sending */}
          {(phase === 'preview' || phase === 'sending') && previewUrl && (
            <div className="bg-[#FFFDF7] zine-card-sm p-3.5 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <span className="font-pixel text-[9px] text-[#1C1917]">PREVIEW</span>
                <span className="font-pixel text-[8px] text-[#5C554F] tabular-nums">
                  {formatVoiceDuration(recordedDurationSec)} · ~{approxKb} KB
                </span>
              </div>

              <audio
                controls
                preload="metadata"
                src={previewUrl}
                className="w-full h-10"
              />

              {needsName && (
                <div className="flex flex-col gap-1">
                  <label
                    htmlFor="voice-note-sender-name"
                    className="font-pixel text-[8px] text-[#5C554F]"
                  >
                    YOUR NAME
                  </label>
                  <input
                    id="voice-note-sender-name"
                    type="text"
                    maxLength={14}
                    value={senderNameDraft}
                    onChange={(e) => {
                      setSenderNameDraft(e.target.value);
                      setErrorMsg(null);
                    }}
                    placeholder="2–14 characters"
                    className="zine-input w-full px-2.5 py-2 text-[14px]"
                  />
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={phase === 'sending'}
                  onClick={handleStartRecording}
                  className="zine-btn min-h-[46px] bg-[#EFE7D4] text-[#1C1917] font-pixel text-[9px] px-2"
                >
                  RE-RECORD
                </button>
                <button
                  type="button"
                  disabled={phase === 'sending'}
                  onClick={handleSend}
                  className="zine-btn min-h-[46px] bg-[#2D5D9B] text-[#FFFDF7] font-pixel text-[9px] px-2 inline-flex items-center justify-center gap-1.5"
                >
                  <Send className="w-3.5 h-3.5 shrink-0" />
                  <span>{phase === 'sending' ? 'SENDING...' : 'SEND'}</span>
                </button>
              </div>
            </div>
          )}

          {/* Sent confirmation */}
          {phase === 'sent' && (
            <div className="bg-[#EDF4E7] border-2 border-[#1C1917] p-4 flex flex-col items-center gap-3 text-center">
              <p className="font-pixel text-[10px] text-[#2D5940]">VOICE NOTE SENT</p>
              <p className="text-[12px] text-[#3E3934]">
                Delivered to {roomId}&apos;s mail slot. It will vanish automatically in 24 hours.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="zine-btn w-full min-h-[44px] bg-[#FFE194] text-[#1C1917] font-pixel text-[10px]"
              >
                DONE
              </button>
            </div>
          )}

          {errorMsg && (
            <p
              className="text-[12px] text-[#A32F2B] font-bold bg-[#FCEAEA] border border-[#A32F2B] px-2.5 py-2 leading-snug"
              role="alert"
            >
              {errorMsg}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

/** Owner-only on-demand inbox panel showing active (non-expired) 24-hour voice notes. */
export function VoiceNoteInboxPanel({
  towerId,
  roomId,
  claimedAt,
  onCountsChange,
}: {
  towerId: string;
  roomId: UnitId;
  claimedAt?: Timestamp | null;
  onCountsChange?: (counts: { total: number; unplayed: number }) => void;
}) {
  const [notes, setNotes] = useState<VoiceNoteDoc[]>([]);
  const [playedMap, setPlayedMap] = useState<PlayedVoiceNotesMap>(() =>
    readPlayedVoiceNotes(towerId, roomId)
  );
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const onCountsChangeRef = useRef(onCountsChange);
  onCountsChangeRef.current = onCountsChange;

  const fetchNotes = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const loaded = await loadRoomVoiceNotes(towerId, roomId, claimedAt);
      const active = filterActiveVoiceNotes(loaded, Date.now(), claimedAt);
      const prunedPlayed = prunePlayedVoiceNotes(towerId, roomId, active);
      setNotes(active);
      setPlayedMap(prunedPlayed);
      onCountsChangeRef.current?.({
        total: active.length,
        unplayed: countUnplayedVoiceNotes(active, prunedPlayed),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      setErrorMsg(
        msg.includes('permission-denied') || msg.includes('PERMISSION_DENIED')
          ? 'Voice notes are not available yet. Please check back in a moment.'
          : 'Could not load voice notes right now.'
      );
    } finally {
      setLoading(false);
    }
  }, [claimedAt, roomId, towerId]);

  useEffect(() => {
    fetchNotes();
  }, [fetchNotes]);

  const handleMarkPlayed = useCallback(
    (note: VoiceNoteDoc) => {
      if (note.id in playedMap) return;
      const expireMs = getVoiceNoteExpireMs(note);
      const nextPlayed = markVoiceNotePlayed(towerId, roomId, note.id, expireMs);
      setPlayedMap(nextPlayed);
      const active = filterActiveVoiceNotes(notes, Date.now(), claimedAt);
      onCountsChangeRef.current?.({
        total: active.length,
        unplayed: countUnplayedVoiceNotes(active, nextPlayed),
      });
    },
    [claimedAt, notes, playedMap, roomId, towerId]
  );

  const handleDelete = async (noteId: string) => {
    setDeletingId(noteId);
    try {
      await deleteVoiceNote(towerId, roomId, noteId);
      const nextPlayed = removePlayedVoiceNote(towerId, roomId, noteId);
      setPlayedMap(nextPlayed);
      setNotes((prev) => {
        const next = filterActiveVoiceNotes(
          prev.filter((n) => n.id !== noteId),
          Date.now(),
          claimedAt
        );
        onCountsChange?.({
          total: next.length,
          unplayed: countUnplayedVoiceNotes(next, nextPlayed),
        });
        return next;
      });
    } catch {
      setErrorMsg('Could not delete that voice note.');
    } finally {
      setDeletingId(null);
    }
  };

  const nowMs = Date.now();
  const visibleNotes = filterActiveVoiceNotes(notes, nowMs, claimedAt);

  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[12px] text-[#5C554F]">
          Voice notes expire automatically after 24 hours.
        </p>
        <button
          type="button"
          disabled={loading}
          onClick={fetchNotes}
          className="zine-btn-sm bg-[#EFE7D4] text-[#1C1917] font-pixel text-[7.5px] min-h-[32px] px-2 inline-flex items-center gap-1 shrink-0"
        >
          <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
          <span>{loading ? 'LOADING' : 'REFRESH'}</span>
        </button>
      </div>

      {errorMsg && (
        <p className="text-[12px] text-[#A32F2B] font-bold bg-[#FCEAEA] border border-[#A32F2B] px-2.5 py-2" role="alert">
          {errorMsg}
        </p>
      )}

      {loading && visibleNotes.length === 0 ? (
        <div className="bg-[#EFE7D4] border-2 border-[#1C1917] p-5 text-center font-pixel text-[9px] text-[#5C554F]">
          LOADING VOICE NOTES...
        </div>
      ) : visibleNotes.length === 0 ? (
        <div className="bg-[#EFE7D4] border-2 border-[#1C1917] p-5 text-center text-[12px] text-[#4E4944] leading-snug">
          No active voice notes right now. Voice notes vanish after 24 hours.
        </div>
      ) : (
        <div className="flex flex-col gap-2.5">
          {visibleNotes.map((note) => {
            const expireMs = getVoiceNoteExpireMs(note);
            const isUnplayed = !(note.id in playedMap);
            return (
              <div key={note.id} className="bg-[#FFFDF7] zine-card-sm p-3 flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    {isUnplayed && (
                      <span
                        className="w-2 h-2 bg-[#D9534F] border border-[#1C1917] shrink-0"
                        title="Unplayed voice note"
                        aria-label="Unplayed voice note"
                      />
                    )}
                    <PixelMicIcon className="w-3.5 h-3.5 text-[#1C1917] shrink-0" />
                    <span className="font-pixel text-[9px] text-[#1C1917] truncate">
                      {note.senderName}
                    </span>
                    <span className="font-pixel text-[7.5px] bg-[#FAF0CA] text-[#1C1917] border border-[#1C1917] px-1.5 py-0.5 shrink-0 tabular-nums">
                      {formatVoiceDuration(note.durationSec)}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-[11px] text-[#6B625A] whitespace-nowrap tabular-nums">
                      {formatVoiceExpiryLeft(expireMs, nowMs)}
                    </span>
                    <button
                      type="button"
                      disabled={deletingId === note.id}
                      onClick={() => handleDelete(note.id)}
                      aria-label={`Delete voice note from ${note.senderName}`}
                      className="min-w-[30px] min-h-[30px] flex items-center justify-center border border-[#1C1917]/50 bg-[#F6F1E3] hover:bg-[#FCEAEA] text-[#5C554F] hover:text-[#A32F2B] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <audio
                  controls
                  preload="none"
                  src={note.audioData}
                  onPlay={() => handleMarkPlayed(note)}
                  className="w-full h-9"
                />
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
