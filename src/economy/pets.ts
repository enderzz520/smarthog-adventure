import { cosmeticArtUrl, fusedPetArtUrl } from '../avatarArt';
import {
  computePetBonus,
  ITEM_BY_ID,
  itemArtUrl,
  localDateKey,
  PET_LEVEL_THRESHOLDS,
  petLevelFromXp,
} from '../rewards';
import type { FusedPetDef, MaterialId, PetGrowthRecord, SaveState, StageResult } from '../types';

export { computePetBonus, localDateKey, PET_LEVEL_THRESHOLDS, petLevelFromXp };

export const DAILY_FEED_CAP = 10;
export const FUSION_COIN_COST = 120;
export const FUSION_MAT_COST: Partial<Record<MaterialId, number>> = { crystal: 1, honey: 1 };
export const MAX_FUSED_PETS = 12;

export const getPetBonus = computePetBonus;

export type PetKind = 'classic' | 'monster' | 'boss' | 'fused';
export type TreatId = 'berry_biscuit' | 'honey_crunch' | 'star_feast';
export type FusionPayWith = 'coins' | 'materials';

export interface PetTreatDef {
  id: TreatId;
  name: string;
  emoji: string;
  cost: number;
  xp: number;
  bond: number;
}

export interface OwnedPetView {
  id: string;
  name: string;
  emoji: string;
  kind: PetKind;
  fused?: FusedPetDef;
}

export interface CapturedPet {
  id: string;
  name: string;
  emoji: string;
  kind: 'monster' | 'boss';
  isNew: boolean;
}

export interface NamedFusionRecipe {
  id: string;
  name: string;
  emoji: string;
  parents: [string, string];
  colorA: string;
  colorB: string;
  blurb: string;
}

export const PET_TREATS: Record<TreatId, PetTreatDef> = {
  berry_biscuit: { id: 'berry_biscuit', name: 'Berry Biscuit', emoji: '🍓', cost: 15, xp: 18, bond: 10 },
  honey_crunch: { id: 'honey_crunch', name: 'Honey Crunch', emoji: '🍯', cost: 30, xp: 40, bond: 16 },
  star_feast: { id: 'star_feast', name: 'Starlight Feast', emoji: '🌟', cost: 60, xp: 85, bond: 25 },
};

export const MATERIAL_FEED_VALUES: Record<MaterialId, { name: string; emoji: string; xp: number; bond: number }> = {
  wood: { name: 'Driftwood Chew', emoji: '🪵', xp: 10, bond: 6 },
  silk: { name: 'Silk Ribbon Toy', emoji: '🧵', xp: 12, bond: 8 },
  shell: { name: 'Pearl Shell Snack', emoji: '🐚', xp: 15, bond: 10 },
  honey: { name: 'Golden Honey Drop', emoji: '🍯', xp: 25, bond: 15 },
  spark: { name: 'Storm Spark Berry', emoji: '⚡', xp: 35, bond: 15 },
  crystal: { name: 'Star Crystal Nibble', emoji: '💎', xp: 40, bond: 20 },
  starlight: { name: 'Starlight Nectar', emoji: '🌟', xp: 55, bond: 25 },
  platinum: { name: 'Platinum Ambrosia', emoji: '💠', xp: 75, bond: 30 },
};

export const MATERIAL_FEED_ORDER: readonly MaterialId[] = [
  'wood',
  'silk',
  'shell',
  'honey',
  'spark',
  'crystal',
  'starlight',
  'platinum',
];

