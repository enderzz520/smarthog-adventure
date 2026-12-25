/** Tangram pieces, the fixed pictures and the shape maker. No DOM here: scripts/check-minigames.mjs runs it as is. */
import { shuffled } from '../random';

export type Pt = [number, number];
export type PieceType = 'L' | 'M' | 'S' | 'Q' | 'P';

/** Classic tangram set in "small-triangle leg = 1" units (total area 8). */
export const BASE: Record<PieceType, Pt[]> = {
  L: [[0, 0], [2, 0], [0, 2]],
  M: [[0, 0], [2, 0], [1, 1]],
  S: [[0, 0], [1, 0], [0, 1]],
  Q: [[0, 0], [1, 0], [1, 1], [0, 1]],
  P: [[0, 0], [1, 0], [2, 1], [1, 1]],
};
/** One full tangram set, in tray order. */
export const SET: PieceType[] = ['L', 'L', 'M', 'P', 'Q', 'S', 'S'];

export interface TangramPuzzle {
  name: string;
  icon: string;
  /** Exact solved placement of each piece; the silhouette is drawn as their union, so it is solvable by construction. */
  pieces: Array<{ type: PieceType; pts: Pt[] }>;
}

export const TANGRAM_PUZZLES: TangramPuzzle[] = [
  { name: 'Sailboat', icon: '⛵', pieces: [
    { type: 'L', pts: [[3, 1], [3, 3], [1, 3]] },
    { type: 'L', pts: [[3, 1], [3, 3], [5, 3]] },
    { type: 'M', pts: [[3, 3], [5, 3], [4, 4]] },
    { type: 'P', pts: [[0, 3], [1, 3], [2, 4], [1, 4]] },
    { type: 'Q', pts: [[2, 3], [3, 3], [3, 4], [2, 4]] },
    { type: 'S', pts: [[1, 3], [2, 3], [2, 4]] },
    { type: 'S', pts: [[3, 3], [4, 4], [3, 4]] },
  ] },
  { name: 'House', icon: '🏠', pieces: [
    { type: 'L', pts: [[2, 0], [2, 2], [0, 2]] },
    { type: 'L', pts: [[2, 0], [2, 2], [4, 2]] },
    { type: 'M', pts: [[3, 2], [3, 4], [2, 3]] },
    { type: 'P', pts: [[1, 3], [2, 3], [3, 4], [2, 4]] },
    { type: 'Q', pts: [[1, 2], [2, 2], [2, 3], [1, 3]] },
    { type: 'S', pts: [[2, 2], [3, 2], [2, 3]] },
    { type: 'S', pts: [[1, 3], [2, 4], [1, 4]] },
  ] },
  { name: 'Fish', icon: '🐟', pieces: [
    { type: 'L', pts: [[0, 0], [0, 2], [2, 2]] },
    { type: 'L', pts: [[0, 2], [2, 2], [0, 4]] },
    { type: 'M', pts: [[0, 1], [0, 3], [-1, 2]] },
    { type: 'P', pts: [[-1, 2], [-1, 3], [-2, 4], [-2, 3]] },
    { type: 'Q', pts: [[-2, 1], [-1, 1], [-1, 2], [-2, 2]] },
    { type: 'S', pts: [[-1, 1], [0, 1], [-1, 2]] },
    { type: 'S', pts: [[-1, 2], [0, 3], [-1, 3]] },
  ] },
  { name: 'Rocket', icon: '🚀', pieces: [
    { type: 'L', pts: [[0, 1], [2, 1], [0, 3]] },
    { type: 'L', pts: [[2, 1], [2, 3], [0, 3]] },
    { type: 'M', pts: [[0, 1], [2, 1], [1, 0]] },
    { type: 'P', pts: [[1.5, 4], [1.5, 5], [0.5, 6], [0.5, 5]] },
    { type: 'Q', pts: [[0.5, 3], [1.5, 3], [1.5, 4], [0.5, 4]] },
    { type: 'S', pts: [[0.5, 3], [0.5, 4], [-0.5, 4]] },
    { type: 'S', pts: [[1.5, 3], [1.5, 4], [2.5, 4]] },
  ] },
  { name: 'Turtle', icon: '🐢', pieces: [
    { type: 'L', pts: [[0, 2], [2, 0], [2, 2]] },
    { type: 'L', pts: [[2, 0], [4, 2], [2, 2]] },
    { type: 'M', pts: [[2, 2], [4, 2], [3, 3]] },
    { type: 'P', pts: [[3, 1], [4, 1], [5, 2], [4, 2]] },
    { type: 'Q', pts: [[1, 2], [2, 2], [2, 3], [1, 3]] },
    { type: 'S', pts: [[0, 2], [1, 2], [1, 3]] },
    { type: 'S', pts: [[2, 2], [3, 3], [2, 3]] },
  ] },
  { name: 'Kangaroo', icon: '🦘', pieces: [
    { type: 'L', pts: [[3, 2], [5, 2], [5, 4]] },
    { type: 'L', pts: [[3, 2], [3, 4], [5, 4]] },
    { type: 'M', pts: [[2, 4], [2, 6], [1, 5]] },
    { type: 'P', pts: [[3, 3], [3, 4], [2, 5], [2, 4]] },
    { type: 'Q', pts: [[4, 1], [5, 1], [5, 2], [4, 2]] },
    { type: 'S', pts: [[4, 0], [4, 1], [5, 1]] },
    { type: 'S', pts: [[4, 4], [5, 4], [5, 5]] },
  ] },
  { name: 'Koala', icon: '🐨', pieces: [
    { type: 'L', pts: [[1, 1], [3, 1], [1, 3]] },
    { type: 'L', pts: [[3, 1], [3, 3], [1, 3]] },
    { type: 'M', pts: [[1, 3], [3, 3], [2, 4]] },
    { type: 'P', pts: [[3, 1], [3, 2], [4, 1], [4, 0]] },
    { type: 'Q', pts: [[0, 0], [1, 0], [1, 1], [0, 1]] },
    { type: 'S', pts: [[0, 1], [1, 1], [1, 2]] },
    { type: 'S', pts: [[3, 0], [4, 0], [3, 1]] },
  ] },
  { name: 'Castle', icon: '🏰', pieces: [
    { type: 'L', pts: [[1, 2], [3, 2], [1, 4]] },
    { type: 'L', pts: [[3, 2], [3, 4], [1, 4]] },
    { type: 'M', pts: [[1, 2], [3, 2], [2, 1]] },
    { type: 'P', pts: [[3, 3], [3, 4], [4, 3], [4, 2]] },
    { type: 'Q', pts: [[0, 3], [1, 3], [1, 4], [0, 4]] },
    { type: 'S', pts: [[0, 3], [1, 3], [1, 2]] },
    { type: 'S', pts: [[3, 2], [4, 2], [3, 3]] },
  ] },
];

