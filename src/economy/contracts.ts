import { markOf, setMark } from '../dayMarks';
import { hash32 } from '../random';
import type {
  ActiveContract,
  ContractProgress,
  FactoryProgress,
  JobKind,
  JobOffer,
  MaterialId,
  SaveState,
} from '../types';

export const MATERIAL_IDS: readonly MaterialId[] = ['wood', 'shell', 'crystal', 'silk', 'honey', 'spark'];

export const TIER1_RECIPE_IDS = [
  'shell_charm',
  'honey_candle',
  'driftwood_boat',
  'silk_ribbon',
  'crystal_prism',
  'spark_lantern',
] as const;

export type Tier1RecipeId = (typeof TIER1_RECIPE_IDS)[number];

export const MATERIAL_LABELS: Record<MaterialId, string> = {
  wood: 'Wood',
  shell: 'Shell',
  crystal: 'Crystal',
  silk: 'Silk',
  honey: 'Honey',
  spark: 'Spark',
  starlight: 'Starlight',
  platinum: 'Platinum',
};

export const RECIPE_LABELS: Record<Tier1RecipeId, string> = {
  shell_charm: 'Shell Charm',
  honey_candle: 'Honey Candle',
  driftwood_boat: 'Driftwood Boat',
  silk_ribbon: 'Silk Ribbon',
  crystal_prism: 'Crystal Prism',
  spark_lantern: 'Spark Lantern',
};

export const MATERIAL_EMOJI: Record<MaterialId, string> = {
  wood: '🪵',
  shell: '🐚',
  crystal: '💎',
  silk: '🧵',
  honey: '🍯',
  spark: '✨',
  starlight: '🌟',
  platinum: '💠',
};

const RECIPE_EMOJI: Record<Tier1RecipeId, string> = {
  shell_charm: '🐚',
  honey_candle: '🕯️',
  driftwood_boat: '🛶',
  silk_ribbon: '🎀',
  crystal_prism: '🔮',
  spark_lantern: '🏮',
};

/** Above JOB_BOARD_CAP, so every job finished today is still on record. storage.ts keeps the same number. */
const HISTORY_CAP = 30;
const MAX_ACTIVE = 3;
const CREDIT_CEILING = 100;
const CREDIT_COMPLETE = 6;
const JOB_BOARD_CAP = 16;

const DEFAULT_CONTRACTS: ContractProgress = {
  active: [],
  history: [],
  creditScore: 80,
  completedCount: 0,
  breachedCount: 0,
};

const DEFAULT_FACTORY: FactoryProgress = {
  materials: {},
  craftedBag: {},
  totalCrafted: 0,
  totalSold: 0,
  totalSalesCoins: 0,
  lastDailyGatherDate: '',
  dailyDropDate: '',
  dailyDropCount: 0,
  platinumClaimedAges: [],
  perfectMilestonesClaimed: 0,
};

export function localDateKey(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function pick<T>(items: readonly T[], seed: number): T {
  return items[seed % items.length] as T;
}

function inRange(min: number, max: number, seed: number): number {
  return min + (seed % (max - min + 1));
}

function clampInt(n: number, min: number, max: number): number {
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, Math.floor(n)));
}

function contractsOf(save: SaveState): ContractProgress {
  const c = save.contracts;
  if (!c) return { ...DEFAULT_CONTRACTS, active: [], history: [] };
  return {
    active: Array.isArray(c.active) ? c.active : [],
    history: Array.isArray(c.history) ? c.history : [],
    creditScore: Number.isFinite(c.creditScore) ? c.creditScore : 80,
    completedCount: Number.isFinite(c.completedCount) ? c.completedCount : 0,
    breachedCount: Number.isFinite(c.breachedCount) ? c.breachedCount : 0,
  };
}

function factoryOf(save: SaveState): FactoryProgress {
  const f = save.factory;
  if (!f) return { ...DEFAULT_FACTORY, materials: {}, craftedBag: {} };
  return {
    ...DEFAULT_FACTORY,
    ...f,
    materials: { ...(f.materials ?? {}) },
    craftedBag: { ...(f.craftedBag ?? {}) },
  };
}

