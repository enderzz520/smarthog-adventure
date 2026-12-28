import type { CosmeticSlot, SlotAnchor } from './avatarArt';
import type { HeroRig } from './heroRig';

interface Guest {
  name: string;
  emoji: string;
  anchors: Record<CosmeticSlot, SlotAnchor>;
  /** Where the picture bends and where gear sits, in picture pixels (src/heroRig.ts) */
  rig: HeroRig;
  /** Plays Year 5 Island: it is on this hero's pages only, and the older islands stay open behind it */
  year5?: true;
  /** Shots look like fireballs. Looks only: power, speed and aim are the same for everyone. */
  fireballs?: true;
}

/**
 * Guest heroes, in picker order. To add one: add an entry here and its picture at
 * public/assets/art/hero-<id>.png (scripts/cutout-photo.py cuts it out of a photo of the drawing).
 * `rig` is measured on that picture: docs/ART-STYLE.md, "Adding a hero".
 * Add `year5: true` for the player of Year 5 Island.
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
      // The dress. The rose on it stays red: the outline goes in and round it, and back out.
      clothes: [[38, 142], [42, 146], [47, 155], [56, 165], [65, 168], [73, 170], [74, 179], [79, 187], [82, 183], [87, 177], [89, 170], [99, 163], [114, 156], [115, 151], [121, 142], [125, 136], [131, 132], [136, 136], [138, 148], [139, 164], [138, 173], [132, 184], [129, 194], [128, 206], [132, 215], [138, 221], [138, 230], [137, 241], [123, 257], [112, 271], [106, 284], [110, 286], [121, 277], [133, 267], [133, 277], [131, 291], [128, 298], [125, 314], [121, 318], [121, 311], [117, 311], [112, 314], [104, 312], [101, 314], [95, 313], [86, 308], [78, 310], [71, 306], [65, 310], [60, 307], [51, 307], [46, 301], [43, 305], [38, 300], [33, 303], [21, 301], [26, 296], [27, 276], [30, 268], [32, 257], [32, 241], [30, 220], [30, 203], [34, 203], [36, 213], [39, 233], [42, 241], [46, 253], [51, 259], [62, 265], [73, 267], [84, 266], [99, 261], [114, 255], [122, 246], [127, 230], [128, 204], [126, 191], [122, 190], [115, 195], [111, 201], [106, 195], [99, 189], [76, 190], [65, 197], [56, 201], [51, 204], [46, 198], [36, 190], [34, 203], [30, 203], [30, 191], [33, 170], [33, 151]],
      swap: { hat: [[[18, 5], [72, 5], [80, 28], [70, 45], [42, 58], [22, 62]]], hair: [[[0, 0], [92, 0], [92, 24], [80, 28], [70, 45], [44, 56], [40, 66], [0, 70]]] },
      mounts: {
        hat: { x: 88, y: 56, w: 112, rot: 2 },
        hair: { x: 87, y: 63, w: 106 },
        eyes: [[64, 88], [107, 88]],
        cheeks: [[54, 113], [112, 113]],
        back: { x: 80, y: 172, w: 112, len: 158 },
        shield: { x: -10, y: 284, w: 84, hand: [[8, 236], [32, 236], [32, 277], [8, 277]] },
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
      // Vest, top and skirt, with the strip of vest behind the bow
      clothes: [[90, 159], [110, 156], [112, 159], [119, 161], [126, 160], [130, 157], [146, 153], [159, 156], [162, 160], [161, 169], [163, 180], [164, 200], [164, 217], [162, 229], [155, 240], [146, 247], [140, 255], [135, 261], [131, 266], [135, 274], [140, 284], [147, 291], [155, 294], [164, 295], [163, 299], [157, 300], [142, 302], [129, 301], [120, 304], [110, 311], [107, 309], [103, 300], [99, 301], [97, 311], [92, 311], [86, 301], [83, 294], [85, 281], [86, 264], [86, 247], [87, 237], [91, 226], [92, 207], [81, 207], [81, 222], [79, 228], [77, 215], [78, 198], [80, 198], [81, 207], [92, 207], [92, 186], [93, 169], [91, 164]],
      swap: {
        // Own log
        shield: [[[243, 160], [243, 215], [200, 300], [165, 306], [150, 294], [138, 264], [152, 244], [171, 222], [200, 172], [212, 160]]],
        // The long hair beside the face
        hair: [
          [[30, 0], [100, 0], [100, 14], [88, 34], [80, 46], [74, 56], [72, 70], [71, 86], [71, 100], [73, 110], [73, 118], [70, 160], [30, 160]],
          [[160, 0], [243, 0], [243, 166], [190, 166], [168, 134], [165, 121], [166, 110], [164, 100], [161, 90], [160, 74], [162, 60], [158, 40]],
        ],
        wand: [[[0, 384], [0, 330], [40, 220], [66, 170], [80, 158], [85, 166], [73, 200], [61, 225], [59, 262], [62, 290], [90, 304], [60, 345], [40, 384]]],
      },
      mounts: {
        hat: { x: 121, y: 36, w: 104, rot: 2 },
        hair: { x: 116, y: 39, w: 98 },
        eyes: [[97, 64], [133, 60]],
        cheeks: [[87, 92], [151, 88]],
        back: { x: 123, y: 164, w: 104, len: 170 },
        shield: { x: 192, y: 246, w: 100 },
        hand: { x: 71, y: 284, rot: -16, fingers: [[62, 270], [82, 270], [82, 294], [62, 294]] },
      },
    },
  },
  rook: {
    name: 'Rook',
    emoji: '🔥',
    year5: true,
    fireballs: true,
    anchors: {
      hat: { x: 51, y: 22, w: 40, h: 24 },
      hair: { x: 51, y: 32, w: 46, h: 34 },
      glasses: { x: 53, y: 42, w: 30, h: 13 },
      makeup: { x: 52, y: 47, w: 34, h: 14 },
      cape: { x: 51, y: 70, w: 62, h: 56 },
      wand: { x: 28, y: 66, w: 26, h: 42 },
      shield: { x: 72, y: 70, w: 26, h: 26 },
      pet: { x: 90, y: 86, w: 34, h: 34 },
    },
    rig: {
      w: 222,
      h: 384,
      // One solid piece, like the chess rook: no neck, no legs
      legs: [],
      toes: [
        { x: 70, y: 404, w: 60 },
        { x: 146, y: 404, w: 60, flip: true },
      ],
      // Left side, the base, right side. The striped tummy stays as drawn.
      clothes: [[47, 221], [57, 221], [64, 229], [58, 242], [55, 262], [53, 285], [55, 306], [80, 315], [110, 320], [140, 320], [161, 317], [165, 295], [166, 265], [161, 245], [152, 226], [154, 221], [168, 222], [181, 226], [185, 250], [191, 278], [197, 286], [200, 300], [204, 320], [205, 350], [199, 368], [187, 379], [100, 379], [76, 381], [38, 371], [8, 350], [2, 330], [2, 311], [28, 287], [33, 278], [36, 255], [42, 235]],
      swap: {
        // The flame above the forehead
        hat: [[[74, 0], [168, 0], [168, 92], [160, 98], [76, 98], [73, 86]]],
        hair: [[[74, 0], [168, 0], [168, 92], [160, 98], [76, 98], [73, 86]]],
      },
      mounts: {
        hat: { x: 118, y: 109, w: 146, rot: 0 },
        hair: { x: 118, y: 112, w: 160 },
        eyes: [[86, 161], [160, 160]],
        specs: 0.86,
        cheeks: [[60, 184], [172, 180]],
        back: { x: 116, y: 200, w: 132, len: 172, bow: [114, 214] },
        shield: { x: 190, y: 268, w: 84 },
        hand: { x: 34, y: 262, rot: -10, fingers: [] },
      },
    },
  },
} satisfies Record<string, Guest>;

export type GuestId = keyof typeof GUESTS;
export const GUEST_IDS = Object.keys(GUESTS) as GuestId[];

export function isGuest(heroId: string): heroId is GuestId {
  return (GUEST_IDS as string[]).includes(heroId);
}

/** Data file 10. Its number is never shown. */
export const YEAR5_ISLAND = 10;

export function isYear5(heroId: string | undefined): boolean {
  return heroId !== undefined && isGuest(heroId) && (GUESTS[heroId] as Guest).year5 === true;
}

export function throwsFireballs(heroId: string): boolean {
  return isGuest(heroId) && (GUESTS[heroId] as Guest).fireballs === true;
}

/** The islands this hero can see, youngest first. */
export const islandsOf = (heroId: string | undefined): number[] => (isYear5(heroId) ? [6, 7, 8, 9, YEAR5_ISLAND] : [6, 7, 8, 9]);
