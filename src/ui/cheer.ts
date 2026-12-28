import './cheer.css';
import { t } from '../i18n';
import type { Equipped, HeroId } from '../types';
import { openNativeDialog, type DialogHandle } from './dialogs';
import { createHeroAvatar, drawnEl as el } from './dom';

export type CheerMoment =
  | { kind: 'boss'; hero: HTMLElement; boss: string }
  | { kind: 'chest'; chest: HTMLElement }
  | { kind: 'island'; hero: HTMLElement; bosses: string[]; place: string };

const picture = (className: string, src: string) => el('img', { className, attrs: { src, alt: '', draggable: 'false' } });

/**
 * The three big moments are drawn here and nowhere else. A painted clip takes the place of one `case`:
 * return the <video> there, and with reduced motion its last frame. Words, prizes and buttons stay outside.
 */
export function cheerPicture(m: CheerMoment): HTMLElement {
  switch (m.kind) {
    case 'boss':
      return el('div', {
        className: 'cheer-duo',
        children: [
          el('div', { className: 'cheer-hero', children: [m.hero] }),
          el('div', { className: 'cheer-clap', children: ['💥', '✋', '✋'].map((text) => el('span', { text })) }),
          el('div', {
            className: 'cheer-boss-body',
            children: [picture('cheer-boss-art', m.boss), el('span', { className: 'cheer-dizzy', children: ['💫', '⭐', '💫'].map((text) => el('span', { text })) })],
          }),
        ],
      });
    case 'chest':
      return el('div', { className: 'chest-opened', children: [m.chest] });
    case 'island': {
      const row: HTMLElement[] = m.bosses.map((src) => picture('cheer-friend', src));
      row.splice(Math.ceil(row.length / 2), 0, el('div', { className: 'cheer-hero', children: [m.hero] }));
      const photo = el('div', { className: 'cheer-photo', children: row });
      photo.style.backgroundImage = `url(${m.place})`;
      return photo;
    }
  }
}

const PAPER = ['#f43f5e', '#facc15', '#38bdf8', '#4ade80', '#c084fc', '#fb923c'];

function confetti(): HTMLElement {
  const bits = Array.from({ length: 44 }, (_, i) => {
    const bit = el('i');
    // Spread evenly with a little jitter; `--y` is where a bit lies when nothing may move
    bit.style.cssText = `left:${((i * 37) % 100) + Math.random() * 3}%;--y:${(i * 23) % 100}vh;--r:${(i * 71) % 360}deg;--d:${((i * 13) % 10) / 14}s;background:${PAPER[i % PAPER.length]}`;
    return bit;
  });
  return el('div', { className: 'cheer-confetti', attrs: { 'aria-hidden': 'true' }, children: bits });
}

const heroSize = () => Math.round(Math.min(window.innerWidth * 0.28, window.innerHeight * 0.34));

/** A tap that was still meant for the Boss must not skip its end */
const STILL_FIRING_MS = 700;

/** Lies over the run while the scene counts down; `onSkip` ends it. The next screen takes it away. */
export function bossCheer(opts: { heroId: HeroId; equipped: Equipped; name: string; art: string; score: string; onSkip: () => void }): HTMLElement {
  const shownAt = performance.now();
  return el('div', {
    className: 'cheer cheer-boss',
    attrs: { role: 'status' },
    children: [
      confetti(),
      el('h1', { className: 'cheer-title', text: t('bossBeaten', { name: opts.name }) }),
      cheerPicture({ kind: 'boss', hero: createHeroAvatar(opts.heroId, heroSize(), 'marble-art-img', opts.equipped), boss: opts.art }),
      el('p', { className: 'cheer-line', text: opts.score }),
    ],
    onClick: () => performance.now() - shownAt > STILL_FIRING_MS && opts.onSkip(),
  });
}

export interface Prize {
  art: HTMLElement;
  text: string;
}

/** A whole island done: a photo with its Bosses, the prizes one by one within `seconds`, then the button. A tap shows them all. */
export function openIslandCheer(opts: {
  heroId: HeroId;
  equipped: Equipped;
  title: string;
  bosses: string[];
  place: string;
  prizes: Prize[];
  note?: string;
  seconds: number;
}): DialogHandle {
  const page = el('div', {
    className: 'cheer-page',
    children: [
      confetti(),
      cheerPicture({ kind: 'island', hero: createHeroAvatar(opts.heroId, heroSize(), 'marble-art-img', opts.equipped), bosses: opts.bosses, place: opts.place }),
      el('ul', { className: 'cheer-prizes', children: opts.prizes.map(({ art, text }) => el('li', { children: [art, el('span', { text })] })) }),
      opts.note ? el('p', { className: 'cheer-line', text: opts.note }) : null,
      el('button', { className: 'btn btn-primary cheer-go', text: `🎉 ${t('chestYayBtn')}`, attrs: { type: 'button' }, onClick: () => handle.close() }),
    ],
    onClick: () => page.classList.add('is-all'),
  });
  const step = opts.seconds / (opts.prizes.length + 1);
  page.querySelectorAll<HTMLElement>('.cheer-prizes li, .cheer-go').forEach((node, i) => (node.style.animationDelay = `${step * (i + 1)}s`));
  const handle = openNativeDialog({
    titleId: 'dialog-cheer-title',
    titleText: opts.title,
    className: 'dialog-cheer',
    body: [page],
    dismissibleBackdrop: false,
  });
  return handle;
}
