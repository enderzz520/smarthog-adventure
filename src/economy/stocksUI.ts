import './stocks.css';
import { playSfx } from '../audio';
import { GUESTS } from '../guests';
import type { FxCurrency, HeroId, SaveState, SavingDeposit, SavingPlan } from '../types';
import { el } from '../ui/dom';
import { cashCents, marketTick, marketWaits, restartClock } from './market/broker';
import { dayLabel, money, timeLabel } from './market/charts';
import { dayOf, tickAt } from './market/engine';
import { createMarketView, type MarketTab } from './market/marketUI';
import {
  addPlan,
  cashOutToRealMoney,
  ensureDailyMarketOpen,
  getFxQuote,
  endSaving,
  isDue,
  planIsOpen,
  startSaving,
  minCashOutCoins,
  togglePlan,
  updateFxSettings,
  type FxQuote,
} from './stocks';

const DISCLAIMER = 'Pretend learning money. Zero real money is charged. Zero network calls.';

type TabId = MarketTab | 'offers' | 'bank';
const TABS: ReadonlyArray<readonly [TabId, string]> = [
  ['market', 'Markets'],
  ['portfolio', 'Portfolio'],
  ['news', 'News'],
  ['offers', 'Family savings'],
  ['bank', 'AU$ Bank'],
];
const isMarketTab = (tab: TabId): tab is MarketTab => tab !== 'offers' && tab !== 'bank';

interface PlanDraft {
  title: string;
  coins: string;
  days: string;
  bonus: string;
}

interface ScreenModel {
  save: SaveState;
  heroName: string;
  parentOpen: boolean;
  bankOpen: boolean;
  draft: PlanDraft;
  fxCurrency: FxCurrency;
  fxBase: string;
  fxSpread: string;
  cashRaw: string;
}

