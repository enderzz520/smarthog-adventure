import './starstruck.css';
import { playNote, playSfx, speakExplanation, stopSpeech } from '../audio';
import { drawnEl as el, setDrawn } from '../ui/dom';
import { DAILY, HINTED_STARS } from './award';
import { dailyStars } from './daily';
import { boardLines } from './pencil';
import { celebrate, createScope, gameShell, levelChips, levelName, openingLevel, starText, tomorrowNote, type GameCtx, type GameView } from './types';

export interface StarstruckPuzzle {
  title: string;
  regions: string[];
  sol: number[];
}

/** Place exactly 1 ⭐ per row, column and color patch. Stars may never touch, even diagonally. */
export const STARSTRUCK_PUZZLES: StarstruckPuzzle[] = [
  { title: 'Meadow Patch', regions: ['0001', '0001', '2201', '2333'], sol: [1, 3, 0, 2] },
  { title: 'Sunny Corner', regions: ['0000', '1322', '3322', '3332'], sol: [2, 0, 3, 1] },
  { title: 'Berry Trail', regions: ['2001', '2031', '2333', '2333'], sol: [1, 3, 0, 2] },
  { title: 'Twin Ponds', regions: ['0000', '1100', '1122', '3322'], sol: [2, 0, 3, 1] },
  { title: 'Star Reef', regions: ['00000', '00001', '32241', '32444', '44444'], sol: [1, 4, 2, 0, 3] },
  { title: 'Clover Cove', regions: ['11000', '11120', '44223', '44433', '44444'], sol: [3, 0, 2, 4, 1] },
  { title: 'Wave Meadow', regions: ['11000', '11122', '33322', '43333', '44433'], sol: [3, 1, 4, 2, 0] },
  { title: 'Garden King', regions: ['11000', '11344', '33342', '33342', '33344'], sol: [2, 0, 4, 1, 3] },
];

type Mark = 0 | 1 | 2;
const PATCH = [
  { fill: '#f59ac6', icon: '🌸', name: 'blossom' },
  { fill: '#8ed39a', icon: '🍀', name: 'clover' },
  { fill: '#7fc3ea', icon: '🌊', name: 'wave' },
  { fill: '#f9d64f', icon: '☀️', name: 'sun' },
  { fill: '#b5a2ea', icon: '🍄', name: 'mushroom' },
  { fill: '#f5a868', icon: '🍁', name: 'maple' },
] as const;
const RULES = ['1 ⭐ in every row', '1 ⭐ in every column', '1 ⭐ in every patch', 'Stars never touch'];

/** A small garden to learn the rules in, solved together once. It gives no stars or coins. */
const PRACTICE: StarstruckPuzzle = { title: 'Practice Garden', regions: ['1000', '1000', '1022', '3332'], sol: [2, 0, 3, 1] };
/** `star`: the square to tap. `marks`: squares that can no longer have a star. */
const GUIDE: ReadonlyArray<{ say: string; star?: string; marks?: string[] }> = [
  { say: 'Let’s try a small garden together! Every patch needs one star. Tap the glowing square in the clover patch.', star: '1,0' },
  { say: 'Every row has one star. This row has its star, so the other squares get a ✕.', marks: ['1,1', '1,2', '1,3'] },
  { say: 'Every column has one star too. No more stars in this column.', marks: ['0,0', '2,0', '3,0'] },
  { say: 'Stars never touch, not even at a corner. These two squares are too close.', marks: ['0,1', '2,1'] },
  { say: 'Look down the second column. Only one square is left. Tap it!', star: '3,1' },
  { say: 'That star fills its row and its patch. The square at its corner is too close.', marks: ['3,2', '3,3', '2,2'] },
  { say: 'The wave patch has one square left. Tap it!', star: '2,3' },
  { say: 'The last column has its star now.', marks: ['0,3'] },
  { say: 'One row still needs a star. Tap its last square!', star: '0,2' },
  { say: 'You did it! Every row, column and patch has one star. Now try your own garden.' },
];
/** Shown or skipped since the game was opened, so it never comes twice in one sitting */
let guided = false;
const NOTES = [523.25, 587.33, 659.25, 783.99, 880];

const sizeOf = (p: StarstruckPuzzle) => p.regions.length;
const regionAt = (p: StarstruckPuzzle, r: number, c: number) => Number(p.regions[r][c]);
const cloneBoard = (board: Mark[][]) => board.map((row) => row.slice()) as Mark[][];
const emptyBoard = (n: number): Mark[][] => Array.from({ length: n }, () => Array<Mark>(n).fill(0));

