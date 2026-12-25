/**
 * Offline price engine. Every price is worked out from the time alone, so reopening at the same moment
 * gives the same number, both iPads agree, and nothing about prices has to be saved.
 *
 * Fairness: each move is equally likely to go up or down by the same amount (a dividend drops the price by
 * exactly what it pays). So the average gain is zero however long you wait, and jumping the iPad's clock
 * forward earns nothing on average. Looking ahead and going back is blocked by the market clock in broker.ts.
 *
 * News comes first and the price moves the next day. A heads-up is right 4 times out of 5, and a surprise moves the
 * price 4 times as far, so reading the news explains the moves but buying on every heads-up earns nothing on average.
 *
 * Only + and × on doubles: Math.exp/log may differ between browsers, these do not.
 */
import { COMPANIES, INDEX_SYM, type Temper } from './companies';

export const TICK_MS = 120_000;
export const DAY_TICKS = 720;
/** Day 0 starts at midnight UTC+10:30 on 1 June 2026. A fixed offset: the iPad's time zone cannot move prices. */
const START_MS = Date.UTC(2026, 5, 1) - 10.5 * 3_600_000;
const FIRST_TICK = DAY_TICKS * 30;
/** A clock set decades ahead must not make the app compute forever. */
const LAST_TICK = DAY_TICKS * 365 * 15;

const CLUE_RIGHT = 0.8;
const SURPRISE = CLUE_RIGHT / (1 - CLUE_RIGHT);
/** Size of a normal day's wobble, chance of a heads-up per day, and how far an expected result moves the price. */
const TEMPER: Record<Temper, { day: number; news: number; jump: [number, number] }> = {
  calm: { day: 0.006, news: 0.12, jump: [0.009, 0.013] },
  medium: { day: 0.011, news: 0.15, jump: [0.013, 0.019] },
  jumpy: { day: 0.018, news: 0.2, jump: [0.018, 0.025] },
};
const MARKET_DAY = 0.004;
const SPREAD = 0.0767; // turns a daily wobble into the largest step of one tick

const N = COMPANIES.length;
export const INDEX_K = N;
const SYMS = [...COMPANIES.map((c) => c.sym), INDEX_SYM];
export const keyOf = (sym: string): number => SYMS.indexOf(sym);

export interface NewsEvent {
  tick: number;
  k: number;
  /** A clue says what may happen tomorrow; the result comes the next day and moves the price. */
  kind: 'clue' | 'result';
  /** Where the clue points, or where the price went. */
  up: boolean;
  /** Results only: the clue this answers, and whether it went the other way. */
  clue?: string;
  surprise?: boolean;
  headline: string;
  why: string;
  before: number;
  after: number;
}
export interface DividendEvent {
  tick: number;
  k: number;
  /** Cents of a coin for each share. */
  amount: number;
}
export interface Bar {
  /** First tick of the bar and the tick after its last one. */
  from: number;
  to: number;
  o: number;
  h: number;
  l: number;
  c: number;
  v: number;
}
interface DayTicks {
  px: Int32Array[];
  vol: Int32Array[];
  end: Float64Array;
  news: NewsEvent[];
  divs: DividendEvent[];
}
interface DayRecord {
  bars: Bar[];
  news: NewsEvent[];
  divs: DividendEvent[];
}

function hash(a: number, b: number): number {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x7f4a7c15, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return (h ^ (h >>> 15)) >>> 0;
}
const unit = (h: number) => h / 4294967296;

export const tickAt = (ms: number): number =>
  Math.max(FIRST_TICK, Math.min(LAST_TICK, Math.floor((ms - START_MS) / TICK_MS)));
export const tickMs = (tick: number): number => START_MS + tick * TICK_MS;
/** Midnight UTC of the exchange's calendar date, for printing dates. */
export const dayStartUtc = (day: number): number => Date.UTC(2026, 5, 1 + day);
export const dayOf = (tick: number): number => Math.floor(tick / DAY_TICKS);

/** Quiet at night, busy in the day: 0.35 before 5 am, 1 from 9 am to 8 pm, then down again until 11 pm. */
const busy = (i: number) => 0.35 + 0.65 * Math.max(0, Math.min(1, (i - 150) / 120, (690 - i) / 90));

