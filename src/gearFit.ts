import type { ItemSlot } from './types';

export type PuppetSlot = Exclude<ItemSlot, 'pet'>;

/**
 * Coloured-pencil gear (public/assets/pencil/gear/<id>.webp) and how each piece sits on its mount.
 * One entry per item fits every hero; hero differences live in src/heroRig.ts only.
 * Also list the id in PENCIL_GEAR (src/rewards.ts).
 * Items without an entry still use the older box in HERO_ANCHORS until they are redrawn.
 */
export interface GearFit {
  /** Point of the picture that lands on the mount, 0..1 from its top-left corner */
  pivot: [number, number];
  /**
   * Picture width compared with the mount: head width (hat), pupil distance (glasses, makeup),
   * shoulder width (cape; its height is the hero's `back.len`), foot length (shoes). Wands: picture height compared with hero height.
   */
  size: number;
  /** Second piece in front of the body, e.g. the bow that ties a cape: gear/<id>_front.webp. Width compared with pupil distance. */
  front?: { pivot: [number, number]; size: number };
}

export const GEAR_FITS: Record<string, GearFit> = {
  hat_wizard: { pivot: [0.5, 0.88], size: 1.42 },
  glasses_heart: { pivot: [0.5, 0.5], size: 2.05 },
  makeup_butterfly: { pivot: [0.5, 0.5], size: 0.7 },
  cape_hero: {
    pivot: [0.5, 0.05],
    size: 1.75,
    front: { pivot: [0.5, 0.4], size: 0.85 },
  },
  wand_flower: { pivot: [0.5, 0.78], size: 0.5 },
  shoes_rainboots: { pivot: [0.62, 0.97], size: 1.15 },
};
