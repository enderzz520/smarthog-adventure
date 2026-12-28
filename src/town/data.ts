// Everything a designer may want to change about the town. No logic in this file.
// Ids are written into saves: never rename one.

/** Small moving things on top of a building */
export type FxId = 'butterflies' | 'smoke' | 'balloon' | 'twinkle' | 'notes' | 'ripple' | 'beam';

export interface PlaceLevel {
  name: string;
  price: number;
  /** What she will see, in one short sentence */
  brings: string;
  /** Someone who now visits the town */
  resident?: string;
  /** A piece she can put anywhere */
  decor?: string;
  /** One more pet on a walk */
  pet?: true;
  /** x, y and width in percent of the building's picture */
  fx?: { id: FxId; x: number; y: number; w: number };
}

export interface PlaceDef {
  id: string;
  name: string;
  /** Middle of the foot of the building, in percent of the map */
  x: number;
  y: number;
  levels: PlaceLevel[];
}

export const PLACES: readonly PlaceDef[] = [
  {
    id: 'garden', name: 'Garden', x: 13, y: 74,
    levels: [
      { name: 'Flower Beds', price: 100, brings: 'A flower pot to put anywhere.', decor: 'flower_pot' },
      { name: 'Rose Arch', price: 180, brings: 'Tilda the bilby comes to smell the roses.', resident: 'bilby' },
      { name: 'Little Fountain', price: 280, brings: 'A bird bath to put anywhere.', decor: 'bird_bath' },
      { name: 'Glasshouse', price: 420, brings: 'Butterflies move in.', fx: { id: 'butterflies', x: 50, y: 14, w: 60 } },
    ],
  },
  {
    id: 'park', name: 'Park', x: 13, y: 96,
    levels: [
      { name: 'Duck Pond', price: 120, brings: 'One more pet comes for a walk.', pet: true },
      { name: 'Shady Trees', price: 200, brings: 'Juniper the wallaby rests in the shade.', resident: 'wallaby' },
      { name: 'Pond Bridge', price: 320, brings: 'A park bench to put anywhere.', decor: 'park_bench' },
      { name: 'Garden Pavilion', price: 460, brings: 'One more pet comes for a walk.', pet: true },
    ],
  },
  {
    id: 'bakery', name: 'Bakery', x: 13, y: 53,
    levels: [
      { name: 'Bread Stall', price: 140, brings: 'Crumpet the possum comes to bake.', resident: 'possum' },
      { name: 'Bakery Shop', price: 240, brings: 'Smoke from the oven. Smells like toast!', fx: { id: 'smoke', x: 74, y: 13, w: 17 } },
      { name: 'Tea Tables', price: 360, brings: 'A tea table to put anywhere.', decor: 'tea_table' },
      { name: 'Cake Tower', price: 500, brings: 'Party flags to put anywhere.', decor: 'party_flags' },
    ],
  },
  {
    id: 'post', name: 'Post Office', x: 62.5, y: 74,
    levels: [
      { name: 'Post Hut', price: 160, brings: 'Percy the pelican carries the letters.', resident: 'pelican' },
      { name: 'Parcel Room', price: 300, brings: 'A letter box to put anywhere.', decor: 'letter_box' },
      { name: 'Air Mail', price: 450, brings: 'A mail balloon floats above the roof.', fx: { id: 'balloon', x: 82, y: 13, w: 30 } },
    ],
  },
  {
    id: 'bookshop', name: 'Bookshop', x: 87, y: 53,
    levels: [
      { name: 'Book Cart', price: 180, brings: 'Inky the echidna comes to read.', resident: 'echidna' },
      { name: 'Little Bookshop', price: 280, brings: 'A book box to put anywhere.', decor: 'book_box' },
      { name: 'Reading Porch', price: 400, brings: 'A picnic rug to put anywhere.', decor: 'picnic_rug' },
      { name: 'Story Tower', price: 520, brings: 'A street lamp to put anywhere.', decor: 'street_lamp' },
    ],
  },
  {
    id: 'playground', name: 'Playground', x: 87, y: 74,
    levels: [
      { name: 'Swing', price: 200, brings: 'One more pet comes for a walk.', pet: true },
      { name: 'Long Slide', price: 300, brings: 'A sandcastle to put anywhere.', decor: 'sandcastle' },
      { name: 'Climbing Net', price: 420, brings: 'Zip the numbat races to the top.', resident: 'numbat' },
      { name: 'Carousel', price: 540, brings: 'A giant pinwheel to put anywhere.', decor: 'pinwheel' },
    ],
  },
  {
    id: 'treehouse', name: 'Treehouse', x: 62, y: 96,
    levels: [
      { name: 'Lookout', price: 160, brings: 'Rusty the cockatoo keeps watch.', resident: 'cockatoo' },
      { name: 'Tree Room', price: 280, brings: 'A bird house to put anywhere.', decor: 'bird_house' },
      { name: 'Second Tree', price: 400, brings: 'A toadstool seat to put anywhere.', decor: 'toadstool' },
      { name: 'Rope Bridge', price: 520, brings: 'Tiny lanterns in the leaves.', fx: { id: 'twinkle', x: 50, y: 21, w: 84 } },
    ],
  },
  {
    id: 'bandstand', name: 'Bandstand', x: 38, y: 96,
    levels: [
      { name: 'Wooden Stage', price: 220, brings: 'Music in the air.', fx: { id: 'notes', x: 51, y: 57, w: 26 } },
      { name: 'Round Roof', price: 380, brings: 'Melody the lyrebird sings here.', resident: 'lyrebird' },
      { name: 'Festival Stage', price: 540, brings: 'Paper lanterns to put anywhere.', decor: 'lanterns' },
    ],
  },
  {
    id: 'dock', name: 'Dock', x: 87, y: 96,
    levels: [
      { name: 'Little Pier', price: 240, brings: 'An old anchor to put anywhere.', decor: 'anchor' },
      { name: 'Rowing Boat', price: 360, brings: 'Ripples around the boat.', fx: { id: 'ripple', x: 50, y: 81, w: 84 } },
      { name: 'Fishing Hut', price: 460, brings: 'Pip the little penguin waddles in.', resident: 'penguin' },
      { name: 'Sailing Ship', price: 580, brings: 'A beach chair to put anywhere.', decor: 'beach_chair' },
    ],
  },
  {
    id: 'clock', name: 'Clock Tower', x: 38, y: 33,
    levels: [
      { name: 'Stone Base', price: 260, brings: 'Moss the gecko suns on the warm stones.', resident: 'gecko' },
      { name: 'Town Clock', price: 380, brings: 'A sundial to put anywhere.', decor: 'sundial' },
      { name: 'Big Bell', price: 480, brings: 'The bell plays a tune.', fx: { id: 'notes', x: 85, y: 22, w: 34 } },
      { name: 'Golden Roof', price: 580, brings: 'A weather vane to put anywhere.', decor: 'weather_vane' },
    ],
  },
  {
    id: 'observatory', name: 'Star House', x: 62, y: 33,
    levels: [
      { name: 'Star Hill', price: 300, brings: 'Luna the sugar glider counts stars.', resident: 'glider' },
      { name: 'Little Dome', price: 400, brings: 'A star globe to put anywhere.', decor: 'star_globe' },
      { name: 'Great Telescope', price: 500, brings: 'Stars twinkle, even by day.', fx: { id: 'twinkle', x: 50, y: 10, w: 80 } },
      { name: 'Planet Garden', price: 600, brings: 'A moon lamp to put anywhere.', decor: 'moon_lamp' },
    ],
  },
  {
    id: 'lighthouse', name: 'Lighthouse', x: 88, y: 32,
    levels: [
      { name: 'Signal Fire', price: 300, brings: 'A sea buoy to put anywhere.', decor: 'buoy' },
      { name: 'Short Tower', price: 380, brings: 'Shelly the turtle follows the light home.', resident: 'turtle' },
      { name: 'Tall Tower', price: 460, brings: 'The lamp shines over the sea.', fx: { id: 'beam', x: 50, y: 13, w: 110 } },
      { name: 'Keeper’s House', price: 540, brings: 'A crab pot to put anywhere.', decor: 'crab_pot' },
      { name: 'Harbour Light', price: 600, brings: 'One more pet comes for a walk.', pet: true },
    ],
  },
];
export const PLACE_BY_ID = new Map(PLACES.map((p) => [p.id, p]));

