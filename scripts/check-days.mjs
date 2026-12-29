// Every daily gift comes once per calendar date, also when the iPad's date is set back and forth.
// Run: node --experimental-strip-types scripts/check-days.mjs
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

registerHooks({
  resolve: (spec, ctx, next) => next(/^\.\.?\/[\w/]+$/.test(spec) ? `${spec}.ts` : spec, ctx),
});
process.env.TZ = 'Australia/Adelaide';

const KEY = 'marble_island_run_save_v1';
const store = new Map();
globalThis.window = { localStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) } };
const S = await import('../src/storage.ts');
const { KEEP_DAYS } = await import('../src/dayMarks.ts');
const { applyCheckIn, awardStage, checkedInToday, localDateKey, shiftDateKey } = await import('../src/rewards.ts');
const { DAILY, doneOn, recordWin, solveDaily } = await import('../src/minigames/award.ts');
const F = await import('../src/economy/factory.ts');
const J = await import('../src/economy/contracts.ts');
const Pet = await import('../src/pets/care.ts');

const at = (day, time = '12:00') => new Date(`${day}T${time}:00`).getTime();
const [PET, GATHERER] = ['pet_joey', 'pet_platypus'];
/** Between two steps the save goes through the store, as in the game */
const reload = (save) => { S.saveState(save); return S.loadSave(); };
const start = (hero = {}) => {
  store.set(KEY, JSON.stringify({ heroId: 'marble', profiles: { marble: { coins: 1000, owned: [PET, GATHERER], ...hero } } }));
  return S.loadSave();
};
const mats = (save) => Object.values(save.factory.materials).reduce((a, b) => a + b, 0);
const familyJob = { title: 'Clear a stage', emoji: '🏝️', standard: '', kind: 'clear_stages', targetCount: 1, durationHours: 240, rewardCoins: 50, depositCoins: 0 };
const finishJob = (save, jobId, signedOn, doneOn_ = signedOn) => {
  const signed = J.signContract(save, jobId, at(signedOn));
  if (!signed) return save;
  const ready = J.advanceContractProgress(signed, { kind: 'clear_stages', delta: 99 });
  return J.completeContract(ready, ready.contracts.active.at(-1).contractId, at(doneOn_)).save;
};
const careDay = (save, day) => {
  let next = save;
  // Enough rounds to reach the most a day can give
  for (let i = 0; i < 4; i++) for (const act of [
    (s) => Pet.washPet(s, PET, day, at(day)),
    (s) => Pet.playWithPet(s, PET, 'fetch', 3, day, at(day)),
    (s) => Pet.trainPet(s, PET, 'toss', 3, day, at(day)),
    (s) => Pet.trainPet(s, PET, 'toss', 3, day, at(day)),
    (s) => Pet.trainPet(s, PET, 'toss', 3, day, at(day)),
    (s) => Pet.restPet(s, PET, day, at(day)),
  ]) next = act(next).save ?? next;
  return next;
};

const bringFive = (save, pet, day) => {
  let next = { ...save, equipped: { ...save.equipped, pet } };
  for (let i = 0; i < 5; i++) next = Pet.bringHome(next, 9, day).save;
  return next;
};

/** Each daily gift: take as much as it gives on this date, and count what it has given in all. */
const GIFTS = {
  'check-in': [(s, day) => applyCheckIn(s, day).save, (s) => s.streakDays],
  basket: [(s, day) => F.claimDailyGatherBasket(s, day)?.save ?? s, mats],
  'drops from stages': [(s, day) => { for (let i = 0; i < 9; i++) s = F.grantStageMaterials(s, { won: true, stars: 3 }, day).save; return s; }, mats],
  'drops from Workshop games': [(s, day) => { for (let i = 0; i < 15; i++) s = F.grantMiniGameMaterials(s, day).save; return s; }, mats],
'pet finds, coins': [(s, day) => bringFive(s, PET, day), (s) => s.coins],
  'pet finds, materials': [(s, day) => bringFive(s, GATHERER, day), mats],
  'lost stage': [(s, day) => {
    // Two tries at each of two stages. XP is given every time, so only the coins count here, without the check-in
    const before = s.coins;
    s = applyCheckIn(s, day).save;
    const gift = s.coins - before;
    for (const stageIndex of [0, 0, 1, 1]) s = awardStage(s, { age: 10, stageIndex, isReview: false, won: false, stars: 0, correctCount: 7 }, 0, day).save;
    return { ...s, coins: s.coins - gift };
  }, (s) => s.coins],
  'island job': [(s, day) => { s = J.ensureScheduledJobs(s, day); return finishJob(s, `island-${day}-stages`, day); }, (s) => s.coins],
  'family job': [(s, day) => finishJob(s, s.jobBoard.find((j) => j.source === 'parent').id, day), (s) => s.coins],
  'pet days': [careDay, (s) => s.pets.growth[PET].care.growth],
  'pet lessons': [careDay, (s) => s.pets.growth[PET].care.skills.toss ?? 0],
  'pet XP': [careDay, (s) => s.pets.growth[PET].xp],
};
for (const id of S.MINI_GAME_IDS) {
  GIFTS[`puzzle ${id}`] = [(s, date) => {
    for (const slot of [0, 0, 1, 2]) {
      const win = recordWin(s.miniGames, { gameId: id, levelIndex: DAILY + slot, date, starsEarned: 0 });
      s = { ...s, miniGames: win.miniGames, coins: s.coins + win.coins };
    }
    return s;
  }, (s) => s.coins];
}
for (const mode of ['bridgeDash', 'picnicExpress']) {
  GIFTS[`sisters ${mode}`] = [(s, date) => {
    const { log, coins } = solveDaily(s.coop.daily[mode], date, 0);
    return { ...s, coins: s.coins + coins, coop: { ...s.coop, daily: { ...s.coop.daily, [mode]: log } } };
  }, (s) => s.coins];
}

