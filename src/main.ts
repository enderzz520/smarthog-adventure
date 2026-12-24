/// <reference types="vite/client" />
import './style.css';
import { playSfx, speakQuestion, stopSpeech, unlockAudio } from './audio';
import type { GameController, HudState } from './game/GameController';
import { t } from './i18n';
import {
  addSticker,
  allHeroXp,
  applyImportedSave,
  exportSaveCode,
  getCurrentSaveSummary,
  loadHeroProfile,
  loadSave,
  parseSaveCode,
  recordStageResult,
  resetProgress,
  saveState,
  switchHero,
  updateHeroProfile,
} from './storage';
import {
  COUPONS,
  ITEM_BY_ID,
  SKIN_BY_ID,
  addCustomCoupon,
  awardStage,
  computeLoadout,
  equip,
  levelFromXp,
  localDateKey,
  openChest,
  toggleCouponEnabled,
  type StageAward,
} from './rewards';
import type { CoopCompletePayload } from './coop';
import type { MiniGameAward } from './minigames';
import { openChestDialog, openParentPinDialog, renderRewardsScreen } from './ui/rewards';
import type {
  CustomCouponDef,
  Equipped,
  HeroId,
  IslandData,
  MiniGameId,
  MissedAnswerRecord,
  QuestionItem,
  SaveState,
  SessionLog,
  SpeedMultiplier,
  StageData,
  StageResult,
} from './types';
import {
  openBreakReminderDialog,
  openCreditsDialog,
  openExplainDialog,
  openPauseDialog,
  openReviewCoveDialog,
  openSaveTransferDialog,
  openStickerBookDialog,
  openTeacherDialog,
  openTodaySummaryDialog,
  type DialogHandle,
} from './ui/dialogs';
import { ART_ASSETS, SPEED_STEPS, createHeroAvatar, el, type SubjectFilterId } from './ui/dom';
import { createHudOverlay, type HudView } from './ui/hud';
import {
  renderIslandScreen,
  renderPostStageScreen,
  renderWorldScreen,
  type IslandSummary,
  type UtilityHandlers,
} from './ui/screens';

function ensureTodaySummary(s: SaveState): SessionLog {
  const today = localDateKey();
  if (s.todaySummary.date === today) return s.todaySummary;
  return {
    date: today,
    stagesCleared: 0,
    miniGamesPlayed: 0,
    coopPlayed: 0,
    factsLearned: [],
  };
}

function getAllHeroEquipped(): Record<HeroId, Equipped> {
  return {
    smarthog: loadHeroProfile('smarthog').equipped,
    marble: loadHeroProfile('marble').equipped,
    rosebud: loadHeroProfile('rosebud').equipped,
  };
}

