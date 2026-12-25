/** Game art the daily jigsaw can use. Paths only: scripts/check-minigames.mjs checks that every file is there. */
export interface Picture { title: string; src: string; fit: 'contain' | 'cover'; bg: string }

const art = (title: string, file: string, bg: string, fit: Picture['fit'] = 'contain'): Picture => ({ title, src: `./assets/${file}`, fit, bg });

export const PICTURES: readonly Picture[] = [
  art('⚔️ SmartHog', 'art/hero-smarthog.png', '#e0f2fe'),
  art('🥚 Eggyman', 'art/hero-marble.png', '#fef3c7'),
  art('🌹 Rosebud', 'art/hero-rosebud.png', '#fce7f3'),
  art('🎈 Lucy', 'art/hero-lucy.png', '#e0f2fe'),
  art('🪨 Pebble', 'pencil/scene/buddy.webp', '#fef3c7'),
  art('👾 Little Fog Monster', 'pencil/pets/pet_mon_puff-grown.webp', '#dcfce7'),
  art('👾 Fog Monster', 'pencil/pets/pet_mon_sparkling-grown.webp', '#ede9fe'),
  art('👾 Big Fog Monster', 'pencil/pets/pet_boss_cloud_dragon-grown.webp', '#fce7f3'),
  art('🐉 Storm King', 'pencil/pets/pet_boss_storm_king-grown.webp', '#ede9fe'),
  art('🏝️ Sunny Islands', 'art/bg-archipelago.webp', '#bae6fd', 'cover'),
  art('💎 Crystal Peaks', 'art/bg-crystal.webp', '#ede9fe', 'cover'),
  art('🌋 Volcano Valley', 'art/bg-volcano.webp', '#fed7aa', 'cover'),
  art('🐦 Kookaburra', 'items/pet_kookaburra.png', '#dcfce7'),
  art('🐾 Wombat', 'items/pet_wombat.png', '#fef3c7'),
  art('🦆 Platypus', 'items/pet_platypus.png', '#bae6fd'),
  art('🦘 Joey', 'items/pet_joey.png', '#fed7aa'),
  art('🐨 Koala', 'items/pet_koala.png', '#e0f2fe'),
  art('👑 Golden Crown', 'items/hat_crown.png', '#fce7f3'),
  art('🏴‍☠️ Pirate Hat', 'items/hat_pirate.png', '#bae6fd'),
  art('🎁 Gold Chest', 'items/chest_gold_open.png', '#dcfce7'),
];