function buildDay(day: number, start: Float64Array): DayTicks {
  const px = SYMS.map(() => new Int32Array(DAY_TICKS));
  const vol = SYMS.map(() => new Int32Array(DAY_TICKS));
  const end = Float64Array.from(start);
  const news: NewsEvent[] = [];
  const divs: DividendEvent[] = [];
  const base = day * DAY_TICKS;
  const wave = new Float64Array(DAY_TICKS);
  for (let i = 0; i < DAY_TICKS; i++) wave[i] = (unit(hash(999, base + i)) * 2 - 1) * MARKET_DAY * SPREAD * busy(i);
  const index = new Float64Array(DAY_TICKS);

  COMPANIES.forEach((co, k) => {
    const mood = TEMPER[co.temper];
    const roll = (n: number) => unit(hash(5000 + k * 16 + n, day));
    // Yesterday's clue is answered today; otherwise today may bring a new one
    const due = start[N * 3 + k];
    const clueAt = !due && roll(0) < mood.news ? 210 + Math.floor(roll(1) * 360) : -1;
    const newsAt = due ? 210 + Math.floor(roll(1) * 360) : -1;
    end[N * 3 + k] = 0;
    const d = co.dividend;
    const divAt = d && day >= d.first && (day - d.first) % d.every === 0 ? 360 : -1;
    const crowd = 0.7 + roll(5) * 0.7;
    let p = start[k];
    for (let i = 0; i < DAY_TICKS; i++) {
      const h = hash(100 + k, base + i);
      const step = (((h & 0xffff) / 65535) * 2 - 1) * mood.day * SPREAD * busy(i);
      let traded = (co.volume / 560) * crowd * busy(i) * (0.4 + (h >>> 16) / 54613);
      if (i === newsAt) {
        const hinted = due <= 4;
        const [clue, result, why, twist, whyNot] = [...co.good, ...co.bad][due - 1];
        const surprise = roll(6) >= CLUE_RIGHT;
        const up = hinted !== surprise;
        const size = (mood.jump[0] + roll(3) * (mood.jump[1] - mood.jump[0])) * (surprise ? SURPRISE : 1);
        const before = Math.max(1, Math.round(p));
        p *= up ? 1 + size : 1 - size;
        news.push({
          tick: base + i, k, kind: 'result', up, clue, surprise,
          headline: surprise ? twist : result, why: surprise ? whyNot : why, before, after: Math.max(1, Math.round(p)),
        });
      } else {
        p *= 1 + step + co.beta * wave[i];
      }
      if (i === clueAt) {
        const up = roll(2) < 0.5;
        const told = N + k + (up ? 0 : N);
        let story = Math.floor(roll(4) * 4);
        if (story + 1 === end[told]) story = (story + 1) % 4;
        end[told] = story + 1;
        end[N * 3 + k] = story + 1 + (up ? 0 : 4);
        const now = Math.max(1, Math.round(p));
        news.push({ tick: base + i, k, kind: 'clue', up, headline: (up ? co.good : co.bad)[story][0], why: '', before: now, after: now });
      }
      if (newsAt >= 0 && i >= newsAt && i < newsAt + 60) traded *= 5 - (i - newsAt) / 15;
      if (i === divAt && d) {
        const amount = Math.round(p * d.part);
        if (amount > 0) {
          p -= amount;
          divs.push({ tick: base + i, k, amount });
        }
      }
      const shown = Math.max(1, Math.round(p));
      px[k][i] = shown;
      vol[k][i] = Math.round(traded);
      index[i] += shown / co.start;
      vol[INDEX_K][i] += vol[k][i];
    }
    end[k] = p;
  });
  for (let i = 0; i < DAY_TICKS; i++) px[INDEX_K][i] = Math.round((index[i] / N) * 100_000);
  const byTick = (a: { tick: number }, b: { tick: number }) => a.tick - b.tick;
  return { px, vol, end, news: news.sort(byTick), divs: divs.sort(byTick) };
}

function barOf(px: Int32Array, vol: Int32Array, from: number, to: number, base: number): Bar {
  const bar: Bar = { from: base + from, to: base + to, o: px[from], h: px[from], l: px[from], c: px[to - 1], v: 0 };
  for (let i = from; i < to; i++) {
    if (px[i] > bar.h) bar.h = px[i];
    if (px[i] < bar.l) bar.l = px[i];
    bar.v += vol[i];
  }
  return bar;
}

/** What each day starts from: every price, then the last good and bad story told (so none repeats at once), then the clue still to be answered. */
const first = new Float64Array(N * 4);
COMPANIES.forEach((c, k) => (first[k] = c.start));
const starts: Float64Array[] = [first];
const records: DayRecord[] = [];
const recent = new Map<number, DayTicks>();

function ticksOf(day: number): DayTicks {
  for (let d = starts.length - 1; d < day; d++) {
    const t = buildDay(d, starts[d]);
    records[d] = { bars: SYMS.map((_, k) => barOf(t.px[k], t.vol[k], 0, DAY_TICKS, d * DAY_TICKS)), news: t.news, divs: t.divs };
    starts[d + 1] = t.end;
  }
  let ticks = recent.get(day);
  if (!ticks) {
    ticks = buildDay(day, starts[day]);
    recent.set(day, ticks);
    if (recent.size > 40) recent.delete(recent.keys().next().value as number);
  }
  return ticks;
}

/** A whole day's bar; today's stops at `now`. */
function dayBar(k: number, day: number, now: number): Bar {
  if (day < dayOf(now)) {
    ticksOf(dayOf(now));
    return records[day].bars[k];
  }
  const t = ticksOf(day);
  return barOf(t.px[k], t.vol[k], 0, now - day * DAY_TICKS + 1, day * DAY_TICKS);
}

