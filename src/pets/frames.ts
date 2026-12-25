import type { PetStage } from '../types';

export type PetAction = 'idle' | 'happy' | 'eat' | 'sleep';
export const PET_STAGES: readonly PetStage[] = ['baby', 'young', 'grown'];
export const PET_ACTIONS: readonly PetAction[] = ['idle', 'happy', 'eat', 'sleep'];

/**
 * The one place to plug in final pet drawings. Key: `<petId>@<stage>`, value: one image per action, e.g.
 *   'pet_wombat@baby': { idle: './assets/pets/pet_wombat-baby-idle.png', sleep: '...' }
 * Anything missing falls back to the same stage's idle drawing, then to today's artwork with a stage frame.
 */
export const PET_FRAMES: Record<string, Partial<Record<PetAction, string>>> = {};

export function petFrame(petId: string, stage: PetStage, action: PetAction): string | null {
  return PET_FRAMES[`${petId}@${stage}`]?.[action] ?? null;
}

export function hasPetFrame(petId: string, stage: PetStage, action: PetAction): boolean {
  return petFrame(petId, stage, action) !== null;
}
