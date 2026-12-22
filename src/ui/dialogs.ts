import { playSfx, speakExplanation, stopSpeech } from '../audio';
import { t } from '../i18n';
import type {
  HeroId,
  IslandData,
  MissedAnswerRecord,
  QuestionItem,
  SaveState,
  SpeedMultiplier,
} from '../types';
import {
  SPEED_STEPS,
  createHeroAvatar,
  createSorobanSvg,
  el,
  getSpeedVisual,
  getSubjectVisual,
} from './dom';

export interface DialogHandle {
  close: () => void;
  isOpen: () => boolean;
}

/**
 * Shared native <dialog> helper following modern HTML dialog guidelines:
 * - Always uses showModal()
 * - No redundant role="dialog" or aria-modal
 * - Resets dialog.returnValue = '' on close
 */
export function openNativeDialog(opts: {
  titleId: string;
  titleText: string;
  className?: string;
  body: Node[];
  actions?: Node[];
  dismissibleBackdrop?: boolean;
  onClose?: () => void;
}): DialogHandle {
  const existing = document.querySelector<HTMLDialogElement>('dialog.app-dialog[open]');
  if (existing) existing.close();

  const dialog = document.createElement('dialog');
  dialog.className = `app-dialog ${opts.className ?? ''}`.trim();
  dialog.setAttribute('aria-labelledby', opts.titleId);

  const header = el('div', {
    className: 'dialog-header',
    children: [
      el('h2', { className: 'dialog-title', text: opts.titleText, attrs: { id: opts.titleId } }),
    ],
  });

  const bodyWrap = el('div', {
    className: 'dialog-body',
    children: opts.body,
  });

  dialog.append(header, bodyWrap);

  if (opts.actions && opts.actions.length > 0) {
    dialog.append(
      el('div', {
        className: 'dialog-actions',
        children: opts.actions,
      })
    );
  }

  let closed = false;
  dialog.addEventListener('close', () => {
    closed = true;
    dialog.returnValue = '';
    dialog.remove();
    opts.onClose?.();
  });

  if (opts.dismissibleBackdrop !== false) {
    dialog.addEventListener('click', (e) => {
      if (e.target === dialog) {
        dialog.close();
      }
    });
  }

  document.body.append(dialog);
  dialog.showModal();

  return {
    close: () => {
      if (!closed && dialog.open) dialog.close();
    },
    isOpen: () => !closed && dialog.open,
  };
}

export function openPauseDialog(opts: {
  muted: boolean;
  reducedMotion: boolean;
  speedMultiplier: SpeedMultiplier;
  onResume: () => void;
  onRestart: () => void;
  onToggleMute: () => boolean;
  onToggleReducedMotion: () => boolean;
  onSelectSpeed: (speed: SpeedMultiplier) => void;
  onExit: () => void;
}): DialogHandle {
  let resolvedByAction = false;
  let currentSpeed = opts.speedMultiplier;

  const soundBtn = el('button', {
    className: 'btn btn-secondary',
    text: opts.muted ? `🔇 ${t('soundOff')}` : `🔊 ${t('soundOn')}`,
    attrs: { type: 'button' },
    onClick: () => {
      const nextMuted = opts.onToggleMute();
      soundBtn.textContent = nextMuted ? `🔇 ${t('soundOff')}` : `🔊 ${t('soundOn')}`;
    },
  });

  const motionBtn = el('button', {
    className: 'btn btn-secondary',
    text: opts.reducedMotion ? `🌿 ${t('calmMotionOn')}` : `✨ ${t('calmMotionOff')}`,
    attrs: { type: 'button' },
    onClick: () => {
      const nextCalm = opts.onToggleReducedMotion();
      motionBtn.textContent = nextCalm ? `🌿 ${t('calmMotionOn')}` : `✨ ${t('calmMotionOff')}`;
    },
  });

  const speedButtons = SPEED_STEPS.map((sp) => {
    const v = getSpeedVisual(sp);
    const btn = el('button', {
      className: `btn-speed ${v.cls}${currentSpeed === sp ? ' is-selected' : ''}`,
      text: `${v.icon} ${v.label}`,
      attrs: {
        type: 'button',
        'aria-pressed': String(currentSpeed === sp),
      },
      onClick: () => {
        currentSpeed = sp;
        opts.onSelectSpeed(sp);
        speedButtons.forEach((b, idx) => {
          const active = SPEED_STEPS[idx] === currentSpeed;
          b.classList.toggle('is-selected', active);
          b.setAttribute('aria-pressed', String(active));
        });
      },
    });
    return btn;
  });

  const speedBlock = el('div', {
    className: 'dialog-speed-block',
    children: [
      el('div', { className: 'dialog-speed-label', text: `⚡ ${t('speedLabel')}` }),
      el('div', { className: 'speed-selector-grid', children: speedButtons }),
    ],
  });

  const handle = openNativeDialog({
    titleId: 'dialog-pause-title',
    titleText: t('pauseTitle'),
    className: 'dialog-pause',
    body: [
      el('div', {
        className: 'dialog-stack',
        children: [
          el('button', {
            className: 'btn btn-primary btn-block',
            text: `▶ ${t('resume')}`,
            attrs: { type: 'button', autofocus: 'true' },
            onClick: () => {
              resolvedByAction = true;
              handle.close();
              opts.onResume();
            },
          }),
          el('button', {
            className: 'btn btn-accent btn-block',
            text: `↻ ${t('restartStage')}`,
            attrs: { type: 'button' },
            onClick: () => {
              resolvedByAction = true;
              handle.close();
              opts.onRestart();
            },
          }),
          speedBlock,
          el('div', { className: 'dialog-toggle-row', children: [soundBtn, motionBtn] }),
          el('button', {
            className: 'btn btn-ghost btn-block',
            text: `← ${t('exitToIsland')}`,
            attrs: { type: 'button' },
            onClick: () => {
              resolvedByAction = true;
              handle.close();
              opts.onExit();
            },
          }),
        ],
      }),
    ],
    onClose: () => {
      if (!resolvedByAction) opts.onResume();
    },
  });

  return handle;
}

