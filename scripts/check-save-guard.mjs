// Save-guard check: a damaged, full, newer or reset save never costs a child her progress. Test data only.
// Run: npm run check:save
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

registerHooks({ resolve: (spec, ctx, next) => next(/^\.\.?\/[\w/]+$/.test(spec) ? `${spec}.ts` : spec, ctx) });

const KEY = 'marble_island_run_save_v1';
const [DAY, UNDO, DAMAGED] = ['_day', '_undo', '_damaged'].map((end) => KEY + end);
const store = new Map();
let room = Infinity;
globalThis.window = {
  localStorage: {
    getItem: (k) => store.get(k) ?? null,
    removeItem: (k) => store.delete(k),
    setItem: (k, v) => {
      const used = [...store].reduce((sum, [key, text]) => sum + (key === k ? 0 : text.length), 0);
      if (used + v.length > room) throw new Error('QuotaExceededError');
      store.set(k, v);
    },
  },
};
const { localDateKey } = await import('../src/rewards.ts');
const today = localDateKey();

/** Opens the game again: a fresh copy of the storage module, with the problems it reports. */
let opened = 0;
async function open(contents) {
  if (contents) {
    store.clear();
    room = Infinity;
    for (const [k, v] of Object.entries(contents)) store.set(k, typeof v === 'string' ? v : JSON.stringify(v));
  }
  const S = await import(`../src/storage.ts?open=${++opened}`);
  const problems = [];
  S.watchSaveProblems((kind) => problems.push(kind));
  return { S, problems };
}
const raw = () => JSON.parse(store.get(KEY));
const used = () => [...store.values()].reduce((sum, text) => sum + text.length, 0);

const good = {
  heroId: 'marble', parentPin: '9876', deviceId: 'aaaaaaaa',
  profiles: { marble: { coins: 500, xp: 900, stageStars: { '7-0': 3 }, owned: ['hat_crown'] }, smarthog: { coins: 55, xp: 40 } },
};
const text = JSON.stringify(good);

// 1. An old save without a version opens as before, and yesterday's text is kept once a day
{
  const { S, problems } = await open({ [KEY]: text });
  const save = S.loadSave();
  assert.deepEqual([save.coins, save.xp, save.stageStars, save.parentPin], [500, 900, { '7-0': 3 }, '9876']);
  assert.ok(save.owned.includes('hat_crown'));
  assert.equal(store.get(DAY), today + text);
  assert.equal(S.saveState({ ...save, coins: 510 }), true);
  assert.deepEqual([raw().saveVersion, raw().profiles.marble.coins, raw().profiles.smarthog.coins], [S.SAVE_VERSION, 510, 55]);
  (await open()).S.loadSave();
  assert.equal(store.get(DAY), today + text, 'opening again on the same day keeps the first copy');
  store.set(DAY, `2020-01-01${text}`);
  (await open()).S.loadSave();
  assert.equal(JSON.parse(store.get(DAY).slice(10)).profiles.marble.coins, 510, 'a new day takes a new copy');
  assert.deepEqual(problems, []);
}

// 2. Cut off at the end, or complete nonsense, with a day copy: the copy is used and the damaged text is kept
for (const bad of [text.slice(0, -5), '\u0000%%% not a save', '', 'null', '[]', '{"profiles":"x"}']) {
  const { S, problems } = await open({ [KEY]: bad, [DAY]: `2026-12-24${text}` });
  const save = S.loadSave();
  assert.deepEqual([save.coins, save.xp, S.loadHeroProfile('smarthog').coins], [500, 900, 55], bad);
  assert.deepEqual(problems, ['restored']);
  assert.equal(S.damagedCopy()?.text, bad || undefined);
  assert.equal(S.saveState(save), true);
  assert.equal(raw().profiles.marble.coins, 500);
}
{
  const { S } = await open({ [DAY]: `2026-12-24${text}` });
  assert.equal(S.loadSave().coins, 500, 'a save that vanished comes back too');
  const damagedLater = await open({ [KEY]: text });
  const save = damagedLater.S.loadSave();
  store.set(KEY, text.slice(0, 40));
  assert.equal(damagedLater.S.saveState({ ...save, coins: 520 }), true);
  assert.deepEqual([raw().profiles.marble.coins, raw().profiles.smarthog.coins], [520, 55], 'damaged while playing');
}

