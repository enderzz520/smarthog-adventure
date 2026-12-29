// Daily puzzles, Workshop coins, contracts, chests, coupons and short stages.
// Run: npm run check:minigames
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';

registerHooks({ resolve: (spec, ctx, next) => next(/^\.\.?\/[\w/]+$/.test(spec) ? `${spec}.ts` : spec, ctx) });
const store = new Map();
globalThis.window = { localStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) } };
const D = await import('../src/minigames/daily.ts');
const K = await import('../src/minigames/coderLevels.ts');
const T = await import('../src/minigames/tangramShapes.ts');
const { PICTURES } = await import('../src/minigames/pictures.ts');
const P = await import('../src/coop/daily.ts');
const { DAILY, HINTED_COINS, HINTED_STARS, recordWin, solveDaily, startGrade } = await import('../src/minigames/award.ts');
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
function everyDay(name, make, check, grades = D.GRADES) {
  const lastSeen = new Map();
  dates.forEach((date, day) => {
    const keys = grades.map((grade) => {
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
  checked[name] = DAYS * grades.length;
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

// Coder: the saved program wins and fits; a level that teaches ❓ cannot be done without it
const checkCoder = (lv, name) => {
  assert.equal(K.runProgram(lv, lv.solution).outcome, 'win', name);
  assert.ok(K.cost(lv.solution) <= lv.maxBlocks, name);
  assert.ok(lv.solution.every((b) => (b.times === 1 || K.repeatsFor(lv).includes(b.times)) && (!b.alt || lv.ifs)), name);
  assert.ok(lv.grid.every((row) => row.length === lv.grid.length), name);
  if (!lv.ifs) return;
  const plain = K.solveCoder(lv.grid, K.repeatsFor(lv), false);
  assert.ok(!plain || K.cost(plain) > lv.maxBlocks, `${name} needs a ❓ block`);
};
assert.equal(K.CODER_LEVELS.length, 25);
K.CODER_LEVELS.forEach((lv, i) => checkCoder(lv, `coder level ${i + 1}`));
assert.equal(K.CODER_LEVELS.filter((lv) => lv.ifs).length, 12);
everyDay('coder', D.dailyCoder, (lv, grade) => {
  checkCoder(lv, `coder grade ${grade}`);
  assert.deepEqual([lv.loops, Boolean(lv.ifs)], [grade > 0, grade > 2]);
  return lv.grid.join('/');
});

// Tangram: the seven real pieces, none turned over, none on top of another, one connected shape, one way to build it
everyDay('tangram', D.dailyTangram, ({ pieces, placed }, grade) => {
  assert.deepEqual(pieces.map((p) => p.type), T.SET);
  assert.ok(pieces.every((p) => T.rotationFor(p.type, p.pts) >= 0));
  const quarters = pieces.flatMap((p) => T.quartersOf(p.pts));
  assert.equal(quarters.length, 32);
  assert.equal(new Set(quarters).size, 32);
  assert.equal(T.countTangram(new Set(quarters)), 1);
  assert.equal(placed, [3, 2, 1, 0, 0][grade]);
  const all = pieces.flatMap((p) => p.pts);
  const span = (k) => Math.max(...all.map((p) => p[k])) - Math.min(...all.map((p) => p[k]));
  assert.ok(span(0) <= 8 && span(1) <= 8, 'fits left of the tray');
  const [minX, minY] = [0, 1].map((k) => Math.min(...all.map((p) => p[k])));
  return quarters.map((q) => q - (minY * 9 + minX) * 4).sort((a, b) => a - b).join();
});

for (const src of PICTURES.flatMap((p) => [p.src, p.scene ?? p.src])) assert.ok(fs.existsSync(new URL(`../public/${src}`, import.meta.url)), src);
everyDay('jigsaw', D.dailyJigsaw, (p, grade) => {
  assert.ok(p.cols * p.rows >= [6, 8, 12, 15, 20][grade] && p.cols * p.rows <= [6, 9, 12, 16, 20][grade]);
  return `${p.src} ${p.cols}x${p.rows}`;
});

everyDay('rhythm', D.dailyTune, (tune, grade) => {
  assert.equal(tune.length, 3 + grade);
  assert.ok(tune.every((n, i) => n >= 0 && n < 5 && !(i > 1 && n === tune[i - 1] && n === tune[i - 2])));
  return tune.join();
});

const pool = [6, 7, 8].flatMap((age) =>
  JSON.parse(fs.readFileSync(new URL(`../src/data/islands/${age}.json`, import.meta.url))).stages.flatMap((s) => s.questions)
);
everyDay('bridgeDash', (date, slot) => P.dailyBridge(pool, date, slot), (gates) => {
  assert.equal(new Set(gates.map((q) => q.topicId)).size, P.GATE_COUNT);
  return gates.map((q) => q.topicId).sort().join();
}, [0, 1, 2]);
// Maths on the bridge: the same topics with other numbers on a replay, and when the list comes round again
for (const slot of [0, 1, 2]) {
  let changed = 0;
  for (let d = 0; d < 40; d++) {
    const date = new Date(Date.UTC(2026, 11, 26 + d)).toISOString().slice(0, 10);
    const [first, again] = [P.dailyBridge(pool, date, slot), P.dailyBridge(pool, date, slot, 1)];
    assert.deepEqual(again.map((q) => q.topicId), first.map((q) => q.topicId));
    first.forEach((q, i) => {
      if (!q.base) return assert.equal(again[i], q);
      assert.notEqual(again[i].variant, q.variant);
      changed++;
    });
  }
  assert.ok(changed > 0, 'the bridge has maths with other numbers');
}
everyDay('picnicExpress', (date, slot) => P.dailyPicnic(pool, date, slot), (rounds, slot) => {
  const cards = slot ? 4 : 3;
  for (const r of rounds) {
    if (r.mode === 'yummy') {
      assert.equal(new Set([...r.mia, ...r.zoe]).size, cards * 2);
      assert.ok(r.order.every((f) => r.mia.includes(f) || r.zoe.includes(f)));
      assert.equal(r.order.filter((f) => r.mia.includes(f)).length, r.order.length / 2, 'both sisters pack the same number');
      continue;
    }
    assert.equal(new Set(r.pairs.map((p) => p.answer.toLowerCase())).size, cards, 'every clue has one answer');
    assert.equal(new Set(r.pairs.map((p) => p.clue)).size, cards);
    assert.deepEqual([...r.zoe].sort(), r.pairs.map((p) => p.answer).sort());
    if (r.mode === 'math') for (const p of r.pairs) assert.equal(eval(p.clue.replace('×', '*').replace('−', '-')), Number(p.answer));
    else assert.ok(r.pairs.every((p) => p.note), 'enough facts');
  }
  return JSON.stringify(rounds);
}, [0, 1, 2]);
assert.equal(new Set([0, 1, 2].map((slot) => P.picnicMode('2026-12-25', slot))).size, 3, 'all three picnics are there every day');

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
assert.deepEqual(save.miniGames.daily.sudoku, { date: '2026-12-27', done: [0], past: { '2026-12-26': [0, 1, 2] } });
assert.deepEqual(save.miniGames.levelsDone, { coder: [0, 1] });

// ---------- 2b. Hints that gave away more than half: 2 stars and 5 coins ----------
{
  const { hintLog, puzzleKey } = await import('../src/minigames/hints.ts');
  const TODAY = '2026-12-26';
  assert.deepEqual([HINTED_STARS, HINTED_COINS], [2, 5]);
  /** One stay on the Workshop page; each open() is one time the game is opened there */
  const page = () => {
    let mg = { ...S.loadSave().miniGames, starsByGame: {}, levelsDone: {}, daily: {} };
    const store = new Map();
    const open = (game = 'sudoku', date = TODAY, grade = 0) => {
      const paid = (level) => (level < DAILY ? mg.levelsDone[game]?.includes(level) : level !== DAILY || mg.daily[game]?.done.includes(0));
      const log = hintLog(store, puzzleKey(game, date, grade), (level) => !paid(level));
      const win = (level, total) => {
        const hinted = log.most(level, total);
        const out = recordWin(mg, { gameId: game, levelIndex: level, date, starsEarned: hinted ? HINTED_STARS : 3, hinted });
        const stars = out.miniGames.starsByGame[game] - (mg.starsByGame[game] ?? 0);
        mg = out.miniGames;
        return [stars, out.coins];
      };
      return { ...log, win };
    };
    return { open, leave: () => store.clear() };
  };
  const hint = (game, level, places, total) => places.map((p) => game.give(level, p, total));

  for (const level of [0, DAILY]) {
    let g = page().open();
    hint(g, level, [1, 2, 3], 6);
    assert.deepEqual(g.win(level, 6), [3, 15], 'exactly half is fine');
    g = page().open();
    hint(g, level, [1, 2, 3, 4], 6);
    assert.deepEqual([g.win(level, 6), g.win(level, 6)], [[2, 5], [2, 0]], 'past half, then a replay');
    g = page().open();
    hint(g, level, [1, 1, 1, 1, 1], 6);
    assert.deepEqual(g.win(level, 6), [3, 15], 'the same place counts once');
  }
  let g = page().open();
  hint(g, 0, [1, 2, 3], 5);
  assert.deepEqual([g.win(0, 5), g.win(1, 5)], [[2, 5], [3, 15]], 'an odd number of places; another level is not touched');
  hint(g, DAILY + 1, [1, 2, 3], 5);
  assert.deepEqual(g.win(DAILY + 1, 5), [2, 0], 'an extra never pays');

  // Starting over, another visit to the game, a new grade: still hinted. Another day or a new stay on the page is not.
  const stay = page();
  hint(stay.open(), 0, [1, 2, 3], 5);
  hint(stay.open(), DAILY, [1, 2, 3], 5);
  assert.ok(stay.open('sudoku', TODAY, 1).most(0, 5) && stay.open().most(DAILY, 5));
  assert.ok(!stay.open('sudoku', '2026-12-27').most(DAILY, 5) && !stay.open('starstruck').most(0, 5));
  stay.leave();
  assert.ok(!stay.open().most(0, 5));

  // Told once, at the hint before the one that goes past half
  g = page().open();
  assert.deepEqual(hint(g, 0, [1, 2, 3, 3, 4, 5], 6), ['', '', ' With more hints, this puzzle gives 2 stars and 5 coins.', '', '', '']);
  g.win(1, 6);
  assert.equal(hint(g, 1, [1, 2, 3], 6)[2], ' With more hints, this puzzle gives 2 stars.', 'no coins left to talk about');
  for (let total = 2; total < 25; total++) {
    g = page().open();
    let told = false;
    for (let place = 0; place < total; place++) {
      const said = g.give(0, place, total);
      told ||= said !== '';
      assert.ok(told || !g.most(0, total), `${place + 1} of ${total}: told before it is past half`);
    }
  }
  assert.ok(page().open().warn(0, 1), 'one single place: told before the first hint');

  // Every game whose hint shows an answer asks this one rule; the others keep their own
  const uses = (file) => /ctx\.hints\.give/.test(readFileSync(new URL(`../src/minigames/${file}.ts`, import.meta.url), 'utf8'));
  assert.deepEqual(['sudoku', 'starstruck', 'coder', 'jigsaw', 'tangram', 'wordwheel', 'balance', 'rhythm'].map(uses), [true, true, true, true, true, true, false, false]);
}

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

// ---------- 5. Coupons: no screen time unless a parent adds it, gift coupons are never for sale ----------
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

// The two screen-time coupons: off in a new save and in an old one, on once a parent says so, and still on after a restart
const screenTime = ['cp_show', 'cp_ipad'];
const oldSave = { heroId: 'marble', profiles: { marble: { coins: 500, coupons: screenTime.map((couponId, i) => ({ couponId, boughtAt: i + 1 })) } } };
for (const raw of [null, JSON.stringify(oldSave)]) {
  store.clear();
  if (raw) store.set('marble_island_run_save_v1', raw);
  save = S.loadSave();
  for (const id of screenTime) {
    assert.ok(!shop(save).includes(id), `${id} is off at first`);
    assert.equal(R.buyCoupon({ ...save, coins: 500 }, id), null);
    S.saveState(R.toggleCouponEnabled(save, id));
    save = S.loadSave();
    assert.ok(shop(save).includes(id), `${id} stays on after a restart`);
  }
}
store.set('marble_island_run_save_v1', JSON.stringify(oldSave));
for (const at of [1, 2]) assert.ok(R.markCouponUsed(S.loadSave(), at).coupons.find((c) => c.boughtAt === at).usedAt > 0, 'a coupon she holds still works');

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


// ---------- 8. Co-op: each main game pays once a day, extras and replays pay nothing; old saves keep everything ----------
const coop = { sisterStars: 7, twinDashClears: 2, picnicClears: 1, teamChestCount: 1, lastDailyCoopDate: '2026-12-24', lastTeamChestDate: '', cheers: [] };
store.set('marble_island_run_save_v1', JSON.stringify({ heroId: 'marble', coop }));
save = S.loadSave();
assert.deepEqual(save.coop, { ...coop, daily: {}, teamChestDays: [] });
const pays = (mode, date, slot) => {
  const { log, coins } = solveDaily(save.coop.daily[mode], date, slot);
  save = { ...save, coop: { ...save.coop, daily: { ...save.coop.daily, [mode]: log } } };
  return coins;
};
assert.deepEqual([[0, 0, 1, 2].map((slot) => pays('bridgeDash', '2026-12-26', slot)), pays('picnicExpress', '2026-12-26', 0), pays('bridgeDash', '2026-12-27', 0)], [[15, 0, 0, 0], 15, 15]);
S.saveState(save);
const coopCode = await S.exportSaveCode();
S.applyImportedSave(await S.parseSaveCode(coopCode));
assert.deepEqual(S.loadSave().coop.daily, { bridgeDash: { date: '2026-12-27', done: [0], past: { '2026-12-26': [0, 1, 2] } }, picnicExpress: { date: '2026-12-26', done: [0] } });

console.log(`minigames check passed (${DAYS} days: ${Object.entries(checked).map(([k, n]) => `${k} ${n}`).join(', ')})`);
