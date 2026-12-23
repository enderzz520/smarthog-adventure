import { playNote, playSfx, stopSpeech } from '../audio';
import { el } from '../ui/dom';
import type { CoopGameOptions, CoopView, Sister } from './types';

type PicnicMode = 'yummy' | 'math' | 'facts';

interface FactPair { prompt: string; answer: string; note: string }
const FALLBACK_FACTS: FactPair[] = [
  { prompt: "Australia's capital?", answer: '🏛️ Canberra', note: 'Canberra is between Sydney and Melbourne!' },
  { prompt: 'Baby kangaroo?', answer: '🦘 Joey', note: 'A baby kangaroo grows up in mum’s pouch.' },
  { prompt: 'Largest ocean?', answer: '🌊 Pacific', note: 'The Pacific covers nearly one-third of Earth.' },
  { prompt: 'Red planet?', answer: '🔴 Mars', note: 'Iron dust makes Mars look rusty red.' },
  { prompt: 'Sides on a hexagon?', answer: '⬡ Six', note: 'Honeycomb cells are shaped like hexagons!' },
  { prompt: 'Freezing point of water?', answer: '🧊 0°C', note: 'Water freezes at 0°C and boils at 100°C.' },
  { prompt: 'How many legs on an insect?', answer: '🐞 Six', note: 'Insects have 6 legs; spiders have 8.' },
  { prompt: 'Opposite of north?', answer: '🧭 South', note: 'Australia is in the Southern Hemisphere.' },
  { prompt: 'Gas plants breathe in?', answer: '🌿 CO₂', note: 'Plants use sunlight, water and CO₂.' },
  { prompt: 'Days in a week?', answer: '📅 Seven', note: 'There are 52 weeks in a year.' },
  { prompt: 'Laughing Aussie bird?', answer: '🐦 Kookaburra', note: 'Its morning call sounds like a laugh!' },
  { prompt: 'Nearest star to Earth?', answer: '☀️ The Sun', note: 'The Sun is our closest star!' },
];

function buildFactPairs(pool: CoopGameOptions['questionsPool']): FactPair[] {
  const seen = new Set<string>();
  const out: FactPair[] = [];
  for (const q of pick(pool, pool.length)) {
    const p = q.prompt.trim();
    const ansText = (q.correct === 'left' ? q.left : q.right).trim();
    const emoji = q.correct === 'left' ? q.emojiLeft : q.emojiRight;
    if (!p || p.length > 46 || !ansText || seen.has(ansText.toLowerCase())) continue;
    seen.add(ansText.toLowerCase());
    out.push({ prompt: p, answer: `${emoji ? `${emoji} ` : ''}${ansText}`, note: q.fact || q.why });
    if (out.length >= 12) break;
  }
  for (const f of FALLBACK_FACTS) {
    if (out.length >= 12) break;
    if (!seen.has(f.answer.toLowerCase())) {
      seen.add(f.answer.toLowerCase());
      out.push(f);
    }
  }
  return out;
}

const MIA_FOOD = ['🍓', '🥕', '🍎', '🧀', '🥒', '🍇', '🥝'];
const ZOE_FOOD = ['🍌', '🥪', '🍪', '🫐', '🥛', '🍉', '🧁'];
const ANIMALS = [
  { emoji: '🐻', name: 'Bear' },
  { emoji: '🐰', name: 'Bunny' },
  { emoji: '🦊', name: 'Fox' },
  { emoji: '🐼', name: 'Panda' },
  { emoji: '🐨', name: 'Koala' },
  { emoji: '🐸', name: 'Frog' },
];
const FRUIT = ['🍎', '🍊', '🍋', '🍐', '🍑', '🍒'];
const YUMMY_ROUNDS = 6;
const MATH_ROUNDS = 4;
const MIA_KEYS = ['a', 's', 'd'];
const ZOE_KEYS = ['j', 'k', 'l'];

interface Card { label: string; key: string; done: boolean }

const pick = <T,>(arr: T[], n: number): T[] => {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a.slice(0, n);
};
const rand = (lo: number, hi: number) => lo + Math.floor(Math.random() * (hi - lo + 1));

