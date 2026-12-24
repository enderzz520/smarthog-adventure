/**
 * Offline mini stock market, parent offers, and a pretend exchange bank.
 * Every helper returns a new save and does not mutate the one it was given.
 * Prices, news, and rates stay on the device: no network calls, no real money.
 */
import type {
  CashOutRecord,
  FxCurrency,
  FxSettings,
  MarketNewsItem,
  OfferBet,
  ParentOffer,
  SaveState,
  StockId,
} from '../types';
import { DEFAULT_STOCK_PRICES, STOCK_IDS } from '../storage';

export type StockSector = 'tech' | 'fun' | 'games' | 'toys' | 'cars' | 'space' | 'adventure';
export type StockRisk = 'steady' | 'medium' | 'high';

export interface StockDef {
  id: StockId;
  emoji: string;
  name: string;
  sector: StockSector;
  risk: StockRisk;
  /** Inclusive percent move on an up day. */
  upMin: number;
  upMax: number;
  /** Inclusive percent move on a down day, stored as a positive number. */
  downMin: number;
  downMax: number;
  /**
   * Chance that a down day becomes a total bust.
   * Only the two high-risk ventures set this. Familiar brands cannot go bust.
   */
  bustChance?: number;
}

export interface FxQuote {
  symbol: 'AU$' | 'US$' | '¥';
  midRate: number;
  cashOutRate: number;
  buyInRate: number;
  spreadPct: number;
  advice: string;
  isGoodDay: boolean;
}

const STOCK_TABLE: Record<StockId, Omit<StockDef, 'id'>> = {
  AAPL: { emoji: '🍎', name: 'Apple', sector: 'tech', risk: 'steady', upMin: 4, upMax: 10, downMin: 4, downMax: 10 },
  DIS: { emoji: '🏰', name: 'Disney', sector: 'fun', risk: 'medium', upMin: 4, upMax: 11, downMin: 4, downMax: 11 },
  NTDOY: { emoji: '🎮', name: 'Nintendo', sector: 'games', risk: 'medium', upMin: 5, upMax: 12, downMin: 5, downMax: 12 },
  LEGO: { emoji: '🧱', name: 'LEGO Bricks', sector: 'toys', risk: 'steady', upMin: 3, upMax: 9, downMin: 3, downMax: 9 },
  TSLA: { emoji: '⚡', name: 'Tesla', sector: 'cars', risk: 'medium', upMin: 6, upMax: 16, downMin: 6, downMax: 16 },
  GOOG: { emoji: '📺', name: 'YouTube / Google', sector: 'tech', risk: 'steady', upMin: 4, upMax: 10, downMin: 4, downMax: 10 },
  MARS: {
    emoji: '🚀',
    name: 'Mars Rocket Lab',
    sector: 'space',
    risk: 'high',
    upMin: 35,
    upMax: 75,
    downMin: 45,
    downMax: 90,
    bustChance: 0.12,
  },
  PIRATE: {
    emoji: '🏴‍☠️',
    name: 'Sunken Treasure Co.',
    sector: 'adventure',
    risk: 'high',
    upMin: 40,
    upMax: 80,
    downMin: 50,
    downMax: 90,
    bustChance: 0.14,
  },
};

export const STOCKS: StockDef[] = STOCK_IDS.map((id) => ({ id, ...STOCK_TABLE[id] }));

const UP_NEWS: Record<StockId, readonly string[]> = {
  AAPL: ['Apple opened a sunny new island shop!', 'Kids lined up for a new Apple drawing pencil!'],
  DIS: ['Disney opened a new castle show on the island!', 'Families cheered a brand-new Disney parade!'],
  NTDOY: ['Nintendo launched a new Mario island game!', 'Everyone wanted the new Nintendo kart race!'],
  LEGO: ['LEGO Bricks dropped a new island building set!', 'Builders used extra LEGO bricks for a school!'],
  TSLA: ['Tesla rolled out a faster island zip-car!', 'Tesla cars charged up on sunny roof tiles!'],
  GOOG: ['YouTube / Google shared a helpful new kids show!', 'More families found treasure maps on YouTube!'],
  MARS: ['Mars Rocket Lab cleared the tower in a bright launch!', 'The Mars crew found a smooth path off the pad!'],
  PIRATE: ['Sunken Treasure Co. hauled up a glittering chest!', 'The pirate crew mapped a safe path through the reef!'],
};

