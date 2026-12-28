import type {
  ActiveContract,
  AdventureStep,
  AnswerTally,
  CashOutRecord,
  ChestRarity,
  ContractProgress,
  CoopMode,
  CoopProgress,
  CustomCouponDef,
  DailyPuzzleLog,
  DayMarks,
  Equipped,
  FactoryProgress,
  FusedPetDef,
  FxCurrency,
  FxSettings,
  HeroId,
  JobKind,
  JobOffer,
  LearningLog,
  LibraryBookRecord,
  LibraryProgress,
  LibraryShelf,
  LimitOrder,
  MarketState,
  MaterialId,
  MiniGameId,
  MiniGameProgress,
  OfferBet,
  OutfitPreset,
  PetGrowthRecord,
  PetProgress,
  PortfolioState,
  QuestionItem,
  SantaLog,
  SantaStep,
  SavingDeposit,
  SavingPlan,
  SaveState,
  SessionLog,
  SisterCheer,
  SpeedMultiplier,
  StageResult,
  StallListing,
  StockHolding,
  TopicRecord,
  TradeRecord,
} from './types';
import { keepDays, KEEP_DAYS, markOf } from './dayMarks';
import { GUEST_IDS, isGuest, YEAR5_ISLAND } from './guests';
import { rightOnTwoDays, trimOkDays } from './learning';
import { allDays, logAt } from './minigames/award';
import { defaultHome, withCare } from './pets/care.ts';
import { localDateKey } from './rewards';
import { defaultTown, readTown } from './town/town.ts';

const STORAGE_KEY = 'marble_island_run_save_v1';
const PLAYABLE_PREVIEW_AGES = new Set([6, 7, 8, 9, YEAR5_ISLAND]);
const VALID_SPEEDS: readonly SpeedMultiplier[] = [1, 1.5, 2, 3];

function defaultReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function normalizeSpeed(val: unknown, fallbackSlowPace?: boolean): SpeedMultiplier {
  if (typeof val === 'number' && (VALID_SPEEDS as readonly number[]).includes(val)) {
    return val as SpeedMultiplier;
  }
  return fallbackSlowPace === false ? 1.5 : 1;
}

function normalizeHero(val: unknown): HeroId {
  return HEROES.includes(val as HeroId) ? (val as HeroId) : 'smarthog';
}

type ProfileKey =
  | 'stageStars'
  | 'stickers'
  | 'missedByIsland'
  | 'coins'
  | 'xp'
  | 'streakDays'
  | 'lastCheckIn'
  | 'dayMarks'
  | 'chests'
  | 'owned'
  | 'equipped'
  | 'training'
  | 'coupons'
  | 'presets'
  | 'wishlistId'
  | 'miniGames'
  | 'factory'
  | 'portfolio'
  | 'contracts'
  | 'pets'
  | 'town'
  | 'learning'
  | 'variantsShown'
  | 'library'
  | 'adventure'
  | 'santa';
type HeroProfile = Pick<SaveState, ProfileKey>;
type Settings = Omit<SaveState, ProfileKey>;
interface StoredSave extends Partial<Settings> {
  /** Written by writeStored; missing in saves from before 2026-12-25 */
  saveVersion?: number;
  profiles?: Partial<Record<HeroId, Partial<HeroProfile>>>;
  // v1 (pre-profiles) flat progress, migrated on first load
  stageStars?: Record<string, number>;
  stickers?: string[];
  missedByIsland?: Record<string, string[]>;
}

const HEROES: HeroId[] = ['smarthog', 'marble', ...GUEST_IDS];
const CHEST_RARITIES: ChestRarity[] = ['wood', 'silver', 'gold'];
export const MINI_GAME_IDS: MiniGameId[] = ['wordwheel', 'starstruck', 'sudoku', 'jigsaw', 'tangram', 'coder', 'balance', 'rhythm'];
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export const MATERIAL_IDS: readonly MaterialId[] = ['wood', 'shell', 'crystal', 'silk', 'honey', 'spark', 'starlight', 'platinum'];
/**
 * Keys that saves from before the Island Exchange use for shares, never shown to anyone. Removing one would lose a
 * child's old shares. `price` is the old starting price, `sym` the made-up company those shares become.
 */
export const OLD_SHARES: Readonly<Record<string, { price: number; sym: string }>> = {
  AAPL: { price: 48, sym: 'QUIL' },
  DIS: { price: 36, sym: 'MGAT' },
  NTDOY: { price: 42, sym: 'PXMS' },
  LEGO: { price: 32, sym: 'CLVB' },
  TSLA: { price: 54, sym: 'VLTP' },
  GOOG: { price: 45, sym: 'WOBL' },
  MARS: { price: 25, sym: 'HSPK' },
  PIRATE: { price: 18, sym: 'FTHM' },
};
const FX_CURRENCIES: FxCurrency[] = ['AUD', 'USD', 'CNY'];
const JOB_KINDS: JobKind[] = ['craft', 'deliver_mat', 'clear_stages', 'workshop_levels', 'real_chore'];

function clampInt(v: unknown, min = 0, max = 1_000_000): number {
  const n = Math.floor(Number(v));
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, n));
}

function defaultFactory(): FactoryProgress {
  return {
    materials: {},
    craftedBag: {},
    totalCrafted: 0,
    totalSold: 0,
    totalSalesCoins: 0,
    lastDailyGatherDate: '',
    dailyDropDate: '',
    dailyDropCount: 0,
    platinumClaimedAges: [],
    perfectMilestonesClaimed: 0,
  };
}

function normalizeFactory(raw: unknown): FactoryProgress {
  const base = defaultFactory();
  if (!raw || typeof raw !== 'object') return base;
  const src = raw as Partial<FactoryProgress>;
  if (src.materials && typeof src.materials === 'object') {
    for (const id of MATERIAL_IDS) {
      const amt = clampInt(src.materials[id]);
      if (amt > 0) base.materials[id] = amt;
    }
  }
  if (src.craftedBag && typeof src.craftedBag === 'object') {
    for (const [k, v] of Object.entries(src.craftedBag)) {
      if (typeof k === 'string' && k) {
        const amt = clampInt(v);
        if (amt > 0) base.craftedBag[k] = amt;
      }
    }
  }
  return {
    ...base,
    totalCrafted: clampInt(src.totalCrafted),
    totalSold: clampInt(src.totalSold),
    totalSalesCoins: clampInt(src.totalSalesCoins),
    lastDailyGatherDate:
      typeof src.lastDailyGatherDate === 'string' && DATE_RE.test(src.lastDailyGatherDate)
        ? src.lastDailyGatherDate
        : '',
    dailyDropDate:
      typeof src.dailyDropDate === 'string' && DATE_RE.test(src.dailyDropDate)
        ? src.dailyDropDate
        : '',
    dailyDropCount: clampInt(src.dailyDropCount, 0, 100),
    platinumClaimedAges: Array.isArray(src.platinumClaimedAges)
      ? Array.from(
          new Set(
            src.platinumClaimedAges
              .map((a) => Math.floor(Number(a)))
              .filter((a) => PLAYABLE_PREVIEW_AGES.has(a))
          )
        )
      : [],
    perfectMilestonesClaimed: clampInt(src.perfectMilestonesClaimed, 0, 100),
  };
}

function defaultPortfolio(): PortfolioState {
  return {
    holdings: {},
    realizedPnl: 0,
    cents: 0,
    positions: {},
    orders: [],
    trades: [],
    watch: [],
    theme: '',
    settledTo: 0,
    offerHistory: [],
    claimedOfferIds: [],
    deposits: [],
  };
}

const TICKER_RE = /^[A-Z0-9]{2,6}$/;
const MAX_CENTS = Number.MAX_SAFE_INTEGER;

function normalizeOrder(o: LimitOrder): LimitOrder | null {
  if (!o || !TICKER_RE.test(o.sym) || (o.side !== 'buy' && o.side !== 'sell')) return null;
  const [qty, limit] = [clampInt(o.qty), clampInt(o.limit, 0, MAX_CENTS)];
  if (qty < 1 || limit < 1) return null;
  return { id: clampInt(o.id, 1), side: o.side, sym: o.sym, qty, limit, at: clampInt(o.at, 0, MAX_CENTS) };
}

function normalizeTrade(t: TradeRecord): TradeRecord | null {
  if (!t || !TICKER_RE.test(t.sym) || !['buy', 'sell', 'dividend', 'convert'].includes(t.kind)) return null;
  return {
    at: clampInt(t.at, 0, MAX_CENTS),
    kind: t.kind,
    sym: t.sym,
    qty: clampInt(t.qty),
    px: clampInt(t.px, 0, MAX_CENTS),
    amt: clampInt(t.amt, 0, MAX_CENTS),
    basis: clampInt(t.basis, 0, MAX_CENTS),
    ...(t.limit ? { limit: true as const } : {}),
    ...(t.old ? { old: clampInt(t.old) } : {}),
  };
}

function normalizeDeposit(d: SavingDeposit): SavingDeposit | null {
  if (!d || typeof d.planId !== 'string' || clampInt(d.coins) < 1) return null;
  return {
    planId: d.planId,
    title: typeof d.title === 'string' ? d.title.slice(0, 60) : '',
    coins: clampInt(d.coins),
    bonus: clampInt(d.bonus),
    start: clampInt(d.start, 0, MAX_CENTS),
    due: clampInt(d.due, 0, MAX_CENTS),
  };
}

