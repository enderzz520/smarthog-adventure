import { playSfx } from '../audio';
import { t } from '../i18n';
import { adventureSteps } from '../today';
import type { AdventureStep, HeroId, SaveState } from '../types';
import { createHeroAvatar, el, kidName, sisterOf } from './dom';
import { openNativeDialog, type DialogHandle } from './dialogs';
import { createHeroPicker } from './screens';

const STEPS = [
  { id: 'run', icon: '🏃', key: 'todayStepRun' },
  { id: 'read', icon: '📖', key: 'todayStepRead' },
  { id: 'share', icon: '💬', key: 'todayStepShare' },
] as const;

/** Home-screen entry: one tap starts the run, or goes on with the next step. */
export function createTodayCard(save: SaveState, onStart: () => void): HTMLElement {
  const done = adventureSteps(save);
  const allDone = STEPS.every((s) => done[s.id]);
  return el('section', {
    className: `today-card${allDone ? ' is-done' : ''}`,
    children: [
      el('div', {
        className: 'today-card-copy',
        children: [
          el('h2', { text: `🌞 ${t('todayTitle', { name: kidName(save.heroId) })}` }),
          el('p', { text: t(allDone ? 'todayAllDone' : 'todaySub') }),
          el('ul', {
            className: 'today-ticks',
            children: STEPS.map((s) =>
              el('li', {
                className: done[s.id] ? 'is-done' : '',
                text: `${done[s.id] ? '✅' : s.icon} ${t(s.key)}`,
              })
            ),
          }),
        ],
      }),
      allDone
        ? null
        : el('button', {
            className: 'btn btn-primary today-start',
            text: `▶ ${t(STEPS.some((s) => done[s.id]) ? 'todayKeepGoing' : 'todayStart')}`,
            attrs: { type: 'button' },
            onClick: () => {
              playSfx('click', save.muted);
              onStart();
            },
          }),
    ],
  });
}

export function renderTodayScreen(opts: {
  save: SaveState;
  bookTitle: string;
  message: string[];
  onSelectHero: (heroId: HeroId) => void;
  onRun: () => void;
  onRead: () => void;
  onOwnBook: () => void;
  onSeeAnswer: () => void;
  onTell: () => void;
  onOpenLog: () => void;
  onOpenSkills: () => void;
}): HTMLElement {
  const { save } = opts;
  const done = adventureSteps(save);
  const next = STEPS.find((s) => !done[s.id])?.id;
  const sister = kidName(sisterOf(save.heroId));
  const button = (className: string, text: string, onClick: () => void) =>
    el('button', {
      className: `btn ${className}`,
      text,
      attrs: { type: 'button' },
      onClick: () => {
        playSfx('click', save.muted);
        onClick();
      },
    });
  const main = (step: AdventureStep) => (step === next ? 'btn-primary' : 'btn-secondary');
  const parts: Record<AdventureStep, { sub: string; buttons: HTMLElement[] }> = {
    run: { sub: t('todayStepRunSub'), buttons: [button(main('run'), `▶ ${t('todayRunBtn')}`, opts.onRun)] },
    read: {
      sub: t('todayStepReadSub'),
      buttons: [
        button(main('read'), `📖 ${t('todayReadBtn', { title: opts.bookTitle })}`, opts.onRead),
        button('btn-secondary', `✋ ${t('todayOwnBookBtn')}`, opts.onOwnBook),
      ],
    },
    share: {
      sub: t('todayStepShareSub', { sister }),
      buttons: [
        button(main('share'), `🔎 ${t('todaySeeAnswerBtn')}`, opts.onSeeAnswer),
        button('btn-secondary', `💌 ${t('todayTellBtn', { sister })}`, opts.onTell),
      ],
    },
  };

  return el('main', {
    className: 'screen screen-today',
    children: [
      el('header', {
        className: 'today-head',
        children: [
          createHeroAvatar(save.heroId, 88, 'marble-art-img', save.equipped),
          el('div', {
            children: [
              el('h1', { text: t('todayTitle', { name: kidName(save.heroId) }) }),
              el('p', { text: next ? t('todaySub') : `🎉 ${t('todayAllDone')}` }),
            ],
          }),
          createHeroPicker(save.heroId, opts.onSelectHero),
        ],
      }),
      el('div', {
        className: `today-message${opts.message.length ? '' : ' is-hidden'}`,
        attrs: { role: 'status' },
        children: opts.message.map((text) => el('p', { text })),
      }),
      el('ol', {
        className: 'today-steps',
        children: STEPS.map((s) =>
          el('li', {
            className: `today-step${done[s.id] ? ' is-done' : s.id === next ? ' is-next' : ''}`,
            children: [
              el('span', { className: 'today-step-icon', text: done[s.id] ? '✅' : s.icon, attrs: { 'aria-hidden': 'true' } }),
              el('div', {
                className: 'today-step-copy',
                children: [
                  el('h2', { text: t(s.key) }),
                  el('p', { text: done[s.id] ? t('todayStepDone') : parts[s.id].sub }),
                ],
              }),
              done[s.id] ? null : el('div', { className: 'today-step-actions', children: parts[s.id].buttons }),
            ],
          })
        ),
      }),
      el('footer', {
        className: 'today-foot',
        children: [
          el('strong', { text: `📅 ${t('adventureDaysNamed', { name: kidName(save.heroId), days: save.streakDays })}` }),
          button('btn-secondary', `🌳 ${t('skillsOpen')}`, opts.onOpenSkills),
          button('btn-ghost', `📋 ${t('todaySummaryBtn')}`, opts.onOpenLog),
        ],
      }),
    ],
  });
}

/** Pick one sentence; it goes to the other sister as a Sister Cheer. */
export function openTellDialog(opts: {
  sister: string;
  sentences: string[];
  onPick: (sentence: string) => void;
}): DialogHandle {
  const handle = openNativeDialog({
    titleId: 'dialog-tell-title',
    titleText: `💌 ${t('todayTellTitle', { sister: opts.sister })}`,
    className: 'dialog-tell',
    body: opts.sentences.map((sentence) =>
      el('button', {
        className: 'btn btn-secondary btn-block today-sentence',
        text: `💡 ${sentence}`,
        attrs: { type: 'button' },
        onClick: () => {
          handle.close();
          opts.onPick(sentence);
        },
      })
    ),
    actions: [
      el('button', {
        className: 'btn btn-ghost',
        text: t('close'),
        attrs: { type: 'button' },
        onClick: () => handle.close(),
      }),
    ],
  });
  return handle;
}
