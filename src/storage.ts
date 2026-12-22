import type { ChestRarity, HeroId, SaveState, SpeedMultiplier, StageResult } from './types';

const STORAGE_KEY = 'marble_island_run_save_v1';
const PLAYABLE_PREVIEW_AGES = new Set([6, 7, 8, 9]);
const VALID_SPEEDS: readonly SpeedMultiplier[] = [1, 1.5, 2, 3];

function defaultReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function normalizeSpeed(val: unknown, fallbackSlowPace?: boolean): SpeedMultiplier {
  if (typeof val === 'number' && (VALID_SPEEDS as readonly number[]).includes(val)) {
    return val as SpeedMultiplier;
  }
  return fallbackSlowPace === false ? 1.5 : 1;
}

function normalizeHero(val: unknown): HeroId {
  return val === 'marble' || val === 'rosebud' ? val : 'smarthog';
}

type ProfileKey =
  | 'stageStars'
  | 'stickers'
  | 'missedByIsland'
  | 'coins'
  | 'xp'
  | 'streakDays'
  | 'lastCheckIn'
  | 'chests'
  | 'owned'
  | 'equipped'
  | 'training'
  | 'coupons';
type HeroProfile = Pick<SaveState, ProfileKey>;
type Settings = Omit<SaveState, ProfileKey>;
interface StoredSave extends Partial<Settings> {
  profiles?: Partial<Record<HeroId, Partial<HeroProfile>>>;
  // v1 (pre-profiles) flat progress, migrated on first load
  stageStars?: Record<string, number>;
  stickers?: string[];
  missedByIsland?: Record<string, string[]>;
}

const HEROES: HeroId[] = ['smarthog', 'marble', 'rosebud'];
const CHEST_RARITIES: ChestRarity[] = ['wood', 'silver', 'gold'];

function defaultProfile(): HeroProfile {
  return {
    stageStars: {},
    stickers: [],
    missedByIsland: {},
    coins: 0,
    xp: 0,
    streakDays: 0,
    lastCheckIn: '',
    chests: [],
    owned: ['wand_star', 'skin_classic'],
    equipped: { wand: 'wand_star', skin: 'skin_classic' },
    training: { power: 0, heart: 0 },
    coupons: [],
  };
}

function normalizeProfile(raw: Partial<HeroProfile> | undefined): HeroProfile {
  const base = defaultProfile();
  if (!raw || typeof raw !== 'object') return base;
  const owned = Array.isArray(raw.owned) ? raw.owned.filter((x) => typeof x === 'string') : [];
  const eq = (raw.equipped ?? {}) as Partial<HeroProfile['equipped']>;
  const ownedSet = new Set([...base.owned, ...owned]);
  const keep = (id: unknown) => (typeof id === 'string' && ownedSet.has(id) ? id : undefined);
  const level = (v: unknown) => Math.max(0, Math.min(4, Math.floor(Number(v) || 0)));
  return {
    stageStars: raw.stageStars && typeof raw.stageStars === 'object' ? { ...raw.stageStars } : {},
    stickers: Array.isArray(raw.stickers) ? [...raw.stickers] : [],
    missedByIsland:
      raw.missedByIsland && typeof raw.missedByIsland === 'object'
        ? Object.fromEntries(
            Object.entries(raw.missedByIsland).map(([k, v]) => [k, Array.isArray(v) ? [...v] : []])
          )
        : {},
    coins: Math.max(0, Math.floor(Number(raw.coins) || 0)),
    xp: Math.max(0, Math.floor(Number(raw.xp) || 0)),
    streakDays: Math.max(0, Math.floor(Number(raw.streakDays) || 0)),
    lastCheckIn:
      typeof raw.lastCheckIn === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.lastCheckIn)
        ? raw.lastCheckIn
        : '',
    chests: Array.isArray(raw.chests)
      ? raw.chests.filter((c): c is ChestRarity => CHEST_RARITIES.includes(c as ChestRarity))
      : [],
    owned: [...ownedSet],
    equipped: {
      wand: keep(eq.wand) ?? 'wand_star',
      skin: keep(eq.skin) ?? 'skin_classic',
      hat: keep(eq.hat),
      shield: keep(eq.shield),
      pet: keep(eq.pet),
    },
    training: { power: level(raw.training?.power), heart: level(raw.training?.heart) },
    coupons: Array.isArray(raw.coupons)
      ? raw.coupons.filter((c) => c && typeof c.couponId === 'string' && typeof c.boughtAt === 'number')
      : [],
  };
}

function defaultSettings(): Settings {
  return {
    teacherUnlockAll: false,
    muted: false,
    reducedMotion: defaultReducedMotion(),
    slowPace: true,
    speedMultiplier: 1,
    heroId: 'smarthog',
    parentPin: '',
  };
}