function normalizePortfolio(raw: unknown): PortfolioState {
  const base = defaultPortfolio();
  if (!raw || typeof raw !== 'object') return base;
  const src = raw as Partial<PortfolioState>;
  if (src.holdings && typeof src.holdings === 'object') {
    for (const id of Object.keys(OLD_SHARES)) {
      const h = src.holdings[id] as Partial<StockHolding> | undefined;
      if (!h || typeof h !== 'object') continue;
      const shares = clampInt(h.shares);
      if (shares > 0) {
        const avgCost = Math.max(0, Math.round((Number(h.avgCost) || 0) * 100) / 100);
        base.holdings[id] = { shares, avgCost };
      }
    }
  }
  const pnl = Number(src.realizedPnl);
  const offerHistory: OfferBet[] = Array.isArray(src.offerHistory)
    ? src.offerHistory
        .filter(
          (o): o is OfferBet =>
            Boolean(o) &&
            typeof o.offerId === 'string' &&
            typeof o.title === 'string' &&
            Number.isFinite(Number(o.invested))
        )
        .slice(-10)
        .map((o) => ({
          offerId: o.offerId,
          title: o.title.slice(0, 60),
          invested: clampInt(o.invested),
          settledAt: clampInt(o.settledAt, 0, Number.MAX_SAFE_INTEGER),
          returned: clampInt(o.returned),
          won: Boolean(o.won),
        }))
    : [];
  const claimedOfferIds = Array.isArray(src.claimedOfferIds)
    ? Array.from(new Set(src.claimedOfferIds.filter((x): x is string => typeof x === 'string' && x.length > 0))).slice(-30)
    : [];
  if (src.positions && typeof src.positions === 'object') {
    for (const [sym, p] of Object.entries(src.positions)) {
      const shares = clampInt(p?.shares, 0, MAX_CENTS);
      if (TICKER_RE.test(sym) && shares > 0) base.positions[sym] = { shares, cost: clampInt(p.cost, 0, MAX_CENTS) };
    }
  }
  const list = <T>(v: T[] | undefined): T[] => (Array.isArray(v) ? v : []);
  return {
    holdings: base.holdings,
    realizedPnl: Number.isFinite(pnl) ? Math.round(pnl * 100) / 100 : 0,
    cents: clampInt(src.cents, 0, 99),
    positions: base.positions,
    orders: list(src.orders).map(normalizeOrder).filter((o) => o !== null),
    trades: list(src.trades).map(normalizeTrade).filter((t) => t !== null),
    watch: [...new Set(list(src.watch).filter((s) => typeof s === 'string' && TICKER_RE.test(s)))],
    theme: src.theme === 'light' || src.theme === 'dark' ? src.theme : '',
    settledTo: clampInt(src.settledTo, 0, MAX_CENTS),
    offerHistory,
    claimedOfferIds,
    deposits: list(src.deposits).map(normalizeDeposit).filter((d) => d !== null),
  };
}

function defaultContracts(): ContractProgress {
  return {
    active: [],
    history: [],
    creditScore: 80,
    completedCount: 0,
    breachedCount: 0,
  };
}

function normalizeActiveContract(raw: unknown): ActiveContract | null {
  if (!raw || typeof raw !== 'object') return null;
  const c = raw as Partial<ActiveContract>;
  if (
    typeof c.contractId !== 'string' ||
    typeof c.jobId !== 'string' ||
    typeof c.title !== 'string' ||
    !JOB_KINDS.includes(c.kind as JobKind)
  ) {
    return null;
  }
  const status = c.status === 'completed' || c.status === 'breached' ? c.status : 'active';
  return {
    contractId: c.contractId,
    jobId: c.jobId,
    title: c.title.slice(0, 80),
    emoji: typeof c.emoji === 'string' ? c.emoji : '📜',
    standard: typeof c.standard === 'string' ? c.standard.slice(0, 140) : '',
    kind: c.kind as JobKind,
    ...(typeof c.targetId === 'string' && c.targetId ? { targetId: c.targetId } : {}),
    targetCount: clampInt(c.targetCount, 1, 999),
    progress: clampInt(c.progress, 0, 999),
    rewardCoins: clampInt(c.rewardCoins),
    depositCoins: clampInt(c.depositCoins),
    signedAt: clampInt(c.signedAt, 0, Number.MAX_SAFE_INTEGER),
    deadlineAt: clampInt(c.deadlineAt, 0, Number.MAX_SAFE_INTEGER),
    status,
    ...(Number.isFinite(Number(c.resolvedAt)) ? { resolvedAt: clampInt(c.resolvedAt, 0, Number.MAX_SAFE_INTEGER) } : {}),
    source: c.source === 'parent' ? 'parent' : 'island',
  };
}

function normalizeContracts(raw: unknown): ContractProgress {
  const base = defaultContracts();
  if (!raw || typeof raw !== 'object') return base;
  const src = raw as Partial<ContractProgress>;
  const active = Array.isArray(src.active)
    ? src.active.map(normalizeActiveContract).filter((c): c is ActiveContract => c !== null && c.status === 'active').slice(0, 3)
    : [];
  const history = Array.isArray(src.history)
    ? src.history.map(normalizeActiveContract).filter((c): c is ActiveContract => c !== null).slice(-30)
    : [];
  const scoreRaw = Number(src.creditScore);
  return {
    active,
    history,
    creditScore: Number.isFinite(scoreRaw) ? Math.max(0, Math.min(100, Math.round(scoreRaw))) : 80,
    completedCount: clampInt(src.completedCount),
    breachedCount: clampInt(src.breachedCount),
  };
}

function defaultPets(): PetProgress {
  return { growth: {}, fused: [], treats: {}, home: defaultHome(), diary: [] };
}

function normalizePets(raw: unknown): PetProgress {
  const base = defaultPets();
  if (!raw || typeof raw !== 'object') return base;
  const src = raw as Partial<PetProgress>;
  if (src.growth && typeof src.growth === 'object') {
    let count = 0;
    for (const [id, rec] of Object.entries(src.growth)) {
      if (count >= 200) break;
      if (!id || !rec || typeof rec !== 'object') continue;
      const g = rec as Partial<PetGrowthRecord>;
      base.growth[id] = {
        xp: clampInt(g.xp),
        fedToday: clampInt(g.fedToday, 0, 50),
        bond: clampInt(g.bond, 0, 100),
        lastFedDate: typeof g.lastFedDate === 'string' && DATE_RE.test(g.lastFedDate) ? g.lastFedDate : '',
      };
      count++;
    }
  }
  if (Array.isArray(src.fused)) {
    base.fused = src.fused
      .filter(
        (f): f is FusedPetDef =>
          Boolean(f) &&
          typeof f.id === 'string' &&
          f.id.length > 0 &&
          typeof f.name === 'string' &&
          f.name.length > 0 &&
          typeof f.emoji === 'string' &&
          Array.isArray(f.parents) &&
          f.parents.length === 2 &&
          typeof f.parents[0] === 'string' &&
          typeof f.parents[1] === 'string'
      )
      .slice(0, 12)
      .map((f) => ({
        id: f.id,
        name: f.name.slice(0, 48),
        emoji: f.emoji.slice(0, 12),
        parents: [f.parents[0], f.parents[1]] as [string, string],
        tier: 'mythic' as const,
        createdAt: clampInt(f.createdAt, 0, Number.MAX_SAFE_INTEGER),
        colorA: typeof f.colorA === 'string' && f.colorA ? f.colorA.slice(0, 24) : '#7dd3fc',
        colorB: typeof f.colorB === 'string' && f.colorB ? f.colorB.slice(0, 24) : '#fde047',
        blurb: typeof f.blurb === 'string' ? f.blurb.slice(0, 120) : '',
      }));
  }
  if (src.treats && typeof src.treats === 'object') {
    let count = 0;
    for (const [k, v] of Object.entries(src.treats)) {
      if (count >= 20) break;
      if (!k) continue;
      const amt = clampInt(v);
      if (amt > 0) {
        base.treats[k] = amt;
        count++;
      }
    }
  }
  return base;
}

const DEVICE_ID_RE = /^[0-9a-f]{8}$/;
const LIBRARY_SHELVES: LibraryShelf[] = ['want', 'reading', 'done'];
const MAX_TOPIC_DAYS = 5;
/** Days of answer tallies kept per device (about two years) */
const MAX_DAILY_DAYS = 730;

/** Used until the first save persists it; getRandomValues also works on plain-http LAN previews. */
const NEW_DEVICE_ID = Array.from(crypto.getRandomValues(new Uint8Array(4)), (b) =>
  b.toString(16).padStart(2, '0')
).join('');

function isRecord(v: unknown): v is Record<string, unknown> {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}

function normalizeDays(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return Array.from(new Set(raw.filter((d): d is string => typeof d === 'string' && DATE_RE.test(d)))).sort();
}

function defaultLearning(): LearningLog {
  return { daily: {}, topics: {} };
}

function normalizeLearning(raw: unknown): LearningLog {
  const base = defaultLearning();
  if (!isRecord(raw)) return base;
  if (isRecord(raw.daily)) {
    for (const [deviceId, days] of Object.entries(raw.daily)) {
      if (!DEVICE_ID_RE.test(deviceId) || !isRecord(days)) continue;
      const kept: Record<string, Record<string, AnswerTally>> = {};
      for (const day of normalizeDays(Object.keys(days)).slice(-MAX_DAILY_DAYS)) {
        const subjects = days[day];
        if (!isRecord(subjects)) continue;
        const tallies: Record<string, AnswerTally> = {};
        for (const [subject, tally] of Object.entries(subjects)) {
          if (!Array.isArray(tally)) continue;
          const ok = clampInt(tally[0]);
          const bad = clampInt(tally[1]);
          if (ok + bad > 0) tallies[subject.slice(0, 40)] = [ok, bad];
        }
        if (Object.keys(tallies).length > 0) kept[day] = tallies;
      }
      if (Object.keys(kept).length > 0) base.daily[deviceId] = kept;
    }
  }
  if (isRecord(raw.topics)) {
    for (const [topicId, rec] of Object.entries(raw.topics)) {
      if (!isRecord(rec)) continue;
      const r = rec as Partial<TopicRecord>;
      const okDays = normalizeDays(r.okDays);
      const versions = isRecord(r.okVariants) ? r.okVariants : {};
      const okVariants = Object.fromEntries(
        okDays.flatMap((day) => {
          const list = normalizeVersions(versions[day]);
          return list.length > 0 ? [[day, list]] : [];
        })
      );
      base.topics[topicId] = trimOkDays(
        {
          age: clampInt(r.age, 0, 99),
          at: clampInt(r.at, 0, Number.MAX_SAFE_INTEGER),
          ok: r.ok === true,
          okDays,
          badDays: normalizeDays(r.badDays).slice(-MAX_TOPIC_DAYS),
          okVariants,
        },
        MAX_TOPIC_DAYS
      );
    }
  }
  return base;
}

