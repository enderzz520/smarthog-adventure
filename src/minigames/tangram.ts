import { playNote, playSfx } from '../audio';
import { el } from '../ui/dom';
import { celebrate, createScope, gameShell, levelChips, starText, svg, type GameCtx, type GameView } from './types';

type Pt = [number, number];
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

const centroid = (pts: Pt[]): Pt => [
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
const key = (pts: Pt[]) =>
  pts.map(([x, y]) => `${(Math.round(x * 100) / 100 + 0).toFixed(2)},${(Math.round(y * 100) / 100 + 0).toFixed(2)}`).sort().join(' ');

/** Rotation (multiple of 45°) that turns the base piece into these solved points, or -1 if impossible (e.g. flipped). */
export function rotationFor(type: PieceType, pts: Pt[]): number {
  const c = centroid(pts);
  const want = key(pts.map((p) => [p[0] - c[0], p[1] - c[1]] as Pt));
  for (let deg = 0; deg < 360; deg += 45) if (key(shapeAt(type, deg)) === want) return deg;
  return -1;
}

const COLORS = ['#f87171', '#60a5fa', '#facc15', '#a78bfa', '#4ade80', '#fb923c', '#2dd4bf'];
const TRAY: Pt[] = [[10.4, 2], [13.6, 2], [16, 1.6], [10.6, 5.4], [13.4, 5.4], [15.9, 4.8], [15.9, 7.4]];
const SNAP_DIST = 0.8;
const pointsAttr = (pts: Pt[]) => pts.map((p) => p.join(',')).join(' ');

interface Slot { type: PieceType; rot: number; x: number; y: number; pts: Pt[]; filled: boolean }
interface Piece { type: PieceType; rot: number; x: number; y: number; g: SVGGElement; locked: boolean }

export function renderTangram(ctx: GameCtx): GameView {
  const scope = createScope();
  const shell = gameShell('🧩', 'Tangram Island Builder', ctx.back);
  let level = Math.min(ctx.levelsDone().length, TANGRAM_PUZZLES.length - 1);
  let freeMilestone = false;
  let hints = 0;
  let selected: Piece | null = null;
  let pieces: Piece[] = [];
  let slots: Slot[] = [];

  const board = svg('svg', { viewBox: '0 0 17.6 9', class: 'mg-tangram-board', role: 'img' });
  const targetLayer = svg('g');
  const hintLayer = svg('g');
  const pieceLayer = svg('g');
  const fx = svg('g', { class: 'mg-sparkles' });
  board.append(
    svg('rect', { x: 9, y: 0.2, width: 8.4, height: 8.6, rx: 0.5, class: 'mg-tray' }),
    targetLayer, hintLayer, pieceLayer, fx
  );
  shell.body.append(board);

  const toSvg = (e: PointerEvent): Pt => {
    const m = board.getScreenCTM();
    if (!m) return [0, 0];
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    return [p.x, p.y];
  };
  const place = (p: Piece) => p.g.setAttribute('transform', `translate(${p.x} ${p.y}) rotate(${p.rot})`);

  function trySnap(p: Piece): void {
    if (level < 0) return;
    const shapeKey = key(shapeAt(p.type, p.rot));
    const slot = slots.find(
      (s) => !s.filled && s.type === p.type && Math.hypot(s.x - p.x, s.y - p.y) < SNAP_DIST && key(shapeAt(s.type, s.rot)) === shapeKey
    );
    if (!slot) return;
    slot.filled = true;
    Object.assign(p, { x: slot.x, y: slot.y, locked: true });
    p.g.classList.add('is-locked');
    place(p);
    playNote(659.25, 0.16, 'triangle', ctx.muted);
    if (slots.every((s) => s.filled)) solved();
  }

  function solved(): void {
    const stars = hints === 0 ? 3 : 2;
    const puzzle = TANGRAM_PUZZLES[level];
    const coins = ctx.complete(level, stars, `${puzzle.icon} ${puzzle.name} Builder`);
    playSfx('victory', ctx.muted);
    shell.status.textContent = `You built the ${puzzle.name}! ${starText(stars)}`;
    sparkle();
    celebrate(shell.root, scope, `${puzzle.icon} ${puzzle.name} complete!`, coins);
    drawChips();
  }

  function sparkle(): void {
    if (ctx.reducedMotion) return;
    fx.replaceChildren(
      ...Array.from({ length: 14 }, (_, i) =>
        svg('text', { x: 1 + ((i * 37) % 70) / 10, y: 1 + ((i * 53) % 70) / 10, 'font-size': 0.8, class: 'mg-sparkle' })
      )
    );
    fx.querySelectorAll('text').forEach((t) => (t.textContent = '✨'));
    scope.timeout(() => fx.replaceChildren(), 1800);
  }

  function makePiece(type: PieceType, i: number, x: number, y: number, rot: number): Piece {
    const g = svg('g', { class: 'mg-piece', tabindex: 0, 'aria-label': `${type} piece` });
    g.append(
      svg('circle', { r: 0.75, class: 'mg-piece-hit' }),
      svg('polygon', { points: pointsAttr(shapeAt(type, 0)), fill: COLORS[i], class: 'mg-piece-shape' })
    );
    const piece: Piece = { type, rot, x, y, g, locked: false };
    let drag: { id: number; dx: number; dy: number; sx: number; sy: number; moved: boolean } | null = null;
    g.addEventListener('pointerdown', (e) => {
      if (piece.locked) return;
      e.preventDefault();
      g.setPointerCapture(e.pointerId);
      select(piece);
      pieceLayer.append(g);
      const [px, py] = toSvg(e);
      drag = { id: e.pointerId, dx: px - piece.x, dy: py - piece.y, sx: e.clientX, sy: e.clientY, moved: false };
    });
    g.addEventListener('pointermove', (e) => {
      if (!drag || drag.id !== e.pointerId) return;
      if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 8) drag.moved = true;
      const [px, py] = toSvg(e);
      piece.x = Math.min(17.2, Math.max(0.3, px - drag.dx));
      piece.y = Math.min(8.7, Math.max(0.3, py - drag.dy));
      place(piece);
    });
    const end = (e: PointerEvent) => {
      if (!drag || drag.id !== e.pointerId) return;
      const tap = !drag.moved && e.type === 'pointerup';
      drag = null;
      if (tap) rotateSelected();
      else trySnap(piece);
    };
    g.addEventListener('pointerup', end);
    g.addEventListener('pointercancel', end);
    place(piece);
    pieceLayer.append(g);
    return piece;
  }

  function select(p: Piece): void {
    selected?.g.classList.remove('is-selected');
    selected = p;
    p.g.classList.add('is-selected');
  }

  function rotateSelected(): void {
    if (!selected || selected.locked) {
      shell.status.textContent = 'Tap a piece first, then spin it ↻';
      return;
    }
    selected.rot = (selected.rot + 45) % 360;
    place(selected);
    playSfx('click', ctx.muted);
    trySnap(selected);
  }

  function showHint(): void {
    const slot = slots.find((s) => !s.filled);
    if (!slot) return;
    hints++;
    const poly = svg('polygon', { points: pointsAttr(slot.pts), class: 'mg-ghost' });
    hintLayer.replaceChildren(poly);
    const match = pieces.find((p) => !p.locked && p.type === slot.type);
    match?.g.classList.add('is-hinted');
    if (match) select(match);
    shell.status.textContent = '💡 The glowing piece fits the dotted spot. Spin it until it matches!';
    scope.timeout(() => {
      hintLayer.replaceChildren();
      match?.g.classList.remove('is-hinted');
    }, 3200);
  }

  function load(index: number): void {
    level = index;
    hints = 0;
    selected = null;
    targetLayer.replaceChildren();
    hintLayer.replaceChildren();
    pieceLayer.replaceChildren();
    fx.replaceChildren();
    slots = [];
    if (index >= 0) {
      const puzzle = TANGRAM_PUZZLES[index];
      const all = puzzle.pieces.flatMap((p) => p.pts);
      const minX = Math.min(...all.map((p) => p[0]));
      const maxX = Math.max(...all.map((p) => p[0]));
      const minY = Math.min(...all.map((p) => p[1]));
      const maxY = Math.max(...all.map((p) => p[1]));
      const ox = 4.5 - (minX + maxX) / 2;
      const oy = 4.5 - (minY + maxY) / 2;
      slots = puzzle.pieces.map((p) => {
        const pts = p.pts.map(([x, y]) => [x + ox, y + oy] as Pt);
        const [x, y] = centroid(pts);
        return { type: p.type, rot: rotationFor(p.type, p.pts), x, y, pts, filled: false };
      });
      // Union outline: thick ink strokes first, flat fills on top hide every inner seam.
      slots.forEach((s) => targetLayer.append(svg('polygon', { points: pointsAttr(s.pts), class: 'mg-target-edge' })));
      slots.forEach((s) => targetLayer.append(svg('polygon', { points: pointsAttr(s.pts), class: 'mg-target-fill' })));
      shell.status.textContent = `${puzzle.icon} Build the ${puzzle.name}! Drag pieces onto the shadow. Tap a piece to spin it.`;
    } else {
      shell.status.textContent = '🌈 Free Build! Make anything you can imagine, then tap “I made it!”';
    }
    // Early levels start with a few pieces already placed (scaffolding fades as levels grow).
    const prefill = index < 0 ? 0 : Math.max(0, 3 - Math.floor(index / 2));
    pieces = SET.map((type, i) => makePiece(type, i, TRAY[i][0], TRAY[i][1], 0));
    for (let n = 0; n < prefill; n++) {
      const slot = slots[n];
      const p = pieces.find((q) => !q.locked && q.type === slot.type)!;
      Object.assign(p, { x: slot.x, y: slot.y, rot: slot.rot, locked: true });
      slot.filled = true;
      p.g.classList.add('is-locked');
      place(p);
    }
    hintBtn.hidden = index < 0;
    madeBtn.hidden = index >= 0;
    drawChips();
  }

  function drawChips(): void {
    levelChips(shell.levels, TANGRAM_PUZZLES.length, level, ctx.levelsDone(), load, (i) => TANGRAM_PUZZLES[i].icon);
    shell.levels.append(
      el('button', { className: `mg-chip${level < 0 ? ' is-current' : ''}`, text: '🌈 Free Build', onClick: () => load(-1) })
    );
  }

  const hintBtn = el('button', { className: 'btn btn-accent', text: '💡 Ghost Hint', onClick: showHint });
  const madeBtn = el('button', {
    className: 'btn btn-primary',
    text: '🎉 I made it!',
    onClick: () => {
      playSfx('victory', ctx.muted);
      sparkle();
      const coins = freeMilestone ? 0 : ctx.complete(undefined, 1, '🌈 Free Builder');
      freeMilestone = true;
      celebrate(shell.root, scope, 'What a creation! 🌈', coins);
    },
  });
  shell.tools.append(
    el('button', { className: 'btn btn-primary', text: '↻ Rotate 45°', onClick: rotateSelected }),
    hintBtn,
    madeBtn,
    el('button', { className: 'btn btn-ghost', text: '🔄 Reset', onClick: () => load(level) })
  );
  load(level);

  return { element: shell.root, cleanup: () => scope.dispose() };
}
