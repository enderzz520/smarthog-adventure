import { markOf, setMark } from './dayMarks';
import { petRunSkill, stageOf, type RunSkill } from './pets/care.ts';
import { hasPetFrame, petFrame } from './pets/frames.ts';
import { hash32, mulberry32, shuffled } from './random';
import type { ChestRarity, CustomCouponDef, Equipped, ItemSlot, SaveState, SpeedMultiplier, SpeedStay, StageResult } from './types';

export type Rarity = 'common' | 'rare' | 'epic';

export interface ItemDef {
  id: string;
  slot: ItemSlot;
  name: string;
  blurb: string;
  emoji: string;
  price: number;
  rarity: Rarity;
  /** Craft-exclusive gear unlocked in the Factory (ignored by shop & chests) */
  craftOnly?: boolean;
  /** Effect line shown in the shop, e.g. "+10% Power" */
  effect?: string;
  power?: number;
  hp?: number;
  startWand?: number;
  buddies?: number;
  /** Spark colours for wand items */
  sparkColors?: number[];
}

export interface SkinDef {
  id: string;
  name: string;
  blurb: string;
  price: number;
  /** Phaser tint (0xffffff = none) and CSS swatch colour */
  tint: number;
  swatch: string;
}

export interface CouponDef {
  id: string;
  emoji: string;
  title: string;
  detail: string;
  price: number;
  /** Not in the shop until a parent switches it on */
  startsOff?: boolean;
}

/** Art files live in public/assets/items/<id>.png. Add an id here once its PNG exists. */
export const ITEM_ART = new Set<string>([
  'hat_flower', 'hat_bunny', 'hat_pirate', 'hat_crown',
  'wand_bubble', 'wand_rainbow', 'wand_lightning', 'wand_dragon',
  'shield_leaf', 'shield_shell', 'shield_crystal',
  'pet_wombat', 'pet_koala', 'pet_joey', 'pet_platypus', 'pet_kookaburra',
]);
/** Coloured-pencil art, public/assets/pencil/gear/<id>.webp; how each piece is worn is in src/gearFit.ts */
export const PENCIL_GEAR = new Set<string>([
  'hat_wizard', 'glasses_heart', 'makeup_butterfly', 'cape_hero', 'wand_flower', 'shoes_rainboots',
  'cape_fairy', 'cape_leaf_cloak', 'hair_pigtails', 'makeup_rainbow', 'hat_helmet',
  'hair_braids', 'hair_spacebuns', 'hair_rainbow_bob', 'hair_curly_puff', 'hair_mermaid_wave', 'hair_ribbon_pony', 'hair_star_clips',
  'cape_butterfly', 'cape_nebula_wings', 'cape_silk_cloak', 'cape_jetpack', 'hat_sunhat', 'hat_shell_tiara', 'hat_platinum_tiara',
  'wand_coral_wand', 'wand_honey_scepter', 'wand_platinum_nova', 'shield_bamboo_buckler', 'shield_storm_buckler',
  'glasses_round', 'glasses_star', 'glasses_cat', 'glasses_aviator', 'glasses_pixel', 'glasses_sun_shades', 'glasses_crystal_visor',
  'makeup_blush', 'makeup_stars', 'makeup_whiskers', 'makeup_glitter', 'makeup_cloud_stamps', 'makeup_pearl_freckles',
]);
export const CHEST_ART = true;

export function itemArtUrl(id: string): string | null {
  if (PENCIL_GEAR.has(id)) return `./assets/pencil/gear/${id}.webp`;
  const pet = petFrame(id, 'young', 'idle');
  if (pet) return pet;
  return ITEM_ART.has(id) ? `./assets/items/${id}.png` : null;
}

