import '../print.css';
import { playSfx } from '../audio';
import { islandName, t } from '../i18n';
import type { PracticeSheet } from '../practice';
import { localDateKey } from '../rewards';
import type { QuestionItem } from '../types';
import { el } from './dom';
import { createPrintBar, longDate } from './print';

/** Page 1 is for the child, page 2 has the answers. */
export function renderWorksheet(opts: {
  name: string;
  sheet: PracticeSheet;
  muted: boolean;
  onBack: () => void;
}): HTMLElement {
  const { questions, missedCount, age } = opts.sheet;
  const fresh = questions.length - missedCount;
  const mix = [
    missedCount > 0 ? t('sheetMissed', { count: missedCount }) : '',
    fresh > 0 ? t('sheetFresh', { count: fresh, island: islandName(age) }) : '',
  ].filter(Boolean);
  const option = (emoji: string, text: string) =>
    el('span', {
      className: 'sheet-option',
      children: [
        emoji ? el('span', { className: 'sheet-emoji', text: emoji, attrs: { 'aria-hidden': 'true' } }) : null,
        el('span', { text }),
      ],
    });
  const answer = (q: QuestionItem) => (q.correct === 'left' ? q.left : q.right);
  const head = (title: string, note: string) =>
    el('header', {
      className: 'sheet-head',
      children: [
        el('h1', { text: title }),
        el('p', { text: `${opts.name} · ${longDate(localDateKey())}` }),
        el('p', { className: 'sheet-note', text: note }),
      ],
    });
  const click = (then: () => void) => () => {
    playSfx('click', opts.muted);
    then();
  };

  return el('main', {
    className: 'print-screen',
    children: [
      createPrintBar({ backLabel: t('sheetBack'), onBack: click(opts.onBack), onPrint: click(() => window.print()) }),
      el('article', {
        className: 'paper sheet',
        children: [
          head(t('sheetTitle'), t('sheetHow')),
          el('ol', {
            className: 'sheet-questions',
            children: questions.map((q) =>
              el('li', {
                children: [
                  el('p', { text: q.prompt }),
                  el('div', {
                    className: 'sheet-options',
                    children: [option(q.emojiLeft, q.left), option(q.emojiRight, q.right)],
                  }),
                ],
              })
            ),
          }),
        ],
      }),
      el('article', {
        className: 'paper sheet sheet-answers',
        children: [
          head(t('sheetAnswers'), mix.join(' ')),
          el('ol', {
            children: questions.map((q) =>
              el('li', { children: [el('strong', { text: answer(q) }), el('span', { text: q.why })] })
            ),
          }),
        ],
      }),
    ],
  });
}
