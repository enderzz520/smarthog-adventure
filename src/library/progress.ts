import { localDateKey, shiftDateKey } from '../rewards';
import type { LibraryBookRecord, LibraryProgress, LibraryShelf } from '../types';
import { BOOKS, type LibraryBook } from './books';

export const STAMP_SECONDS = 15 * 60;

const nowSec = () => Math.floor(Date.now() / 1000);

/** Today plus the two days before it, newest first: the only days that can still be stamped. */
export function stampableDays(today = localDateKey()): string[] {
  return [today, shiftDateKey(today, -1), shiftDateKey(today, -2)];
}

export function stampDay(lib: LibraryProgress, day: string, today = localDateKey()): LibraryProgress {
  if (!stampableDays(today).includes(day) || lib.readDays.includes(day)) return lib;
  return { ...lib, readDays: [...lib.readDays, day].sort() };
}

export function secondsToday(lib: LibraryProgress, today = localDateKey()): number {
  return lib.timer.date === today ? lib.timer.seconds : 0;
}

/** Counts in-app reading; 15 minutes in one day stamps that day by itself. */
export function addReadingSeconds(lib: LibraryProgress, seconds: number, today = localDateKey()): LibraryProgress {
  const total = secondsToday(lib, today) + seconds;
  const next = { ...lib, timer: { date: today, seconds: total } };
  return total >= STAMP_SECONDS ? stampDay(next, today, today) : next;
}

export function shelfOf(lib: LibraryProgress, bookId: string): LibraryShelf {
  return lib.books[bookId]?.shelf ?? 'want';
}

function withBook(lib: LibraryProgress, bookId: string, change: Partial<LibraryBookRecord>): LibraryProgress {
  const prev = lib.books[bookId] ?? { shelf: 'want' as const, at: 0 };
  return { ...lib, books: { ...lib.books, [bookId]: { ...prev, ...change, at: nowSec() } } };
}

/** Only books that are in the game: she has turned to the last page here */
export function readToEnd(lib: LibraryProgress, book: LibraryBook): boolean {
  return book.pages !== undefined && lib.books[book.id]?.page === book.pages - 1;
}

/** Books on the Finished shelf, read somewhere else, that no grown-up has confirmed yet; they earn nothing so far. */
export function waitingBooks(lib: LibraryProgress): LibraryBook[] {
  return BOOKS.filter((b) => shelfOf(lib, b.id) === 'done' && !lib.books[b.id].finishedOn);
}

/** The day a waiting book was marked as finished: nothing else touches its record while it waits. */
export function waitingSince(lib: LibraryProgress, bookId: string): string {
  return localDateKey(new Date(lib.books[bookId].at * 1000));
}

/** A grown-up's answer. A book that is not waiting (any more) is left as it is. */
export function answerWaitingBook(lib: LibraryProgress, bookId: string, finished: boolean): LibraryProgress {
  if (!waitingBooks(lib).some((b) => b.id === bookId)) return lib;
  return withBook(lib, bookId, finished ? { finishedOn: waitingSince(lib, bookId) } : { shelf: 'reading' });
}

/**
 * The first finish date is kept for good, so rereading never takes a finished book away.
 * Only a book read to its last page here gets its date now; any other one gets it from answerWaitingBook().
 */
export function moveBook(
  lib: LibraryProgress,
  bookId: string,
  shelf: LibraryShelf,
  today = localDateKey()
): LibraryProgress {
  if (shelf !== 'done') return withBook(lib, bookId, { shelf });
  const readHere = BOOKS.some((b) => b.id === bookId && readToEnd(lib, b));
  const finishedOn = lib.books[bookId]?.finishedOn ?? (readHere ? today : undefined);
  return withBook(lib, bookId, { shelf, ...(finishedOn ? { page: 0, finishedOn } : {}) });
}

export function savePage(lib: LibraryProgress, bookId: string, page: number): LibraryProgress {
  const shelf = shelfOf(lib, bookId) === 'done' ? 'done' : 'reading';
  const next = withBook(lib, bookId, { shelf, page });
  // Looking into a waiting book does not change the day it was marked as finished
  if (waitingBooks(lib).some((b) => b.id === bookId)) next.books[bookId].at = lib.books[bookId].at;
  return next;
}

/** Worked out from the finished books, never stored; reading a book again adds nothing. */
export function readingStars(lib: LibraryProgress): number {
  return BOOKS.reduce((sum, b) => sum + (lib.books[b.id]?.finishedOn ? b.stars : 0), 0);
}

export interface LibraryBadge {
  key: 'libraryBadgeFirst' | 'libraryBadgeBook' | 'libraryBadgeWeek' | 'libraryBadgeShelf' | 'libraryBadgeHead';
  emoji: string;
  days: number;
  books: number;
  earned: boolean;
}

/** Always worked out from the record, never stored, so merged saves agree. */
export function libraryBadges(lib: LibraryProgress): LibraryBadge[] {
  const days = lib.readDays.length;
  const books = Object.values(lib.books).filter((b) => b.finishedOn).length;
  const badge = (key: LibraryBadge['key'], emoji: string, needDays: number, needBooks: number): LibraryBadge => ({
    key,
    emoji,
    days: needDays,
    books: needBooks,
    earned: days >= needDays && books >= needBooks,
  });
  return [
    badge('libraryBadgeFirst', '🌱', 1, 0),
    badge('libraryBadgeBook', '📖', 0, 1),
    badge('libraryBadgeWeek', '🗓️', 7, 0),
    badge('libraryBadgeShelf', '📚', 0, 5),
    badge('libraryBadgeHead', '🏅', 30, 10),
  ];
}
