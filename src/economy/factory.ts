import { YEAR5_ISLAND } from '../guests';
import { markOf, setMark } from '../dayMarks';
import { localDateKey } from '../rewards';
import type { HeroId, MaterialId, SaveState, StallListing } from '../types';

export const DAILY_DROP_CAP = 12;
const NPC_WAIT_MS = 15_000;
const MAX_NPC_SALES_PER_CALL = 4;
const MAX_STALL_LISTINGS = 30;

export interface MaterialDef {
  id: MaterialId;
  name: string;
  emoji: string;
  blurb: string;
  baseValue: number;
  rarity: 'common' | 'rare' | 'epic';
}

export const MATERIALS: Record<MaterialId, MaterialDef> = {
  wood: {
    id: 'wood',
    name: 'Driftwood',
    emoji: '🪵',
    blurb: 'Found on sunny beach trails and island stages.',
    baseValue: 10,
    rarity: 'common',
  },
  shell: {
    id: 'shell',
    name: 'Sea Shell',
    emoji: '🐚',
    blurb: 'Collected along coral reefs and stage clears.',
    baseValue: 12,
    rarity: 'common',
  },
  silk: {
    id: 'silk',
    name: 'Island Silk',
    emoji: '🧵',
    blurb: 'Soft threads earned in Workshop mini-games and stages.',
    baseValue: 15,
    rarity: 'common',
  },
  honey: {
    id: 'honey',
    name: 'Golden Honey',
    emoji: '🍯',
    blurb: 'Sweet meadow nectar from bright runs and mini-games.',
    baseValue: 16,
    rarity: 'rare',
  },
  crystal: {
    id: 'crystal',
    name: 'Prism Crystal',
    emoji: '💎',
    blurb: 'Sparkling gems earned from 2–3 star stage clears.',
    baseValue: 24,
    rarity: 'rare',
  },
  spark: {
    id: 'spark',
    name: 'Star Spark',
    emoji: '⚡',
    blurb: 'Rare stardust from 3-star boss victories!',
    baseValue: 32,
    rarity: 'epic',
  },
  starlight: {
    id: 'starlight',
    name: 'Starlight Essence',
    emoji: '🌟',
    blurb: 'Earned every 5 three-star stages and in All-3-Star Platinum Packs!',
    baseValue: 55,
    rarity: 'epic',
  },
  platinum: {
    id: 'platinum',
    name: 'Platinum Core',
    emoji: '💠',
    blurb: 'Earned ONLY from All-3-Star Island Platinum Grand Gift Packs!',
    baseValue: 95,
    rarity: 'epic',
  },
};

export interface CraftRecipe {
  id: string;
  name: string;
  emoji: string;
  blurb: string;
  tier: 1 | 2 | 3;
  materials: Partial<Record<MaterialId, number>>;
  goods?: Record<string, number>;
  fairPrice: number;
  wearableItemId?: string;
}

