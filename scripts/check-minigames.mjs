// Daily puzzles, Workshop coins, contracts, chests, coupons and short stages.
// Run: npm run check:minigames
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { registerHooks } from 'node:module';

registerHooks({ resolve: (spec, ctx, next) => next(/^\.\.?\/[\w/]+$/.test(spec) ? `${spec}.ts` : spec, ctx) });
const store = new Map();
globalThis.window = { localStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) } };
const D = await import('../src/minigames/daily.ts');
const { DAILY, recordWin, startGrade } = await import('../src/minigames/award.ts');
const C = await import('../src/economy/contracts.ts');
const R = await import('../src/rewards.ts');
const S = await import('../src/storage.ts');
const { claimIslandPlatinumPack } = await import('../src/economy/factory.ts');
const { fillShortStage } = await import('../src/practice.ts');

// ---------- 1. Daily puzzles: over a year, every grade, always solvable, nothing back within 30 days ----------
const DAYS = 400;
const dates = Array.from({ length: DAYS }, (_, i) => new Date(Date.UTC(2026, 11, 25 + i)).toISOString().slice(0, 10));
const checked = {};

/** `check` proves one puzzle has an answer and returns what makes it different from the others. */
function everyDay(name, make, check) {
  const lastSeen = new Map();
  dates.forEach((date, day) => {
    const keys = D.GRADES.map((grade) => {
      const puzzle = make(date, grade);
      assert.deepEqual(make(date, grade), puzzle, `${name} ${date}: both iPads get the same puzzle`);
      return check(puzzle, grade);
    });
    assert.equal(new Set(keys).size, keys.length, `${name} ${date}: the day's puzzles differ`);
    for (const key of keys) {
      assert.ok(!(day - lastSeen.get(key) <= 30), `${name} ${date}: came back after ${day - lastSeen.get(key)} days: ${key}`);
      lastSeen.set(key, day);
    }
  });
  checked[name] = DAYS * D.GRADES.length;
}

/** Counts every answer by trying all numbers, without the solver the puzzle was made with. */
function countSudoku({ size, boxR, boxC, puz }) {
  const g = puz.flatMap((row) => [...row].map(Number));
  let found = 0;
  const go = () => {
    const i = g.indexOf(0);
    if (i < 0) return void found++;
    const [r, c] = [Math.floor(i / size), i % size];
    for (let v = 1; v <= size && found < 2; v++) {
      const clash = g.some((w, j) => {
        const [r2, c2] = [Math.floor(j / size), j % size];
        const sameBox = Math.floor(r / boxR) === Math.floor(r2 / boxR) && Math.floor(c / boxC) === Math.floor(c2 / boxC);
        return w === v && (r === r2 || c === c2 || sameBox);
      });
      if (clash) continue;
      g[i] = v;
      go();
      g[i] = 0;
    }
  };
  go();
  return found;
}
everyDay('sudoku', D.dailySudoku, (p) => {
  assert.equal(countSudoku(p), 1);
  assert.equal(countSudoku({ ...p, puz: p.sol }), 1, 'the saved answer is valid');
  assert.ok(p.puz.every((row, r) => [...row].every((ch, c) => ch === '0' || ch === p.sol[r][c])));
  return p.puz.join();
});

everyDay('starstruck', D.dailyStars, (p) => {
  const n = p.regions.length;
  const answers = [];
  const go = (cols) => {
    if (cols.length === n) return void answers.push(cols);
    for (let c = 0; c < n; c++) go([...cols, c]);
  };
  if (n < 6) go([]);
  const ok = (cols) =>
    new Set(cols).size === n &&
    new Set(cols.map((c, r) => p.regions[r][c])).size === n &&
    cols.every((c, r) => r === 0 || Math.abs(c - cols[r - 1]) > 1);
  assert.ok(ok(p.sol));
  if (n < 6) assert.equal(answers.filter(ok).length, 1);
  assert.deepEqual(D.starSolutions(p.regions), [p.sol], 'exactly one answer');
  assert.equal(new Set(p.regions.join('')).size, n);
  // Each patch is one connected piece
  for (let id = 0; id < n; id++) {
    const cells = p.regions.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === String(id) ? [[r, c]] : [])));
    const reached = [cells[0]];
    for (const [r, c] of reached) {
      reached.push(...cells.filter(([y, x]) => Math.abs(y - r) + Math.abs(x - c) === 1 && !reached.some(([a, b]) => a === y && b === x)));
    }
    assert.equal(reached.length, cells.length);
  }
  return p.regions.join();
});

