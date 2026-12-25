import { playSfx, speakExplanation, stopSpeech } from '../../audio';
import type { SaveState, TradeRecord } from '../../types';
import { el } from '../../ui/dom';
import {
  MAX_ORDERS, cancelOrder, cashCents, checkTicket, fillsNow, freeShares, marketTick, placeOrder, priceOf, sharesOf, summary, syncMarket,
  toggleWatch, worthHistory, type Problem, type Ticket,
} from './broker';
import { dayLabel, money, move, percent, priceChart, sparkline, timeLabel, tone, worthChart } from './charts';
import { COMPANIES, INDEX_NAME, INDEX_SYM, INDUSTRY_NAMES, TERMS, type Industry, type TermId } from './companies';
import {
  DAY_TICKS, INDEX_K, RANGES, barsFor, dayOf, dividendsBetween, keyOf, newsBetween, nextDividendDay, quoteAt, tickAt, type NewsEvent, type Range,
} from './engine';

export type MarketTab = 'market' | 'portfolio' | 'news';
type Filter = 'all' | 'watch' | Industry;
type Child = Node | string | null;

const TEMPER_WORDS = { calm: 'Small', medium: 'Medium', jumpy: 'Big' };
const NEWS_DAYS = 14;
const div = (className: string, ...children: Child[]) => el('div', { className, children });
const span = (className: string, text: string) => el('span', { className, text });
const plural = (n: number, one: string) => `${n.toLocaleString('en-AU')} ${one}${n === 1 ? '' : 's'}`;

/** Placeholder until the pencil-style logos are drawn. */
function logo(sym: string): HTMLElement {
  const co = COMPANIES[keyOf(sym)];
  return el('span', { className: `stk-logo is-${co?.industry ?? 'index'}`, text: co ? co.name[0] : '12', attrs: { 'aria-hidden': 'true' } });
}

