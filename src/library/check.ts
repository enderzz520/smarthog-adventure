import { isVoiceSpeaking, playSfx, speakSentences, stopSpeech } from '../audio';
import { t } from '../i18n';
import { drawnEl as el, setDrawn } from '../ui/dom';

export interface CheckQuestion {
  q: string;
  options: string[];
  /** Place of the right option */
  answer: number;
  /** Page of the chapter that has the answer; the first page is 1 */
  page: number;
  /** The words on that page that give the answer, letter for letter */
  proof: string;
}

/** "Check what you read" after a chapter. Nothing is earned, nothing is kept, and it can be skipped. */
export function createCheck(opts: {
  questions: CheckQuestion[];
  muted: boolean;
  /** Text of the button after the last question */
  doneLabel: string;
  /** Shows the page with the words marked; she comes back with resume() */
  onLookBack: (question: CheckQuestion) => void;
  onDone: () => void;
}): { element: HTMLElement; resume: () => void; paintListen: () => void } {
  let at = 0;
  let missed = false;
  const button = (className: string, text: string, onClick: () => void) =>
    el('button', {
      className,
      text,
      attrs: { type: 'button' },
      onClick: () => {
        stopSpeech();
        playSfx('click', opts.muted);
        onClick();
      },
    });

  const place = el('p', { className: 'library-check-place' });
  const question = el('p', { className: 'library-check-question', attrs: { tabindex: '-1' } });
  const choices = el('div', { className: 'library-check-options' });
  const answer = el('div', { className: 'library-check-answer', attrs: { role: 'status' } });
  const next = el('div', { className: 'library-check-next' });
  const listenBtn = el('button', {
    className: 'btn btn-secondary',
    attrs: { type: 'button' },
    onClick: () => {
      if (isVoiceSpeaking()) stopSpeech();
      else read();
      paintListen();
    },
  });
  listenBtn.disabled = opts.muted;

  function clearMarks() {
    element.querySelector('.is-reading')?.classList.remove('is-reading');
  }

  function read() {
    const parts = [question, ...choices.children];
    speakSentences(
      parts.map((p) => p.textContent),
      {
        sentence: (i) => {
          clearMarks();
          parts[i].classList.add('is-reading');
        },
        word: () => {},
        done: paintListen,
      },
      opts.muted
    );
  }

  function paintListen() {
    if (!isVoiceSpeaking()) clearMarks();
    const text = opts.muted ? `🔇 ${t('soundOff')}` : isVoiceSpeaking() ? `⏹ ${t('libraryStopListening')}` : `🔊 ${t('libraryListen')}`;
    if (listenBtn.textContent !== text) setDrawn(listenBtn, text);
  }

  function ask() {
    const { q, options } = opts.questions[at];
    place.textContent = t('libraryCheckPlace', { number: at + 1, total: opts.questions.length });
    question.textContent = q;
    choices.replaceChildren(...options.map((text, i) => button('btn btn-secondary library-check-option', text, () => pick(i))));
    answer.replaceChildren();
    next.replaceChildren(button('btn btn-ghost', t('libraryCheckSkip'), opts.onDone));
    paintListen();
  }

  function pick(i: number) {
    const item = opts.questions[at];
    const right = i === item.answer;
    const buttons = [...choices.children] as HTMLButtonElement[];
    buttons.forEach((b) => (b.disabled = true));
    if (!right && !missed) {
      missed = true;
      const look = button('btn btn-primary', `🔎 ${t('libraryLookBack')}`, () => opts.onLookBack(item));
      answer.replaceChildren(el('p', { text: t('libraryCheckLook') }));
      next.prepend(look);
      look.focus();
      return;
    }
    // The second time the book gives the answer, so nobody gets stuck
    buttons[item.answer].classList.add('is-right');
    buttons[item.answer].prepend('✓ ');
    answer.replaceChildren(
      el('p', { text: t(right ? 'libraryCheckYes' : 'libraryCheckHere', { page: item.page }) }),
      el('blockquote', { text: /^\p{Ll}/u.test(item.proof) ? `… ${item.proof}` : item.proof })
    );
    const last = at === opts.questions.length - 1;
    const go = button('btn btn-primary', last ? opts.doneLabel : `${t('libraryCheckNext')} ▶`, () => {
      if (last) return opts.onDone();
      at++;
      missed = false;
      ask();
      question.focus();
    });
    next.replaceChildren(go);
    go.focus();
  }

  const element = el('article', {
    className: 'library-page library-check crayon-frame',
    children: [
      el('div', { className: 'library-check-head', children: [el('h1', { text: t('libraryCheckTitle') }), place, listenBtn] }),
      question,
      choices,
      answer,
      next,
    ],
  });
  ask();
  return { element, resume: ask, paintListen };
}
