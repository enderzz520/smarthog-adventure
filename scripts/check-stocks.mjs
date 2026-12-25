// Island Exchange check: coins are exact, old saves convert, prices agree with each other, the clock cannot be gamed.
// Run: npm run check:stocks
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

registerHooks({ resolve: (spec, ctx, next) => next(/^\.\.?\/[\w/.]*[\w]$/.test(spec) && !/\.(ts|json|mjs)$/.test(spec) ? `${spec}.ts` : spec, ctx) });
const KEY = 'marble_island_run_save_v1';
const store = new Map();
globalThis.window = { localStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) } };
const S = await import('../src/storage.ts');
const E = await import('../src/economy/market/engine.ts');
const B = await import('../src/economy/market/broker.ts');
const { COMPANIES } = await import('../src/economy/market/companies.ts');
const { ensureDailyMarketOpen, getFxQuote, cashOutToRealMoney, addPlan, startSaving, endSaving, togglePlan } = await import('../src/economy/stocks.ts');
const { DAY_TICKS, INDEX_K, RANGES } = E;
const raw = () => JSON.parse(store.get(KEY));
const HOUR = 3_600_000;
const T0 = Date.UTC(2026, 11, 25, 3, 17);
const now = E.tickAt(T0);
const series = [...COMPANIES.keys(), INDEX_K];

// 1. Prices: every view of the same moment agrees, for each company and the index
for (const k of series) {
  const q = E.quoteAt(k, now);
  assert.equal(q.price, E.priceAt(k, now));
  assert.equal(q.change, q.price - q.prev);
  assert.equal(q.prev, E.priceAt(k, E.dayOf(now) * DAY_TICKS - 1));
  assert.ok(q.low <= Math.min(q.open, q.price) && q.high >= Math.max(q.open, q.price));
  for (const candles of [false, true]) {
    const day = E.barsFor(k, now, '1D', candles);
    assert.equal(day[0].o, q.open);
    assert.equal(Math.max(...day.map((b) => b.h)), q.high);
    assert.equal(Math.min(...day.map((b) => b.l)), q.low);
    assert.equal(day.reduce((n, b) => n + b.v, 0), q.volume);
    for (const range of RANGES) {
      const bars = E.barsFor(k, now, range, candles);
      assert.equal(bars.at(-1).c, q.price, `${range} ends at the price`);
      assert.ok(bars.every((b, i) => b.l <= Math.min(b.o, b.c) && b.h >= Math.max(b.o, b.c) && (i === 0 || b.from === bars[i - 1].to)));
      assert.equal(E.basePrice(k, now, range), bars[0].from > 0 ? E.priceAt(k, bars[0].from - 1) : bars[0].o);
    }
  }
  // Candles and line show the same ups and downs, and finished candles never change later
  for (const range of RANGES) {
    const [line, candles] = [false, true].map((c) => E.barsFor(k, now, range, c));
    assert.equal(Math.max(...line.map((b) => b.h)), Math.max(...candles.map((b) => b.h)));
    assert.equal(Math.min(...line.map((b) => b.l)), Math.min(...candles.map((b) => b.l)));
    const later = E.barsFor(k, now + 50, range, true);
    for (const b of candles.slice(1, -1)) assert.deepEqual(later.find((x) => x.from === b.from), b);
  }
}
// Reopening: a fresh copy of the engine, asked in another order, gives the same numbers
const E2 = await import('../src/economy/market/engine.ts?again');
E2.quoteAt(3, now + 9000);
for (const k of series) assert.deepEqual(E2.quoteAt(k, now), E.quoteAt(k, now));

