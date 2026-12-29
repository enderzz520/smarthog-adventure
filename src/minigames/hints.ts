import { DAILY, HINTED_COINS, HINTED_STARS } from './award';

/** What the hints of one puzzle gave away */
export interface Hinted {
  /** The different squares, star rows, blocks or pieces */
  places: Set<number>;
  /** She was told what more hints do; once for each puzzle is enough */
  told: boolean;
}

/**
 * The hints of one game that gave an answer away. `store` belongs to the Workshop page, so starting over, another level
 * or a look at the list of games forgets nothing. `pays`: solving this puzzle would still give coins.
 * `total` is always how many places she has to find herself in the puzzle.
 */
export function hintLog(store: Map<string, Hinted>, puzzleKey: (level: number) => string, pays: (level: number) => boolean) {
  const of = (level: number): Hinted => {
    const key = puzzleKey(level);
    if (!store.has(key)) store.set(key, { places: new Set(), told: false });
    return store.get(key)!;
  };
  /** Exactly half is still fine */
  const most = (level: number, total: number, more = 0) => (of(level).places.size + more) * 2 > total;
  /** Said once, while she can still stop: the next hint would go past half */
  const warn = (level: number, total: number): string => {
    if (of(level).told || most(level, total) || !most(level, total, 1)) return '';
    of(level).told = true;
    return ` With more hints, this puzzle gives ${HINTED_STARS} stars${pays(level) ? ` and ${HINTED_COINS} coins` : ''}.`;
  };
  return {
    most: (level: number, total: number): boolean => most(level, total),
    /** Before the first hint, for a puzzle with one single place: say this instead of giving it away */
    warn,
    /** A hint gave this place away. Returns what to add to its words. `cutsStars`: more hints would also cost a star. */
    give(level: number, place: number, total: number, cutsStars = true): string {
      of(level).places.add(place);
      return cutsStars || pays(level) ? warn(level, total) : '';
    },
  };
}
export type HintLog = ReturnType<typeof hintLog>;

/** Fixed levels are the same for good; today's puzzles depend on the date and the grade. */
export const puzzleKey = (game: string, date: string, grade: number) => (level: number) =>
  level < DAILY ? `${game}:${level}` : `${game}:${date}:${grade}:${level}`;
