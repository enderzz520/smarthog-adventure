import './library.css';
import { playSfx } from '../audio';
import { t } from '../i18n';
import { localDateKey } from '../rewards';
import type { Equipped, HeroId, LibraryProgress, LibraryShelf, SaveState } from '../types';
import { openNativeDialog, type DialogHandle } from '../ui/dialogs';
import { createHeroAvatar, drawnEl as el, kidName } from '../ui/dom';
import { withTimeout } from '../ui/flow';
import { createLoadProblem } from '../ui/loadProblem';
import { BOOKS, BORROW_LINKS, type LibraryBook } from './books';
import { renderCertificate } from './certificate';
import { libraryBadges, moveBook, readingStars, readToEnd, secondsToday, shelfOf, stampDay, stampableDays, waitingBooks } from './progress';
import { renderReader } from './reader';

/** The family; another guest joins the list while that guest plays */
const READERS: HeroId[] = ['marble', 'smarthog', 'rook'];

const SHELVES = [
  { shelf: 'reading', emoji: '📖', key: 'libraryShelfReading' },
  { shelf: 'want', emoji: '🔖', key: 'libraryShelfWant' },
  { shelf: 'done', emoji: '✅', key: 'libraryShelfDone' },
] as const;

const STAR_HINTS = { 1: 'libraryStars1', 2: 'libraryStars2', 3: 'libraryStars3' } as const;

