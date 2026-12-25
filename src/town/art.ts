import { el } from '../ui/dom';
import type { FxId, HouseId } from './data.ts';

// All pictures are drawn by scripts/pencil-town.py. Buildings are square with the foot of the building
// at the bottom edge; the map is 4:3.
const pencil = (name: string): string => `./assets/pencil/town/${name}.webp`;

/** Every picture of the town, by key. The check uses this to see that none is missing. */
export const townSrc = {
  map: () => pencil('map'),
  sea: () => pencil('sea'),
  /** The empty plots side by side; plotArt() shows one of them */
  plots: () => pencil('plots'),
  place: (id: string, level: number) => pencil(`${id}-${level}`),
  house: (id: HouseId) => pencil(`house-${id}`),
  resident: (id: string) => pencil(`resident-${id}`),
  decor: (id: string) => pencil(`decor-${id}`),
  fx: (id: FxId) => pencil(`fx-${id}`),
  treat: (id: string) => pencil(`treat-${id}`),
};

export const picture = (src: string, className = '', alt = '') =>
  el('img', { className, attrs: { src, alt, draggable: 'false', decoding: 'async' } });

/** Neighbours never look the same: sun sign, crate, fence or balloon */
const PLOT_LOOK: Record<string, number> = {
  clock: 0, observatory: 1, lighthouse: 3, bakery: 2, bookshop: 0, garden: 3, post: 2, playground: 1, park: 1, bandstand: 3, treehouse: 0, dock: 2,
};
export const plotArt = (id: string): HTMLElement => {
  const node = el('span', { className: 'town-spot-img town-plot' });
  node.style.backgroundImage = `url(${townSrc.plots()})`;
  node.style.backgroundPositionX = `${((PLOT_LOOK[id] ?? 0) / 3) * 100}%`;
  return node;
};
