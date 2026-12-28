import { KEEP_DAYS, markOf, setMark } from '../dayMarks';
import { PET_LEVEL_THRESHOLDS } from '../rewards';
import type {
  CareKind,
  MaterialId,
  PetCare,
  PetDay,
  PetDiaryEntry,
  PetHome,
  PetProgress,
  PetSkillId,
  PetStage,
  PetTrait,
  SaveState,
} from '../types';
import {
  FOOD_BY_ID,
  SCARVES,
  HOME_STARTERS,
  PAINT_BY_ID,
  ROOM_ITEM_BY_ID,
  SKILLS,
  SPECIES,
  TRAITS,
  type FoodDef,
  type PlayGame,
  type SpeciesDef,
} from './data.ts';

// Rules a child can work out in two days:
// 1. Food, cleanliness and mood slowly go down, never below a comfortable floor. Tired pets nap by themselves.
// 2. Playing and training use energy and make a pet hungry and muddy. Sleep brings energy back.
// 3. A hungry, dirty or tired pet cannot be completely happy, and happy pets learn faster.
// 4. Any three kinds of care make it a day together. Days together make a pet grow. Nothing is ever lost.

export const CARE_KINDS: readonly CareKind[] = ['feed', 'wash', 'play', 'rest', 'train'];
export const GROW_DAYS = { young: 3, grown: 8 } as const;
export const KINDS_FOR_A_DAY = 3;
export const ENOUGH = 90;
export const TOO_TIRED = 25;
export const HAPPY = 70;
export const DAY_XP = 60;
export const DAY_BOND = 15;
export const LESSONS_A_DAY = 2;
export const SKILL_POINTS = [10, 35, 70] as const;
export const FINDS_A_DAY = 3;
export const HEART = 20;
const GIFTS = [['pet_house', 4 * HEART], ['friend_photo', 5 * HEART]] as const;
const FLOOR = { full: 30, clean: 30, mood: 40 } as const;
const PER_HOUR = { full: 2.5, clean: 1.5, mood: 1.5 } as const;
const REST_LEVEL = 60;
const NAP_PER_HOUR = 6;
const HOUR = 3_600_000;
const MAX_DIARY = 600;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const clamp = (n: number, min = 0, max = 100) => Math.max(min, Math.min(max, n));
const noCounts = (): Record<CareKind, number> => ({ feed: 0, wash: 0, play: 0, rest: 0, train: 0 });

function newCare(growth = 0): PetCare {
  return {
    at: 0,
    full: 60,
    clean: 60,
    energy: 80,
    mood: 70,
    growth,
    nick: '',
    trait: '',
    habits: noCounts(),
    skills: {},
    skill: '',
    tasted: [],
    scarf: '',
    today: { date: '', counts: noCounts(), xp: 0, bond: 0 },
  };
}

export function defaultHome(): PetHome {
  return {
    items: [...HOME_STARTERS],
    placed: [
      { id: 'round_rug', x: 50, y: 84 },
      { id: 'basket_bed', x: 17, y: 74 },
    ],
    wall: 'wall_cream',
    floor: 'floor_wood',
    findDate: '',
    finds: 0,
  };
}

/** Fused pets take after both parents. */
export function speciesOf(petId: string, pets?: Pick<PetProgress, 'fused'>): SpeciesDef {
  const own = SPECIES[petId];
  if (own) return own;
  const parents = pets?.fused.find((f) => f.id === petId)?.parents ?? [];
  const [a, b] = parents.map((id) => SPECIES[id]).filter(Boolean);
  const first = a ?? b ?? SPECIES.pet_mon_puff;
  const second = b ?? first;
  const loves = [...new Set([...first.loves, ...second.loves])];
  return {
    ...first,
    skills: [...new Set([...first.skills, ...second.skills])],
    loves,
    avoids: first.avoids && !loves.includes(first.avoids) ? first.avoids : undefined,
    likesWater: first.likesWater || second.likesWater,
    game: second.game,
    spot: second.spot,
    about: 'A Spirit Bond friend. It takes after both parents.',
  };
}

