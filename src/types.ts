export type SpeedMultiplier = 1 | 1.5 | 2 | 3;
export type HeroId = 'smarthog' | 'marble' | 'rosebud';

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
  | 'lighthouse';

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
  /** Consecutive days with at least one finished stage (local calendar) */
  streakDays: number;
  /** Last check-in date as YYYY-MM-DD in local time; empty if never */
  lastCheckIn: string;
  /** Unopened chests, by rarity */
  chests: ChestRarity[];
  /** Owned item / skin ids */
  owned: string[];
  equipped: Equipped;
  training: { power: number; heart: number };
  coupons: CouponRecord[];
  /** Shared parent PIN for real-world coupons (empty until a parent sets it) */
  parentPin: string;
}

export type ChestRarity = 'wood' | 'silver' | 'gold';
export type ItemSlot = 'hat' | 'wand' | 'shield' | 'pet';

export interface Equipped {
  hat?: string;
  wand: string;
  shield?: string;
  pet?: string;
  skin: string;
}

export interface CouponRecord {
  couponId: string;
  boughtAt: number;
  usedAt?: number;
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
  bossHpLeftPct?: number;
  maxCombo?: number;
  monstersCleared?: number;
}