export function renderLibrary(opts: {
  getSave: () => SaveState;
  /** Set after a refresh: this book opens at once */
  openBookId?: string;
  /** Whose shelves show first */
  reader: HeroId;
  getLibrary: (heroId: HeroId) => LibraryProgress;
  update: (heroId: HeroId, change: (lib: LibraryProgress) => LibraryProgress) => void;
  heroEquipped: Record<HeroId, Equipped>;
  onRequestParentPin: (title: string, onOk: () => void) => void;
  /** Asks for the PIN, then lists the books that wait for a grown-up */
  onConfirmBooks: (onClose: () => void) => void;
  onBack: () => void;
}): { element: HTMLElement; cleanup: () => void } {
  const root = el('div', { className: 'library-root' });
  let dialog: DialogHandle | null = null;
  let leaveView = () => {};
  /** Changes with every view, so a book that loads late cannot replace a newer view */
  let view = 0;
  const rowPaints = new WeakMap<Element, () => void>();
  const rowSizes = new ResizeObserver((entries) => entries.forEach((e) => rowPaints.get(e.target)?.()));

  /** Only the shelves change with the reader. The player stays, so later answers go to the right child. */
  let reader = opts.reader;
  let library = opts.getLibrary(reader);
  const lib = () => library;
  const update = (change: (lib: LibraryProgress) => LibraryProgress) => {
    opts.update(reader, change);
    library = opts.getLibrary(reader);
  };
  const click = () => playSfx('click', opts.getSave().muted);
  const button = (className: string, text: string, onClick: () => void) =>
    el('button', {
      className,
      text,
      attrs: { type: 'button' },
      onClick: () => {
        click();
        onClick();
      },
    });

  function show(element: HTMLElement, cleanup = () => {}) {
    leaveView();
    leaveView = cleanup;
    root.querySelectorAll('.library-shelf-row').forEach((row) => rowSizes.unobserve(row));
    view++;
    root.replaceChildren(element);
    window.scrollTo(0, 0);
  }

  function showPicker() {
    show(
      el('main', {
        className: 'library-screen',
        children: [
          el('header', {
            className: 'library-topbar',
            children: [button('btn btn-secondary', `← ${t('backToMap')}`, opts.onBack)],
          }),
          el('h1', { className: 'library-heading crayon-frame', text: `📚 ${t('libraryWhoReads')}` }),
          el('div', {
            className: 'library-readers',
            children: [...new Set([...READERS, opts.getSave().heroId])].map((heroId) => {
              const btn = button(`library-reader-pick crayon-frame is-${heroId}`, '', () => {
                reader = heroId;
                showShelves();
              });
              btn.append(
                createHeroAvatar(heroId, 120, 'marble-art-img', opts.heroEquipped[heroId]),
                el('strong', { text: kidName(heroId) })
              );
              return btn;
            }),
          }),
        ],
      })
    );
  }

  function createCover(book: LibraryBook): HTMLElement {
    const [name, rest] = book.coverTitle ?? [book.title];
    const cover = el('span', {
      className: 'library-cover',
      // Screen readers get the whole title
      attrs: { role: 'img', 'aria-label': `${book.title}, ${book.author}` },
      children: [
        el('span', {
          className: 'library-cover-title',
          children: [el('strong', { text: name }), rest ? el('span', { text: rest }) : null],
        }),
        book.cover ? null : el('span', { className: 'library-cover-emoji', text: book.emoji, attrs: { 'aria-hidden': 'true' } }),
        el('span', { className: 'library-cover-author', text: book.author }),
      ],
    });
    // The colours stay underneath, so a picture that fails to load never leaves a hole
    const colors = `linear-gradient(160deg, ${book.colors[0]}, ${book.colors[1]})`;
    cover.style.background = book.cover ? `url("./assets/library/cover-${book.id}.webp") ${book.coverAt ?? 'center / cover'} no-repeat, ${colors}` : colors;
    cover.classList.toggle('has-art', Boolean(book.cover));
    return cover;
  }

  /** Outlined until the book is finished, then filled in */
  function createStars(book: LibraryBook): HTMLElement {
    const earned = Boolean(lib().books[book.id]?.finishedOn);
    return el('span', {
      className: `library-stars${earned ? ' is-earned' : ''}`,
      text: (earned ? '★' : '☆').repeat(book.stars),
      attrs: { role: 'img', 'aria-label': t(earned ? 'libraryStarsEarned' : 'libraryStarsToEarn', { count: book.stars }) },
    });
  }

  /** One row to swipe, or to turn with the big arrows. Only whole books show; `place` says which ones. */
  function createRow(books: LibraryBook[], place: HTMLElement): HTMLElement {
    const row = el('div', { className: 'library-shelf-row', children: books.map(createBook) });
    const turn = (way: 1 | -1) =>
      row.scrollBy({ left: way * row.clientWidth, behavior: opts.getSave().reducedMotion ? 'auto' : 'smooth' });
    const arrow = (way: 1 | -1) => {
      const btn = button('btn btn-primary library-arrow', way < 0 ? '◀' : '▶', () => turn(way));
      btn.setAttribute('aria-label', t(way < 0 ? 'libraryBooksBefore' : 'libraryMoreBooks'));
      if (way > 0) btn.append(el('span', { className: 'library-arrow-more', text: t('libraryMore') }));
      return btn;
    };
    const [back, next] = [arrow(-1), arrow(1)];
    const paint = () => {
      // Not laid out yet; runs again once it is
      if (!row.clientWidth) return;
      const end = row.scrollWidth - row.clientWidth;
      place.hidden = end < 4;
      if (!place.hidden) {
        const [first, second] = row.children as unknown as HTMLElement[];
        const step = second.offsetLeft - first.offsetLeft;
        const from = Math.round(row.scrollLeft / step) + 1;
        const to = Math.min(books.length, from + Math.round(row.clientWidth / step) - 1);
        place.textContent = t('libraryPlace', { from, to, total: books.length });
      }
      back.classList.toggle('is-off', end < 4);
      next.classList.toggle('is-off', end < 4);
      back.disabled = row.scrollLeft < 4;
      next.disabled = row.scrollLeft > end - 4;
    };
    row.addEventListener('scroll', paint, { passive: true });
    // Also runs once when the shelf is put on the page
    rowSizes.observe(row);
    rowPaints.set(row, paint);
    return el('div', { className: 'library-shelf-books', children: [back, row, next] });
  }

  function createBook(book: LibraryBook): HTMLElement {
    const open = button('library-book-open', '', () => openBook(book));
    open.append(createCover(book), createStars(book));
    return el('div', {
      className: 'library-book',
      children: [
        open,
        button(`btn ${book.load && !isWaiting(book) ? 'btn-primary' : 'btn-secondary'} library-book-action`, actionText(book), () => {
          // A note for grown-ups is read first
          if (!book.load || book.grownUpNote || isWaiting(book)) openBook(book);
          else void openReader(book);
        }),
      ],
    });
  }

  const isWaiting = (book: LibraryBook) => waitingBooks(lib()).includes(book);

  /** The same words under the cover on the shelf and on the book's card */
  const actionText = (book: LibraryBook) =>
    isWaiting(book) ? `⏳ ${t('libraryWaiting')}` : book.load ? `📖 ${t('libraryRead')}` : `🏛️ ${t('libraryBorrow')}`;

  function showCertificate(book: LibraryBook) {
    const { finishedOn } = lib().books[book.id];
    if (!finishedOn) return;
    show(
      renderCertificate({
        name: kidName(reader),
        avatar: createHeroAvatar(reader, 150, 'marble-art-img', opts.heroEquipped[reader]),
        book,
        finishedOn,
        onPrint: () => {
          click();
          window.print();
        },
        onBack: () => {
          click();
          showShelves();
        },
      })
    );
  }

  function createStampCard(): HTMLElement {
    const { readDays } = lib();
    const today = localDateKey();
    const min = Math.floor(secondsToday(lib(), today) / 60);
    const dayName = (day: string) => {
      const [y, m, d] = day.split('-').map(Number);
      return new Date(y, m - 1, d).toLocaleDateString('en-AU', { weekday: 'long' });
    };
    return el('section', {
      className: 'library-card crayon-frame library-stamps',
      children: [
        el('div', {
          children: [
            el('h2', { text: [`🗓️ ${t('libraryReadDays', { count: readDays.length })}`, min > 0 ? t('libraryMinutesToday', { min }) : ''].filter(Boolean).join(' · ') }),
            el('p', { text: t('libraryStampHint') }),
          ],
        }),
        el('div', {
          className: 'library-stamp-days',
          children: stampableDays(today).map((day, i) => {
            const label = i === 0 ? t('libraryToday') : dayName(day);
            const done = readDays.includes(day);
            const btn = button(
              `btn ${done ? 'btn-ghost' : i === 0 ? 'btn-primary' : 'btn-secondary'}`,
              `${done ? '✅ ' : ''}${label}`,
              () => {
                update((l) => stampDay(l, day));
                showShelves(t('libraryStampDone', { day: label }));
              }
            );
            btn.disabled = done;
            if (!done) btn.setAttribute('aria-label', `${label}: ${t('libraryStampBtn')}`);
            return btn;
          }),
        }),
      ],
    });
  }

  function createBadgeCard(): HTMLElement {
    return el('section', {
      className: 'library-card crayon-frame',
      children: [
        el('h2', { text: `🏅 ${t('libraryBadges')}` }),
        el('ul', {
          className: 'library-badges',
          children: libraryBadges(lib()).map((b) =>
            el('li', {
              className: b.earned ? 'is-earned' : '',
              children: [
                el('span', { className: 'library-badge-emoji', text: b.emoji, attrs: { 'aria-hidden': 'true' } }),
                el('strong', { text: t(b.key) }),
                el('span', {
                  text: b.earned
                    ? `✓ ${t('libraryBadgeEarned')}`
                    : [
                        b.days ? t('libraryNeedDays', { count: b.days }) : '',
                        b.books ? t('libraryNeedBooks', { count: b.books }) : '',
                      ]
                        .filter(Boolean)
                        .join(' + '),
                }),
              ],
            })
          ),
        }),
      ],
    });
  }

  function showShelves(message = '') {
    // A grown-up may just have answered for a borrowed book
    library = opts.getLibrary(reader);
    const at = (book: LibraryBook) => lib().books[book.id]?.at ?? 0;
    const stars = readingStars(lib());
    // Books come first; a reading shelf with no book on it is left out
    const [firstShelf, ...otherShelves] = SHELVES.map(({ shelf, emoji, key }) => {
      const books = BOOKS.filter((b) => shelfOf(lib(), b.id) === shelf);
      if (shelf === 'reading') books.sort((a, b) => at(b) - at(a));
      if (shelf === 'reading' && !books.length) return null;
      const place = el('span', { className: 'library-shelf-place' });
      return el('section', {
        className: 'library-shelf crayon-frame',
        children: [
          el('div', {
            className: 'library-shelf-head',
            children: [el('h2', { text: `${emoji} ${t(key)} (${books.length})` }), place],
          }),
          shelf === 'done' && stars > 0
            ? el('p', { className: 'library-star-total', text: `⭐ ${t('libraryStarTotal', { count: stars })}` })
            : null,
          books.length
            ? createRow(books, place)
            : el('p', { className: 'library-shelf-empty', text: t('libraryShelfEmpty') }),
        ],
      });
    }).filter((x) => x !== null);
    show(
      el('main', {
        className: 'library-screen',
        children: [
          el('header', {
            className: 'library-topbar',
            children: [
              button('btn btn-secondary', `← ${t('backToMap')}`, opts.onBack),
              el('div', {
                className: 'library-tag crayon-frame',
                children: [
                  createHeroAvatar(reader, 56, 'marble-art-img', opts.heroEquipped[reader]),
                  el('h1', { text: t('libraryLibrarian', { name: kidName(reader) }) }),
                ],
              }),
              button('btn btn-secondary', `🔄 ${t('librarySwitchReader')}`, showPicker),
            ],
          }),
          el('p', {
            className: `library-message${message ? '' : ' is-hidden'}`,
            text: message,
            attrs: { role: 'status' },
          }),
          firstShelf,
          createStampCard(),
          ...otherShelves,
          createBadgeCard(),
        ],
      })
    );
  }

  function openBook(book: LibraryBook) {
    const record = lib().books[book.id];
    const shelf = shelfOf(lib(), book.id);
    dialog = openNativeDialog({
      titleId: 'dialog-library-book',
      titleText: book.title,
      className: 'dialog-library dialog-book',
      body: [
        el('div', {
          className: 'library-book-card',
          children: [
            createCover(book),
            el('div', {
              className: 'library-book-about',
              children: [
                el('p', { className: 'library-blurb', text: book.blurb }),
                book.grownUpNote ? el('p', { className: 'library-note', text: `👋 ${book.grownUpNote}` }) : null,
                book.load ? button('btn btn-primary btn-block', `📖 ${t('libraryRead')}`, () => void openReader(book)) : null,
                book.load && !isWaiting(book)
                  ? null
                  : el('div', {
                      className: 'library-note library-borrow',
                      children: [
                        el('strong', { text: actionText(book) }),
                        el('p', { text: t(isWaiting(book) ? 'libraryWaitingNote' : 'libraryBorrowHint') }),
                        isWaiting(book)
                          ? button('btn btn-secondary btn-block', `🔑 ${t('confirmOpen')}`, () => opts.onConfirmBooks(() => showShelves()))
                          : null,
                      ],
                    }),
                book.load
                  ? null
                  : el('div', {
                      className: 'library-borrow-links',
                      children: [
                        el('span', { text: t('libraryBorrowLinks') }),
                        ...BORROW_LINKS.map((link) =>
                          button('btn btn-secondary btn-utility', `🔑 ${link.name}`, () =>
                            opts.onRequestParentPin(t('libraryBorrowPin', { name: link.name }), () => {
                              window.open(link.url, '_blank', 'noopener');
                            })
                          )
                        ),
                      ],
                    }),
                record?.finishedOn
                  ? button('btn btn-accent btn-block', `🏅 ${t('certificateOpen')}`, () => {
                      dialog?.close();
                      showCertificate(book);
                    })
                  : null,
                el('p', { className: 'library-stars-line', children: [createStars(book), ` ${t(STAR_HINTS[book.stars])}`] }),
                el('p', {
                  className: 'library-credit',
                  text: book.illustrator
                    ? t('libraryByBoth', { author: book.author, illustrator: book.illustrator })
                    : t('libraryBy', { author: book.author }),
                }),
              ],
            }),
          ],
        }),
        el('p', { className: 'dialog-copy', text: t('libraryMoveTo') }),
        el('div', {
          className: 'library-move',
          children: SHELVES.map((s) => {
            const btn = button(
              `btn ${s.shelf === shelf ? 'btn-ghost' : 'btn-secondary'}`,
              `${s.emoji} ${t(s.key)}`,
              () => moveTo(book, s.shelf)
            );
            btn.disabled = s.shelf === shelf;
            return btn;
          }),
        }),
      ],
      actions: [button('btn btn-secondary', t('close'), () => dialog?.close())],
    });
  }

  /** Our own book, marked as finished before its last page */
  function askReadElsewhere(book: LibraryBook) {
    dialog = openNativeDialog({
      titleId: 'dialog-library-elsewhere',
      titleText: t('libraryElsewhere'),
      className: 'dialog-library',
      body: [el('p', { className: 'dialog-copy', text: t('libraryElsewhereNote', { title: book.title }) })],
      actions: [
        button('btn btn-secondary', `✅ ${t('libraryElsewhereYes')}`, () => putOn(book, 'done')),
        button('btn btn-primary', `📖 ${t('libraryElsewhereNo')}`, () => void openReader(book)),
      ],
    });
  }

  function moveTo(book: LibraryBook, shelf: LibraryShelf) {
    dialog?.close();
    if (shelf === 'done' && book.load && !lib().books[book.id]?.finishedOn && !readToEnd(lib(), book)) askReadElsewhere(book);
    else putOn(book, shelf);
  }

  function putOn(book: LibraryBook, shelf: LibraryShelf) {
    dialog?.close();
    update((l) => moveBook(l, book.id, shelf));
    if (isWaiting(book)) {
      showShelves(`🎉 ${t('libraryWaitingDone', { title: book.title })}`);
      return;
    }
    if (shelf === 'done') {
      showCertificate(book);
      return;
    }
    const key = SHELVES.find((s) => s.shelf === shelf)!.key;
    showShelves(t('libraryMoved', { title: book.title, shelf: t(key) }));
  }

  async function openReader(book: LibraryBook) {
    if (!book.load) return;
    dialog?.close();
    show(el('main', { className: 'library-screen', children: [el('p', { text: t('libraryOpening') })] }));
    const token = view;
    try {
      const { default: text } = await withTimeout(book.load());
      if (token !== view) return;
      const page = renderReader({
        book,
        text,
        getLibrary: lib,
        update,
        muted: opts.getSave().muted,
        onClose: () => {
          click();
          showShelves();
        },
        onFinish: () => moveTo(book, 'done'),
      });
      show(page.element, page.cleanup);
    } catch (err) {
      console.error(err);
      if (token !== view) return;
      show(
        createLoadProblem({
          getSave: opts.getSave,
          place: ['library', book.id, reader],
          onRetry: () => void openReader(book),
          onBack: () => showShelves(),
          backLabel: t('navLibrary'),
        })
      );
    }
  }

  const wanted = BOOKS.find((b) => b.id === opts.openBookId);
  if (wanted) void openReader(wanted);
  else showShelves();
  return {
    element: root,
    cleanup: () => {
      view++;
      dialog?.close();
      leaveView();
      rowSizes.disconnect();
    },
  };
}