// 3. The same without a day copy: nothing is written over it until a grown-up decides
for (const bad of [text.slice(0, -5), '\u0000%%% not a save']) {
  const { S, problems } = await open({ [KEY]: bad });
  const blank = S.loadSave();
  assert.equal(blank.coins, 0);
  assert.equal(S.saveState(blank), false);
  S.updateHeroProfile('marble', (p) => ({ ...p, coins: 1 }));
  S.recordStageResult({ age: 7, stageIndex: 0, stars: 3, clearedTopicIds: [], missedTopicIds: [] }, []);
  assert.equal(store.get(KEY), bad, 'an empty save never replaces an unreadable one');
  assert.equal(problems[0], 'damaged');
  // No room to keep the old text: starting a new save is refused
  store.delete(DAMAGED);
  room = used();
  assert.equal(S.startAfterDamage(), null);
  assert.equal(store.get(KEY), bad);
  room = Infinity;
  assert.equal(S.saveState(S.startAfterDamage()), true);
  assert.equal(S.damagedCopy().text, bad);
  assert.equal(raw().profiles.marble.coins, 0);
}
{
  const source = await open({ [KEY]: text });
  const code = await source.S.exportSaveCode();
  for (const load of ['applyImportedSave', 'mergeImportedSave']) {
    const { S } = await open({ [KEY]: 'broken' });
    S.loadSave();
    S[load](await S.parseSaveCode(code));
    assert.deepEqual([raw().profiles.marble.stageStars, S.damagedCopy().text], [{ '7-0': 3 }, 'broken'], load);
  }
}

// 4. Storage full: the write reports failure, the device keeps the old save, the export has the lost change
{
  const { S, problems } = await open({ [KEY]: text });
  const save = S.loadSave();
  S.saveState(save);
  store.delete(DAY);
  const before = store.get(KEY);
  room = used();
  const bought = { ...save, coins: 420, owned: [...save.owned, 'hat_a_very_long_item_name_that_needs_more_room'] };
  assert.equal(S.saveState(bought), false);
  assert.deepEqual(problems, ['full']);
  assert.equal(store.get(KEY), before);
  S.updateHeroProfile('smarthog', (p) => ({ ...p, coins: p.coins + 5 }));
  const code = await S.exportSaveCode();
  S.dropUnsaved();
  assert.deepEqual([S.loadSave().coins, S.loadSave().owned], [500, save.owned], 'the screen goes back to what is saved');
  const { profiles } = (await S.parseSaveCode(code)).stored;
  assert.deepEqual([profiles.marble.coins, profiles.smarthog.coins], [420, 60], 'every change of one action is in the code');
  assert.equal(S.resetProgress(), null, 'no reset without a copy');
  assert.equal(S.applyImportedSave(await S.parseSaveCode(code)), null, 'no replace without a copy');
  assert.equal(store.get(KEY), before);
  room = Infinity;
  assert.equal(S.saveState(bought), true);
  assert.equal(S.loadSave().coins, 420);
  // The day copy gives way when only that makes room, and stays when it does not help
  (await open()).S.loadSave();
  assert.ok(store.has(DAY));
  room = used();
  assert.equal(S.saveState({ ...bought, coins: 4200 }), true);
  assert.deepEqual([raw().profiles.marble.coins, store.has(DAY)], [4200, false]);
  store.set(DAY, today + text);
  room = used();
  const wishlistId = 'x'.repeat(2 * text.length);
  assert.equal(S.saveState({ ...bought, wishlistId }), false);
  assert.equal(store.get(DAY), today + text);
}

// 5. A save from a newer version is only read; unknown fields stay
{
  const { S: now } = await open({});
  const newer = JSON.stringify({ ...good, saveVersion: now.SAVE_VERSION + 1, ferris: 1, profiles: { marble: { ...good.profiles.marble, submarine: { fuel: 3 } } } });
  const { S, problems } = await open({ [KEY]: newer });
  const save = S.loadSave();
  assert.equal(save.coins, 500);
  assert.equal(S.saveState({ ...save, coins: 1 }), false);
  S.updateHeroProfile('marble', (p) => ({ ...p, coins: 1 }));
  S.switchHero(save, 'smarthog');
  S.resetProgress();
  assert.equal(store.get(KEY), newer);
  assert.ok(problems.length > 0 && problems.every((kind) => kind === 'newer'));
  // Updated in another tab while this old page was open
  const old = await open({ [KEY]: text });
  const memory = old.S.loadSave();
  store.set(KEY, newer);
  assert.equal(old.S.saveState(memory), false);
  assert.equal(store.get(KEY), newer);
  const code = `SMARTHOG1.${Buffer.from(newer).toString('base64url')}`;
  await assert.rejects(S.parseSaveCode(code), { message: S.NEWER_SAVE_CODE });
}

