import './contracts.css';
import { materialArt } from '../pets/art.ts';
import { artText, drawnEl as el, el as plainEl } from '../ui/dom';
import type { ActiveContract, JobKind, JobOffer, MaterialId, SaveState } from '../types';
import {
  MATERIAL_EMOJI,
  MATERIAL_IDS,
  MATERIAL_LABELS,
  RECIPE_LABELS,
  TIER1_RECIPE_IDS,
  abandonContract,
  addParentJob,
  completeContract,
  creditTier,
  deliverContractGoods,
  depositFor,
  ensureScheduledJobs,
  formatRemainingCalm,
  isJobDoneToday,
  isReadyToClaim,
  jobKindLabel,
  localDateKey,
  removeParentJob,
  returnedJobsNotice,
  settleExpiredContracts,
  signContract,
  targetLabel,
} from './contracts';

const COPY = {
  hall: 'Contract Hall',
  back: 'Back',
  coins: 'Coins',
  trust: 'Trust',
  completed: 'Completed',
  activeTitle: 'Signed Contracts',
  activeEmpty: 'No signed contracts yet. Pick a job below when you are ready.',
  boardTitle: "Today's Job Board",
  boardHint: 'Pick a job you would like to do. If time runs out, you get your deposit back.',
  historyTitle: 'Contract History',
  historyEmpty: 'Finished contracts will show up here.',
  reviewSign: 'Review & Sign',
  alreadySigned: 'Already signed',
  doneToday: '✅ Done today',
  slotsFull: '3 contracts already signed',
  needCoins: 'Need more coins for the deposit',
  promise: 'What you promise to do',
  timeLimit: 'Time limit',
  reward: 'Reward if completed',
  depositNow: 'Deposit now',
  heldEscrow: 'You get it back.',
  noDeposit: 'None. Your first job is free to sign.',
  ifLate: 'If time runs out',
  lateCopy: 'The job goes back on the board and you get your deposit back.',
  signPromise: 'I Promise — Sign Contract',
  notNow: 'Not Now',
  deliver: 'Deliver Goods',
  claim: 'Claim Reward',
  verify: 'Ask Mum/Dad to Verify (PIN)',
  breakContract: 'Put It Back',
  keepGoing: 'Keep Going',
  confirmBreak: 'Yes, Put It Back',
  parentJobs: 'Mom & Dad Job Publisher',
  parentUnlock: 'Unlock with Parent PIN',
  parentLock: 'Hide parent form',
  publish: 'Publish Job',
  deleteJob: 'Delete',
  jobTitle: 'Job Title',
  emoji: 'Emoji',
  kind: 'Kind',
  target: 'Target',
  targetCount: 'Target Count',
  deadlineHours: 'Deadline Hours',
  rewardField: 'Reward',
  depositField: 'Deposit',
  signedOk: 'Contract signed. Deposit is held until you finish.',
  doneOk: 'Promise kept. Deposit returned plus reward.',
  brokeOk: 'This job is back on the board. Pick it again any time you like.',
  needMats: 'Not enough items in the factory bag yet.',
  hours: 'hours',
};

type ParentDraft = {
  title: string;
  emoji: string;
  kind: JobKind;
  targetId: string;
  targetCount: number;
  durationHours: number;
  rewardCoins: number;
  depositCoins: number;
};

const PARENT_KINDS: JobKind[] = ['real_chore', 'clear_stages', 'craft', 'deliver_mat'];

function defaultDraft(): ParentDraft {
  return {
    title: '',
    emoji: '🧹',
    kind: 'real_chore',
    targetId: TIER1_RECIPE_IDS[0],
    targetCount: 1,
    durationHours: 24,
    rewardCoins: 40,
    depositCoins: 15,
  };
}

function jobById(save: SaveState, jobId: string): JobOffer | undefined {
  return save.jobBoard.find((j) => j.id === jobId);
}

function signedJobIds(save: SaveState): Set<string> {
  return new Set(save.contracts.active.map((c) => c.jobId));
}