function cloneContract(c: ActiveContract): ActiveContract {
  return { ...c };
}

function withContracts(save: SaveState, contracts: ContractProgress, extra?: Partial<SaveState>): SaveState {
  return {
    ...save,
    ...extra,
    contracts: {
      ...contracts,
      active: contracts.active.map(cloneContract),
      history: contracts.history.map(cloneContract),
    },
  };
}

function pushHistory(history: ActiveContract[], item: ActiveContract): ActiveContract[] {
  return [...history, cloneContract(item)].slice(-HISTORY_CAP);
}

function isMaterialId(id: string | undefined): id is MaterialId {
  return Boolean(id && (MATERIAL_IDS as readonly string[]).includes(id));
}

function recipeLabel(id: string | undefined): string {
  if (id && id in RECIPE_LABELS) return RECIPE_LABELS[id as Tier1RecipeId];
  return id ?? 'craft';
}

function materialLabel(id: string | undefined): string {
  if (isMaterialId(id)) return MATERIAL_LABELS[id];
  return id ?? 'material';
}

function buildIslandJobs(today: string): JobOffer[] {
  const craftSeed = hash32(`${today}:craft`);
  const matSeed = hash32(`${today}:deliver`);
  const recipeId = pick(TIER1_RECIPE_IDS, craftSeed);
  const materialId = pick(MATERIAL_IDS, matSeed);
  const deliverCount = 2 + (hash32(`${today}:deliver-count`) % 2);

  const craft: JobOffer = {
    id: `island-${today}-craft`,
    title: `Craft a ${RECIPE_LABELS[recipeId]}`,
    emoji: RECIPE_EMOJI[recipeId],
    standard: `Make 1 ${RECIPE_LABELS[recipeId]} at the workshop bench.`,
    kind: 'craft',
    targetId: recipeId,
    targetCount: 1,
    durationHours: 24,
    rewardCoins: inRange(75, 120, hash32(`${today}:craft-reward`)),
    depositCoins: inRange(25, 40, hash32(`${today}:craft-deposit`)),
    source: 'island',
    scheduledDate: today,
    active: true,
  };

  const deliver: JobOffer = {
    id: `island-${today}-deliver`,
    title: `Deliver ${deliverCount} ${MATERIAL_LABELS[materialId]}`,
    emoji: MATERIAL_EMOJI[materialId],
    standard: `Bring ${deliverCount} ${MATERIAL_LABELS[materialId]} from your factory bag.`,
    kind: 'deliver_mat',
    targetId: materialId,
    targetCount: deliverCount,
    durationHours: 24,
    rewardCoins: inRange(55, 85, hash32(`${today}:deliver-reward`)),
    depositCoins: inRange(20, 30, hash32(`${today}:deliver-deposit`)),
    source: 'island',
    scheduledDate: today,
    active: true,
  };

  const stages: JobOffer = {
    id: `island-${today}-stages`,
    title: 'Clear 2 island stages',
    emoji: '🏝️',
    standard: 'Finish 2 learning stages on any island.',
    kind: 'clear_stages',
    targetCount: 2,
    durationHours: 24,
    rewardCoins: 90,
    depositCoins: 30,
    source: 'island',
    scheduledDate: today,
    active: true,
  };

  const workshop: JobOffer = {
    id: `island-${today}-workshop`,
    title: 'Finish 2 workshop levels',
    emoji: '🛠️',
    standard: 'Complete 2 Island Workshop levels.',
    kind: 'workshop_levels',
    targetCount: 2,
    durationHours: 24,
    rewardCoins: 70,
    depositCoins: 25,
    source: 'island',
    scheduledDate: today,
    active: true,
  };

  return [craft, deliver, stages, workshop];
}