// 2. News explains the move it is printed next to; calm companies move less than jumpy ones
const year = now + 365 * DAY_TICKS;
const news = E.newsBetween(0, year);
const clues = news.filter((n) => n.kind === 'clue');
const results = news.filter((n) => n.kind === 'result');
assert.ok(clues.length > 300);
// Every heads-up is out first and is answered the next day; most are right; a surprise says so
for (const c of clues.filter((n) => n.tick < year - 2 * DAY_TICKS)) {
  const r = results.find((n) => n.k === c.k && E.dayOf(n.tick) === E.dayOf(c.tick) + 1);
  assert.deepEqual([r.clue, r.surprise], [c.headline, r.up !== c.up]);
}
const right = results.filter((n) => !n.surprise).length / results.length;
assert.ok(right > 0.75 && right < 0.87, `heads-ups right: ${right}`);
for (const n of results) {
  assert.equal(n.up, n.after > n.before, n.headline);
  assert.equal(n.after, E.priceAt(n.k, n.tick) + (E.dividendsBetween(n.tick, n.tick).find((d) => d.k === n.k)?.amount ?? 0));
  assert.equal(n.before, E.priceAt(n.k, n.tick - 1));
}
for (const k of COMPANIES.keys()) {
  for (const up of [true, false]) {
    const told = clues.filter((n) => n.k === k && n.up === up).map((n) => n.headline);
    assert.ok(told.every((h, i) => h !== told[i - 1]), 'the same story is never told twice in a row');
  }
}
const dailyMoves = (k) => Array.from({ length: E.dayOf(year) - 1 }, (_, d) => E.priceAt(k, (d + 2) * DAY_TICKS - 1) / E.priceAt(k, (d + 1) * DAY_TICKS - 1) - 1);
const swing = (temper) => {
  const all = COMPANIES.flatMap((c, k) => (c.temper === temper ? dailyMoves(k) : []));
  return Math.sqrt(all.reduce((n, x) => n + x * x, 0) / all.length);
};
assert.ok(swing('calm') * 1.4 < swing('medium') && swing('medium') * 1.4 < swing('jumpy'));
assert.ok(COMPANIES.every((c, k) => c.good.length === 4 && c.bad.length === 4 && Math.min(...E.barsFor(k, year, 'All', false).map((b) => b.l)) > 50));

// 3. No free coins from jumping the clock: "wait 60 days", "jump until it is up 5%" and "buy on every good heads-up" earn nothing on average
const DAYS = 3650;
const closes = COMPANIES.map((_, k) => E.barsFor(k, DAYS * DAY_TICKS - 1, 'All', false).length && Array.from({ length: DAYS }, (_, d) => E.priceAt(k, (d + 1) * DAY_TICKS - 1)));
const paid = COMPANIES.map(() => new Float64Array(DAYS));
for (const d of E.dividendsBetween(0, DAYS * DAY_TICKS - 1)) paid[d.k][E.dayOf(d.tick)] += d.amount;
const gains = { wait: [], target: [], clue: [] };
const longNews = E.newsBetween(0, DAYS * DAY_TICKS - 1);
const answers = new Map(longNews.filter((n) => n.kind === 'result').map((n) => [`${n.k}:${E.dayOf(n.tick)}`, n]));
for (const c of longNews) {
  const r = c.kind === 'clue' && c.up && answers.get(`${c.k}:${E.dayOf(c.tick) + 1}`);
  if (r) gains.clue.push(r.after / E.priceAt(c.k, c.tick) - 1);
}
const biggest = Math.max(...closes.flatMap((px) => px.slice(1).map((p, i) => Math.abs(p / px[i] - 1))));
assert.ok(biggest < 0.17 && closes.flatMap((px) => px.slice(1).filter((p, i) => Math.abs(p / px[i] - 1) > 0.15)).length <= 5, `biggest day ${biggest}`);
closes.forEach((px, k) => {
  for (let d = 0; d + 60 < DAYS; d += 60) {
    let got = 0;
    let sold = 0;
    for (let i = 1; i <= 60; i++) {
      got += paid[k][d + i];
      if (!sold && px[d + i] + got >= px[d] * 1.05) sold = px[d + i] + got;
    }
    gains.wait.push((px[d + 60] + got) / px[d] - 1);
    gains.target.push((sold || px[d + 60] + got) / px[d] - 1);
  }
});
const fairness = Object.entries(gains).map(([name, g]) => {
  const mean = g.reduce((a, b) => a + b, 0) / g.length;
  const err = Math.sqrt(g.reduce((a, b) => a + (b - mean) ** 2, 0) / g.length / g.length);
  assert.ok(Math.abs(mean) < 3.5 * err + 0.002, `${name}: mean ${mean}, error ${err}`);
  return `${name} ${(mean * 100).toFixed(2)}%±${(err * 100).toFixed(2)}`;
});

