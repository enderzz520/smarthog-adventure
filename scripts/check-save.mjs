// Save-integrity check: old saves still open, answer history is per hero, export/import keeps it.
// Run: node --experimental-strip-types scripts/check-save.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';

registerHooks({
  resolve: (spec, ctx, next) =>
    next(/^\.\.?\/[\w/]+$/.test(spec) ? `${spec}.ts` : spec, ctx),
});

const KEY = 'marble_island_run_save_v1';
const store = new Map();
globalThis.window = {
  localStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) },
};
const S = await import('../src/storage.ts');
const raw = () => JSON.parse(store.get(KEY));

// 1. A save written before learning/library/deviceId existed
const oldHero = {
  stageStars: { '7-0': 3, '7-1': 2 }, missedByIsland: { 7: ['old'] }, coins: 321, xp: 900, streakDays: 4,
  lastCheckIn: '2026-12-23', owned: ['wand_star', 'skin_classic', 'hat_crown'],
  equipped: { wand: 'wand_star', skin: 'skin_classic', hat: 'hat_crown' },
};
store.set(KEY, JSON.stringify({ heroId: 'marble', parentPin: '9876', profiles: { marble: oldHero, smarthog: { coins: 55 } } }));
let save = S.loadSave();
S.saveState(save);
save = S.loadSave();
for (const k of ['stageStars', 'missedByIsland', 'coins', 'xp', 'streakDays', 'lastCheckIn', 'owned']) {
  assert.deepEqual(save[k], oldHero[k], k);
}
assert.equal(save.equipped.hat, 'hat_crown');
assert.equal(save.equipped.shoes, undefined, 'saves from before shoes existed');
assert.deepEqual(save.learning, { daily: {}, topics: {} });
assert.match(save.deviceId, /^[0-9a-f]{8}$/);
assert.deepEqual([save.adventure, save.santa, save.lastMergedOn], [{ date: '', done: [] }, { date: '', done: [] }, '']);

// 1b. Adventure days are a total: a gap keeps the old number, a second run on one day adds nothing
const { applyCheckIn, awardStage, coinsForResult, levelFromXp, localDateKey, speedBonusForResult, xpForResult } = await import('../src/rewards.ts');
const back = applyCheckIn(save, '2027-01-20');
assert.deepEqual([back.save.streakDays, back.checkIn.days, back.save.lastCheckIn], [5, 5, '2027-01-20']);

// 1c. A lost first attempt pays 1 coin per right answer and a little XP; replays, reviews and Boss-only retries do not
const loss = { age: 8, stageIndex: 0, isReview: false, won: false, stars: 0, correctCount: 9, monstersCleared: 60 };
const pay = (res, prev = 0) => [coinsForResult(res, prev), xpForResult(res, prev)];
assert.deepEqual(pay(loss), [9, 5]);
for (const none of [pay(loss, 1), pay({ ...loss, isReview: true }), pay({ ...loss, bossOnly: true })]) assert.deepEqual(none, [0, 0]);
assert.deepEqual(pay({ ...loss, won: true, stars: 3, bossOnly: true }), [50, 75]);
assert.equal(applyCheckIn(back.save, '2027-01-20').checkIn, null);

