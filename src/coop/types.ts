import type { CoopProgress, Equipped, HeroId, QuestionItem } from '../types';

export interface CoopHeroSnapshot {
  heroId: HeroId;
  name: string;
  equipped: Equipped;
  level: number;
}

export type CoopMode = 'bridgeDash' | 'picnicExpress';

export interface CoopCompletePayload {
  mode: CoopMode;
  sisterStarsEarned: number;
  coinsEach: number;
  xpEach: number;
  teamComboMax: number;
  summaryLine: string;
}

export interface CoopHubOptions {
  mia: CoopHeroSnapshot;
  zoe: CoopHeroSnapshot;
  coop: CoopProgress;
  muted: boolean;
  reducedMotion: boolean;
  questionsPool: QuestionItem[];
  onComplete: (payload: CoopCompletePayload) => CoopProgress;
  onClaimTeamChest: () => { claimed: boolean; coop: CoopProgress };
  onSendCheer: (from: HeroId, to: HeroId, sticker: string, message: string) => CoopProgress;
  onBack: () => void;
}

/** What a finished co-op game reports back to the hub (rewards are decided by the hub). */
export type CoopGameResult = Omit<CoopCompletePayload, 'coinsEach' | 'xpEach'>;

export interface CoopGameOptions {
  mia: CoopHeroSnapshot;
  zoe: CoopHeroSnapshot;
  muted: boolean;
  reducedMotion: boolean;
  questionsPool: QuestionItem[];
  onFinish: (result: CoopGameResult) => void;
  onExit: () => void;
}

export interface CoopView {
  element: HTMLElement;
  cleanup: () => void;
}

export type Sister = 'mia' | 'zoe';