// 4. An old save opens: every coin and every share's worth is still there, to the cent, for both girls
const oldQuotes = { AAPL: 61, DIS: 30, NTDOY: 42, LEGO: 35, TSLA: 77, GOOG: 45, MARS: 0, PIRATE: 9 };
const oldMarket = {
  quotes: Object.fromEntries(Object.entries(oldQuotes).map(([id, price]) => [id, { price, prevPrice: 40, history: [40, price], ...(price ? {} : { busted: true }) }])),
  news: [{ id: 'x', stockId: 'AAPL', headline: 'old', deltaPct: 3, date: '2026-12-24' }], tickCount: 9, lastTickDate: '2026-12-24', dailyTicksUsed: 3,
  fx: { currency: 'AUD', baseCoinsPerUnit: 120, todayRate: 118, spreadPct: 10, lastFxDate: '2026-12-24' },
  parentOffers: [{ id: 'o1', title: 'Tidy fund', detail: '', emoji: '🎁', minCoins: 5, maxCoins: 20, winChancePct: 50, winReturnPct: 150, loseReturnPct: 50, createdAt: 1, expiresAt: 9e12, active: true }],
  cashOuts: [{ id: 'c1', heroId: 'marble', coinsSpent: 130, realAmount: 1, currency: 'AUD', rateUsed: 130, at: 5 }],
};
const oldPortfolio = (holdings, realizedPnl) => ({ holdings, realizedPnl, offerHistory: [{ offerId: 'o0', title: 'A', invested: 5, settledAt: 1, returned: 7, won: true }], claimedOfferIds: ['o0'] });
const oldStored = {
  heroId: 'marble', parentPin: '1234', market: oldMarket,
  profiles: {
    marble: { coins: 321, xp: 5, owned: ['hat_crown'], portfolio: oldPortfolio({ AAPL: { shares: 7, avgCost: 48.33 }, PIRATE: { shares: 1, avgCost: 18 }, LEGO: { shares: 3, avgCost: 32 } }, -14) },
    smarthog: { coins: 12, portfolio: oldPortfolio({ TSLA: { shares: 2, avgCost: 54 }, MARS: { shares: 4, avgCost: 25 } }, 6) },
  },
};
const realNow = Date.now;
Date.now = () => T0;
const PX = (id) => (oldQuotes[id] || S.OLD_SHARES[id].price) * 100;
store.set(KEY, JSON.stringify(oldStored));
for (const hero of ['marble', 'smarthog']) {
  const before = oldStored.profiles[hero];
  S.switchHero(S.loadSave(), hero);
  assert.deepEqual(S.loadSave().portfolio.holdings, before.portfolio.holdings, 'opening alone changes nothing');
  const next = ensureDailyMarketOpen(S.loadSave());
  S.saveState(next);
  const after = S.loadSave();
  assert.deepEqual(after.portfolio, next.portfolio, 'saving keeps every field');
  const entries = Object.entries(before.portfolio.holdings);
  const oldWorth = entries.reduce((n, [id, h]) => n + h.shares * PX(id), 0);
  const oldCost = entries.reduce((n, [, h]) => n + Math.round(h.shares * h.avgCost * 100), 0);
  const s = B.summary(after);
  assert.equal(s.cash + s.value, before.coins * 100 + oldWorth, `${hero}: nothing lost, nothing added`);
  assert.equal(s.unrealized + s.realized, oldWorth - oldCost + before.portfolio.realizedPnl * 100, 'same total profit');
  assert.ok(entries.every(([id]) => after.portfolio.trades.some((t) => t.kind === 'convert' && t.sym === S.OLD_SHARES[id].sym)));
  assert.deepEqual([after.portfolio.holdings, after.portfolio.offerHistory, after.portfolio.claimedOfferIds], [{}, before.portfolio.offerHistory, ['o0']]);
  assert.equal(ensureDailyMarketOpen(after), after, 'converting happens once');
}
const bank = S.loadSave().market;
assert.deepEqual([bank.plans, bank.retiredOffers, bank.parentOffers, bank.cashOuts, bank.fx.baseCoinsPerUnit, bank.fx.spreadPct], [[], ['Tidy fund'], undefined, oldMarket.cashOuts, 120, 10]);
assert.deepEqual(S.loadHeroProfile('marble').owned.includes('hat_crown'), true);
assert.equal(ensureDailyMarketOpen(S.switchHero(S.loadSave(), 'rosebud')).portfolio.trades.length, 0);
// An old iPad's save code, imported here, converts the same way
store.set(KEY, JSON.stringify(oldStored));
const oldCode = await S.exportSaveCode();
store.set(KEY, '{}');
const fromCode = B.summary(ensureDailyMarketOpen(S.applyImportedSave(await S.parseSaveCode(oldCode))));
assert.equal(fromCode.cash + fromCode.value, 32100 + 7 * 6100 + 900 + 3 * 3500);
// The bank still works in whole coins and leaves the change alone
const banker = { ...S.loadSave(), coins: 500, portfolio: { ...S.loadSave().portfolio, cents: 37 } };
const cashed = cashOutToRealMoney(banker, getFxQuote(banker.market.fx).cashOutRate);
assert.equal(B.cashCents(cashed.save), 50_037 - 100 * cashed.record.coinsSpent);

