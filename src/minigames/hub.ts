import './minigames.css';
import { playSfx } from '../audio';
import type { MiniGameId, SaveState } from '../types';
import { createHeroAvatar, el } from '../ui/dom';
import { BALANCE_PUZZLES, renderBalance } from './balance';
import { CODER_LEVELS, renderCoder } from './coder';
import { JIGSAW_PUZZLES, renderJigsaw } from './jigsaw';
import { ECHO_LENGTHS, renderRhythm } from './rhythm';
import { renderStarstruck, STARSTRUCK_PUZZLES } from './starstruck';
import { renderSudoku, SUDOKU_PUZZLES } from './sudoku';
import { renderTangram, TANGRAM_PUZZLES } from './tangram';
import { renderWordWheel, WORDWHEEL_PUZZLES } from './wordwheel';
import type { GameCtx, GameView } from './types';

export interface MiniGameAward {
  gameId: MiniGameId;
  levelIndex?: number;
  starsEarned: number;
  coins: number;
  xp: number;
  badgeText?: string;
}

export interface MiniGameHubOptions {
  save: SaveState;
  heroName: string;
  initialGame?: MiniGameId;
  onAward: (award: MiniGameAward) => SaveState;
  onBack: () => void;
  backLabel?: string;
}

const DAILY_COINS = 15;
const DAILY_XP = 10;

const GAMES: Array<{ id: MiniGameId; icon: string; title: string; blurb: string; levels: number; render: (ctx: GameCtx) => GameView }> = [
  { id: 'wordwheel', icon: '🔤', title: 'Word Wheel', blurb: 'Swipe & connect', levels: WORDWHEEL_PUZZLES.length, render: renderWordWheel },
  { id: 'starstruck', icon: '⭐', title: 'Star Garden', blurb: 'Logic patches', levels: STARSTRUCK_PUZZLES.length, render: renderStarstruck },
  { id: 'sudoku', icon: '🔢', title: 'Mini Sudoku', blurb: 'Numbers or emoji', levels: SUDOKU_PUZZLES.length, render: renderSudoku },
  { id: 'jigsaw', icon: '🖼️', title: 'Island Jigsaw', blurb: 'Picture swap', levels: JIGSAW_PUZZLES.length, render: renderJigsaw },
  { id: 'tangram', icon: '🧩', title: 'Tangram Builder', blurb: 'Shapes & space', levels: TANGRAM_PUZZLES.length, render: renderTangram },
  { id: 'coder', icon: '🧭', title: 'Critter Path Coder', blurb: 'Steps & loops', levels: CODER_LEVELS.length, render: renderCoder },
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

  const coinsReady = (id: MiniGameId) => save.miniGames.lastDailyCoins[id] !== todayKey();

  function closeGame(): void {
    active?.cleanup();
    active = null;
  }

  function openGame(id: MiniGameId): void {
    const game = GAMES.find((g) => g.id === id);
    if (!game) return showHub();
    closeGame();
    playSfx('click', save.muted);
    const ctx: GameCtx = {
      muted: save.muted,
      reducedMotion: save.reducedMotion,
      levelsDone: () => save.miniGames.levelsDone[id] ?? [],
      back: showHub,
      complete: (levelIndex, starsEarned, badgeText) => {
        const fresh = coinsReady(id);
        save = opts.onAward({
          gameId: id,
          levelIndex,
          starsEarned,
          coins: fresh ? DAILY_COINS : 0,
          xp: fresh ? DAILY_XP : 0,
          badgeText,
        });
        return fresh ? DAILY_COINS : 0;
      },
    };
    active = game.render(ctx);
    root.replaceChildren(active.element);
  }

  function showHub(): void {
    closeGame();
    const ready = GAMES.filter((g) => coinsReady(g.id)).length;
    root.replaceChildren(
      el('header', {
        className: 'mg-hub-head',
        children: [
          createHeroAvatar(save.heroId, 96, 'mg-hero', save.equipped),
          el('div', {
            children: [
              el('h1', { className: 'mg-hub-title', text: '🛠️ Island Workshop' }),
              el('p', { className: 'mg-hub-sub', text: `Hi ${opts.heroName}! Pick a brain-break game.` }),
              el('span', {
                className: `mg-pill ${ready ? 'is-ready' : 'is-earned'}`,
                text: ready ? `🪙 Daily coin bonus ready in ${ready} game${ready > 1 ? 's' : ''}` : '✅ Coins earned today — keep playing for stars!',
              }),
            ],
          }),
        ],
      }),
      el('div', {
        className: 'mg-cards',
        children: GAMES.map((g) => {
          const done = save.miniGames.levelsDone[g.id]?.length ?? 0;
          return el('button', {
            className: `mg-card mg-card-${g.id}`,
            attrs: { 'aria-label': `${g.title}: ${done} of ${g.levels} levels` },
            onClick: () => openGame(g.id),
            children: [
              el('span', { className: 'mg-card-icon', text: g.icon }),
              el('strong', { className: 'mg-card-title', text: g.title }),
              el('span', { className: 'mg-card-blurb', text: g.blurb }),
              el('span', { className: 'mg-card-progress', text: `⭐ ${save.miniGames.starsByGame[g.id] ?? 0} · ${done}/${g.levels} levels` }),
              el('span', { className: 'mg-card-coin', text: coinsReady(g.id) ? `🪙 +${DAILY_COINS} ready` : '✅ coins earned' }),
            ],
          });
        }),
      }),
      el('button', { className: 'btn btn-primary mg-exit', text: opts.backLabel ?? '🏝️ Back to Islands', onClick: opts.onBack })
    );
  }

  if (opts.initialGame) openGame(opts.initialGame);
  else showHub();

  return { element: root, cleanup: closeGame };
}
