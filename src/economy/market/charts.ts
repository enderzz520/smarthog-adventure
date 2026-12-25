import { el } from '../../ui/dom';
import { DAY_TICKS, INDEX_K, barTicks, basePrice, barsFor, dayOf, dayStartUtc, dividendsBetween, newsBetween, tickMs, type Range } from './engine';
import type { WorthPoint } from './broker';

const NS = 'http://www.w3.org/2000/svg';
type Attrs = Record<string, string | number>;
function node(tag: string, attrs: Attrs, text?: string): SVGElement {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, typeof v === 'number' ? String(Math.round(v * 100) / 100) : v);
  if (text !== undefined) n.textContent = text;
  return n;
}

/** Cents to "1,234.50". */
export const money = (cents: number): string =>
  (cents / 100).toLocaleString('en-AU', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const signed = (cents: number): string => `${cents > 0 ? '+' : cents < 0 ? '−' : ''}${money(Math.abs(cents))}`;
export const percent = (pct: number): string => {
  const shown = Math.abs(pct).toFixed(2);
  return `${shown === '0.00' ? '' : pct > 0 ? '+' : '−'}${shown}%`;
};
export const tone = (n: number): 'up' | 'down' | 'flat' => (n > 0 ? 'up' : n < 0 ? 'down' : 'flat');
const ARROW = { up: '▲', down: '▼', flat: '●' };
/** ▲ +0.42 (+1.21%): arrow and sign as well as colour. */
export function move(change: number, pct: number | null, className = ''): HTMLElement {
  const way = tone(change);
  return el('span', {
    className: `stk-move is-${way} ${className}`,
    children: [el('span', { className: 'stk-arrow', text: ARROW[way], attrs: { 'aria-hidden': 'true' } }), ` ${signed(change)}${pct === null ? '' : ` (${percent(pct)})`}`],
  });
}

/** The exchange's own calendar day, the same on every device. */
export function dayLabel(day: number, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' }): string {
  return new Date(dayStartUtc(day)).toLocaleDateString('en-AU', { ...opts, timeZone: 'UTC' });
}
export function timeLabel(tick: number): string {
  return new Date(tickMs(tick)).toLocaleTimeString('en-AU', { hour: 'numeric', minute: '2-digit' });
}
const hourLabel = (tick: number) => new Date(tickMs(tick)).toLocaleTimeString('en-AU', { hour: 'numeric' });

export function sparkline(values: number[], base: number, way: string): SVGElement {
  const [w, h] = [72, 32];
  const [lo, hi] = [Math.min(base, ...values), Math.max(base, ...values)];
  const y = (v: number) => h - 3 - ((v - lo) / (hi - lo || 1)) * (h - 6);
  const svg = node('svg', { viewBox: `0 0 ${w} ${h}`, class: `stk-spark is-${way}`, 'aria-hidden': 'true' });
  svg.append(
    node('line', { x1: 0, x2: w, y1: y(base), y2: y(base), class: 'stk-base' }),
    node('polyline', { points: values.map((v, i) => `${((i / Math.max(1, values.length - 1)) * (w - 2) + 1).toFixed(1)},${y(v).toFixed(1)}`).join(' '), class: 'stk-stroke' })
  );
  return svg;
}

interface Frame {
  svg: SVGElement;
  x: (i: number) => number;
  y: (v: number) => number;
  slot: number;
  bottom: number;
  volTop: number;
  height: number;
  right: number;
}
interface Spec {
  label: string;
  /** Points drawn, and how many fit across (more than `count` leaves the rest of today empty). */
  count: number;
  slots: number;
  lo: number;
  hi: number;
  volume: boolean;
  ticksX: Array<[number, string]>;
  draw: (f: Frame) => void;
  /** Height on the price scale where the crosshair dot sits. */
  valueAt: (i: number) => number;
  read: (i: number) => Array<Node | string>;
  rest: Array<Node | string>;
  /** Points a finger is pulled towards (news). */
  snap: number[];
}

function niceStep(span: number, parts: number): number {
  const rough = Math.max(1, span / parts);
  const mag = 10 ** Math.floor(Math.log10(rough));
  return Math.max(1, ([1, 2, 5, 10].find((m) => m * mag >= rough) ?? 10) * mag);
}

/** Chart frame with a price scale, time labels, and a crosshair for finger, mouse and arrow keys. */
function mount(spec: Spec, signal: AbortSignal): HTMLElement {
  const readout = el('div', { className: 'stk-read', attrs: { 'aria-live': 'polite' }, children: spec.rest });
  const plot = el('div', { className: 'stk-plot', attrs: { role: 'img', tabindex: '0', 'aria-label': spec.label } });
  const wrap = el('div', { className: 'stk-chart', children: [readout, plot] });
  let frame: Frame | null = null;
  let cross: SVGElement | null = null;
  let picked = -1;

  function pick(i: number): void {
    if (!frame || spec.count === 0) return;
    picked = i;
    cross?.remove();
    cross = null;
    if (i < 0) {
      readout.replaceChildren(...spec.rest);
      return;
    }
    cross = node('g', { class: 'stk-cross' });
    const [x, y] = [frame.x(i), frame.y(spec.valueAt(i))];
    cross.append(
      node('line', { x1: x, x2: x, y1: 4, y2: frame.height - 22 }),
      node('line', { x1: 0, x2: frame.right, y1: y, y2: y }),
      node('circle', { cx: x, cy: y, r: 5 })
    );
    frame.svg.append(cross);
    readout.replaceChildren(...spec.read(i));
  }

  function draw(): void {
    const width = plot.clientWidth;
    const height = plot.clientHeight;
    if (width < 80 || height < 80) return;
    const right = width - 58;
    const volTop = spec.volume ? height - 22 - (height - 22) * 0.17 : height - 22;
    const bottom = volTop - (spec.volume ? 12 : 4);
    const pad = (spec.hi - spec.lo || 100) * 0.07;
    const [lo, hi] = [spec.lo - pad, spec.hi + pad];
    const slot = right / spec.slots;
    const svg = node('svg', { width, height, viewBox: `0 0 ${width} ${height}`, 'aria-hidden': 'true' });
    const y = (v: number) => 6 + ((hi - v) / (hi - lo)) * (bottom - 6);
    const step = niceStep(hi - lo, 5);
    for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) {
      svg.append(
        node('line', { x1: 0, x2: right, y1: y(v), y2: y(v), class: 'stk-grid' }),
        node('text', { x: width - 2, y: y(v) + 4, 'text-anchor': 'end' }, money(v))
      );
    }
    frame = { svg, x: (i) => (i + 0.5) * slot, y, slot, bottom, volTop, height, right };
    for (const [i, text] of spec.ticksX) {
      const x = Math.max(24, Math.min(right - 24, frame.x(i)));
      svg.append(node('text', { x, y: height - 5, 'text-anchor': 'middle' }, text));
    }
    spec.draw(frame);
    plot.replaceChildren(svg);
    if (picked >= 0) pick(picked);
  }

  const at = (e: PointerEvent) => {
    if (!frame) return;
    const x = e.clientX - plot.getBoundingClientRect().left;
    const near = spec.snap.find((i) => frame && Math.abs(frame.x(i) - x) < 10);
    pick(near ?? Math.max(0, Math.min(spec.count - 1, Math.floor(x / frame.slot))));
  };
  plot.addEventListener('pointerdown', (e) => {
    plot.setPointerCapture(e.pointerId);
    at(e);
  }, { signal });
  plot.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' || e.buttons) at(e); }, { signal });
  plot.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') pick(-1); }, { signal });
  plot.addEventListener('keydown', (e) => {
    const dir = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
    if (!dir) return;
    e.preventDefault();
    pick(Math.max(0, Math.min(spec.count - 1, (picked < 0 ? spec.count - 1 : picked) + dir)));
  }, { signal });
  const seen = new ResizeObserver(draw);
  seen.observe(plot);
  signal.addEventListener('abort', () => seen.disconnect());
  return wrap;
}

