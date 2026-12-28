import type { CoopMode, CoopProgress, Equipped, HeroId, QuestionItem } from '../types';

export interface CoopHeroSnapshot {
  heroId: HeroId;
  name: string;
  equipped: Equipped;
  /** The pet as it has grown, and its size: as in the island runs. Looks only. */
  petId?: string;
  petScale: number;
  level: number;
}

export type { CoopMode };

export interface CoopCompletePayload {
  mode: CoopMode;
  /** Day of the puzzle, and which of the day's three it was: 0 main, 1 and 2 the harder extras */
  date: string;
  slot: number;
  sisterStarsEarned: number;
  coinsEach: number;
  xpEach: number;
  teamComboMax: number;
  summaryLine: string;
}

export interface CoopHubOptions {
  /** Opens the day's games of this kind straight away */
  startWith?: CoopMode;
  mia: CoopHeroSnapshot;
  zoe: CoopHeroSnapshot;
  coop: CoopProgress;
  muted: boolean;
  reducedMotion: boolean;
  /** Every question of islands 6, 7 and 8, in the order of the islands */
  questionsPool: QuestionItem[];
  onComplete: (payload: CoopCompletePayload) => CoopProgress;
  onClaimTeamChest: () => { claimed: boolean; coop: CoopProgress };
  onSendCheer: (from: HeroId, to: HeroId, sticker: string, message: string) => CoopProgress;
  /** Name of the page `onBack` goes to */
  backLabel: string;
  onBack: () => void;
}

/** What a finished co-op game reports back to the hub (rewards are decided by the hub). */
export type CoopGameResult = Omit<CoopCompletePayload, 'date' | 'slot' | 'coinsEach' | 'xpEach'>;

export interface CoopGameOptions {
  mia: CoopHeroSnapshot;
  zoe: CoopHeroSnapshot;
  muted: boolean;
  reducedMotion: boolean;
  questionsPool: QuestionItem[];
  date: string;
  slot: number;
  /** How often this puzzle was started before, since the hub was opened */
  replay: number;
  onFinish: (result: CoopGameResult) => void;
  onExit: () => void;
}

export interface CoopView {
  element: HTMLElement;
  cleanup: () => void;
}

export type Sister = 'mia' | 'zoe';