const beforeSpeed = store.get(KEY);
// 1d. Speed bonus: extra coins and XP for right answers at a faster speed, on a first clear only.
// Each question is one speed, or the list of speeds chosen while it was up: 5 seconds each, or [speed, seconds]
const rightAt = (...speeds) => ({ ...loss, won: true, stars: 3, correctCount: speeds.length, rightAtSpeeds: speeds.map((q) => [q].flat().map((s) => (Array.isArray(s) ? { speed: s[0], sec: s[1] } : { speed: s, sec: 5 }))) });
const ten = (speed) => rightAt(...Array(10).fill(speed));
const rich = { ...back.save, coins: 100, xp: 0, chests: [], lastCheckIn: localDateKey() };
/** What the stage added to the save: [coins, XP], after checking that it is the usual pay plus the bonus the page shows */
const paid = (res, prev = 0) => {
  const { save: after, award } = awardStage(rich, res, prev);
  const added = [after.coins - rich.coins, after.xp - rich.xp];
  assert.deepEqual(added, [award.coins + award.speedBonus.coins, award.xp + award.speedBonus.xp]);
  return added;
};
for (const [speed, coins, xp] of [[1, 0, 0], [1.5, 5, 30], [2, 10, 45], [3, 15, 60]]) assert.deepEqual(paid(ten(speed)), [50 + coins, 75 + xp], `all right at ${speed}x`);
assert.deepEqual(paid(rightAt(1, 1, 1.5, 1.5, 1.5, 2, 2, 3, 3, 3)), [58, 111], 'mixed speeds are added first, then rounded down');
assert.deepEqual(paid(rightAt(1.5, 2)), [51, 82], 'half a coin and half an XP round down');
// A speed changed while the question is up: the slowest one counts, if she stayed on it for a real second
assert.deepEqual(paid(ten([1, 1.5, 2, 3])), [50, 75], 'from 1x up to 3x is still 1x');
assert.deepEqual(paid(ten([[1, 12], [1.5, 0.1], [2, 0.1], [3, 0.3]])), [50, 75], '3x only just before the door');
assert.deepEqual(paid(ten([[1, 0.4], [3, 4]])), [50, 75], 'the speed the question came up at counts, however short');
assert.deepEqual(paid(ten([1.5, 2, 3])), [55, 105], 'from 1.5x up to 3x counts as 1.5x');
assert.deepEqual(paid(ten([3, 1])), [50, 75], 'slowed down on the way');
assert.deepEqual(paid(ten([[3, 2], [1, 0.2], [1.5, 0.2], [2, 4]])), [60, 120], 'the button passes 1x and 1.5x on the way from 3x to 2x');
assert.deepEqual(paid(ten([[3, 2], [1, 1.5], [1.5, 0.2], [2, 4]])), [50, 75], 'a stay of 1.5 seconds at 1x');
assert.deepEqual([paid(ten([3, [1, 0.99], 3])), paid(ten([3, [1, 1], 3]))], [[65, 135], [50, 75]], 'one second is the line');
assert.deepEqual(paid(rightAt([1, 1.5, 2, 3], 3, 3, [3, 1], 1)), [53, 87], 'only the questions it happened on');
assert.deepEqual(paid({ ...rightAt(3, 3, 3, 3, 3, 3, 3), stars: 2 }), [50, 117], 'three wrong answers at 3x add nothing');
assert.deepEqual(paid({ ...ten(3), bossFled: true, stars: 2 }), [55, 135], 'a Boss that flew home is still a first clear');
assert.deepEqual(paid(ten(3), 3), [0, 0], 'replay');
assert.deepEqual(paid(ten(3), 1), [20, 60], 'replay for more stars pays the stars only');
assert.deepEqual(paid({ ...ten(3), won: false, stars: 0 }), [10, 5], 'not cleared');
assert.deepEqual(paid({ ...ten(3), bossOnly: true }), [50, 75], 'Boss-only retry');
// Review Cove runs come as isReview; main.ts marks practice and Today's Adventure the same way before paying
assert.deepEqual(paid({ ...ten(3), isReview: true }), [0, 0], "Review Cove and Today's Adventure");
assert.match(readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8'), /currentIsSubjectPractice \|\| currentIsAdventure \? \{ \.\.\.res, isReview: true \} : res/);
assert.deepEqual(speedBonusForResult({ ...rightAt([]) }), { coins: 0, xp: 0 }, 'a question without speeds');
assert.deepEqual(speedBonusForResult({ ...loss, won: true }), { coins: 0, xp: 0 }, 'a result without speeds');
// XP from the bonus can reach the next level, and that level gives its usual chest
const near = Array.from({ length: 999 }, (_, xp) => xp).find((xp) => levelFromXp(xp + 75).level === levelFromXp(xp).level && levelFromXp(xp + 135).level > levelFromXp(xp).level);
const chestsAt = (speed) => awardStage({ ...rich, xp: near }, ten(speed)).save.chests.length;
assert.deepEqual([chestsAt(1), chestsAt(3)], [1, 2]);
// Nothing about speed is written into the save
S.saveState(S.recordStageResult({ ...ten(3), stageIndex: 9, clearedTopicIds: [], missedTopicIds: [], missedDetails: [] }, []));
assert.ok(!store.get(KEY).includes('rightAtSpeeds') && !store.get(KEY).includes('speedBonus'));
store.set(KEY, beforeSpeed);

// 1e. A lost stage gives its coins once a day for each hero and stage; XP comes every time
{
  const [A, B] = ['2027-02-01', '2027-02-02'];
  /** Through the store after every run, as in the game. Returns [coins, XP, "had them today"] */
  const lose = (day, change = {}, prev = 0) => {
    const { save: after, award } = awardStage(S.loadSave(), { ...loss, ...change }, prev, day);
    S.saveState(after);
    return [award.coins, award.xp, award.hadLossCoins];
  };
  const markA = () => S.loadSave().dayMarks[A];
  store.set(KEY, JSON.stringify({ heroId: 'marble', profiles: {} }));
  assert.deepEqual(lose(A, { correctCount: 0 }), [0, 0, false], 'nothing right');
  assert.deepEqual(markA(), { checkIn: 1 }, '... does not use up the day');
  assert.deepEqual([lose(A), lose(A), lose(A, { correctCount: 10 })], [[9, 5, false], [0, 5, true], [0, 5, true]]);
  assert.deepEqual(markA(), { checkIn: 1, 'loss-8-0': 1 });
  assert.deepEqual([lose(A, { stageIndex: 1 }), lose(A, { age: 10 })], [[9, 5, false], [9, 5, false]], 'other stages, also of the Year 5 island, have their own');
  assert.deepEqual([lose(B), lose(B), lose(A), lose(B)], [[9, 5, false], [0, 5, true], [0, 5, true], [0, 5, true]], 'the next day gives again; setting the date back does not');
  assert.deepEqual([lose(A, { bossOnly: true }), lose(A, { isReview: true }), lose(A, {}, 2)], [[0, 0, true], [0, 0, false], [0, 0, false]], 'Boss retry, practice, replay');
  // Clearing it pays in full, whatever was lost before
  assert.deepEqual(lose(A, { won: true, stars: 3 }), [50, 75, false]);
  assert.deepEqual(lose(A, { won: true, stars: 3 }, 2), [10, 60, false]);

  // Kept in a save code and after "undo the reset"; a Merge leaves this iPad's coins and marks as they are
  const { coins, dayMarks } = S.loadSave();
  const lossCode = await S.exportSaveCode();
  S.resetProgress();
  assert.deepEqual(S.loadSave().dayMarks, {});
  S.undoLastReset();
  assert.deepEqual([S.loadSave().coins, S.loadSave().dayMarks], [coins, dayMarks], 'reset undone');
  store.set(KEY, '{}');
  S.applyImportedSave(await S.parseSaveCode(lossCode));
  assert.deepEqual([S.loadSave().dayMarks, lose(A)], [dayMarks, [0, 5, true]], 'save code');
  S.mergeImportedSave(await S.parseSaveCode(lossCode));
  assert.deepEqual(lose(A), [0, 5, true], 'after a Merge');
  // Each hero, a guest too, has her own
  for (const heroId of ['smarthog', 'rosebud']) {
    S.switchHero(S.loadSave(), heroId);
    assert.equal(S.loadSave().heroId, heroId);
    assert.deepEqual([lose(A), lose(A)], [[9, 5, false], [0, 5, true]], heroId);
  }
  store.set(KEY, beforeSpeed);
}

// 2. One run by Mia (two right, one wrong, one never reached) touches only Mia
const q = (topicId, subject) => ({ topicId, subject });
const questions = [q('a', 'Science'), q('b', 'Science'), q('c', 'Mathematics'), q('d', 'English')];
const run = { age: 7, stageIndex: 2, isReview: false, won: false, stars: 0, clearedTopicIds: ['a', 'c'], missedTopicIds: ['b'] };
S.recordStageResult(run, questions);
S.recordStageResult({ ...run, clearedTopicIds: ['b'], missedTopicIds: [] }, questions);
const { marble, smarthog } = raw().profiles;
const [day] = Object.keys(marble.learning.daily[save.deviceId]);
assert.deepEqual(marble.learning.daily[save.deviceId][day], { Science: [2, 1], Mathematics: [1, 0] });
assert.deepEqual(Object.keys(marble.learning.topics).sort(), ['a', 'b', 'c']);
const { ok, okDays, badDays, age } = marble.learning.topics.b;
assert.deepEqual({ ok, okDays, badDays, age }, { ok: true, okDays: [day], badDays: [day], age: 7 });
assert.deepEqual(smarthog.learning, { daily: {}, topics: {} });
S.recordStageResult({ ...run, age: 4 }, questions);
assert.deepEqual(raw().profiles.marble.learning, marble.learning, 'Island 4 is not recorded');

// 2b. Review Cove: right today is not enough; right again on another day clears it. Helper answers keep their own island.
const missed = () => S.loadSave().missedByIsland['7'];
const review = { ...run, isReview: true, stageIndex: -1 };
S.recordStageResult({ ...review, clearedTopicIds: [], missedTopicIds: ['c'] }, questions);
S.recordStageResult({ ...review, clearedTopicIds: ['c'], missedTopicIds: [] }, questions);
S.recordStageResult({ ...review, clearedTopicIds: ['c'], missedTopicIds: [] }, questions);
assert.ok(missed().includes('c'), 'two right answers on one day do not clear a topic');
const older = raw();
for (const k of ['okDays', 'badDays']) older.profiles.marble.learning.topics.c[k] = ['2026-01-01'];
store.set(KEY, JSON.stringify(older));
S.recordStageResult({ ...review, clearedTopicIds: ['c'], missedTopicIds: [], bonusAnswers: [{ topicId: 'h', subject: 'Science', age: 6, ok: false }] }, questions);
assert.ok(!missed().includes('c'), 'right on a second day clears it');
assert.equal(raw().profiles.marble.learning.topics.h.age, 6);
assert.ok(!missed().includes('h'), 'a missed Helper does not enter the Review Cove');
marble.learning = raw().profiles.marble.learning;

// 3. Library fields survive; junk is dropped
save = S.loadSave();
save.library = {
  books: { rabbit: { shelf: 'done', page: 5, finishedOn: '2026-12-24', at: 10 }, junk: { shelf: 'nope' } },
  readDays: ['2026-12-24', '2026-12-22', '2026-12-24', 'x'], timer: { date: '2026-12-24', seconds: 300 },
};
save.adventure = { date: '2026-12-24', done: ['read', 'nope', 'run'] };
save.santa = { date: '2026-12-25', done: ['game', 'nope', 'quiz'] };
S.saveState(save);
const library = S.loadSave().library;
assert.deepEqual(Object.keys(library.books), ['rabbit']);
assert.deepEqual(library.readDays, ['2026-12-22', '2026-12-24']);

// 4. Export -> import on another device keeps records, that device's id and its PIN
const code = await S.exportSaveCode();
assert.ok(!Buffer.from(code.split('.')[1], 'base64url').toString().includes('"deviceId"'));
store.set(KEY, JSON.stringify({ deviceId: '0badcafe', parentPin: '1111' }));
S.applyImportedSave(await S.parseSaveCode(code));
assert.deepEqual(raw().profiles.marble.learning, marble.learning);
assert.deepEqual(raw().profiles.marble.library, library);
assert.equal(raw().deviceId, '0badcafe');
assert.equal(raw().parentPin, '1111');
assert.deepEqual(raw().profiles.marble.adventure, { date: '2026-12-24', done: ['run', 'read'] });
assert.deepEqual(raw().profiles.marble.santa, { date: '2026-12-25', done: ['quiz', 'game'] });
assert.deepEqual(raw().profiles.smarthog.santa.done, [], 'each girl has her own tasks');
S.resetProgress();
assert.equal(S.loadSave().deviceId, '0badcafe');

// 5. Worst case still imports: both girls, all 1,100 topics, two years of daily play
const days = Array.from({ length: 730 }, (_, i) => new Date(Date.UTC(2027, 0, 1 + i)).toISOString().slice(0, 10));
const subjects = Object.fromEntries(['Mathematics', 'Science', 'English', 'History', 'Geography', 'Life Skills'].map((s) => [s, [9, 9]]));
const learning = {
  daily: { '0badcafe': Object.fromEntries(days.map((d) => [d, subjects])) },
  topics: Object.fromEntries(Array.from({ length: 1100 }, (_, i) => [`mt_${String(i).padStart(10, '0')}`, { age: 7, at: 1798087729, ok: true, okDays: days.slice(0, 3), badDays: days.slice(0, 2) }])),
};
store.set(KEY, JSON.stringify({ profiles: { marble: { learning }, smarthog: { learning } } }));
const big = await S.exportSaveCode();
S.applyImportedSave(await S.parseSaveCode(big));
assert.deepEqual(raw().profiles.smarthog.learning, learning);

// 6. Two iPads merged both ways end up with the same records; coins and items stay put
const { addReadingSeconds, libraryBadges, moveBook, savePage, stampDay, stampableDays } = await import('../src/library/progress.ts');
const topic = (at, ok, okDays, badDays) => ({ age: 7, at, ok, okDays, badDays });
const tally = (ok, bad) => ({ Science: [ok, bad] });
const ipadA = {
  deviceId: 'aaaaaaaa', parentPin: '1111', heroId: 'marble', muted: true,
  profiles: {
    marble: {
      santa: { date: '2026-12-25', done: ['quiz', 'run'] },
      coins: 100, xp: 50, owned: ['hat_crown'], stageStars: { '7-0': 3, '7-1': 1 }, pets: { treats: { a: 2 } },
      factory: { materials: { wood: 5 }, platinumClaimedAges: [6], perfectMilestonesClaimed: 2 },
      learning: { daily: { aaaaaaaa: { '2026-12-24': tally(5, 1) }, bbbbbbbb: { '2026-12-23': tally(1, 0) } }, topics: { x: topic(20, true, ['2026-12-24'], ['2026-12-20']), y: topic(5, true, ['2026-12-01'], []) } },
      library: { books: { rabbit: { shelf: 'done', page: 0, finishedOn: '2026-12-22', at: 10 }, oz: { shelf: 'reading', page: 40, at: 50 } }, readDays: ['2026-12-22', '2026-12-24'], timer: { date: '2026-12-24', seconds: 300 } },
    },
    smarthog: { santa: { date: '2026-12-25', done: ['quiz', 'run', 'read', 'game'] }, coins: 7, library: { books: {}, readDays: ['2026-12-21'] } },
  },
};
const ipadB = {
  deviceId: 'bbbbbbbb', parentPin: '2222', heroId: 'smarthog',
  profiles: {
    marble: {
      santa: { date: '2026-12-25', done: ['read', 'run'] },
      coins: 900, xp: 10, owned: ['pet_x'], stageStars: { '7-1': 2, '7-2': 3 },
      factory: { materials: { shell: 1 }, platinumClaimedAges: [7], perfectMilestonesClaimed: 1 },
      learning: { daily: { bbbbbbbb: { '2026-12-23': tally(3, 2) } }, topics: { x: topic(30, false, ['2026-12-19'], ['2026-12-20', '2026-12-23']) } },
      library: { books: { rabbit: { shelf: 'reading', page: 4, finishedOn: '2026-12-23', at: 60 }, oz: { shelf: 'want', page: 3, at: 40 }, alice: { shelf: 'reading', page: 9, at: 1 } }, readDays: ['2026-12-23', '2026-12-24'], timer: { date: '2026-12-24', seconds: 60 } },
    },
  },
};
const exportOf = async (data) => { store.set(KEY, JSON.stringify(data)); return S.exportSaveCode(); };
const mergeInto = async (data, saveCode) => {
  store.set(KEY, JSON.stringify(data));
  S.mergeImportedSave(await S.parseSaveCode(saveCode));
  return raw();
};
const mergedA = await mergeInto(ipadA, await exportOf(ipadB));
const mergedB = await mergeInto(ipadB, await exportOf(mergedA));
for (const hero of ['marble', 'smarthog']) {
  const [a, b] = [mergedA.profiles[hero], mergedB.profiles[hero]];
  assert.deepEqual(a.stageStars, b.stageStars);
  assert.deepEqual(a.learning, b.learning);
  assert.deepEqual(a.santa, b.santa);
  assert.deepEqual(a.library.books, b.library.books);
  assert.deepEqual(a.library.readDays, b.library.readDays);
}
const m = mergedA.profiles.marble;
assert.deepEqual(m.santa.done, ['quiz', 'run', 'read'], 'a task done on either iPad is done');
assert.equal(mergedA.profiles.smarthog.santa.done.length, 4, 'an empty record does not undo a finished one');
assert.deepEqual(m.stageStars, { '7-0': 3, '7-1': 2, '7-2': 3 });
assert.deepEqual(m.library.books, {
  rabbit: { shelf: 'reading', page: 4, finishedOn: '2026-12-22', at: 60 },
  oz: { shelf: 'reading', page: 40, at: 50 },
  alice: { shelf: 'reading', page: 9, at: 1 },
});
assert.deepEqual(m.library.readDays, ['2026-12-22', '2026-12-23', '2026-12-24']);
assert.deepEqual(m.learning.daily, { aaaaaaaa: { '2026-12-24': tally(5, 1) }, bbbbbbbb: { '2026-12-23': tally(3, 2) } });
assert.deepEqual(m.learning.topics.x, topic(30, false, ['2026-12-19', '2026-12-24'], ['2026-12-20', '2026-12-23']));
assert.deepEqual(m.factory.platinumClaimedAges, [6, 7], 'a gift claimed on one iPad is not paid again on the other');
for (const [before, after] of [[ipadA, mergedA], [ipadB, mergedB]]) {
  const [p, q2] = [before.profiles.marble, after.profiles.marble];
  assert.deepEqual([q2.coins, q2.xp, q2.factory.materials, q2.library.timer], [p.coins, p.xp, p.factory.materials, p.library.timer]);
  assert.ok(q2.owned.includes(p.owned[0]) && !q2.owned.includes(p === ipadA.profiles.marble ? 'pet_x' : 'hat_crown'));
  assert.deepEqual([after.deviceId, after.parentPin, after.heroId], [before.deviceId, before.parentPin, before.heroId]);
}
assert.equal(mergedA.muted, true);
assert.equal(mergedA.lastMergedOn, localDateKey());
store.set(KEY, JSON.stringify(mergedA));
assert.equal((await S.parseSaveCode(await S.exportSaveCode())).stored.lastMergedOn, localDateKey());
assert.equal(mergedA.profiles.smarthog.coins, 7);
assert.deepEqual(await mergeInto(mergedA, await exportOf(ipadB)), mergedA, 'merging the same save again changes nothing');
assert.deepEqual(await mergeInto(mergedA, await exportOf(mergedB)), mergedA, 'merging the synced save back changes nothing');

// 6b. Guests: Rosebud's old save is untouched by Lucy, each guest keeps her own progress, export and Merge cover both
const rosebud = { coins: 40, xp: 120, owned: ['wand_star', 'skin_classic'], stageStars: { '7-0': 2 }, library: { books: {}, readDays: ['2026-12-20'] } };
store.set(KEY, JSON.stringify({ heroId: 'rosebud', profiles: { rosebud } }));
save = S.loadSave();
assert.deepEqual([save.heroId, save.coins, save.xp, save.stageStars], ['rosebud', 40, 120, { '7-0': 2 }]);
const rosebudBefore = S.loadHeroProfile('rosebud');
save = S.switchHero(save, 'lucy');
assert.deepEqual([save.heroId, save.coins, save.xp, save.stageStars], ['lucy', 0, 0, {}], 'Lucy starts fresh');
S.saveState({ ...save, coins: 9, xp: 30 });
S.recordStageResult({ ...run, won: true, stars: 3 }, questions);
assert.deepEqual(S.loadHeroProfile('rosebud'), rosebudBefore);
assert.equal(raw().profiles.rosebud.stageStars['7-0'], 2);
const guestsA = raw();
const guestCode = await S.exportSaveCode();
S.applyImportedSave(await S.parseSaveCode(guestCode));
for (const id of ['rosebud', 'lucy']) assert.deepEqual(raw().profiles[id], guestsA.profiles[id], `${id} survives export and import`);
assert.equal(S.loadSave().heroId, 'lucy');
const withLucy = await mergeInto({ profiles: { lucy: { coins: 3, stageStars: { '7-2': 1, '7-5': 2 } } } }, guestCode);
assert.deepEqual(withLucy.profiles.lucy.stageStars, { '7-2': 3, '7-5': 2 });
assert.deepEqual(withLucy.profiles.lucy.learning, guestsA.profiles.lucy.learning);
assert.equal(withLucy.profiles.lucy.coins, 3, 'coins are not merged');
assert.deepEqual(withLucy.profiles.rosebud.stageStars, { '7-0': 2 });
assert.deepEqual(await mergeInto(withLucy, guestCode), withLucy);
// A legacy save copies the old flat progress to the sisters only; an unknown hero falls back to SmartHog
store.set(KEY, JSON.stringify({ heroId: 'toString', stageStars: { '7-0': 3 } }));
assert.equal(S.loadSave().heroId, 'smarthog');
assert.deepEqual(['marble', 'rosebud', 'lucy'].map((id) => { S.switchHero(S.loadSave(), id); return S.loadSave().stageStars; }), [{ '7-0': 3 }, {}, {}]);

// 7. Reading days: 15 minutes stamps by itself, only the last three days can be stamped, finished stays finished
let lib = { books: {}, readDays: [], timer: { date: '2026-12-31', seconds: 890 } };
assert.deepEqual(stampableDays('2027-01-01'), ['2027-01-01', '2026-12-31', '2026-12-30']);
lib = addReadingSeconds(lib, 15, '2027-01-01');
assert.deepEqual([lib.timer.seconds, lib.readDays], [15, []], 'yesterday’s minutes do not carry over');
lib = addReadingSeconds(lib, 885, '2027-01-01');
lib = stampDay(stampDay(lib, '2026-12-30', '2027-01-01'), '2026-12-29', '2027-01-01');
assert.deepEqual(stampDay(lib, '2027-01-01', '2027-01-01').readDays, ['2026-12-30', '2027-01-01']);
lib = moveBook(savePage(lib, 'peter-rabbit', 21), 'peter-rabbit', 'done', '2027-01-01');
lib = moveBook(lib, 'peter-rabbit', 'reading', '2027-01-05');
assert.equal(lib.books['peter-rabbit'].finishedOn, '2027-01-01');
assert.deepEqual(libraryBadges(lib).map((b) => b.earned), [true, true, false, false, false]);


// Borrowed books: nothing is earned until a grown-up confirms, and then only once
const { answerWaitingBook, readingStars, waitingBooks, waitingSince } = await import('../src/library/progress.ts');
const noBooks = { books: {}, readDays: [], timer: { date: '', seconds: 0 } };
const earned = (l) => [readingStars(l), libraryBadges(l).filter((b) => b.earned).map((b) => b.key), waitingBooks(l).map((b) => b.id)];
const waiting = moveBook(noBooks, 'matilda', 'done');
assert.deepEqual(earned(waiting), [0, [], ['matilda']]);
assert.equal(waiting.books.matilda.finishedOn, undefined);
assert.deepEqual(earned(stampDay(waiting, localDateKey())), [0, ['libraryBadgeFirst'], ['matilda']], 'the daily stamp does not wait');
waiting.books.matilda.at -= 3 * 86_400; // marked three days ago
const askedOn = waitingSince(waiting, 'matilda');
const confirmed = answerWaitingBook(waiting, 'matilda', true);
assert.equal(confirmed.books.matilda.finishedOn, askedOn, 'the certificate shows the day she finished');
assert.notEqual(askedOn, localDateKey());
assert.deepEqual(earned(confirmed), [3, ['libraryBadgeBook'], []]);
assert.equal(answerWaitingBook(confirmed, 'matilda', true), confirmed, 'a second answer changes nothing');
assert.equal(answerWaitingBook(confirmed, 'matilda', false), confirmed, 'nor does it take a confirmed book back');
const again = moveBook(moveBook(confirmed, 'matilda', 'reading'), 'matilda', 'done');
assert.deepEqual(earned(again), earned(confirmed), 'reading it again needs no second answer');
const sentBack = answerWaitingBook(waiting, 'matilda', false);
assert.deepEqual([sentBack.books.matilda.shelf, ...earned(sentBack)], ['reading', 0, [], []]);
assert.deepEqual(earned(moveBook(sentBack, 'matilda', 'done')), earned(waiting), 'she can ask again');
assert.deepEqual(earned(moveBook(savePage(noBooks, 'peter-rabbit', 21), 'peter-rabbit', 'done')), [1, ['libraryBadgeBook'], []], 'a book read here to its last page needs no answer');

// A book from the game that was not read to the end here waits too; one finished before stays finished
const elsewhere = moveBook(savePage(noBooks, 'peter-rabbit', 20), 'peter-rabbit', 'done');
assert.deepEqual([elsewhere.books['peter-rabbit'].page, ...earned(elsewhere)], [20, 0, [], ['peter-rabbit']]);
elsewhere.books['peter-rabbit'].at -= 3 * 86_400;
const looked = savePage(elsewhere, 'peter-rabbit', 5);
assert.deepEqual([waitingSince(looked, 'peter-rabbit'), ...earned(looked)], [askedOn, ...earned(elsewhere)], 'a look inside keeps the day and the question');
assert.deepEqual(earned(answerWaitingBook(looked, 'peter-rabbit', true)), [1, ['libraryBadgeBook'], []]);
assert.deepEqual(earned(moveBook(savePage(looked, 'peter-rabbit', 21), 'peter-rabbit', 'done')), [1, ['libraryBadgeBook'], []], 'reading on to the end settles it');
const before = { ...noBooks, books: { alice: { shelf: 'reading', page: 3, finishedOn: '2026-12-24', at: 100 } } };
assert.deepEqual(earned(moveBook(before, 'alice', 'done')), [3, ['libraryBadgeBook'], []]);

// An old save has finished borrowed books: they stay finished. A waiting book survives saving and export, for its own girl only
const libOf = (book) => ({ library: { ...noBooks, books: { matilda: book } } });
const oldDone = { shelf: 'done', page: 0, finishedOn: '2026-12-24', at: 100 };
store.set(KEY, JSON.stringify({ profiles: { marble: libOf(oldDone), smarthog: libOf(waiting.books.matilda) } }));
const savedCode = await S.exportSaveCode();
store.set(KEY, JSON.stringify({ deviceId: '0badcafe' }));
S.applyImportedSave(await S.parseSaveCode(savedCode));
assert.deepEqual(earned(S.loadHeroProfile('marble').library), [3, ['libraryBadgeBook'], []]);
assert.deepEqual(earned(S.loadHeroProfile('smarthog').library), [0, [], ['matilda']]);

// Two iPads: confirmed on either one is confirmed on both, whichever changed last, and merging again adds nothing
const ipad = (deviceId, book) => ({ deviceId, profiles: { marble: { coins: 5, ...libOf(book) } } });
const at = waiting.books.matilda.at;
for (const other of [{ shelf: 'done', page: 0, at: at - 50 }, { shelf: 'done', page: 0, at: at + 999_999 }, { shelf: 'reading', page: 0, at: at + 999_999 }]) {
  const [yes, no] = [ipad('aaaaaaaa', confirmed.books.matilda), ipad('bbbbbbbb', other)];
  const onYes = await mergeInto(yes, await exportOf(no));
  const onNo = await mergeInto(no, await exportOf(yes));
  for (const merged of [onYes, onNo, await mergeInto(onNo, await exportOf(onYes))]) {
    assert.deepEqual(earned(merged.profiles.marble.library), [3, ['libraryBadgeBook'], []]);
    assert.equal(merged.profiles.marble.coins, 5);
  }
}
const both = await mergeInto(ipad('aaaaaaaa', waiting.books.matilda), await exportOf(ipad('bbbbbbbb', { shelf: 'reading', at: at - 9 })));
assert.deepEqual(earned(both.profiles.marble.library), [0, [], ['matilda']], 'waiting on one iPad stays waiting');
const back2 = await mergeInto(ipad('aaaaaaaa', waiting.books.matilda), await exportOf(ipad('bbbbbbbb', { shelf: 'reading', at: at + 9 })));
assert.deepEqual([back2.profiles.marble.library.books.matilda.shelf, ...earned(back2.profiles.marble.library)], ['reading', 0, [], []], '"still reading" on one iPad reaches the other');
console.log(`save check passed (worst-case code ${Math.round(big.length / 1000)}k chars)`);
