import { swapSides } from './game/adaptive';
import { isMastered } from './learning';
import { currentIslandAge, questionsFromCurrentStage, toQuestions, type AdventureSave, type LoadIsland } from './today';
import type { QuestionItem } from './types';

export const SHEET_SIZE = 10;

export interface PracticeSheet {
  /** Missed questions first, then new ones; each carries its own island in `age` */
  questions: QuestionItem[];
  missedCount: number;
  /** Island the rest of the sheet comes from */
  age: number;
}

/** Latest misses first. Sides are swapped, so a remembered left or right does not help. */
export async function pickPracticeSheet(save: AdventureSave, loadIsland: LoadIsland): Promise<PracticeSheet> {
  const { topics } = save.learning;
  const lastMiss = (id: string) => topics[id]?.badDays.at(-1) ?? '';
  const refs = Object.entries(topics)
    .filter(([, r]) => r.badDays.length > 0 && !isMastered(r))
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
    questions: [...missed.map(swapSides), ...rest.slice(0, SHEET_SIZE - missed.length)],
    missedCount: missed.length,
    age: currentIslandAge(save),
  };
}
