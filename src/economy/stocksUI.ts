import './stocks.css';
import { playSfx } from '../audio';
import { GUESTS } from '../guests';
import type { FxCurrency, HeroId, ParentOffer, SaveState } from '../types';
import { el } from '../ui/dom';
import { cashCents, marketTick, marketWaits, restartClock, syncMarket } from './market/broker';
import { dayLabel, money, timeLabel } from './market/charts';
import { dayOf } from './market/engine';
import { createMarketView, type MarketTab } from './market/marketUI';
import {
  addParentOffer,
  cashOutToRealMoney,
  ensureDailyMarketOpen,
  getFxQuote,
  investInParentOffer,
  minCashOutCoins,
  toggleParentOffer,
  updateFxSettings,
  type FxQuote,
} from './stocks';

const DAY_MS = 86_400_000;
const DISCLAIMER = 'Pretend learning money. Zero real money is charged. Zero network calls.';

type TabId = MarketTab | 'offers' | 'bank';
const TABS: ReadonlyArray<readonly [TabId, string]> = [
  ['market', 'Markets'],
  ['portfolio', 'Portfolio'],
  ['news', 'News'],
  ['offers', 'Family offers'],
  ['bank', 'AU$ Bank'],
];
const isMarketTab = (tab: TabId): tab is MarketTab => tab !== 'offers' && tab !== 'bank';

interface OfferDraft {
  title: string;
  emoji: string;
  detail: string;
  min: string;
  max: string;
  winChance: string;
  winReturn: string;
  loseReturn: string;
}

interface ScreenModel {
  save: SaveState;
  heroName: string;
  offerText: Record<string, string>;
  parentOpen: boolean;
  bankOpen: boolean;
  draft: OfferDraft;
  fxCurrency: FxCurrency;
  fxBase: string;
  fxSpread: string;
  cashRaw: string;
  now: number;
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
  const offerText: Record<string, string> = {};
  let fxCurrency: FxCurrency = 'AUD';
  let fxBase = '100';
  let fxSpread = '8';
  const draft: OfferDraft = {
    title: '',
    emoji: '🎁',
    detail: '',
    min: '10',
    max: '50',
    winChance: '50',
    winReturn: '150',
    loseReturn: '50',
  };
  let focusSel: { key: string; start: number | null; end: number | null } | null = null;