export function renderStocksScreen(opts: {
  getSave: () => SaveState;
  commit: (next: SaveState) => void;
  onRequestParentPin: (title: string, onOk: () => void) => void;
  heroName: string;
  onBack: () => void;
}): { element: HTMLElement; cleanup: () => void } {
  const ac = new AbortController();
  let alive = true;
  let tab: TabId = 'market';
  let note = '';
  let parentOpen = false;
  let bankOpen = false;
  let cashTouched = false;
  let cashText = '';
  let fxCurrency: FxCurrency = 'AUD';
  let fxBase = '100';
  let fxSpread = '8';
  const draft: PlanDraft = { title: '', coins: '', days: '', bonus: '' };
  let focusSel: { key: string; start: number | null; end: number | null } | null = null;

  const root = el('section', {
    className: 'stk-root',
    attrs: { role: 'region', 'aria-label': 'Island Exchange' },
  });
  const head = el('header', { className: 'stk-head crayon-frame' });
  const body = el('div', { className: 'stk-body' });

  const opened = ensureDailyMarketOpen(opts.getSave());
  if (opened !== opts.getSave()) opts.commit(opened);

  function rememberFocus(): void {
    const active = document.activeElement;
    if (!(active instanceof HTMLElement) || !root.contains(active)) return;
    const key = active.getAttribute('data-focus');
    if (!key) return;
    if (active instanceof HTMLInputElement) {
      focusSel = { key, start: active.selectionStart, end: active.selectionEnd };
    } else {
      focusSel = { key, start: null, end: null };
    }
  }

  function restoreFocus(): void {
    if (!focusSel) return;
    const esc = window.CSS?.escape ? window.CSS.escape(focusSel.key) : focusSel.key;
    const node = root.querySelector(`[data-focus="${esc}"]`);
    if (node instanceof HTMLElement) {
      node.focus();
      if (node instanceof HTMLInputElement && focusSel.start != null && focusSel.end != null) {
        node.setSelectionRange(focusSel.start, focusSel.end);
      }
    }
    focusSel = null;
  }

  function model(): ScreenModel {
    const save = opts.getSave();
    const quote = getFxQuote(save.market.fx);
    return {
      save,
      heroName: opts.heroName,
      parentOpen,
      bankOpen,
      draft,
      fxCurrency,
      fxBase,
      fxSpread,
      cashRaw: cashTouched ? cashText : String(quote.cashOutRate),
    };
  }

  const market = createMarketView({
    getSave: opts.getSave,
    commit: (next) => {
      opts.commit(next);
      paint();
    },
    showMarkets: () => {
      tab = 'market';
      paint();
    },
  });
  root.append(head, body, market.sheet);
  const darkDevice = window.matchMedia('(prefers-color-scheme: dark)');
  darkDevice.addEventListener('change', () => paint(), { signal: ac.signal });

  function paintHead(save: SaveState): void {
    const dark = (save.portfolio.theme || (darkDevice.matches ? 'dark' : 'light')) === 'dark';
    root.className = `stk-root${dark ? ' is-dark' : ''}${save.reducedMotion ? ' stk-calm' : ''}`;
    const tick = marketTick(save);
    head.replaceChildren(
      button('‹', 'stk-btn stk-back', 'back', { 'aria-label': 'Back to Town' }),
      el('div', {
        className: 'stk-brand',
        children: [
          el('h1', { text: 'Island Exchange' }),
          el('span', { className: 'stk-dim', text: `${dayLabel(dayOf(tick), { weekday: 'short', day: 'numeric', month: 'short' })}, ${timeLabel(tick)}` }),
        ],
      }),
      el('div', {
        className: 'stk-tabs',
        attrs: { role: 'group', 'aria-label': 'Pages' },
        children: TABS.map(([id, label]) => button(label, 'stk-tab', 'tab', { 'data-tab': id, 'aria-pressed': String(tab === id) })),
      }),
      el('div', {
        className: 'stk-cash',
        children: [el('span', { className: 'stk-dim', text: 'Your cash' }), el('strong', { text: money(cashCents(save)) })],
      }),
      button(dark ? '☀' : '☾', 'stk-btn stk-theme', 'theme', { 'data-to': dark ? 'light' : 'dark', 'aria-label': dark ? 'Light colours' : 'Dark colours' })
    );
    if (marketWaits(save)) {
      head.append(
        el('p', {
          className: 'stk-waits',
          children: [
            el('span', { text: 'This iPad’s clock went back, so prices are waiting for the time to catch up. Your shares and coins are safe.' }),
            button('Parent: fix the clock', 'stk-btn', 'pin-clock'),
          ],
        })
      );
    }
  }

  function paint(): void {
    if (!alive || ac.signal.aborted) return;
    const m = model();
    paintHead(m.save);
    if (isMarketTab(tab)) {
      if (body.firstChild !== market.element) body.replaceChildren(market.element);
      market.paint(tab);
      restoreFocus();
      return;
    }
    const page = el('div', { className: 'stk-page', children: [renderNote(note), tab === 'offers' ? renderOffers(m) : renderBank(m)] });
    const scroll = body.firstElementChild?.scrollTop ?? 0;
    const same = body.dataset.tab === tab;
    body.dataset.tab = tab;
    body.replaceChildren(page);
    if (same) page.scrollTop = scroll;
    restoreFocus();
  }

  // Prices step every two minutes; the page follows without being touched
  const timer = window.setInterval(() => {
    if (document.hidden || market.busy()) return;
    const save = opts.getSave();
    const next = ensureDailyMarketOpen(save);
    if (next === save) return;
    opts.commit(next);
    if (isMarketTab(tab)) paint();
    else paintHead(next);
    market.refreshTicket();
  }, 5000);

  function commitNext(next: SaveState, message: string, sound: 'click' | 'gentle' | 'correct'): void {
    note = message;
    playSfx(sound, next.muted);
    opts.commit(next);
    paint();
  }

  function fail(message: string, muted: boolean): void {
    note = message;
    playSfx('gentle', muted);
    paint();
  }

  root.addEventListener('click', (event) => onClick(event), { signal: ac.signal });
  root.addEventListener('input', (event) => onInput(event), { signal: ac.signal });

  function onInput(event: Event): void {
    if (!(event.target instanceof HTMLInputElement)) return;
    const field = event.target.dataset.field;
    if (!field) return;
    rememberFocus();
    const value = event.target.value;
    if (field === 'cash') {
      cashTouched = true;
      cashText = value;
    } else if (field === 'post-title') draft.title = value;
    else if (field === 'post-coins') draft.coins = value;
    else if (field === 'post-days') draft.days = value;
    else if (field === 'post-bonus') draft.bonus = value;
    else if (field === 'fx-base') fxBase = value;
    else if (field === 'fx-spread') fxSpread = value;
    else return;
    paint();
  }

  function onClick(event: Event): void {
    if (!(event.target instanceof Element)) return;
    const node = event.target.closest('[data-act]');
    if (!(node instanceof HTMLElement) || node.hasAttribute('disabled')) return;
    const act = node.dataset.act;
    if (!act) return;
    rememberFocus();
    const save = opts.getSave();

    if (act === 'tab') {
      const next = node.dataset.tab;
      const known = TABS.find(([id]) => id === next);
      if (known) tab = known[0];
      note = '';
      playSfx('click', save.muted);
      paint();
      return;
    }
    if (act === 'back') {
      opts.onBack();
      return;
    }
    if (act === 'theme') {
      const theme = node.dataset.to === 'dark' ? 'dark' : 'light';
      opts.commit({ ...save, portfolio: { ...save.portfolio, theme } });
      paint();
      return;
    }
    if (act === 'pin-clock') {
      opts.onRequestParentPin('Restart the market at this iPad’s time', () => {
        opts.commit(ensureDailyMarketOpen(restartClock(opts.getSave())));
        paint();
      });
      return;
    }
    if (act === 'save-start' && node.dataset.id) {
      const latest = ensureDailyMarketOpen(save);
      const next = startSaving(latest, node.dataset.id);
      if (next) commitNext(next, 'Your coins are saved. You can take them back any time.', 'click');
      else fail('You need more coins for this plan.', save.muted);
      return;
    }
    if (act === 'save-end' && node.dataset.id) {
      const before = save.portfolio.deposits.find((d) => d.planId === node.dataset.id);
      const result = endSaving(save, node.dataset.id);
      if (!before || !result) return;
      const early = result.paid === before.coins;
      commitNext(result.save, early ? `All ${fmtCoins(result.paid)} coins are back with you.` : `You got ${fmtCoins(result.paid)} coins: ${fmtCoins(before.coins)} saved and ${fmtCoins(before.bonus)} extra.`, early ? 'click' : 'correct');
      return;
    }
    if (act === 'pin-offer') {
      opts.onRequestParentPin('Set a saving plan', () => {
        parentOpen = true;
        note = '';
        paint();
      });
      return;
    }
    if (act === 'offer-close') {
      parentOpen = false;
      paint();
      return;
    }
    if (act === 'offer-post') {
      postPlan(save);
      return;
    }
    if (act === 'offer-toggle' && node.dataset.id) {
      const next = togglePlan(save, node.dataset.id);
      commitNext(next, 'Saving plan changed.', 'click');
      return;
    }
    if (act === 'pin-cash') {
      const quote = getFxQuote(save.market.fx);
      const coins = Number(cashTouched ? cashText : String(quote.cashOutRate));
      const reason = cashBlockReason(save, coins, quote);
      if (reason) {
        fail(reason, save.muted);
        return;
      }
      opts.onRequestParentPin(`Approve cash-out on ${dayLabel(dayOf(marketTick(save)), { weekday: 'short', day: 'numeric', month: 'short' })}`, () => {
        const latest = ensureDailyMarketOpen(opts.getSave());
        const latestQuote = getFxQuote(latest.market.fx);
        const latestCoins = Number(cashTouched ? cashText : String(latestQuote.cashOutRate));
        const blocked = cashBlockReason(latest, latestCoins, latestQuote);
        if (blocked) {
          fail(blocked, latest.muted);
          return;
        }
        const result = cashOutToRealMoney(latest, latestCoins);
        if (!result) {
          fail('That cash-out did not go through.', latest.muted);
          return;
        }
        const symbol = getFxQuote(result.save.market.fx).symbol;
        commitNext(result.save, `Cashed out ${fmtMoney(symbol, result.record.realAmount)}.`, 'correct');
      });
      return;
    }
    if (act === 'cash-one') {
      const quote = getFxQuote(save.market.fx);
      cashTouched = true;
      cashText = String(quote.cashOutRate);
      paint();
      return;
    }
    if (act === 'pin-bank') {
      fxCurrency = save.market.fx.currency;
      fxBase = String(save.market.fx.baseCoinsPerUnit);
      fxSpread = String(save.market.fx.spreadPct);
      opts.onRequestParentPin('Bank settings', () => {
        bankOpen = true;
        note = '';
        paint();
      });
      return;
    }
    if (act === 'bank-close') {
      bankOpen = false;
      paint();
      return;
    }
    if (act === 'fx-currency') {
      const currency = node.dataset.currency;
      if (currency === 'AUD' || currency === 'USD' || currency === 'CNY') {
        fxCurrency = currency;
        paint();
      }
      return;
    }
    if (act === 'fx-save') {
      saveBank(save);
    }
  }

  function postPlan(save: SaveState): void {
    const next = addPlan(save, { title: draft.title, coins: whole(draft.coins) ?? 0, days: whole(draft.days) ?? 0, bonus: whole(draft.bonus) ?? 0 });
    if (!next) {
      fail('Fill in every box: a name, coins (1 to 100,000), days (1 to 365) and extra coins (1 to 100,000).', save.muted);
      return;
    }
    Object.assign(draft, { title: '', coins: '', days: '', bonus: '' });
    commitNext(next, 'Saving plan is ready.', 'click');
  }

  function saveBank(save: SaveState): void {
    const base = Number(fxBase);
    const spread = Number(fxSpread);
    if (!Number.isInteger(base) || base < 1 || base > 10_000) {
      fail('Base coins must be a whole number from 1 to 10000.', save.muted);
      return;
    }
    if (!Number.isInteger(spread) || spread < 0 || spread > 30) {
      fail('Spread must be a whole number from 0 to 30.', save.muted);
      return;
    }
    const next = updateFxSettings(save, { currency: fxCurrency, baseCoinsPerUnit: base, spreadPct: spread });
    commitNext(next, 'Bank settings saved.', 'click');
  }

  paint();

  return {
    element: root,
    cleanup: () => {
      alive = false;
      ac.abort();
      window.clearInterval(timer);
      market.cleanup();
      root.replaceChildren();
    },
  };
}

