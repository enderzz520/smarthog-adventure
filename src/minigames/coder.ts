import { playNote, playSfx } from '../audio';
import { drawnEl as el, setDrawn } from '../ui/dom';
import { DAILY, HINTED_STARS } from './award';
import { CODER_LEVELS, cost, repeatsFor, runProgram, type Block, type Dir, type Outcome } from './coderLevels';
import { dailyCoder } from './daily';
import { celebrate, createScope, gameShell, levelChips, levelName, openingLevel, starText, tomorrowNote, type GameCtx, type GameView } from './types';

const ICON: Record<Dir, string> = { U: '⬆️', D: '⬇️', L: '⬅️', R: '➡️' };
const DIR_NAME: Record<Dir, string> = { U: 'up', D: 'down', L: 'left', R: 'right' };
const DIRS: Dir[] = ['U', 'D', 'L', 'R'];
const CELL: Record<string, string> = { C: '🎁', '*': '⭐', P: '💧', K: '🦀', '#': '🪨', '.': '', H: '' };
const blockText = ({ dir, times, alt }: Block) => `${ICON[dir]}${times > 1 ? `×${times}` : ''}${alt ? ` ❓${ICON[alt]}` : ''}`;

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
  shell.root.classList.add('mg-coder');
  let level = openingLevel(ctx, CODER_LEVELS.length);
  let lv = CODER_LEVELS[0];
  let program: Block[] = [];
  let history: Block[][] = [];
  let running = false;

  const grid = el('div', { className: 'mg-coder-grid', attrs: { role: 'grid' } });
  const programRow = el('div', { className: 'mg-program', attrs: { 'aria-label': 'Your program' } });
  const budget = el('span', { className: 'mg-pill' });
  const palette = el('div', { className: 'mg-palette' });
  shell.body.append(grid, el('div', { className: 'mg-program-wrap', children: [budget, programRow] }), palette);

  function drawGrid(hero?: { x: number; y: number }, collected = new Set<string>(), giggle = false): void {
    const g = lv.grid;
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
    setDrawn(budget, `🧱 ${cost(program)} / ${lv.maxBlocks}`);
    programRow.replaceChildren(
      ...(program.length
        ? program.map((blk, i) =>
            el('span', {
              className: `mg-block${i === active ? ' is-running' : ''}${i === flag ? ' is-flagged' : ''}`,
              text: blockText(blk),
            })
          )
        : [el('span', { className: 'mg-program-empty', text: 'Tap arrows to build a path ✨' })])
    );
  }

  function edit(next: Block[]): void {
    if (running) return;
    if (cost(next) > lv.maxBlocks) {
      setDrawn(shell.status, lv.loops
        ? 'Out of blocks! A 🔁 loop can save space.'
        : 'Out of blocks! Try a shorter path.');
      playSfx('gentle', ctx.muted);
      return;
    }
    history.push(program);
    program = next;
    playSfx('click', ctx.muted);
    drawProgram();
    showGoal();
  }

  /** What to do here. Takes the place of a tip about a path that has changed since. */
  function showGoal(): void {
    setDrawn(shell.status, lv.ifs
      ? 'Collect every ⭐ then reach the 🎁. Tap ❓ and an arrow: if the way is blocked, SmartHog goes there instead!'
      : lv.loops
      ? 'Collect every ⭐ then reach the 🎁. New! 🔁 repeats your last block.'
      : 'Collect every ⭐ then reach the 🎁. Avoid 💧 puddles and 🦀 crabs!');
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
      setDrawn(shell.status, 'Add some arrow blocks first! ⬆️⬇️⬅️➡️');
      return;
    }
    const run = runProgram(lv, program);
    running = true;
    setDrawn(playBtn, '⏹ Stop');
    setDrawn(shell.status, 'Go, SmartHog, go! 🦔');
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
        const hinted = ctx.hints.most(level, lv.solution.length);
        const stars = hinted ? HINTED_STARS : cost(program) <= cost(lv.solution) ? 3 : 2;
        const coins = ctx.complete(level, stars, '🧭 Path Coder', hinted);
        playSfx('victory', ctx.muted);
        setDrawn(shell.status, `Treasure! 🎁 ${starText(stars)}${tomorrowNote(level)}`);
        celebrate(shell.root, scope, `${levelName(level)} solved!`, coins);
        drawChips();
        return;
      }
      playSfx('tickle', ctx.muted);
      drawGrid(last, collected, !ctx.reducedMotion);
      drawProgram(-1, run.failBlock);
      setDrawn(shell.status, `${GIGGLE[run.outcome]} Try tweaking step ${run.failBlock + 1}!`);
    }, run.steps.length * speed + 120);
  }

  function hint(): void {
    const sol = lv.solution;
    const i = program.findIndex((blk, k) => !sol[k] || blockText(blk) !== blockText(sol[k]));
    const next = i >= 0 ? i : program.length;
    // A path of one block: she hears it before the hint that gives it all away
    const first = sol[next] && sol.length === 1 ? ctx.hints.warn(level, 1) : '';
    if (first) {
      setDrawn(shell.status, `💡 One block is the whole path here!${first}`);
      return;
    }
    const note = sol[next] ? ctx.hints.give(level, next, lv.solution.length) : '';
    if (i >= 0) {
      drawProgram(-1, i);
      setDrawn(shell.status, `💡 Try tweaking step ${i + 1}. ${sol[i] ? `One path uses ${blockText(sol[i])} there.${note}` : ''}`);
    } else if (program.length < sol.length) {
      setDrawn(shell.status, `💡 Next, try ${blockText(sol[program.length])}.${note}`);
    } else {
      setDrawn(shell.status, '💡 Looks great — press ▶️ Play!');
    }
  }

  function load(i: number): void {
    level = i;
    lv = i < DAILY ? CODER_LEVELS[i] : dailyCoder(ctx.daily.date, ctx.daily.grade + i - DAILY);
    program = [];
    history = [];
    stop();
    ifRow.hidden = !lv.ifs;
    loopBtns.forEach((btn, k) => (btn.hidden = !repeatsFor(lv).includes(REPEATS[k])));
    showGoal();
    drawChips();
  }

  const drawChips = () => {
    levelChips(shell.levels, CODER_LEVELS.length, level, ctx.levelsDone(), load, undefined, ctx.daily);
  };

  const changeLast = (change: Partial<Block>, what: string) => {
    const last = program[program.length - 1];
    if (!last) {
      shell.status.textContent = `Add an arrow first, then ${what}!`;
      return;
    }
    if (change.alt === last.dir) {
      setDrawn(shell.status, `That block already goes ${DIR_NAME[last.dir]}. Pick another way for ❓.`);
      return;
    }
    edit([...program.slice(0, -1), { ...last, ...change }]);
  };
  const REPEATS = [2, 3, 5];
  const loopBtns = REPEATS.map((n) =>
    el('button', { className: 'btn btn-secondary mg-code-btn', text: `🔁 ×${n}`, onClick: () => changeLast({ times: n }, '🔁 repeats it') })
  );
  const ifRow = el('div', {
    className: 'mg-palette mg-if-row',
    children: [
      el('span', { className: 'mg-if-label', text: '❓ If blocked, go' }),
      ...DIRS.map((d) =>
        el('button', {
          className: 'btn btn-ghost mg-code-btn',
          text: ICON[d],
          attrs: { 'aria-label': `If blocked, go ${DIR_NAME[d]}` },
          onClick: () => changeLast({ alt: d }, '❓ tells it what to do when blocked'),
        })
      ),
    ],
  });
  palette.after(ifRow);
  palette.append(
    ...DIRS.map((d) =>
      el('button', {
        className: 'btn mg-code-btn',
        text: ICON[d],
        attrs: { 'aria-label': `Move ${DIR_NAME[d]}` },
        onClick: () => edit([...program, { dir: d, times: 1 }]),
      })
    ),
    ...loopBtns
  );
  const playBtn = el('button', { className: 'btn btn-primary', text: '▶️ Play', onClick: play });
  shell.tools.append(
    playBtn,
    el('button', { className: 'btn btn-ghost', text: '↩️ Undo', onClick: () => !running && history.length && ((program = history.pop()!), drawProgram(), showGoal()) }),
    el('button', { className: 'btn btn-ghost', text: '🧹 Clear', onClick: () => edit([]) }),
    el('button', { className: 'btn btn-secondary', text: '💡 Hint', onClick: hint })
  );
  load(level);

  return { element: shell.root, cleanup: () => scope.dispose() };
}