export const NAMED_FUSIONS: readonly NamedFusionRecipe[] = [
  {
    id: 'pet_fuse_wombala',
    name: 'Cloud Wombala',
    emoji: '🐨✨',
    parents: ['pet_wombat', 'pet_koala'],
    colorA: '#d6d3d1',
    colorB: '#fde047',
    blurb: 'A cloudy wombat-koala who naps and helps.',
  },
  {
    id: 'pet_fuse_skyhopper',
    name: 'Sky-Hopper Griff',
    emoji: '🦘🪽',
    parents: ['pet_joey', 'pet_kookaburra'],
    colorA: '#f59e0b',
    colorB: '#7dd3fc',
    blurb: 'A hopping sky friend with laugh-bright wings.',
  },
  {
    id: 'pet_fuse_riverowl',
    name: 'River Star-Owl',
    emoji: '🦉💧',
    parents: ['pet_platypus', 'pet_wood_owl'],
    colorA: '#0f766e',
    colorB: '#38bdf8',
    blurb: 'A river owl who glides over moonlit water.',
  },
  {
    id: 'pet_fuse_pebbleguard',
    name: 'Pebble Guardian',
    emoji: '🦫🛡️',
    parents: ['pet_wombat', 'pet_platypus'],
    colorA: '#ca8a04',
    colorB: '#94a3b8',
    blurb: 'A sturdy pebble pal who guards the trail.',
  },
  {
    id: 'pet_fuse_sunbird',
    name: 'Sunbeam Koalabird',
    emoji: '🐦🌿',
    parents: ['pet_koala', 'pet_kookaburra'],
    colorA: '#fbbf24',
    colorB: '#4ade80',
    blurb: 'A sunny koala-bird who sings at breakfast.',
  },
  {
    id: 'pet_fuse_starhop',
    name: 'Star-Hop Quokkaroo',
    emoji: '🐹⭐',
    parents: ['pet_quokka', 'pet_joey'],
    colorA: '#f59e0b',
    colorB: '#fde047',
    blurb: 'A smiling hopper with a pocket full of stars.',
  },
  {
    id: 'pet_fuse_sky_emperor',
    name: 'Thunder Dragon King',
    emoji: '⚡🐲',
    parents: ['pet_boss_cloud_dragon', 'pet_boss_storm_king'],
    colorA: '#6366f1',
    colorB: '#fde047',
    blurb: 'Two sky bosses joined into one thunder friend.',
  },
  {
    id: 'pet_fuse_cloud_koala',
    name: 'Nimbus Koalagon',
    emoji: '🐨🐲',
    parents: ['pet_boss_cloud_dragon', 'pet_koala'],
    colorA: '#e2e8f0',
    colorB: '#7dd3fc',
    blurb: 'A cloud koala-dragon who floats beside you.',
  },
];

const CLASSIC_PET_IDS = new Set([
  'pet_wombat',
  'pet_koala',
  'pet_joey',
  'pet_platypus',
  'pet_kookaburra',
  'pet_quokka',
  'pet_wood_owl',
]);

const HYBRID_COLORS = ['#7dd3fc', '#fde047', '#f9a8d4', '#86efac', '#c4b5fd', '#fdba74'] as const;

function clonePets(save: SaveState): SaveState['pets'] {
  const growth: Record<string, PetGrowthRecord> = {};
  for (const [id, rec] of Object.entries(save.pets?.growth ?? {})) {
    growth[id] = { ...rec };
  }
  return {
    growth,
    fused: (save.pets?.fused ?? []).map((f) => ({ ...f, parents: [f.parents[0], f.parents[1]] as [string, string] })),
    treats: { ...(save.pets?.treats ?? {}) },
  };
}

function cloneSave(save: SaveState): SaveState {
  return {
    ...save,
    owned: [...save.owned],
    equipped: { ...save.equipped },
    factory: { ...save.factory, materials: { ...save.factory.materials } },
    pets: clonePets(save),
  };
}

function seedGrowth(): PetGrowthRecord {
  return { xp: 0, fedToday: 0, bond: 30, lastFedDate: '' };
}

function ensureGrowth(save: SaveState, petId: string): PetGrowthRecord {
  const existing = save.pets.growth[petId];
  if (existing) return existing;
  const rec = seedGrowth();
  save.pets.growth[petId] = rec;
  return rec;
}

function addXpBond(rec: PetGrowthRecord, xp: number, bond: number): void {
  rec.xp = Math.max(0, rec.xp + xp);
  rec.bond = Math.max(0, Math.min(100, rec.bond + bond));
}

export function petKindOf(id: string): PetKind {
  if (id.startsWith('pet_fuse_')) return 'fused';
  if (id.startsWith('pet_mon_')) return 'monster';
  if (id.startsWith('pet_boss_')) return 'boss';
  return 'classic';
}

function pairKey(a: string, b: string): string {
  return [a, b].sort().join('|');
}

const NAMED_BY_PAIR = new Map(NAMED_FUSIONS.map((r) => [pairKey(r.parents[0], r.parents[1]), r]));

export function findNamedFusion(a: string, b: string): NamedFusionRecipe | undefined {
  return NAMED_BY_PAIR.get(pairKey(a, b));
}

export function wildcardFusionId(a: string, b: string): string {
  const [x, y] = [a, b].sort();
  return `pet_fuse_${x}__${y}`;
}

function hashHue(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 33 + id.charCodeAt(i)) >>> 0;
  return h;
}

function lookupPetMeta(save: SaveState, id: string): { name: string; emoji: string; fused?: FusedPetDef } {
  const fused = save.pets?.fused?.find((f) => f.id === id);
  if (fused) return { name: fused.name, emoji: fused.emoji, fused };
  const item = ITEM_BY_ID.get(id);
  if (item) return { name: item.name, emoji: item.emoji };
  return { name: id, emoji: '🐾' };
}

export function petArtUrl(id: string, fused?: FusedPetDef): string {
  if (fused) return fusedPetArtUrl(fused);
  return itemArtUrl(id) ?? cosmeticArtUrl(id) ?? '';
}