// 6. Reset and replace can be undone, also after a second reset and after closing the game
{
  const { S } = await open({ [KEY]: text });
  S.saveState(S.loadSave());
  const before = raw();
  assert.equal(S.undoCopyTime(), null);
  assert.equal(S.resetProgress().coins, 0);
  assert.equal(raw().parentPin, '9876');
  S.resetProgress();
  S.saveState({ ...S.loadSave(), parentPin: '1111' });
  const { S: later } = await open();
  assert.ok(later.undoCopyTime() > 0);
  assert.equal(later.undoLastReset().coins, 500);
  assert.deepEqual(raw(), { ...before, parentPin: '1111' }, 'everything back; the PIN stays as it is now');
  assert.equal(later.undoCopyTime(), null, 'no way back to an empty save');

  const other = await (await open({ [KEY]: { profiles: { marble: { coins: 7, xp: 3 } } } })).S.exportSaveCode();
  const { S: R } = await open({ [KEY]: text });
  R.applyImportedSave(await R.parseSaveCode(other));
  assert.equal(raw().profiles.marble.coins, 7);
  assert.equal(R.undoLastReset().coins, 500);
  assert.equal(R.loadHeroProfile('smarthog').coins, 55);
  R.undoLastReset();
  assert.equal(raw().profiles.marble.coins, 7, 'progress made after a replace is kept as well');
}

// 7. Two iPads: the Review Cove follows the merged answers; Workshop levels and stickers add up; streak and XP stay
{
  const topic = (at, ok, okDays, badDays) => ({ age: 7, at, ok, okDays, badDays });
  const ipadA = { deviceId: 'aaaaaaaa', profiles: { marble: {
    xp: 50, streakDays: 4, lastCheckIn: '2026-12-24', coins: 9, stickers: ['🐨', '🐨', '⭐'],
    missedByIsland: { 7: ['learnedOnB', 'halfEach', 'noRecord'] },
    miniGames: { starsByGame: { sudoku: 3 }, levelsDone: { sudoku: [0, 2] }, lastDailyCoins: { sudoku: '2026-12-24' } },
    learning: { topics: { learnedOnB: topic(10, false, [], ['2026-12-01']), halfEach: topic(12, true, ['2026-12-10'], ['2026-12-02']), helper: topic(9, false, [], ['2026-12-03']) } },
  } } };
  const ipadB = { deviceId: 'bbbbbbbb', profiles: { marble: {
    xp: 999, streakDays: 30, coins: 100, stickers: ['🐨', '🌈'],
    missedByIsland: { 7: ['halfEach', 'newOnB'], 8: ['eight'] },
    miniGames: { starsByGame: { sudoku: 5, coder: 1 }, levelsDone: { sudoku: [0, 1], coder: [0] } },
    learning: { topics: { learnedOnB: topic(30, true, ['2026-12-20', '2026-12-21'], []), halfEach: topic(31, true, ['2026-12-11'], ['2026-12-02']), newOnB: topic(32, false, [], ['2026-12-22']), eight: { ...topic(33, false, [], ['2026-12-22']), age: 8 } } },
  } } };
  const codeOf = async (data) => (await open({ [KEY]: data })).S.exportSaveCode();
  const mergeInto = async (data, code) => {
    const { S } = await open({ [KEY]: data });
    S.mergeImportedSave(await S.parseSaveCode(code));
    return raw();
  };
  const onA = await mergeInto(ipadA, await codeOf(ipadB));
  const onB = await mergeInto(ipadB, await codeOf(onA));
  const [a, b] = [onA.profiles.marble, onB.profiles.marble];
  assert.deepEqual(a.missedByIsland, { 7: ['noRecord', 'newOnB'], 8: ['eight'] });
  const sorted = (p) => [p.missedByIsland[7].toSorted(), p.missedByIsland[8], p.stickers.toSorted(), p.miniGames.levelsDone, p.miniGames.starsByGame];
  assert.deepEqual(sorted(a), sorted(b), 'both iPads end up the same');
  assert.deepEqual(a.stickers, ['🐨', '🐨', '⭐', '🌈']);
  assert.deepEqual(a.miniGames, { starsByGame: { sudoku: 5, coder: 1 }, levelsDone: { sudoku: [0, 1, 2], coder: [0] }, lastDailyCoins: { sudoku: '2026-12-24' }, daily: {} });
  assert.deepEqual([a.xp, a.streakDays, a.lastCheckIn, a.coins], [50, 4, '2026-12-24', 9]);
  assert.deepEqual([b.xp, b.streakDays, b.coins], [999, 30, 100]);
  assert.deepEqual(await mergeInto(onA, await codeOf(ipadB)), onA, 'merging again changes nothing');
  assert.deepEqual(await mergeInto(onA, await codeOf(onB)), onA);
}