/** The picture of the material to deliver, or the job's emoji (also when a parent chose another one) */
function jobIcon(job: Pick<JobOffer, 'kind' | 'targetId' | 'emoji'>, className?: string): Node | string {
  const id = job.targetId as MaterialId;
  return job.kind === 'deliver_mat' && MATERIAL_EMOJI[id] === job.emoji ? materialArt(id, className) : job.emoji;
}

function progressPct(c: { progress: number; targetCount: number }): number {
  if (c.targetCount <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((c.progress / c.targetCount) * 100)));
}

function canDeliver(save: SaveState, c: ActiveContract): boolean {
  if (c.kind === 'deliver_mat' && c.targetId) {
    const have = save.factory.materials[c.targetId as MaterialId] ?? 0;
    return have >= Math.max(0, c.targetCount - c.progress);
  }
  if (c.kind === 'craft' && c.targetId) {
    if (c.progress >= c.targetCount) return true;
    return (save.factory.craftedBag[c.targetId] ?? 0) >= c.targetCount;
  }
  return false;
}

export function renderContractsScreen(opts: {
  getSave: () => SaveState;
  commit: (next: SaveState) => void;
  onRequestParentPin: (title: string, onOk: () => void) => void;
  heroName: string;
  onBack: () => void;
}): { element: HTMLElement; cleanup: () => void } {
  const ac = new AbortController();
  const { signal } = ac;
  const root = el('main', {
    className: 'ch-root',
    attrs: { 'aria-label': COPY.hall },
  });
  // Full address: contracts.css reads it, and in the built site that file sits in another folder
  root.style.setProperty('--ch-hall', `url(${new URL('./assets/art/bg-contract-hall.webp', document.baseURI).href})`);

  let signJobId: string | null = null;
  let breakId: string | null = null;
  let parentOpen = false;
  let draft = defaultDraft();
  let toast = '';

  const original = opts.getSave();
  const scheduled = ensureScheduledJobs(original, localDateKey());
  const settled = settleExpiredContracts(scheduled);
  if (settled.save !== original) opts.commit(settled.save);
  if (settled.returned.length > 0) toast = returnedJobsNotice(settled.returned);
  if (opts.getSave().reducedMotion) root.classList.add('ch-calm');

  const listen = (node: HTMLElement, type: string, handler: (e: Event) => void) => {
    node.addEventListener(type, handler, { signal });
  };

  const commitAndPaint = (next: SaveState, msg = '') => {
    opts.commit(next);
    toast = msg;
    paint();
  };

  function paint(): void {
    const save = opts.getSave();
    const now = Date.now();
    const tier = creditTier(save.contracts.creditScore);
    const signed = signedJobIds(save);
    const boardJobs = save.jobBoard.filter(
      (j) => j.active && (j.source === 'parent' || j.scheduledDate === localDateKey())
    );

    const children: Array<Node | null> = [
      header(save, tier),
      toast ? el('p', { className: 'ch-toast', children: [artText(toast)], attrs: { role: 'status' } }) : null,
      activeSection(save, now),
      boardSection(save, boardJobs, signed),
      parentSection(save),
      historySection(save),
      signJobId ? signPanel(save, signJobId) : null,
    ];
    root.replaceChildren(...children.filter((n): n is Node => n !== null));
  }

  function header(
    save: SaveState,
    tier: { label: string; emoji: string; tone: 'great' | 'good' }
  ): HTMLElement {
    const score = Math.max(0, Math.min(100, save.contracts.creditScore));
    const backBtn = el('button', {
      className: 'ch-btn ch-btn-back',
      text: `← ${COPY.back}`,
      attrs: { type: 'button' },
    });
    backBtn.dataset.act = 'back';
    return el('header', {
      className: 'ch-head crayon-frame',
      children: [
        el('div', {
          className: 'ch-head-top',
          children: [
            backBtn,
            el('div', {
              children: [
                el('h1', { className: 'ch-title', text: `📜 ${COPY.hall}` }),
                el('p', {
                  className: 'ch-sub',
                  text: `Hi ${opts.heroName}! Keep promises, earn trust.`,
                }),
              ],
            }),
          ],
        }),
        el('div', {
          className: 'ch-stats',
          children: [
            el('div', {
              className: 'ch-stat',
              children: [
                el('span', { className: 'ch-stat-label', text: COPY.coins }),
                el('strong', { className: 'ch-stat-value', children: [artText(`🪙 ${save.coins}`)] }),
              ],
            }),
            el('div', {
              className: `ch-stat ch-trust ch-tone-${tier.tone}`,
              children: [
                el('span', { className: 'ch-stat-label', text: `${COPY.trust} ${score}/100` }),
                el('div', {
                  className: 'ch-bar',
                  attrs: {
                    role: 'progressbar',
                    'aria-valuemin': '0',
                    'aria-valuemax': '100',
                    'aria-valuenow': String(score),
                    'aria-label': COPY.trust,
                  },
                  children: [el('div', { className: 'ch-bar-fill', attrs: { style: `width:${score}%` } })],
                }),
                el('span', {
                  className: 'ch-tier',
                  text: `${tier.emoji} ${tier.label}`,
                }),
              ],
            }),
            el('div', {
              className: 'ch-stat',
              children: [
                el('span', { className: 'ch-stat-label', text: COPY.completed }),
                el('strong', { className: 'ch-stat-value', text: `✅ ${save.contracts.completedCount}` }),
              ],
            }),
          ],
        }),
      ],
    });
  }

  function activeSection(save: SaveState, now: number): HTMLElement {
    const cards =
      save.contracts.active.length === 0
        ? [el('p', { className: 'ch-empty', text: COPY.activeEmpty })]
        : save.contracts.active.map((c) => activeCard(save, c, now));
    return el('section', {
      className: 'ch-card crayon-frame',
      children: [
        el('h2', { className: 'ch-h2', text: `✍️ ${COPY.activeTitle} (${save.contracts.active.length}/3)` }),
        ...cards,
      ],
    });
  }

  function activeCard(save: SaveState, c: ActiveContract, now: number): HTMLElement {
    const pct = progressPct(c);
    const actions: HTMLElement[] = [];

    if (c.kind === 'deliver_mat' || (c.kind === 'craft' && c.progress < c.targetCount)) {
      const btn = el('button', {
        className: 'ch-btn ch-btn-primary',
        text: COPY.deliver,
        attrs: { type: 'button' },
      });
      btn.dataset.act = 'deliver';
      btn.dataset.id = c.contractId;
      if (!canDeliver(save, c)) btn.setAttribute('disabled', 'true');
      actions.push(btn);
    }
    if (isReadyToClaim(c)) {
      const btn = el('button', {
        className: 'ch-btn ch-btn-primary',
        text: COPY.claim,
        attrs: { type: 'button' },
      });
      btn.dataset.act = 'claim';
      btn.dataset.id = c.contractId;
      actions.push(btn);
    }
    if (c.kind === 'real_chore') {
      const btn = el('button', {
        className: 'ch-btn ch-btn-primary',
        text: `🔒 ${COPY.verify}`,
        attrs: { type: 'button' },
      });
      btn.dataset.act = 'verify';
      btn.dataset.id = c.contractId;
      actions.push(btn);
    }

    const breakBtn = el('button', {
      className: 'ch-btn ch-btn-secondary',
      text: COPY.breakContract,
      attrs: { type: 'button' },
    });
    breakBtn.dataset.act = 'ask-break';
    breakBtn.dataset.id = c.contractId;
    actions.push(breakBtn);

    let extra: HTMLElement | null = null;
    if (breakId === c.contractId) {
      const yes = el('button', {
        className: 'ch-btn ch-btn-primary',
        text: COPY.confirmBreak,
        attrs: { type: 'button' },
      });
      yes.dataset.act = 'confirm-break';
      yes.dataset.id = c.contractId;
      const no = el('button', {
        className: 'ch-btn ch-btn-secondary',
        text: COPY.keepGoing,
        attrs: { type: 'button' },
      });
      no.dataset.act = 'cancel-break';
      extra = el('div', {
        className: 'ch-confirm',
        children: [
          el('p', {
            className: 'ch-copy',
            children: [artText(`The job goes back on the board${c.depositCoins > 0 ? ` and you get your 🪙 ${c.depositCoins} back` : ''}.`)],
          }),
          el('div', { className: 'ch-row', children: [yes, no] }),
        ],
      });
    }

    const target = targetLabel(c.kind, c.targetId);
    return el('article', {
      className: 'ch-job',
      children: [
        el('div', {
          className: 'ch-job-top',
          children: [
            el('span', { className: 'ch-emoji', children: [jobIcon(c, 'ch-mat-art')] }),
            el('div', {
              children: [
                el('h3', { className: 'ch-h3', text: c.title }),
                el('p', { className: 'ch-copy', text: c.standard }),
                el('p', {
                  className: 'ch-meta',
                  text: `${jobKindLabel(c.kind)}${target ? ` · ${target}` : ''} · ${c.progress}/${c.targetCount}`,
                }),
              ],
            }),
            el('span', { className: 'ch-time', text: isReadyToClaim(c) ? '🎉 Done!' : formatRemainingCalm(c.deadlineAt, now) }),
          ],
        }),
        el('div', {
          className: 'ch-bar',
          attrs: {
            role: 'progressbar',
            'aria-valuemin': '0',
            'aria-valuemax': String(c.targetCount),
            'aria-valuenow': String(c.progress),
          },
          children: [el('div', { className: 'ch-bar-fill', attrs: { style: `width:${pct}%` } })],
        }),
        el('div', { className: 'ch-row', children: actions }),
        extra,
      ],
    });
  }

  function boardSection(save: SaveState, jobs: JobOffer[], signed: Set<string>): HTMLElement {
    return el('section', {
      className: 'ch-card crayon-frame',
      children: [
        el('h2', { className: 'ch-h2', text: `📌 ${COPY.boardTitle}` }),
        el('p', { className: 'ch-copy', text: COPY.boardHint }),
        ...jobs.map((job) => boardCard(save, job, signed)),
      ],
    });
  }

  function boardCard(save: SaveState, job: JobOffer, signed: Set<string>): HTMLElement {
    const btn = el('button', {
      className: 'ch-btn ch-btn-accent',
      text: COPY.reviewSign,
      attrs: { type: 'button' },
    });
    btn.dataset.act = 'review';
    btn.dataset.id = job.id;
    let note = '';
    if (signed.has(job.id)) {
      btn.setAttribute('disabled', 'true');
      btn.textContent = COPY.alreadySigned;
    } else if (isJobDoneToday(save, job.id)) {
      btn.setAttribute('disabled', 'true');
      btn.textContent = COPY.doneToday;
    } else if (save.contracts.active.length >= 3) {
      btn.setAttribute('disabled', 'true');
      note = COPY.slotsFull;
    } else if (save.coins < depositFor(save, job)) {
      btn.setAttribute('disabled', 'true');
      note = COPY.needCoins;
    }
    const target = targetLabel(job.kind, job.targetId);
    return el('article', {
      className: `ch-job${job.source === 'parent' ? ' ch-job-parent' : ''}`,
      children: [
        el('div', {
          className: 'ch-job-top',
          children: [
            el('span', { className: 'ch-emoji', children: [jobIcon(job, 'ch-mat-art')] }),
            el('div', {
              children: [
                el('h3', { className: 'ch-h3', text: job.title }),
                el('p', { className: 'ch-copy', text: job.standard }),
                el('p', {
                  className: 'ch-meta',
                  children: [artText(`${job.source === 'parent' ? 'Mom & Dad · ' : ''}${jobKindLabel(job.kind)}${target ? ` · ${target}` : ''} · ${job.durationHours}h · 🪙 +${job.rewardCoins} · deposit ${depositFor(save, job)}`)],
                }),
                note ? el('p', { className: 'ch-meta', text: note }) : null,
              ],
            }),
          ],
        }),
        btn,
      ],
    });
  }

  function signPanel(save: SaveState, jobId: string): HTMLElement {
    const job = jobById(save, jobId);
    if (!job) return el('div');
    const deposit = depositFor(save, job);
    const overlay = el('div', { className: 'ch-overlay', attrs: { role: 'presentation' } });
    const dialog = el('div', {
      className: 'ch-scroll crayon-frame',
      attrs: { role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'ch-sign-title' },
      children: [
        el('h2', { className: 'ch-h2', text: '✍️ Contract Scroll', attrs: { id: 'ch-sign-title' } }),
        el('p', { className: 'ch-copy', children: [jobIcon(job), ` ${job.title}`] }),
        term(COPY.promise, job.standard),
        term(COPY.timeLimit, `${job.durationHours} ${COPY.hours}`),
        term(COPY.reward, `+🪙 ${job.rewardCoins}`),
        term(COPY.depositNow, deposit > 0 ? `🪙 ${deposit}. ${COPY.heldEscrow}` : COPY.noDeposit),
        term(COPY.ifLate, COPY.lateCopy),
        el('div', {
          className: 'ch-row',
          children: [
            el('button', {
              className: 'ch-btn ch-btn-primary',
              text: `✍️ ${COPY.signPromise}`,
              attrs: { type: 'button' },
            }),
            el('button', {
              className: 'ch-btn ch-btn-secondary',
              text: COPY.notNow,
              attrs: { type: 'button' },
            }),
          ],
        }),
      ],
    });
    const [signBtn, cancelBtn] = dialog.querySelectorAll('button');
    if (signBtn) {
      signBtn.dataset.act = 'sign';
      signBtn.dataset.id = job.id;
    }
    if (cancelBtn) cancelBtn.dataset.act = 'cancel-sign';
    overlay.append(dialog);
    return overlay;
  }

  function term(label: string, value: string): HTMLElement {
    return el('p', {
      className: 'ch-term',
      children: [el('strong', { text: `${label}: ` }), artText(value)],
    });
  }

  function parentSection(save: SaveState): HTMLElement {
    const toggle = plainEl('button', {
      className: 'ch-btn ch-btn-secondary',
      text: parentOpen ? COPY.parentLock : `🔒 ${COPY.parentUnlock}`,
      attrs: { type: 'button' },
    });
    toggle.dataset.act = 'parent-toggle';

    const kids: Array<Node | null> = [
      plainEl('h2', { className: 'ch-h2', text: `🔒 ${COPY.parentJobs}` }),
      plainEl('p', {
        className: 'ch-copy',
        text: 'Parents can add real-world chores or extra island jobs. A PIN keeps this fair.',
      }),
      toggle,
    ];

    if (parentOpen) {
      kids.push(parentForm());
      const parents = save.jobBoard.filter((j) => j.source === 'parent');
      if (parents.length > 0) {
        kids.push(
          plainEl('div', {
            className: 'ch-parent-list',
            children: parents.map((job) => {
              const del = plainEl('button', {
                className: 'ch-btn ch-btn-warn',
                text: COPY.deleteJob,
                attrs: { type: 'button' },
              });
              del.dataset.act = 'delete-parent';
              del.dataset.id = job.id;
              return plainEl('div', {
                className: 'ch-parent-row',
                children: [
                  plainEl('span', { children: [jobIcon(job), ` ${job.title}`] }),
                  del,
                ],
              });
            }),
          })
        );
      }
    }

    return plainEl('section', { className: 'ch-card crayon-frame', children: kids.filter((n): n is Node => n !== null) });
  }

  function parentForm(): HTMLElement {
    const form = plainEl('form', { className: 'ch-form', attrs: { id: 'ch-parent-form' } });
    form.append(
      field(COPY.jobTitle, 'text', 'title', draft.title),
      field(COPY.emoji, 'text', 'emoji', draft.emoji),
      selectField(
        COPY.kind,
        'kind',
        PARENT_KINDS.map((k) => ({ value: k, label: jobKindLabel(k) })),
        draft.kind
      )
    );
    if (draft.kind === 'craft') {
      form.append(
        selectField(
          COPY.target,
          'targetId',
          TIER1_RECIPE_IDS.map((id) => ({ value: id, label: RECIPE_LABELS[id] })),
          draft.targetId
        )
      );
    } else if (draft.kind === 'deliver_mat') {
      form.append(
        selectField(
          COPY.target,
          'targetId',
          MATERIAL_IDS.map((id) => ({ value: id, label: MATERIAL_LABELS[id] })),
          draft.targetId
        )
      );
    }
    form.append(
      field(COPY.targetCount, 'number', 'targetCount', String(draft.targetCount)),
      field(COPY.deadlineHours, 'number', 'durationHours', String(draft.durationHours)),
      field(COPY.rewardField, 'number', 'rewardCoins', String(draft.rewardCoins)),
      field(COPY.depositField, 'number', 'depositCoins', String(draft.depositCoins)),
      plainEl('button', {
        className: 'ch-btn ch-btn-primary',
        text: COPY.publish,
        attrs: { type: 'submit' },
      })
    );
    return form;
  }

  function field(label: string, type: string, name: string, value: string): HTMLElement {
    const input = plainEl('input', {
      className: 'ch-input',
      attrs: { type, name, value, id: `ch-${name}` },
    });
    return plainEl('label', {
      className: 'ch-label',
      attrs: { for: `ch-${name}` },
      children: [plainEl('span', { text: label }), input],
    });
  }

  function selectField(
    label: string,
    name: string,
    options: Array<{ value: string; label: string }>,
    value: string
  ): HTMLElement {
    const select = plainEl('select', { className: 'ch-input', attrs: { name, id: `ch-${name}` } });
    for (const opt of options) {
      const node = plainEl('option', { text: opt.label, attrs: { value: opt.value } });
      if (opt.value === value) node.selected = true;
      select.append(node);
    }
    return plainEl('label', {
      className: 'ch-label',
      attrs: { for: `ch-${name}` },
      children: [plainEl('span', { text: label }), select],
    });
  }

  function historySection(save: SaveState): HTMLElement {
    const items = save.contracts.history.filter((c) => c.status === 'completed').slice(-15).reverse();
    return el('section', {
      className: 'ch-card crayon-frame',
      children: [
        el('h2', { className: 'ch-h2', text: `📒 ${COPY.historyTitle}` }),
        items.length === 0
          ? el('p', { className: 'ch-empty', text: COPY.historyEmpty })
          : el('ul', {
              className: 'ch-history',
              children: items.map((c) =>
                el('li', {
                  className: 'ch-hist-ok',
                  children: ['✅ ', jobIcon(c), ` ${c.title}  +${c.rewardCoins}`],
                })
              ),
            }),
      ],
    });
  }

  function readDraftFromForm(): void {
    const form = root.querySelector<HTMLFormElement>('#ch-parent-form');
    if (!form) return;
    const val = (name: string) =>
      (form.elements.namedItem(name) as HTMLInputElement | HTMLSelectElement | null)?.value ?? '';
    const kind = (val('kind') || 'real_chore') as JobKind;
    draft = {
      title: val('title'),
      emoji: val('emoji') || '📋',
      kind: PARENT_KINDS.includes(kind) ? kind : 'real_chore',
      targetId: val('targetId') || draft.targetId,
      targetCount: Math.max(1, Math.floor(Number(val('targetCount')) || 1)),
      durationHours: Math.max(1, Math.floor(Number(val('durationHours')) || 24)),
      rewardCoins: Math.max(0, Math.floor(Number(val('rewardCoins')) || 0)),
      depositCoins: Math.max(0, Math.floor(Number(val('depositCoins')) || 0)),
    };
  }

  listen(root, 'click', (e) => {
    const overlay = (e.target as HTMLElement | null)?.classList.contains('ch-overlay')
      ? (e.target as HTMLElement)
      : null;
    if (overlay) {
      signJobId = null;
      paint();
      return;
    }
    const btn = (e.target as HTMLElement | null)?.closest('button');
    if (!btn || !root.contains(btn)) return;
    const act = btn.dataset.act;
    const id = btn.dataset.id ?? '';
    if (act === 'back') opts.onBack();
    else if (act === 'review') {
      signJobId = id;
      paint();
    } else if (act === 'cancel-sign') {
      signJobId = null;
      paint();
    } else if (act === 'sign') {
      const next = signContract(opts.getSave(), id);
      signJobId = null;
      if (next) commitAndPaint(next, COPY.signedOk);
      else paint();
    } else if (act === 'deliver') {
      const res = deliverContractGoods(opts.getSave(), id);
      if (res) commitAndPaint(res.save, COPY.doneOk);
      else {
        toast = COPY.needMats;
        paint();
      }
    } else if (act === 'claim') {
      const res = completeContract(opts.getSave(), id);
      if (res) commitAndPaint(res.save, COPY.doneOk);
    } else if (act === 'verify') {
      opts.onRequestParentPin(COPY.verify, () => {
        const res = completeContract(opts.getSave(), id, Date.now(), true);
        if (res) commitAndPaint(res.save, COPY.doneOk);
      });
    } else if (act === 'ask-break') {
      breakId = id;
      paint();
    } else if (act === 'cancel-break') {
      breakId = null;
      paint();
    } else if (act === 'confirm-break') {
      const res = abandonContract(opts.getSave(), id);
      breakId = null;
      if (res) commitAndPaint(res, COPY.brokeOk);
      else paint();
    } else if (act === 'parent-toggle') {
      if (parentOpen) {
        parentOpen = false;
        paint();
      } else {
        opts.onRequestParentPin(COPY.parentJobs, () => {
          parentOpen = true;
          paint();
        });
      }
    } else if (act === 'delete-parent') {
      commitAndPaint(removeParentJob(opts.getSave(), id));
    }
  });

  listen(root, 'change', (e) => {
    const target = e.target as HTMLElement | null;
    const form = target?.closest('#ch-parent-form');
    if (!form) return;
    readDraftFromForm();
    if (target instanceof HTMLSelectElement && target.name === 'kind') {
      if (draft.kind === 'craft') draft.targetId = TIER1_RECIPE_IDS[0];
      if (draft.kind === 'deliver_mat') draft.targetId = MATERIAL_IDS[0];
      paint();
    }
  });

  listen(root, 'submit', (e) => {
    const form = (e.target as HTMLElement | null)?.closest('#ch-parent-form');
    if (!form) return;
    e.preventDefault();
    readDraftFromForm();
    const title = draft.title.trim();
    if (!title) return;
    const targetId = draft.kind === 'craft' || draft.kind === 'deliver_mat' ? draft.targetId : undefined;
    const standard =
      draft.kind === 'real_chore'
        ? title
        : `${jobKindLabel(draft.kind)}: ${draft.targetCount}${targetId ? ` ${targetLabel(draft.kind, targetId)}` : ''}`;
    const next = addParentJob(opts.getSave(), {
      title,
      emoji: draft.emoji,
      standard,
      kind: draft.kind,
      ...(targetId ? { targetId } : {}),
      targetCount: draft.kind === 'real_chore' ? 1 : draft.targetCount,
      durationHours: draft.durationHours,
      rewardCoins: draft.rewardCoins,
      depositCoins: draft.depositCoins,
    });
    draft = defaultDraft();
    commitAndPaint(next, 'Mom & Dad job posted.');
  });

  listen(root, 'keydown', (e) => {
    if ((e as KeyboardEvent).key === 'Escape' && signJobId) {
      signJobId = null;
      paint();
    }
  });

  paint();

  return {
    element: root,
    cleanup: () => {
      ac.abort();
      root.replaceChildren();
    },
  };
}
