import type { GuestId } from './guests';

export type SpeedMultiplier = 1 | 1.5 | 2 | 3;
export type HeroId = 'smarthog' | 'marble' | GuestId;

export interface QuestionItem {
  topicId: string;
  topicName?: string;
  subject?: string;
  prompt: string;
  left: string;
  right: string;
  correct: 'left' | 'right';
  why: string;
  fact?: string;
  explain?: string;
  abacus?: number[];
  emojiLeft: string;
  emojiRight: string;
  /** 10-second card shown before this topic is met for the first time */
  teach?: TeachCard;
  /** Same-subject prerequisites / follow-ups as [island age, topicId] */
  easier?: Array<[number, string]>;
  harder?: Array<[number, string]>;
  /** Island the question comes from, when it is not the stage's own island */
  age?: number;
  /** Options are on the other sides than in the question bank */
  swapped?: boolean;
  /** The same skill with other numbers: only the fields that change (questions/variants.mjs) */
  variants?: QuestionVariant[];
  /** Which version this is: 0 = as in the bank, n = variants[n - 1]. Missing when the topic has no variants. */
  variant?: number;
  /** The question as it is in the bank, kept on a version of it */
  base?: QuestionItem;
  /** Version asked last in this run, when the topic came up a second time */
  lastAsked?: number;
  /** Answered with the fingers at a puzzle gate (src/game/puzzleGate.ts) */
  puzzle?: Puzzle;
}

export type PuzzleKind = 'fill' | 'order' | 'spell' | 'sentence';

/** Tiles to tap into the answer, one after another */
export interface Puzzle {
  kind: PuzzleKind;
  ask: string;
  /** Read aloud when the card opens */
  say: string;
  /** `fill` only: the sum, with □ for the missing number */
  sum?: string;
  /** In the order they are shown. Each is used once; the digits of `fill` as often as she likes. */
  tiles: string[];
  /** Every order that is right */
  answers: string[][];
  /** After the first miss */
  hint: string;
}

export type QuestionVariant = Partial<
  Pick<QuestionItem, 'prompt' | 'left' | 'right' | 'why' | 'fact' | 'explain' | 'abacus' | 'emojiLeft' | 'emojiRight'>
>;

export interface TeachCard {
  emoji: string;
  title: string;
  text: string;
}

export interface MissedAnswerRecord {
  topicId: string;
  prompt: string;
  pickedText: string;
  pickedEmoji: string;
  correctText: string;
  correctEmoji: string;
  why: string;
  explain?: string;
  subject?: string;
  abacus?: number[];
}

export type BiomeId =
  | 'meadow'
  | 'crystal'
  | 'volcano'
  | 'circuit'
  | 'reef'
  | 'ruins'
  | 'market'
  | 'grove'
  | 'lighthouse'
  | 'castle'
  | 'library'
  | 'fire';

export interface StageData {
  index: number;
  title: string;
  subject: string;
  subjects?: string[];
  biome: BiomeId;
  questions: QuestionItem[];
}

export interface IslandData {
  age: number;
  topicCount: number;
  stageCount: number;
  stages: StageData[];
}

