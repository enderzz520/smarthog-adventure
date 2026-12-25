/// <reference types="vite/client" />
import './style.css';
import { playSfx, primeSpeech, speakQuestion, stopSpeech, unlockAudio } from './audio';
import {
  READ_STEP_SECONDS,
  adventureSteps,
  currentIslandAge,
  markStep,
  pickAdventureBook,
  pickAdventureQuestions,
  pickLookBack,
} from './today';
import { fillShortStage, pickPracticeSheet } from './practice';
import { answerWaitingBook, moveBook, waitingBooks } from './library/progress';
import { buildAdaptivePool, freshNumbers, noteShown, randomSides } from './game/adaptive';
import type { GameController, HudState } from './game/GameController';
import { backdropFor } from './biomes';
import { t } from './i18n';
import {
  addSticker,
  applyImportedSave,
  dropUnsaved,
  exportSaveCode,
  getCurrentSaveSummary,
  loadHeroProfile,
  loadSave,
  mergeImportedSave,
  parseSaveCode,
  perHero,
  recordStageResult,
  resetProgress,
  SANTA_PREVIEW,
  saveState,
  startAfterDamage,
  switchHero,
  undoLastReset,
  updateHeroProfile,
  watchSaveProblems,
  type SaveProblem,
} from './storage';
import {
  openDamagedDialog,
  openNewerSaveDialog,
  openNotSavedDialog,
  openSaveNotice,
  openSaveSafetyDialog,
  undoLabel,
} from './ui/saveSafety';
import {
  COUPONS,
  chestOffer,
  ITEM_BY_ID,
  SKIN_BY_ID,
  addCustomCoupon,
  awardStage,
  computeLoadout,
  equip,
  levelFromXp,
  localDateKey,
  isCouponOff,
  isGiftCoupon,
  takeFromChest,
  petLevelFromXp,
  toggleCouponEnabled,
  type StageAward,
} from './rewards';
import {
  claimIslandPlatinumPack,
  creditSaleToHero,
  getIslandPlatinumStatus,
  grantMiniGameMaterials,
  grantPerfectStarMilestone,
  grantStageMaterials,
  processNpcStallBuyers,
} from './economy/factory';
import { ensureDailyMarketOpen } from './economy/stocks';
import { latestHeadline } from './economy/market/broker';
import { bringHome } from './pets/care';
import { advanceContractProgress, ensureScheduledJobs, returnedJobsNotice, settleExpiredContracts } from './economy/contracts';
import { captureStageMonsterOrBoss, grantStagePetXp } from './economy/pets';
import { rememberWorks } from './town/collection';
import type { CoopCompletePayload, CoopMode } from './coop/types';
import { recordWin, solveDaily, WIN_XP, type MiniGameAward } from './minigames/award';
import { chestName, openChestDialog, openParentPinDialog, renderRewardsScreen } from './ui/rewards';
import type {
  AdventureStep,
  CustomCouponDef,
  Equipped,
  HeroId,
  IslandData,
  LibraryProgress,
  MiniGameId,
  MissedAnswerRecord,
  QuestionItem,
  SantaStep,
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
  openNativeDialog,
  openPauseDialog,
  openReviewCoveDialog,
  openSaveTransferDialog,
  openSettingsDialog,
  openStickerBookDialog,
  openTeachDialog,
  openTeacherDialog,
  openTodaySummaryDialog,
  questionToRecord,
  type DialogHandle,
} from './ui/dialogs';
import { GUESTS, isGuest } from './guests';
import { ART_ASSETS, SPEED_STEPS, artText, createHeroAvatar, el, kidName, sisterOf, type SubjectFilterId } from './ui/dom';
import { nextStage, whenFree, withTimeout } from './ui/flow';
import { createHudOverlay, type HudView } from './ui/hud';
import { createLoadProblem } from './ui/loadProblem';
import { createNavBar, renderPlayScreen, townNotes, type NavTab } from './ui/menu';
import {
  renderIslandScreen,
  renderPostStageScreen,
  renderWorldScreen,
  type IslandSummary,
  type StagePostExtras,
  type UtilityHandlers,
} from './ui/screens';
import { renderSantaScreen } from './ui/santa';
import { openTellDialog, renderTodayScreen } from './ui/today';
import { SANTA_READ_SECONDS, SANTA_STEPS, isSantaDay, markSanta, markSantaReading, santaDone } from './santa';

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
  return perHero((p) => p.equipped);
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

type ScreenMode =
  | 'world'
  | 'island'
  | 'playing'
  | 'post'
  | 'rewards'
  | 'minigames'
  | 'coop'
  | 'factory'
  | 'pets'
  | 'stocks'
  | 'contracts'
  | 'library'
  | 'today'
  | 'santa'
  | 'town'
  | 'play'
  | 'weekly'
  | 'skills';
let screenMode: ScreenMode = 'world';
/** Day the home screen was drawn for */
let worldDay = '';

const navBar = createNavBar((tab) => {
  playSfx('click', save.muted);
  if (tab === 'today') showToday();
  else if (tab === 'islands') showWorld();
  else if (tab === 'library') void showLibrary();
  else if (tab === 'play') showPlay();
  else openParentMenu();
});
uiEl.after(navBar.element);

const NAV_TAB: Partial<Record<ScreenMode, NavTab | null>> = {
  playing: null,
  today: 'today',
  skills: 'today',
  library: 'library',
  play: 'play',
  minigames: 'play',
  coop: 'play',
  weekly: 'parent',
};

function setScreen(mode: ScreenMode): void {
  screenMode = mode;
  const tab = NAV_TAB[mode];
  navBar.show(tab === undefined ? 'islands' : tab);
}

let currentIsland: IslandData | null = null;
let currentFilter: SubjectFilterId = 'mix';
let currentStage: StageData | null = null;
let currentAge = 7;
let currentIsReview = false;
let currentIsAdventure = false;
/** Set when the run was started from Santa's Christmas Challenge */
let currentSanta: 'quiz' | 'run' | null = null;
let currentIsSubjectPractice = false;
let currentPracticeList: StageData[] | null = null;
let lastResult: StageResult | null = null;
let lastAward: StageAward | null = null;
let lastStageExtras: StagePostExtras | undefined;
let pendingJobNotice = '';
let breakTimerId: number | null = null;
let cancelWaitingBreak = () => {};
let navToken = 0;
/** From a stage start until the runner can draw it; the loading card is up and the last stage stays hidden. */
let stageLoading = false;