export const ITEMS: ItemDef[] = [
  // Hats — just for looks
  { id: 'hat_flower', slot: 'hat', name: 'Flower Crown', blurb: 'Smells like a spring garden!', emoji: '🌸', price: 120, rarity: 'common' },
  { id: 'hat_bunny', slot: 'hat', name: 'Bunny Ears', blurb: 'Floppy ears for a hoppy look!', emoji: '🐰', price: 120, rarity: 'common' },
  { id: 'hat_wizard', slot: 'hat', name: 'Wizard Hat', blurb: 'Full of starry magic.', emoji: '🧙', price: 200, rarity: 'rare' },
  { id: 'hat_pirate', slot: 'hat', name: 'Pirate Hat', blurb: 'Ahoy, treasure hunter!', emoji: '🏴‍☠️', price: 200, rarity: 'rare' },
  { id: 'hat_crown', slot: 'hat', name: 'Golden Crown', blurb: 'For a true island queen.', emoji: '👑', price: 320, rarity: 'epic' },
  { id: 'hat_helmet', slot: 'hat', name: 'Space Helmet', blurb: 'Ready for the moon!', emoji: '🧑‍🚀', price: 320, rarity: 'epic' },
  // Wands — change sparkle colour, small power boost
  { id: 'wand_star', slot: 'wand', name: 'Star Wand', blurb: 'Your trusty first wand.', emoji: '⭐', price: 0, rarity: 'common' },
  { id: 'wand_bubble', slot: 'wand', name: 'Bubble Wand', blurb: 'Pop! Pop! Bubble power!', emoji: '🫧', price: 150, rarity: 'common', effect: '+5% Power', power: 5, sparkColors: [0x7dd3fc, 0xbae6fd, 0x38bdf8] },
  { id: 'wand_flower', slot: 'wand', name: 'Flower Wand', blurb: 'Sparkles that smell sweet.', emoji: '🌺', price: 150, rarity: 'common', effect: '+5% Power', power: 5, sparkColors: [0xf472b6, 0xfbcfe8, 0x4ade80] },
  { id: 'wand_rainbow', slot: 'wand', name: 'Rainbow Wand', blurb: 'Every colour at once!', emoji: '🌈', price: 250, rarity: 'rare', effect: '+8% Power', power: 8, sparkColors: [0xf43f5e, 0xfacc15, 0x4ade80, 0x38bdf8, 0xc084fc] },
  { id: 'wand_lightning', slot: 'wand', name: 'Lightning Wand', blurb: 'Zap! Fast as a storm.', emoji: '⚡', price: 380, rarity: 'epic', effect: '+10% Power', power: 10, sparkColors: [0xfde047, 0xffffff, 0xfacc15] },
  { id: 'wand_dragon', slot: 'wand', name: 'Dragon Wand', blurb: 'A tiny dragon helps you.', emoji: '🐉', price: 400, rarity: 'epic', effect: 'Start at Weapon Lv.2', startWand: 2, sparkColors: [0x4ade80, 0xfb923c, 0xfde047] },
  // Shields — a little extra health
  { id: 'shield_leaf', slot: 'shield', name: 'Leaf Shield', blurb: 'Light, green and brave.', emoji: '🍃', price: 150, rarity: 'common', effect: '+10 ❤️', hp: 10 },
  { id: 'shield_shell', slot: 'shield', name: 'Shell Shield', blurb: 'Found on a magic beach.', emoji: '🐚', price: 250, rarity: 'rare', effect: '+20 ❤️', hp: 20 },
  { id: 'shield_crystal', slot: 'shield', name: 'Crystal Shield', blurb: 'Sparkly and super strong.', emoji: '💎', price: 350, rarity: 'epic', effect: '+30 ❤️', hp: 30 },
  // Pets — one extra helper buddy
  { id: 'pet_wombat', slot: 'pet', name: 'Wombat', blurb: 'Chubby, cuddly and brave.', emoji: '🐻', price: 250, rarity: 'common', effect: '+1 Buddy', buddies: 1 },
  { id: 'pet_koala', slot: 'pet', name: 'Koala', blurb: 'Sleepy, but loves to help.', emoji: '🐨', price: 300, rarity: 'rare', effect: '+1 Buddy', buddies: 1 },
  { id: 'pet_joey', slot: 'pet', name: 'Joey', blurb: 'A baby kangaroo who bounces!', emoji: '🦘', price: 300, rarity: 'rare', effect: '+1 Buddy', buddies: 1 },
  { id: 'pet_platypus', slot: 'pet', name: 'Platypus', blurb: 'Duck bill, beaver tail. Wow!', emoji: '🦫', price: 400, rarity: 'epic', effect: '+1 Buddy', buddies: 1 },
  { id: 'pet_kookaburra', slot: 'pet', name: 'Kookaburra', blurb: 'Laughs all the way home.', emoji: '🐦', price: 400, rarity: 'epic', effect: '+1 Buddy', buddies: 1 },
  // Hair — playful dress-up, no stats
  { id: 'hair_pigtails', slot: 'hair', name: 'Pigtails', blurb: 'Bouncy tails for island hops!', emoji: '🎀', price: 120, rarity: 'common' },
  { id: 'hair_braids', slot: 'hair', name: 'Twin Braids', blurb: 'Ready for a windy beach day.', emoji: '🪢', price: 120, rarity: 'common' },
  { id: 'hair_spacebuns', slot: 'hair', name: 'Space Buns', blurb: 'Two moons on your head.', emoji: '🌙', price: 200, rarity: 'rare' },
  { id: 'hair_rainbow_bob', slot: 'hair', name: 'Rainbow Bob', blurb: 'Every colour in a bob cut.', emoji: '🌈', price: 200, rarity: 'rare' },
  { id: 'hair_curly_puff', slot: 'hair', name: 'Curly Puff', blurb: 'Soft curls like a cloud.', emoji: '☁️', price: 320, rarity: 'epic' },
  { id: 'hair_mermaid_wave', slot: 'hair', name: 'Mermaid Waves', blurb: 'Hair that swishes like the sea.', emoji: '🧜', price: 320, rarity: 'epic' },
  // Glasses — costume frames, no stats
  { id: 'glasses_round', slot: 'glasses', name: 'Round Specs', blurb: 'Curious explorer circles.', emoji: '👓', price: 120, rarity: 'common' },
  { id: 'glasses_star', slot: 'glasses', name: 'Star Specs', blurb: 'See the world in stars.', emoji: '🌟', price: 120, rarity: 'common' },
  { id: 'glasses_heart', slot: 'glasses', name: 'Heart Specs', blurb: 'Kind looks for kind friends.', emoji: '💖', price: 200, rarity: 'rare' },
  { id: 'glasses_cat', slot: 'glasses', name: 'Cat Specs', blurb: 'Pointy frames, playful grin.', emoji: '😺', price: 200, rarity: 'rare' },
  { id: 'glasses_aviator', slot: 'glasses', name: 'Sky Specs', blurb: 'Ready for a cloud flight.', emoji: '🛫', price: 320, rarity: 'epic' },
  { id: 'glasses_pixel', slot: 'glasses', name: 'Pixel Specs', blurb: 'Blocky frames from game land.', emoji: '🟩', price: 320, rarity: 'epic' },
  // Face paint stickers — whimsical, not grown-up makeup
  { id: 'makeup_blush', slot: 'makeup', name: 'Berry Cheeks', blurb: 'Soft berry sticker cheeks.', emoji: '🍓', price: 100, rarity: 'common' },
  { id: 'makeup_stars', slot: 'makeup', name: 'Star Stickers', blurb: 'Twinkle stickers on your face.', emoji: '⭐', price: 100, rarity: 'common' },
  { id: 'makeup_rainbow', slot: 'makeup', name: 'Rainbow Paint', blurb: 'A tiny rainbow across the cheeks.', emoji: '🌈', price: 180, rarity: 'rare' },
  { id: 'makeup_butterfly', slot: 'makeup', name: 'Butterfly Paint', blurb: 'Little wings on your face.', emoji: '🦋', price: 180, rarity: 'rare' },
  { id: 'makeup_whiskers', slot: 'makeup', name: 'Kitty Whiskers', blurb: 'Meow! Playful animal paint.', emoji: '🐱', price: 280, rarity: 'epic' },
  { id: 'makeup_glitter', slot: 'makeup', name: 'Glitter Dots', blurb: 'Sparkle dots for parade day.', emoji: '✨', price: 280, rarity: 'epic' },
  // Capes and wings — dress-up only
  { id: 'cape_hero', slot: 'cape', name: 'Hero Cape', blurb: 'A swishy cape for brave walks.', emoji: '🦸', price: 150, rarity: 'common' },
  { id: 'cape_fairy', slot: 'cape', name: 'Fairy Wings', blurb: 'Gossamer wings for garden hops.', emoji: '🧚', price: 220, rarity: 'rare' },
  { id: 'cape_butterfly', slot: 'cape', name: 'Butterfly Wings', blurb: 'Big bright wings for twirling.', emoji: '🦋', price: 220, rarity: 'rare' },
  { id: 'cape_jetpack', slot: 'cape', name: 'Jet Pack', blurb: 'Whoosh! Pretend sky zoom.', emoji: '🚀', price: 340, rarity: 'epic' },
  // Shoes — dress-up only
  { id: 'shoes_rainboots', slot: 'shoes', name: 'Rain Boots', blurb: 'Splish, splash, splosh!', emoji: '👢', price: 120, rarity: 'common' },
  // Expanded Boutique shop items (8 playful, age-safe items)
  { id: 'hat_sunhat', slot: 'hat', name: 'Sunny Straw Hat', blurb: 'Wide brim for bright island days!', emoji: '👒', price: 140, rarity: 'common' },
  { id: 'hair_ribbon_pony', slot: 'hair', name: 'Ribbon Ponytail', blurb: 'Swishy ponytail tied with a bow.', emoji: '🎀', price: 150, rarity: 'common' },
  { id: 'glasses_sun_shades', slot: 'glasses', name: 'Beach Shades', blurb: 'Cool tinted frames for sunny runs.', emoji: '🕶️', price: 160, rarity: 'common' },
  { id: 'makeup_cloud_stamps', slot: 'makeup', name: 'Cloud Cheek Stamps', blurb: 'Fluffy pastel clouds on each cheek.', emoji: '☁️', price: 140, rarity: 'common' },
  { id: 'cape_leaf_cloak', slot: 'cape', name: 'Forest Leaf Cloak', blurb: 'Breezy woven leaves for trail walks.', emoji: '🌿', price: 190, rarity: 'rare' },
  { id: 'wand_coral_wand', slot: 'wand', name: 'Coral Bubble Wand', blurb: 'Swirls ocean sparkles as you dash!', emoji: '🪸', price: 220, rarity: 'rare', effect: '+6% Power', power: 6, sparkColors: [0xfb7185, 0x38bdf8, 0xfde047] },
  { id: 'shield_bamboo_buckler', slot: 'shield', name: 'Bamboo Shield', blurb: 'Springy woven bamboo from the grove.', emoji: '🎋', price: 200, rarity: 'rare', effect: '+15 ❤️', hp: 15 },
  { id: 'pet_quokka', slot: 'pet', name: 'Quokka', blurb: 'Always smiling beside you!', emoji: '🐹', price: 340, rarity: 'epic', effect: '+1 Buddy', buddies: 1 },
  // Craft-exclusive wearable items (8 items unlocked in the Craft Factory)
  { id: 'hat_shell_tiara', slot: 'hat', name: 'Shell Tiara', blurb: 'Handcrafted pearl and sea-shell crown.', emoji: '🐚', price: 0, rarity: 'rare', craftOnly: true },
  { id: 'cape_silk_cloak', slot: 'cape', name: 'Rainbow Silk Cloak', blurb: 'Woven from shimmering island silk.', emoji: '🌈', price: 0, rarity: 'epic', craftOnly: true },
  { id: 'glasses_crystal_visor', slot: 'glasses', name: 'Crystal Visor', blurb: 'Clear crystal explorer goggles.', emoji: '🔮', price: 0, rarity: 'rare', craftOnly: true },
  { id: 'wand_honey_scepter', slot: 'wand', name: 'Honey Star Scepter', blurb: 'Golden honey glow with gentle sparkle power.', emoji: '🍯', price: 0, rarity: 'epic', effect: '+6% Power', power: 6, sparkColors: [0xfde047, 0xf59e0b, 0xfffbeb], craftOnly: true },
  { id: 'shield_storm_buckler', slot: 'shield', name: 'Storm Buckler', blurb: 'Storm-forged shield made in your factory.', emoji: '⛈️', price: 0, rarity: 'epic', effect: '+15 ❤️', hp: 15, craftOnly: true },
  { id: 'pet_wood_owl', slot: 'pet', name: 'Carved Wood Owl', blurb: 'A clever wooden owl buddy that glides along!', emoji: '🦉', price: 0, rarity: 'epic', effect: '+1 Buddy', buddies: 1, craftOnly: true },
  { id: 'hair_star_clips', slot: 'hair', name: 'Starlight Clips', blurb: 'Sparkling handcrafted star hair clips.', emoji: '✨', price: 0, rarity: 'rare', craftOnly: true },
  { id: 'makeup_pearl_freckles', slot: 'makeup', name: 'Pearl Sparkles', blurb: 'Shimmering sea-pearl cheek stickers.', emoji: '🫧', price: 0, rarity: 'rare', craftOnly: true },
  // Unique Platinum Masterpiece items (forged from All-3-Star Island Platinum Packs)
  { id: 'hat_platinum_tiara', slot: 'hat', name: 'Platinum Starlight Crown', blurb: 'Forged from an Island Platinum Pack!', emoji: '💠', price: 0, rarity: 'epic', craftOnly: true },
  { id: 'cape_nebula_wings', slot: 'cape', name: 'Nebula Prism Wings', blurb: 'One-of-a-kind shimmering starlight wings!', emoji: '🌌', price: 0, rarity: 'epic', craftOnly: true },
  { id: 'wand_platinum_nova', slot: 'wand', name: 'Platinum Nova Scepter', blurb: 'Unique mythic wand with supernova sparks!', emoji: '🌠', price: 0, rarity: 'epic', effect: '+10% Power', power: 10, sparkColors: [0xe0f2fe, 0xfde047, 0xf472b6, 0xa78bfa], craftOnly: true },
  // Tameable monster & boss pets (earned only by winning stages)
  { id: 'pet_mon_puff', slot: 'pet', name: 'Fog Puff', blurb: 'A cloudy puff who floats beside you!', emoji: '☁️', price: 0, rarity: 'common', effect: '+1 Buddy', buddies: 1, craftOnly: true },
  { id: 'pet_mon_sparkling', slot: 'pet', name: 'Mist Cub', blurb: 'A misty cub with a tiny spark!', emoji: '⚡', price: 0, rarity: 'rare', effect: '+1 Buddy', buddies: 1, craftOnly: true },
  { id: 'pet_mon_ember', slot: 'pet', name: 'Ember Imp', blurb: 'A warm little imp from the volcano trail.', emoji: '🔥', price: 0, rarity: 'rare', effect: '+1 Buddy', buddies: 1, craftOnly: true },
  { id: 'pet_mon_frost', slot: 'pet', name: 'Crystal Golem', blurb: 'A gentle crystal friend from the frost caves.', emoji: '❄️', price: 0, rarity: 'rare', effect: '+1 Buddy', buddies: 1, craftOnly: true },
  { id: 'pet_boss_cloud_dragon', slot: 'pet', name: 'Cloud-Dragon', blurb: 'A sky dragon who now flies with you!', emoji: '🐲', price: 0, rarity: 'epic', effect: '+1 Buddy', buddies: 1, craftOnly: true },
  { id: 'pet_boss_storm_king', slot: 'pet', name: 'Storm King', blurb: 'The storm crown now cheers for your team.', emoji: '👑', price: 0, rarity: 'epic', effect: '+1 Buddy', buddies: 1, craftOnly: true },
  { id: 'pet_boss_reef_titan', slot: 'pet', name: 'Reef Leviathan', blurb: 'A reef giant who swims along the path.', emoji: '🌊', price: 0, rarity: 'epic', effect: '+1 Buddy', buddies: 1, craftOnly: true },
  { id: 'pet_boss_star_emperor', slot: 'pet', name: 'Nebula Sovereign', blurb: 'A starry sovereign from the night island.', emoji: '🌟', price: 0, rarity: 'epic', effect: '+1 Buddy', buddies: 1, craftOnly: true },
];

