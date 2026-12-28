import type { I18nKey } from '../i18n';
import type { Loadout } from '../rewards';
import type { QuestionItem } from '../types';
import { nextVariant, swapSides } from './adaptive';
import { chaptersOf } from './chapters';
import { petPicture } from './monsterArt';
import type { SectionId } from './sections';

/* ---------- Classic Boss (Review Cove, Today's Adventure) ---------- */

export const BOSS_LANES = [-0.58, 0, 0.58];
export const BOSS_START_Z = 0.24;
export const BOSS_CONTACT_Z = 0.84;
export const STORM_ARMOR_WRONGS = 2;
/** Seconds the Boss needs to reach the hero */
export const BOSS_MARCH_SEC = 22;
/** Boss HP in seconds of plain auto-fire: a clean run, plus the only cost of each open miss */
const BOSS_HP_SEC = 12;
const BOSS_HP_SEC_PER_MISS = 1.75;
const BOSS_HP_MAX_MISSES = 5;
/** Shop gear, training and pets shorten the Boss fight by up to a quarter, never more */
const GEAR_MIN_FIGHT = 0.75;
/** Hero wand shot damage per tier; kept in sync with fireHeroVolley patterns */
const WAND_SHOT_DAMAGE = [[9], [11, 11], [13, 14, 13], [17, 20, 17], [19, 21, 24, 21, 19]];

export interface FirePower {
  wandLevel: number;
  squadCount: number;
  sizeLevel: number;
  powerPercent: number;
}

export function classicBoss(age: number, level: number): { name: string; texture: string } {
  if (age === 4) return { name: 'Cuddly Puff', texture: 'monster-t3' };
  return level <= 2 ? { name: 'Cloud-Dragon', texture: 'monster-t3' } : { name: 'Storm King', texture: 'boss-storm-king' };
}

/**
 * Sustained boss DPS of auto-fire alone, without holding (hero + buddies + Lv.5 turrets, ~10% crit average).
 * Measured in boss time (dt * fireSpeedScale), so it holds at every speed multiplier.
 */
export function estimatePlayerBossDps(opts: FirePower): number {
  const { wandLevel, squadCount, sizeLevel, powerPercent } = opts;
  const powerMult = powerPercent / 100;
  const rateBoost = 1 + (powerPercent - 100) * 0.0022;
  const heroMult = powerMult * (1 + (sizeLevel - 1) * 0.15);
  const shots = WAND_SHOT_DAMAGE[wandLevel - 1] ?? WAND_SHOT_DAMAGE[0];
  const heroVolley = shots.reduce((sum, dmg) => sum + Math.round(dmg * heroMult), 0);
  const buddyShots = Math.max(0, Math.min(squadCount - 1, 6));
  const buddyVolley = buddyShots * Math.round((5 + wandLevel * 1.5) * powerMult);
  const turretVolley = wandLevel >= 5 ? 2 * Math.round(14 * powerMult) : 0;
  return (heroVolley / 0.3 + buddyVolley / 0.55 + turretVolley / 0.42) * rateBoost * 1.1;
}

/** HP that lasts `seconds`. It follows the power earned in this run, so gear makes the fight shorter but answers decide it. */
export function bossHpFor(power: FirePower, lo: Loadout | undefined, seconds: number): number {
  const withGear = estimatePlayerBossDps(power);
  const withoutGear = estimatePlayerBossDps({
    wandLevel: Math.max(1, power.wandLevel - ((lo?.startWand ?? 1) - 1)),
    squadCount: Math.max(1, power.squadCount - (lo?.bonusBuddies ?? 0)),
    sizeLevel: power.sizeLevel,
    powerPercent: power.powerPercent - (lo?.bonusPower ?? 0),
  });
  return Math.round(Math.max(withoutGear, withGear * GEAR_MIN_FIGHT) * seconds);
}

export const classicBossSeconds = (misses: number): number =>
  BOSS_HP_SEC + BOSS_HP_SEC_PER_MISS * Math.min(BOSS_HP_MAX_MISSES, misses);

/* ---------- Shield Bosses (islands with chapters, src/game/chapters.ts) ---------- */

/**
 * One move = one skill, announced before it starts.
 * Doors: two doors, one is the question's own wrong answer. Sections: a stretch of road to get through.
 */
export interface MoveDef {
  icon: string;
  title: I18nKey;
  hint: I18nKey;
  door?: { swap?: boolean };
  section?: { id: SectionId; rows?: number };
}

