import { playNote, playSfx, stopSpeech } from '../audio';
import { drawnEl as el, el as plainEl } from '../ui/dom';
import { dailyPicnic, picnicMode } from './daily';
import type { CoopGameOptions, CoopView, Sister } from './types';

/** Guests from the town: pictures town/resident-<id>.webp */
const ANIMALS = [
  { id: 'possum', name: 'Possum' },
  { id: 'wallaby', name: 'Wallaby' },
  { id: 'numbat', name: 'Numbat' },
  { id: 'penguin', name: 'Penguin' },
  { id: 'bilby', name: 'Bilby' },
  { id: 'gecko', name: 'Gecko' },
];
/** What the cards of daily.ts look like: pictures picnic/<id>.webp, drawn by scripts/pencil-road.py */
const FOOD: Record<string, [id: string, name: string]> = {
  '🍓': ['strawberry', 'strawberry'], '🥕': ['carrot', 'carrot'], '🍎': ['apple', 'apple'], '🧀': ['cheese', 'cheese'],
  '🥒': ['cucumber', 'cucumber'], '🍇': ['grapes', 'grapes'], '🥝': ['kiwi', 'kiwi fruit'], '🍌': ['banana', 'banana'],
  '🥪': ['sandwich', 'sandwich'], '🍪': ['cookie', 'cookie'], '🫐': ['blueberries', 'blueberries'], '🥛': ['milk', 'milk'],
  '🍉': ['watermelon', 'watermelon'], '🧁': ['cupcake', 'cupcake'],
};
/** A treat for each finished pair */
const TREATS = ['🍎', '🍓', '🍌', '🍇', '🥝', '🍉'];
const picture = (path: string, alt = '') => el('img', { className: 'coop-pic', attrs: { src: `./assets/pencil/${path}.webp`, alt, draggable: 'false' } });
/** The basket in titles, as big as the words beside it */
export const basketPicture = (): HTMLElement => picture('picnic/basket');
const foodPicture = (food: string) => picture(`picnic/${FOOD[food][0]}`, FOOD[food][1]);
const MIA_KEYS = ['a', 's', 'd', 'f'];
const ZOE_KEYS = ['j', 'k', 'l', ';'];

interface Card { label: string; key: string; done: boolean }

