import { playNote, playSfx } from '../audio';
import { drawnEl as el, setDrawn } from '../ui/dom';
import { DAILY } from './award';
import { dailyBalance } from './daily';
import { celebrate, createScope, gameShell, levelChips, levelName, nextFixedLevel, openingLevel, starText, svg, tomorrowNote, type GameCtx, type GameView } from './types';

/**
 * Kid side = coef mystery bags (each holding the child's gems) + kidConst gems.
 * Balanced when coef × kidSum + Σ kidConst = Σ other.
 */
export interface BalancePuzzle { text: string; coef: number; kidConst: number[]; other: number[]; hint: string }

export const WEIGHTS = [1, 2, 3, 5, 10] as const;

export const BALANCE_PUZZLES: BalancePuzzle[] = [
  { text: '3 + 4 = ?', coef: 1, kidConst: [], other: [3, 4], hint: 'Count up from 3: 4, 5, 6, 7…' },
  { text: '5 + 2 = ?', coef: 1, kidConst: [], other: [5, 2], hint: 'Start at 5 and hop 2 more.' },
  { text: '6 + 3 = ?', coef: 1, kidConst: [], other: [6, 3], hint: 'Start at 6 and hop 3 more.' },
  { text: '8 + 5 = ?', coef: 1, kidConst: [], other: [8, 5], hint: '8 + 2 makes 10, then 3 more!' },
  { text: '2 × 3 = ?', coef: 1, kidConst: [], other: [3, 3], hint: 'Two groups of 3: 3, 6!' },
  { text: '3 × 4 = ?', coef: 1, kidConst: [], other: [4, 4, 4], hint: 'Skip-count by 4: 4, 8, 12!' },
  { text: '3 + 3 + ? = 10', coef: 1, kidConst: [3, 3], other: [10], hint: '3 + 3 is 6. How far from 6 to 10?' },
  { text: '4 + 4 + ? = 11', coef: 1, kidConst: [4, 4], other: [11], hint: '4 + 4 is 8. How far from 8 to 11?' },
  { text: '? + 4 = 11', coef: 1, kidConst: [4], other: [11], hint: 'Take 4 off both sides: 11 − 4 = ?' },
  { text: '2 × ? = 10', coef: 2, kidConst: [], other: [10], hint: 'Both bags hold the same. Split 10 into 2 equal parts.' },
  { text: '? + ? = 14', coef: 2, kidConst: [], other: [14], hint: 'Same number twice makes 14. What is half of 14?' },
  { text: '2 × ? + 3 = 13', coef: 2, kidConst: [3], other: [13], hint: 'Take 3 off both sides first: 13 − 3 = 10. Then halve it!' },
];

const sum = (a: readonly number[]) => a.reduce((s, n) => s + n, 0);
export const answerOf = (p: BalancePuzzle) => (sum(p.other) - sum(p.kidConst)) / p.coef;

/** Colour + shape + number so every gem is readable without colour vision. */
const GEM: Record<number, { color: string; shape: string; icon: string }> = {
  1: { color: '#f472b6', shape: 'circle', icon: '●' },
  2: { color: '#60a5fa', shape: 'square', icon: '■' },
  3: { color: '#facc15', shape: 'triangle', icon: '▲' },
  5: { color: '#4ade80', shape: 'pentagon', icon: '⬟' },
  10: { color: '#a78bfa', shape: 'diamond', icon: '◆' },
};

function gemNode(value: number, kind: 'gem' | 'rock' | 'bag', label = String(value)): SVGGElement {
  const g = svg('g');
  const spec = GEM[value];
  const r = 15;
  let body: SVGElement;
  if (kind === 'bag') body = svg('path', { d: 'M-16 -30 Q-22 -2 -12 0 L12 0 Q22 -2 16 -30 Q0 -40 -16 -30 Z', fill: '#d6a46a' });
  else if (kind === 'rock' || !spec) body = svg('rect', { x: -18, y: -32, width: 36, height: 32, rx: 9, fill: '#cbd5e1' });
  else if (spec.shape === 'circle') body = svg('circle', { cx: 0, cy: -r, r, fill: spec.color });
  else if (spec.shape === 'square') body = svg('rect', { x: -r, y: -2 * r, width: 2 * r, height: 2 * r, rx: 4, fill: spec.color });
  else if (spec.shape === 'triangle') body = svg('polygon', { points: `0,${-2 * r - 4} ${r + 3},0 ${-r - 3},0`, fill: spec.color });
  else if (spec.shape === 'pentagon') body = svg('polygon', { points: `0,-34 17,-21 11,0 -11,0 -17,-21`, fill: spec.color });
  else body = svg('polygon', { points: `0,-36 18,-18 0,0 -18,-18`, fill: spec.color });
  body.setAttribute('class', 'mg-gem');
  const text = svg('text', { x: 0, y: kind === 'bag' ? -10 : -11, class: 'mg-gem-num' });
  text.textContent = label;
  g.append(body, text);
  return g;
}

