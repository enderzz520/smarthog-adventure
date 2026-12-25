/**
 * Daily puzzles. Each game has three a day: the main one, then two harder extras. They are worked out from the
 * date and a grade alone, so both iPads show the same ones and nothing about them is saved but "solved".
 * This file has no imports with side effects: scripts/check-minigames.mjs runs it for a whole year.
 */
import { hash32, mulberry32, shuffled } from '../random';
import type { BalancePuzzle } from './balance';
import { makeCoderLevel, type CoderLevel, type CoderSpec } from './coderLevels';
import { PICTURES, type Picture } from './pictures';
import type { StarstruckPuzzle } from './starstruck';
import type { SudokuPuzzle } from './sudoku';
import { makeTangram, type TangramPuzzle } from './tangramShapes';
import { WORDS } from './words';
import type { WheelPuzzle, WheelWord } from './wordwheel';

type Rand = () => number;

/** Grades run from the first step up to the hardest extra. */
export const GRADES = [0, 1, 2, 3, 4] as const;

export const dayNumber = (date: string) => Math.round(Date.parse(`${date}T00:00:00Z`) / 86_400_000);
const randFor = (game: string, date: string, grade: number) => mulberry32(hash32(`${game}:${date}:${grade}`));
const intIn = (rand: Rand, min: number, max: number) => min + Math.floor(rand() * (max - min + 1));

/** Walks a whole list in a mixed order before anything comes back, so entries repeat only after `list.length` days. */
export function pickForDay<T>(list: readonly T[], date: string): T {
  const n = list.length;
  const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
  let step = Math.max(1, Math.round(n * 0.382));
  while (gcd(step, n) !== 1) step++;
  return list[(((dayNumber(date) * step) % n) + n) % n];
}

// ---------- Mini Sudoku ----------

/** Fills every square that has one possible number, or is the only place left for a number. No guessing, so a full grid is the only answer. */
export function solveBySingles(start: number[], size: number, boxR: number, boxC: number): number[] {
  const grid = [...start];
  const units: number[][] = [];
  for (let i = 0; i < size; i++) {
    const at = [...Array(size).keys()];
    units.push(at.map((c) => i * size + c), at.map((r) => r * size + i));
    const [r0, c0] = [Math.floor(i / (size / boxC)) * boxR, (i % (size / boxC)) * boxC];
    units.push(at.map((k) => (r0 + Math.floor(k / boxC)) * size + c0 + (k % boxC)));
  }
  const options = (i: number) => {
    const seen = new Set(units.filter((u) => u.includes(i)).flatMap((u) => u.map((j) => grid[j])));
    return [...Array(size).keys()].map((v) => v + 1).filter((v) => !seen.has(v));
  };
  for (let changed = true; changed; ) {
    changed = false;
    for (let i = 0; i < grid.length; i++) {
      if (grid[i]) continue;
      const can = options(i);
      if (can.length === 1) {
        grid[i] = can[0];
        changed = true;
      }
    }
    for (const unit of units) {
      for (let v = 1; v <= size; v++) {
        if (unit.some((i) => grid[i] === v)) continue;
        const places = unit.filter((i) => !grid[i] && options(i).includes(v));
        if (places.length === 1) {
          grid[places[0]] = v;
          changed = true;
        }
      }
    }
  }
  return grid;
}

const SUDOKU_GRADES = [
  { size: 4, givens: 10 },
  { size: 4, givens: 7 },
  { size: 6, givens: 24 },
  { size: 6, givens: 20 },
  { size: 6, givens: 16 },
] as const;

export function dailySudoku(date: string, grade: number): SudokuPuzzle {
  const rand = randFor('sudoku', date, grade);
  const { size, givens } = SUDOKU_GRADES[grade];
  const boxR = 2;
  const boxC = size === 4 ? 2 : 3;
  // A valid base pattern, then shuffle numbers, rows inside a band, bands, columns inside a stack and stacks
  const lines = (box: number) =>
    shuffled([...Array(size / box).keys()], rand).flatMap((b) => shuffled([...Array(box).keys()], rand).map((k) => b * box + k));
  const [rows, cols, nums] = [lines(boxR), lines(boxC), shuffled([...Array(size).keys()], rand)];
  const sol = rows.flatMap((r) => cols.map((c) => nums[(boxC * (r % boxR) + Math.floor(r / boxR) + c) % size] + 1));

  const puz = [...sol];
  let left = puz.length;
  for (const i of shuffled([...puz.keys()], rand)) {
    if (left === givens) break;
    const was = puz[i];
    puz[i] = 0;
    if (solveBySingles(puz, size, boxR, boxC).includes(0)) puz[i] = was;
    else left--;
  }
  const text = (g: number[]) => Array.from({ length: size }, (_, r) => g.slice(r * size, (r + 1) * size).join(''));
  return { size, boxR, boxC, puz: text(puz), sol: text(sol) };
}