export function openExplainDialog(
  record: MissedAnswerRecord,
  age: number,
  muted: boolean,
  onClose?: () => void
): DialogHandle {
  const subj = record.subject ? getSubjectVisual(record.subject) : null;
  const explanationText = record.explain || record.why;
  const fullSpeech = `${record.prompt} The right answer is ${record.correctText}. ${explanationText}`;

  const body: Node[] = [];

  if (subj) {
    body.push(
      el('span', {
        className: `explain-subject-chip is-${subj.bucket}`,
        text: `${subj.icon} ${subj.label}`,
      })
    );
  }

  body.push(el('p', { className: 'explain-question', text: record.prompt }));

  const compareRow = el('div', { className: 'explain-compare-grid' });
  if (record.pickedText) {
    compareRow.append(
      el('div', {
        className: 'explain-pill is-picked',
        children: [
          el('span', { className: 'explain-pill-kicker', text: `✕ ${t('explainYouPicked')}` }),
          el('span', {
            className: 'explain-pill-val',
            text: `${record.pickedEmoji ? `${record.pickedEmoji} ` : ''}${record.pickedText}`,
          }),
        ],
      })
    );
  }
  compareRow.append(
    el('div', {
      className: 'explain-pill is-correct',
      children: [
        el('span', { className: 'explain-pill-kicker', text: `✓ ${t('explainRightAnswer')}` }),
        el('span', {
          className: 'explain-pill-val',
          text: `${record.correctEmoji ? `${record.correctEmoji} ` : ''}${record.correctText}`,
        }),
      ],
    })
  );
  body.push(compareRow);

  body.push(
    el('div', {
      className: 'explain-why-card',
      children: [
        el('div', { className: 'explain-why-heading', text: `💡 ${t('explainWhyHeading')}` }),
        el('p', { className: 'explain-why-body', text: explanationText }),
      ],
    })
  );

  if (record.abacus && record.abacus.length > 0) {
    body.push(createSorobanSvg(record.abacus));
  }

  let handle: DialogHandle;
  handle = openNativeDialog({
    titleId: 'dialog-explain-title',
    titleText: `🔎 ${t('explainTitle')}`,
    className: 'dialog-explain',
    body,
    actions: [
      el('button', {
        className: 'btn btn-accent',
        text: `🔊 ${t('explainListen')}`,
        attrs: { type: 'button' },
        onClick: () => {
          speakExplanation(fullSpeech, age, muted);
        },
      }),
      el('button', {
        className: 'btn btn-primary',
        text: t('close'),
        attrs: { type: 'button' },
        onClick: () => handle.close(),
      }),
    ],
    onClose: () => {
      stopSpeech();
      onClose?.();
    },
  });

  return handle;
}

export function openCreditsDialog(heroId: HeroId = 'smarthog'): DialogHandle {
  const handle = openNativeDialog({
    titleId: 'dialog-credits-title',
    titleText: t('creditsTitle'),
    className: 'dialog-credits',
    body: [
      el('div', {
        className: 'credits-hero',
        children: [createHeroAvatar(heroId, 86)],
      }),
      el('p', { className: 'dialog-copy', text: t('creditsTaxonomy') }),
      el('p', { className: 'dialog-copy', text: t('creditsQuestions') }),
      el('p', { className: 'dialog-copy dialog-copy-muted', text: t('creditsArt') }),
    ],
    actions: [
      el('button', {
        className: 'btn btn-primary',
        text: t('close'),
        attrs: { type: 'button' },
        onClick: () => handle.close(),
      }),
    ],
  });
  return handle;
}