// 5. Orders: 4,000 random actions against a separate ledger. Trading never changes what a girl is worth.
store.set(KEY, JSON.stringify({ heroId: 'marble', profiles: { marble: { coins: 5000 } } }));
let save = B.syncMarket(S.loadSave(), T0);
let seed = 7;
const rnd = (n) => (seed = (Math.imul(seed, 1103515245) + 12345) >>> 0, Math.floor((seed / 4294967296) * n));
const worth = (s) => { const x = B.summary(s); return x.cash + x.held + x.value; };
const wait = (s, ms) => B.syncMarket(s, s.market.clock + ms);
const seen = { market: 0, limit: 0, filled: 0, cancel: 0, refused: 0, dividend: 0 };
for (let i = 0; i < 4000; i++) {
  const before = structuredClone(save);
  const act = rnd(10);
  const { sym } = COMPANIES[rnd(12)];
  if (act < 7) {
    const px = B.priceOf(save, sym);
    const t = { side: rnd(2) ? 'buy' : 'sell', sym, qty: 1 + rnd(12), ...(act > 3 ? { limit: Math.max(1, Math.round(px * (0.97 + rnd(60) / 1000))) } : {}) };
    const problem = B.checkTicket(save, t);
    const done = B.placeOrder(save, t);
    assert.equal(done === null, problem !== null);
    if (!done) seen.refused++;
    else {
      assert.equal(worth(done.save), worth(save), 'an order moves money, it does not make any');
      if (done.trade) assert.equal(done.trade.px, px);
      seen[done.trade ? 'market' : 'limit']++;
      save = done.save;
    }
    if (problem?.why === 'coins') assert.equal(problem.short, t.qty * (B.fillsNow(t, px) ? px : t.limit) - B.cashCents(save));
  } else if (act === 7 && save.portfolio.orders.length) {
    save = B.cancelOrder(save, save.portfolio.orders[rnd(save.portfolio.orders.length)].id);
    assert.equal(worth(save), worth(before));
    seen.cancel++;
  } else {
    save = wait(save, rnd(30) * HOUR);
    const fresh = save.portfolio.trades.filter((t) => t.at > before.market.clock);
    let cash = B.cashCents(before);
    for (const t of fresh) {
      if (t.kind === 'buy') cash += before.portfolio.orders.find((o) => o.sym === t.sym && o.side === 'buy' && o.qty === t.qty && o.limit >= t.px && !save.portfolio.orders.some((x) => x.id === o.id)).limit * t.qty - t.amt;
      else cash += t.amt;
      if (t.kind === 'dividend') { assert.equal(t.amt, t.qty * t.px); seen.dividend++; } else seen.filled++;
    }
    assert.equal(B.cashCents(save), cash, 'waiting changes cash only by what the trade list says');
  }
  assert.ok(Number.isInteger(save.coins) && save.coins >= 0 && save.portfolio.cents >= 0 && save.portfolio.cents <= 99);
  for (const c of COMPANIES) assert.ok(B.freeShares(save, c.sym) >= 0);
  assert.ok(Object.values(save.portfolio.positions).every((p) => Number.isInteger(p.cost) && p.cost >= 0 && p.shares > 0));
  if (i % 200 === 0) { S.saveState(save); assert.deepEqual(S.loadSave().portfolio, save.portfolio); }
}
assert.ok(Object.values(seen).every((n) => n > 20), JSON.stringify(seen));
assert.equal(save.portfolio.trades.length, 1000, 'the trade list keeps the newest 1,000');
const history = B.worthHistory(save, '1M');
assert.deepEqual([history.at(-1).value, history.at(-1).cost], [B.summary(save).value, B.summary(save).cost]);