/** The four houses that were always there. They open their own screens and cost nothing. */
export type HouseId = 'factory' | 'pets' | 'stocks' | 'contracts';
export const HOUSES: ReadonlyArray<{ id: HouseId; name: string; x: number; y: number }> = [
  { id: 'factory', name: 'Factory', x: 13, y: 33 },
  { id: 'pets', name: 'Pets', x: 38, y: 74 },
  { id: 'stocks', name: 'Exchange', x: 62, y: 53 },
  { id: 'contracts', name: 'Jobs', x: 38, y: 53 },
];

export interface ResidentDef {
  id: string;
  name: string;
  hello: string;
}

/** What they say is true about the real animal, or about their job in town. */
export const RESIDENTS: readonly ResidentDef[] = [
  { id: 'bilby', name: 'Tilda', hello: 'I am a bilby. My big ears help me hear tiny insects.' },
  { id: 'wallaby', name: 'Juniper', hello: 'I am a wallaby. My tail helps me balance when I hop.' },
  { id: 'possum', name: 'Crumpet', hello: 'I bake at night, because possums sleep in the day.' },
  { id: 'pelican', name: 'Percy', hello: 'I scoop up fish with my bill. Letters are much drier!' },
  { id: 'echidna', name: 'Inky', hello: 'I am an echidna. A baby echidna is called a puggle.' },
  { id: 'numbat', name: 'Zip', hello: 'I am a numbat. I eat termites with my long, sticky tongue.' },
  { id: 'cockatoo', name: 'Rusty', hello: 'I lift my yellow crest when I am excited.' },
  { id: 'lyrebird', name: 'Melody', hello: 'Lyrebirds can copy the songs of many other birds.' },
  { id: 'penguin', name: 'Pip', hello: 'I am a little penguin, the smallest kind in the world.' },
  { id: 'gecko', name: 'Moss', hello: 'Most geckos cannot blink, so we lick our eyes clean.' },
  { id: 'glider', name: 'Luna', hello: 'I am a sugar glider. I can glide from tree to tree.' },
  { id: 'turtle', name: 'Shelly', hello: 'Sea turtles come back to the beach area where they hatched.' },
];
export const RESIDENT_BY_ID = new Map(RESIDENTS.map((r) => [r.id, r]));

