/** Book list. Sources, rights check and open questions: LIBRARY-BOOKS.md (keep the two in step). */
export interface BookText {
  /** `art`: picture for the first page, or a list with one for each page; paths under public/ */
  chapters: Array<{ title: string; pages: string[][]; art?: string | string[] }>;
}

export interface LibraryBook {
  id: string;
  title: string;
  /** Only on the cover, for a long title: the big name, then the small one under it */
  coverTitle?: [name: string, rest: string];
  author: string;
  /** Only for cards; the public-domain books here are text only */
  illustrator?: string;
  blurb: string;
  emoji: string;
  /** Set once public/assets/library/cover-<id>.webp is there: 3:4, no words on it, our own drawing */
  cover?: true;
  /** CSS position / size, for a picture whose face would sit under the name. Default: center / cover */
  coverAt?: string;
  /** Cover colours until then, drawn in CSS: no publisher art */
  colors: [string, string];
  /** Reading stars for finishing it: 1 = one sitting, 2 = short chapter book, 3 = long chapter book */
  stars: 1 | 2 | 3;
  /** Shown above the Read it now button */
  grownUpNote?: string;
  /** Public-domain books and our own only: full text, loaded when opened. Books without it are cards. */
  load?: () => Promise<{ default: BookText }>;
  /** All pages of `load`, so the shelf knows the last one without opening the book */
  pages?: number;
}

/** Statewide library sites; both sign in with a Burnside card. */
export const BORROW_LINKS = [
  { name: 'Libby', url: 'https://libbyapp.com/library/sapln' },
  // burnside.borrowbox.com only lends newspapers and magazines now
  { name: 'BorrowBox', url: 'https://librariessa.borrowbox.com/' },
] as const;

