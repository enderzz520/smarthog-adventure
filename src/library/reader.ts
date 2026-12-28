import './library.css';
import { isVoiceSpeaking, playSfx, speakSentences, stopSpeech } from '../audio';
import { t } from '../i18n';
import { keepOffline } from '../offline';
import { localDateKey } from '../rewards';
import type { LibraryProgress } from '../types';
import { openNativeDialog, type DialogHandle } from '../ui/dialogs';
import { drawnEl as el, setDrawn } from '../ui/dom';
import type { BookText, LibraryBook } from './books';
import { createCheck, type CheckQuestion } from './check';
import { addReadingSeconds, savePage, secondsToday } from './progress';
import questions from './questions.json';
import { splitSentences, wordAt, type Sentence } from './sentences';

/** Reading time stops counting this long after the last touch, so a forgotten iPad earns no stamp. */
const IDLE_LIMIT_MS = 3 * 60 * 1000;
const SAVE_EVERY_SECONDS = 15;
/** Without news of the next word for this long, only the sentence stays marked */
const WORD_STALE_MS = 1500;

const SIZES = [
  { size: 'small', key: 'libraryTextSmall' },
  { size: 'medium', key: 'libraryTextMedium' },
  { size: 'large', key: 'libraryTextLarge' },
] as const;
/** One choice for this iPad, outside the save */
const SIZE_KEY = 'smarthog_reader_text';

function readSize(): string {
  try {
    const kept = window.localStorage.getItem(SIZE_KEY);
    return SIZES.find((s) => s.size === kept)?.size ?? 'medium';
  } catch {
    return 'medium';
  }
}