export const SKINS: SkinDef[] = [
  { id: 'skin_classic', name: 'Classic', blurb: 'Just the way you are.', price: 0, tint: 0xffffff, swatch: '#ffffff' },
  { id: 'skin_gold', name: 'Gold', blurb: 'Shiny like treasure.', price: 150, tint: 0xffe08a, swatch: '#ffc61a' },
  { id: 'skin_ocean', name: 'Ocean', blurb: 'Cool as the sea.', price: 150, tint: 0xa5d8ff, swatch: '#60a5fa' },
  { id: 'skin_sunset', name: 'Sunset', blurb: 'Warm evening glow.', price: 200, tint: 0xffb38a, swatch: '#fb923c' },
  { id: 'skin_mint', name: 'Mint', blurb: 'Fresh and minty green.', price: 200, tint: 0xa8f0d0, swatch: '#34d399' },
  { id: 'skin_galaxy', name: 'Galaxy', blurb: 'Full of night-sky magic.', price: 300, tint: 0xc9a8ff, swatch: '#a78bfa' },
  { id: 'skin_berry', name: 'Berry', blurb: 'Deep purple, like ripe berries.', price: 220, tint: 0xffb3c7, swatch: '#97266d' },
  { id: 'skin_starlight', name: 'Starlight', blurb: 'Pale glow from evening stars.', price: 260, tint: 0xfff1b8, swatch: '#fff4c2' },
];