export function renderBalance(ctx: GameCtx): GameView {
  const scope = createScope();
  const shell = gameShell('⚖️', 'Magic Balance Scale', ctx.back);
  shell.root.classList.add('mg-split');
  let level = openingLevel(ctx, BALANCE_PUZZLES.length);
  let puzzle = BALANCE_PUZZLES[0];
  let placed: number[] = [];
  let hints = 0;
  let solved = false;
  let angle = 0;
  let vel = 0;
  let target = 0;
  let animating = false;

  const PIVOT = [300, 96] as const;
  const ARM = 210;
  const beam = svg('g');
  const leftPan = svg('g');
  const rightPan = svg('g');
  const leftItems = svg('g', { transform: 'translate(0 64)' });
  const rightItems = svg('g', { transform: 'translate(0 64)' });
  const panShape = (items: SVGGElement) => [
    svg('line', { x1: 0, y1: 0, x2: -70, y2: 66, class: 'mg-string' }),
    svg('line', { x1: 0, y1: 0, x2: 70, y2: 66, class: 'mg-string' }),
    svg('path', { d: 'M-88 64 Q0 96 88 64 Z', class: 'mg-pan' }),
    items,
  ];
  leftPan.append(...panShape(leftItems));
  rightPan.append(...panShape(rightItems));
  beam.append(svg('rect', { x: -ARM - 10, y: -8, width: 2 * ARM + 20, height: 16, rx: 8, class: 'mg-beam' }));
  const scale = svg('svg', { viewBox: '0 0 600 300', class: 'mg-balance-svg', role: 'img', 'aria-label': 'Balance scale' });
  scale.append(
    svg('polygon', { points: `${PIVOT[0]},${PIVOT[1]} ${PIVOT[0] - 50},285 ${PIVOT[0] + 50},285`, class: 'mg-fulcrum' }),
    beam, leftPan, rightPan,
    svg('circle', { cx: PIVOT[0], cy: PIVOT[1], r: 10, class: 'mg-pivot' })
  );
  const equation = el('div', { className: 'mg-equation' });
  const live = el('div', { className: 'mg-live' });
  shell.body.append(equation, scale, live);

  function pose(): void {
    const rad = (angle * Math.PI) / 180;
    const dx = ARM * Math.cos(rad);
    const dy = ARM * Math.sin(rad);
    beam.setAttribute('transform', `translate(${PIVOT[0]} ${PIVOT[1]}) rotate(${angle})`);
    leftPan.setAttribute('transform', `translate(${PIVOT[0] - dx} ${PIVOT[1] - dy})`);
    rightPan.setAttribute('transform', `translate(${PIVOT[0] + dx} ${PIVOT[1] + dy})`);
  }

  function tick(): void {
    vel += (target - angle) * 0.08;
    vel *= 0.82;
    angle += vel;
    pose();
    if (Math.abs(target - angle) < 0.05 && Math.abs(vel) < 0.05) {
      angle = target;
      pose();
      animating = false;
      return;
    }
    scope.raf(tick);
  }

  const row = (nodes: SVGGElement[], host: SVGGElement) => {
    const gap = Math.min(40, 160 / Math.max(1, nodes.length - 1));
    nodes.forEach((n, i) => {
      const x = (i - (nodes.length - 1) / 2) * gap;
      n.setAttribute('transform', `translate(${x} 0)`);
    });
    host.replaceChildren(...nodes);
  };

  function update(): void {
    const p = puzzle;
    const kidSum = sum(placed);
    const kidSide = p.coef * kidSum + sum(p.kidConst);
    const otherSide = sum(p.other);
    row(p.other.map((v) => gemNode(v, 'rock')), leftItems);
    const kidNodes = [
      ...(p.coef === 1
        ? placed.map((v) => gemNode(v, 'gem'))
        : Array.from({ length: p.coef }, () => gemNode(0, 'bag', solved ? String(kidSum) : '?'))),
      ...p.kidConst.map((v) => gemNode(v, 'rock')),
    ];
    row(kidNodes, rightItems);
    target = Math.max(-14, Math.min(14, (kidSide - otherSide) * 2.5));
    if (ctx.reducedMotion) {
      angle = target;
      pose();
    } else if (!animating) {
      animating = true;
      scope.raf(tick);
    }
    setDrawn(equation, solved ? `✨ ${p.text.replace(/\?/g, String(kidSum))} ✓` : p.text);
    live.replaceChildren(
      el('span', { text: `Your gems: ${placed.length ? `${placed.join(' + ')} = ${kidSum}` : 'none yet'}` }),
      el('span', {
        className: 'mg-pill',
        text: kidSide === otherSide ? '⚖️ Balanced!' : kidSide < otherSide ? '⬆️ Your side is lighter' : '⬇️ Your side is heavier',
      })
    );
    if (kidSide === otherSide && placed.length && !solved) win();
  }

  function win(): void {
    solved = true;
    const stars = hints === 0 ? 3 : 2;
    const coins = ctx.complete(level, stars, '⚖️ Balance Wizard');
    playSfx('correct', ctx.muted);
    setDrawn(shell.status, `Perfectly balanced! ${starText(stars)}${tomorrowNote(level)}`);
    celebrate(shell.root, scope, `${levelName(level)} balanced!`, coins);
    nextBtn.hidden = level === BALANCE_PUZZLES.length - 1;
    update();
    drawChips();
  }

  function add(v: number): void {
    if (solved) return;
    if (placed.length >= 10) {
      shell.status.textContent = 'The pan is full! Try a bigger gem or Undo.';
      return;
    }
    placed = [...placed, v];
    playNote(392 + v * 30, 0.14, 'triangle', ctx.muted);
    update();
  }

  function load(i: number): void {
    shell.root.querySelector('.mg-celebrate')?.remove();
    level = i;
    placed = [];
    hints = 0;
    solved = false;
    nextBtn.hidden = true;
    puzzle = i < DAILY ? BALANCE_PUZZLES[i] : dailyBalance(ctx.daily.date, ctx.daily.grade + i - DAILY);
    const p = puzzle;
    shell.status.textContent =
      p.coef > 1
        ? 'Every 🎒 mystery bag holds YOUR gems. Make both sides balance!'
        : 'Tap gems to put them on your pan (right). Make it balance!';
    update();
    drawChips();
  }

  const drawChips = () => levelChips(shell.levels, BALANCE_PUZZLES.length, level, ctx.levelsDone(), load, undefined, ctx.daily);

  const nextBtn = el('button', { className: 'btn btn-primary', text: 'Next ▶', onClick: () => load(level < DAILY ? level + 1 : nextFixedLevel(ctx, BALANCE_PUZZLES.length)) });
  shell.tools.append(
    el('div', {
      className: 'mg-weight-tray',
      children: WEIGHTS.map((v) =>
        el('button', {
          className: `btn mg-weight mg-weight-${v}`,
          text: `${GEM[v].icon} ${v}`,
          attrs: { 'aria-label': `Add gem ${v}` },
          onClick: () => add(v),
        })
      ),
    }),
    el('button', { className: 'btn btn-ghost', text: '↩️ Undo', onClick: () => !solved && ((placed = placed.slice(0, -1)), update()) }),
    el('button', { className: 'btn btn-ghost', text: '🧹 Clear', onClick: () => !solved && ((placed = []), update()) }),
    el('button', {
      className: 'btn btn-secondary',
      text: '💡 Hint',
      onClick: () => {
        hints++;
        setDrawn(shell.status, `💡 ${puzzle.hint}`);
      },
    }),
    nextBtn
  );
  pose();
  load(level);

  return { element: shell.root, cleanup: () => scope.dispose() };
}