export interface SaveState {
  /** Keyed by `${age}-${stageIndex}` -> 1..3 stars (or 1 for Island 4 completion) */
  stageStars: Record<string, number>;
  /** Collected sticker emojis/ids for Island 4 */
  stickers: string[];
  /** Missed topicIds per island age for Review Cove */
  missedByIsland: Record<string, string[]>;
  /** Teacher override unlocking all stages/islands */
  teacherUnlockAll: boolean;
  /** Accessibility, pacing, hero & audio preferences */
  muted: boolean;
  reducedMotion: boolean;
  slowPace: boolean;
  speedMultiplier: SpeedMultiplier;
  heroId: HeroId;
  /** Reward system — per hero (stars, review, stickers above are per hero too) */
  coins: number;
  /** Experience from monsters and bosses; level is derived from it */
  xp: number;
  /** Total days with at least one finished run (local calendar). Never goes back to zero. */
  streakDays: number;
  /** Last check-in date as YYYY-MM-DD in local time; empty if never */
  lastCheckIn: string;
  /** Check-in, basket, material drops, pet finds, finished jobs and coins for lost stages of the last days (src/dayMarks.ts) */
  dayMarks: DayMarks;
  /** Unopened chests, by rarity */
  chests: ChestRarity[];
  /** Owned item / skin ids */
  owned: string[];
  equipped: Equipped;
  training: { power: number; heart: number };
  coupons: CouponRecord[];
  /** Shared parent PIN for real-world coupons (empty until a parent sets it) */
  parentPin: string;
  /** When someone asked for a new PIN because it was forgotten, in ms of the site's own time; 0 = nobody. Stays on this device like the PIN. */
  pinForgotAt: number;
  /** Per-hero outfit presets (max 3), wishlist goal & mini-game progress */
  presets: OutfitPreset[];
  wishlistId?: string;
  miniGames: MiniGameProgress;
  /** Per-hero factory, portfolio, contracts & pets */
  factory: FactoryProgress;
  portfolio: PortfolioState;
  contracts: ContractProgress;
  pets: PetProgress;
  /** Per-hero town (src/town) */
  town: TownProgress;
  /** Per-hero answer history & library reading record (see types below) */
  learning: LearningLog;
  /** Per-hero: topicId -> [version of the question shown last, epoch seconds], so the next one has other numbers */
  variantsShown: Record<string, [number, number]>;
  library: LibraryProgress;
  /** Per-hero steps ticked in Today's Adventure; only counts on `date` */
  adventure: AdventureLog;
  /** Per-hero record of Santa's Christmas Challenge (December 2026). The challenge is gone, the record is kept. */
  santa: SantaLog;
  /** Last day another device's save was merged into this one; empty if never */
  lastMergedOn: string;
  /** Random id of this browser's save. Never exported, never replaced by an import. */
  deviceId: string;
  /** Shared family settings, custom coupons, co-op & daily summary */
  customCoupons: CustomCouponDef[];
  disabledCouponIds: string[];
  /** Coupons that start switched off and that a parent switched on */
  enabledCouponIds: string[];
  sessionGoalMin: number;
  coop: CoopProgress;
  todaySummary: SessionLog;
  /** Shared family stall listings, market state & job board */
  stallListings: StallListing[];
  market: MarketState;
  jobBoard: JobOffer[];
}

export type AdventureStep = 'run' | 'read' | 'share';

export interface AdventureLog {
  date: string;
  done: AdventureStep[];
}

export type SantaStep = 'quiz' | 'run' | 'read' | 'game';

export interface SantaLog {
  date: string;
  done: SantaStep[];
}

/** Latest state of one topic. Days are local YYYY-MM-DD, sorted, distinct, 5 kept (see trimOkDays). */
export interface TopicRecord {
  /** Island the question belongs to */
  age: number;
  /** Time of the latest answer, epoch seconds */
  at: number;
  /** Was the latest answer correct? */
  ok: boolean;
  okDays: string[];
  badDays: string[];
  /** Right day -> versions of the question that were right. Only for topics with variants, since they have them. */
  okVariants?: Record<string, number[]>;
}

/** [correct, wrong] */
export type AnswerTally = [number, number];

export interface LearningLog {
  /**
   * deviceId -> local day -> subject -> tally. Each device only ever writes under its own id,
   * so two saves can be merged repeatedly without double counting.
   */
  daily: Record<string, Record<string, Record<string, AnswerTally>>>;
  topics: Record<string, TopicRecord>;
}

export type LibraryShelf = 'want' | 'reading' | 'done';

export interface LibraryBookRecord {
  shelf: LibraryShelf;
  page?: number;
  /**
   * First day the book was finished; stays set when it is read again. A borrowed book gets it only when a
   * grown-up confirms: on the `done` shelf without it, the book is waiting for that.
   */
  finishedOn?: string;
  /** Last change, epoch seconds; the newer record wins when two devices are merged */
  at: number;
}

/** Badges are computed from this record, never stored. */
export interface LibraryProgress {
  books: Record<string, LibraryBookRecord>;
  /** Distinct stamped local days, sorted. A total, not a streak. */
  readDays: string[];
  /** In-app reading time for one day, counting toward that day's stamp */
  timer: { date: string; seconds: number };
}

