import type { Puzzle, PuzzleKind, QuestionItem, SaveState, StageData } from '../types';
import { shuffled } from '../random';
import { SENTENCES, SPELL_WORDS, STORIES, type Story } from './puzzleBank';

/**
 * The puzzle gate: one question of a stage is answered with the fingers instead of picking a door.
 * Every puzzle is "tap tiles into the answer", so a new kind only needs a topic in TOPICS; the card (src/ui/puzzleCard.ts)
 * and the runner do not change. Each topic is also a normal two-door question, which is how a missed one comes back in
 * the Review Cove, Today's Adventure and the practice sheet.
 */

type Rand = () => number;
type Made = Pick<QuestionItem, 'prompt' | 'left' | 'right' | 'why'> & { puzzle: Omit<Puzzle, 'kind'> };

interface PuzzleTopic {
  id: string;
  kind: PuzzleKind;
  age: number;
  subject: string;
  name: string;
  /** `left` is always the right answer here */
  make: (rand: Rand) => Made;
}

/** voiceClip() in adaptive.ts knows puzzles by it too */
const PREFIX = 'pz_';
export const PUZZLE_AGES = [6, 7, 8, 9, 10];
const DIGITS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];

/* ---------- Fill in the number ---------- */

const int = (rand: Rand, from: number, to: number) => from + Math.floor(rand() * (to - from + 1));
const pick = <T>(rand: Rand, list: readonly T[]): T => list[Math.floor(rand() * list.length)];
export const showNumber = (n: number): string => n.toLocaleString('en-AU');
const n = showNumber;

interface Sum {
  /** With □ for the missing number */
  text: string;
  answer: number;
  /** What a child gets who mixes something up; the door next to the right one */
  slip: number;
  why: string;
  hint: string;
  /** Said before the sum, for a row of numbers */
  lead?: string;
}

/** Close to the answer, on either side: `by` too many, or too few when `few` */
const off = (answer: number, by: number, few: boolean) => (few && answer > by ? answer - by : answer + by);

/**
 * total − part, as children get it wrong: the bigger digit minus the smaller one without swapping, which leaves 10 (or 100, or 1,000)
 * too many. With nothing to swap: one ten out, or one out while the numbers are small.
 */
const gapSlip = (total: number, part: number): number => {
  const answer = total - part;
  const swap = [10, 100, 1000].find((p) => total % p < part % p && answer >= p);
  const by = swap ?? (answer >= 200 ? 100 : answer >= 20 || answer % 10 === 0 ? 10 : 1);
  return off(answer, by, !swap && (total / by) % 2 < 1);
};

const plus = (a: number, b: number): Sum => ({
  text: `${n(a)} + □ = ${n(a + b)}`,
  answer: b,
  slip: gapSlip(a + b, a),
  why: `${n(a)} + ${n(b)} = ${n(a + b)}. You can check it: ${n(a + b)} − ${n(a)} = ${n(b)}.`,
  hint: `Start at ${n(a)}. How far is it to ${n(a + b)}?`,
});

const minus = (a: number, b: number): Sum => ({
  text: `${n(a)} − □ = ${n(a - b)}`,
  answer: b,
  slip: gapSlip(a, a - b),
  why: `${n(a)} − ${n(b)} = ${n(a - b)}. You can check it: ${n(a - b)} + ${n(b)} = ${n(a)}.`,
  hint: `You start with ${n(a)} and ${n(a - b)} are left. How many went away?`,
});

const times = (a: number, b: number): Sum => ({
  text: `${n(a)} × □ = ${n(a * b)}`,
  answer: b,
  slip: off(b, 1, (a + b) % 2 === 1),
  why: `${n(a)} × ${n(b)} = ${n(a * b)}. You can check it: ${n(a * b)} ÷ ${n(a)} = ${n(b)}.`,
  hint: `How many groups of ${n(a)} make ${n(a * b)}?`,
});

const over = (a: number, b: number): Sum => ({
  text: `${n(a * b)} ÷ □ = ${n(a)}`,
  answer: b,
  slip: off(b, 1, (a + b) % 2 === 1),
  why: `${n(a * b)} ÷ ${n(b)} = ${n(a)}, because ${n(a)} × ${n(b)} = ${n(a * b)}.`,
  hint: `Think of times: ${n(a)} × which number makes ${n(a * b)}?`,
});