const DOWN_NEWS: Record<StockId, readonly string[]> = {
  AAPL: ['Apple’s picnic tablet got delayed by rain.', 'A small Apple stall closed early for beach day.'],
  DIS: ['Disney’s fireworks rested for a quiet night.', 'The castle drawbridge stuck, so fewer visitors came.'],
  NTDOY: ['Nintendo’s game truck got stuck in the sand.', 'A Nintendo cartridge batch had to be remade.'],
  LEGO: ['A LEGO brick shipment tipped into the waves.', 'The LEGO shop took a quiet day to restock.'],
  TSLA: ['Tesla’s zip-car needed a longer nap charge.', 'A Tesla road on the island was closed for shells.'],
  GOOG: ['YouTube / Google’s show tent closed for a snack break.', 'A Google balloon camera drifted off course.'],
  MARS: ['Mars Rocket Lab’s countdown paused for a leaky hose.', 'A side booster coughed, so the launch slipped.'],
  PIRATE: ['Sunken Treasure Co. found only seaweed this dive.', 'A hole in the rowboat slowed the treasure hunt.'],
};

const BUST_NEWS: Partial<Record<StockId, string>> = {
  MARS: 'Mars Rocket engine fizzled on the pad — company went bust!',
  PIRATE: 'The treasure map washed blank — Sunken Treasure Co. went bust!',
};

const IPO_NEWS: Record<StockId, string> = {
  AAPL: 'Fresh start — Apple opens a new pretend stall. Old shares stay lost!',
  DIS: 'Fresh start — Disney opens again. Old shares stay lost!',
  NTDOY: 'Fresh start — Nintendo opens again. Old shares stay lost!',
  LEGO: 'Fresh start — LEGO Bricks opens again. Old shares stay lost!',
  TSLA: 'Fresh start — Tesla opens again. Old shares stay lost!',
  GOOG: 'Fresh start — YouTube / Google opens again. Old shares stay lost!',
  MARS: 'Fresh start — a new Mars Rocket Lab team begins. Old shares stay lost!',
  PIRATE: 'Fresh start — new pirates, new map. Sunken Treasure Co. starts over. Old shares stay lost!',
};

const FX_SYMBOL: Record<FxCurrency, FxQuote['symbol']> = {
  AUD: 'AU$',
  USD: 'US$',
  CNY: '¥',
};

const DAY_MS = 86_400_000;
const DAILY_TICK_CAP = 4;

