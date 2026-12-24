import { playSfx } from '../audio';
import { t } from '../i18n';
import { secondsToday } from '../library/progress';
import { SANTA_READ_SECONDS, SANTA_STEPS, santaDone } from '../santa';
import { SANTA_PREVIEW } from '../storage';
import type { HeroId, SantaStep, SaveState } from '../types';
import { createHeroAvatar, el, kidName, sisterOf } from './dom';
import { createHeroPicker } from './screens';

const STEP_TEXT = {
  quiz: { icon: '🎄', title: 'santaStepQuiz', sub: 'santaStepQuizSub', button: 'santaStepQuizBtn' },
  run: { icon: '🏃', title: 'santaStepRun', sub: 'santaStepRunSub', button: 'todayRunBtn' },
  read: { icon: '📖', title: 'santaStepRead', sub: 'santaStepReadSub', button: 'santaStepReadBtn' },
  game: { icon: '🧩', title: 'santaStepGame', sub: 'santaStepGameSub', button: 'santaStepGameBtn' },
} as const;

const button = (className: string, text: string, muted: boolean, onClick: () => void) =>
  el('button', {
    className: `btn ${className}`,
    text,
    attrs: { type: 'button' },
    onClick: () => {
      playSfx('click', muted);
      onClick();
    },
  });

/** Home-screen entry, shown on Christmas Day only. */
export function createSantaCard(save: SaveState, onOpen: () => void): HTMLElement {
  const count = santaDone(save).length;
  const allDone = count === SANTA_STEPS.length;
  return el('section', {
    className: 'today-card santa-card',
    children: [
      el('span', { className: 'santa-card-face', text: '🎅', attrs: { 'aria-hidden': 'true' } }),
      el('div', {
        className: 'today-card-copy',
        children: [
          el('h2', { text: t('santaTitle') }),
          el('p', { text: allDone ? t('santaCardDone') : t('santaCardSub', { name: kidName(save.heroId), done: count }) }),
        ],
      }),
      button(
        'btn-primary today-start',
        allDone ? `🎁 ${t('santaSeePrize')}` : `▶ ${t(count > 0 ? 'todayKeepGoing' : 'todayStart')}`,
        save.muted,
        onOpen
      ),
    ],
  });
}

/** Falling snow and gifts. With calm motion they stay still. */
function createSnow(): HTMLElement {
  return el('div', {
    className: 'santa-snow',
    attrs: { 'aria-hidden': 'true' },
    children: Array.from({ length: 26 }, (_, i) => {
      const flake = el('span', { text: i % 5 === 0 ? '🎁' : '❄️' });
      flake.style.left = `${(i * 37) % 97}%`;
      flake.style.top = `${(i * 23) % 90}%`;
      flake.style.fontSize = `${1.2 + (i % 4) * 0.4}rem`;
      flake.style.setProperty('--fall-time', `${7 + (i % 5)}s`);
      flake.style.setProperty('--fall-delay', `${-(i * 1.3)}s`);
      return flake;
    }),
  });
}

export function renderSantaScreen(opts: {
  save: SaveState;
  sisterDone: number;
  message: string[];
  onSelectHero: (heroId: HeroId) => void;
  onStep: (step: SantaStep) => void;
  /** Preview only: tick a task without playing it */
  onSkip: (step: SantaStep) => void;
  onLeavePreview: () => void;
  onBack: () => void;
}): HTMLElement {
  const { save } = opts;
  const name = kidName(save.heroId);
  const done = santaDone(save);
  const next = SANTA_STEPS.find((s) => !done.includes(s));
  const minutes = Math.min(SANTA_READ_SECONDS / 60, Math.floor(secondsToday(save.library) / 60));

  const prize = el('section', {
    className: 'santa-prize',
    attrs: { role: 'status' },
    children: [
      el('p', { className: 'santa-prize-art', text: '🎅🎁🎄', attrs: { 'aria-hidden': 'true' } }),
      el('h2', { text: t('santaPrizeTitle', { name }) }),
      el('p', { className: 'santa-prize-lead', text: t('santaPrizeLead') }),
      el('p', { className: 'santa-prize-go', text: t('santaPrizeGo') }),
    ],
  });

  const steps = el('ol', {
    className: 'today-steps',
    children: SANTA_STEPS.map((id) => {
      const text = STEP_TEXT[id];
      const isDone = done.includes(id);
      return el('li', {
        className: `today-step${isDone ? ' is-done' : id === next ? ' is-next' : ''}`,
        children: [
          el('span', { className: 'today-step-icon', text: isDone ? '✅' : text.icon, attrs: { 'aria-hidden': 'true' } }),
          el('div', {
            className: 'today-step-copy',
            children: [
              el('h2', { text: t(text.title) }),
              el('p', { text: isDone ? t('todayStepDone') : t(text.sub, { min: minutes }) }),
            ],
          }),
          isDone
            ? null
            : el('div', {
                className: 'today-step-actions',
                children: [
                  button(id === next ? 'btn-primary' : 'btn-secondary', `▶ ${t(text.button)}`, save.muted, () => opts.onStep(id)),
                  SANTA_PREVIEW ? button('btn-ghost', t('santaPreviewSkip'), save.muted, () => opts.onSkip(id)) : null,
                ],
              }),
        ],
      });
    }),
  });

  return el('main', {
    className: 'screen screen-today screen-santa',
    children: [
      next ? null : createSnow(),
      SANTA_PREVIEW
        ? el('div', {
            className: 'today-message santa-preview',
            children: [
              el('p', { text: t('santaPreviewNote') }),
              button('btn-secondary', t('santaPreviewLeave'), save.muted, opts.onLeavePreview),
            ],
          })
        : null,
      el('header', {
        className: 'today-head santa-head',
        children: [
          createHeroAvatar(save.heroId, 88, 'marble-art-img', save.equipped),
          el('div', {
            children: [el('h1', { text: `🎅 ${t('santaTitle')}` }), el('p', { text: next ? t('santaSub', { name }) : t('santaCardDone') })],
          }),
          createHeroPicker(save.heroId, opts.onSelectHero),
        ],
      }),
      next ? null : prize,
      opts.message.length
        ? el('div', {
            className: 'today-message',
            attrs: { role: 'status' },
            children: opts.message.map((text) => el('p', { text })),
          })
        : null,
      steps,
      el('footer', {
        className: 'today-foot',
        children: [
          el('strong', {
            text: `💛 ${t('santaSister', { sister: kidName(sisterOf(save.heroId)), done: opts.sisterDone })}`,
          }),
          button('btn-ghost', `🏝️ ${t('backToMap')}`, save.muted, opts.onBack),
        ],
      }),
    ],
  });
}
