import type {
  ChestRarity,
  CoopProgress,
  CustomCouponDef,
  Equipped,
  HeroId,
  MiniGameId,
  MiniGameProgress,
  OutfitPreset,
  SaveState,
  SessionLog,
  SisterCheer,
  SpeedMultiplier,
  StageResult,
} from './types';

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
  | 'coupons'
  | 'presets'
  | 'wishlistId'
  | 'miniGames';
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
const MINI_GAME_IDS: MiniGameId[] = ['tangram', 'coder', 'balance', 'rhythm'];
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function defaultMiniGames(): MiniGameProgress {
  return { starsByGame: {}, levelsDone: {}, lastDailyCoins: {} };
}

function defaultCoop(): CoopProgress {
  return {
    sisterStars: 0,
    twinDashClears: 0,
    picnicClears: 0,
    teamChestCount: 0,
    lastDailyCoopDate: '',
    lastTeamChestDate: '',
    cheers: [],
  };
}

function defaultTodaySummary(): SessionLog {
  return {
    date: '',
    stagesCleared: 0,
    miniGamesPlayed: 0,
    coopPlayed: 0,
    factsLearned: [],
  };
}

function normalizeEquipped(raw: Partial<Equipped> | undefined, ownedSet: Set<string>): Equipped {
  const keep = (id: unknown) => (typeof id === 'string' && ownedSet.has(id) ? id : undefined);
  const eq = raw ?? {};
  return {
    wand: keep(eq.wand) ?? 'wand_star',
    skin: keep(eq.skin) ?? 'skin_classic',
    hat: keep(eq.hat),
    shield: keep(eq.shield),
    pet: keep(eq.pet),
    hair: keep(eq.hair),
    glasses: keep(eq.glasses),
    makeup: keep(eq.makeup),
    cape: keep(eq.cape),
  };
}

function normalizeMiniGames(raw: unknown): MiniGameProgress {
  const base = defaultMiniGames();
  if (!raw || typeof raw !== 'object') return base;
  const src = raw as Partial<MiniGameProgress>;
  for (const id of MINI_GAME_IDS) {
    const stars = Number(src.starsByGame?.[id]);
    if (Number.isFinite(stars) && stars > 0) base.starsByGame[id] = Math.floor(stars);
    const done = src.levelsDone?.[id];
    if (Array.isArray(done)) {
      base.levelsDone[id] = Array.from(
        new Set(done.filter((n): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 0).map(Math.floor))
      );
    }
    const day = src.lastDailyCoins?.[id];
    if (typeof day === 'string' && DATE_RE.test(day)) base.lastDailyCoins[id] = day;
  }
  return base;
}

function normalizeCustomCoupons(raw: unknown): CustomCouponDef[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (c): c is CustomCouponDef =>
        Boolean(c) &&
        typeof c.id === 'string' &&
        typeof c.emoji === 'string' &&
        typeof c.title === 'string' &&
        typeof c.detail === 'string' &&
        Number.isFinite(Number(c.price))
    )
    .map((c) => ({
      id: c.id,
      emoji: c.emoji,
      title: c.title,
      detail: c.detail,
      price: Math.max(1, Math.floor(Number(c.price))),
    }));
}

function normalizeCoop(raw: unknown): CoopProgress {
  const base = defaultCoop();
  if (!raw || typeof raw !== 'object') return base;
  const src = raw as Partial<CoopProgress>;
  const count = (v: unknown) => Math.max(0, Math.floor(Number(v) || 0));
  const cheers: SisterCheer[] = Array.isArray(src.cheers)
    ? src.cheers
        .filter(
          (ch): ch is SisterCheer =>
            Boolean(ch) &&
            HEROES.includes(ch.from) &&
            HEROES.includes(ch.to) &&
            typeof ch.sticker === 'string' &&
            typeof ch.message === 'string' &&
            typeof ch.date === 'string'
        )
        .slice(-30)
        .map((ch) => ({
          from: ch.from,
          to: ch.to,
          sticker: ch.sticker,
          message: ch.message,
          date: ch.date,
          ...(typeof ch.seen === 'boolean' ? { seen: ch.seen } : {}),
        }))
    : [];
  return {
    sisterStars: count(src.sisterStars),
    twinDashClears: count(src.twinDashClears),
    picnicClears: count(src.picnicClears),
    teamChestCount: count(src.teamChestCount),
    lastDailyCoopDate:
      typeof src.lastDailyCoopDate === 'string' && DATE_RE.test(src.lastDailyCoopDate)
        ? src.lastDailyCoopDate
        : '',
    lastTeamChestDate:
      typeof src.lastTeamChestDate === 'string' && DATE_RE.test(src.lastTeamChestDate)
        ? src.lastTeamChestDate
        : '',
    cheers,
  };
}

function normalizeTodaySummary(raw: unknown): SessionLog {
  const base = defaultTodaySummary();
  if (!raw || typeof raw !== 'object') return base;
  const src = raw as Partial<SessionLog>;
  const count = (v: unknown) => Math.max(0, Math.floor(Number(v) || 0));
  return {
    date: typeof src.date === 'string' && DATE_RE.test(src.date) ? src.date : '',
    stagesCleared: count(src.stagesCleared),
    miniGamesPlayed: count(src.miniGamesPlayed),
    coopPlayed: count(src.coopPlayed),
    factsLearned: Array.isArray(src.factsLearned)
      ? src.factsLearned.filter((f): f is string => typeof f === 'string').slice(-50)
      : [],
  };
}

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
    presets: [],
    wishlistId: undefined,
    miniGames: defaultMiniGames(),
  };
}