export const BOOKS: LibraryBook[] = [
  {
    id: 'bo-foggy-post',
    title: 'Bo and the Foggy Post',
    author: 'SmartHog Stories',
    blurb: 'Bo the pelican has one last letter to deliver. But thick fog is rolling in from the sea!',
    emoji: '✉️',
    cover: true,
    coverAt: 'center 500% / auto 101%', // 5% higher: on a narrow cover the maker's name takes two lines and hid Bo's feet
    colors: ['#cffafe', '#67e8f9'],
    stars: 1,
    load: () => import('./texts/bo-foggy-post.json'),
    pages: 6,
  },
  {
    id: 'peter-rabbit',
    title: 'The Tale of Peter Rabbit',
    author: 'Beatrix Potter',
    blurb: 'Peter squeezes under the gate into Mr. McGregor’s garden. Can he find the way out again?',
    emoji: '🐰',
    cover: true,
    colors: ['#bfdbfe', '#60a5fa'],
    stars: 1,
    load: () => import('./texts/peter-rabbit.json'),
    pages: 22,
  },
  {
    id: 'wizard-of-oz',
    title: 'The Wonderful Wizard of Oz',
    author: 'L. Frank Baum',
    blurb: 'A cyclone carries Dorothy and Toto to a strange land. New friends help her look for the way home.',
    emoji: '🌪️',
    cover: true,
    colors: ['#bbf7d0', '#34d399'],
    stars: 3,
    load: () => import('./texts/oz.json'),
    pages: 571,
  },
  {
    id: 'alice',
    title: 'Alice’s Adventures in Wonderland',
    coverTitle: ['Alice’s Adventures', 'in Wonderland'],
    author: 'Lewis Carroll',
    blurb: 'Alice follows a rabbit with a pocket watch and lands in a place where nothing makes sense.',
    emoji: '🫖',
    cover: true,
    coverAt: 'center -375% / auto 104%', // 15% lower: her face clears the name, whose strip hides the gap on top
    colors: ['#fbcfe8', '#f472b6'],
    stars: 3,
    load: () => import('./texts/alice.json'),
    pages: 373,
  },
  {
    id: 'peter-pan',
    title: 'Peter Pan (Peter and Wendy)',
    coverTitle: ['Peter Pan', 'Peter and Wendy'],
    author: 'J. M. Barrie',
    blurb: 'Wendy, John and Michael fly to the Neverland with a boy who will not grow up.',
    emoji: '🧚',
    cover: true,
    colors: ['#c7d2fe', '#818cf8'],
    stars: 3,
    grownUpNote:
      'Best shared with a grown-up. This book is over 100 years old and uses some hurtful old words for First Nations people. Talk about them together.',
    load: () => import('./texts/peter-pan.json'),
    pages: 663,
  },
  {
    id: 'matilda',
    title: 'Matilda',
    author: 'Roald Dahl',
    illustrator: 'Quentin Blake',
    blurb: 'A girl who loves books finds a clever way to stand up to a very scary headmistress.',
    emoji: '🎀',
    cover: true,
    colors: ['#fecaca', '#f87171'],
    stars: 3,
  },
  {
    id: 'charlottes-web',
    title: 'Charlotte’s Web',
    author: 'E. B. White',
    illustrator: 'Garth Williams',
    blurb: 'Wilbur the pig is in danger, and his best friend is a spider who can write.',
    emoji: '🕸️',
    cover: true,
    colors: ['#fde68a', '#f59e0b'],
    stars: 3,
  },
  {
    id: 'magic-faraway-tree',
    title: 'The Magic Faraway Tree',
    author: 'Enid Blyton',
    illustrator: 'Dorothy M. Wheeler',
    blurb: 'Climb a giant tree full of odd neighbours. A new land waits at the top.',
    emoji: '🌳',
    cover: true,
    colors: ['#d9f99d', '#84cc16'],
    stars: 3,
  },
  {
    id: '13-storey-treehouse',
    title: 'The 13-Storey Treehouse',
    author: 'Andy Griffiths',
    illustrator: 'Terry Denton',
    blurb: 'Andy and Terry live in the silliest treehouse ever, and their book is due very soon!',
    emoji: '🏠',
    cover: true,
    colors: ['#fed7aa', '#fb923c'],
    stars: 2,
  },
  {
    id: 'billie-b-brown-bad-butterfly',
    title: 'Billie B Brown: The Bad Butterfly',
    coverTitle: ['Billie B Brown', 'The Bad Butterfly'],
    author: 'Sally Rippin',
    illustrator: 'Aki Fukuoka',
    blurb: 'Billie starts ballet, but being a butterfly is harder than it looks.',
    emoji: '🦋',
    cover: true,
    colors: ['#e9d5ff', '#c084fc'],
    stars: 1,
  },
  {
    id: 'isadora-moon-school',
    title: 'Isadora Moon Goes to School',
    coverTitle: ['Isadora Moon', 'Goes to School'],
    author: 'Harriet Muncaster',
    illustrator: 'Harriet Muncaster',
    blurb: 'Isadora is half fairy and half vampire. Which school will suit her?',
    emoji: '🌙',
    cover: true,
    colors: ['#f5d0fe', '#a78bfa'],
    stars: 2,
  },
  {
    id: 'dinosaurs-before-dark',
    title: 'Magic Tree House: Dinosaurs Before Dark',
    coverTitle: ['Magic Tree House', 'Dinosaurs Before Dark'],
    author: 'Mary Pope Osborne',
    illustrator: 'Sal Murdocca',
    blurb: 'Jack and Annie find a treehouse full of books and land in the time of the dinosaurs.',
    emoji: '🦕',
    cover: true,
    colors: ['#a7f3d0', '#14b8a6'],
    stars: 2,
  },
  {
    id: 'winnie-the-pooh',
    title: 'Winnie-the-Pooh',
    author: 'A. A. Milne',
    illustrator: 'E. H. Shepard',
    blurb: 'Gentle, funny stories about a bear who loves honey and the friends who live nearby.',
    emoji: '🍯',
    cover: true,
    colors: ['#fef08a', '#eab308'],
    stars: 3,
  },
];
