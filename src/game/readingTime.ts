import type { QuestionItem } from '../types';

type Words = Pick<QuestionItem, 'prompt' | 'left' | 'right'>;

/** Up to this many words, question and both answers together, a gate takes as long as ever */
const SHORT_WORDS = 9;
const SEC_PER_WORD = 0.3;
const MAX_SEC = 2;
/** All the questions of one stage together get at most this much; more is shared out in proportion */
const MAX_STAGE_SEC = 10;

export const wordCount = (q: Words): number => `${q.prompt} ${q.left} ${q.right}`.trim().split(/\s+/).length;

const wanted = (q: Words): number => Math.min(MAX_SEC, Math.max(0, wordCount(q) - SHORT_WORDS) * SEC_PER_WORD);

/** Extra seconds a wordy question glides at the faster speeds. */
export function readingSec(q: Words, stage: Words[]): number {
  const total = stage.reduce((sum, other) => sum + wanted(other), 0);
  return wanted(q) * Math.min(1, MAX_STAGE_SEC / Math.max(total, 1));
}