/** Evenly placed labels, at most `most` of them, for the points where `text` changes. */
function labels(count: number, most: number, text: (i: number) => string): Array<[number, string]> {
  const all: Array<[number, string]> = [];
  for (let i = 0; i < count; i++) if (i === 0 || text(i) !== text(i - 1)) all.push([i, text(i)]);
  const every = Math.ceil(all.length / most);
  return all.filter((_, i) => i % every === 0);
}
function timeTicks(range: Range, starts: number[], size: number): Array<[number, string]> {
  if (range === '1D') return [0, 180, 360, 540].map((t) => [t / size, hourLabel(dayOf(starts[0]) * DAY_TICKS + t)]);
  if (range === '1W') return labels(starts.length, 7, (i) => dayLabel(dayOf(starts[i]), { weekday: 'short' }));
  const spanDays = dayOf(starts[starts.length - 1]) - dayOf(starts[0]);
  if (spanDays <= 62) return labels(starts.length, 5, (i) => dayLabel(dayOf(starts[i])));
  return labels(starts.length, 6, (i) => dayLabel(dayOf(starts[i]), { month: 'short', ...(spanDays > 400 ? { year: '2-digit' } : {}) }));
}
function when(from: number, to: number): string {
  const day = dayLabel(dayOf(from));
  const days = Math.ceil((to - from) / DAY_TICKS);
  if (to - from > DAY_TICKS || days > 1) return `${day} – ${dayLabel(dayOf(to - 1))}`;
  if (to - from > 60) return to - from < DAY_TICKS && from % DAY_TICKS !== 0 ? `${day}, ${timeLabel(from)}` : day;
  return `${day}, ${timeLabel(to - 1)}`;
}

