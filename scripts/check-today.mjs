// Today's Adventure and weekly report check: questions follow each girl's own record, report numbers match a hand count.
// Run: npm run check:today
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { registerHooks } from 'node:module';

registerHooks({ resolve: (spec, ctx, next) => next(/^\.\.?\/[\w/]+$/.test(spec) ? `${spec}.ts` : spec, ctx) });
const store = new Map();
globalThis.window = { localStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) } };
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

// Old mistakes in a normal stage: up to two take the place of other questions, the one that has waited longest first
{
  const { bringBackMistakes, fillShortStage } = await import('../src/practice.ts');
  const { withPuzzle } = await import('../src/game/puzzleGate.ts');
  const { keepHalfRun, findHalfRun } = await import('../src/halfRun.ts');
  const island = await load(7);
  const stage = island.stages[20];
  const starsTo = (age, n) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`${age}-${i}`, 3]));
  const miss = (age, n, ago = 30) => rec(age, n, false, [], [day(-ago)]);
  const saveOf = (topics, more = {}) => ({ ...empty, stageStars: starsTo(7, 20), learning: learningOf(topics), ...more });
  const isIn = (st) => (q) => st.questions.some((x) => x.topicId === q.topicId);
  const broughtTo = (st, own) => st.questions.filter((q) => !isIn(own)(q));

  // None, one, two, twenty
  assert.equal(bringBackMistakes(saveOf({}), island, stage), stage, 'nothing to bring back: the very same stage');
  assert.equal(bringBackMistakes(saveOf({ [i7[0].topicId]: rec(7, 1, true, [day(-9), day(-8)], [day(-10)]) }), island, stage), stage, 'right on two days: learned');
  for (const n of [1, 2, 20]) {
    // The later in the list, the longer ago she met it
    const mine = saveOf(Object.fromEntries(i7.slice(0, n).map((q, i) => [q.topicId, miss(7, 100 - i)])));
    const out = bringBackMistakes(mine, island, stage);
    assert.deepEqual(ids(broughtTo(out, stage)).sort(), ids(i7.slice(Math.max(0, n - 2), n)).sort(), `${n} old mistakes`);
    assert.equal(out.questions.length, 10);
  }
  // In the Review Cove from before the answer log: waited longest. Right once is not learned yet.
  const early = saveOf({ [i7[0].topicId]: miss(7, 1), [i7[1].topicId]: rec(7, 2, true, [day(-3)], [day(-5)]), [i7[2].topicId]: miss(7, 3) }, { missedByIsland: { 7: [i7[40].topicId] } });
  assert.deepEqual(ids(broughtTo(bringBackMistakes(early, island, stage), stage)).sort(), ids([i7[40], i7[0]]).sort());

  // A missed finger puzzle comes back as a question with two doors
  const [door] = broughtTo(bringBackMistakes(saveOf({ pz_spell_7_because: miss(7, 1) }), island, stage), stage);
  assert.ok(door.topicId === 'pz_spell_7_because' && !door.puzzle && door.left && door.right);

  // Not today's, not of a stage she has not played, not of another island, not one that left the game
  const no = saveOf({
    [i7[0].topicId]: rec(7, 1, false, [], [day(-5), day(0)]),
    [i7[1].topicId]: rec(7, 2, true, [day(0)], [day(-5)]),
    [island.stages[25].questions[0].topicId]: miss(7, 3),
    [i6[0].topicId]: miss(6, 4),
    [retired.find((r) => r.age === 7).id]: miss(7, 5),
  });
  assert.equal(bringBackMistakes(no, island, stage), stage);
  assert.equal(broughtTo(bringBackMistakes(no, island, stage, day(1)), stage).length, 2, 'the next day they come');

  // Every stage of five islands with a full Review Cove, the first time and again, put together as in startRun (src/main.ts)
  const seen = { stages: 0, brought: 0, sameSubject: 0 };
  for (const age of [6, 7, 8, 9, 10]) {
    const isle = await load(age);
    for (const own of isle.stages) {
      for (const again of [false, true]) {
        const earlier = isle.stages.filter((s) => s.index < own.index || (again && s.index > own.index)).flatMap((s) => s.questions);
        const old = earlier.filter((_, i) => i % 4 === 0);
        const topics = Object.fromEntries(old.map((q, i) => [q.topicId, miss(age, 1000 + ((i * 7) % old.length))]));
        const missedHere = own.questions[4 % own.questions.length];
        if (again) {
          own.questions.forEach((q, i) => (topics[q.topicId] = rec(age, 5000 + i, true, [day(-1)], [])));
          topics[missedHere.topicId] = miss(age, 9000);
        }
        const mine = { ...empty, learning: learningOf(topics), stageStars: starsTo(age, again ? isle.stages.length : own.index), missedByIsland: { [age]: ids(old) } };
        const before = withPuzzle(mine, age, fillShortStage(mine, isle, replayMix(mine, isle, own)));
        const text = JSON.stringify(before);
        const out = bringBackMistakes(mine, isle, before);
        const where = `${age}-${own.index}${again ? ' again' : ''}`;
        assert.equal(JSON.stringify(before), text, 'the stage it is given does not change');
        assert.equal(out.questions.length, before.questions.length, where);
        assert.equal(new Set(ids(out.questions)).size, out.questions.length, `${where}: nothing twice`);
        const places = out.questions.flatMap((q, i) => (q === before.questions[i] ? [] : [i]));
        for (const i of places) {
          const gone = before.questions[i];
          assert.ok(i > 0 && !gone.puzzle && !topics[gone.topicId]?.badDays.length && !(gone.teach && !topics[gone.topicId]), where);
          if (again) assert.ok(topics[gone.topicId] || !isIn(own)(gone), `${where}: known ones make room, not new ones of this stage`);
          assert.ok(topics[out.questions[i].topicId].badDays.length && !out.questions[i].teach);
          seen.sameSubject += Number(gone.subject === out.questions[i].subject);
        }
        if (again && isIn(before)(missedHere)) assert.ok(isIn(out)(missedHere), `${where}: her own mistake stays`);
        const isOld = (q) => !q.puzzle && !isIn(own)(q) && topics[q.topicId]?.badDays.length > 0;
        const [was, is] = [before, out].map((s) => s.questions.filter(isOld).length);
        assert.equal(is, own.index === 0 && !again ? 0 : Math.max(2, was), `${where}: two in all, none more when the short stage has them`);
        const at = out.questions.flatMap((q, i) => (isOld(q) ? [i] : []));
        if (was === 0 && is === 2) assert.ok(at[1] - at[0] > 1, `${where}: not one after the other`);
        if (was === 0) {
          const inBefore = new Set(ids(before.questions));
          const longest = old.filter((q) => !inBefore.has(q.topicId)).sort((a, b) => topics[a.topicId].at - topics[b.topicId].at);
          assert.deepEqual(ids(out.questions.filter(isOld)).sort(), ids(longest.slice(0, 2)).sort(), `${where}: the longest wait`);
          // The first of them goes to a place of its own subject whenever there is one
          const free = before.questions.filter((q, i) => i > 0 && !q.puzzle && !topics[q.topicId] && !q.teach);
          if (!again && longest.length > 0 && free.some((q) => q.subject === longest[0].subject)) {
            assert.equal(before.questions[ids(out.questions).indexOf(longest[0].topicId)].subject, longest[0].subject, `${where}: same subject`);
          }
        }
        // Boss retry and "go on" take the stage as it is; in the middle of a run it is kept word for word
        keepHalfRun({ heroId: 'marble', day: today, age, stage: out, isAdventure: false, state: { index: 1 } });
        assert.deepEqual(findHalfRun('marble', today).stage, JSON.parse(JSON.stringify(out)));
        seen.stages++;
        seen.brought += places.length;
      }
      const isle4 = await load(4);
      const all4 = Object.fromEntries(isle4.stages.flatMap((s) => s.questions).map((q, i) => [q.topicId, miss(4, i)]));
      const [first4] = isle4.stages;
      assert.equal(bringBackMistakes({ ...empty, learning: learningOf(all4) }, isle4, first4), first4, 'Island 4 stays as it is');
    }
  }
  console.log('old mistakes', seen);

  // A new question that made room is there when she plays the stage again
  for (const own of island.stages.slice(3, 35)) {
    const old = Object.fromEntries(island.stages.slice(0, own.index).flatMap((s) => s.questions).filter((_, i) => i % 3 === 0).map((q, i) => [q.topicId, miss(7, i + 1)]));
    const mine = { ...empty, stageStars: starsTo(7, own.index), learning: learningOf(old) };
    const one = bringBackMistakes(mine, island, own);
    const gone = own.questions.filter((q) => !isIn(one)(q));
    assert.equal(gone.length, 2);
    const right = Object.fromEntries(one.questions.map((q, i) => [q.topicId, rec(7, 5000 + i, true, [day(0)], old[q.topicId]?.badDays ?? [])]));
    const later = { ...mine, stageStars: starsTo(7, own.index + 1), learning: learningOf({ ...old, ...right }) };
    const two = bringBackMistakes(later, island, replayMix(later, island, own), day(1));
    assert.ok(gone.every((q) => isIn(two)(q)), `7-${own.index}`);
  }

  // 30 old mistakes from the first 12 stages, two stages a day: how many days until she has met every one again?
  const daysToMeetAll = (order, bringsBack) => {
    const old = island.stages.slice(0, 12).flatMap((s) => s.questions).filter((_, i) => i % 4 === 0);
    assert.equal(old.length, 30);
    let mine = { ...empty, stageStars: starsTo(7, 12), missedByIsland: { 7: ids(old) }, learning: learningOf(Object.fromEntries(island.stages.slice(0, 12).flatMap((s) => s.questions).map((q, i) => [q.topicId, old.includes(q) ? miss(7, i + 1, 60) : rec(7, i + 1, true, [day(-60), day(-50)], [])]))) };
    const left = new Set(ids(old));
    let clock = 1e6;
    for (let d = 0; d * 2 < order.length; d++) {
      for (const index of order.slice(d * 2, d * 2 + 2)) {
        let run = withPuzzle(mine, 7, fillShortStage(mine, island, replayMix(mine, island, island.stages[index])));
        if (bringsBack) run = bringBackMistakes(mine, island, run, day(d));
        const topics = { ...mine.learning.topics };
        run.questions.forEach((q, i) => {
          left.delete(q.topicId);
          // She misses one question of every stage; the rest is right
          const ok = i !== 5;
          const r = topics[q.topicId] ?? rec(7, 0, ok, [], []);
          const add = (list, yes) => (yes && !list.includes(day(d)) ? [...list, day(d)] : list);
          topics[q.topicId] = { ...r, at: clock++, ok, okDays: add(r.okDays, ok), badDays: add(r.badDays, !ok) };
        });
        mine = { ...mine, stageStars: { ...mine.stageStars, [`7-${index}`]: 3 }, learning: learningOf(topics) };
      }
      if (left.size === 0) return d + 1;
    }
    return `not in ${order.length / 2} days, ${left.size} of 30 left`;
  };
  const onward = Array.from({ length: 24 }, (_, i) => 12 + i);
  const back = Array.from({ length: 12 }, (_, i) => i);
  const mixed = back.flatMap((i) => [12 + i, i]);
  const days = Object.fromEntries(Object.entries({ onward, mixed, back }).map(([name, order]) => [name, { before: daysToMeetAll(order, false), after: daysToMeetAll(order, true) }]));
  console.log('30 old mistakes, two stages a day, days until all are met again', days);
  assert.ok(days.onward.after <= 8 && typeof days.onward.before === 'string');
  assert.ok(days.mixed.after < days.mixed.before && days.back.after <= days.back.before);
}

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