export const CRAFT_RECIPES: CraftRecipe[] = [
  // Tier-1 Workshop Goods (6 recipes — exact IDs match Job Board contracts)
  {
    id: 'shell_charm',
    name: 'Shell Charm',
    emoji: '🐚',
    blurb: 'A tinkling sea-shell charm strung on polished driftwood.',
    tier: 1,
    materials: { shell: 2, wood: 1 },
    fairPrice: 45,
  },
  {
    id: 'honey_candle',
    name: 'Honey Candle',
    emoji: '🕯️',
    blurb: 'Warm beeswax candle with a hand-braided silk wick.',
    tier: 1,
    materials: { honey: 2, silk: 1 },
    fairPrice: 50,
  },
  {
    id: 'driftwood_boat',
    name: 'Driftwood Boat',
    emoji: '⛵',
    blurb: 'Little carved sailboat with a bright island silk sail.',
    tier: 1,
    materials: { wood: 3, silk: 1 },
    fairPrice: 55,
  },
  {
    id: 'silk_ribbon',
    name: 'Silk Ribbon',
    emoji: '🎀',
    blurb: 'Shimmering woven ribbon clasped with a pearl shell.',
    tier: 1,
    materials: { silk: 2, shell: 1 },
    fairPrice: 48,
  },
  {
    id: 'crystal_prism',
    name: 'Crystal Prism',
    emoji: '🔮',
    blurb: 'Casts cheerful rainbows across any island room.',
    tier: 1,
    materials: { crystal: 2, wood: 1 },
    fairPrice: 70,
  },
  {
    id: 'spark_lantern',
    name: 'Spark Lantern',
    emoji: '🏮',
    blurb: 'Glowing starlight lantern powered by island sparks.',
    tier: 1,
    materials: { spark: 2, crystal: 1 },
    fairPrice: 85,
  },

  // Tier-2 Wearable Studio Gear (8 recipes — unlock all 8 craftOnly wearables or sell for high coins)
  {
    id: 'gear_pearl_freckles',
    name: 'Pearl Sparkles',
    emoji: '🫧',
    blurb: 'Shimmering sea-pearl cheek stickers you can wear or sell.',
    tier: 2,
    goods: { shell_charm: 1 },
    materials: { honey: 2, shell: 1 },
    fairPrice: 110,
    wearableItemId: 'makeup_pearl_freckles',
  },
  {
    id: 'gear_star_clips',
    name: 'Starlight Clips',
    emoji: '✨',
    blurb: 'Twinkling handcrafted hair clips studded with crystal dust.',
    tier: 2,
    goods: { silk_ribbon: 1 },
    materials: { crystal: 1, spark: 1 },
    fairPrice: 115,
    wearableItemId: 'hair_star_clips',
  },
  {
    id: 'gear_shell_tiara',
    name: 'Shell Tiara',
    emoji: '👑',
    blurb: 'Pearl and sea-shell crown crafted for island royalty.',
    tier: 2,
    goods: { shell_charm: 1 },
    materials: { shell: 2, crystal: 1 },
    fairPrice: 120,
    wearableItemId: 'hat_shell_tiara',
  },
  {
    id: 'gear_crystal_visor',
    name: 'Crystal Visor',
    emoji: '🔮',
    blurb: 'Clear prism explorer visor for bright adventures.',
    tier: 2,
    goods: { crystal_prism: 1 },
    materials: { crystal: 1, silk: 2 },
    fairPrice: 150,
    wearableItemId: 'glasses_crystal_visor',
  },
  {
    id: 'gear_silk_cloak',
    name: 'Rainbow Silk Cloak',
    emoji: '🌈',
    blurb: 'Flowing rainbow cape woven from shimmering island silk.',
    tier: 2,
    goods: { silk_ribbon: 2 },
    materials: { silk: 2, spark: 1 },
    fairPrice: 175,
    wearableItemId: 'cape_silk_cloak',
  },
  {
    id: 'gear_honey_scepter',
    name: 'Honey Star Scepter',
    emoji: '🍯',
    blurb: 'Golden wand with a gentle +6% Power boost in runs.',
    tier: 2,
    goods: { honey_candle: 1, spark_lantern: 1 },
    materials: { honey: 2 },
    fairPrice: 210,
    wearableItemId: 'wand_honey_scepter',
  },
  {
    id: 'gear_storm_buckler',
    name: 'Storm Buckler',
    emoji: '⛈️',
    blurb: 'Sturdy crafted shield granting +15 ❤️ in stages.',
    tier: 2,
    goods: { crystal_prism: 1, spark_lantern: 1 },
    materials: { wood: 2 },
    fairPrice: 225,
    wearableItemId: 'shield_storm_buckler',
  },
  {
    id: 'gear_wood_owl',
    name: 'Carved Wood Owl',
    emoji: '🦉',
    blurb: 'Clever carved owl buddy (+1 Buddy helper on runs!).',
    tier: 2,
    goods: { driftwood_boat: 1, spark_lantern: 1 },
    materials: { wood: 2, crystal: 1 },
    fairPrice: 240,
    wearableItemId: 'pet_wood_owl',
  },

  // Tier-3 Unique Platinum Masterpiece Recipes (4 rare heirloom creations)
  {
    id: 'platinum_crown',
    name: 'Platinum Starlight Crown',
    emoji: '💠',
    blurb: 'Radiant crown forged from Platinum Core and Starlight — wear or sell!',
    tier: 3,
    materials: { platinum: 1, starlight: 2, crystal: 2 },
    fairPrice: 360,
    wearableItemId: 'hat_platinum_tiara',
  },
  {
    id: 'starlight_wings',
    name: 'Nebula Prism Wings',
    emoji: '🌌',
    blurb: 'One-of-a-kind shimmering starlight wings woven with island silk.',
    tier: 3,
    materials: { platinum: 1, starlight: 2, silk: 3 },
    fairPrice: 380,
    wearableItemId: 'cape_nebula_wings',
  },
  {
    id: 'mythic_scepter',
    name: 'Platinum Nova Scepter',
    emoji: '🌠',
    blurb: 'Unique mythic wand with supernova sparks (+10% Power in runs!).',
    tier: 3,
    materials: { platinum: 1, starlight: 2, spark: 3 },
    fairPrice: 400,
    wearableItemId: 'wand_platinum_nova',
  },
  {
    id: 'platinum_musicbox',
    name: 'Island Platinum Music Box',
    emoji: '🎼',
    blurb: 'Rare collector masterpiece playing island lullabies — sells for huge coins!',
    tier: 3,
    materials: { platinum: 1, starlight: 1, wood: 3, honey: 2 },
    fairPrice: 440,
  },
];

