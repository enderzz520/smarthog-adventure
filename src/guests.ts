import type { CosmeticSlot, SlotAnchor } from './avatarArt';
import type { HeroRig } from './heroRig';

interface Guest {
  name: string;
  emoji: string;
  anchors: Record<CosmeticSlot, SlotAnchor>;
  /** Where the picture bends and where gear sits, in picture pixels (src/heroRig.ts) */
  rig: HeroRig;
}

/**
 * Guest heroes, in picker order. To add one: add an entry here and its picture at
 * public/assets/art/hero-<id>.png (scripts/cutout-photo.py cuts it out of a photo of the drawing).
 * `rig` is measured on that picture: docs/ART-STYLE.md, "Adding a hero".
 * The id is also the key of the guest's saved profile, so never rename it.
 */
export const GUESTS = {
  rosebud: {
    name: 'Rosebud',
    emoji: '🌹',
    anchors: {
      hat: { x: 40, y: 9, w: 34, h: 22 },
      hair: { x: 40, y: 17, w: 42, h: 32 },
      glasses: { x: 40, y: 24, w: 28, h: 12 },
      makeup: { x: 40, y: 30, w: 32, h: 14 },
      cape: { x: 40, y: 58, w: 66, h: 58 },
      wand: { x: 72, y: 55, w: 26, h: 42 },
      shield: { x: 18, y: 62, w: 26, h: 26 },
      pet: { x: 86, y: 86, w: 34, h: 34 },
    },
    rig: {
      w: 244,
      h: 384,
      head: {
        poly: [[20, 0], [160, 0], [160, 116], [138, 120], [130, 131], [117, 147], [100, 160], [80, 170], [62, 168], [50, 158], [42, 143], [39, 130], [20, 112]],
        pivot: [80, 165],
      },
      legs: [
        { poly: [[42, 296], [51, 296], [60, 312], [60, 364], [16, 364], [16, 330], [36, 312]], pivot: [46, 302], cutY: 306, foot: { x: 46, y: 357, w: 36 } },
        { poly: [[103, 306], [120, 306], [130, 322], [130, 384], [78, 384], [78, 345], [97, 322]], pivot: [111, 312], cutY: 319, foot: { x: 111, y: 372, w: 40 } },
      ],
      swap: { hat: [[[18, 5], [72, 5], [80, 28], [70, 45], [42, 58], [22, 62]]] },
      mounts: {
        hat: { x: 86, y: 47, w: 92, rot: 2 },
        eyes: [[64, 88], [107, 88]],
        cheeks: [[54, 113], [112, 113]],
        back: { x: 80, y: 172, w: 112, len: 158 },
        hand: { x: 21, y: 264, rot: -10, fingers: [[10, 250], [31, 250], [31, 274], [10, 274]] },
      },
    },
  },
  lucy: {
    name: 'Lucy',
    emoji: '🌸',
    anchors: {
      hat: { x: 48, y: 6, w: 36, h: 22 },
      hair: { x: 49, y: 13, w: 46, h: 34 },
      glasses: { x: 48.5, y: 16.5, w: 28, h: 13 },
      makeup: { x: 49, y: 22, w: 32, h: 14 },
      cape: { x: 49, y: 62, w: 62, h: 56 },
      wand: { x: 27, y: 72, w: 26, h: 42 },
      shield: { x: 67, y: 61, w: 28, h: 28 },
      pet: { x: 87, y: 86, w: 34, h: 34 },
    },
    rig: {
      w: 243,
      h: 384,
      head: {
        poly: [[40, 0], [243, 0], [243, 165], [190, 165], [174, 122], [160, 131], [140, 141], [140, 153], [108, 153], [108, 141], [90, 132], [74, 113], [70, 158], [40, 160]],
        pivot: [123, 152],
      },
      legs: [
        { poly: [[95, 300], [107, 298], [111, 318], [106, 345], [104, 384], [58, 384], [58, 355], [86, 350], [88, 318]], pivot: [100, 306], cutY: 312, foot: { x: 95, y: 377, w: 40 } },
        { poly: [[147, 294], [159, 294], [166, 310], [168, 384], [122, 384], [122, 355], [142, 350], [142, 310]], pivot: [153, 298], cutY: 304, foot: { x: 153, y: 377, w: 40 } },
      ],
      swap: { wand: [[[0, 384], [0, 330], [40, 220], [66, 170], [80, 158], [85, 166], [73, 200], [61, 225], [59, 262], [62, 290], [90, 304], [60, 345], [40, 384]]] },
      mounts: {
        hat: { x: 126, y: 36, w: 104, rot: 2 },
        eyes: [[97, 64], [133, 60]],
        cheeks: [[87, 92], [151, 88]],
        back: { x: 123, y: 164, w: 104, len: 170 },
        hand: { x: 71, y: 284, rot: -16, fingers: [[62, 270], [82, 270], [82, 294], [62, 294]] },
      },
    },
  },
} satisfies Record<string, Guest>;

export type GuestId = keyof typeof GUESTS;
export const GUEST_IDS = Object.keys(GUESTS) as GuestId[];

export function isGuest(heroId: string): heroId is GuestId {
  return (GUEST_IDS as string[]).includes(heroId);
}