function normalizeVersions(raw: unknown): number[] {
  if (!Array.isArray(raw)) return [];
  return [...new Set(raw.filter((v): v is number => Number.isInteger(v) && v >= 0 && v < 100))].sort((a, b) => a - b);
}

function normalizeShown(raw: unknown): SaveState['variantsShown'] {
  if (!isRecord(raw)) return {};
  return Object.fromEntries(
    Object.entries(raw).flatMap(([id, v]) =>
      Array.isArray(v) && normalizeVersions([v[0]]).length > 0
        ? [[id, [v[0], clampInt(v[1], 0, Number.MAX_SAFE_INTEGER)] as [number, number]]]
        : []
    )
  );
}

function defaultLibrary(): LibraryProgress {
  return { books: {}, readDays: [], timer: { date: '', seconds: 0 } };
}

function normalizeLibrary(raw: unknown): LibraryProgress {
  const base = defaultLibrary();
  if (!isRecord(raw)) return base;
  if (isRecord(raw.books)) {
    for (const [bookId, b] of Object.entries(raw.books)) {
      if (!isRecord(b) || !LIBRARY_SHELVES.includes(b.shelf as LibraryShelf)) continue;
      base.books[bookId] = {
        shelf: b.shelf as LibraryShelf,
        ...(b.page !== undefined ? { page: clampInt(b.page, 0, 100_000) } : {}),
        ...(typeof b.finishedOn === 'string' && DATE_RE.test(b.finishedOn) ? { finishedOn: b.finishedOn } : {}),
        at: clampInt(b.at, 0, Number.MAX_SAFE_INTEGER),
      };
    }
  }
  base.readDays = normalizeDays(raw.readDays);
  if (isRecord(raw.timer) && typeof raw.timer.date === 'string' && DATE_RE.test(raw.timer.date)) {
    base.timer = { date: raw.timer.date, seconds: clampInt(raw.timer.seconds, 0, 86_400) };
  }
  return base;
}

const ADVENTURE_STEPS: AdventureStep[] = ['run', 'read', 'share'];

const DAILY_SLOTS = [0, 1, 2];
/** The challenge is gone; the record of who did it stays in the save */
const SANTA_STEPS: SantaStep[] = ['quiz', 'run', 'read', 'game'];

function normalizeDayLog<Step extends string | number>(raw: unknown, steps: Step[]): { date: string; done: Step[] } {
  if (!isRecord(raw) || typeof raw.date !== 'string' || !DATE_RE.test(raw.date)) return { date: '', done: [] };
  const done = Array.isArray(raw.done) ? raw.done : [];
  return { date: raw.date, done: steps.filter((step) => done.includes(step)) };
}

/** Days from before the last one. The order is kept: the day used last is at the end. */
function normalizePuzzleLog(raw: unknown): DailyPuzzleLog {
  const { date, done } = normalizeDayLog(raw, DAILY_SLOTS);
  const past = isRecord(raw) && isRecord(raw.past) ? raw.past : {};
  const days = Object.keys(past).map((day) => normalizeDayLog({ date: day, done: past[day] }, DAILY_SLOTS));
  return logAt(date, { ...Object.fromEntries(days.filter((d) => d.date).map((d) => [d.date, d.done])), [date]: done });
}

/** Older saves only know the last day of each gift; it goes in front, so it is the first to be forgotten. */
function normalizeDayMarks(raw: unknown, lastDays: Array<[date: string, what: string, amount: number]>): DayMarks {
  const marks: DayMarks = {};
  for (const [date] of lastDays) if (date) marks[date] = {};
  for (const [date, day] of Object.entries(isRecord(raw) ? raw : {})) {
    if (!DATE_RE.test(date) || !isRecord(day)) continue;
    delete marks[date];
    marks[date] = Object.fromEntries(Object.entries(day).map(([what, n]) => [what, clampInt(n)]).filter(([, n]) => n));
  }
  for (const [date, what, amount] of lastDays) {
    if (date && amount > markOf(marks, date, what)) marks[date][what] = amount;
  }
  return keepDays(marks);
}

function defaultFx(): FxSettings {
  return {
    currency: 'AUD',
    baseCoinsPerUnit: 100,
    todayRate: 100,
    spreadPct: 8,
    lastFxDate: '',
  };
}

function defaultMarket(): MarketState {
  return {
    quotes: {},
    clock: 0,
    fx: defaultFx(),
    plans: [],
    retiredOffers: [],
    cashOuts: [],
  };
}

function normalizeMarket(raw: unknown): MarketState {
  const base = defaultMarket();
  if (!raw || typeof raw !== 'object') return base;
  const src = raw as Partial<MarketState>;
  if (src.quotes && typeof src.quotes === 'object') {
    for (const id of Object.keys(OLD_SHARES)) {
      const q = src.quotes[id];
      if (!q || typeof q !== 'object') continue;
      base.quotes[id] = { price: clampInt(q.price, 0, 100_000), ...(q.busted ? { busted: true } : {}) };
    }
  }
  const fxSrc = src.fx;
  const fx: FxSettings =
    fxSrc && typeof fxSrc === 'object'
      ? {
          currency: FX_CURRENCIES.includes(fxSrc.currency as FxCurrency) ? (fxSrc.currency as FxCurrency) : 'AUD',
          baseCoinsPerUnit: clampInt(fxSrc.baseCoinsPerUnit, 1, 10_000) || 100,
          todayRate: clampInt(fxSrc.todayRate, 1, 10_000) || 100,
          spreadPct: clampInt(fxSrc.spreadPct, 0, 30),
          lastFxDate: typeof fxSrc.lastFxDate === 'string' && DATE_RE.test(fxSrc.lastFxDate) ? fxSrc.lastFxDate : '',
        }
      : defaultFx();
  const plans: SavingPlan[] = (Array.isArray(src.plans) ? src.plans : [])
    .filter((p) => p && typeof p.id === 'string' && typeof p.title === 'string' && clampInt(p.coins) > 0 && clampInt(p.days) > 0)
    .slice(-8)
    .map((p) => ({
      id: p.id,
      title: p.title.slice(0, 60),
      coins: clampInt(p.coins, 1, 100_000),
      days: clampInt(p.days, 1, 365),
      bonus: clampInt(p.bonus, 0, 100_000),
      active: Boolean(p.active),
    }));
  // Old win-or-lose offers paid out at once and never held a child's coins, so an open one is only a poster to take down
  const oldOffers = (raw as { parentOffers?: Array<{ title?: unknown; active?: unknown }> }).parentOffers;
  const retiredOffers = (Array.isArray(oldOffers) ? oldOffers.filter((o) => o?.active).map((o) => o.title) : (src.retiredOffers ?? []))
    .filter((title): title is string => typeof title === 'string')
    .map((title) => title.slice(0, 60));
  const cashOuts: CashOutRecord[] = Array.isArray(src.cashOuts)
    ? src.cashOuts
        .filter((c): c is CashOutRecord => Boolean(c) && typeof c.id === 'string' && HEROES.includes(c.heroId))
        .slice(-20)
        .map((c) => ({
          id: c.id,
          heroId: c.heroId,
          coinsSpent: clampInt(c.coinsSpent),
          realAmount: Math.max(0, Math.round((Number(c.realAmount) || 0) * 100) / 100),
          currency: FX_CURRENCIES.includes(c.currency as FxCurrency) ? (c.currency as FxCurrency) : 'AUD',
          rateUsed: clampInt(c.rateUsed, 1, 10_000) || 100,
          at: clampInt(c.at, 0, Number.MAX_SAFE_INTEGER),
        }))
    : [];
  return {
    quotes: base.quotes,
    clock: clampInt(src.clock, 0, MAX_CENTS),
    fx,
    plans,
    retiredOffers,
    cashOuts,
  };
}

function normalizeStallListings(raw: unknown): StallListing[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (l): l is StallListing =>
        Boolean(l) &&
        typeof l.id === 'string' &&
        HEROES.includes(l.seller) &&
        typeof l.recipeId === 'string' &&
        l.recipeId.length > 0
    )
    .slice(-30)
    .map((l) => {
      const soldTo =
        l.soldTo === 'npc' || l.soldTo === 'parent' || HEROES.includes(l.soldTo as HeroId)
          ? l.soldTo
          : undefined;
      return {
        id: l.id,
        seller: l.seller,
        recipeId: l.recipeId,
        askPrice: clampInt(l.askPrice, 1, 100_000),
        fairPrice: clampInt(l.fairPrice, 1, 100_000),
        listedAt: clampInt(l.listedAt, 0, Number.MAX_SAFE_INTEGER),
        ...(soldTo ? { soldTo } : {}),
        ...(Number.isFinite(Number(l.soldAt)) ? { soldAt: clampInt(l.soldAt, 0, Number.MAX_SAFE_INTEGER) } : {}),
        ...(Number.isFinite(Number(l.soldPrice)) ? { soldPrice: clampInt(l.soldPrice, 0, 100_000) } : {}),
      };
    });
}

function normalizeJobBoard(raw: unknown): JobOffer[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (j): j is JobOffer =>
        Boolean(j) &&
        typeof j.id === 'string' &&
        typeof j.title === 'string' &&
        JOB_KINDS.includes(j.kind as JobKind)
    )
    .slice(-16)
    .map((j) => ({
      id: j.id,
      title: j.title.slice(0, 80),
      emoji: typeof j.emoji === 'string' ? j.emoji : '📋',
      standard: typeof j.standard === 'string' ? j.standard.slice(0, 140) : '',
      kind: j.kind as JobKind,
      ...(typeof j.targetId === 'string' && j.targetId ? { targetId: j.targetId } : {}),
      targetCount: clampInt(j.targetCount, 1, 999),
      durationHours: clampInt(j.durationHours, 1, 720) || 24,
      rewardCoins: clampInt(j.rewardCoins),
      depositCoins: clampInt(j.depositCoins),
      source: j.source === 'parent' ? 'parent' : 'island',
      scheduledDate: typeof j.scheduledDate === 'string' && DATE_RE.test(j.scheduledDate) ? j.scheduledDate : '',
      active: Boolean(j.active),
    }));
}

