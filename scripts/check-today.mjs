// Today's Adventure and weekly report check: questions follow each girl's own record, report numbers match a hand count.
// Run: npm run check:today
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { registerHooks } from 'node:module';

registerHooks({ resolve: (spec, ctx, next) => next(/^\.\.?\/[\w/]+$/.test(spec) ? `${spec}.ts` : spec, ctx) });
const store = new Map();
globalThis.window = { localStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) } };
const S = await import('../src/storage.ts');
const T = await import('../src/today.ts');
const { weeklyReport } = await import('../src/learning.ts');
const { localDateKey, shiftDateKey } = await import('../src/rewards.ts');

const load = async (age) => JSON.parse(fs.readFileSync(new URL(`../src/data/islands/${age}.json`, import.meta.url)));
const questionsOf = async (age) => (await load(age)).stages.flatMap((s) => s.questions);
const today = localDateKey();
const day = (n) => shiftDateKey(today, n);
const [i6, i7] = [await questionsOf(6), await questionsOf(7)];
const rec = (age, at, ok, okDays, badDays) => ({ age, at, ok, okDays, badDays });
const empty = { learning: { daily: {}, topics: {} }, missedByIsland: {}, stageStars: {} };

// 1. No record yet: five new questions from the first stage without stars
const ids = (qs) => qs.map((q) => q.topicId);
const fresh = await T.pickAdventureQuestions({ ...empty, stageStars: { '7-0': 3 } }, load);
const stage2 = ids((await load(7)).stages[1].questions);
assert.equal(new Set(ids(fresh)).size, 5);
assert.ok(ids(fresh).every((id) => stage2.includes(id)));

// 2. Each girl gets her own weak topics (neediest first, any island) and two she knows
const learningOf = (topics) => ({ daily: {}, topics });
const mia = {
  ...empty,
  missedByIsland: { 7: [i7[40].topicId] }, // missed before the answer log existed
  learning: learningOf({
    [i7[0].topicId]: rec(7, 50, false, [], [day(-3)]),
    [i6[5].topicId]: rec(6, 60, false, [], [day(-4), day(-2)]),
    [i7[1].topicId]: rec(7, 10, true, [day(-9), day(-8)], []),
    [i7[2].topicId]: rec(7, 20, true, [day(-7)], []),
    [i7[3].topicId]: rec(7, 5, true, [day(0)], []),
    [i7[4].topicId]: rec(7, 70, true, [day(0)], [day(-1)]),
  }),
};
const picked = await T.pickAdventureQuestions(mia, load);
assert.deepEqual(ids(picked), [1, 'i6', 0, 2, 40].map((n) => (n === 'i6' ? i6[5] : i7[n]).topicId));
assert.equal(picked[1].age, 6);
const zoe = { ...empty, learning: learningOf({ [i7[9].topicId]: rec(7, 1, false, [], [day(-1)]) }) };
assert.ok(ids(await T.pickAdventureQuestions(zoe, load)).includes(i7[9].topicId));
assert.equal(T.currentIslandAge(mia), 7);
assert.equal(T.currentIslandAge({ ...empty, stageStars: { '6-0': 1, '8-3': 2 } }), 8);

// 3. Everything answered already: still five different questions
const all = Object.fromEntries(i7.map((q, i) => [q.topicId, rec(7, i, true, [day(-9), day(-8)], [])]));
assert.equal(new Set(ids(await T.pickAdventureQuestions({ ...empty, learning: learningOf(all) }, load))).size, 5);

// 4. Steps count for one day only; reading a minute here, or a stamp, ticks the reading step
let save = { ...S.loadSave() };
assert.deepEqual(T.adventureSteps(save), { run: false, read: false, share: false });
save = T.markStep(T.markStep(save, 'run'), 'run');
assert.deepEqual(save.adventure, { date: today, done: ['run'] });
assert.equal(T.adventureSteps(save, day(1)).run, false);
const reading = (seconds) => ({ ...save, library: { ...save.library, timer: { date: today, seconds } } });
assert.deepEqual([59, 60].map((s) => T.adventureSteps(reading(s)).read), [false, true]);