function normalizeProfile(raw: Partial<HeroProfile> | undefined): HeroProfile {
  const base = defaultProfile();
  if (!raw || typeof raw !== 'object') return base;
  const owned = Array.isArray(raw.owned) ? raw.owned.filter((x) => typeof x === 'string') : [];
  const ownedSet = new Set([...base.owned, ...owned]);
  const level = (v: unknown) => Math.max(0, Math.min(4, Math.floor(Number(v) || 0)));
  const presets: OutfitPreset[] = Array.isArray(raw.presets)
    ? raw.presets
        .filter((p): p is OutfitPreset => Boolean(p) && typeof p.name === 'string' && Boolean(p.equipped) && typeof p.equipped === 'object')
        .slice(0, 3)
        .map((p) => ({ name: p.name.trim().slice(0, 24) || 'Look', equipped: normalizeEquipped(p.equipped, ownedSet) }))
    : [];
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
      typeof raw.lastCheckIn === 'string' && DATE_RE.test(raw.lastCheckIn)
        ? raw.lastCheckIn
        : '',
    chests: Array.isArray(raw.chests)
      ? raw.chests.filter((c): c is ChestRarity => CHEST_RARITIES.includes(c as ChestRarity))
      : [],
    owned: [...ownedSet],
    equipped: normalizeEquipped(raw.equipped, ownedSet),
    training: { power: level(raw.training?.power), heart: level(raw.training?.heart) },
    coupons: Array.isArray(raw.coupons)
      ? raw.coupons.filter((c) => c && typeof c.couponId === 'string' && typeof c.boughtAt === 'number')
      : [],
    presets,
    wishlistId: typeof raw.wishlistId === 'string' && raw.wishlistId ? raw.wishlistId : undefined,
    miniGames: normalizeMiniGames(raw.miniGames),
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
    customCoupons: [],
    disabledCouponIds: [],
    sessionGoalMin: 25,
    coop: defaultCoop(),
    todaySummary: defaultTodaySummary(),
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

function normalizeSettings(stored: StoredSave): Settings {
  const base = defaultSettings();
  const speedMultiplier = normalizeSpeed(stored.speedMultiplier, stored.slowPace);
  const heroId = normalizeHero(stored.heroId);
  const goal = Math.floor(Number(stored.sessionGoalMin));
  return {
    teacherUnlockAll: Boolean(stored.teacherUnlockAll),
    muted: Boolean(stored.muted),
    reducedMotion:
      typeof stored.reducedMotion === 'boolean' ? stored.reducedMotion : base.reducedMotion,
    speedMultiplier,
    slowPace: speedMultiplier === 1,
    heroId,
    parentPin: typeof stored.parentPin === 'string' ? stored.parentPin : '',
    customCoupons: normalizeCustomCoupons(stored.customCoupons),
    disabledCouponIds: Array.isArray(stored.disabledCouponIds)
      ? stored.disabledCouponIds.filter((id): id is string => typeof id === 'string')
      : [],
    sessionGoalMin: Number.isFinite(goal) && goal >= 10 && goal <= 60 ? goal : 25,
    coop: normalizeCoop(stored.coop),
    todaySummary: normalizeTodaySummary(stored.todaySummary),
  };
}

export function loadSave(): SaveState {
  const stored = readStored();
  const settings = normalizeSettings(stored);
  return { ...settings, ...readProfiles(stored)[settings.heroId] };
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
    customCoupons: normalizeCustomCoupons(s.customCoupons),
    disabledCouponIds: Array.isArray(s.disabledCouponIds)
      ? s.disabledCouponIds.filter((id): id is string => typeof id === 'string')
      : [],
    sessionGoalMin:
      Number.isFinite(s.sessionGoalMin) && s.sessionGoalMin >= 10 && s.sessionGoalMin <= 60
        ? Math.floor(s.sessionGoalMin)
        : 25,
    coop: normalizeCoop(s.coop),
    todaySummary: normalizeTodaySummary(s.todaySummary),
    profiles,
  };
  writeStored(next);
}

/** Loads a specific hero's snapshot without switching the active hero. */
export function loadHeroProfile(
  heroId: HeroId
): Pick<SaveState, 'heroId' | 'equipped' | 'xp' | 'coins' | 'owned' | 'streakDays' | 'lastCheckIn' | 'chests'> {
  const safeHero = normalizeHero(heroId);
  const p = readProfiles(readStored())[safeHero];
  return {
    heroId: safeHero,
    equipped: p.equipped,
    xp: p.xp,
    coins: p.coins,
    owned: p.owned,
    streakDays: p.streakDays,
    lastCheckIn: p.lastCheckIn,
    chests: p.chests,
  };
}

/** Updates a specific hero's profile without changing the active heroId. */
export function updateHeroProfile(
  heroId: HeroId,
  updater: (profile: SaveState) => SaveState
): void {
  const stored = readStored();
  const safeHero = normalizeHero(heroId);
  const settings = normalizeSettings(stored);
  const profiles = readProfiles(stored);
  const current: SaveState = { ...settings, heroId: safeHero, ...profiles[safeHero] };
  profiles[safeHero] = normalizeProfile(updater(current));
  writeStored({ ...stored, profiles });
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

/** Resets every hero's progress and rewards; keeps settings, custom coupons, session goal and the parent PIN. */
export function resetProgress(): SaveState {
  const stored = readStored();
  writeStored({
    ...stored,
    profiles: {},
    coop: defaultCoop(),
    todaySummary: defaultTodaySummary(),
    stageStars: undefined,
    stickers: undefined,
    missedByIsland: undefined,
  });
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