export function careOf(save: Pick<SaveState, 'pets'>, petId: string): PetCare {
  return save.pets.growth[petId]?.care ?? newCare();
}

export function stageOf(care: Pick<PetCare, 'growth'>): PetStage {
  if (care.growth >= GROW_DAYS.grown) return 'grown';
  return care.growth >= GROW_DAYS.young ? 'young' : 'baby';
}

/** The mood shown to the child: the lowest need holds it back. */
export function moodOf(care: Pick<PetCare, 'mood' | 'full' | 'clean' | 'energy'>): number {
  return Math.min(care.mood, 40 + 0.6 * Math.min(care.full, care.clean, care.energy));
}

/** What the pet is turning into; settled once it is grown up. */
export function traitOf(care: Pick<PetCare, 'habits' | 'trait'>, nature: PetTrait): PetTrait {
  if (care.trait) return care.trait;
  const score = (id: PetTrait) => care.habits[TRAITS[id].habit] + (id === nature ? 3 : 0);
  return (Object.keys(TRAITS) as PetTrait[]).reduce((best, id) => (score(id) > score(best) ? id : best), nature);
}

export const heartsOf = (bond: number) => Math.floor(bond / HEART);

/** A pet can use its own skill from the first day and master it; other skills go up to level 2. */
export function skillLevel(care: Pick<PetCare, 'skills' | 'growth'>, own: readonly PetSkillId[], id: PetSkillId): number {
  const points = care.skills[id] ?? 0;
  const learned = SKILL_POINTS.filter((need) => points >= need).length;
  return Math.min(Math.max(learned, own.includes(id) ? 1 : 0), maxSkillLevel(care, own, id));
}

export function maxSkillLevel(care: Pick<PetCare, 'growth'>, own: readonly PetSkillId[], id: PetSkillId): number {
  return Math.min({ baby: 1, young: 2, grown: 3 }[stageOf(care)], own.includes(id) ? 3 : 2);
}

/** The skill a pet uses in runs: the chosen one, or its own. */
export function activeSkill(care: Pick<PetCare, 'skills' | 'growth' | 'skill'>, own: readonly PetSkillId[]): PetSkillId {
  return care.skill && skillLevel(care, own, care.skill) > 0 ? care.skill : own[0];
}

export interface RunSkill {
  id: PetSkillId;
  amount: number;
}

/** Runs on this date in which a pet brought something home. */
function findsOn(save: Pick<SaveState, 'pets'> & Partial<Pick<SaveState, 'dayMarks'>>, today: string): number {
  const { findDate, finds } = save.pets.home;
  return findDate === today ? finds : markOf(save.dayMarks, today, 'finds');
}

/** What the pet that comes along does on the road. Picking things up stops at the daily limit. */
export function petRunSkill(save: Pick<SaveState, 'pets' | 'equipped'> & Partial<Pick<SaveState, 'dayMarks'>>, today: string): RunSkill | null {
  const petId = save.equipped.pet;
  if (!petId || !save.pets) return null;
  const care = careOf(save, petId);
  const own = speciesOf(petId, save.pets).skills;
  const id = activeSkill(care, own);
  const amount = SKILLS.find((s) => s.id === id)!.amounts[skillLevel(care, own, id) - 1];
  const used = findsOn(save, today);
  if (id === 'nose') return used < FINDS_A_DAY ? { id, amount } : null;
  if (id === 'gather') return used < amount ? { id, amount: 1 } : null;
  return { id, amount };
}

