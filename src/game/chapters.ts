import type { I18nKey } from '../i18n';
import type { BiomeId, StageData } from '../types';
import type { BossId } from './bosses';
import type { TwistId } from './sections';

/**
 * Islands whose stages are grouped into chapters. An island joins by adding one entry to ISLAND_CHAPTERS;
 * islands without one keep the classic run and Boss.
 * Right answer = a bridge over the gap. Wrong answer = the way round, with a stone or a puddle on it.
 */
export interface Chapter {
  name: I18nKey;
  icon: string;
  /** The new thing on the road in this chapter. Earlier chapters' twists come back in between. */
  twist: TwistId;
  /** First chapter only: the thing that comes in between, from an easier island */
  old?: TwistId;
  /** Waits at the end of the last stage */
  boss: BossId;
  /** How many stages; 6 when left out */
  stages?: 5 | 7;
  /** All stages of the chapter are here and named after it. Without it, each stage has its own place. */
  biome?: BiomeId;
}

/** What comes after questions 2, 4, 6 and 8 */
type Slot = 'new' | 'old' | 'math' | 'none';

interface Step {
  slots: Slot[];
  ending: 'finish' | 'mini' | 'boss';
}

/** The stages of one chapter, in order. Only the last one has the big Boss, so the others are shorter. */
const STEPS: Step[] = [
  { slots: ['new', 'none', 'new', 'none'], ending: 'finish' },
  { slots: ['old', 'math', 'new', 'none'], ending: 'mini' },
  { slots: ['new', 'none', 'old', 'none'], ending: 'finish' },
  { slots: ['new', 'math', 'old', 'none'], ending: 'mini' },
  { slots: ['old', 'new', 'none', 'new'], ending: 'finish' },
  { slots: ['new', 'math', 'old', 'math'], ending: 'boss' },
];

/** Which of the steps above a chapter of 5, 6 or 7 stages uses */
const STEPS_FOR = { 5: [0, 1, 3, 4, 5], 6: [0, 1, 2, 3, 4, 5], 7: [0, 1, 2, 3, 4, 1, 5] };

const ISLAND_CHAPTERS: Partial<Record<number, Chapter[]>> = {
  6: [
    { name: 'chapterShell', icon: '🐚', twist: 'rocks', boss: 'berry' },
    { name: 'chapterDuck', icon: '🦆', twist: 'raft', boss: 'rockSnail' },
    { name: 'chapterTen', icon: '🧮', twist: 'makeTen', boss: 'tenStorm', stages: 5 },
  ],
  7: [
    { name: 'chapterPebble', icon: '🪨', twist: 'rocks', boss: 'berry' },
    { name: 'chapterRaft', icon: '🛶', twist: 'raft', boss: 'snail' },
    { name: 'chapterRope', icon: '🌉', twist: 'rope', boss: 'littleStorm' },
    { name: 'chapterStones', icon: '🔢', twist: 'stones', boss: 'dragon' },
    { name: 'chapterTide', icon: '🌊', twist: 'tide', boss: 'claw' },
    { name: 'chapterLily', icon: '🪷', twist: 'lilies', boss: 'stormKing' },
  ],
  8: [
    { name: 'chapterSplash', icon: '🌊', twist: 'tide', old: 'rocks', boss: 'waveClaw' },
    { name: 'chapterRumble', icon: '🪨', twist: 'roll', boss: 'rollBerry' },
    { name: 'chapterSwing', icon: '🌉', twist: 'rope', boss: 'dragon', stages: 7 },
    { name: 'chapterTimes', icon: '🏰', twist: 'times', boss: 'timesKing', stages: 7 },
  ],
  9: [
    { name: 'chapterSkip', icon: '🔢', twist: 'stones', old: 'raft', boss: 'swapSnail' },
    { name: 'chapterLightning', icon: '⚡', twist: 'sweep', boss: 'sweepStorm' },
    { name: 'chapterPeak', icon: '💎', twist: 'compare', boss: 'claw' },
    { name: 'chapterMoon', icon: '🪷', twist: 'lilies', boss: 'echoDragon', stages: 7 },
    { name: 'chapterHalf', icon: '🍕', twist: 'halves', boss: 'halfKing', stages: 7 },
  ],
  // Year 5 Island. A new backdrop for a chapter only needs another `biome` here.
  10: [
    { name: 'chapterCastle', icon: '🏰', twist: 'tide', boss: 'claw', biome: 'castle' },
    { name: 'chapterLibrary', icon: '📚', twist: 'stones', boss: 'dragon', biome: 'library' },
    { name: 'chapterFire', icon: '🔥', twist: 'rope', boss: 'stormKing', biome: 'fire' },
  ],
};

/** Hardness of the twists on the first and the last stage. These islands also show the way once when something is new. */
const RAMP: Partial<Record<number, [number, number]>> = { 6: [0, 0.4], 8: [0.3, 0.8], 9: [0.45, 1] };

export interface StagePlan {
  age: number;
  chapter: Chapter;
  /** Number of the chapter and of the stage in it, from 0 */
  at: number;
  step: number;
  /** 0 = first stage of the island, 1 = last one */
  level: number;
  slots: Array<TwistId | 'math' | 'none'>;
  ending: Step['ending'];
  /** Which small Boss, if there is one */
  mini: number;
  /** Everything she has met on this island before this stage; null on islands that never show the way */
  known: TwistId[] | null;
  /** Challenge questions allowed in this run; short stages get one */
  maxChallenges: number;
}

export const chaptersOf = (age: number): Chapter[] => ISLAND_CHAPTERS[age] ?? [];

export function stagePlan(age: number, stageIndex: number): StagePlan | null {
  const chapters = chaptersOf(age);
  if (chapters.length === 0 || stageIndex < 0) return null;
  const last = chapters.reduce((sum, c) => sum + (c.stages ?? 6), 0) - 1;
  const index = Math.min(stageIndex, last);
  let at = 0;
  let step = index;
  while (step >= (chapters[at].stages ?? 6)) step -= chapters[at++].stages ?? 6;
  const chapter = chapters[at];
  const old = at === 0 ? (chapter.old ?? chapter.twist) : chapters[(at + step) % at].twist;
  const { slots, ending } = STEPS[STEPS_FOR[chapter.stages ?? 6][step]];
  const [from, to] = RAMP[age] ?? [0, 1];
  return {
    age,
    chapter,
    at,
    step,
    level: from + (index / last) * (to - from),
    slots: slots.map((s) => (s === 'new' ? chapter.twist : s === 'old' ? old : s)),
    ending,
    mini: RAMP[age] ? at : Math.round((index / last) * 35),
    known: RAMP[age] ? [...chapters.slice(0, at + Number(step > 0)).map((c) => c.twist), ...(index > 1 && chapters[0].old ? [chapters[0].old] : [])] : null,
    maxChallenges: ending === 'boss' ? 2 : 1,
  };
}

/** On an island whose chapters have a place, each stage gets that place and is named after it: the question file knows neither */
export const withChapterPlaces = (age: number, stages: StageData[], t: (key: I18nKey) => string): StageData[] =>
  stages.map((s) => {
    const plan = stagePlan(age, s.index);
    return plan?.chapter.biome ? { ...s, biome: plan.chapter.biome, title: `${t(plan.chapter.name)} ${plan.step + 1}` } : s;
  });
