import { playNote, playSfx } from '../audio';
import { el } from '../ui/dom';
import { celebrate, createScope, gameShell, levelChips, starText, type GameCtx, type GameView } from './types';

export type Dir = 'U' | 'D' | 'L' | 'R';
export interface Block { dir: Dir; times: number }
/** Grid legend: H hero, C chest, * star, P puddle, K sleeping crab, # rock, . sand */
export interface CoderLevel { grid: string[]; maxBlocks: number; loops: boolean; solution: Block[] }

const b = (dir: Dir, times = 1): Block => ({ dir, times });

export const CODER_LEVELS: CoderLevel[] = [
  { loops: false, maxBlocks: 6, grid: ['.....', '.....', 'H.*.C', '.....', '.....'],
    solution: [b('R'), b('R'), b('R'), b('R')] },
  { loops: false, maxBlocks: 8, grid: ['H.*..', '.....', '....C', '.....', '.....'],
    solution: [b('R'), b('R'), b('R'), b('R'), b('D'), b('D')] },
  { loops: false, maxBlocks: 8, grid: ['.....', 'H.P.C', '..*..', '.....', '.....'],
    solution: [b('D'), b('R'), b('R'), b('R'), b('U'), b('R')] },
  { loops: false, maxBlocks: 10, grid: ['H.#..', '..#..', '...*.', '.K...', '....C'],
    solution: [b('D'), b('R'), b('D'), b('R'), b('R'), b('D'), b('D'), b('R')] },
  { loops: true, maxBlocks: 4, grid: ['......', '......', 'H..*.C', '......', '......', '......'],
    solution: [b('R', 3), b('R', 2)] },
  { loops: true, maxBlocks: 5, grid: ['H..*..', '......', '......', '...C..', '......', '......'],
    solution: [b('R', 3), b('D', 3)] },
  { loops: true, maxBlocks: 9, grid: ['H.....', '###.##', '...*..', '.K....', '.....*', '....PC'],
    solution: [b('R', 3), b('D', 2), b('R', 2), b('D', 3)] },
  { loops: true, maxBlocks: 9, grid: ['H.P...', '..P...', '..P...', '...*..', '.KK...', '.....C'],
    solution: [b('D', 3), b('R', 3), b('R', 2), b('D', 2)] },
  { loops: true, maxBlocks: 12, grid: ['*....H', '.####.', '.K....', '.####.', '......', '...*.C'],
    solution: [b('L', 3), b('L', 2), b('D', 3), b('D', 2), b('R', 3), b('R', 2)] },
  { loops: true, maxBlocks: 11, grid: ['H.P...', '..P.*.', '......', '..KK.*', '......', '#....C'],
    solution: [b('D', 2), b('R', 3), b('U'), b('R', 2), b('D', 3), b('D')] },
];

export const cost = (blocks: Block[]) => blocks.reduce((s, x) => s + (x.times > 1 ? 2 : 1), 0);
const DELTA: Record<Dir, [number, number]> = { U: [0, -1], D: [0, 1], L: [-1, 0], R: [1, 0] };
const ICON: Record<Dir, string> = { U: '⬆️', D: '⬇️', L: '⬅️', R: '➡️' };
const CELL: Record<string, string> = { C: '🎁', '*': '⭐', P: '💧', K: '🦀', '#': '🪨', '.': '', H: '' };

export type Outcome = 'win' | 'bump' | 'puddle' | 'crab' | 'nostars' | 'short';
export interface Step { x: number; y: number; block: number }

