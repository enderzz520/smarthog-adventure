import { playSfx, speakExplanation, stopSpeech } from '../audio';
import { puzzleQuestion } from '../game/puzzleGate';
import { t } from '../i18n';
import { pinRequest } from '../parentPin';
import { levelFromXp, localDateKey, type CouponDef } from '../rewards';
import { NEWER_SAVE_CODE, type SaveTransferSummary } from '../storage';
import type {
  CustomCouponDef,
  Equipped,
  HeroId,
  IslandData,
  MissedAnswerRecord,
  QuestionItem,
  SaveState,
  SessionLog,
  SpeedMultiplier,
  TeachCard,
} from '../types';
import {
  SPEED_STEPS,
  artText,
  createHeroAvatar,
  createSorobanSvg,
  drawnEl,
  el,
  getSpeedVisual,
  getSubjectVisual,
  setDrawn,
} from './dom';
import { siteTime } from './flow';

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
  /** Grown-ups' pages and lesson cards keep their own emoji */
  plainTitle?: boolean;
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
  dialog.tabIndex = -1;

  const header = el('div', {
    className: 'dialog-header',
    children: [
      (opts.plainTitle ? el : drawnEl)('h2', { className: 'dialog-title', text: opts.titleText, attrs: { id: opts.titleId } }),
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
      if (e.target !== dialog) return;
      // The card's own frame counts as the card; only a tap beside it closes
      const box = dialog.getBoundingClientRect();
      const inside = e.clientX >= box.left && e.clientX <= box.right && e.clientY >= box.top && e.clientY <= box.bottom;
      if (!inside) dialog.close();
    });
  }

  document.body.append(dialog);
  dialog.showModal();
  // The card itself takes the focus: no button looks picked, the title is read out first, Tab goes to the first button
  dialog.focus();

  return {
    close: () => {
      if (!closed && dialog.open) dialog.close();
    },
    isOpen: () => !closed && dialog.open,
  };
}

/** Asks once before coins leave: what, how much, and what is left. */
export function confirmBuy(opts: { title: string; price: number; coins: number; onBuy: () => void }): DialogHandle {
  const openedAt = performance.now();
  const handle = openNativeDialog({
    titleId: 'dialog-buy-title',
    titleText: opts.title,
    className: 'dialog-buy',
    // The second tap of a double tap must not close it either
    dismissibleBackdrop: false,
    body: [
      el('p', { className: 'buy-price', children: [artText(`🪙 ${opts.price}`)] }),
      el('p', { text: t('confirmBuyLeft', { coins: opts.coins, left: opts.coins - opts.price }) }),
    ],
    actions: [
      el('button', { className: 'btn btn-secondary', text: t('confirmBuyNo'), attrs: { type: 'button' }, onClick: () => handle.close() }),
      el('button', {
        className: 'btn btn-accent',
        text: t('confirmBuyYes'),
        attrs: { type: 'button' },
        onClick: () => {
          // Not the second tap of a double tap on the price, and never twice
          if (!handle.isOpen() || performance.now() - openedAt < 400) return;
          handle.close();
          opts.onBuy();
        },
      }),
    ],
  });
  return handle;
}

interface SettingsOptions {
  muted: boolean;
  reducedMotion: boolean;
  speedMultiplier: SpeedMultiplier;
  onToggleMute: () => boolean;
  onToggleReducedMotion: () => boolean;
  onSelectSpeed: (speed: SpeedMultiplier) => void;
}

