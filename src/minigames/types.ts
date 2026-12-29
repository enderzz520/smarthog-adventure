import { artText, drawnEl as el } from '../ui/dom';
import { DAILY, DAILY_COUNT } from './award';
import type { HintLog } from './hints';

/** Today's puzzles: the main one and two harder extras. */
export interface DailyCtx {
  date: string;
  /** Grade of the main puzzle; the extras are one and two grades up */
  grade: number;
  /** Which of the three are solved today */
  done: () => number[];
}

/** What the hub hands each game. */
export interface GameCtx {
  muted: boolean;
  reducedMotion: boolean;
  /** Level indexes already mastered (fresh from the latest save). */
  levelsDone: () => number[];
  /** She has never solved a puzzle in this game */
  firstTime: boolean;
  daily: DailyCtx;
  /** Hints that gave an answer away */
  hints: HintLog;
  /** Report a finished level (or first free-play milestone when levelIndex is undefined). Returns coins granted. */
  complete: (levelIndex: number | undefined, stars: number, badgeText?: string, hinted?: boolean) => number;
  back: () => void;
}

export interface GameView {
  element: HTMLElement;
  cleanup: () => void;
}

/** Tracks every timer, animation frame and listener so cleanup() leaves nothing behind. */
export function createScope() {
  const timers = new Set<number>();
  const frames = new Set<number>();
  const offs: Array<() => void> = [];
  return {
    timeout(fn: () => void, ms: number): number {
      const id = window.setTimeout(() => {
        timers.delete(id);
        fn();
      }, ms);
      timers.add(id);
      return id;
    },
    clearTimers(): void {
      timers.forEach((id) => window.clearTimeout(id));
      timers.clear();
    },
    raf(fn: (t: number) => void): number {
      const id = requestAnimationFrame((t) => {
        frames.delete(id);
        fn(t);
      });
      frames.add(id);
      return id;
    },
    on<K extends keyof WindowEventMap>(target: Window, type: K, fn: (e: WindowEventMap[K]) => void): void {
      target.addEventListener(type, fn);
      offs.push(() => target.removeEventListener(type, fn));
    },
    dispose(): void {
      timers.forEach((id) => window.clearTimeout(id));
      frames.forEach((id) => cancelAnimationFrame(id));
      offs.forEach((off) => off());
      timers.clear();
      frames.clear();
      offs.length = 0;
    },
  };
}
export type Scope = ReturnType<typeof createScope>;

export const SVG_NS = 'http://www.w3.org/2000/svg';

export function svg<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | number> = {}
): SVGElementTagNameMap[K] {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  return node;
}

export function starText(n: number): string {
  return '⭐'.repeat(n) + '☆'.repeat(Math.max(0, 3 - n));
}

/** Standard game frame: back button + title + status line + level chips + body. */
export function gameShell(icon: string, title: string, onBack: () => void) {
  const status = el('p', { className: 'mg-status', attrs: { 'aria-live': 'polite' } });
  const levels = el('div', { className: 'mg-levels' });
  // More buttons off to a side: an arrow lies there, and a tap on it slides the row along
  levels.onscroll = () => {
    levels.classList.toggle('has-before', levels.scrollLeft > 4);
    levels.classList.toggle('has-after', levels.scrollLeft < levels.scrollWidth - levels.clientWidth - 4);
  };
  levels.onclick = (e) => {
    if (e.target !== levels) return;
    const box = levels.getBoundingClientRect();
    if (levels.matches('.has-after') && e.clientX > box.right - 56) levels.scrollLeft += box.width * 0.6;
    else if (levels.matches('.has-before') && e.clientX < box.left + 56) levels.scrollLeft -= box.width * 0.6;
  };
  new ResizeObserver(() => levels.dispatchEvent(new Event('scroll'))).observe(levels);
  const body = el('div', { className: 'mg-body' });
  const tools = el('div', { className: 'mg-tools' });
  const root = el('section', {
    className: 'mg-game crayon-frame',
    children: [
      el('header', {
        className: 'mg-game-head',
        children: [
          el('button', { className: 'btn btn-ghost mg-back', text: '⬅ Workshop', onClick: onBack }),
          el('h2', { className: 'mg-game-title', text: `${icon} ${title}` }),
        ],
      }),
      levels,
      status,
      body,
      tools,
    ],
  });
  return { root, status, levels, body, tools };
}

/** First look at a game: today's main puzzle, or the next fixed level once that is solved. */
export function openingLevel(ctx: GameCtx, count: number): number {
  return ctx.daily.done().includes(0) ? nextFixedLevel(ctx, count) : DAILY;
}

export function nextFixedLevel(ctx: GameCtx, count: number): number {
  return Math.min(ctx.levelsDone().length, count - 1);
}

export function levelName(level: number): string {
  if (level < DAILY) return `Level ${level + 1}`;
  return level === DAILY ? 'Today’s puzzle' : `Extra ${level - DAILY}`;
}

/** Follows the win message of a daily puzzle. */
export function tomorrowNote(level: number): string {
  return level < DAILY ? '' : ' New puzzles come tomorrow.';
}

/** Big friendly celebration banner (auto-hides). */
export function celebrate(host: HTMLElement, scope: Scope, text: string, coins: number): void {
  host.querySelector('.mg-celebrate')?.remove();
  const banner = el('div', {
    className: 'mg-celebrate crayon-frame',
    attrs: { role: 'status' },
    children: [
      el('span', { className: 'mg-celebrate-sparkles', text: '✨🎉✨' }),
      el('strong', { text }),
      el('span', { children: [artText(coins > 0 ? `+${coins} 🪙!` : 'Mastery star saved! 🌟')] }),
    ],
  });
  host.append(banner);
  scope.timeout(() => banner.remove(), 2600);
}

export function levelChips(
  host: HTMLElement,
  count: number,
  current: number,
  done: number[],
  pick: (i: number) => void,
  label = (i: number) => String(i + 1),
  daily?: DailyCtx
): void {
  const today = daily?.done() ?? [];
  host.replaceChildren(
    ...Array.from({ length: daily ? DAILY_COUNT : 0 }, (_, slot) =>
      el('button', {
        className: `mg-chip mg-chip-daily${DAILY + slot === current ? ' is-current' : ''}${today.includes(slot) ? ' is-done' : ''}`,
        text: `${today.includes(slot) ? '⭐ ' : ''}${slot === 0 ? '☀️ Today' : `🌟 Extra ${slot}`}`,
        attrs: { 'aria-label': `${levelName(DAILY + slot)}${slot ? ', harder' : ''}${today.includes(slot) ? ' (done)' : ''}` },
        onClick: () => pick(DAILY + slot),
      })
    ),
    ...Array.from({ length: count }, (_, i) =>
      el('button', {
        className: `mg-chip${i === current ? ' is-current' : ''}${done.includes(i) ? ' is-done' : ''}`,
        text: `${done.includes(i) ? '⭐' : ''}${label(i)}`,
        attrs: { 'aria-label': `Level ${i + 1}${done.includes(i) ? ' (done)' : ''}` },
        onClick: () => pick(i),
      })
    )
  );
  // One row to swipe on a wide screen: bring the open level into view once the row is on the page
  queueMicrotask(() => {
    const chip = host.querySelector<HTMLElement>('.is-current');
    if (chip) host.scrollLeft = chip.offsetLeft - host.offsetLeft - (host.clientWidth - chip.offsetWidth) / 2;
    host.dispatchEvent(new Event('scroll'));
  });
}