export type ChestRarity = 'wood' | 'silver' | 'gold';
export type ItemSlot = 'hat' | 'wand' | 'shield' | 'pet' | 'hair' | 'glasses' | 'makeup' | 'cape' | 'shoes';

export interface Equipped {
  hat?: string;
  wand: string;
  shield?: string;
  pet?: string;
  hair?: string;
  glasses?: string;
  makeup?: string;
  cape?: string;
  shoes?: string;
  skin: string;
}

export interface OutfitPreset {
  name: string;
  equipped: Equipped;
}

export interface CustomCouponDef {
  id: string;
  emoji: string;
  title: string;
  detail: string;
  price: number;
}

export type MiniGameId = 'wordwheel' | 'starstruck' | 'sudoku' | 'jigsaw' | 'tangram' | 'coder' | 'balance' | 'rhythm';

/** Which of one day's puzzles are solved: 0 = the main one, 1 and 2 = the harder extras. */
export interface DailyPuzzleLog {
  date: string;
  done: number[];
  /** The same for earlier days, the last used one at the end */
  past?: Record<string, number[]>;
}

/** Date -> daily gift -> how much of it was given that day. The date used last is at the end. */
export type DayMarks = Record<string, Record<string, number>>;

export interface MiniGameProgress {
  starsByGame: Partial<Record<MiniGameId, number>>;
  levelsDone: Partial<Record<MiniGameId, number[]>>;
  /** From before the daily puzzles; kept from old saves but no longer used */
  lastDailyCoins: Partial<Record<MiniGameId, string>>;
  daily: Partial<Record<MiniGameId, DailyPuzzleLog>>;
}

export interface SisterCheer {
  from: HeroId;
  to: HeroId;
  sticker: string;
  message: string;
  date: string;
  seen?: boolean;
}

export type CoopMode = 'bridgeDash' | 'picnicExpress';

export interface CoopProgress {
  sisterStars: number;
  twinDashClears: number;
  picnicClears: number;
  teamChestCount: number;
  /** Old daily bonus date. Kept for old saves, no longer used */
  lastDailyCoopDate: string;
  daily: Partial<Record<CoopMode, DailyPuzzleLog>>;
  lastTeamChestDate: string;
  /** Days with a team chest, the last used one at the end */
  teamChestDays: string[];
  cheers: SisterCheer[];
}

export interface SessionLog {
  date: string;
  stagesCleared: number;
  miniGamesPlayed: number;
  coopPlayed: number;
  factsLearned: string[];
}

export interface CouponRecord {
  couponId: string;
  boughtAt: number;
  usedAt?: number;
}

/** One stretch at the same chosen speed, in real seconds without pauses */
export interface SpeedStay {
  speed: SpeedMultiplier;
  sec: number;
}

export interface StageResult {
  age: number;
  stageIndex: number;
  isReview: boolean;
  won: boolean;
  correctCount: number;
  totalCount: number;
  stars: number;
  missedTopicIds: string[];
  clearedTopicIds: string[];
  missedDetails: MissedAnswerRecord[];
  /** Helper and Challenge questions; they never change stars or the Review Cove */
  bonusAnswers?: Array<{ topicId: string; subject?: string; age: number; ok: boolean; variant?: number }>;
  bossHpLeftPct?: number;
  /** For each right stage question (no Helper, Challenge, number gate or Boss door), the speeds chosen while it was up, in order; pays the speed bonus, never saved */
  rightAtSpeeds?: SpeedStay[][];
  maxCombo?: number;
  monstersCleared?: number;
  /** Things the pet picked up on the road (coins or factory materials) */
  petFinds?: number;
  /** Misses the Boss counted: Helper questions cancel some, Review Cove caps them */
  wrongCount?: number;
  /** `flew_away`: a shield Boss left because her tries were used up; `boss_contact`: it walked to the bridge */
  lossReason?: 'boss_contact' | 'flew_away' | 'hp_zero';
  /** Shield Boss: how many shields she broke */
  bossShields?: { broken: number; total: number };
  /** Islands 6 and 7: the stage is cleared, but the Boss flew home unbeaten */
  bossFled?: boolean;
  /** A Boss-only retry: its questions were already recorded with the lost run */
  bossOnly?: boolean;
  /** What would have helped against the Boss */
  bossTips?: Array<'hold' | 'dodge' | 'read'>;
}

