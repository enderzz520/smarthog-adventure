import { el } from '../ui/dom';
import { propArt } from './art.ts';
import { follow, type PetCtx } from './context.ts';

// The hands-on part of care. Each game gets the room and the pet's holder (positioned in percent of the room)
// and calls `done` once. Nothing here changes the save, and nothing can be lost.

export interface Stage {
  room: HTMLElement;
  holder: HTMLElement;
  pose: (action: 'idle' | 'happy' | 'eat' | 'sleep') => void;
}

const ROUNDS = 3;

const moveTo = (node: HTMLElement, x: number, y: number) => {
  node.style.left = `${x}%`;
  node.style.top = `${y}%`;
};

/** Pointer position in percent of the room. */
function at(room: HTMLElement, e: PointerEvent): { x: number; y: number } {
  const r = room.getBoundingClientRect();
  return { x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100 };
}

const MUD_SPOTS = [[34, 40], [66, 36], [50, 62], [28, 70], [72, 68], [48, 24], [54, 84], [40, 52]];

/** Scrub every mud patch into foam, then rinse the foam away. */
export function washGame(ctx: PetCtx, stage: Stage, dirt: number, done: () => void): void {
  const { room, holder } = stage;
  const count = Math.round(4 + (dirt / 100) * 4);
  const tool = el('div', { className: 'pet-tool', children: [propArt('sponge')] });
  moveTo(tool, 78, 66);
  room.append(tool);
  let rinsing = false;
  let left = count;
  const patches = MUD_SPOTS.slice(0, count).map(([x, y]) => {
    const node = el('button', { className: 'pet-patch', attrs: { type: 'button', 'aria-label': 'Muddy patch' }, children: [propArt('mud')] });
    moveTo(node, x, y);
    holder.append(node);
    const patch = { node, rubbed: 0, need: 130 };
    // Keyboard: Enter on a patch does one full scrub. Fingers rub instead.
    node.addEventListener('click', (e) => e.detail === 0 && rub(patch, patch.need));
    return patch;
  });
  const rub = (patch: (typeof patches)[number], amount: number) => {
    if (patch.need <= 0) return;
    patch.rubbed += amount;
    if (patch.rubbed < patch.need) {
      patch.node.style.opacity = String(1 - (patch.rubbed / patch.need) * 0.6);
      return;
    }
    patch.need = 0;
    left -= 1;
    ctx.sfx('spark');
    if (rinsing) patch.node.remove();
    else {
      patch.node.style.opacity = '1';
      patch.node.replaceChildren(propArt('foam'));
      patch.node.setAttribute('aria-label', 'Foam');
    }
    if (left > 0) return;
    if (rinsing) {
      tool.remove();
      stage.pose('happy');
      ctx.later(500, done);
      return;
    }
    rinsing = true;
    left = count;
    for (const p of patches) Object.assign(p, { rubbed: 0, need: 45 });
    tool.replaceChildren(propArt('shower'));
    ctx.say(`Foam everywhere! Now rinse ${ctx.petName()}.`);
  };
  let last = { x: 0, y: 0 };
  const scrub = (e: PointerEvent, extra = 0) => {
    const pos = at(room, e);
    moveTo(tool, pos.x, pos.y);
    const dist = Math.hypot(e.clientX - last.x, e.clientY - last.y) + extra;
    last = { x: e.clientX, y: e.clientY };
    for (const p of [...patches]) {
      const r = p.node.getBoundingClientRect();
      if (Math.hypot(e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2) < r.width * 0.8) rub(p, dist);
    }
  };
  follow(room, {
    start: (e) => {
      last = { x: e.clientX, y: e.clientY };
      scrub(e, 30);
    },
    move: (e) => scrub(e),
  });
}

/** Flick the ball into the ring; the pet brings it back every time. */
export function fetchGame(ctx: PetCtx, stage: Stage, done: (score: number) => void): void {
  const { room, holder } = stage;
  const home = { x: 50, y: 88 };
  const rings = [[74, 66], [26, 68], [60, 60]];
  const ring = el('div', { className: 'pet-ring' });
  const ball = el('button', { className: 'pet-ball', attrs: { type: 'button', 'aria-label': 'Throw the ball' }, children: [propArt('play')] });
  room.append(ring, ball);
  room.classList.add('is-game');
  let round = 0;
  let score = 0;
  let busy = false;

  const ready = () => {
    busy = false;
    moveTo(ball, home.x, home.y);
    moveTo(holder, round % 2 ? 80 : 20, 74);
    moveTo(ring, rings[round][0], rings[round][1]);
    stage.pose('idle');
  };
  const land = (x: number, y: number) => {
    if (busy) return;
    busy = true;
    const to = { x: Math.max(8, Math.min(92, x)), y: Math.max(54, Math.min(90, y)) };
    const r = room.getBoundingClientRect();
    const [rx, ry] = rings[round];
    const hit = Math.hypot(((to.x - rx) / 100) * r.width, ((to.y - ry) / 100) * r.height) < r.width * 0.12;
    if (hit) score += 1;
    moveTo(ball, to.x, to.y);
    ctx.sfx('tickle');
    ctx.later(450, () => moveTo(holder, to.x, to.y - 4));
    ctx.later(1150, () => {
      stage.pose('happy');
      ctx.sfx(hit ? 'correct' : 'gentle');
      ctx.say(hit ? 'Right in the ring!' : `${ctx.petName()} found it anyway!`);
    });
    ctx.later(1900, () => moveTo(ball, home.x, home.y));
    ctx.later(2400, () => {
      round += 1;
      if (round < ROUNDS) return ready();
      room.classList.remove('is-game');
      ring.remove();
      ball.remove();
      done(score);
    });
  };
  // Throw = drag from the ball and let go; it flies on in the same direction
  const throwTo = (p: { x: number; y: number }) => land(home.x + (p.x - home.x) * 1.7, home.y + (p.y - home.y) * 1.7);
  follow(ball, {
    move: (e) => {
      if (busy) return;
      const p = at(room, e);
      moveTo(ball, p.x, p.y);
    },
    end: (e, moved) => {
      if (busy) return;
      if (moved > 14) throwTo(at(room, e));
      else moveTo(ball, home.x, home.y);
    },
  });
  ball.addEventListener('click', (e) => e.detail === 0 && land(rings[round][0], rings[round][1]));
  ready();
  ctx.say('Drag the ball towards the ring and let go.');
}