export const COUPONS: CouponDef[] = [
  { id: 'cp_story', emoji: '📚', title: 'Extra bedtime story', detail: 'One more book at bedtime tonight.', price: 60 },
  { id: 'cp_craft', emoji: '🎨', title: 'Craft time', detail: '20 minutes of craft with Mum or Dad.', price: 120 },
  { id: 'cp_boardgame', emoji: '🎲', title: 'Board game time', detail: 'Pick a board game to play with Dad.', price: 120 },
  { id: 'cp_bike', emoji: '🚲', title: 'Bike ride together', detail: 'A bike or scooter ride with family.', price: 150 },
  { id: 'cp_show', emoji: '🎬', title: '20 minute show', detail: 'Watch 20 minutes of a show you choose.', price: 150, startsOff: true },
  { id: 'cp_ipad', emoji: '📱', title: 'Extra iPad games', detail: '15 more minutes of iPad games.', price: 150, startsOff: true },
  { id: 'cp_walk', emoji: '🌳', title: 'Adventure walk', detail: 'A walk together. You choose where to go.', price: 150 },
  { id: 'cp_cookdinner', emoji: '🍳', title: 'Cook together', detail: 'Make lunch or dinner with Mum or Dad.', price: 150 },
  { id: 'cp_pickfilm', emoji: '🎞️', title: 'Pick a film', detail: 'You choose the next film the family watches.', price: 150 },
  { id: 'cp_cookies', emoji: '🍪', title: 'Bake cookies', detail: 'Bake cookies together this weekend.', price: 200 },
  { id: 'cp_playground', emoji: '🛝', title: 'Playground trip', detail: 'A trip to your favourite playground.', price: 200 },
  { id: 'cp_icecream', emoji: '🍦', title: 'Ice cream treat', detail: 'One ice cream on a sunny day.', price: 250 },
  { id: 'cp_late', emoji: '🌙', title: 'Stay up later', detail: 'Go to bed 15 minutes later tonight.', price: 250 },
  { id: 'cp_dinner', emoji: '🍕', title: "Pick tonight's dinner", detail: 'You choose what the family eats.', price: 300 },
  { id: 'cp_library', emoji: '📖', title: 'Library trip', detail: 'Visit the library and borrow two books.', price: 300 },
  { id: 'cp_beach', emoji: '🏖️', title: 'Beach afternoon', detail: 'An afternoon at the beach together.', price: 500 },
  { id: 'cp_movienight', emoji: '🍿', title: 'Family movie night', detail: 'Movie night with popcorn. You pick the film!', price: 600 },
  { id: 'cp_toy', emoji: '🧸', title: 'Small toy', detail: 'Choose a small toy, under $10.', price: 1000 },
];