  const root = el('section', {
    className: 'stk-root',
    attrs: { role: 'region', 'aria-label': 'Island Exchange' },
  });
  const head = el('header', { className: 'stk-head' });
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
      offerText,
      parentOpen,
      bankOpen,
      draft,
      fxCurrency,
      fxBase,
      fxSpread,
      cashRaw: cashTouched ? cashText : String(quote.cashOutRate),
      now: Date.now(),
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
    const next = syncMarket(save);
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
    if (field === 'offer-amt' && event.target.dataset.id) {
      offerText[event.target.dataset.id] = value;
    } else if (field === 'cash') {
      cashTouched = true;
      cashText = value;
    } else if (field === 'post-title') draft.title = value;
    else if (field === 'post-emoji') draft.emoji = value;
    else if (field === 'post-detail') draft.detail = value;
    else if (field === 'post-min') draft.min = value;
    else if (field === 'post-max') draft.max = value;
    else if (field === 'post-win') draft.winChance = value;
    else if (field === 'post-winret') draft.winReturn = value;
    else if (field === 'post-loseret') draft.loseReturn = value;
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
        opts.commit(restartClock(opts.getSave()));
        paint();
      });
      return;
    }
    if (act === 'offer-step' && node.dataset.id) {
      const offer = save.market.parentOffers.find((item) => item.id === node.dataset.id);
      if (!offer) return;
      const delta = Number(node.dataset.dir);
      const current = Number(offerText[offer.id] ?? offer.minCoins);
      const base = Number.isInteger(current) ? current : offer.minCoins;
      const amount = Math.min(offer.maxCoins, Math.max(offer.minCoins, base + (Number.isFinite(delta) ? delta : 0)));
      offerText[offer.id] = String(amount);
      paint();
      return;
    }
    if (act === 'offer-invest' && node.dataset.id) {
      invest(save, node.dataset.id);
      return;
    }
    if (act === 'pin-offer') {
      opts.onRequestParentPin('Post a family offer', () => {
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
      postOffer(save);
      return;
    }
    if (act === 'offer-toggle' && node.dataset.id) {
      const next = toggleParentOffer(save, node.dataset.id);
      if (next === save) {
        fail('That offer is not here.', save.muted);
        return;
      }
      commitNext(next, next.market.parentOffers.find((item) => item.id === node.dataset.id)?.active ? 'Offer turned on.' : 'Offer turned off.', 'click');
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
      opts.onRequestParentPin('Approve cash-out', () => {
        const latest = opts.getSave();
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

  function invest(save: SaveState, offerId: string): void {
    const offer = save.market.parentOffers.find((item) => item.id === offerId);
    if (!offer) {
      fail('That offer is gone.', save.muted);
      return;
    }
    const amount = Number(offerText[offer.id] ?? offer.minCoins);
    if (!Number.isInteger(amount)) {
      fail('Type a whole number of coins.', save.muted);
      return;
    }
    if (amount < offer.minCoins || amount > offer.maxCoins) {
      fail(`Use between ${offer.minCoins} and ${offer.maxCoins} coins.`, save.muted);
      return;
    }
    if (save.coins < amount) {
      fail('You need more coins for that.', save.muted);
      return;
    }
    const result = investInParentOffer(save, offerId, amount);
    if (!result) {
      fail('That offer is closed, or you already tried it once.', save.muted);
      return;
    }
    const message = result.bet.won
      ? `You got ${result.bet.returned} coins back.`
      : result.bet.returned === 0
        ? 'You got 0 coins back. That is a total loss.'
        : `You got ${result.bet.returned} coins back. That is less than you put in.`;
    commitNext(result.save, message, result.bet.won ? 'correct' : 'gentle');
  }

  function postOffer(save: SaveState): void {
    const title = draft.title.trim();
    const min = Number(draft.min);
    const max = Number(draft.max);
    const winChance = Number(draft.winChance);
    const winReturn = Number(draft.winReturn);
    const loseReturn = Number(draft.loseReturn);
    if (!title) {
      fail('Add a title so your child knows the offer.', save.muted);
      return;
    }
    if (!Number.isInteger(min) || !Number.isInteger(max) || min < 1 || max < min) {
      fail('Min and max coins need whole numbers, and max must be at least min.', save.muted);
      return;
    }
    if (!Number.isInteger(winChance) || winChance < 0 || winChance > 100) {
      fail('Win chance must be a whole number from 0 to 100.', save.muted);
      return;
    }
    if (!Number.isInteger(winReturn) || winReturn < 0 || winReturn > 1000) {
      fail('Win return must be a whole number from 0 to 1000.', save.muted);
      return;
    }
    if (!Number.isInteger(loseReturn) || loseReturn < 0 || loseReturn > 200) {
      fail('Lose return must be a whole number from 0 to 200.', save.muted);
      return;
    }
    const next = addParentOffer(save, {
      title,
      emoji: draft.emoji.trim() || '🎁',
      detail: draft.detail.trim(),
      minCoins: min,
      maxCoins: max,
      winChancePct: winChance,
      winReturnPct: winReturn,
      loseReturnPct: loseReturn,
      expiresAt: Date.now() + 30 * DAY_MS,
    });
    draft.title = '';
    draft.detail = '';
    commitNext(next, 'Offer posted for 30 days.', 'click');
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

function offerIsOpen(offer: ParentOffer, claimed: readonly string[], now: number): boolean {
  return offer.active && now < offer.expiresAt && !claimed.includes(offer.id);
}

function whole(value: string): number | null {
  const n = Number(value);
  return Number.isInteger(n) ? n : null;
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
  const open = save.market.parentOffers.filter((offer) => offerIsOpen(offer, save.portfolio.claimedOfferIds, m.now));
  const history = [...save.portfolio.offerHistory].reverse();
  return el('div', {
    className: 'stk-panel',
    children: [
      el('p', { className: 'stk-disclaimer', text: DISCLAIMER }),
      el('p', {
        className: 'stk-hint',
        text: 'A parent writes the chance before you invest. You can try each offer once. You might get coins back, or lose them.',
      }),
      open.length === 0
        ? el('p', { className: 'stk-empty', text: 'No offers yet. A parent can post one.' })
        : el('div', { className: 'stk-cards', children: open.map((offer) => offerCard(offer, m)) }),
      el('section', {
        className: 'stk-results',
        children: [
          el('h2', { className: 'stk-kicker', text: 'Recent Offer Results' }),
          history.length === 0
            ? el('p', { className: 'stk-empty', text: 'No investments yet.' })
            : el('div', {
                className: 'stk-news-list',
                children: history.map((bet) =>
                  el('p', {
                    className: `stk-result${bet.won ? ' is-win' : ' is-loss'}`,
                    text: bet.won
                      ? `${bet.title}: put in ${bet.invested}, got ${bet.returned} back.`
                      : bet.returned === 0
                        ? `${bet.title}: put in ${bet.invested}, got 0 back. Total loss.`
                        : `${bet.title}: put in ${bet.invested}, got ${bet.returned} back.`,
                  })
                ),
              }),
        ],
      }),
      m.parentOpen ? parentForm(m) : button('🔒 Post New Offer (Parent PIN)', 'stk-btn stk-btn-pin', 'pin-offer'),
    ],
  });
}

function offerCard(offer: ParentOffer, m: ScreenModel): HTMLElement {
  const amount = m.offerText[offer.id] ?? String(offer.minCoins);
  const loseAll = offer.loseReturnPct <= 0;
  const days = Math.ceil((offer.expiresAt - m.now) / DAY_MS);
  return el('article', {
    className: 'stk-card stk-offer',
    children: [
      el('div', {
        className: 'stk-card-top',
        children: [
          el('span', { className: 'stk-emoji', text: offer.emoji, attrs: { 'aria-hidden': 'true' } }),
          el('div', {
            children: [
              el('h3', { className: 'stk-name', text: offer.title }),
              offer.detail ? el('p', { className: 'stk-sector', text: offer.detail }) : null,
            ],
          }),
        ],
      }),
      el('div', {
        className: 'stk-odds',
        children: [
          el('p', { className: 'stk-odd', text: `Win chance: ${offer.winChancePct}%` }),
          el('p', { className: 'stk-odd', text: `Win return: ${offer.winReturnPct}% back` }),
          el('p', {
            className: `stk-odd${loseAll ? ' is-loseall' : ''}`,
            text: loseAll ? `Lose return: ${offer.loseReturnPct}% — you lose it all` : `Lose return: ${offer.loseReturnPct}% back`,
          }),
        ],
      }),
      el('p', { className: 'stk-hold', text: `Min ${offer.minCoins} · Max ${offer.maxCoins} coins · ${days <= 1 ? 'Ends today' : `Ends in ${days} days`}` }),
      el('div', {
        className: 'stk-stepper',
        children: [
          button('−', 'stk-btn stk-step', 'offer-step', { 'data-id': offer.id, 'data-dir': '-1', 'aria-label': `Fewer coins for ${offer.title}` }),
          el('label', {
            className: 'stk-amt',
            children: [
              el('span', { className: 'stk-visually-hidden', text: `Coins to invest in ${offer.title}` }),
              el('input', {
                className: 'stk-input',
                attrs: {
                  'data-field': 'offer-amt',
                  'data-focus': `offer-amt:${offer.id}`,
                  'data-id': offer.id,
                  value: amount,
                  type: 'text',
                  inputmode: 'numeric',
                  autocomplete: 'off',
                },
              }),
            ],
          }),
          button('+', 'stk-btn stk-step', 'offer-step', { 'data-id': offer.id, 'data-dir': '1', 'aria-label': `More coins for ${offer.title}` }),
        ],
      }),
      button('Invest Now', 'stk-btn stk-btn-buy', 'offer-invest', { 'data-id': offer.id, 'aria-label': `Invest now in ${offer.title}` }),
    ],
  });
}

function parentForm(m: ScreenModel): HTMLElement {
  const min = whole(m.draft.min);
  const winReturn = whole(m.draft.winReturn);
  const loseReturn = whole(m.draft.loseReturn);
  const winChance = whole(m.draft.winChance);
  const sample = min != null && min > 0 ? min : 10;
  const winBack = winReturn != null ? Math.round((sample * winReturn) / 100) : null;
  const loseBack = loseReturn != null ? Math.round((sample * loseReturn) / 100) : null;
  const preview =
    winBack == null || loseBack == null || winChance == null
      ? 'Use whole numbers so the preview can show the real return.'
      : loseBack === 0
        ? `If a child invests ${sample} coins, a win (${winChance}% chance) gives ${winBack} back. A loss gives 0 back. That is a total loss.`
        : `If a child invests ${sample} coins, a win (${winChance}% chance) gives ${winBack} back. A loss gives ${loseBack} back.`;
  return el('section', {
    className: 'stk-form',
    children: [
      el('h2', { className: 'stk-kicker', text: 'Post a new offer' }),
      el('p', { className: 'stk-hint', text: 'This stays on the iPad. It lasts 30 days. Your child can invest once.' }),
      el('div', {
        className: 'stk-form-grid',
        children: [
          field('Title', 'post-title', m.draft.title, false, 60),
          field('Emoji', 'post-emoji', m.draft.emoji, false, 16),
          field('Detail', 'post-detail', m.draft.detail, false, 140),
          field('Min coins', 'post-min', m.draft.min, true),
          field('Max coins', 'post-max', m.draft.max, true),
          field('Win chance %', 'post-win', m.draft.winChance, true),
          field('Win return %', 'post-winret', m.draft.winReturn, true),
          field('Lose return %', 'post-loseret', m.draft.loseReturn, true),
        ],
      }),
      el('p', { className: `stk-odd${loseBack === 0 ? ' is-loseall' : ''}`, text: preview }),
      button('Post offer', 'stk-btn stk-btn-buy', 'offer-post'),
      el('h2', { className: 'stk-kicker', text: 'Offers you already posted' }),
      m.save.market.parentOffers.length === 0
        ? el('p', { className: 'stk-empty', text: 'None yet.' })
        : el('div', {
            className: 'stk-toggle-list',
            children: m.save.market.parentOffers.map((offer) =>
              el('div', {
                className: 'stk-toggle-row',
                children: [
                  el('p', { className: 'stk-hold', text: `${offer.emoji} ${offer.title} · ${offer.active ? 'On' : 'Off'}` }),
                  button(offer.active ? 'Turn off' : 'Turn on', 'stk-btn', 'offer-toggle', { 'data-id': offer.id }),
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
        className: 'stk-board',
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
        className: 'stk-calc',
        children: [
          el('h2', { className: 'stk-kicker', text: 'Coin to real-money calculator' }),
          el('p', { className: 'stk-hint', text: 'Pretend money only. The bank asks for more coins than the mid rate. That gap is the 汇率差 / spread.' }),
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
                        ? `汇率差 / spread keeps ${fmtMoney(quote.symbol, gap)}.`
                        : 'No spread on this amount. The bank rate matches the mid rate.',
                  }),
                ],
              }),
          button('🔒 Approve Cash-Out (Parent PIN)', 'stk-btn stk-btn-pin', 'pin-cash'),
        ],
      }),
      el('section', {
        className: 'stk-ledger',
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
