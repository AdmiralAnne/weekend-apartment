/**
 * Curated pool of 60 short, cozy, witty daily questions for the Rooftop QOTD board.
 * Rotated deterministically using the shared UTC calendar day so every resident in
 * a tower sees the exact same question at the same time — zero APIs, cron, or writes.
 */
export const DAILY_PROMPTS: readonly string[] = [
  "What's your current emotional support beverage?",
  'Best snack you could eat at 1 AM without regret?',
  'Drop one tiny win from today, no matter how small.',
  "What's the most unnecessary tab open on your browser?",
  'Hot take: best weather to do absolutely nothing in?',
  'Which fictional apartment would you actually move into?',
  'What song is quietly stuck on loop in your head?',
  'Ideal Sunday morning: slow coffee or sleeping till noon?',
  'Rate your hydration level today on a scale of cactus to soup.',
  'What food do you weirdly prefer eaten cold?',
  "What's one sound that instantly makes a room feel cozy?",
  'Last thing that made you laugh way harder than expected?',
  'Are you a big-light-off or big-light-on household?',
  'Pick one forever: crispy fries, ramen, or iced coffee.',
  'What comfort show could you quote in your sleep?',
  'Best excuse you have used to stay home tonight?',
  'What is currently living rent-free on your desk?',
  'Cereal first or milk first? Choose carefully, neighbor.',
  'What game soundtrack still hits harder than it should?',
  'Favorite smell right after it rains outside?',
  'What is one chore you mysteriously procrastinate all week?',
  'Window seat or aisle seat for a four-hour ride?',
  'Drop your go-to instant noodle upgrade trick.',
  'What tiny luxury makes your week ten percent better?',
  'Do you actually finish books or collect them as decor?',
  'If our tower had a vending machine, what must it stock?',
  'Most questionable snack combo you genuinely defend?',
  'What time of day does your brain finally turn on?',
  'Tea, coffee, matcha, or straight tap water energy today?',
  'Name a movie that feels like a warm blanket.',
  'How many alarms does it take to actually wake you up?',
  'Best bakery item to grab when you need morale?',
  'Would you rather hear rain on glass or distant city hum?',
  "What's one skill you swear you will learn this year?",
  'Unpopular food opinion you will gladly defend on the roof?',
  'What pixel pet in this tower matches your real personality?',
  'Favorite lazy dinner when cooking feels illegal?',
  'Socks on or socks off in bed? The tower needs answers.',
  'What album instantly transports you back five years?',
  'Best aisle to wander aimlessly in a grocery store?',
  'What small habit makes tomorrow-you genuinely grateful?',
  'Cats, dogs, frogs, or houseplants that survive neglect?',
  'One random Wikipedia rabbit hole you fell down recently?',
  'Do you reply immediately or mentally draft for three days?',
  'Best rainy-day background video or ambient sound?',
  'Pick a rooftop movie night feature for this weekend.',
  'What mug in your kitchen is clearly the main character?',
  'Are leftovers better the next day or strictly suspicious?',
  'Drop one cozy word to describe your vibe right now.',
  'What is the first thing you notice in a new room?',
  'Corner piece or center piece of a fresh batch of brownies?',
  'Favorite thing to do during a surprise free hour?',
  'If you could rename our tower today, what would it be?',
  'Phone battery percentage right now? Be honest.',
  'Best fruit when it is actually ripe and doing its job?',
  'Sweet breakfast, savory breakfast, or coffee only?',
  'What simple compliment has stuck with you for years?',
  'How many pillows is too many pillows on one bed?',
  'Best low-effort weekend plan with your favorite people?',
  'One little thing you are looking forward to this week?',
];

const SHORT_MONTHS = [
  'JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN',
  'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC',
] as const;

export const PROMPT_ROTATION_DAYS = 3;

/**
 * Rollout cutover (UTC) when Rooftop prompts switched from daily rotation
 * (`utcDayNumber % DAILY_PROMPTS.length`) in pre-0.23.0 builds to the 3-day
 * cycle (`Math.floor(utcDayNumber / 3) % DAILY_PROMPTS.length`) in 0.23.0+.
 * 2026-12-28 06:00 UTC ≈ 2026-12-28 11:30 IST (before afternoon IST rollout).
 */