// ---------- Star Garden ----------

/** Every way to put one star in each row, column and patch without two touching; stops after `limit`. */
export function starSolutions(regions: string[], limit = 2): number[][] {
  const n = regions.length;
  const found: number[][] = [];
  const cols: number[] = [];
  const patches = new Set<string>();
  const place = (r: number) => {
    if (found.length >= limit) return;
    if (r === n) {
      found.push([...cols]);
      return;
    }
    for (let c = 0; c < n; c++) {
      const patch = regions[r][c];
      if (cols.includes(c) || patches.has(patch) || (r > 0 && Math.abs(cols[r - 1] - c) < 2)) continue;
      cols.push(c);
      patches.add(patch);
      place(r + 1);
      cols.pop();
      patches.delete(patch);
    }
  };
  place(0);
  return found;
}

/** `smallest`: size of the smallest patch. A patch of one square gives the first star away. */
const STAR_GRADES = [
  { size: 4, smallest: 1 },
  { size: 5, smallest: 1 },
  { size: 5, smallest: 2 },
  { size: 6, smallest: 1 },
  { size: 6, smallest: 2 },
];
const STAR_TITLES = ['Dew Garden', 'Moon Garden', 'Shell Garden', 'Breeze Garden', 'Firefly Garden', 'Pebble Garden', 'Rainbow Garden'];

function growGarden(rand: Rand, { size, smallest }: (typeof STAR_GRADES)[number]): Omit<StarstruckPuzzle, 'title'> {
  for (;;) {
    const sol = shuffled([...Array(size).keys()], rand);
    if (sol.some((c, r) => r > 0 && Math.abs(c - sol[r - 1]) < 2)) continue;
    // One patch grows out of each star until the garden is full
    const patchOf = Array<number>(size * size).fill(-1);
    sol.forEach((c, r) => (patchOf[r * size + c] = r));
    for (let empty = size * size - size; empty > 0; ) {
      const [r, c, way] = [intIn(rand, 0, size - 1), intIn(rand, 0, size - 1), intIn(rand, 0, 3)];
      const [r2, c2] = [r + [1, -1, 0, 0][way], c + [0, 0, 1, -1][way]];
      if (r2 < 0 || c2 < 0 || r2 >= size || c2 >= size) continue;
      const [from, to] = [r2 * size + c2, r * size + c];
      if (patchOf[to] !== -1 || patchOf[from] === -1) continue;
      patchOf[to] = patchOf[from];
      empty--;
    }
    const sizes = sol.map((_, id) => patchOf.filter((p) => p === id).length);
    if (Math.min(...sizes) !== smallest) continue;
    const regions = Array.from({ length: size }, (_, r) => patchOf.slice(r * size, (r + 1) * size).join(''));
    if (starSolutions(regions).length === 1) return { regions, sol };
  }
}

/** 4×4 gardens are few enough that a random one could come back within the month, so they come from a list. */
function smallGardens(): Array<Omit<StarstruckPuzzle, 'title'>> {
  const rand = mulberry32(hash32('small gardens'));
  const byRegions = new Map<string, Omit<StarstruckPuzzle, 'title'>>();
  while (byRegions.size < 100) {
    const garden = growGarden(rand, STAR_GRADES[0]);
    byRegions.set(garden.regions.join(), garden);
  }
  return [...byRegions.values()];
}

export function dailyStars(date: string, grade: number): StarstruckPuzzle {
  const garden = grade === 0 ? pickForDay(smallGardens(), date) : growGarden(randFor('stars', date, grade), STAR_GRADES[grade]);
  return { title: pickForDay(STAR_TITLES, date), ...garden };
}

// ---------- Magic Balance ----------

const range = (min: number, max: number) => Array.from({ length: max - min + 1 }, (_, i) => min + i);
const pairs = (as: number[], bs: number[]) => as.flatMap((a) => bs.map((b) => [a, b] as const));

