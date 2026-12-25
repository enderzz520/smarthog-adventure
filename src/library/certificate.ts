import '../print.css';
import { t } from '../i18n';
import { el } from '../ui/dom';
import { createPrintBar, longDate } from '../ui/print';
import type { LibraryBook } from './books';

/** Laurel, ribbon and medal; drawn here so it prints sharp and needs no picture file. */
function createMedal(stars: number): HTMLElement {
  const leaf = (angle: number) =>
    `<path transform="rotate(${angle} 100 100) translate(100 18)" d="M0 0 C11 7 11 21 0 29 C-11 21 -11 7 0 0 Z" fill="#a7d7a0" stroke="#2b2d42" stroke-width="2.5" stroke-linejoin="round"/>`;
  const star = (x: number, y: number) =>
    `<path transform="translate(${x} ${y})" d="M0 -14 L4.2 -5 L14 -4 L6.6 2.6 L8.8 12.4 L0 7.2 L-8.8 12.4 L-6.6 2.6 L-14 -4 L-4.2 -5 Z" fill="#fff7d1" stroke="#2b2d42" stroke-width="2.5" stroke-linejoin="round"/>`;
  const wrap = el('span', { className: 'certificate-medal', attrs: { 'aria-hidden': 'true' } });
  wrap.innerHTML = `
    <svg viewBox="0 0 200 215">
      <path d="M72 128 L54 205 L82 188 L98 212 L108 134 Z M128 128 L146 205 L118 188 L102 212 L92 134 Z" fill="#e4572e" stroke="#2b2d42" stroke-width="3" stroke-linejoin="round"/>
      ${[-125, -103, -81, -59, -37, 37, 59, 81, 103, 125].map(leaf).join('')}
      <circle cx="100" cy="100" r="52" fill="#f7c948" stroke="#2b2d42" stroke-width="3.5"/>
      <circle cx="100" cy="100" r="43" fill="none" stroke="#2b2d42" stroke-width="1.5" stroke-dasharray="3 5"/>
      ${(stars === 1 ? [[100, 100]] : stars === 2 ? [[84, 100], [116, 100]] : [[100, 83], [84, 110], [116, 110]])
        .map(([x, y]) => star(x, y))
        .join('')}
    </svg>`;
  return wrap;
}

export function renderCertificate(opts: {
  name: string;
  avatar: HTMLElement;
  book: LibraryBook;
  finishedOn: string;
  onPrint: () => void;
  onBack: () => void;
}): HTMLElement {
  const { book } = opts;
  return el('main', {
    className: 'print-screen',
    children: [
      createPrintBar({ backLabel: t('libraryBackToShelves'), onBack: opts.onBack, onPrint: opts.onPrint }),
      el('article', {
        className: 'paper certificate crayon-frame',
        children: [
          el('p', { className: 'certificate-from', text: t('certificateFrom') }),
          el('h1', { text: t('certificateTitle') }),
          el('div', { className: 'certificate-art', children: [opts.avatar, createMedal(book.stars)] }),
          el('p', { className: 'certificate-lead', text: t('certificateLead') }),
          el('p', { className: 'certificate-name', text: opts.name }),
          el('p', { className: 'certificate-lead', text: t('certificateRead') }),
          el('p', { className: 'certificate-book', text: book.title }),
          el('p', { className: 'certificate-author', text: t('libraryBy', { author: book.author }) }),
          el('p', { className: 'certificate-stars', text: t('certificateStars', { count: book.stars }) }),
          el('div', {
            className: 'certificate-foot',
            children: [
              el('p', { children: [el('strong', { text: longDate(opts.finishedOn) }), el('span', { text: t('certificateDate') })] }),
              el('p', { children: [el('strong'), el('span', { text: t('certificateSigned') })] }),
            ],
          }),
        ],
      }),
    ],
  });
}