function defaultMiniGames(): MiniGameProgress {
  return { starsByGame: {}, levelsDone: {}, lastDailyCoins: {}, daily: {} };
}

function defaultCoop(): CoopProgress {
  return {
    sisterStars: 0,
    twinDashClears: 0,
    picnicClears: 0,
    teamChestCount: 0,
    lastDailyCoopDate: '',
    daily: {},
    lastTeamChestDate: '',
    teamChestDays: [],
    cheers: [],
  };
}

function defaultTodaySummary(): SessionLog {
  return {
    date: '',
    stagesCleared: 0,
    miniGamesPlayed: 0,
    coopPlayed: 0,
    factsLearned: [],
  };
}

function normalizeEquipped(raw: Partial<Equipped> | undefined, ownedSet: Set<string>): Equipped {
  const keep = (id: unknown) => (typeof id === 'string' && ownedSet.has(id) ? id : undefined);
  const eq = raw ?? {};
  return {
    wand: keep(eq.wand) ?? 'wand_star',
    skin: keep(eq.skin) ?? 'skin_classic',
    hat: keep(eq.hat),
    shield: keep(eq.shield),
    pet: keep(eq.pet),
    hair: keep(eq.hair),
    glasses: keep(eq.glasses),
    makeup: keep(eq.makeup),
    cape: keep(eq.cape),
    shoes: keep(eq.shoes),
  };
}

function normalizeMiniGames(raw: unknown): MiniGameProgress {
  const base = defaultMiniGames();
  if (!raw || typeof raw !== 'object') return base;
  const src = raw as Partial<MiniGameProgress>;
  for (const id of MINI_GAME_IDS) {
    const stars = Number(src.starsByGame?.[id]);
    if (Number.isFinite(stars) && stars > 0) base.starsByGame[id] = Math.floor(stars);
    const done = src.levelsDone?.[id];
    if (Array.isArray(done)) {
      base.levelsDone[id] = Array.from(
        new Set(done.filter((n): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 0).map(Math.floor))
      );
    }
    const day = src.lastDailyCoins?.[id];
    if (typeof day === 'string' && DATE_RE.test(day)) base.lastDailyCoins[id] = day;
    const daily = src.daily?.[id];
    if (daily) base.daily[id] = normalizePuzzleLog(daily);
  }
  return base;
}

function normalizeCustomCoupons(raw: unknown): CustomCouponDef[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (c): c is CustomCouponDef =>
        Boolean(c) &&
        typeof c.id === 'string' &&
        typeof c.emoji === 'string' &&
        typeof c.title === 'string' &&
        typeof c.detail === 'string' &&
        Number.isFinite(Number(c.price))
    )
    .map((c) => ({
      id: c.id,
      emoji: c.emoji,
      title: c.title,
      detail: c.detail,
      price: Math.max(1, Math.floor(Number(c.price))),
    }));
}

const COOP_MODES: CoopMode[] = ['bridgeDash', 'picnicExpress'];

function normalizeCoop(raw: unknown): CoopProgress {
  const base = defaultCoop();
  if (!raw || typeof raw !== 'object') return base;
  const src = raw as Partial<CoopProgress>;
  const count = (v: unknown) => Math.max(0, Math.floor(Number(v) || 0));
  const cheers: SisterCheer[] = Array.isArray(src.cheers)
    ? src.cheers
        .filter(
          (ch): ch is SisterCheer =>
            Boolean(ch) &&
            HEROES.includes(ch.from) &&
            HEROES.includes(ch.to) &&
            typeof ch.sticker === 'string' &&
            typeof ch.message === 'string' &&
            typeof ch.date === 'string'
        )
        .slice(-30)
        .map((ch) => ({
          from: ch.from,
          to: ch.to,
          sticker: ch.sticker,
          message: ch.message,
          date: ch.date,
          ...(typeof ch.seen === 'boolean' ? { seen: ch.seen } : {}),
        }))
    : [];
  return {
    sisterStars: count(src.sisterStars),
    twinDashClears: count(src.twinDashClears),
    picnicClears: count(src.picnicClears),
    teamChestCount: count(src.teamChestCount),
    lastDailyCoopDate:
      typeof src.lastDailyCoopDate === 'string' && DATE_RE.test(src.lastDailyCoopDate)
        ? src.lastDailyCoopDate
        : '',
    daily: Object.fromEntries(
      COOP_MODES.filter((mode) => src.daily?.[mode]).map((mode) => [mode, normalizePuzzleLog(src.daily?.[mode])])
    ),
    lastTeamChestDate:
      typeof src.lastTeamChestDate === 'string' && DATE_RE.test(src.lastTeamChestDate)
        ? src.lastTeamChestDate
        : '',
    // A save from before the list only knows the last day
    teamChestDays: (Array.isArray(src.teamChestDays) ? src.teamChestDays : [src.lastTeamChestDate])
      .filter((d): d is string => typeof d === 'string' && DATE_RE.test(d))
      .slice(-KEEP_DAYS),
    cheers,
  };
}

function normalizeTodaySummary(raw: unknown): SessionLog {
  const base = defaultTodaySummary();
  if (!raw || typeof raw !== 'object') return base;
  const src = raw as Partial<SessionLog>;
  const count = (v: unknown) => Math.max(0, Math.floor(Number(v) || 0));
  return {
    date: typeof src.date === 'string' && DATE_RE.test(src.date) ? src.date : '',
    stagesCleared: count(src.stagesCleared),
    miniGamesPlayed: count(src.miniGamesPlayed),
    coopPlayed: count(src.coopPlayed),
    factsLearned: Array.isArray(src.factsLearned)
      ? src.factsLearned.filter((f): f is string => typeof f === 'string').slice(-50)
      : [],
  };
}

function defaultProfile(): HeroProfile {
  return {
    stageStars: {},
    stickers: [],
    missedByIsland: {},
    coins: 0,
    xp: 0,
    streakDays: 0,
    lastCheckIn: '',
    dayMarks: {},
    chests: [],
    owned: ['wand_star', 'skin_classic'],
    equipped: { wand: 'wand_star', skin: 'skin_classic' },
    training: { power: 0, heart: 0 },
    coupons: [],
    presets: [],
    wishlistId: undefined,
    miniGames: defaultMiniGames(),
    factory: defaultFactory(),
    portfolio: defaultPortfolio(),
    contracts: defaultContracts(),
    pets: defaultPets(),
    town: defaultTown(),
    learning: defaultLearning(),
    variantsShown: {},
    library: defaultLibrary(),
    adventure: normalizeDayLog(undefined, ADVENTURE_STEPS),
    santa: normalizeDayLog(undefined, SANTA_STEPS),
  };
}

function normalizeProfile(raw: Partial<HeroProfile> | undefined): HeroProfile {
  const base = defaultProfile();
  if (!raw || typeof raw !== 'object') return base;
  const owned = Array.isArray(raw.owned) ? raw.owned.filter((x) => typeof x === 'string') : [];
  const ownedSet = new Set([...base.owned, ...owned]);
  const level = (v: unknown) => Math.max(0, Math.min(4, Math.floor(Number(v) || 0)));
  const presets: OutfitPreset[] = Array.isArray(raw.presets)
    ? raw.presets
        .filter((p): p is OutfitPreset => Boolean(p) && typeof p.name === 'string' && Boolean(p.equipped) && typeof p.equipped === 'object')
        .slice(0, 3)
        .map((p) => ({ name: p.name.trim().slice(0, 24) || 'Look', equipped: normalizeEquipped(p.equipped, ownedSet) }))
    : [];
  const factory = normalizeFactory(raw.factory);
  const pets = withCare(normalizePets(raw.pets), raw.pets, ownedSet);
  const lastCheckIn = typeof raw.lastCheckIn === 'string' && DATE_RE.test(raw.lastCheckIn) ? raw.lastCheckIn : '';
  return {
    stageStars: raw.stageStars && typeof raw.stageStars === 'object' ? { ...raw.stageStars } : {},
    stickers: Array.isArray(raw.stickers) ? [...raw.stickers] : [],
    missedByIsland:
      raw.missedByIsland && typeof raw.missedByIsland === 'object'
        ? Object.fromEntries(
            Object.entries(raw.missedByIsland).map(([k, v]) => [k, Array.isArray(v) ? [...v] : []])
          )
        : {},
    coins: Math.max(0, Math.floor(Number(raw.coins) || 0)),
    xp: Math.max(0, Math.floor(Number(raw.xp) || 0)),
    streakDays: Math.max(0, Math.floor(Number(raw.streakDays) || 0)),
    lastCheckIn,
    dayMarks: normalizeDayMarks(raw.dayMarks, [
      [lastCheckIn, 'checkIn', 1],
      [factory.lastDailyGatherDate, 'basket', 1],
      [factory.dailyDropDate, 'drops', factory.dailyDropCount],
      [pets.home.findDate, 'finds', pets.home.finds],
    ]),
    chests: Array.isArray(raw.chests)
      ? raw.chests.filter((c): c is ChestRarity => CHEST_RARITIES.includes(c as ChestRarity))
      : [],
    owned: [...ownedSet],
    equipped: normalizeEquipped(raw.equipped, ownedSet),
    training: { power: level(raw.training?.power), heart: level(raw.training?.heart) },
    coupons: Array.isArray(raw.coupons)
      ? raw.coupons.filter((c) => c && typeof c.couponId === 'string' && typeof c.boughtAt === 'number')
      : [],
    presets,
    wishlistId: typeof raw.wishlistId === 'string' && raw.wishlistId ? raw.wishlistId : undefined,
    miniGames: normalizeMiniGames(raw.miniGames),
    factory,
    portfolio: normalizePortfolio(raw.portfolio),
    contracts: normalizeContracts(raw.contracts),
    pets,
    town: readTown(raw.town),
    learning: normalizeLearning(raw.learning),
    variantsShown: normalizeShown(raw.variantsShown),
    library: normalizeLibrary(raw.library),
    adventure: normalizeDayLog(raw.adventure, ADVENTURE_STEPS),
    santa: normalizeDayLog(raw.santa, SANTA_STEPS),
  };
}