/** Works out what happened while nobody was looking. Safe for any gap and for a clock that went backwards. */
export function settle(care: PetCare, now: number, cosy = false): PetCare {
  if (!care.at || care.at > now) return { ...care, at: now };
  const hours = (now - care.at) / HOUR;
  if (hours < 1 / 60) return care;
  const fall = (key: 'full' | 'clean' | 'mood', perHour: number) =>
    care[key] <= FLOOR[key] ? care[key] : Math.max(FLOOR[key], care[key] - perHour * hours);
  const energy =
    care.energy < REST_LEVEL
      ? Math.min(REST_LEVEL, care.energy + NAP_PER_HOUR * hours)
      : Math.max(REST_LEVEL, care.energy - hours);
  return {
    ...care,
    at: now,
    full: fall('full', PER_HOUR.full),
    clean: fall('clean', PER_HOUR.clean),
    mood: fall('mood', PER_HOUR.mood * (cosy ? 0.5 : 1)),
    energy,
  };
}

const isCaredFor = (day: PetDay) => day.date !== '' && CARE_KINDS.some((k) => day.counts[k] > 0);

/** Puts the open day away and takes out the one asked for, so a date that comes back goes on where it was. */
function turnDay(care: PetCare, today: string): void {
  const days = [...(care.past ?? []), care.today].filter(isCaredFor);
  care.today = days.find((d) => d.date === today) ?? { date: today, counts: noCounts(), xp: 0, bond: 0 };
  care.past = days.filter((d) => d.date !== today).slice(-KEEP_DAYS);
}

type Draft = { save: SaveState; care: PetCare; happened: string[] };

function open(save: SaveState, petId: string, today: string, now: number): Draft {
  const pets = structuredClone(save.pets);
  const rec = (pets.growth[petId] ??= { xp: 0, fedToday: 0, bond: 30, lastFedDate: '' });
  const cosy = pets.home.placed.some((p) => p.id === speciesOf(petId, pets).spot);
  const care = settle(rec.care ?? newCare(), now, cosy);
  if (care.today.date !== today) turnDay(care, today);
  rec.care = care;
  return { save: { ...save, pets }, care, happened: [] };
}

function note(d: Draft, petId: string, date: string, what: string): void {
  const { diary } = d.save.pets;
  if (diary.some((e) => e.pet === petId && e.what === what)) return;
  diary.push({ date, pet: petId, what });
  d.happened.push(what);
}

function giveGifts(d: Draft, petId: string, date: string): void {
  const { home, growth } = d.save.pets;
  const { bond } = growth[petId];
  if (bond >= 100) note(d, petId, date, 'friend');
  for (const [id, need] of GIFTS) {
    if (bond < need || home.items.includes(id)) continue;
    home.items.push(id);
    d.happened.push(`gift:${id}`);
  }
}

/** First look at a pet: time catches up and a new friend gets its first diary line. */
export function visitPet(save: SaveState, petId: string, today: string, now: number): { save: SaveState; hoursAway: number } {
  const before = careOf(save, petId);
  const d = open(save, petId, today, now);
  if (!before.at) note(d, petId, before.growth > 0 ? '' : today, before.growth > 0 ? 'family' : 'met');
  giveGifts(d, petId, today);
  return { save: d.save, hoursAway: before.at ? Math.max(0, now - before.at) / HOUR : 0 };
}

export type CareRefusal = 'full' | 'clean' | 'rested' | 'tired' | 'coins' | 'material' | 'lessons';
export type CareOutcome = { save: SaveState; happened: string[] } | { refused: CareRefusal };

