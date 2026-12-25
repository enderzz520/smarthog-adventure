/**
 * Family saving plans and the pretend exchange bank. The stock exchange itself is in ./market.
 * Every helper returns a new save and does not mutate the one it was given.
 * Rates stay on the device: no network calls, no real money.
 */
import type {
  CashOutRecord,
  FxCurrency,
  FxSettings,
  SaveState,
  SavingDeposit,
  SavingPlan,
} from '../types';
import { marketWaits, syncMarket } from './market/broker';
import { dayOf, dayStartUtc, tickAt } from './market/engine';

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

/** The exchange's own calendar day, so neither the iPad's date nor its time zone picks the rate. */
const bankDay = (ms: number): string => new Date(dayStartUtc(dayOf(tickAt(ms)))).toISOString().slice(0, 10);

/**
 * The rate follows the market clock, which never goes back. While the iPad's date is behind it, the bank uses the
 * dearer of the two days, so a changed date can never keep a cheap one.
 */
function withTodayFx(save: SaveState, nowMs: number): SaveState {
  const rate = (d: string) => coinsPerUnitForDay(save.market.fx.baseCoinsPerUnit, d);
  let day = bankDay(save.market.clock);
  if (marketWaits(save, nowMs) && rate(bankDay(nowMs)) > rate(day)) day = bankDay(nowMs);
  const todayRate = rate(day);
  if (save.market.fx.lastFxDate === day && save.market.fx.todayRate === todayRate) return save;
  const next = structuredClone(save);
  next.market.fx.todayRate = todayRate;
  next.market.fx.lastFxDate = day;
  return next;
}

/** The exchange brought up to now (dividends, waiting orders, old shares converted), and the bank rate for that day. */
export function ensureDailyMarketOpen(save: SaveState, nowMs: number = Date.now()): SaveState {
  return withTodayFx(syncMarket(save, nowMs), nowMs);
}

function clampInt(n: number, min: number, max: number): number {
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, Math.round(n)));
}

/** The parent chooses every number; there are no defaults. Returns null when one is missing or out of range. */
export function addPlan(save: SaveState, plan: Pick<SavingPlan, 'title' | 'coins' | 'days' | 'bonus'>): SaveState | null {
  const inRange = (n: number, max: number) => Number.isInteger(n) && n >= 1 && n <= max;
  if (!plan.title.trim() || !inRange(plan.coins, 100_000) || !inRange(plan.days, 365) || !inRange(plan.bonus, 100_000)) return null;
  const next = structuredClone(save);
  const id = `plan-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e9).toString(36)}`;
  next.market.plans = [...next.market.plans, { ...plan, title: plan.title.trim().slice(0, 60), id, active: true }].slice(-8);
  next.market.retiredOffers = [];
  return next;
}

export function togglePlan(save: SaveState, id: string): SaveState {
  const next = structuredClone(save);
  const plan = next.market.plans.find((p) => p.id === id);
  if (!plan) return save;
  plan.active = !plan.active;
  return next;
}

export const planIsOpen = (save: SaveState, plan: SavingPlan): boolean =>
  plan.active && !save.portfolio.claimedOfferIds.includes(plan.id);

export function startSaving(save: SaveState, planId: string): SaveState | null {
  const plan = save.market.plans.find((p) => p.id === planId);
  if (!plan || !planIsOpen(save, plan) || save.coins < plan.coins) return null;
  const next = structuredClone(save);
  const start = save.market.clock;
  next.coins -= plan.coins;
  next.portfolio.deposits.push({ planId, title: plan.title, coins: plan.coins, bonus: plan.bonus, start, due: start + plan.days * DAY_MS });
  next.portfolio.claimedOfferIds = [...next.portfolio.claimedOfferIds, planId].slice(-30);
  return next;
}

export const isDue = (save: SaveState, deposit: SavingDeposit): boolean => save.market.clock >= deposit.due;

/** Ends one saving: coins plus bonus once the days are over, just the coins before that (and the plan opens again). */
export function endSaving(save: SaveState, planId: string): { save: SaveState; paid: number } | null {
  const deposit = save.portfolio.deposits.find((d) => d.planId === planId);
  if (!deposit) return null;
  const due = isDue(save, deposit);
  const paid = deposit.coins + (due ? deposit.bonus : 0);
  const next = structuredClone(save);
  next.portfolio.deposits = next.portfolio.deposits.filter((d) => d.planId !== planId);
  if (!due) next.portfolio.claimedOfferIds = next.portfolio.claimedOfferIds.filter((id) => id !== planId);
  next.coins += paid;
  return { save: next, paid };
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
    advice: isGoodDay ? 'Better rate than usual today.' : 'Dearer rate than usual today.',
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
    const day = fx.lastFxDate || bankDay(save.market.clock);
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
