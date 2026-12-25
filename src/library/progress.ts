import { localDateKey, shiftDateKey } from '../rewards';
import type { LibraryBookRecord, LibraryProgress, LibraryShelf } from '../types';
import { BOOKS } from './books';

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

/** The first finish date is kept for good, so rereading never takes a finished book away. */
export function moveBook(
  lib: LibraryProgress,
  bookId: string,
  shelf: LibraryShelf,
  today = localDateKey()
): LibraryProgress {
  if (shelf !== 'done') return withBook(lib, bookId, { shelf });
  return withBook(lib, bookId, { shelf, page: 0, finishedOn: lib.books[bookId]?.finishedOn ?? today });
}

export function savePage(lib: LibraryProgress, bookId: string, page: number): LibraryProgress {
  const shelf = shelfOf(lib, bookId) === 'done' ? 'done' : 'reading';
  return withBook(lib, bookId, { shelf, page });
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
