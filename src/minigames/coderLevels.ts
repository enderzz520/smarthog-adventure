/** Path Coder rules, solver and map maker. No DOM here: scripts/check-minigames.mjs runs it as is. */
import { shuffled } from '../random';

export type Dir = 'U' | 'D' | 'L' | 'R';
/** `alt`: on every step, if the way is blocked, go this way instead */
export interface Block { dir: Dir; times: number; alt?: Dir }
/** Grid legend: H hero, C chest, * star, P puddle, K sleeping crab, # rock, . sand */
export interface CoderLevel { grid: string[]; maxBlocks: number; loops: boolean; ifs?: boolean; solution: Block[] }

const DIRS: Dir[] = ['U', 'D', 'L', 'R'];
export const DELTA: Record<Dir, [number, number]> = { U: [0, -1], D: [0, 1], L: [-1, 0], R: [1, 0] };

export const cost = (blocks: Block[]) => blocks.reduce((s, x) => s + 1 + (x.times > 1 ? 1 : 0) + (x.alt ? 1 : 0), 0);
export const repeatsFor = (level: Pick<CoderLevel, 'loops' | 'ifs'>) => (level.ifs ? [2, 3, 5] : level.loops ? [2, 3] : []);

export type Outcome = 'win' | 'bump' | 'puddle' | 'crab' | 'nostars' | 'short';
export interface Step { x: number; y: number; block: number }

const isBlocked = (c: string | undefined) => c === undefined || c === '#' || c === 'P' || c === 'K';

/** The square one step of this block leads to. */
function target(grid: string[], x: number, y: number, { dir, alt }: Block): [number, number] {
  const [nx, ny] = [x + DELTA[dir][0], y + DELTA[dir][1]];
  return alt && isBlocked(grid[ny]?.[nx]) ? [x + DELTA[alt][0], y + DELTA[alt][1]] : [nx, ny];
}

function findStart(grid: string[]): [number, number] {
  const y = grid.findIndex((row) => row.includes('H'));
  return [grid[y].indexOf('H'), y];
}

export function runProgram(level: Pick<CoderLevel, 'grid'>, blocks: Block[]): { steps: Step[]; outcome: Outcome; failBlock: number } {
  const g = level.grid;
  let [x, y] = findStart(g);
  const stars = new Set<string>();
  g.forEach((row, ry) => [...row].forEach((c, rx) => c === '*' && stars.add(`${rx},${ry}`)));
  const steps: Step[] = [];
  for (let i = 0; i < blocks.length; i++) {
    for (let t = 0; t < blocks[i].times; t++) {
      const [nx, ny] = target(g, x, y, blocks[i]);
      const c = g[ny]?.[nx];
      if (c === undefined || c === '#') return { steps, outcome: 'bump', failBlock: i };
      x = nx;
      y = ny;
      steps.push({ x, y, block: i });
      if (c === 'P') return { steps, outcome: 'puddle', failBlock: i };
      if (c === 'K') return { steps, outcome: 'crab', failBlock: i };
      stars.delete(`${x},${y}`);
      if (c === 'C' && stars.size === 0) return { steps, outcome: 'win', failBlock: -1 };
    }
  }
  return { steps, outcome: g[y][x] === 'C' ? 'nostars' : 'short', failBlock: blocks.length - 1 };
}

/** A program with the fewest blocks for this map, or null when there is no way through. */
export function solveCoder(grid: string[], repeats: number[], ifs: boolean): Block[] | null {
  const n = grid.length;
  const starAt = new Map<number, number>();
  grid.forEach((row, y) => [...row].forEach((c, x) => c === '*' && starAt.set(y * n + x, starAt.size)));
  const allStars = (1 << starAt.size) - 1;
  const times = [1, ...repeats];
  const moves: Block[] = DIRS.flatMap((dir) =>
    [undefined, ...(ifs ? DIRS.filter((d) => d !== dir) : [])].flatMap((alt) => times.map((t) => (alt ? { dir, times: t, alt } : { dir, times: t })))
  );
  const [sx, sy] = findStart(grid);
  // Queues by cost: cheapest programs first. A state is a square plus the stars already collected.
  const queues: Array<Array<{ x: number; y: number; got: number; path: Block[] }>> = [[{ x: sx, y: sy, got: 0, path: [] }]];
  const seen = new Set<number>();
  for (let spent = 0; spent < queues.length; spent++) {
    for (const at of queues[spent] ?? []) {
      if (at.got < 0) return at.path;
      const id = (at.y * n + at.x) * (allStars + 1) + at.got;
      if (seen.has(id)) continue;
      seen.add(id);
      for (const move of moves) {
        let { x, y, got } = at;
        for (let t = 0; t < move.times && got >= 0; t++) {
          [x, y] = target(grid, x, y, move);
          if (isBlocked(grid[y]?.[x])) {
            got = -2;
            break;
          }
          const star = starAt.get(y * n + x);
          if (star !== undefined) got |= 1 << star;
          if (grid[y][x] === 'C' && got === allStars) got = -1;
        }
        if (got === -2) continue;
        (queues[spent + cost([move])] ??= []).push({ x, y, got, path: [...at.path, move] });
      }
    }
  }
  return null;
}

export interface CoderSpec { size: number; stars: number; blocked: number; loops: boolean; ifs: boolean; min: number; max: number }