export function ensureScheduledJobs(save: SaveState, today: string = localDateKey()): SaveState {
  const board = Array.isArray(save.jobBoard) ? save.jobBoard : [];
  const parentJobs = board.filter((j) => j.source === 'parent');
  const todayIsland = board.filter(
    (j) => j.source === 'island' && j.active && j.scheduledDate === today
  );
  const staleIsland = board.some((j) => j.source === 'island' && j.scheduledDate !== today);
  if (todayIsland.length > 0 && !staleIsland) return save;

  const islandJobs = todayIsland.length > 0 ? todayIsland.map((j) => ({ ...j })) : buildIslandJobs(today);
  const room = Math.max(0, JOB_BOARD_CAP - islandJobs.length);
  const keptParents = (parentJobs.length > room ? parentJobs.slice(-room) : parentJobs).map((j) => ({ ...j }));
  return {
    ...save,
    jobBoard: [...keptParents, ...islandJobs],
  };
}

export function addParentJob(
  save: SaveState,
  job: Omit<JobOffer, 'id' | 'source' | 'scheduledDate' | 'active'>,
  today: string = localDateKey()
): SaveState {
  const title = job.title.trim().slice(0, 80) || 'Family job';
  const nextJob: JobOffer = {
    id: `parent-${today}-${hash32(`${title}:${job.kind}:${job.targetCount}:${Date.now()}`).toString(16)}`,
    title,
    emoji: (job.emoji || '📋').slice(0, 8),
    standard: (job.standard || title).trim().slice(0, 140),
    kind: job.kind,
    ...(job.targetId ? { targetId: job.targetId } : {}),
    targetCount: clampInt(job.targetCount, 1, 999),
    durationHours: clampInt(job.durationHours, 1, 720) || 24,
    rewardCoins: clampInt(job.rewardCoins, 0, 1_000_000),
    depositCoins: clampInt(job.depositCoins, 0, 1_000_000),
    source: 'parent',
    scheduledDate: today,
    active: true,
  };
  const board = Array.isArray(save.jobBoard) ? save.jobBoard.map((j) => ({ ...j })) : [];
  board.push(nextJob);
  const island = board.filter((j) => j.source === 'island');
  const parents = board.filter((j) => j.source === 'parent');
  const room = Math.max(0, JOB_BOARD_CAP - island.length);
  const keptParents = parents.length > room ? parents.slice(-room) : parents;
  return { ...save, jobBoard: [...keptParents, ...island] };
}

export function removeParentJob(save: SaveState, jobId: string): SaveState {
  const board = Array.isArray(save.jobBoard) ? save.jobBoard : [];
  const next = board.filter((j) => !(j.id === jobId && j.source === 'parent')).map((j) => ({ ...j }));
  if (next.length === board.length) return save;
  return { ...save, jobBoard: next };
}

/** A job can be finished once a day; a family job is open again the next day. */
export function isJobDoneToday(save: SaveState, jobId: string, now: number = Date.now()): boolean {
  const today = localDateKey(new Date(now));
  if (markOf(save.dayMarks, today, jobId) > 0) return true;
  // Jobs finished before the save had day marks
  return contractsOf(save).history.some(
    (c) => c.jobId === jobId && c.status === 'completed' && localDateKey(new Date(c.resolvedAt ?? 0)) === today
  );
}

/** The very first job is free to sign when she cannot pay the deposit yet. */
export function depositFor(save: SaveState, job: JobOffer): number {
  const { active, completedCount } = contractsOf(save);
  const isFirstJob = completedCount === 0 && active.length === 0;
  return isFirstJob && save.coins < job.depositCoins ? 0 : job.depositCoins;
}