/** Training upgrades: level 0..4. Cost to reach the next level. */
export const TRAINING = {
  power: { name: 'Power Training', emoji: '💪', perLevel: 5, unit: '% Power' },
  heart: { name: 'Heart Training', emoji: '❤️', perLevel: 8, unit: ' ❤️' },
} as const;
export const TRAINING_MAX = 4;
export const TRAINING_COSTS = [80, 160, 240, 320];

/** Caps keep the boss about answering questions, not shopping. */
const CAP_POWER = 40;
export const CAP_HP = 62;

export const ITEM_BY_ID = new Map(ITEMS.map((i) => [i.id, i]));
export const SKIN_BY_ID = new Map(SKINS.map((s) => [s.id, s]));
export const COUPON_BY_ID = new Map(COUPONS.map((c) => [c.id, c]));

function earnedStars(res: StageResult): number {
  return Math.max(0, Math.min(3, res.stars));
}

function isFirstClear(res: StageResult, prevStars: number): boolean {
  return !res.isReview && res.won !== false && prevStars <= 0;
}

function isReplayWin(res: StageResult, prevStars: number): boolean {
  return !res.isReview && res.won !== false && prevStars > 0;
}

/** A stage not cleared yet, lost, still pays for the right answers: XP each time, coins once a day (awardStage). Boss-only retries and replays pay nothing extra. */
function isPaidLoss(res: StageResult, prevStars: number): boolean {
  return !res.isReview && res.won === false && prevStars <= 0 && !res.bossOnly;
}

export function coinsForResult(res: StageResult, prevStars = 0): number {
  if (isFirstClear(res, prevStars)) return 20 + 10 * earnedStars(res);
  if (isPaidLoss(res, prevStars)) return res.correctCount;
  if (isReplayWin(res, prevStars)) return 10 * Math.max(0, earnedStars(res) - prevStars);
  return 0;
}

/** Extra coins for each right stage question, by the speed it was answered at. These two tables are the only place the numbers live. */
export const SPEED_COINS: Record<SpeedMultiplier, number> = { 1: 0, 1.5: 0.5, 2: 1, 3: 1.5 };
/** Extra XP, more than the coins: at a faster speed there is time for fewer monsters, and those are XP too */
export const SPEED_XP: Record<SpeedMultiplier, number> = { 1: 0, 1.5: 3, 2: 4.5, 3: 6 };
/** Real seconds. The speed button goes round, so 3x to 2x passes 1x: a shorter stay than this does not count. */
const SPEED_STAY_SEC = 1;

/** The slowest speed of a question. The one it came up at always counts, so changing just before the door gains nothing. */
function questionSpeed(stays: SpeedStay[]): SpeedMultiplier {
  return stays.reduce<SpeedMultiplier>((slowest, s) => (s.sec >= SPEED_STAY_SEC && s.speed < slowest ? s.speed : slowest), stays[0]?.speed ?? 1);
}

/** Added up over the stage, then rounded down. Only a first clear pays it; a Boss-only retry does not. */
export function speedBonusForResult(res: StageResult, prevStars = 0): { coins: number; xp: number } {
  if (!isFirstClear(res, prevStars) || res.bossOnly) return { coins: 0, xp: 0 };
  const speeds = (res.rightAtSpeeds ?? []).map(questionSpeed);
  // The tiny extra keeps ten times 0.3 at 3, should the numbers above ever change
  const total = (table: Record<SpeedMultiplier, number>) => Math.floor(speeds.reduce((sum, speed) => sum + table[speed], 0) + 1e-9);
  return { coins: total(SPEED_COINS), xp: total(SPEED_XP) };
}

export function chestForResult(res: StageResult, prevStars = 0): ChestRarity | null {
  if (res.isReview || res.won === false) return null;
  if (isReplayWin(res, prevStars) && earnedStars(res) <= prevStars) return null;
  return earnedStars(res) >= 3 ? 'gold' : earnedStars(res) >= 2 ? 'silver' : 'wood';
}

/** An opened chest: up to three things she does not own, to pick one from. Coins only when nothing is left to pick. */
export interface ChestOffer {
  rarity: ChestRarity;
  choices: ItemDef[];
  coins: number;
}

/** The next chest, best first, or the best one of `rarity`. Looking again shows the same three until something is picked. */
export function chestOffer(save: SaveState, rarity?: ChestRarity): ChestOffer | null {
  const kind = rarity ?? (['gold', 'silver', 'wood'] as const).find((r) => save.chests.includes(r));
  if (!kind || !save.chests.includes(kind)) return null;
  const left = save.chests.filter((r) => r === kind).length;
  const rand = mulberry32(hash32(`${save.heroId}:${kind}:${left}:${save.owned.length}`));
  const pool = (r: Rarity) =>
    shuffled(ITEMS.filter((i) => !i.craftOnly && i.price > 0 && i.rarity === r && !save.owned.includes(i.id)), rand);

  let found: ItemDef[];
  if (kind === 'gold') found = [...pool('epic'), ...pool('rare'), ...pool('common')];
  else if (kind === 'silver') found = shuffled([...pool('rare'), ...pool('common')], rand);
  else found = pool('common');

  const base = kind === 'gold' ? 80 : kind === 'silver' ? 40 : 15;
  const choices = found.slice(0, 3);
  return { rarity: kind, choices, coins: choices.length ? 0 : base + Math.floor(rand() * base) };
}