const BALANCE_GRADES: BalancePuzzle[][] = [
  // Add two numbers
  pairs(range(4, 12), range(3, 9)).map(([a, b]) => ({
    text: `${a} + ${b} = ?`, coef: 1, kidConst: [], other: [a, b], hint: `Start at ${Math.max(a, b)} and hop ${Math.min(a, b)} more.`,
  })),
  // Find the missing part
  pairs(range(3, 12), range(3, 9)).map(([x, a]) => ({
    text: `? + ${a} = ${x + a}`, coef: 1, kidConst: [a], other: [x + a], hint: `Take ${a} off both sides: ${x + a} − ${a} = ?`,
  })),
  // Two equal bags and one more gem
  pairs(range(3, 10), range(1, 6)).map(([x, a]) => ({
    text: `2 × ? + ${a} = ${2 * x + a}`, coef: 2, kidConst: [a], other: [2 * x + a], hint: `Take ${a} off both sides first: ${2 * x + a} − ${a} = ${2 * x}. Then halve it!`,
  })),
  // Three equal bags
  pairs(range(2, 9), range(1, 9)).map(([x, a]) => ({
    text: `3 × ? + ${a} = ${3 * x + a}`, coef: 3, kidConst: [a], other: [3 * x + a], hint: `Take ${a} off both sides first: ${3 * x + a} − ${a} = ${3 * x}. Then share it between 3 bags.`,
  })),
  // Three or four bags, and the other side has to be added up first
  pairs(range(4, 11), range(3, 9)).flatMap(([x, a]) =>
    [3, 4].map((coef) => ({
      text: `${coef} × ? + ${a} = 10 + ${coef * x + a - 10}`, coef, kidConst: [a], other: [10, coef * x + a - 10],
      hint: `Add 10 and ${coef * x + a - 10} first: ${coef * x + a}. Take ${a} off, then share ${coef * x} between ${coef} bags.`,
    }))
  ),
];

export const dailyBalance = (date: string, grade: number): BalancePuzzle => pickForDay(BALANCE_GRADES[grade], date);

// ---------- Word Wheel ----------

const canSpell = (letters: string, word: string) => [...word].every((ch) => letters.includes(ch));
const smallerWords = (base: string) => WORDS.filter((w) => w.word !== base && canSpell(base, w.word));

/** Letter sets with enough words in the bank; words made of the same letters count once. */
function wheelBases(length: number, enough: number): string[] {
  const byLetters = new Map<string, string>();
  for (const { word } of WORDS) {
    const key = [...word].sort().join('');
    if (word.length === length && !byLetters.has(key) && smallerWords(word).length >= enough) byLetters.set(key, word);
  }
  return [...byLetters.values()];
}
const half = (list: string[], k: 0 | 1) => list.filter((_, i) => i % 2 === k);
const [bases4, bases5, bases6] = [wheelBases(4, 3), wheelBases(5, 4), wheelBases(6, 5)];
/** Grades with the same length take different letters, so one day never shows the same wheel twice. */
const WHEEL_GRADES = [
  { bases: bases4, words: 4 },
  { bases: half(bases5, 0), words: 4 },
  { bases: half(bases5, 1), words: 5 },
  { bases: half(bases6, 0), words: 5 },
  { bases: half(bases6, 1), words: 6 },
];
const WHEEL_MAX = 7;

/** Every spot where `word` crosses the board without touching another word side by side. */
function crossings(board: Map<string, string>, word: string): Array<Pick<WheelWord, 'r' | 'c' | 'dir'>> {
  const out: Array<Pick<WheelWord, 'r' | 'c' | 'dir'>> = [];
  const at = (r: number, c: number) => board.get(`${r},${c}`);
  for (const [key, ch] of board) {
    const [r0, c0] = key.split(',').map(Number);
    [...word].forEach((letter, k) => {
      if (letter !== ch) return;
      for (const dir of ['h', 'v'] as const) {
        const [dr, dc] = dir === 'v' ? [1, 0] : [0, 1];
        const [r, c] = [r0 - dr * k, c0 - dc * k];
        if (at(r - dr, c - dc) || at(r + dr * word.length, c + dc * word.length)) continue;
        const fits = [...word].every((l, i) => {
          const [y, x] = [r + dr * i, c + dc * i];
          const there = at(y, x);
          // Two filled squares in a row would mean lying on top of another word
          if (there) return there === l && !(i > 0 && at(y - dr, x - dc));
          return !at(y + dc, x + dr) && !at(y - dc, x - dr);
        });
        if (fits) out.push({ r, c, dir });
      }
    });
  }
  return out;
}