function readStored(): StoredSave {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as StoredSave) : {};
  } catch {
    return {};
  }
}

function writeStored(stored: StoredSave): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(stored));
  } catch {
    // Ignore storage quota or private-mode errors gracefully
  }
}

function readProfiles(stored: StoredSave): Record<HeroId, HeroProfile> {
  const profiles = {} as Record<HeroId, HeroProfile>;
  // Migration: old flat progress belonged to whichever girl played; copy it to both.
  const legacy: Partial<HeroProfile> = {
    stageStars: stored.stageStars,
    stickers: stored.stickers,
    missedByIsland: stored.missedByIsland,
  };
  for (const hero of HEROES) {
    const p = stored.profiles?.[hero];
    profiles[hero] = normalizeProfile(p ?? (hero === 'rosebud' || !stored.stageStars ? undefined : legacy));
  }
  return profiles;
}

export function loadSave(): SaveState {
  const stored = readStored();
  const base = defaultSettings();
  const speedMultiplier = normalizeSpeed(stored.speedMultiplier, stored.slowPace);
  const heroId = normalizeHero(stored.heroId);
  const settings: Settings = {
    teacherUnlockAll: Boolean(stored.teacherUnlockAll),
    muted: Boolean(stored.muted),
    reducedMotion:
      typeof stored.reducedMotion === 'boolean' ? stored.reducedMotion : base.reducedMotion,
    speedMultiplier,
    slowPace: speedMultiplier === 1,
    heroId,
    parentPin: typeof stored.parentPin === 'string' ? stored.parentPin : '',
  };
  return { ...settings, ...readProfiles(stored)[heroId] };
}

/** Saves settings plus the active hero's profile; other heroes' profiles are untouched. */
export function saveState(s: SaveState): void {
  const stored = readStored();
  const profiles = readProfiles(stored);
  const heroId = normalizeHero(s.heroId);
  const speedMultiplier = normalizeSpeed(s.speedMultiplier, s.slowPace);
  profiles[heroId] = normalizeProfile(s);
  const next: StoredSave = {
    teacherUnlockAll: s.teacherUnlockAll,
    muted: s.muted,
    reducedMotion: s.reducedMotion,
    speedMultiplier,
    slowPace: speedMultiplier === 1,
    heroId,
    parentPin: s.parentPin,
    profiles,
  };
  writeStored(next);
}

/** XP of every hero, for the home-screen level board. */
export function allHeroXp(): Record<HeroId, number> {
  const profiles = readProfiles(readStored());
  return { smarthog: profiles.smarthog.xp, marble: profiles.marble.xp, rosebud: profiles.rosebud.xp };
}

/** Switch hero: persist current state, then load the other hero's profile. */
export function switchHero(current: SaveState, heroId: HeroId): SaveState {
  saveState(current);
  const stored = readStored();
  writeStored({ ...stored, heroId });
  return loadSave();
}

export function recordStageResult(res: StageResult): SaveState {
  const save = loadSave();
  const ageKey = String(res.age);

  if (!res.isReview && res.won !== false) {
    const stageKey = `${res.age}-${res.stageIndex}`;
    const prevStars = save.stageStars[stageKey] ?? 0;
    const earned = res.age === 4 ? Math.max(1, res.stars) : Math.max(1, Math.min(3, res.stars));
    save.stageStars[stageKey] = Math.max(prevStars, earned);
  }

  const missedSet = new Set<string>(save.missedByIsland[ageKey] ?? []);
  for (const id of res.clearedTopicIds) {
    missedSet.delete(id);
  }
  if (res.age !== 4) {
    for (const id of res.missedTopicIds) {
      missedSet.add(id);
    }
  }
  save.missedByIsland[ageKey] = Array.from(missedSet);

  saveState(save);
  return save;
}

export function addSticker(sticker: string): SaveState {
  const save = loadSave();
  if (sticker) {
    save.stickers = [...save.stickers, sticker];
    saveState(save);
  }
  return save;
}

/** Resets every hero's progress and rewards; keeps settings and the parent PIN. */
export function resetProgress(): SaveState {
  const stored = readStored();
  writeStored({ ...stored, profiles: {}, stageStars: undefined, stickers: undefined, missedByIsland: undefined });
  return loadSave();
}

export function isStageUnlocked(
  save: SaveState,
  age: number,
  stageIndex: number
): boolean {
  if (save.teacherUnlockAll) return true;
  if (stageIndex <= 0) {
    return PLAYABLE_PREVIEW_AGES.has(age);
  }
  return (save.stageStars[`${age}-${stageIndex - 1}`] ?? 0) >= 1;
}