const RECIPE_BY_ID = new Map(CRAFT_RECIPES.map((r) => [r.id, r]));

const NPC_BUYERS = [
  'Captain Koala',
  'Baker Wombat',
  'Mayor Platypus',
  'Pip the Pelican',
  'Sunny Quokka',
  'Auntie Kookaburra',
] as const;

export function getRecipeById(id: string): CraftRecipe | undefined {
  return RECIPE_BY_ID.get(id);
}

function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  }
  return h >>> 0;
}

function addMaterials(
  current: Partial<Record<MaterialId, number>>,
  gained: Partial<Record<MaterialId, number>>
): Partial<Record<MaterialId, number>> {
  const next: Partial<Record<MaterialId, number>> = { ...current };
  for (const [k, v] of Object.entries(gained) as Array<[MaterialId, number]>) {
    if (v > 0) next[k] = (next[k] ?? 0) + v;
  }
  return next;
}

function pickFrom<T>(pool: readonly T[], seed: number): T {
  return pool[seed % pool.length];
}

export function basketTaken(save: SaveState, today = localDateKey()): boolean {
  return save.factory.lastDailyGatherDate === today || markOf(save.dayMarks, today, 'basket') > 0;
}

/** Materials from stages and Workshop games on this date. */
export function dropsOn(save: SaveState, today = localDateKey()): number {
  return save.factory.dailyDropDate === today ? save.factory.dailyDropCount : markOf(save.dayMarks, today, 'drops');
}

/**
 * 1 free daily gather basket per hero per local day giving 3 varied materials.
 * Returns null if already claimed today.
 */
export function claimDailyGatherBasket(
  save: SaveState,
  today = localDateKey()
): { save: SaveState; gained: Partial<Record<MaterialId, number>> } | null {
  if (basketTaken(save, today)) return null;
  const seed = hashStr(`${today}:${save.heroId}:basket`);
  const commons: readonly MaterialId[] = ['wood', 'shell', 'silk'];
  const rares: readonly MaterialId[] = ['honey', 'crystal', 'spark'];
  const first = pickFrom(commons, seed);
  const second = pickFrom(
    commons.filter((m) => m !== first),
    seed >>> 3
  );
  const third = pickFrom(rares, seed >>> 7);
  const gained: Partial<Record<MaterialId, number>> = {
    [first]: 1,
    [second]: 1,
    [third]: 1,
  };
  return {
    save: {
      ...save,
      factory: {
        ...save.factory,
        materials: addMaterials(save.factory.materials, gained),
        lastDailyGatherDate: today,
      },
      dayMarks: setMark(save.dayMarks, today, 'basket'),
    },
    gained,
  };
}