function defaultSettings(): Settings {
  return {
    teacherUnlockAll: false,
    muted: false,
    reducedMotion: defaultReducedMotion(),
    slowPace: true,
    speedMultiplier: 1,
    heroId: 'smarthog',
    parentPin: '',
    pinForgotAt: 0,
    deviceId: NEW_DEVICE_ID,
    lastMergedOn: '',
    customCoupons: [],
    disabledCouponIds: [],
    enabledCouponIds: [],
    sessionGoalMin: 25,
    coop: defaultCoop(),
    todaySummary: defaultTodaySummary(),
    stallListings: [],
    market: defaultMarket(),
    jobBoard: [],
  };
}

/**
 * Raise this by one in every release that adds a save field. An older page then only reads the save and
 * asks for a refresh; without that it would write the save back without the fields it does not know.
 * Not for a field that an older page may lose without harm (like pinForgotAt: the request is gone, the old PIN works):
 * an iPad that still has the older page stored would open it without internet and could not save anything.
 */
export const SAVE_VERSION = 2;

/** Yesterday's good save, taken at the first read of each day: "YYYY-MM-DD" + the save text */
const DAY_KEY = `${STORAGE_KEY}_day`;
/** The save as it was before the last reset or replace: time + "|" + the save text */
const UNDO_KEY = `${STORAGE_KEY}_undo`;
/** The last save that could not be read, word for word: time + "|" + the text */
const DAMAGED_KEY = `${STORAGE_KEY}_damaged`;

/**
 * full: the last change was not written. restored: the save was damaged and the day copy took its place.
 * damaged: no day copy, nothing is written until a grown-up decides. newer: saved by a newer game version.
 */
export type SaveProblem = 'full' | 'restored' | 'damaged' | 'newer';

let readOnly: 'damaged' | 'newer' | null = null;
/** The last state that could not be written. Reads return it until dropUnsaved, so an export still has it. */
let unsaved: StoredSave | null = null;
let dayCopyOn = '';
let lastProblem: SaveProblem | null = null;
let onProblem: ((kind: SaveProblem) => void) | null = null;

function reportProblem(kind: SaveProblem): void {
  lastProblem = kind;
  onProblem?.(kind);
}

/** Also reports a problem that was met before anyone was listening. */
export function watchSaveProblems(listener: (kind: SaveProblem) => void): void {
  onProblem = listener;
  if (lastProblem) listener(lastProblem);
}