const GEMS = [10, 5, 3, 2, 1];
everyDay('balance', D.dailyBalance, (p) => {
  const sum = (a) => a.reduce((s, n) => s + n, 0);
  const answer = (sum(p.other) - sum(p.kidConst)) / p.coef;
  assert.ok(Number.isInteger(answer) && answer > 0, p.text);
  let [left, gems] = [answer, 0];
  for (const g of GEMS) while (left >= g) [left, gems] = [left - g, gems + 1];
  assert.ok(gems <= 10, 'fits in the pan');
  const [a, b] = p.text.replaceAll('?', answer).replaceAll('×', '*').split('=');
  assert.equal(eval(a), eval(b), p.text);
  assert.ok(!p.hint.includes('NaN'));
  return p.text;
});

everyDay('wordwheel', D.dailyWheel, (p, grade) => {
  assert.equal(new Set(p.letters).size, p.letters.length);
  assert.equal(p.words.length, [4, 4, 5, 5, 6][grade]);
  const board = new Map();
  for (const w of p.words) {
    assert.ok([...w.word].every((ch) => p.letters.includes(ch)) && w.clue, w.word);
    [...w.word].forEach((ch, k) => {
      const key = w.dir === 'v' ? `${w.r + k},${w.c}` : `${w.r},${w.c + k}`;
      assert.ok(!board.has(key) || board.get(key) === ch, 'crossing words share the letter');
      board.set(key, ch);
      assert.ok(w.r >= 0 && w.c >= 0 && w.r + (w.dir === 'v' ? k : 0) < 7 && w.c + (w.dir === 'h' ? k : 0) < 7);
    });
  }
  // Any two letters next to each other belong to one of the words
  const lines = (rowFirst) => {
    const out = [];
    for (let i = 0; i < 7; i++) {
      out.push(...Array.from({ length: 7 }, (_, j) => board.get(rowFirst ? `${i},${j}` : `${j},${i}`) ?? ' ').join('').split(' '));
    }
    return out.filter((s) => s.length > 1);
  };
  assert.deepEqual([...lines(true), ...lines(false)].sort(), p.words.map((w) => w.word).sort());
  assert.ok(p.bonus.every((w) => !p.words.some((x) => x.word === w)));
  return [...p.letters].sort().join('');
});
assert.deepEqual([0, 2, 3, 5, 6, 8].map((n) => startGrade(n, 8)), [0, 0, 1, 1, 2, 2]);

// ---------- 2. Coins: once per fixed level, once a day per main puzzle, never for extras or replays ----------
store.clear();
let save = { ...S.loadSave(), coins: 0 };
const play = (gameId, levelIndex, date = '2026-12-26') => {
  const win = recordWin(save.miniGames, { gameId, levelIndex, date, starsEarned: 3 });
  save = { ...save, miniGames: win.miniGames, coins: save.coins + win.coins };
  if (win.isNew) save = C.advanceContractProgress(save, { kind: 'workshop_levels', delta: 1 });
  return win.coins;
};
assert.deepEqual([play('coder', 0), play('coder', 0), play('coder', 1)], [15, 0, 15]);
assert.deepEqual([DAILY, DAILY, DAILY + 1, DAILY + 2].map((l) => play('sudoku', l)), [15, 0, 0, 0]);
assert.deepEqual([play('sudoku', DAILY, '2026-12-27'), play('sudoku', DAILY, '2026-12-27')], [15, 0]);
assert.equal(play('rhythm', undefined), 0, 'free play');
assert.deepEqual(save.miniGames.daily.sudoku, { date: '2026-12-27', done: [0] });
assert.deepEqual(save.miniGames.levelsDone, { coder: [0, 1] });

// ---------- 3. Contracts ----------
const now = new Date(2026, 11, 26, 9).getTime();
const HOUR = 3_600_000;
const today = C.localDateKey(new Date(now));
const start = { ...C.ensureScheduledJobs({ ...save, coins: 200 }, today) };
const jobId = `island-${today}-workshop`;

// The same job cannot be signed again today, however often it is tried
save = C.signContract(start, jobId, now);
play('coder', 0);
play('coder', 1);
play('sudoku', DAILY, '2026-12-27');
assert.equal(save.contracts.active[0].progress, 0, 'replays are not contract progress');
play('coder', 2);
play('balance', DAILY);
save = C.completeContract(save, save.contracts.active[0].contractId, now + 60_000).save;
const coinsAfter = save.coins;
assert.equal(coinsAfter, 200 + 70 + 30);
for (let i = 0; i < 10; i++) assert.equal(C.signContract(save, jobId, now + 120_000 + i), null);
// ... also after closing the app, and after 25 other jobs on the same day
S.saveState(save);
save = S.loadSave();
assert.equal(C.signContract(save, jobId, now + HOUR), null);
for (let i = 0; i < 25; i++) {
  save = C.addParentJob(save, { title: `Job ${i}`, emoji: '🧹', standard: '', kind: 'real_chore', targetCount: 1, durationHours: 24, rewardCoins: 0, depositCoins: 0 }, today);
  const job = save.jobBoard.findLast((j) => j.source === 'parent');
  save = C.signContract(save, job.id, now + HOUR);
  save = C.completeContract(save, save.contracts.active[0].contractId, now + HOUR, true).save;
}
S.saveState(save);
save = S.loadSave();
assert.equal(C.signContract(save, jobId, now + 2 * HOUR), null);
assert.equal(save.coins, coinsAfter);
// A family job can be done again tomorrow
const chore = save.jobBoard.findLast((j) => j.source === 'parent').id;
assert.equal(C.signContract(save, chore, now + 2 * HOUR), null);
assert.ok(C.signContract(save, chore, now + 24 * HOUR));

