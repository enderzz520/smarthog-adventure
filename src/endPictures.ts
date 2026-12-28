import { backdropFor } from './biomes';
import { captureIdsForStage } from './economy/pets';
import { MATERIALS } from './economy/factory';
import { islandBosses } from './game/bosses';
import { GEAR_FITS } from './gearFit';
import { careOf, stageOf } from './pets/care';
import { petFrame } from './pets/frames';
import { ITEMS, itemArtUrl } from './rewards';
import type { IslandData, SaveState } from './types';
import { uiArt } from './ui/dom';
import { SHEETS } from './ui/iconSheet';

/**
 * The pictures she may see once this run is over: stage clear, a lost Boss, the chests and, before the last stage of
 * `island`, its photo. About 4 MB for a new player, and only the first time.
 */
export function endPictures(save: SaveState, age: number, stageIndex: number, island: IslandData | null): string[] {
  // Which three things a chest holds is only known when it is there
  const prizes = ITEMS.filter((i) => !i.craftOnly && i.price > 0 && !save.owned.includes(i.id)).map((i) => i.id);
  const isLastStage = island?.stages.every((s) => s.index === stageIndex || save.stageStars[`${age}-${s.index}`]);
  return [
    ...(['star', 'star_empty', 'xp'] as const).map(uiArt),
    ...SHEETS.map((s) => s.url),
    './assets/items/coin.png',
    ...['wood', 'silver', 'gold'].flatMap((r) => ['closed.png', 'big.webp', 'open.png'].map((look) => `./assets/items/chest_${r}_${look}`)),
    ...Object.keys(MATERIALS).map((id) => `./assets/pencil/food/mat_${id}.webp`),
    ...captureIdsForStage(age, stageIndex).map(({ id }) => petFrame(id, stageOf(careOf(save, id)), 'idle')),
    ...prizes.map(itemArtUrl),
    ...prizes.filter((id) => GEAR_FITS[id]?.front).map((id) => `./assets/pencil/gear/${id}_front.webp`),
    ...(island && isLastStage ? [...islandBosses(age), `./assets/art/${backdropFor(island.stages[island.stages.length - 1].biome).file}.webp`] : []),
  ].filter((src) => src !== null);
}
