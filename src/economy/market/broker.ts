/**
 * Orders, holdings and cash. All sums are whole cents of a coin, so nothing is rounded away:
 * a girl's cash is her whole coins plus `portfolio.cents` (0–99) of change.
 * Every helper returns a new save and does not change the one it was given.
 */
import { OLD_SHARES } from '../../storage';
import type { LimitOrder, Position, SaveState, TradeRecord } from '../../types';
import { COMPANIES, type Industry } from './companies';
import {
  RANGES, barTicks, barsFor, dividendsBetween, firstCross, firstDay, keyOf, newsBetween, priceAt, quoteAt, tickAt, tickMs, DAY_TICKS, type Range,
} from './engine';

export const MAX_ORDERS = 10;
export const MAX_QTY = 9999;
const MAX_TRADES = 1000;

const isCompany = (sym: string): boolean => COMPANIES.some((c) => c.sym === sym);

export const cashCents = (save: SaveState): number => save.coins * 100 + save.portfolio.cents;
export const heldCents = (save: SaveState): number =>
  save.portfolio.orders.reduce((sum, o) => sum + (o.side === 'buy' ? o.qty * o.limit : 0), 0);
export const sharesOf = (save: SaveState, sym: string): number => save.portfolio.positions[sym]?.shares ?? 0;
/** Shares not already promised to a waiting sell order. */
export const freeShares = (save: SaveState, sym: string): number =>
  sharesOf(save, sym) - save.portfolio.orders.reduce((n, o) => n + (o.side === 'sell' && o.sym === sym ? o.qty : 0), 0);
export const marketTick = (save: SaveState): number => tickAt(save.market.clock);
export const priceOf = (save: SaveState, sym: string): number => priceAt(keyOf(sym), marketTick(save));

function addCash(save: SaveState, cents: number): void {
  const total = cashCents(save) + cents;
  save.coins = Math.floor(total / 100);
  save.portfolio.cents = total % 100;
}
function addRealized(save: SaveState, cents: number): void {
  save.portfolio.realizedPnl = (Math.round(save.portfolio.realizedPnl * 100) + cents) / 100;
}
function record(save: SaveState, trade: TradeRecord): void {
  save.portfolio.trades = [...save.portfolio.trades, trade].slice(-MAX_TRADES);
}

function fill(save: SaveState, side: 'buy' | 'sell', sym: string, qty: number, px: number, at: number, limit: boolean): void {
  const held: Position = save.portfolio.positions[sym] ?? { shares: 0, cost: 0 };
  const amt = qty * px;
  const via = limit ? { limit: true as const } : {};
  if (side === 'buy') {
    addCash(save, -amt);
    save.portfolio.positions[sym] = { shares: held.shares + qty, cost: held.cost + amt };
    record(save, { at, kind: 'buy', sym, qty, px, amt, basis: amt, ...via });
    return;
  }
  // The last share takes whatever cost is left, so cost never drifts
  const basis = qty === held.shares ? held.cost : Math.round((held.cost * qty) / held.shares);
  addCash(save, amt);
  addRealized(save, amt - basis);
  if (qty === held.shares) delete save.portfolio.positions[sym];
  else save.portfolio.positions[sym] = { shares: held.shares - qty, cost: held.cost - basis };
  record(save, { at, kind: 'sell', sym, qty, px, amt, basis, ...via });
}

/**
 * Old shares become shares of the made-up company, worth exactly the same
 * right now. What does not make a whole share is paid out as coins and change. Total profit stays the same too.
 */
function convertOldShares(save: SaveState, tick: number): void {
  for (const [id, { price: startPrice, sym }] of Object.entries(OLD_SHARES)) {
    const old = save.portfolio.holdings[id];
    if (!old) continue;
    const quote = save.market.quotes[id];
    // A bust emptied only the active girl's shares; her sister's came back at the starting price on the next open
    const price = quote && !quote.busted && quote.price > 0 ? quote.price : startPrice;
    const px = priceAt(keyOf(sym), tick);
    const worth = old.shares * price * 100;
    const paid = Math.round(old.avgCost * 100 * old.shares);
    const qty = Math.floor(worth / px);
    const rest = worth - qty * px;
    const basis = qty === 0 ? 0 : Math.round((paid * (worth - rest)) / worth);
    addCash(save, rest);
    addRealized(save, rest - (paid - basis));
    if (qty > 0) {
      const held = save.portfolio.positions[sym] ?? { shares: 0, cost: 0 };
      save.portfolio.positions[sym] = { shares: held.shares + qty, cost: held.cost + basis };
    }
    record(save, { at: tickMs(tick), kind: 'convert', sym, qty, px, amt: rest, basis, old: old.shares });
  }
  save.portfolio.holdings = {};
}