export function renderPicnicExpress(o: CoopGameOptions): CoopView {
  const ac = new AbortController();
  const timers = new Set<number>();
  const later = (fn: () => void, ms: number) => {
    const id = window.setTimeout(() => { timers.delete(id); fn(); }, ms);
    timers.add(id);
  };

  const mode = picnicMode(o.date, o.slot);
  const rounds = dailyPicnic(o.questionsPool, o.date, o.slot);
  let round = 0;
  let mismatches = 0;
  let streak = 0;
  let streakMax = 0;
  let busy = false;
  let mia: Card[] = [];
  let zoe: Card[] = [];
  let needed = new Set<string>(); // yummy: emojis still wanted
  let order: string[] = [];
  let notes = new Map<string, string>();
  let sel: Record<Sister, number> = { mia: -1, zoe: -1 }; // math & facts selection
  let animal = ANIMALS[0];

  const element = el('div', { className: `coop-game coop-picnic is-${mode}` });

  const header = (extra?: HTMLElement) =>
    el('header', {
      className: 'coop-topbar crayon-frame',
      children: [
        el('button', { className: 'coop-btn coop-back', text: '← Team Hub', onClick: () => o.onExit() }),
        el('h1', { children: [basketPicture(), ' Island Picnic Express'] }),
        extra ?? null,
      ],
    });

  function nextRound(): void {
    busy = false;
    const today = rounds[round];
    animal = ANIMALS[today.animal];
    sel = { mia: -1, zoe: -1 };
    const cards = (labels: string[], keys: string[]) => labels.map((label, i) => ({ label, key: keys[i], done: false }));
    zoe = cards(today.zoe, ZOE_KEYS);
    if (today.mode === 'yummy') {
      order = today.order;
      needed = new Set(order);
      mia = cards(today.mia, MIA_KEYS);
    } else {
      mia = cards(today.pairs.map((p) => p.clue), MIA_KEYS);
      order = today.pairs.map((p) => `${p.clue} ${mode === 'facts' ? '→' : '='} ${p.answer}`);
      notes = new Map(today.pairs.map((p) => [p.clue, p.note]));
    }
    paint('');
  }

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
        paint(`${who === 'mia' ? '●' : '◆'} Yum! The ${FOOD[c.label][1]} went in the basket!`);
      } else {
        mismatches++;
        streak = 0;
        playSfx('gentle', o.muted);
        paint(`Hmm, ${animal.name} didn’t order the ${FOOD[c.label][1]}. Ask your sister what’s missing! 💬`, `${who}-${i}`);
      }
      return;
    }
    sel[who] = sel[who] === i ? -1 : i;
    playSfx('click', o.muted);
    if (sel.mia < 0 || sel.zoe < 0) return paint(sel.mia < 0 ? `◆ ${o.zoe.name} picked one — ● ${o.mia.name}, which clue matches?` : `● ${o.mia.name} picked one — ◆ ${o.zoe.name}, which answer matches?`);
    const leftCard = mia[sel.mia], rightCard = zoe[sel.zoe];
    const matched = order[sel.mia] === `${leftCard.label} ${mode === 'facts' ? '→' : '='} ${rightCard.label}`;
    if (matched) {
      leftCard.done = rightCard.done = true;
      streak++;
      streakMax = Math.max(streakMax, streak);
      sel = { mia: -1, zoe: -1 };
      playNote(880, 0.18, 'triangle', o.muted);
      if (mia.every((m) => m.done)) return basketDone();
      const note = notes.get(leftCard.label);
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
    paint(`🎉 ${animal.name} loves the picnic basket! Thank you, sisters!`, '', true);
    later(() => {
      if (round < rounds.length) return nextRound();
      const stars = 2 + (mismatches <= 3 ? 1 : 0);
      o.onFinish({
        mode: 'picnicExpress',
        sisterStarsEarned: stars,
        teamComboMax: streakMax,
        summaryLine:
          mode === 'yummy'
            ? `${o.mia.name} & ${o.zoe.name} packed ${rounds.length} yummy picnic baskets for their animal friends!`
            : mode === 'facts'
              ? `${o.mia.name} & ${o.zoe.name} matched ${rounds.length * mia.length} island fact pairs together!`
              : `${o.mia.name} & ${o.zoe.name} matched ${rounds.length * mia.length} math pairs for the island picnic!`,
      });
    }, 1700);
  }

  function tray(who: Sister): HTMLElement {
    const cards = who === 'mia' ? mia : zoe;
    const name = who === 'mia' ? o.mia.name : o.zoe.name;
    return el('section', {
      className: `coop-tray crayon-frame coop-${who}`,
      children: [
        el('h2', { text: `${who === 'mia' ? '●' : '◆'} ${name}’s tray` }),
        ...cards.map((c, i) => {
          const b = el('button', {
            className: `coop-item crayon-frame${c.done ? ' is-done' : ''}${sel[who] === i ? ' is-picked' : ''}`,
            attrs: { 'data-slot': `${who}-${i}`, 'aria-label': `${FOOD[c.label]?.[1] ?? c.label}, key ${c.key.toUpperCase()}` },
            children: [plainEl('span', { className: 'coop-item-label', ...(mode === 'yummy' && !c.done ? { children: [foodPicture(c.label)] } : { text: c.done ? '✓' : c.label }) }), el('kbd', { className: 'coop-keys', text: c.key.toUpperCase() })],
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
        ? order.map((f) => el('span', { className: `coop-slot${needed.has(f) ? '' : ' is-filled'}`, ...(needed.has(f) ? { children: [foodPicture(f)] } : { text: '✓' }) }))
        : order.map((line, i) => (mia[i].done ? plainEl : el)('span', { className: `coop-slot coop-slot-wide${mia[i].done ? ' is-filled' : ''}`, ...(mia[i].done ? { children: [line, foodPicture(TREATS[i % TREATS.length])] } : { text: '❔' }) }));
    element.replaceChildren(
      header(el('span', { className: 'coop-pill', text: `Basket ${Math.min(round + 1, rounds.length)} / ${rounds.length}` })),
      el('div', {
        className: 'coop-picnic-board',
        children: [
          tray('mia'),
          el('section', {
            className: `coop-basket crayon-frame${celebrate ? ' is-celebrate' : ''}`,
            children: [
              el('div', { className: 'coop-animal', children: [picture(`town/resident-${animal.id}`)] }),
              el('p', { className: 'coop-order-title', text: mode === 'yummy' ? `${animal.name}’s order` : `${animal.name} wants matching pairs` }),
              el('div', { className: 'coop-slots', children: slots }),
              el('div', { className: 'coop-basket-icon', children: [picture('picnic/basket')] }),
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

  nextRound();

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
