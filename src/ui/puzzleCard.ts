import './puzzleCard.css';
import { playSfx, speakPrompt, stopSpeech } from '../audio';
import { isSolved, joinWords, rightSoFar } from '../game/puzzleGate';
import { t } from '../i18n';
import type { QuestionItem } from '../types';
import { drawnEl, el, getSubjectVisual, setDrawn } from './dom';

const MAX_DIGITS = 4;
const isCalm = () =>
  document.documentElement.classList.contains('reduced-motion') || matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * The card at a puzzle gate. It sits in the HUD, so pause stays in reach and it goes away with the run.
 * First miss: a hint, and what is right stays. Second miss: the card shows how it goes, then the run goes on.
 */
export function openPuzzleCard(host: HTMLElement, q: QuestionItem, muted: () => boolean, onDone: (solved: boolean) => void): void {
  const puzzle = q.puzzle!;
  const { kind, answers } = puzzle;
  const digits = kind === 'fill';
  const age = q.age ?? 7;
  const places = answers[0].length;
  /** Tapped so far: places in `puzzle.tiles`, because a word can have the same letter twice */
  let given: number[] = [];
  let kept = 0;
  let misses = 0;
  let over = false;

  const say = (text: string) => speakPrompt(text, age, muted());
  const tapped = () => given.map((i) => puzzle.tiles[i]);
  const subject = getSubjectVisual(q.subject);

  const slots = el('div', { className: `puzzle-slots is-${kind}`, attrs: { role: 'group', 'aria-label': t('puzzleAnswerLabel') } });
  const note = el('p', { className: 'puzzle-note', attrs: { role: 'status', 'aria-live': 'polite' } });
  const tiles = puzzle.tiles.map((text, i) =>
    el('button', { className: 'puzzle-tile', text, attrs: { type: 'button' }, onClick: () => add(i) })
  );
  const pad = el('div', { className: `puzzle-tiles is-${kind}`, children: tiles });
  const undo = el('button', { className: 'btn btn-secondary', text: t('puzzleUndo'), attrs: { type: 'button' }, onClick: () => takeBack(given.length - 1) });
  const main = el('button', { className: 'btn btn-primary', text: t('puzzleCheck'), attrs: { type: 'button' }, onClick: () => check() });

  const card = el('section', {
    className: `puzzle-card is-${kind}`,
    attrs: { 'aria-label': t('puzzleGate') },
    children: [
      el('div', {
        className: 'puzzle-head',
        children: [
          el('div', {
            children: [
              drawnEl('span', { className: `hud-subject-chip is-${subject.bucket}`, text: `${subject.icon} ${subject.label}` }),
              el('p', { className: 'puzzle-ask', text: puzzle.ask }),
            ],
          }),
          drawnEl('button', {
            className: 'btn-icon hud-btn',
            text: '🔊',
            attrs: { type: 'button', 'aria-label': t('hudReplayVoice') },
            onClick: () => say(puzzle.say),
          }),
        ],
      }),
      slots,
      pad,
      note,
      el('div', { className: 'puzzle-actions', children: [undo, main] }),
    ],
  });

  function add(i: number): void {
    if (over || given.length >= (digits ? MAX_DIGITS : places)) return;
    playSfx('click', muted());
    given.push(i);
    draw();
  }

  /** The tapped tile goes back, and only that one */
  function takeBack(at: number): void {
    if (over || at < kept) return;
    playSfx('click', muted());
    given.splice(at, 1);
    draw();
  }

  function draw(state = ''): void {
    const row = tapped();
    if (digits) {
      const [before, after] = puzzle.sum!.split('□');
      slots.replaceChildren(before, el('span', { className: `puzzle-box ${state}`, text: row.join('') || ' ' }), after);
    } else {
      slots.replaceChildren(
        ...Array.from({ length: places }, (_, i) =>
          i < row.length
            ? el('button', {
                className: `puzzle-tile is-placed ${i < kept ? 'is-kept' : ''} ${state}`,
                text: kind === 'order' ? `${i + 1}. ${row[i]}` : row[i],
                attrs: { type: 'button', 'aria-label': t('puzzleTakeBack', { tile: row[i] }), ...(over || i < kept ? { disabled: '' } : {}) },
                onClick: () => takeBack(i),
              })
            : el('span', { className: 'puzzle-space', text: kind === 'order' ? `${i + 1}.` : '', attrs: { role: 'img', 'aria-label': t('puzzleSpace', { num: i + 1 }) } })
        )
      );
    }
    tiles.forEach((tile, i) => {
      const used = !digits && given.includes(i);
      tile.classList.toggle('is-used', used);
      tile.disabled = over || used;
    });
    undo.disabled = given.length <= kept;
    if (over) undo.remove();
    else main.disabled = digits ? given.length === 0 : given.length < places;
  }

  function finish(solved: boolean): void {
    if (!card.isConnected) return; // left the run meanwhile
    stopSpeech();
    card.remove();
    onDone(solved);
  }

  function check(): void {
    if (over) return finish(false); // the button says "Got it" by now
    if (isSolved(answers, tapped())) {
      over = true;
      draw('is-right');
      main.disabled = true;
      note.className = 'puzzle-note is-right';
      note.textContent = `✓ ${t('puzzleSolved')}`;
      playSfx('correct', muted());
      window.setTimeout(() => finish(true), 900);
      return;
    }
    misses++;
    playSfx('gentle', muted());
    if (misses === 1) {
      kept = digits ? 0 : rightSoFar(answers, tapped());
      given.length = kept;
      draw();
      note.className = 'puzzle-note is-hint';
      const help = `${t('wrongBadge')} ${kept > 0 ? t('puzzleKept') : puzzle.hint}`;
      setDrawn(note, `💡 ${help}`);
      say(help);
      return;
    }
    show();
  }

  /** The right answer, one tile after another; all at once with Calm Motion */
  function show(): void {
    over = true;
    kept = 0;
    given = [];
    pad.classList.add('is-over');
    note.className = 'puzzle-note is-hint';
    setDrawn(note, `💡 ${t('puzzleShow')} ${q.why}`);
    main.textContent = t('gotIt');
    main.disabled = false;
    main.focus({ preventScroll: true });
    const spoken = kind === 'fill' || kind === 'spell' ? q.why : kind === 'order' ? answers[0].join('. ') : joinWords(answers[0]);
    say(`${t('puzzleShow')} ${spoken}`);
    const next = () => {
      const i = given.length;
      if (i >= places || !card.isConnected) return;
      given.push(puzzle.tiles.findIndex((x, at) => x === answers[0][i] && (digits || !given.includes(at))));
      draw('is-right');
      if (isCalm()) next();
      else window.setTimeout(next, 420);
    };
    next();
  }

  draw();
  host.append(card);
  say(puzzle.say);
}
