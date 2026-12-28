import type { RunState } from './game/RunnerScene';
import type { HeroId, StageData } from './types';

/** A stage or Today's Adventure that was left in the middle. Its answers are in the save already; coins and stars are not. */
export interface HalfRun {
  heroId: HeroId;
  day: string;
  age: number;
  /** With the numbers and sides this run has */
  stage: StageData;
  isAdventure: boolean;
  state: RunState;
}

/** A key of its own, like the text size of the reader: it is not part of the save, of save codes or of Merge. */
const KEY = 'smarthog_half_run';
/** Built into the name of this file. Another release may count or ask differently, so it does not go on with an old run. */
const RELEASE = import.meta.url;

export function dropHalfRun(): void {
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    // No storage, so nothing was kept
  }
}

export function keepHalfRun(run: HalfRun): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify({ ...run, release: RELEASE }));
  } catch {
    dropHalfRun(); // no room: an older place would ask questions again that are answered
  }
}

/** The run this hero can go on with today. One of another hero, day or release, or one that cannot be read, is dropped. */
export function findHalfRun(heroId: HeroId, today: string): HalfRun | null {
  try {
    const text = window.localStorage.getItem(KEY);
    if (!text) return null;
    const run = JSON.parse(text);
    const at = run.state.index;
    if (run.release === RELEASE && run.heroId === heroId && run.day === today && at >= 0 && at < run.stage.questions.length) return run;
  } catch {
    // Damaged: dropped below
  }
  dropHalfRun();
  return null;
}