export function priceAt(k: number, tick: number): number {
  if (tick % DAY_TICKS === DAY_TICKS - 1 && records[dayOf(tick)]) return records[dayOf(tick)].bars[k].c;
  return ticksOf(dayOf(tick)).px[k][tick % DAY_TICKS];
}

export interface Quote {
  price: number;
  open: number;
  high: number;
  low: number;
  prev: number;
  volume: number;
  change: number;
  /** Percent since yesterday's last price. */
  pct: number;
}
export function quoteAt(k: number, now: number): Quote {
  const bar = dayBar(k, dayOf(now), now);
  const prev = dayBar(k, dayOf(now) - 1, now).c;
  return {
    price: bar.c, open: bar.o, high: bar.h, low: bar.l, prev, volume: bar.v,
    change: bar.c - prev, pct: ((bar.c - prev) / prev) * 100,
  };
}

export const RANGES = ['1D', '1W', '1M', 'All'] as const;
export type Range = (typeof RANGES)[number];
const RANGE_DAYS: Record<Range, number> = { '1D': 1, '1W': 7, '1M': 30, All: Infinity };

export const firstDay = (range: Range, now: number): number => Math.max(0, dayOf(now) - RANGE_DAYS[range] + 1);

/** Ticks in one bar. Bars always start at the same clock times, so old bars never change. */
export function barTicks(range: Range, candles: boolean, now: number): number {
  if (range === '1D') return candles ? 15 : 1;
  if (range === '1W') return candles ? 120 : 15;
  if (range === '1M') return candles ? DAY_TICKS : 60;
  return candles && dayOf(now) > 90 ? DAY_TICKS * 7 : DAY_TICKS;
}

export function barsFor(k: number, now: number, range: Range, candles: boolean): Bar[] {
  const size = barTicks(range, candles, now);
  const out: Bar[] = [];
  for (let day = firstDay(range, now); day <= dayOf(now); day++) {
    if (size >= DAY_TICKS) {
      const bar = dayBar(k, day, now);
      const last = out[out.length - 1];
      if (last && Math.floor(day / (size / DAY_TICKS)) === Math.floor(dayOf(last.from) / (size / DAY_TICKS))) {
        out[out.length - 1] = {
          from: last.from, to: bar.to, o: last.o, h: Math.max(last.h, bar.h), l: Math.min(last.l, bar.l), c: bar.c, v: last.v + bar.v,
        };
      } else out.push(bar);
      continue;
    }
    const t = ticksOf(day);
    const base = day * DAY_TICKS;
    const stop = Math.min(DAY_TICKS, now - base + 1);
    for (let i = 0; i < stop; i += size) out.push(barOf(t.px[k], t.vol[k], i, Math.min(stop, i + size), base));
  }
  return out;
}

/** The price a range is measured from: the last price before it starts. */
export function basePrice(k: number, now: number, range: Range): number {
  const day = firstDay(range, now);
  return day > 0 ? dayBar(k, day - 1, now).c : dayBar(k, 0, now).o;
}

function eventsBetween<T extends { tick: number }>(from: number, now: number, pick: (r: { news: NewsEvent[]; divs: DividendEvent[] }) => T[]): T[] {
  const today = dayOf(now);
  const t = ticksOf(today);
  const out: T[] = [];
  for (let day = Math.max(0, dayOf(from)); day <= today; day++) {
    for (const e of pick(day < today ? records[day] : t)) if (e.tick >= from && e.tick <= now) out.push(e);
  }
  return out;
}
/** News already published, oldest first. */
export const newsBetween = (from: number, now: number): NewsEvent[] => eventsBetween(from, now, (r) => r.news);
export const dividendsBetween = (from: number, now: number): DividendEvent[] => eventsBetween(from, now, (r) => r.divs);

/** First tick in [from, now] where the price is at or past the limit, or -1. */
export function firstCross(k: number, side: 'buy' | 'sell', limit: number, from: number, now: number): number {
  const hit = (p: number) => (side === 'buy' ? p <= limit : p >= limit);
  for (let day = dayOf(from); day <= dayOf(now); day++) {
    const bar = dayBar(k, day, now);
    if (!hit(side === 'buy' ? bar.l : bar.h)) continue;
    const px = ticksOf(day).px[k];
    const base = day * DAY_TICKS;
    for (let i = Math.max(0, from - base); i < DAY_TICKS && base + i <= now; i++) if (hit(px[i])) return base + i;
  }
  return -1;
}

/** Day of the next dividend after today, or null if this company pays none. */
export function nextDividendDay(k: number, now: number): number | null {
  const d = COMPANIES[k].dividend;
  if (!d) return null;
  const day = dayOf(now) + 1;
  return day + ((((d.first - day) % d.every) + d.every) % d.every);
}
