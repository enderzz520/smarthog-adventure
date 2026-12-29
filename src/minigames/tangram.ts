import { playNote, playSfx } from '../audio';
import { drawnEl as el, setDrawn } from '../ui/dom';
import { DAILY, HINTED_STARS } from './award';
import { dailyTangram } from './daily';
import { handLine, pencils } from './pencil';
import { centroid, rotationFor, SET, shapeAt, shapeKey, TANGRAM_PUZZLES, type PieceType, type Pt, type TangramPuzzle } from './tangramShapes';
import { celebrate, createScope, gameShell, levelChips, openingLevel, starText, svg, tomorrowNote, type GameCtx, type GameView } from './types';

const COLORS = ['#e8695f', '#62a5de', '#f8cf4c', '#a585d8', '#7cc168', '#f09a48', '#45b8ab'];
const TRAY: Pt[] = [[10.4, 2], [13.6, 2], [16, 1.6], [10.6, 5.4], [13.4, 5.4], [15.9, 4.8], [15.9, 7.4]];
const SNAP_DIST = 0.8;
const pointsAttr = (pts: Pt[]) => pts.map((p) => p.join(',')).join(' ');

interface Slot { type: PieceType; rot: number; x: number; y: number; pts: Pt[]; filled: boolean }
interface Piece { type: PieceType; rot: number; x: number; y: number; g: SVGGElement; locked: boolean }

export function renderTangram(ctx: GameCtx): GameView {
  const scope = createScope();
  const shell = gameShell('🧩', 'Tangram Island Builder', ctx.back);
  shell.root.classList.add('mg-split');
  let level = openingLevel(ctx, TANGRAM_PUZZLES.length);
  let puzzle: TangramPuzzle & { placed?: number } = TANGRAM_PUZZLES[0];
  let freeMilestone = false;
  let hints = 0;
  let selected: Piece | null = null;
  let pieces: Piece[] = [];
  let slots: Slot[] = [];
  /** Spots she fills herself; the others are filled from the start */
  let open = 0;

  const board = svg('svg', { viewBox: '0 0 17.6 9', class: 'mg-tangram-board', role: 'img' });
  const targetLayer = svg('g');
  const hintLayer = svg('g');
  const pieceLayer = svg('g');
  const fx = svg('g', { class: 'mg-sparkles' });
  board.innerHTML = pencils({ ...Object.fromEntries(COLORS.map((c, i) => [`piece${i}`, c])), shadow: '#b9c1d0', tray: '#d3e9f6' }, 4.4);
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
    const looks = shapeKey(shapeAt(p.type, p.rot));
    const slot = slots.find(
      (s) => !s.filled && s.type === p.type && Math.hypot(s.x - p.x, s.y - p.y) < SNAP_DIST && shapeKey(shapeAt(s.type, s.rot)) === looks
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
    const hinted = ctx.hints.most(level, open);
    const stars = hinted ? HINTED_STARS : hints === 0 ? 3 : 2;
    const coins = ctx.complete(level, stars, `${puzzle.icon} ${puzzle.name} Builder`, hinted);
    playSfx('victory', ctx.muted);
    setDrawn(shell.status, `You built the ${puzzle.name}! ${starText(stars)}${level < DAILY ? '' : ' What does it look like to you?'}${tomorrowNote(level)}`);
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
      svg('polygon', { points: pointsAttr(shapeAt(type, 0)), class: 'mg-piece-rim' }),
      svg('polygon', { points: pointsAttr(shapeAt(type, 0)), fill: `url(#pencil-piece${i})` }),
      svg('path', { d: handLine(shapeAt(type, 0), 0.03), class: 'mg-piece-line' })
    );
    const piece: Piece = { type, rot, x, y, g, locked: false };
    let drag: { id: number; dx: number; dy: number; sx: number; sy: number; moved: boolean } | null = null;
    g.addEventListener('pointerdown', (e) => {
      if (piece.locked) return;
      e.preventDefault();
      select(piece);
      pieceLayer.append(g);
      g.setPointerCapture(e.pointerId); // after append: moving the node drops the capture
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
    const note = ctx.hints.give(level, slots.indexOf(slot), open, false);
    setDrawn(shell.status, `💡 The glowing piece fits the dotted spot. Spin it until it matches!${note}`);
    scope.timeout(() => {
      hintLayer.replaceChildren();
      match?.g.classList.remove('is-hinted');
    }, 3200);
  }

  function load(index: number): void {
    shell.root.querySelector('.mg-celebrate')?.remove();
    level = index;
    hints = 0;
    selected = null;
    targetLayer.replaceChildren();
    hintLayer.replaceChildren();
    pieceLayer.replaceChildren();
    fx.replaceChildren();
    slots = [];
    if (index >= 0) {
      puzzle = index < DAILY ? TANGRAM_PUZZLES[index] : dailyTangram(ctx.daily.date, ctx.daily.grade + index - DAILY);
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
      // Union outline: thick pencil strokes first, one fill on top hides every inner seam.
      slots.forEach((s) => targetLayer.append(svg('polygon', { points: pointsAttr(s.pts), class: 'mg-target-edge' })));
      targetLayer.append(svg('path', { d: slots.map((s) => `M${s.pts.join('L')}Z`).join(''), class: 'mg-target-fill' }));
      setDrawn(shell.status, `${puzzle.icon} Build the ${puzzle.name}! Drag pieces onto the shadow. Tap a piece to spin it.`);
    } else {
      setDrawn(shell.status, '🌈 Free Build! Make anything you can imagine, then tap “I made it!”');
    }
    // Early levels start with a few pieces already placed (scaffolding fades as levels grow).
    const prefill = index < 0 ? 0 : (puzzle.placed ?? Math.max(0, 3 - Math.floor(index / 2)));
    pieces = SET.map((type, i) => makePiece(type, i, TRAY[i][0], TRAY[i][1], 0));
    for (let n = 0; n < prefill; n++) {
      const slot = slots[n];
      const p = pieces.find((q) => !q.locked && q.type === slot.type)!;
      Object.assign(p, { x: slot.x, y: slot.y, rot: slot.rot, locked: true });
      slot.filled = true;
      p.g.classList.add('is-locked');
      place(p);
    }
    open = slots.length - prefill;
    hintBtn.hidden = index < 0;
    madeBtn.hidden = index >= 0;
    drawChips();
  }

  function drawChips(): void {
    levelChips(shell.levels, TANGRAM_PUZZLES.length, level, ctx.levelsDone(), load, (i) => TANGRAM_PUZZLES[i].icon, ctx.daily);
    shell.levels.append(
      el('button', { className: `mg-chip${level < 0 ? ' is-current' : ''}`, text: '🌈 Free Build', onClick: () => load(-1) })
    );
  }

  const hintBtn = el('button', { className: 'btn btn-secondary', text: '💡 Ghost Hint', onClick: showHint });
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
