import Phaser from 'phaser';
import type { Loadout } from '../rewards';
import type { HeroId, SpeedMultiplier, StageData, StageResult } from '../types';
import { RunnerScene } from './RunnerScene';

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
  topicId?: string;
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

export interface GameCallbacks {
  onHudUpdate(hud: HudState): void;
  onGateFeedback(fb: GateFeedback | null): void;
  onStageComplete(res: StageResult): void;
}

export interface StartStageOptions {
  age: number;
  stage: StageData;
  isReview: boolean;
  muted: boolean;
  reducedMotion: boolean;
  slowPace?: boolean;
  speedMultiplier?: SpeedMultiplier;
  heroId?: HeroId;
  loadout?: Loadout;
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
  const scene = new RunnerScene(callbacks);

  // ponytail: Phaser.CANVAS avoids heavy WebGL shader startup and stays silky 60fps on iPads
  const game = new Phaser.Game({
    type: Phaser.CANVAS,
    parent: container,
    width: container.clientWidth || window.innerWidth || 960,
    height: container.clientHeight || window.innerHeight || 640,
    backgroundColor: '#38bdf8',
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
    },
  };
}