// 5. A mixed-island run: records and Review Cove use each question's own island, stars do not change
store.clear();
const run = { age: 7, stageIndex: 0, isReview: true, won: false, stars: 0, clearedTopicIds: [i7[0].topicId, i7[1].topicId, i7[2].topicId], missedTopicIds: [i6[5].topicId, i7[4].topicId] };
S.recordStageResult(run, [{ ...i6[5], age: 6 }, ...[0, 1, 2, 4].map((n) => ({ ...i7[n], age: 7 }))]);
save = S.loadSave();
assert.deepEqual(save.missedByIsland, { 6: [i6[5].topicId], 7: [i7[4].topicId] });
assert.equal(save.learning.topics[i6[5].topicId].age, 6);
assert.deepEqual(save.stageStars, {});

// 6. The weekly report of that one run matches a hand count
const report = weeklyReport(save, today);
const hand = {};
for (const [q, ok] of [[i6[5], 0], [i7[0], 1], [i7[1], 1], [i7[2], 1], [i7[4], 0]]) (hand[q.subject] ??= [0, 0])[ok ? 0 : 1]++;
assert.deepEqual(report.subjects, hand);
assert.deepEqual([report.mastered.length, report.practising.length, report.stuck.length], [0, 5, 0]);

// 7. Both iPads count, older weeks do not; the second right day is what makes a topic mastered
const week = weeklyReport(
  {
    learning: {
      daily: { a: { [day(0)]: { Science: [8, 2] }, [day(-7)]: { Science: [9, 9] } }, b: { [day(-6)]: { Science: [1, 1] } } },
      topics: {
        now: rec(7, 9, true, [day(-20), day(-1)], []),
        before: rec(7, 8, true, [day(-20), day(-10), day(-1)], []),
        afterMiss: rec(7, 7, true, [day(-9), day(-2)], [day(-3)]),
        stuck: rec(7, 6, false, [], [day(-30), day(-20)]),
        old: rec(7, 5, true, [day(-20)], []),
      },
    },
    library: { readDays: [day(-7), day(-6), day(0)] },
  },
  today
);
assert.deepEqual(week.subjects, { Science: [9, 3] });
assert.deepEqual([week.mastered, week.practising, week.stuck].map((l) => l.map((x) => x.id)), [['now'], ['afterMiss'], ['stuck']]);
assert.deepEqual([week.readDays, week.totalReadDays], [[day(-6), day(0)], 3]);

// 8. Look back: today's miss first, then sentences to share; the book she can read alone comes first
const back = await T.pickLookBack(save, load);
assert.ok([i6[5].topicId, i7[4].topicId].includes(back.missed.topicId));
assert.ok(back.learned.length === 3 && back.learned.every((s) => s.length > 10));
assert.deepEqual(await T.pickLookBack(empty, load), { missed: null, learned: [] });
const lib = (books) => ({ books, readDays: [], timer: { date: '', seconds: 0 } });
assert.equal(T.pickAdventureBook(lib({})).id, 'peter-rabbit');
assert.equal(T.pickAdventureBook(lib({ 'peter-rabbit': { shelf: 'done', at: 1 } })).id, 'wizard-of-oz');
assert.equal(T.pickAdventureBook(lib({ alice: { shelf: 'reading', page: 3, at: 1 } })).id, 'alice');

// 9. Santa's challenge: 25 December only, one day, reading needs 3 minutes; every question is complete and has its voice
const X = await import('../src/santa.ts');
assert.deepEqual(['2026-12-24', '2026-12-25', '2026-12-26'].map((d) => X.isSantaDay(d)), [false, true, false]);
const xmas = '2026-12-25';
const clean = { ...save, santa: { date: '', done: [] } };
assert.equal(X.markSanta(clean, 'quiz', '2026-12-26'), clean);
const quizDone = X.markSanta(clean, 'quiz', xmas);
assert.deepEqual([X.santaDone(quizDone, xmas), X.santaDone(quizDone, '2027-12-25')], [['quiz'], []]);
const readFor = (seconds) => X.markSantaReading({ ...clean, library: { ...clean.library, timer: { date: xmas, seconds } } }, xmas);
assert.deepEqual([179, 180].map((s) => X.santaDone(readFor(s), xmas)), [[], ['read']]);
const santaQs = JSON.parse(fs.readFileSync(new URL('../src/data/santa.json', import.meta.url)));
assert.equal(new Set(ids(santaQs)).size, 10);
for (const q of santaQs) {
  assert.ok(q[q.correct] && q.left !== q.right && q.why.length > 10, q.topicId);
  assert.ok(fs.existsSync(new URL(`../public/audio/tts/7/${q.topicId}.mp3`, import.meta.url)), q.topicId);
  for (const [age, id] of q.easier ?? []) assert.ok(ids(await questionsOf(age)).includes(id), id);
}


