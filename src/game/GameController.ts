import Phaser from 'phaser';
import type { Loadout } from '../rewards';
import type {
  HeroId,
  MissedAnswerRecord,
  QuestionItem,
  SpeedMultiplier,
  StageData,
  StageResult,
} from '../types';
import type { AdaptivePool, BonusKind } from './adaptive';
import { recordMathBoostAnswer } from './mathBoost';
import { RENDER_SCALE, RunnerScene, type RunState } from './RunnerScene';

export type RewardKind = 'squad' | 'giant' | 'hp' | 'power' | 'weapon';

export interface UpgradeNotice {
  seq: number;
  kind: RewardKind;
  before: string;
  after: string;
  title: string;
}

export interface HudState {
  phase: 'idle' | 'running' | 'boss' | 'complete';
  age: number;
  stageTitle: string;
  gateIndex: number;
  totalGates: number;
  gateResults: Array<'pending' | 'correct' | 'wrong' | 'gentle'>;
  prompt: string;
  questionSubject?: string;
  leftOption?: string;
  rightOption?: string;
  /** Undefined when no recorded clip matches the options on screen */
  topicId?: string;
  /** Island the question comes from */
  questionAge?: number;
  bonusKind?: BonusKind;
  /** A twist on the road or a Boss move is announced or going on; `prompt` says what to do */
  cue?: { icon: string; title: string };
  /** The Boss has shields (islands with chapters): it does not walk closer */
  shieldBoss?: boolean;
  /** A sign or the finish passes through the corner of the loadout card */
  signOnRoad?: boolean;
  sparkPower: number;
  squadCount: number;
  wandLevel: number;
  hp: number;
  maxHp: number;
  sizeLevel: number;
  powerPercent: number;
  combo: number;
  monstersCleared: number;
  nextRewardKind?: RewardKind;
  nextRewardAmount?: number;
  isMathBonus: boolean;
  /** Her very first question: `side` = where to tap, `answer` = what to run through. `moved`: she has done it once */
  coach?: { step: 'side' | 'answer'; moved: boolean };
  bossHp: number;
  bossMaxHp: number;
  bossLevel: number;
  bossName: string;
  bossEnraged: boolean;
  bossWarning: boolean;
  bossZ?: number;
  bossDanger?: number;
  wrongCount?: number;
  lastUpgrade?: UpgradeNotice;
  speedMultiplier: SpeedMultiplier;
  heroId: HeroId;
  isIsland4: boolean;
}

export interface GateFeedback {
  kind: 'correct' | 'wrong' | 'gentle' | 'bossIntro' | 'bossFriend';
  badge: string;
  message: string;
  rewardText?: string;
  targetSide?: 'left' | 'right';
}

/** A card that stops the run until the child closes it. */
export type RunCard =
  | { kind: 'teach'; question: QuestionItem }
  | { kind: 'puzzle'; question: QuestionItem }
  | { kind: 'solution' | 'missed'; record: MissedAnswerRecord };

export interface GameCallbacks {
  /** Must call `onDone` once the card is closed; a puzzle card says whether it was solved */
  onCard(card: RunCard, onDone: (solved?: boolean) => void): void;
  /** The backdrop and the road can be drawn: take the loading card down. Comes before the first card. */
  onStageReady(): void;
  onHudUpdate(hud: HudState): void;
  /** A question gate or Boss door came up */
  onQuestionShown?(q: QuestionItem): void;
  /** A question gate was answered; `state` is how the run stands right after it. Boss doors and number gates do not count. */
  onAnswer?(q: QuestionItem, ok: boolean, isBonus: boolean, state: RunState): void;
  onGateFeedback(fb: GateFeedback | null): void;
  /** The Boss is beaten (not when it flew home). `skip` ends the cheer, which else ends by itself. */
  onBossBeaten?(boss: { name: string; art: string; correct: number; total: number }, skip: () => void): void;
  onStageComplete(res: StageResult): void;
}

export interface StartStageOptions {
  age: number;
  stage: StageData;
  isReview: boolean;
  /** The Boss never gets Storm Armor (Today's Adventure; Review Cove always has this) */
  gentleBoss?: boolean;
  muted: boolean;
  reducedMotion: boolean;
  slowPace?: boolean;
  speedMultiplier?: SpeedMultiplier;
  heroId?: HeroId;
  loadout?: Loadout;
  /** Fight only the Boss again, with the answers and upgrades of the run that was just lost */
  bossOnly?: boolean;
  /** Go on after the answer this state was taken at */
  goOn?: RunState;
  /** Helper / Challenge questions; null keeps plain Math Boost gates */
  adaptive?: AdaptivePool | null;
  /** This hero has never cleared a stage: the first question shows how to move */
  firstRun?: boolean;
  /** Topics whose teach card is shown before their gate */
  teachTopicIds?: string[];
}

export interface GameController {
  startStage(opts: StartStageOptions): void;
  setPaused(paused: boolean): void;
  setSettings(opts: {
    muted?: boolean;
    reducedMotion?: boolean;
    slowPace?: boolean;
    speedMultiplier?: SpeedMultiplier;
    heroId?: HeroId;
  }): void;
  stop(): void;
  destroy(): void;
}

export function createGameController(
  container: HTMLElement,
  callbacks: GameCallbacks
): GameController {
  const scene = new RunnerScene({
    ...callbacks,
    onGateFeedback(fb) {
      // Math gates are told apart by badge; check-adaptive.mjs guards these texts.
      if (fb?.badge === '⚡ Super Boost!') recordMathBoostAnswer(true);
      else if (fb?.badge === '⚡ Boost!' || fb?.badge === 'Maths Gate') recordMathBoostAnswer(false);
      callbacks.onGateFeedback(fb);
    },
  });
  // Phaser sizes its canvas to the parent in CSS pixels, which is blurry on a 2x iPad. A parent
  // RENDER_SCALE times too big gives it that many more pixels; the canvas is then shrunk back.
  // (Shrink the canvas, not the parent: Phaser measures the parent after its CSS transform.)
  const host = document.createElement('div');
  host.style.cssText = `width:${RENDER_SCALE * 100}%;height:${RENDER_SCALE * 100}%;--shrink:${1 / RENDER_SCALE}`;
  container.append(host);

  // ponytail: Phaser.CANVAS avoids heavy WebGL shader startup and stays silky 60fps on iPads
  const game = new Phaser.Game({
    type: Phaser.CANVAS,
    parent: host,
    width: host.clientWidth || window.innerWidth || 960,
    height: host.clientHeight || window.innerHeight || 640,
    transparent: true, // #game-root shows the stage's backdrop until the scene draws its own
    antialias: true,
    roundPixels: false,
    audio: { noAudio: true },
    scale: {
      mode: Phaser.Scale.RESIZE,
      autoCenter: Phaser.Scale.NO_CENTER,
    },
    scene: [scene],
  });

  return {
    startStage(opts) {
      scene.startStage(opts);
    },
    setPaused(paused) {
      scene.setPaused(paused);
    },
    setSettings(opts) {
      scene.setSettings(opts);
    },
    stop() {
      scene.stopRun();
    },
    destroy() {
      scene.cleanup();
      game.destroy(true);
      host.remove();
    },
  };
}
