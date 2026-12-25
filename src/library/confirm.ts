import './library.css';
import { t } from '../i18n';
import type { HeroId, LibraryProgress } from '../types';
import { openNativeDialog, type DialogHandle } from '../ui/dialogs';
import { el, kidName } from '../ui/dom';
import { longDate } from '../ui/print';
import { waitingBooks, waitingSince } from './progress';

/** For a grown-up, after the PIN: every borrowed book marked as finished, one girl after the other. */
export function openConfirmBooksDialog(opts: {
  libraries: Array<{ heroId: HeroId; library: LibraryProgress }>;
  onAnswer: (heroId: HeroId, bookId: string, finished: boolean) => void;
  onClose: () => void;
}): DialogHandle {
  const groups = opts.libraries.map(({ heroId, library }) => {
    const rows = waitingBooks(library).map((book) => {
      const status = el('p', { className: 'confirm-answer', attrs: { role: 'status' } });
      const answer = (className: string, label: string, finished: boolean, done: string) =>
        el('button', {
          className: `btn ${className}`,
          text: label,
          attrs: { type: 'button' },
          onClick: () => {
            opts.onAnswer(heroId, book.id, finished);
            buttons.remove();
            status.textContent = done;
          },
        });
      const buttons = el('div', {
        className: 'library-move',
        children: [
          answer('btn-primary', `✅ ${t('confirmYes')}`, true, `⭐ ${t('confirmYesDone')}`),
          answer('btn-secondary', `📖 ${t('confirmNotYet')}`, false, `📖 ${t('confirmNotYetDone')}`),
        ],
      });
      return el('li', {
        children: [
          el('strong', { text: `${book.emoji} ${book.title}` }),
          el('p', { text: t('confirmSince', { date: longDate(waitingSince(library, book.id)) }) }),
          buttons,
          status,
        ],
      });
    });
    return el('section', {
      className: 'confirm-kid',
      children: [
        el('h3', { text: `${kidName(heroId)} (${rows.length})` }),
        rows.length ? el('ul', { children: rows }) : el('p', { text: t('confirmNone') }),
      ],
    });
  });
  const handle = openNativeDialog({
    titleId: 'dialog-confirm-books',
    titleText: `📚 ${t('confirmTitle')}`,
    className: 'dialog-library',
    body: [el('p', { className: 'dialog-copy', text: t('confirmHint') }), ...groups],
    actions: [
      el('button', { className: 'btn btn-secondary', text: t('close'), attrs: { type: 'button' }, onClick: () => handle.close() }),
    ],
    onClose: opts.onClose,
  });
  return handle;
}
