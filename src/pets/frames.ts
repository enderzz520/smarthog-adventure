import type { PetStage } from '../types';

export type PetAction = 'idle' | 'happy' | 'eat' | 'sleep';
export const PET_STAGES: readonly PetStage[] = ['baby', 'young', 'grown'];
export const PET_ACTIONS: readonly PetAction[] = ['idle', 'happy', 'eat', 'sleep'];

/** Pets drawn by scripts/pencil-pets.py. Awake and asleep are pictures; hopping and chewing move the awake one (pets.css). */
const DRAWN = ['pet_koala', 'pet_boss_cloud_dragon'];

/** Key: `<petId>@<stage>`. A missing action uses the same stage's idle drawing. */
export const PET_FRAMES: Record<string, Partial<Record<PetAction, string>>> = Object.fromEntries(
  DRAWN.flatMap((id) =>
    PET_STAGES.map((stage) => {
      const file = `./assets/pencil/pets/${id}-${stage}`;
      return [`${id}@${stage}`, { idle: `${file}.webp`, sleep: `${file}-sleep.webp` }];
    })
  )
);

export function petFrame(petId: string, stage: PetStage, action: PetAction): string | null {
  return PET_FRAMES[`${petId}@${stage}`]?.[action] ?? null;
}

export function hasPetFrame(petId: string, stage: PetStage, action: PetAction): boolean {
  return petFrame(petId, stage, action) !== null;
}
