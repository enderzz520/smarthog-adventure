import { playNote, playSfx } from '../audio';
import { drawnEl as el, setDrawn } from '../ui/dom';
import { DAILY } from './award';
import { dailyBalance } from './daily';
import { handLine, pencils, type XY } from './pencil';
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
  1: { color: '#f287b5', shape: 'circle', icon: '●' },
  2: { color: '#6fade6', shape: 'square', icon: '■' },
  3: { color: '#f8cf4c', shape: 'triangle', icon: '▲' },
  5: { color: '#86cb74', shape: 'pentagon', icon: '⬟' },
  10: { color: '#b094e0', shape: 'diamond', icon: '◆' },
};

/** Standing on the pan at 0,0 */
const CORNERS: Record<string, XY[]> = {
  square: [[-15, -30], [15, -30], [15, 0], [-15, 0]],
  triangle: [[0, -36], [19, 0], [-19, 0]],
  pentagon: [[0, -34], [18, -21], [11, 0], [-11, 0], [-18, -21]],
  diamond: [[0, -38], [19, -19], [0, 0], [-19, -19]],
};

function gemNode(value: number, kind: 'gem' | 'rock' | 'bag', label = String(value)): SVGGElement {
  const g = svg('g');
  const spec = kind === 'gem' ? GEM[value] : undefined;
  const r = 15;
  const paint = `url(#pencil-${kind === 'gem' ? `gem${value}` : kind})`;
  // The same outline three times: colour, light from the upper left, pencil line
  if (kind === 'gem' && spec?.shape === 'circle') {
    g.append(
      ...[paint, 'url(#pencil-light)'].map((fill) => svg('circle', { cx: 0, cy: -r, r, fill })),
      svg('ellipse', { cx: 0.4, cy: -r, rx: r, ry: r - 0.6, class: 'mg-gem-line' }),
      svg('ellipse', { cx: -0.3, cy: -r - 0.3, rx: r - 0.7, ry: r, class: 'mg-gem-line' })
    );
  } else if (spec) {
    const corners = CORNERS[spec.shape];
    g.append(
      ...[paint, 'url(#pencil-light)'].map((fill) => svg('polygon', { points: corners.join(' '), fill })),
      svg('path', { d: handLine(corners, 0.7), class: 'mg-gem-line' })
    );
  } else {
    const d = kind === 'bag'
      ? 'M-9 -30 C-24 -20 -23 0 -12 0 L12 0 C23 0 24 -20 9 -30 L13 -38 Q0 -33 -13 -38 Z M-10 -30 Q0 -27 10 -30'
      : 'M-18 -8 C-19 -26 -14 -32 -5 -32 L7 -31 C17 -30 19 -20 18 -9 C17 -1 13 0 8 0 L-9 0 C-15 0 -18 -3 -18 -8 Z';
    g.append(...[paint, 'url(#pencil-light)'].map((fill) => svg('path', { d, fill })), svg('path', { d, class: 'mg-gem-line' }));
  }
  const text = svg('text', { x: 0, y: kind === 'bag' ? -12 : spec?.shape === 'pentagon' || !spec ? -15 : spec.shape === 'triangle' ? -10 : spec.shape === 'diamond' ? -17 : -14, class: 'mg-gem-num' });
  text.textContent = label;
  g.append(text);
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
  /** Colour, light and pencil line of one part */
  const part = (paint: string, d: string, lines = d) => [
    svg('path', { d, fill: `url(#pencil-${paint})` }),
    svg('path', { d, fill: 'url(#pencil-light)' }),
    svg('path', { d: lines, class: 'mg-scale-line' }),
  ];
  const pan = 'M-88 64 C-60 66 60 66 88 64 C74 84 42 92 0 92 C-42 92 -74 84 -88 64 Z';
  const panShape = (items: SVGGElement) => [
    svg('path', { d: handLine([[-72, 64], [0, 0], [72, 64]], 1, false), class: 'mg-string' }),
    ...part('gold', pan, `${pan} M-70 74 C-40 82 40 82 70 74`),
    items,
  ];
  leftPan.append(...panShape(leftItems));
  rightPan.append(...panShape(rightItems));
  // A plank, thicker in the middle, with some grain
  const plank = `M${-ARM - 12} -5 C${-ARM} -8 -60 -11 0 -12 C60 -11 ${ARM} -8 ${ARM + 12} -5 C${ARM + 16} 0 ${ARM + 14} 5 ${ARM + 10} 7 C${ARM} 8 60 11 0 12 C-60 11 ${-ARM} 8 ${-ARM - 10} 7 C${-ARM - 14} 5 ${-ARM - 16} 0 ${-ARM - 12} -5 Z`;
  beam.append(...part('wood', plank), svg('path', { d: 'M-190 -1 C-150 -4 -110 3 -60 -1 M-120 5 C-90 2 -70 6 -40 4 M40 -4 C80 0 120 -5 180 0 M70 5 C100 2 130 6 160 3', class: 'mg-grain' }));
  const scale = svg('svg', { viewBox: '0 0 600 300', class: 'mg-balance-svg', role: 'img', 'aria-label': 'Balance scale' });
  scale.innerHTML = pencils(
    { wood: '#d39a5c', post: '#b07a4a', gold: '#f6d06a', rock: '#c3c9d3', bag: '#d3a468', ...Object.fromEntries(WEIGHTS.map((v) => [`gem${v}`, GEM[v].color])) },
    150
  );
  const [px] = PIVOT;
  const post = `M${px - 9} 92 C${px - 12} 170 ${px - 18} 230 ${px - 44} 268 L${px + 44} 268 C${px + 18} 230 ${px + 12} 170 ${px + 9} 92 Z`;
  const foot = `M${px - 74} 268 C${px - 40} 265 ${px + 40} 265 ${px + 74} 268 C${px + 80} 274 ${px + 79} 284 ${px + 74} 288 L${px - 74} 288 C${px - 79} 284 ${px - 80} 274 ${px - 74} 268 Z`;
  scale.append(
    ...part('post', post),
    svg('path', { d: `M${px - 3} 130 C${px - 6} 180 ${px - 8} 220 ${px - 20} 258 M${px + 4} 150 C${px + 5} 200 ${px + 10} 235 ${px + 20} 260`, class: 'mg-grain' }),
    ...part('wood', foot),
    beam, leftPan, rightPan,
    ...[`url(#pencil-gold)`, 'url(#pencil-light)'].map((fill) => svg('circle', { cx: px, cy: PIVOT[1], r: 11, fill })),
    svg('circle', { cx: px, cy: PIVOT[1], r: 11, class: 'mg-scale-line' })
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
