import './minigames.css';
import { playSfx } from '../audio';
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
import { startGrade, WIN_COINS, type MiniGameAward } from './award';
import type { GameCtx, GameView } from './types';

export interface MiniGameHubOptions {
  save: SaveState;
  heroName: string;
  initialGame?: MiniGameId;
  onAward: (award: MiniGameAward) => SaveState;
  onBack: () => void;
  backLabel?: string;
}

const GAMES: Array<{ id: MiniGameId; icon: string; title: string; blurb: string; levels: number; render: (ctx: GameCtx) => GameView }> = [
  { id: 'wordwheel', icon: '🔤', title: 'Word Wheel', blurb: 'Swipe & connect', levels: WORDWHEEL_PUZZLES.length, render: renderWordWheel },
  { id: 'starstruck', icon: '⭐', title: 'Star Garden', blurb: 'Logic patches', levels: STARSTRUCK_PUZZLES.length, render: renderStarstruck },
  { id: 'sudoku', icon: '🔢', title: 'Mini Sudoku', blurb: 'Numbers or emoji', levels: SUDOKU_PUZZLES.length, render: renderSudoku },
  { id: 'jigsaw', icon: '🖼️', title: 'Island Jigsaw', blurb: 'Picture swap', levels: JIGSAW_PUZZLES.length, render: renderJigsaw },
  { id: 'tangram', icon: '🧩', title: 'Tangram Builder', blurb: 'Shapes & space', levels: TANGRAM_PUZZLES.length, render: renderTangram },
  { id: 'coder', icon: '🧭', title: 'Critter Path Coder', blurb: 'Steps, loops & ifs', levels: CODER_LEVELS.length, render: renderCoder },
  { id: 'balance', icon: '⚖️', title: 'Magic Balance', blurb: 'Equal sides', levels: BALANCE_PUZZLES.length, render: renderBalance },
  { id: 'rhythm', icon: '🎵', title: 'Reef Rhythm', blurb: 'Listen & echo', levels: ECHO_LENGTHS.length, render: renderRhythm },
];

/** Local calendar day, YYYY-MM-DD. */
export function todayKey(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function renderMiniGameHub(opts: MiniGameHubOptions): { element: HTMLElement; cleanup: () => void } {
  let save = opts.save;
  let active: GameView | null = null;
  const root = el('div', { className: `mg-root${save.reducedMotion ? ' mg-calm' : ''}` });

  const solvedToday = (id: MiniGameId): number[] => {
    const daily = save.miniGames.daily[id];
    return daily?.date === todayKey() ? daily.done : [];
  };

  const cardNote = (id: MiniGameId) => (solvedToday(id).includes(0) ? '✅ Today’s puzzle solved' : `☀️ New today · +${WIN_COINS} 🪙`);

  function closeGame(): void {
    active?.cleanup();
    active = null;
  }

  function openGame(id: MiniGameId): void {
    const game = GAMES.find((g) => g.id === id);
    if (!game) return showHub();
    closeGame();
    playSfx('click', save.muted);
    const date = todayKey();
    const ctx: GameCtx = {
      muted: save.muted,
      reducedMotion: save.reducedMotion,
      levelsDone: () => save.miniGames.levelsDone[id] ?? [],
      daily: {
        date,
        grade: startGrade(save.miniGames.levelsDone[id]?.length ?? 0, game.levels),
        done: () => solvedToday(id),
      },
      back: showHub,
      complete: (levelIndex, starsEarned, badgeText) => {
        const before = save.coins;
        save = opts.onAward({ gameId: id, levelIndex, date, starsEarned, badgeText });
        return save.coins - before;
      },
    };
    active = game.render(ctx);
    active.element.dataset.game = id;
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
          el('button', { className: 'btn btn-primary mg-exit', text: opts.backLabel ?? '🏝️ Back to Islands', onClick: opts.onBack }),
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