/** One age-6–9 equation with its answer. */
function makeEquation(): { text: string; answer: number } {
  const kind = rand(0, 2);
  if (kind === 0) { const a = rand(3, 12), b = rand(2, 9); return { text: `${a} + ${b}`, answer: a + b }; }
  if (kind === 1) { const a = rand(9, 20), b = rand(2, 9); return { text: `${a} − ${b}`, answer: a - b }; }
  const a = rand(2, 5), b = rand(2, 5);
  return { text: `${a} × ${b}`, answer: a * b };
}

export function renderPicnicExpress(o: CoopGameOptions): CoopView {
  const ac = new AbortController();
  const timers = new Set<number>();
  const later = (fn: () => void, ms: number) => {
    const id = window.setTimeout(() => { timers.delete(id); fn(); }, ms);
    timers.add(id);
  };

  let mode: PicnicMode = 'yummy';
  let round = 0;
  let mismatches = 0;
  let streak = 0;
  let streakMax = 0;
  let busy = false;
  let mia: Card[] = [];
  let zoe: Card[] = [];
  let needed = new Set<string>(); // yummy: emojis still wanted
  let order: string[] = [];
  let factPool: FactPair[] = [];
  let factNotes = new Map<string, string>();
  let sel: Record<Sister, number> = { mia: -1, zoe: -1 }; // math & facts selection
  let animal = ANIMALS[0];

  const element = el('div', { className: 'coop-game coop-picnic' });
  const totalRounds = () => (mode === 'yummy' ? YUMMY_ROUNDS : MATH_ROUNDS);

  const header = (extra?: HTMLElement) =>
    el('header', {
      className: 'coop-topbar',
      children: [
        el('button', { className: 'coop-btn coop-back', text: '← Team Hub', onClick: () => o.onExit() }),
        el('h1', { text: '🧺 Island Picnic Express' }),
        extra ?? null,
      ],
    });

  function showModePicker(): void {
    const card = (m: PicnicMode, icon: string, title: string, desc: string) =>
      el('button', {
        className: 'coop-mode-card',
        onClick: () => start(m),
        children: [el('span', { className: 'coop-mode-icon', text: icon }), el('strong', { text: title }), el('span', { className: 'coop-muted', text: desc })],
      });
    element.replaceChildren(
      header(),
      el('p', { className: 'coop-center coop-muted', text: 'Sit on each side of the iPad. Left side is ● Mia’s tray, right side is ◆ Zoe’s tray.' }),
      el('div', {
        className: 'coop-modes',
        children: [
          card('yummy', '🥪', 'Yummy Picnic', 'Each animal’s order needs food from BOTH trays. Talk and send your items!'),
          card('math', '🍎', 'Math Pair Picnic', `${o.mia.name} has the sums, ${o.zoe.name} has the answers. Match them together!`),
          card('facts', '🧠', 'Fact Match Picnic', `${o.mia.name} reads island clues, ${o.zoe.name} finds the matching answers!`),
        ],
      })
    );
  }

  function start(m: PicnicMode): void {
    mode = m;
    round = 0;
    mismatches = 0;
    streak = 0;
    streakMax = 0;
    if (m === 'facts') factPool = buildFactPairs(o.questionsPool);
    playSfx('click', o.muted);
    nextRound();
  }

  function nextRound(): void {
    busy = false;
    animal = ANIMALS[round % ANIMALS.length];
    sel = { mia: -1, zoe: -1 };
    if (mode === 'yummy') {
      const miaItems = pick(MIA_FOOD, 3);
      const zoeItems = pick(ZOE_FOOD, 3);
      order = pick([...miaItems.slice(0, 2), ...zoeItems.slice(0, 2)], 4);
      needed = new Set(order);
      mia = pick(miaItems, 3).map((label, i) => ({ label, key: MIA_KEYS[i], done: false }));
      zoe = pick(zoeItems, 3).map((label, i) => ({ label, key: ZOE_KEYS[i], done: false }));
    } else if (mode === 'facts') {
      const slice = factPool.slice(round * 3, round * 3 + 3);
      const items = slice.length === 3 ? slice : pick(factPool, 3);
      factNotes = new Map(items.map((it) => [it.prompt, it.note]));
      mia = items.map((it, i) => ({ label: it.prompt, key: MIA_KEYS[i], done: false }));
      zoe = pick(items, 3).map((it, i) => ({ label: it.answer, key: ZOE_KEYS[i], done: false }));
      order = items.map((it) => `${it.prompt} → ${it.answer}`);
    } else {
      const eqs: { text: string; answer: number }[] = [];
      while (eqs.length < 3) {
        const e = makeEquation();
        if (!eqs.some((x) => x.answer === e.answer)) eqs.push(e);
      }
      mia = eqs.map((e, i) => ({ label: e.text, key: MIA_KEYS[i], done: false }));
      zoe = pick(eqs, 3).map((e, i) => ({ label: String(e.answer), key: ZOE_KEYS[i], done: false }));
      order = eqs.map((e) => `${e.text} = ${e.answer}`);
    }
    paint('');
  }

  // math answer lookup: "6 + 7" -> 13
  const evalEq = (text: string) => {
    const [a, op, b] = text.split(' ');
    const x = Number(a), y = Number(b);
    return op === '+' ? x + y : op === '×' ? x * y : x - y;
  };

  function tap(who: Sister, i: number): void {
    if (busy) return;
    const cards = who === 'mia' ? mia : zoe;
    const c = cards[i];
    if (!c || c.done) return;
    if (mode === 'yummy') {
      if (needed.has(c.label)) {
        needed.delete(c.label);
        c.done = true;
        streak++;
        streakMax = Math.max(streakMax, streak);
        playNote(who === 'mia' ? 659 : 784, 0.15, 'triangle', o.muted);
        if (needed.size === 0) return basketDone();
        paint(`${who === 'mia' ? '●' : '◆'} Yum! ${c.label} is in the basket!`);
      } else {
        mismatches++;
        streak = 0;
        playSfx('gentle', o.muted);
        paint(`Hmm, ${animal.name} didn’t order ${c.label}. Ask your sister what’s missing! 💬`, `${who}-${i}`);
      }
      return;
    }
    sel[who] = sel[who] === i ? -1 : i;
    playSfx('click', o.muted);
    if (sel.mia < 0 || sel.zoe < 0) return paint(sel.mia < 0 ? `◆ ${o.zoe.name} picked one — ● ${o.mia.name}, which clue matches?` : `● ${o.mia.name} picked one — ◆ ${o.zoe.name}, which answer matches?`);
    const leftCard = mia[sel.mia], rightCard = zoe[sel.zoe];
    const matched =
      mode === 'facts'
        ? order.includes(`${leftCard.label} → ${rightCard.label}`)
        : evalEq(leftCard.label) === Number(rightCard.label);
    if (matched) {
      leftCard.done = rightCard.done = true;
      streak++;
      streakMax = Math.max(streakMax, streak);
      sel = { mia: -1, zoe: -1 };
      playNote(880, 0.18, 'triangle', o.muted);
      if (mia.every((m) => m.done)) return basketDone();
      const note = mode === 'facts' ? factNotes.get(leftCard.label) : '';
      paint(note ? `💡 ${note}` : `🙌 ${leftCard.label} = ${rightCard.label}! Pair in the basket!`);
    } else {
      mismatches++;
      streak = 0;
      const bad = `mia-${sel.mia} zoe-${sel.zoe}`;
      sel = { mia: -1, zoe: -1 };
      playSfx('gentle', o.muted);
      paint('Not a pair yet — talk it over and try again! 💬', bad);
    }
  }

  function basketDone(): void {
    busy = true;
    round++;
    playSfx('correct', o.muted);
    [523, 659, 784, 1047].forEach((f, i) => later(() => playNote(f, 0.2, 'triangle', o.muted), 120 * i));
    paint(`🎉 ${animal.emoji} ${animal.name} loves the picnic basket! Thank you, sisters!`, '', true);
    later(() => {
      if (round < totalRounds()) return nextRound();
      const stars = 2 + (mismatches <= 3 ? 1 : 0);
      o.onFinish({
        mode: 'picnicExpress',
        sisterStarsEarned: stars,
        teamComboMax: streakMax,
        summaryLine:
          mode === 'yummy'
            ? `${o.mia.name} & ${o.zoe.name} packed ${YUMMY_ROUNDS} yummy picnic baskets for their animal friends!`
            : mode === 'facts'
              ? `${o.mia.name} & ${o.zoe.name} matched ${MATH_ROUNDS * 3} island fact pairs together!`
              : `${o.mia.name} & ${o.zoe.name} matched ${MATH_ROUNDS * 3} math pairs for the island picnic!`,
      });
    }, 1700);
  }

  function tray(who: Sister): HTMLElement {
    const cards = who === 'mia' ? mia : zoe;
    const name = who === 'mia' ? o.mia.name : o.zoe.name;
    return el('section', {
      className: `coop-tray coop-${who}`,
      children: [
        el('h2', { text: `${who === 'mia' ? '●' : '◆'} ${name}’s tray` }),
        ...cards.map((c, i) => {
          const b = el('button', {
            className: `coop-item${c.done ? ' is-done' : ''}${sel[who] === i ? ' is-picked' : ''}`,
            attrs: { 'data-slot': `${who}-${i}`, 'aria-label': `${c.label}, key ${c.key.toUpperCase()}` },
            children: [el('span', { className: 'coop-item-label', text: c.done ? '✓' : c.label }), el('kbd', { text: c.key.toUpperCase() })],
            onClick: () => tap(who, i),
          });
          b.disabled = c.done;
          return b;
        }),
      ],
    });
  }

  function paint(msg: string, wiggle = '', celebrate = false): void {
    const slots =
      mode === 'yummy'
        ? order.map((f) => el('span', { className: `coop-slot${needed.has(f) ? '' : ' is-filled'}`, text: needed.has(f) ? f : '✓' }))
        : order.map((line, i) => el('span', { className: `coop-slot coop-slot-wide${mia[i].done ? ' is-filled' : ''}`, text: mia[i].done ? `${line} ${FRUIT[i % FRUIT.length]}` : '❔' }));
    element.replaceChildren(
      header(el('span', { className: 'coop-pill', text: `Basket ${Math.min(round + 1, totalRounds())} / ${totalRounds()}` })),
      el('div', {
        className: 'coop-picnic-board',
        children: [
          tray('mia'),
          el('section', {
            className: `coop-basket${celebrate ? ' is-celebrate' : ''}`,
            children: [
              el('div', { className: 'coop-animal', text: animal.emoji }),
              el('p', { className: 'coop-order-title', text: mode === 'yummy' ? `${animal.name}’s order` : `${animal.name} wants matching pairs` }),
              el('div', { className: 'coop-slots', children: slots }),
              el('div', { className: 'coop-basket-icon', text: '🧺' }),
              el('p', { className: 'coop-feedback', attrs: { role: 'status' }, text: msg || (mode === 'yummy' ? 'Find the food on your tray and tap it in!' : 'Each sister taps one card to make a pair!') }),
            ],
          }),
          tray('zoe'),
        ],
      })
    );
    if (wiggle) for (const slot of wiggle.split(' ')) element.querySelector(`[data-slot="${slot}"]`)?.classList.add('is-wiggle');
  }

  window.addEventListener('keydown', (e) => {
    if (!element.querySelector('.coop-picnic-board')) return;
    const k = e.key.toLowerCase();
    const mi = MIA_KEYS.indexOf(k), zi = ZOE_KEYS.indexOf(k);
    if (mi >= 0) tap('mia', mi);
    else if (zi >= 0) tap('zoe', zi);
    else return;
    e.preventDefault();
  }, { signal: ac.signal });

  showModePicker();

  return {
    element,
    cleanup: () => {
      ac.abort();
      timers.forEach((id) => window.clearTimeout(id));
      timers.clear();
      stopSpeech();
    },
  };
}