/** Shared end of every care action: capped XP and bond, habits, the day together, growing up. */
function finish(d: Draft, petId: string, kind: CareKind, gain: { xp: number; bond: number }): CareOutcome {
  const { care } = d;
  const rec = d.save.pets.growth[petId];
  const { today } = care;
  const xp = Math.min(gain.xp, Math.max(0, DAY_XP - today.xp));
  const bond = Math.min(gain.bond, Math.max(0, DAY_BOND - today.bond));
  today.xp += xp;
  today.bond += bond;
  rec.xp += xp;
  rec.bond = clamp(rec.bond + bond);

  const kinds = () => CARE_KINDS.filter((k) => today.counts[k] > 0).length;
  const before = kinds();
  today.counts[kind] += 1;
  if (today.counts[kind] <= 3) care.habits[kind] += 1;
  if (before === KINDS_FOR_A_DAY - 1 && kinds() === KINDS_FOR_A_DAY) {
    const stage = stageOf(care);
    care.growth += 1;
    d.happened.push('day');
    const next = stageOf(care);
    if (next !== stage) {
      if (next === 'grown') {
        care.trait = traitOf(care, speciesOf(petId, d.save.pets).nature);
        note(d, petId, today.date, `grown:${care.trait}`);
      } else note(d, petId, today.date, next);
    }
  }
  const hearts = heartsOf(rec.bond);
  if (hearts > heartsOf(rec.bond - bond)) d.happened.push(`hearts:${hearts}`);
  giveGifts(d, petId, today.date);
  return { save: d.save, happened: d.happened };
}

export type Taste = 'loved' | 'liked' | 'meh';

export function tasteFor(petId: string, food: FoodDef, pets?: Pick<PetProgress, 'fused'>): Taste {
  const species = speciesOf(petId, pets);
  if (food.tag === 'feast' || species.loves.includes(food.tag)) return 'loved';
  return food.tag === species.avoids ? 'meh' : 'liked';
}

export function feedPet(save: SaveState, petId: string, foodId: string, today: string, now: number): CareOutcome {
  const food = FOOD_BY_ID.get(foodId);
  if (!food) return { refused: 'material' };
  const d = open(save, petId, today, now);
  if (d.care.full >= ENOUGH) return { refused: 'full' };
  if (save.coins < food.cost) return { refused: 'coins' };
  if (food.material) {
    const have = save.factory.materials[food.material] ?? 0;
    if (have < 1) return { refused: 'material' };
    const materials = { ...save.factory.materials, [food.material]: have - 1 };
    if (have === 1) delete materials[food.material];
    d.save.factory = { ...save.factory, materials };
  }
  d.save.coins = save.coins - food.cost;
  const taste = tasteFor(petId, food, save.pets);
  d.care.full = clamp(d.care.full + food.full * (taste === 'meh' ? 0.5 : 1));
  d.care.mood = clamp(d.care.mood + { loved: 18, liked: 8, meh: 2 }[taste]);
  if (!d.care.tasted.includes(foodId)) {
    d.care.tasted.push(foodId);
    if (taste === 'loved') note(d, petId, today, `loves:${foodId}`);
  }
  return finish(d, petId, 'feed', { xp: food.xp, bond: taste === 'loved' ? 6 : 3 });
}

export function washPet(save: SaveState, petId: string, today: string, now: number): CareOutcome {
  const d = open(save, petId, today, now);
  if (d.care.clean >= ENOUGH) return { refused: 'clean' };
  d.care.clean = 100;
  d.care.mood = clamp(d.care.mood + (speciesOf(petId, save.pets).likesWater ? 14 : 5));
  return finish(d, petId, 'wash', { xp: 10, bond: 3 });
}

/** `score` is 0-3 good rounds; every game ends well. */
export function playWithPet(save: SaveState, petId: string, game: PlayGame, score: number, today: string, now: number): CareOutcome {
  const d = open(save, petId, today, now);
  if (d.care.energy < TOO_TIRED) return { refused: 'tired' };
  const favourite = speciesOf(petId, save.pets).game === game;
  d.care.energy = clamp(d.care.energy - 18);
  d.care.clean = clamp(d.care.clean - 12);
  d.care.full = clamp(d.care.full - 8);
  d.care.mood = clamp(d.care.mood + 14 + clamp(score, 0, 3) * 3 + (favourite ? 8 : 0));
  if (favourite) note(d, petId, today, `game:${game}`);
  return finish(d, petId, 'play', { xp: 10, bond: 4 });
}

export function restPet(save: SaveState, petId: string, today: string, now: number): CareOutcome {
  const d = open(save, petId, today, now);
  if (d.care.energy >= ENOUGH) return { refused: 'rested' };
  d.care.energy = 100;
  d.care.full = clamp(d.care.full - 5);
  d.care.mood = clamp(d.care.mood + 6);
  return finish(d, petId, 'rest', { xp: 8, bond: 3 });
}