const countIn = (rand: Rand, steps: number[]): Sum => {
  const step = pick(rand, steps);
  const from = step * int(rand, 1, 6);
  const row = [0, 1, 2].map((i) => from + i * step);
  return {
    lead: `Count in ${n(step)}s.`,
    text: `${row.map(n).join(', ')}, □`,
    answer: from + 3 * step,
    slip: step >= 10 ? from + 4 * step : off(from + 3 * step, 1, (from / step) % 2 === 1),
    why: `Each number is ${n(step)} more: ${n(row[2])} + ${n(step)} = ${n(from + 3 * step)}.`,
    hint: `Add ${n(step)} to ${n(row[2])}.`,
  };
};

const SUMS: Record<number, Array<[slug: string, name: string, make: (rand: Rand) => Sum]>> = {
  6: [
    ['add', 'Missing number: adding to 20', (r) => plus(int(r, 2, 10), int(r, 2, 9))],
    ['take', 'Missing number: taking away', (r) => minus(int(r, 10, 20), int(r, 2, 9))],
    ['tens', 'Missing number: adding tens', (r) => plus(int(r, 11, 49), 10 * int(r, 1, 5))],
    ['count', 'Counting in 2s, 5s and 10s', (r) => countIn(r, [2, 5, 10])],
  ],
  7: [
    ['add', 'Missing number: adding to 100', (r) => plus(int(r, 15, 59), int(r, 6, 38))],
    ['take', 'Missing number: taking away to 100', (r) => minus(int(r, 45, 99), int(r, 6, 38))],
    ['times', 'Missing number: 2, 3, 4, 5 and 10 times', (r) => times(pick(r, [2, 3, 4, 5, 10]), int(r, 3, 10))],
    ['count', 'Counting in 3s, 4s, 8s and 50s', (r) => countIn(r, [3, 4, 8, 50])],
    [
      'place',
      'Hundreds, tens and ones',
      (r) => {
        const [h, t, o] = [100 * int(r, 1, 9), 10 * int(r, 1, 9), int(r, 1, 9)];
        return {
          text: `${h} + □ + ${o} = ${h + t + o}`,
          answer: t,
          slip: t / 10,
          why: `${h + t + o} is ${h} and ${t} and ${o}.`,
          hint: `Which part of ${h + t + o} is not there yet? Look at the tens.`,
        };
      },
    ],
  ],
  8: [
    ['add', 'Missing number: adding three digits', (r) => plus(int(r, 125, 480), int(r, 45, 390))],
    ['take', 'Missing number: taking away three digits', (r) => minus(int(r, 520, 990), int(r, 45, 390))],
    ['times', 'Missing number: 6, 7, 8 and 9 times', (r) => times(pick(r, [6, 7, 8, 9]), int(r, 3, 10))],
    ['divide', 'Missing number: dividing', (r) => over(int(r, 3, 10), int(r, 3, 9))],
    [
      'half',
      'Half and a quarter of a number',
      (r) => {
        const [part, words] = pick(r, [[2, 'Half'], [4, 'A quarter']] as const);
        const one = int(r, 4, 15);
        return {
          text: `${words} of □ = ${one}`,
          answer: one * part,
          // A half taken for a quarter; for a half, two too many or too few
          slip: part === 4 ? one * 2 : off(one * 2, 2, one % 2 === 1),
          why: `${part} equal parts of ${one} make ${one * part}.`,
          hint: `${one} is one part. There are ${part} equal parts.`,
        };
      },
    ],
  ],
  9: [
    ['add', 'Missing number: adding thousands', (r) => plus(50 * int(r, 22, 75), 50 * int(r, 5, 60))],
    ['times', 'Missing number: 7, 8, 9, 11 and 12 times', (r) => times(pick(r, [7, 8, 9, 11, 12]), int(r, 4, 12))],
    ['tens', 'Missing number: times tens', (r) => times(10 * int(r, 2, 9), int(r, 3, 12))],
    [
      'steps',
      'Missing number: two steps',
      (r) => {
        const [a, b, c] = [int(r, 3, 9), int(r, 3, 10), int(r, 2, 9)];
        return {
          text: `${a} × □ + ${c} = ${a * b + c}`,
          answer: b,
          slip: off(b, 1, (a + b) % 2 === 1),
          why: `Take away ${c}: ${a * b + c} − ${c} = ${a * b}. Then ${a * b} ÷ ${a} = ${b}.`,
          hint: `First take the ${c} away from ${a * b + c}.`,
        };
      },
    ],
    ['fraction', 'Equal fractions', (r) => equalFraction(r, [[1, 2], [1, 3], [2, 3], [1, 4], [3, 4], [2, 5], [3, 5]], 6)],
  ],
  10: [
    ['multiply', 'Two digits times two digits', (r) => {
      const [a, b] = [int(r, 12, 39), int(r, 11, 25)];
      const tens = Math.floor(b / 10) * 10;
      return {
        text: `${a} × ${b} = □`,
        answer: a * b,
        // Lost or added a ten (or a hundred) while carrying
        slip: off(a * b, a * b < 300 ? 10 : 100, a % 2 === 1),
        why: b === tens ? `${a} × ${tens / 10} = ${n(a * (tens / 10))}, and ten times that is ${n(a * b)}.` : `${a} × ${tens} = ${n(a * tens)} and ${a} × ${b - tens} = ${n(a * (b - tens))}. Together: ${n(a * b)}.`,
        hint: b === tens ? `Work out ${a} × ${tens / 10} first, then make it ten times bigger.` : `Split ${b} into ${tens} and ${b - tens}. Multiply each part, then add.`,
      };
    }],
    [
      'steps',
      'Missing number: two steps',
      (r) => {
        const [a, b, c] = [int(r, 5, 30), int(r, 3, 9), int(r, 3, 12)];
        return {
          text: `${b} × □ + ${a} = ${a + b * c}`,
          answer: c,
          slip: off(c, 1, (b + c) % 2 === 1),
          why: `Take away ${a}: ${a + b * c} − ${a} = ${b * c}. Then ${b * c} ÷ ${b} = ${c}.`,
          hint: `First take the ${a} away from ${a + b * c}.`,
        };
      },
    ],
    [
      'balance',
      'Both sides are equal',
      (r) => {
        const [a, k, c] = [int(r, 3, 9), int(r, 2, 4), int(r, 3, 9)];
        return {
          text: `${a} × □ = ${a * k} × ${c}`,
          answer: k * c,
          slip: c,
          why: `${a * k} × ${c} = ${a * k * c}, and ${a} × ${k * c} = ${a * k * c} too.`,
          hint: `Work out ${a * k} × ${c} first. Both sides must be the same.`,
        };
      },
    ],
    [
      'percent',
      '10%, 25% and 50% of a number',
      (r) => {
        const [pct, part] = pick(r, [[10, 10], [25, 4], [50, 2], [20, 5]] as const);
        const one = int(r, 3, 30);
        return {
          text: `${pct}% of ${one * part} = □`,
          answer: one,
          // The share of twice the percent; for a half, one ten or one out
          slip: part === 2 ? off(one, one >= 20 ? 10 : 1, one % 2 === 1) : one * 2,
          why: `${pct}% is one of ${part} equal parts, and ${one * part} ÷ ${part} = ${one}.`,
          hint: `How many lots of ${pct}% make 100%? Share ${one * part} into that many parts.`,
        };
      },
    ],
    ['fraction', 'Equal fractions', (r) => equalFraction(r, [[2, 3], [3, 4], [2, 5], [3, 5], [4, 5], [5, 6], [3, 8], [7, 10]], 9)],
  ],
};

