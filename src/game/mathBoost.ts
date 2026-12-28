import type { RewardKind } from './GameController';

export type MathOpFamily = 'add' | 'sub' | 'mul' | 'div' | 'mix';

export interface MathBoostSide {
  label: string;
  emoji: string;
  kind: RewardKind;
  // Reward application operator consumed by RunnerScene.applyReward.
  op: 'add' | 'mul' | 'sub';
  value: number;
  positive: boolean;
}

export interface MathBoostGate {
  left: MathBoostSide;
  right: MathBoostSide;
  betterSide: 'left' | 'right';
  opFamily: MathOpFamily;
}

interface BoostPair {
  good: MathBoostSide;
  other: MathBoostSide;
}

const HISTORY_CAP = 40;
const MAX_ATTEMPTS = 48;

const REWARD_KINDS: readonly RewardKind[] = ['squad', 'giant', 'hp', 'power', 'weapon'];
const EMOJI: Record<RewardKind, string> = {
  squad: '👥',
  giant: '⬆️',
  hp: '❤️',
  power: '💥',
  weapon: '🪄',
};

const FAMILIES_AGE4: readonly MathOpFamily[] = ['add', 'mix'];
const FAMILIES_AGE6: readonly MathOpFamily[] = ['add', 'sub', 'mul', 'mix'];
const FAMILIES_AGE8_9: readonly MathOpFamily[] = ['add', 'sub', 'mul', 'div', 'mix'];

/** Times tables by level; level 9 uses them all. */
const TABLES: Record<number, readonly number[]> = { 7: [2, 5, 10], 8: [2, 3, 4, 5, 10] };

/** Levels are named after the island age they are made for. */
const LEVELS = [4, 6, 7, 8, 9, 10];
const MISSES_TO_STEP_DOWN = 2;
const HITS_TO_STEP_UP = 3;

// Precomputed (n, d1, d2) triples for exact same-dividend division (d1 < d2).
function buildDivPairs(maxD1: number, maxD2: number, maxN: number): ReadonlyArray<readonly [number, number, number]> {
  const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
  const out: Array<[number, number, number]> = [];
  for (let d1 = 2; d1 <= maxD1; d1++) {
    for (let d2 = d1 + 1; d2 <= maxD2; d2++) {
      const lcm = (d1 * d2) / gcd(d1, d2);
      for (let k = 1; lcm * k <= maxN; k++) {
        const n = lcm * k;
        if (n / d2 >= 2) out.push([n, d1, d2]);
      }
    }
  }
  return out;
}

const DIV_PAIRS = buildDivPairs(5, 10, 50).filter(
  ([n, d1, d2]) => TABLES[8].includes(d1) && TABLES[8].includes(d2) && n / d1 <= 10
);
const DIV_PAIRS_AGE9 = buildDivPairs(10, 12, 144);

let recentKeys: string[] = [];
let recentKeySet = new Set<string>();
let lastFamily: MathOpFamily | null = null;
let familyQueue: MathOpFamily[] = [];
let rewardQueue: RewardKind[] = [];
let stepsDown = 0;
let missesInARow = 0;
let hitsInARow = 0;

/** Two misses in a row make the next math gates one level easier; three right in a row bring a level back. */
export function recordMathBoostAnswer(ok: boolean): void {
  missesInARow = ok ? 0 : missesInARow + 1;
  hitsInARow = ok ? hitsInARow + 1 : 0;
  if (missesInARow === MISSES_TO_STEP_DOWN) {
    stepsDown = Math.min(stepsDown + 1, LEVELS.length - 1);
    missesInARow = 0;
  } else if (hitsInARow === HITS_TO_STEP_UP) {
    stepsDown = Math.max(stepsDown - 1, 0);
    hitsInARow = 0;
  }
}

function levelFor(age: number): number {
  const own = LEVELS.filter((l) => l <= Math.max(age, LEVELS[0])).length - 1;
  stepsDown = Math.min(stepsDown, own);
  return LEVELS[own - stepsDown];
}

