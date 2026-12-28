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

// 2a. The weekly report calls a topic weak only when she really missed it; new topics are listed apart
assert.deepEqual(ids((await T.pickPractiseFirst(mia, load)).weak), [i6[5], i7[0], i7[40]].map((q) => q.topicId));
assert.deepEqual([await T.pickPractiseFirst(zoe, load)].map((p) => [ids(p.weak), p.next]), [[[i7[9].topicId], []]], 'one miss: one topic, no filling up');
const beginner = await T.pickPractiseFirst({ ...empty, stageStars: { '7-0': 3 } }, load);
assert.deepEqual([beginner.weak, beginner.next.length], [[], 3]);
assert.ok(ids(beginner.next).every((id) => stage2.includes(id)));
const allRight = { ...empty, learning: learningOf({ [i7[0].topicId]: rec(7, 1, true, [day(-1)], []) }) };
const { weak: noneWeak, next: afterRight } = await T.pickPractiseFirst(allRight, load);
assert.ok(noneWeak.length === 0 && afterRight.length === 3 && !ids(afterRight).includes(i7[0].topicId));

// 2b. Year 5 Island is only for the hero marked for it.
const { GUESTS, islandsOf } = await import('../src/guests.ts');
assert.deepEqual([...Object.keys(GUESTS), 'marble', 'smarthog'].filter((id) => islandsOf(id).includes(10)), ['rook']);
for (const age of [4, 6, 7, 8, 9]) {
  const links = (await questionsOf(age)).flatMap((q) => [...(q.easier ?? []), ...(q.harder ?? [])]);
  assert.ok(links.every(([to]) => to !== 10), `Island ${age} never leads to Year 5 questions`);
}
const year5 = { ...mia, heroId: 'rook' };
const load10 = async (age) => (age === 10 ? { age: 10, stages: [{ index: 0, questions: i7.slice(100, 110).map((q) => ({ ...q, topicId: `y5-${q.topicId}` })) }] } : load(age));
assert.equal(T.currentIslandAge(year5), 10, 'also after playing older islands');
assert.ok((await T.pickAdventureQuestions({ ...empty, heroId: 'rook' }, load10)).every((q) => q.age === 10));
for (const heroId of ['marble', 'smarthog', 'rosebud', 'lucy']) assert.deepEqual([T.currentIslandAge({ ...mia, heroId }), T.currentIslandAge({ ...empty, heroId })], [7, 7]);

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
assert.equal(T.pickAdventureBook(lib({})).id, 'bo-foggy-post');
assert.equal(T.pickAdventureBook(lib({ 'bo-foggy-post': { shelf: 'done', at: 1 }, 'peter-rabbit': { shelf: 'done', at: 1 } })).id, 'wizard-of-oz');
assert.equal(T.pickAdventureBook(lib({ alice: { shelf: 'reading', page: 3, at: 1 } })).id, 'alice');

// 9. Santa's challenge is over: no way in, on no date, and its questions, words and voice are gone (check:save covers the kept record)
const file = (path) => new URL(`../${path}`, import.meta.url);
for (const path of ['src/santa.ts', 'src/ui/santa.ts', 'src/data/santa.json']) assert.ok(!fs.existsSync(file(path)), path);
for (const path of ['src/main.ts', 'src/ui/screens.ts', 'src/ui/dialogs.ts', 'src/ui/today.ts', 'src/i18n/en.json', 'src/style.css', 'src/minigames/hub.ts']) {
  assert.doesNotMatch(fs.readFileSync(file(path), 'utf8'), /santa|christmas/i, path);
}
assert.deepEqual(fs.readdirSync(file('public/audio/tts/7')).filter((name) => name.startsWith('xmas_')), []);
assert.doesNotMatch(fs.readFileSync(file('public/audio/tts/.hashes.json'), 'utf8'), /xmas_/);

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