function equalFraction(rand: Rand, list: Array<[number, number]>, most: number): Sum {
  const [top, bottom] = pick(rand, list);
  const k = int(rand, 2, most);
  return {
    text: `${top}/${bottom} = □/${bottom * k}`,
    answer: top * k,
    // Times one too many or one too few
    slip: off(top * k, top, (top + k) % 2 === 1),
    why: `The bottom is ${k} times bigger, so the top is too: ${top} × ${k} = ${top * k}.`,
    hint: `${bottom} times what makes ${bottom * k}? Do the same to the top.`,
  };
}

const sayFraction: Array<[RegExp, string]> = [
  [/□/g, ' what number '],
  [/(\d)\/|\/(?=\d)/g, '$1 over '],
  [/\+/g, ' plus '],
  [/−/g, ' minus '],
  [/×/g, ' times '],
  [/÷/g, ' divided by '],
  [/=/g, ' equals '],
];
const saySum = (text: string) => sayFraction.reduce((s, [from, to]) => s.replace(from, to), text).replace(/\s+/g, ' ').trim();

function fillPuzzle(sum: Sum): Made {
  const answer = String(sum.answer);
  const slip = sum.slip > 0 && sum.slip !== sum.answer ? sum.slip : sum.answer + 1;
  const lead = sum.lead ? `${sum.lead} ` : '';
  return {
    prompt: `${lead}${sum.text}. Which number goes in the box?`,
    left: n(sum.answer),
    right: n(slip),
    why: sum.why,
    puzzle: {
      ask: `${lead}Which number goes in the box?`,
      sum: sum.text,
      say: `${lead}${saySum(sum.text)}?`,
      tiles: DIGITS,
      answers: [[...answer]],
      hint: sum.hint,
    },
  };
}