export function createMarketView(opts: {
  getSave: () => SaveState;
  /** Saves and repaints the whole screen. */
  commit: (next: SaveState) => void;
  /** Switches to the Markets tab (from a company link on another tab) and repaints. */
  showMarkets: () => void;
}): { element: HTMLElement; sheet: HTMLElement; paint: (tab: MarketTab) => void; refreshTicket: () => void; busy: () => boolean; cleanup: () => void } {
  const element = div('stk-view');
  /** Order form and word explanations; it stays put while prices repaint underneath. */
  const sheet = div('stk-sheet-host');
  let ac = new AbortController();
  let tab: MarketTab = 'market';
  let sym = INDEX_SYM;
  /** Portrait shows either the list or one company. */
  let detail = false;
  let filter: Filter = 'all';
  let range: Range = '1D';
  let candles = false;
  let worthRange: Range = '1M';
  let shownTrades = 20;
  let ticketRefresh: (() => void) | null = null;
  const click = () => playSfx('click', opts.getSave().muted);

  function button(text: string, className: string, onClick: () => void, attrs: Record<string, string> = {}): HTMLButtonElement {
    return el('button', { className, text, attrs: { type: 'button', ...attrs }, onClick });
  }
  function repaint(): void {
    paint(tab);
  }

  // ---------- word explanations ----------
  let termBox: HTMLElement | null = null;
  function closeTerm(): void {
    termBox?.remove();
    termBox = null;
    stopSpeech();
  }
  function explain(id: TermId): void {
    closeTerm();
    click();
    const [title, text] = TERMS[id];
    const save = opts.getSave();
    termBox = el('div', {
      className: 'stk-term-box',
      attrs: { role: 'status' },
      children: [
        div('stk-term-copy', el('strong', { text: title }), el('p', { text })),
        save.muted ? null : button('Listen', 'stk-btn', () => speakExplanation(text, 7, opts.getSave().muted)),
        button('OK', 'stk-btn is-main', closeTerm),
      ],
    });
    sheet.append(termBox);
  }
  /** A word with a dotted line: tap it for one sentence. */
  function term(id: TermId, text: string = TERMS[id][0]): HTMLButtonElement {
    return button(text, 'stk-term', () => explain(id), { 'aria-label': `${text}: what does it mean?` });
  }
  /** A number with its name; the whole box can be tapped for the explanation. */
  function stat(id: TermId, value: Node | string, label: string = TERMS[id][0]): HTMLButtonElement {
    return el('button', {
      className: 'stk-stat',
      attrs: { type: 'button' },
      onClick: () => explain(id),
      children: [span('stk-stat-label', label), el('span', { className: 'stk-stat-value', children: [value] })],
    });
  }
  function segments<T extends string>(items: ReadonlyArray<readonly [T, string]>, current: T, label: string, choose: (v: T) => void): HTMLElement {
    return el('div', {
      className: 'stk-seg',
      attrs: { role: 'group', 'aria-label': label },
      children: items.map(([id, text]) =>
        el('button', {
          attrs: { type: 'button', 'aria-pressed': String(id === current) },
          children: [el('span', { text })],
          onClick: () => {
            click();
            choose(id);
            repaint();
          },
        })
      ),
    });
  }
  const rangeSegments = (current: Range, choose: (r: Range) => void) =>
    segments(RANGES.map((r) => [r, r === 'All' ? 'All' : { '1D': '1 day', '1W': '1 week', '1M': '1 month' }[r]] as const), current, 'Time shown', choose);

  function open(next: string): void {
    click();
    sym = next;
    detail = true;
    closeTerm();
    element.querySelector('[data-scroll="detail"]')?.scrollTo(0, 0);
    scrolls.delete('detail');
    opts.showMarkets();
  }

  // ---------- market list ----------
  function row(k: number, now: number, save: SaveState): HTMLElement {
    const co = COMPANIES[k];
    const q = quoteAt(k, now);
    const own = sharesOf(save, co.sym);
    return el('button', {
      className: `stk-row${sym === co.sym ? ' is-open' : ''}`,
      attrs: { type: 'button', 'data-sym': co.sym },
      onClick: () => open(co.sym),
      children: [
        logo(co.sym),
        div('stk-row-name',
          div('stk-row-sym', el('strong', { text: co.sym }), save.portfolio.watch.includes(co.sym) ? el('span', { className: 'stk-star-mark', text: '★', attrs: { 'aria-label': 'on your watchlist' } }) : null),
          span('stk-dim', co.name),
          own > 0 ? span('stk-own', `You own ${own}`) : null
        ),
        sparkline(barsFor(k, now, '1D', false).filter((_, i, all) => i % 12 === 0 || i === all.length - 1).map((b) => b.c), q.prev, tone(q.change)),
        div('stk-row-price', el('strong', { text: money(q.price) }), move(q.change, null), el('span', { className: `stk-move is-${tone(q.change)}`, text: percent(q.pct) })),
      ],
    });
  }

  function listPane(save: SaveState, now: number): HTMLElement {
    const index = quoteAt(INDEX_K, now);
    const picks = COMPANIES.map((_, k) => k).filter((k) =>
      filter === 'all' || (filter === 'watch' ? save.portfolio.watch.includes(COMPANIES[k].sym) : COMPANIES[k].industry === filter)
    );
    const chips: Array<[Filter, string]> = [['all', 'All'], ['watch', '★ Watchlist'], ...(Object.entries(INDUSTRY_NAMES) as Array<[Industry, string]>)];
    return el('section', {
      className: 'stk-list',
      attrs: { 'data-scroll': 'list', 'aria-label': 'Companies' },
      children: [
        el('button', {
          className: `stk-row stk-index-row${sym === INDEX_SYM ? ' is-open' : ''}`,
          attrs: { type: 'button', 'data-sym': INDEX_SYM },
          onClick: () => open(INDEX_SYM),
          children: [
            logo(INDEX_SYM),
            div('stk-row-name', el('strong', { text: INDEX_NAME }), span('stk-dim', 'Whole market')),
            sparkline(barsFor(INDEX_K, now, '1D', false).filter((_, i, all) => i % 12 === 0 || i === all.length - 1).map((b) => b.c), index.prev, tone(index.change)),
            div('stk-row-price', el('strong', { text: money(index.price) }), move(index.change, null), el('span', { className: `stk-move is-${tone(index.change)}`, text: percent(index.pct) })),
          ],
        }),
        el('div', {
          className: 'stk-chips',
          attrs: { role: 'group', 'aria-label': 'Show', 'data-scroll': 'chips' },
          children: chips.map(([id, text]) =>
            el('button', {
              attrs: { type: 'button', 'aria-pressed': String(filter === id) },
              children: [el('span', { text })],
              onClick: () => {
                click();
                filter = id;
                repaint();
              },
            })
          ),
        }),
        ...picks.map((k) => row(k, now, save)),
        picks.length === 0 ? el('p', { className: 'stk-empty', text: 'No companies here yet. Open a company and tap ☆ Watch.' }) : null,
      ],
    });
  }

  // ---------- one company ----------
  function newsItem(n: NewsEvent, withLogo: boolean, now: number): HTMLElement {
    const waiting = n.kind === 'clue' && !newsBetween(n.tick, now).some((r) => r.k === n.k && r.kind === 'result');
    const co = COMPANIES[n.k];
    const pct = ((n.after - n.before) / n.before) * 100;
    const inside: Child[] = [
      withLogo ? logo(co.sym) : null,
      div('stk-news-copy',
        el('span', { className: 'stk-tag', text: n.kind === 'clue' ? 'Heads-up' : n.surprise ? 'Surprise' : 'As expected' }),
        el('strong', { text: n.headline }),
        ...(n.kind === 'clue'
          ? [el('p', { text: waiting ? 'Would this help or hurt the company? The answer comes tomorrow.' : 'The answer came the next day.' })]
          : [
              el('p', { text: n.why }),
              div('stk-news-effect', el('b', { text: co.sym }), ` ${money(n.before)} → ${money(n.after)} `, move(n.after - n.before, pct)),
              span('stk-dim', `The heads-up was: ${n.clue}`),
            ]),
        span('stk-dim', `${dayLabel(dayOf(n.tick), { weekday: 'short', day: 'numeric', month: 'short' })}, ${timeLabel(n.tick)}`)
      ),
    ];
    return withLogo
      ? el('button', { className: 'stk-news is-link', attrs: { type: 'button' }, onClick: () => open(co.sym), children: inside })
      : el('article', { className: 'stk-news', children: inside });
  }

  function detailPane(save: SaveState, now: number): HTMLElement {
    const k = keyOf(sym);
    const co = COMPANIES[k];
    const q = quoteAt(k, now);
    const pos = save.portfolio.positions[sym];
    const watching = save.portfolio.watch.includes(sym);
    const name = co?.name ?? INDEX_NAME;
    const day = dayOf(now);
    const news = newsBetween((day - 60) * DAY_TICKS, now).filter((n) => n.k === k).reverse().slice(0, 5);
    const lastPaid = dividendsBetween((day - 120) * DAY_TICKS, now).filter((d) => d.k === k).pop();
    const nextPay = co ? nextDividendDay(k, now) : null;
    const ranked = COMPANIES.map((c, i) => ({ c, q: quoteAt(i, now) })).sort((a, b) => b.q.pct - a.q.pct);
    return el('section', {
      className: 'stk-detail',
      attrs: { 'aria-label': name },
      children: [
        el('div', {
          className: 'stk-detail-scroll',
          attrs: { 'data-scroll': 'detail' },
          children: [
            div('stk-detail-head',
              button('‹', 'stk-btn stk-to-list', () => { click(); detail = false; repaint(); }, { 'aria-label': 'Back to the list' }),
              logo(sym),
              div('stk-detail-name', el('h2', { text: name }), co ? div('stk-dim', `${co.sym} · ${INDUSTRY_NAMES[co.industry]}`) : term('index', 'All 12 companies together')),
              co
                ? button(watching ? '★ Watching' : '☆ Watch', `stk-btn${watching ? ' is-on' : ''}`, () => { click(); opts.commit(toggleWatch(opts.getSave(), sym)); }, { 'aria-pressed': String(watching) })
                : null
            ),
            div('stk-price-line', el('strong', { className: 'stk-big', text: money(q.price) }), span('stk-dim', co ? 'coins' : 'points'), move(q.change, q.pct, 'is-large'), term('change', 'today')),
            div('stk-tools',
              rangeSegments(range, (r) => (range = r)),
              segments([['line', 'Line'], ['candle', 'Candles']] as const, candles ? 'candle' : 'line', 'Chart type', (v) => (candles = v === 'candle')),
              term(candles ? 'candle' : 'line', 'How to read this')
            ),
            priceChart({ k, name, now, range, candles, avgCost: pos ? pos.cost / pos.shares : null, signal: ac.signal }),
            div('stk-stats',
              stat('open', money(q.open)), stat('high', money(q.high)), stat('low', money(q.low)), stat('prev', money(q.prev)),
              stat('volume', q.volume.toLocaleString('en-AU')),
              co ? stat('swings', TEMPER_WORDS[co.temper]) : null
            ),
            co
              ? div('stk-about',
                  el('h3', { text: 'About the company' }),
                  el('p', { text: co.about }),
                  el('dl', {
                    children: [
                      el('dt', { text: 'How it earns' }), el('dd', { text: co.earns }),
                      el('dt', { text: 'What it pays for' }), el('dd', { text: co.costs }),
                      el('dt', { children: [term('dividend')] }),
                      el('dd', {
                        text: nextPay === null
                          ? 'None. It spends its profit on growing.'
                          : `Next one on ${dayLabel(nextPay)}.${lastPaid ? ` Last time: ${money(lastPaid.amount)} for each share.` : ''}`,
                      }),
                    ],
                  })
                )
              : div('stk-about',
                  el('h3', { text: 'What is Island 12?' }),
                  el('p', { text: `${TERMS.index[1]} It started at 1,000. You cannot buy the index itself.` }),
                  el('h3', { text: 'Biggest moves today' }),
                  div('stk-movers', ...[...ranked.slice(0, 3), ...ranked.slice(-3)].map(({ c, q: m }) =>
                    el('button', { className: 'stk-mover', attrs: { type: 'button' }, onClick: () => open(c.sym), children: [el('strong', { text: c.sym }), span('stk-dim', c.name), move(m.change, m.pct)] })
                  ))
                ),
            co ? div('stk-about', el('h3', { text: 'Company news' }), ...(news.length ? news.map((n) => newsItem(n, false, now)) : [el('p', { className: 'stk-dim', text: 'No news in the last 60 days.' })])) : null,
          ],
        }),
        co
          ? div('stk-trade-bar',
              pos
                ? div('stk-trade-own', el('strong', { text: `You own ${plural(pos.shares, 'share')}` }), move(pos.shares * q.price - pos.cost, null))
                : div('stk-trade-own', span('stk-dim', 'You own no shares of this company')),
              button('Sell', 'stk-btn is-sell', () => ticket('sell'), pos ? {} : { disabled: '' }),
              button('Buy', 'stk-btn is-main', () => ticket('buy'))
            )
          : null,
      ],
    });
  }

  // ---------- portfolio ----------
  function tradeRow(t: TradeRecord): HTMLElement {
    const tick = tickAt(t.at);
    const co = COMPANIES[keyOf(t.sym)];
    const kind = { buy: 'Bought', sell: 'Sold', dividend: 'Dividend', convert: 'Moved' }[t.kind];
    const what = t.kind === 'convert'
      ? `${plural(t.old ?? 0, 'old share')} became ${t.qty} × ${money(t.px)}`
      : t.kind === 'dividend' ? `${plural(t.qty, 'share')} × ${money(t.px)}` : `${t.qty} × ${money(t.px)}${t.limit ? ' (limit)' : ''}`;
    return el('li', {
      className: 'stk-trade',
      children: [
        div('stk-trade-when', el('span', { text: dayLabel(dayOf(tick)) }), span('stk-dim', timeLabel(tick))),
        div('stk-trade-what', el('strong', { text: `${kind} ${co?.sym ?? t.sym}` }), span('stk-dim', what)),
        div('stk-trade-amt',
          el('strong', { text: t.kind === 'buy' ? `−${money(t.amt)}` : `+${money(t.amt)}` }),
          t.kind === 'sell' ? move(t.amt - t.basis, null) : t.kind === 'convert' ? span('stk-dim', 'left over') : null
        ),
      ],
    });
  }

  function portfolioPane(save: SaveState, now: number): HTMLElement {
    const s = summary(save);
    const total = s.cash + s.held + s.saved + s.value;
    const today = s.holdings.reduce((n, h) => n + h.today, 0);
    const trades = [...save.portfolio.trades].reverse();
    const points = worthHistory(save, worthRange);
    const top = s.industries[0];
    const share = top ? Math.round((top[1] / s.value) * 100) : 0;
    const spreadTip = s.holdings.length === 1
      ? 'All your shares are in one company. Whatever happens to it happens to all your shares.'
      : share >= 60
        ? `${share}% is in ${INDUSTRY_NAMES[top[0]]}. When that industry moves, most of your shares move with it.`
        : 'Nicely spread. One company’s news only touches part of your shares.';
    const moved = trades.some((t) => t.kind === 'convert' && now - tickAt(t.at) < 14 * DAY_TICKS);
    return el('section', {
      className: 'stk-page',
      attrs: { 'data-scroll': 'portfolio', 'aria-label': 'My portfolio' },
      children: [
        moved
          ? div('stk-card crayon-frame stk-notice', el('strong', { text: 'Your old shares have moved.' }), ' The exchange now has its own island companies. You got new shares worth exactly the same, and the rest in coins. See “All trades” below.')
          : null,
        div('stk-card crayon-frame',
          span('stk-dim', 'Everything together'),
          div('stk-price-line', el('strong', { className: 'stk-big', text: money(total) }), span('stk-dim', 'coins')),
          div('stk-stats',
            stat('value', money(s.value)),
            stat('change', move(today, null), 'Today'),
            stat('unreal', move(s.unrealized, s.cost > 0 ? (s.unrealized / s.cost) * 100 : null)),
            stat('real', move(s.realized, null)),
            stat('dividend', `${money(s.dividends)}`, 'Dividends'),
            stat('held', money(s.held)),
            s.saved > 0 ? stat('saved', money(s.saved)) : null
          )
        ),
        points.length > 0
          ? div('stk-card crayon-frame', div('stk-card-head', el('h3', { text: 'Your shares over time' }), rangeSegments(worthRange, (r) => (worthRange = r))), points.length > 1 ? worthChart(points, worthRange, ac.signal) : el('p', { className: 'stk-empty', text: 'The line starts here. It needs a little time to draw.' }))
          : null,
        div('stk-card crayon-frame',
          el('h3', { text: 'What you own' }),
          s.holdings.length === 0
            ? el('p', { className: 'stk-empty', text: 'No shares yet. Pick a company in Markets, read what it does, then decide.' })
            : div('stk-holdings',
                div('stk-holding is-head', span('', 'Company'), span('', 'Shares'), term('avg'), term('value'), term('unreal', 'Profit or loss')),
                ...s.holdings.map((h) =>
                  el('button', {
                    className: 'stk-holding',
                    attrs: { type: 'button' },
                    onClick: () => open(h.sym),
                    children: [
                      div('stk-holding-name', logo(h.sym), div('', el('strong', { text: h.sym }), span('stk-dim', COMPANIES[keyOf(h.sym)].name))),
                      span('', String(h.shares)),
                      span('', money(h.cost / h.shares)),
                      el('strong', { text: money(h.value) }),
                      move(h.value - h.cost, h.cost > 0 ? ((h.value - h.cost) / h.cost) * 100 : null),
                    ],
                  })
                )
              )
        ),
        s.holdings.length > 0
          ? div('stk-card crayon-frame',
              div('stk-card-head', el('h3', { children: [term('spread', 'How spread out are you?')] }), span('stk-dim', `${s.holdings.length === 1 ? '1 company' : `${s.holdings.length} companies`}, ${s.industries.length === 1 ? '1 industry' : `${s.industries.length} industries`}`)),
              el('div', {
                className: 'stk-mix',
                attrs: { 'aria-hidden': 'true' },
                children: s.industries.map(([id, v]) => el('i', { className: `is-${id}`, attrs: { style: `flex-grow:${v / s.value}` } })),
              }),
              el('ul', {
                className: 'stk-mix-list',
                children: s.industries.map(([id, v]) => el('li', { children: [el('i', { className: `is-${id}` }), `${INDUSTRY_NAMES[id]} `, el('b', { text: `${Math.round((v / s.value) * 100)}%` })] })),
              }),
              el('p', { text: spreadTip })
            )
          : null,
        save.portfolio.orders.length > 0
          ? div('stk-card crayon-frame',
              div('stk-card-head', el('h3', { text: 'Waiting orders' }), term('limit', 'What is this?')),
              el('ul', {
                className: 'stk-trades',
                children: save.portfolio.orders.map((o) =>
                  el('li', {
                    className: 'stk-trade',
                    children: [
                      logo(o.sym),
                      div('stk-trade-what', el('strong', { text: `${o.side === 'buy' ? 'Buy' : 'Sell'} ${o.qty} ${o.sym}` }), span('stk-dim', `at ${money(o.limit)} or ${o.side === 'buy' ? 'less' : 'more'}. Now ${money(priceOf(save, o.sym))}`)),
                      button('Cancel order', 'stk-btn', () => { click(); opts.commit(cancelOrder(opts.getSave(), o.id)); }, { 'aria-label': `Cancel: ${o.side} ${o.qty} ${o.sym}` }),
                    ],
                  })
                ),
              })
            )
          : null,
        div('stk-card crayon-frame',
          el('h3', { text: 'All trades' }),
          trades.length === 0 ? el('p', { className: 'stk-empty', text: 'Your trades will be listed here.' }) : el('ul', { className: 'stk-trades', children: trades.slice(0, shownTrades).map(tradeRow) }),
          trades.length > shownTrades ? button(`Show older (${trades.length - shownTrades})`, 'stk-btn', () => { click(); shownTrades += 50; repaint(); }) : null
        ),
      ],
    });
  }

  function newsPane(now: number): HTMLElement {
    const items = newsBetween(now - NEWS_DAYS * DAY_TICKS, now).reverse();
    return el('section', {
      className: 'stk-page',
      attrs: { 'data-scroll': 'news', 'aria-label': 'News' },
      children: [
        div('stk-card crayon-frame',
          el('h3', { text: 'News from the last 14 days' }),
          el('p', { className: 'stk-dim', text: 'A heads-up comes first. The next day brings the answer, and the price moves. Heads-ups are right about 4 times out of 5. Surprises move prices the most.' }),
          div('stk-news-terms', term('clue'), term('surprise')),
          ...items.map((n) => newsItem(n, true, now))
        ),
      ],
    });
  }

  // ---------- order form ----------
  function ticket(side: 'buy' | 'sell'): void {
    click();
    closeTerm();
    const t: Ticket = { side, sym, qty: 1 };
    let limitText = '';
    let qtyText = '1';
    let step: 'edit' | 'review' | 'done' = 'edit';
    let reviewed = 0;
    let moved = false;
    const co = COMPANIES[keyOf(sym)];
    const from = document.activeElement;
    const box = el('div', { className: 'stk-ticket', attrs: { role: 'dialog', 'aria-modal': 'true', 'aria-label': `Order: ${co.name}`, tabindex: '-1' } });
    const veil = el('div', { className: 'stk-veil', children: [box] });
    const close = () => {
      veil.remove();
      closeTerm();
      ticketRefresh = null;
      repaint();
      if (from instanceof HTMLElement && from.isConnected) from.focus();
    };
    veil.addEventListener('click', (e) => { if (e.target === veil) close(); });
    veil.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') close();
      if (e.key !== 'Tab') return;
      const stops = [...box.querySelectorAll<HTMLElement>('button:not([disabled]), input')];
      const edge = e.shiftKey ? stops[0] : stops[stops.length - 1];
      if (document.activeElement === edge || document.activeElement === box) {
        e.preventDefault();
        (e.shiftKey ? stops[stops.length - 1] : stops[0])?.focus();
      }
    });
    const verb = () => (t.side === 'buy' ? 'Buy' : 'Sell');
    const wait = (px: number) => !fillsNow(t, px);
    const amount = (px: number) => t.qty * (wait(px) ? (t.limit as number) : px);
    const problemText = (p: Problem): string => {
      const save = opts.getSave();
      if (p.why === 'coins') return `Not enough coins. This costs ${money(amount(priceOf(save, sym)))} and you have ${money(cashCents(save))}. You need ${money(p.short)} more.`;
      if (p.why === 'shares') {
        const promised = sharesOf(save, sym) - p.have;
        return `Not enough shares. You can sell ${p.have}.${promised > 0 ? ` Another ${promised} ${promised === 1 ? 'is' : 'are'} in a waiting order.` : ''}`;
      }
      if (p.why === 'orders') return `You already have ${MAX_ORDERS} waiting orders. Cancel one first.`;
      return p.why === 'price' ? 'Type a price like 24.50.' : 'Type a whole number of shares, from 1 to 9,999.';
    };
    const line = (label: Child, value: Child) => div('stk-line-item', label, el('b', { children: [value] }));

    const setLimit = (cents: number) => {
      t.limit = Math.max(1, cents);
      limitText = (t.limit / 100).toFixed(2);
    };
    function draw(): void {
      const save = opts.getSave();
      const px = priceOf(save, sym);
      const head = div('stk-ticket-head', logo(sym), div('', el('h2', { text: step === 'done' ? 'Order receipt' : `${verb()} ${co.name}` }), span('stk-dim', `${sym} · now ${money(px)}`)), button('✕', 'stk-btn', close, { 'aria-label': 'Close' }));
      box.classList.toggle('is-edit', step === 'edit');
      if (step === 'edit') box.replaceChildren(head, ...editStep(save));
      else if (step === 'review') box.replaceChildren(head, ...reviewStep(save, px));
    }
    function editStep(save: SaveState): HTMLElement[] {
      const sums = div('stk-sums');
      const next = button('Check order', 'stk-btn is-main is-wide', () => {
        if (checkTicket(opts.getSave(), t)) return;
        click();
        reviewed = priceOf(opts.getSave(), sym);
        moved = false;
        step = 'review';
        draw();
        box.focus();
      });
      const qty = el('input', { className: 'stk-input', attrs: { inputmode: 'numeric', autocomplete: 'off', maxlength: '4', 'aria-label': 'How many shares', value: qtyText } });
      const limit = el('input', { className: 'stk-input', attrs: { inputmode: 'decimal', autocomplete: 'off', maxlength: '9', 'aria-label': 'Limit price in coins', value: limitText } });
      const update = () => {
        const now = opts.getSave();
        const price = priceOf(now, sym);
        const problem = checkTicket(now, t);
        next.toggleAttribute('disabled', problem !== null);
        const bad = problem && (problem.why === 'qty' || problem.why === 'price');
        const cash = cashCents(now);
        sums.replaceChildren(
          line(t.limit === undefined ? 'Price now' : term('limit', 'Your price'), money(t.limit ?? price)),
          line(t.side === 'buy' ? 'It will cost about' : 'You will get about', bad ? '–' : money(amount(price))),
          line('Your cash', money(cash)),
          ...(problem ? [el('p', { className: 'stk-problem', text: problemText(problem), attrs: { role: 'alert' } })]
            : t.limit === undefined ? []
            : [el('p', { className: 'stk-dim', text: wait(price)
                ? `The order waits until the price is ${money(t.limit)} or ${t.side === 'buy' ? 'less' : 'more'}. It may never happen.`
                : `The price is already ${t.side === 'buy' ? 'that low' : 'that high'}, so this trades right away at ${money(price)}.` })])
        );
      };
      ticketRefresh = update;
      const setQty = (n: number) => {
        t.qty = Math.max(1, Math.min(9999, n));
        qtyText = String(t.qty);
        qty.value = qtyText;
        update();
      };
      qty.addEventListener('input', () => {
        qtyText = qty.value;
        t.qty = /^\d{1,4}$/.test(qtyText.trim()) ? Number(qtyText) : 0;
        update();
      });
      limit.addEventListener('input', () => {
        limitText = limit.value;
        const m = /^(\d{1,5})(?:\.(\d{1,2}))?$/.exec(limitText.trim());
        t.limit = m ? Number(m[1]) * 100 + Number((m[2] ?? '').padEnd(2, '0')) : 0;
        update();
      });
      const nudge = (by: number) => { setLimit((t.limit || priceOf(opts.getSave(), sym)) + by); limit.value = limitText; update(); };
      const choice = <T extends string>(items: ReadonlyArray<readonly [T, string]>, current: T, label: string, choose: (v: T) => void) =>
        el('div', {
          className: 'stk-seg is-full',
          attrs: { role: 'group', 'aria-label': label },
          children: items.map(([id, text]) => el('button', { attrs: { type: 'button', 'aria-pressed': String(id === current) }, children: [el('span', { text })], onClick: () => { click(); choose(id); draw(); } })),
        });
      const free = freeShares(save, sym);
      update();
      return [div('stk-ticket-body', div('',
        choice([['buy', 'Buy'], ['sell', 'Sell']] as const, t.side, 'Buy or sell', (v) => (t.side = v)),
        choice([['market', 'Market order'], ['limit', 'Limit order']] as const, t.limit === undefined ? 'market' : 'limit', 'Order type', (v) => {
          if (v === 'market') delete t.limit;
          else setLimit(priceOf(opts.getSave(), sym));
        }),
        div('stk-ticket-help', term(t.limit === undefined ? 'market' : 'limit', t.limit === undefined ? 'What is a market order?' : 'What is a limit order?')),
        ...(t.limit === undefined ? [] : [div('stk-field', el('span', { text: 'Your price for one share' }), div('stk-stepper', button('−', 'stk-btn', () => nudge(-10), { 'aria-label': '0.10 less' }), limit, button('+', 'stk-btn', () => nudge(10), { 'aria-label': '0.10 more' })))]),
        div('stk-field', el('span', { text: `Shares${t.side === 'sell' ? ` (you can sell ${free})` : ''}` }), div('stk-stepper', button('−', 'stk-btn', () => setQty(t.qty - 1), { 'aria-label': 'One less' }), qty, button('+', 'stk-btn', () => setQty(t.qty + 1), { 'aria-label': 'One more' }))),
        div('stk-quick', ...[1, 5, 10].map((n) => button(String(n), 'stk-btn', () => setQty(n), { 'aria-label': plural(n, 'share') })), t.side === 'sell' && free > 0 ? button('All', 'stk-btn', () => setQty(free)) : null)),
        div('', sums, next)),
      ];
    }
    function reviewStep(save: SaveState, px: number): HTMLElement[] {
      ticketRefresh = null;
      const waits = wait(px);
      const cash = cashCents(save);
      const after = t.side === 'buy' ? cash - amount(px) : waits ? cash : cash + amount(px);
      return [
        ...(moved ? [el('p', { className: 'stk-problem', text: `The price moved to ${money(px)} while you were checking. Look again.`, attrs: { role: 'alert' } })] : []),
        div('stk-sums',
          line('Order', `${verb()} ${plural(t.qty, 'share')} of ${sym}`),
          line(term(t.limit === undefined ? 'market' : 'limit', 'Type'), t.limit === undefined ? 'Market order' : 'Limit order'),
          line(waits ? 'Your price' : 'Price', money(waits ? (t.limit as number) : px)),
          line(t.side === 'buy' ? 'Total cost' : 'You get', money(amount(px))),
          line(t.side === 'buy' ? 'Cash after' : waits ? 'Cash until it sells' : 'Cash after', money(after))
        ),
        el('p', {
          className: 'stk-dim',
          text: waits
            ? t.side === 'buy' ? 'These coins are put aside while the order waits. Cancel it and they all come back.' : 'These shares stay yours while the order waits. You can cancel it any time.'
            : t.side === 'buy' ? 'The price can go up or down after you buy.' : 'After you sell, you no longer own these shares.',
        }),
        div('stk-two', button('Change it', 'stk-btn', () => { click(); step = 'edit'; draw(); }), button(waits ? 'Place order' : `${verb()} now`, 'stk-btn is-main', place)),
      ];
    }
    function place(): void {
      const save = syncMarket(opts.getSave());
      const px = priceOf(save, sym);
      const result = placeOrder(save, t);
      // The child agreed to the price on the page, so a new price needs a new look
      if (!result || (px !== reviewed && (result.trade || fillsNow(t, reviewed)))) {
        opts.commit(save);
        moved = px !== reviewed;
        reviewed = px;
        step = result ? 'review' : 'edit';
        draw();
        return;
      }
      opts.commit(result.save);
      playSfx('correct', result.save.muted);
      step = 'done';
      const { trade, order } = result;
      draw();
      box.classList.remove('is-edit');
      box.replaceChildren(
        div('stk-ticket-head', logo(sym), div('', el('h2', { text: trade ? 'Order filled' : 'Order is waiting' }), span('stk-dim', trade ? `${dayLabel(dayOf(tickAt(trade.at)))}, ${timeLabel(tickAt(trade.at))}` : 'You can see it in Portfolio'))),
        div('stk-sums',
          line('Order', `${verb()} ${plural(t.qty, 'share')} of ${sym}`),
          line(trade ? 'Price' : 'Waiting for', money(trade ? trade.px : (order?.limit ?? 0))),
          trade ? line(t.side === 'buy' ? 'You paid' : 'You got', money(trade.amt)) : line(t.side === 'buy' ? 'Coins put aside' : 'Shares waiting', t.side === 'buy' ? money(t.qty * (t.limit as number)) : String(t.qty)),
          trade?.kind === 'sell' ? line(term('real'), move(trade.amt - trade.basis, null)) : null,
          line('Cash now', money(cashCents(result.save))),
          line(`${sym} shares you own`, String(sharesOf(result.save, sym)))
        ),
        button('Done', 'stk-btn is-main is-wide', close)
      );
      box.focus();
    }
    draw();
    sheet.append(veil);
    box.focus();
  }

  // ---------- painting ----------
  const scrolls = new Map<string, [number, number]>();
  let dragging = false;
  element.addEventListener('pointerdown', () => (dragging = true));
  const release = () => (dragging = false);
  window.addEventListener('pointerup', release);
  window.addEventListener('pointercancel', release);

  function paint(next: MarketTab): void {
    tab = next;
    const save = opts.getSave();
    const now = marketTick(save);
    for (const n of element.querySelectorAll<HTMLElement>('[data-scroll]')) scrolls.set(n.dataset.scroll as string, [n.scrollLeft, n.scrollTop]);
    ac.abort();
    ac = new AbortController();
    element.className = `stk-view is-${tab}${tab === 'market' ? ' crayon-frame' : ''}${detail ? ' is-detail' : ''}`;
    if (tab === 'market') element.replaceChildren(listPane(save, now), detailPane(save, now));
    else element.replaceChildren(tab === 'portfolio' ? portfolioPane(save, now) : newsPane(now));
    for (const n of element.querySelectorAll<HTMLElement>('[data-scroll]')) {
      const at = scrolls.get(n.dataset.scroll as string);
      if (at) n.scrollTo({ left: at[0], top: at[1], behavior: 'instant' });
    }
  }

  return {
    element,
    sheet,
    paint,
    refreshTicket: () => ticketRefresh?.(),
    busy: () => dragging,
    cleanup: () => {
      ac.abort();
      closeTerm();
      window.removeEventListener('pointerup', release);
      window.removeEventListener('pointercancel', release);
    },
  };
}
