import type { CareKind, MaterialId, PetSkillId, PetStage, PetTrait } from '../types';

// Everything a designer may want to change about pets. No logic in this file.

export type FoodTag = 'plain' | 'leaf' | 'root' | 'fruit' | 'seed' | 'fish' | 'sweet' | 'spark' | 'feast';
export type PlayGame = 'fetch' | 'hide';

export interface FoodDef {
  id: string;
  name: string;
  tag: FoodTag;
  /** Coins; 0 = always free */
  cost: number;
  /** Paid with one factory material instead of coins */
  material?: MaterialId;
  full: number;
  xp: number;
}

export const FOODS: readonly FoodDef[] = [
  { id: 'oat_bowl', name: 'Oat Bowl', tag: 'plain', cost: 0, full: 40, xp: 6 },
  { id: 'gum_leaves', name: 'Gum Leaves', tag: 'leaf', cost: 6, full: 45, xp: 12 },
  { id: 'crunchy_roots', name: 'Crunchy Roots', tag: 'root', cost: 6, full: 45, xp: 12 },
  { id: 'seed_mix', name: 'Seed Mix', tag: 'seed', cost: 6, full: 45, xp: 12 },
  { id: 'river_shrimp', name: 'River Shrimp', tag: 'fish', cost: 8, full: 45, xp: 12 },
  { id: 'spark_pepper', name: 'Spark Pepper', tag: 'spark', cost: 8, full: 45, xp: 12 },
  { id: 'berry_biscuit', name: 'Berry Biscuit', tag: 'fruit', cost: 15, full: 45, xp: 18 },
  { id: 'honey_crunch', name: 'Honey Crunch', tag: 'sweet', cost: 30, full: 50, xp: 40 },
  { id: 'star_feast', name: 'Starlight Feast', tag: 'feast', cost: 60, full: 70, xp: 60 },
  { id: 'mat_wood', name: 'Driftwood Chew', tag: 'root', cost: 0, material: 'wood', full: 25, xp: 10 },
  { id: 'mat_silk', name: 'Silkworm Leaf Wrap', tag: 'leaf', cost: 0, material: 'silk', full: 25, xp: 12 },
  { id: 'mat_shell', name: 'Pearl Shell Snack', tag: 'fish', cost: 0, material: 'shell', full: 25, xp: 15 },
  { id: 'mat_honey', name: 'Golden Honey Drop', tag: 'sweet', cost: 0, material: 'honey', full: 30, xp: 25 },
  { id: 'mat_spark', name: 'Storm Spark Berry', tag: 'spark', cost: 0, material: 'spark', full: 30, xp: 35 },
  { id: 'mat_crystal', name: 'Star Crystal Nibble', tag: 'spark', cost: 0, material: 'crystal', full: 30, xp: 40 },
  { id: 'mat_starlight', name: 'Starlight Nectar', tag: 'feast', cost: 0, material: 'starlight', full: 40, xp: 55 },
  { id: 'mat_platinum', name: 'Platinum Ambrosia', tag: 'feast', cost: 0, material: 'platinum', full: 50, xp: 60 },
];
export const FOOD_BY_ID = new Map(FOODS.map((f) => [f.id, f]));

export interface SpeciesDef {
  /** What it can do on runs from the first day; fused pets have both parents' skills */
  skills: PetSkillId[];
  loves: FoodTag[];
  avoids?: FoodTag;
  game: PlayGame;
  likesWater: boolean;
  /** What this kind of pet leans towards before care shapes it */
  nature: PetTrait;
  /** Favourite piece in the room: its mood lasts longer when it is there */
  spot: string;
  about: string;
}