function fmtCoins(n: number): string {
  const rounded = Math.round(n * 100) / 100;
  if (Number.isInteger(rounded)) return rounded.toLocaleString('en-AU');
  return rounded.toLocaleString('en-AU', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function fmtMoney(symbol: string, amount: number): string {
  return `${symbol}${amount.toFixed(2)}`;
}

function heroLabel(id: HeroId, currentId: HeroId, currentName: string): string {
  if (id === currentId) return currentName;
  if (id === 'smarthog') return 'SmartHog';
  if (id === 'marble') return 'Eggyman';
  return GUESTS[id].name;
}

function whole(value: string): number | null {
  return /^\d{1,6}$/.test(value.trim()) ? Number(value) : null;
}

function button(text: string, className: string, act: string, extra?: Record<string, string>, disabled = false): HTMLButtonElement {
  const attrs: Record<string, string> = {
    type: 'button',
    'data-act': act,
    'data-focus': [act, extra?.['data-id'], extra?.['data-qty'], extra?.['data-tab'], extra?.['data-currency'], extra?.['data-dir']].filter(Boolean).join(':'),
    ...(extra ?? {}),
  };
  if (disabled) attrs.disabled = 'disabled';
  return el('button', { className, text, attrs });
}

function field(label: string, name: string, value: string, numeric = false, maxLength = 0): HTMLLabelElement {
  const attrs: Record<string, string> = {
    'data-field': name,
    'data-focus': name,
    value,
    type: 'text',
    autocomplete: 'off',
  };
  if (numeric) attrs.inputmode = 'numeric';
  if (maxLength > 0) attrs.maxlength = String(maxLength);
  return el('label', {
    className: 'stk-label',
    children: [
      el('span', { className: 'stk-label-text', text: label }),
      el('input', { className: 'stk-input', attrs }),
    ],
  });
}

function renderNote(note: string): HTMLElement {
  return el('p', {
    className: `stk-note${note ? '' : ' is-empty'}`,
    text: note || ' ',
    attrs: { role: 'status', 'aria-live': 'polite' },
  });
}

function renderOffers(m: ScreenModel): HTMLElement {
  const { save } = m;
  const open = save.market.plans.filter((plan) => planIsOpen(save, plan));
  const { deposits } = save.portfolio;
  const retired = save.market.retiredOffers;
  const history = [...save.portfolio.offerHistory].reverse();
  return el('div', {
    className: 'stk-panel',
    children: [
      el('p', { className: 'stk-disclaimer', text: DISCLAIMER }),
      el('p', {
        className: 'stk-hint',
        text: 'Put coins away for some days and get extra coins at the end. Need them sooner? Take them all back any time, just without the extra.',
      }),
      retired.length > 0
        ? el('p', {
            className: 'stk-advice',
            text: `For parents: the old win-or-lose offers are closed (${retired.join(', ')}). No coins were waiting in them. Please set a saving plan instead.`,
          })
        : null,
      ...(deposits.length > 0
        ? [el('h2', { className: 'stk-kicker', text: 'Your savings' }), el('div', { className: 'stk-cards', children: deposits.map((d) => depositCard(d, save)) })]
        : []),
      el('h2', { className: 'stk-kicker', text: 'Saving plans' }),
      open.length === 0
        ? el('p', { className: 'stk-empty', text: 'No plans to start right now. A parent can set one.' })
        : el('div', { className: 'stk-cards', children: open.map((plan) => planCard(plan, save)) }),
      m.parentOpen ? parentForm(m) : button('🔒 Set a saving plan (Parent PIN)', 'stk-btn stk-btn-pin', 'pin-offer'),
      history.length === 0
        ? null
        : el('section', {
            className: 'stk-results crayon-frame',
            children: [
              el('h2', { className: 'stk-kicker', text: 'Old offers' }),
              ...history.map((bet) => el('p', { className: 'stk-result', text: `${bet.title}: put in ${bet.invested}, got ${bet.returned} back.` })),
            ],
          }),
    ],
  });
}

const days = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`;

function planCard(plan: SavingPlan, save: SaveState): HTMLElement {
  const short = plan.coins - save.coins;
  return el('article', {
    className: 'stk-offer crayon-frame',
    children: [
      el('h3', { className: 'stk-name', text: plan.title }),
      el('p', { text: `Save ${fmtCoins(plan.coins)} coins for ${days(plan.days)}. Get ${fmtCoins(plan.coins + plan.bonus)} back.` }),
      el('p', { className: 'stk-hold', text: short > 0 ? `You need ${fmtCoins(short)} more coins to start.` : `That is ${fmtCoins(plan.bonus)} extra.` }),
      button('Start saving', 'stk-btn stk-btn-buy', 'save-start', { 'data-id': plan.id, 'aria-label': `Start saving: ${plan.title}` }, short > 0),
    ],
  });
}

function depositCard(d: SavingDeposit, save: SaveState): HTMLElement {
  const due = isDue(save, d);
  const left = Math.ceil((d.due - save.market.clock) / 86_400_000);
  return el('article', {
    className: 'stk-offer crayon-frame',
    children: [
      el('h3', { className: 'stk-name', text: d.title }),
      el('p', { text: due ? `Ready: ${fmtCoins(d.coins)} saved and ${fmtCoins(d.bonus)} extra.` : `${fmtCoins(d.coins)} coins saved. ${fmtCoins(d.coins + d.bonus)} back on ${dayLabel(dayOf(tickAt(d.due)))}.` }),
      el('p', { className: 'stk-hold', text: due ? 'Collect it whenever you like.' : `${days(left)} to go.` }),
      due
        ? button(`Collect ${fmtCoins(d.coins + d.bonus)} coins`, 'stk-btn stk-btn-buy', 'save-end', { 'data-id': d.planId })
        : button(`Take back ${fmtCoins(d.coins)} coins now`, 'stk-btn', 'save-end', { 'data-id': d.planId }),
    ],
  });
}

function parentForm(m: ScreenModel): HTMLElement {
  const [coins, length, bonus] = [whole(m.draft.coins), whole(m.draft.days), whole(m.draft.bonus)];
  return el('section', {
    className: 'stk-form',
    children: [
      el('h2', { className: 'stk-kicker', text: 'Set a saving plan' }),
      el('p', { className: 'stk-hint', text: 'You choose every number. Each child can finish a plan once. Taking coins back early costs nothing.' }),
      el('div', {
        className: 'stk-form-grid',
        children: [
          field('Name', 'post-title', m.draft.title, false, 60),
          field('Coins to save', 'post-coins', m.draft.coins, true, 6),
          field('Days', 'post-days', m.draft.days, true, 3),
          field('Extra coins at the end', 'post-bonus', m.draft.bonus, true, 6),
        ],
      }),
      coins && length && bonus
        ? el('p', { className: 'stk-odd', text: `Your child puts in ${fmtCoins(coins)}, waits ${days(length)}, and gets ${fmtCoins(coins + bonus)} back.` })
        : null,
      button('Add this plan', 'stk-btn stk-btn-buy', 'offer-post'),
      m.save.market.plans.length === 0
        ? null
        : el('div', {
            children: m.save.market.plans.map((plan) =>
              el('div', {
                className: 'stk-toggle-row',
                children: [
                  el('p', { className: 'stk-hold', text: `${plan.title}: ${fmtCoins(plan.coins)} for ${days(plan.days)}, ${fmtCoins(plan.bonus)} extra · ${plan.active ? 'On' : 'Off'}` }),
                  button(plan.active ? 'Turn off' : 'Turn on', 'stk-btn', 'offer-toggle', { 'data-id': plan.id }),
                ],
              })
            ),
          }),
      button('Close parent tools', 'stk-btn', 'offer-close'),
    ],
  });
}

function cashBlockReason(save: SaveState, coins: number, quote: FxQuote): string | null {
  const min = minCashOutCoins(quote.cashOutRate);
  if (!Number.isInteger(coins)) return 'Type a whole number of coins.';
  if (coins < min) return `Today’s smallest cash-out is ${min} coins. That is a quarter of the bank rate, and at least 10.`;
  if (coins > save.coins) return `You only have ${fmtCoins(save.coins)} coins.`;
  return null;
}

function renderBank(m: ScreenModel): HTMLElement {
  const { save } = m;
  const quote = getFxQuote(save.market.fx);
  const coins = Number(m.cashRaw);
  const min = minCashOutCoins(quote.cashOutRate);
  const blocked = cashBlockReason(save, coins, quote);
  const cashValue = blocked ? null : Math.round((coins / quote.cashOutRate) * 100) / 100;
  const midValue = blocked || quote.midRate <= 0 ? null : Math.round((coins / quote.midRate) * 100) / 100;
  const gap = cashValue != null && midValue != null ? Math.round((midValue - cashValue) * 100) / 100 : null;
  const history = [...save.market.cashOuts].reverse();
  return el('div', {
    className: 'stk-panel',
    children: [
      el('p', { className: 'stk-disclaimer', text: DISCLAIMER }),
      el('section', {
        className: 'stk-board crayon-frame',
        children: [
          el('p', { className: 'stk-kicker', text: 'Bank Cash-Out Rate' }),
          el('p', { className: 'stk-rate-hero', text: String(quote.cashOutRate) }),
          el('p', { className: 'stk-rate-unit', text: `1 ${quote.symbol} = ${quote.cashOutRate} coins (Bank Cash-Out Rate)` }),
          el('div', {
            className: 'stk-compare',
            children: [
              el('p', { className: 'stk-compare-item', text: `Mid Rate: ${quote.midRate} coins` }),
              el('p', { className: 'stk-compare-item', text: `Spread Fee: ${quote.spreadPct}%` }),
              el('p', { className: 'stk-compare-item', text: `Buy-in rate: ${quote.buyInRate} coins for 1 ${quote.symbol}` }),
            ],
          }),
          el('p', { className: `stk-advice${quote.isGoodDay ? ' is-good' : ' is-wait'}`, text: quote.advice }),
        ],
      }),
      el('section', {
        className: 'stk-calc crayon-frame',
        children: [
          el('h2', { className: 'stk-kicker', text: 'Coin to real-money calculator' }),
          el('p', { className: 'stk-hint', text: 'Pretend money only. The bank asks for more coins than the mid rate. That gap is the spread.' }),
          field('Coins to cash out', 'cash', m.cashRaw, true),
          button(`Use 1 ${quote.symbol}`, 'stk-btn', 'cash-one'),
          el('p', { className: 'stk-hold', text: `Smallest cash-out today: ${min} coins.` }),
          blocked
            ? el('p', { className: 'stk-calc-out', text: blocked })
            : el('div', {
                className: 'stk-calc-out',
                children: [
                  el('p', { text: `${fmtCoins(coins)} coins → ${fmtMoney(quote.symbol, cashValue ?? 0)}` }),
                  el('p', { text: `Mid rate would pay ${fmtMoney(quote.symbol, midValue ?? 0)}.` }),
                  el('p', {
                    className: 'stk-spread-line',
                    text:
                      gap != null && gap > 0
                        ? `The spread keeps ${fmtMoney(quote.symbol, gap)}.`
                        : 'No spread on this amount. The bank rate matches the mid rate.',
                  }),
                ],
              }),
          button('🔒 Approve Cash-Out (Parent PIN)', 'stk-btn stk-btn-pin', 'pin-cash'),
        ],
      }),
      el('section', {
        className: 'stk-ledger crayon-frame',
        children: [
          el('h2', { className: 'stk-kicker', text: 'Cash-Out History' }),
          history.length === 0
            ? el('p', { className: 'stk-empty', text: 'No cash-outs yet.' })
            : el('div', {
                className: 'stk-news-list',
                children: history.map((row) => {
                  const symbol = row.currency === 'USD' ? 'US$' : row.currency === 'CNY' ? '¥' : 'AU$';
                  const when = new Date(row.at);
                  const date = Number.isNaN(when.getTime()) ? '' : when.toLocaleDateString('en-AU', { day: 'numeric', month: 'short' });
                  return el('p', {
                    className: 'stk-ledger-row',
                    text: `${fmtMoney(symbol, row.realAmount)} · ${row.coinsSpent} coins · ${heroLabel(row.heroId, save.heroId, m.heroName)} · ${date}`,
                  });
                }),
              }),
        ],
      }),
      m.bankOpen ? bankForm(m) : button('🔒 Bank Settings (Parent PIN)', 'stk-btn stk-btn-pin', 'pin-bank'),
    ],
  });
}

function bankForm(m: ScreenModel): HTMLElement {
  const currencies: FxCurrency[] = ['AUD', 'USD', 'CNY'];
  return el('section', {
    className: 'stk-form',
    children: [
      el('h2', { className: 'stk-kicker', text: 'Bank settings' }),
      el('p', { className: 'stk-hint', text: 'Base is how many coins match 1 unit before the fee. Spread is the bank’s extra percent.' }),
      el('div', {
        className: 'stk-actions stk-currencies',
        children: currencies.map((currency) =>
          button(currency === 'AUD' ? 'AU$' : currency === 'USD' ? 'US$' : '¥', `stk-btn${m.fxCurrency === currency ? ' is-on' : ''}`, 'fx-currency', {
            'data-currency': currency,
            'aria-pressed': m.fxCurrency === currency ? 'true' : 'false',
          })
        ),
      }),
      field('Base coins for 1 unit', 'fx-base', m.fxBase, true),
      field('Spread fee %', 'fx-spread', m.fxSpread, true),
      button('Save bank settings', 'stk-btn stk-btn-buy', 'fx-save'),
      button('Close bank settings', 'stk-btn', 'bank-close'),
    ],
  });
}