export function getAllOwnedPets(save: SaveState): OwnedPetView[] {
  const seen = new Set<string>();
  const out: OwnedPetView[] = [];
  const push = (id: string) => {
    if (!id || seen.has(id)) return;
    const kind = petKindOf(id);
    if (kind !== 'fused' && !ITEM_BY_ID.get(id) && !CLASSIC_PET_IDS.has(id)) return;
    if (kind === 'fused' && !save.pets.fused.some((f) => f.id === id) && !save.owned.includes(id)) return;
    seen.add(id);
    const meta = lookupPetMeta(save, id);
    out.push({ id, name: meta.name, emoji: meta.emoji, kind, fused: meta.fused });
  };
  for (const id of save.owned) {
    if (id.startsWith('pet_')) push(id);
  }
  for (const fused of save.pets?.fused ?? []) push(fused.id);
  return out;
}

function ownsPet(save: SaveState, petId: string): boolean {
  if (save.owned.includes(petId)) return true;
  return Boolean(save.pets?.fused?.some((f) => f.id === petId));
}

export function equipPet(save: SaveState, petId: string): SaveState {
  if (!ownsPet(save, petId)) return save;
  const next = cloneSave(save);
  if (!next.owned.includes(petId)) next.owned.push(petId);
  next.equipped.pet = next.equipped.pet === petId ? undefined : petId;
  return next;
}

export function grantStagePetXp(save: SaveState, won: boolean): SaveState {
  const petId = save.equipped.pet;
  if (!won || !petId) return save;
  const next = cloneSave(save);
  const rec = ensureGrowth(next, petId);
  addXpBond(rec, 15, 5);
  return next;
}

function captureIdsForStage(age: number, stageIndex: number): Array<{ id: string; kind: 'monster' | 'boss' }> {
  const out: Array<{ id: string; kind: 'monster' | 'boss' }> = [];
  const add = (id: string, kind: 'monster' | 'boss') => {
    if (!out.some((x) => x.id === id)) out.push({ id, kind });
  };
  if (age === 4 || stageIndex === 0) add('pet_mon_puff', 'monster');
  if (age === 6 && stageIndex >= 1) add('pet_mon_sparkling', 'monster');
  if (age === 7) add('pet_mon_ember', 'monster');
  if (age >= 8) add('pet_mon_frost', 'monster');
  if (age >= 6) {
    if (stageIndex <= 1) add('pet_boss_cloud_dragon', 'boss');
    if (stageIndex >= 2) add('pet_boss_storm_king', 'boss');
    if ((age === 7 && stageIndex >= 4) || (age === 8 && stageIndex >= 2)) add('pet_boss_reef_titan', 'boss');
    if (age === 9) add('pet_boss_star_emperor', 'boss');
  }
  return out;
}

export function captureStageMonsterOrBoss(
  save: SaveState,
  res: StageResult
): { save: SaveState; captured: CapturedPet[] } {
  if (res.won === false || res.isReview) return { save, captured: [] };
  const unlocks = captureIdsForStage(res.age, res.stageIndex);
  if (!unlocks.length) return { save, captured: [] };
  const next = cloneSave(save);
  const captured: CapturedPet[] = [];
  for (const u of unlocks) {
    const item = ITEM_BY_ID.get(u.id);
    const name = item?.name ?? u.id;
    const emoji = item?.emoji ?? '🐾';
    if (!next.owned.includes(u.id)) {
      next.owned.push(u.id);
      next.pets.growth[u.id] = seedGrowth();
      captured.push({ id: u.id, name, emoji, kind: u.kind, isNew: true });
    } else {
      const rec = ensureGrowth(next, u.id);
      addXpBond(rec, 10, 5);
      captured.push({ id: u.id, name, emoji, kind: u.kind, isNew: false });
    }
  }
  return { save: next, captured };
}

export function getTotalFeedsToday(save: SaveState, today: string): number {
  let total = 0;
  for (const rec of Object.values(save.pets?.growth ?? {})) {
    if (rec.lastFedDate === today) total += rec.fedToday;
  }
  return total;
}

function canFeed(save: SaveState, petId: string, today: string): boolean {
  if (!ownsPet(save, petId)) return false;
  return getTotalFeedsToday(save, today) < DAILY_FEED_CAP;
}

function applyFeed(save: SaveState, petId: string, today: string, xp: number, bond: number): SaveState {
  const next = cloneSave(save);
  if (!next.owned.includes(petId)) next.owned.push(petId);
  const rec = ensureGrowth(next, petId);
  if (rec.lastFedDate !== today) {
    rec.fedToday = 0;
    rec.lastFedDate = today;
  }
  rec.fedToday += 1;
  addXpBond(rec, xp, bond);
  return next;
}