/* ---------- Put in order ---------- */

function orderPuzzle(rand: Rand, right: string[], text: { prompt: string; ask: string; say: string; hint: string; why: string }): Made {
  return {
    prompt: text.prompt,
    left: right[0],
    right: right[right.length - 1],
    why: text.why,
    puzzle: { ask: text.ask, say: text.say, tiles: mixed(rand, right, [right]), answers: [right], hint: text.hint },
  };
}

/** Four different numbers, close enough to need a careful look */
function numbersFor(rand: Rand, age: number): number[] {
  const found = new Set<number>();
  const near = (base: number, by: number) => base + by * int(rand, -9, 9);
  if (age === 6) {
    const [a, b] = [int(rand, 2, 9), int(rand, 1, 9)];
    [a * 10 + b, b * 10 + a, a * 10].forEach((x) => found.add(x));
    while (found.size < 4) found.add(int(rand, 5, 99));
  } else if (age < 10) {
    const size = age === 7 ? 100 : age === 8 ? 1000 : 10000;
    const base = size * int(rand, 2, 8) + int(rand, 0, size - 1);
    found.add(base);
    while (found.size < 4) {
      const x = near(base, pick(rand, [size / 100, size / 10, size]));
      if (x >= size / 10) found.add(x);
    }
  } else {
    // One, two and three decimal places in one row: longer is not bigger
    const whole = int(rand, 1, 9);
    for (const places of [1, 2, 3]) {
      const digits = 10 ** (places - 1) * int(rand, 1, 9) + (places > 1 ? int(rand, 1, 9) : 0);
      found.add(Number((whole + digits / 10 ** places).toFixed(places)));
    }
    while (found.size < 4) found.add(Number((whole + int(rand, 1, 99) / 100).toFixed(2)));
  }
  return [...found].sort((a, b) => a - b);
}

function numberOrder(rand: Rand, age: number): Made {
  const right = numbersFor(rand, age).map((x) => (age === 10 ? String(x) : n(x)));
  return orderPuzzle(rand, right, {
    prompt: 'Which number is smaller?',
    ask: 'Put the numbers in order. Smallest first.',
    say: 'Put the numbers in order. Smallest first.',
    hint: age === 10 ? 'Look at the tenths first, just after the point. Then look at the hundredths.' : 'Count the digits: fewer digits means a smaller number. Then look at the first digit.',
    why: `From small to big: ${right.join(' … ')}.`,
  });
}

const clock = (min: number, age: number): string => {
  const h = Math.floor(min / 60);
  const m = String(min % 60).padStart(2, '0');
  if (age === 10) return `${String(h).padStart(2, '0')}:${m}`;
  return `${h % 12 || 12}${age === 6 ? '' : `:${m}`} ${h < 12 ? 'am' : 'pm'}`;
};