/** Why a lesson cannot start now, or null. */
export function lessonBlock(save: SaveState, petId: string, today: string, now: number): CareRefusal | null {
  const { care } = open(save, petId, today, now);
  if (care.today.counts.train >= LESSONS_A_DAY) return 'lessons';
  return care.energy < TOO_TIRED ? 'tired' : null;
}

/** One lesson of three questions. Trying counts, right answers count more. */
export function trainPet(save: SaveState, petId: string, skill: PetSkillId, correct: number, today: string, now: number): CareOutcome {
  const refused = lessonBlock(save, petId, today, now);
  if (refused) return { refused };
  const d = open(save, petId, today, now);
  const { care } = d;
  const own = speciesOf(petId, save.pets).skills;
  const before = skillLevel(care, own, skill);
  care.skills[skill] = Math.min(SKILL_POINTS[2], (care.skills[skill] ?? 0) + lessonPoints(care, correct));
  care.energy = clamp(care.energy - 15);
  care.full = clamp(care.full - 5);
  const after = skillLevel(care, own, skill);
  if (after > before) note(d, petId, today, `skill:${skill}:${after}`);
  return finish(d, petId, 'train', { xp: 12, bond: 3 });
}

export function lessonPoints(care: PetCare, correct: number): number {
  return 3 + clamp(correct, 0, 3) * 2 + (moodOf(care) >= HAPPY ? 1 : 0);
}

function edit(save: SaveState, petId: string, change: (care: PetCare) => void): SaveState {
  const pets = structuredClone(save.pets);
  const rec = (pets.growth[petId] ??= { xp: 0, fedToday: 0, bond: 30, lastFedDate: '' });
  change((rec.care ??= newCare()));
  return { ...save, pets };
}

export const cleanNick = (name: string) => name.replace(/\s+/g, ' ').trim().slice(0, 16);

export function renamePet(save: SaveState, petId: string, name: string): SaveState {
  return edit(save, petId, (care) => (care.nick = cleanNick(name)));
}

export function chooseSkill(save: SaveState, petId: string, skill: PetSkillId): SaveState {
  return edit(save, petId, (care) => {
    if (skillLevel(care, speciesOf(petId, save.pets).skills, skill) > 0) care.skill = skill;
  });
}

export function wearScarf(save: SaveState, petId: string, scarf: string): SaveState {
  if (heartsOf(save.pets.growth[petId]?.bond ?? 0) < 2) return save;
  return edit(save, petId, (care) => (care.scarf = scarf));
}

/** After a won run: the pet had fun and got a little muddy, but never uncomfortable. */
export function afterRun(save: SaveState, petId: string, today: string, now: number): SaveState {
  const d = open(save, petId, today, now);
  const { care } = d;
  const use = (value: number, amount: number) => (value <= 40 ? value : Math.max(40, value - amount));
  care.full = use(care.full, 6);
  care.clean = use(care.clean, 6);
  care.energy = use(care.energy, 8);
  care.mood = clamp(care.mood + 6);
  return d.save;
}

const ROAD_MATERIALS = ['wood', 'shell', 'silk'] as const;

/** Things the pet picked up on the road are hers, also after a lost Boss. Works out again what was possible. */
export function bringHome(save: SaveState, found: number, today: string): { save: SaveState; coins: number; material?: MaterialId } {
  const skill = petRunSkill(save, today);
  if (found <= 0 || (skill?.id !== 'nose' && skill?.id !== 'gather')) return { save, coins: 0 };
  const used = findsOn(save, today);
  const pets = { ...save.pets, home: { ...save.pets.home, findDate: today, finds: used + 1 } };
  const dayMarks = setMark(save.dayMarks, today, 'finds', used + 1);
  if (skill.id === 'nose') {
    const coins = Math.min(found, skill.amount);
    return { save: { ...save, pets, dayMarks, coins: save.coins + coins }, coins };
  }
  const material = ROAD_MATERIALS[used % ROAD_MATERIALS.length];
  const materials = { ...save.factory.materials, [material]: (save.factory.materials[material] ?? 0) + 1 };
  return { save: { ...save, pets, dayMarks, factory: { ...save.factory, materials } }, coins: 0, material };
}

