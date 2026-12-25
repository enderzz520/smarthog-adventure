import { el } from '../ui/dom';
import type { FxId, HouseId } from './data.ts';

// All pictures are drawn by scripts/pencil-town.py. Buildings are square with the foot of the building
// at the bottom edge; the map is 4:3.
const pencil = (name: string): string => `./assets/pencil/town/${name}.webp`;

/** Every picture of the town, by key. The check uses this to see that none is missing. */
export const townSrc = {
  map: () => pencil('map'),
  /** Level 0 is the empty plot */
  place: (id: string, level: number) => pencil(level ? `${id}-${level}` : 'plot'),
  house: (id: HouseId) => pencil(`house-${id}`),
  resident: (id: string) => pencil(`resident-${id}`),
  decor: (id: string) => pencil(`decor-${id}`),
  fx: (id: FxId) => pencil(`fx-${id}`),
  treat: (id: string) => pencil(`treat-${id}`),
};

export const picture = (src: string, className = '', alt = '') =>
  el('img', { className, attrs: { src, alt, draggable: 'false', decoding: 'async' } });