function timeOrder(rand: Rand, age: number): Made {
  const step = age === 6 ? 60 : age === 7 ? 30 : 5;
  const at = new Set<number>();
  // At least one in the morning and one later, so am and pm matter
  at.add(step * int(rand, (7 * 60) / step, (11 * 60) / step));
  at.add(step * int(rand, (12 * 60) / step, (15 * 60) / step));
  while (at.size < 4) at.add(step * int(rand, (7 * 60) / step, (20 * 60) / step));
  const right = [...at].sort((a, b) => a - b).map((min) => clock(min, age));
  return orderPuzzle(rand, right, {
    prompt: 'Which time comes first in the day?',
    ask: 'Put the times of one day in order. Earliest first.',
    say: 'Put the times of one day in order. Earliest first.',
    hint: age === 10 ? 'The first two digits are the hours. The smallest hour is the earliest.' : 'Morning is am. It comes before pm. And 12 pm is the middle of the day.',
    why: `From early to late: ${right.join(' … ')}.`,
  });
}

function storyOrder(rand: Rand, { title, steps }: Story): Made {
  const made = orderPuzzle(rand, steps, {
    prompt: `${title}: what happens first?`,
    ask: `${title}: what happens first, next and last?`,
    say: '',
    hint: 'Find the one that has to happen before all the others.',
    why: `First: ${steps[0]}. Last: ${steps[steps.length - 1]}.`,
  });
  made.puzzle.say = `${title}. What happens first, next and last? ${made.puzzle.tiles.join('. ')}.`;
  return made;
}

/* ---------- Spell a word, build a sentence ---------- */

function spellPuzzle(rand: Rand, line: string): Made {
  const [word, wrong, clue] = line.split('|');
  const said = clue.includes('___') ? clue.replace('___', word) : `${word}. ${clue}`;
  return {
    prompt: `${clue} Which spelling is right?`,
    left: word,
    right: wrong,
    why: `It is spelled ${[...word].join(' - ')}.`,
    puzzle: {
      ask: `Spell the word. ${clue}`,
      say: `Spell the word: ${word}. ${clue.includes('___') ? said : clue}`,
      tiles: mixed(rand, [...word], [[...word]]),
      answers: [[...word]],
      hint: `It starts with “${word[0]}”. Say the word slowly and listen for each sound.`,
    },
  };
}

const MARK = /^[.,?!]$/;
/** Words and marks as one written sentence */
export const joinWords = (tokens: string[]): string => tokens.reduce((s, w) => s + (s && !MARK.test(w) ? ' ' : '') + w, '');

function sentencePuzzle(rand: Rand, line: string): Made {
  const answers = line.split('|').map((s) => s.trim().split(' '));
  const right = answers[0];
  // The second word at the end: never a sentence (npm run check:puzzles looks at every one)
  const at = right.findIndex((w, i) => i > 0 && !MARK.test(w));
  const bad = [...right.slice(0, at), ...right.slice(at + 1, -1), right[at], right[right.length - 1]];
  return {
    prompt: 'Which sentence is right?',
    left: joinWords(right),
    right: joinWords(bad),
    why: `The sentence is: ${joinWords(right)}`,
    puzzle: {
      ask: 'Build the sentence. Put the marks in the right place too.',
      say: 'Build the sentence. Put the marks in the right place too.',
      tiles: mixed(rand, right, answers),
      answers,
      hint: `Start with the word that has a capital letter. The “${right[right.length - 1]}” goes at the very end.`,
    },
  };
}

/** Shuffled, but never already right */
function mixed(rand: Rand, tiles: string[], answers: string[][]): string[] {
  const right = answers.map((a) => a.join('|'));
  let out = shuffled(tiles, rand);
  while (right.includes(out.join('|'))) out = shuffled(tiles, rand);
  return out;
}

/* ---------- All topics ---------- */

const slug = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const TOPICS: PuzzleTopic[] = PUZZLE_AGES.flatMap((age): PuzzleTopic[] => {
  const topic = (kind: PuzzleKind, subject: string, key: string, name: string, make: PuzzleTopic['make']): PuzzleTopic => ({
    id: `${PREFIX}${kind}_${age}_${key}`,
    kind,
    age,
    subject,
    name,
    make,
  });
  return [
    ...SUMS[age].map(([key, name, make]) => topic('fill', 'Mathematics', key, name, (r) => fillPuzzle(make(r)))),
    topic('order', 'Mathematics', 'numbers', 'Numbers in order', (r) => numberOrder(r, age)),
    topic('order', 'Mathematics', 'times', 'Times of the day in order', (r) => timeOrder(r, age)),
    ...STORIES[age].map((s) => topic('order', 'English', slug(s.title), `Story in order: ${s.title}`, (r) => storyOrder(r, s))),
    ...SPELL_WORDS[age].map((line) => topic('spell', 'English', line.split('|')[0], `Spelling: ${line.split('|')[0]}`, (r) => spellPuzzle(r, line))),
    ...SENTENCES[age].map((line) => {
      const text = joinWords(line.split(' | ')[0].split(' '));
      return topic('sentence', 'English', slug(text), `Building a sentence: ${text}`, (r) => sentencePuzzle(r, line));
    }),
  ];
});

