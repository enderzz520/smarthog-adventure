import { secondsToday } from './library/progress';
import { localDateKey } from './rewards';
import { SANTA_PREVIEW } from './storage';
import type { SantaLog, SantaStep, SaveState } from './types';

/** Reading this long in the app on Christmas Day ticks the reading task. */
export const SANTA_READ_SECONDS = 180;
export const SANTA_STEPS: readonly SantaStep[] = ['quiz', 'run', 'read', 'game'];

export function isSantaDay(today = localDateKey()): boolean {
  return SANTA_PREVIEW || today.endsWith('-12-25');
}

export function santaDone(save: { santa: SantaLog }, today = localDateKey()): SantaStep[] {
  return save.santa.date === today ? save.santa.done : [];
}

/** Ticks one task. On any other day than Christmas the save stays as it is. */
export function markSanta(save: SaveState, step: SantaStep, today = localDateKey()): SaveState {
  const done = santaDone(save, today);
  if (!isSantaDay(today) || done.includes(step)) return save;
  return { ...save, santa: { date: today, done: [...done, step] } };
}

export function markSantaReading(save: SaveState, today = localDateKey()): SaveState {
  return secondsToday(save.library, today) >= SANTA_READ_SECONDS ? markSanta(save, 'read', today) : save;
}