/**
 * Grants materials after a stage, capped at DAILY_DROP_CAP (12) per hero per local day.
 */
export function grantStageMaterials(
  save: SaveState,
  opts: { won: boolean; stars: number; monstersCleared?: number },
  today = localDateKey()
): { save: SaveState; gained: Partial<Record<MaterialId, number>> } {
  const usedToday = dropsOn(save, today);
  const remaining = Math.max(0, DAILY_DROP_CAP - usedToday);
  if (remaining <= 0) return { save, gained: {} };

  const stars = Math.max(0, Math.min(3, Math.floor(opts.stars || 0)));
  const wanted = opts.won
    ? Math.max(1, stars)
    : (opts.monstersCleared ?? 0) > 0
      ? 1
      : 0;
  const count = Math.min(remaining, wanted);
  if (count <= 0) return { save, gained: {} };

  const baseSeed = hashStr(
    `${today}:${save.heroId}:${usedToday}:${stars}:${opts.monstersCleared ?? 0}:${save.xp}`
  );
  const gained: Partial<Record<MaterialId, number>> = {};
  const commons: readonly MaterialId[] = ['wood', 'shell', 'silk'];
  const midPool: readonly MaterialId[] = ['honey', 'crystal', 'silk', 'shell'];
  const highPool: readonly MaterialId[] = ['spark', 'crystal', 'honey'];

  for (let i = 0; i < count; i++) {
    const stepSeed = hashStr(`${baseSeed}:${i}`);
    let mat: MaterialId;
    if (opts.won && stars >= 3 && i === count - 1) {
      mat = pickFrom(highPool, stepSeed);
    } else if (opts.won && stars >= 2 && i === 1) {
      mat = pickFrom(midPool, stepSeed);
    } else {
      mat = pickFrom(commons, stepSeed);
    }
    gained[mat] = (gained[mat] ?? 0) + 1;
  }

  return {
    save: {
      ...save,
      factory: {
        ...save.factory,
        materials: addMaterials(save.factory.materials, gained),
        dailyDropDate: today,
        dailyDropCount: usedToday + count,
      },
      dayMarks: setMark(save.dayMarks, today, 'drops', usedToday + count),
    },
    gained,
  };
}

/**
 * Grants 1 material from a Workshop mini-game, sharing DAILY_DROP_CAP (12).
 */
export function grantMiniGameMaterials(
  save: SaveState,
  today = localDateKey()
): { save: SaveState; gained: Partial<Record<MaterialId, number>> } {
  const usedToday = dropsOn(save, today);
  if (usedToday >= DAILY_DROP_CAP) return { save, gained: {} };

  const pool: readonly MaterialId[] = ['silk', 'honey', 'wood', 'shell', 'crystal'];
  const seed = hashStr(`${today}:${save.heroId}:mini:${usedToday}:${save.factory.totalCrafted}`);
  const mat = pickFrom(pool, seed);
  const gained: Partial<Record<MaterialId, number>> = { [mat]: 1 };

  return {
    save: {
      ...save,
      factory: {
        ...save.factory,
        materials: addMaterials(save.factory.materials, gained),
        dailyDropDate: today,
        dailyDropCount: usedToday + 1,
      },
      dayMarks: setMark(save.dayMarks, today, 'drops', usedToday + 1),
    },
    gained,
  };
}