export function resetMathBoostHistory(): void {
  recentKeys = [];
  recentKeySet = new Set<string>();
  lastFamily = null;
  familyQueue = [];
  rewardQueue = [];
}

function randInt(min: number, max: number): number {
  return min + Math.floor(Math.random() * (max - min + 1));
}

function pick<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

/** A factor or divisor from `min` to `max` that this level has learned. */
function tableFactor(age: number, min: number, max: number): number {
  const known = TABLES[age];
  return known ? pick(known.filter((t) => t >= min && t <= max)) : randInt(min, max);
}

function shuffle<T>(items: T[]): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

function fmtSub(a: number, b: number): string {
  return `${a} − ${b}`;
}

function genAnzanChain(age = 7): { label: string; value: number; a: number; b: number; c: number; plusFirst: boolean } {
  if (age >= 9) {
    if (Math.random() < 0.6) {
      const a = randInt(7, 16);
      const b = randInt(4, 12);
      const c = randInt(2, Math.min(9, a + b - 3));
      return { label: `${a} + ${b} − ${c}`, value: a + b - c, a, b, c, plusFirst: true };
    }
    const a = randInt(10, 22);
    const b = randInt(3, Math.min(9, a - 2));
    const c = randInt(3, 12);
    return { label: `${a} − ${b} + ${c}`, value: a - b + c, a, b, c, plusFirst: false };
  }
  if (Math.random() < 0.65) {
    const a = randInt(3, 9);
    const b = randInt(3, 9);
    const c = randInt(1, Math.min(7, a + b - 3));
    return { label: `${a} + ${b} − ${c}`, value: a + b - c, a, b, c, plusFirst: true };
  }
  const a = randInt(5, 9);
  const b = randInt(1, a - 1);
  const c = randInt(2, 7);
  return { label: `${a} − ${b} + ${c}`, value: a - b + c, a, b, c, plusFirst: false };
}

function pairKey(a: string, b: string): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

function recordHistory(key: string, family: MathOpFamily): void {
  if (!recentKeySet.has(key)) {
    recentKeys.push(key);
    recentKeySet.add(key);
    while (recentKeys.length > HISTORY_CAP) {
      const evicted = recentKeys.shift();
      if (evicted !== undefined) recentKeySet.delete(evicted);
    }
  }
  lastFamily = family;
}

function nextFamily(age: number): MathOpFamily {
  const allowed = age <= 4 ? FAMILIES_AGE4 : age <= 7 ? FAMILIES_AGE6 : FAMILIES_AGE8_9;
  familyQueue = familyQueue.filter((f) => allowed.includes(f));
  if (familyQueue.length === 0) {
    familyQueue = shuffle([...allowed]);
    if (familyQueue.length > 1 && familyQueue[0] === lastFamily) {
      const swapIdx = 1 + Math.floor(Math.random() * (familyQueue.length - 1));
      [familyQueue[0], familyQueue[swapIdx]] = [familyQueue[swapIdx], familyQueue[0]];
    }
  } else if (familyQueue[0] === lastFamily) {
    const idx = familyQueue.findIndex((f) => f !== lastFamily);
    if (idx > 0) [familyQueue[0], familyQueue[idx]] = [familyQueue[idx], familyQueue[0]];
  }
  return familyQueue.shift()!;
}

function nextRewardKind(): RewardKind {
  if (rewardQueue.length === 0) {
    rewardQueue = shuffle([...REWARD_KINDS]);
  }
  return rewardQueue.shift()!;
}