const BY_ID = new Map(TOPICS.map((topic) => [topic.id, topic]));
export const puzzleTopicIds = (age?: number): string[] => TOPICS.filter((x) => !age || x.age === age).map((x) => x.id);
export const puzzleName = (topicId: string): string | undefined => BY_ID.get(topicId)?.name;

/** One puzzle, with new numbers and tiles in a new order. */
export function makePuzzle(topicId: string, rand: Rand = Math.random): QuestionItem | null {
  const topic = BY_ID.get(topicId);
  if (!topic) return null;
  const { puzzle, ...rest } = topic.make(rand);
  return {
    ...rest,
    topicId,
    topicName: topic.name,
    subject: topic.subject,
    age: topic.age,
    correct: 'left',
    emojiLeft: '',
    emojiRight: '',
    puzzle: { kind: topic.kind, ...puzzle },
  };
}

/** The same topic with two doors, for everywhere a missed question comes back. */
export function puzzleQuestion(topicId: string): QuestionItem | null {
  const q = makePuzzle(topicId);
  return q && { ...q, puzzle: undefined };
}

/* ---------- One per stage ---------- */

type PuzzleSave = Pick<SaveState, 'learning' | 'missedByIsland' | 'stageStars'>;

const lowest = <T>(list: T[], rank: (x: T) => number, rand: Rand): T | undefined => {
  const least = Math.min(...list.map(rank));
  return pick(rand, list.filter((x) => rank(x) === least));
};

/**
 * Puts one puzzle in place of one question. Not in a hero's very first stage, not first and not last before the Boss.
 * The kind she has not had for longest comes next, and never `last`, the kind of the run she restarts;
 * inside it a missed one first, then a new one.
 */
export function withPuzzle(save: PuzzleSave, age: number, stage: StageData, last?: PuzzleKind, rand: Rand = Math.random): StageData {
  const { questions } = stage;
  if (!PUZZLE_AGES.includes(age) || questions.length < 4 || Object.keys(save.stageStars).length === 0) return stage;

  const { topics } = save.learning;
  const pool = TOPICS.filter((x) => x.age === age);
  const lastOf = (kind: PuzzleKind) =>
    kind === last ? Infinity : Math.max(0, ...TOPICS.filter((x) => x.kind === kind).map((x) => topics[x.id]?.at ?? 0));
  const kind = lowest([...new Set(pool.map((x) => x.kind))], lastOf, rand);
  const topic = lowest(
    pool.filter((x) => x.kind === kind),
    ({ id }) => (!topics[id] ? 1 : topics[id].ok ? topics[id].at : 0),
    rand
  )!;

  // A question she knows gives up its place first; one that waits in the Review Cove or is explained before it, last
  const missed = new Set(save.missedByIsland[String(age)] ?? []);
  const place = lowest(
    questions.map((_, i) => i).slice(1, -1),
    (i) => {
      const { topicId, teach } = questions[i];
      const rec = topics[topicId];
      if (missed.has(topicId) || rec?.ok === false) return 3;
      return rec ? 0 : teach ? 2 : 1;
    },
    rand
  )!;
  const puzzle = makePuzzle(topic.id, rand)!;
  return { ...stage, questions: questions.map((q, i) => (i === place ? puzzle : q)) };
}

/** How many tiles from the start are right already; they stay on the card after a first miss. */
export function rightSoFar(answers: string[][], given: string[]): number {
  return Math.max(...answers.map((a) => {
    const miss = given.findIndex((x, i) => x !== a[i]);
    return miss < 0 ? given.length : miss;
  }));
}

export const isSolved = (answers: string[][], given: string[]): boolean =>
  answers.some((a) => a.length === given.length && a.every((x, i) => x === given[i]));