export function canCraft(save: SaveState, recipeId: string): boolean {
  const recipe = RECIPE_BY_ID.get(recipeId);
  if (!recipe) return false;
  for (const [matId, need] of Object.entries(recipe.materials) as Array<[MaterialId, number]>) {
    if ((save.factory.materials[matId] ?? 0) < need) return false;
  }
  if (recipe.goods) {
    for (const [goodId, need] of Object.entries(recipe.goods)) {
      if ((save.factory.craftedBag[goodId] ?? 0) < need) return false;
    }
  }
  return true;
}

/**
 * Crafts a recipe, deducting exact material & Tier-1 goods ingredients.
 * If mode === 'wear' and recipe unlocks a wearable not yet owned, adds it to `owned` instead of `craftedBag`.
 * Otherwise places 1 crafted item into `craftedBag` for the Market Stall or Tier-2 crafting.
 */
export function craftRecipe(
  save: SaveState,
  recipeId: string,
  mode: 'bag' | 'wear' = 'bag'
): { save: SaveState; recipe: CraftRecipe; unlockedWearable?: string } | null {
  const recipe = RECIPE_BY_ID.get(recipeId);
  if (!recipe || !canCraft(save, recipeId)) return null;

  const materials: Partial<Record<MaterialId, number>> = { ...save.factory.materials };
  for (const [matId, need] of Object.entries(recipe.materials) as Array<[MaterialId, number]>) {
    const left = (materials[matId] ?? 0) - need;
    if (left > 0) materials[matId] = left;
    else delete materials[matId];
  }

  const craftedBag: Record<string, number> = { ...save.factory.craftedBag };
  if (recipe.goods) {
    for (const [goodId, need] of Object.entries(recipe.goods)) {
      const left = (craftedBag[goodId] ?? 0) - need;
      if (left > 0) craftedBag[goodId] = left;
      else delete craftedBag[goodId];
    }
  }

  const unlockWearable =
    mode === 'wear' && Boolean(recipe.wearableItemId) && !save.owned.includes(recipe.wearableItemId!);

  const owned = unlockWearable ? [...save.owned, recipe.wearableItemId!] : save.owned;
  if (!unlockWearable) {
    craftedBag[recipe.id] = (craftedBag[recipe.id] ?? 0) + 1;
  }

  const nextSave: SaveState = {
    ...save,
    owned,
    factory: {
      ...save.factory,
      materials,
      craftedBag,
      totalCrafted: save.factory.totalCrafted + 1,
    },
  };

  return {
    save: nextSave,
    recipe,
    ...(unlockWearable ? { unlockedWearable: recipe.wearableItemId } : {}),
  };
}

export function priceTag(askPrice: number, fairPrice: number): 'bargain' | 'fair' | 'high' {
  if (askPrice * 100 <= fairPrice * 85) return 'bargain';
  if (askPrice * 100 <= fairPrice * 115) return 'fair';
  return 'high';
}

function appendStallListing(listings: StallListing[], listing: StallListing): StallListing[] {
  const next = [...listings, listing];
  while (next.length > MAX_STALL_LISTINGS) {
    const soldIdx = next.findIndex((l) => Boolean(l.soldTo));
    next.splice(soldIdx >= 0 ? soldIdx : 0, 1);
  }
  return next;
}

/**
 * Moves 1 crafted item from `craftedBag` onto the shared family `stallListings`.
 * Clamps `askPrice` to integer `[5, fairPrice * 3]`.
 */
export function listCraftedItem(
  save: SaveState,
  recipeId: string,
  askPrice: number,
  now = Date.now()
): SaveState | null {
  const recipe = RECIPE_BY_ID.get(recipeId);
  if (!recipe) return null;
  const have = save.factory.craftedBag[recipeId] ?? 0;
  if (have < 1) return null;

  const maxPrice = Math.max(5, recipe.fairPrice * 3);
  const rawPrice = Number.isFinite(askPrice) ? Math.round(askPrice) : recipe.fairPrice;
  const clampedPrice = Math.max(5, Math.min(maxPrice, rawPrice));

  const craftedBag: Record<string, number> = { ...save.factory.craftedBag };
  if (have - 1 > 0) craftedBag[recipeId] = have - 1;
  else delete craftedBag[recipeId];

  const listing: StallListing = {
    id: `stall_${now}_${Math.random().toString(36).slice(2, 7)}`,
    seller: save.heroId,
    recipeId,
    askPrice: clampedPrice,
    fairPrice: recipe.fairPrice,
    listedAt: now,
  };

  return {
    ...save,
    factory: {
      ...save.factory,
      craftedBag,
    },
    stallListings: appendStallListing(save.stallListings, listing),
  };
}