function peek(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** A failed setItem leaves the old value in place. */
function put(key: string, text: string): boolean {
  try {
    window.localStorage.setItem(key, text);
    return true;
  } catch {
    return false;
  }
}

function parseSave(text: string): StoredSave | null {
  try {
    const parsed: unknown = JSON.parse(text);
    return isRecord(parsed) && (parsed.profiles === undefined || isRecord(parsed.profiles)) ? parsed : null;
  } catch {
    return null;
  }
}

function isNewer(stored: StoredSave): boolean {
  return Number(stored.saveVersion) > SAVE_VERSION;
}

/** Splits a kept copy into its time and the save text. */
function keptCopy(key: string): { at: number; text: string } | null {
  const kept = peek(key);
  if (!kept) return null;
  const bar = kept.indexOf('|');
  return { at: Number(kept.slice(0, bar)), text: kept.slice(bar + 1) };
}

function goodDayCopy(): string | null {
  const text = peek(DAY_KEY)?.slice(10);
  return text && parseSave(text) ? text : null;
}

function keepDamaged(raw: string): boolean {
  return !raw || keptCopy(DAMAGED_KEY)?.text === raw || put(DAMAGED_KEY, `${Date.now()}|${raw}`);
}

function readStored(): StoredSave {
  if (typeof window === 'undefined') return {};
  const raw = peek(STORAGE_KEY);
  const dayCopy = goodDayCopy();
  if (raw === null && !dayCopy) return unsaved ?? {};
  const stored = parseSave(raw ?? '');
  if (!stored) {
    // The unreadable text is put aside first; only then may the day copy take its place
    if (keepDamaged(raw ?? '') && dayCopy && put(STORAGE_KEY, dayCopy)) {
      reportProblem('restored');
      return readStored();
    }
    if (readOnly !== 'damaged') {
      readOnly = 'damaged';
      reportProblem('damaged');
    }
    return {};
  }
  readOnly = isNewer(stored) ? 'newer' : null;
  if (readOnly) {
    if (lastProblem !== 'newer') reportProblem('newer');
    return stored;
  }
  const today = localDateKey();
  if (dayCopyOn !== today) {
    dayCopyOn = today;
    if (raw && peek(DAY_KEY)?.slice(0, 10) !== today) put(DAY_KEY, today + raw);
  }
  return unsaved ?? stored;
}

/** False when nothing was written; the reason goes to the watchSaveProblems listener. */
function writeStored(stored: StoredSave): boolean {
  if (typeof window === 'undefined') return true;
  if (readOnly) {
    reportProblem(readOnly);
    return false;
  }
  const text = JSON.stringify({ ...stored, saveVersion: SAVE_VERSION });
  let ok = put(STORAGE_KEY, text);
  const dayCopy = ok ? null : peek(DAY_KEY);
  if (dayCopy) {
    // Today's progress matters more than yesterday's copy
    window.localStorage.removeItem(DAY_KEY);
    ok = put(STORAGE_KEY, text);
    if (!ok) put(DAY_KEY, dayCopy);
  }
  unsaved = ok ? null : stored;
  if (!ok) reportProblem('full');
  return ok;
}

/** Back to what is really on this device. */
export function dropUnsaved(): void {
  unsaved = null;
}

/** The last save that could not be read, for a grown-up to copy. */
export function damagedCopy(): { at: number; text: string } | null {
  return keptCopy(DAMAGED_KEY);
}

/** Clears the way for a new save, only once the unreadable one is kept aside. */
function releaseDamaged(): boolean {
  if (readOnly !== 'damaged') return true;
  if (!keepDamaged(peek(STORAGE_KEY) ?? '')) return false;
  window.localStorage.removeItem(STORAGE_KEY);
  readOnly = null;
  return true;
}

/** Starts a new save after an unreadable one. Null when there was no room to keep the old text. */
export function startAfterDamage(): SaveState | null {
  return releaseDamaged() ? loadSave() : null;
}

function hasProgress(stored: StoredSave): boolean {
  return Object.values(readProfiles(stored)).some(
    (p) =>
      p.xp > 0 ||
      Object.keys(p.stageStars).length > 0 ||
      Object.keys(p.learning.topics).length > 0 ||
      Object.keys(p.library.books).length > 0 ||
      p.library.readDays.length > 0
  );
}

/** Call before anything that throws progress away. False when there is no room for the copy. */
function keepUndoCopy(): boolean {
  const raw = peek(STORAGE_KEY);
  if (!raw) return true;
  // A second reset, or loading a save after a reset, must not push out the copy with the real progress
  if (peek(UNDO_KEY) && !hasProgress(readStored())) return true;
  return put(UNDO_KEY, `${Date.now()}|${raw}`);
}

/** When the save that undoLastReset would bring back was kept. */
export function undoCopyTime(): number | null {
  return keptCopy(UNDO_KEY)?.at ?? null;
}

/** Swaps the current save with the one kept before the last reset or replace. The PIN, and a request for a new one, stay as they are now. */
export function undoLastReset(): SaveState | null {
  const kept = peek(UNDO_KEY);
  const old = parseSave(keptCopy(UNDO_KEY)?.text ?? '');
  const raw = peek(STORAGE_KEY);
  if (!kept || !old || !raw || isNewer(old)) return null;
  const current = readStored();
  if (!put(UNDO_KEY, `${Date.now()}|${raw}`)) return null;
  if (!writeStored({ ...old, parentPin: current.parentPin ?? '', pinForgotAt: current.pinForgotAt ?? 0 })) {
    put(UNDO_KEY, kept);
    return null;
  }
  if (!hasProgress(current)) window.localStorage.removeItem(UNDO_KEY);
  return loadSave();
}

function readProfiles(stored: StoredSave): Record<HeroId, HeroProfile> {
  const profiles = {} as Record<HeroId, HeroProfile>;
  // Migration: old flat progress belonged to whichever girl played; copy it to both.
  const legacy: Partial<HeroProfile> = {
    stageStars: stored.stageStars,
    stickers: stored.stickers,
    missedByIsland: stored.missedByIsland,
  };
  for (const hero of HEROES) {
    const p = stored.profiles?.[hero];
    profiles[hero] = normalizeProfile(p ?? (isGuest(hero) || !stored.stageStars ? undefined : legacy));
  }
  return profiles;
}

/** Only a real moment counts. Whether it lies in the future is for the time of the site to say (src/parentPin.ts). */
function normalizeForgotAt(raw: unknown): number {
  return typeof raw === 'number' && Number.isInteger(raw) && raw > 0 && raw < 8e15 ? raw : 0;
}

function normalizeSettings(stored: StoredSave): Settings {
  const base = defaultSettings();
  const speedMultiplier = normalizeSpeed(stored.speedMultiplier, stored.slowPace);
  const heroId = normalizeHero(stored.heroId);
  const goal = Math.floor(Number(stored.sessionGoalMin));
  return {
    teacherUnlockAll: Boolean(stored.teacherUnlockAll),
    muted: Boolean(stored.muted),
    reducedMotion:
      typeof stored.reducedMotion === 'boolean' ? stored.reducedMotion : base.reducedMotion,
    speedMultiplier,
    slowPace: speedMultiplier === 1,
    heroId,
    parentPin: typeof stored.parentPin === 'string' ? stored.parentPin : '',
    pinForgotAt: stored.parentPin ? normalizeForgotAt(stored.pinForgotAt) : 0,
    deviceId:
      typeof stored.deviceId === 'string' && DEVICE_ID_RE.test(stored.deviceId) ? stored.deviceId : base.deviceId,
    lastMergedOn:
      typeof stored.lastMergedOn === 'string' && DATE_RE.test(stored.lastMergedOn) ? stored.lastMergedOn : '',
    customCoupons: normalizeCustomCoupons(stored.customCoupons),
    disabledCouponIds: Array.isArray(stored.disabledCouponIds)
      ? stored.disabledCouponIds.filter((id): id is string => typeof id === 'string')
      : [],
    enabledCouponIds: Array.isArray(stored.enabledCouponIds)
      ? stored.enabledCouponIds.filter((id): id is string => typeof id === 'string')
      : [],
    sessionGoalMin: Number.isFinite(goal) && goal >= 10 && goal <= 60 ? goal : 25,
    coop: normalizeCoop(stored.coop),
    todaySummary: normalizeTodaySummary(stored.todaySummary),
    stallListings: normalizeStallListings(stored.stallListings),
    market: normalizeMarket(stored.market),
    jobBoard: normalizeJobBoard(stored.jobBoard),
  };
}

export function loadSave(): SaveState {
  const stored = readStored();
  const settings = normalizeSettings(stored);
  return { ...settings, ...readProfiles(stored)[settings.heroId] };
}

/** Saves settings plus the active hero's profile; other heroes' profiles are untouched. False when not written. */
export function saveState(s: SaveState): boolean {
  const stored = readStored();
  const profiles = readProfiles(stored);
  const heroId = normalizeHero(s.heroId);
  const speedMultiplier = normalizeSpeed(s.speedMultiplier, s.slowPace);
  profiles[heroId] = normalizeProfile(s);
  const next: StoredSave = {
    teacherUnlockAll: s.teacherUnlockAll,
    muted: s.muted,
    reducedMotion: s.reducedMotion,
    speedMultiplier,
    slowPace: speedMultiplier === 1,
    heroId,
    parentPin: s.parentPin,
    pinForgotAt: s.pinForgotAt,
    deviceId: s.deviceId,
    lastMergedOn: s.lastMergedOn,
    customCoupons: normalizeCustomCoupons(s.customCoupons),
    disabledCouponIds: Array.isArray(s.disabledCouponIds)
      ? s.disabledCouponIds.filter((id): id is string => typeof id === 'string')
      : [],
    enabledCouponIds: Array.isArray(s.enabledCouponIds)
      ? s.enabledCouponIds.filter((id): id is string => typeof id === 'string')
      : [],
    sessionGoalMin:
      Number.isFinite(s.sessionGoalMin) && s.sessionGoalMin >= 10 && s.sessionGoalMin <= 60
        ? Math.floor(s.sessionGoalMin)
        : 25,
    coop: normalizeCoop(s.coop),
    todaySummary: normalizeTodaySummary(s.todaySummary),
    stallListings: normalizeStallListings(s.stallListings),
    market: normalizeMarket(s.market),
    jobBoard: normalizeJobBoard(s.jobBoard),
    profiles,
  };
  return writeStored(next);
}

/** Loads a specific hero's snapshot without switching the active hero. */
export function loadHeroProfile(
  heroId: HeroId
): Pick<SaveState, 'heroId' | 'equipped' | 'xp' | 'coins' | 'owned' | 'streakDays' | 'lastCheckIn' | 'chests' | 'stageStars' | 'missedByIsland' | 'learning' | 'variantsShown' | 'library'> {
  const safeHero = normalizeHero(heroId);
  const p = readProfiles(readStored())[safeHero];
  return {
    heroId: safeHero,
    equipped: p.equipped,
    xp: p.xp,
    coins: p.coins,
    owned: p.owned,
    streakDays: p.streakDays,
    lastCheckIn: p.lastCheckIn,
    chests: p.chests,
    stageStars: p.stageStars,
    missedByIsland: p.missedByIsland,
    learning: p.learning,
    variantsShown: p.variantsShown,
    library: p.library,
  };
}

/** Updates a specific hero's profile without changing the active heroId. */
export function updateHeroProfile(
  heroId: HeroId,
  updater: (profile: SaveState) => SaveState
): void {
  const stored = readStored();
  const safeHero = normalizeHero(heroId);
  const settings = normalizeSettings(stored);
  const profiles = readProfiles(stored);
  const current: SaveState = { ...settings, heroId: safeHero, ...profiles[safeHero] };
  profiles[safeHero] = normalizeProfile(updater(current));
  writeStored({ ...stored, profiles });
}

/** One value per hero, for screens that show several heroes. */
export function perHero<T>(pick: (profile: ReturnType<typeof loadHeroProfile>) => T): Record<HeroId, T> {
  return Object.fromEntries(HEROES.map((id) => [id, pick(loadHeroProfile(id))])) as Record<HeroId, T>;
}

/** Switch hero: persist current state, then load the other hero's profile. */
export function switchHero(current: SaveState, heroId: HeroId): SaveState {
  saveState(current);
  const stored = readStored();
  writeStored({ ...stored, heroId });
  return loadSave();
}

/** Adds one finished run to the active hero's answer history. Quit runs and Island 4 are not recorded. */
function recordAnswers(save: SaveState, res: StageResult, questions: QuestionItem[]): void {
  if (res.age === 4) return;
  const now = new Date();
  const day = localDateKey(now);
  const at = Math.floor(now.getTime() / 1000);
  const { daily, topics } = save.learning;
  const today = ((daily[save.deviceId] ??= {})[day] ??= {});
  const record = (topicId: string, subject: string | undefined, age: number, ok: boolean, variant?: number) => {
    const tally = (today[subject ?? 'Mixed'] ??= [0, 0]);
    tally[ok ? 0 : 1] += 1;
    const rec = (topics[topicId] ??= { age, at, ok, okDays: [], badDays: [] });
    rec.at = at;
    rec.ok = ok;
    const days = ok ? rec.okDays : rec.badDays;
    const isNewDay = !days.includes(day);
    if (isNewDay) days.push(day);
    // A day without versions counts under the old rule, so it stays without
    if (ok && variant !== undefined && (isNewDay || rec.okVariants?.[day])) {
      const versions = ((rec.okVariants ??= {})[day] ??= []);
      if (!versions.includes(variant)) versions.push(variant);
    }
  };
  for (const q of questions) {
    const ok = res.clearedTopicIds.includes(q.topicId);
    if (ok || res.missedTopicIds.includes(q.topicId)) record(q.topicId, q.subject, q.age ?? res.age, ok, q.variant);
  }
  for (const b of res.bonusAnswers ?? []) record(b.topicId, b.subject, b.age, b.ok, b.variant);
}

export function recordStageResult(res: StageResult, questions: QuestionItem[]): SaveState {
  const save = loadSave();
  recordAnswers(save, res, questions);
  if (!res.isReview && res.won !== false) {
    const stageKey = `${res.age}-${res.stageIndex}`;
    const prevStars = save.stageStars[stageKey] ?? 0;
    const earned = res.age === 4 ? Math.max(1, res.stars) : Math.max(1, Math.min(3, res.stars));
    save.stageStars[stageKey] = Math.max(prevStars, earned);
  }

  // Today's Adventure mixes islands: each topic goes to the Review Cove of its own island
  const ownAge = new Map(questions.map((q) => [q.topicId, q.age]));
  const updateMissed = (id: string, change: (list: Set<string>) => void) => {
    const key = String(ownAge.get(id) ?? res.age);
    const list = new Set(save.missedByIsland[key] ?? []);
    change(list);
    save.missedByIsland[key] = Array.from(list);
  };
  for (const id of res.clearedTopicIds) {
    // A topic leaves the Review Cove once it was right on two different days since the last miss
    if (res.age === 4 || rightOnTwoDays(save.learning.topics[id])) updateMissed(id, (list) => list.delete(id));
  }
  if (res.age !== 4) {
    for (const id of res.missedTopicIds) updateMissed(id, (list) => list.add(id));
  }

  saveState(save);
  return save;
}

/** One answer of a run, at the moment it is given. The end of the run then only adds the stars. */
export function recordAnswer(age: number, q: QuestionItem, ok: boolean, isBonus: boolean): SaveState {
  const ids = isBonus ? [] : [q.topicId];
  const res: StageResult = {
    age,
    stageIndex: -1,
    isReview: true,
    won: false,
    correctCount: Number(ok),
    totalCount: 1,
    stars: 0,
    clearedTopicIds: ok ? ids : [],
    missedTopicIds: ok ? [] : ids,
    missedDetails: [],
    bonusAnswers: isBonus ? [{ topicId: q.topicId, subject: q.subject, age: q.age ?? age, ok, variant: q.variant }] : [],
  };
  return recordStageResult(res, [q]);
}

export function addSticker(sticker: string): SaveState {
  const save = loadSave();
  if (sticker) {
    save.stickers = [...save.stickers, sticker];
    saveState(save);
  }
  return save;
}

/** Resets every hero's progress and rewards; keeps settings, custom coupons, session goal and the parent PIN. Null when no undo copy could be kept. */
export function resetProgress(): SaveState | null {
  if (!keepUndoCopy()) return null;
  const stored = readStored();
  writeStored({
    ...stored,
    profiles: {},
    lastMergedOn: '',
    coop: defaultCoop(),
    todaySummary: defaultTodaySummary(),
    stageStars: undefined,
    stickers: undefined,
    missedByIsland: undefined,
  });
  return loadSave();
}

export function isStageUnlocked(
  save: SaveState,
  age: number,
  stageIndex: number
): boolean {
  if (save.teacherUnlockAll) return true;
  if (stageIndex <= 0) {
    return PLAYABLE_PREVIEW_AGES.has(age);
  }
  return (save.stageStars[`${age}-${stageIndex - 1}`] ?? 0) >= 1;
}

export interface SaveTransferSummary {
  stored: StoredSave;
  miaXp: number;
  zoeXp: number;
  rosebudXp: number;
  miaCoins: number;
  zoeCoins: number;
  totalStars: number;
  totalWorkshopStars: number;
}

type StreamCtor = new (format: 'gzip') => TransformStream<Uint8Array, Uint8Array>;

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(b64: string): Uint8Array {
  let std = b64.replace(/-/g, '+').replace(/_/g, '/');
  const rem = std.length % 4;
  if (rem) std += '='.repeat(4 - rem);
  const binary = atob(std);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

async function gunzipBytes(bytes: Uint8Array): Promise<Uint8Array> {
  const Ctor = (globalThis as { DecompressionStream?: StreamCtor }).DecompressionStream;
  if (!Ctor) {
    throw new Error('DecompressionStream unavailable');
  }
  const ds = new Ctor('gzip');
  const writer = ds.writable.getWriter();
  const reader = ds.readable.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  const writePromise = (async () => {
    await writer.write(new Uint8Array(bytes));
    await writer.close();
  })();
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      chunks.push(value);
      total += value.byteLength;
    }
  }
  await writePromise;
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

function compactProfileForExport(p: HeroProfile): Partial<HeroProfile> {
  const out: Partial<HeroProfile> = {};
  if (Object.keys(p.stageStars).length > 0) out.stageStars = p.stageStars;
  if (p.stickers.length > 0) out.stickers = p.stickers;
  const missed = Object.fromEntries(
    Object.entries(p.missedByIsland).filter(([, ids]) => ids.length > 0)
  );
  if (Object.keys(missed).length > 0) out.missedByIsland = missed;
  if (p.coins > 0) out.coins = p.coins;
  if (p.xp > 0) out.xp = p.xp;
  if (p.streakDays > 0) out.streakDays = p.streakDays;
  if (p.lastCheckIn) out.lastCheckIn = p.lastCheckIn;
  if (Object.keys(p.dayMarks).length > 0) out.dayMarks = p.dayMarks;
  if (p.chests.length > 0) out.chests = p.chests;
  const extraOwned = p.owned.filter((id) => id !== 'wand_star' && id !== 'skin_classic');
  if (extraOwned.length > 0) out.owned = extraOwned;
  const eqEntries = Object.entries(p.equipped).filter(
    ([slot, id]) => id && !(slot === 'wand' && id === 'wand_star') && !(slot === 'skin' && id === 'skin_classic')
  );
  if (eqEntries.length > 0) {
    out.equipped = Object.fromEntries(eqEntries) as HeroProfile['equipped'];
  }
  if (p.training.power > 0 || p.training.heart > 0) out.training = p.training;
  if (p.coupons.length > 0) out.coupons = p.coupons;
  if (p.presets.length > 0) out.presets = p.presets;
  if (p.wishlistId) out.wishlistId = p.wishlistId;
  const mg = p.miniGames;
  if (
    Object.keys(mg.starsByGame).length > 0 ||
    Object.keys(mg.levelsDone).length > 0 ||
    Object.keys(mg.lastDailyCoins).length > 0 ||
    Object.keys(mg.daily).length > 0
  ) {
    out.miniGames = mg;
  }
  const f = p.factory;
  if (
    Object.keys(f.materials).length > 0 ||
    Object.keys(f.craftedBag).length > 0 ||
    f.totalCrafted > 0 ||
    f.totalSold > 0 ||
    f.totalSalesCoins > 0 ||
    f.lastDailyGatherDate ||
    f.dailyDropDate ||
    f.dailyDropCount > 0 ||
    f.platinumClaimedAges.length > 0 ||
    f.perfectMilestonesClaimed > 0
  ) {
    out.factory = f;
  }
  const pf = p.portfolio;
  if (
    Object.keys(pf.holdings).length > 0 ||
    Object.keys(pf.positions).length > 0 ||
    pf.realizedPnl !== 0 ||
    pf.cents > 0 ||
    pf.orders.length > 0 ||
    pf.trades.length > 0 ||
    pf.watch.length > 0 ||
    pf.theme ||
    pf.deposits.length > 0 ||
    pf.offerHistory.length > 0 ||
    pf.claimedOfferIds.length > 0
  ) {
    out.portfolio = pf;
  }
  const ct = p.contracts;
  if (
    ct.active.length > 0 ||
    ct.history.length > 0 ||
    ct.creditScore !== 80 ||
    ct.completedCount > 0 ||
    ct.breachedCount > 0
  ) {
    out.contracts = ct;
  }
  const pt = p.pets;
  if (
    Object.keys(pt.growth).length > 0 ||
    pt.fused.length > 0 ||
    Object.keys(pt.treats).length > 0 ||
    pt.home.items.length > defaultHome().items.length
  ) {
    out.pets = pt;
  }
  if (Object.keys(p.town.built).length > 0 || p.town.made.length > 0) out.town = p.town;
  if (Object.keys(p.learning.topics).length > 0 || Object.keys(p.learning.daily).length > 0) {
    out.learning = p.learning;
  }
  if (Object.keys(p.variantsShown).length > 0) out.variantsShown = p.variantsShown;
  const lib = p.library;
  if (Object.keys(lib.books).length > 0 || lib.readDays.length > 0 || lib.timer.seconds > 0) {
    out.library = lib;
  }
  if (p.adventure.done.length > 0) out.adventure = p.adventure;
  if (p.santa.done.length > 0) out.santa = p.santa;
  return out;
}

function compactStoredForExport(normalized: StoredSave): StoredSave {
  const out: StoredSave = {
    saveVersion: SAVE_VERSION,
    heroId: normalized.heroId,
  };
  if (normalized.teacherUnlockAll) out.teacherUnlockAll = true;
  if (normalized.lastMergedOn) out.lastMergedOn = normalized.lastMergedOn;
  if (normalized.muted) out.muted = true;
  if (normalized.reducedMotion) out.reducedMotion = true;
  if (normalized.speedMultiplier !== undefined && normalized.speedMultiplier !== 1) {
    out.speedMultiplier = normalized.speedMultiplier;
  }
  if (normalized.customCoupons && normalized.customCoupons.length > 0) {
    out.customCoupons = normalized.customCoupons;
  }
  if (normalized.disabledCouponIds && normalized.disabledCouponIds.length > 0) {
    out.disabledCouponIds = normalized.disabledCouponIds;
  }
  if (normalized.enabledCouponIds && normalized.enabledCouponIds.length > 0) {
    out.enabledCouponIds = normalized.enabledCouponIds;
  }
  if (normalized.sessionGoalMin && normalized.sessionGoalMin !== 25) {
    out.sessionGoalMin = normalized.sessionGoalMin;
  }
  if (normalized.coop) {
    const c = normalized.coop;
    if (
      c.sisterStars > 0 ||
      c.twinDashClears > 0 ||
      c.picnicClears > 0 ||
      c.teamChestCount > 0 ||
      c.lastDailyCoopDate ||
      Object.keys(c.daily).length > 0 ||
      c.lastTeamChestDate ||
      c.cheers.length > 0
    ) {
      out.coop = c;
    }
  }
  if (normalized.todaySummary) {
    const ts = normalized.todaySummary;
    if (
      ts.stagesCleared > 0 ||
      ts.miniGamesPlayed > 0 ||
      ts.coopPlayed > 0 ||
      ts.factsLearned.length > 0
    ) {
      out.todaySummary = ts;
    }
  }
  if (normalized.stallListings && normalized.stallListings.length > 0) {
    out.stallListings = normalized.stallListings;
  }
  if (normalized.market) {
    const m = normalized.market;
    const fx = m.fx;
    const hasCustomFx =
      fx.currency !== 'AUD' ||
      fx.baseCoinsPerUnit !== 100 ||
      fx.todayRate !== 100 ||
      fx.spreadPct !== 8 ||
      Boolean(fx.lastFxDate);
    if (
      m.clock > 0 ||
      Object.keys(m.quotes).length > 0 ||
      m.plans.length > 0 ||
      m.retiredOffers.length > 0 ||
      m.cashOuts.length > 0 ||
      hasCustomFx
    ) {
      out.market = m;
    }
  }
  if (normalized.jobBoard && normalized.jobBoard.length > 0) {
    out.jobBoard = normalized.jobBoard;
  }
  const profiles: Partial<Record<HeroId, HeroProfile>> = {};
  for (const h of HEROES) {
    const raw = normalized.profiles?.[h];
    if (!raw) continue;
    const p = normalizeProfile(raw);
    const isEmptyGuest =
      isGuest(h) &&
      p.xp === 0 &&
      p.coins === 0 &&
      p.portfolio.cents === 0 &&
      p.portfolio.trades.length === 0 &&
      p.portfolio.deposits.length === 0 &&
      Object.keys(p.portfolio.holdings).length === 0 &&
      Object.keys(p.town.built).length === 0 &&
      Object.keys(p.stageStars).length === 0 &&
      p.stickers.length === 0 &&
      Object.keys(p.learning.topics).length === 0 &&
      Object.keys(p.variantsShown).length === 0 &&
      Object.keys(p.library.books).length === 0 &&
      p.library.readDays.length === 0;
    if (isEmptyGuest) continue;
    const compact = compactProfileForExport(p);
    if (Object.keys(compact).length > 0) {
      profiles[h] = compact as HeroProfile;
    }
  }
  if (Object.keys(profiles).length > 0) out.profiles = profiles;
  return out;
}

function sumValues(record: Record<string, number>): number {
  let total = 0;
  for (const v of Object.values(record)) {
    const n = Number(v);
    if (Number.isFinite(n) && n > 0) total += n;
  }
  return total;
}

function summarizeStored(raw: StoredSave): SaveTransferSummary {
  const settings = normalizeSettings(raw);
  const profiles = readProfiles(raw);
  const normalized: StoredSave = {
    ...settings,
    parentPin: '',
    pinForgotAt: 0,
    profiles,
  };
  const miaStars = sumValues(profiles.marble.stageStars);
  const zoeStars = sumValues(profiles.smarthog.stageStars);
  const totalWorkshopStars =
    sumValues(profiles.marble.miniGames.starsByGame) +
    sumValues(profiles.smarthog.miniGames.starsByGame);
  return {
    stored: normalized,
    miaXp: profiles.marble.xp,
    zoeXp: profiles.smarthog.xp,
    rosebudXp: profiles.rosebud.xp,
    miaCoins: profiles.marble.coins,
    zoeCoins: profiles.smarthog.coins,
    totalStars: Math.max(miaStars, zoeStars),
    totalWorkshopStars,
  };
}

export function getCurrentSaveSummary(): SaveTransferSummary {
  return summarizeStored(readStored());
}

export async function exportSaveCode(): Promise<string> {
  const summary = summarizeStored(readStored());
  const compact = compactStoredForExport(summary.stored);
  const json = JSON.stringify(compact);
  const bytes = new TextEncoder().encode(json);
  // Plain UTF-8 base64url with a dot separator avoids colon link-breaking and
  // Safari/iPadOS DecompressionStream failures.
  return `SMARTHOG1.${bytesToBase64Url(bytes)}`;
}

/** Two heroes with every topic answered plus two years of daily tallies stay below this. */
const MAX_SAVE_CODE_CHARS = 2_000_000;

/** Message of the error for a code made by a newer game version */
export const NEWER_SAVE_CODE = 'Save code from a newer version';

export async function parseSaveCode(input: string): Promise<SaveTransferSummary> {
  const trimmed = input.trim();
  if (!trimmed || trimmed.length > MAX_SAVE_CODE_CHARS) {
    throw new Error('Invalid save code length');
  }
  let decoded = trimmed;
  try {
    decoded = decodeURIComponent(trimmed);
  } catch {
    decoded = trimmed;
  }
  const cleaned = decoded
    .replace(/\u2014/g, '--')
    .replace(/\u2013/g, '-')
    .replace(/\s+/g, '');
  const match = cleaned.match(/SMARTHOG1(Z)?[:.]([A-Za-z0-9_-]+)/);
  if (!match) {
    throw new Error('Save code prefix not found');
  }
  const isGz = match[1] === 'Z';
  const payloadB64 = match[2];
  if (!payloadB64) {
    throw new Error('Empty save payload');
  }
  const rawBytes = base64UrlToBytes(payloadB64);
  const jsonBytes = isGz ? await gunzipBytes(rawBytes) : rawBytes;
  const parsed: unknown = JSON.parse(new TextDecoder().decode(jsonBytes));
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Save payload must be an object');
  }
  const rec = parsed as Record<string, unknown>;
  const hasKnownKey =
    'profiles' in rec || 'stageStars' in rec || 'heroId' in rec || 'coop' in rec;
  if (!hasKnownKey) {
    throw new Error('Save payload missing expected fields');
  }
  if (isNewer(rec)) {
    throw new Error(NEWER_SAVE_CODE);
  }
  return summarizeStored(rec as StoredSave);
}

