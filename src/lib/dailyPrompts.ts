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

export interface QuestionOfTheDay {
  prompt: string;
  index: number;
  utcDayNumber: number;
  cycleIndex: number;
  dayInCycle: number;
  daysLeft: number;
  cycleKey: string;
  /** Short badge tag, e.g. "QOTD · DEC 27" (anchored to start of 3-day cycle) */
  tag: string;
  /** Canonical bracket prefix prepended to QOTD replies, e.g. "[QOTD · DEC 27] " */
  prefix: string;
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
    utcDayNumber: cycle.utcDayNumber,
    cycleIndex: cycle.cycleIndex,
    dayInCycle: cycle.dayInCycle,
    daysLeft: cycle.daysLeft,
    cycleKey: cycle.cycleKey,
    tag,
    prefix: `[${tag}] `,
  };
}

/**
 * Parses a sticky-note body to detect an optional `[QOTD · MMM D] ` tag prefix.
 */
export function parseQotdNoteBody(body: string): { tag: string | null; text: string } {
  const match = body.match(/^\[(QOTD · [A-Z]{3} \d{1,2})\]\s*([\s\S]*)$/);
  if (!match) {
    return { tag: null, text: body };
  }
  return { tag: match[1], text: match[2] || body };
}