const [A, B] = ['2026-12-29', '2026-12-30'];
const fresh = () => reload(J.addParentJob(start(), familyJob, A));
for (const [name, [take, total]] of Object.entries(GIFTS)) {
  const play = (save, days) => days.reduce((s, day) => reload(take(s, day)), save);
  const begin = fresh();
  const gain = (days) => total(play(begin, days)) - total(begin);
  const [one, two] = [gain([A]), gain([A, B])];
  assert.ok(one > 0 && two > one, `${name}: a new day gives again (${one}, ${two})`);
  assert.equal(gain([A, A]), one, `${name}: once a day`);
  assert.equal(gain([A, B, A, B, A]), two, `${name}: back and forth gives nothing more`);
  // The date stood far in the future for a while: every real day afterwards still gives
  const future = ['2031-05-01', '2031-05-02'];
  assert.ok(gain([...future, A]) > gain(future) && gain([...future, A, B]) > gain([...future, A]), `${name}: after a wrong date in the future`);
  assert.equal(gain([...future, A, future[1], A]), gain([...future, A]), name);
  // Reached on another iPad by a save code
  const code = await (async () => { S.saveState(play(begin, [A, B])); return S.exportSaveCode(); })();
  store.set(KEY, '{}');
  const moved = S.applyImportedSave(await S.parseSaveCode(code));
  assert.equal(total(play(moved, [A, B])), total(moved), `${name}: kept in a save code`);
}

// Jobs: signed on one date and finished on the next uses up both
let save = fresh();
const job = save.jobBoard[0].id;
save = reload(finishJob(save, job, A, B));
assert.equal(save.coins, 1050);
assert.deepEqual([A, B, '2026-12-31'].map((day) => J.isJobDoneToday(save, job, at(day))), [true, true, false]);
save = J.ensureScheduledJobs(start(), A);
save = reload(finishJob(save, `island-${A}-stages`, A, B));
assert.equal(J.signContract(J.ensureScheduledJobs(save, A), `island-${A}-stages`, at(A)), null, "yesterday's job finished today does not come back with yesterday's date");
assert.ok(J.signContract(J.ensureScheduledJobs(save, B), `island-${B}-stages`, at(B)), "today's own job is still open");

// A puzzle opened before midnight and solved after it belongs to the day it was opened, and undoes nothing
let log = solveDaily(solveDaily(undefined, B, 0).log, A, 0).log;
assert.deepEqual([doneOn(log, A), doneOn(log, B), solveDaily(log, B, 0).coins], [[0], [0], 0]);

// Midnight and daylight saving (Adelaide: 23 and 25 hour days) are plain calendar dates; flying west repeats a date, not a gift
assert.deepEqual([localDateKey(new Date(at(A, '23:59'))), localDateKey(new Date(at(A, '23:59') + 60_000))], [A, B]);
for (const day of ['2026-10-04', '2027-04-04']) {
  const seen = new Set(Array.from({ length: 24 }, (_, h) => localDateKey(new Date(at(day, `${String(h).padStart(2, '0')}:30`)))));
  assert.deepEqual([...seen], [day]);
  assert.notEqual(shiftDateKey(day, 1), day);
}
save = applyCheckIn(start(), A).save;
process.env.TZ = 'America/Los_Angeles';
assert.equal(localDateKey(new Date('2026-12-29T02:00:00Z')), '2026-12-28');
process.env.TZ = 'Australia/Adelaide';
assert.equal(applyCheckIn(applyCheckIn(save, '2026-12-28').save, A).checkIn, null);
assert.ok(applyCheckIn(save, B).checkIn);

