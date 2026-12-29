import './minigames.css';
import { playSfx, speakExplanation, stopSpeech } from '../audio';
import type { MiniGameId, SaveState } from '../types';
import { artText, createHeroAvatar, drawnEl as el } from '../ui/dom';
import { BALANCE_PUZZLES, renderBalance } from './balance';
import { renderCoder } from './coder';
import { CODER_LEVELS } from './coderLevels';
import { JIGSAW_PUZZLES, renderJigsaw } from './jigsaw';
import { ECHO_LENGTHS, renderRhythm } from './rhythm';
import { renderStarstruck, STARSTRUCK_PUZZLES } from './starstruck';
import { renderSudoku, SUDOKU_PUZZLES } from './sudoku';
import { renderTangram } from './tangram';
import { TANGRAM_PUZZLES } from './tangramShapes';
import { renderWordWheel, WORDWHEEL_PUZZLES } from './wordwheel';
import { DAILY, doneOn, startGrade, WIN_COINS, type MiniGameAward } from './award';
import { hintLog, puzzleKey, type Hinted } from './hints';
import type { GameCtx, GameView } from './types';

export interface MiniGameHubOptions {
  save: SaveState;
  heroName: string;
  initialGame?: MiniGameId;
  onAward: (award: MiniGameAward) => SaveState;
  onBack: () => void;
}

const GAMES: Array<{ id: MiniGameId; icon: string; title: string; blurb: string; levels: number; rules: string; render: (ctx: GameCtx) => GameView }> = [
  { id: 'wordwheel', icon: '🔤', title: 'Word Wheel', blurb: 'Swipe & connect', levels: WORDWHEEL_PUZZLES.length, rules: 'Swipe or tap letters to make words. Find every word on the board!', render: renderWordWheel },
  { id: 'starstruck', icon: '⭐', title: 'Star Garden', blurb: 'Logic patches', levels: STARSTRUCK_PUZZLES.length, rules: 'Put one star in every row. Put one star in every column. Put one star in every patch. Stars never touch, not even at a corner.', render: renderStarstruck },
  { id: 'sudoku', icon: '🔢', title: 'Mini Sudoku', blurb: 'Numbers or emoji', levels: SUDOKU_PUZZLES.length, rules: 'Fill every empty square. Use each number or picture one time in every row. Do the same in every column and every box.', render: renderSudoku },
  { id: 'jigsaw', icon: '🖼️', title: 'Island Jigsaw', blurb: 'Picture swap', levels: JIGSAW_PUZZLES.length, rules: 'Put the picture back together. Tap two tiles to swap them, or drag one onto another.', render: renderJigsaw },
  { id: 'tangram', icon: '🧩', title: 'Tangram Builder', blurb: 'Shapes & space', levels: TANGRAM_PUZZLES.length, rules: 'Fill the grey shadow with your pieces. Drag a piece to move it. Tap a piece to spin it.', render: renderTangram },
  { id: 'coder', icon: '🧭', title: 'Critter Path Coder', blurb: 'Steps, loops & ifs', levels: CODER_LEVELS.length, rules: 'Tap arrows to plan a path. Pick up every star, then reach the present. Stay away from puddles, crabs and rocks.', render: renderCoder },
  { id: 'balance', icon: '⚖️', title: 'Magic Balance', blurb: 'Equal sides', levels: BALANCE_PUZZLES.length, rules: 'Tap gems to put them on your pan. Make both sides weigh the same!', render: renderBalance },
  { id: 'rhythm', icon: '🎵', title: 'Reef Rhythm', blurb: 'Listen & echo', levels: ECHO_LENGTHS.length, rules: 'Listen to the tune and watch the pads. Then tap the same pads in the same order.', render: renderRhythm },
];

