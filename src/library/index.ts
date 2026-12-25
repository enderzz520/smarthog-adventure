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
import { libraryBadges, moveBook, readingStars, secondsToday, shelfOf, stampDay, stampableDays, waitingBooks } from './progress';
import { renderReader } from './reader';

const READERS = [
  { heroId: 'marble', name: 'Mia' },
  { heroId: 'smarthog', name: 'Zoe' },
] as const;

const SHELVES = [
  { shelf: 'reading', emoji: '📖', key: 'libraryShelfReading' },
  { shelf: 'want', emoji: '🔖', key: 'libraryShelfWant' },
  { shelf: 'done', emoji: '✅', key: 'libraryShelfDone' },
] as const;

const STAR_HINTS = { 1: 'libraryStars1', 2: 'libraryStars2', 3: 'libraryStars3' } as const;

export function renderLibrary(opts: {
  getSave: () => SaveState;
  update: (change: (lib: LibraryProgress) => LibraryProgress) => void;
  heroEquipped: Record<HeroId, Equipped>;
  onPickReader: (heroId: HeroId) => void;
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

  const lib = () => opts.getSave().library;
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
          el('h1', { className: 'library-heading', text: `📚 ${t('libraryWhoReads')}` }),
          el('div', {
            className: 'library-readers',
            children: READERS.map((r) => {
              const btn = button(`library-reader-pick crayon-frame is-${r.heroId}`, '', () => {
                opts.onPickReader(r.heroId);
                showShelves();
              });
              btn.append(
                createHeroAvatar(r.heroId, 120, 'marble-art-img', opts.heroEquipped[r.heroId]),
                el('strong', { text: r.name })
              );
              return btn;
            }),
          }),
        ],
      })
    );
  }

  function createCover(book: LibraryBook): HTMLElement {
    const cover = el('span', {
      className: 'library-cover',
      children: [
        el('span', { className: 'library-cover-title', text: book.title }),
        book.cover ? null : el('span', { className: 'library-cover-emoji', text: book.emoji, attrs: { 'aria-hidden': 'true' } }),
        el('span', { className: 'library-cover-author', text: book.author }),
      ],
    });
    // The colours stay underneath, so a picture that fails to load never leaves a hole
    const colors = `linear-gradient(160deg, ${book.colors[0]}, ${book.colors[1]})`;
    cover.style.background = book.cover ? `url("./assets/library/cover-${book.id}.webp") center / cover, ${colors}` : colors;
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

  /** One row to swipe, or to turn with the big arrows. Only whole books show. */
  function createRow(books: LibraryBook[]): HTMLElement {
    const row = el('div', { className: 'library-shelf-row', children: books.map(createBook) });
    const turn = (way: 1 | -1) =>
      row.scrollBy({ left: way * row.clientWidth, behavior: opts.getSave().reducedMotion ? 'auto' : 'smooth' });
    const arrow = (way: 1 | -1) => {
      const btn = button('btn btn-primary library-arrow', way < 0 ? '◀' : '▶', () => turn(way));
      btn.setAttribute('aria-label', t(way < 0 ? 'libraryBooksBefore' : 'libraryMoreBooks'));
      return btn;
    };
    const [back, next] = [arrow(-1), arrow(1)];
    const paint = () => {
      const end = row.scrollWidth - row.clientWidth;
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
        book.load
          ? button('btn btn-primary library-book-read', `📖 ${t('libraryRead')}`, () => {
              // A note for grown-ups is read first
              if (book.grownUpNote) openBook(book);
              else void openReader(book);
            })
          : el('p', { className: 'library-book-kind', text: isWaiting(book) ? `⏳ ${t('libraryWaiting')}` : `🏛️ ${t('libraryBorrow')}` }),
      ],
    });
  }

  const isWaiting = (book: LibraryBook) => waitingBooks(lib()).includes(book);

  function showCertificate(book: LibraryBook) {
    const { finishedOn } = lib().books[book.id];
    if (!finishedOn) return;
    const { heroId, equipped } = opts.getSave();
    show(
      renderCertificate({
        name: kidName(heroId),
        avatar: createHeroAvatar(heroId, 150, 'marble-art-img', equipped),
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
            el('h2', { text: `🗓️ ${t('libraryReadDays', { count: readDays.length })}` }),
            el('p', { text: t('libraryStampHint') }),
            min > 0 ? el('p', { text: `📖 ${t('libraryMinutesToday', { min })}` }) : null,
          ],
        }),
        el('div', {
          className: 'library-stamp-days',
          children: stampableDays(today).map((day, i) => {
            const label = i === 0 ? t('libraryToday') : dayName(day);
            const done = readDays.includes(day);
            const btn = button(
              `btn ${done ? 'btn-ghost' : i === 0 ? 'btn-primary' : 'btn-secondary'}`,
              done ? `✅ ${label}` : `${label}: ${t('libraryStampBtn')}`,
              () => {
                opts.update((l) => stampDay(l, day));
                showShelves(t('libraryStampDone', { day: label }));
              }
            );
            btn.disabled = done;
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
    const save = opts.getSave();
    const name = READERS.find((r) => r.heroId === save.heroId)?.name ?? '';
    const at = (book: LibraryBook) => lib().books[book.id]?.at ?? 0;
    const stars = readingStars(lib());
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
                  createHeroAvatar(save.heroId, 56, 'marble-art-img', save.equipped),
                  el('h1', { text: t('libraryLibrarian', { name }) }),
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
          createStampCard(),
          ...SHELVES.map(({ shelf, emoji, key }) => {
            const books = BOOKS.filter((b) => shelfOf(lib(), b.id) === shelf);
            if (shelf === 'reading') books.sort((a, b) => at(b) - at(a));
            return el('section', {
              className: 'library-shelf crayon-frame',
              children: [
                el('h2', { text: `${emoji} ${t(key)} (${books.length})` }),
                shelf === 'done' && stars > 0
                  ? el('p', { className: 'library-star-total', text: `⭐ ${t('libraryStarTotal', { count: stars })}` })
                  : null,
                books.length
                  ? createRow(books)
                  : el('p', { className: 'library-shelf-empty', text: t('libraryShelfEmpty') }),
              ],
            });
          }),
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
      titleText: `${book.emoji} ${book.title}`,
      className: 'dialog-library',
      body: [
        el('p', {
          className: 'dialog-copy',
          text: book.illustrator
            ? t('libraryByBoth', { author: book.author, illustrator: book.illustrator })
            : t('libraryBy', { author: book.author }),
        }),
        el('p', { className: 'dialog-copy', text: book.blurb }),
        el('p', { className: 'library-stars-line', children: [createStars(book), ` ${t(STAR_HINTS[book.stars])}`] }),
        record?.finishedOn
          ? button('btn btn-accent btn-block', `🏅 ${t('certificateOpen')}`, () => {
              dialog?.close();
              showCertificate(book);
            })
          : null,
        isWaiting(book)
          ? el('div', {
              className: 'library-note library-waiting',
              children: [
                el('p', { text: `⏳ ${t('libraryWaitingNote')}` }),
                button('btn btn-secondary btn-block', `🔑 ${t('confirmOpen')}`, () => opts.onConfirmBooks(() => showShelves())),
              ],
            })
          : null,
        book.grownUpNote ? el('p', { className: 'library-note', text: `👋 ${book.grownUpNote}` }) : null,
        book.load
          ? button(
              'btn btn-primary btn-block',
              `📖 ${t('libraryRead')}`,
              () => void openReader(book)
            )
          : el('div', {
              className: 'library-borrow',
              children: [
                el('p', { className: 'dialog-copy', text: t('libraryBorrowHint') }),
                ...BORROW_LINKS.map((link) =>
                  button('btn btn-secondary', `🔑 ${link.name}`, () =>
                    opts.onRequestParentPin(t('libraryBorrowPin', { name: link.name }), () => {
                      window.open(link.url, '_blank', 'noopener');
                    })
                  )
                ),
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
      ].filter((n) => n !== null),
      actions: [button('btn btn-secondary', t('close'), () => dialog?.close())],
    });
  }

  function moveTo(book: LibraryBook, shelf: LibraryShelf) {
    dialog?.close();
    opts.update((l) => moveBook(l, book.id, shelf));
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
      const reader = renderReader({
        book,
        text,
        getLibrary: lib,
        update: opts.update,
        muted: opts.getSave().muted,
        onClose: () => {
          click();
          showShelves();
        },
        onFinish: () => moveTo(book, 'done'),
      });
      show(reader.element, reader.cleanup);
    } catch (err) {
      console.error(err);
      if (token !== view) return;
      show(
        createLoadProblem({
          getSave: opts.getSave,
          onRetry: () => void openReader(book),
          onBack: () => showShelves(),
          backLabel: t('navLibrary'),
        })
      );
    }
  }

  showPicker();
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