function makeExpressionPair(kind: RewardKind, age: number, goodLabel: string, otherLabel: string): BoostPair {
  let goodVal: number;
  let otherVal: number;
  let otherKind: RewardKind = kind;

  switch (kind) {
    case 'squad':
      goodVal = age <= 4 ? 2 : randInt(2, 3);
      otherVal = 1;
      break;
    case 'hp':
      goodVal = age <= 4 ? pick([20, 25]) : pick([20, 25, 30, 35]);
      otherVal = goodVal >= 25 ? pick([10, 15]) : 10;
      break;
    case 'power':
      goodVal = age <= 4 ? pick([20, 25]) : pick([20, 25, 30, 35]);
      otherVal = goodVal >= 25 ? pick([10, 15]) : 10;
      break;
    case 'giant':
    case 'weapon':
      // Value 2 > 1 satisfies strict reward superiority; RunnerScene clamps sizeLevel & increments wandLevel by 1.
      goodVal = 2;
      otherKind = 'squad';
      otherVal = 1;
      break;
  }

  return {
    good: { label: goodLabel, emoji: EMOJI[kind], kind, op: 'add', value: goodVal, positive: true },
    other: { label: otherLabel, emoji: EMOJI[otherKind], kind: otherKind, op: 'add', value: otherVal, positive: true },
  };
}

function directPair(
  kind: RewardKind,
  goodVal: number,
  otherVal: number,
  otherOp: 'add' | 'sub',
  unit = ''
): BoostPair {
  const otherSign = otherOp === 'sub' ? '−' : '+';
  return {
    good: { label: `+${goodVal}${unit}`, emoji: EMOJI[kind], kind, op: 'add', value: goodVal, positive: true },
    other: {
      label: `${otherSign}${otherVal}${unit}`,
      emoji: EMOJI[kind],
      kind,
      op: otherOp,
      value: otherVal,
      positive: otherOp === 'add',
    },
  };
}

function squadMulPair(age = 7): BoostPair {
  const combos: ReadonlyArray<readonly [number, number, 'add' | 'sub']> = age >= 9
    ? [
        [2, 1, 'add'],
        [2, 1, 'sub'],
        [3, 1, 'add'],
        [3, 2, 'add'],
        [4, 2, 'add'],
        [4, 1, 'sub'],
      ]
    : age <= 7
    ? [
        [2, 1, 'add'],
        [2, 1, 'sub'],
      ]
    : [
        [2, 1, 'add'],
        [2, 1, 'sub'],
        [3, 1, 'add'],
        [3, 1, 'sub'],
        [3, 2, 'add'],
      ];
  const [mult, otherVal, otherOp] = pick(combos);
  const otherSign = otherOp === 'sub' ? '−' : '+';
  return {
    good: { label: `×${mult}`, emoji: EMOJI.squad, kind: 'squad', op: 'mul', value: mult, positive: true },
    other: {
      label: `${otherSign}${otherVal}`,
      emoji: EMOJI.squad,
      kind: 'squad',
      op: otherOp,
      value: otherVal,
      positive: otherOp === 'add',
    },
  };
}