/**
 * Cancels an unsold listing owned by the active hero and returns 1 item to `craftedBag`.
 */
export function cancelListing(save: SaveState, listingId: string): SaveState | null {
  const idx = save.stallListings.findIndex((l) => l.id === listingId);
  if (idx < 0) return null;
  const listing = save.stallListings[idx];
  if (listing.soldTo || listing.seller !== save.heroId) return null;

  const stallListings = save.stallListings.filter((l) => l.id !== listingId);
  const craftedBag: Record<string, number> = {
    ...save.factory.craftedBag,
    [listing.recipeId]: (save.factory.craftedBag[listing.recipeId] ?? 0) + 1,
  };

  return {
    ...save,
    factory: {
      ...save.factory,
      craftedBag,
    },
    stallListings,
  };
}

/** Pure helper for crediting a sale payout to a seller's profile via `creditHero`. */
export function creditSaleToHero(profile: SaveState, coins: number): SaveState {
  const payout = Math.max(0, Math.floor(coins));
  return {
    ...profile,
    coins: profile.coins + payout,
    factory: {
      ...profile.factory,
      totalSold: profile.factory.totalSold + 1,
      totalSalesCoins: profile.factory.totalSalesCoins + payout,
    },
  };
}

/**
 * Lets friendly NPC island shoppers buy eligible unsold listings priced at
 * `askPrice <= Math.round(fairPrice * 1.15)` after 15s (or immediately when `forceBell` is true).
 * Max 4 purchases per call.
 *
 * IMPORTANT: Sales where `seller === save.heroId` are already credited in the returned `save`.
 * Caller MUST only credit `sales.filter((s) => s.seller !== save.heroId)` via `creditHero`
 * so the active hero is never double-credited.
 */
export function processNpcStallBuyers(
  save: SaveState,
  now = Date.now(),
  forceBell = false
): {
  save: SaveState;
  sales: Array<{ seller: HeroId; coins: number; itemName: string; buyerName: string }>;
} {
  const sales: Array<{ seller: HeroId; coins: number; itemName: string; buyerName: string }> = [];
  let activeHeroCoins = 0;
  let activeHeroSold = 0;

  const stallListings = save.stallListings.map((listing) => {
    if (sales.length >= MAX_NPC_SALES_PER_CALL) return listing;
    if (listing.soldTo) return listing;
    if (listing.askPrice > Math.round(listing.fairPrice * 1.15)) return listing;
    if (!forceBell && now - listing.listedAt < NPC_WAIT_MS) return listing;

    const recipe = RECIPE_BY_ID.get(listing.recipeId);
    const buyerName = pickFrom(NPC_BUYERS, hashStr(`${listing.id}:${now}:${sales.length}`));
    sales.push({
      seller: listing.seller,
      coins: listing.askPrice,
      itemName: recipe?.name ?? listing.recipeId,
      buyerName,
    });
    if (listing.seller === save.heroId) {
      activeHeroCoins += listing.askPrice;
      activeHeroSold += 1;
    }
    return {
      ...listing,
      soldTo: 'npc' as const,
      soldAt: now,
      soldPrice: listing.askPrice,
    };
  });

  if (!sales.length) return { save, sales: [] };

  const nextSave: SaveState = {
    ...save,
    coins: save.coins + activeHeroCoins,
    factory:
      activeHeroSold > 0
        ? {
            ...save.factory,
            totalSold: save.factory.totalSold + activeHeroSold,
            totalSalesCoins: save.factory.totalSalesCoins + activeHeroCoins,
          }
        : save.factory,
    stallListings,
  };

  return { save: nextSave, sales };
}