// Late: the deposit comes back, nothing else changes. The same for a contract signed under the old rules
const oldContract = { ...C.signContract(start, jobId, now).contracts.active[0], penaltyCoins: 40, deadlineAt: now + HOUR };
store.set('marble_island_run_save_v1', JSON.stringify({
  heroId: 'marble',
  profiles: { marble: { coins: 100, contracts: { active: [oldContract], history: [], creditScore: 44, completedCount: 2, breachedCount: 3 } } },
}));
const late = C.settleExpiredContracts(S.loadSave(), now + 2 * HOUR);
assert.equal(late.returned.length, 1);
assert.deepEqual([late.save.coins, late.save.contracts], [125, { active: [], history: [], creditScore: 44, completedCount: 2, breachedCount: 3 }]);
assert.ok(!/penalt|breach|lost|fail|trust/i.test(C.returnedJobsNotice(late.returned)));
const putBack = C.abandonContract(S.loadSave(), oldContract.contractId);
assert.deepEqual([putBack.coins, putBack.contracts.creditScore], [125, 44]);
// Finished in time but not collected yet: the reward waits
const waiting = S.loadSave();
waiting.contracts.active[0].progress = 2;
assert.equal(C.settleExpiredContracts(waiting, now + 90 * HOUR).returned.length, 0);
assert.equal(C.completeContract(waiting, oldContract.contractId, now + 90 * HOUR).save.contracts.creditScore, 50);

// No coins: the first job needs no deposit, the second one does
const poor = { ...start, coins: 0 };
const first = C.signContract(poor, jobId, now);
assert.deepEqual([first.coins, first.contracts.active[0].depositCoins], [0, 0]);
assert.equal(C.signContract(first, `island-${today}-stages`, now), null);
assert.equal(C.abandonContract(first, first.contracts.active[0].contractId).coins, 0, 'no deposit paid, none given back');
assert.equal(C.signContract({ ...start, coins: 30 }, jobId, now).coins, 5, 'who can pay the deposit pays it');

// ---------- 4. Chests: three she does not own, the same three until she picks ----------
save = { ...S.loadSave(), chests: ['wood', 'gold', 'silver'], owned: ['wand_star', 'skin_classic'], coins: 10 };
const offer = R.chestOffer(save);
assert.deepEqual([offer.rarity, offer.choices.map((c) => c.rarity), offer.coins], ['gold', ['epic', 'epic', 'epic'], 0]);
assert.deepEqual(R.chestOffer(save), offer, 'looking again changes nothing');
assert.equal(R.takeFromChest(save, offer), null, 'the chest stays until something is picked');
assert.equal(R.takeFromChest(save, offer, 'hat_crown_not_offered'), null);
const picked = R.takeFromChest(save, offer, offer.choices[1].id);
assert.deepEqual([picked.owned.at(-1), picked.chests, picked.coins], [offer.choices[1].id, ['wood', 'silver'], 10]);
assert.equal(R.takeFromChest(picked, offer, offer.choices[0].id), null, 'one chest, one thing');
const chestItems = R.ITEMS.filter((i) => !i.craftOnly && i.price > 0);
for (const rarity of ['gold', 'silver', 'wood']) {
  let s = { ...save, chests: Array(80).fill(rarity) };
  for (let i = 0; i < 80; i++) {
    const o = R.chestOffer(s);
    const left = chestItems.filter((x) => !s.owned.includes(x.id) && (rarity === 'gold' || (rarity === 'wood' ? x.rarity === 'common' : x.rarity !== 'epic')));
    assert.equal(o.choices.length, Math.min(3, left.length));
    assert.equal(new Set(o.choices.map((c) => c.id)).size, o.choices.length);
    assert.ok(o.choices.every((c) => !s.owned.includes(c.id)));
    assert.equal(o.coins > 0, o.choices.length === 0);
    s = R.takeFromChest(s, o, o.choices[0]?.id);
  }
  assert.equal(new Set(s.owned).size, s.owned.length);
}

