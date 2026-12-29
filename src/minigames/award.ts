import { keepDays } from '../dayMarks';
import type { DailyPuzzleLog, MiniGameId, MiniGameProgress } from '../types';

/** Level numbers from here on are today's puzzles: DAILY is the main one, DAILY + 1 and DAILY + 2 the extras. */
export const DAILY = 1000;
export const DAILY_COUNT = 3;

/** 0–2, one step up for every third of the fixed levels she has solved. Today's puzzles use this grade and the next two. */
export function startGrade(levelsDone: number, levelCount: number): number {
  return Math.min(2, Math.floor((levelsDone * 3) / levelCount));
}

export const WIN_COINS = 15;
/** When hints gave away more than half of the puzzle; the stars are then HINTED_STARS at most */
export const HINTED_COINS = 5;
export const HINTED_STARS = 2;
export const WIN_XP = 10;

/** The puzzles solved on this date, also when another date came in between. */
export function doneOn(log: DailyPuzzleLog | undefined, date: string): number[] {
  return log?.date === date ? log.done : (log?.past?.[date] ?? []);
}

/** Every day in the log, the last used one at the end. */
export function allDays(log: DailyPuzzleLog | undefined): Record<string, number[]> {
  return { ...log?.past, ...(log?.date ? { [log.date]: log.done } : {}) };
}

/** A log that is open at this date and keeps the other days. */
export function logAt(date: string, days: Record<string, number[]>): DailyPuzzleLog {
  const { [date]: done = [], ...past } = days;
  return { date, done, ...(Object.keys(past).length > 0 ? { past: keepDays(past) } : {}) };
}

/** Marks one of the day's three puzzles as solved. Only the main one, solved for the first time that day, pays. */
export function solveDaily(log: DailyPuzzleLog | undefined, date: string, slot: number, pay = WIN_COINS): { log: DailyPuzzleLog; isNew: boolean; coins: number } {
  const done = doneOn(log, date);
  if (done.includes(slot)) return { log: logAt(date, allDays(log)), isNew: false, coins: 0 };
  return { log: logAt(date, { ...allDays(log), [date]: [...done, slot].sort((a, b) => a - b) }), isNew: true, coins: slot === 0 ? pay : 0 };
}

export interface MiniGameAward {
  gameId: MiniGameId;
  /** A fixed level, or DAILY and up for today's puzzles. Free play has none. */
  levelIndex?: number;
  /** Day the daily puzzle belongs to */
  date: string;
  starsEarned: number;
  badgeText?: string;
  /** Hints gave away more than half of it (HintLog.most) */
  hinted?: boolean;
}

/**
 * Coins come once for each fixed level, ever, and once a day for each game's main puzzle.
 * The two extras, replays and free play give stars only. `isNew` = solved for the first time.
 */
export function recordWin(
  mg: MiniGameProgress,
  { gameId, levelIndex, date, starsEarned, hinted }: MiniGameAward
): { miniGames: MiniGameProgress; isNew: boolean; coins: number } {
  const miniGames: MiniGameProgress = {
    ...mg,
    starsByGame: { ...mg.starsByGame, [gameId]: (mg.starsByGame[gameId] ?? 0) + Math.max(0, Math.floor(starsEarned)) },
  };
  if (levelIndex === undefined) return { miniGames, isNew: false, coins: 0 };
  const pay = hinted ? HINTED_COINS : WIN_COINS;

  if (levelIndex >= DAILY) {
    const { log, isNew, coins } = solveDaily(mg.daily[gameId], date, levelIndex - DAILY, pay);
    miniGames.daily = { ...mg.daily, [gameId]: log };
    return { miniGames, isNew, coins };
  }

  const done = mg.levelsDone[gameId] ?? [];
  if (done.includes(levelIndex)) return { miniGames, isNew: false, coins: 0 };
  miniGames.levelsDone = { ...mg.levelsDone, [gameId]: [...done, levelIndex].sort((a, b) => a - b) };
  return { miniGames, isNew: true, coins: pay };
}