function genAdd(age: number, kind: RewardKind): BoostPair {
  if (age <= 4) {
    const a = randInt(1, 5);
    const b = randInt(Math.max(1, 3 - a), 10 - a);
    const goodSum = a + b;
    const c = randInt(1, goodSum - 2);
    const d = randInt(1, goodSum - 1 - c);
    return makeExpressionPair(kind, age, `${a} + ${b}`, `${c} + ${d}`);
  }
  if (age <= 6) {
    if (Math.random() < 0.5) {
      const a = randInt(4, 12);
      const b1 = randInt(3, Math.min(9, 20 - a));
      const b2 = randInt(1, b1 - 1);
      return makeExpressionPair(kind, age, `${a} + ${b1}`, `${a} + ${b2}`);
    }
    const a = randInt(5, 13);
    const b = randInt(3, Math.min(9, 20 - a));
    const goodSum = a + b;
    const otherSum = randInt(Math.max(4, goodSum - 6), goodSum - 1);
    const c = randInt(2, Math.min(12, otherSum - 2));
    const d = otherSum - c;
    return makeExpressionPair(kind, age, `${a} + ${b}`, `${c} + ${d}`);
  }
  if (age >= 9) {
    if (Math.random() < 0.34) {
      const ch = genAnzanChain(age);
      if (ch.plusFirst && ch.b - ch.c >= 3 && Math.random() < 0.5) {
        const d = randInt(1, ch.b - ch.c - 1);
        return makeExpressionPair(kind, age, ch.label, `${ch.a} + ${d}`);
      }
      if (ch.value >= 8 && Math.random() < 0.55) {
        const otherSum = randInt(5, ch.value - 2);
        const x = randInt(2, otherSum - 2);
        return makeExpressionPair(kind, age, ch.label, `${x} + ${otherSum - x}`);
      }
      const goodSum = ch.value + randInt(3, 9);
      const x = randInt(Math.max(4, Math.floor(goodSum / 2) - 4), Math.min(18, goodSum - 4));
      return makeExpressionPair(kind, age, `${x} + ${goodSum - x}`, ch.label);
    }
    if (Math.random() < 0.5) {
      const a = randInt(18, 68);
      const b1 = randInt(9, 27);
      const b2 = randInt(3, b1 - 3);
      return makeExpressionPair(kind, age, `${a} + ${b1}`, `${a} + ${b2}`);
    }
    const a = randInt(21, 64);
    const b = randInt(11, 29);
    const goodSum = a + b;
    const otherSum = randInt(Math.max(18, goodSum - 18), goodSum - 3);
    const c = randInt(8, Math.min(a + 10, otherSum - 6));
    return makeExpressionPair(kind, age, `${a} + ${b}`, `${c} + ${otherSum - c}`);
  }
  if (Math.random() < 0.3) {
    const ch = genAnzanChain(age);
    if (ch.plusFirst && ch.b - ch.c >= 2 && Math.random() < 0.55) {
      const d = randInt(1, ch.b - ch.c - 1);
      return makeExpressionPair(kind, age, ch.label, `${ch.a} + ${d}`);
    }
    if (ch.value >= 5 && Math.random() < 0.6) {
      const otherSum = randInt(3, ch.value - 1);
      const x = randInt(1, otherSum - 1);
      return makeExpressionPair(kind, age, ch.label, `${x} + ${otherSum - x}`);
    }
    const goodSum = ch.value + randInt(2, 6);
    const x = randInt(Math.max(2, Math.floor(goodSum / 2) - 2), Math.min(9, goodSum - 2));
    return makeExpressionPair(kind, age, `${x} + ${goodSum - x}`, ch.label);
  }
  if (Math.random() < 0.5) {
    const a = randInt(8, 35);
    const b1 = randInt(5, 14);
    const b2 = randInt(2, b1 - 2);
    return makeExpressionPair(kind, age, `${a} + ${b1}`, `${a} + ${b2}`);
  }
  const a = randInt(9, 32);
  const b = randInt(5, 14);
  const goodSum = a + b;
  const otherSum = randInt(Math.max(8, goodSum - 12), goodSum - 2);
  const c = randInt(4, otherSum - 3);
  const d = otherSum - c;
  return makeExpressionPair(kind, age, `${a} + ${b}`, `${c} + ${d}`);
}

