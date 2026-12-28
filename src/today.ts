import { puzzleQuestion } from './game/puzzleGate';
import { freshNumbers, lastShown, withVariant } from './game/adaptive';
import { islandsOf, isYear5, YEAR5_ISLAND } from './guests';
import { isRecallDue, isStuck, rightOnTwoDays, type TopicRef } from './learning';
import { BOOKS, type LibraryBook } from './library/books';
import { secondsToday, shelfOf } from './library/progress';
import { localDateKey } from './rewards';
import type { AdventureStep, IslandData, LibraryProgress, QuestionItem, SaveState } from './types';

/** Reading this long in the app today ticks the reading step. The card asks for about 2 minutes. */
export const READ_STEP_SECONDS = 60;

export type LoadIsland = (age: number) => Promise<IslandData>;
export type AdventureSave = Pick<SaveState, 'learning' | 'missedByIsland' | 'stageStars'> &
  Partial<Pick<SaveState, 'variantsShown' | 'heroId'>>;

export function adventureSteps(
  save: Pick<SaveState, 'adventure' | 'library'>,
  today = localDateKey()
): Record<AdventureStep, boolean> {
  const done = save.adventure.date === today ? save.adventure.done : [];
  return {
    run: done.includes('run'),
    read:
      done.includes('read') ||
      secondsToday(save.library, today) >= READ_STEP_SECONDS ||
      save.library.readDays.includes(today),
    share: done.includes('share'),
  };
}

export function markStep(save: SaveState, step: AdventureStep, today = localDateKey()): SaveState {
  const done = save.adventure.date === today ? save.adventure.done : [];
  return { ...save, adventure: { date: today, done: [...new Set([...done, step])] } };
}

/** The island most of the latest answers came from; before any record, the highest one with stars. Year 5 always has its own. */
export function currentIslandAge(save: AdventureSave): number {
  if (isYear5(save.heroId)) return YEAR5_ISLAND;
  const ages = islandsOf(save.heroId);
  const recent = Object.values(save.learning.topics)
    .filter((r) => ages.includes(r.age))
    .sort((a, b) => b.at - a.at)
    .slice(0, 20)
    .map((r) => r.age);
  if (recent.length > 0) {
    const count = (age: number) => recent.filter((a) => a === age).length;
    return ages.reduce((best, age) => (count(age) >= count(best) ? age : best));
  }
  const starred = ages.filter((age) => Object.keys(save.stageStars).some((k) => k.startsWith(`${age}-`)));
  return starred.at(-1) ?? 7;
}

/** Topics to practise, neediest first: stuck, then last answer wrong, then not yet right on two days. */
function weakTopics(save: AdventureSave, today: string): TopicRef[] {
  const { topics } = save.learning;
  const ages = islandsOf(save.heroId);
  const refs = new Map<string, TopicRef>();
  for (const [age, ids] of Object.entries(save.missedByIsland)) {
    // Misses from before the answer log existed are only listed here
    for (const id of ids) refs.set(id, { id, age: topics[id]?.age ?? Number(age) });
  }
  for (const [id, rec] of Object.entries(topics)) {
    if (rec.badDays.length > 0 && !rightOnTwoDays(rec)) refs.set(id, { id, age: rec.age });
  }
  const need = ({ id }: TopicRef) => {
    const rec = topics[id];
    if (!rec || rec.ok) return 2;
    return isStuck(rec) ? 0 : 1;
  };
  const at = ({ id }: TopicRef) => topics[id]?.at ?? 0;
  return [...refs.values()]
    .filter(({ id, age }) => ages.includes(age) && !(topics[id]?.ok && topics[id].okDays.includes(today)))
    .sort((a, b) => need(a) - need(b) || at(a) - at(b));
}

/** Loads the islands these topics live on. Topics no longer in the game are left out. */
export async function toQuestions(refs: TopicRef[], loadIsland: LoadIsland): Promise<QuestionItem[]> {
  const islands = await Promise.all([...new Set(refs.map((r) => r.age))].map(loadIsland));
  const byId = new Map(
    islands.flatMap((island) =>
      island.stages.flatMap((s) => s.questions.map((q) => [q.topicId, { ...q, age: island.age }] as const))
    )
  );
  return refs.flatMap((r) => byId.get(r.id) ?? puzzleQuestion(r.id) ?? []);
}

/** Every question of the island this hero is on, starting at the first stage without stars. */
export async function questionsFromCurrentStage(save: AdventureSave, loadIsland: LoadIsland): Promise<QuestionItem[]> {
  const island = await loadIsland(currentIslandAge(save));
  const at = Math.max(0, island.stages.findIndex((s) => !save.stageStars[`${island.age}-${s.index}`]));
  const stages = [...island.stages.slice(at), ...island.stages.slice(0, at)];
  return stages.flatMap((s) => s.questions).map((q) => ({ ...q, age: island.age }));
}