/** Uses up the chest: gives the picked item, or the coins when there was nothing to pick. */
export function takeFromChest(save: SaveState, offer: ChestOffer, itemId?: string): SaveState | null {
  const idx = save.chests.indexOf(offer.rarity);
  if (idx < 0) return null;
  const chests = save.chests.filter((_, i) => i !== idx);
  if (!offer.choices.length) return { ...save, chests, coins: save.coins + offer.coins };
  if (!itemId || !offer.choices.some((c) => c.id === itemId) || save.owned.includes(itemId)) return null;
  return { ...save, chests, owned: [...save.owned, itemId] };
}

export interface Loadout {
  startWand: number;
  bonusPower: number;
  bonusHp: number;
  bonusBuddies: number;
  skin?: SkinDef;
  sparkColors?: number[];
  hatId?: string;
  wandId?: string;
  shieldId?: string;
  petId?: string;
  /** Size of the pet beside the hero; babies are smaller */
  petScale: number;
  /** What the pet does on the road */
  petSkill: RunSkill | null;
  hairId?: string;
  glassesId?: string;
  makeupId?: string;
  capeId?: string;
  shoesId?: string;
}

/** Pet XP needed to reach Lv.1..Lv.5. Lv.5 is MAX at 320 XP. */
export const PET_LEVEL_THRESHOLDS = [0, 40, 100, 190, 320] as const;

export function petLevelFromXp(xp: number): { level: number; into: number; need: number; isMax: boolean } {
  const x = Math.max(0, Math.floor(Number(xp) || 0));
  if (x >= PET_LEVEL_THRESHOLDS[4]) {
    return { level: 5, into: x - PET_LEVEL_THRESHOLDS[4], need: 0, isMax: true };
  }
  let level = 1;
  for (let i = 1; i < PET_LEVEL_THRESHOLDS.length; i++) {
    if (x >= PET_LEVEL_THRESHOLDS[i]) level = i + 1;
    else break;
  }
  const start = PET_LEVEL_THRESHOLDS[level - 1];
  const next = PET_LEVEL_THRESHOLDS[level];
  return { level, into: x - start, need: next - start, isMax: false };
}

const PET_BONUS_STD = [
  { buddies: 0, power: 0, hp: 0 },
  { buddies: 1, power: 0, hp: 0 },
  { buddies: 1, power: 4, hp: 0 },
  { buddies: 1, power: 7, hp: 6 },
  { buddies: 2, power: 10, hp: 10 },
  { buddies: 2, power: 14, hp: 14 },
] as const;

const PET_BONUS_FUSED = [
  { buddies: 0, power: 0, hp: 0 },
  { buddies: 2, power: 4, hp: 4 },
  { buddies: 2, power: 8, hp: 8 },
  { buddies: 2, power: 12, hp: 12 },
  { buddies: 3, power: 15, hp: 15 },
  { buddies: 3, power: 18, hp: 18 },
] as const;

export function computePetBonus(
  petId: string,
  save: SaveState
): { level: number; buddies: number; power: number; hp: number; isFused: boolean } {
  if (!petId) return { level: 1, buddies: 0, power: 0, hp: 0, isFused: false };
  const isFused = petId.startsWith('pet_fuse_');
  const xp = save.pets?.growth?.[petId]?.xp ?? 0;
  const { level } = petLevelFromXp(xp);
  const row = (isFused ? PET_BONUS_FUSED : PET_BONUS_STD)[level] ?? PET_BONUS_STD[1];
  return { level, buddies: row.buddies, power: row.power, hp: row.hp, isFused };
}

export function computeLoadout(save: SaveState): Loadout {
  const eq = save.equipped;
  const wand = ITEM_BY_ID.get(eq.wand);
  const shield = eq.shield ? ITEM_BY_ID.get(eq.shield) : undefined;
  const petBonus = eq.pet ? computePetBonus(eq.pet, save) : { buddies: 0, power: 0, hp: 0 };
  const power = (wand?.power ?? 0) + save.training.power * TRAINING.power.perLevel + petBonus.power;
  const hp = (shield?.hp ?? 0) + save.training.heart * TRAINING.heart.perLevel + petBonus.hp;
  const care = eq.pet ? save.pets?.growth?.[eq.pet]?.care : undefined;
  const petStage = care ? stageOf(care) : 'young';
  return {
    startWand: Math.min(2, wand?.startWand ?? 1),
    bonusPower: Math.min(CAP_POWER, power),
    bonusHp: Math.min(CAP_HP, hp),
    bonusBuddies: petBonus.buddies,
    skin: SKIN_BY_ID.get(eq.skin),
    sparkColors: wand?.sparkColors,
    hatId: eq.hat,
    wandId: eq.wand,
    shieldId: eq.shield,
    petId: eq.pet && hasPetFrame(eq.pet, petStage, 'idle') ? `${eq.pet}@${petStage}` : eq.pet,
    petScale: { baby: 0.7, young: 1, grown: 1.15 }[petStage],
    petSkill: petRunSkill(save, localDateKey()),
    hairId: eq.hair,
    glassesId: eq.glasses,
    makeupId: eq.makeup,
    capeId: eq.cape,
    shoesId: eq.shoes,
  };
}

// ---- Actions: pure SaveState -> SaveState (caller persists with saveState) ----

/** XP needed to go from level L to L+1. Level 2 at 150 XP; later levels climb faster. */
export function xpToNext(level: number): number {
  return 100 + 50 * Math.max(1, level);
}