export const centroid = (pts: Pt[]): Pt => [
  pts.reduce((s, p) => s + p[0], 0) / pts.length,
  pts.reduce((s, p) => s + p[1], 0) / pts.length,
];
const rotate = ([x, y]: Pt, deg: number): Pt => {
  const r = (deg * Math.PI) / 180;
  return [x * Math.cos(r) - y * Math.sin(r), x * Math.sin(r) + y * Math.cos(r)];
};
/** Piece outline centred on its centroid, rotated by deg. */
export function shapeAt(type: PieceType, deg: number): Pt[] {
  const c = centroid(BASE[type]);
  return BASE[type].map((p) => rotate([p[0] - c[0], p[1] - c[1]], deg));
}
export const shapeKey = (pts: Pt[]) =>
  pts.map(([x, y]) => `${(Math.round(x * 100) / 100 + 0).toFixed(2)},${(Math.round(y * 100) / 100 + 0).toFixed(2)}`).sort().join(' ');

/** Rotation (multiple of 45°) that turns the base piece into these solved points, or -1 if impossible (e.g. flipped). */
export function rotationFor(type: PieceType, pts: Pt[]): number {
  const c = centroid(pts);
  const want = shapeKey(pts.map((p) => [p[0] - c[0], p[1] - c[1]] as Pt));
  for (let deg = 0; deg < 360; deg += 45) if (shapeKey(shapeAt(type, deg)) === want) return deg;
  return -1;
}

// ---------- New shapes ----------
// Every square is cut into four by its diagonals (north, east, south, west). Pieces turned by 90° cover whole quarters.

const SIZE = 9;
const quarterId = (x: number, y: number, k: number) => (y * SIZE + x) * 4 + k;
const QUARTER_MID: Pt[] = [[0.5, 0.2], [0.8, 0.5], [0.5, 0.8], [0.2, 0.5]];

/** The quarters inside a piece whose corners are whole numbers, or null when it leaves the board. */
export function quartersOf(pts: Pt[]): number[] | null {
  const [xs, ys] = [pts.map((p) => p[0]), pts.map((p) => p[1])];
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  if (x0 < 0 || y0 < 0 || x1 > SIZE || y1 > SIZE) return null;
  const inside = ([x, y]: Pt) => {
    const sides = pts.map(([ax, ay], i) => {
      const [bx, by] = pts[(i + 1) % pts.length];
      return (bx - ax) * (y - ay) - (by - ay) * (x - ax) > 0;
    });
    return sides.every((s) => s === sides[0]);
  };
  const out: number[] = [];
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) QUARTER_MID.forEach(([mx, my], k) => inside([x + mx, y + my]) && out.push(quarterId(x, y, k)));
  }
  return out;
}