export function renderReader(opts: {
  book: LibraryBook;
  text: BookText;
  getLibrary: () => LibraryProgress;
  update: (change: (lib: LibraryProgress) => LibraryProgress) => void;
  muted: boolean;
  /** Text of the close button; gets the seconds read here today */
  closeLabel?: (seconds: number) => string;
  onClose: () => void;
  onFinish: () => void;
}): { element: HTMLElement; cleanup: () => void } {
  const { book, text } = opts;
  const pages = text.chapters.flatMap((c, chapter) =>
    c.pages.map((pars, inChapter) => ({ pars, chapter, inChapter }))
  );
  const chapterStart = text.chapters.map((_, i) => pages.findIndex((p) => p.chapter === i));
  let index = Math.min(opts.getLibrary().books[book.id]?.page ?? 0, pages.length - 1);
  let contents: DialogHandle | null = null;
  let lastTouch = Date.now();
  let unsaved = 0;
  let sentences: Array<Sentence & { node: HTMLElement; words: HTMLElement[] }> = [];
  let wordTimer = 0;
  /** The questions after a chapter, while they are open */
  let check: ReturnType<typeof createCheck> | null = null;
  /** The page she looks back at from a question; her own place in the book stays where it was */
  let lookingAt: number | null = null;

  const pictureOf = (p: { chapter: number; inChapter: number }) => [text.chapters[p.chapter].art ?? []].flat()[p.inChapter];
  const loadPicture = (at: number) => {
    if (at >= 0) new Image().src = pictureOf(pages[at]);
  };

  // A book she has opened can be read without internet, to the last picture
  keepOffline(text.chapters.flatMap((c) => c.art ?? []));

  const chapterTitle = el('h1', { className: 'library-reader-chapter' });
  const body = el('div', { className: 'library-page-text', attrs: { tabindex: '0' } });
  /** On the frame, under the words, while some of them are still below it */
  const more = el('p', { className: 'library-page-more', text: `▼ ${t('libraryMore')}`, attrs: { 'aria-hidden': 'true' } });
  const place = el('p', { className: 'library-place' });
  const minutes = el('p', { className: 'library-minutes', attrs: { 'aria-live': 'polite' } });
  const button = (className: string, text: string, onClick: () => void) =>
    el('button', { className, text, attrs: { type: 'button' }, onClick });

  const closeBtn = button('btn btn-secondary', '', opts.onClose);
  const prevBtn = button('btn btn-secondary', `◀ ${t('libraryPrevPage')}`, () => go(index - 1));
  const nextBtn = button('btn btn-primary', '', () => {
    if (!showMore()) advance();
  });
  const backToCheck = button('btn btn-primary', `◀ ${t('libraryCheckBack')}`, () => {
    playSfx('click', opts.muted);
    stopSpeech();
    lookingAt = null;
    check?.resume();
    paint();
    check?.element.querySelector<HTMLElement>('.library-check-question')?.focus();
  });
  const sizeBtns = SIZES.map(({ size, key }) => {
    const btn = button(`btn btn-secondary library-size is-${size}`, 'A', () => {
      playSfx('click', opts.muted);
      try {
        window.localStorage.setItem(SIZE_KEY, size);
      } catch {
        // No storage: the choice lasts until the book is closed
      }
      setSize(size);
      paintMore();
    });
    btn.setAttribute('aria-label', t(key));
    return btn;
  });

  function setSize(size: string) {
    body.dataset.size = size;
    sizeBtns.forEach((btn, i) => btn.setAttribute('aria-pressed', String(SIZES[i].size === size)));
  }
  const listenBtn = button('btn btn-secondary', '', () => {
    if (isVoiceSpeaking()) stopSpeech();
    else readPage();
    paintListen();
  });
  listenBtn.disabled = opts.muted;

  function setText(node: HTMLElement, value: string) {
    if (node.textContent !== value) setDrawn(node, value);
  }

  /** Words are spans, so marking one never moves the text */
  function createParagraph(paragraph: string): HTMLElement {
    const added = splitSentences(paragraph).map((s) => {
      const words = s.wordStarts.map((start, i) => el('span', { text: s.text.slice(start, s.wordStarts[i + 1]).trimEnd() }));
      const node = el('span', { className: 'library-sentence' });
      node.append(s.text.slice(0, s.wordStarts[0]));
      words.forEach((word, i) => {
        const end = s.wordStarts[i] + word.textContent.length;
        node.append(word, s.text.slice(end, s.wordStarts[i + 1]));
      });
      return { ...s, node, words };
    });
    sentences.push(...added);
    return el('p', { children: added.map((s) => s.node) });
  }

  function clearWord() {
    window.clearTimeout(wordTimer);
    body.querySelector('.is-word')?.classList.remove('is-word');
  }

  function clearMarks() {
    clearWord();
    body.querySelector('.is-reading')?.classList.remove('is-reading');
  }

  function readPage() {
    speakSentences(
      sentences.map((s) => s.text),
      {
        sentence: (i) => {
          clearMarks();
          sentences[i].node.classList.add('is-reading');
          sentences[i].node.scrollIntoView({ block: 'nearest' });
        },
        word: (i, charIndex) => {
          clearWord();
          sentences[i].words[wordAt(sentences[i], charIndex)]?.classList.add('is-word');
          wordTimer = window.setTimeout(clearWord, WORD_STALE_MS);
        },
        done: paintListen,
      },
      opts.muted
    );
  }

  function paintListen() {
    if (!isVoiceSpeaking()) clearMarks();
    setText(
      listenBtn,
      opts.muted ? `🔇 ${t('soundOff')}` : isVoiceSpeaking() ? `⏹ ${t('libraryStopListening')}` : `🔊 ${t('libraryListen')}`
    );
  }

  function paintMinutes() {
    const today = localDateKey();
    const lib = opts.getLibrary();
    const seconds = secondsToday(lib, today) + unsaved;
    const min = Math.floor(seconds / 60);
    setText(closeBtn, opts.closeLabel?.(seconds) ?? `← ${t('libraryBackToShelves')}`);
    const stamped = lib.readDays.includes(today) ? `✅ ${t('libraryStampedToday')} · ` : '';
    setText(minutes, `${stamped}📖 ${t('libraryMinutesToday', { min })}`);
  }

  /** How far to scroll for the words below the frame; the last full line stays, now on top. 0 = all seen */
  function below(): number {
    const box = body.getBoundingClientRect();
    const rects = sentences.flatMap((s) => s.words.map((w) => w.getBoundingClientRect()));
    const cut = rects.findIndex((r) => r.bottom > box.bottom + 1);
    if (cut < 0) return 0;
    const top = [rects[cut - 1], rects[cut]].map((r) => (r ? r.top - box.top : 0)).find((y) => y > 1);
    return top ?? body.clientHeight;
  }

  function showMore(): boolean {
    const top = below();
    if (!top) return false;
    playSfx('click', opts.muted);
    const calm = document.documentElement.classList.contains('reduced-motion') || matchMedia('(prefers-reduced-motion: reduce)').matches;
    body.scrollBy({ top, behavior: calm ? 'auto' : 'smooth' });
    return true;
  }

  function paintMore() {
    const hidden = below() > 0;
    more.hidden = !hidden;
    const last = index === pages.length - 1 && !questionsOf(pages[index].chapter).length;
    setText(nextBtn, last && !hidden ? `🎉 ${t('libraryFinishBook')}` : `${t('libraryNextPage')} ▶`);
  }

  function paint() {
    const asking = check !== null && lookingAt === null;
    article.hidden = asking;
    if (check) check.element.hidden = !asking;
    controls.hidden = asking;
    prevBtn.hidden = lookingAt !== null;
    nextBtn.hidden = lookingAt !== null;
    backToCheck.hidden = lookingAt === null;
    const page = pages[lookingAt ?? index];
    const chapter = text.chapters[page.chapter];
    chapterTitle.textContent = `${page.chapter + 1}. ${chapter.title}`;
    sentences = [];
    body.replaceChildren(...page.pars.map(createParagraph));
    const src = pictureOf(page);
    if (src) {
      const art = el('img', { className: 'library-chapter-art', attrs: { src, alt: '', width: '720', height: '720' } });
      art.addEventListener('load', () => {
        art.classList.add('is-here');
        paintMore();
        // The next picture is on its way while she reads this page
        loadPicture(pages.findIndex((p, i) => i > index && pictureOf(p)));
        showProof();
      });
      art.addEventListener('error', () => {
        art.remove();
        paintMore();
      });
      body.prepend(art);
    }
    body.scrollTop = 0;
    place.textContent =
      text.chapters.length > 1
        ? t('libraryChapterPlace', {
            chapter: page.chapter + 1,
            page: page.inChapter + 1,
            total: chapter.pages.length,
          })
        : t('libraryPagePlace', { page: page.inChapter + 1, total: pages.length });
    prevBtn.disabled = index === 0;
    paintMore();
    paintListen();
    paintMinutes();
  }

  const questionsOf = (chapter: number): CheckQuestion[] =>
    (questions as Record<string, CheckQuestion[][]>)[book.id]?.[chapter] ?? [];

  /** On from the last line of a page: the next page, the questions after a chapter, or the end of the book */
  function advance() {
    const { chapter } = pages[index];
    if (pages[index + 1]?.chapter === chapter) return go(index + 1);
    if (!questionsOf(chapter).length) return leaveChapter();
    playSfx('click', opts.muted);
    stopSpeech();
    check = createCheck({
      questions: questionsOf(chapter),
      muted: opts.muted,
      doneLabel: index === pages.length - 1 ? `🎉 ${t('libraryFinishBook')}` : `${t('libraryNextChapter')} ▶`,
      onLookBack: (question) => {
        lookingAt = chapterStart[chapter] + question.page - 1;
        paint();
        for (const s of sentences) {
          const words = s.text.trim();
          s.node.classList.toggle('is-proof', question.proof.includes(words) || words.includes(question.proof));
        }
        showProof();
        backToCheck.focus();
      },
      onDone: leaveChapter,
    });
    article.after(check.element);
    paint();
    window.scrollTo(0, 0);
  }

  function showProof() {
    body.querySelector('.is-proof')?.scrollIntoView({ block: 'nearest' });
  }

  function closeCheck() {
    check?.element.remove();
    check = null;
    lookingAt = null;
  }

  function leaveChapter() {
    if (index < pages.length - 1) return go(index + 1);
    stopSpeech();
    flush();
    opts.onFinish();
  }

  function flush() {
    const seconds = unsaved;
    unsaved = 0;
    if (seconds > 0) opts.update((lib) => addReadingSeconds(lib, seconds));
  }

  function go(next: number) {
    if (next < 0 || next >= pages.length) return;
    stopSpeech();
    playSfx('click', opts.muted);
    closeCheck();
    index = next;
    flush();
    opts.update((lib) => savePage(lib, book.id, index));
    paint();
  }

  function openContents() {
    contents = openNativeDialog({
      titleId: 'dialog-library-contents',
      titleText: t('libraryContents'),
      body: text.chapters.map((c, i) => {
        const btn = button('btn btn-secondary btn-block library-chapter-btn', `${i + 1}. ${c.title}`, () => {
          contents?.close();
          go(chapterStart[i]);
        });
        if (i === pages[index].chapter) btn.setAttribute('aria-current', 'true');
        return btn;
      }),
      actions: [button('btn btn-primary', t('close'), () => contents?.close())],
    });
  }

  const touch = () => {
    lastTouch = Date.now();
  };
  const onKey = (e: KeyboardEvent) => {
    touch();
    if (document.querySelector('dialog[open]')) return;
    if (check) return;
    // The end of the book needs a tap on its own button
    if (e.key === 'ArrowRight' && !showMore() && index < pages.length - 1) advance();
    if (e.key === 'ArrowLeft') go(index - 1);
  };
  const onHide = () => {
    if (document.hidden) {
      stopSpeech();
      flush();
    }
  };
  window.addEventListener('pointerdown', touch, { passive: true });
  window.addEventListener('keydown', onKey);
  document.addEventListener('visibilitychange', onHide);
  body.addEventListener('scroll', paintMore, { passive: true });
  /** Also runs once the page is on the screen, and when the iPad is turned */
  const resized = new ResizeObserver(paintMore);
  resized.observe(body);
  const timer = window.setInterval(() => {
    paintListen();
    check?.paintListen();
    if (isVoiceSpeaking()) touch();
    if (document.hidden || Date.now() - lastTouch > IDLE_LIMIT_MS || document.querySelector('dialog[open]')) return;
    unsaved += 1;
    if (unsaved >= SAVE_EVERY_SECONDS) flush();
    paintMinutes();
  }, 1000);

  const article = el('article', { className: 'library-page crayon-frame', children: [text.chapters.length > 1 ? chapterTitle : null, body, more] });
  const controls = el('footer', { className: 'library-reader-controls', children: [prevBtn, listenBtn, nextBtn, backToCheck] });
  setSize(readSize());
  opts.update((lib) => savePage(lib, book.id, index));
  paint();
  // Opened in the middle of a chapter: no picture here to wait for
  if (!pictureOf(pages[index])) loadPicture(pages.findIndex((p, i) => i > index && pictureOf(p)));

  const element = el('main', {
    className: 'library-screen library-reader',
    children: [
      el('header', {
        className: 'library-topbar',
        children: [
          closeBtn,
          el(text.chapters.length > 1 ? 'p' : 'h1', { className: 'library-reader-book', text: book.title }),
          el('div', { className: 'library-sizes', attrs: { role: 'group', 'aria-label': t('libraryTextSize') }, children: sizeBtns }),
          text.chapters.length > 1 ? button('btn btn-secondary', `📑 ${t('libraryContents')}`, openContents) : null,
        ],
      }),
      article,
      controls,
      el('div', { className: 'library-reader-status', children: [place, minutes] }),
    ],
  });

  return {
    element,
    cleanup: () => {
      window.clearInterval(timer);
      resized.disconnect();
      window.removeEventListener('pointerdown', touch);
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('visibilitychange', onHide);
      contents?.close();
      stopSpeech();
      window.clearTimeout(wordTimer);
      flush();
    },
  };
}
