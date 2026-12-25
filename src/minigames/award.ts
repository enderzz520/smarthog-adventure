import type { MiniGameId, MiniGameProgress } from '../types';

/** Level numbers from here on are today's puzzles: DAILY is the main one, DAILY + 1 and DAILY + 2 the extras. */
export const DAILY = 1000;
export const DAILY_COUNT = 3;

/** 0–2, one step up for every third of the fixed levels she has solved. Today's puzzles use this grade and the next two. */
export function startGrade(levelsDone: number, levelCount: number): number {
  return Math.min(2, Math.floor((levelsDone * 3) / levelCount));
}

export const WIN_COINS = 15;
export const WIN_XP = 10;

export interface MiniGameAward {
  gameId: MiniGameId;
  /** A fixed level, or DAILY and up for today's puzzles. Free play has none. */
  levelIndex?: number;
  /** Day the daily puzzle belongs to */
  date: string;
  starsEarned: number;
  badgeText?: string;
}

/**
 * Coins come once for each fixed level, ever, and once a day for each game's main puzzle.
 * The two extras, replays and free play give stars only. `isNew` = solved for the first time.
 */
export function recordWin(
  mg: MiniGameProgress,
  { gameId, levelIndex, date, starsEarned }: MiniGameAward
): { miniGames: MiniGameProgress; isNew: boolean; coins: number } {
  const miniGames: MiniGameProgress = {
    ...mg,
    starsByGame: { ...mg.starsByGame, [gameId]: (mg.starsByGame[gameId] ?? 0) + Math.max(0, Math.floor(starsEarned)) },
  };
  if (levelIndex === undefined) return { miniGames, isNew: false, coins: 0 };

  if (levelIndex >= DAILY) {
    const slot = levelIndex - DAILY;
    const today = mg.daily[gameId];
    const done = today?.date === date ? today.done : [];
    if (done.includes(slot)) return { miniGames, isNew: false, coins: 0 };
    miniGames.daily = { ...mg.daily, [gameId]: { date, done: [...done, slot].sort((a, b) => a - b) } };
    return { miniGames, isNew: true, coins: slot === 0 ? WIN_COINS : 0 };
  }

  const done = mg.levelsDone[gameId] ?? [];
  if (done.includes(levelIndex)) return { miniGames, isNew: false, coins: 0 };
  miniGames.levelsDone = { ...mg.levelsDone, [gameId]: [...done, levelIndex].sort((a, b) => a - b) };
  return { miniGames, isNew: true, coins: WIN_COINS };
}