export function signContract(save: SaveState, jobId: string, now: number = Date.now()): SaveState | null {
  const board = Array.isArray(save.jobBoard) ? save.jobBoard : [];
  const job = board.find((j) => j.id === jobId);
  if (!job || !job.active) return null;

  const progress = contractsOf(save);
  if (progress.active.length >= MAX_ACTIVE) return null;
  if (progress.active.some((c) => c.jobId === jobId)) return null;
  if (isJobDoneToday(save, jobId, now)) return null;
  const depositCoins = depositFor(save, job);
  if (save.coins < depositCoins) return null;

  const contract: ActiveContract = {
    contractId: `c-${now}-${job.id}`,
    jobId: job.id,
    title: job.title,
    emoji: job.emoji,
    standard: job.standard,
    kind: job.kind,
    ...(job.targetId ? { targetId: job.targetId } : {}),
    targetCount: job.targetCount,
    progress: 0,
    rewardCoins: job.rewardCoins,
    depositCoins,
    signedAt: now,
    deadlineAt: now + job.durationHours * 3_600_000,
    status: 'active',
    source: job.source,
  };

  return withContracts(
    save,
    { ...progress, active: [...progress.active, contract] },
    { coins: save.coins - depositCoins }
  );
}

/** Takes a job off her list and gives the deposit back. Nothing else is lost. */
function returnToBoard(save: SaveState, targets: ActiveContract[]): SaveState {
  if (targets.length === 0) return save;
  const progress = contractsOf(save);
  const ids = new Set(targets.map((c) => c.contractId));
  return withContracts(
    save,
    { ...progress, active: progress.active.filter((c) => !ids.has(c.contractId)) },
    { coins: save.coins + targets.reduce((sum, c) => sum + c.depositCoins, 0) }
  );
}

/** Finished work whose reward is still waiting never runs out of time. */
export function isReadyToClaim(c: ActiveContract): boolean {
  return c.kind !== 'real_chore' && c.kind !== 'deliver_mat' && c.progress >= c.targetCount;
}

export function settleExpiredContracts(
  save: SaveState,
  now: number = Date.now()
): { save: SaveState; returned: ActiveContract[] } {
  const returned = contractsOf(save).active.filter(
    (c) => c.status === 'active' && now > c.deadlineAt && !isReadyToClaim(c)
  );
  return { save: returnToBoard(save, returned), returned };
}

/** Friendly note about jobs that ran out of time while she was away. */
export function returnedJobsNotice(jobs: ActiveContract[]): string {
  const deposit = jobs.reduce((sum, c) => sum + c.depositCoins, 0);
  return `${jobs.map((c) => c.title).join(', ')}: back on the board. Pick it again any time you like.${
    deposit > 0 ? ` You got your 🪙 ${deposit} back.` : ''
  }`;
}

export function abandonContract(save: SaveState, contractId: string): SaveState | null {
  const found = contractsOf(save).active.find((c) => c.contractId === contractId && c.status === 'active');
  return found ? returnToBoard(save, [found]) : null;
}

function matchesProgressEvent(
  c: ActiveContract,
  event: { kind: 'clear_stages' | 'workshop_levels' | 'craft'; targetId?: string }
): boolean {
  if (c.status !== 'active') return false;
  if (event.kind === 'craft') return c.kind === 'craft' && Boolean(event.targetId) && c.targetId === event.targetId;
  return c.kind === event.kind;
}

export function advanceContractProgress(
  save: SaveState,
  event: { kind: 'clear_stages' | 'workshop_levels' | 'craft'; targetId?: string; delta?: number }
): SaveState {
  const delta = clampInt(event.delta ?? 1, 0, 999);
  if (delta <= 0) return save;
  const progress = contractsOf(save);
  let changed = false;
  const active = progress.active.map((c) => {
    if (!matchesProgressEvent(c, event) || c.progress >= c.targetCount) return cloneContract(c);
    changed = true;
    return { ...c, progress: Math.min(c.targetCount, c.progress + delta) };
  });
  if (!changed) return save;
  return withContracts(save, { ...progress, active });
}