export type MoveId = 'copycat' | 'swap' | 'thunder' | 'twin' | 'compare' | 'echo' | 'toss' | 'wave' | 'roll' | 'sweep' | 'makeTen' | 'times' | 'halves';

export const BOSS_MOVES: Record<MoveId, MoveDef> = {
  /** Reading the question */
  copycat: { icon: '🚪', title: 'moveCopycat', hint: 'moveDoorHint', door: {} },
  /** Staying alert: the doors trade places once */
  swap: { icon: '🔄', title: 'moveSwap', hint: 'moveDoorHint', door: { swap: true } },
  /** Reacting in time */
  thunder: { icon: '⚡', title: 'moveThunder', hint: 'moveThunderHint', section: { id: 'thunder', rows: 4 } },
  /** Knowing the answer: both doors look right */
  twin: { icon: '👯', title: 'moveTwin', hint: 'moveDoorHint', door: {} },
  /** Comparing numbers */
  compare: { icon: '🔢', title: 'moveCompare', hint: 'moveCompareSmall', section: { id: 'compare' } },
  /** Remembering a pattern */
  echo: { icon: '🪷', title: 'moveEcho', hint: 'twistLiliesHint', section: { id: 'lilies' } },
  /** Small Bosses throw stones */
  toss: { icon: '🪨', title: 'moveToss', hint: 'twistRocksHint', section: { id: 'rocks', rows: 4 } },
  wave: { icon: '🌊', title: 'twistTide', hint: 'twistTideHint', section: { id: 'tide', rows: 3 } },
  /** Seeing where things are going */
  roll: { icon: '🪨', title: 'twistRoll', hint: 'twistRollHint', section: { id: 'roll', rows: 4 } },
  /** Waiting for the right moment */
  sweep: { icon: '⚡', title: 'twistSweep', hint: 'twistSweepHint', section: { id: 'sweep' } },
  /** Doing sums */
  makeTen: { icon: '🧮', title: 'twistTen', hint: 'twistTenHint', section: { id: 'makeTen' } },
  times: { icon: '🔢', title: 'twistTimes', hint: 'twistTimesHint', section: { id: 'times' } },
  halves: { icon: '🍕', title: 'twistHalves', hint: 'twistHalvesHint', section: { id: 'halves' } },
};

export interface BossArt {
  key: string;
  file: string;
  /** Picture height for a Boss of size 1, as a share of the usual height, so every body looks equally big */
  tall: number;
  /** Where the feet are, as a fraction of the picture's height from the top */
  foot: number;
}

export interface BossDef {
  name: I18nKey;
  /** Texture and picture. A new drawing only needs a new file here (docs/ART-STYLE.md). */
  art: BossArt;
  /** 1 = as big as the classic Boss */
  size: number;
  /** One shield per move. The last chapter's new move always comes last. */
  moves: MoveId[];
}

const ART: Record<'crab' | 'berry' | 'dragon' | 'snail' | 'storm', BossArt> = {
  crab: { key: 'monster-t1', file: petPicture('pet_mon_puff'), tall: 1.08, foot: 0.98 },
  berry: { key: 'monster-t2', file: petPicture('pet_mon_sparkling'), tall: 1.02, foot: 0.98 },
  dragon: { key: 'monster-t3', file: petPicture('pet_boss_cloud_dragon'), tall: 0.97, foot: 0.985 },
  snail: { key: 'monster-snail', file: './assets/pencil/monster-snail.webp', tall: 1, foot: 0.97 },
  storm: { key: 'boss-storm-king', file: petPicture('pet_boss_storm_king'), tall: 1.02, foot: 0.985 },
};

export type BossId =
  | 'berry' | 'snail' | 'littleStorm' | 'dragon' | 'claw' | 'stormKing'
  | 'rockSnail' | 'tenStorm'
  | 'waveClaw' | 'rollBerry' | 'timesKing'
  | 'swapSnail' | 'sweepStorm' | 'echoDragon' | 'halfKing';