export function priceChart(opts: {
  k: number;
  name: string;
  now: number;
  range: Range;
  candles: boolean;
  avgCost: number | null;
  signal: AbortSignal;
}): HTMLElement {
  const { k, now, range, candles } = opts;
  const bars = barsFor(k, now, range, candles);
  const size = barTicks(range, candles, now);
  const base = basePrice(k, now, range);
  const last = bars[bars.length - 1].c;
  const way = tone(last - base);
  const barAt = (tick: number) => bars.findIndex((b) => tick >= b.from && tick < b.to);
  const stories = k === INDEX_K ? [] : newsBetween(bars[0].from, now).filter((n) => n.k === k);
  const pays = k === INDEX_K ? [] : dividendsBetween(bars[0].from, now).filter((d) => d.k === k);
  const marks = [
    ...stories.map((n) => ({ i: barAt(n.tick), sign: n.kind === 'clue' ? '?' : 'N', text: n.kind === 'clue' ? `Heads-up: ${n.headline}` : `${n.up ? '▲' : '▼'} ${n.headline}` })),
    ...pays.map((d) => ({ i: barAt(d.tick), sign: 'D', text: `Dividend: ${money(d.amount)} for each share` })),
  ];
  const seen = candles ? bars.flatMap((b) => [b.h, b.l]) : bars.map((b) => b.c);
  if (range === '1D') seen.push(base);
  const maxVol = Math.max(1, ...bars.map((b) => b.v));
  const b = (label: string, value: string) => el('span', { className: 'stk-pair', children: [`${label} `, el('b', { text: value })] });
  const words = { '1D': 'today', '1W': 'in 7 days', '1M': 'in 30 days', All: 'since the start' }[range];
  return mount({
    label: `${opts.name} price chart. ${signed(last - base)} coins ${words}. Use the arrow keys to read prices.`,
    count: bars.length,
    slots: range === '1D' ? DAY_TICKS / size : bars.length,
    lo: Math.min(...seen),
    hi: Math.max(...seen),
    volume: true,
    ticksX: timeTicks(range, bars.map((x) => x.from), size),
    snap: marks.map((m) => m.i),
    valueAt: (i) => bars[i].c,
    rest: [
      ...(range === '1D'
        ? [el('span', { className: 'stk-dim', text: 'Dotted line: yesterday’s last price' })]
        : [move(last - base, ((last - base) / base) * 100), el('span', { className: 'stk-dim', text: words })]),
      el('span', { className: 'stk-dim stk-hint-touch', text: 'Touch the chart to read a price' }),
    ],
    read: (i) => {
      const x = bars[i];
      const notes = marks.filter((m) => m.i === i);
      return [
        el('span', { className: 'stk-dim', text: when(x.from, x.to) }),
        ...(candles ? [b('Open', money(x.o)), b('High', money(x.h)), b('Low', money(x.l)), b('Close', money(x.c))] : [b('Price', money(x.c))]),
        b('Volume', x.v.toLocaleString('en-AU')),
        ...notes.map((m) => el('span', { className: 'stk-read-news', text: m.text })),
      ];
    },
    draw: (f) => {
      for (const [i, x] of bars.entries()) {
        const h = Math.max(1, (x.v / maxVol) * (f.height - 22 - f.volTop));
        const w = Math.max(0.6, f.slot * (f.slot > 4 ? 0.7 : 1));
        f.svg.append(node('rect', { x: f.x(i) - w / 2, y: f.height - 22 - h, width: w, height: h, class: 'stk-vol' }));
      }
      if (range === '1D') f.svg.append(node('line', { x1: 0, x2: f.right, y1: f.y(base), y2: f.y(base), class: 'stk-base' }));
      if (candles) {
        const w = Math.max(2, Math.min(18, f.slot * 0.66));
        for (const [i, x] of bars.entries()) {
          const cls = x.c >= x.o ? 'up' : 'down';
          const [top, low] = [f.y(Math.max(x.o, x.c)), f.y(Math.min(x.o, x.c))];
          f.svg.append(
            node('line', { x1: f.x(i), x2: f.x(i), y1: f.y(x.h), y2: top, class: `stk-wick is-${cls}` }),
            node('line', { x1: f.x(i), x2: f.x(i), y1: low, y2: f.y(x.l), class: `stk-wick is-${cls}` }),
            node('rect', { x: f.x(i) - w / 2, y: top, width: w, height: Math.max(1, low - top), class: `stk-body is-${cls}` })
          );
        }
      } else {
        const pts = bars.map((x, i) => `${f.x(i).toFixed(1)},${f.y(x.c).toFixed(1)}`).join(' ');
        f.svg.append(
          node('polygon', { points: `${f.x(0)},${f.bottom} ${pts} ${f.x(bars.length - 1)},${f.bottom}`, class: `stk-area is-${way}` }),
          node('polyline', { points: pts, class: `stk-line is-${way}` }),
          node('circle', { cx: f.x(bars.length - 1), cy: f.y(last), r: 4, class: `stk-dot is-${way}` })
        );
      }
      if (opts.avgCost !== null) {
        const y = f.y(opts.avgCost);
        if (y > 14 && y < f.bottom) {
          f.svg.append(
            node('line', { x1: 0, x2: f.right, y1: y, y2: y, class: 'stk-avg' }),
            node('text', { x: 4, y: y - 5, class: 'stk-avg-label' }, `Your average cost ${money(opts.avgCost)}`)
          );
        }
      }
      const big = marks.length <= 12;
      for (const m of marks) {
        const [x, y] = [f.x(m.i), f.bottom - (big ? 9 : 4)];
        f.svg.append(node('circle', { cx: x, cy: y, r: big ? 9 : 4, class: 'stk-mark' }));
        if (big) f.svg.append(node('text', { x, y: y + 4, 'text-anchor': 'middle', class: 'stk-mark-text' }, m.sign));
      }
    },
  }, opts.signal);
}

