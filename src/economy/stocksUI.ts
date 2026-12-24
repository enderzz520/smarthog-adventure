import './stocks.css';
import { playSfx } from '../audio';
import { GUESTS } from '../guests';
import { STOCK_IDS } from '../storage';
import type { FxCurrency, HeroId, ParentOffer, SaveState, StockId, StockQuote } from '../types';
import { createHeroAvatar, el } from '../ui/dom';
import {
  STOCKS,
  addParentOffer,
  buyShares,
  cashOutToRealMoney,
  ensureDailyMarketOpen,
  getFxQuote,
  getPortfolioValue,
  investInParentOffer,
  localDateKey,
  minCashOutCoins,
  sellShares,
  toggleParentOffer,
  updateFxSettings,
  type FxQuote,
  type StockDef,
} from './stocks';

const DAY_MS = 86_400_000;
const BUST_BANNER = '💥 Company Went Bust — Shares Lost!';
const BUST_BADGE = '💥 BUST! Shares lost';
const HIGH_RISK_BADGE = '⚠️ High Risk — Can Go Bust!';
const HIGH_RISK_NOTE = '⚠️ High Risk — Can Lose Everything!';
const DISCLAIMER = '🎓 Pretend learning money. Zero real money is charged. Zero network calls.';

type TabId = 'market' | 'offers' | 'bank';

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
  tab: TabId;
  note: string;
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
    attrs: { role: 'region', 'aria-label': 'Island money market' },
  });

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
      tab,
      note,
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

  function paint(): void {
    if (!alive || ac.signal.aborted) return;
    const m = model();
    root.className = `stk-root${m.save.reducedMotion ? ' stk-calm' : ''}`;
    root.replaceChildren(renderHeader(m), renderTabs(m.tab), renderNote(m.note), renderPanel(m), renderBack());
    restoreFocus();
  }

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
      if (next === 'market' || next === 'offers' || next === 'bank') tab = next;
      note = '';
      paint();
      return;
    }
    if (act === 'back') {
      opts.onBack();
      return;
    }
    if (act === 'buy' || act === 'sell') {
      const id = node.dataset.id;
      if (!isStockId(id)) return;
      const held = save.portfolio.holdings[id]?.shares ?? 0;
      const qty = node.dataset.qty === 'all' ? held : Number(node.dataset.qty);
      const next = act === 'buy' ? buyShares(save, id, qty) : sellShares(save, id, qty);
      if (!next) {
        fail(
          act === 'buy' ? 'No buy. The company may be bust, or you need more coins.' : 'No sell. You do not have those shares.',
          save.muted
        );
        return;
      }
      commitNext(next, act === 'buy' ? `Bought ${qty}.` : `Sold ${qty}.`, 'click');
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
      root.replaceChildren();
    },
  };
}

function isStockId(id: string | undefined): id is StockId {
  return !!id && (STOCK_IDS as readonly string[]).includes(id);
}