export type MaterialId = 'wood' | 'shell' | 'crystal' | 'silk' | 'honey' | 'spark' | 'starlight' | 'platinum';

export interface StallListing {
  id: string;
  seller: HeroId;
  recipeId: string;
  askPrice: number;
  fairPrice: number;
  listedAt: number;
  soldTo?: 'npc' | 'parent' | HeroId;
  soldAt?: number;
  soldPrice?: number;
}

export interface FactoryProgress {
  materials: Partial<Record<MaterialId, number>>;
  craftedBag: Record<string, number>;
  totalCrafted: number;
  totalSold: number;
  totalSalesCoins: number;
  lastDailyGatherDate: string;
  dailyDropDate: string;
  dailyDropCount: number;
  platinumClaimedAges: number[];
  perfectMilestonesClaimed: number;
}

export interface StockQuote {
  price: number;
  busted?: boolean;
}

/** A saving plan a parent sets: put in `coins` for `days`, get `coins + bonus` back. */
export interface SavingPlan {
  id: string;
  title: string;
  coins: number;
  days: number;
  bonus: number;
  active: boolean;
}

/** Coins a child has put into a plan. The terms are copied, so later changes to the plan do not touch them. */
export interface SavingDeposit {
  planId: string;
  title: string;
  coins: number;
  bonus: number;
  /** Market clock times (ms). */
  start: number;
  due: number;
}

export type FxCurrency = 'AUD' | 'USD' | 'CNY';

export interface FxSettings {
  currency: FxCurrency;
  baseCoinsPerUnit: number;
  todayRate: number;
  spreadPct: number;
  lastFxDate: string;
}

export interface CashOutRecord {
  id: string;
  heroId: HeroId;
  coinsSpent: number;
  realAmount: number;
  currency: FxCurrency;
  rateUsed: number;
  at: number;
}

export interface MarketState {
  /** Last prices of the old tickers, kept until every hero's old shares are converted. */
  quotes: Record<string, StockQuote>;
  /** Latest time (ms) the market has reached. It never goes back, so changing the iPad's clock shows no future prices. */
  clock: number;
  fx: FxSettings;
  plans: SavingPlan[];
  /** Names of old win-or-lose offers that were still open, so a parent can set new plans instead. */
  retiredOffers: string[];
  cashOuts: CashOutRecord[];
}

export interface StockHolding {
  shares: number;
  avgCost: number;
}

/** A finished win-or-lose offer from before saving plans. Kept as history only. */
export interface OfferBet {
  offerId: string;
  title: string;
  invested: number;
  settledAt: number;
  returned: number;
  won: boolean;
}

export interface Position {
  shares: number;
  /** Total paid for these shares, in cents of a coin. */
  cost: number;
}

export interface LimitOrder {
  id: number;
  side: 'buy' | 'sell';
  sym: string;
  qty: number;
  /** Cents of a coin for one share. A waiting buy order has qty × limit already taken out of the cash. */
  limit: number;
  at: number;
}

export interface TradeRecord {
  at: number;
  kind: 'buy' | 'sell' | 'dividend' | 'convert';
  sym: string;
  qty: number;
  /** Cents for one share. */
  px: number;
  /** Cents that moved: paid, received, or left over from a conversion. */
  amt: number;
  /** Cost of the shares bought or sold, in cents. */
  basis: number;
  limit?: true;
  /** Conversion only: how many old shares there were. */
  old?: number;
}

export interface PortfolioState {
  /** Shares with old tickers, waiting to be converted. */
  holdings: Record<string, StockHolding>;
  /** Coins, to the cent. */
  realizedPnl: number;
  /** 0–99 cents of change that go with the hero's whole coins. */
  cents: number;
  positions: Record<string, Position>;
  orders: LimitOrder[];
  trades: TradeRecord[];
  watch: string[];
  theme: '' | 'light' | 'dark';
  /** Market tick up to which dividends and orders are done. */
  settledTo: number;
  offerHistory: OfferBet[];
  /** Offers and saving plans already used once. */
  claimedOfferIds: string[];
  deposits: SavingDeposit[];
}

