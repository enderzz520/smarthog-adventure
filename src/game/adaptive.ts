import type { IslandData, QuestionItem, StageData } from '../types';

/** `easier` = a Helper question after 2 misses in a row; `harder` = a Challenge after 3 right in a row. */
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
  /** Kind waiting for the next bonus slot */
  pending: BonusKind | null = null;
  private pool: AdaptivePool | null;
  private streakOk = true;
  private streak: QuestionItem[] = [];
  private sources: QuestionItem[] = [];
  private used = new Set<string>();

  constructor(pool: AdaptivePool | null) {
    this.pool = pool;
  }

  answer(q: QuestionItem, ok: boolean): void {
    if (!this.pool) return;
    if (ok !== this.streakOk) this.streak = [];
    this.streakOk = ok;
    this.streak.unshift(q);
    if (!ok && this.pending === 'harder') this.pending = null;
    if (this.streak.length < (ok ? 3 : 2)) return;
    // A Helper that is still waiting is never replaced by a Challenge
    if (!ok || this.pending !== 'easier') {
      this.pending = ok ? 'harder' : 'easier';
      this.sources = this.streak;
    }
    this.streak = [];
  }

  /** Uses up the pending slot. Null means: keep the normal Math Boost gate. */
  take(): { kind: BonusKind; question: QuestionItem } | null {
    const kind = this.pending;
    this.pending = null;
    if (!kind || !this.pool) return null;
    const linked = this.sources
      .flatMap((q) => this.pool![kind].get(q.topicId) ?? [])
      .find((q) => !this.used.has(q.topicId));
    // No easier topic exists: ask the question that was just explained again, sides swapped
    const question = linked ?? (kind === 'easier' ? swapSides(this.sources[0]) : null);
    if (!question) return null;
    this.used.add(question.topicId);
    return { kind, question };
  }
}