export function runProgram(level: CoderLevel, blocks: Block[]): { steps: Step[]; outcome: Outcome; failBlock: number } {
  const g = level.grid;
  let y = g.findIndex((row) => row.includes('H'));
  let x = g[y].indexOf('H');
  const stars = new Set<string>();
  g.forEach((row, ry) => [...row].forEach((c, rx) => c === '*' && stars.add(`${rx},${ry}`)));
  const steps: Step[] = [];
  for (let i = 0; i < blocks.length; i++) {
    for (let t = 0; t < blocks[i].times; t++) {
      const nx = x + DELTA[blocks[i].dir][0];
      const ny = y + DELTA[blocks[i].dir][1];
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

const GIGGLE: Record<Exclude<Outcome, 'win'>, string> = {
  bump: 'Boing! 🪨 SmartHog bumped into something.',
  puddle: 'Splish-splash! 💧 A puddle — SmartHog giggles.',
  crab: 'Shhh! 🦀 That crab is napping.',
  nostars: 'Treasure found, but some ⭐ are still waiting!',
  short: 'SmartHog stopped before the 🎁 — add more blocks!',
};

export function renderCoder(ctx: GameCtx): GameView {
  const scope = createScope();
  const shell = gameShell('🧭', 'Critter Path Coder', ctx.back);
  let level = Math.min(ctx.levelsDone().length, CODER_LEVELS.length - 1);
  let program: Block[] = [];
  let history: Block[][] = [];
  let running = false;

  const grid = el('div', { className: 'mg-coder-grid', attrs: { role: 'grid' } });
  const programRow = el('div', { className: 'mg-program', attrs: { 'aria-label': 'Your program' } });
  const budget = el('span', { className: 'mg-pill' });
  const palette = el('div', { className: 'mg-palette' });
  shell.body.append(grid, el('div', { className: 'mg-program-wrap', children: [budget, programRow] }), palette);

  function drawGrid(hero?: { x: number; y: number }, collected = new Set<string>(), giggle = false): void {
    const g = CODER_LEVELS[level].grid;
    grid.style.setProperty('--n', String(g.length));
    if (!hero) {
      const hy = g.findIndex((row) => row.includes('H'));
      hero = { x: g[hy].indexOf('H'), y: hy };
    }
    grid.replaceChildren(
      ...g.flatMap((row, y) =>
        [...row].map((c, x) => {
          const here = hero!.x === x && hero!.y === y;
          const shown = c === '*' && collected.has(`${x},${y}`) ? '' : CELL[c];
          return el('div', {
            className: `mg-cell mg-cell-${c === '#' ? 'rock' : c === 'P' ? 'puddle' : 'sand'}${here ? ' has-hero' : ''}${here && giggle ? ' mg-giggle' : ''}`,
            text: here ? '🦔' : shown,
          });
        })
      )
    );
  }

  function drawProgram(active = -1, flag = -1): void {
    const lv = CODER_LEVELS[level];
    budget.textContent = `🧱 ${cost(program)} / ${lv.maxBlocks}`;
    programRow.replaceChildren(
      ...(program.length
        ? program.map((blk, i) =>
            el('span', {
              className: `mg-block${i === active ? ' is-running' : ''}${i === flag ? ' is-flagged' : ''}`,
              text: `${ICON[blk.dir]}${blk.times > 1 ? `×${blk.times}` : ''}`,
            })
          )
        : [el('span', { className: 'mg-program-empty', text: 'Tap arrows to build a path ✨' })])
    );
  }

  function edit(next: Block[]): void {
    if (running) return;
    if (cost(next) > CODER_LEVELS[level].maxBlocks) {
      shell.status.textContent = CODER_LEVELS[level].loops
        ? 'Out of blocks! A 🔁 loop can save space.'
        : 'Out of blocks! Try a shorter path.';
      playSfx('gentle', ctx.muted);
      return;
    }
    history.push(program);
    program = next;
    playSfx('click', ctx.muted);
    drawProgram();
  }

  function stop(): void {
    scope.clearTimers();
    shell.root.querySelector('.mg-celebrate')?.remove();
    running = false;
    drawGrid();
    drawProgram();
    playBtn.textContent = '▶️ Play';
  }

  function play(): void {
    if (running) return stop();
    if (!program.length) {
      shell.status.textContent = 'Add some arrow blocks first! ⬆️⬇️⬅️➡️';
      return;
    }
    const lv = CODER_LEVELS[level];
    const run = runProgram(lv, program);
    running = true;
    playBtn.textContent = '⏹ Stop';
    shell.status.textContent = 'Go, SmartHog, go! 🦔';
    const collected = new Set<string>();
    const speed = 460;
    run.steps.forEach((s, i) => {
      scope.timeout(() => {
        if (lv.grid[s.y][s.x] === '*') collected.add(`${s.x},${s.y}`);
        drawGrid(s, collected);
        drawProgram(s.block);
        playNote([523.25, 587.33, 659.25, 783.99, 880][i % 5], 0.12, 'triangle', ctx.muted);
      }, i * speed);
    });
    scope.timeout(() => {
      running = false;
      playBtn.textContent = '▶️ Play';
      const last = run.steps[run.steps.length - 1];
      if (run.outcome === 'win') {
        const stars = cost(program) <= cost(lv.solution) ? 3 : 2;
        const coins = ctx.complete(level, stars, '🧭 Path Coder');
        playSfx('victory', ctx.muted);
        shell.status.textContent = `Treasure! 🎁 ${starText(stars)}`;
        celebrate(shell.root, scope, `Level ${level + 1} solved!`, coins);
        drawChips();
        return;
      }
      playSfx('tickle', ctx.muted);
      drawGrid(last, collected, !ctx.reducedMotion);
      drawProgram(-1, run.failBlock);
      shell.status.textContent = `${GIGGLE[run.outcome]} Try tweaking step ${run.failBlock + 1}!`;
    }, run.steps.length * speed + 120);
  }

  function hint(): void {
    const sol = CODER_LEVELS[level].solution;
    const i = program.findIndex((blk, k) => !sol[k] || blk.dir !== sol[k].dir || blk.times !== sol[k].times);
    if (i >= 0) {
      drawProgram(-1, i);
      shell.status.textContent = `💡 Try tweaking step ${i + 1}. One path uses ${ICON[sol[i]?.dir ?? 'R']}${(sol[i]?.times ?? 1) > 1 ? `×${sol[i].times}` : ''} there.`;
    } else if (program.length < sol.length) {
      const nx = sol[program.length];
      shell.status.textContent = `💡 Next, try ${ICON[nx.dir]}${nx.times > 1 ? `×${nx.times}` : ''}`;
    } else {
      shell.status.textContent = '💡 Looks great — press ▶️ Play!';
    }
  }

  function load(i: number): void {
    stop();
    level = i;
    program = [];
    history = [];
    const lv = CODER_LEVELS[i];
    loopBtns.forEach((btn) => (btn.hidden = !lv.loops));
    shell.status.textContent = lv.loops
      ? 'Collect every ⭐ then reach the 🎁. New! 🔁 repeats your last block.'
      : 'Collect every ⭐ then reach the 🎁. Avoid 💧 puddles and 🦀 crabs!';
    drawGrid();
    drawProgram();
    drawChips();
  }

  const drawChips = () => levelChips(shell.levels, CODER_LEVELS.length, level, ctx.levelsDone(), load);

  const addLoop = (times: number) => {
    const last = program[program.length - 1];
    if (!last) {
      shell.status.textContent = 'Add an arrow first, then 🔁 repeats it!';
      return;
    }
    edit([...program.slice(0, -1), { dir: last.dir, times }]);
  };
  const loopBtns = [2, 3].map((n) =>
    el('button', { className: 'btn btn-accent mg-code-btn', text: `🔁 ×${n}`, onClick: () => addLoop(n) })
  );
  palette.append(
    ...(['U', 'D', 'L', 'R'] as Dir[]).map((d) =>
      el('button', {
        className: 'btn mg-code-btn',
        text: ICON[d],
        attrs: { 'aria-label': `Move ${{ U: 'up', D: 'down', L: 'left', R: 'right' }[d]}` },
        onClick: () => edit([...program, b(d)]),
      })
    ),
    ...loopBtns
  );
  const playBtn = el('button', { className: 'btn btn-primary', text: '▶️ Play', onClick: play });
  shell.tools.append(
    playBtn,
    el('button', { className: 'btn btn-ghost', text: '↩️ Undo', onClick: () => !running && history.length && ((program = history.pop()!), drawProgram()) }),
    el('button', { className: 'btn btn-ghost', text: '🧹 Clear', onClick: () => edit([]) }),
    el('button', { className: 'btn btn-accent', text: '💡 Hint', onClick: hint })
  );
  load(level);

  return { element: shell.root, cleanup: () => scope.dispose() };
}
