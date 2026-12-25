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
   * head width (hair: `mounts.hair`), shoulder width (cape), foot length (shoes). Wands: picture height compared with hero height.
   */
  size: number;
  /** Capes that hang: picture height compared with the hero's `back.len`. Without it the picture keeps its own proportions, as wings should. */
  tall?: number;
  /** Second piece in front of the body, e.g. the bow that ties a cape: gear/<id>_front.webp. Width compared with pupil distance. */
  front?: { pivot: [number, number]; size: number };
}

export const GEAR_FITS: Record<string, GearFit> = {
  hat_wizard: { pivot: [0.5, 0.88], size: 1.42 },
  glasses_heart: { pivot: [0.5, 0.5], size: 2.05 },
  makeup_butterfly: { pivot: [0.5, 0.5], size: 0.7 },
  cape_hero: {
    pivot: [0.5, 0.05],
    size: 2.05,
    tall: 1.02,
    front: { pivot: [0.5, 0.44], size: 0.95 },
  },
  cape_fairy: { pivot: [0.5, 0.44], size: 2.6 },
  cape_leaf_cloak: { pivot: [0.5, 0.08], size: 2.45, tall: 1.05 },
  hair_pigtails: { pivot: [0.5, 400 / 1080], size: 1500 / 700 },
  makeup_rainbow: { pivot: [0.5, 0.5], size: 0.58 },
  // Older square pictures with empty edges, so they are drawn larger than the part you see
  cape_silk_cloak: { pivot: [0.5, 0.18], size: 2.8, tall: 1.2 },
  cape_butterfly: { pivot: [0.5, 0.42], size: 3.4, tall: 1.9 },
  cape_nebula_wings: { pivot: [0.5, 0.45], size: 2.7, tall: 1.8 },
  cape_jetpack: { pivot: [0.5, 0.35], size: 4.5, tall: 1.8 },
  wand_flower: { pivot: [0.5, 0.78], size: 0.5 },
  shoes_rainboots: { pivot: [0.62, 0.97], size: 1.15 },
};