export function levelFromXp(xp: number): { level: number; into: number; need: number } {
  let level = 1;
  let rest = Math.max(0, xp);
  while (rest >= xpToNext(level)) {
    rest -= xpToNext(level);
    level++;
  }
  return { level, into: rest, need: xpToNext(level) };
}

/** Lost first attempt: 1 XP per 2 right answers. Otherwise 1 XP per monster. First clear of a stage also gives +15 for the boss. Review/practice and non-improving replays grant 0 XP. */
export function xpForResult(res: StageResult, prevStars = 0): number {
  if (isPaidLoss(res, prevStars)) return Math.ceil(res.correctCount / 2);
  if (res.isReview || res.won === false) return 0;
  if (isReplayWin(res, prevStars) && earnedStars(res) <= prevStars) return 0;
  return (res.monstersCleared ?? 0) + (isFirstClear(res, prevStars) ? 15 : 0);
}

export interface CheckInAward {
  days: number;
  coins: number;
  chest: ChestRarity | null;
}

export interface StageAward {
  coins: number;
  /** A lost stage whose coins for today were given before */
  hadLossCoins?: boolean;
  /** Paid on top of `coins` and `xp` */
  speedBonus: { coins: number; xp: number };
  chest: ChestRarity | null;
  xp: number;
  levelBefore: number;
  levelAfter: number;
  checkIn?: CheckInAward;
}

/** Local calendar day as YYYY-MM-DD. */
export function localDateKey(d = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function shiftDateKey(key: string, days: number): string {
  const [y, m, d] = key.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() + days);
  return localDateKey(dt);
}

export function checkedInToday(save: Pick<SaveState, 'lastCheckIn' | 'dayMarks'>, today = localDateKey()): boolean {
  return save.lastCheckIn === today || markOf(save.dayMarks, today, 'checkIn') > 0;
}

/** First finished run of the local day: add one adventure day (a total, gaps do not matter) and give a small gift. */
export function applyCheckIn(
  save: SaveState,
  today = localDateKey()
): { save: SaveState; checkIn: CheckInAward | null } {
  if (checkedInToday(save, today)) return { save, checkIn: null };
  const days = save.streakDays + 1;
  let coins = 8;
  let chest: ChestRarity | null = null;
  if (days % 14 === 0) {
    coins += 40;
    chest = 'gold';
  } else if (days % 7 === 0) {
    coins += 20;
    chest = 'silver';
  } else if (days % 3 === 0) {
    coins += 12;
  }
  const chests = chest ? [...save.chests, chest] : save.chests;
  return {
    save: { ...save, lastCheckIn: today, dayMarks: setMark(save.dayMarks, today, 'checkIn'), streakDays: days, coins: save.coins + coins, chests },
    checkIn: { days, coins, chest },
  };
}

export function awardStage(
  save: SaveState,
  res: StageResult,
  prevStars = 0,
  today = localDateKey()
): { save: SaveState; award: StageAward } {
  const xp = xpForResult(res, prevStars);
  // Coins for a lost stage come once a day for each stage. A loss that gives none leaves no mark.
  const isLoss = !res.isReview && res.won === false && prevStars <= 0;
  const lossMark = `loss-${res.age}-${res.stageIndex}`;
  const hadLossCoins = isLoss && markOf(save.dayMarks, today, lossMark) > 0;
  const coins = hadLossCoins ? 0 : coinsForResult(res, prevStars);
  const dayMarks = isLoss && coins > 0 ? setMark(save.dayMarks, today, lossMark) : save.dayMarks;
  const speedBonus = speedBonusForResult(res, prevStars);
  const levelBefore = levelFromXp(save.xp).level;
  const levelAfter = levelFromXp(save.xp + xp + speedBonus.xp).level;
  const chest = chestForResult(res, prevStars);
  const chests = chest ? [...save.chests, chest] : [...save.chests];
  // Every level-up from real stage clears gives a chest: gold on levels 5, 10, 15…, silver otherwise.
  if (!res.isReview && xp > 0) {
    for (let lv = levelBefore + 1; lv <= levelAfter; lv++) chests.push(lv % 5 === 0 ? 'gold' : 'silver');
  }
  const staged: SaveState = { ...save, dayMarks, coins: save.coins + coins + speedBonus.coins, xp: save.xp + xp + speedBonus.xp, chests };
  const checked = applyCheckIn(staged, today);
  const award: StageAward = {
    coins,
    hadLossCoins,
    speedBonus,
    chest,
    xp,
    levelBefore,
    levelAfter,
    checkIn: checked.checkIn ?? undefined,
  };
  return { save: checked.save, award };
}

export function buy(save: SaveState, id: string): SaveState | null {
  const item = ITEM_BY_ID.get(id);
  if (item?.craftOnly) return null;
  const price = item?.price ?? SKIN_BY_ID.get(id)?.price;
  if (price === undefined) return null;
  return buyWithPrice(save, id, price);
}

/** Buy at a caller-chosen price (spotlight sales). Rejects negative prices and craftOnly items. */
export function buyWithPrice(save: SaveState, id: string, price: number): SaveState | null {
  if (!Number.isFinite(price) || price < 0) return null;
  const item = ITEM_BY_ID.get(id);
  if (item?.craftOnly) return null;
  const known = Boolean(item) || SKIN_BY_ID.has(id);
  if (!known || save.owned.includes(id) || save.coins < price) return null;
  return { ...save, coins: save.coins - price, owned: [...save.owned, id] };
}

export interface SpotlightDeal {
  id: string;
  price: number;
  salePrice: number;
}

