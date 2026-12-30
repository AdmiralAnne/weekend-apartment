import { useState } from 'react';
import { ArrowLeft, Copy, Trash2 } from 'lucide-react';
import { type TimeOfDay, type WeatherKind } from '../lib/atmosphere';
import { formatQotdNoteBody, getQuestionOfTheDay, parseQotdNoteBody, type ParsedQotdNote } from '../lib/dailyPrompts';
import { ROOFTOP_NOTE_COLORS } from '../lib/palettes';
import { resolveUnitNowWatching } from '../lib/todos';
import {
  formatRelativeTime,
  type AtmosphereMode,
  type ReactionKey,
  type RooftopNote,
  type StormStrike,
  type Tower,
  type Unit,
} from '../lib/types';
import { PixelReactionIcon, SkyBackdrop } from './PixelArt';
import { StringLightsStrip } from './SpriteSlot';

type RooftopPostMode = 'qotd' | 'custom';

interface RooftopViewProps {
  tower: Tower;
  units: Unit[];
  notes: RooftopNote[];
  currentUid: string | null;
  myUnitId: string | null;
  isHost: boolean;
  atmosphere: AtmosphereMode;
  timeOfDay: TimeOfDay;
  weather: WeatherKind;
  stormStrike?: StormStrike | null;
  onBack: () => void;
  onCopyInvite: () => void;
  onPostNote: (color: string, body: string) => Promise<boolean>;
  onToggleReaction: (note: RooftopNote, reaction: ReactionKey) => Promise<void>;
  onDeleteNote: (noteId: string) => Promise<void>;
  onVisitUnit: (unit: Unit) => void;
  onClaimUnit: (unitId: Unit['unitId']) => void;
}

