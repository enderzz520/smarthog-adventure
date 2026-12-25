import { playNote, playSfx } from '../audio';
import { el } from '../ui/dom';
import { DAILY } from './award';
import { dailyTune } from './daily';
import { celebrate, createScope, gameShell, levelChips, nextFixedLevel, openingLevel, starText, tomorrowNote, type GameCtx, type GameView } from './types';

/** Pentatonic reef band — each pad has its own icon, shape and colour (colour-blind safe). */
export const INSTRUMENTS: ReadonlyArray<{ name: string; icon: string; shape: string; color: string; freq: number; wave: OscillatorType }> = [
  { name: 'Marimba Shell', icon: '🐚', shape: 'circle', color: '#fb923c', freq: 523.25, wave: 'triangle' },
  { name: 'Bubble Drum', icon: '🫧', shape: 'square', color: '#60a5fa', freq: 587.33, wave: 'sine' },
  { name: 'Star Bell', icon: '⭐', shape: 'star', color: '#facc15', freq: 659.25, wave: 'sine' },
  { name: 'Coral Harp', icon: '🪸', shape: 'triangle', color: '#f472b6', freq: 783.99, wave: 'triangle' },
  { name: 'Whale Bass', icon: '🐋', shape: 'hexagon', color: '#2dd4bf', freq: 261.63, wave: 'square' },
];

/** Echo levels grow from 3 to 7 notes. */
export const ECHO_LENGTHS = [3, 4, 5, 6, 7];
const MAX_BEATS = 16;
const LOOP_TIMES = 4; // capped repeats — no endless autoplay
const BEAT_MS = 380;