export function openTeacherDialog(opts: {
  teacherUnlockAll: boolean;
  onUnlockAll: () => void;
  onResetProgress: () => void;
  onResetPin: () => void;
  onSetPin: () => void;
}): DialogHandle {
  const statusEl = el('p', { className: 'teacher-notice', attrs: { 'aria-live': 'polite' } });

  const pinInput = el('input', {
    className: 'pin-input',
    attrs: {
      type: 'password',
      inputmode: 'numeric',
      maxlength: '4',
      autocomplete: 'off',
      placeholder: t('teacherPinPlaceholder'),
      'aria-label': t('teacherPinPrompt'),
    },
  });

  const pinSection = el('form', {
    className: 'dialog-stack',
    children: [
      el('label', { className: 'dialog-copy', text: t('teacherPinPrompt') }),
      pinInput,
      el('button', {
        className: 'btn btn-primary btn-block',
        text: t('teacherPinSubmit'),
        attrs: { type: 'submit' },
      }),
    ],
  });

  const actionsSection = el('div', {
    className: 'dialog-stack is-hidden',
    children: [
      el('button', {
        className: 'btn btn-primary btn-block',
        text: `🔓 ${t('teacherUnlockAll')}`,
        attrs: { type: 'button' },
        onClick: () => {
          opts.onUnlockAll();
          statusEl.textContent = t('teacherUnlockedNotice');
          statusEl.className = 'teacher-notice is-ok';
        },
      }),
      el('button', {
        className: 'btn btn-danger btn-block',
        text: `🗑️ ${t('teacherResetProgress')}`,
        attrs: { type: 'button' },
        onClick: () => {
          opts.onResetProgress();
          statusEl.textContent = t('teacherResetNotice');
          statusEl.className = 'teacher-notice is-warn';
        },
      }),
      el('button', {
        className: 'btn btn-secondary btn-block',
        text: `🔑 ${t('teacherSetPin')}`,
        attrs: { type: 'button' },
        onClick: () => opts.onSetPin(),
      }),
      el('button', {
        className: 'btn btn-secondary btn-block',
        text: `🔑 ${t('teacherResetPin')}`,
        attrs: { type: 'button' },
        onClick: () => {
          opts.onResetPin();
          statusEl.textContent = t('teacherResetPinNotice');
          statusEl.className = 'teacher-notice is-ok';
        },
      }),
    ],
  });

  pinSection.addEventListener('submit', (e) => {
    e.preventDefault();
    if (pinInput.value.trim() === '1234') {
      pinSection.classList.add('is-hidden');
      actionsSection.classList.remove('is-hidden');
      statusEl.textContent = opts.teacherUnlockAll ? t('teacherUnlocked') : '';
      statusEl.className = 'teacher-notice is-ok';
    } else {
      statusEl.textContent = t('teacherPinWrong');
      statusEl.className = 'teacher-notice is-warn';
      pinInput.value = '';
      pinInput.focus();
    }
  });

  const handle = openNativeDialog({
    titleId: 'dialog-teacher-title',
    titleText: `🔑 ${t('teacherTitle')}`,
    className: 'dialog-teacher',
    body: [pinSection, actionsSection, statusEl],
    actions: [
      el('button', {
        className: 'btn btn-secondary',
        text: t('close'),
        attrs: { type: 'button' },
        onClick: () => handle.close(),
      }),
    ],
  });

  window.setTimeout(() => pinInput.focus(), 30);
  return handle;
}

export function openStickerBookDialog(stickers: string[]): DialogHandle {
  const content: Node[] = [];
  if (stickers.length === 0) {
    content.push(
      el('div', {
        className: 'empty-state',
        children: [
          el('div', { className: 'empty-emoji', text: '📔' }),
          el('p', { className: 'dialog-copy', text: t('stickerBookEmpty') }),
        ],
      })
    );
  } else {
    const grid = el('div', { className: 'sticker-scrapbook-grid' });
    stickers.forEach((sticker) => {
      grid.append(
        el('div', {
          className: 'scrapbook-sticker',
          text: sticker,
        })
      );
    });
    content.push(grid);
  }

  const handle = openNativeDialog({
    titleId: 'dialog-stickers-title',
    titleText: `🌟 ${t('stickerBookTitle')}`,
    className: 'dialog-stickers',
    body: content,
    actions: [
      el('button', {
        className: 'btn btn-primary',
        text: t('close'),
        attrs: { type: 'button' },
        onClick: () => handle.close(),
      }),
    ],
  });
  return handle;
}

