import { shiftDateKey } from './rewards';
import type { AnswerTally, LearningLog, LibraryProgress, TopicRecord } from './types';

/** Right days that count toward mastery: those on or after the last miss. */
function okDaysSinceMiss(rec: TopicRecord): string[] {
  const lastMiss = rec.badDays.at(-1) ?? '';
  return rec.okDays.filter((d) => d >= lastMiss);
}

/** Right on two different days since the last miss: with two options, one right answer may be a guess. */
export function rightOnTwoDays(rec: TopicRecord | undefined): boolean {
  return Boolean(rec?.ok) && okDaysSinceMiss(rec!).length >= 2;
}

/** A second right answer has to come at least this long after the first */
const RECALL_DAYS = 7;

/** Versions right on that day; days from before variants existed had the original only. */
const versionsOn = (rec: TopicRecord, day: string): number[] => rec.okVariants?.[day] ?? [0];

/**
 * The day this topic counts as learned, if it does. With variants: two different versions right on two different days,
 * and right again a week or more after the first. Days without a version (topics that have none, and everything
 * learned before variants existed) keep the old rule: right on two days.
 */
function masteredOn(rec: TopicRecord): string | undefined {
  const days = okDaysSinceMiss(rec);
  const secondOldDay = days.filter((d) => !rec.okVariants?.[d])[1];
  const twoVersions = (list: string[]) =>
    list.some((a, i) => list.slice(i + 1).some((b) => versionsOn(rec, a).some((x) => versionsOn(rec, b).some((y) => x !== y))));
  const recalled = days.find((d, i) => d >= shiftDateKey(days[0], RECALL_DAYS) && twoVersions(days.slice(0, i + 1)));
  return [secondOldDay, recalled].filter((d) => d !== undefined).sort()[0];
}

export function isMastered(rec: TopicRecord | undefined): boolean {
  return Boolean(rec?.ok) && masteredOn(rec!) !== undefined;
}

/** Right with one set of numbers, a week ago or more, and still to be shown again before it counts as mastered. */
export function isRecallDue(rec: TopicRecord, today: string): boolean {
  if (!rec.ok || !rec.okVariants || isMastered(rec)) return false;
  return okDaysSinceMiss(rec)[0] <= shiftDateKey(today, -RECALL_DAYS);
}

/** Keeps at most `max` right days, always with the ones `masteredOn` needs: daily play must not push them out. */
export function trimOkDays(rec: TopicRecord, max: number): TopicRecord {
  const days = okDaysSinceMiss(rec);
  const first = versionsOn(rec, days[0] ?? '');
  const needed = [days[0], days.slice(1).find((d) => first.length > 1 || versionsOn(rec, d).some((v) => v !== first[0])), masteredOn(rec)];
  const keep = new Set(needed.filter((d) => d !== undefined));
  for (const d of [...rec.okDays].reverse()) if (keep.size < max) keep.add(d);
  const okDays = rec.okDays.filter((d) => keep.has(d));
  const okVariants = Object.fromEntries(Object.entries(rec.okVariants ?? {}).filter(([d]) => keep.has(d)));
  const { okVariants: _, ...rest } = rec;
  return { ...rest, okDays, ...(Object.keys(okVariants).length > 0 ? { okVariants } : {}) };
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
  /** Topics without variants: two right days, which is not called mastered */
  twoDays: TopicRef[];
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
  today: string,
  hasVariants: (topicId: string) => boolean = () => true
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
    twoDays: [],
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
      if (inWeek(masteredOn(rec))) (hasVariants(id) ? report.mastered : report.twoDays).push(ref);
    } else if ([...rec.okDays, ...rec.badDays].some(inWeek)) report.practising.push(ref);
  }
  return report;
}
