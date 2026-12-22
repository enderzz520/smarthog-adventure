/// <reference types="vite/client" />
import './style.css';
import { playSfx, speakQuestion, stopSpeech } from './audio';
import { createGameController, type GameController, type HudState } from './game/GameController';
import { t } from './i18n';
import { addSticker, allHeroXp, loadSave, recordStageResult, resetProgress, saveState, switchHero } from './storage';
import { awardStage, computeLoadout, equip, openChest, ITEM_BY_ID, type StageAward } from './rewards';
import { openChestDialog, openParentPinDialog, renderRewardsScreen } from './ui/rewards';
import type {
  HeroId,
  IslandData,
  MissedAnswerRecord,
  QuestionItem,
  SaveState,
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
  openStickerBookDialog,
  openTeacherDialog,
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

const BREAK_REMINDER_MS = 25 * 60 * 1000;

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

type ScreenMode = 'world' | 'island' | 'playing' | 'post' | 'rewards';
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
  };
}

function rerenderCurrentMenu() {
  if (screenMode === 'world') showWorld();
  else if (screenMode === 'island' && currentIsland) showIsland(currentIsland);
}

function ensureController(): GameController {
  if (controller) return controller;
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
    heroXp: allHeroXp(),
    onOpenTeacherMenu: () => {
      activeDialog = openTeacherDialog({
        teacherUnlockAll: save.teacherUnlockAll,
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
      });
    },
    utilities: makeUtilities(),
  });

  activeCleanup = cleanup;
  uiEl.append(element);
}

async function navigateToIsland(age: number) {
  clearCurrentScreen();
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
    showIsland(island);
  } catch (err) {
    console.error(err);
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

function startRun(
  age: number,
  stage: StageData,
  isReview: boolean,
  isSubjectPractice = false,
  practiceList: StageData[] | null = null
) {
  stopSpeech();
  clearCurrentScreen();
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

  const ctrl = ensureController();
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

function scheduleBreakReminder() {
  if (breakTimerId !== null) window.clearTimeout(breakTimerId);
  breakTimerId = window.setTimeout(() => {
    const wasPlaying = screenMode === 'playing';
    if (wasPlaying) {
      controller?.setPaused(true);
      stopSpeech();
    }
    activeDialog = openBreakReminderDialog({
      heroId: save.heroId,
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
  }, BREAK_REMINDER_MS);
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

const bgUrl = new URL(ART_ASSETS.backdrop, document.baseURI).href;
document.documentElement.style.setProperty('--art-bg-url', `url("${bgUrl}")`);
syncDocumentPreferences();
scheduleBreakReminder();
showWorld();