// ---- Room ----

export function buyForRoom(save: SaveState, id: string): SaveState | null {
  const def = ROOM_ITEM_BY_ID.get(id) ?? PAINT_BY_ID.get(id);
  if (!def || save.pets.home.items.includes(id) || save.coins < def.price) return null;
  if ('gift' in def && def.gift) return null;
  const home = { ...save.pets.home, items: [...save.pets.home.items, id] };
  return { ...save, coins: save.coins - def.price, pets: { ...save.pets, home } };
}

/** Wall pieces stay on the wall, floor pieces on the floor. */
export function placeInRoom(save: SaveState, id: string, x?: number, y?: number): SaveState {
  const def = ROOM_ITEM_BY_ID.get(id);
  const { home } = save.pets;
  if (!def || !home.items.includes(id)) return save;
  const spot = fitRoom(id, x ?? 50, y ?? (def.kind === 'wall' ? 26 : 72));
  return { ...save, pets: { ...save.pets, home: { ...home, placed: [...home.placed.filter((p) => p.id !== id), spot] } } };
}

export function fitRoom(id: string, x: number, y: number): PetHome['placed'][number] {
  const def = ROOM_ITEM_BY_ID.get(id)!;
  const half = def.w / 2;
  const [top, bottom] = def.kind === 'wall' ? [14, 42] : [58, 90];
  return { id, x: Math.round(clamp(x, half, 100 - half)), y: Math.round(clamp(y, top, bottom)) };
}

export function putAway(save: SaveState, id: string): SaveState {
  const { home } = save.pets;
  return { ...save, pets: { ...save.pets, home: { ...home, placed: home.placed.filter((p) => p.id !== id) } } };
}

export function paintRoom(save: SaveState, id: string): SaveState {
  const paint = PAINT_BY_ID.get(id);
  const { home } = save.pets;
  if (!paint || !home.items.includes(id)) return save;
  return { ...save, pets: { ...save.pets, home: { ...home, [paint.part]: id } } };
}

// ---- Save file ----

type Loose = Record<string, unknown>;
const isObj = (v: unknown): v is Loose => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const num = (v: unknown, fallback: number, min = 0, max = 100) =>
  typeof v === 'number' && Number.isFinite(v) ? clamp(v, min, max) : fallback;
const whole = (v: unknown, max: number) => Math.floor(num(v, 0, 0, max));
const day = (v: unknown) => (typeof v === 'string' && DATE_RE.test(v) ? v : '');

function readCounts(raw: unknown, max: number): Record<CareKind, number> {
  const src = isObj(raw) ? raw : {};
  return Object.fromEntries(CARE_KINDS.map((k) => [k, whole(src[k], max)])) as Record<CareKind, number>;
}

function readPetDay(raw: unknown): PetDay {
  const src = isObj(raw) ? raw : {};
  return {
    date: day(src.date),
    counts: readCounts(src.counts, 999),
    xp: whole(src.xp, DAY_XP),
    bond: whole(src.bond, DAY_BOND),
  };
}