/** Null when the current save could not be kept for undo; nothing has changed then. */
export function applyImportedSave(parsed: SaveTransferSummary): SaveState | null {
  if (!releaseDamaged() || !keepUndoCopy()) return null;
  const local = readStored();
  const existingPin = typeof local.parentPin === 'string' ? local.parentPin : '';
  const settings = normalizeSettings(parsed.stored);
  const profiles = readProfiles(parsed.stored);
  // A save from before must not turn this device's market back: its later prices were already seen here
  settings.market.clock = Math.max(settings.market.clock, normalizeSettings(local).market.clock);
  writeStored({
    ...settings,
    parentPin: existingPin,
    pinForgotAt: normalizeSettings(local).pinForgotAt,
    deviceId: normalizeSettings(local).deviceId,
    profiles,
  });
  return loadSave();
}

/** The record changed last; ties are settled the same way on both devices. */
function newerRecord<T extends { at: number }>(a: T, b: T): T {
  if (a.at !== b.at) return a.at > b.at ? a : b;
  return JSON.stringify(a) >= JSON.stringify(b) ? a : b;
}

/** Versions right on each day. A day one device recorded without versions stays without, so nothing learned is lost. */
function mergeOkVariants(a: TopicRecord, b: TopicRecord): TopicRecord['okVariants'] {
  const out: Record<string, number[]> = {};
  for (const day of [...a.okDays, ...b.okDays]) {
    if ([a, b].some((r) => r.okDays.includes(day) && !r.okVariants?.[day])) continue;
    out[day] = [...(a.okVariants?.[day] ?? []), ...(b.okVariants?.[day] ?? [])];
  }
  return out;
}

