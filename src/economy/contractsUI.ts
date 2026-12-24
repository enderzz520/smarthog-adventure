import './contracts.css';
import { el } from '../ui/dom';
import type { ActiveContract, JobKind, JobOffer, MaterialId, SaveState } from '../types';
import {
  MATERIAL_IDS,
  MATERIAL_LABELS,
  RECIPE_LABELS,
  TIER1_RECIPE_IDS,
  abandonContract,
  addParentJob,
  completeContract,
  creditTier,
  deliverContractGoods,
  ensureScheduledJobs,
  formatRemainingCalm,
  jobKindLabel,
  localDateKey,
  removeParentJob,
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
  breached: 'Breached',
  activeTitle: 'Signed Contracts',
  activeEmpty: 'No signed contracts yet. Pick a job below when you are ready.',
  boardTitle: "Today's Job Board",
  boardHint: 'Read the promise, then sign only if you can finish in time.',
  historyTitle: 'Contract History',
  historyEmpty: 'Finished contracts will show up here.',
  reviewSign: 'Review & Sign',
  alreadySigned: 'Already signed',
  slotsFull: '3 contracts already signed',
  needCoins: 'Need more coins for the deposit',
  promise: 'What you promise to do',
  timeLimit: 'Time limit',
  reward: 'Reward if completed',
  depositNow: 'Deposit frozen now',
  heldEscrow: 'held in escrow',
  breachCost: 'If missed',
  signPromise: 'I Promise — Sign Contract',
  notNow: 'Not Now',
  deliver: 'Deliver Goods',
  claim: 'Claim Reward',
  verify: 'Ask Mum/Dad to Verify (PIN)',
  breakContract: 'Break Contract',
  keepGoing: 'Keep Going',
  confirmBreak: 'Yes, Break Contract',
  depositLost: 'Deposit lost',
  extraPenalty: 'Extra penalty',
  trustDrop: 'Trust drops by 18',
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
  penaltyField: 'Breach Penalty',
  breachNotice: 'Contract Breached Notice',
  breachTeach:
    'A promise ran out of time. The deposit stays with the job, and an extra penalty is taken so we can practise keeping our word. You can rebuild trust with the next finished contract.',
  coinsForfeit: 'Coins forfeited',
  signedOk: 'Contract signed. Deposit is held until you finish.',
  doneOk: 'Promise kept. Deposit returned plus reward.',
  brokeOk: 'Contract ended. Deposit and penalty were taken.',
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
  penaltyCoins: number;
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
    penaltyCoins: 20,
  };
}

function jobById(save: SaveState, jobId: string): JobOffer | undefined {
  return save.jobBoard.find((j) => j.id === jobId);
}