/** Random maps until one has a shortest program of `min` to `max` blocks that needs what the level teaches. */
export function makeCoderLevel({ size, stars, blocked, loops, ifs, min, max }: CoderSpec, rand: () => number): CoderLevel {
  for (;;) {
    const cells = shuffled([...Array(size * size).keys()], rand);
    const put = new Map<number, string>([[cells[0], 'H'], [cells[1], 'C']]);
    cells.slice(2, 2 + stars).forEach((i) => put.set(i, '*'));
    cells.slice(2 + stars, 2 + stars + blocked).forEach((i, k) => put.set(i, '##PK'[k % 4]));
    const grid = Array.from({ length: size }, (_, y) => Array.from({ length: size }, (_, x) => put.get(y * size + x) ?? '.').join(''));
    const solution = solveCoder(grid, repeatsFor({ loops, ifs }), ifs);
    if (!solution || cost(solution) < min || cost(solution) > max) continue;
    if (loops && !solution.some((b) => b.times > 1)) continue;
    // Spare blocks: two, or one with ❓. A map for ❓ blocks cannot be done without them, even with the spare one.
    const maxBlocks = cost(solution) + (ifs ? 1 : 2);
    if (ifs) {
      const plain = solveCoder(grid, repeatsFor({ loops, ifs }), false);
      if (plain && cost(plain) <= maxBlocks) continue;
    }
    return { grid, maxBlocks, loops, ...(ifs ? { ifs } : {}), solution };
  }
}

/** Writes a program as in 'R3 D R5?U': direction, repeats, and where to go when blocked. */
export const parseProgram = (text: string): Block[] =>
  text.split(' ').map((w) => {
    const [, dir, times, alt] = /^([UDLR])(\d?)(?:\?([UDLR]))?$/.exec(w)!;
    return { dir: dir as Dir, times: Number(times || 1), ...(alt ? { alt: alt as Dir } : {}) };
  });

const lv = (grid: string, maxBlocks: number, solution: string, loops = true, ifs = false): CoderLevel => ({
  grid: grid.split('/'), maxBlocks, loops, ...(ifs ? { ifs } : {}), solution: parseProgram(solution),
});

export const CODER_LEVELS: CoderLevel[] = [
  // One step at a time
  lv('...../...../H.*.C/...../.....', 6, 'R R R R', false),
  lv('H.*../...../....C/...../.....', 8, 'R R R R D D', false),
  lv('...../H.P.C/..*../...../.....', 8, 'D R R R U R', false),
  lv('H.#../..#../...*./.K.../....C', 10, 'D R D R R D D R', false),
  // Repeats
  lv('....../....../H..*.C/....../....../......', 4, 'R3 R2'),
  lv('H..*../....../....../...C../....../......', 5, 'R3 D3'),
  lv('H...../###.##/...*../.K..../.....*/....PC', 9, 'R3 D2 R2 D3'),
  lv('H.P.../..P.../..P.../...*../.KK.../.....C', 9, 'D3 R3 R2 D2'),
  lv('*....H/.####./.K..../.####./....../...*.C', 12, 'L3 L2 D3 D2 R3 R2'),
  lv('H.P.../..P.*./....../..KK.*/....../#....C', 11, 'D2 R3 U R2 D3 D'),
  lv('K.#.P./.....#/K#..../..C*.*/P....#/.H#...', 9, 'U2 R R3 L3'),
  lv('#P#.../K...../.#.*.P/..*.##/...C.K/..*#H.', 11, 'U L2 D U3 R D2'),
  lv('..H*#./..KP#./*.#.#P/K...../..C#../.*...#', 12, 'R L3 D2 R D3 U R'),
  // Repeats that look where they are going
  lv('P..../#KC#./...../...../H.#..', 4, 'U5?R', true, true),
  lv('#...#/KH.../.*.##/...../.P.C.', 4, 'D5?R', true, true),
  lv('...#./...../C.*#./.P..#/#K..H', 5, 'L L5?U', true, true),
  lv('#.#../.#.K./H..*P/#..P./C....', 6, 'R3 D5?L', true, true),
  lv('C..P../*...../#..#../P#..../..#HK#/.....K', 6, 'U L L5?U', true, true),
  lv('..P.P#/.H..../KK#.##/..#..*/....../.....C', 7, 'D3?R R5?D', true, true),
  lv('P...../.K..../.#..../##..C#/#K*H.P/.*..#.', 7, 'L3?D R5?U', true, true),
  lv('#.P..#/.K..../.*#..C/.*..#./H..#../.K.P#.', 8, 'R U3?D R5?U', true, true),
  lv('.PP.../##..C./..*K../*#H.../..#.#./..K#.P', 9, 'U L3?D U R5?U', true, true),
  lv('.K.K.../...P.#./..#.##P/...C.../.##..../P.....H/.#*#K.*', 9, 'D L5?U D U5?R', true, true),
  lv('...#.P./.H.K#.K/....#../K.#..../.##**.#/...P.*#/.C...P.', 10, 'D R D5?R R D5?L', true, true),
  lv('..*.#K./..#...C/*.#..../K.#.#.P/#*..P##/.K...HP/P......', 12, 'L3 L5?U U5?R R5?D', true, true),
];
