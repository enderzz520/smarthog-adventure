import './wordwheel.css';
import { playNote, playSfx, speakExplanation, stopSpeech } from '../audio';
import { drawnEl as el, setDrawn } from '../ui/dom';
import { DAILY, HINTED_STARS } from './award';
import { dailyWheel } from './daily';
import { celebrate, createScope, gameShell, levelChips, levelName, openingLevel, starText, svg, tomorrowNote, type GameCtx, type GameView } from './types';

/** Row/column of the first letter; `h` reads right, `v` reads down. */
export interface WheelWord { word: string; r: number; c: number; dir: 'h' | 'v'; clue: string }
/** `letters` never repeat inside one puzzle. `bonus` words are spellable but not on the board. */
export interface WheelPuzzle { theme: string; letters: string[]; bonus: string[]; words: WheelWord[] }

export const WORDWHEEL_PUZZLES: WheelPuzzle[] = [
  { theme: '🎈 Play Time', letters: ['P', 'L', 'A', 'Y'], bonus: ['LAY'], words: [
    { word: 'PLAY', r: 2, c: 2, dir: 'h', clue: 'Have fun with friends' },
    { word: 'LAP', r: 0, c: 2, dir: 'v', clue: 'One trip around a track' },
    { word: 'PAY', r: 1, c: 4, dir: 'v', clue: 'Spend coins at a shop' },
    { word: 'PAL', r: 0, c: 0, dir: 'h', clue: 'A good buddy' },
  ] },
  { theme: '⛵ Sea Boat', letters: ['B', 'O', 'A', 'T'], bonus: ['BOT'], words: [
    { word: 'BOAT', r: 2, c: 0, dir: 'h', clue: 'Floats on the ocean' },
    { word: 'BAT', r: 2, c: 0, dir: 'v', clue: 'Flies at night or hits a ball' },
    { word: 'OAT', r: 0, c: 3, dir: 'v', clue: 'Warm breakfast grain' },
    { word: 'TAB', r: 4, c: 0, dir: 'h', clue: 'Little pull flap on a book' },
  ] },
  { theme: '✨ Island Spark', letters: ['S', 'P', 'A', 'R', 'K'], bonus: ['RAP', 'SAP', 'PAR'], words: [
    { word: 'SPARK', r: 2, c: 0, dir: 'h', clue: 'A bright magic flash' },
    { word: 'PARK', r: 1, c: 2, dir: 'v', clue: 'Green place with swings' },
    { word: 'ASK', r: 0, c: 4, dir: 'v', clue: 'Say a question' },
    { word: 'ARK', r: 4, c: 0, dir: 'h', clue: 'A big wooden rescue boat' },
    { word: 'SPA', r: 2, c: 0, dir: 'v', clue: 'Warm bubbly pool' },
  ] },
  { theme: '🐻 Bear Trail', letters: ['B', 'E', 'A', 'R', 'S'], bonus: ['EARS', 'ARE', 'ERA'], words: [
    { word: 'BEARS', r: 0, c: 1, dir: 'h', clue: 'Big furry forest animals' },
    { word: 'BEAR', r: 0, c: 1, dir: 'v', clue: 'Koalas are sometimes called this' },
    { word: 'SEA', r: 0, c: 5, dir: 'v', clue: 'Salty blue ocean' },
    { word: 'BAR', r: 2, c: 0, dir: 'h', clue: 'A yummy granola treat' },
    { word: 'EAR', r: 2, c: 4, dir: 'h', clue: 'You listen with this' },
  ] },
  { theme: '🏖️ Sandy Beach', letters: ['S', 'A', 'N', 'D', 'Y'], bonus: ['SAD', 'ANY', 'NAY'], words: [
    { word: 'SANDY', r: 2, c: 0, dir: 'h', clue: 'Full of golden beach grains' },
    { word: 'SAND', r: 1, c: 1, dir: 'v', clue: 'Build castles with this' },
    { word: 'DAY', r: 4, c: 1, dir: 'h', clue: 'Bright time when the sun shines' },
    { word: 'AND', r: 0, c: 3, dir: 'v', clue: 'Mia ___ Zoe' },
    { word: 'SAY', r: 0, c: 2, dir: 'h', clue: 'Speak out loud' },
  ] },
  { theme: '🍑 Yummy Peach', letters: ['P', 'E', 'A', 'C', 'H'], bonus: ['APE', 'ACE', 'PACE', 'CHAP'], words: [
    { word: 'PEACH', r: 3, c: 0, dir: 'h', clue: 'Sweet fuzzy summer fruit' },
    { word: 'EACH', r: 0, c: 4, dir: 'v', clue: 'Every single one' },
    { word: 'CAP', r: 1, c: 0, dir: 'v', clue: 'Sunny hat with a brim' },
    { word: 'PEA', r: 1, c: 2, dir: 'v', clue: 'Tiny round green veggie' },
    { word: 'HEAP', r: 0, c: 3, dir: 'h', clue: 'A big pile of leaves' },
  ] },
  { theme: '🌿 Magic Plant', letters: ['P', 'L', 'A', 'N', 'T'], bonus: ['PAN', 'PAT', 'TAN', 'LAP', 'PAL', 'PANT'], words: [
    { word: 'PLANT', r: 0, c: 1, dir: 'h', clue: 'Grows from a seed in soil' },
    { word: 'PLAN', r: 0, c: 1, dir: 'v', clue: 'A clever step-by-step idea' },
    { word: 'ANT', r: 3, c: 0, dir: 'h', clue: 'Tiny strong picnic bug' },
    { word: 'TAP', r: 0, c: 5, dir: 'v', clue: 'Water comes out of this' },
    { word: 'NAP', r: 2, c: 3, dir: 'h', clue: 'A cozy short rest' },
  ] },
  { theme: '🏝️ Island Star', letters: ['I', 'S', 'L', 'A', 'N', 'D'], bonus: ['LAID', 'SAD', 'LAD', 'AID', 'AND', 'NAIL', 'SLID', 'SNAIL'], words: [
    { word: 'ISLAND', r: 3, c: 0, dir: 'h', clue: 'Land surrounded by ocean' },
    { word: 'SAND', r: 2, c: 3, dir: 'v', clue: 'Soft golden beach' },
    { word: 'SAIL', r: 1, c: 0, dir: 'v', clue: 'Catches wind on a boat' },
    { word: 'LAND', r: 0, c: 5, dir: 'v', clue: 'Dry ground to explore' },
    { word: 'LID', r: 5, c: 1, dir: 'h', clue: 'Top cover on a jar' },
    { word: 'DIAL', r: 0, c: 2, dir: 'h', clue: 'Round number knob' },
  ] },
];