function genSub(age: number, kind: RewardKind): BoostPair {
  if (age <= 6) {
    if (Math.random() < 0.5) {
      const m = randInt(9, 20);
      const s2 = randInt(3, m - 2);
      const s1 = randInt(1, s2 - 1);
      return makeExpressionPair(kind, age, fmtSub(m, s1), fmtSub(m, s2));
    }
    const m1 = randInt(10, 20);
    const s1 = randInt(1, m1 - 4);
    const goodDiff = m1 - s1;
    const otherDiff = randInt(Math.max(2, goodDiff - 6), goodDiff - 1);
    const m2 = randInt(otherDiff + 2, 20);
    return makeExpressionPair(kind, age, fmtSub(m1, s1), fmtSub(m2, m2 - otherDiff));
  }
  if (age >= 9) {
    if (Math.random() < 0.35) {
      if (Math.random() < 0.55) {
        const m = pick([30, 40, 50, 60, 80, 100]);
        const s2 = randInt(Math.floor(m * 0.35), m - 10);
        const s1 = randInt(Math.max(4, Math.floor(m * 0.12)), s2 - 4);
        return makeExpressionPair(kind, age, fmtSub(m, s1), fmtSub(m, s2));
      }
      const ch = genAnzanChain(age);
      if (ch.value >= 8 && Math.random() < 0.55) {
        const other = randInt(4, ch.value - 2);
        const m = other + randInt(6, 20);
        return makeExpressionPair(kind, age, ch.label, fmtSub(m, m - other));
      }
      const good = ch.value + randInt(3, 9);
      const m = good + randInt(6, 20);
      return makeExpressionPair(kind, age, fmtSub(m, m - good), ch.label);
    }
    if (Math.random() < 0.5) {
      const m = randInt(35, 95);
      const s2 = randInt(14, Math.min(42, m - 8));
      const s1 = randInt(6, s2 - 3);
      return makeExpressionPair(kind, age, fmtSub(m, s1), fmtSub(m, s2));
    }
    const m1 = randInt(42, 96);
    const s1 = randInt(11, Math.min(34, m1 - 12));
    const goodDiff = m1 - s1;
    const otherDiff = randInt(Math.max(6, goodDiff - 18), goodDiff - 3);
    const m2 = randInt(otherDiff + 11, 95);
    return makeExpressionPair(kind, age, fmtSub(m1, s1), fmtSub(m2, m2 - otherDiff));
  }
  if (Math.random() < 0.32) {
    if (Math.random() < 0.55) {
      // Round-anchor complement subtraction (e.g. 20 − 7 vs 20 − 12).
      const m = pick([20, 30, 40]);
      const s2 = randInt(Math.floor(m * 0.4), m - 4);
      const s1 = randInt(2, s2 - 2);
      return makeExpressionPair(kind, age, fmtSub(m, s1), fmtSub(m, s2));
    }
    const ch = genAnzanChain(age);
    if (ch.value >= 5 && Math.random() < 0.6) {
      const other = randInt(2, ch.value - 2);
      const m = other + randInt(3, 12);
      return makeExpressionPair(kind, age, ch.label, fmtSub(m, m - other));
    }
    const good = ch.value + randInt(2, 7);
    const m = good + randInt(3, 12);
    return makeExpressionPair(kind, age, fmtSub(m, m - good), ch.label);
  }
  if (Math.random() < 0.5) {
    const m = randInt(16, 48);
    const s2 = randInt(8, Math.min(24, m - 3));
    const s1 = randInt(3, s2 - 2);
    return makeExpressionPair(kind, age, fmtSub(m, s1), fmtSub(m, s2));
  }
  const m1 = randInt(20, 48);
  const s1 = randInt(4, Math.min(18, m1 - 5));
  const goodDiff = m1 - s1;
  const otherDiff = randInt(Math.max(3, goodDiff - 14), goodDiff - 2);
  const m2 = randInt(otherDiff + 4, 46);
  return makeExpressionPair(kind, age, fmtSub(m1, s1), fmtSub(m2, m2 - otherDiff));
}

function genMul(age: number, kind: RewardKind): BoostPair {
  if (Math.random() < 0.2) return squadMulPair(age);

  if (age <= 6) {
    const mode = randInt(0, 2);
    if (mode === 0) {
      const n = randInt(3, 9);
      return makeExpressionPair(kind, age, `2 × ${n}`, `2 + ${n}`);
    }
    if (mode === 1) {
      const n = randInt(2, 6);
      return makeExpressionPair(kind, age, `5 × ${n}`, `5 + ${n}`);
    }
    const a = randInt(3, 9);
    const b = randInt(1, a - 1);
    return makeExpressionPair(kind, age, `2 × ${a}`, `2 × ${b}`);
  }

  const maxF = age >= 9 ? 12 : 10;
  const minF = age >= 9 ? 4 : 3;
  const mode = randInt(0, 2);
  if (mode === 0) {
    const a = tableFactor(age, age >= 9 ? 3 : 2, maxF);
    const b1 = randInt(age >= 9 ? 5 : 4, maxF);
    const b2 = randInt(2, b1 - 1);
    return Math.random() < 0.5
      ? makeExpressionPair(kind, age, `${a} × ${b1}`, `${a} × ${b2}`)
      : makeExpressionPair(kind, age, `${b1} × ${a}`, `${b2} × ${a}`);
  }
  if (mode === 1) {
    const a = tableFactor(age, age >= 9 ? minF : 2, maxF);
    const b = randInt(minF, maxF);
    return makeExpressionPair(kind, age, `${a} × ${b}`, `${a} + ${b}`);
  }
  const a = tableFactor(age, age >= 9 ? minF : 2, maxF);
  const b = randInt(minF, maxF);
  const goodProd = a * b;
  const maxGap = age >= 9 ? 24 : 18;
  let c = tableFactor(age, age >= 9 ? 3 : 2, maxF);
  let d = randInt(age >= 9 ? 3 : 2, maxF);
  while (c * d >= goodProd || goodProd - c * d > maxGap) {
    c = tableFactor(age, age >= 9 ? 3 : 2, maxF);
    d = randInt(age >= 9 ? 3 : 2, maxF);
  }
  return makeExpressionPair(kind, age, `${a} × ${b}`, `${c} × ${d}`);
}

