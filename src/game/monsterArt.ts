/**
 * Road monsters as data: one picture plus one line here adds a monster.
 * `scripts/cutout-photo.py monster <id> <photo>` (`cut` for a drawing already cut out with scissors)
 * cuts the picture out of a phone photo of a child's drawing and prints the line to paste.
 * How to: docs/ART-STYLE.md, "Adding a monster".
 */
export interface MonsterArt {
  id: string;
  /** Picture, from public/. The cutout script writes ./assets/pencil/monster-<id>.webp */
  file: string;
  /** 1 = small, 2 = bigger and stronger. Several monsters may share a tier; the game mixes them. */
  tier: 1 | 2;
  /** Height on the road, in the same units as the hero (small ones about 78, bigger ones about 104) */
  height: number;
  /** Where the feet touch the road, as a fraction of the picture's height from the top */
  foot: number;
  /** The name its artist gave it, shown once a stage when it first walks into view */
  name?: string;
}

export const MONSTERS: MonsterArt[] = [
  { id: 't1', file: './assets/art/monster-t1.png', tier: 1, height: 78, foot: 0.99 },
  { id: 'snail', file: './assets/pencil/monster-snail.webp', tier: 1, height: 78, foot: 0.97 },
  { id: 't2', file: './assets/art/monster-t2.png', tier: 2, height: 104, foot: 0.99 },
  { id: 'mutant', file: './assets/pencil/monster-mutant.webp', tier: 2, height: 130, foot: 0.98, name: 'Mutant Monster' },
  { id: 'octopus', file: './assets/pencil/monster-octopus.webp', tier: 2, height: 156, foot: 0.98, name: 'Octopus Alien' },
];

export const monsterKey = (m: MonsterArt) => `monster-${m.id}`;

/** `look` is 0..1 and stays with a monster for life, so it never changes shape on the road */
export function pickMonster(tier: 1 | 2, look: number): MonsterArt {
  const pool = MONSTERS.filter((m) => m.tier === tier);
  return pool[Math.floor(look * pool.length) % pool.length];
}
