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
   * head width (hair: `mounts.hair`), shoulder width (cape), foot length (shoes), shield width (shield). Wands: picture height compared with hero height.
   */
  size: number;
  /** Hats: `behind` stands up from behind the head (ears). `face` goes round the whole face, measured from `mounts.hair` (helmet). */
  behind?: boolean;
  face?: boolean;
  /** Hats that leave room for what is drawn there (Marble's sprout, Rosebud's bun): it is not erased */
  keep?: boolean;
  /** Capes that hang: picture height compared with the hero's `back.len`. Without it the picture keeps its own proportions, as wings should. */
  tall?: number;
  /** Second piece in front of the body, e.g. the bow that ties a cape: gear/<id>_front.webp. Width compared with pupil distance. */
  front?: { pivot: [number, number]; size: number };
}

export const GEAR_FITS: Record<string, GearFit> = {
  hat_wizard: { pivot: [0.5, 0.9], size: 1.42 },
  hat_crown: { pivot: [0.5, 0.93], size: 1 },
  hat_flower: { pivot: [0.5, 0.78], size: 1.2, keep: true },
  hat_bunny: { pivot: [0.5, 0.68], size: 1.2, behind: true, keep: true },
  hat_pirate: { pivot: [0.5, 0.86], size: 1.5 },
  hat_helmet: { pivot: [0.5, 0.27], size: 1.7, face: true },
  // Glasses: the pivot is the point between the two lens centres
  glasses_heart: { pivot: [0.5, 0.5], size: 2.05 },
  glasses_round: { pivot: [0.5, 0.5], size: 2.05 },
  glasses_star: { pivot: [0.5, 0.55], size: 2.05 },
  glasses_cat: { pivot: [0.5, 0.58], size: 2.05 },
  glasses_aviator: { pivot: [0.5, 0.45], size: 2.05 },
  glasses_pixel: { pivot: [0.5, 0.5], size: 2.05 },
  glasses_sun_shades: { pivot: [0.5, 0.5], size: 2.05 },
  glasses_crystal_visor: { pivot: [0.5, 0.48], size: 2.15 },
  makeup_blush: { pivot: [0.5, 0.5], size: 0.6 },
  makeup_stars: { pivot: [0.5, 0.42], size: 0.7 },
  makeup_butterfly: { pivot: [0.5, 0.45], size: 0.62 },
  makeup_whiskers: { pivot: [0.6, 0.5], size: 0.8 },
  makeup_glitter: { pivot: [0.5, 0.45], size: 0.52 },
  makeup_cloud_stamps: { pivot: [0.5, 0.5], size: 0.62 },
  makeup_pearl_freckles: { pivot: [0.5, 0.36], size: 0.55 },
  cape_hero: {
    pivot: [0.5, 0.05],
    size: 2.05,
    tall: 1.02,
    front: { pivot: [0.5, 0.44], size: 0.95 },
  },
  cape_fairy: { pivot: [0.5, 0.44], size: 2.6 },
  cape_leaf_cloak: { pivot: [0.5, 0.08], size: 2.45, tall: 1.05 },
  hair_pigtails: { pivot: [0.5, 400 / 1080], size: 1500 / 700 },
  makeup_rainbow: { pivot: [0.5, 0.5], size: 0.76 },
  // Older square pictures with empty edges, so they are drawn larger than the part you see
  cape_silk_cloak: { pivot: [0.5, 0.18], size: 2.8, tall: 1.2 },
  cape_butterfly: { pivot: [0.5, 0.42], size: 3.4, tall: 1.9 },
  cape_nebula_wings: { pivot: [0.5, 0.45], size: 2.7, tall: 1.8 },
  cape_jetpack: { pivot: [0.5, 0.35], size: 4.5, tall: 1.8 },
  // Wands: the pivot is on the stick, where the hand closes
  wand_flower: { pivot: [0.5, 0.78], size: 0.5 },
  wand_bubble: { pivot: [0.38, 0.78], size: 0.5 },
  wand_dragon: { pivot: [0.48, 0.78], size: 0.5 },
  wand_lightning: { pivot: [0.47, 0.78], size: 0.5 },
  wand_rainbow: { pivot: [0.5, 0.78], size: 0.5 },
  shield_leaf: { pivot: [0.5, 0.5], size: 1 },
  shield_shell: { pivot: [0.5, 0.5], size: 1 },
  shield_crystal: { pivot: [0.5, 0.5], size: 1 },
  shoes_rainboots: { pivot: [0.62, 0.97], size: 1.15 },
};