// Questions that left the game: a save full of them blocks nothing, and none of them is counted or shown
const { replayMix, reviewCount } = await import('../src/practice.ts');
const bank = (age) => JSON.parse(fs.readFileSync(file(`questions/${age}.json`)));
const retired = [6, 7].flatMap((age) => bank(age).flatMap((q) => (q.replaces ? [{ id: q.replaces, age }] : [])));
assert.ok(retired.length > 40);
const inGame = new Set([...i6, ...i7].map((q) => q.topicId));
assert.ok(retired.every(({ id }) => !inGame.has(id)));
const oldSave = {
  ...empty,
  missedByIsland: { 6: retired.filter((r) => r.age === 6).map((r) => r.id), 7: [...retired.filter((r) => r.age === 7).map((r) => r.id), i7[40].topicId] },
  learning: learningOf({
    ...Object.fromEntries(retired.map(({ id, age }, i) => [id, i % 2 ? rec(age, i, false, [], [day(-9), day(-8)]) : rec(age, i, true, [day(-9)], [])])),
    [i7[0].topicId]: rec(7, 90, false, [], [day(-3)]),
    [i7[1].topicId]: rec(7, 91, true, [day(-7)], []),
  }),
};
assert.deepEqual([reviewCount(oldSave, await load(7)), reviewCount(oldSave, await load(6)), reviewCount(oldSave, undefined)], [1, 0, 0]);
const oldPick = ids(await T.pickAdventureQuestions(oldSave, load));
assert.ok(oldPick.length === 5 && [0, 1, 40].every((n) => oldPick.includes(i7[n].topicId)), 'her real weak and known topics are not pushed out');
assert.deepEqual(ids((await pickPracticeSheet(oldSave, load)).questions).slice(0, 2), [i7[0].topicId, i7[40].topicId]);
assert.equal((await T.pickLookBack(oldSave, load)).missed.topicId, i7[0].topicId);
store.clear();
S.saveState({ ...S.loadSave(), ...oldSave, coins: 77 });
S.recordStageResult({ age: 7, stageIndex: 0, isReview: false, won: true, stars: 3, clearedTopicIds: ids(i7.slice(0, 10)), missedTopicIds: [] }, i7.slice(0, 10));
const kept = S.loadSave();
assert.deepEqual([kept.coins, kept.stageStars['7-0'], retired.every(({ id }) => kept.learning.topics[id])], [77, 3, true], 'nothing of an old save is lost');

// Playing a stage again: about half of the known text questions change, missed ones and the subjects stay
const swapped = { stages: 0, known: 0, changed: 0 };
for (const age of [6, 7, 8, 9, 10]) {
  const island = await load(age);
  for (const stage of island.stages) {
    const own = stage.questions;
    assert.equal(replayMix(empty, island, stage), stage, 'the first time every question is her own');
    const missed = own[stage.index % own.length];
    const known = own.filter((q) => !q.variants && q !== missed);
    let mine = {
      ...empty,
      stageStars: { [`${age}-${stage.index}`]: 2 },
      missedByIsland: { [age]: [missed.topicId] },
      learning: learningOf(Object.fromEntries(own.map((q, i) => [q.topicId, q === missed ? rec(age, i, false, [], [day(-1)]) : rec(age, i, true, [day(-1)], [])]))),
    };
    const one = replayMix(mine, island, stage);
    assert.equal(new Set(ids(one.questions)).size, own.length);
    assert.deepEqual(one.questions.map((q) => q.subject), own.map((q) => q.subject));
    assert.ok(one.questions.includes(missed) && own.filter((q) => q.variants).every((q) => one.questions.includes(q)));
    const out = own.filter((q) => !one.questions.includes(q));
    assert.ok(out.length <= Math.ceil(known.length / 2));
    // The next time it is the other half
    mine = { ...mine, learning: learningOf({ ...mine.learning.topics, ...Object.fromEntries(one.questions.filter((q) => q !== missed).map((q, i) => [q.topicId, rec(age, 100 + i, true, [day(0)], [])])) }) };
    const two = replayMix(mine, island, stage);
    if (out.length > 0 && out.length * 2 === known.length) assert.ok(out.every((q) => two.questions.includes(q)));
    swapped.stages++;
    swapped.known += known.length;
    swapped.changed += out.length;
  }
}
assert.ok(swapped.changed >= swapped.known * 0.4, 'about half');
console.log('replays', swapped);

// Skill trees: no record is "new", never a guess; one right day is not mastery
const { skillState } = await import('../src/learning.ts');
assert.equal(skillState(undefined), 'new');
assert.equal(skillState(undefined, true), 'again');
assert.equal(skillState(rec(7, 1, true, [day(-1)], [])), 'growing');
assert.equal(skillState(rec(7, 1, true, [day(-2), day(-1)], [])), 'mastered');
assert.equal(skillState(rec(7, 1, false, [day(-2), day(-1)], [day(0)])), 'again');

// Reading stars: only finished books count, and reading one again adds nothing
const { readingStars, moveBook, savePage } = await import('../src/library/progress.ts');
let shelf = savePage({ books: {}, readDays: [], timer: { date: '', seconds: 0 } }, 'alice', 3);
shelf = moveBook(savePage(shelf, 'peter-rabbit', 21), 'peter-rabbit', 'done');
assert.equal(readingStars(shelf), 1);
shelf = moveBook(moveBook(shelf, 'peter-rabbit', 'reading'), 'peter-rabbit', 'done');
assert.equal(readingStars(shelf), 1);
assert.equal(readingStars(moveBook(savePage(shelf, 'alice', 372), 'alice', 'done')), 4);

// Read to me: sentences give the page back exactly, and a position finds its word
const { splitSentences, wordAt } = await import('../src/library/sentences.ts');
for (const book of ['bo-foggy-post', 'peter-rabbit', 'oz', 'alice', 'peter-pan']) {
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