export const SPECIES: Record<string, SpeciesDef> = {
  pet_wombat: { skills: ['guard'], loves: ['root'], avoids: 'fish', game: 'hide', likesWater: false, nature: 'foodie', spot: 'den_tent', about: 'Real wombats do cube-shaped poos.' },
  pet_koala: { skills: ['heal'], loves: ['leaf'], avoids: 'fish', game: 'hide', likesWater: false, nature: 'dreamy', spot: 'leafy_plant', about: 'Real koalas sleep up to 20 hours a day.' },
  pet_joey: { skills: ['nose'], loves: ['leaf'], avoids: 'fish', game: 'fetch', likesWater: false, nature: 'playful', spot: 'floor_cushion', about: 'A newborn joey is about as big as a jellybean.' },
  pet_platypus: { skills: ['gather'], loves: ['fish'], avoids: 'seed', game: 'fetch', likesWater: true, nature: 'neat', spot: 'fish_tank', about: 'The platypus is a mammal, but it lays eggs.' },
  pet_kookaburra: { skills: ['toss'], loves: ['fish'], avoids: 'leaf', game: 'fetch', likesWater: true, nature: 'playful', spot: 'climbing_log', about: 'Kookaburras laugh to tell other birds whose home it is.' },
  pet_quokka: { skills: ['heal'], loves: ['fruit'], avoids: 'fish', game: 'hide', likesWater: false, nature: 'playful', spot: 'leafy_plant', about: 'Quokkas keep spare energy as fat in their tails.' },
  pet_wood_owl: { skills: ['gather'], loves: ['seed'], avoids: 'fish', game: 'hide', likesWater: false, nature: 'clever', spot: 'bookshelf', about: 'Owls cannot roll their eyes, so they turn their heads.' },
  pet_mon_puff: { skills: ['slow'], loves: ['sweet'], avoids: 'root', game: 'hide', likesWater: true, nature: 'dreamy', spot: 'floor_cushion', about: 'Fog Puffs rolled in with the morning fog and stayed.' },
  pet_mon_sparkling: { skills: ['toss'], loves: ['fruit'], avoids: 'root', game: 'fetch', likesWater: true, nature: 'playful', spot: 'fairy_lights', about: 'A Mist Cub’s spark glows brighter when it runs.' },
  pet_mon_ember: { skills: ['toss'], loves: ['spark'], avoids: 'fish', game: 'fetch', likesWater: false, nature: 'foodie', spot: 'warm_lamp', about: 'Ember Imps nap on warm volcano stones.' },
  pet_mon_frost: { skills: ['slow'], loves: ['spark'], avoids: 'sweet', game: 'hide', likesWater: true, nature: 'neat', spot: 'sea_window', about: 'Crystal Golems polish each other’s crystals.' },
  pet_boss_cloud_dragon: { skills: ['slow'], loves: ['fish'], avoids: 'leaf', game: 'fetch', likesWater: true, nature: 'dreamy', spot: 'sea_window', about: 'Cloud-Dragons can sleep while they float.' },
  pet_boss_storm_king: { skills: ['toss'], loves: ['sweet'], avoids: 'seed', game: 'fetch', likesWater: true, nature: 'clever', spot: 'island_map', about: 'The Storm King knows every wind by name.' },
  pet_boss_reef_titan: { skills: ['guard'], loves: ['fish'], avoids: 'seed', game: 'hide', likesWater: true, nature: 'neat', spot: 'fish_tank', about: 'Tiny fish live in the Reef Leviathan’s shade.' },
  pet_boss_star_emperor: { skills: ['nose'], loves: ['spark'], avoids: 'root', game: 'hide', likesWater: false, nature: 'clever', spot: 'telescope', about: 'The Nebula Sovereign counts stars to fall asleep.' },
};

export const STAGE_NAMES: Record<PetStage, string> = { baby: 'Baby', young: 'Young', grown: 'Grown-up' };

export const TRAITS: Record<PetTrait, { name: string; habit: CareKind; hello: string }> = {
  foodie: { name: 'Food lover', habit: 'feed', hello: '{name} sniffs your pockets for something tasty.' },
  neat: { name: 'Neat and calm', habit: 'wash', hello: '{name} has tidied the cushions for you.' },
  playful: { name: 'Playful', habit: 'play', hello: '{name} drops a ball at your feet.' },
  dreamy: { name: 'Dreamy', habit: 'rest', hello: '{name} stretches, yawns and smiles at you.' },
  clever: { name: 'Quick learner', habit: 'train', hello: '{name} shows you a trick before you even ask.' },
};

export interface SkillDef {
  id: PetSkillId;
  name: string;
  /** Strength at level 1, 2 and 3 */
  amounts: [number, number, number];
  effect: string;
  /** Ends the sentence "This friend helps you ..." */
  help: string;
}

/** Every skill is something she can see on the road. None answers a question or touches the Boss. */
export const SKILLS: readonly SkillDef[] = [
  { id: 'toss', name: 'Star Toss', amounts: [8, 12, 16], effect: 'Throws extra stars at monsters on the road (strength {n})', help: 'throw extra stars at monsters' },
  { id: 'guard', name: 'Bubble Guard', amounts: [1, 2, 3], effect: 'Blocks monster bumps: {n} in every run', help: 'block monster bumps' },
  { id: 'slow', name: 'Slow Breeze', amounts: [15, 22, 30], effect: 'Monsters on the road walk {n}% slower', help: 'slow monsters down' },
  { id: 'heal', name: 'Kind Heart', amounts: [2, 3, 5], effect: 'Gives you {n} HP after every right answer', help: 'get health back after a right answer' },
  { id: 'nose', name: 'Treasure Nose', amounts: [2, 4, 6], effect: 'Picks up to {n} coins off the road, 3 runs a day', help: 'find coins on the road' },
  { id: 'gather', name: 'Gather Paws', amounts: [1, 2, 3], effect: 'Picks up a Factory material. Runs a day: {n}', help: 'find things for the Factory' },
];

/** In a child's words, for the Pet Book and before two friends are mixed */
export const helpText = (skills: readonly PetSkillId[]): string =>
  `This friend helps you ${skills.map((id) => SKILLS.find((s) => s.id === id)!.help).join(', or ')}.`;