// 5b. A small case by hand, including the asset chart
store.set(KEY, JSON.stringify({ heroId: 'marble', profiles: { marble: { coins: 100 } } }));
save = B.syncMarket(S.loadSave(), T0);
const px = B.priceOf(save, 'CRMB');
const two = B.placeOrder(save, { side: 'buy', sym: 'CRMB', qty: 2 }).save;
assert.deepEqual([B.cashCents(two), two.portfolio.positions.CRMB], [10_000 - 2 * px, { shares: 2, cost: 2 * px }]);
assert.deepEqual(B.checkTicket(two, { side: 'buy', sym: 'CRMB', qty: 50 }), { why: 'coins', short: 50 * px - B.cashCents(two) });
assert.deepEqual(B.checkTicket(two, { side: 'sell', sym: 'CRMB', qty: 3 }), { why: 'shares', have: 2 });
for (const qty of [0, -1, 1.5, NaN, 10_000]) assert.equal(B.checkTicket(two, { side: 'buy', sym: 'CRMB', qty }).why, 'qty');
const waiting = B.placeOrder(two, { side: 'sell', sym: 'CRMB', qty: 2, limit: px * 3 }).save;
assert.deepEqual(B.checkTicket(waiting, { side: 'sell', sym: 'CRMB', qty: 1 }), { why: 'shares', have: 0 }, 'promised shares cannot be sold twice');
const later = wait(two, 40 * 24 * HOUR);
const points = B.worthHistory(later, 'All');
assert.equal(points[0].cost, 2 * px);
assert.equal(points.at(-1).value, 2 * B.priceOf(later, 'CRMB'));
assert.ok(later.portfolio.trades.some((t) => t.kind === 'dividend'));

// 6. The clock: look ahead, go back, and the market stays where it was seen
const ahead = B.syncMarket(two, T0 + 9 * 24 * HOUR);
const back = B.syncMarket(ahead, T0);
assert.equal(back, ahead);
assert.equal(B.priceOf(back, 'VLTP'), B.priceOf(ahead, 'VLTP'));
assert.ok(B.marketWaits(back, T0) && !B.marketWaits(two, T0));
S.saveState(two);
const early = await S.exportSaveCode();
S.saveState(ahead);
assert.equal(S.applyImportedSave(await S.parseSaveCode(early)).market.clock, ahead.market.clock, 'an old save code does not turn the market back');
const restarted = B.restartClock(ahead, T0);
assert.equal(B.priceOf(restarted, 'VLTP'), B.priceOf(two, 'VLTP'));
assert.equal(restarted.portfolio.settledTo, now);
// Refreshing in the same moment changes nothing; a silly date neither hangs nor crashes
assert.equal(B.syncMarket(two, T0), two);
const t = performance.now();
for (const ms of [0, Date.UTC(1999, 0, 1), Date.UTC(2099, 0, 1)]) B.summary(B.syncMarket(S.loadSave(), ms));
const slowest = performance.now() - t;

// 7. New fields survive export and import, Merge leaves money alone, old Merge rules still hold
S.saveState(B.toggleWatch(B.placeOrder(waiting, { side: 'buy', sym: 'MNGO', qty: 1, limit: 100 }).save, 'PFER'));
const mine = raw().profiles.marble;
const code = await S.exportSaveCode();
store.set(KEY, JSON.stringify({ profiles: { marble: { coins: 4, portfolio: { positions: { QUIL: { shares: 1, cost: 5 } } } } } }));
S.mergeImportedSave(await S.parseSaveCode(code));
assert.deepEqual([raw().profiles.marble.coins, raw().profiles.marble.portfolio.positions], [4, { QUIL: { shares: 1, cost: 5 } }]);
S.applyImportedSave(await S.parseSaveCode(code));
assert.deepEqual([raw().profiles.marble.coins, raw().profiles.marble.portfolio], [mine.coins, mine.portfolio]);
Date.now = realNow;