function genDiv(age: number, kind: RewardKind): BoostPair {
  const mode = randInt(0, 2);
  if (mode === 0) {
    const [n, d1, d2] = pick(age >= 9 ? DIV_PAIRS_AGE9 : DIV_PAIRS);
    return makeExpressionPair(kind, age, `${n} ÷ ${d1}`, `${n} ÷ ${d2}`);
  }
  const maxD = age >= 9 ? 12 : 10;
  const maxQ = age >= 9 ? 12 : 10;
  if (mode === 1) {
    const d = tableFactor(age, age >= 9 ? 3 : 2, maxD);
    const q1 = randInt(age >= 9 ? 6 : 4, maxQ);
    const q2 = randInt(2, q1 - 1);
    return makeExpressionPair(kind, age, `${q1 * d} ÷ ${d}`, `${q2 * d} ÷ ${d}`);
  }
  const d1 = tableFactor(age, age >= 9 ? 3 : 2, maxD);
  const q1 = randInt(age >= 9 ? 6 : 4, maxQ);
  const d2 = tableFactor(age, age >= 9 ? 3 : 2, maxD);
  const q2 = randInt(2, q1 - 1);
  return makeExpressionPair(kind, age, `${q1 * d1} ÷ ${d1}`, `${q2 * d2} ÷ ${d2}`);
}