function originOf(p: StarstruckPuzzle, id: number): [number, number] {
  const n = sizeOf(p);
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (regionAt(p, r, c) === id) return [r, c];
  return [0, 0];
}

function starsOf(board: Mark[][]): Array<[number, number]> {
  const stars: Array<[number, number]> = [];
  board.forEach((row, r) => row.forEach((cell, c) => cell === 1 && stars.push([r, c])));
  return stars;
}

interface Conflict {
  cells: Set<string>;
  tip: string;
}

function findConflicts(p: StarstruckPuzzle, board: Mark[][]): Conflict | null {
  const stars = starsOf(board);
  const cells = new Set<string>();
  let tip = '';
  const mark = (r: number, c: number, msg: string) => {
    cells.add(`${r},${c}`);
    if (!tip) tip = msg;
  };
  for (let i = 0; i < stars.length; i++) {
    for (let j = i + 1; j < stars.length; j++) {
      const [r1, c1] = stars[i];
      const [r2, c2] = stars[j];
      if (Math.max(Math.abs(r1 - r2), Math.abs(c1 - c2)) === 1) {
        mark(r1, c1, 'Oops! Two stars are touching corners!');
        mark(r2, c2, 'Oops! Two stars are touching corners!');
      }
    }
  }
  for (let i = 0; i < stars.length; i++) {
    for (let j = i + 1; j < stars.length; j++) {
      const [r1, c1] = stars[i];
      const [r2, c2] = stars[j];
      if (r1 === r2) {
        mark(r1, c1, 'Two stars in the same row!');
        mark(r2, c2, 'Two stars in the same row!');
      }
      if (c1 === c2) {
        mark(r1, c1, 'Two stars in the same column!');
        mark(r2, c2, 'Two stars in the same column!');
      }
      if (regionAt(p, r1, c1) === regionAt(p, r2, c2)) {
        mark(r1, c1, 'Two stars in the same patch!');
        mark(r2, c2, 'Two stars in the same patch!');
      }
    }
  }
  return cells.size ? { cells, tip } : null;
}

function isWin(p: StarstruckPuzzle, board: Mark[][]): boolean {
  return starsOf(board).length === sizeOf(p) && !findConflicts(p, board);
}