function signedJobIds(save: SaveState): Set<string> {
  return new Set(save.contracts.active.map((c) => c.jobId));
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

function canClaim(c: ActiveContract): boolean {
  if (c.kind === 'real_chore') return false;
  if (c.kind === 'deliver_mat') return false;
  return c.progress >= c.targetCount;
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

  let signJobId: string | null = null;
  let breakId: string | null = null;
  let parentOpen = false;
  let draft = defaultDraft();
  let toast = '';
  let awayBreaches: ActiveContract[] = [];

  const original = opts.getSave();
  const scheduled = ensureScheduledJobs(original, localDateKey());
  const settled = settleExpiredContracts(scheduled);
  if (settled.save !== original) opts.commit(settled.save);
  awayBreaches = settled.breached;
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
      awayBreaches.length > 0 ? breachNotice(awayBreaches) : null,
      toast ? el('p', { className: 'ch-toast', text: toast, attrs: { role: 'status' } }) : null,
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
    tier: { label: string; emoji: string; tone: 'great' | 'good' | 'warn' }
  ): HTMLElement {
    const score = Math.max(0, Math.min(100, save.contracts.creditScore));
    const backBtn = el('button', {
      className: 'ch-btn ch-btn-back',
      text: `← ${COPY.back}`,
      attrs: { type: 'button' },
    });
    backBtn.dataset.act = 'back';
    return el('header', {
      className: 'ch-head',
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
                el('strong', { className: 'ch-stat-value', text: `🪙 ${save.coins}` }),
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
            el('div', {
              className: 'ch-stat',
              children: [
                el('span', { className: 'ch-stat-label', text: COPY.breached }),
                el('strong', { className: 'ch-stat-value', text: `❌ ${save.contracts.breachedCount}` }),
              ],
            }),
          ],
        }),
      ],
    });
  }

  function breachNotice(items: ActiveContract[]): HTMLElement {
    const loss = items.reduce((sum, c) => sum + c.depositCoins + c.penaltyCoins, 0);
    const dismiss = el('button', {
      className: 'ch-btn ch-btn-secondary',
      text: 'I understand',
      attrs: { type: 'button' },
    });
    dismiss.dataset.act = 'dismiss-breach';
    return el('section', {
      className: 'ch-card ch-notice',
      attrs: { role: 'status' },
      children: [
        el('h2', { className: 'ch-h2', text: `📋 ${COPY.breachNotice}` }),
        el('p', { className: 'ch-copy', text: COPY.breachTeach }),
        el('ul', {
          className: 'ch-notice-list',
          children: items.map((c) =>
            el('li', {
              text: `${c.emoji} ${c.title}: ${COPY.coinsForfeit} 🪙 ${c.depositCoins + c.penaltyCoins} (deposit ${c.depositCoins} + penalty ${c.penaltyCoins}). ${COPY.trustDrop}.`,
            })
          ),
        }),
        el('p', {
          className: 'ch-copy',
          text: `${COPY.coinsForfeit} in total: 🪙 ${loss}. Trust is now ${opts.getSave().contracts.creditScore}/100.`,
        }),
        dismiss,
      ],
    });
  }

  function activeSection(save: SaveState, now: number): HTMLElement {
    const cards =
      save.contracts.active.length === 0
        ? [el('p', { className: 'ch-empty', text: COPY.activeEmpty })]
        : save.contracts.active.map((c) => activeCard(save, c, now));
    return el('section', {
      className: 'ch-card',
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
    if (canClaim(c) || (c.kind === 'craft' && c.progress >= c.targetCount)) {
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
      className: 'ch-btn ch-btn-warn',
      text: COPY.breakContract,
      attrs: { type: 'button' },
    });
    breakBtn.dataset.act = 'ask-break';
    breakBtn.dataset.id = c.contractId;
    actions.push(breakBtn);

    let extra: HTMLElement | null = null;
    if (breakId === c.contractId) {
      const yes = el('button', {
        className: 'ch-btn ch-btn-warn',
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
            text: `Breaking this promise: ${COPY.depositLost} 🪙 ${c.depositCoins} + ${COPY.extraPenalty} 🪙 ${c.penaltyCoins}. ${COPY.trustDrop}.`,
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
            el('span', { className: 'ch-emoji', text: c.emoji }),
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
            el('span', { className: 'ch-time', text: formatRemainingCalm(c.deadlineAt, now) }),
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
      className: 'ch-card',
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
    } else if (save.contracts.active.length >= 3) {
      btn.setAttribute('disabled', 'true');
      note = COPY.slotsFull;
    } else if (save.coins < job.depositCoins) {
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
            el('span', { className: 'ch-emoji', text: job.emoji }),
            el('div', {
              children: [
                el('h3', { className: 'ch-h3', text: job.title }),
                el('p', { className: 'ch-copy', text: job.standard }),
                el('p', {
                  className: 'ch-meta',
                  text: `${job.source === 'parent' ? 'Mom & Dad · ' : ''}${jobKindLabel(job.kind)}${target ? ` · ${target}` : ''} · ${job.durationHours}h · 🪙 +${job.rewardCoins} · deposit ${job.depositCoins}`,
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
    const overlay = el('div', { className: 'ch-overlay', attrs: { role: 'presentation' } });
    const dialog = el('div', {
      className: 'ch-scroll',
      attrs: { role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'ch-sign-title' },
      children: [
        el('h2', { className: 'ch-h2', text: '✍️ Contract Scroll', attrs: { id: 'ch-sign-title' } }),
        el('p', { className: 'ch-copy', text: `${job.emoji} ${job.title}` }),
        term(COPY.promise, job.standard),
        term(COPY.timeLimit, `${job.durationHours} ${COPY.hours}`),
        term(COPY.reward, `+🪙 ${job.rewardCoins}`),
        term(COPY.depositNow, `-🪙 ${job.depositCoins} ${COPY.heldEscrow}`),
        term(
          COPY.breachCost,
          `Deposit LOST + extra -🪙 ${job.penaltyCoins} penalty & Trust -18`
        ),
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
      children: [el('strong', { text: `${label}: ` }), value],
    });
  }

  function parentSection(save: SaveState): HTMLElement {
    const toggle = el('button', {
      className: 'ch-btn ch-btn-secondary',
      text: parentOpen ? COPY.parentLock : `🔒 ${COPY.parentUnlock}`,
      attrs: { type: 'button' },
    });
    toggle.dataset.act = 'parent-toggle';

    const kids: Array<Node | null> = [
      el('h2', { className: 'ch-h2', text: `🔒 ${COPY.parentJobs}` }),
      el('p', {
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
          el('div', {
            className: 'ch-parent-list',
            children: parents.map((job) => {
              const del = el('button', {
                className: 'ch-btn ch-btn-warn',
                text: COPY.deleteJob,
                attrs: { type: 'button' },
              });
              del.dataset.act = 'delete-parent';
              del.dataset.id = job.id;
              return el('div', {
                className: 'ch-parent-row',
                children: [
                  el('span', { text: `${job.emoji} ${job.title}` }),
                  del,
                ],
              });
            }),
          })
        );
      }
    }

    return el('section', { className: 'ch-card', children: kids.filter((n): n is Node => n !== null) });
  }

  function parentForm(): HTMLElement {
    const form = el('form', { className: 'ch-form', attrs: { id: 'ch-parent-form' } });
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
      field(COPY.penaltyField, 'number', 'penaltyCoins', String(draft.penaltyCoins)),
      el('button', {
        className: 'ch-btn ch-btn-primary',
        text: COPY.publish,
        attrs: { type: 'submit' },
      })
    );
    return form;
  }

  function field(label: string, type: string, name: string, value: string): HTMLElement {
    const input = el('input', {
      className: 'ch-input',
      attrs: { type, name, value, id: `ch-${name}` },
    });
    return el('label', {
      className: 'ch-label',
      attrs: { for: `ch-${name}` },
      children: [el('span', { text: label }), input],
    });
  }

  function selectField(
    label: string,
    name: string,
    options: Array<{ value: string; label: string }>,
    value: string
  ): HTMLElement {
    const select = el('select', { className: 'ch-input', attrs: { name, id: `ch-${name}` } });
    for (const opt of options) {
      const node = el('option', { text: opt.label, attrs: { value: opt.value } });
      if (opt.value === value) node.selected = true;
      select.append(node);
    }
    return el('label', {
      className: 'ch-label',
      attrs: { for: `ch-${name}` },
      children: [el('span', { text: label }), select],
    });
  }

  function historySection(save: SaveState): HTMLElement {
    const items = [...save.contracts.history].reverse();
    return el('section', {
      className: 'ch-card',
      children: [
        el('h2', { className: 'ch-h2', text: `📒 ${COPY.historyTitle}` }),
        items.length === 0
          ? el('p', { className: 'ch-empty', text: COPY.historyEmpty })
          : el('ul', {
              className: 'ch-history',
              children: items.map((c) =>
                el('li', {
                  className: c.status === 'completed' ? 'ch-hist-ok' : 'ch-hist-bad',
                  text:
                    c.status === 'completed'
                      ? `✅ ${c.emoji} ${c.title}  +${c.rewardCoins}`
                      : `❌ ${c.emoji} ${c.title}  -${c.depositCoins + c.penaltyCoins}`,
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
      penaltyCoins: Math.max(0, Math.floor(Number(val('penaltyCoins')) || 0)),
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
    else if (act === 'dismiss-breach') {
      awayBreaches = [];
      paint();
    } else if (act === 'review') {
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
      if (res) commitAndPaint(res.save, COPY.brokeOk);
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
      penaltyCoins: draft.penaltyCoins,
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