function requestParentPin(title: string, onOk: () => void): void {
  const fresh = loadSave();
  if (!fresh.parentPin) {
    activeDialog = openParentPinDialog({
      mode: 'set',
      title,
      onOk: (pin) => {
        save = { ...loadSave(), parentPin: pin };
        saveState(save);
        onOk();
      },
    });
    return;
  }
  activeDialog = openParentPinDialog({
    mode: 'check',
    pin: fresh.parentPin,
    title,
    onOk: () => onOk(),
  });
}

function settleNpcSales(current: SaveState): SaveState {
  const res = processNpcStallBuyers(current);
  for (const s of res.sales) {
    if (s.seller !== current.heroId) {
      updateHeroProfile(s.seller, (p) => creditSaleToHero(p, s.coins));
    }
  }
  return res.save;
}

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

function toggleMute(): boolean {
  save = { ...save, muted: !save.muted };
  saveState(save);
  if (save.muted) stopSpeech();
  else playSfx('click', false);
  syncDocumentPreferences();
  rerenderCurrentMenu();
  return save.muted;
}

function makeUtilities(): UtilityHandlers {
  return {
    save,
    onToggleMute: toggleMute,
    onOpenSettings: () => {
      playSfx('click', save.muted);
      activeDialog = openSettingsDialog({
        muted: save.muted,
        reducedMotion: save.reducedMotion,
        speedMultiplier: save.speedMultiplier,
        onToggleMute: toggleMute,
        onSelectSpeed: setSpeedMultiplier,
        onToggleReducedMotion: () => {
          save = { ...save, reducedMotion: !save.reducedMotion };
          saveState(save);
          playSfx('click', save.muted);
          syncDocumentPreferences();
          return save.reducedMotion;
        },
      });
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
      if (replaceSave(applyImportedSave(parsed), 'replaceDoneTitle', 'replaceDoneBody')) {
        playSfx('victory', save.muted);
      }
    },
    onMerge: (parsed) => {
      save = mergeImportedSave(parsed);
      playSfx('victory', save.muted);
      rerenderCurrentMenu();
      return getCurrentSaveSummary();
    },
  });
}

const noRoomNotice = () => openSaveNotice(`⚠️ ${t('noRoomTitle')}`, t('noRoomBody'));

/** Shows the save after a reset or replace, with an undo; null means it was refused and nothing changed. */
function replaceSave(
  next: SaveState | null,
  title: 'resetDoneTitle' | 'replaceDoneTitle',
  body: 'resetDoneBody' | 'replaceDoneBody'
): boolean {
  if (next) {
    save = next;
    syncDocumentPreferences();
    showWorld();
  }
  activeDialog = next
    ? openSaveNotice(`✓ ${t(title)}`, t(body), undoReset)
    : noRoomNotice();
  return next !== null;
}

function undoReset() {
  const back = undoLastReset();
  if (!back) {
    activeDialog = noRoomNotice();
    return;
  }
  save = back;
  syncDocumentPreferences();
  showWorld();
  activeDialog = openSaveNotice(`✓ ${t('safetyTitle')}`, t('undoDone'));
}

let notSavedTimer: number | null = null;

function handleSaveProblem(kind: SaveProblem) {
  if (kind === 'newer') activeDialog = openNewerSaveDialog();
  else if (kind === 'restored') activeDialog = openSaveNotice(`🛟 ${t('restoredTitle')}`, t('restoredBody'));
  else if (kind === 'damaged') {
    activeDialog = openDamagedDialog({
      onLoadCode: () => openSyncSave(),
      onStartNew: () => replaceDamaged(startAfterDamage()),
    });
  } else notSavedTimer ??= window.setTimeout(showNotSaved, 0); // one action can write several times
}

function replaceDamaged(next: SaveState | null) {
  if (!next) {
    activeDialog = noRoomNotice();
    return;
  }
  save = next;
  syncDocumentPreferences();
  showWorld();
}

/** Puts the screen back to what is really saved, and hands a grown-up a code that still holds the lost change. */
function showNotSaved() {
  // Mid-run only sound and speed are saved; the result at the end of the run tries again
  if (screenMode !== 'playing') {
    const code = exportSaveCode();
    dropUnsaved();
    save = loadSave();
    syncDocumentPreferences();
    showWorld();
    dropUnsaved();
    activeDialog = openNotSavedDialog(code);
  }
  notSavedTimer = null;
}

function rerenderCurrentMenu() {
  if (screenMode === 'world') showWorld();
  else if (screenMode === 'island' && currentIsland) showIsland(currentIsland);
  else if (screenMode === 'today') showToday();
  else if (screenMode === 'santa') showSanta();
  // Changed from the Parent tab: other screens may still show the old progress
  else if (screenMode !== 'playing') showWorld();
}