const LEGACY_THREE_DAY_ROTATION_START_MS = Date.UTC(2026, 11, 28, 6, 0, 0);

export interface QuestionOfTheDay {
  prompt: string;
  index: number;
  promptIndex: number;
  utcDayNumber: number;
  cycleIndex: number;
  dayInCycle: number;
  daysLeft: number;
  cycleKey: string;
  /** Short human-facing badge tag, e.g. "QOTD · DEC 27" (anchored to start of 3-day cycle) */
  tag: string;
  /** Canonical bracket prefix prepended to newly posted QOTD replies, e.g. "[QOTD · DEC 27 #38] " */
  prefix: string;
}

export interface ParsedQotdNote {
  isQotd: boolean;
  tag: string | null;
  promptIndex: number | null;
  questionText: string | null;
  text: string;
}

/**
 * Deterministic 3-day UTC cycle rotation so all residents share the same prompt
 * simultaneously without APIs, cron jobs, or extra writes.
 */
export function getRooftopPromptCycle(date: Date = new Date()): {
  prompt: string;
  dayInCycle: number;
  daysLeft: number;
  cycleKey: string;
  cycleIndex: number;
  utcDayNumber: number;
  index: number;
  promptIndex: number;
  cycleStartDate: Date;
} {
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth();
  const day = date.getUTCDate();
  const utcDayNumber = Math.floor(Date.UTC(year, month, day) / 86_400_000);
  const offset = ((utcDayNumber % PROMPT_ROTATION_DAYS) + PROMPT_ROTATION_DAYS) % PROMPT_ROTATION_DAYS;
  const cycleIndex = Math.floor(utcDayNumber / PROMPT_ROTATION_DAYS);
  const count = DAILY_PROMPTS.length;
  const index = ((cycleIndex % count) + count) % count;
  const dayInCycle = offset + 1;
  const daysLeft = PROMPT_ROTATION_DAYS - offset;
  const cycleStartDate = new Date(cycleIndex * PROMPT_ROTATION_DAYS * 86_400_000);

  return {
    prompt: DAILY_PROMPTS[index],
    index,
    promptIndex: index,
    utcDayNumber,
    cycleIndex,
    dayInCycle,
    daysLeft,
    cycleKey: `cycle-${cycleIndex}`,
    cycleStartDate,
  };
}

export function getQuestionOfTheDay(date: Date = new Date()): QuestionOfTheDay {
  const cycle = getRooftopPromptCycle(date);
  const tag = `QOTD · ${SHORT_MONTHS[cycle.cycleStartDate.getUTCMonth()]} ${cycle.cycleStartDate.getUTCDate()}`;

  return {
    prompt: cycle.prompt,
    index: cycle.index,
    promptIndex: cycle.promptIndex,
    utcDayNumber: cycle.utcDayNumber,
    cycleIndex: cycle.cycleIndex,
    dayInCycle: cycle.dayInCycle,
    daysLeft: cycle.daysLeft,
    cycleKey: cycle.cycleKey,
    tag,
    prefix: `[${tag} #${cycle.promptIndex}] `,
  };
}

export function formatQotdNoteBody(qotd: QuestionOfTheDay, answer: string): string {
  return `${qotd.prefix}${answer}`;
}