function finishCompleted(
  save: SaveState,
  contract: ActiveContract,
  now: number,
  factory?: FactoryProgress
): { save: SaveState; contract: ActiveContract } {
  const progress = contractsOf(save);
  const resolved: ActiveContract = {
    ...contract,
    progress: contract.targetCount,
    status: 'completed',
    resolvedAt: now,
  };
  // The day it was signed is used up too, so one job never pays twice for the same date
  const signedMarks = setMark(save.dayMarks, localDateKey(new Date(contract.signedAt)), contract.jobId);
  const next = withContracts(
    save,
    {
      active: progress.active.filter((c) => c.contractId !== contract.contractId).map(cloneContract),
      history: pushHistory(progress.history, resolved),
      creditScore: Math.min(CREDIT_CEILING, progress.creditScore + CREDIT_COMPLETE),
      completedCount: progress.completedCount + 1,
      breachedCount: progress.breachedCount,
    },
    {
      coins: save.coins + contract.depositCoins + contract.rewardCoins,
      dayMarks: setMark(signedMarks, localDateKey(new Date(now)), contract.jobId),
      ...(factory ? { factory } : {}),
    }
  );
  return { save: next, contract: resolved };
}

export function completeContract(
  save: SaveState,
  contractId: string,
  now: number = Date.now(),
  parentVerified?: boolean
): { save: SaveState; contract: ActiveContract } | null {
  const found = contractsOf(save).active.find((c) => c.contractId === contractId && c.status === 'active');
  if (!found) return null;
  if (found.kind === 'real_chore') {
    if (parentVerified !== true) return null;
  } else if (found.progress < found.targetCount) {
    return null;
  }
  return finishCompleted(save, found, now);
}

export function deliverContractGoods(
  save: SaveState,
  contractId: string,
  now: number = Date.now()
): { save: SaveState; contract: ActiveContract } | null {
  const found = contractsOf(save).active.find((c) => c.contractId === contractId && c.status === 'active');
  if (!found) return null;

  if (found.kind === 'craft') {
    if (found.progress >= found.targetCount) {
      return finishCompleted(save, found, now);
    }
    const targetId = found.targetId;
    if (!targetId) return null;
    const factory = factoryOf(save);
    const have = factory.craftedBag[targetId] ?? 0;
    if (have < found.targetCount) return null;
    const nextBag = { ...factory.craftedBag, [targetId]: have - found.targetCount };
    if (nextBag[targetId] === 0) delete nextBag[targetId];
    return finishCompleted(save, found, now, { ...factory, craftedBag: nextBag });
  }

  if (found.kind !== 'deliver_mat') return null;
  const targetId = found.targetId;
  if (!isMaterialId(targetId)) return null;
  const remaining = Math.max(0, found.targetCount - found.progress);
  const factory = factoryOf(save);
  const have = factory.materials[targetId] ?? 0;
  if (have < remaining) return null;
  const nextMats = { ...factory.materials };
  const left = have - remaining;
  if (left > 0) nextMats[targetId] = left;
  else delete nextMats[targetId];
  return finishCompleted(save, found, now, { ...factory, materials: nextMats });
}

export function creditTier(score: number): { label: string; emoji: string; tone: 'great' | 'good' } {
  if (score >= 85) return { label: 'Star Partner', emoji: '⭐', tone: 'great' };
  if (score >= 60) return { label: 'Reliable Builder', emoji: '👍', tone: 'good' };
  return { label: 'Growing Helper', emoji: '🌱', tone: 'good' };
}

export function formatRemainingCalm(deadlineAt: number, now: number): string {
  const ms = deadlineAt - now;
  if (ms <= 10 * 60_000) return 'Due soon';
  const mins = Math.floor(ms / 60_000);
  if (mins < 60) return `${mins}m left`;
  const hours = Math.floor(mins / 60);
  if (hours < 48) return `${hours}h left`;
  return `${Math.floor(hours / 24)}d left`;
}

export function jobKindLabel(kind: JobKind): string {
  if (kind === 'craft') return 'Craft';
  if (kind === 'deliver_mat') return 'Deliver Material';
  if (kind === 'clear_stages') return 'Clear Stages';
  if (kind === 'workshop_levels') return 'Workshop Levels';
  return 'Real Chore';
}

export function targetLabel(kind: JobKind, targetId?: string): string {
  if (kind === 'craft') return recipeLabel(targetId);
  if (kind === 'deliver_mat') return materialLabel(targetId);
  return '';
}