export const BOSSES: Record<BossId, BossDef> = {
  berry: { name: 'bossBerry', art: ART.berry, size: 0.95, moves: ['copycat', 'copycat'] },
  snail: { name: 'bossSnail', art: ART.snail, size: 0.9, moves: ['copycat', 'swap'] },
  littleStorm: { name: 'bossLittleStorm', art: ART.storm, size: 0.8, moves: ['swap', 'thunder', 'copycat'] },
  dragon: { name: 'bossDragon', art: ART.dragon, size: 1.05, moves: ['thunder', 'swap', 'twin'] },
  claw: { name: 'bossClaw', art: ART.crab, size: 1, moves: ['twin', 'thunder', 'compare'] },
  stormKing: { name: 'bossStormKing', art: ART.storm, size: 1.15, moves: ['twin', 'compare', 'swap', 'echo'] },
  // Island 6: each fight ends with the new thing of its chapter
  rockSnail: { name: 'bossSnail', art: ART.snail, size: 0.9, moves: ['copycat', 'toss'] },
  tenStorm: { name: 'bossLittleStorm', art: ART.storm, size: 0.8, moves: ['copycat', 'toss', 'makeTen'] },
  // Island 8
  waveClaw: { name: 'bossClaw', art: ART.crab, size: 1, moves: ['copycat', 'wave'] },
  rollBerry: { name: 'bossBerry', art: ART.berry, size: 0.95, moves: ['swap', 'wave', 'roll'] },
  timesKing: { name: 'bossStormKing', art: ART.storm, size: 1.15, moves: ['twin', 'roll', 'times'] },
  // Island 9
  swapSnail: { name: 'bossSnail', art: ART.snail, size: 0.9, moves: ['twin', 'toss', 'swap'] },
  sweepStorm: { name: 'bossLittleStorm', art: ART.storm, size: 0.8, moves: ['swap', 'sweep'] },
  echoDragon: { name: 'bossDragon', art: ART.dragon, size: 1.05, moves: ['twin', 'sweep', 'echo'] },
  halfKing: { name: 'bossStormKing', art: ART.storm, size: 1.15, moves: ['twin', 'compare', 'sweep', 'halves'] },
};

/** Guards the end of some short stages: one move, one shield, never costs a star. */
export const MINI_BOSSES: BossDef[] = [
  { name: 'miniPuff', art: ART.crab, size: 0.6, moves: ['toss'] },
  { name: 'miniSnail', art: ART.snail, size: 0.6, moves: ['toss'] },
];

/** Pictures of the big Bosses of an island, in the order she meets them */
export function islandBosses(age: number): string[] {
  const chapters = chaptersOf(age);
  return (chapters.length ? chapters.map((c) => BOSSES[c.boss].art) : [ART.dragon, ART.storm]).map((a) => a.file);
}

/** Every picture the shield Bosses need, for preloading */
export const BOSS_ART = Object.values(ART);

/** Seconds of plain auto-fire to use up one shield's worth of HP once it is broken */
export const OPEN_SEC = 2.4;
/** This many failed moves are simply tried again; after one more the Boss flies home */
const FREE_MISSES = 2;

/** Counts shields. The Boss never wins: it is beaten, or it flies home. */
export class ShieldFight {
  broken = 0;
  misses = 0;

  constructor(
    readonly def: BossDef,
    readonly mini: boolean,
    private freeMisses = FREE_MISSES
  ) {}

  get move(): MoveDef {
    return BOSS_MOVES[this.def.moves[Math.min(this.broken, this.def.moves.length - 1)]];
  }

  get shieldsLeft(): number {
    return this.def.moves.length - this.broken;
  }

  /** What happens after a move */
  after(ok: boolean): 'open' | 'again' | 'home' {
    if (ok) {
      this.broken++;
      return 'open';
    }
    this.misses++;
    return this.misses > (this.mini ? 1 : this.freeMisses) ? 'home' : 'again';
  }
}

/**
 * A question of this stage for two Boss doors. The fake door is the question's own wrong answer: an answer to another
 * question can be told apart without knowing anything.
 * She has just met it in the run, so a topic with variants comes back with other numbers, and the sides are mixed.
 */
export function doorQuestion(
  questions: QuestionItem[],
  asked: Set<string>,
  missed: string[],
  random: () => number = Math.random
): QuestionItem {
  const fresh = questions.filter((q) => !asked.has(q.topicId));
  const pool = fresh.length > 0 ? fresh : questions;
  // Missed questions first: seeing them again helps most
  const again = pool.filter((q) => missed.includes(q.topicId));
  const list = again.length > 0 ? again : pool;
  const q = nextVariant(list[Math.floor(random() * list.length)]);
  asked.add(q.topicId);
  return random() < 0.5 ? swapSides(q) : q;
}
