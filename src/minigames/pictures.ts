/** Game art the daily jigsaw can use. Paths only: scripts/check-minigames.mjs checks that every file is there. */
export interface Picture { title: string; src: string; fit: 'contain' | 'cover'; bg: string; scene?: string }

/** The small stage-card pictures (about 50 KB each), so a jigsaw never loads a full background */
export const SCENES = {
  grove: './assets/art/bg/card-6.webp',
  beach: './assets/art/bg/card-7.webp',
  market: './assets/art/bg/card-8.webp',
  ruins: './assets/art/bg/card-9.webp',
} as const;

const art = (title: string, file: string, bg: string, scene?: keyof typeof SCENES): Picture =>
  ({ title, src: `./assets/${file}`, bg, ...(scene ? { fit: 'contain', scene: SCENES[scene] } : { fit: 'cover' }) });

export const PICTURES: readonly Picture[] = [
  art('⚔️ SmartHog', 'art/hero-smarthog.png', '#e0f2fe', 'beach'),
  art('🥚 Eggyman', 'art/hero-marble.png', '#fef3c7', 'grove'),
  art('🌹 Rosebud', 'art/hero-rosebud.png', '#fce7f3', 'market'),
  art('🎈 Lucy', 'art/hero-lucy.png', '#e0f2fe', 'grove'),
  art('🪨 Pebble', 'pencil/scene/buddy.webp', '#fef3c7', 'beach'),
  art('👾 Little Fog Monster', 'pencil/pets/pet_mon_puff-grown.webp', '#dcfce7', 'ruins'),
  art('👾 Fog Monster', 'pencil/pets/pet_mon_sparkling-grown.webp', '#ede9fe', 'grove'),
  art('👾 Big Fog Monster', 'pencil/pets/pet_boss_cloud_dragon-grown.webp', '#fce7f3', 'beach'),
  art('🐉 Storm King', 'pencil/pets/pet_boss_storm_king-grown.webp', '#ede9fe', 'market'),
  art('🏝️ Sunny Islands', 'art/bg-archipelago.webp', '#bae6fd'),
  art('💎 Crystal Peaks', 'art/bg/puzzle-crystal.webp', '#ede9fe'),
  art('🌋 Volcano Valley', 'art/bg-volcano.webp', '#fed7aa'),
  art('🐦 Kookaburra', 'items/pet_kookaburra.png', '#dcfce7', 'grove'),
  art('🐾 Wombat', 'items/pet_wombat.png', '#fef3c7', 'grove'),
  art('🦆 Platypus', 'items/pet_platypus.png', '#bae6fd', 'beach'),
  art('🦘 Joey', 'items/pet_joey.png', '#fed7aa', 'ruins'),
  art('🐨 Koala', 'items/pet_koala.png', '#e0f2fe', 'grove'),
  art('👑 Golden Crown', 'items/hat_crown.png', '#fce7f3', 'ruins'),
  art('🏴‍☠️ Pirate Hat', 'items/hat_pirate.png', '#bae6fd', 'beach'),
  art('🎁 Gold Chest', 'items/chest_gold_open.png', '#dcfce7', 'market'),
];