// Practice sheet: latest misses first with sides swapped, then new questions from the current stage
const { pickPracticeSheet, SHEET_SIZE } = await import('../src/practice.ts');
const { swapSides } = await import('../src/game/adaptive.ts');
const sheet = await pickPracticeSheet(mia, load);
assert.deepEqual(ids(sheet.questions).slice(0, 4), [i7[4], i6[5], i7[0], i7[40]].map((q) => q.topicId));
assert.deepEqual([sheet.missedCount, sheet.questions.length, new Set(ids(sheet.questions)).size], [4, SHEET_SIZE, SHEET_SIZE]);
assert.equal(sheet.questions[0].left, i7[4].right);
assert.equal(sheet.questions[0][swapSides(i7[4]).correct], i7[4][i7[4].correct], 'the answer moves with its side');
assert.ok(sheet.questions.slice(4).every((q) => !mia.learning.topics[q.topicId] && q.age === 7));
const firstSheet = await pickPracticeSheet({ ...empty, stageStars: { '7-0': 3 } }, load);
assert.deepEqual([firstSheet.missedCount, ids(firstSheet.questions)], [0, stage2]);
const manyMissed = Object.fromEntries(i7.slice(0, 30).map((q, i) => [q.topicId, rec(7, i, false, [], [day(-30 + i)])]));
const full = await pickPracticeSheet({ ...empty, learning: learningOf(manyMissed) }, load);
assert.deepEqual(ids(full.questions), ids(i7.slice(20, 30).reverse()));
assert.equal(new Set(ids((await pickPracticeSheet({ ...empty, learning: learningOf(all) }, load)).questions)).size, SHEET_SIZE);

// Skill trees: no record is "new", never a guess; one right day is not mastery
const { skillState } = await import('../src/learning.ts');
assert.equal(skillState(undefined), 'new');
assert.equal(skillState(undefined, true), 'again');
assert.equal(skillState(rec(7, 1, true, [day(-1)], [])), 'growing');
assert.equal(skillState(rec(7, 1, true, [day(-2), day(-1)], [])), 'mastered');
assert.equal(skillState(rec(7, 1, false, [day(-2), day(-1)], [day(0)])), 'again');

// Reading stars: only finished books count, and reading one again adds nothing
const { readingStars, moveBook, savePage } = await import('../src/library/progress.ts');
let shelf = moveBook(savePage({ books: {}, readDays: [], timer: { date: '', seconds: 0 } }, 'alice', 3), 'peter-rabbit', 'done');
assert.equal(readingStars(shelf), 1);
shelf = moveBook(moveBook(shelf, 'peter-rabbit', 'reading'), 'peter-rabbit', 'done');
assert.equal(readingStars(shelf), 1);
assert.equal(readingStars(moveBook(shelf, 'alice', 'done')), 4);

// Read to me: sentences give the page back exactly, and a position finds its word
const { splitSentences, wordAt } = await import('../src/library/sentences.ts');
for (const book of ['peter-rabbit', 'oz', 'alice', 'peter-pan']) {
  const text = JSON.parse(fs.readFileSync(new URL(`../src/library/texts/${book}.json`, import.meta.url)));
  for (const par of text.chapters.flatMap((c) => c.pages.flat())) {
    const parts = splitSentences(par);
    assert.equal(parts.map((s) => s.text).join(''), par);
    assert.ok(parts.every((s) => s.wordStarts.length > 0));
  }
}
const [s1, s2, ...others] = splitSentences('“Run,” said Mr. McGregor—and he ran. “Stop!” cried Peter.');
assert.deepEqual([s1.text, s2.text, others.length], ['“Run,” said Mr. McGregor—and he ran. ', '“Stop!” cried Peter.', 0]);
assert.deepEqual([wordAt(s1, 0), wordAt(s1, s1.text.indexOf('and')), wordAt(s1, s1.text.indexOf('ran'))], [0, 4, 6]);
console.log('today check passed');