function shuffleQuestions(list: QuestionItem[]): QuestionItem[] {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

const DEFAULT_SUMMARIES: Record<number, IslandSummary> = {
  6: { age: 6, topicCount: 170, stageCount: 17 },
  7: { age: 7, topicCount: 356, stageCount: 36 },
  8: { age: 8, topicCount: 252, stageCount: 26 },
  9: { age: 9, topicCount: 315, stageCount: 32 },
};

const islandCache = new Map<number, IslandData>();

async function loadIslandData(age: number): Promise<IslandData> {
  const cached = islandCache.get(age);
  if (cached) return cached;

  let mod: { default: IslandData };
  switch (age) {
    case 4:
      mod = (await import('./data/islands/4.json')) as { default: IslandData };
      break;
    case 6:
      mod = (await import('./data/islands/6.json')) as { default: IslandData };
      break;
    case 7:
      mod = (await import('./data/islands/7.json')) as { default: IslandData };
      break;
    case 8:
      mod = (await import('./data/islands/8.json')) as { default: IslandData };
      break;
    case 9:
      mod = (await import('./data/islands/9.json')) as { default: IslandData };
      break;
    default:
      throw new Error(`Unsupported island age: ${age}`);
  }

  islandCache.set(age, mod.default);
  DEFAULT_SUMMARIES[age] = {
    age: mod.default.age,
    topicCount: mod.default.topicCount,
    stageCount: mod.default.stageCount,
  };
  return mod.default;
}

const gameRoot = document.getElementById('game-root');
const uiRoot = document.getElementById('ui-root');
if (!gameRoot || !uiRoot) {
  throw new Error('Missing #game-root or #ui-root');
}

const gameEl = gameRoot;
const uiEl = uiRoot;

let save: SaveState = loadSave();
let controller: GameController | null = null;
let activeHud: HudView | null = null;
let activeCleanup: () => void = () => {};
let activeDialog: DialogHandle | null = null;

type ScreenMode = 'world' | 'island' | 'playing' | 'post' | 'rewards' | 'minigames' | 'coop';
let screenMode: ScreenMode = 'world';
let currentIsland: IslandData | null = null;
let currentFilter: SubjectFilterId = 'mix';
let currentStage: StageData | null = null;
let currentIsReview = false;
let currentIsSubjectPractice = false;
let currentPracticeList: StageData[] | null = null;
let lastResult: StageResult | null = null;
let lastAward: StageAward | null = null;
let breakTimerId: number | null = null;
let navToken = 0;

function syncDocumentPreferences() {
  document.documentElement.classList.toggle('reduced-motion', save.reducedMotion);
  controller?.setSettings({
    muted: save.muted,
    reducedMotion: save.reducedMotion,
    slowPace: save.speedMultiplier === 1,
    speedMultiplier: save.speedMultiplier,
    heroId: save.heroId,
  });
  activeHud?.setSpeedMultiplier(save.speedMultiplier);
}

function setSpeedMultiplier(next: SpeedMultiplier): SpeedMultiplier {
  save = {
    ...save,
    speedMultiplier: next,
    slowPace: next === 1,
  };
  saveState(save);
  playSfx('click', save.muted);
  syncDocumentPreferences();
  return save.speedMultiplier;
}

function cycleSpeedMultiplier(): SpeedMultiplier {
  const idx = SPEED_STEPS.indexOf(save.speedMultiplier);
  const next = SPEED_STEPS[(idx + 1) % SPEED_STEPS.length] ?? 1;
  return setSpeedMultiplier(next);
}

function selectHero(heroId: HeroId) {
  if (save.heroId === heroId) return;
  save = switchHero(save, heroId);
  playSfx('click', save.muted);
  syncDocumentPreferences();
  rerenderCurrentMenu();
}

function getIslandRewardCount(age: number): number {
  if (age === 4) return save.stickers.length;
  let stars = 0;
  const prefix = `${age}-`;
  for (const [k, v] of Object.entries(save.stageStars)) {
    if (k.startsWith(prefix)) stars += v;
  }
  return stars;
}

function clearCurrentScreen() {
  navToken++;
  activeCleanup();
  activeCleanup = () => {};
  if (activeHud) {
    activeHud.destroy();
    activeHud = null;
  }
  uiEl.replaceChildren();
}

function makeUtilities(): UtilityHandlers {
  return {
    save,
    onToggleMute: () => {
      save = { ...save, muted: !save.muted };
      saveState(save);
      if (save.muted) stopSpeech();
      else playSfx('click', false);
      syncDocumentPreferences();
      rerenderCurrentMenu();
    },
    onSelectSpeed: (speed) => {
      setSpeedMultiplier(speed);
      rerenderCurrentMenu();
    },
    onSelectHero: (heroId) => selectHero(heroId),
    onToggleReducedMotion: () => {
      save = { ...save, reducedMotion: !save.reducedMotion };
      saveState(save);
      playSfx('click', save.muted);
      syncDocumentPreferences();
      rerenderCurrentMenu();
    },
    onOpenCredits: () => {
      playSfx('click', save.muted);
      activeDialog = openCreditsDialog(save.heroId);
    },
    onOpenTodaySummary: () => {
      playSfx('click', save.muted);
      activeDialog = openTodaySummaryDialog({
        heroId: save.heroId,
        equipped: save.equipped,
        summary: ensureTodaySummary(save),
      });
    },
    onOpenSaveTransfer: () => {
      playSfx('click', save.muted);
      openSyncSave();
    },
  };
}

function openSyncSave(initialCode?: string) {
  if (activeDialog?.isOpen()) activeDialog.close();
  activeDialog = openSaveTransferDialog({
    currentSummary: getCurrentSaveSummary(),
    existingParentPin: loadSave().parentPin,
    initialCode,
    onExportCode: exportSaveCode,
    onParseCode: parseSaveCode,
    onConfirmImport: (parsed) => {
      save = applyImportedSave(parsed);
      syncDocumentPreferences();
      playSfx('victory', save.muted);
      showWorld();
    },
  });
}

function rerenderCurrentMenu() {
  if (screenMode === 'world') showWorld();
  else if (screenMode === 'island' && currentIsland) showIsland(currentIsland);
}

async function ensureController(): Promise<GameController> {
  if (controller) return controller;
  const { createGameController } = await import('./game/GameController');
  controller = createGameController(gameEl, {
    onHudUpdate: (hud: HudState) => {
      activeHud?.updateHud(hud, getIslandRewardCount(hud.age));
    },
    onGateFeedback: (fb) => {
      activeHud?.updateFeedback(fb);
    },
    onStageComplete: (res: StageResult) => {
      stopSpeech();
      // Practice filter runs track Review Cove topics without overwriting Adventure Mix stars
      const recorded = currentIsSubjectPractice ? { ...res, isReview: true } : res;
      const prevStars = recorded.isReview
        ? 0
        : (loadSave().stageStars[`${recorded.age}-${recorded.stageIndex}`] ?? 0);
      const awarded = awardStage(recordStageResult(recorded), recorded, prevStars);
      save = awarded.save;
      if (res.won !== false) {
        const log = ensureTodaySummary(save);
        const clearedFacts = (currentStage?.questions ?? [])
          .filter((q) => q.fact && res.clearedTopicIds.includes(q.topicId))
          .map((q) => q.fact!.trim())
          .filter(Boolean);
        const mergedFacts = [...log.factsLearned];
        let addedFacts = 0;
        for (const f of clearedFacts) {
          if (addedFacts >= 3 || mergedFacts.length >= 20) break;
          if (!mergedFacts.includes(f)) {
            mergedFacts.push(f);
            addedFacts++;
          }
        }
        save = {
          ...save,
          todaySummary: {
            ...log,
            stagesCleared: log.stagesCleared + 1,
            factsLearned: mergedFacts,
          },
        };
      }
      saveState(save);
      lastResult = res;
      lastAward = awarded.award;
      controller?.stop();
      gameEl.classList.remove('is-active');
      showPostStage(res, awarded.award);
    },
  });
  return controller;
}

function openReviewCoveForCurrentIsland() {
  if (!currentIsland) return;
  const island = currentIsland;
  activeDialog = openReviewCoveDialog({
    island,
    save,
    onStartReview: (questions: QuestionItem[]) => {
      const reviewStage: StageData = {
        index: -1,
        title: t('reviewStageTitle'),
        subject: 'Review',
        biome: 'reef',
        questions,
      };
      startRun(island.age, reviewStage, true, false, null);
    },
    onExplainTopic: (rec: MissedAnswerRecord) => {
      activeDialog = openExplainDialog(rec, island.age, save.muted, () => {
        if (screenMode === 'island' || screenMode === 'post') {
          openReviewCoveForCurrentIsland();
        }
      });
    },
  });
}

function showWorld() {
  stopSpeech();
  controller?.stop();
  gameEl.classList.remove('is-active');
  clearCurrentScreen();
  screenMode = 'world';

  const { element, cleanup } = renderWorldScreen({
    save,
    summaries: DEFAULT_SUMMARIES,
    onSelectIsland: (age) => {
      currentFilter = 'mix';
      void navigateToIsland(age);
    },
    onOpenRewards: () => showRewards(),
    onOpenMiniGames: (initialGame) => showMiniGames(initialGame, 'world'),
    onOpenCoop: () => {
      void showCoop();
    },
    onDismissCheers: () => {
      save = {
        ...save,
        coop: {
          ...save.coop,
          cheers: save.coop.cheers.map((c) => (c.to === save.heroId ? { ...c, seen: true } : c)),
        },
      };
      saveState(save);
      showWorld();
    },
    heroXp: allHeroXp(),
    heroEquipped: getAllHeroEquipped(),
    onOpenTeacherMenu: () => {
      activeDialog = openTeacherDialog({
        teacherUnlockAll: save.teacherUnlockAll,
        parentPin: save.parentPin,
        onUnlockAll: () => {
          save = { ...save, teacherUnlockAll: true };
          saveState(save);
          rerenderCurrentMenu();
        },
        onResetProgress: () => {
          save = resetProgress();
          syncDocumentPreferences();
          rerenderCurrentMenu();
        },
        onResetPin: () => {
          save = { ...save, parentPin: '' };
          saveState(save);
        },
        onSetPin: () => {
          activeDialog = openParentPinDialog({
            mode: 'set',
            title: `🔑 ${t('pinTitleSet')}`,
            onOk: (pin) => {
              save = { ...save, parentPin: pin };
              saveState(save);
            },
          });
        },
        sessionGoalMin: save.sessionGoalMin,
        onSetSessionGoal: (min) => {
          save = { ...save, sessionGoalMin: min };
          saveState(save);
          scheduleBreakReminder();
        },
        allBuiltInCoupons: COUPONS,
        customCoupons: save.customCoupons,
        disabledCouponIds: save.disabledCouponIds,
        onToggleCoupon: (couponId) => {
          save = toggleCouponEnabled(save, couponId);
          saveState(save);
        },
        onAddCustomCoupon: (coupon: CustomCouponDef) => {
          save = addCustomCoupon(save, coupon);
          saveState(save);
        },
      });
    },
    utilities: makeUtilities(),
  });

  activeCleanup = cleanup;
  uiEl.append(element);
}

async function navigateToIsland(age: number) {
  clearCurrentScreen();
  const token = navToken;
  uiEl.append(
    el('div', {
      className: 'loading-card',
      children: [
        createHeroAvatar(save.heroId, 84, 'marble-art-img', save.equipped),
        el('p', { text: t('loadingIsland', { age }) }),
      ],
    })
  );

  try {
    const island = await loadIslandData(age);
    if (token !== navToken) return;
    showIsland(island);
  } catch (err) {
    console.error(err);
    if (token !== navToken) return;
    clearCurrentScreen();
    uiEl.append(
      el('div', {
        className: 'loading-card',
        children: [
          el('p', { text: t('loadError') }),
          el('button', {
            className: 'btn btn-primary',
            text: t('backToMap'),
            attrs: { type: 'button' },
            onClick: () => showWorld(),
          }),
        ],
      })
    );
  }
}

function showIsland(island: IslandData) {
  stopSpeech();
  controller?.stop();
  gameEl.classList.remove('is-active');
  clearCurrentScreen();
  screenMode = 'island';
  currentIsland = island;

  const element = renderIslandScreen({
    island,
    save,
    activeFilter: currentFilter,
    onChangeFilter: (nextFilter) => {
      currentFilter = nextFilter;
      showIsland(island);
    },
    onBack: () => showWorld(),
    onStartStage: (stage, isSubjectPractice, practiceList) =>
      startRun(island.age, stage, false, isSubjectPractice, practiceList ?? null),
    onOpenStickerBook: () => {
      activeDialog = openStickerBookDialog(save.stickers);
    },
    onOpenReviewCove: () => openReviewCoveForCurrentIsland(),
    utilities: makeUtilities(),
  });

  uiEl.append(element);
}

async function startRun(
  age: number,
  stage: StageData,
  isReview: boolean,
  isSubjectPractice = false,
  practiceList: StageData[] | null = null
) {
  stopSpeech();
  clearCurrentScreen();
  const token = navToken;
  screenMode = 'playing';
  currentStage = stage;
  currentIsReview = isReview;
  currentIsSubjectPractice = isSubjectPractice;
  currentPracticeList = practiceList;

  gameEl.classList.add('is-active');

  activeHud = createHudOverlay({
    heroId: save.heroId,
    equipped: save.equipped,
    speedMultiplier: save.speedMultiplier,
    onReplayVoice: (payload) => {
      speakQuestion({
        age: payload.age,
        topicId: payload.topicId,
        prompt: payload.prompt,
        left: payload.left,
        right: payload.right,
        muted: save.muted,
        rateMultiplier: 1,
      });
    },
    onCycleSpeed: () => cycleSpeedMultiplier(),
    onPause: () => openInRunPause(),
  });
  uiEl.append(activeHud.root);

  const ctrl = await ensureController();
  if (token !== navToken || screenMode !== 'playing') return;
  ctrl.startStage({
    age,
    stage,
    isReview,
    muted: save.muted,
    reducedMotion: save.reducedMotion,
    slowPace: save.speedMultiplier === 1,
    speedMultiplier: save.speedMultiplier,
    heroId: save.heroId,
    loadout: computeLoadout(save),
  });
}

function openInRunPause() {
  if (screenMode !== 'playing') return;
  controller?.setPaused(true);
  stopSpeech();
  playSfx('click', save.muted);

  activeDialog = openPauseDialog({
    muted: save.muted,
    reducedMotion: save.reducedMotion,
    speedMultiplier: save.speedMultiplier,
    onResume: () => {
      controller?.setPaused(false);
    },
    onRestart: () => {
      if (currentIsland && currentStage) {
        startRun(
          currentIsland.age,
          currentStage,
          currentIsReview,
          currentIsSubjectPractice,
          currentPracticeList
        );
      }
    },
    onToggleMute: () => {
      save = { ...save, muted: !save.muted };
      saveState(save);
      syncDocumentPreferences();
      return save.muted;
    },
    onToggleReducedMotion: () => {
      save = { ...save, reducedMotion: !save.reducedMotion };
      saveState(save);
      syncDocumentPreferences();
      return save.reducedMotion;
    },
    onSelectSpeed: (speed) => {
      setSpeedMultiplier(speed);
    },
    onExit: () => {
      if (currentIsland) showIsland(currentIsland);
      else showWorld();
    },
  });
}

function showPostStage(res: StageResult, award: StageAward) {
  clearCurrentScreen();
  screenMode = 'post';

  const stageList =
    currentIsSubjectPractice && currentPracticeList
      ? currentPracticeList
      : currentIsland?.stages ?? [];
  const nextStage =
    !res.isReview && res.won !== false
      ? stageList.find((s) => s.index === res.stageIndex + 1) ?? null
      : null;

  const wishId = save.wishlistId;
  const wishDef = wishId ? (ITEM_BY_ID.get(wishId) ?? SKIN_BY_ID.get(wishId)) : undefined;
  const wishlistReadyName =
    wishDef && !save.owned.includes(wishDef.id) && save.coins >= wishDef.price
      ? wishDef.name
      : undefined;

  const { element, cleanup } = renderPostStageScreen({
    result: res,
    save,
    award,
    onOpenChest: () => openNextChest(),
    hasNextStage: Boolean(nextStage),
    onPickSticker: (sticker) => {
      save = addSticker(sticker);
    },
    onExplainMissed: (record) => {
      activeDialog = openExplainDialog(record, res.age, save.muted);
    },
    onNextStage: () => {
      if (currentIsland && nextStage) {
        startRun(
          currentIsland.age,
          nextStage,
          false,
          currentIsSubjectPractice,
          currentPracticeList
        );
      } else if (currentIsland) {
        showIsland(currentIsland);
      } else {
        showWorld();
      }
    },
    onReplay: () => {
      if (currentIsland && currentStage) {
        startRun(
          currentIsland.age,
          currentStage,
          currentIsReview,
          currentIsSubjectPractice,
          currentPracticeList
        );
      }
    },
    onBackToIsland: () => {
      if (currentIsland) showIsland(currentIsland);
      else showWorld();
    },
    onOpenReviewCove: () => openReviewCoveForCurrentIsland(),
    onOpenMiniGameBreak: () => showMiniGames(undefined, 'island'),
    onOpenRewards: () => showRewards(),
    wishlistReadyName,
  });

  activeCleanup = cleanup;
  uiEl.append(element);
}

const HERO_NAMES = { smarthog: 'SmartHog', marble: 'Eggyman', rosebud: 'Rosebud' } as const;

/** Opens the best waiting chest from anywhere (post-stage screen). */
function openNextChest() {
  const res = openChest(save);
  if (!res) return;
  save = res.save;
  saveState(save);
  activeDialog = openChestDialog({
    rarity: res.rarity,
    prize: res.prize,
    muted: save.muted,
    onWear: (id) => {
      if (ITEM_BY_ID.has(id)) {
        save = equip(save, id);
        saveState(save);
      }
    },
    onClose: () => {
      if (screenMode === 'post' && lastResult && lastAward) showPostStage(lastResult, lastAward);
    },
  });
}

function showRewards() {
  stopSpeech();
  controller?.stop();
  gameEl.classList.remove('is-active');
  clearCurrentScreen();
  screenMode = 'rewards';
  playSfx('click', save.muted);
  const { element, cleanup } = renderRewardsScreen({
    getSave: () => save,
    commit: (next) => {
      save = next;
      saveState(save);
    },
    heroName: HERO_NAMES[save.heroId],
    onBack: () => showWorld(),
  });
  activeCleanup = cleanup;
  uiEl.append(element);
}

async function showMiniGames(initialGame?: MiniGameId, returnTo: 'world' | 'island' = 'world') {
  stopSpeech();
  controller?.stop();
  gameEl.classList.remove('is-active');
  clearCurrentScreen();
  const token = navToken;
  screenMode = 'minigames';
  playSfx('click', save.muted);
  const { renderMiniGameHub } = await import('./minigames');
  if (token !== navToken || screenMode !== 'minigames') return;
  const { element, cleanup } = renderMiniGameHub({
    save,
    heroName: HERO_NAMES[save.heroId],
    initialGame,
    onAward: (award: MiniGameAward) => {
      const today = localDateKey();
      const freshDaily = save.miniGames.lastDailyCoins[award.gameId] !== today;
      const addCoins = freshDaily ? Math.max(0, Math.min(20, Math.floor(award.coins))) : 0;
      const addXp = freshDaily ? Math.max(0, Math.min(20, Math.floor(award.xp))) : 0;
      const lvBefore = levelFromXp(save.xp).level;
      const lvAfter = levelFromXp(save.xp + addXp).level;
      const chests = [...save.chests];
      for (let lv = lvBefore + 1; lv <= lvAfter; lv++) {
        chests.push(lv % 5 === 0 ? 'gold' : 'silver');
      }
      const prevDone = save.miniGames.levelsDone[award.gameId] ?? [];
      const nextDone =
        award.levelIndex !== undefined
          ? Array.from(new Set([...prevDone, Math.floor(award.levelIndex)])).sort((a, b) => a - b)
          : prevDone;
      const prevStars = save.miniGames.starsByGame[award.gameId] ?? 0;
      const log = ensureTodaySummary(save);
      save = {
        ...save,
        coins: save.coins + addCoins,
        xp: save.xp + addXp,
        chests,
        miniGames: {
          starsByGame: {
            ...save.miniGames.starsByGame,
            [award.gameId]: prevStars + Math.max(0, Math.floor(award.starsEarned)),
          },
          levelsDone: {
            ...save.miniGames.levelsDone,
            [award.gameId]: nextDone,
          },
          lastDailyCoins: freshDaily
            ? { ...save.miniGames.lastDailyCoins, [award.gameId]: today }
            : save.miniGames.lastDailyCoins,
        },
        todaySummary: {
          ...log,
          miniGamesPlayed: log.miniGamesPlayed + 1,
        },
      };
      saveState(save);
      return save;
    },
    onBack: () => {
      if (returnTo === 'island' && currentIsland) showIsland(currentIsland);
      else showWorld();
    },
  });
  activeCleanup = cleanup;
  uiEl.append(element);
}

async function showCoop() {
  stopSpeech();
  controller?.stop();
  gameEl.classList.remove('is-active');
  clearCurrentScreen();
  const token = navToken;
  screenMode = 'coop';
  playSfx('click', save.muted);

  uiEl.append(
    el('div', {
      className: 'loading-card',
      children: [
        createHeroAvatar(save.heroId, 84, 'marble-art-img', save.equipped),
        el('p', { text: t('loadingIsland', { age: 7 }) }),
      ],
    })
  );

  let questionsPool: QuestionItem[] = [];
  let renderCoopHubFn: typeof import('./coop')['renderCoopHub'];
  try {
    const [mod, i6, i7, i8] = await Promise.all([
      import('./coop'),
      loadIslandData(6),
      loadIslandData(7),
      loadIslandData(8),
    ]);
    renderCoopHubFn = mod.renderCoopHub;
    const all = [
      ...i6.stages.flatMap((s) => s.questions),
      ...i7.stages.flatMap((s) => s.questions),
      ...i8.stages.flatMap((s) => s.questions),
    ];
    questionsPool = shuffleQuestions(all).slice(0, 42);
  } catch {
    if (token !== navToken || screenMode !== 'coop') return;
    const mod = await import('./coop');
    renderCoopHubFn = mod.renderCoopHub;
    questionsPool = [];
  }

  if (token !== navToken || screenMode !== 'coop') return;
  clearCurrentScreen();

  const miaSnap = loadHeroProfile('marble');
  const zoeSnap = loadHeroProfile('smarthog');
  const { element, cleanup } = renderCoopHubFn({
    mia: {
      heroId: 'marble',
      name: 'Mia',
      equipped: miaSnap.equipped,
      level: levelFromXp(miaSnap.xp).level,
    },
    zoe: {
      heroId: 'smarthog',
      name: 'Zoe',
      equipped: zoeSnap.equipped,
      level: levelFromXp(zoeSnap.xp).level,
    },
    coop: save.coop,
    muted: save.muted,
    reducedMotion: save.reducedMotion,
    questionsPool,
    onComplete: (payload: CoopCompletePayload) => {
      const today = localDateKey();
      const fresh = loadSave();
      const freshDaily = fresh.coop.lastDailyCoopDate !== today;
      const coinsEach = freshDaily ? Math.max(0, Math.min(30, Math.floor(payload.coinsEach))) : 0;
      const xpEach = freshDaily ? Math.max(0, Math.min(30, Math.floor(payload.xpEach))) : 0;
      const prevStars = fresh.coop.sisterStars;
      const starsEarned = Math.max(0, Math.floor(payload.sisterStarsEarned));
      const nextStars = prevStars + starsEarned;
      const canEarnChestToday = fresh.coop.lastTeamChestDate !== today;
      const crossedMilestone = Math.floor(nextStars / 5) > Math.floor(prevStars / 5);
      const newChests = canEarnChestToday && crossedMilestone ? 1 : 0;

      for (const sisterId of ['marble', 'smarthog'] as const) {
        updateHeroProfile(sisterId, (profile) => {
          const lvBefore = levelFromXp(profile.xp).level;
          const lvAfter = levelFromXp(profile.xp + xpEach).level;
          const chests = [...profile.chests];
          for (let lv = lvBefore + 1; lv <= lvAfter; lv++) {
            chests.push(lv % 5 === 0 ? 'gold' : 'silver');
          }
          return {
            ...profile,
            coins: profile.coins + coinsEach,
            xp: profile.xp + xpEach,
            chests,
          };
        });
      }

      const updated = loadSave();
      const log = ensureTodaySummary(updated);
      save = {
        ...updated,
        coop: {
          ...updated.coop,
          sisterStars: nextStars,
          twinDashClears:
            updated.coop.twinDashClears + (payload.mode === 'bridgeDash' ? 1 : 0),
          picnicClears:
            updated.coop.picnicClears + (payload.mode === 'picnicExpress' ? 1 : 0),
          teamChestCount: updated.coop.teamChestCount + newChests,
          lastDailyCoopDate: freshDaily ? today : updated.coop.lastDailyCoopDate,
          lastTeamChestDate: newChests > 0 ? today : updated.coop.lastTeamChestDate,
        },
        todaySummary: {
          ...log,
          coopPlayed: log.coopPlayed + 1,
        },
      };
      saveState(save);
      return save.coop;
    },
    onClaimTeamChest: () => {
      const fresh = loadSave();
      if (fresh.coop.teamChestCount <= 0) return { claimed: false, coop: fresh.coop };
      for (const sisterId of ['marble', 'smarthog'] as const) {
        updateHeroProfile(sisterId, (profile) => ({
          ...profile,
          chests: [...profile.chests, 'silver'],
        }));
      }
      const updated = loadSave();
      save = {
        ...updated,
        coop: {
          ...updated.coop,
          teamChestCount: Math.max(0, updated.coop.teamChestCount - 1),
        },
      };
      saveState(save);
      return { claimed: true, coop: save.coop };
    },
    onSendCheer: (from, to, sticker, message) => {
      const fresh = loadSave();
      const cheers = [
        ...fresh.coop.cheers,
        { from, to, sticker, message, date: localDateKey(), seen: false },
      ].slice(-30);
      save = {
        ...fresh,
        coop: {
          ...fresh.coop,
          cheers,
        },
      };
      saveState(save);
      return save.coop;
    },
    onBack: () => showWorld(),
  });
  activeCleanup = cleanup;
  uiEl.append(element);
}

function scheduleBreakReminder() {
  if (breakTimerId !== null) window.clearTimeout(breakTimerId);
  const goalMin = save.sessionGoalMin || 25;
  breakTimerId = window.setTimeout(() => {
    const wasPlaying = screenMode === 'playing';
    if (wasPlaying) {
      controller?.setPaused(true);
      stopSpeech();
    }
    activeDialog = openBreakReminderDialog({
      heroId: save.heroId,
      sessionGoalMin: goalMin,
      todaySummary: ensureTodaySummary(save),
      onContinue: () => {
        if (wasPlaying && screenMode === 'playing') {
          controller?.setPaused(false);
        }
        scheduleBreakReminder();
      },
      onRest: () => {
        showWorld();
        scheduleBreakReminder();
      },
    });
  }, goalMin * 60 * 1000);
}

// Escape key opens pause during active gameplay
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && screenMode === 'playing' && !activeDialog?.isOpen()) {
    e.preventDefault();
    openInRunPause();
  }
});