function genMix(age: number, kind: RewardKind): BoostPair {
  if (age <= 4) {
    const bucket = randInt(0, 2);
    if (bucket === 0) {
      const g = randInt(2, 4);
      const o = randInt(1, g - 1);
      return directPair('squad', g, o, 'add');
    }
    if (bucket === 1) {
      const g = pick([15, 20, 25, 30, 35]);
      const o = pick([5, 10, 15, 20, 25].filter((v) => v < g));
      return directPair('hp', g, o, 'add');
    }
    const g = pick([15, 20, 25, 30, 35]);
    const o = pick([5, 10, 15, 20, 25].filter((v) => v < g));
    return directPair('power', g, o, 'add', '%');
  }

  if (age <= 6) {
    const bucket = randInt(0, 2);
    if (bucket === 0) {
      const g = randInt(2, 4);
      const o = randInt(1, Math.min(2, g - 1));
      return directPair('squad', g, o, 'sub');
    }
    if (bucket === 1) {
      const g = pick([20, 25, 30]);
      const o = pick([5, 10, 15]);
      return directPair('power', g, o, 'sub', '%');
    }
    const g = pick([20, 25, 30]);
    const o = pick([10, 15]);
    return directPair('hp', g, o, 'add');
  }

  // Level 7 has no division yet, so it skips modes 0 and 1.
  const mode = randInt(age <= 7 ? 2 : 0, 4);
  if (mode === 4) {
    // Anzan 3-step chain vs × or ÷ (either direction).
    const ch = genAnzanChain(age);
    const maxD = age >= 9 ? 12 : 6;
    const maxQ = age >= 9 ? 12 : 9;
    if (age >= 8 && Math.random() < 0.5) {
      const d = tableFactor(age, 2, maxD);
      const q = ch.value >= 4 && Math.random() < 0.55
        ? randInt(2, Math.min(maxQ, ch.value - 1))
        : Math.min(maxQ, ch.value + randInt(2, 5));
      if (q === ch.value) {
        return makeExpressionPair(kind, age, ch.label, `${(q - 1) * d} ÷ ${d}`);
      }
      return q < ch.value
        ? makeExpressionPair(kind, age, ch.label, `${q * d} ÷ ${d}`)
        : makeExpressionPair(kind, age, `${q * d} ÷ ${d}`, ch.label);
    }
    if (ch.value >= 8 && Math.random() < 0.5) {
      const a = 2;
      const b = randInt(2, Math.min(age >= 9 ? 10 : 6, Math.floor((ch.value - 1) / 2)));
      return makeExpressionPair(kind, age, ch.label, `${a} × ${b}`);
    }
    const a = tableFactor(age, age >= 9 ? 3 : 2, age >= 9 ? 8 : 5);
    const minB = Math.max(2, Math.floor(ch.value / a) + 1);
    const maxB = Math.min(age >= 9 ? 12 : 9, minB + 2);
    if (minB <= maxB) {
      const b = randInt(minB, maxB);
      return makeExpressionPair(kind, age, `${a} × ${b}`, ch.label);
    }
    return makeExpressionPair(kind, age, `${ch.value + randInt(2, 6)}`, ch.label);
  }
  if (mode === 0) {
    // Multiplication vs division (either direction).
    const maxD = age >= 9 ? 12 : 6;
    const maxQ = age >= 9 ? 12 : 9;
    if (Math.random() < 0.6) {
      const a = tableFactor(age, age >= 9 ? 3 : 2, age >= 9 ? 10 : 6);
      const b = randInt(3, age >= 9 ? 12 : 7);
      const d = tableFactor(age, 2, maxD);
      const q = randInt(2, Math.min(maxQ, a * b - 1));
      return makeExpressionPair(kind, age, `${a} × ${b}`, `${q * d} ÷ ${d}`);
    }
    const d = tableFactor(age, 2, maxD);
    const q = randInt(age >= 9 ? 9 : 7, maxQ);
    const a = randInt(2, 3);
    const b = randInt(2, Math.floor((q - 1) / a));
    return makeExpressionPair(kind, age, `${q * d} ÷ ${d}`, `${a} × ${b}`);
  }
  if (mode === 1) {
    // Division vs addition (either direction).
    if (Math.random() < 0.5) {
      const d = tableFactor(age, 2, 6);
      const q = randInt(4, 10);
      const x = randInt(1, q - 2);
      const y = randInt(1, q - 1 - x);
      return makeExpressionPair(kind, age, `${q * d} ÷ ${d}`, `${x} + ${y}`);
    }
    const d = tableFactor(age, 2, 6);
    const q = randInt(2, 6);
    const a = randInt(q, q + 4);
    const b = randInt(1, 5);
    return makeExpressionPair(kind, age, `${a} + ${b}`, `${q * d} ÷ ${d}`);
  }
  if (mode === 2) {
    // Multiplication vs subtraction (either direction).
    if (Math.random() < 0.5) {
      const a = tableFactor(age, 2, 5);
      const b = randInt(3, 6);
      const other = randInt(2, a * b - 2);
      const m = other + randInt(3, 12);
      return makeExpressionPair(kind, age, `${a} × ${b}`, fmtSub(m, m - other));
    }
    const a = tableFactor(age, 2, 4);
    const b = randInt(2, 4);
    const good = a * b + randInt(2, 8);
    const m = good + randInt(3, 12);
    return makeExpressionPair(kind, age, fmtSub(m, m - good), `${a} × ${b}`);
  }
  // Direct positive vs negative modifiers.
  if (Math.random() < 0.5) {
    const g = randInt(2, 5);
    const o = randInt(1, Math.min(2, g - 1));
    return directPair('squad', g, o, 'sub');
  }
  const g = pick([20, 25, 30, 35, 40]);
  const o = pick([5, 10, 15]);
  return directPair('power', g, o, 'sub', '%');
}