// ---------- 5. Coupons: no iPad time unless a parent adds it, gift coupons are never for sale ----------
const shop = (s) => R.getActiveCoupons(s).map((c) => c.id);
const oldGift = { id: 'cp_platinum_age_7', emoji: '💎', title: 'Island 7 Platinum Gift & +30m Playtime', detail: 'x', price: 1 };
store.set('marble_island_run_save_v1', JSON.stringify({
  heroId: 'marble', customCoupons: [oldGift, { ...oldGift, id: 'cp_custom_1', title: 'Zoo', price: 90 }], disabledCouponIds: ['cp_toy'],
  profiles: { marble: { coins: 500, coupons: [{ couponId: 'cp_ipad', boughtAt: 1 }, { couponId: oldGift.id, boughtAt: 2 }] } },
}));
save = S.loadSave();
assert.ok(!shop(save).some((id) => ['cp_ipad', 'cp_toy', oldGift.id].includes(id)) && shop(save).includes('cp_custom_1'));
assert.equal(R.buyCoupon(save, oldGift.id), null);
assert.equal(save.coupons.length, 2, 'coupons she holds stay');
assert.ok(save.customCoupons.some((c) => c.id === oldGift.id), 'hidden, not deleted');
assert.equal(R.markCouponUsed(save, 1).coupons[0].usedAt > 0, true);
save = R.toggleCouponEnabled(save, 'cp_ipad');
S.saveState(save);
const code = await S.exportSaveCode();
S.applyImportedSave(await S.parseSaveCode(code));
save = S.loadSave();
assert.ok(shop(save).includes('cp_ipad') && !shop(save).includes('cp_toy'), 'a parent switched it on; kept in the save and the export');
assert.ok(!shop(R.toggleCouponEnabled(save, 'cp_ipad')).includes('cp_ipad'));
assert.ok(shop(R.toggleCouponEnabled(save, 'cp_toy')).includes('cp_toy'));
const claimed = claimIslandPlatinumPack({ ...save, stageStars: { '7-0': 3 } }, 7, 1);
assert.deepEqual(shop(claimed.save), shop(save), 'the gift is not put in the shop');
const gift = claimed.save.customCoupons.find((c) => c.id === claimed.couponId);
assert.ok(gift && !/play ?time|\bmin|iPad/i.test(gift.title + gift.detail));

// ---------- 6. Short stages are filled to ten ----------
for (const age of [4, 6, 7, 8, 9]) {
  const island = JSON.parse(fs.readFileSync(new URL(`../src/data/islands/${age}.json`, import.meta.url)));
  for (const stage of island.stages) {
    const missedId = island.stages[0].questions[3].topicId;
    const save = { learning: { daily: {}, topics: {} }, missedByIsland: { [age]: [missedId] }, stageStars: {} };
    const filled = fillShortStage(save, island, stage);
    assert.equal(fillShortStage(save, island, filled), filled, 'a Boss retry gets the very same stage back');
    if (age === 4 || stage.questions.length >= 10) {
      assert.equal(filled, stage);
      continue;
    }
    assert.equal(filled.questions.length, 10);
    assert.equal(new Set(filled.questions.map((q) => q.topicId)).size, 10);
    assert.deepEqual(filled.questions.slice(0, stage.questions.length), stage.questions);
    assert.equal(filled.questions[stage.questions.length].topicId, missedId, 'missed topics come first');
  }
}

// ---------- 7. Old Workshop saves, export and Merge ----------
const miniGames = { starsByGame: { sudoku: 24 }, levelsDone: { sudoku: [0, 1, 2] }, lastDailyCoins: { sudoku: '2026-12-24' } };
store.set('marble_island_run_save_v1', JSON.stringify({ heroId: 'marble', profiles: { marble: { coins: 77, miniGames } } }));
const other = await S.exportSaveCode();
const kept = S.loadSave();
assert.deepEqual([kept.coins, kept.miniGames], [77, { ...miniGames, daily: {} }]);
store.set('marble_island_run_save_v1', JSON.stringify({ heroId: 'marble', profiles: { marble: { coins: 5, miniGames: { levelsDone: { sudoku: [3], coder: [0] }, daily: { sudoku: { date: '2026-12-26', done: [0, 9] } } } } } }));
S.mergeImportedSave(await S.parseSaveCode(other));
const merged = S.loadSave();
assert.deepEqual([merged.coins, merged.miniGames.levelsDone, merged.miniGames.daily], [5, { sudoku: [0, 1, 2, 3], coder: [0] }, { sudoku: { date: '2026-12-26', done: [0] } }]);

console.log(`minigames check passed (${DAYS} days: ${Object.entries(checked).map(([k, n]) => `${k} ${n}`).join(', ')})`);