export interface DecorDef {
  id: string;
  name: string;
  /** Width in percent of the map */
  w: number;
}

export const DECOR: readonly DecorDef[] = [
  { id: 'flower_pot', name: 'Flower Pot', w: 5 },
  { id: 'bird_bath', name: 'Bird Bath', w: 6 },
  { id: 'park_bench', name: 'Park Bench', w: 8 },
  { id: 'tea_table', name: 'Tea Table', w: 8 },
  { id: 'party_flags', name: 'Party Flags', w: 12 },
  { id: 'letter_box', name: 'Letter Box', w: 5 },
  { id: 'book_box', name: 'Book Box', w: 6 },
  { id: 'picnic_rug', name: 'Picnic Rug', w: 9 },
  { id: 'street_lamp', name: 'Street Lamp', w: 5 },
  { id: 'sandcastle', name: 'Sandcastle', w: 8 },
  { id: 'pinwheel', name: 'Pinwheel', w: 6 },
  { id: 'bird_house', name: 'Bird House', w: 6 },
  { id: 'toadstool', name: 'Toadstool Seat', w: 6 },
  { id: 'lanterns', name: 'Paper Lanterns', w: 12 },
  { id: 'anchor', name: 'Old Anchor', w: 6 },
  { id: 'beach_chair', name: 'Beach Chair', w: 8 },
  { id: 'sundial', name: 'Sundial', w: 6 },
  { id: 'weather_vane', name: 'Weather Vane', w: 6 },
  { id: 'star_globe', name: 'Star Globe', w: 6 },
  { id: 'moon_lamp', name: 'Moon Lamp', w: 6 },
  { id: 'buoy', name: 'Sea Buoy', w: 6 },
  { id: 'crab_pot', name: 'Crab Pot', w: 7 },
];
export const DECOR_BY_ID = new Map(DECOR.map((d) => [d.id, d]));

export interface TreatDef {
  id: string;
  /** Said once in the panel */
  text: string;
  /** Centre and width in percent of the map */
  x: number;
  y: number;
  w: number;
}

/** One of these is in town on a day when Today's Adventure is finished. Without it nothing is missing. */
export const TREATS: readonly TreatDef[] = [
  { id: 'rainbow', text: 'A rainbow came out over the sea today.', x: 50, y: 8, w: 34 },
  { id: 'whale', text: 'A whale swam past to say hello today.', x: 27, y: 12.5, w: 9 },
  { id: 'sunflower', text: 'A giant sunflower opened today.', x: 50, y: 61, w: 8 },
  { id: 'kite', text: 'Someone is flying a kite today.', x: 71.5, y: 8.5, w: 8 },
  { id: 'traveller', text: 'Wanda the wombat is visiting with her backpack today.', x: 50, y: 62, w: 9 },
  { id: 'cloud', text: 'A cloud shaped like a fish is floating by today.', x: 50, y: 6, w: 14 },
];

/** Free places between the houses where pets and residents walk: middle of the feet, in percent. */
export const WALKS: ReadonlyArray<{ x: number; y: number }> = [
  { x: 25.5, y: 43 }, { x: 74.5, y: 43 }, { x: 25.5, y: 63 }, { x: 74.5, y: 63 },
  { x: 25.5, y: 84 }, { x: 50, y: 84 }, { x: 74.5, y: 84 }, { x: 50, y: 42 },
];
export const MAX_RESIDENTS_OUT = 3;
export const PETS_OUT = 1;

/** Where the monsters in the Collection live. Same rules as in economy/pets.ts (checked by check:town). `year5` is for the player who sees that island. */
export const MONSTERS: ReadonlyArray<{ id: string; how: string; year5?: string }> = [
  { id: 'pet_mon_puff', how: 'Win stage 1 on any island' },
  { id: 'pet_mon_sparkling', how: 'Win stage 2 on Island 6' },
  { id: 'pet_mon_ember', how: 'Win a stage on Island 7' },
  { id: 'pet_mon_frost', how: 'Win a stage on Island 8 or 9', year5: 'Win a stage on Year 5 Island, or Island 8 or 9' },
  { id: 'pet_boss_cloud_dragon', how: 'Win stage 1 on any island' },
  { id: 'pet_boss_storm_king', how: 'Win stage 3 on any island' },
  { id: 'pet_boss_reef_titan', how: 'Win stage 5 on Island 7' },
  { id: 'pet_boss_star_emperor', how: 'Win a stage on Island 9', year5: 'Win a stage on Year 5 Island or Island 9' },
];
