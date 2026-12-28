import type { DayMarks } from './types';

/** Days remembered for each daily gift. The days used last stay, so a day far in the future never pushes them all out. */
export const KEEP_DAYS = 30;

export function keepDays<T>(days: Record<string, T>): Record<string, T> {
  return Object.fromEntries(Object.entries(days).slice(-KEEP_DAYS));
}

/** How much of a daily gift was already given on this date. Going back to an earlier date finds it again. */
export function markOf(marks: DayMarks | undefined, date: string, what: string): number {
  return marks?.[date]?.[what] ?? 0;
}

export function setMark(marks: DayMarks | undefined, date: string, what: string, amount = 1): DayMarks {
  const { [date]: day, ...others } = marks ?? {};
  return keepDays({ ...others, [date]: { ...day, [what]: amount } });
}
