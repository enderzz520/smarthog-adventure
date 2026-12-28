import { captureIdsForStage, getAllOwnedPets, NAMED_FUSIONS, petKindOf } from '../economy/pets.ts';
import { CRAFT_RECIPES } from '../economy/factory.ts';
import { isYear5 } from '../guests.ts';
import { BOOKS } from '../library/books.ts';
import { SPECIES } from '../pets/data.ts';
import { ITEM_BY_ID } from '../rewards.ts';
import type { SaveState } from '../types';
import { MONSTERS, PLACES } from './data.ts';
import { levelOf } from './town.ts';

// The Collection is worked out from what the save already knows. The one thing it did not know is which Factory
// works she made and then sold: rememberWorks() keeps those ids in town.made.

export interface CollectionEntry {
  id: string;
  name: string;
  found: boolean;
  /** Shown while it is missing */
  how: string;
}
export type SectionId = 'monsters' | 'pets' | 'works' | 'books' | 'places';

function worksInSight(save: SaveState): Set<string> {
  const ids = new Set(save.town.made);
  for (const [id, n] of Object.entries(save.factory.craftedBag)) if (n > 0) ids.add(id);
  for (const l of save.stallListings) if (l.seller === save.heroId) ids.add(l.recipeId);
  for (const c of [...save.contracts.active, ...save.contracts.history]) {
    if (c.kind === 'craft' && c.status === 'completed' && c.targetId) ids.add(c.targetId);
  }
  for (const r of CRAFT_RECIPES) if (r.wearableItemId && save.owned.includes(r.wearableItemId)) ids.add(r.id);
  return ids;
}

/** Same save back when there is nothing new. */
export function rememberWorks(save: SaveState, justMade?: string): SaveState {
  const seen = worksInSight(save);
  if (justMade) seen.add(justMade);
  const made = CRAFT_RECIPES.map((r) => r.id).filter((id) => seen.has(id));
  return made.every((id) => save.town.made.includes(id)) ? save : { ...save, town: { ...save.town, made } };
}

export function collectionOf(save: SaveState): Record<SectionId, CollectionEntry[]> {
  // A won stage shows whom she met there, also in saves from before monsters could be tamed
  const met = new Set(save.owned);
  for (const [key, stars] of Object.entries(save.stageStars)) {
    const [age, stage] = key.split('-').map(Number);
    if (stars > 0) for (const m of captureIdsForStage(age, stage)) met.add(m.id);
  }
  const works = worksInSight(save);
  const pets = getAllOwnedPets(save).filter((p) => p.kind === 'classic' || p.kind === 'fused');
  const petIds = new Set(pets.map((p) => p.id));
  const missingPets = [
    ...Object.keys(SPECIES).filter((id) => petKindOf(id) === 'classic'),
    ...NAMED_FUSIONS.map((f) => f.id),
  ].filter((id) => !petIds.has(id));
  return {
    monsters: MONSTERS.map((m) => ({ id: m.id, name: met.has(m.id) ? ITEM_BY_ID.get(m.id)!.name : '?', found: met.has(m.id), how: (isYear5(save.heroId) && m.year5) || m.how })),
    pets: [
      ...pets.map((p) => ({ id: p.id, name: p.name, found: true, how: '' })),
      ...missingPets.map((id) => ({
        id,
        name: '?',
        found: false,
        how: id.startsWith('pet_fuse_') ? 'Fusion Lab in the Pet Sanctuary' : id === 'pet_wood_owl' ? 'Make it in the Factory' : 'Style Studio shop',
      })),
    ],
    works: CRAFT_RECIPES.map((r) => ({ id: r.id, name: r.name, found: works.has(r.id), how: 'Make it in the Factory' })),
    books: BOOKS.map((b) => ({
      id: b.id,
      name: b.title,
      found: Boolean(save.library.books[b.id]?.finishedOn),
      how: b.load ? 'Read it in the Library' : 'Borrow it and read it. A grown-up ticks it off.',
    })),
    places: PLACES.map((p) => ({
      id: p.id,
      name: p.name,
      found: levelOf(save.town, p.id) > 0,
      how: `Build it in town for ${p.levels[0].price} coins`,
    })),
  };
}
