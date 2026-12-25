/**
 * The two co-op games' daily content: a main game and two harder extras, worked out from the date alone, so both
 * iPads show the same. No DOM here: scripts/check-minigames.mjs runs it for a whole year.
 */
import { withVariant } from '../game/adaptive';
import { dayNumber } from '../minigames/daily';
import { hash32, mulberry32, shuffled } from '../random';
import type { QuestionItem } from '../types';

export type PicnicMode = 'yummy' | 'math' | 'facts';
export interface FactPair { prompt: string; answer: string; note: string }
export interface Equation { text: string; answer: number }

export const GATE_COUNT = 6;
export const MIA_FOOD = ['🍓', '🥕', '🍎', '🧀', '🥒', '🍇', '🥝'];
export const ZOE_FOOD = ['🍌', '🥪', '🍪', '🫐', '🥛', '🍉', '🧁'];
const PICNIC_MODES: PicnicMode[] = ['yummy', 'math', 'facts'];

/** Walks a mixed list `size` entries a day, so nothing comes back before the list is through. */
function nextBlock<T>(list: readonly T[], size: number, name: string, date: string): T[] {
  const blocks = Math.floor(list.length / size);
  const start = (dayNumber(date) % blocks) * size;
  return shuffled(list, mulberry32(hash32(name))).slice(start, start + size);
}

/**
 * Six gates. The main run uses the first part of the islands' questions, the extras later and harder ones.
 * Maths has other numbers each time the list comes round again, and on every replay of the same day.
 */
export function dailyBridge(pool: readonly QuestionItem[], date: string, slot: number, replay = 0): QuestionItem[] {
  const usable = pool.filter((q) => q.prompt && q.left && q.right);
  const [from, to] = [[0, 0.36], [0.36, 0.68], [0.68, 1]][slot].map((part) => Math.floor(usable.length * part));
  const part = usable.slice(from, to);
  const round = Math.floor(dayNumber(date) / Math.floor(part.length / GATE_COUNT)) + replay;
  return nextBlock(part, GATE_COUNT, `bridge:${slot}`, date).map((q) => withVariant(q, round % ((q.variants?.length ?? 0) + 1)));
}

function factPairs(pool: readonly QuestionItem[]): FactPair[] {
  return pool.flatMap((q) => {
    const [answer, emoji] = q.correct === 'left' ? [q.left.trim(), q.emojiLeft] : [q.right.trim(), q.emojiRight];
    const prompt = q.prompt.trim();
    return prompt && prompt.length <= 46 && answer ? [{ prompt, answer: `${emoji ? `${emoji} ` : ''}${answer}`, note: q.fact || q.why }] : [];
  });
}

/** One equation: easy sums for the main picnic, bigger numbers in the extras. */
function makeEquation(rand: () => number, slot: number): Equation {
  const int = (lo: number, hi: number) => lo + Math.floor(rand() * (hi - lo + 1));
  const [[a1, a2, b1, b2], [c1, c2, d1, d2], [m1, m2, n1, n2]] = [
    [[3, 12, 2, 9], [9, 20, 2, 9], [2, 5, 2, 5]],
    [[11, 30, 5, 19], [20, 50, 3, 15], [2, 10, 2, 5]],
    [[21, 60, 11, 39], [40, 99, 11, 39], [3, 9, 3, 6]],
  ][slot];
  const kind = int(0, 2);
  const [a, b] = [[int(a1, a2), int(b1, b2)], [int(c1, c2), int(d1, d2)], [int(m1, m2), int(n1, n2)]][kind];
  return { text: `${a} ${'+−×'[kind]} ${b}`, answer: [a + b, a - b, a * b][kind] };
}

export type PicnicRound =
  | { mode: 'yummy'; animal: number; mia: string[]; zoe: string[]; order: string[] }
  | { mode: 'math' | 'facts'; animal: number; pairs: Array<{ clue: string; answer: string; note: string }>; zoe: string[] };

/** Which of the three picnics a slot is: they take turns, so each is the main one every third day. */
export const picnicMode = (date: string, slot: number): PicnicMode => PICNIC_MODES[(dayNumber(date) + slot) % 3];

/** All baskets of one picnic. The extras put a fourth card on each tray. */
export function dailyPicnic(pool: readonly QuestionItem[], date: string, slot: number): PicnicRound[] {
  const mode = picnicMode(date, slot);
  const rand = mulberry32(hash32(`picnic:${date}:${slot}`));
  const cards = slot ? 4 : 3;
  const rounds = mode === 'yummy' ? 6 : 4;
  const animals = shuffled([0, 1, 2, 3, 4, 5], rand);
  const facts = new Map<string, FactPair>();
  if (mode === 'facts') for (const f of shuffled(factPairs(pool), rand)) if (!facts.has(f.answer.toLowerCase())) facts.set(f.answer.toLowerCase(), f);
  const factList = [...facts.values()];

  return Array.from({ length: rounds }, (_, round): PicnicRound => {
    const animal = animals[round];
    if (mode === 'yummy') {
      const [mia, zoe] = [shuffled(MIA_FOOD, rand).slice(0, cards), shuffled(ZOE_FOOD, rand).slice(0, cards)];
      // Four things to pack, six in the last picnic; always the same number from each tray
      const each = slot === 2 ? 3 : 2;
      return { mode, animal, mia, zoe, order: shuffled([...shuffled(mia, rand).slice(0, each), ...shuffled(zoe, rand).slice(0, each)], rand) };
    }
    const pairs: Array<{ clue: string; answer: string; note: string }> = [];
    if (mode === 'facts') pairs.push(...factList.slice(round * cards, (round + 1) * cards).map((f) => ({ clue: f.prompt, answer: f.answer, note: f.note })));
    while (pairs.length < cards) {
      const e = makeEquation(rand, slot);
      if (!pairs.some((p) => p.answer === String(e.answer))) pairs.push({ clue: e.text, answer: String(e.answer), note: '' });
    }
    return { mode, animal, pairs, zoe: shuffled(pairs.map((p) => p.answer), rand) };
  });
}
