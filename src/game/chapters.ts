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
  /** Waits at the end of the last stage */
  boss: BossId;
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

const ISLAND_CHAPTERS: Partial<Record<number, Chapter[]>> = {
  7: [
    { name: 'chapterPebble', icon: '🪨', twist: 'rocks', boss: 'berry' },
    { name: 'chapterRaft', icon: '🛶', twist: 'raft', boss: 'snail' },
    { name: 'chapterRope', icon: '🌉', twist: 'rope', boss: 'littleStorm' },
    { name: 'chapterStones', icon: '🔢', twist: 'stones', boss: 'dragon' },
    { name: 'chapterTide', icon: '🌊', twist: 'tide', boss: 'claw' },
    { name: 'chapterLily', icon: '🪷', twist: 'lilies', boss: 'stormKing' },
  ],
  // Year 5 Island. A new backdrop for a chapter only needs another `biome` here.
  10: [
    { name: 'chapterReef', icon: '🐠', twist: 'tide', boss: 'claw', biome: 'reef' },
    { name: 'chapterCrystal', icon: '💎', twist: 'stones', boss: 'dragon', biome: 'crystal' },
    { name: 'chapterVolcano', icon: '🌋', twist: 'rope', boss: 'stormKing', biome: 'volcano' },
  ],
};

export const STAGES_PER_CHAPTER = STEPS.length;

export interface StagePlan {
  chapter: Chapter;
  /** 0 = first stage of the island, 1 = last one */
  level: number;
  slots: Array<TwistId | 'math' | 'none'>;
  ending: Step['ending'];
  /** Challenge questions allowed in this run; short stages get one */
  maxChallenges: number;
}

export const chaptersOf = (age: number): Chapter[] => ISLAND_CHAPTERS[age] ?? [];

export function stagePlan(age: number, stageIndex: number): StagePlan | null {
  const chapters = chaptersOf(age);
  if (chapters.length === 0 || stageIndex < 0) return null;
  const last = chapters.length * STEPS.length - 1;
  const index = Math.min(stageIndex, last);
  const at = Math.floor(index / STEPS.length);
  const step = index % STEPS.length;
  const chapter = chapters[at];
  const old = at === 0 ? chapter : chapters[(at + step) % at];
  return {
    chapter,
    level: index / last,
    slots: STEPS[step].slots.map((s) => (s === 'new' ? chapter.twist : s === 'old' ? old.twist : s)),
    ending: STEPS[step].ending,
    maxChallenges: STEPS[step].ending === 'boss' ? 2 : 1,
  };
}

/** On an island whose chapters have a place, each stage gets that place and is named after it: the question file knows neither */
export const withChapterPlaces = (age: number, stages: StageData[], t: (key: I18nKey) => string): StageData[] =>
  stages.map((s) => {
    const chapter = stagePlan(age, s.index)?.chapter;
    return chapter?.biome ? { ...s, biome: chapter.biome, title: `${t(chapter.name)} ${(s.index % STEPS.length) + 1}` } : s;
  });