async function ensureController(): Promise<GameController> {
  if (controller) return controller;
  const { createGameController } = await import('./game/GameController');
  if (controller) return controller; // a second tap or a retry got here first
  controller = createGameController(gameEl, {
    onStageReady: () => {
      stageLoading = false;
      gameEl.classList.remove('is-loading');
      uiEl.querySelector('.loading-card')?.remove();
      activeHud?.root.classList.remove('is-hidden');
    },
    onHudUpdate: (hud: HudState) => {
      activeHud?.updateHud(hud, getIslandRewardCount(hud.age));
    },
    onQuestionShown: (q) => {
      const next = noteShown(save, [q]);
      if (next === save) return;
      save = next;
      saveState(save);
    },
    onGateFeedback: (fb) => {
      activeHud?.updateFeedback(fb);
    },
    onCard: (card, onDone) => {
      const age = currentAge;
      if (card.kind === 'teach') {
        activeDialog = openTeachDialog(card.question.teach!, age, save.muted, onDone);
        return;
      }
      activeDialog = openExplainDialog(
        // Mid-run the short reason is enough; the long one stays in the Review Cove list
        card.kind === 'missed' ? { ...card.record, explain: undefined } : card.record,
        age,
        save.muted,
        onDone,
        card.kind === 'missed'
          ? { title: `💛 ${t('wrongBadge')}`, action: `👍 ${t('gotIt')}` }
          : { title: `🔎 ${t('explainTitle')}`, action: `▶ ${t('reviewTryIt')}` }
      );
    },
    onStageComplete: (res: StageResult) => {
      stopSpeech();
      // Practice and Today's Adventure track Review Cove topics without touching Adventure Mix stars
      let recorded = currentIsSubjectPractice || currentIsAdventure ? { ...res, isReview: true } : res;
      // Santa's questions are not island topics: keep them out of the learning record and the Review Cove
      if (currentSanta === 'quiz') recorded = { ...res, isReview: true, clearedTopicIds: [], missedTopicIds: [] };
      const prevStars = recorded.isReview
        ? 0
        : (loadSave().stageStars[`${recorded.age}-${recorded.stageIndex}`] ?? 0);
      const awarded = awardStage(
        recordStageResult(recorded, currentStage?.questions ?? []),
        recorded,
        prevStars
      );
      const brought = bringHome(awarded.save, res.petFinds ?? 0, localDateKey());
      save = brought.save;
      let stageExtras: StagePostExtras | undefined;
      if (res.won !== false) {
        const today = localDateKey();
        const prevPetId = save.equipped.pet;
        const prevPetLv = prevPetId ? petLevelFromXp(save.pets.growth[prevPetId]?.xp ?? 0).level : 0;
        const matRes = grantStageMaterials(
          save,
          { won: true, stars: res.stars, monstersCleared: res.monstersCleared },
          today
        );
        save = matRes.save;
        const starRes = grantPerfectStarMilestone(save);
        save = starRes.save;
        save = grantStagePetXp(save, true);
        const newPetLv = prevPetId ? petLevelFromXp(save.pets.growth[prevPetId]?.xp ?? 0).level : 0;
        const petLeveledUp =
          prevPetId && newPetLv > prevPetLv
            ? {
                name:
                  save.pets.growth[prevPetId]?.care?.nick ||
                  (ITEM_BY_ID.get(prevPetId)?.name ??
                    save.pets.fused.find((f) => f.id === prevPetId)?.name ??
                    'Buddy'),
                level: newPetLv,
              }
            : undefined;
        const capRes = captureStageMonsterOrBoss(save, res);
        save = capRes.save;
        save = ensureDailyMarketOpen(save);
        save = advanceContractProgress(save, { kind: 'clear_stages', delta: 1 });
        save = settleNpcSales(save);
        stageExtras = {
          materialsGained: brought.material
            ? { ...matRes.gained, [brought.material]: (matRes.gained[brought.material] ?? 0) + 1 }
            : matRes.gained,
          capturedPets: capRes.captured,
          starlightAwarded: starRes.awardedStarlight,
          marketNews: latestHeadline(save),
          petLeveledUp,
          petCoins: brought.coins,
        };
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
      if (currentIsAdventure) save = markSanta(markStep(save, 'run'), 'run');
      if (currentSanta === 'quiz') save = markSanta(save, 'quiz');
      saveState(save);
      if (currentSanta === 'quiz') {
        showSanta([
          `🎉 ${res.correctCount > 0 ? t('santaQuizResult', { correct: res.correctCount, total: res.totalCount }) : t('santaQuizResultNone')}`,
        ]);
        return;
      }
      if (currentIsAdventure) {
        const { checkIn } = awarded.award;
        (currentSanta ? showSanta : showToday)([
          `🎉 ${res.correctCount > 0 ? t('todayRunResult', { correct: res.correctCount }) : t('todayRunResultNone')}`,
          ...(checkIn ? [`📅 ${t('checkInBanner', { days: checkIn.days, coins: checkIn.coins })}`] : []),
          ...(checkIn?.chest ? [`🎁 ${t('checkInChest', { days: checkIn.days, chest: chestName(checkIn.chest) })}`] : []),
        ]);
        return;
      }
      lastResult = res;
      lastAward = awarded.award;
      lastStageExtras = stageExtras;
      controller?.stop();
      gameEl.classList.remove('is-active');
      showPostStage(res, awarded.award, stageExtras);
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
  setScreen('world');
  const today = localDateKey();
  worldDay = today;
  const prevRef = save;
  save = ensureDailyMarketOpen(save);
  save = ensureScheduledJobs(save, today);
  const expired = settleExpiredContracts(save);
  save = expired.save;
  if (expired.returned.length > 0) pendingJobNotice = returnedJobsNotice(expired.returned);
  save = settleNpcSales(save);
  if (save !== prevRef && !saveState(save)) save = prevRef;

  const { element, cleanup } = renderWorldScreen({
    save,
    summaries: DEFAULT_SUMMARIES,
    onSelectIsland: (age) => {
      currentFilter = 'mix';
      void navigateToIsland(age);
    },
    onSelectHero: selectHero,
    next: nextStage(save, DEFAULT_SUMMARIES),
    onContinue: () => void continueAdventure(),
    onOpenRewards: () => showRewards(),
    onOpenTown: () => void showTown(),
    onOpenBossBridge: () => void showCoop('bridgeDash'),
    onStartToday: () => {
      if (adventureSteps(save).run) showToday();
      else void startAdventureRun();
    },
    onOpenSanta: isSantaDay() ? () => showSanta() : undefined,
    jobNotice: pendingJobNotice || undefined,
    onDismissJobNotice: () => {
      pendingJobNotice = '';
      showWorld();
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
    heroXp: perHero((p) => p.xp),
    heroEquipped: getAllHeroEquipped(),
    onOpenTeacherMenu: () => openParentMenu(),
    utilities: makeUtilities(),
  });

  activeCleanup = cleanup;
  uiEl.append(element);
}

function openParentMenu() {
  activeDialog = openTeacherDialog({
    onOpenWeekly: () => void showWeekly(),
    booksWaiting: READERS.map((id) => ({
      name: kidName(id),
      count: waitingBooks(loadHeroProfile(id).library).length,
    })),
    onConfirmBooks: () => confirmBooks(rerenderCurrentMenu),
    onPreviewSanta: () => {
      window.location.search = '?santa=preview';
    },
    teacherUnlockAll: save.teacherUnlockAll,
    parentPin: save.parentPin,
    onUnlockAll: () => {
      save = { ...save, teacherUnlockAll: true };
      saveState(save);
      rerenderCurrentMenu();
    },
    onResetProgress: () => {
      requestParentPin(`🗑️ ${t('teacherResetProgress')}`, () =>
        replaceSave(resetProgress(), 'resetDoneTitle', 'resetDoneBody')
      );
    },
    undoLabel: undoLabel(),
    onUndoReset: () => undoReset(),
    onOpenSafety: () => {
      activeDialog = openSaveSafetyDialog(exportSaveCode);
    },
    onOpenSaveTransfer: () => openSyncSave(),
    onOpenCredits: () => {
      activeDialog = openCreditsDialog(save.heroId);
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
    customCoupons: save.customCoupons.filter((c) => !isGiftCoupon(c.id)),
    disabledCouponIds: [...COUPONS, ...save.customCoupons].map((c) => c.id).filter((id) => isCouponOff(save, id)),
    onToggleCoupon: (couponId) => {
      save = toggleCouponEnabled(save, couponId);
      saveState(save);
    },
    onAddCustomCoupon: (coupon: CustomCouponDef) => {
      save = addCustomCoupon(save, coupon);
      saveState(save);
    },
  });
}

function createLoadingCard(message: string): HTMLElement {
  return el('div', {
    className: 'loading-card crayon-frame',
    attrs: { role: 'status' },
    children: [
      createHeroAvatar(save.heroId, 150, 'marble-art-img', save.equipped),
      el('p', { text: message }),
    ],
  });
}

/** Clears the screen and offers another try, or a refresh when a new version is online. */
function showLoadError(onRetry: () => void, onBack: () => void = showWorld, backLabel?: string) {
  gameEl.classList.remove('is-active');
  clearCurrentScreen();
  if (screenMode === 'playing') setScreen('world');
  uiEl.append(createLoadProblem({ getSave: () => save, onRetry, onBack, backLabel }));
}

/** Loads part of the game behind a loading card. Null: she went somewhere else, or it failed and the retry card is up. */
async function loadOr<T>(
  load: () => Promise<T>,
  onRetry: () => void,
  onBack: () => void = showWorld,
  backLabel?: string
): Promise<T | null> {
  const token = navToken;
  if (!uiEl.querySelector('.loading-card')) uiEl.append(createLoadingCard(t('loadingPage')));
  try {
    const got = await withTimeout(load());
    if (token !== navToken) return null;
    uiEl.querySelector('.loading-card')?.remove();
    return got;
  } catch (err) {
    console.error(err);
    if (token === navToken) showLoadError(onRetry, onBack, backLabel);
    return null;
  }
}

async function navigateToIsland(age: number) {
  clearCurrentScreen();
  uiEl.append(createLoadingCard(t('loadingIsland', { age })));
  const island = await loadOr(() => loadIslandData(age), () => void navigateToIsland(age));
  if (island) showIsland(island);
}

/** The big button on the home screen. */
async function continueAdventure() {
  const next = nextStage(save, DEFAULT_SUMMARIES);
  if (next) await playStage(next, () => void continueAdventure());
}

/** From a button straight into a stage. */
async function playStage(next: { age: number; index: number }, retry: () => void) {
  primeSpeech(save.muted); // still inside the tap; iPad blocks speech that starts later
  clearCurrentScreen();
  uiEl.append(createLoadingCard(t('loadingStage')));
  const island = await loadOr(() => loadIslandData(next.age), retry);
  if (!island) return;
  currentIsland = island;
  currentFilter = 'mix';
  void startRun(island.age, island.stages[next.index], false);
}

function showIsland(island: IslandData) {
  stopSpeech();
  controller?.stop();
  gameEl.classList.remove('is-active');
  clearCurrentScreen();
  setScreen('island');
  currentIsland = island;

  const platinum =
    island.age !== 4 ? getIslandPlatinumStatus(save, island.age, island.stages.length) : undefined;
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
    platinum,
    onClaimPlatinum: () => {
      const claim = claimIslandPlatinumPack(save, island.age, island.stages.length);
      if (!claim) return;
      save = claim.save;
      saveState(save);
      playSfx('victory', save.muted);
      showIsland(island);
      const dlg = openNativeDialog({
        titleId: 'platinum-claim-title',
        titleText: `💎 ${t('platinumDialogTitle', { age: island.age })}`,
        body: [el('p', { className: 'dialog-copy', children: [artText(t('platinumDialogBody', { age: island.age }))] })],
        actions: [
          el('button', {
            className: 'btn btn-primary',
            text: t('close'),
            attrs: { type: 'button' },
            onClick: () => dlg.close(),
          }),
        ],
      });
      activeDialog = dlg;
    },
    utilities: makeUtilities(),
  });

  uiEl.append(element);
}

async function startRun(
  age: number,
  stage: StageData,
  isReview: boolean,
  isSubjectPractice = false,
  practiceList: StageData[] | null = null,
  isAdventure = false,
  santa: typeof currentSanta = null,
  bossOnly = false
) {
  const isIslandStage = !isReview && !isSubjectPractice && !isAdventure && !santa;
  if (isIslandStage && currentIsland?.age === age) stage = fillShortStage(save, currentIsland, stage);
  // Other numbers than last time, on random sides. A Boss retry keeps the questions she has just answered.
  const fresh = (q: QuestionItem) => randomSides(freshNumbers(save, q));
  if (age !== 4 && !bossOnly) stage = { ...stage, questions: stage.questions.map(fresh) };
  stopSpeech();
  primeSpeech(save.muted);
  const hadCard = Boolean(uiEl.querySelector('.loading-card'));
  clearCurrentScreen();
  const token = navToken;
  setScreen('playing');
  currentAge = age;
  currentStage = stage;
  currentIsReview = isReview;
  currentIsAdventure = isAdventure;
  currentSanta = santa;
  currentIsSubjectPractice = isSubjectPractice;
  currentPracticeList = practiceList;

  gameEl.style.backgroundImage = `url(./assets/art/${backdropFor(stage.biome).file}.webp)`;
  gameEl.classList.add('is-active', 'is-loading');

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
  stageLoading = true;
  activeHud.root.classList.add('is-hidden');
  const card = createLoadingCard(t('loadingStage'));
  // Pictures that are already here take a moment: no card then, unless one was up already
  if (!hadCard) card.classList.add('is-late');
  uiEl.append(card);

  const isNew = (q: QuestionItem) => Boolean(q.teach) && !save.learning.topics[q.topicId];
  // Without the linked islands the run still works, with plain Math Boost gates
  const adaptiveLoad =
    isReview || (isAdventure && !santa) || age === 4
      ? null
      : withTimeout(buildAdaptivePool(stage, loadIslandData, (q) => !isNew(q), fresh), 10_000).catch(() => null);

  const failed = () => {
    if (token !== navToken) return;
    controller?.stop();
    showLoadError(() => void startRun(age, stage, isReview, isSubjectPractice, practiceList, isAdventure, santa, bossOnly));
  };
  const ctrl = await withTimeout(ensureController()).catch((err) => {
    console.error(err);
    failed();
    return null;
  });
  if (!ctrl) return;
  const adaptive = await adaptiveLoad;
  if (token !== navToken || screenMode !== 'playing') return;
  ctrl.startStage({
    age,
    stage,
    isReview,
    gentleBoss: isAdventure || santa !== null,
    bossOnly,
    muted: save.muted,
    reducedMotion: save.reducedMotion,
    slowPace: save.speedMultiplier === 1,
    speedMultiplier: save.speedMultiplier,
    heroId: save.heroId,
    loadout: computeLoadout(save),
    adaptive,
    // Practice lists can hold many new topics; two cards per run is the limit
    teachTopicIds: stage.questions.filter(isNew).slice(0, 2).map((q) => q.topicId),
  });
  // The pictures can hang too, and there is no menu on this screen
  if (stageLoading) window.setTimeout(() => stageLoading && failed(), 45_000);
}

function openInRunPause() {
  if (screenMode !== 'playing' || stageLoading) return;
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
      if (currentStage) {
        startRun(
          currentAge,
          currentStage,
          currentIsReview,
          currentIsSubjectPractice,
          currentPracticeList,
          currentIsAdventure,
          currentSanta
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
    exitLabel: currentSanta ? t('santaNav') : currentIsAdventure ? t('navToday') : undefined,
    onExit: () => {
      if (currentSanta) showSanta();
      else if (currentIsAdventure) showToday();
      else if (currentIsland) showIsland(currentIsland);
      else showWorld();
    },
  });
}

function showPostStage(res: StageResult, award: StageAward, stageExtras?: StagePostExtras, allShown = false) {
  clearCurrentScreen();
  setScreen('post');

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
    onRetryBoss: () => {
      if (!currentStage) return;
      void startRun(res.age, currentStage, currentIsReview, currentIsSubjectPractice, currentPracticeList, false, null, true);
    },
    onBackToIsland: () => {
      if (currentIsland) showIsland(currentIsland);
      else showWorld();
    },
    onOpenReviewCove: () => openReviewCoveForCurrentIsland(),
    onOpenMiniGameBreak: () => showMiniGames(undefined, 'island'),
    onOpenRewards: () => showRewards(),
    wishlistReadyName,
    stageExtras,
    allShown,
  });

  activeCleanup = cleanup;
  uiEl.append(element);
}

function heroName(heroId: HeroId): string {
  if (isGuest(heroId)) return GUESTS[heroId].name;
  return heroId === 'marble' ? 'Eggyman' : 'SmartHog';
}

/** Opens the best waiting chest from anywhere (post-stage screen). */
function openNextChest() {
  const offer = chestOffer(save);
  if (!offer) return;
  activeDialog = openChestDialog({
    offer,
    muted: save.muted,
    onTake: (id) => {
      save = takeFromChest(save, offer, id) ?? save;
      saveState(save);
    },
    onWear: (id) => {
      save = equip(save, id);
      saveState(save);
    },
    onClose: () => {
      if (screenMode === 'post' && lastResult && lastAward) showPostStage(lastResult, lastAward, lastStageExtras, true);
    },
  });
}

function showRewards() {
  stopSpeech();
  controller?.stop();
  gameEl.classList.remove('is-active');
  clearCurrentScreen();
  setScreen('rewards');
  playSfx('click', save.muted);
  const { element, cleanup } = renderRewardsScreen({
    getSave: () => save,
    commit: (next) => {
      save = next;
      saveState(save);
    },
    heroName: heroName(save.heroId),
    onBack: () => showWorld(),
  });
  activeCleanup = cleanup;
  uiEl.append(element);
  window.scrollTo(0, 0);
}

async function showFactory() {
  stopSpeech();
  controller?.stop();
  gameEl.classList.remove('is-active');
  clearCurrentScreen();
  setScreen('factory');
  playSfx('click', save.muted);
  const mod = await loadOr(() => import('./economy'), () => void showFactory(), () => void showTown(), t('townTitle'));
  if (!mod) return;
  const { element, cleanup } = mod.renderFactoryScreen({
    getSave: () => save,
    commit: (next) => {
      save = next;
      saveState(save);
    },
    creditHero: (heroId, fn) => updateHeroProfile(heroId, fn),
    onRequestParentPin: requestParentPin,
    onCrafted: (recipeId) => {
      save = rememberWorks(advanceContractProgress(save, { kind: 'craft', targetId: recipeId, delta: 1 }), recipeId);
      saveState(save);
    },
    heroName: heroName(save.heroId),
    onBack: () => void showTown(),
  });
  activeCleanup = cleanup;
  uiEl.append(element);
}

async function showPets() {
  stopSpeech();
  controller?.stop();
  gameEl.classList.remove('is-active');
  clearCurrentScreen();
  setScreen('pets');
  playSfx('click', save.muted);
  const mod = await loadOr(() => import('./economy'), () => void showPets(), () => void showTown(), t('townTitle'));
  if (!mod) return;
  const { element, cleanup } = mod.renderPetsScreen({
    getSave: () => save,
    commit: (next) => {
      save = next;
      saveState(save);
    },
    heroName: heroName(save.heroId),
    pickQuestions: async () => {
      const token = navToken;
      try {
        const questions = (await withTimeout(pickAdventureQuestions(save, loadIslandData))).slice(0, 3);
        save = noteShown(save, questions);
        saveState(save);
        return questions;
      } catch (err) {
        if (token === navToken) showLoadError(() => void showPets(), () => void showTown(), t('townTitle'));
        throw err;
      }
    },
    // Lesson answers go into the same record as Today's Adventure
    recordLesson: (questions, right) => {
      const idsWhere = (ok: boolean) => questions.filter((_, i) => right[i] === ok).map((q) => q.topicId);
      const clearedTopicIds = idsWhere(true);
      save = recordStageResult(
        {
          age: currentIslandAge(save),
          stageIndex: -1,
          isReview: true,
          won: false,
          correctCount: clearedTopicIds.length,
          totalCount: right.length,
          stars: 0,
          clearedTopicIds,
          missedTopicIds: idsWhere(false),
          missedDetails: [],
        },
        questions
      );
    },
    onMeetPet: () => void playStage({ age: currentIslandAge(save), index: 0 }, () => void showPets()),
    onBack: () => void showTown(),
  });
  activeCleanup = cleanup;
  uiEl.append(element);
}

async function showStocks() {
  stopSpeech();
  controller?.stop();
  gameEl.classList.remove('is-active');
  clearCurrentScreen();
  setScreen('stocks');
  playSfx('click', save.muted);
  const mod = await loadOr(() => import('./economy'), () => void showStocks(), () => void showTown(), t('townTitle'));
  if (!mod) return;
  const { element, cleanup } = mod.renderStocksScreen({
    getSave: () => save,
    commit: (next) => {
      save = next;
      saveState(save);
    },
    onRequestParentPin: requestParentPin,
    heroName: heroName(save.heroId),
    onBack: () => void showTown(),
  });
  activeCleanup = cleanup;
  uiEl.append(element);
}

async function showContracts() {
  stopSpeech();
  controller?.stop();
  gameEl.classList.remove('is-active');
  clearCurrentScreen();
  setScreen('contracts');
  playSfx('click', save.muted);
  const mod = await loadOr(() => import('./economy'), () => void showContracts(), () => void showTown(), t('townTitle'));
  if (!mod) return;
  const { element, cleanup } = mod.renderContractsScreen({
    getSave: () => save,
    commit: (next) => {
      save = next;
      saveState(save);
    },
    onRequestParentPin: requestParentPin,
    heroName: heroName(save.heroId),
    onBack: () => void showTown(),
  });
  activeCleanup = cleanup;
  uiEl.append(element);
}

async function showMiniGames(initialGame?: MiniGameId, returnTo: 'world' | 'island' | 'santa' = 'world') {
  stopSpeech();
  controller?.stop();
  gameEl.classList.remove('is-active');
  clearCurrentScreen();
  setScreen('minigames');
  playSfx('click', save.muted);
  const back = () => {
    if (returnTo === 'santa') showSanta();
    else if (returnTo === 'island' && currentIsland) showIsland(currentIsland);
    else showWorld();
  };
  const mod = await loadOr(() => import('./minigames'), () => void showMiniGames(initialGame, returnTo), back);
  if (!mod) return;
  const { element, cleanup } = mod.renderMiniGameHub({
    save,
    heroName: heroName(save.heroId),
    initialGame,
    onAward: (award: MiniGameAward) => {
      const today = localDateKey();
      const win = recordWin(save.miniGames, award);
      const addXp = win.coins > 0 ? WIN_XP : 0;
      const lvBefore = levelFromXp(save.xp).level;
      const lvAfter = levelFromXp(save.xp + addXp).level;
      const chests = [...save.chests];
      for (let lv = lvBefore + 1; lv <= lvAfter; lv++) {
        chests.push(lv % 5 === 0 ? 'gold' : 'silver');
      }
      const log = ensureTodaySummary(save);
      save = {
        ...save,
        coins: save.coins + win.coins,
        xp: save.xp + addXp,
        chests,
        miniGames: win.miniGames,
        todaySummary: {
          ...log,
          miniGamesPlayed: log.miniGamesPlayed + 1,
        },
      };
      save = grantMiniGameMaterials(save, today).save;
      if (win.isNew) save = advanceContractProgress(save, { kind: 'workshop_levels', delta: 1 });
      save = markSanta(save, 'game');
      saveState(save);
      return save;
    },
    backLabel: returnTo === 'santa' ? `🎅 ${t('santaNav')}` : undefined,
    onBack: back,
  });
  activeCleanup = cleanup;
  uiEl.append(element);
  window.scrollTo(0, 0);
}

async function showCoop(startWith?: CoopMode) {
  stopSpeech();
  controller?.stop();
  gameEl.classList.remove('is-active');
  clearCurrentScreen();
  setScreen('coop');
  playSfx('click', save.muted);

  const loaded = await loadOr(
    () =>
      Promise.all([
        import('./coop'),
        // The games also work without the island questions
        Promise.all([6, 7, 8].map(loadIslandData)).catch(() => []),
      ]),
    () => void showCoop(startWith)
  );
  if (!loaded) return;
  const [{ renderCoopHub }, islands] = loaded;
  const questionsPool = islands.flatMap((island) => island.stages.flatMap((stage) => stage.questions));

  const miaSnap = loadHeroProfile('marble');
  const zoeSnap = loadHeroProfile('smarthog');
  const { element, cleanup } = renderCoopHub({
    startWith,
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
      const { log: dailyLog, coins: coinsEach } = solveDaily(fresh.coop.daily[payload.mode], payload.date, payload.slot);
      const xpEach = coinsEach > 0 ? WIN_XP : 0;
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
            factory: grantMiniGameMaterials(profile, today).save.factory,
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
          daily: { ...updated.coop.daily, [payload.mode]: dailyLog },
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
    onSendCheer: sendCheer,
    onBack: () => showWorld(),
  });
  activeCleanup = cleanup;
  uiEl.append(element);
}

/** Leaves whatever is on screen and shows a plain menu page. */
function showMenuPage(mode: ScreenMode, render: () => HTMLElement) {
  stopSpeech();
  controller?.stop();
  gameEl.classList.remove('is-active');
  clearCurrentScreen();
  setScreen(mode);
  uiEl.append(render());
  window.scrollTo(0, 0);
}

const TOWN_HOUSES = { factory: showFactory, pets: showPets, stocks: showStocks, contracts: showContracts };

async function showTown() {
  showMenuPage('town', () => createLoadingCard(t('townTitle')));
  const mod = await loadOr(() => import('./town'), () => void showTown());
  if (!mod) return;
  showMenuPage('town', () =>
    mod.renderTown({
      getSave: () => save,
      commit: (next) => {
        save = next;
        saveState(save);
      },
      notes: townNotes(save),
      onOpen: (house) => void TOWN_HOUSES[house](),
      onBack: () => showWorld(),
    })
  );
}

function showPlay() {
  showMenuPage('play', () =>
    renderPlayScreen({
      save,
      onOpenMiniGames: () => void showMiniGames(),
      onOpenCoop: () => void showCoop(),
      onOpenBossBridge: () => void showCoop('bridgeDash'),
    })
  );
}

async function showWeekly(initialHero = save.heroId) {
  showMenuPage('weekly', () => createLoadingCard(t('weeklyTitle')));
  const profiles = perHero((p) => p);
  const ages = new Set(Object.values(profiles).flatMap((p) => Object.values(p.learning.topics).map((r) => r.age)));
  const loaded = await loadOr(
    () =>
      Promise.all([
        import('./ui/weekly'),
        Promise.all([...ages].filter((age) => age in DEFAULT_SUMMARIES).map(loadIslandData)),
      ]),
    () => void showWeekly(initialHero)
  );
  if (!loaded) return;
  const [{ renderWeeklyScreen }, islands] = loaded;
  const questions = islands.flatMap((island) => island.stages.flatMap((stage) => stage.questions));
  const withVariants = new Set(questions.filter((q) => q.variants).map((q) => q.topicId));
  showMenuPage('weekly', () =>
    renderWeeklyScreen({
      profiles,
      topicNames: new Map(questions.map((q) => [q.topicId, q.topicName ?? q.prompt])),
      hasVariants: (id) => withVariants.has(id),
      lastMergedOn: save.lastMergedOn,
      initialHero,
      muted: save.muted,
      onOpenSheet: (heroId) => void showPracticeSheet(heroId, 'weekly'),
      onBack: () => showWorld(),
    })
  );
}

async function showSkills() {
  showMenuPage('skills', () => createLoadingCard(t('skillsTitle', { name: kidName(save.heroId) })));
  const loaded = await loadOr(
    () => Promise.all([import('./ui/skills'), Promise.all(Object.keys(DEFAULT_SUMMARIES).map((age) => loadIslandData(Number(age))))]),
    () => void showSkills(),
    () => showToday(),
    t('navToday')
  );
  if (!loaded) return;
  const [{ renderSkillsScreen }, islands] = loaded;
  const { element, cleanup } = renderSkillsScreen({
    save,
    islands,
    initialAge: currentIslandAge(save),
    onOpenSheet: () => void showPracticeSheet(save.heroId, 'skills'),
    onBack: () => showToday(),
  });
  showMenuPage('skills', () => element);
  activeCleanup = cleanup;
}

/** Opened from the skill trees or from the weekly report, and goes back there. */
async function showPracticeSheet(heroId: HeroId, from: 'skills' | 'weekly') {
  showMenuPage(from, () => createLoadingCard(t('sheetTitle')));
  const back = () => void (from === 'skills' ? showSkills() : showWeekly(heroId));
  const loaded = await loadOr(
    () =>
      Promise.all([
        import('./ui/worksheet'),
        pickPracticeSheet(heroId === save.heroId ? save : loadHeroProfile(heroId), loadIslandData),
      ]),
    () => void showPracticeSheet(heroId, from),
    back,
    t('back')
  );
  if (!loaded) return;
  const [{ renderWorksheet }, sheet] = loaded;
  if (heroId === save.heroId) {
    save = noteShown(save, sheet.questions);
    saveState(save);
  } else updateHeroProfile(heroId, (p) => noteShown(p, sheet.questions));
  showMenuPage(from, () => renderWorksheet({ name: kidName(heroId), sheet, muted: save.muted, onBack: back }));
}

/** Today's Adventure: a short run, a little reading, one look back. Steps can be done in any order. */
function showToday(message: string[] = []) {
  showMenuPage('today', () =>
    renderTodayScreen({
      save,
      bookTitle: pickAdventureBook(save.library).title,
      message,
      onSelectHero: selectHero,
      onRun: () => void startAdventureRun(),
      onRead: () => void openAdventureReader(),
      onOwnBook: () => finishStep('read'),
      onSeeAnswer: () => void lookBack('see'),
      onTell: () => void lookBack('tell'),
      onOpenSkills: () => void showSkills(),
      onOpenLog: () => {
        activeDialog = openTodaySummaryDialog({
          heroId: save.heroId,
          equipped: save.equipped,
          summary: ensureTodaySummary(save),
        });
      },
    })
  );
}

/** Santa's Christmas Challenge. Once all tasks are ticked the same page shows the Mystery Prize. */
function showSanta(message: string[] = []) {
  showMenuPage('santa', () => {
    const screen = renderSantaScreen({
      save,
      sisterDone: santaDone(loadHeroProfile(sisterOf(save.heroId))).length,
      message,
      onSelectHero: selectHero,
      onStep: startSantaStep,
      onSkip: (step) => {
        save = markSanta(save, step);
        saveState(save);
        showSanta();
      },
      onLeavePreview: () => {
        window.location.search = '';
      },
      onBack: () => showWorld(),
    });
    if (santaDone(save).length === SANTA_STEPS.length) playSfx('victory', save.muted);
    return screen;
  });
}

function startSantaStep(step: SantaStep) {
  if (step === 'quiz') void startSantaQuiz();
  else if (step === 'run') void startAdventureRun('run');
  else if (step === 'read') void openAdventureReader(true);
  else void showMiniGames(undefined, 'santa');
}

async function startSantaQuiz() {
  primeSpeech(save.muted); // still inside the tap; iPad blocks speech that starts later
  clearCurrentScreen();
  uiEl.append(createLoadingCard(t('loadingStage')));
  const mod = await loadOr(
    async () => (await import('./data/santa.json')) as unknown as { default: QuestionItem[] },
    () => void startSantaQuiz(),
    () => showSanta(),
    t('santaNav')
  );
  if (!mod) return;
  const stage: StageData = { index: 0, title: t('santaStepQuiz'), subject: 'Mixed', biome: 'crystal', questions: mod.default };
  void startRun(7, stage, false, false, null, false, 'quiz');
}

function finishStep(step: AdventureStep, message: string[] = []) {
  save = markStep(save, step);
  saveState(save);
  showToday(message);
}

async function startAdventureRun(santa: 'run' | null = null) {
  primeSpeech(save.muted); // still inside the tap; iPad blocks speech that starts later
  clearCurrentScreen();
  uiEl.append(createLoadingCard(t('loadingStage')));
  const questions = await loadOr(
    () => pickAdventureQuestions(save, loadIslandData),
    () => void startAdventureRun(santa),
    () => (santa ? showSanta() : showToday()),
    t(santa ? 'santaNav' : 'navToday')
  );
  if (!questions) return;
  const stage: StageData = { index: 0, title: t('todayStageTitle'), subject: 'Mixed', biome: 'meadow', questions };
  void startRun(currentIslandAge(save), stage, false, false, null, true, santa);
}

async function openAdventureReader(santa = false) {
  const book = pickAdventureBook(save.library);
  showMenuPage('today', () => createLoadingCard(t('libraryOpening')));
  const loaded = await loadOr(
    () => Promise.all([import('./library/reader'), book.load!()]),
    () => void openAdventureReader(santa),
    () => (santa ? showSanta() : showToday()),
    t(santa ? 'santaNav' : 'navToday')
  );
  if (!loaded) return;
  const [{ renderReader }, { default: text }] = loaded;
  clearCurrentScreen();
  const reader = renderReader({
    book,
    text,
    getLibrary: () => save.library,
    update: updateLibrary,
    muted: save.muted,
    closeLabel: (seconds) =>
      santa
        ? `${seconds >= SANTA_READ_SECONDS ? '✅' : '←'} ${t('santaNav')}`
        : `${seconds >= READ_STEP_SECONDS ? '✅' : '←'} ${t('navToday')}`,
    onClose: () => (santa ? showSanta() : showToday()),
    onFinish: () => {
      updateLibrary((lib) => moveBook(lib, book.id, 'done'));
      if (santa) showSanta();
      else finishStep('read', [`🏅 ${t('todayCertificateReady', { title: book.title })}`]);
    },
  });
  activeCleanup = reader.cleanup;
  uiEl.append(reader.element);
}

async function lookBack(kind: 'see' | 'tell') {
  const token = navToken;
  const heroId = save.heroId;
  const sister = kidName(sisterOf(heroId));
  const found = await loadOr(
    () => pickLookBack(save, loadIslandData),
    () => void lookBack(kind),
    () => showToday(),
    t('navToday')
  );
  if (!found) return;
  const { missed, learned } = found;
  if (learned.length === 0 && !missed) showToday([t('todayNoAnswers')]);
  else if (kind === 'see') {
    if (!missed) showToday([t('todayNoMissed', { sister })]);
    else {
      activeDialog = openExplainDialog(questionToRecord(missed), missed.age ?? 7, save.muted, () => {
        // Leaving by another route also closes the card; only a normal close counts
        if (token === navToken) finishStep('share');
      });
    }
  } else if (learned.length === 0) showToday([t('todayNoAnswers')]);
  else {
    activeDialog = openTellDialog({
      sister,
      sentences: learned,
      onPick: (sentence) => {
        sendCheer(heroId, sisterOf(heroId), '💡', sentence);
        finishStep('share', [`💌 ${t('todayTold', { sister })}`]);
      },
    });
  }
}

function sendCheer(from: HeroId, to: HeroId, sticker: string, message: string) {
  const fresh = loadSave();
  const cheers = [...fresh.coop.cheers, { from, to, sticker, message, date: localDateKey(), seen: false }].slice(-30);
  save = { ...fresh, coop: { ...fresh.coop, cheers } };
  saveState(save);
  return save.coop;
}

function updateLibrary(change: (lib: LibraryProgress) => LibraryProgress) {
  save = markSantaReading({ ...save, library: change(save.library) });
  saveState(save);
}

const READERS = ['marble', 'smarthog'] as const;

/** PIN first. The answers go to each girl's own record; `onClose` redraws the screen underneath. */
function confirmBooks(onClose: () => void) {
  requestParentPin(`🔑 ${t('confirmOpen')}`, () => {
    const again = () => {
      showWorld();
      confirmBooks(rerenderCurrentMenu);
    };
    void loadOr(() => import('./library/confirm'), again).then((mod) => {
      if (!mod) return;
      activeDialog = mod.openConfirmBooksDialog({
        libraries: READERS.map((heroId) => ({ heroId, library: loadHeroProfile(heroId).library })),
        onAnswer: (heroId, bookId, finished) => {
          updateHeroProfile(heroId, (p) => ({ ...p, library: answerWaitingBook(p.library, bookId, finished) }));
          save = loadSave();
        },
        onClose,
      });
    });
  });
}

async function showLibrary() {
  stopSpeech();
  controller?.stop();
  gameEl.classList.remove('is-active');
  clearCurrentScreen();
  setScreen('library');
  const mod = await loadOr(() => import('./library'), () => void showLibrary());
  if (!mod) return;
  const { element, cleanup } = mod.renderLibrary({
    getSave: () => save,
    update: updateLibrary,
    heroEquipped: getAllHeroEquipped(),
    onPickReader: (heroId) => {
      save = switchHero(save, heroId);
      syncDocumentPreferences();
    },
    onRequestParentPin: requestParentPin,
    onConfirmBooks: confirmBooks,
    onBack: () => showWorld(),
  });
  activeCleanup = cleanup;
  uiEl.append(element);
}

/** A run, its pause card, a co-op game or any open card: the rest reminder waits until it is over. */
function isInTheMiddle(): boolean {
  return screenMode === 'playing' || document.querySelector('dialog[open], .ch-overlay, .coop-game') !== null;
}

function scheduleBreakReminder() {
  if (breakTimerId !== null) window.clearTimeout(breakTimerId);
  cancelWaitingBreak();
  const goalMin = save.sessionGoalMin || 25;
  breakTimerId = window.setTimeout(() => {
    cancelWaitingBreak = whenFree(isInTheMiddle, () => {
      activeDialog = openBreakReminderDialog({
        heroId: save.heroId,
        sessionGoalMin: goalMin,
        todaySummary: ensureTodaySummary(save),
        onContinue: () => scheduleBreakReminder(),
        onRest: () => {
          showWorld();
          scheduleBreakReminder();
        },
      });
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

// An iPad left open overnight still shows yesterday's home screen
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && screenMode === 'world' && worldDay !== localDateKey() && !activeDialog?.isOpen()) showWorld();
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
if (SANTA_PREVIEW) showSanta();
else showWorld();
watchSaveProblems(handleSaveProblem);
// Asks the browser not to clear the save by itself; it may say no
void navigator.storage?.persist?.().catch(() => {});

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
