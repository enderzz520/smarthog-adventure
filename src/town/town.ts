import type { SaveState, TownProgress } from '../types';
import { DECOR_BY_ID, MAX_RESIDENTS_OUT, PETS_OUT, PLACE_BY_ID, PLACES, TREATS, type PlaceLevel, type TreatDef } from './data.ts';

// Town rules. Coins only ever leave through buildPlace(); nothing here pays, lends or discounts,
// because coins can be changed into real money.

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export function defaultTown(): TownProgress {
  return { built: {}, placed: [], made: [] };
}

export const levelOf = (town: TownProgress, id: string): number => (PLACE_BY_ID.has(id) ? town.built[id] ?? 0 : 0);

export function nextLevel(town: TownProgress, id: string): PlaceLevel | undefined {
  return PLACE_BY_ID.get(id)?.levels[levelOf(town, id)];
}

/**
 * Builds or grows a place by one level. `toLevel` is the level the button was drawn for, so a second tap on the
 * same button is refused instead of paid again.
 */
export function buildPlace(save: SaveState, id: string, toLevel: number): SaveState | null {
  const next = nextLevel(save.town, id);
  if (!next || toLevel !== levelOf(save.town, id) + 1 || save.coins < next.price) return null;
  return { ...save, coins: save.coins - next.price, town: { ...save.town, built: { ...save.town.built, [id]: toLevel } } };
}

/** Everything the finished levels brought, in the order of the data file. */
function broughtBy(town: TownProgress): PlaceLevel[] {
  return PLACES.flatMap((p) => p.levels.slice(0, levelOf(town, p.id)));
}

export const decorOf = (town: TownProgress): string[] => broughtBy(town).flatMap((l) => l.decor ?? []);
export const residentsOf = (town: TownProgress): string[] => broughtBy(town).flatMap((l) => l.resident ?? []);

/** Pieces stay on the land and the beach. */
export function fitTown(id: string, x: number, y: number): TownProgress['placed'][number] {
  const half = DECOR_BY_ID.get(id)!.w / 2;
  return { id, x: Math.round(clamp(x, half + 4, 96 - half) * 10) / 10, y: Math.round(clamp(y, 26, 97) * 10) / 10 };
}

export function placeDecor(save: SaveState, id: string, x: number, y: number): SaveState {
  if (!decorOf(save.town).includes(id)) return save;
  const placed = [...save.town.placed.filter((p) => p.id !== id), fitTown(id, x, y)];
  return { ...save, town: { ...save.town, placed } };
}

export function putDecorAway(save: SaveState, id: string): SaveState {
  return { ...save, town: { ...save.town, placed: save.town.placed.filter((p) => p.id !== id) } };
}

// ---- Who is out today ----

/** The same all day, another choice tomorrow. */
function daySeed(text: string): number {
  let h = 2166136261;
  for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}

function pickForDay(ids: string[], count: number, seed: string): string[] {
  return [...ids].sort((a, b) => daySeed(seed + a) - daySeed(seed + b)).slice(0, count);
}

export function residentsOut(save: SaveState, today: string): string[] {
  return pickForDay(residentsOf(save.town), MAX_RESIDENTS_OUT, today);
}

/** The pet that comes along on runs is always there; the others take turns. */
export function petsOut(save: SaveState, petIds: string[], today: string): string[] {
  const max = PETS_OUT + broughtBy(save.town).filter((l) => l.pet).length;
  const buddy = petIds.filter((id) => id === save.equipped.pet);
  return [...buddy, ...pickForDay(petIds.filter((id) => !buddy.includes(id)), max, today)].slice(0, max);
}

/** Worked out from the day, never stored: finishing the adventure brings it, tomorrow it is gone by itself. */
export function treatOf(save: Pick<SaveState, 'heroId'>, adventureDone: boolean, today: string): TreatDef | null {
  return adventureDone ? TREATS[daySeed(`${today}${save.heroId}`) % TREATS.length] : null;
}

// ---- Save file ----

type Loose = Record<string, unknown>;
const isObj = (v: unknown): v is Loose => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

export function readTown(raw: unknown): TownProgress {
  const town = defaultTown();
  if (!isObj(raw)) return town;
  const built = isObj(raw.built) ? raw.built : {};
  for (const place of PLACES) {
    const level = Math.floor(Number(built[place.id]) || 0);
    if (level > 0) town.built[place.id] = Math.min(level, place.levels.length);
  }
  const unlocked = decorOf(town);
  for (const p of list(raw.placed)) {
    if (!isObj(p) || typeof p.id !== 'string' || !unlocked.includes(p.id) || town.placed.some((q) => q.id === p.id)) continue;
    town.placed.push(fitTown(p.id, Number(p.x) || 50, Number(p.y) || 60));
  }
  town.made = [...new Set(list(raw.made).filter((id): id is string => typeof id === 'string' && id.length > 0 && id.length <= 40))].slice(0, 100);
  return town;
}