/**
 * Sister-to-sister purchase: buyer pays `askPrice` coins (non-negative), receives the item
 * (unlocking wearable gear if not yet owned, else adding to `craftedBag`).
 * Caller credits `seller` via `creditHero` using returned `seller` and `coins`.
 */
export function buyStallListingAsSister(
  buyerSave: SaveState,
  listingId: string,
  now = Date.now()
): { buyerSave: SaveState; seller: HeroId; coins: number; itemName: string; unlockedWearable?: string } | null {
  const listing = buyerSave.stallListings.find((l) => l.id === listingId);
  if (!listing || listing.soldTo || listing.seller === buyerSave.heroId) return null;
  if (buyerSave.coins < listing.askPrice) return null;

  const recipe = RECIPE_BY_ID.get(listing.recipeId);
  const unlockWearable =
    Boolean(recipe?.wearableItemId) && !buyerSave.owned.includes(recipe!.wearableItemId!);

  const owned = unlockWearable ? [...buyerSave.owned, recipe!.wearableItemId!] : buyerSave.owned;
  const craftedBag = unlockWearable
    ? buyerSave.factory.craftedBag
    : {
        ...buyerSave.factory.craftedBag,
        [listing.recipeId]: (buyerSave.factory.craftedBag[listing.recipeId] ?? 0) + 1,
      };

  const stallListings = buyerSave.stallListings.map((l) =>
    l.id === listingId
      ? { ...l, soldTo: buyerSave.heroId, soldAt: now, soldPrice: listing.askPrice }
      : l
  );

  const nextBuyerSave: SaveState = {
    ...buyerSave,
    coins: buyerSave.coins - listing.askPrice,
    owned,
    factory: {
      ...buyerSave.factory,
      craftedBag,
    },
    stallListings,
  };

  return {
    buyerSave: nextBuyerSave,
    seller: listing.seller,
    coins: listing.askPrice,
    itemName: recipe?.name ?? listing.recipeId,
    ...(unlockWearable ? { unlockedWearable: recipe!.wearableItemId } : {}),
  };
}

/**
 * Family Bank purchase (parent PIN gated in UI): NO child coins deducted.
 * Credits active hero directly if `seller === save.heroId`; otherwise caller credits
 * `seller` via `creditHero`.
 */
export function buyStallListingAsParent(
  save: SaveState,
  listingId: string,
  now = Date.now()
): { save: SaveState; seller: HeroId; coins: number; itemName: string } | null {
  const listing = save.stallListings.find((l) => l.id === listingId);
  if (!listing || listing.soldTo) return null;

  const recipe = RECIPE_BY_ID.get(listing.recipeId);
  const stallListings = save.stallListings.map((l) =>
    l.id === listingId
      ? { ...l, soldTo: 'parent' as const, soldAt: now, soldPrice: listing.askPrice }
      : l
  );

  const isSelf = listing.seller === save.heroId;
  const nextSave: SaveState = {
    ...save,
    coins: isSelf ? save.coins + listing.askPrice : save.coins,
    factory: isSelf
      ? {
          ...save.factory,
          totalSold: save.factory.totalSold + 1,
          totalSalesCoins: save.factory.totalSalesCoins + listing.askPrice,
        }
      : save.factory,
    stallListings,
  };

  return {
    save: nextSave,
    seller: listing.seller,
    coins: listing.askPrice,
    itemName: recipe?.name ?? listing.recipeId,
  };
}

export interface IslandPlatinumStatus {
  age: number;
  perfectCount: number;
  totalStages: number;
  readyToClaim: boolean;
  claimed: boolean;
}

const PLATINUM_PACK_COINS = 300;
const PLAYABLE_ISLAND_STAGE_RE = /^([6-9]|10)-\d+$/;