// A save from before the marks: nothing is lost, and its last days count as taken
const old = {
  coins: 321, xp: 90, streakDays: 4, lastCheckIn: A, owned: ['hat_crown', PET],
  factory: { materials: { wood: 5 }, lastDailyGatherDate: A, dailyDropDate: A, dailyDropCount: 12 },
  miniGames: { daily: { sudoku: { date: A, done: [0, 2] } } },
  pets: { home: { findDate: A, finds: 3 }, growth: { [PET]: { xp: 70, bond: 40, care: { growth: 2, today: { date: A, counts: { feed: 1, wash: 1, play: 1 }, xp: 60, bond: 15 } } } } },
};
store.set(KEY, JSON.stringify({ heroId: 'marble', coop: { lastTeamChestDate: A, daily: { bridgeDash: { date: A, done: [0] } } }, profiles: { marble: old } }));
save = reload(S.loadSave());
assert.deepEqual([save.coins, save.xp, save.streakDays, save.lastCheckIn, save.factory.materials, save.owned.includes('hat_crown')], [321, 90, 4, A, { wood: 5 }, true]);
assert.deepEqual([save.miniGames.daily.sudoku, save.coop.daily.bridgeDash, save.coop.teamChestDays], [{ date: A, done: [0, 2] }, { date: A, done: [0] }, [A]]);
assert.deepEqual(save.dayMarks, { [A]: { checkIn: 1, basket: 1, drops: 12, finds: 3 } });
save = reload(F.claimDailyGatherBasket(applyCheckIn(save, B).save, B).save);
save = reload(careDay(save, B));
assert.deepEqual([checkedInToday(save, A), F.basketTaken(save, A), F.dropsOn(save, A), F.dropsOn(save, B)], [true, true, 12, 0]);
const growth = save.pets.growth[PET].care.growth;
assert.equal(careDay(save, A).pets.growth[PET].care.growth, growth, 'the old day with this pet is not counted twice');

// The save stays small: the days used last are kept, a wrong date in the future does not push them out
save = fresh();
for (let i = 0; i < 80; i++) {
  const day = shiftDateKey('2031-01-01', i);
  for (const [take] of Object.values(GIFTS)) save = take(save, day);
}
save = reload(save);
for (const [take] of Object.values(GIFTS)) save = take(save, A);
save = reload(save);
const care = save.pets.growth[PET].care;
for (const days of [save.dayMarks, save.miniGames.daily.sudoku.past, save.coop.daily.bridgeDash.past, care.past]) {
  assert.equal(Object.keys(days).length, KEEP_DAYS);
}
assert.ok(checkedInToday(save, A));
assert.deepEqual(S.loadSave(), reload(S.loadSave()), 'saving again changes nothing');
const { dayMarks, miniGames, coop } = save;
const size = JSON.stringify([dayMarks, miniGames.daily, coop.daily, coop.teamChestDays, care.past]).length;
assert.ok(size < 40_000, `${size} characters of days`);

// Junk in the save is dropped
save = start({ dayMarks: { [A]: { basket: 1, drops: 'x' }, soon: { basket: 1 }, [B]: 5 }, miniGames: { daily: { sudoku: { date: A, done: [0], past: { [B]: [0, 9], x: [0] } } } } });
assert.deepEqual([save.dayMarks, save.miniGames.daily.sudoku], [{ [A]: { basket: 1 } }, { date: A, done: [0], past: { [B]: [0] } }]);

// Two iPads: puzzles solved on either one are solved on both, whatever the dates; the other gifts stay with their iPad, like coins
const ipad = (days, coins) => ({ profiles: { marble: { coins, lastCheckIn: days.at(-1), dayMarks: Object.fromEntries(days.map((d) => [d, { checkIn: 1 }])), miniGames: { daily: { sudoku: { date: days.at(-1), done: [0], past: Object.fromEntries(days.slice(0, -1).map((d) => [d, [0]])) } } } } } });
const merge = async (mine, theirs) => {
  store.set(KEY, JSON.stringify(theirs));
  const code = await S.exportSaveCode();
  store.set(KEY, JSON.stringify(mine));
  S.mergeImportedSave(await S.parseSaveCode(code));
  return JSON.parse(store.get(KEY));
};
const C = '2026-12-28';
const merged = await merge(ipad([A], 5), ipad([C, B], 900));
const mine = merged.profiles.marble;
for (const day of [A, B, C]) assert.equal(solveDaily(mine.miniGames.daily.sudoku, day, 0).coins, 0, `solved on ${day}`);
assert.deepEqual([mine.coins, mine.dayMarks], [5, { [A]: { checkIn: 1 } }]);
assert.deepEqual(await merge(merged, ipad([C, B], 900)), merged, 'merging again changes nothing');
const many = Array.from({ length: KEEP_DAYS }, (_, i) => shiftDateKey('2026-06-01', i));
const full = await merge(ipad([...many, A], 5), ipad([C, B], 900));
assert.deepEqual(await merge(full, ipad([C, B], 900)), full, 'nor with a full list');

console.log(`daily gifts check passed (${Object.keys(GIFTS).length} gifts, ${KEEP_DAYS} days kept, ${Math.round(size / 1000)}k characters)`);