/** Five questions for this hero: 3 weak ones and 2 known ones, topped up from the stage they are at. */
export async function pickAdventureQuestions(
  save: AdventureSave,
  loadIsland: LoadIsland,
  today = localDateKey()
): Promise<QuestionItem[]> {
  const { topics } = save.learning;
  const weakRefs = weakTopics(save, today);
  const weakIds = new Set(weakRefs.map((r) => r.id));
  const knownRefs = Object.entries(topics)
    .filter(([id, r]) => r.ok && !weakIds.has(id) && !r.okDays.includes(today) && islandsOf(save.heroId).includes(r.age))
    // Topics that wait for their right answer a week later come first
    .sort(([, a], [, b]) => Number(isRecallDue(b, today)) - Number(isRecallDue(a, today)) || a.at - b.at)
    .map(([id, r]) => ({ id, age: r.age }));
  // Topics that have left the game drop out first, so they never take a place
  const weak = (await toQuestions(weakRefs, loadIsland)).slice(0, 10);
  const known = (await toQuestions(knownRefs, loadIsland)).slice(0, 10);

  const own = await questionsFromCurrentStage(save, loadIsland);

  const used = new Set<string>();
  const take = (...lists: QuestionItem[][]): QuestionItem => {
    const q = lists.flat().find((x) => !used.has(x.topicId))!;
    used.add(q.topicId);
    return q;
  };
  const weak3 = weak.slice(0, 3);
  const known2 = known.slice(0, 2);
  for (const q of [...weak3, ...known2]) used.add(q.topicId);
  const fresh = own.filter((q) => !topics[q.topicId] && !weakIds.has(q.topicId));
  while (weak3.length < 3) weak3.push(take(fresh, weak, known, own));
  while (known2.length < 2) known2.push(take(fresh, known, weak, own));
  // Start with one she knows, so the first gate feels good
  return [known2[0], weak3[0], weak3[1], known2[1], weak3[2]].map((q) => freshNumbers(save, q));
}

/** For the grown-up: up to 3 topics really missed, neediest first. With none, the new ones that come next. */
export async function pickPractiseFirst(
  save: AdventureSave,
  loadIsland: LoadIsland,
  today = localDateKey()
): Promise<{ weak: QuestionItem[]; next: QuestionItem[] }> {
  const weak = (await toQuestions(weakTopics(save, today), loadIsland)).slice(0, 3);
  if (weak.length > 0) return { weak, next: [] };
  const own = await questionsFromCurrentStage(save, loadIsland);
  return { weak, next: own.filter((q) => !save.learning.topics[q.topicId]).slice(0, 3) };
}

/** For the last step: one missed question to look at, and up to 3 sentences worth sharing. */
export async function pickLookBack(
  save: AdventureSave,
  loadIsland: LoadIsland,
  today = localDateKey()
): Promise<{ missed: QuestionItem | null; learned: string[] }> {
  const latest = Object.entries(save.learning.topics).sort(([, a], [, b]) => b.at - a.at);
  const answeredToday = latest.filter(([, r]) => r.okDays.includes(today) || r.badDays.includes(today));
  const missedToday = answeredToday.filter(([, r]) => !r.ok).map(([id, r]) => ({ id, age: r.age }));
  const recent = (answeredToday.length > 0 ? answeredToday : latest).slice(0, 10).map(([id, r]) => ({ id, age: r.age }));

  const [missed = null] = await toQuestions([...missedToday, ...weakTopics(save, today)], loadIsland);
  const questions = await toQuestions(recent, loadIsland);
  const learned = [
    ...questions.flatMap((q) => q.fact?.trim() || []),
    ...questions.filter((q) => !q.fact?.trim()).map((q) => (q.topicName ? `${q.topicName}: ${q.why}` : q.why)),
  ];
  // With the numbers she saw
  return { missed: missed && withVariant(missed, Math.max(0, lastShown(save, missed.topicId))), learned: [...new Set(learned)].slice(0, 3) };
}

/** The book she is in the middle of, or the next one she can read alone. */
export function pickAdventureBook(lib: LibraryProgress): LibraryBook {
  const readable = BOOKS.filter((b) => b.load);
  const open = readable
    .filter((b) => shelfOf(lib, b.id) === 'reading')
    .sort((a, b) => lib.books[b.id].at - lib.books[a.id].at);
  const next = readable.find((b) => !b.grownUpNote && shelfOf(lib, b.id) === 'want');
  return open[0] ?? next ?? readable[0];
}