export function dailyWheel(date: string, grade: number): WheelPuzzle {
  const rand = randFor('wheel', date, grade);
  const { bases, words: target } = WHEEL_GRADES[grade];
  const base = pickForDay(bases, date);
  const others = smallerWords(base);
  const clueOf = (word: string) => WORDS.find((w) => w.word === word)!.clue;

  let best: WheelWord[] = [];
  for (let tries = 0; tries < 60 && best.length < target; tries++) {
    const placed: WheelWord[] = [{ word: base, r: 0, c: 0, dir: 'h', clue: clueOf(base) }];
    const board = new Map<string, string>([...base].map((ch, i) => [`0,${i}`, ch]));
    // Longer words first more often than not, so the board is not all three-letter words
    const order = others
      .map((w) => ({ w, rank: rand() - w.word.length * 0.2 }))
      .sort((a, b) => a.rank - b.rank)
      .map(({ w }) => w);
    for (const { word, clue } of order) {
      if (placed.length === target) break;
      const fits = crossings(board, word).filter(({ r, c, dir }) => {
        const keys = [...board.keys()].map((k) => k.split(',').map(Number));
        const rs = [...keys.map((k) => k[0]), r, dir === 'v' ? r + word.length - 1 : r];
        const cs = [...keys.map((k) => k[1]), c, dir === 'h' ? c + word.length - 1 : c];
        return Math.max(...rs) - Math.min(...rs) < WHEEL_MAX && Math.max(...cs) - Math.min(...cs) < WHEEL_MAX;
      });
      if (!fits.length) continue;
      const spot = fits[intIn(rand, 0, fits.length - 1)];
      placed.push({ word, clue, ...spot });
      [...word].forEach((ch, i) => board.set(spot.dir === 'v' ? `${spot.r + i},${spot.c}` : `${spot.r},${spot.c + i}`, ch));
    }
    if (placed.length > best.length) best = placed;
  }
  const [top, side] = [Math.min(...best.map((w) => w.r)), Math.min(...best.map((w) => w.c))];
  const used = new Set(best.map((w) => w.word));
  return {
    theme: '☀️ Word Garden',
    letters: shuffled([...base], rand),
    bonus: others.map((w) => w.word).filter((w) => !used.has(w)),
    words: best.map((w) => ({ ...w, r: w.r - top, c: w.c - side })),
  };
}

// ---------- Path Coder ----------

const CODER_GRADES: CoderSpec[] = [
  { size: 5, stars: 1, blocked: 5, loops: false, ifs: false, min: 5, max: 7 },
  { size: 5, stars: 2, blocked: 5, loops: true, ifs: false, min: 5, max: 7 },
  { size: 6, stars: 2, blocked: 9, loops: true, ifs: false, min: 7, max: 10 },
  { size: 6, stars: 1, blocked: 9, loops: true, ifs: true, min: 5, max: 7 },
  { size: 7, stars: 2, blocked: 14, loops: true, ifs: true, min: 7, max: 10 },
];

export const dailyCoder = (date: string, grade: number): CoderLevel => makeCoderLevel(CODER_GRADES[grade], randFor('coder', date, grade));

// ---------- Tangram ----------

/** How much the pieces touch, and how many are in place at the start. */
const TANGRAM_GRADES: Array<{ touch: [number, number]; placed: number }> = [
  { touch: [7, 8.5], placed: 3 },
  { touch: [7, 8.5], placed: 2 },
  { touch: [7, 8.5], placed: 1 },
  { touch: [7, 8.5], placed: 0 },
  { touch: [8.6, 9.8], placed: 0 },
];

export function dailyTangram(date: string, grade: number): TangramPuzzle & { placed: number } {
  const { touch, placed } = TANGRAM_GRADES[grade];
  return { name: 'Mystery Shape', icon: '✨', pieces: makeTangram(touch, randFor('tangram', date, grade)), placed };
}

// ---------- Jigsaw ----------

/** Columns × rows. Each grade has its own two cuts, so a picture comes back only after all the others, cut the other way. */
const JIGSAW_CUTS: Array<[[number, number], [number, number]]> = [
  [[3, 2], [2, 3]],
  [[3, 3], [4, 2]],
  [[4, 3], [3, 4]],
  [[4, 4], [5, 3]],
  [[5, 4], [4, 5]],
];

export function dailyJigsaw(date: string, grade: number): Picture & { cols: number; rows: number; seed: number } {
  const n = PICTURES.length;
  const day = dayNumber(date);
  const at = (day + grade * Math.floor(n / GRADES.length)) % (n * 2);
  const [cols, rows] = JIGSAW_CUTS[grade][Math.floor(at / n)];
  return { ...shuffled(PICTURES, mulberry32(hash32('pictures')))[at % n], cols, rows, seed: hash32(`jigsaw:${date}:${grade}`) };
}

// ---------- Rhythm ----------

const REEF_PADS = 5;
const threeInARow = (notes: number[]) => notes.some((n, i) => i > 1 && n === notes[i - 1] && n === notes[i - 2]);
/** Every way to start a tune with this many notes */
const tuneStarts = (length: number): number[][] =>
  Array.from({ length: REEF_PADS ** length }, (_, i) => Array.from({ length }, (_, k) => Math.floor(i / REEF_PADS ** k) % REEF_PADS)).filter((t) => !threeInARow(t));

/** Three to seven notes. The first notes go through every combination before one comes back. */
export function dailyTune(date: string, grade: number): number[] {
  const length = 3 + grade;
  const tune = [...pickForDay(shuffled(tuneStarts(Math.min(length, 4)), mulberry32(hash32(`tunes:${grade}`))), date)];
  const rand = randFor('rhythm', date, grade);
  while (tune.length < length) {
    const note = intIn(rand, 0, REEF_PADS - 1);
    if (!threeInARow([...tune.slice(-2), note])) tune.push(note);
  }
  return tune;
}