/** Watch the bush the pet hides behind while the bushes trade places, then find it. */
export function hideGame(ctx: PetCtx, stage: Stage, done: (score: number) => void): void {
  const { room, holder } = stage;
  const slots = [22, 50, 78];
  const calm = ctx.calm();
  room.classList.add('is-game');
  let round = 0;
  let score = 0;
  let hidden = 0;
  let guessing = false;
  let tries = 0;
  let order = [0, 1, 2]; // order[bush] = slot
  const bushes = slots.map((_, i) => {
    const node = el('button', { className: 'pet-bush', attrs: { type: 'button' }, children: [propArt('bush')] });
    node.addEventListener('click', () => guess(i));
    room.append(node);
    return node;
  });
  const settle = () =>
    bushes.forEach((b, i) => {
      moveTo(b, slots[order[i]], 78);
      b.setAttribute('aria-label', `Bush ${order[i] + 1}`);
    });
  const start = () => {
    tries = 0;
    guessing = false;
    order = [0, 1, 2];
    hidden = Math.floor(Math.random() * 3);
    for (const b of bushes) b.classList.remove('is-open', 'is-next');
    settle();
    holder.classList.remove('is-away');
    stage.pose('idle');
    moveTo(holder, slots[hidden], 58);
    ctx.say(`Watch where ${ctx.petName()} hides.`);
    ctx.later(1300, () => {
      holder.classList.add('is-away');
      swap(2 + round);
    });
  };
  const swap = (left: number) => {
    if (left === 0) {
      guessing = true;
      ctx.say(`Where is ${ctx.petName()}?`);
      return;
    }
    const a = Math.floor(Math.random() * 3);
    const b = (a + 1 + Math.floor(Math.random() * 2)) % 3;
    // Calm motion: the two bushes light up first and then trade places without sliding
    if (calm) for (const i of [a, b]) bushes[i].classList.add('is-next');
    ctx.later(calm ? 900 : 60, () => {
      [order[a], order[b]] = [order[b], order[a]];
      settle();
      for (const bush of bushes) bush.classList.remove('is-next');
      ctx.later(calm ? 500 : 640, () => swap(left - 1));
    });
  };
  const guess = (i: number) => {
    if (!guessing) return;
    if (i !== hidden) {
      tries += 1;
      bushes[i].classList.add('is-open');
      ctx.sfx('gentle');
      ctx.say('Only leaves here. Try another bush.');
      return;
    }
    guessing = false;
    if (tries === 0) score += 1;
    bushes[i].classList.add('is-open');
    moveTo(holder, slots[order[i]], 58);
    holder.classList.remove('is-away');
    stage.pose('happy');
    ctx.sfx('correct');
    ctx.say(tries === 0 ? 'Found on the first try!' : `There is ${ctx.petName()}!`);
    ctx.later(1500, () => {
      round += 1;
      if (round < ROUNDS) return start();
      room.classList.remove('is-game');
      for (const b of bushes) b.remove();
      done(score);
    });
  };
  start();
}

/** Slow strokes make the pet sleepy. Quick ones only make it look up. */
export function sleepGame(ctx: PetCtx, stage: Stage, done: () => void): void {
  const { room, holder } = stage;
  room.classList.add('is-night');
  const fill = el('div', { className: 'pet-drowsy-fill' });
  room.append(el('div', { className: 'pet-drowsy', attrs: { 'aria-hidden': 'true' }, children: [fill] }));
  const NEED = 1100;
  let calmness = 0;
  let finished = false;
  let last = { x: 0, y: 0, t: 0 };
  const soothe = (amount: number) => {
    if (finished) return;
    calmness += amount;
    fill.style.width = `${Math.min(100, (calmness / NEED) * 100)}%`;
    if (calmness < NEED) return;
    finished = true;
    ctx.sfx('gentle');
    done();
  };
  follow(holder, {
    start: (e) => (last = { x: e.clientX, y: e.clientY, t: e.timeStamp }),
    move: (e) => {
      const dist = Math.hypot(e.clientX - last.x, e.clientY - last.y);
      const speed = dist / Math.max(1, e.timeStamp - last.t);
      last = { x: e.clientX, y: e.clientY, t: e.timeStamp };
      if (speed > 1.6) ctx.say('Slower… nice and gentle.');
      else soothe(dist);
    },
  });
  holder.addEventListener('click', (e) => e.detail === 0 && soothe(NEED / 4));
  ctx.say(`Stroke ${ctx.petName()} slowly until it falls asleep.`);
}

