import { GUEST_IDS, GUESTS, type GuestId } from './guests';
import type { HeroId } from './types';

/**
 * Paper-puppet rigs. All numbers are pixels in public/assets/art/hero-<id>.png.
 *
 * The child's drawing is never redrawn: the parts below are cut out of the same picture at run
 * time, so at rest the puppet is pixel-for-pixel the original. To add a hero, add one entry here
 * (see docs/ART-STYLE.md, "Adding a hero"); to add gear, add one entry in src/gearFit.ts.
 */
export type Pt = [number, number];

export interface LegRig {
  poly: Pt[];
  /** Hip joint */
  pivot: Pt;
  /** The body keeps everything above this line, so the leg slides behind the skirt */
  cutY: number;
  /** Shoe seat: ankle centre x, sole y, foot length. Toes point left unless `flip`. */
  foot: { x: number; y: number; w: number; flip?: boolean };
}

export interface HeroRig {
  w: number;
  h: number;
  /** Heroes with a neck. Without it (Marble) head gear rides on the body. */
  head?: { poly: Pt[]; pivot: Pt };
  /** Empty for a hero drawn on a solid base: it glides upright like a chess piece, and shoes peek out from under the base at `toes` */
  legs: [LegRig, LegRig] | [];
  toes?: [LegRig['foot'], LegRig['foot']];
  /** Outline of the clothes. A bought colour goes inside it and nowhere else: never face, hands or hair. */
  clothes: Pt[];
  /** Bits of the drawing that make way for gear in the same place (own sword, own hair bun...) */
  swap: Partial<Record<'hat' | 'hair' | 'wand' | 'shield' | 'cape', Pt[][]>>;
  mounts: {
    /** Where a hat brim crosses the forehead, head width there, head tilt (degrees) */
    hat: { x: number; y: number; w: number; rot: number };
    /** Middle of the hairline just above the eyes, and head width there from cheek to cheek */
    hair: { x: number; y: number; w: number };
    /** Pupils, left then right on the picture */
    eyes: [Pt, Pt];
    /** Glasses are this much smaller where they would reach the mouth */
    specs?: number;
    cheeks: [Pt, Pt];
    /** Collar knot, shoulder width, and how far a cape may hang down before it hides the feet. `bow`: where a cape's front piece ties, if not at the collar. */
    back: { x: number; y: number; w: number; len: number; bow?: Pt };
    /** Middle and width of a shield, clear of the face and the clothes. `hand` is drawn again over its edge, so it looks held. */
    shield: { x: number; y: number; w: number; hand?: Pt[] };
    /** Palm that holds the wand, wand lean (degrees), fingers drawn again over the stick */
    hand: { x: number; y: number; rot: number; fingers: Pt[] };
  };
}

