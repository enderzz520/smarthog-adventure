import type { PetStage } from '../types';

export type PetAction = 'idle' | 'happy' | 'eat' | 'sleep';
export const PET_STAGES: readonly PetStage[] = ['baby', 'young', 'grown'];
export const PET_ACTIONS: readonly PetAction[] = ['idle', 'happy', 'eat', 'sleep'];

/** Drawn by scripts/pencil-pets.py. Awake and asleep are pictures; hopping and chewing move the awake one (pets.css). */
const DRAWN = [
  'pet_quokka', 'pet_wood_owl', 'pet_mon_puff', 'pet_mon_sparkling', 'pet_mon_ember', 'pet_mon_frost',
  'pet_boss_cloud_dragon', 'pet_boss_storm_king', 'pet_boss_reef_titan', 'pet_boss_star_emperor',
  'pet_fuse_wombala', 'pet_fuse_skyhopper', 'pet_fuse_riverowl', 'pet_fuse_pebbleguard',
  'pet_fuse_sunbird', 'pet_fuse_starhop', 'pet_fuse_sky_emperor', 'pet_fuse_cloud_koala',
];
/** These keep their first picture at every stage (rewards.ts, ITEM_ART) and only got a sleeping one */
const SLEEP_ONLY = ['pet_wombat', 'pet_koala', 'pet_joey', 'pet_platypus', 'pet_kookaburra'];

const eachStage = (ids: string[], frames: (id: string, stage: PetStage) => Partial<Record<PetAction, string>>) =>
  Object.fromEntries(ids.flatMap((id) => PET_STAGES.map((stage) => [`${id}@${stage}`, frames(id, stage)])));

/** Key: `<petId>@<stage>`. A missing action uses the same stage's idle drawing. */
export const PET_FRAMES: Record<string, Partial<Record<PetAction, string>>> = {
  ...eachStage(DRAWN, (id, stage) => ({
    idle: `./assets/pencil/pets/${id}-${stage}.webp`,
    sleep: `./assets/pencil/pets/${id}-${stage}-sleep.webp`,
  })),
  ...eachStage(SLEEP_ONLY, (id) => ({ sleep: `./assets/pencil/pets/${id}-sleep.webp` })),
};

export function petFrame(petId: string, stage: PetStage, action: PetAction): string | null {
  return PET_FRAMES[`${petId}@${stage}`]?.[action] ?? null;
}

export function hasPetFrame(petId: string, stage: PetStage, action: PetAction): boolean {
  return petFrame(petId, stage, action) !== null;
}
