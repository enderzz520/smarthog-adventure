import type { IslandData, QuestionItem, SaveState, StageData } from '../types';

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

/** On a random side, so a remembered left or right does not help. */
export const randomSides = (q: QuestionItem): QuestionItem => (Math.random() < 0.5 ? swapSides(q) : q);

/** Version `n` of a question; topics without variants stay as they are. The teach card belongs to the original. */
export function withVariant(q: QuestionItem, n: number): QuestionItem {
  const base = q.base ?? q;
  if (!base.variants) return q;
  return { ...base, ...(n > 0 ? { ...base.variants[n - 1], teach: undefined } : {}), variant: n, base };
}

/** The same topic once more in one run: other numbers, same sides. */
export function nextVariant(q: QuestionItem): QuestionItem {
  const count = (q.base ?? q).variants?.length;
  if (!count) return q;
  q.lastAsked = ((q.lastAsked ?? q.variant ?? 0) + 1) % (count + 1);
  const next = withVariant(q, q.lastAsked);
  return q.swapped ? swapSides(next) : next;
}

type ShownSave = Pick<SaveState, 'learning' | 'missedByIsland'> & Partial<Pick<SaveState, 'variantsShown'>>;

/** Version this hero saw last; -1 = never met. Answers from before variants existed were all the original. */
export function lastShown(save: ShownSave, topicId: string): number {
  const met = save.learning.topics[topicId] || Object.values(save.missedByIsland).some((ids) => ids.includes(topicId));
  return save.variantsShown?.[topicId]?.[0] ?? (met ? 0 : -1);
}

/** The version after the one this hero saw last. */
export function freshNumbers(save: ShownSave, q: QuestionItem): QuestionItem {
  const count = (q.base ?? q).variants?.length;
  return count ? withVariant(q, (lastShown(save, q.topicId) + 1) % (count + 1)) : q;
}

export function noteShown<T extends Pick<SaveState, 'variantsShown'>>(save: T, questions: QuestionItem[]): T {
  const at = Math.floor(Date.now() / 1000);
  const shown = questions.flatMap((q) => (q.variant === undefined ? [] : [[q.topicId, [q.variant, at]] as const]));
  return shown.length > 0 ? { ...save, variantsShown: { ...save.variantsShown, ...Object.fromEntries(shown) } } : save;
}

/** Name of the recorded clip with exactly these numbers and sides (scripts/generate-tts.py uses the same names). Puzzles (puzzleGate.ts) have none. */
export function voiceClip(q: QuestionItem): string {
  if (q.topicId.startsWith('pz_')) return '';
  return `${q.topicId}${q.variant ? `.v${q.variant}` : ''}${q.swapped ? '.s' : ''}`;
}

export async function buildAdaptivePool(
  stage: StageData,
  loadIsland: (age: number) => Promise<IslandData>,
  allowChallenge: (q: QuestionItem) => boolean,
  fresh: (q: QuestionItem) => QuestionItem = (q) => q
): Promise<AdaptivePool> {
  const linksOf = (q: QuestionItem) => [...(q.easier ?? []), ...(q.harder ?? [])];
  const ages = [...new Set(stage.questions.flatMap(linksOf).map(([age]) => age))];
  const byId = new Map<string, QuestionItem>();
  for (const island of await Promise.all(ages.map(loadIsland))) {
    for (const s of island.stages) {
      for (const q of s.questions) byId.set(q.topicId, fresh({ ...q, age: island.age }));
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

  /** As plain data, with the questions as places in the stage, for a run that is picked up later. */
  toState(questions: QuestionItem[]) {
    const places = (list: QuestionItem[]) => list.map((q) => questions.indexOf(q));
    return {
      misses: places(this.misses),
      streak: places(this.streak),
      challengeFrom: this.challengeFrom && places(this.challengeFrom),
      used: [...this.used],
    };
  }

  goOn(state: ReturnType<AdaptiveTracker['toState']>, questions: QuestionItem[]): void {
    const at = (list: number[]) => list.map((i) => questions[i]);
    this.misses = at(state.misses);
    this.streak = at(state.streak);
    this.challengeFrom = state.challengeFrom && at(state.challengeFrom);
    this.used = new Set(state.used);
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
    // No easier topic exists: ask a question that was just explained again, with other numbers and sides swapped
    const question =
      linked ?? (kind === 'easier' ? swapSides(nextVariant(sources.find(isFresh) ?? sources[0])) : null);
    if (!question) return null;
    this.used.add(question.topicId);
    return { kind, question };
  }
}