export const HERO_RIGS: Record<HeroId, HeroRig> = {
  smarthog: {
    w: 194,
    h: 280,
    head: {
      poly: [[50, 0], [194, 0], [194, 109], [150, 109], [147, 99], [138, 102], [128, 106], [118, 109], [100, 111], [86, 108], [83, 118], [70, 124], [50, 122]],
      pivot: [107, 112],
    },
    legs: [
      { poly: [[82, 212], [97, 212], [101, 228], [101, 280], [58, 280], [58, 252], [78, 228]], pivot: [89, 217], cutY: 223, foot: { x: 88, y: 270, w: 32 } },
      { poly: [[139, 212], [150, 212], [157, 228], [157, 280], [116, 280], [116, 252], [134, 246], [134, 228]], pivot: [144, 217], cutY: 223, foot: { x: 144, y: 268, w: 32 } },
    ],
    clothes: [[89, 110], [100, 111], [101, 118], [106, 121], [112, 116], [117, 109], [129, 106], [130, 122], [140, 150], [151, 182], [150, 200], [147, 219], [134, 219], [125, 222], [112, 218], [100, 219], [94, 222], [82, 219], [70, 222], [69, 218], [75, 203], [78, 180], [80, 160], [82, 140], [86, 118]],
    swap: {
      // Plait, and the strands beside the face
      hair: [
        [[40, 0], [84, 0], [84, 26], [77, 37], [73, 48], [71, 58], [71, 72], [72, 84], [76, 94], [81, 103], [82, 108], [78, 113], [74, 115], [69, 117], [67, 126], [40, 126]],
        [[150, 0], [194, 0], [194, 112], [152, 112], [146, 100], [150, 88], [152, 74], [151, 58], [149, 44]],
      ],
      wand: [[[0, 140], [62, 160], [67, 172], [67, 197], [71, 205], [68, 213], [66, 224], [0, 230]]],
    },
    mounts: {
      hat: { x: 114, y: 28, w: 92, rot: 4 },
      hair: { x: 110, y: 28, w: 92 },
      eyes: [[90, 48], [129, 50]],
      cheeks: [[81, 70], [141, 72]],
      back: { x: 107, y: 116, w: 84, len: 128 },
      shield: { x: 184, y: 210, w: 68, hand: [[149, 184], [171, 184], [171, 212], [149, 212]] },
      hand: { x: 71, y: 202, rot: -24, fingers: [[66, 190], [78, 190], [78, 208], [66, 208]] },
    },
  },
  marble: {
    w: 280,
    h: 277,
    legs: [
      { poly: [[100, 234], [120, 234], [132, 248], [132, 277], [78, 277], [80, 248]], pivot: [110, 238], cutY: 246, foot: { x: 108, y: 271, w: 44 } },
      { poly: [[163, 234], [182, 230], [204, 244], [204, 277], [150, 277], [152, 248]], pivot: [172, 236], cutY: 244, foot: { x: 175, y: 269, w: 44, flip: true } },
    ],
    // Red scarf and cape. The goggles, backpack and egg stay as drawn.
    clothes: [[62, 153], [66, 150], [69, 154], [80, 158], [90, 162], [98, 164], [106, 169], [118, 174], [130, 177], [142, 179], [146, 178], [150, 176], [156, 176], [160, 179], [166, 175], [176, 170], [186, 166], [196, 161], [204, 155], [210, 147], [214, 150], [213, 156], [215, 161], [208, 170], [200, 176], [190, 180], [178, 183], [166, 183], [161, 183], [170, 187], [174, 196], [176, 205], [170, 206], [162, 199], [157, 190], [152, 189], [149, 191], [148, 200], [142, 206], [130, 210], [132, 203], [134, 194], [142, 186], [138, 185], [126, 187], [119, 185], [105, 183], [96, 181], [85, 176], [79, 173], [72, 171], [68, 170], [68, 172], [62, 178], [56, 187], [52, 196], [50, 203], [50, 208], [53, 212], [57, 210], [58, 207], [60, 210], [63, 210], [62, 203], [66, 198], [68, 203], [69, 208], [72, 213], [75, 219], [79, 229], [72, 231], [68, 232], [61, 234], [52, 234], [45, 229], [40, 224], [34, 222], [18, 224], [12, 222], [14, 214], [21, 208], [33, 198], [43, 191], [48, 183], [53, 173], [60, 169], [60, 163], [63, 159]],
    swap: {
      hat: [[[80, 0], [182, 0], [182, 45], [150, 58], [141, 64], [141, 72], [132, 72], [132, 64], [122, 60], [80, 45]]],
      wand: [
        [[215, 80], [280, 80], [280, 150], [243, 152], [238, 150], [233, 152], [228, 148], [216, 126]],
        [[222, 171], [237, 168], [242, 180], [242, 202], [216, 202]],
      ],
      // Own cape: left of the arm, then the bit between arm and body. The scarf stays and keeps the bought colour.
      cape: [
        [[0, 170], [42, 170], [42, 181], [44, 190], [48, 183], [53, 174], [60, 169], [66, 170], [60, 179], [54, 188], [49, 199], [49, 208], [52, 213], [57, 211], [61, 211], [64, 209], [63, 203], [66, 199], [68, 204], [69, 209], [72, 213], [76, 221], [80, 230], [87, 237], [91, 248], [0, 248]],
      ],
    },
    mounts: {
      hat: { x: 141, y: 82, w: 118, rot: 0 },
      hair: { x: 140, y: 95, w: 134 },
      eyes: [[118, 126], [178, 122]],
      specs: 0.86,
      cheeks: [[101, 154], [191, 150]],
      back: { x: 140, y: 140, w: 122, len: 135, bow: [152, 184] },
      shield: { x: 250, y: 193, w: 66, hand: [[218, 148], [248, 148], [248, 172], [218, 172]] },
      hand: { x: 236, y: 161, rot: 12, fingers: [[224, 150], [246, 150], [246, 171], [224, 171]] },
    },
  },
  ...(Object.fromEntries(GUEST_IDS.map((id) => [id, GUESTS[id].rig])) as Record<GuestId, HeroRig>),
};