export function feedPetWithCoins(save: SaveState, petId: string, treatId: string, today: string): SaveState | null {
  const treat = PET_TREATS[treatId as TreatId];
  if (!treat || !canFeed(save, petId, today) || save.coins < treat.cost) return null;
  const next = applyFeed(save, petId, today, treat.xp, treat.bond);
  next.coins = Math.max(0, next.coins - treat.cost);
  return next;
}

export function feedPetWithMaterial(
  save: SaveState,
  petId: string,
  materialId: MaterialId,
  today: string
): SaveState | null {
  const feed = MATERIAL_FEED_VALUES[materialId];
  if (!feed || !canFeed(save, petId, today)) return null;
  const have = save.factory.materials[materialId] ?? 0;
  if (have < 1) return null;
  const next = applyFeed(save, petId, today, feed.xp, feed.bond);
  const left = have - 1;
  if (left > 0) next.factory.materials[materialId] = left;
  else delete next.factory.materials[materialId];
  return next;
}

function previewFusionDef(save: SaveState, a: string, b: string): FusedPetDef {
  const named = findNamedFusion(a, b);
  const [p0, p1] = [a, b].sort() as [string, string];
  if (named) {
    return {
      id: named.id,
      name: named.name,
      emoji: named.emoji,
      parents: [named.parents[0], named.parents[1]],
      tier: 'mythic',
      createdAt: 0,
      colorA: named.colorA,
      colorB: named.colorB,
      blurb: named.blurb,
    };
  }
  const metaA = lookupPetMeta(save, a);
  const metaB = lookupPetMeta(save, b);
  const id = wildcardFusionId(a, b);
  const h = hashHue(id);
  return {
    id,
    name: `${metaA.name} ${metaB.name}`,
    emoji: `${metaA.emoji}${metaB.emoji}`.slice(0, 12),
    parents: [p0, p1],
    tier: 'mythic',
    createdAt: 0,
    colorA: HYBRID_COLORS[h % HYBRID_COLORS.length],
    colorB: HYBRID_COLORS[(h + 3) % HYBRID_COLORS.length],
    blurb: 'A spirit-bond hybrid. Both parent pets stay safe at home.',
  };
}

export function previewFusion(save: SaveState, parentA: string, parentB: string): FusedPetDef | null {
  if (!parentA || !parentB || parentA === parentB) return null;
  if (!ownsPet(save, parentA) || !ownsPet(save, parentB)) return null;
  return previewFusionDef(save, parentA, parentB);
}

export function fusePets(
  save: SaveState,
  parentA: string,
  parentB: string,
  payWith: FusionPayWith
): { save: SaveState; fused: FusedPetDef } | null {
  if (!parentA || !parentB || parentA === parentB) return null;
  if (!ownsPet(save, parentA) || !ownsPet(save, parentB)) return null;
  if ((save.pets?.fused?.length ?? 0) >= MAX_FUSED_PETS) return null;
  const preview = previewFusionDef(save, parentA, parentB);
  if (save.pets.fused.some((f) => f.id === preview.id) || save.owned.includes(preview.id)) return null;
  if (payWith === 'coins') {
    if (save.coins < FUSION_COIN_COST) return null;
  } else {
    const crystal = save.factory.materials.crystal ?? 0;
    const honey = save.factory.materials.honey ?? 0;
    if (crystal < (FUSION_MAT_COST.crystal ?? 0) || honey < (FUSION_MAT_COST.honey ?? 0)) return null;
  }
  const next = cloneSave(save);
  if (payWith === 'coins') next.coins = Math.max(0, next.coins - FUSION_COIN_COST);
  else {
    const crystalLeft = (next.factory.materials.crystal ?? 0) - 1;
    const honeyLeft = (next.factory.materials.honey ?? 0) - 1;
    if (crystalLeft > 0) next.factory.materials.crystal = crystalLeft;
    else delete next.factory.materials.crystal;
    if (honeyLeft > 0) next.factory.materials.honey = honeyLeft;
    else delete next.factory.materials.honey;
  }
  const xpA = next.pets.growth[parentA]?.xp ?? 0;
  const xpB = next.pets.growth[parentB]?.xp ?? 0;
  const fused: FusedPetDef = { ...preview, createdAt: Date.now(), parents: [preview.parents[0], preview.parents[1]] };
  next.pets.fused.push(fused);
  if (!next.owned.includes(fused.id)) next.owned.push(fused.id);
  next.pets.growth[fused.id] = {
    xp: Math.round(Math.max(xpA, xpB) * 0.5),
    fedToday: 0,
    bond: 50,
    lastFedDate: '',
  };
  return { save: next, fused };
}