export function renderRhythm(ctx: GameCtx): GameView {
  const scope = createScope();
  const shell = gameShell('🎵', 'Reef Rhythm & Pattern Echo', ctx.back);
  let mode: 'echo' | 'jam' = 'echo';
  let level = openingLevel(ctx, ECHO_LENGTHS.length);
  let pattern: number[] = [];
  let input = 0;
  let retries = 0;
  let busy = false;
  let recording = false;
  let song: number[] = [];
  let jamMilestone = false;

  const pads = INSTRUMENTS.map((inst, i) =>
    el('button', {
      className: `mg-pad mg-pad-${inst.shape}`,
      attrs: { 'aria-label': inst.name, style: `--pad:${inst.color}` },
      children: [
        el('span', { className: 'mg-pad-shape', attrs: { 'aria-hidden': 'true' } }),
        el('span', { className: 'mg-pad-icon', text: inst.icon }),
        el('span', { className: 'mg-pad-name', text: inst.name }),
      ],
      onClick: () => tapPad(i),
    })
  );
  const beats = el('div', { className: 'mg-beats', attrs: { 'aria-label': 'Beat dots' } });
  const echoTools = el('div', { className: 'mg-tools-row' });
  const jamTools = el('div', { className: 'mg-tools-row' });
  const modeRow = el('div', { className: 'mg-mode-row' });
  shell.body.append(modeRow, el('div', { className: 'mg-pads', children: pads }), beats);
  shell.tools.append(echoTools, jamTools);

  function sound(i: number): void {
    const inst = INSTRUMENTS[i];
    playNote(inst.freq, 0.32, inst.wave, ctx.muted);
    pads[i].classList.add('is-lit');
    scope.timeout(() => pads[i].classList.remove('is-lit'), 260);
  }

  function drawBeats(active = -1): void {
    const count = mode === 'echo' ? pattern.length : MAX_BEATS;
    const notes = mode === 'echo' ? pattern.slice(0, input) : song;
    beats.replaceChildren(
      ...Array.from({ length: count }, (_, i) => {
        const n = notes[i];
        return el('span', {
          className: `mg-beat${n !== undefined ? ' is-filled' : ''}${i === active ? ' is-active' : ''}`,
          text: n !== undefined ? INSTRUMENTS[n].icon : '',
          attrs: n !== undefined ? { style: `--pad:${INSTRUMENTS[n].color}` } : {},
        });
      })
    );
  }

  /** Plays notes one per beat; onDone fires after the last. */
  function playSequence(notes: number[], onDone: () => void, repeats = 1): void {
    busy = true;
    const total = notes.length * repeats;
    for (let k = 0; k < total; k++) {
      scope.timeout(() => {
        sound(notes[k % notes.length]);
        drawBeats(k % notes.length);
      }, 500 + k * (mode === 'echo' ? 650 : BEAT_MS));
    }
    scope.timeout(() => {
      busy = false;
      drawBeats();
      onDone();
    }, 500 + total * (mode === 'echo' ? 650 : BEAT_MS) + 150);
  }

  function listen(): void {
    input = 0;
    shell.status.textContent = '👂 Listen and watch…';
    drawBeats();
    playSequence(pattern, () => (shell.status.textContent = '🎶 Your turn! Tap the same pattern.'));
  }

  function newPattern(): void {
    // Gentle randomness, but never the same pad three times in a row.
    pattern = level < DAILY ? [] : dailyTune(ctx.daily.date, ctx.daily.grade + level - DAILY);
    while (level < DAILY && pattern.length < ECHO_LENGTHS[level]) {
      const n = Math.floor(Math.random() * INSTRUMENTS.length);
      const l = pattern.length;
      if (l >= 2 && pattern[l - 1] === n && pattern[l - 2] === n) continue;
      pattern.push(n);
    }
    retries = 0;
    listen();
  }

  function tapPad(i: number): void {
    if (busy) return;
    sound(i);
    if (mode === 'jam') {
      if (recording && song.length < MAX_BEATS) {
        song.push(i);
        drawBeats();
        if (song.length === MAX_BEATS) {
          recording = false;
          syncJam();
          shell.status.textContent = '16 beats recorded! Press ▶️ Play.';
        }
      }
      return;
    }
    if (!pattern.length) return;
    if (i !== pattern[input]) {
      retries++;
      playSfx('gentle', ctx.muted);
      shell.status.textContent = 'Oops-a-daisy! 🐚 Let’s listen again together.';
      busy = true;
      scope.timeout(listen, 900);
      return;
    }
    input++;
    drawBeats();
    if (input === pattern.length) {
      const stars = retries === 0 ? 3 : 2;
      const coins = ctx.complete(level, stars, '🎵 Reef Echo Star');
      playSfx('correct', ctx.muted);
      shell.status.textContent = `Perfect echo! ${starText(stars)}${tomorrowNote(level)}`;
      celebrate(shell.root, scope, `${pattern.length}-note echo!`, coins);
      pattern = [];
      drawChips();
      nextBtn.hidden = level === ECHO_LENGTHS.length - 1;
    }
  }

  const drawChips = () => {
    if (mode === 'jam') return shell.levels.replaceChildren();
    levelChips(shell.levels, ECHO_LENGTHS.length, level, ctx.levelsDone(), loadLevel, (i) => `${ECHO_LENGTHS[i]} notes`, ctx.daily);
  };

  /** Cancel any playback and timers (also used when switching level or mode). */
  function halt(): void {
    scope.clearTimers();
    shell.root.querySelector('.mg-celebrate')?.remove();
    pads.forEach((p) => p.classList.remove('is-lit'));
    busy = false;
  }

  function loadLevel(i: number): void {
    halt();
    level = i;
    nextBtn.hidden = true;
    newBtn.hidden = i >= DAILY;
    drawChips();
    newPattern();
  }

  const recBtn = el('button', {
    className: 'btn btn-danger',
    text: '⏺ Record',
    onClick: () => {
      if (busy) return;
      recording = !recording;
      if (recording && song.length >= MAX_BEATS) song = [];
      shell.status.textContent = recording ? '⏺ Recording! Tap pads to add beats.' : 'Recording paused.';
      syncJam();
    },
  });
  const playJam = (repeats: number) => {
    if (busy) return stopJam();
    if (!song.length) {
      shell.status.textContent = 'Record a few beats first! ⏺';
      return;
    }
    recording = false;
    syncJam();
    shell.status.textContent = repeats > 1 ? `🔁 Looping ×${repeats}…` : '▶️ Playing your song…';
    playSequence(song, () => {
      shell.status.textContent = 'Encore! 👏 Change it up or play again.';
      syncJam();
    }, repeats);
    syncJam();
    if (!jamMilestone && song.length >= 4) {
      jamMilestone = true;
      celebrate(shell.root, scope, 'Reef Composer! 🎶', ctx.complete(undefined, 1, '🎶 Reef Composer'));
    }
  };
  function stopJam(): void {
    halt();
    drawBeats();
    syncJam();
    shell.status.textContent = 'Stopped. ⏹';
  }
  const playBtn = el('button', { className: 'btn btn-primary', text: '▶️ Play', onClick: () => playJam(1) });
  const loopBtn = el('button', { className: 'btn btn-secondary', text: `🔁 Loop ×${LOOP_TIMES}`, onClick: () => playJam(LOOP_TIMES) });
  function syncJam(): void {
    recBtn.textContent = recording ? '⏸ Pause rec' : '⏺ Record';
    recBtn.classList.toggle('is-recording', recording);
    playBtn.textContent = busy ? '⏹ Stop' : '▶️ Play';
  }

  const nextBtn = el('button', { className: 'btn btn-primary', text: 'Next ▶', onClick: () => loadLevel(level < DAILY ? level + 1 : nextFixedLevel(ctx, ECHO_LENGTHS.length)) });
  const newBtn = el('button', { className: 'btn btn-ghost', text: '🎲 New Pattern', onClick: () => !busy && newPattern() });
  echoTools.append(
    el('button', { className: 'btn btn-secondary', text: '🔊 Replay Pattern', onClick: () => !busy && pattern.length && listen() }),
    newBtn,
    nextBtn
  );
  jamTools.append(
    recBtn,
    playBtn,
    loopBtn,
    el('button', {
      className: 'btn btn-ghost',
      text: '🧹 Clear',
      onClick: () => {
        if (busy) stopJam();
        song = [];
        recording = false;
        syncJam();
        drawBeats();
      },
    })
  );

  function setMode(m: 'echo' | 'jam'): void {
    halt();
    recording = false;
    mode = m;
    echoTools.hidden = m !== 'echo';
    jamTools.hidden = m !== 'jam';
    modeRow.replaceChildren(
      el('button', { className: `mg-chip${m === 'echo' ? ' is-current' : ''}`, text: '👂 Echo Challenge', onClick: () => setMode('echo') }),
      el('button', { className: `mg-chip${m === 'jam' ? ' is-current' : ''}`, text: '🎸 Free Jam Studio', onClick: () => setMode('jam') })
    );
    syncJam();
    if (m === 'echo') loadLevel(level);
    else {
      drawChips();
      drawBeats();
      shell.status.textContent = 'Tap pads to jam! Press ⏺ Record to save up to 16 beats.';
    }
  }
  setMode('echo');

  return { element: shell.root, cleanup: () => scope.dispose() };
}