export function renderStarstruck(ctx: GameCtx): GameView {
  const scope = createScope();
  const shell = gameShell('🌟', 'Star Garden', ctx.back);
  shell.root.classList.add('mg-split');
  if (ctx.reducedMotion) shell.root.classList.add('ss-calm');
  const puzzleAt = (i: number) =>
    i < DAILY ? STARSTRUCK_PUZZLES[i] : dailyStars(ctx.daily.date, ctx.daily.grade + i - DAILY);
  let level = openingLevel(ctx, STARSTRUCK_PUZZLES.length);
  let current = puzzleAt(level);
  let board = emptyBoard(4);
  let history: Mark[][][] = [];
  let starFirst = true;
  let focusR = 0;
  let focusC = 0;
  let awarded = false;
  let hintAt: string | null = null;
  /** Step of the practice garden, or -1 in a real one */
  let step = -1;

  const rules = el('ul', { className: 'ss-rules', children: RULES.map((text) => el('li', { text })) });
  const counter = el('span', { className: 'mg-pill ss-count' });
  const modeBtn = el('button', { className: 'btn btn-secondary ss-mode' });
  const grid = el('div', { className: 'ss-board', attrs: { role: 'grid', 'aria-label': 'Star Garden board' } });
  const nextBtn = el('button', { className: 'btn btn-primary', onClick: () => (step < GUIDE.length - 1 ? showStep(step + 1) : load(level)) });
  const skipBtn = el('button', { className: 'btn btn-secondary', text: 'Skip', onClick: () => load(level) });
  const sayStep = () => {
    setDrawn(shell.status, GUIDE[step].say);
    speakExplanation(GUIDE[step].say.replace('✕', 'cross'), 7, ctx.muted);
  };
  const guideRow = el('div', {
    className: 'ss-guide',
    children: [
      nextBtn,
      el('button', { className: 'btn btn-ghost', text: '🔊 Listen', onClick: sayStep }),
      skipBtn,
    ],
  });
  shell.body.append(
    el('div', { className: 'ss-strip', children: [rules, counter] }),
    guideRow,
    modeBtn,
    grid
  );

  const puzzle = () => current;

  function snapshot(): void {
    history.push(cloneBoard(board));
  }

  function cycle(cur: Mark): Mark {
    if (starFirst) return cur === 0 ? 1 : cur === 1 ? 2 : 0;
    return cur === 0 ? 2 : cur === 2 ? 1 : 0;
  }

  function paint(): void {
    const p = puzzle();
    const n = sizeOf(p);
    const stars = starsOf(board);
    const conflict = findConflicts(p, board);
    grid.style.setProperty('--n', String(n));
    setDrawn(counter, `⭐ ${stars.length} / ${n}`);
    setDrawn(modeBtn, starFirst ? 'Tap: ⭐ → ✕' : 'Tap: ✕ → ⭐');
    modeBtn.setAttribute('aria-label', starFirst ? 'Tap cycle starts with a star' : 'Tap cycle starts with a grass mark');
    grid.replaceChildren(
      ...board.flatMap((row, r) =>
        row.map((cell, c) => {
          const id = regionAt(p, r, c);
          const patch = PATCH[id] ?? PATCH[0];
          const [or, oc] = originOf(p, id);
          const key = `${r},${c}`;
          const shown = cell === 1 ? '⭐' : cell === 2 ? '✕' : '';
          const label = `Row ${r + 1}, column ${c + 1}, ${patch.name} patch, ${cell === 1 ? 'star' : cell === 2 ? 'grass mark' : 'empty'}`;
          return el('button', {
            className: [
              'ss-cell',
              conflict?.cells.has(key) ? 'is-conflict' : '',
              hintAt === key || GUIDE[step]?.marks?.includes(key) ? 'is-hinted' : '',
              r === focusR && c === focusC ? 'is-focus' : '',
            ]
              .filter(Boolean)
              .join(' '),
            attrs: {
              type: 'button',
              role: 'gridcell',
              'aria-label': label,
              style: `--ss-fill:${patch.fill}`,
            },
            onClick: () => tap(r, c),
            children: [
              or === r && oc === c ? el('span', { className: 'ss-icon', text: patch.icon, attrs: { 'aria-hidden': 'true' } }) : null,
              el('span', { className: 'ss-mark', text: shown }),
            ],
          });
        })
      ),
      boardLines(n, (r1, c1, r2, c2) => regionAt(p, r1, c1) !== regionAt(p, r2, c2))
    );
    const active = document.activeElement;
    if (!active || active === document.body || grid.contains(active)) {
      const focusBtn = grid.children[focusR * n + focusC] as HTMLButtonElement | undefined;
      focusBtn?.focus({ preventScroll: true });
    }
  }

  function afterMove(played: 'star' | 'mark' | 'clear'): void {
    const p = puzzle();
    const conflict = findConflicts(p, board);
    paint();
    drawChips();
    if (isWin(p, board)) {
      const hinted = ctx.hints.most(level, sizeOf(p));
      const stars = hinted ? HINTED_STARS : 3;
      setDrawn(shell.status, `Garden glowing! ${starText(stars)}${tomorrowNote(level)}`);
      if (!awarded) {
        awarded = true;
        const coins = ctx.complete(level, stars, p.title, hinted);
        playSfx('victory', ctx.muted);
        celebrate(shell.root, scope, `${level < DAILY ? p.title : levelName(level)} solved!`, coins);
        drawChips();
      }
      return;
    }
    if (conflict) {
      setDrawn(shell.status, conflict.tip);
      playSfx('gentle', ctx.muted);
      return;
    }
    if (played === 'star') playNote(NOTES[starsOf(board).length % NOTES.length], 0.14, 'triangle', ctx.muted);
    else playSfx('click', ctx.muted);
    const n = sizeOf(p);
    const left = n - starsOf(board).length;
    shell.status.textContent = left
      ? `${p.title}: plant ${left} more star${left === 1 ? '' : 's'}.`
      : 'All stars are planted. Check them against the rule!';
  }

  /** The practice garden, one step at a time: she taps the stars, the crosses come by themselves */
  function showStep(i: number): void {
    stopSpeech();
    step = i;
    const { say, star, marks = [] } = GUIDE[i];
    hintAt = star ?? null;
    [focusR, focusC] = star ? star.split(',').map(Number) : [-1, -1];
    for (const key of marks) {
      const [r, c] = key.split(',').map(Number);
      board[r][c] = 2;
    }
    setDrawn(shell.status, say);
    nextBtn.hidden = Boolean(star);
    skipBtn.hidden = i === GUIDE.length - 1;
    setDrawn(nextBtn, i < GUIDE.length - 1 ? 'Next ▶' : 'Start ▶');
    paint();
  }

  function tapInGuide(key: string): void {
    if (GUIDE[step].star !== key) {
      playSfx('gentle', ctx.muted);
      return;
    }
    const [r, c] = key.split(',').map(Number);
    board[r][c] = 1;
    playNote(NOTES[starsOf(board).length % NOTES.length], 0.14, 'triangle', ctx.muted);
    showStep(step + 1);
  }

  function tap(r: number, c: number): void {
    if (step >= 0) return tapInGuide(`${r},${c}`);
    focusR = r;
    focusC = c;
    hintAt = null;
    snapshot();
    const next = cycle(board[r][c]);
    board[r][c] = next;
    afterMove(next === 1 ? 'star' : next === 2 ? 'mark' : 'clear');
  }

  function hint(): void {
    const p = puzzle();
    const n = sizeOf(p);
    const conflict = findConflicts(p, board);
    const wrong = starsOf(board).find(([r, c]) => p.sol[r] !== c);
    if (conflict || wrong) {
      const [r, c] = wrong ?? starsOf(board).find(([sr, sc]) => conflict?.cells.has(`${sr},${sc}`)) ?? [0, 0];
      hintAt = `${r},${c}`;
      focusR = r;
      focusC = c;
      paint();
      setDrawn(shell.status, conflict
        ? `💡 ${conflict.tip} Move the glowing star.`
        : '💡 This star is not in a safe garden spot. Try another square in this row.');
      playSfx('gentle', ctx.muted);
      return;
    }
    for (let r = 0; r < n; r++) {
      const c = p.sol[r];
      if (board[r][c] === 1) continue;
      snapshot();
      board[r][c] = 1;
      const note = ctx.hints.give(level, r, sizeOf(p));
      hintAt = `${r},${c}`;
      focusR = r;
      focusC = c;
      const patch = PATCH[regionAt(p, r, c)] ?? PATCH[0];
      afterMove('star');
      if (!isWin(p, board)) {
        setDrawn(shell.status, `💡 A star fits in row ${r + 1} on the ${patch.icon} patch — it has space around it.${note}`);
      }
      return;
    }
    setDrawn(shell.status, '💡 Every garden star is already home!');
  }

  function undo(): void {
    const prev = history.pop();
    if (!prev) {
      shell.status.textContent = 'Nothing to undo yet.';
      return;
    }
    board = prev;
    hintAt = null;
    playSfx('click', ctx.muted);
    paint();
    const conflict = findConflicts(puzzle(), board);
    setDrawn(shell.status, conflict ? conflict.tip : 'Undid that step.');
  }

  function clearBoard(): void {
    if (board.every((row) => row.every((cell) => cell === 0))) return;
    snapshot();
    board = emptyBoard(sizeOf(puzzle()));
    hintAt = null;
    playSfx('click', ctx.muted);
    paint();
    shell.status.textContent = 'An empty garden. Tap a square to plant a star.';
  }

  function setGuide(on: boolean): void {
    stopSpeech();
    guided = true;
    step = on ? 0 : -1;
    guideRow.hidden = !on;
    modeBtn.hidden = on;
    shell.tools.hidden = on;
  }

  function load(i: number): void {
    setGuide(false);
    scope.clearTimers();
    shell.root.querySelector('.mg-celebrate')?.remove();
    level = i;
    current = puzzleAt(i);
    const n = sizeOf(puzzle());
    board = emptyBoard(n);
    history = [];
    awarded = false;
    hintAt = null;
    focusR = 0;
    focusC = 0;
    setDrawn(shell.status, `${puzzle().title}: tap a square to plant a star.`);
    paint();
    drawChips();
  }

  const drawChips = () => levelChips(shell.levels, STARSTRUCK_PUZZLES.length, level, ctx.levelsDone(), load, undefined, ctx.daily);

  modeBtn.addEventListener('click', () => {
    starFirst = !starFirst;
    playSfx('click', ctx.muted);
    paint();
  });

  scope.on(window, 'keydown', (e) => {
    if (!shell.root.isConnected) return;
    const n = sizeOf(puzzle());
    if (e.key === 'ArrowUp') focusR = Math.max(0, focusR - 1);
    else if (e.key === 'ArrowDown') focusR = Math.min(n - 1, focusR + 1);
    else if (e.key === 'ArrowLeft') focusC = Math.max(0, focusC - 1);
    else if (e.key === 'ArrowRight') focusC = Math.min(n - 1, focusC + 1);
    else return;
    e.preventDefault();
    paint();
  });

  shell.tools.append(
    el('button', { className: 'btn btn-secondary', text: '💡 Hint', onClick: hint }),
    el('button', { className: 'btn btn-ghost', text: '↩ Undo', onClick: undo }),
    el('button', { className: 'btn btn-ghost', text: '🧹 Clear', onClick: clearBoard })
  );
  if (ctx.firstTime && !guided) {
    current = PRACTICE;
    drawChips();
    setGuide(true);
    showStep(0);
  } else load(level);

  return { element: shell.root, cleanup: () => scope.dispose() };
}
