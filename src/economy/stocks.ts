/**
 * Parent offers and the pretend exchange bank. The stock exchange itself is in ./market.
 * Every helper returns a new save and does not mutate the one it was given.
 * Rates stay on the device: no network calls, no real money.
 */
import type {
  CashOutRecord,
  FxCurrency,
  FxSettings,
  OfferBet,
  ParentOffer,
  SaveState,
} from '../types';
import { syncMarket } from './market/broker';

export interface FxQuote {
  symbol: 'AU$' | 'US$' | '¥';
  midRate: number;
  cashOutRate: number;
  buyInRate: number;
  spreadPct: number;
  advice: string;
  isGoodDay: boolean;
}

const FX_SYMBOL: Record<FxCurrency, FxQuote['symbol']> = {
  AUD: 'AU$',
  USD: 'US$',
  CNY: '¥',
};

const DAY_MS = 86_400_000;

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

/** Today's bank rate, and the exchange brought up to now (dividends, waiting orders, old shares converted). */
export function ensureDailyMarketOpen(save: SaveState, today?: string): SaveState {
  return syncMarket(withTodayFx(save, today ?? localDateKey()));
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