/**
 * Computes All-3-Star Platinum Grand Gift Pack eligibility for a given island age.
 */
export function getIslandPlatinumStatus(
  save: SaveState,
  age: number,
  stageCount: number
): IslandPlatinumStatus {
  const totalStages = Math.max(0, Math.floor(stageCount));
  let perfectCount = 0;
  for (let i = 0; i < totalStages; i++) {
    if ((save.stageStars[`${age}-${i}`] ?? 0) >= 3) perfectCount += 1;
  }
  const claimed = save.factory.platinumClaimedAges.includes(age);
  const readyToClaim = totalStages > 0 && perfectCount >= totalStages && !claimed;
  return { age, perfectCount, totalStages, readyToClaim, claimed };
}

/**
 * Claims an All-3-Star Island Platinum Grand Gift Pack once per island age.
 * Awards +300 coins, +1 gold chest, +3 platinum, +4 starlight, and a free parent-PIN coupon.
 */
export function claimIslandPlatinumPack(
  save: SaveState,
  age: number,
  stageCount: number,
  now = Date.now()
): {
  save: SaveState;
  coins: number;
  materials: Partial<Record<MaterialId, number>>;
  couponId: string;
  couponTitle: string;
} | null {
  const status = getIslandPlatinumStatus(save, age, stageCount);
  if (!status.readyToClaim) return null;

  const materials: Partial<Record<MaterialId, number>> = { platinum: 3, starlight: 4 };
  const couponId = `cp_platinum_day_${age}`;
  const couponTitle = `${age === YEAR5_ISLAND ? 'Year 5 Island' : `Island ${age}`} Platinum Family Day`;
  const couponDetail =
    'All stages 3-starred! Choose with Mum or Dad (PIN): a day out, cooking together or a film you pick.';

  const hasCustomDef = save.customCoupons.some((c) => c.id === couponId);
  const customCoupons = hasCustomDef
    ? save.customCoupons
    : [
        ...save.customCoupons,
        {
          id: couponId,
          emoji: '💎',
          title: couponTitle,
          detail: couponDetail,
          price: 1,
        },
      ];

  const nextSave: SaveState = {
    ...save,
    coins: save.coins + PLATINUM_PACK_COINS,
    chests: [...save.chests, 'gold'],
    customCoupons,
    coupons: [...save.coupons, { couponId, boughtAt: now }],
    factory: {
      ...save.factory,
      materials: addMaterials(save.factory.materials, materials),
      platinumClaimedAges: [...save.factory.platinumClaimedAges, age],
    },
  };

  return {
    save: nextSave,
    coins: PLATINUM_PACK_COINS,
    materials,
    couponId,
    couponTitle,
  };
}

/**
 * Awards +1 Starlight Essence for every 5 three-star stages across playable islands.
 * Never double-pays already claimed milestones.
 */
export function grantPerfectStarMilestone(save: SaveState): {
  save: SaveState;
  awardedStarlight: number;
  totalPerfectStages: number;
  nextAt: number;
} {
  let totalPerfectStages = 0;
  for (const [key, stars] of Object.entries(save.stageStars)) {
    if (PLAYABLE_ISLAND_STAGE_RE.test(key) && stars >= 3) {
      totalPerfectStages += 1;
    }
  }
  const milestones = Math.floor(totalPerfectStages / 5);
  const nextAt = (milestones + 1) * 5;
  const claimed = Math.max(0, Math.floor(save.factory.perfectMilestonesClaimed));
  if (milestones <= claimed) {
    return { save, awardedStarlight: 0, totalPerfectStages, nextAt };
  }

  const awardedStarlight = milestones - claimed;
  const nextSave: SaveState = {
    ...save,
    factory: {
      ...save.factory,
      materials: addMaterials(save.factory.materials, { starlight: awardedStarlight }),
      perfectMilestonesClaimed: milestones,
    },
  };
  return { save: nextSave, awardedStarlight, totalPerfectStages, nextAt };
}