/** Year 5: three-digit sums, and two-digit numbers times and divided by one digit. The two sides are always close. */
function genYear5(family: 'add' | 'sub' | 'mul' | 'div', kind: RewardKind): BoostPair {
  const near = randInt(1, 4);
  if (family === 'add' || family === 'sub') {
    const a = randInt(24, 68) * 10 + randInt(0, 9);
    const b = randInt(65, 185);
    const c = b - near * 10;
    return family === 'add'
      ? makeExpressionPair(kind, 10, `${a} + ${b}`, `${a + randInt(-5, 5)} + ${c}`)
      : makeExpressionPair(kind, 10, fmtSub(a, c), fmtSub(a + randInt(-5, 5), b));
  }
  const d = randInt(3, 9);
  const q = randInt(13, 25);
  return family === 'mul'
    ? makeExpressionPair(kind, 10, `${q} × ${d}`, `${q - near} × ${d}`)
    : makeExpressionPair(kind, 10, `${q * d} ÷ ${d}`, `${(q - near) * d} ÷ ${d}`);
}

function generateForFamily(age: number, family: MathOpFamily, kind: RewardKind): BoostPair {
  // The rest of level 10 is level 9, so quick facts stay in practice
  if (age >= 10 && family !== 'mix' && Math.random() < 0.6) return genYear5(family, kind);
  switch (family) {
    case 'add':
      return genAdd(age, kind);
    case 'sub':
      return genSub(age, kind);
    case 'mul':
      return genMul(age, kind);
    case 'div':
      return genDiv(age, kind);
    case 'mix':
      return genMix(age, kind);
  }
}

export function createMathBoostGate(islandAge: number, _bonusIndex: number): MathBoostGate {
  const age = levelFor(islandAge);
  const family = nextFamily(age);
  const kind = nextRewardKind();
  let pair: BoostPair | null = null;
  let key = '';

  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const candidate = generateForFamily(age, family, kind);
    const k = pairKey(candidate.good.label, candidate.other.label);
    pair = candidate;
    key = k;
    if (!recentKeySet.has(k)) break;
  }

  const chosen = pair!;
  recordHistory(key, family);

  const goodOnLeft = Math.random() < 0.5;
  return goodOnLeft
    ? { left: chosen.good, right: chosen.other, betterSide: 'left', opFamily: family }
    : { left: chosen.other, right: chosen.good, betterSide: 'right', opFamily: family };
}

/** What a side comes to, from left to right as the generators write it; `×2` and `+1` alone work on the buddies she has. */
function sum(label: string, buddies: number): { text: string; value: number } {
  const text = /^[+−×]\d+$/.test(label) ? `${buddies} ${label[0]} ${label.slice(1)}` : label;
  const [first, ...rest] = text.split(' ');
  let value = Number(first);
  for (let i = 0; i < rest.length; i += 2) {
    const n = Number(rest[i + 1]);
    value = rest[i] === '+' ? value + n : rest[i] === '−' ? value - n : rest[i] === '×' ? value * n : value / n;
  }
  return { text: rest.length ? `${text} = ${value}` : text, value };
}

/** Both sides worked out: "9 + 13 = 22" and "7 + 7 = 14". With one buddy ×2 and +1 are the same. */
export function compareSides(gate: MathBoostGate, buddies: number): { good: string; less: string; same: boolean } {
  const [a, b] = gate.betterSide === 'left' ? [gate.left, gate.right] : [gate.right, gate.left];
  // Plain "+3" and "−1" are compared as they are; only next to a × does it matter how many buddies there are
  if (/^[+−]/.test(a.label)) return { good: a.label, less: b.label, same: false };
  const [good, less] = [sum(a.label, buddies), sum(b.label, buddies)];
  return { good: good.text, less: less.text, same: good.value === less.value };
}