/** Where pets live in the Pet Book. The pictures are small copies of the backdrops of the runs. */
export const HABITATS: ReadonlyArray<{ name: string; art: string; pets: string[] }> = [
  { name: 'Gum Tree Grove', art: 'card-6', pets: ['pet_wombat', 'pet_koala', 'pet_joey', 'pet_kookaburra', 'pet_quokka', 'pet_wood_owl'] },
  { name: 'Sunny Shore', art: 'card-7', pets: ['pet_platypus', 'pet_mon_puff', 'pet_boss_reef_titan'] },
  { name: 'Volcano Bay', art: 'home-volcano', pets: ['pet_mon_ember', 'pet_boss_cloud_dragon', 'pet_boss_storm_king'] },
  { name: 'Crystal Cave', art: 'puzzle-crystal', pets: ['pet_mon_frost', 'pet_mon_sparkling', 'pet_boss_star_emperor'] },
];

/** What friendship opens, one step per heart. */
export const FRIEND_STEPS = [
  { hearts: 1, name: 'High five', about: 'Tap {name} for a high five.' },
  { hearts: 2, name: 'Scarf', about: '{name} can wear a scarf.' },
  { hearts: 3, name: 'Spin', about: 'Tap {name} again for a spin.' },
  { hearts: 4, name: 'Pet House', about: 'A little house for your room.' },
  { hearts: 5, name: 'Friendship Photo', about: 'A photo of you two for the wall.' },
] as const;

export const SCARVES = ['#b5533c', '#4f7f98', '#6f8f55', '#d9a53f'] as const;

/** Where a scarf sits on the five first pictures, in percent of the picture box; the pencil pets have theirs in necks.ts */
export const NECK: Record<string, { x: number; y: number; w: number }> = {
  pet_platypus: { x: 50, y: 70, w: 54 },
  pet_joey: { x: 53, y: 48, w: 30 },
};
/** A pet the child fused is a round badge, so the scarf ties along its lower edge */
export const NECK_FUSED = { x: 50, y: 84, w: 42 };
export const NECK_DEFAULT = { x: 50, y: 60, w: 44 };

export interface RoomItem {
  id: string;
  name: string;
  price: number;
  kind: 'floor' | 'wall';
  /** Width in percent of the room */
  w: number;
  gift?: boolean;
}

export const ROOM_ITEMS: readonly RoomItem[] = [
  { id: 'round_rug', name: 'Round Rug', price: 0, kind: 'floor', w: 40 },
  { id: 'basket_bed', name: 'Basket Bed', price: 0, kind: 'floor', w: 20 },
  { id: 'leafy_plant', name: 'Leafy Plant', price: 40, kind: 'floor', w: 11 },
  { id: 'floor_cushion', name: 'Floor Cushion', price: 50, kind: 'floor', w: 15 },
  { id: 'warm_lamp', name: 'Warm Lamp', price: 60, kind: 'floor', w: 11 },
  { id: 'climbing_log', name: 'Climbing Log', price: 110, kind: 'floor', w: 20 },
  { id: 'bookshelf', name: 'Bookshelf', price: 120, kind: 'floor', w: 18 },
  { id: 'den_tent', name: 'Den Tent', price: 160, kind: 'floor', w: 23 },
  { id: 'telescope', name: 'Telescope', price: 180, kind: 'floor', w: 14 },
  { id: 'fish_tank', name: 'Fish Tank', price: 200, kind: 'floor', w: 19 },
  { id: 'island_map', name: 'Island Map', price: 60, kind: 'wall', w: 17 },
  { id: 'fairy_lights', name: 'Fairy Lights', price: 70, kind: 'wall', w: 34 },
  { id: 'sea_window', name: 'Sea Window', price: 90, kind: 'wall', w: 19 },
  { id: 'pet_house', name: 'Pet House', price: 0, kind: 'floor', w: 21, gift: true },
  { id: 'friend_photo', name: 'Friendship Photo', price: 0, kind: 'wall', w: 11, gift: true },
];
export const ROOM_ITEM_BY_ID = new Map(ROOM_ITEMS.map((i) => [i.id, i]));

export interface PaintDef {
  id: string;
  name: string;
  price: number;
  part: 'wall' | 'floor';
}

export const PAINTS: readonly PaintDef[] = [
  { id: 'wall_cream', name: 'Cream Wall', price: 0, part: 'wall' },
  { id: 'wall_sky', name: 'Sky Wall', price: 80, part: 'wall' },
  { id: 'wall_fern', name: 'Fern Wall', price: 80, part: 'wall' },
  { id: 'wall_dusk', name: 'Dusk Wall', price: 80, part: 'wall' },
  { id: 'floor_wood', name: 'Wood Floor', price: 0, part: 'floor' },
  { id: 'floor_mat', name: 'Grass Mat', price: 60, part: 'floor' },
  { id: 'floor_tile', name: 'Blue Tiles', price: 60, part: 'floor' },
];
export const PAINT_BY_ID = new Map(PAINTS.map((p) => [p.id, p]));

export const HOME_STARTERS = ['round_rug', 'basket_bed', 'wall_cream', 'floor_wood'] as const;