export function RooftopView({
  tower,
  units,
  notes,
  currentUid,
  myUnitId,
  isHost,
  atmosphere,
  timeOfDay,
  weather,
  stormStrike = null,
  onBack,
  onCopyInvite,
  onPostNote,
  onToggleReaction,
  onDeleteNote,
  onVisitUnit,
}: RooftopViewProps) {
  const [rooftopTab, setRooftopTab] = useState<'board' | 'residents'>('board');
  const [postMode, setPostMode] = useState<RooftopPostMode>('qotd');
  const [body, setBody] = useState('');
  const [color, setColor] = useState(ROOFTOP_NOTE_COLORS[0].hex);
  const [posting, setPosting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isDarkSky = timeOfDay === 'night' || weather === 'storm';
  const qotd = getQuestionOfTheDay();
  const maxBodyLength = postMode === 'qotd' ? 140 - qotd.prefix.length : 140;
  const occupiedUnits = [...units]
    .filter((u) => u.occupied)
    .sort((a, b) => a.unitId.localeCompare(b.unitId));

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const trimmed = body.trim();
    if (!trimmed) {
      setError(postMode === 'qotd' ? 'Write a short answer first.' : 'Write a short message first.');
      return;
    }
    const finalBody = postMode === 'qotd' ? formatQotdNoteBody(qotd, trimmed) : trimmed;
    setPosting(true);
    try {
      const posted = await onPostNote(color, finalBody);
      if (posted) {
        setBody('');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not post note.');
    } finally {
      setPosting(false);
    }
  }

  return (
    <div className="relative w-full flex-1 min-h-0 flex flex-col overflow-hidden">
      <SkyBackdrop
        mode={atmosphere}
        timeOfDay={timeOfDay}
        weather={weather}
        stormStrike={stormStrike}
        hideFallbackSkyline
      />

      {/* Top Bar */}
      <header
        className="relative z-20 px-3 pb-2 flex items-center justify-between gap-2 bg-[#F6F1E3]/95 border-b-2 border-[#1C1917] shrink-0"
        style={{ paddingTop: 'calc(env(safe-area-inset-top) + 0.5rem)' }}
      >
        <button
          type="button"
          onClick={onBack}
          className="zine-btn-sm bg-[#EFE7D4] text-[#1C1917] font-pixel text-[10px] px-2.5 min-h-[42px] flex items-center gap-1 shrink-0"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>TOWER</span>
        </button>

        <div className="min-w-0 text-center flex-1">
          <h1 className="font-pixel text-[11px] truncate">ROOFTOP</h1>
          <p className="text-[12px] text-[#5C554F] truncate">{tower.name}</p>
        </div>

        <button
          type="button"
          onClick={onCopyInvite}
          className="zine-btn-sm bg-[#FFE194] text-[#1C1917] font-pixel text-[9px] px-2.5 min-h-[42px] flex items-center gap-1 shrink-0 whitespace-nowrap"
        >
          <Copy className="w-3.5 h-3.5" />
          <span>INVITE</span>
        </button>
      </header>

      {/* Scrollable rooftop board */}
      <main className="relative z-10 flex-1 min-h-0 overflow-y-auto overflow-x-clip zine-scroll px-[3px] sm:px-[5px] pt-2 pb-4">
        <div className="w-full max-w-[380px] mx-auto flex flex-col">
          {/* Compact Rooftop tab switcher (BOARD | RESIDENTS) */}
          <div
            className="grid grid-cols-2 border-2 border-[#1C1917] bg-[#EFE7D4]/95 mb-1.5 shrink-0"
            role="tablist"
            aria-label="Rooftop view"
          >
            <button
              type="button"
              role="tab"
              aria-selected={rooftopTab === 'board'}
              onClick={() => setRooftopTab('board')}
              className={`font-pixel text-[8.5px] min-h-[36px] border-r-2 border-[#1C1917] whitespace-nowrap cursor-pointer transition-colors ${
                rooftopTab === 'board'
                  ? 'bg-[#FFE194] text-[#1C1917]'
                  : 'bg-transparent text-[#5C554F] hover:bg-[#F6F1E3]'
              }`}
            >
              BOARD
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={rooftopTab === 'residents'}
              onClick={() => setRooftopTab('residents')}
              className={`font-pixel text-[8.5px] min-h-[36px] whitespace-nowrap cursor-pointer tabular-nums transition-colors ${
                rooftopTab === 'residents'
                  ? 'bg-[#FFE194] text-[#1C1917]'
                  : 'bg-transparent text-[#5C554F] hover:bg-[#F6F1E3]'
              }`}
            >
              RESIDENTS ({occupiedUnits.length})
            </button>
          </div>

          {rooftopTab === 'residents' ? (
            <section
              className="bg-[#F6F1E3]/95 zine-card p-3 flex flex-col gap-2.5 mt-1"
              aria-label="Residents directory"
            >
              <div className="flex items-center justify-between gap-2 border-b border-[#1C1917]/20 pb-1.5">
                <h2 className="font-pixel text-[9px] text-[#1C1917]">CURRENTLY INTO</h2>
                <span className="text-[12px] text-[#5C554F] tabular-nums">
                  {occupiedUnits.length} / 8
                </span>
              </div>

              {occupiedUnits.length === 0 ? (
                <p className="text-[12px] italic text-[#5C554F] text-center py-4">
                  No neighbors have moved in yet.
                </p>
              ) : (
                <div className="flex flex-col gap-2">
                  {occupiedUnits.map((u) => {
                    const watching = resolveUnitNowWatching(u).trim();
                    const isMe = u.unitId === myUnitId;
                    return (
                      <div
                        key={u.unitId}
                        className={`w-full border-2 border-[#1C1917] px-2.5 py-2 flex flex-col gap-1.5 min-h-[52px] ${
                          isMe ? 'bg-[#FFE194]/90' : 'bg-[#FFFDF7]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 min-w-0">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="font-pixel text-[8.5px] bg-[#EFE7D4] border border-[#1C1917] px-1.5 py-[2px] shrink-0 text-[#1C1917]">
                              {u.unitId}
                            </span>
                            <span className="font-bold text-[12px] text-[#1C1917] truncate">
                              {u.ownerName}
                            </span>
                            {isMe && (
                              <span className="font-pixel text-[7px] bg-[#1C1917] text-[#FFE194] px-1 py-[2px] shrink-0">
                                YOU
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => onVisitUnit(u)}
                            aria-label={
                              isMe
                                ? `Enter your room ${u.unitId}`
                                : `Visit ${u.ownerName}'s room ${u.unitId}`
                            }
                            className={`zine-btn-sm font-pixel text-[8px] px-2.5 min-h-[34px] whitespace-nowrap shrink-0 inline-flex items-center cursor-pointer ${
                              isMe
                                ? 'bg-[#FFFDF7] text-[#1C1917]'
                                : 'bg-[#FFE194] text-[#1C1917]'
                            }`}
                          >
                            {isMe ? 'MY ROOM →' : `VISIT ${u.unitId} →`}
                          </button>
                        </div>
                        <p
                          className={`text-[12px] leading-snug break-words w-full ${
                            watching ? 'text-[#2F2924]' : 'italic text-[#6B625A]'
                          }`}
                        >
                          {watching || 'currently not amused by anything'}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}

              <p className="text-[12px] text-[#6B625A] text-center pt-1 border-t border-[#1C1917]/15 tabular-nums">
                {occupiedUnits.length} of 8 rooms occupied
              </p>
            </section>
          ) : (
            <>
          {/* String lights flush on top of the rooftop composer card */}
          <div
            className={`relative z-10 w-full h-7 overflow-hidden flex items-end justify-around px-4 -mb-[2px] pointer-events-none ${
              weather === 'rain' || weather === 'storm' ? 'light-sway-rain' : 'light-sway'
            }`}
          >
            <StringLightsStrip
              className="items-end justify-center"
              fallback={
                <>
                  <div className="absolute inset-x-0 top-2 h-[2px] bg-[#1C1917]" />
                  {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
                    <span
                      key={i}
                      className="relative z-10 w-3 h-3 border border-[#1C1917] mb-1"
                      style={{
                        backgroundColor: i % 2 === 0 ? '#FFE194' : '#F7DFCF',
                        boxShadow: isDarkSky ? '0 0 10px 3px rgba(255,225,148,0.8)' : 'none',
                      }}
                    />
                  ))}
                </>
              }
            />
          </div>

          <div className="flex flex-col gap-3.5">
            {/* Post Sticky Note Card */}
            <form onSubmit={handleSubmit} className="relative z-0 w-full bg-[#F6F1E3]/95 zine-card p-3 flex flex-col gap-2.5">
              {/* Compact 2-option segmented toggle */}
              <div className="flex items-center justify-between gap-2">
                <div
                  className="inline-flex border-2 border-[#1C1917] bg-[#EFE7D4] shrink-0"
                  role="tablist"
                  aria-label="Rooftop post mode"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={postMode === 'qotd'}
                    onClick={() => {
                      setPostMode('qotd');
                      setBody((prev) => prev.slice(0, 140 - qotd.prefix.length));
                      setError(null);
                    }}
                    className={`font-pixel text-[8px] px-2.5 min-h-[30px] border-r-2 border-[#1C1917] whitespace-nowrap cursor-pointer ${
                      postMode === 'qotd'
                        ? 'bg-[#FFE194] text-[#1C1917]'
                        : 'bg-transparent text-[#5C554F] hover:bg-[#F6F1E3]'
                    }`}
                  >
                    QOTD
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={postMode === 'custom'}
                    onClick={() => {
                      setPostMode('custom');
                      setError(null);
                    }}
                    className={`font-pixel text-[8px] px-2.5 min-h-[30px] whitespace-nowrap cursor-pointer ${
                      postMode === 'custom'
                        ? 'bg-[#FFE194] text-[#1C1917]'
                        : 'bg-transparent text-[#5C554F] hover:bg-[#F6F1E3]'
                    }`}
                  >
                    CUSTOM
                  </button>
                </div>
                <span className="text-[12px] text-[#5C554F] tabular-nums">
                  {body.length}/{maxBodyLength}
                </span>
              </div>

              {postMode === 'qotd' && (
                <div className="border-2 border-[#1C1917] bg-[#FFFDF7] px-2.5 py-2 flex flex-col gap-1">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="font-pixel text-[7px] text-[#7A5922] tracking-wide">
                      {qotd.tag}
                    </span>
                    <span className="font-mono text-[9px] text-[#6B625A] tracking-wide tabular-nums whitespace-nowrap">
                      DAY {qotd.dayInCycle}/3 · NEXT IN {qotd.daysLeft}D
                    </span>
                  </div>
                  <p className="text-[12px] font-bold leading-snug text-[#1C1917]">
                    {qotd.prompt}
                  </p>
                </div>
              )}

              <textarea
                rows={2}
                maxLength={maxBodyLength}
                value={body}
                onChange={(e) => {
                  setBody(e.target.value);
                  setError(null);
                }}
                placeholder={
                  postMode === 'qotd'
                    ? 'Drop your answer for the rooftop...'
                    : 'Write a note for the rooftop board...'
                }
                className="zine-input w-full p-2.5 text-[16px] sm:text-[15px] resize-none"
                style={{ backgroundColor: color }}
              />

              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  {ROOFTOP_NOTE_COLORS.map((c) => (
                    <button
                      key={c.hex}
                      type="button"
                      aria-label={`Note color ${c.name}`}
                      onClick={() => {
                        setColor(c.hex);
                      }}
                      className={`w-7 h-7 border-2 border-[#1C1917] ${
                        color === c.hex ? 'ring-2 ring-[#1C1917] scale-105' : ''
                      }`}
                      style={{ backgroundColor: c.hex }}
                    />
                  ))}
                </div>

                <button
                  type="submit"
                  disabled={posting}
                  className="zine-btn-sm bg-[#E8A849] text-[#1C1917] font-pixel text-[10px] px-3.5 min-h-[42px] whitespace-nowrap"
                >
                  {posting ? 'PINNING...' : postMode === 'qotd' ? 'POST ANSWER' : 'PIN NOTE'}
                </button>
              </div>
              {error && <p className="text-[12px] font-bold text-[#A32F2B]">{error}</p>}
            </form>

        {/* Sticky Note Wall (QOTD answers grouped under Question Header Cards; CUSTOM standalone) */}
        {notes.length === 0 ? (
          <div className="bg-[#F6F1E3]/90 zine-card-sm p-5 text-center">
            <p className="font-pixel text-[11px] mb-1">QUIET ROOFTOP</p>
            <p className="text-[12px] text-[#4E4944]">Be the first neighbor to pin a note to the board.</p>
          </div>
        ) : (() => {
          type QotdGroupItem = {
            kind: 'qotd';
            key: string;
            tag: string;
            questionText: string | null;
            newestMs: number;
            answers: Array<{ note: RooftopNote; parsed: ParsedQotdNote; ts: number }>;
          };
          type CustomNoteItem = {
            kind: 'custom';
            key: string;
            note: RooftopNote;
            parsed: ParsedQotdNote;
            newestMs: number;
          };
          const qotdGroups = new Map<string, QotdGroupItem>();
          const feedItems: Array<QotdGroupItem | CustomNoteItem> = [];
          const reactions: ReactionKey[] = ['heart', 'sparkle', 'laugh'];

          for (const note of notes) {
            const ts = note.createdAt?.toMillis() ?? Date.now();
            const parsed = parseQotdNoteBody(note.body, note.createdAt?.toMillis() ?? null);
            if (parsed.isQotd && parsed.tag) {
              const groupKey = `${parsed.tag}::${parsed.promptIndex ?? 'legacy'}::${parsed.questionText ?? ''}`;
              const existing = qotdGroups.get(groupKey);
              if (existing) {
                existing.answers.push({ note, parsed, ts });
                if (ts > existing.newestMs) existing.newestMs = ts;
              } else {
                const group: QotdGroupItem = {
                  kind: 'qotd',
                  key: groupKey,
                  tag: parsed.tag,
                  questionText: parsed.questionText,
                  newestMs: ts,
                  answers: [{ note, parsed, ts }],
                };
                qotdGroups.set(groupKey, group);
                feedItems.push(group);
              }
            } else {
              feedItems.push({ kind: 'custom', key: note.id, note, parsed, newestMs: ts });
            }
          }

          feedItems.sort((a, b) => b.newestMs - a.newestMs);
          for (const item of feedItems) {
            if (item.kind === 'qotd') {
              item.answers.sort((a, b) => b.ts - a.ts);
            }
          }

          const renderNoteCard = (note: RooftopNote, answerText: string) => {
            const canDelete = Boolean(currentUid && (note.authorUid === currentUid || isHost));
            return (
              <article
                key={note.id}
                className="zine-card p-3 flex flex-col gap-2"
                style={{ backgroundColor: note.color || '#FAF0CA' }}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[12px] text-[#3E3934] min-w-0">
                    <span className="font-bold truncate">{note.authorName}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-pixel text-[9px] shrink-0">{note.unitId || 'GUEST'}</span>
                    <span aria-hidden="true">·</span>
                    <span className="text-[12px] opacity-80 shrink-0">
                      {formatRelativeTime(note.createdAt)}
                    </span>
                  </div>
                  {canDelete && (
                    <button
                      type="button"
                      onClick={() => onDeleteNote(note.id)}
                      aria-label="Delete rooftop note"
                      className="min-w-[36px] min-h-[36px] flex items-center justify-center border border-[#1C1917] bg-[#FFFDF7]/70 hover:bg-[#F2E0E0] shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5 text-[#7D1F1C]" />
                    </button>
                  )}
                </div>

                <p className="text-[12px] leading-snug break-words text-[#1C1917]">{answerText}</p>

                <div className="flex items-center gap-2 pt-1">
                  {reactions.map((rKey) => {
                    const list = note.reactions?.[rKey] || [];
                    const active = Boolean(currentUid && list.includes(currentUid));
                    return (
                      <button
                        key={rKey}
                        type="button"
                        onClick={() => onToggleReaction(note, rKey)}
                        className={`zine-btn-sm px-2.5 min-h-[38px] flex items-center gap-1.5 font-pixel text-[10px] tabular-nums ${
                          active ? 'bg-[#FFE194]' : 'bg-[#FFFDF7]/85'
                        }`}
                        aria-pressed={active}
                        aria-label={`${rKey} reaction (${list.length})`}
                      >
                        <PixelReactionIcon kind={rKey} size={15} />
                        <span>{list.length}</span>
                      </button>
                    );
                  })}
                </div>
              </article>
            );
          };

          return (
            <div className="space-y-4">
              {feedItems.map((item) => {
                if (item.kind === 'custom') {
                  return renderNoteCard(item.note, item.parsed.text);
                }
                const count = item.answers.length;
                return (
                  <section
                    key={item.key}
                    className="space-y-2"
                    aria-label={`${item.tag} question thread`}
                  >
                    <div className="border-2 border-[#1C1917] bg-[#FFFDF7] shadow-[2px_2px_0_#1C1917] px-3 py-2.5 flex flex-col gap-1">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span className="font-pixel text-[7.5px] text-[#7A5922] tracking-wide">
                          {item.tag}
                        </span>
                        <span className="font-mono text-[9px] text-[#6B625A] tracking-wide tabular-nums whitespace-nowrap">
                          {count} {count === 1 ? 'ANSWER' : 'ANSWERS'}
                        </span>
                      </div>
                      <p className="text-[12px] font-bold leading-snug text-[#1C1917]">
                        {item.questionText || `ROOFTOP PROMPT · ${item.tag}`}
                      </p>
                    </div>
                    <div className="space-y-2">
                      {item.answers.map(({ note, parsed }) => renderNoteCard(note, parsed.text))}
                    </div>
                  </section>
                );
              })}
            </div>
          );
        })()}

          </div>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
