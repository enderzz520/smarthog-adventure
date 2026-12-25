import { shiftDateKey } from './rewards';
import type { AnswerTally, LearningLog, LibraryProgress, TopicRecord } from './types';

/** Right days that count toward mastery: those on or after the last miss. */
function okDaysSinceMiss(rec: TopicRecord): string[] {
  const lastMiss = rec.badDays.at(-1) ?? '';
  return rec.okDays.filter((d) => d >= lastMiss);
}

/** Right on two different days since the last miss: with two options, one right answer may be a guess. */
export function isMastered(rec: TopicRecord | undefined): boolean {
  return Boolean(rec?.ok) && okDaysSinceMiss(rec!).length >= 2;
}

/** Missed on two different days, and the latest answer is still wrong. */
export function isStuck(rec: TopicRecord): boolean {
  return !rec.ok && rec.badDays.length >= 2;
}

export type SkillState = 'mastered' | 'growing' | 'again' | 'new';

/** `missedBefore`: listed in the Review Cove from before answers were saved, so there is no record of it. */
export function skillState(rec: TopicRecord | undefined, missedBefore = false): SkillState {
  if (!rec) return missedBefore ? 'again' : 'new';
  if (isMastered(rec)) return 'mastered';
  return rec.ok ? 'growing' : 'again';
}

/** Below this many answers a percentage says more about luck than about learning. */
export const MIN_ANSWERS_FOR_PERCENT = 10;

export interface TopicRef {
  id: string;
  age: number;
}

export interface WeeklyReport {
  from: string;
  to: string;
  mastered: TopicRef[];
  practising: TopicRef[];
  /** Every topic still stuck, also from earlier weeks */
  stuck: TopicRef[];
  /** Subject -> [right, wrong], all merged devices together */
  subjects: Record<string, AnswerTally>;
  readDays: string[];
  totalReadDays: number;
}

/** The last seven local days, today included. */
export function weeklyReport(
  { learning, library }: { learning: LearningLog; library: Pick<LibraryProgress, 'readDays'> },
  today: string
): WeeklyReport {
  const from = shiftDateKey(today, -6);
  const inWeek = (day: string | undefined) => day !== undefined && day >= from && day <= today;

  const subjects: WeeklyReport['subjects'] = {};
  for (const days of Object.values(learning.daily)) {
    for (const [day, tallies] of Object.entries(days)) {
      if (!inWeek(day)) continue;
      for (const [subject, [ok, bad]] of Object.entries(tallies)) {
        const sum = (subjects[subject] ??= [0, 0]);
        sum[0] += ok;
        sum[1] += bad;
      }
    }
  }

  const report: WeeklyReport = {
    from,
    to: today,
    mastered: [],
    practising: [],
    stuck: [],
    subjects,
    readDays: library.readDays.filter(inWeek),
    totalReadDays: library.readDays.length,
  };
  const newestFirst = Object.entries(learning.topics).sort(([, a], [, b]) => b.at - a.at);
  for (const [id, rec] of newestFirst) {
    const ref = { id, age: rec.age };
    if (isStuck(rec)) report.stuck.push(ref);
    else if (isMastered(rec)) {
      if (inWeek(okDaysSinceMiss(rec)[1])) report.mastered.push(ref);
    } else if ([...rec.okDays, ...rec.badDays].some(inWeek)) report.practising.push(ref);
  }
  return report;
}