/** Local calendar day, YYYY-MM-DD. */
export function todayKey(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function renderMiniGameHub(opts: MiniGameHubOptions): { element: HTMLElement; cleanup: () => void } {
  let save = opts.save;
  let active: GameView | null = null;
  const hinted = new Map<string, Hinted>();
  const root = el('div', { className: `mg-root${save.reducedMotion ? ' mg-calm' : ''}` });

  const solvedToday = (id: MiniGameId): number[] => doneOn(save.miniGames.daily[id], todayKey());

  const cardNote = (id: MiniGameId) => (solvedToday(id).includes(0) ? '✅ Today’s puzzle solved' : `☀️ New today · +${WIN_COINS} 🪙`);

  function closeGame(): void {
    active?.cleanup();
    active = null;
    stopSpeech();
  }

  function openGame(id: MiniGameId): void {
    const game = GAMES.find((g) => g.id === id);
    if (!game) return showHub();
    closeGame();
    playSfx('click', save.muted);
    const date = todayKey();
    const levelsDone = () => save.miniGames.levelsDone[id] ?? [];
    const grade = startGrade(levelsDone().length, game.levels);
    const ctx: GameCtx = {
      muted: save.muted,
      reducedMotion: save.reducedMotion,
      levelsDone,
      firstTime: !save.miniGames.starsByGame[id],
      daily: {
        date,
        grade,
        done: () => solvedToday(id),
      },
      hints: hintLog(hinted, puzzleKey(id, date, grade), (level) =>
        level < DAILY ? !levelsDone().includes(level) : level === DAILY && !doneOn(save.miniGames.daily[id], date).includes(0)),
      back: showHub,
      complete: (levelIndex, starsEarned, badgeText, hinted) => {
        const before = save.coins;
        save = opts.onAward({ gameId: id, levelIndex, date, starsEarned, badgeText, hinted });
        return save.coins - before;
      },
    };
    active = game.render(ctx);
    active.element.dataset.game = id;
    const status = active.element.querySelector('.mg-status')!;
    active.element.querySelector('.mg-game-head')!.append(
      el('button', {
        className: 'btn btn-ghost mg-rules-btn',
        text: '🔊',
        attrs: { 'aria-label': 'Read the rules' },
        onClick: () => {
          status.textContent = game.rules;
          speakExplanation(game.rules, 7, save.muted);
        },
      })
    );
    root.replaceChildren(active.element);
  }

  function showHub(): void {
    closeGame();
    const ready = GAMES.filter((g) => !solvedToday(g.id).includes(0)).length;
    root.replaceChildren(
      el('header', {
        className: 'mg-hub-head crayon-frame',
        children: [
          createHeroAvatar(save.heroId, 96, 'mg-hero', save.equipped),
          el('div', {
            children: [
              el('h1', { className: 'mg-hub-title', text: '🛠️ Island Workshop' }),
              el('p', { className: 'mg-hub-sub', text: `Hi ${opts.heroName}! Pick a brain-break game.` }),
              el('span', {
                className: `mg-pill ${ready ? 'is-ready' : 'is-earned'}`,
                text: ready ? `☀️ New puzzles today in ${ready} game${ready > 1 ? 's' : ''}` : '✅ Today’s puzzles are solved. New ones come tomorrow!',
              }),
            ],
          }),
          el('button', { className: 'btn btn-primary mg-exit', text: '🏝️ Back to Islands', onClick: opts.onBack }),
        ],
      }),
      el('div', {
        className: 'mg-cards',
        children: GAMES.map((g) => {
          const done = save.miniGames.levelsDone[g.id]?.length ?? 0;
          return el('button', {
            className: `mg-card crayon-frame mg-card-${g.id}`,
            attrs: { 'aria-label': `${g.title}: ${done} of ${g.levels} levels` },
            onClick: () => openGame(g.id),
            children: [
              el('span', { className: 'mg-card-icon', text: g.icon }),
              el('strong', { className: 'mg-card-title', text: g.title }),
              el('span', { className: 'mg-card-blurb', text: g.blurb }),
              el('span', { className: 'mg-card-progress', text: `⭐ ${save.miniGames.starsByGame[g.id] ?? 0} · ${done}/${g.levels} levels` }),
              el('span', { className: 'mg-card-coin', children: [artText(cardNote(g.id))] }),
            ],
          });
        }),
      })
    );
  }

  if (opts.initialGame) openGame(opts.initialGame);
  else showHub();

  return { element: root, cleanup: closeGame };
}