export function worthChart(points: WorthPoint[], range: Range, signal: AbortSignal): HTMLElement {
  const last = points[points.length - 1];
  const read = (p: WorthPoint, label: string): Array<Node | string> => [
    el('span', { className: 'stk-dim', text: label }),
    el('span', { className: 'stk-pair', children: [el('i', { className: 'stk-key is-value' }), 'Shares ', el('b', { text: money(p.value) })] }),
    el('span', { className: 'stk-pair', children: [el('i', { className: 'stk-key is-cost' }), 'Money put in ', el('b', { text: money(p.cost) })] }),
    move(p.value - p.cost, null),
  ];
  const all = points.flatMap((p) => [p.value, p.cost]);
  const short = last.tick - points[0].tick < DAY_TICKS;
  return mount({
    label: `What your shares were worth. Now ${money(last.value)} coins, money put in ${money(last.cost)} coins.`,
    count: points.length,
    slots: points.length,
    lo: Math.min(...all),
    hi: Math.max(...all),
    volume: false,
    ticksX: labels(points.length, 5, (i) => (short ? hourLabel(points[i].tick) : dayLabel(dayOf(points[i].tick)))),
    snap: [],
    valueAt: (i) => points[i].value,
    rest: read(last, 'Now'),
    read: (i) => read(points[i], range === '1M' || range === 'All' ? dayLabel(dayOf(points[i].tick)) : `${dayLabel(dayOf(points[i].tick))}, ${timeLabel(points[i].tick)}`),
    draw: (f) => {
      const line = (pick: (p: WorthPoint) => number) => points.map((p, i) => `${f.x(i).toFixed(1)},${f.y(pick(p)).toFixed(1)}`).join(' ');
      f.svg.append(
        node('polyline', { points: line((p) => p.cost), class: 'stk-line is-cost' }),
        node('polyline', { points: line((p) => p.value), class: 'stk-line is-value' }),
        node('circle', { cx: f.x(points.length - 1), cy: f.y(last.value), r: 4, class: 'stk-dot is-value' })
      );
    },
  }, signal);
}