/** Dividends and limit orders since this girl last looked, in the order they happened. */
function settle(save: SaveState, now: number): void {
  const from = save.portfolio.settledTo;
  save.portfolio.settledTo = now;
  // A parent moved the market clock back: savings made at the wrong later time keep their number of days
  if (from > now) {
    const at = tickMs(now);
    for (const d of save.portfolio.deposits) if (d.start > at) [d.start, d.due] = [at, at + d.due - d.start];
  }
  // Nothing to catch up on: a first visit, or a parent restarted the market clock
  if (from === 0 || from >= now) return;
  const events: Array<{ tick: number; run: () => void }> = dividendsBetween(from + 1, now).map((d) => ({
    tick: d.tick,
    run: () => {
      const sym = COMPANIES[d.k].sym;
      const qty = sharesOf(save, sym);
      if (qty === 0) return;
      addCash(save, qty * d.amount);
      record(save, { at: tickMs(d.tick), kind: 'dividend', sym, qty, px: d.amount, amt: qty * d.amount, basis: 0 });
    },
  }));
  for (const o of save.portfolio.orders) {
    if (!isCompany(o.sym)) continue;
    const tick = firstCross(keyOf(o.sym), o.side, o.limit, from + 1, now);
    if (tick < 0) continue;
    events.push({
      tick,
      run: () => {
        save.portfolio.orders = save.portfolio.orders.filter((x) => x.id !== o.id);
        if (o.side === 'buy') addCash(save, o.qty * o.limit);
        fill(save, o.side, o.sym, o.qty, priceAt(keyOf(o.sym), tick), tickMs(tick), true);
      },
    });
  }
  // Stable sort: on the same tick the dividend is paid before the order fills
  events.sort((a, b) => a.tick - b.tick).forEach((e) => e.run());
}

/**
 * Moves the market to now. The clock never goes back: set the iPad ahead, peek, set it back, and the market
 * simply waits at the later time. Returns the same object when nothing changed.
 */
export function syncMarket(save: SaveState, nowMs: number = Date.now()): SaveState {
  const now = Math.max(marketTick(save), tickAt(nowMs));
  const old = Object.keys(save.portfolio.holdings).length > 0;
  if (!old && save.market.clock > 0 && now === marketTick(save) && save.portfolio.settledTo === now) return save;
  const next = structuredClone(save);
  next.market.clock = Math.max(save.market.clock, tickMs(now));
  settle(next, now);
  if (old) convertOldShares(next, now);
  return next;
}

/** The iPad's clock went back by more than a few minutes, so prices are waiting for it. */
export const marketWaits = (save: SaveState, nowMs: number = Date.now()): boolean => marketTick(save) > tickAt(nowMs) + 5;
/** Parent only: after a wrong date was fixed, start again from the real time. */
export function restartClock(save: SaveState, nowMs: number = Date.now()): SaveState {
  const next = structuredClone(save);
  next.market.clock = tickMs(tickAt(nowMs));
  return syncMarket(next, nowMs);
}

export interface Ticket {
  side: 'buy' | 'sell';
  sym: string;
  qty: number;
  /** Absent for a market order. */
  limit?: number;
}
export type Problem =
  | { why: 'qty' | 'price' | 'orders' }
  | { why: 'coins'; short: number }
  | { why: 'shares'; have: number };

/** A limit that the price already meets trades at once, at the current (better) price. */
export const fillsNow = (t: Ticket, px: number): boolean =>
  t.limit === undefined || (t.side === 'buy' ? px <= t.limit : px >= t.limit);

export function checkTicket(save: SaveState, t: Ticket): Problem | null {
  if (!isCompany(t.sym)) return { why: 'price' };
  if (!Number.isInteger(t.qty) || t.qty < 1 || t.qty > MAX_QTY) return { why: 'qty' };
  if (t.limit !== undefined && (!Number.isInteger(t.limit) || t.limit < 1 || t.limit > 10_000_000)) return { why: 'price' };
  const px = priceOf(save, t.sym);
  const now = fillsNow(t, px);
  if (t.side === 'sell') {
    const have = freeShares(save, t.sym);
    if (have < t.qty) return { why: 'shares', have };
  } else {
    const short = t.qty * (now ? px : (t.limit as number)) - cashCents(save);
    if (short > 0) return { why: 'coins', short };
  }
  if (!now && save.portfolio.orders.length >= MAX_ORDERS) return { why: 'orders' };
  return null;
}