function readCare(raw: unknown, base: PetCare): PetCare {
  if (!isObj(raw)) return base;
  const past = (Array.isArray(raw.past) ? raw.past : []).map(readPetDay).filter(isCaredFor).slice(-KEEP_DAYS);
  const skills = isObj(raw.skills) ? raw.skills : {};
  return {
    at: whole(raw.at, Number.MAX_SAFE_INTEGER),
    full: num(raw.full, base.full),
    clean: num(raw.clean, base.clean),
    energy: num(raw.energy, base.energy),
    mood: num(raw.mood, base.mood),
    growth: whole(raw.growth, 9999),
    nick: typeof raw.nick === 'string' ? cleanNick(raw.nick) : '',
    trait: typeof raw.trait === 'string' && Object.hasOwn(TRAITS, raw.trait) ? (raw.trait as PetTrait) : '',
    habits: readCounts(raw.habits, 9999),
    skills: Object.fromEntries(
      SKILLS.map((s) => [s.id, whole(skills[s.id], SKILL_POINTS[2])] as const).filter(([, points]) => points > 0)
    ),
    skill: SKILLS.find((s) => s.id === raw.skill)?.id ?? '',
    tasted: Array.isArray(raw.tasted) ? [...new Set(raw.tasted.filter((id) => FOOD_BY_ID.has(id)))] : [],
    scarf: SCARVES.find((c) => c === raw.scarf) ?? '',
    today: readPetDay(raw.today),
    ...(past.length > 0 ? { past } : {}),
  };
}

function readHome(raw: unknown): PetHome {
  const base = defaultHome();
  if (!isObj(raw)) return base;
  const known = (id: unknown): id is string => typeof id === 'string' && (ROOM_ITEM_BY_ID.has(id) || PAINT_BY_ID.has(id));
  const items = [...new Set([...HOME_STARTERS, ...(Array.isArray(raw.items) ? raw.items.filter(known) : [])])];
  const placed = new Map<string, PetHome['placed'][number]>();
  for (const p of Array.isArray(raw.placed) ? raw.placed : []) {
    if (isObj(p) && typeof p.id === 'string' && ROOM_ITEM_BY_ID.has(p.id) && items.includes(p.id)) {
      placed.set(p.id, fitRoom(p.id, num(p.x, 50), num(p.y, 50)));
    }
  }
  const paint = (id: unknown, part: 'wall' | 'floor') =>
    typeof id === 'string' && items.includes(id) && PAINT_BY_ID.get(id)?.part === part ? id : base[part];
  return {
    items,
    placed: [...placed.values()],
    wall: paint(raw.wall, 'wall'),
    floor: paint(raw.floor, 'floor'),
    findDate: day(raw.findDate),
    finds: whole(raw.finds, FINDS_A_DAY),
  };
}

/**
 * Adds the raising system to pets read from a save. Pets from before it existed keep name, level, bond and
 * look: they start as Young, or Grown-up from Lv.4. Pets she gets later start as babies.
 */
export function withCare(pets: PetProgress, raw: unknown, owned: Iterable<string>): PetProgress {
  const src = isObj(raw) ? raw : {};
  const isOld = !isObj(src.home);
  const rawGrowth = isObj(src.growth) ? src.growth : {};
  const ids = new Set([...[...owned].filter((id) => id.startsWith('pet_')), ...pets.fused.map((f) => f.id)]);
  const growth = { ...pets.growth };
  for (const id of ids) {
    const rec = growth[id] ?? { xp: 0, fedToday: 0, bond: 30, lastFedDate: '' };
    const saved = rawGrowth[id];
    const start = !isOld ? 0 : rec.xp >= PET_LEVEL_THRESHOLDS[3] ? GROW_DAYS.grown : GROW_DAYS.young;
    const care = readCare(isObj(saved) ? saved.care : undefined, newCare(start));
    if (stageOf(care) === 'grown' && !care.trait) care.trait = traitOf(care, speciesOf(id, pets).nature);
    growth[id] = { ...rec, care };
  }
  const diary: PetDiaryEntry[] = (Array.isArray(src.diary) ? src.diary : [])
    .filter((e): e is PetDiaryEntry => isObj(e) && typeof e.pet === 'string' && typeof e.what === 'string')
    .slice(-MAX_DIARY)
    .map((e) => ({ date: day(e.date), pet: e.pet.slice(0, 80), what: e.what.slice(0, 40) }));
  return { ...pets, growth, home: readHome(src.home), diary };
}