// 8. Family savings: a fixed extra, paid once; taking coins back early costs nothing and does not pay the extra
Date.now = () => T0;
const start = B.syncMarket({ ...structuredClone(S.loadSave()), coins: 100, market: { ...S.loadSave().market, clock: 0, plans: [], retiredOffers: ['Tidy fund'] } }, T0);
start.portfolio = { ...start.portfolio, positions: {}, orders: [], trades: [], deposits: [], claimedOfferIds: [], cents: 40, settledTo: now };
for (const bad of [{ coins: 0 }, { days: 0 }, { bonus: 0 }, { bonus: 1.5 }, { title: ' ' }]) assert.equal(addPlan(start, { title: 'A', coins: 30, days: 5, bonus: 4, ...bad }), null);
const planned = addPlan(start, { title: 'Bike', coins: 30, days: 5, bonus: 4 });
const planId = planned.market.plans[0].id;
assert.deepEqual(planned.market.retiredOffers, [], 'the note to parents goes once a new plan is set');
let saver = startSaving(planned, planId);
assert.deepEqual([saver.coins, startSaving(saver, planId)], [70, null], 'one saving per plan at a time');
S.saveState(saver);
assert.deepEqual([S.loadSave().portfolio.deposits, S.loadSave().market.plans], [saver.portfolio.deposits, saver.market.plans]);
S.applyImportedSave(await S.parseSaveCode(await S.exportSaveCode()));
assert.deepEqual(S.loadSave().portfolio.deposits, saver.portfolio.deposits);
const nearly = B.syncMarket(saver, T0 + 5 * 24 * HOUR - 4 * 60_000);
const earlyOut = endSaving(nearly, planId);
assert.deepEqual([earlyOut.paid, B.cashCents(earlyOut.save), endSaving(earlyOut.save, planId)], [30, 10_040, null]);
assert.ok(startSaving(earlyOut.save, planId), 'after taking coins back she may start again');
const ready = B.syncMarket(togglePlan(saver, planId), T0 + 5 * 24 * HOUR);
const finished = endSaving(ready, planId);
assert.deepEqual([finished.paid, B.cashCents(finished.save)], [34, 10_440], 'turning a plan off keeps savings already in it');
assert.deepEqual([endSaving(finished.save, planId), startSaving(togglePlan(finished.save, planId), planId)], [null, null], 'the extra is paid once');
assert.equal(startSaving({ ...planned, coins: 29 }, planId), null);
// A parent resets a wrong clock: the saving still takes its five days
const wrong = startSaving(B.syncMarket(planned, T0 + 900 * 24 * HOUR), planId);
assert.equal(B.restartClock(wrong, T0).portfolio.deposits[0].due, E.tickMs(now) + 5 * 24 * HOUR);

// 9. The bank follows the market clock: going back never finds a better rate than the days already seen or the real one
const rateAt = (s, ms) => { const next = ensureDailyMarketOpen(s, ms); return [next, next.market.fx.todayRate]; };
const DAY = 24 * HOUR;
const honest = Array.from({ length: 40 }, (_, d) => rateAt(start, T0 + d * DAY)[1]);
assert.ok(Math.max(...honest) > Math.min(...honest));
for (let ahead = 1; ahead < 40; ahead++) {
  const [seen, there] = rateAt(start, T0 + ahead * DAY);
  for (let real = 0; real < ahead; real++) assert.equal(rateAt(seen, T0 + real * DAY)[1], Math.max(there, honest[real]));
}
// The numbers are the ones the bank always used for that date
const wave = (key) => { const i = Date.parse(key) / 86_400_000; return Math.round(100 * (1 + Math.sin((i * Math.PI * 2) / 18) * 0.1 + Math.sin((i * Math.PI * 2) / 7) * 0.05)); };
assert.equal(honest[0], wave('2026-12-25'));
assert.equal(honest[12], wave('2027-01-06'));
Date.now = realNow;

console.log(`stocks check passed (${news.length} news items, ${JSON.stringify(seen)}, clock jumps: ${fairness.join(', ')}, heads-ups right ${Math.round(right * 100)}%, biggest day ${(biggest * 100).toFixed(1)}%, year 2099 opens in ${Math.round(slowest)} ms)`);
