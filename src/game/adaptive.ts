import type { IslandData, QuestionItem, StageData } from '../types';

/** `easier` = a Helper question while 2 misses are open; `harder` = a Challenge after 3 right in a row. */
export type BonusKind = 'easier' | 'harder';

/** Linked questions for one stage, by the topic they are linked from. Each carries its own island in `age`. */
export type AdaptivePool = Record<BonusKind, Map<string, QuestionItem[]>>;

/** Same question with its two options on the other sides. */
export function swapSides(q: QuestionItem): QuestionItem {
  return {
    ...q,
    left: q.right,
    right: q.left,
    emojiLeft: q.emojiRight,
    emojiRight: q.emojiLeft,
    correct: q.correct === 'left' ? 'right' : 'left',
    swapped: !q.swapped,
  };
}

export async function buildAdaptivePool(
  stage: StageData,
  loadIsland: (age: number) => Promise<IslandData>,
  allowChallenge: (q: QuestionItem) => boolean
): Promise<AdaptivePool> {
  const linksOf = (q: QuestionItem) => [...(q.easier ?? []), ...(q.harder ?? [])];
  const ages = [...new Set(stage.questions.flatMap(linksOf).map(([age]) => age))];
  const byId = new Map<string, QuestionItem>();
  for (const island of await Promise.all(ages.map(loadIsland))) {
    for (const s of island.stages) {
      for (const q of s.questions) byId.set(q.topicId, { ...q, age: island.age });
    }
  }
  // Never give away a question that belongs to this stage
  for (const q of stage.questions) byId.delete(q.topicId);

  const pool: AdaptivePool = { easier: new Map(), harder: new Map() };
  for (const q of stage.questions) {
    for (const kind of ['easier', 'harder'] as const) {
      const linked = (q[kind] ?? []).flatMap(([, id]) => byId.get(id) ?? []);
      pool[kind].set(q.topicId, kind === 'harder' ? linked.filter(allowChallenge) : linked);
    }
  }
  return pool;
}

/** Watches the stage's own questions and decides which bonus question, if any, comes next. */
export class AdaptiveTracker {
  private pool: AdaptivePool | null;
  /** Misses no Helper has cancelled yet, latest first */
  private misses: QuestionItem[] = [];
  private streak: QuestionItem[] = [];
  /** Three right in a row that still wait for a Challenge */
  private challengeFrom: QuestionItem[] | null = null;
  private used = new Set<string>();

  constructor(pool: AdaptivePool | null) {
    this.pool = pool;
  }

  answer(q: QuestionItem, ok: boolean): void {
    if (!ok) {
      this.misses.unshift(q);
      this.streak = [];
      this.challengeFrom = null;
      return;
    }
    this.streak.unshift(q);
    if (this.streak.length < 3) return;
    this.challengeFrom = this.streak;
    this.streak = [];
  }

  /** Two open misses would give the Boss its Storm Armor, whether or not they came in a row. */
  get helperDue(): boolean {
    return this.pool !== null && this.misses.length >= 2;
  }

  /** A right Helper cancels one miss. */
  forgive(): void {
    this.misses.shift();
  }

  /** The question for this bonus slot. Null means: keep the normal Math Boost gate. */
  take(): { kind: BonusKind; question: QuestionItem } | null {
    if (!this.pool) return null;
    const kind = this.helperDue ? 'easier' : 'harder';
    const sources = this.helperDue ? this.misses : this.challengeFrom ?? [];
    if (kind === 'harder') this.challengeFrom = null;
    const isFresh = (q: QuestionItem) => !this.used.has(q.topicId);
    const linked = sources.flatMap((q) => this.pool![kind].get(q.topicId) ?? []).find(isFresh);
    // No easier topic exists: ask a question that was just explained again, sides swapped
    const question =
      linked ?? (kind === 'easier' ? swapSides(sources.find(isFresh) ?? sources[0]) : null);
    if (!question) return null;
    this.used.add(question.topicId);
    return { kind, question };
  }
}
