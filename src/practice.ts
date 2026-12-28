import { freshNumbers, swapSides } from './game/adaptive';
import { isMastered, rightOnTwoDays } from './learning';
import { currentIslandAge, questionsFromCurrentStage, toQuestions, type AdventureSave, type LoadIsland } from './today';
import type { IslandData, QuestionItem, StageData } from './types';

export const SHEET_SIZE = 10;

export interface PracticeSheet {
  /** Missed questions first, then new ones; each carries its own island in `age` */
  questions: QuestionItem[];
  missedCount: number;
  /** Island the rest of the sheet comes from */
  age: number;
}

/** Latest misses first, with sides swapped, so a remembered left or right does not help. Numbers follow what she saw last. */
export async function pickPracticeSheet(save: AdventureSave, loadIsland: LoadIsland): Promise<PracticeSheet> {
  const { topics } = save.learning;
  const lastMiss = (id: string) => topics[id]?.badDays.at(-1) ?? '';
  const refs = Object.entries(topics)
    .filter(([, r]) => r.badDays.length > 0 && !rightOnTwoDays(r))
    .map(([id, r]) => ({ id, age: r.age }));
  for (const [age, ids] of Object.entries(save.missedByIsland)) {
    // Misses from before the answer log existed have no date, so they sort last
    for (const id of ids) if (!topics[id]) refs.push({ id, age: Number(age) });
  }
  refs.sort((a, b) => lastMiss(b.id).localeCompare(lastMiss(a.id)) || (topics[b.id]?.at ?? 0) - (topics[a.id]?.at ?? 0));
  const playable = refs.filter((r) => r.age !== 4);
  const missed = (await toQuestions(playable, loadIsland)).slice(0, SHEET_SIZE);

  const own = await questionsFromCurrentStage(save, loadIsland);
  const used = new Set(missed.map((q) => q.topicId));
  const rest = own.filter((q) => !used.has(q.topicId));
  const rank = (q: QuestionItem) => (!topics[q.topicId] ? 0 : isMastered(topics[q.topicId]) ? 2 : 1);
  rest.sort((a, b) => rank(a) - rank(b)); // stable: stage order stays inside each group
  return {
    questions: [...missed.map((q) => swapSides(freshNumbers(save, q))), ...rest.slice(0, SHEET_SIZE - missed.length).map((q) => freshNumbers(save, q))],
    missedCount: missed.length,
    age: currentIslandAge(save),
  };
}

/** Missed questions waiting in the Review Cove of this island. Ids of questions that have left the game stay in a save, but do not count. */
export function reviewCount(save: Pick<AdventureSave, 'missedByIsland'>, island: IslandData | undefined): number {
  const ids = new Set(island?.stages.flatMap((s) => s.questions.map((q) => q.topicId)));
  return (save.missedByIsland[String(island?.age)] ?? []).filter((id) => ids.has(id)).length;
}

/** Another question of the same difficulty: at most this many stages away */
const NEAR_STAGES = 6;

/**
 * A stage she plays again: about half of the questions she already got right make room for others of the same subject
 * from stages close by. Missed ones stay, and so do questions with versions, because those get other numbers.
 */
export function replayMix(save: AdventureSave, island: IslandData, stage: StageData): StageData {
  const { topics } = save.learning;
  const at = (q: QuestionItem) => topics[q.topicId]?.at ?? 0;
  const played = save.stageStars[`${island.age}-${stage.index}`] || stage.questions.every((q) => topics[q.topicId]);
  if (island.age === 4 || !played) return stage;
  const missedIds = new Set(save.missedByIsland[String(island.age)] ?? []);
  const isKnown = (q: QuestionItem) => {
    const rec = topics[q.topicId];
    return !q.variants && rec?.ok && !missedIds.has(q.topicId) && (rec.badDays.length === 0 || rightOnTwoDays(rec));
  };
  // The latest ones go first, so the next time the other half goes
  const known = stage.questions.filter(isKnown).sort((a, b) => at(b) - at(a));
  const own = new Set(stage.questions.map((q) => q.topicId));
  const away = (s: StageData) => Math.abs(s.index - stage.index);
  const others = island.stages
    .filter((s) => away(s) <= NEAR_STAGES)
    .sort((a, b) => away(a) - away(b))
    .flatMap((s) => s.questions)
    // A new question with a teach card keeps its place in its own stage
    .filter((q) => !q.variants && !own.has(q.topicId) && !(q.teach && !topics[q.topicId]))
    .sort((a, b) => at(a) - at(b));
  const swaps = new Map<string, QuestionItem>();
  for (const q of known.slice(0, Math.ceil(known.length / 2))) {
    const i = others.findIndex((o) => o.subject === q.subject);
    if (i >= 0) swaps.set(q.topicId, others.splice(i, 1)[0]);
  }
  return { ...stage, questions: stage.questions.map((q) => swaps.get(q.topicId) ?? q) };
}

/**
 * Fills a stage of fewer than ten questions with review questions from earlier stages of the same island:
 * missed ones first, then the ones she has not seen for longest.
 */
export function fillShortStage(save: AdventureSave, island: IslandData, stage: StageData): StageData {
  const missing = SHEET_SIZE - stage.questions.length;
  if (island.age === 4 || missing <= 0) return stage;
  const { topics } = save.learning;
  const own = new Set(stage.questions.map((q) => q.topicId));
  const missedIds = new Set(save.missedByIsland[String(island.age)] ?? []);
  const rank = ({ topicId }: QuestionItem) => {
    const rec = topics[topicId];
    if (missedIds.has(topicId) || (rec && rec.badDays.length > 0 && !rightOnTwoDays(rec))) return 0;
    return rec ? 1 : 2;
  };
  const review = island.stages
    .filter((s) => s.index < stage.index)
    .reverse() // for topics without a record, the latest stages come first
    .flatMap((s) => s.questions)
    .filter((q) => !own.has(q.topicId))
    .sort((a, b) => rank(a) - rank(b) || (topics[a.topicId]?.at ?? 0) - (topics[b.topicId]?.at ?? 0));
  return { ...stage, questions: [...stage.questions, ...review.slice(0, missing)] };
}