export function placeOrder(save: SaveState, t: Ticket): { save: SaveState; trade?: TradeRecord; order?: LimitOrder } | null {
  if (checkTicket(save, t)) return null;
  const next = structuredClone(save);
  const at = save.market.clock;
  const px = priceOf(save, t.sym);
  if (fillsNow(t, px)) {
    fill(next, t.side, t.sym, t.qty, px, at, t.limit !== undefined);
    return { save: next, trade: next.portfolio.trades[next.portfolio.trades.length - 1] };
  }
  const order: LimitOrder = {
    id: 1 + Math.max(0, ...save.portfolio.orders.map((o) => o.id)),
    side: t.side, sym: t.sym, qty: t.qty, limit: t.limit as number, at,
  };
  if (order.side === 'buy') addCash(next, -order.qty * order.limit);
  next.portfolio.orders.push(order);
  return { save: next, order };
}

export function cancelOrder(save: SaveState, id: number): SaveState {
  const order = save.portfolio.orders.find((o) => o.id === id);
  if (!order) return save;
  const next = structuredClone(save);
  next.portfolio.orders = next.portfolio.orders.filter((o) => o.id !== id);
  if (order.side === 'buy') addCash(next, order.qty * order.limit);
  return next;
}

export function toggleWatch(save: SaveState, sym: string): SaveState {
  const next = structuredClone(save);
  const { watch } = next.portfolio;
  next.portfolio.watch = watch.includes(sym) ? watch.filter((s) => s !== sym) : [...watch, sym];
  return next;
}

/** The newest company news of the last day, for the page after a stage. */
export function latestHeadline(save: SaveState): string | undefined {
  const now = marketTick(save);
  return newsBetween(now - DAY_TICKS, now).pop()?.headline;
}

export interface Holding extends Position {
  sym: string;
  price: number;
  value: number;
  today: number;
}
export function summary(save: SaveState) {
  const now = marketTick(save);
  const holdings: Holding[] = COMPANIES.flatMap(({ sym }, k) => {
    const pos = save.portfolio.positions[sym];
    if (!pos) return [];
    const q = quoteAt(k, now);
    return [{ ...pos, sym, price: q.price, value: pos.shares * q.price, today: pos.shares * q.change }];
  }).sort((a, b) => b.value - a.value);
  const sum = (pick: (h: Holding) => number) => holdings.reduce((n, h) => n + pick(h), 0);
  const value = sum((h) => h.value);
  const cost = sum((h) => h.cost);
  const byIndustry = new Map<Industry, number>();
  for (const h of holdings) {
    const { industry } = COMPANIES[keyOf(h.sym)];
    byIndustry.set(industry, (byIndustry.get(industry) ?? 0) + h.value);
  }
  return {
    holdings, value, cost,
    cash: cashCents(save),
    held: heldCents(save),
    saved: save.portfolio.deposits.reduce((n, d) => n + d.coins * 100, 0),
    unrealized: value - cost,
    realized: Math.round(save.portfolio.realizedPnl * 100),
    dividends: save.portfolio.trades.reduce((n, t) => n + (t.kind === 'dividend' ? t.amt : 0), 0),
    industries: [...byIndustry].sort((a, b) => b[1] - a[1]),
  };
}

export interface WorthPoint {
  tick: number;
  value: number;
  cost: number;
}
/** What the shares were worth over time, found by undoing the trades one by one from today backwards. */
export function worthHistory(save: SaveState, range: Range): WorthPoint[] {
  const now = marketTick(save);
  const trades = [...save.portfolio.trades].filter((t) => t.kind !== 'dividend').sort((a, b) => a.at - b.at);
  if (trades.length === 0) return [];
  const pos = new Map(Object.entries(save.portfolio.positions).map(([s, p]) => [s, { ...p }]));
  const first = tickAt(trades[0].at);
  // A short history is drawn with the finer steps of the shorter range
  const fine = RANGES.find((r) => firstDay(r, now) * DAY_TICKS <= first) ?? 'All';
  const use = RANGES.indexOf(fine) < RANGES.indexOf(range) ? fine : range;
  const step = barTicks(use, false, now);
  const ticks = barsFor(0, now, use, false).map((b) => b.to - 1).filter((t) => t >= first);
  if (step > 1 && ticks[0] !== first && first >= firstDay(use, now) * DAY_TICKS) ticks.unshift(first);
  const out: WorthPoint[] = [];
  for (let i = ticks.length - 1; i >= 0; i--) {
    const tick = ticks[i];
    while (trades.length > 0 && i < ticks.length - 1 && tickAt(trades[trades.length - 1].at) > tick) {
      const t = trades.pop() as TradeRecord;
      const p = pos.get(t.sym) ?? { shares: 0, cost: 0 };
      const dir = t.kind === 'sell' ? 1 : -1;
      pos.set(t.sym, { shares: p.shares + dir * t.qty, cost: p.cost + dir * t.basis });
    }
    let value = 0;
    let cost = 0;
    for (const [sym, p] of pos) {
      if (p.shares <= 0 || !isCompany(sym)) continue;
      value += p.shares * priceAt(keyOf(sym), tick);
      cost += p.cost;
    }
    out.push({ tick, value, cost });
  }
  return out.reverse();
}