const NOTES = [523.25, 587.33, 659.25, 783.99, 880, 1046.5];
/** Wheel geometry in % of the wheel's size (the SVG overlay uses the same 0–100 space). */
const RING = 36;
const HIT = 13;

interface Pt { x: number; y: number }
interface Drag { id: number; start: number; before: number[]; moved: boolean; at: Pt }

const cellsOf = (w: WheelWord): string[] =>
  [...w.word].map((_, k) => `${w.r + (w.dir === 'v' ? k : 0)},${w.c + (w.dir === 'h' ? k : 0)}`);

export function renderWordWheel(ctx: GameCtx): GameView {
  const scope = createScope();
  const abort = new AbortController();
  const { signal } = abort;
  const shell = gameShell('🎡', 'Word Wheel', ctx.back);
  shell.root.classList.add('ww-game', 'mg-split');

  const puzzleAt = (i: number) =>
    i < DAILY ? WORDWHEEL_PUZZLES[i] : dailyWheel(ctx.daily.date, ctx.daily.grade + i - DAILY);
  let level = openingLevel(ctx, WORDWHEEL_PUZZLES.length);
  let puzzle = puzzleAt(level);
  let found = new Set<string>();
  let bonus = new Set<string>();
  let hinted = new Set<string>();
  let selected: WheelWord | null = null;
  /** Letter indexes picked so far, in order. */
  let path: number[] = [];
  /** slots[letterIndex] = position around the ring. */
  let slots: number[] = [];
  let drag: Drag | null = null;
  let cells = new Map<string, HTMLButtonElement>();
  let nodes: HTMLButtonElement[] = [];

  const pills = el('div', { className: 'ww-pills', attrs: { role: 'group', 'aria-label': 'Word clues' } });
  const grid = el('div', { className: 'ww-grid', attrs: { role: 'group', 'aria-label': 'Word board' } });
  const preview = el('span', { className: 'ww-preview' });
  const lines = svg('svg', { viewBox: '0 0 100 100', class: 'ww-lines', 'aria-hidden': 'true' });
  const glow = svg('polyline', { class: 'ww-line-glow' });
  const line = svg('polyline', { class: 'ww-line' });
  lines.append(glow, line);
  const wheel = el('div', { className: 'ww-wheel', attrs: { role: 'group', 'aria-label': 'Letter wheel' } });

  const unfound = () => puzzle.words.filter((w) => !found.has(w.word));
  const solvedCells = () => new Set(puzzle.words.filter((w) => found.has(w.word)).flatMap(cellsOf));

  // ---------- Board ----------
  function drawBoard(fresh: string[] = []): void {
    const solved = solvedCells();
    const active = new Set(selected ? cellsOf(selected) : []);
    cells.forEach((btn, key) => {
      const shown = solved.has(key) || hinted.has(key);
      const letter = btn.dataset.letter!;
      btn.className = `ww-cell${solved.has(key) ? ' is-solved' : shown ? ' is-hinted' : ''}${active.has(key) ? ' is-active' : ''}${fresh.includes(key) ? ' is-fresh' : ''}`;
      btn.textContent = shown ? letter : '';
      const [r, c] = key.split(',').map(Number);
      btn.setAttribute('aria-label', `Row ${r + 1}, column ${c + 1}: ${shown ? letter : 'empty'}`);
    });
    pills.replaceChildren(
      ...puzzle.words.map((w) => {
        const done = found.has(w.word);
        return el('button', {
          className: `ww-pill${done ? ' is-solved' : ''}${w === selected ? ' is-active' : ''}`,
          children: [
            el('strong', { className: 'ww-pill-mark', text: done ? '✓' : w.dir === 'h' ? '→' : '↓', attrs: { 'aria-hidden': 'true' } }),
            el('span', { children: [done ? `${w.word}: ${w.clue}` : `${w.clue} `, done ? null : el('small', { text: `${w.word.length} letters` })] }),
          ],
          attrs: { 'aria-label': `${done ? w.word : `${w.word.length} letter word ${w.dir === 'h' ? 'across' : 'down'}`}: ${w.clue}` },
          onClick: () => select(w),
        });
      }),
      bonus.size ? el('span', { className: 'mg-pill is-ready ww-bonus', text: `✨ Bonus: ${[...bonus].reverse().join(', ')}` }) : ''
    );
  }

  function select(w: WheelWord): void {
    selected = w;
    setDrawn(shell.status, found.has(w.word) ? `✓ ${w.word}: ${w.clue}` : `🔎 ${w.clue} (${w.word.length} letters)`);
    drawBoard();
  }

  /** Crossing cells belong to two words: prefer unsolved ones, and tap again to switch. */
  function tapCell(key: string): void {
    const here = puzzle.words.filter((w) => cellsOf(w).includes(key));
    const open = here.filter((w) => !found.has(w.word));
    const list = open.length ? open : here;
    select(list[(selected ? list.indexOf(selected) + 1 : 0) % list.length]);
  }

  // ---------- Wheel ----------
  function spot(i: number): Pt {
    const a = (slots[i] / slots.length) * Math.PI * 2 - Math.PI / 2;
    return { x: 50 + RING * Math.cos(a), y: 50 + RING * Math.sin(a) };
  }

  function placeNodes(): void {
    nodes.forEach((n, i) => {
      const p = spot(i);
      n.style.left = `${p.x}%`;
      n.style.top = `${p.y}%`;
    });
  }

  function drawPath(): void {
    const pts = path.map(spot);
    if (drag && path.length) pts.push(drag.at);
    const points = pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
    glow.setAttribute('points', points);
    line.setAttribute('points', points);
    nodes.forEach((n, i) => {
      n.classList.toggle('is-picked', path.includes(i));
      n.setAttribute('aria-pressed', String(path.includes(i)));
    });
    preview.className = `ww-preview${path.length ? ' is-live' : ''}`;
    preview.textContent = path.map((i) => puzzle.letters[i]).join('') || '· · ·';
  }

  function setPath(next: number[]): void {
    if (next.length > path.length) playNote(NOTES[(next.length - 1) % NOTES.length], 0.1, 'triangle', ctx.muted);
    path = next;
    drawPath();
  }

  function showResult(word: string, cls: 'is-good' | 'is-bad'): void {
    path = [];
    drawPath();
    preview.textContent = word;
    void preview.offsetWidth; // restart the wiggle if the last word was a miss too
    preview.classList.add(cls);
  }

  function submit(): void {
    if (path.length < 2) {
      shell.status.textContent = 'Join 2 or more letters to make a word!';
      return;
    }
    const word = path.map((i) => puzzle.letters[i]).join('');
    const target = puzzle.words.find((w) => w.word === word);
    if (found.has(word) || bonus.has(word)) {
      showResult(word, 'is-good');
      shell.status.textContent = `You already found ${word}! Try another one.`;
    } else if (target) {
      const before = solvedCells();
      found.add(word);
      if (selected === target) selected = null;
      showResult(word, 'is-good');
      drawBoard(cellsOf(target).filter((k) => !before.has(k)));
      if (unfound().length === 0) return win();
      [...word].forEach((_, k) => scope.timeout(() => playNote(NOTES[k % NOTES.length], 0.2, 'triangle', ctx.muted), k * 90));
      setDrawn(shell.status, `🎉 ${word}! ${unfound().length} more to find.`);
    } else if (puzzle.bonus.includes(word)) {
      bonus.add(word);
      showResult(word, 'is-good');
      playNote(1046.5, 0.3, 'sine', ctx.muted);
      drawBoard();
      setDrawn(shell.status, `✨ Bonus word: ${word}! Nice find!`);
    } else {
      showResult(word, 'is-bad');
      playSfx('gentle', ctx.muted);
      shell.status.textContent = 'Not on the board yet — try another mix!';
    }
  }

  function win(): void {
    const mostHinted = ctx.hints.most(level, cells.size);
    const stars = mostHinted ? HINTED_STARS : 3;
    const coins = ctx.complete(level, stars, puzzle.theme, mostHinted);
    playSfx('victory', ctx.muted);
    setDrawn(shell.status, `${puzzle.theme}: every word found! ${starText(stars)}${tomorrowNote(level)}`);
    celebrate(shell.root, scope, `${levelName(level)} solved!`, coins);
    drawChips();
  }

  function pointAt(e: PointerEvent): Pt {
    const box = wheel.getBoundingClientRect();
    return { x: ((e.clientX - box.left) / box.width) * 100, y: ((e.clientY - box.top) / box.height) * 100 };
  }

  const nodeAt = (p: Pt): number =>
    nodes.findIndex((_, i) => Math.hypot(spot(i).x - p.x, spot(i).y - p.y) <= HIT);

  /** Tap on a letter: add it, or take it back if it was the last one picked. */
  const tapped = (i: number, before: number[]): number[] =>
    before[before.length - 1] === i ? before.slice(0, -1) : before.includes(i) ? before : [...before, i];

  function dragOver(i: number): void {
    if (!drag || i < 0) return;
    if (!drag.moved) {
      if (i === drag.start) return;
      // A swipe always starts a fresh word, even if letters were tapped earlier.
      drag.moved = true;
      path = [drag.start];
      setPath([drag.start, i]);
    } else if (path[path.length - 2] === i) {
      setPath(path.slice(0, -1));
    } else if (!path.includes(i)) {
      setPath([...path, i]);
    }
  }

  wheel.addEventListener('pointerdown', (e) => {
    if (drag || e.button !== 0) return;
    const at = pointAt(e);
    const i = nodeAt(at);
    if (i < 0) return;
    wheel.setPointerCapture(e.pointerId);
    drag = { id: e.pointerId, start: i, before: path, moved: false, at };
    setPath(path.includes(i) ? path : [...path, i]);
  }, { signal });

  wheel.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const from = drag.at;
    const to = pointAt(e);
    // Walk the segment so a quick flick can't jump over a letter.
    const steps = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / 5));
    for (let s = 1; s <= steps; s++) {
      dragOver(nodeAt({ x: from.x + ((to.x - from.x) * s) / steps, y: from.y + ((to.y - from.y) * s) / steps }));
    }
    drag.at = to;
    drawPath();
  }, { signal });

  wheel.addEventListener('pointerup', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const { moved, start, before } = drag;
    drag = null;
    if (!moved) setPath(tapped(start, before));
    else if (path.length >= 2) submit();
    else setPath([]); // dragged back to the first letter: changed their mind
  }, { signal });

  wheel.addEventListener('pointercancel', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const { before } = drag;
    drag = null;
    setPath(before);
  }, { signal });

  window.addEventListener('keydown', (e) => {
    if (drag || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Backspace') {
      e.preventDefault();
      setPath(path.slice(0, -1));
    } else if (e.key === 'Enter' && path.length && !e.repeat) {
      e.preventDefault(); // otherwise Enter would also click the last-focused button
      submit();
    } else if (e.key.length === 1) {
      const i = puzzle.letters.indexOf(e.key.toUpperCase());
      if (i >= 0 && !path.includes(i)) setPath([...path, i]);
    }
  }, { signal });

  // ---------- Tools ----------
  function shuffle(): void {
    const old = slots.join();
    do {
      for (let i = slots.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [slots[i], slots[j]] = [slots[j], slots[i]];
      }
    } while (slots.join() === old);
    playSfx('click', ctx.muted);
    setPath([]);
    placeNodes();
  }

  function hint(): void {
    const open = unfound();
    if (!open.length) {
      setDrawn(shell.status, '🌟 Every word is found! Pick another board above.');
      return;
    }
    const solved = solvedCells();
    const order = selected && open.includes(selected) ? [selected, ...open] : open;
    const hidden = (w: WheelWord) => cellsOf(w).find((k) => !solved.has(k) && !hinted.has(k));
    const w = order.find(hidden);
    if (!w) {
      select(order[0]);
      setDrawn(shell.status, `💡 All the letters are showing — now spell ${order[0].word}!`);
      return;
    }
    const key = hidden(w)!;
    hinted.add(key);
    const note = ctx.hints.give(level, [...cells.keys()].indexOf(key), cells.size);
    playSfx('click', ctx.muted);
    select(w);
    setDrawn(shell.status, `💡 ${w.clue} (${w.word.length} letters)${note && `.${note}`}`);
  }

  function sayClue(): void {
    const w = selected ?? unfound()[0];
    if (!w) {
      setDrawn(shell.status, '🌟 Every word is found! Tap a word to hear its clue.');
      return;
    }
    select(w);
    speakExplanation(w.clue.replace(/_+/g, 'blank'), 7, ctx.muted);
  }

  // ---------- Levels ----------
  const drawChips = () => {
    levelChips(shell.levels, WORDWHEEL_PUZZLES.length, level, ctx.levelsDone(), load, undefined, ctx.daily);
    // Phones scroll the chips sideways; keep the current one in view.
    scope.raf(() => {
      const chip = shell.levels.querySelector<HTMLElement>('.is-current');
      if (chip) shell.levels.scrollLeft = chip.offsetLeft - shell.levels.offsetLeft - 60;
    });
  };

  function load(i: number): void {
    scope.clearTimers();
    stopSpeech();
    shell.root.querySelector('.mg-celebrate')?.remove();
    level = i;
    puzzle = puzzleAt(i);
    found = new Set();
    bonus = new Set();
    hinted = new Set();
    selected = null;
    path = [];
    drag = null;

    cells = new Map();
    let [cols, rows] = [0, 0];
    puzzle.words.forEach((w) =>
      cellsOf(w).forEach((key, k) => {
        if (cells.has(key)) return;
        const [r, c] = key.split(',').map(Number);
        cols = Math.max(cols, c + 1);
        rows = Math.max(rows, r + 1);
        const btn = el('button', { onClick: () => tapCell(key) });
        btn.dataset.letter = w.word[k];
        btn.style.gridArea = `${r + 1} / ${c + 1}`;
        cells.set(key, btn);
      })
    );
    grid.style.setProperty('--cols', String(cols));
    grid.style.setProperty('--rows', String(rows));
    grid.replaceChildren(...cells.values());

    slots = puzzle.letters.map((_, k) => k);
    nodes = puzzle.letters.map((ch, k) =>
      el('button', {
        className: 'ww-node',
        text: ch,
        attrs: { 'aria-label': `Letter ${ch}` },
        // Pointers are handled on the wheel; detail 0 means keyboard or assistive tech.
        onClick: (e) => e.detail === 0 && setPath(tapped(k, path)),
      })
    );
    wheel.replaceChildren(lines, ...nodes);
    placeNodes();
    drawPath();
    drawBoard();
    drawChips();
    setDrawn(shell.status, `${puzzle.theme}: swipe or tap letters to make words. Tap a clue to see its boxes!`);
  }

  shell.body.append(
    el('div', { className: 'ww-board', children: [grid, pills] }),
    el('div', {
      className: 'ww-play',
      children: [
        el('div', {
          className: 'ww-spell',
          children: [
            el('button', { className: 'btn btn-ghost', text: '⌫ Back', onClick: () => setPath(path.slice(0, -1)) }),
            preview,
            el('button', { className: 'btn btn-primary', text: '✓ Check', onClick: submit }),
          ],
        }),
        wheel,
      ],
    })
  );
  shell.tools.append(
    el('button', { className: 'btn btn-ghost', text: '🔀 Shuffle', onClick: shuffle }),
    el('button', { className: 'btn btn-secondary', text: '💡 Hint', onClick: hint }),
    el('button', { className: 'btn btn-ghost', text: '🔊 Clue', onClick: sayClue })
  );
  load(level);

  return {
    element: shell.root,
    cleanup: () => {
      abort.abort();
      scope.dispose();
      stopSpeech();
    },
  };
}