// 8. A request for a new PIN belongs to this iPad: never exported, and no import, Merge, undo or reset moves it or clears the PIN
{
  const at = 1_798_500_000_000;
  const asked = { ...good, pinForgotAt: at };
  const { S: old } = await open({ [KEY]: text });
  assert.equal(old.loadSave().pinForgotAt, 0, 'an old save has no request');
  const { S } = await open({ [KEY]: asked });
  assert.equal(S.loadSave().pinForgotAt, at);
  S.saveState({ ...S.loadSave(), coins: 501 });
  S.switchHero(S.loadSave(), 'rook');
  assert.deepEqual([raw().pinForgotAt, S.loadSave().heroId, S.loadSave().pinForgotAt], [at, 'rook', at], 'the same for every hero');

  const json = (code) => Buffer.from(code.split('.')[1], 'base64url').toString();
  const code = await S.exportSaveCode();
  assert.ok(!/pinForgotAt|parentPin/.test(json(code)));
  assert.equal((await S.parseSaveCode(code)).stored.pinForgotAt, 0);
  // A code written by hand with an earlier request and another PIN, or with none
  const byHand = (more) => `SMARTHOG1.${Buffer.from(JSON.stringify({ ...good, parentPin: undefined, ...more })).toString('base64url')}`;
  for (const load of ['applyImportedSave', 'mergeImportedSave']) {
    for (const more of [{}, { pinForgotAt: 1, parentPin: '5555' }, { pinForgotAt: 0, parentPin: '' }]) {
      for (const here of [asked, good]) {
        const { S: L } = await open({ [KEY]: here });
        L[load](await L.parseSaveCode(byHand(more)));
        assert.deepEqual([raw().parentPin, raw().pinForgotAt], ['9876', here === asked ? at : 0], load);
      }
    }
  }
  // Undo: the copy was made with an earlier request, or before anyone asked
  for (const [then, now] of [[1000, at], [0, at], [1000, 0]]) {
    const { S: U } = await open({ [KEY]: { ...good, pinForgotAt: then } });
    U.resetProgress();
    assert.equal(U.loadSave().pinForgotAt, then, 'a reset leaves the request');
    U.saveState({ ...U.loadSave(), pinForgotAt: now });
    assert.equal(U.undoLastReset().coins, 500);
    assert.deepEqual([raw().parentPin, raw().pinForgotAt], ['9876', now]);
  }
  for (const bad of ['1798500000000', null, true, -5, 0.5, 1e300, {}, [at]]) {
    const { S: B } = await open({ [KEY]: { ...good, pinForgotAt: bad } });
    assert.deepEqual([B.loadSave().pinForgotAt, B.loadSave().coins, B.loadSave().parentPin], [0, 500, '9876'], `broken: ${bad}`);
  }
  const { S: noPin } = await open({ [KEY]: { ...asked, parentPin: '' } });
  assert.equal(noPin.loadSave().pinForgotAt, 0, 'no PIN, nothing to forget');

  // An older page, still stored on the iPad, can write this save. It only loses the request
  const { S: V } = await open({ [KEY]: asked });
  assert.equal(V.saveState(V.loadSave()), true);
  assert.deepEqual([raw().saveVersion, raw().pinForgotAt], [2, at], 'still version 2, so an older page is not read-only');
  const before = V.loadSave();
  const { pinForgotAt: _lost, ...byOldPage } = raw();
  const { S: after, problems } = await open({ [KEY]: byOldPage });
  assert.deepEqual(after.loadSave(), { ...before, pinForgotAt: 0 }, 'the PIN and everything else stay');
  assert.equal(after.loadSave().parentPin, '9876');
  assert.deepEqual(problems, []);
}

// The old ?santa=preview address opens the real save, and leaves the copy an earlier preview made as it was
{
  const copyKey = `${KEY}_santa_preview`;
  const copy = JSON.stringify({ profiles: { marble: { coins: 1, santa: { date: '2026-12-25', done: ['quiz'] } } } });
  window.location = { search: '?santa=preview' };
  const { S } = await open({ [KEY]: good, [copyKey]: copy });
  const save = S.loadSave();
  assert.deepEqual([save.coins, save.xp, save.santa], [500, 900, { date: '', done: [] }]);
  S.saveState({ ...save, coins: 501 });
  assert.equal(raw().profiles.marble.coins, 501);
  assert.equal(store.get(copyKey), copy);
  delete window.location;
}

console.log('save guard check passed');
