import './jigsaw.css';
import { playNote, playSfx } from '../audio';
import { ART_ASSETS, el } from '../ui/dom';
import { celebrate, createScope, gameShell, levelChips, starText, type GameCtx, type GameView } from './types';

export interface JigsawPuzzle {
  title: string;
  src: string;
  cols: number;
  rows: number;
  fit: 'contain' | 'cover';
  bg: string;
}

export const JIGSAW_PUZZLES: readonly JigsawPuzzle[] = [
  { title: '⚔️ SmartHog', src: ART_ASSETS.smarthog, cols: 3, rows: 3, fit: 'contain', bg: '#e0f2fe' },
  { title: '🥚 Eggyman', src: ART_ASSETS.marble, cols: 3, rows: 3, fit: 'contain', bg: '#fef3c7' },
  { title: '🏝️ Sunny Islands', src: ART_ASSETS.backdrop, cols: 3, rows: 3, fit: 'cover', bg: '#bae6fd' },
  { title: '🐉 Cloud Dragon', src: ART_ASSETS.bossStormKing, cols: 4, rows: 3, fit: 'contain', bg: '#ede9fe' },
  { title: '🌹 Rosebud', src: ART_ASSETS.rosebud, cols: 4, rows: 3, fit: 'contain', bg: '#fce7f3' },
  { title: '🌈 Archipelago Master', src: ART_ASSETS.backdrop, cols: 4, rows: 4, fit: 'cover', bg: '#dcfce7' },
];

const HOME_NOTES = [523.25, 587.33, 659.25, 783.99, 880, 1046.5];
const DRAG_THRESHOLD_PX = 8;

/** Mulberry32 deterministic PRNG in [0, 1). */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Deterministic seeded shuffle guaranteed to leave at least ceil(count * 0.7) tiles out of place.
 * Index = board slot, value = home tile id.
 */