function fmtCoins(n: number): string {
  const rounded = Math.round(n * 100) / 100;
  if (Number.isInteger(rounded)) return rounded.toLocaleString('en-AU');
  return rounded.toLocaleString('en-AU', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function fmtPnl(n: number): string {
  const rounded = Math.round(n * 100) / 100;
  if (rounded > 0) return `▲ +${fmtCoins(rounded)}`;
  if (rounded < 0) return `▼ −${fmtCoins(Math.abs(rounded))}`;
  return '● 0';
}

function pnlClass(n: number): string {
  if (n > 0) return 'stk-up';
  if (n < 0) return 'stk-down';
  return 'stk-flat';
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

function renderHeader(m: ScreenModel): HTMLElement {
  return el('header', {
    className: 'stk-head',
    children: [
      createHeroAvatar(m.save.heroId, 84, 'stk-hero', m.save.equipped),
      el('div', {
        className: 'stk-head-copy',
        children: [
          el('h1', { className: 'stk-title', text: 'Island Money' }),
          el('p', { className: 'stk-sub', text: `Hi ${m.heroName}! Practice how prices, offers, and a bank fee work.` }),
          el('p', { className: 'stk-disclaimer', text: DISCLAIMER }),
        ],
      }),
    ],
  });
}

function renderTabs(tab: TabId): HTMLElement {
  const tabs: Array<{ id: TabId; label: string }> = [
    { id: 'market', label: '📈 Mini Stock Market' },
    { id: 'offers', label: '🎁 Mom & Dad Offers' },
    { id: 'bank', label: '💱 AU$ Exchange Bank' },
  ];
  return el('div', {
    className: 'stk-tabs',
    attrs: { role: 'tablist', 'aria-label': 'Money desks' },
    children: tabs.map((item) =>
      button(item.label, `stk-tab${tab === item.id ? ' is-on' : ''}`, 'tab', {
        'data-tab': item.id,
        role: 'tab',
        'aria-selected': tab === item.id ? 'true' : 'false',
      })
    ),
  });
}

function renderNote(note: string): HTMLElement {
  return el('p', {
    className: `stk-note${note ? '' : ' is-empty'}`,
    text: note || ' ',
    attrs: { role: 'status', 'aria-live': 'polite' },
  });
}

function renderBack(): HTMLButtonElement {
  return button('← Back', 'stk-btn stk-back', 'back');
}

function renderPanel(m: ScreenModel): HTMLElement {
  if (m.tab === 'offers') return renderOffers(m);
  if (m.tab === 'bank') return renderBank(m);
  return renderMarket(m);
}

function renderMarket(m: ScreenModel): HTMLElement {
  const { save } = m;
  const value = getPortfolioValue(save);
  const today = localDateKey();
  const ticks = save.market.lastTickDate === today ? save.market.dailyTicksUsed : 0;
  const news = [...save.market.news].reverse();
  const lead = news[0];
  return el('div', {
    className: 'stk-panel',
    attrs: { role: 'tabpanel' },
    children: [
      el('section', {
        className: 'stk-summary',
        children: [
          stat('Coin Cash', fmtCoins(save.coins), 'coins in your pocket', 'stk-flat'),
          stat('Portfolio Value', fmtCoins(value.marketValue), 'what your shares are worth now', 'stk-flat'),
          stat('Unrealized P&L', fmtPnl(value.unrealizedPnl), 'if you sold now', pnlClass(value.unrealizedPnl)),
          stat('Realized P&L', fmtPnl(value.realizedPnl), 'already locked in', pnlClass(value.realizedPnl)),
          stat('Ticks today', `${ticks}/4`, ticks >= 4 ? 'enough news for today' : 'stage clears left', 'stk-flat'),
        ],
      }),
      el('p', {
        className: 'stk-hint',
        text: 'Each morning the market opens once. Finishing a stage can move prices again, up to 4 times a day.',
      }),
      el('section', {
        className: `stk-news${lead && (lead.deltaPct <= -100 || /went bust/i.test(lead.headline)) ? ' is-bust' : ''}`,
        children: [
          el('h2', { className: 'stk-kicker', text: 'Latest Market News' }),
          news.length === 0
            ? el('p', { className: 'stk-news-lead', text: 'The market is quiet. Finish a stage to hear why prices move.' })
            : el('div', {
                className: 'stk-news-list',
                children: news.map((item, index) => {
                  const chip = newsChip(item.deltaPct);
                  return el('p', {
                    className: index === 0 ? 'stk-news-lead' : 'stk-news-item',
                    children: [
                      el('span', { className: chip.cls, text: chip.text }),
                      el('span', { className: 'stk-news-copy', text: item.headline }),
                    ],
                  });
                }),
              }),
        ],
      }),
      el('div', {
        className: 'stk-cards',
        children: STOCKS.map((def) => stockCard(def, save)),
      }),
    ],
  });
}

function stat(label: string, value: string, gloss: string, valueClass: string): HTMLElement {
  return el('div', {
    className: 'stk-stat',
    children: [
      el('span', { className: 'stk-stat-label', text: label }),
      el('strong', { className: `stk-stat-value ${valueClass}`, text: value }),
      el('span', { className: 'stk-stat-gloss', text: gloss }),
    ],
  });
}

function newsChip(delta: number): { text: string; cls: string } {
  if (delta > 0) return { text: `▲ ${delta}%`, cls: 'stk-chg stk-chg-up' };
  if (delta < 0) return { text: `▼ ${Math.abs(delta)}%`, cls: 'stk-chg stk-chg-down' };
  return { text: '★ Fresh start', cls: 'stk-chg stk-chg-new' };
}

function quoteChip(quote: StockQuote): { text: string; cls: string } {
  if (quote.busted) return { text: '▼ 100%', cls: 'stk-chg stk-chg-down' };
  if (quote.history.length <= 1 && quote.price === quote.prevPrice) {
    return { text: '★ Fresh start', cls: 'stk-chg stk-chg-new' };
  }
  const pct = quote.prevPrice > 0 ? Math.round(((quote.price - quote.prevPrice) / quote.prevPrice) * 100) : 0;
  if (pct > 0) return { text: `▲ ${pct}%`, cls: 'stk-chg stk-chg-up' };
  if (pct < 0) return { text: `▼ ${Math.abs(pct)}%`, cls: 'stk-chg stk-chg-down' };
  return { text: '● 0%', cls: 'stk-chg stk-chg-flat' };
}

function sparkline(history: number[], tone: 'up' | 'down' | 'flat'): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const w = 160;
  const h = 48;
  const vals = history.length > 0 ? history : [0];
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  const span = max - min || 1;
  const coords = vals.map((v, i) => {
    const x = vals.length === 1 ? w / 2 : (i / (vals.length - 1)) * (w - 8) + 4;
    const y = h - 6 - ((v - min) / span) * (h - 12);
    return { x, y };
  });
  const color = tone === 'up' ? '#15803d' : tone === 'down' ? '#c2410c' : '#475569';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
  svg.setAttribute('class', 'stk-spark');
  svg.setAttribute('aria-hidden', 'true');
  const poly = document.createElementNS(ns, 'polyline');
  poly.setAttribute('points', coords.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' '));
  poly.setAttribute('fill', 'none');
  poly.setAttribute('stroke', color);
  poly.setAttribute('stroke-width', '3');
  poly.setAttribute('stroke-linecap', 'round');
  poly.setAttribute('stroke-linejoin', 'round');
  svg.append(poly);
  const last = coords[coords.length - 1];
  if (last) {
    const dot = document.createElementNS(ns, 'circle');
    dot.setAttribute('cx', last.x.toFixed(1));
    dot.setAttribute('cy', last.y.toFixed(1));
    dot.setAttribute('r', '3.5');
    dot.setAttribute('fill', color);
    svg.append(dot);
  }
  return svg;
}

function stockCard(def: StockDef, save: SaveState): HTMLElement {
  const quote = save.market.quotes[def.id];
  const held = save.portfolio.holdings[def.id];
  const shares = held?.shares ?? 0;
  const price = quote?.price ?? 0;
  const busted = Boolean(quote?.busted) || price <= 0;
  const chip = quote ? quoteChip(quote) : newsChip(0);
  const tone = quote?.busted ? 'down' : chip.cls.includes('up') ? 'up' : chip.cls.includes('down') ? 'down' : 'flat';
  const badge = def.risk === 'high' ? HIGH_RISK_BADGE : def.risk === 'medium' ? 'Swings' : 'Steady';
  const sector = def.sector === 'tech' ? 'Tech' : def.sector === 'fun' ? 'Fun' : def.sector === 'games' ? 'Games' : def.sector === 'toys' ? 'Toys' : def.sector === 'cars' ? 'Cars' : def.sector === 'space' ? 'Space' : 'Adventure';
  return el('article', {
    className: `stk-card${def.risk === 'high' ? ' stk-card-high' : ''}${busted ? ' stk-card-bust' : ''}`,
    attrs: { 'data-sector': def.sector },
    children: [
      el('div', {
        className: 'stk-card-top',
        children: [
          el('span', { className: 'stk-emoji', text: def.emoji, attrs: { 'aria-hidden': 'true' } }),
          el('div', {
            children: [
              el('h3', { className: 'stk-name', text: def.name }),
              el('p', { className: 'stk-sector', text: `${def.id} · ${sector}` }),
            ],
          }),
        ],
      }),
      sparkline(quote?.history ?? [price], tone),
      el('div', {
        className: 'stk-price-row',
        children: [
          el('p', { className: 'stk-price', text: busted ? '0 coins' : `${fmtCoins(price)} coins` }),
          el('span', { className: chip.cls, text: chip.text }),
        ],
      }),
      el('div', {
        className: 'stk-badges',
        children: [
          el('span', { className: `stk-badge stk-badge-${def.risk}`, text: badge }),
          busted ? el('span', { className: 'stk-bust-badge', text: BUST_BADGE }) : null,
        ],
      }),
      def.risk === 'high' && !busted ? el('p', { className: 'stk-risk-note', text: HIGH_RISK_NOTE }) : null,
      busted ? el('p', { className: 'stk-bust-banner', text: BUST_BANNER }) : null,
      el('p', {
        className: 'stk-hold',
        text: shares > 0 ? `Held: ${shares} · paid ${fmtCoins(held?.avgCost ?? 0)} each` : 'Held: 0',
      }),
      el('div', {
        className: 'stk-actions',
        children: [
          button('Buy 1', 'stk-btn stk-btn-buy', 'buy', { 'data-id': def.id, 'data-qty': '1', 'aria-label': `Buy 1 ${def.name} share` }, busted || save.coins < price),
          button('Buy 5', 'stk-btn stk-btn-buy', 'buy', { 'data-id': def.id, 'data-qty': '5', 'aria-label': `Buy 5 ${def.name} shares` }, busted || save.coins < price * 5),
          button('Sell 1', 'stk-btn stk-btn-sell', 'sell', { 'data-id': def.id, 'data-qty': '1', 'aria-label': `Sell 1 ${def.name} share` }, shares < 1),
          button('Sell All', 'stk-btn stk-btn-sell', 'sell', { 'data-id': def.id, 'data-qty': 'all', 'aria-label': `Sell all ${def.name} shares` }, shares < 1),
        ],
      }),
    ],
  });
}

function renderOffers(m: ScreenModel): HTMLElement {
  const { save } = m;
  const open = save.market.parentOffers.filter((offer) => offerIsOpen(offer, save.portfolio.claimedOfferIds, m.now));
  const history = [...save.portfolio.offerHistory].reverse();
  return el('div', {
    className: 'stk-panel',
    attrs: { role: 'tabpanel' },
    children: [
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
    attrs: { role: 'tabpanel' },
    children: [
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