// Keep lastResult referenced cleanly for debugging if needed
void lastResult;

// Unlock iOS Safari Web Audio & HTMLAudioElement on the first user gesture
const onFirstUserGesture = () => {
  unlockAudio();
  window.removeEventListener('pointerdown', onFirstUserGesture, true);
  window.removeEventListener('keydown', onFirstUserGesture, true);
};
window.addEventListener('pointerdown', onFirstUserGesture, { capture: true, passive: true });
window.addEventListener('keydown', onFirstUserGesture, { capture: true });

const bgUrl = new URL(ART_ASSETS.backdrop, document.baseURI).href;
document.documentElement.style.setProperty('--art-bg-url', `url("${bgUrl}")`);
syncDocumentPreferences();
scheduleBreakReminder();
showWorld();

function checkIncomingSaveHash() {
  const params = new URLSearchParams(window.location.search);
  const fromQuery = params.get('save');
  const fromHash = window.location.hash.startsWith('#save=')
    ? window.location.hash.slice(6)
    : null;
  const raw = fromHash ?? fromQuery;
  if (!raw) return;
  let incoming = raw;
  try {
    incoming = decodeURIComponent(raw);
  } catch {
    incoming = raw;
  }
  window.history.replaceState(null, '', window.location.pathname);
  if (incoming) openSyncSave(incoming);
}

window.addEventListener('hashchange', checkIncomingSaveHash);
checkIncomingSaveHash();