export function shuffleSlots(count: number, seed: number): number[] {
  const minMisplaced = Math.ceil(count * 0.7);
  const rand = mulberry32(seed);
  const arr = Array.from({ length: count }, (_, i) => i);

  const countMisplaced = () => {
    let n = 0;
    for (let i = 0; i < count; i++) if (arr[i] !== i) n++;
    return n;
  };

  for (let attempt = 0; attempt < 24; attempt++) {
    for (let i = count - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    if (countMisplaced() >= minMisplaced) return arr;
  }

  // Deterministic derangement fix-up if random attempts landed with too many fixed points.
  for (let i = 0; i < count && countMisplaced() < minMisplaced; i++) {
    if (arr[i] === i) {
      const j = (i + 1) % count;
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
  }
  return arr;
}

function drawPostcard(puzzle: JigsawPuzzle, img: HTMLImageElement | null): HTMLCanvasElement {
  const w = 640;
  const h = puzzle.cols === puzzle.rows ? 640 : 480;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext('2d');
  if (!g) return canvas;

  if (puzzle.fit === 'cover' && img && img.naturalWidth > 0 && img.naturalHeight > 0) {
    g.fillStyle = puzzle.bg;
    g.fillRect(0, 0, w, h);
    const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight);
    const dw = img.naturalWidth * scale;
    const dh = img.naturalHeight * scale;
    g.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
    return canvas;
  }

  // Warm pastel illustrated postcard backdrop so every tile has clear visual landmarks.
  const sky = g.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#fffdf6');
  sky.addColorStop(0.55, puzzle.bg);
  sky.addColorStop(1, '#fef9c3');
  g.fillStyle = sky;
  g.fillRect(0, 0, w, h);

  // Soft sun in top-right corner
  g.fillStyle = '#fde047';
  g.beginPath();
  g.arc(w - 86, 82, 42, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = 'rgba(217, 119, 6, 0.35)';
  g.lineWidth = 4;
  g.stroke();

  // Fluffy cloud in top-left corner
  g.fillStyle = 'rgba(255, 255, 255, 0.85)';
  g.beginPath();
  g.arc(92, 86, 28, 0, Math.PI * 2);
  g.arc(124, 78, 34, 0, Math.PI * 2);
  g.arc(158, 88, 26, 0, Math.PI * 2);
  g.fill();

  // Gentle pastel hills along the bottom
  g.fillStyle = '#bbf7d0';
  g.beginPath();
  g.ellipse(w * 0.26, h + 18, w * 0.45, h * 0.25, 0, Math.PI, 0);
  g.fill();
  g.fillStyle = '#86efac';
  g.beginPath();
  g.ellipse(w * 0.78, h + 24, w * 0.42, h * 0.24, 0, Math.PI, 0);
  g.fill();

  // Soft white postcard mat border + corner dots
  const frame = 20;
  g.strokeStyle = 'rgba(255, 253, 246, 0.92)';
  g.lineWidth = 18;
  g.strokeRect(frame / 2, frame / 2, w - frame, h - frame);
  g.strokeStyle = 'rgba(43, 45, 66, 0.22)';
  g.lineWidth = 3;
  g.strokeRect(frame, frame, w - frame * 2, h - frame * 2);

  if (img && img.naturalWidth > 0 && img.naturalHeight > 0) {
    // Grounding shadow under character
    g.fillStyle = 'rgba(43, 45, 66, 0.14)';
    g.beginPath();
    g.ellipse(w / 2, h - 62, w * 0.24, 20, 0, 0, Math.PI * 2);
    g.fill();

    const pad = 42;
    const maxW = w - pad * 2;
    const maxH = h - pad * 2;
    const scale = Math.min(maxW / img.naturalWidth, maxH / img.naturalHeight);
    const dw = img.naturalWidth * scale;
    const dh = img.naturalHeight * scale;
    g.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
  } else {
    // Graceful numbered fallback if image ever fails to decode
    const cellW = w / puzzle.cols;
    const cellH = h / puzzle.rows;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = 'bold 48px system-ui, sans-serif';
    g.fillStyle = '#2b2d42';
    for (let r = 0; r < puzzle.rows; r++) {
      for (let c = 0; c < puzzle.cols; c++) {
        g.fillText(String(r * puzzle.cols + c + 1), c * cellW + cellW / 2, r * cellH + cellH / 2);
      }
    }
    g.font = 'bold 84px system-ui, sans-serif';
    g.fillText(puzzle.title.split(' ')[0] ?? '🧩', w / 2, h / 2 - 44);
  }

  return canvas;
}

function slicePostcard(master: HTMLCanvasElement, cols: number, rows: number): HTMLCanvasElement[] {
  const tiles: HTMLCanvasElement[] = [];
  for (let r = 0; r < rows; r++) {
    const sy = Math.round((r * master.height) / rows);
    const sy2 = Math.round(((r + 1) * master.height) / rows);
    const sh = sy2 - sy;
    for (let c = 0; c < cols; c++) {
      const sx = Math.round((c * master.width) / cols);
      const sx2 = Math.round(((c + 1) * master.width) / cols);
      const sw = sx2 - sx;
      const tile = document.createElement('canvas');
      tile.width = sw;
      tile.height = sh;
      tile.className = 'mg-jigsaw-canvas';
      tile.getContext('2d')?.drawImage(master, sx, sy, sw, sh, 0, 0, sw, sh);
      tiles.push(tile);
    }
  }
  return tiles;
}

interface DragState {
  pointerId: number;
  fromSlot: number;
  sx: number;
  sy: number;
  ox: number;
  oy: number;
  dragging: boolean;
  hoverSlot: number;
  ghost: HTMLElement | null;
}

export function renderJigsaw(ctx: GameCtx): GameView {
  const scope = createScope();
  const ac = new AbortController();
  const shell = gameShell('🧩', 'Island Jigsaw', ctx.back);

  let levelIdx = Math.min(ctx.levelsDone().length, JIGSAW_PUZZLES.length - 1);
  let loadToken = 0;
  let shuffleSalt = 0;
  let slots: number[] = [];
  let tileCanvases: HTMLCanvasElement[] = [];
  let slotBtns: HTMLButtonElement[] = [];
  let selectedSlot = -1;
  let hintFrom = -1;
  let hintTo = -1;
  let hintSeq = 0;
  let moves = 0;
  let solved = false;
  let loading = true;
  let peekOpen = false;
  let drag: DragState | null = null;

  const progressPill = el('span', { className: 'mg-pill' });
  const movesPill = el('span', { className: 'mg-pill' });
  const metaRow = el('div', { className: 'mg-jigsaw-meta', children: [progressPill, movesPill] });

  const board = el('div', {
    className: 'mg-jigsaw-board',
    attrs: { role: 'grid', 'aria-label': 'Jigsaw puzzle board' },
  });
  const peekCanvas = document.createElement('canvas');
  peekCanvas.className = 'mg-jigsaw-peek-canvas';
  const peekOverlay = el('div', {
    className: 'mg-jigsaw-peek',
    attrs: { hidden: '' },
    children: [peekCanvas, el('span', { className: 'mg-jigsaw-peek-label', text: '👀 Reference — tap to hide' })],
    onClick: () => setPeek(false),
  });
  const loadingOverlay = el('div', {
    className: 'mg-jigsaw-loading',
    children: [el('span', { text: '🎨 Painting postcard…' })],
  });
  const stage = el('div', {
    className: 'mg-jigsaw-stage',
    children: [board, peekOverlay, loadingOverlay],
  });

  shell.body.append(metaRow, stage);

  const peekBtn = el('button', {
    className: 'btn btn-ghost mg-jigsaw-tool',
    text: '👀 Peek',
    attrs: { 'aria-pressed': 'false' },
    onClick: () => !loading && !solved && setPeek(!peekOpen),
  });
  const hintBtn = el('button', {
    className: 'btn btn-accent mg-jigsaw-tool',
    text: '💡 Hint',
    onClick: showHint,
  });
  const reshuffleBtn = el('button', {
    className: 'btn btn-ghost mg-jigsaw-tool',
    text: '🔀 Reshuffle',
    onClick: () => {
      if (loading) return;
      playSfx('click', ctx.muted);
      shuffleSalt++;
      startRound();
    },
  });
  shell.tools.append(peekBtn, hintBtn, reshuffleBtn);

  function setPeek(open: boolean): void {
    peekOpen = open;
    peekOverlay.hidden = !open;
    peekBtn.classList.toggle('is-active', open);
    peekBtn.setAttribute('aria-pressed', String(open));
  }

  function clearDrag(): void {
    if (!drag) return;
    drag.ghost?.remove();
    slotBtns[drag.fromSlot]?.classList.remove('is-dragging-source');
    if (drag.hoverSlot >= 0) slotBtns[drag.hoverSlot]?.classList.remove('is-drop-target');
    drag = null;
  }

  function countInPlace(): number {
    let n = 0;
    for (let i = 0; i < slots.length; i++) if (slots[i] === i) n++;
    return n;
  }

  function updateCounters(): void {
    const total = slots.length;
    const inPlace = countInPlace();
    progressPill.textContent = `🧩 ${inPlace} / ${total} in place`;
    progressPill.className = `mg-pill${inPlace === total && total > 0 ? ' is-earned' : ''}`;
    movesPill.textContent = `🔄 ${moves} ${moves === 1 ? 'swap' : 'swaps'}`;
  }

  function syncClasses(newlyHomeSlots: number[] = []): void {
    board.classList.toggle('is-solved', solved);
    for (let i = 0; i < slotBtns.length; i++) {
      const btn = slotBtns[i];
      const isHome = slots[i] === i;
      btn.classList.toggle('is-home', isHome);
      btn.classList.toggle('is-selected', i === selectedSlot);
      btn.classList.toggle('is-hint-piece', i === hintFrom);
      btn.classList.toggle('is-hint-target', i === hintTo);
      btn.classList.remove('is-just-home');
      btn.setAttribute(
        'aria-label',
        `Spot ${i + 1}, piece ${slots[i] + 1}${isHome ? ', in place' : ''}${i === selectedSlot ? ', selected' : ''}`
      );
    }
    if (newlyHomeSlots.length && !ctx.reducedMotion) {
      for (const idx of newlyHomeSlots) slotBtns[idx]?.classList.add('is-just-home');
    }
  }

  function renderTiles(newlyHomeSlots: number[] = []): void {
    for (let i = 0; i < slotBtns.length; i++) {
      const btn = slotBtns[i];
      const tile = tileCanvases[slots[i]];
      if (tile && btn.firstElementChild !== tile) {
        btn.prepend(tile);
      }
    }
    syncClasses(newlyHomeSlots);
    updateCounters();
  }

  function swapSlots(a: number, b: number): void {
    if (a === b || solved || loading) return;
    const wasHomeA = slots[a] === a;
    const wasHomeB = slots[b] === b;
    [slots[a], slots[b]] = [slots[b], slots[a]];
    moves++;
    hintFrom = -1;
    hintTo = -1;

    const newlyHome: number[] = [];
    if (slots[a] === a && !wasHomeA) newlyHome.push(a);
    if (slots[b] === b && !wasHomeB) newlyHome.push(b);

    const inPlace = countInPlace();
    const won = inPlace === slots.length;
    if (won) {
      solved = true;
      selectedSlot = -1;
      setPeek(false);
    }

    renderTiles(newlyHome);

    if (won) {
      const puzzle = JIGSAW_PUZZLES[levelIdx];
      playSfx('victory', ctx.muted);
      const coins = ctx.complete(levelIdx, 3, puzzle.title);
      shell.status.textContent = `🎉 ${puzzle.title} complete! ${starText(3)}`;
      drawChips();
      scope.timeout(() => {
        celebrate(shell.root, scope, `${puzzle.title} complete!`, coins);
      }, 320);
      return;
    }

    if (newlyHome.length > 0) {
      const note = HOME_NOTES[inPlace % HOME_NOTES.length];
      playNote(note, 0.18, 'triangle', ctx.muted);
      if (newlyHome.length > 1) {
        scope.timeout(() => playNote(HOME_NOTES[(inPlace + 1) % HOME_NOTES.length], 0.2, 'triangle', ctx.muted), 90);
      }
      shell.status.textContent =
        newlyHome.length > 1
          ? '✨ Double snap! Two pieces clicked into place!'
          : '✨ Nice snap! That piece fits right at home!';
    } else {
      playSfx('click', ctx.muted);
      shell.status.textContent = `${JIGSAW_PUZZLES[levelIdx].title} — tap two tiles or drag to swap!`;
    }
  }

  function handleTap(slotIdx: number): void {
    if (solved || loading) return;
    if (selectedSlot === -1) {
      selectedSlot = slotIdx;
      playSfx('click', ctx.muted);
      syncClasses();
      shell.status.textContent = 'Now tap another tile to swap — or tap the same one to let go.';
    } else if (selectedSlot === slotIdx) {
      selectedSlot = -1;
      playSfx('click', ctx.muted);
      syncClasses();
      shell.status.textContent = `${JIGSAW_PUZZLES[levelIdx].title} — tap two tiles or drag to swap!`;
    } else {
      const a = selectedSlot;
      selectedSlot = -1;
      swapSlots(a, slotIdx);
    }
  }

  function showHint(): void {
    if (loading || solved) return;
    const targetSlot = slots.findIndex((tileId, i) => tileId !== i);
    if (targetSlot < 0) return;
    const sourceSlot = slots.indexOf(targetSlot);
    if (sourceSlot < 0) return;
    hintFrom = sourceSlot;
    hintTo = targetSlot;
    const seq = ++hintSeq;
    selectedSlot = -1;
    setPeek(false);
    playSfx('gentle', ctx.muted);
    syncClasses();
    shell.status.textContent = '💡 Move the glowing piece to the dashed spot!';
    scope.timeout(() => {
      if (hintSeq === seq) {
        hintFrom = -1;
        hintTo = -1;
        syncClasses();
      }
    }, 4000);
  }

  function startRound(): void {
    clearDrag();
    scope.clearTimers();
    shell.root.querySelector('.mg-celebrate')?.remove();
    const puzzle = JIGSAW_PUZZLES[levelIdx];
    const count = puzzle.cols * puzzle.rows;
    const seed = (levelIdx + 1) * 1009 + shuffleSalt * 97;
    slots = shuffleSlots(count, seed);
    selectedSlot = -1;
    hintFrom = -1;
    hintTo = -1;
    moves = 0;
    solved = false;
    setPeek(false);
    renderTiles();
    shell.status.textContent = `${puzzle.title} — tap two tiles or drag one to swap!`;
  }

  function buildBoard(puzzle: JigsawPuzzle, master: HTMLCanvasElement): void {
    tileCanvases = slicePostcard(master, puzzle.cols, puzzle.rows);
    peekCanvas.width = master.width;
    peekCanvas.height = master.height;
    peekCanvas.getContext('2d')?.drawImage(master, 0, 0);

    board.style.setProperty('--jigsaw-cols', String(puzzle.cols));
    board.style.setProperty('--jigsaw-rows', String(puzzle.rows));
    board.style.setProperty('--jigsaw-aspect', puzzle.cols === puzzle.rows ? '1 / 1' : `${puzzle.cols} / ${puzzle.rows}`);

    const count = puzzle.cols * puzzle.rows;
    slotBtns = Array.from({ length: count }, (_, i) =>
      el('button', {
        className: 'mg-jigsaw-slot',
        attrs: { type: 'button', 'data-slot': String(i) },
        children: [el('span', { className: 'mg-jigsaw-home-badge', text: '✨', attrs: { 'aria-hidden': 'true' } })],
      })
    );
    board.replaceChildren(...slotBtns);
    loading = false;
    loadingOverlay.hidden = true;
    startRound();
  }

  function loadLevel(idx: number): void {
    clearDrag();
    scope.clearTimers();
    shell.root.querySelector('.mg-celebrate')?.remove();
    levelIdx = idx;
    shuffleSalt = 0;
    loading = true;
    solved = false;
    selectedSlot = -1;
    hintFrom = -1;
    hintTo = -1;
    setPeek(false);
    loadingOverlay.hidden = false;
    drawChips();

    const puzzle = JIGSAW_PUZZLES[idx];
    shell.status.textContent = `Loading ${puzzle.title}…`;
    board.style.setProperty('--jigsaw-cols', String(puzzle.cols));
    board.style.setProperty('--jigsaw-rows', String(puzzle.rows));
    board.style.setProperty('--jigsaw-aspect', puzzle.cols === puzzle.rows ? '1 / 1' : `${puzzle.cols} / ${puzzle.rows}`);

    const token = ++loadToken;
    const img = new Image();
    img.decoding = 'async';
    const finish = (loadedImg: HTMLImageElement | null) => {
      if (token !== loadToken) return;
      buildBoard(puzzle, drawPostcard(puzzle, loadedImg));
    };
    img.onload = () => finish(img);
    img.onerror = () => finish(null);
    img.src = puzzle.src;
  }

  function slotAtPoint(x: number, y: number): number {
    const hit = document.elementFromPoint(x, y)?.closest<HTMLElement>('.mg-jigsaw-slot');
    if (!hit || !board.contains(hit)) return -1;
    const idx = Number(hit.dataset.slot);
    return Number.isInteger(idx) ? idx : -1;
  }

  // Pointer drag + tap-to-swap (single AbortController cleans up everything on unmount)
  board.addEventListener(
    'pointerdown',
    (e) => {
      if (loading || solved || drag) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      const btn = (e.target as Element | null)?.closest<HTMLButtonElement>('.mg-jigsaw-slot');
      if (!btn || !board.contains(btn)) return;
      const fromSlot = Number(btn.dataset.slot);
      if (!Number.isInteger(fromSlot)) return;
      e.preventDefault();
      const rect = btn.getBoundingClientRect();
      drag = {
        pointerId: e.pointerId,
        fromSlot,
        sx: e.clientX,
        sy: e.clientY,
        ox: e.clientX - rect.left,
        oy: e.clientY - rect.top,
        dragging: false,
        hoverSlot: -1,
        ghost: null,
      };
    },
    { signal: ac.signal }
  );

  window.addEventListener(
    'pointermove',
    (e) => {
      if (!drag || e.pointerId !== drag.pointerId) return;
      if (!drag.dragging) {
        if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) <= DRAG_THRESHOLD_PX) return;
        drag.dragging = true;
        selectedSlot = -1;
        syncClasses();
        const sourceBtn = slotBtns[drag.fromSlot];
        sourceBtn?.classList.add('is-dragging-source');
        const rect = sourceBtn?.getBoundingClientRect();
        const srcTile = tileCanvases[slots[drag.fromSlot]];
        if (rect && srcTile) {
          const ghostCanvas = document.createElement('canvas');
          ghostCanvas.width = srcTile.width;
          ghostCanvas.height = srcTile.height;
          ghostCanvas.getContext('2d')?.drawImage(srcTile, 0, 0);
          const ghost = el('div', { className: 'mg-jigsaw-ghost', children: [ghostCanvas] });
          ghost.style.width = `${rect.width}px`;
          ghost.style.height = `${rect.height}px`;
          document.body.append(ghost);
          drag.ghost = ghost;
        }
      }

      if (drag.ghost) {
        drag.ghost.style.transform = `translate3d(${e.clientX - drag.ox}px, ${e.clientY - drag.oy}px, 0)`;
      }
      const target = slotAtPoint(e.clientX, e.clientY);
      if (target !== drag.hoverSlot) {
        if (drag.hoverSlot >= 0) slotBtns[drag.hoverSlot]?.classList.remove('is-drop-target');
        drag.hoverSlot = target;
        if (target >= 0 && target !== drag.fromSlot) slotBtns[target]?.classList.add('is-drop-target');
      }
    },
    { signal: ac.signal }
  );

  const finishPointer = (e: PointerEvent) => {
    if (!drag || e.pointerId !== drag.pointerId) return;
    const { fromSlot, dragging, hoverSlot } = drag;
    clearDrag();
    if (e.type === 'pointercancel') return;
    if (dragging) {
      const target = slotAtPoint(e.clientX, e.clientY);
      const dropSlot = target >= 0 ? target : hoverSlot;
      if (dropSlot >= 0 && dropSlot !== fromSlot) swapSlots(fromSlot, dropSlot);
    } else {
      handleTap(fromSlot);
    }
  };

  window.addEventListener('pointerup', finishPointer, { signal: ac.signal });
  window.addEventListener('pointercancel', finishPointer, { signal: ac.signal });

  // Keyboard support for accessibility (Enter / Space selects & swaps tiles)
  board.addEventListener(
    'keydown',
    (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const btn = (e.target as Element | null)?.closest<HTMLButtonElement>('.mg-jigsaw-slot');
      if (!btn || !board.contains(btn)) return;
      e.preventDefault();
      handleTap(Number(btn.dataset.slot));
    },
    { signal: ac.signal }
  );

  const drawChips = () =>
    levelChips(
      shell.levels,
      JIGSAW_PUZZLES.length,
      levelIdx,
      ctx.levelsDone(),
      loadLevel,
      (i) => `${i + 1} ${JIGSAW_PUZZLES[i].title.split(' ')[0]}`
    );

  loadLevel(levelIdx);

  return {
    element: shell.root,
    cleanup: () => {
      loadToken++;
      clearDrag();
      ac.abort();
      scope.dispose();
    },
  };
}