export type JobKind = 'craft' | 'deliver_mat' | 'clear_stages' | 'workshop_levels' | 'real_chore';

export interface JobOffer {
  id: string;
  title: string;
  emoji: string;
  standard: string;
  kind: JobKind;
  targetId?: string;
  targetCount: number;
  durationHours: number;
  rewardCoins: number;
  depositCoins: number;
  source: 'island' | 'parent';
  scheduledDate: string;
  active: boolean;
}

export interface ActiveContract {
  contractId: string;
  jobId: string;
  title: string;
  emoji: string;
  standard: string;
  kind: JobKind;
  targetId?: string;
  targetCount: number;
  progress: number;
  rewardCoins: number;
  depositCoins: number;
  signedAt: number;
  deadlineAt: number;
  status: 'active' | 'completed' | 'breached';
  resolvedAt?: number;
  source: 'island' | 'parent';
}

export interface ContractProgress {
  active: ActiveContract[];
  history: ActiveContract[];
  creditScore: number;
  completedCount: number;
  /** Kept from old saves; nothing counts missed jobs any more */
  breachedCount: number;
}

export interface PetGrowthRecord {
  xp: number;
  fedToday: number;
  bond: number;
  lastFedDate: string;
  /** Raising system (src/pets). Every owned pet gets one when the save is loaded. */
  care?: PetCare;
}

export type CareKind = 'feed' | 'wash' | 'play' | 'rest' | 'train';
export type PetStage = 'baby' | 'young' | 'grown';
export type PetTrait = 'foodie' | 'neat' | 'playful' | 'dreamy' | 'clever';
export type PetSkillId = 'toss' | 'guard' | 'slow' | 'heal' | 'nose' | 'gather';

export interface PetDay {
  date: string;
  counts: Record<CareKind, number>;
  xp: number;
  bond: number;
}

export interface PetCare {
  /** Epoch ms the four needs below were last worked out; 0 before the first visit */
  at: number;
  full: number;
  clean: number;
  energy: number;
  mood: number;
  /** Days on which she looked after this pet. Only ever goes up. */
  growth: number;
  nick: string;
  /** Settled when the pet is grown up */
  trait: PetTrait | '';
  habits: Record<CareKind, number>;
  /** Practice points per skill */
  skills: Partial<Record<PetSkillId, number>>;
  /** The skill used in runs; empty = the pet's own one */
  skill: PetSkillId | '';
  tasted: string[];
  /** Scarf colour, once two hearts unlocked it */
  scarf: string;
  today: PetDay;
  /** Earlier days with some care, the last used one at the end */
  past?: PetDay[];
}

export interface PetHome {
  items: string[];
  /** x and y are the centre of the piece, in percent of the room */
  placed: Array<{ id: string; x: number; y: number }>;
  wall: string;
  floor: string;
  /** Runs on `findDate` in which a pet brought something home */
  findDate: string;
  finds: number;
}

export interface PetDiaryEntry {
  date: string;
  pet: string;
  /** What happened, e.g. "met", "loves:gum_leaves", "young", "skill:toss:1" */
  what: string;
}

export interface FusedPetDef {
  id: string;
  name: string;
  emoji: string;
  parents: [string, string];
  tier: 'mythic';
  createdAt: number;
  colorA: string;
  colorB: string;
  blurb: string;
}

export interface PetProgress {
  growth: Record<string, PetGrowthRecord>;
  fused: FusedPetDef[];
  treats: Record<string, number>;
  home: PetHome;
  diary: PetDiaryEntry[];
}

export interface TownProgress {
  /** Place id -> level; missing means an empty plot */
  built: Record<string, number>;
  /** x is the middle and y the foot of the piece, in percent of the map */
  placed: Array<{ id: string; x: number; y: number }>;
  /** Factory works made at least once. The Factory itself forgets a work once it is sold. */
  made: string[];
}
