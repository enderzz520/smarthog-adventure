import './sudoku.css';
import { playNote, playSfx } from '../audio';
import { drawnEl as el, setDrawn } from '../ui/dom';
import { DAILY, HINTED_STARS } from './award';
import { dailySudoku } from './daily';
import { boardLines } from './pencil';
import { celebrate, createScope, gameShell, levelChips, levelName, openingLevel, starText, tomorrowNote, type GameCtx, type GameView } from './types';

/** 4×4 boxes are 2×2. 6×6 boxes are 2 rows × 3 columns. */
export interface SudokuPuzzle {
  size: 4 | 6;
  boxR: 2;
  boxC: 2 | 3;
  puz: string[];
  sol: string[];
}

export const SUDOKU_PUZZLES: SudokuPuzzle[] = [
  { size: 4, boxR: 2, boxC: 2, puz: ['1402', '3041', '0304', '0120'], sol: ['1432', '3241', '2314', '4123'] },
  { size: 4, boxR: 2, boxC: 2, puz: ['0204', '4130', '0001', '1023'], sol: ['3214', '4132', '2341', '1423'] },
  { size: 4, boxR: 2, boxC: 2, puz: ['0030', '3004', '1423', '0001'], sol: ['4132', '3214', '1423', '2341'] },
  { size: 4, boxR: 2, boxC: 2, puz: ['3201', '4003', '0000', '0010'], sol: ['3241', '4123', '1432', '2314'] },
  { size: 6, boxR: 2, boxC: 3, puz: ['025104', '341520', '034005', '010043', '063002', '402360'], sol: ['625134', '341526', '234615', '516243', '163452', '452361'] },
  { size: 6, boxR: 2, boxC: 3, puz: ['060200', '302000', '634102', '520340', '256031', '100600'], sol: ['465213', '312564', '634152', '521346', '256431', '143625'] },
  { size: 6, boxR: 2, boxC: 3, puz: ['000153', '300020', '500602', '020340', '400501', '605034'], sol: ['264153', '351426', '543612', '126345', '432561', '615234'] },
  { size: 6, boxR: 2, boxC: 3, puz: ['200103', '010000', '400016', '100304', '004201', '300405'], sol: ['246153', '513642', '432516', '165324', '654231', '321465'] },
];

const ISLAND = ['🐚', '🦀', '⭐', '🐢', '🐬', '🌺'];
const NOTES = [523.25, 587.33, 659.25, 698.46, 783.99, 880];

const digits = (row: string) => [...row].map((ch) => Number(ch));