function dayHash(key: string): number {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Two cosmetics on a calm daily rotation, 20% off. Same pair all local day. */
export function getDailySpotlight(today = localDateKey()): SpotlightDeal[] {
  const pool = ITEMS.filter(
    (i) => !i.craftOnly && i.price > 0 && !i.power && !i.hp && !i.startWand && !i.buddies
  );
  if (pool.length < 2) return [];
  const a = dayHash(today) % pool.length;
  let b = dayHash(`${today}-b`) % pool.length;
  if (b === a) b = (a + 1) % pool.length;
  return [pool[a], pool[b]].map((item) => ({
    id: item.id,
    price: item.price,
    salePrice: Math.max(0, Math.round(item.price * 0.8)),
  }));
}

export function setWishlist(save: SaveState, id?: string): SaveState {
  if (!id) return { ...save, wishlistId: undefined };
  const item = ITEM_BY_ID.get(id);
  if (item?.craftOnly) return save;
  if (!item && !SKIN_BY_ID.has(id)) return save;
  return { ...save, wishlistId: id };
}

function cloneEquipped(eq: Equipped): Equipped {
  return { ...eq };
}

export function saveOutfitPreset(save: SaveState, idx: number, name: string): SaveState {
  if (idx < 0 || idx > 2 || !Number.isInteger(idx)) return save;
  const presets = save.presets.slice(0, 3).map((p) => ({ name: p.name, equipped: cloneEquipped(p.equipped) }));
  while (presets.length <= idx) {
    presets.push({ name: `Look ${presets.length + 1}`, equipped: cloneEquipped(save.equipped) });
  }
  presets[idx] = { name: name.trim().slice(0, 24) || `Look ${idx + 1}`, equipped: cloneEquipped(save.equipped) };
  return { ...save, presets };
}

export function applyOutfitPreset(save: SaveState, idx: number): SaveState {
  const preset = save.presets[idx];
  if (!preset) return save;
  const owned = new Set(save.owned);
  const src = preset.equipped;
  const keep = (id: string | undefined) => (id && owned.has(id) ? id : undefined);
  const equipped: Equipped = {
    wand: keep(src.wand) ?? save.equipped.wand,
    skin: keep(src.skin) ?? save.equipped.skin,
    hat: keep(src.hat),
    shield: keep(src.shield),
    pet: keep(src.pet),
    hair: keep(src.hair),
    glasses: keep(src.glasses),
    makeup: keep(src.makeup),
    cape: keep(src.cape),
    shoes: keep(src.shoes),
  };
  return { ...save, equipped };
}

export function deleteOutfitPreset(save: SaveState, idx: number): SaveState {
  if (idx < 0 || idx >= save.presets.length) return save;
  return { ...save, presets: save.presets.filter((_, i) => i !== idx) };
}

/** Given by the Platinum Pack. Never for sale; kept in the save so a coupon she holds still shows its name. */
export function isGiftCoupon(id: string): boolean {
  return id.startsWith('cp_platinum_');
}

/** Switched off by a parent, or off from the start and not switched on yet. */
export function isCouponOff(save: Pick<SaveState, 'disabledCouponIds' | 'enabledCouponIds'>, id: string): boolean {
  if (save.disabledCouponIds.includes(id)) return true;
  return Boolean(COUPON_BY_ID.get(id)?.startsOff) && !save.enabledCouponIds.includes(id);
}

export function getActiveCoupons(save: SaveState): CouponDef[] {
  return [...COUPONS, ...save.customCoupons.filter((c) => !isGiftCoupon(c.id))].filter((c) => !isCouponOff(save, c.id));
}

export function addCustomCoupon(save: SaveState, coupon: CustomCouponDef): SaveState {
  const id = coupon.id.trim();
  const title = coupon.title.trim();
  if (!id || !title || !Number.isFinite(coupon.price) || coupon.price < 1) return save;
  if (COUPON_BY_ID.has(id) || save.customCoupons.some((c) => c.id === id)) return save;
  const next: CustomCouponDef = {
    id,
    emoji: coupon.emoji.trim() || '🎟️',
    title: title.slice(0, 40),
    detail: coupon.detail.trim().slice(0, 80),
    price: Math.max(1, Math.floor(coupon.price)),
  };
  return { ...save, customCoupons: [...save.customCoupons, next] };
}

export function toggleCouponEnabled(save: SaveState, couponId: string): SaveState {
  const without = (ids: string[]) => ids.filter((id) => id !== couponId);
  const [disabledCouponIds, enabledCouponIds] = [without(save.disabledCouponIds), without(save.enabledCouponIds)];
  return isCouponOff(save, couponId)
    ? { ...save, disabledCouponIds, enabledCouponIds: [...enabledCouponIds, couponId] }
    : { ...save, disabledCouponIds: [...disabledCouponIds, couponId], enabledCouponIds };
}

/** Equip an owned item or skin; tapping the already-worn piece takes it off (except wand/skin). */
export function equip(save: SaveState, id: string): SaveState {
  if (!save.owned.includes(id)) return save;
  const skin = SKIN_BY_ID.get(id);
  if (skin) return { ...save, equipped: { ...save.equipped, skin: id } };
  const item = ITEM_BY_ID.get(id);
  if (!item) return save;
  const eq = { ...save.equipped };
  if (item.slot === 'wand') eq.wand = id;
  else eq[item.slot] = eq[item.slot] === id ? undefined : id;
  return { ...save, equipped: eq };
}

export function train(save: SaveState, kind: keyof typeof TRAINING): SaveState | null {
  const lvl = save.training[kind];
  const cost = TRAINING_COSTS[lvl];
  if (lvl >= TRAINING_MAX || cost === undefined || save.coins < cost) return null;
  return { ...save, coins: save.coins - cost, training: { ...save.training, [kind]: lvl + 1 } };
}

export function buyCoupon(save: SaveState, couponId: string): SaveState | null {
  const c = getActiveCoupons(save).find((x) => x.id === couponId);
  if (!c || save.coins < c.price) return null;
  return { ...save, coins: save.coins - c.price, coupons: [...save.coupons, { couponId, boughtAt: Date.now() }] };
}

export function markCouponUsed(save: SaveState, boughtAt: number): SaveState {
  return {
    ...save,
    coupons: save.coupons.map((c) => (c.boughtAt === boughtAt ? { ...c, usedAt: Date.now() } : c)),
  };
}