/** The later of the two devices knows what she saw last. */
function mergeShown(a: SaveState['variantsShown'], b: SaveState['variantsShown']): SaveState['variantsShown'] {
  const out = { ...a };
  for (const [id, theirs] of Object.entries(b)) {
    const mine = out[id];
    if (!mine || theirs[1] > mine[1] || (theirs[1] === mine[1] && theirs[0] > mine[0])) out[id] = theirs;
  }
  return out;
}

function mergeLearning(a: LearningLog, b: LearningLog): LearningLog {
  const out = structuredClone(a);
  for (const [device, days] of Object.entries(b.daily)) {
    for (const [day, subjects] of Object.entries(days)) {
      const mine = ((out.daily[device] ??= {})[day] ??= {});
      for (const [subject, [ok, bad]] of Object.entries(subjects)) {
        // Same device, same day: tallies only ever grow, so the larger one is the later copy
        const [myOk, myBad] = mine[subject] ?? [0, 0];
        mine[subject] = [Math.max(myOk, ok), Math.max(myBad, bad)];
      }
    }
  }
  for (const [id, theirs] of Object.entries(b.topics)) {
    const mine = out.topics[id];
    out.topics[id] = mine
      ? {
          ...newerRecord(mine, theirs),
          okDays: [...mine.okDays, ...theirs.okDays],
          badDays: [...mine.badDays, ...theirs.badDays],
          okVariants: mergeOkVariants(mine, theirs),
        }
      : theirs;
  }
  // Sorts days, drops repeats and applies the size limits
  return normalizeLearning(out);
}

function mergeLibrary(a: LibraryProgress, b: LibraryProgress): LibraryProgress {
  const books: Record<string, LibraryBookRecord> = { ...a.books };
  for (const [id, theirs] of Object.entries(b.books)) {
    const mine = books[id];
    if (!mine) {
      books[id] = theirs;
      continue;
    }
    const finishedOn = [mine.finishedOn, theirs.finishedOn].filter((d) => d !== undefined).sort()[0];
    books[id] = { ...newerRecord(mine, theirs), ...(finishedOn ? { finishedOn } : {}) };
  }
  return { ...a, books, readDays: normalizeDays([...a.readDays, ...b.readDays]) };
}

/**
 * Works the Review Cove list out again from the merged answers: missed on either device and not right on two days since.
 * Starts from the two lists because the answer record also holds missed Helper questions, which never go there.
 */
function mergeMissed(a: HeroProfile, b: HeroProfile, learning: LearningLog): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const age of new Set([...Object.keys(a.missedByIsland), ...Object.keys(b.missedByIsland)])) {
    const ids = new Set([...(a.missedByIsland[age] ?? []), ...(b.missedByIsland[age] ?? [])]);
    out[age] = [...ids].filter((id) => !rightOnTwoDays(learning.topics[id]));
  }
  return out;
}

/** A child can own the same sticker twice: keep the larger count, so merging again adds nothing. */
function mergeStickers(a: string[], b: string[]): string[] {
  const spare = [...a];
  const extra = b.filter((sticker) => {
    const at = spare.indexOf(sticker);
    if (at >= 0) spare.splice(at, 1);
    return at < 0;
  });
  return [...a, ...extra];
}

/** Levels and daily puzzles solved on either device are solved, so neither pays its coins a second time. */
function mergeMiniGames(a: MiniGameProgress, b: MiniGameProgress): MiniGameProgress {
  const out = structuredClone(a);
  for (const id of MINI_GAME_IDS) {
    const levels = new Set([...(a.levelsDone[id] ?? []), ...(b.levelsDone[id] ?? [])]);
    if (levels.size > 0) out.levelsDone[id] = [...levels].sort((x, y) => x - y);
    const stars = Math.max(a.starsByGame[id] ?? 0, b.starsByGame[id] ?? 0);
    if (stars > 0) out.starsByGame[id] = stars;
    const [mine, theirs] = [a.daily[id], b.daily[id]];
    if (!theirs) continue;
    const [here, there] = [allDays(mine), allDays(theirs)];
    const days = Object.fromEntries(
      [...Object.keys(there).filter((day) => !here[day]), ...Object.keys(here)].map((day) => [
        day,
        DAILY_SLOTS.filter((slot) => here[day]?.includes(slot) || there[day]?.includes(slot)),
      ])
    );
    out.daily[id] = logAt(mine && mine.date > theirs.date ? mine.date : theirs.date, days);
  }
  return out;
}

/** A task done on either device is done; an older Christmas gives way to a newer one. */
function mergeSanta(a: SantaLog, b: SantaLog): SantaLog {
  if (a.date !== b.date) return a.date > b.date ? a : b;
  return normalizeDayLog({ date: a.date, done: [...a.done, ...b.done] }, SANTA_STEPS);
}

/**
 * Adds another device's learning, stars, stickers, Workshop levels and library to this one. Coins, items, XP,
 * adventure days, settings, PIN and device id stay as they are here. Merging the same save again changes nothing.
 */
export function mergeImportedSave(parsed: SaveTransferSummary): SaveState {
  releaseDamaged();
  const stored = readStored();
  const profiles = readProfiles(stored);
  const incoming = readProfiles(parsed.stored);
  for (const hero of HEROES) {
    const mine = profiles[hero];
    const theirs = incoming[hero];
    const stageStars = { ...mine.stageStars };
    for (const [stage, stars] of Object.entries(theirs.stageStars)) {
      stageStars[stage] = Math.max(stageStars[stage] ?? 0, stars);
    }
    const learning = mergeLearning(mine.learning, theirs.learning);
    profiles[hero] = {
      ...mine,
      stageStars,
      stickers: mergeStickers(mine.stickers, theirs.stickers),
      missedByIsland: mergeMissed(mine, theirs, learning),
      miniGames: mergeMiniGames(mine.miniGames, theirs.miniGames),
      learning,
      variantsShown: mergeShown(mine.variantsShown, theirs.variantsShown),
      library: mergeLibrary(mine.library, theirs.library),
      santa: mergeSanta(mine.santa, theirs.santa),
      // Star gifts already given on the other device must not be paid again for the merged stars
      factory: {
        ...mine.factory,
        platinumClaimedAges: [
          ...new Set([...mine.factory.platinumClaimedAges, ...theirs.factory.platinumClaimedAges]),
        ].sort((x, y) => x - y),
        perfectMilestonesClaimed: Math.max(
          mine.factory.perfectMilestonesClaimed,
          theirs.factory.perfectMilestonesClaimed
        ),
      },
    };
  }
  writeStored({
    ...normalizeSettings(stored),
    lastMergedOn: localDateKey(),
    profiles,
  });
  return loadSave();
}