/** The three quarters that share an edge with this one; the first shares a full side of a square, the others half a diagonal. */
function neighbours(id: number): [number, number, number] {
  const [k, cell] = [id % 4, Math.floor(id / 4)];
  const [x, y] = [cell % SIZE, Math.floor(cell / SIZE)];
  const [nx, ny] = [x + [0, 1, 0, -1][k], y + [-1, 0, 1, 0][k]];
  const across = nx < 0 || ny < 0 || nx >= SIZE || ny >= SIZE ? -1 : quarterId(nx, ny, (k + 2) % 4);
  return [across, cell * 4 + ((k + 1) % 4), cell * 4 + ((k + 3) % 4)];
}

/** All ways a piece can lie on the board, as corners and quarters. */
const TURNS = new Map(
  (Object.keys(BASE) as PieceType[]).map((type) => {
    const spots: Array<{ pts: Pt[]; quarters: number[] }> = [];
    const seen = new Set<string>();
    for (let turn = 0; turn < 4; turn++) {
      const base = BASE[type].map(([x, y]) => [[x, y], [-y, x], [-x, -y], [y, -x]][turn] as Pt);
      for (let dy = -2; dy <= SIZE + 2; dy++) {
        for (let dx = -2; dx <= SIZE + 2; dx++) {
          const pts = base.map(([x, y]) => [x + dx, y + dy] as Pt);
          const quarters = quartersOf(pts);
          if (!quarters || seen.has(quarters.join())) continue;
          seen.add(quarters.join());
          spots.push({ pts, quarters });
        }
      }
    }
    return [type, spots] as const;
  })
);

/** Places that keep one square away from the edge */
const INNER = new Map([...TURNS].map(([type, spots]) => [type, spots.filter((s) => s.pts.every(([x, y]) => x >= 1 && y >= 1 && x < SIZE && y < SIZE))]));
const NEXT = Array.from({ length: SIZE * SIZE * 4 }, (_, id) => neighbours(id));

/** How many ways the seven pieces fill this shape, up to `limit`. Swapping two equal pieces is the same way. */
export function countTangram(shape: ReadonlySet<number>, limit = 2): number {
  const bit = new Map([...shape].map((id, i) => [id, i]));
  if (bit.size !== 32) return 0;
  const masks = new Map([...TURNS].map(([type, spots]) => [
    type,
    spots.filter((s) => s.quarters.every((q) => bit.has(q))).map((s) => s.quarters.reduce((m, q) => m | (1 << bit.get(q)!), 0)),
  ]));
  let found = 0;
  const go = (i: number, used: number, from: number) => {
    if (i === SET.length) return void found++;
    const list = masks.get(SET[i])!;
    for (let k = from; k < list.length && found < limit; k++) {
      if (!(list[k] & used)) go(i + 1, used | list[k], SET[i + 1] === SET[i] ? k + 1 : 0);
    }
  };
  go(0, 0, 0);
  return found;
}

const hasHole = (shape: ReadonlySet<number>) => {
  const seen = new Set([0]); // the corner is always empty: shapes keep one square away from the edge
  for (const id of seen) for (const n of NEXT[id]) if (n >= 0 && !shape.has(n)) seen.add(n);
  return seen.size + shape.size !== SIZE * SIZE * 4;
};

/**
 * Lays the seven pieces side to side, so the shape can always be built. Keeps only shapes without holes that can be
 * built in one way: a piece that looks right is right. `touch` = how much of their sides the pieces share;
 * more of it hides the pieces better.
 */
export function makeTangram(touch: [number, number], rand: () => number): TangramPuzzle['pieces'] {
  for (;;) {
    const shape = new Set<number>();
    const pieces: TangramPuzzle['pieces'] = [];
    let shared = 0;
    for (const type of shuffled(SET, rand)) {
      const fits = INNER.get(type)!.flatMap((s) => {
        if (s.quarters.some((q) => shape.has(q))) return [];
        let sides = 0;
        for (const q of s.quarters) NEXT[q].forEach((id, i) => (sides += shape.has(id) ? (i ? 0.7 : 1) : 0));
        return !shape.size || sides >= 1 ? [{ ...s, sides }] : [];
      });
      if (!fits.length) break;
      const { pts, quarters, sides } = fits[Math.floor(rand() * fits.length)];
      quarters.forEach((q) => shape.add(q));
      pieces.push({ type, pts });
      shared += sides;
    }
    if (pieces.length < SET.length || shared < touch[0] || shared > touch[1] || hasHole(shape) || countTangram(shape) !== 1) continue;
    return SET.map((type) => pieces.splice(pieces.findIndex((p) => p.type === type), 1)[0]);
  }
}