function questionToRecord(q: QuestionItem): MissedAnswerRecord {
  const isLeft = q.correct === 'left';
  return {
    topicId: q.topicId,
    prompt: q.prompt,
    pickedText: '',
    pickedEmoji: '',
    correctText: isLeft ? q.left : q.right,
    correctEmoji: isLeft ? q.emojiLeft : q.emojiRight,
    why: q.why,
    explain: q.explain,
    subject: q.subject,
    abacus: q.abacus,
  };
}

export function openReviewCoveDialog(opts: {
  island: IslandData;
  save: SaveState;
  onStartReview: (questions: QuestionItem[]) => void;
  onExplainTopic?: (record: MissedAnswerRecord) => void;
}): DialogHandle {
  const missedIds = opts.save.missedByIsland[String(opts.island.age)] ?? [];
  const questionById = new Map<string, QuestionItem>();
  for (const stage of opts.island.stages) {
    for (const q of stage.questions) {
      questionById.set(q.topicId, q);
    }
  }

  const missedQuestions = missedIds
    .map((id) => questionById.get(id))
    .filter((q): q is QuestionItem => Boolean(q));

  const body: Node[] = [];
  const actions: Node[] = [];
  let handle: DialogHandle;

  if (missedQuestions.length === 0) {
    body.push(
      el('div', {
        className: 'empty-state',
        children: [
          el('div', { className: 'empty-emoji', text: '🏖️' }),
          el('p', { className: 'dialog-copy', text: t('reviewCoveEmpty') }),
        ],
      })
    );
  } else {
    body.push(el('p', { className: 'dialog-copy', text: t('reviewTapHint') }));
    const list = el('div', { className: 'review-list' });
    missedQuestions.slice(0, 12).forEach((q) => {
      const emoji = q.correct === 'left' ? q.emojiLeft : q.emojiRight;
      list.append(
        el('button', {
          className: 'review-item-btn',
          attrs: { type: 'button' },
          children: [
            el('span', { className: 'review-item-emoji', text: emoji }),
            el('span', { className: 'review-item-text', text: q.prompt || q.topicName || q.topicId }),
            el('span', { className: 'review-item-cue', text: '🔎' }),
          ],
          onClick: () => {
            playSfx('click', opts.save.muted);
            const rec = questionToRecord(q);
            if (opts.onExplainTopic) {
              opts.onExplainTopic(rec);
            } else {
              openExplainDialog(rec, opts.island.age, opts.save.muted);
            }
          },
        })
      );
    });
    body.push(list);
  }

  if (missedQuestions.length > 0) {
    actions.push(
      el('button', {
        className: 'btn btn-primary',
        text: `🧭 ${t('reviewCovePlay')}`,
        attrs: { type: 'button' },
        onClick: () => {
          handle.close();
          opts.onStartReview(missedQuestions.slice(0, 10));
        },
      })
    );
  }

  actions.push(
    el('button', {
      className: 'btn btn-secondary',
      text: t('close'),
      attrs: { type: 'button' },
      onClick: () => handle.close(),
    })
  );

  handle = openNativeDialog({
    titleId: 'dialog-review-title',
    titleText: `🏝️ ${t('reviewCoveTitle')}`,
    className: 'dialog-review',
    body,
    actions,
  });

  return handle;
}

export function openBreakReminderDialog(opts: {
  heroId?: HeroId;
  onContinue: () => void;
  onRest: () => void;
}): DialogHandle {
  let decided = false;
  const handle = openNativeDialog({
    titleId: 'dialog-break-title',
    titleText: `🥱 ${t('breakTitle')}`,
    className: 'dialog-break',
    dismissibleBackdrop: false,
    body: [
      el('div', {
        className: 'credits-hero',
        children: [createHeroAvatar(opts.heroId ?? 'smarthog', 90)],
      }),
      el('p', { className: 'dialog-copy', text: t('breakBody') }),
    ],
    actions: [
      el('button', {
        className: 'btn btn-primary',
        text: t('breakContinue'),
        attrs: { type: 'button' },
        onClick: () => {
          decided = true;
          handle.close();
          opts.onContinue();
        },
      }),
      el('button', {
        className: 'btn btn-secondary',
        text: t('breakRest'),
        attrs: { type: 'button' },
        onClick: () => {
          decided = true;
          handle.close();
          opts.onRest();
        },
      }),
    ],
    onClose: () => {
      if (!decided) opts.onContinue();
    },
  });
  return handle;
}