export function renderSudoku(ctx: GameCtx): GameView {
  const scope = createScope();
  const shell = gameShell('🔢', 'Mini Sudoku', ctx.back);
  shell.root.classList.add('mg-split');
  if (ctx.reducedMotion) shell.root.classList.add('mg-calm');

  const puzzleAt = (i: number) =>
    i < DAILY ? SUDOKU_PUZZLES[i] : dailySudoku(ctx.daily.date, ctx.daily.grade + i - DAILY);
  let level = openingLevel(ctx, SUDOKU_PUZZLES.length);
  let emoji = false;
  let n = 4;
  let boxR = 2;
  let boxC = 2;
  let start: number[] = [];
  let solution: number[] = [];
  let given: boolean[] = [];
  let grid: number[] = [];
  let selected: number | null = null;
  let history: number[][] = [];
  let won = false;

  const toggle = el('button', {
    className: 'btn btn-ghost mg-sudoku-toggle',
    text: '🐚 Island Emoji',
    attrs: { type: 'button', 'aria-pressed': 'false' },
    onClick: () => {
      emoji = !emoji;
      setDrawn(toggle, emoji ? '123 Numbers' : '🐚 Island Emoji');
      toggle.setAttribute('aria-pressed', String(emoji));
      playSfx('click', ctx.muted);
      paint();
    },
  });
  const gridEl = el('div', { className: 'mg-sudoku-grid', attrs: { role: 'grid', 'aria-label': 'Sudoku board' } });
  const keysEl = el('div', { className: 'mg-sudoku-keys', attrs: { role: 'group', 'aria-label': 'Number keypad' } });
  const keyBtns = Array.from({ length: 6 }, (_, i) => {
    const value = i + 1;
    return el('button', {
      className: 'btn mg-sudoku-key',
      text: String(value),
      attrs: { type: 'button', 'aria-label': `Number ${value}` },
      onClick: () => place(value),
    });
  });
  const eraseBtn = el('button', {
    className: 'btn btn-ghost mg-sudoku-key is-erase',
    text: '🧽 Erase',
    attrs: { type: 'button', 'aria-label': 'Erase' },
    onClick: () => erase(),
  });
  keysEl.append(...keyBtns, eraseBtn);
  const board = el('div', { className: 'mg-sudoku', children: [toggle, gridEl, keysEl] });
  shell.body.append(board);

  function symbol(value: number): string {
    if (value <= 0) return '';
    return emoji ? ISLAND[value - 1] : String(value);
  }

  function whereOf(index: number): 'row' | 'column' | 'box' | null {
    const value = grid[index];
    if (!value) return null;
    const r = Math.floor(index / n);
    const c = index % n;
    for (let i = 0; i < n; i++) {
      if (i !== c && grid[r * n + i] === value) return 'row';
    }
    for (let i = 0; i < n; i++) {
      if (i !== r && grid[i * n + c] === value) return 'column';
    }
    const r0 = Math.floor(r / boxR) * boxR;
    const c0 = Math.floor(c / boxC) * boxC;
    for (let rr = r0; rr < r0 + boxR; rr++) {
      for (let cc = c0; cc < c0 + boxC; cc++) {
        if ((rr !== r || cc !== c) && grid[rr * n + cc] === value) return 'box';
      }
    }
    return null;
  }

  function firstConflict(): number | null {
    for (let i = 0; i < grid.length; i++) if (whereOf(i)) return i;
    return null;
  }

  function tipFor(index: number): string {
    const where = whereOf(index);
    return where ? `Another ${symbol(grid[index])} is already in this ${where}!` : '';
  }

  function pushHistory(): void {
    history.push(grid.slice());
    if (history.length > 200) history.shift();
  }

  function isSolved(): boolean {
    if (grid.every((v, i) => v === solution[i])) return true;
    return grid.every((v) => v !== 0) && firstConflict() == null;
  }

  const openSquares = () => given.filter((isGiven) => !isGiven).length;

  function maybeWin(): void {
    if (won || !isSolved()) return;
    won = true;
    const hinted = ctx.hints.most(level, openSquares());
    const stars = hinted ? HINTED_STARS : 3;
    const coins = ctx.complete(level, stars, n === 4 ? '4×4 Sudoku' : '6×6 Sudoku', hinted);
    playSfx('victory', ctx.muted);
    setDrawn(shell.status, `You solved it! ${starText(stars)}${tomorrowNote(level)}`);
    celebrate(shell.root, scope, `${levelName(level)} solved!`, coins);
    drawChips();
  }

  function describe(index: number): void {
    const where = whereOf(index);
    if (where) {
      setDrawn(shell.status, tipFor(index));
      return;
    }
    const other = firstConflict();
    if (other != null) {
      setDrawn(shell.status, tipFor(other));
      return;
    }
    if (given[index]) {
      setDrawn(shell.status, `Starter ${symbol(grid[index])}. Same ones glow gold.`);
      return;
    }
    setDrawn(shell.status, grid[index] ? 'Change it, or 🧽 Erase.' : 'Pick a number for this square.');
  }

  function paint(): void {
    gridEl.style.setProperty('--n', String(n));
    gridEl.replaceChildren(
      ...grid.map((value, i) => {
        const index = i;
        const r = Math.floor(i / n);
        const c = i % n;
        const classes = ['mg-sudoku-cell', given[i] ? 'is-given' : 'is-edit'];
        if (selected != null && !given[selected]) {
          const sr = Math.floor(selected / n);
          const sc = selected % n;
          const sameBox = Math.floor(r / boxR) === Math.floor(sr / boxR) && Math.floor(c / boxC) === Math.floor(sc / boxC);
          if (r === sr || c === sc || sameBox) classes.push('is-peer');
        }
        if (selected != null && grid[selected] !== 0 && value === grid[selected]) classes.push('is-match');
        if (i === selected) classes.push('is-selected');
        if (whereOf(i)) classes.push('is-conflict');
        const shown = symbol(value);
        const kind = given[i] ? 'starter' : value ? 'your number' : 'empty';
        return el('button', {
          className: classes.join(' '),
          text: shown,
          attrs: {
            type: 'button',
            role: 'gridcell',
            'aria-selected': String(i === selected),
            'aria-readonly': String(given[i]),
            'aria-label': `Row ${r + 1}, column ${c + 1}, ${kind}${shown ? ` ${shown}` : ''}`,
          },
          onClick: () => {
            selected = index;
            playSfx('click', ctx.muted);
            describe(index);
            paint();
          },
        });
      }),
      boardLines(n, (r1, c1, r2, c2) => Math.floor(r1 / boxR) !== Math.floor(r2 / boxR) || Math.floor(c1 / boxC) !== Math.floor(c2 / boxC))
    );
    keysEl.style.setProperty('--k', String(n));
    keyBtns.forEach((btn, i) => {
      const value = i + 1;
      btn.hidden = value > n;
      setDrawn(btn, symbol(value));
      btn.setAttribute('aria-label', emoji ? `Island ${symbol(value)}` : `Number ${value}`);
    });
  }

  function place(value: number): void {
    if (value < 1 || value > n) return;
    if (selected == null) {
      shell.status.textContent = 'Tap a square first, then a number.';
      return;
    }
    if (given[selected]) {
      shell.status.textContent = 'That square is a starter — pick an empty one.';
      playSfx('gentle', ctx.muted);
      return;
    }
    if (grid[selected] === value) return;
    pushHistory();
    grid[selected] = value;
    won = false;
    paint();
    if (isSolved()) {
      maybeWin();
      return;
    }
    const where = whereOf(selected);
    if (where) {
      playSfx('gentle', ctx.muted);
      setDrawn(shell.status, `Another ${symbol(value)} is already in this ${where}!`);
      return;
    }
    playNote(NOTES[value - 1], 0.12, 'triangle', ctx.muted);
    const other = firstConflict();
    setDrawn(shell.status, other == null ? 'That square looks clear.' : tipFor(other));
  }

  function erase(): void {
    if (selected == null) {
      setDrawn(shell.status, 'Tap a square, then 🧽 Erase.');
      return;
    }
    if (given[selected]) {
      shell.status.textContent = 'Starters stay. Erase a number you wrote.';
      playSfx('gentle', ctx.muted);
      return;
    }
    if (grid[selected] === 0) {
      shell.status.textContent = 'This square is already empty.';
      return;
    }
    pushHistory();
    grid[selected] = 0;
    won = false;
    playSfx('click', ctx.muted);
    const other = firstConflict();
    setDrawn(shell.status, other == null ? 'Erased. Pick a new number.' : tipFor(other));
    paint();
  }

  function move(dr: number, dc: number): void {
    if (selected == null) selected = 0;
    else {
      const r = Math.max(0, Math.min(n - 1, Math.floor(selected / n) + dr));
      const c = Math.max(0, Math.min(n - 1, (selected % n) + dc));
      selected = r * n + c;
    }
    describe(selected);
    paint();
  }

  function hint(): void {
    const open: number[] = [];
    for (let i = 0; i < grid.length; i++) {
      if (!given[i] && grid[i] !== solution[i]) open.push(i);
    }
    if (!open.length) {
      shell.status.textContent = won ? 'You already solved this one!' : 'Every open square already matches.';
      return;
    }
    const index = selected != null && open.includes(selected) ? selected : (open.find((i) => grid[i] === 0) ?? open[0]);
    pushHistory();
    grid[index] = solution[index];
    const note = ctx.hints.give(level, index, openSquares());
    selected = index;
    won = false;
    const sym = symbol(grid[index]);
    paint();
    if (isSolved()) {
      maybeWin();
      return;
    }
    playNote(NOTES[grid[index] - 1], 0.16, 'triangle', ctx.muted);
    const where = whereOf(index);
    setDrawn(shell.status, where
      ? `💡 ${sym} belongs here. Another ${sym} is already in this ${where}!${note}`
      : `💡 ${sym} belongs here. Check the row, column, and box.${note}`);
  }

  function undo(): void {
    const prev = history.pop();
    if (!prev) {
      shell.status.textContent = 'Nothing to undo yet.';
      return;
    }
    grid = prev;
    won = isSolved();
    playSfx('click', ctx.muted);
    shell.status.textContent = 'Undid that step.';
    if (selected != null && whereOf(selected)) setDrawn(shell.status, tipFor(selected));
    else if (firstConflict() != null) setDrawn(shell.status, tipFor(firstConflict()!));
    paint();
  }

  function reset(): void {
    if (grid.every((v, i) => v === start[i])) {
      shell.status.textContent = 'It is already back to the starters.';
      return;
    }
    pushHistory();
    grid = start.slice();
    won = false;
    playSfx('click', ctx.muted);
    shell.status.textContent = 'Cleared your numbers. The starters stayed.';
    paint();
  }

  function load(i: number): void {
    scope.clearTimers();
    shell.root.querySelector('.mg-celebrate')?.remove();
    level = i;
    const puzzle = puzzleAt(i);
    n = puzzle.size;
    boxR = puzzle.boxR;
    boxC = puzzle.boxC;
    start = puzzle.puz.flatMap(digits);
    solution = puzzle.sol.flatMap(digits);
    given = start.map((v) => v !== 0);
    grid = start.slice();
    history = [];
    selected = null;
    won = false;
    const kind = puzzle.size === 4 ? '4×4' : '6×6';
    shell.status.textContent = `${kind} puzzle. Each symbol once in every row, column, and box.`;
    drawChips();
    paint();
  }

  const drawChips = () => levelChips(shell.levels, SUDOKU_PUZZLES.length, level, ctx.levelsDone(), load, undefined, ctx.daily);

  scope.on(window, 'keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const target = e.target instanceof HTMLElement ? e.target : null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
    if (e.key >= '1' && e.key <= '6') {
      const value = Number(e.key);
      if (value <= n) {
        e.preventDefault();
        place(value);
      }
      return;
    }
    if (e.key === 'Backspace' || e.key === 'Delete') {
      e.preventDefault();
      erase();
      return;
    }
    const step: Record<string, [number, number]> = {
      ArrowUp: [-1, 0],
      ArrowDown: [1, 0],
      ArrowLeft: [0, -1],
      ArrowRight: [0, 1],
    };
    const dir = step[e.key];
    if (!dir) return;
    e.preventDefault();
    move(dir[0], dir[1]);
  });

  shell.tools.append(
    el('button', { className: 'btn btn-secondary', text: '💡 Hint', attrs: { type: 'button' }, onClick: hint }),
    el('button', { className: 'btn btn-ghost', text: '↩ Undo', attrs: { type: 'button' }, onClick: undo }),
    el('button', { className: 'btn btn-ghost', text: '🔄 Reset', attrs: { type: 'button' }, onClick: reset })
  );
  load(level);

  return { element: shell.root, cleanup: () => scope.dispose() };
}