/** Speed, sound and calm motion, for the pause card and the settings card. */
function createSettingsControls(opts: SettingsOptions): HTMLElement[] {
  let currentSpeed = opts.speedMultiplier;

  const soundBtn = drawnEl('button', {
    className: 'btn btn-secondary',
    text: opts.muted ? `🔇 ${t('soundOff')}` : `🔊 ${t('soundOn')}`,
    attrs: { type: 'button' },
    onClick: () => {
      const nextMuted = opts.onToggleMute();
      setDrawn(soundBtn, nextMuted ? `🔇 ${t('soundOff')}` : `🔊 ${t('soundOn')}`);
    },
  });

  const motionBtn = drawnEl('button', {
    className: 'btn btn-secondary',
    text: opts.reducedMotion ? `🌿 ${t('calmMotionOn')}` : `✨ ${t('calmMotionOff')}`,
    attrs: { type: 'button' },
    onClick: () => {
      const nextCalm = opts.onToggleReducedMotion();
      setDrawn(motionBtn, nextCalm ? `🌿 ${t('calmMotionOn')}` : `✨ ${t('calmMotionOff')}`);
    },
  });

  const speedButtons = SPEED_STEPS.map((sp) => {
    const v = getSpeedVisual(sp);
    const btn = drawnEl('button', {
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
      drawnEl('div', { className: 'dialog-speed-label', text: `⚡ ${t('speedLabel')}` }),
      el('div', { className: 'speed-selector-grid', children: speedButtons }),
    ],
  });

  return [speedBlock, el('div', { className: 'dialog-toggle-row', children: [soundBtn, motionBtn] })];
}

/** Behind the gear on the home and island screens. */
export function openSettingsDialog(opts: SettingsOptions): DialogHandle {
  const handle = openNativeDialog({
    titleId: 'dialog-settings-title',
    titleText: `⚙️ ${t('settingsTitle')}`,
    body: [el('div', { className: 'dialog-stack', children: createSettingsControls(opts) })],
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

export function openPauseDialog(
  opts: SettingsOptions & {
    onResume: () => void;
    onRestart: () => void;
    exitLabel?: string;
    onExit: () => void;
    onHome: () => void;
  }
): DialogHandle {
  let resolvedByAction = false;
  const leaveBtn = (text: string, onClick: () => void) =>
    drawnEl('button', {
      className: 'btn btn-ghost',
      text,
      attrs: { type: 'button' },
      onClick: () => {
        resolvedByAction = true;
        handle.close();
        onClick();
      },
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
            className: 'btn btn-primary btn-block btn-resume',
            text: `▶ ${t('resume')}`,
            attrs: { type: 'button' },
            onClick: () => {
              resolvedByAction = true;
              handle.close();
              opts.onResume();
            },
          }),
          el('button', {
            className: 'btn btn-secondary btn-block',
            text: `↻ ${t('restartStage')}`,
            attrs: { type: 'button' },
            onClick: () => {
              resolvedByAction = true;
              handle.close();
              opts.onRestart();
            },
          }),
          ...createSettingsControls(opts),
          el('div', {
            className: 'dialog-toggle-row',
            children: [
              leaveBtn(`← ${opts.exitLabel ?? t('exitToIsland')}`, opts.onExit),
              leaveBtn(`🏠 ${t('pauseHome')}`, opts.onHome),
            ],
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
  onClose?: () => void,
  /** Set when the card stops a run: read aloud at once, closed only by its button */
  run?: { title: string; action: string }
): DialogHandle {
  const subj = record.subject ? getSubjectVisual(record.subject) : null;
  const explanationText = record.explain || record.why;
  const fullSpeech = `${run ? '' : `${record.prompt} `}The right answer is ${record.correctText}. ${explanationText}`;

  const body: Node[] = [];

  if (subj) {
    body.push(
      drawnEl('span', {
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
          drawnEl('span', { className: 'explain-pill-kicker', text: `✕ ${t('explainYouPicked')}` }),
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
        drawnEl('span', { className: 'explain-pill-kicker', text: `✓ ${t('explainRightAnswer')}` }),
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
        drawnEl('div', { className: 'explain-why-heading', text: `💡 ${t('explainWhyHeading')}` }),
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
    titleText: run?.title ?? `🔎 ${t('explainTitle')}`,
    className: 'dialog-explain',
    dismissibleBackdrop: !run,
    body,
    actions: [
      drawnEl('button', {
        className: 'btn btn-secondary',
        text: `🔊 ${t('explainListen')}`,
        attrs: { type: 'button' },
        onClick: () => {
          speakExplanation(fullSpeech, age, muted);
        },
      }),
      el('button', {
        className: 'btn btn-primary',
        text: run?.action ?? t('close'),
        attrs: { type: 'button' },
        onClick: () => handle.close(),
      }),
    ],
    onClose: () => {
      stopSpeech();
      onClose?.();
    },
  });
  if (run) speakExplanation(fullSpeech, age, muted);

  return handle;
}

/** 10-second card before a topic is met for the first time. Closing it early is fine. */
export function openTeachDialog(
  card: TeachCard,
  age: number,
  muted: boolean,
  onClose: () => void
): DialogHandle {
  const speech = `${card.title}. ${card.text}`;
  const handle = openNativeDialog({
    titleId: 'dialog-teach-title',
    titleText: `${card.emoji} ${card.title}`,
    plainTitle: true,
    className: 'dialog-explain',
    dismissibleBackdrop: false,
    body: [
      el('div', {
        className: 'explain-why-card',
        children: [
          drawnEl('div', { className: 'explain-why-heading', text: `🌱 ${t('teachHeading')}` }),
          el('p', { className: 'explain-why-body teach-card-text', text: card.text }),
        ],
      }),
    ],
    actions: [
      drawnEl('button', {
        className: 'btn btn-secondary',
        text: `🔊 ${t('teachListen')}`,
        attrs: { type: 'button' },
        onClick: () => speakExplanation(speech, age, muted),
      }),
      el('button', {
        className: 'btn btn-primary',
        text: `▶ ${t('teachGo')}`,
        attrs: { type: 'button' },
        onClick: () => handle.close(),
      }),
    ],
    onClose: () => {
      stopSpeech();
      onClose();
    },
  });
  speakExplanation(speech, age, muted);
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
      el('p', { className: 'dialog-copy dialog-copy-muted', text: t('creditsBackgrounds') }),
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

/** The quiet way out below a PIN field. Once the day of waiting is over it says so. */
export function forgotPinButton(forgotAt: number, onTap: () => void): HTMLButtonElement {
  const btn = el('button', { className: 'btn-forgot-pin', text: t('pinForgot'), attrs: { type: 'button' }, onClick: onTap });
  if (forgotAt) {
    void siteTime().then((now) => {
      if (pinRequest(forgotAt, now) === 'ready') btn.textContent = t('pinForgotReady');
    });
  }
  return btn;
}

export function openTeacherDialog(opts: {
  teacherUnlockAll: boolean;
  parentPin?: string;
  pinForgotAt: number;
  checkPin: (typed: string) => boolean;
  onForgotPin: () => void;
  onUnlockAll: () => void;
  onOpenWeekly: () => void;
  /** Finished borrowed books waiting for a grown-up, per girl */
  booksWaiting: Array<{ name: string; count: number }>;
  onConfirmBooks: () => void;
  onOpenSafety: () => void;
  onOpenSaveTransfer: () => void;
  onOpenCredits: () => void;
  /** Asks for the PIN, then resets */
  onResetProgress: () => void;
  undoLabel: string | null;
  onUndoReset: () => void;
  onResetPin: () => void;
  /** The first PIN, after the sum; or another one ('set'), for a grown-up who is already in */
  onNewPin: (start?: 'set') => void;
  /** The PIN was typed a moment ago */
  unlocked: boolean;
  sessionGoalMin?: number;
  onSetSessionGoal?: (min: number) => void;
  allBuiltInCoupons?: CouponDef[];
  customCoupons?: CustomCouponDef[];
  disabledCouponIds?: string[];
  onToggleCoupon?: (couponId: string) => void;
  onAddCustomCoupon?: (coupon: CustomCouponDef) => void;
}): DialogHandle {
  const currentParentPin = (opts.parentPin ?? '').trim();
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
    children: currentParentPin
      ? [
          el('label', { className: 'dialog-copy', text: t('teacherPinPrompt') }),
          pinInput,
          el('button', {
            className: 'btn btn-primary btn-block',
            text: t('teacherPinSubmit'),
            attrs: { type: 'submit' },
          }),
          forgotPinButton(opts.pinForgotAt, opts.onForgotPin),
        ]
      : [
          el('button', {
            className: 'btn btn-primary btn-block',
            text: `🔑 ${t('pinTitleFirst')}`,
            attrs: { type: 'button' },
            onClick: () => opts.onNewPin(),
          }),
        ],
  });

  let goalMin = opts.sessionGoalMin ?? 25;
  const goalBlock = opts.onSetSessionGoal
    ? (() => {
        const goalValues = [15, 20, 25, 30];
        const btns = goalValues.map((m) =>
          el('button', {
            className: `btn-speed teacher-goal-btn${goalMin === m ? ' is-selected' : ''}`,
            text: t('teacherSessionMin', { min: m }),
            attrs: { type: 'button', 'aria-pressed': String(goalMin === m) },
            onClick: () => {
              goalMin = m;
              opts.onSetSessionGoal?.(m);
              btns.forEach((b, idx) => {
                const active = goalValues[idx] === goalMin;
                b.classList.toggle('is-selected', active);
                b.setAttribute('aria-pressed', String(active));
              });
            },
          })
        );
        return el('div', {
          className: 'teacher-section',
          children: [
            el('div', { className: 'teacher-section-title', text: `⏱ ${t('teacherSessionGoal')}` }),
            el('div', { className: 'teacher-goal-row', children: btns }),
          ],
        });
      })()
    : null;

  const couponBlock =
    opts.onToggleCoupon || opts.onAddCustomCoupon
      ? (() => {
          const disabledSet = new Set(opts.disabledCouponIds ?? []);
          const customList: CustomCouponDef[] = [...(opts.customCoupons ?? [])];
          const listWrap = el('div', { className: 'teacher-coupon-list' });

          const appendCouponRow = (c: { id: string; emoji: string; title: string; price: number }) => {
            const cb = el('input', {
              attrs: {
                type: 'checkbox',
                ...(disabledSet.has(c.id) ? {} : { checked: 'true' }),
              },
            }) as HTMLInputElement;
            cb.addEventListener('change', () => {
              if (disabledSet.has(c.id)) disabledSet.delete(c.id);
              else disabledSet.add(c.id);
              opts.onToggleCoupon?.(c.id);
            });
            listWrap.append(
              el('label', {
                className: 'teacher-coupon-row',
                children: [
                  cb,
                  el('span', { text: `${c.emoji} ${c.title}` }),
                  el('span', { className: 'teacher-coupon-price', text: `🪙 ${c.price}` }),
                ],
              })
            );
          };

          for (const c of opts.allBuiltInCoupons ?? []) appendCouponRow(c);
          for (const c of customList) appendCouponRow(c);

          const emojiInput = el('input', {
            className: 'teacher-coupon-input is-emoji',
            attrs: {
              type: 'text',
              maxlength: '4',
              placeholder: '🎁',
              'aria-label': t('teacherCouponEmoji'),
            },
          }) as HTMLInputElement;
          const titleInput = el('input', {
            className: 'teacher-coupon-input',
            attrs: {
              type: 'text',
              maxlength: '40',
              placeholder: t('teacherCouponTitle'),
              'aria-label': t('teacherCouponTitle'),
            },
          }) as HTMLInputElement;
          const detailInput = el('input', {
            className: 'teacher-coupon-input',
            attrs: {
              type: 'text',
              maxlength: '80',
              placeholder: t('teacherCouponDetail'),
              'aria-label': t('teacherCouponDetail'),
            },
          }) as HTMLInputElement;
          const priceInput = el('input', {
            className: 'teacher-coupon-input is-price',
            attrs: {
              type: 'number',
              min: '1',
              max: '5000',
              inputmode: 'numeric',
              placeholder: t('teacherCouponPrice'),
              'aria-label': t('teacherCouponPrice'),
            },
          }) as HTMLInputElement;

          const addForm = opts.onAddCustomCoupon
            ? el('form', {
                className: 'teacher-coupon-form',
                children: [
                  el('div', { className: 'teacher-coupon-row-inputs', children: [emojiInput, titleInput] }),
                  el('div', { className: 'teacher-coupon-row-inputs', children: [detailInput, priceInput] }),
                  el('button', {
                    className: 'btn btn-accent btn-block',
                    text: `+ ${t('teacherAddCoupon')}`,
                    attrs: { type: 'submit' },
                  }),
                ],
              })
            : null;

          addForm?.addEventListener('submit', (e) => {
            e.preventDefault();
            const title = titleInput.value.trim();
            const price = Math.floor(Number(priceInput.value));
            if (!title || !Number.isFinite(price) || price < 1 || price > 5000) {
              statusEl.textContent = t('teacherCouponBadInput');
              statusEl.className = 'teacher-notice is-warn';
              return;
            }
            const coupon: CustomCouponDef = {
              id: `cp_custom_${Date.now()}`,
              emoji: emojiInput.value.trim() || '🎁',
              title,
              detail: detailInput.value.trim() || title,
              price,
            };
            opts.onAddCustomCoupon?.(coupon);
            appendCouponRow(coupon);
            emojiInput.value = '';
            titleInput.value = '';
            detailInput.value = '';
            priceInput.value = '';
            statusEl.textContent = t('teacherCouponAdded');
            statusEl.className = 'teacher-notice is-ok';
          });

          return el('div', {
            className: 'teacher-section',
            children: [
              el('div', { className: 'teacher-section-title', text: `🎟️ ${t('teacherCouponsHeading')}` }),
              listWrap,
              addForm,
            ],
          });
        })()
      : null;

  const teacherSection = el('div', {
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
      goalBlock,
    ],
  });

  const parentSection = el('div', {
    className: 'dialog-stack is-hidden',
    children: [
      el('button', {
        className: 'btn btn-danger btn-block',
        text: `🗑️ ${t('teacherResetProgress')}`,
        attrs: { type: 'button' },
        onClick: () => opts.onResetProgress(),
      }),
      opts.undoLabel
        ? el('button', {
            className: 'btn btn-accent btn-block',
            text: opts.undoLabel,
            attrs: { type: 'button' },
            onClick: () => opts.onUndoReset(),
          })
        : null,
      el('button', {
        className: 'btn btn-secondary btn-block',
        text: `🔑 ${t('teacherSetPin')}`,
        attrs: { type: 'button' },
        onClick: () => opts.onNewPin('set'),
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
      couponBlock,
    ],
  });

  const unlock = () => {
    pinSection.classList.add('is-hidden');
    teacherSection.classList.remove('is-hidden');
    parentSection.classList.remove('is-hidden');
    statusEl.textContent = t('teacherParentUnlocked');
    statusEl.className = 'teacher-notice is-ok';
  };

  if (opts.unlocked) unlock();

  pinSection.addEventListener('submit', (e) => {
    e.preventDefault();
    if (currentParentPin && opts.checkPin(pinInput.value)) {
      unlock();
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
    plainTitle: true,
    className: 'dialog-teacher',
    body: [
      el('button', {
        className: 'btn btn-accent btn-block',
        text: `📊 ${t('weeklyTitle')}`,
        attrs: { type: 'button' },
        onClick: () => {
          handle.close();
          opts.onOpenWeekly();
        },
      }),
      el('div', {
        className: 'teacher-section',
        children: [
          el('div', { className: 'teacher-section-title', text: `📚 ${t('confirmTitle')}` }),
          el('p', {
            className: 'dialog-copy',
            text: opts.booksWaiting.map(({ name, count }) => `${name}: ${count}`).join(' · '),
          }),
          opts.booksWaiting.some(({ count }) => count > 0)
            ? el('button', {
                className: 'btn btn-secondary btn-block',
                text: `🔑 ${t('confirmOpen')}`,
                attrs: { type: 'button' },
                onClick: opts.onConfirmBooks,
              })
            : null,
        ],
      }),
      pinSection,
      teacherSection,
      parentSection,
      statusEl,
      el('div', {
        className: 'dialog-toggle-row',
        children: [
          el('button', {
            className: 'btn btn-secondary',
            text: `🛟 ${t('safetyTitle')}`,
            attrs: { type: 'button' },
            onClick: () => opts.onOpenSafety(),
          }),
          el('button', {
            className: 'btn btn-secondary',
            text: `💾 ${t('syncSaveBtn')}`,
            attrs: { type: 'button' },
            onClick: () => opts.onOpenSaveTransfer(),
          }),
        ],
      }),
      el('button', {
        className: 'btn btn-ghost btn-block',
        text: `ℹ️ ${t('creditsBtn')}`,
        attrs: { type: 'button' },
        onClick: () => opts.onOpenCredits(),
      }),
    ],
    actions: [
      el('button', {
        className: 'btn btn-secondary',
        text: t('close'),
        attrs: { type: 'button' },
        onClick: () => handle.close(),
      }),
    ],
  });

  return handle;
}

export function openStickerBookDialog(stickers: string[]): DialogHandle {
  const content: Node[] = [];
  if (stickers.length === 0) {
    content.push(
      el('div', {
        className: 'empty-state',
        children: [
          drawnEl('div', { className: 'empty-emoji', text: '📔' }),
          el('p', { className: 'dialog-copy', text: t('stickerBookEmpty') }),
        ],
      })
    );
  } else {
    const grid = el('div', { className: 'sticker-scrapbook-grid' });
    stickers.forEach((sticker) => {
      grid.append(
        drawnEl('div', {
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

export function questionToRecord(q: QuestionItem): MissedAnswerRecord {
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

const REVIEW_BATCH = 5;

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
    .map((id) => questionById.get(id) ?? puzzleQuestion(id))
    .filter((q): q is QuestionItem => Boolean(q));
  // Right today already: the second right answer has to come on another day
  const today = localDateKey();
  const isRestingToday = (q: QuestionItem) => {
    const rec = opts.save.learning.topics[q.topicId];
    return Boolean(rec?.ok && rec.okDays.includes(today));
  };
  const dueQuestions = missedQuestions.filter((q) => !isRestingToday(q));

  const body: Node[] = [];
  const actions: Node[] = [];
  let handle: DialogHandle;

  if (missedQuestions.length === 0) {
    body.push(
      el('div', {
        className: 'empty-state',
        children: [
          drawnEl('div', { className: 'empty-emoji', text: '🏖️' }),
          el('p', { className: 'dialog-copy', text: t('reviewCoveEmpty') }),
        ],
      })
    );
  } else {
    body.push(el('p', { className: 'dialog-copy', text: t(dueQuestions.length ? 'reviewTapHint' : 'reviewAllResting') }));
    const list = el('div', { className: 'review-list' });
    [...dueQuestions, ...missedQuestions.filter(isRestingToday)].slice(0, 12).forEach((q) => {
      const emoji = q.correct === 'left' ? q.emojiLeft : q.emojiRight;
      list.append(
        el('button', {
          className: 'review-item-btn',
          attrs: { type: 'button' },
          children: [
            el('span', { className: 'review-item-emoji', text: emoji || getSubjectVisual(q.subject ?? '').icon }),
            el('span', { className: 'review-item-text', text: q.prompt || q.topicName || q.topicId }),
            drawnEl('span', { className: `review-item-cue${isRestingToday(q) ? ' is-resting' : ''}`, text: isRestingToday(q) ? `🌙 ${t('reviewResting')}` : '🔎' }),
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

  if (dueQuestions.length > 0) {
    actions.push(
      drawnEl('button', {
        className: 'btn btn-primary',
        text: `🧭 ${t('reviewCovePlay')}`,
        attrs: { type: 'button' },
        onClick: () => {
          handle.close();
          opts.onStartReview(dueQuestions.slice(0, REVIEW_BATCH));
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

function createTodaySummaryBlock(summary: SessionLog): HTMLElement {
  const hasActivity =
    summary.stagesCleared > 0 ||
    summary.miniGamesPlayed > 0 ||
    summary.coopPlayed > 0 ||
    summary.factsLearned.length > 0;
  if (!hasActivity) {
    return el('div', {
      className: 'today-summary-card',
      children: [el('p', { className: 'dialog-copy', text: t('todaySummaryEmpty') })],
    });
  }
  const facts = summary.factsLearned.slice(-3);
  return el('div', {
    className: 'today-summary-card',
    children: [
      el('div', {
        className: 'today-summary-grid',
        children: [
          el('div', {
            className: 'today-stat-tile',
            children: [
              drawnEl('span', { className: 'today-stat-val', text: `🏝️ ${summary.stagesCleared}` }),
              el('span', { className: 'today-stat-lbl', text: t('todayStatStages') }),
            ],
          }),
          el('div', {
            className: 'today-stat-tile',
            children: [
              drawnEl('span', { className: 'today-stat-val', text: `🧩 ${summary.miniGamesPlayed}` }),
              el('span', { className: 'today-stat-lbl', text: t('todayStatWorkshop') }),
            ],
          }),
          el('div', {
            className: 'today-stat-tile',
            children: [
              drawnEl('span', { className: 'today-stat-val', text: `👯 ${summary.coopPlayed}` }),
              el('span', { className: 'today-stat-lbl', text: t('todayStatCoop') }),
            ],
          }),
        ],
      }),
      facts.length
        ? el('div', {
            className: 'today-facts-wrap',
            children: [
              drawnEl('div', { className: 'today-facts-title', text: `💡 ${t('todayFactsTitle')}` }),
              el('ul', {
                className: 'today-facts-list',
                children: facts.map((f) => el('li', { text: f })),
              }),
            ],
          })
        : null,
      drawnEl('p', { className: 'today-parent-tip', text: `💬 ${t('todayParentPrompt')}` }),
    ],
  });
}

export function openTodaySummaryDialog(opts: {
  heroId: HeroId;
  equipped?: Equipped;
  summary: SessionLog;
}): DialogHandle {
  const handle = openNativeDialog({
    titleId: 'dialog-today-title',
    titleText: `🌞 ${t('todaySummaryTitle')}`,
    className: 'dialog-today',
    body: [
      el('div', {
        className: 'credits-hero',
        children: [createHeroAvatar(opts.heroId, 90, 'marble-art-img', opts.equipped)],
      }),
      createTodaySummaryBlock(opts.summary),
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

export function openBreakReminderDialog(opts: {
  heroId?: HeroId;
  sessionGoalMin?: number;
  todaySummary?: SessionLog;
  onContinue: () => void;
  onRest: () => void;
}): DialogHandle {
  let decided = false;
  const hasSummary =
    opts.todaySummary &&
    (opts.todaySummary.stagesCleared > 0 ||
      opts.todaySummary.miniGamesPlayed > 0 ||
      opts.todaySummary.coopPlayed > 0 ||
      opts.todaySummary.factsLearned.length > 0);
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
      el('p', { className: 'dialog-copy', text: t('breakBodyGoal', { min: opts.sessionGoalMin ?? 25 }) }),
      hasSummary && opts.todaySummary ? createTodaySummaryBlock(opts.todaySummary) : null,
    ].filter((n): n is HTMLElement => n !== null),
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

export function openSaveTransferDialog(opts: {
  currentSummary: SaveTransferSummary;
  existingParentPin: string;
  checkPin: (typed: string) => boolean;
  initialCode?: string;
  onExportCode: () => Promise<string>;
  onParseCode: (raw: string) => Promise<SaveTransferSummary>;
  onConfirmImport: (parsed: SaveTransferSummary) => void;
  /** Merges into this device and returns its new summary */
  onMerge: (parsed: SaveTransferSummary) => SaveTransferSummary;
}): DialogHandle {
  let pendingParsed: SaveTransferSummary | null = null;
  let handle: DialogHandle;

  const formatSummary = (s: SaveTransferSummary) =>
    t('syncSaveFound', {
      miaLv: levelFromXp(s.miaXp).level,
      miaCoins: s.miaCoins,
      zoeLv: levelFromXp(s.zoeXp).level,
      zoeCoins: s.zoeCoins,
      stars: s.totalStars,
    });

  const describeCurrent = (s: SaveTransferSummary) =>
    `Mia Lv.${levelFromXp(s.miaXp).level} (🪙 ${s.miaCoins}) · Zoe Lv.${levelFromXp(s.zoeXp).level} (🪙 ${s.zoeCoins}) · ★ ${s.totalStars}`;
  const currentText = el('p', { className: 'sync-save-summary', text: describeCurrent(opts.currentSummary) });

  const exportStatus = el('p', { className: 'sync-save-status is-hidden' });
  const fallbackWrap = el('div', { className: 'sync-save-fallback is-hidden' });
  const fallbackArea = el('textarea', {
    className: 'sync-save-textarea',
    attrs: { readonly: 'true', rows: '3', spellcheck: 'false', 'aria-label': t('syncSaveCopyFallback') },
  }) as HTMLTextAreaElement;
  fallbackWrap.append(
    el('p', { className: 'dialog-copy', text: t('syncSaveCopyFallback') }),
    fallbackArea
  );

  const copyText = async (value: string, successKey: 'syncSaveCodeCopied' | 'syncSaveLinkCopied') => {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(value);
        exportStatus.textContent = `✓ ${t(successKey)}`;
        exportStatus.className = 'sync-save-status is-ok';
        fallbackWrap.classList.add('is-hidden');
        return;
      }
    } catch {
      // fall through to manual copy box
    }
    fallbackArea.value = value;
    fallbackWrap.classList.remove('is-hidden');
    fallbackArea.focus();
    fallbackArea.select();
    exportStatus.textContent = t('syncSaveCopyFallback');
    exportStatus.className = 'sync-save-status';
  };

  const getShareBaseUrl = () => {
    const h = window.location.hostname;
    if (h === 'localhost' || h === '127.0.0.1') {
      return 'https://enderzz520.github.io/smarthog-adventure/';
    }
    return `${window.location.origin}${window.location.pathname}`;
  };

  const exportSection = el('section', {
    className: 'sync-save-section',
    children: [
      el('p', { className: 'dialog-copy', text: t('syncSaveIntro') }),
      el('p', { className: 'sync-save-current-label', text: t('syncSaveCurrentLabel') }),
      currentText,
      el('div', {
        className: 'sync-save-actions',
        children: [
          el('button', {
            className: 'btn btn-primary',
            text: `🔗 ${t('syncSaveCopyLink')}`,
            attrs: { type: 'button' },
            onClick: async () => {
              const code = await opts.onExportCode();
              const stamp = Date.now().toString(36);
              await copyText(`${getShareBaseUrl()}?sync=${stamp}#save=${code}`, 'syncSaveLinkCopied');
            },
          }),
          el('button', {
            className: 'btn btn-secondary',
            text: `📋 ${t('syncSaveCopyCode')}`,
            attrs: { type: 'button' },
            onClick: async () => {
              const code = await opts.onExportCode();
              await copyText(code, 'syncSaveCodeCopied');
            },
          }),
        ],
      }),
      exportStatus,
      fallbackWrap,
    ],
  });

  const importArea = el('textarea', {
    className: 'sync-save-textarea',
    attrs: {
      rows: '3',
      spellcheck: 'false',
      autocapitalize: 'off',
      placeholder: t('syncSavePlaceholder'),
      'aria-label': t('syncSaveImportHeading'),
    },
  }) as HTMLTextAreaElement;
  const importStatus = el('p', { className: 'sync-save-status is-hidden' });
  const previewText = el('p', { className: 'sync-save-summary' });
  const pinInput = el('input', {
    className: 'teacher-pin-input',
    attrs: {
      type: 'password',
      inputmode: 'numeric',
      maxlength: '4',
      autocomplete: 'off',
      placeholder: '••••',
      'aria-label': t('syncSavePinPrompt'),
    },
  }) as HTMLInputElement;
  const pinWrap = opts.existingParentPin
    ? el('label', {
        className: 'sync-save-pin-wrap',
        children: [el('span', { text: t('syncSavePinPrompt') }), pinInput],
      })
    : null;

  const confirmBtn = el('button', {
    className: 'btn btn-secondary',
    text: `✅ ${t('syncSaveConfirmBtn')}`,
    attrs: { type: 'button' },
    onClick: () => {
      if (!pendingParsed) return;
      if (opts.existingParentPin && !opts.checkPin(pinInput.value)) {
        importStatus.textContent = t('syncSavePinWrong');
        importStatus.className = 'sync-save-status is-warn';
        pinInput.value = '';
        pinInput.focus();
        return;
      }
      const chosen = pendingParsed;
      handle.close();
      opts.onConfirmImport(chosen);
    },
  });

  const mergeBtn = el('button', {
    className: 'btn btn-accent',
    text: `🔀 ${t('syncMergeBtn')}`,
    attrs: { type: 'button' },
    onClick: () => {
      if (!pendingParsed) return;
      currentText.textContent = describeCurrent(opts.onMerge(pendingParsed));
      pendingParsed = null;
      importArea.value = '';
      previewPanel.classList.add('is-hidden');
      importStatus.textContent = `✓ ${t('syncMergeDone')}`;
      importStatus.className = 'sync-save-status is-ok';
    },
  });

  const previewPanel = el('div', {
    className: 'sync-save-preview is-hidden',
    children: ([
      previewText,
      mergeBtn,
      el('p', { className: 'dialog-copy', text: t('syncMergeHint') }),
      el('p', { className: 'dialog-copy dialog-copy-muted', text: t('syncMergeResetNote') }),
      el('h3', { className: 'sync-save-heading', text: t('syncReplaceHeading') }),
      el('p', { className: 'dialog-copy', text: t('syncSaveWarnReplace') }),
      pinWrap,
      confirmBtn,
    ] as Array<HTMLElement | null>).filter((n): n is HTMLElement => n !== null),
  });

  const runPreview = async () => {
    const raw = importArea.value.trim();
    if (!raw) return;
    try {
      const parsed = await opts.onParseCode(raw);
      pendingParsed = parsed;
      previewText.textContent = formatSummary(parsed);
      previewPanel.classList.remove('is-hidden');
      importStatus.classList.add('is-hidden');
      importStatus.textContent = '';
    } catch (err) {
      pendingParsed = null;
      previewPanel.classList.add('is-hidden');
      const newer = err instanceof Error && err.message === NEWER_SAVE_CODE;
      importStatus.textContent = t(newer ? 'syncSaveNewerCode' : 'syncSaveBadCode');
      importStatus.className = 'sync-save-status is-warn';
    }
  };

  let inputTimer: number | null = null;
  importArea.addEventListener('paste', () => {
    window.setTimeout(() => void runPreview(), 0);
  });
  importArea.addEventListener('input', () => {
    if (inputTimer !== null) window.clearTimeout(inputTimer);
    inputTimer = window.setTimeout(() => {
      inputTimer = null;
      void runPreview();
    }, 220);
  });

  const importSection = el('section', {
    className: 'sync-save-section',
    children: [
      el('h3', { className: 'sync-save-heading', text: t('syncSaveImportHeading') }),
      importArea,
      el('div', {
        className: 'sync-save-actions',
        children: [
          el('button', {
            className: 'btn btn-secondary',
            text: `🔍 ${t('syncSavePreviewBtn')}`,
            attrs: { type: 'button' },
            onClick: () => void runPreview(),
          }),
        ],
      }),
      importStatus,
      previewPanel,
    ],
  });

  handle = openNativeDialog({
    titleId: 'dialog-sync-save-title',
    titleText: `💾 ${t('syncSaveTitle')}`,
    plainTitle: true,
    className: 'dialog-sync',
    body: opts.initialCode ? [importSection, exportSection] : [exportSection, importSection],
    actions: [
      el('button', {
        className: 'btn btn-secondary',
        text: t('close'),
        attrs: { type: 'button' },
        onClick: () => handle.close(),
      }),
    ],
  });

  if (opts.initialCode) {
    importArea.value = opts.initialCode;
    void runPreview();
  }

  return handle;
}
