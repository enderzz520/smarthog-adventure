import type { CosmeticSlot, SlotAnchor } from './avatarArt';

interface Guest {
  name: string;
  emoji: string;
  anchors: Record<CosmeticSlot, SlotAnchor>;
}

/**
 * Guest heroes, in picker order. To add one: add an entry here and its picture at
 * public/assets/art/hero-<id>.png (scripts/cutout-photo.py cuts it out of a photo of the drawing).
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
  },
} satisfies Record<string, Guest>;

export type GuestId = keyof typeof GUESTS;
export const GUEST_IDS = Object.keys(GUESTS) as GuestId[];

export function isGuest(heroId: string): heroId is GuestId {
  return (GUEST_IDS as string[]).includes(heroId);
}
