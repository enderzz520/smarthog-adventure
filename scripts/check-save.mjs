// Save-integrity check: old saves still open, answer history is per hero, export/import keeps it.
// Run: node --experimental-strip-types scripts/check-save.mjs
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

registerHooks({
  resolve: (spec, ctx, next) =>
    next(/^\.\/(rewards|types)$/.test(spec) ? `${spec}.ts` : spec, ctx),
});

const KEY = 'marble_island_run_save_v1';
const store = new Map();
globalThis.window = {
  localStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) },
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
assert.deepEqual(save.learning, { daily: {}, topics: {} });
assert.match(save.deviceId, /^[0-9a-f]{8}$/);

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

// 3. Library fields survive; junk is dropped
save = S.loadSave();
save.library = {
  books: { rabbit: { shelf: 'done', page: 5, finishedOn: '2026-12-24', at: 10 }, junk: { shelf: 'nope' } },
  readDays: ['2026-12-24', '2026-12-22', '2026-12-24', 'x'], timer: { date: '2026-12-24', seconds: 300 },
};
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
console.log(`save check passed (worst-case code ${Math.round(big.length / 1000)}k chars)`);