function resolveQotdPromptIndex(
  tag: string,
  createdAtMs?: number | null,
  explicitIndex?: number | null
): number | null {
  const count = DAILY_PROMPTS.length;
  if (
    typeof explicitIndex === 'number' &&
    Number.isInteger(explicitIndex) &&
    explicitIndex >= 0 &&
    explicitIndex < count
  ) {
    return explicitIndex;
  }

  const tagMatch = tag.match(/^QOTD · ([A-Z]{3}) (\d{1,2})$/);
  if (!tagMatch) return null;

  const monthIdx = SHORT_MONTHS.indexOf(tagMatch[1] as (typeof SHORT_MONTHS)[number]);
  const day = Number(tagMatch[2]);
  if (monthIdx < 0 || !Number.isInteger(day) || day < 1 || day > 31) return null;

  let utcMidnightMs: number;
  if (typeof createdAtMs === 'number' && Number.isFinite(createdAtMs)) {
    const createdDate = new Date(createdAtMs);
    const createdYear = createdDate.getUTCFullYear();
    const candidates = [createdYear - 1, createdYear, createdYear + 1].map((yr) => {
      const candidate = new Date(Date.UTC(yr, monthIdx, day));
      // Guard against invalid calendar dates (e.g., FEB 30 rolling into MAR)
      if (candidate.getUTCMonth() !== monthIdx || candidate.getUTCDate() !== day) return null;
      return candidate.getTime();
    });
    const valid = candidates.filter((ms): ms is number => ms !== null);
    if (valid.length === 0) return null;
    // Prefer the closest occurrence that isn't more than 1 day after creation (handles Dec→Jan wraparound)
    const nonFuture = valid.filter((ms) => ms <= createdAtMs + 86_400_000);
    const pool = nonFuture.length > 0 ? nonFuture : valid;
    utcMidnightMs = pool.reduce((best, ms) =>
      Math.abs(ms - createdAtMs) < Math.abs(best - createdAtMs) ? ms : best
    );
  } else {
    const now = new Date();
    const nowYear = now.getUTCFullYear();
    const todayUtc = Date.UTC(nowYear, now.getUTCMonth(), now.getUTCDate());
    let candidate = new Date(Date.UTC(nowYear, monthIdx, day));
    if (candidate.getTime() > todayUtc) {
      candidate = new Date(Date.UTC(nowYear - 1, monthIdx, day));
    }
    if (candidate.getUTCMonth() !== monthIdx || candidate.getUTCDate() !== day) return null;
    utcMidnightMs = candidate.getTime();
  }

  const utcDayNumber = Math.floor(utcMidnightMs / 86_400_000);
  if (
    typeof createdAtMs === 'number' &&
    Number.isFinite(createdAtMs) &&
    createdAtMs < LEGACY_THREE_DAY_ROTATION_START_MS
  ) {
    // Pre-0.23.0 unindexed notes used the daily UTC rotation formula
    return ((utcDayNumber % count) + count) % count;
  }
  const cycleIndex = Math.floor(utcDayNumber / PROMPT_ROTATION_DAYS);
  return ((cycleIndex % count) + count) % count;
}

/**
 * Resolves a QOTD tag (plus optional explicit promptIndex or creation timestamp) back to its question text.
 * Returns null if the tag cannot be parsed so the UI can fall back to displaying the raw tag cleanly.
 */
export function resolveQotdQuestion(
  tag: string,
  createdAtMs?: number | null,
  promptIndex?: number | null
): string | null {
  const idx = resolveQotdPromptIndex(tag, createdAtMs, promptIndex);
  return idx !== null ? DAILY_PROMPTS[idx] : null;
}

/**
 * Parses a sticky-note body supporting:
 * 1. New indexed QOTD format: `[QOTD · MMM D #idx] answer`
 * 2. Legacy QOTD format: `[QOTD · MMM D] answer`
 * 3. Plain CUSTOM notes
 */
export function parseQotdNoteBody(
  body: string,
  createdAtMs?: number | null
): ParsedQotdNote {
  const match = body.match(/^\[(QOTD · [A-Z]{3} \d{1,2})(?:\s+#(\d{1,3}))?\]\s*([\s\S]*)$/);
  if (!match) {
    return {
      isQotd: false,
      tag: null,
      promptIndex: null,
      questionText: null,
      text: body,
    };
  }
  const tag = match[1];
  const rawIdx = match[2] !== undefined ? Number(match[2]) : null;
  const resolvedIdx = resolveQotdPromptIndex(tag, createdAtMs, rawIdx);
  const questionText = resolvedIdx !== null ? DAILY_PROMPTS[resolvedIdx] : null;

  return {
    isQotd: true,
    tag,
    promptIndex: resolvedIdx,
    questionText,
    text: match[3] || body,
  };
}