export function localDateKey(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = d.getMonth() + 1;
  const day = d.getDate();
  return `${y}-${String(m).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/**
 * Same calendar day always yields the same rate.
 * A slow two-wave sine keeps the move inside 85%..115% of the base and stops day-to-day jumps.
 */
function coinsPerUnitForDay(base: number, day: string): number {
  const parts = day.split('-').map(Number);
  const y = parts[0];
  const m = parts[1];
  const d = parts[2];
  let factor = 1;
  if (y && m && d) {
    const index = Math.floor(Date.UTC(y, m - 1, d) / DAY_MS);
    const wave =
      Math.sin((index * Math.PI * 2) / 18) * 0.1 + Math.sin((index * Math.PI * 2) / 7) * 0.05;
    factor = 1 + Math.max(-0.15, Math.min(0.15, wave));
  }
  const raw = Math.round(base * factor);
  const lo = Math.max(1, Math.round(base * 0.85));
  const hi = Math.max(lo, Math.round(base * 1.15));
  return Math.min(hi, Math.max(lo, raw));
}

function withTodayFx(save: SaveState, day: string): SaveState {
  const todayRate = coinsPerUnitForDay(save.market.fx.baseCoinsPerUnit, day);
  if (save.market.fx.lastFxDate === day && save.market.fx.todayRate === todayRate) return save;
  const next = structuredClone(save);
  next.market.fx.todayRate = todayRate;
  next.market.fx.lastFxDate = day;
  return next;
}

function hashString(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function stockDef(id: StockId): StockDef {
  const def = STOCK_TABLE[id];
  return { id, ...def };
}

function rollInt(min: number, max: number, rng: () => number): number {
  const span = max - min + 1;
  return min + Math.floor(rng() * span);
}

function lineFrom(lines: readonly string[], salt: number): string {
  const i = Math.abs(Math.trunc(salt)) % lines.length;
  return lines[i] ?? lines[0] ?? 'The market moved.';
}

function wipeHolding(save: SaveState, id: StockId): void {
  const held = save.portfolio.holdings[id];
  if (!held || held.shares <= 0) return;
  save.portfolio.realizedPnl += Math.round((0 - held.avgCost) * held.shares);
  delete save.portfolio.holdings[id];
}

/**
 * Rng order for each non-busted stock, in STOCK_IDS order:
 * 1. direction (up when the roll is below 0.5)
 * 2. bust roll, only on a down move when the stock has a bust chance
 * 3. percent size, skipped when the company goes bust
 * A busted stock consumes no rolls: the next tick relaunches it at the IPO price.
 */
function runTick(save: SaveState, day: string, rng: () => number, resetTicks: boolean): { save: SaveState; news: MarketNewsItem[] } {
  const next = structuredClone(save);
  if (resetTicks) next.market.dailyTicksUsed = 0;
  const tickNo = next.market.tickCount + 1;
  const news: MarketNewsItem[] = [];

  for (const id of STOCK_IDS) {
    const def = stockDef(id);
    const quote = next.market.quotes[id];
    const history = Array.isArray(quote.history) ? quote.history : [quote.price];

    if (quote.busted) {
      const ipo = DEFAULT_STOCK_PRICES[id];
      wipeHolding(next, id);
      next.market.quotes[id] = { price: ipo, prevPrice: ipo, history: [ipo] };
      news.push({
        id: `${day}:${id}:${tickNo}:ipo`,
        stockId: id,
        headline: IPO_NEWS[id],
        deltaPct: 0,
        date: day,
      });
      continue;
    }

    const up = rng() < 0.5;
    if (!up && def.bustChance != null && def.bustChance > 0 && rng() < def.bustChance) {
      wipeHolding(next, id);
      next.market.quotes[id] = {
        price: 0,
        prevPrice: quote.price,
        history: [...history, 0].slice(-12),
        busted: true,
      };
      news.push({
        id: `${day}:${id}:${tickNo}:bust`,
        stockId: id,
        headline: BUST_NEWS[id] ?? `${def.emoji} ${def.name} went bust. Every share is lost.`,
        deltaPct: -100,
        date: day,
      });
      continue;
    }

    const pct = up ? rollInt(def.upMin, def.upMax, rng) : rollInt(def.downMin, def.downMax, rng);
    const signed = up ? pct : -pct;
    let price = Math.round(quote.price * (1 + signed / 100));
    if (price === quote.price) price = Math.max(1, quote.price + (up ? 1 : -1));
    if (price < 1) price = 1;
    next.market.quotes[id] = {
      price,
      prevPrice: quote.price,
      history: [...history, price].slice(-12),
    };
    news.push({
      id: `${day}:${id}:${tickNo}:${signed}`,
      stockId: id,
      headline: lineFrom(up ? UP_NEWS[id] : DOWN_NEWS[id], pct),
      deltaPct: signed,
      date: day,
    });
  }

  next.market.news = [...next.market.news, ...news].slice(-8);
  next.market.tickCount = tickNo;
  next.market.lastTickDate = day;
  next.market.dailyTicksUsed += 1;
  return { save: next, news };
}

/** Opens the local day once: smooth FX rate, tick counter reset, one news tick. */
export function ensureDailyMarketOpen(save: SaveState, today?: string): SaveState {
  const day = today ?? localDateKey();
  const fxReady = withTodayFx(save, day);
  if (fxReady.market.lastTickDate === day) return fxReady;
  return runTick(fxReady, day, mulberry32(hashString(`market-open:${day}`)), true).save;
}

/** One stage-clear tick. Stops at 4 ticks on the same local day. */
export function tickMarketOnStageClear(
  save: SaveState,
  today?: string,
  rng?: () => number
): { save: SaveState; news: MarketNewsItem[] } {
  const day = today ?? localDateKey();
  const fxReady = withTodayFx(save, day);
  const sameDay = fxReady.market.lastTickDate === day;
  if (sameDay && fxReady.market.dailyTicksUsed >= DAILY_TICK_CAP) {
    return { save: fxReady, news: [] };
  }
  return runTick(fxReady, day, rng ?? Math.random, !sameDay);
}

export function buyShares(save: SaveState, stockId: StockId, qty: number): SaveState | null {
  if (!Number.isInteger(qty) || qty < 1) return null;
  const quote = save.market.quotes[stockId];
  if (!quote || quote.busted || quote.price <= 0) return null;
  const cost = quote.price * qty;
  if (!Number.isFinite(cost) || cost < 0 || save.coins < cost) return null;
  const next = structuredClone(save);
  const prev = next.portfolio.holdings[stockId];
  const prevShares = prev?.shares ?? 0;
  const prevAvg = prev?.avgCost ?? 0;
  const shares = prevShares + qty;
  next.portfolio.holdings[stockId] = {
    shares,
    avgCost: (prevAvg * prevShares + quote.price * qty) / shares,
  };
  next.coins -= cost;
  return next;
}

export function sellShares(save: SaveState, stockId: StockId, qty: number): SaveState | null {
  if (!Number.isInteger(qty) || qty < 1) return null;
  const quote = save.market.quotes[stockId];
  const held = save.portfolio.holdings[stockId];
  if (!quote || !held || held.shares < qty) return null;
  const proceeds = quote.price * qty;
  if (!Number.isFinite(proceeds) || proceeds < 0) return null;
  const next = structuredClone(save);
  const left = held.shares - qty;
  if (left === 0) delete next.portfolio.holdings[stockId];
  else next.portfolio.holdings[stockId] = { shares: left, avgCost: held.avgCost };
  next.portfolio.realizedPnl += Math.round((quote.price - held.avgCost) * qty);
  next.coins += proceeds;
  return next;
}

export function getPortfolioValue(save: SaveState): {
  marketValue: number;
  costBasis: number;
  unrealizedPnl: number;
  realizedPnl: number;
} {
  let marketValue = 0;
  let costBasis = 0;
  for (const id of STOCK_IDS) {
    const held = save.portfolio.holdings[id];
    if (!held || held.shares <= 0) continue;
    const quote = save.market.quotes[id];
    const price = !quote || quote.busted || quote.price <= 0 ? 0 : quote.price;
    marketValue += held.shares * price;
    costBasis += held.shares * held.avgCost;
  }
  return {
    marketValue,
    costBasis,
    unrealizedPnl: marketValue - costBasis,
    realizedPnl: save.portfolio.realizedPnl,
  };
}

function clampInt(n: number, min: number, max: number): number {
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, Math.round(n)));
}

export function addParentOffer(
  save: SaveState,
  offer: Omit<ParentOffer, 'id' | 'createdAt' | 'active'>
): SaveState {
  const createdAt = Date.now();
  const minCoins = clampInt(offer.minCoins, 1, 100_000) || 10;
  const maxCoins = Math.max(minCoins, clampInt(offer.maxCoins, minCoins, 100_000));
  const nextOffer: ParentOffer = {
    id: `offer-${createdAt.toString(36)}-${Math.floor(Math.random() * 1e9).toString(36)}`,
    title: (offer.title || 'Family offer').slice(0, 60),
    detail: (offer.detail || '').slice(0, 140),
    emoji: offer.emoji || '🎁',
    minCoins,
    maxCoins,
    winChancePct: clampInt(offer.winChancePct, 0, 100),
    winReturnPct: clampInt(offer.winReturnPct, 0, 1000),
    loseReturnPct: clampInt(offer.loseReturnPct, 0, 200),
    createdAt,
    expiresAt: Number.isFinite(offer.expiresAt) ? Math.max(0, Math.floor(offer.expiresAt)) : createdAt + 30 * DAY_MS,
    active: true,
  };
  const next = structuredClone(save);
  next.market.parentOffers = [...next.market.parentOffers, nextOffer].slice(-8);
  return next;
}

export function toggleParentOffer(save: SaveState, offerId: string): SaveState {
  const index = save.market.parentOffers.findIndex((offer) => offer.id === offerId);
  if (index < 0) return save;
  const next = structuredClone(save);
  const offer = next.market.parentOffers[index];
  if (!offer) return save;
  offer.active = !offer.active;
  return next;
}

export function investInParentOffer(
  save: SaveState,
  offerId: string,
  amount: number,
  now: number = Date.now(),
  rng?: () => number
): { save: SaveState; bet: OfferBet } | null {
  const offer = save.market.parentOffers.find((item) => item.id === offerId);
  if (!offer || !offer.active) return null;
  if (now >= offer.expiresAt) return null;
  if (save.portfolio.claimedOfferIds.includes(offerId)) return null;
  if (!Number.isInteger(amount) || amount < offer.minCoins || amount > offer.maxCoins) return null;
  if (save.coins < amount) return null;
  const roll = (rng ?? Math.random)();
  const won = roll * 100 < offer.winChancePct;
  const pct = won ? offer.winReturnPct : offer.loseReturnPct;
  const returned = Math.round((amount * pct) / 100);
  if (!Number.isFinite(returned) || returned < 0) return null;
  const bet: OfferBet = {
    offerId: offer.id,
    title: offer.title,
    invested: amount,
    settledAt: now,
    returned,
    won,
  };
  const next = structuredClone(save);
  next.coins = next.coins - amount + returned;
  next.portfolio.offerHistory = [...next.portfolio.offerHistory, bet].slice(-10);
  next.portfolio.claimedOfferIds = [...next.portfolio.claimedOfferIds, offerId].slice(-30);
  return { save: next, bet };
}

export function getFxQuote(fx: FxSettings): FxQuote {
  const currency: FxCurrency = fx.currency === 'USD' || fx.currency === 'CNY' ? fx.currency : 'AUD';
  const isGoodDay = fx.todayRate < fx.baseCoinsPerUnit;
  return {
    symbol: FX_SYMBOL[currency],
    midRate: fx.todayRate,
    cashOutRate: Math.max(1, Math.round(fx.todayRate * (1 + fx.spreadPct / 100))),
    buyInRate: Math.max(1, Math.round(fx.todayRate * (1 - fx.spreadPct / 100))),
    spreadPct: fx.spreadPct,
    advice: isGoodDay ? '📈 Great day to cash out!' : '📉 Bank rate is pricey today — maybe wait!',
    isGoodDay,
  };
}

/** Smallest cash-out: at least 10 coins, and at least a quarter of today's cash-out rate. */
export function minCashOutCoins(cashOutRate: number): number {
  return Math.max(10, Math.ceil(cashOutRate / 4));
}

export function updateFxSettings(
  save: SaveState,
  patch: Partial<Pick<FxSettings, 'currency' | 'baseCoinsPerUnit' | 'spreadPct'>>
): SaveState {
  const next = structuredClone(save);
  const fx = next.market.fx;
  if (patch.currency === 'AUD' || patch.currency === 'USD' || patch.currency === 'CNY') {
    fx.currency = patch.currency;
  }
  let baseChanged = false;
  if (patch.baseCoinsPerUnit != null && Number.isFinite(patch.baseCoinsPerUnit)) {
    const base = clampInt(patch.baseCoinsPerUnit, 1, 10_000);
    if (base !== fx.baseCoinsPerUnit) {
      fx.baseCoinsPerUnit = base;
      baseChanged = true;
    }
  }
  if (patch.spreadPct != null && Number.isFinite(patch.spreadPct)) {
    fx.spreadPct = clampInt(patch.spreadPct, 0, 30);
  }
  if (baseChanged) {
    const day = fx.lastFxDate || localDateKey();
    fx.todayRate = coinsPerUnitForDay(fx.baseCoinsPerUnit, day);
    fx.lastFxDate = day;
  }
  return next;
}

export function cashOutToRealMoney(
  save: SaveState,
  coinsToConvert: number,
  now: number = Date.now()
): { save: SaveState; record: CashOutRecord } | null {
  const quote = getFxQuote(save.market.fx);
  const minCoins = minCashOutCoins(quote.cashOutRate);
  if (!Number.isInteger(coinsToConvert) || coinsToConvert < minCoins) return null;
  if (save.coins < coinsToConvert) return null;
  const realAmount = Math.round((coinsToConvert / quote.cashOutRate) * 100) / 100;
  if (!Number.isFinite(realAmount) || realAmount < 0) return null;
  const record: CashOutRecord = {
    id: `cash-${now.toString(36)}-${Math.floor(Math.random() * 1e6).toString(36)}`,
    heroId: save.heroId,
    coinsSpent: coinsToConvert,
    realAmount,
    currency: save.market.fx.currency,
    rateUsed: quote.cashOutRate,
    at: now,
  };
  const next = structuredClone(save);
  next.coins -= coinsToConvert;
  next.market.cashOuts = [...next.market.cashOuts, record].slice(-20);
  return { save: next, record };
}
