import { petLevelFromXp, localDateKey } from '../rewards';
import { equipPet } from '../economy/pets';
import type { CareKind } from '../types';
import { t } from '../i18n';
import { confirmBuy } from '../ui/dialogs';
import { el } from '../ui/dom';
import { foodArt, petFigure, propArt, roomScene } from './art.ts';
import {
  CARE_KINDS,
  careOf,
  feedPet,
  GROW_DAYS,
  KINDS_FOR_A_DAY,
  moodOf,
  playWithPet,
  renamePet,
  restPet,
  speciesOf,
  stageOf,
  tasteFor,
  TOO_TIRED,
  traitOf,
  visitPet,
  washPet,
  ENOUGH,
  activeSkill,
  heartsOf,
  wearScarf,
  type CareOutcome,
  type CareRefusal,
} from './care.ts';
import { follow, type PetCtx } from './context.ts';
import { FOOD_BY_ID, FOODS, FRIEND_STEPS, SCARVES, SKILLS, STAGE_NAMES, TRAITS, type FoodDef, type PlayGame } from './data.ts';
import { describeEvent } from './diary.ts';
import type { PetAction } from './frames.ts';
import { fetchGame, hideGame, sleepGame, washGame, type Stage } from './games.ts';

type Mode = 'idle' | 'feed' | 'wash' | 'choose' | PlayGame | 'sleep' | 'asleep';

const REFUSED: Record<CareRefusal, string> = {
  full: '{name} has a full tummy. Later!',
  clean: '{name} is already sparkling clean.',
  rested: '{name} is wide awake and wants to do something.',
  tired: '{name} is too sleepy for that. A nap would help.',
  coins: 'Not enough coins for that one. The Oat Bowl is always free.',
  material: 'You have none of that left. The Factory has more.',
  lessons: '{name} has learned enough for today.',
};

/** What a tap does; friendship adds more. */
const TRICKS = [
  { hearts: 1, pose: 'trick-five', line: '{name} gives you a high five!' },
  { hearts: 0, pose: 'act-happy', line: '{name} hops for you.' },
  { hearts: 3, pose: 'trick-spin', line: '{name} spins all the way around!' },
];

const TASTE = {
  loved: '{name} loves the {food}! That is a favourite.',
  liked: '{name} enjoyed the {food}.',
  meh: '{name} nibbles the {food} politely. Not its thing.',
};

const NEEDS = [
  { key: 'full', label: 'Food', words: ['Hungry', 'Could eat', 'Full'] },
  { key: 'clean', label: 'Clean', words: ['Muddy', 'A bit dusty', 'Clean'] },
  { key: 'energy', label: 'Energy', words: ['Sleepy', 'Steady', 'Full of energy'] },
  { key: 'mood', label: 'Mood', words: ['Quiet', 'Content', 'Very happy'] },
] as const;

const word = (words: readonly string[], v: number) => words[v >= 75 ? 2 : v >= 45 ? 1 : 0];
const FRIENDS = ['New friends', 'New friends', 'Good friends', 'Close friends', 'Dear friends', 'Best friends'];

export function createCareTab(ctx: PetCtx) {
  let mode: Mode = 'idle';
  let line = '';
  let renaming = false;
  /** Food picked by tapping; dragging skips this */
  let held = '';
  let tapped = 0;
  let mood: PetAction = 'idle';

  const fill = (text: string, vars: Record<string, string> = {}) =>
    Object.entries({ name: ctx.petName(), ...vars }).reduce((s, [k, v]) => s.replaceAll(`{${k}}`, v), text);
  const now = () => [localDateKey(), Date.now()] as const;

  const go = (next: Mode, text = '') => {
    mode = next;
    held = '';
    line = text;
    ctx.render();
  };

  /** Saves the result and tells her what changed. Returns false when the pet said no. */
  const settle = (out: CareOutcome, text: string, saved = false): boolean => {
    if ('refused' in out) {
      go('idle', fill(REFUSED[out.refused]));
      return false;
    }
    if (!saved) ctx.commit(out.save);
    const news = out.happened.map((what) => describeEvent(what, ctx.petName())).filter(Boolean);
    const big = out.happened.some((w) => w === 'young' || w === 'friend' || w.startsWith('grown'));
    ctx.sfx(big ? 'victory' : 'correct');
    line = [text, ...news].join(' ');
    return true;
  };

  const greet = () => {
    const save = ctx.getSave();
    const before = careOf(save, ctx.petId());
    const seen = visitPet(save, ctx.petId(), ...now());
    ctx.commit(seen.save);
    mode = 'idle';
    mood = 'happy';
    const trait = TRAITS[traitOf(before, speciesOf(ctx.petId(), save.pets).nature)];
    if (!before.at) line = fill(before.growth ? '{name} is happy to see you. There is a lot you can do together now!' : 'Hello, {name}! It is still a baby and wants to get to know you.');
    else if (seen.hoursAway >= 48) line = fill('{name} heard your steps and came running. So good to see you!');
    else line = fill(trait.hello);
  };

  const feed = (food: FoodDef, stage: Stage, paid = false) => {
    const taste = tasteFor(ctx.petId(), food, ctx.getSave().pets);
    const out = feedPet(ctx.getSave(), ctx.petId(), food.id, ...now());
    if ('refused' in out) {
      settle(out, '');
      return;
    }
    if (food.cost && !paid) {
      confirmBuy({
        title: t('confirmBuyTitle', { name: food.name }),
        price: food.cost,
        coins: ctx.getSave().coins,
        onBuy: () => feed(food, stage, true),
      });
      return;
    }
    // Paid and counted at once; chew first, then show what it thought of it
    ctx.commit(out.save);
    ctx.paintCoins();
    const left = stage.room.closest('.pet-care')?.querySelector(`[data-food='${food.id}'] .pet-food-price`);
    if (left) left.textContent = priceOf(food);
    mode = 'feed';
    stage.pose('eat');
    stage.holder.append(el('span', { className: 'pet-bite', children: [foodArt(food)] }));
    ctx.sfx('tickle');
    ctx.say('Munch, munch…');
    dockLocked(stage.room);
    ctx.later(1300, () => {
      settle(out, fill(TASTE[taste], { food: food.name }), true);
      mood = taste === 'meh' ? 'idle' : 'happy';
      const { care } = out.save.pets.growth[ctx.petId()];
      mode = care && care.full >= ENOUGH ? 'idle' : 'feed';
      ctx.render();
    });
  };

  const dockLocked = (room: HTMLElement) => room.closest('.pet-care')?.classList.add('is-busy');

  const priceOf = (food: FoodDef) =>
    food.material ? `You have ${ctx.getSave().factory.materials[food.material] ?? 0}` : food.cost ? `${food.cost} coins` : 'Free';

  const foodTray = (stage: Stage) => {
    const save = ctx.getSave();
    const care = careOf(save, ctx.petId());
    const tray = el('div', { className: 'pet-tray' });
    const stock = FOODS.filter((f) => !f.material || (save.factory.materials[f.material] ?? 0) > 0);
    for (const food of stock) {
      const known = care.tasted.includes(food.id) ? tasteFor(ctx.petId(), food, save.pets) : null;
      const price = priceOf(food);
      const btn = el('button', {
        className: `pet-food${!food.material && food.cost > save.coins ? ' is-dear' : ''}`,
        attrs: { type: 'button', 'data-food': food.id, 'aria-label': `${food.name}, ${price}${known === 'loved' ? ', favourite' : ''}` },
        children: [
          foodArt(food),
          el('strong', { text: food.name }),
          el('span', { className: 'pet-food-price', text: price }),
          known === 'loved' ? propArt('heart', 'pet-food-mark') : null,
        ],
      });
      let ghost: HTMLElement | null = null;
      let dragged = false;
      follow(btn, {
        start: () => (dragged = false),
        move: (e, moved) => {
          if (moved < 10) return;
          dragged = true;
          if (!ghost) {
            ghost = foodArt(food, 'pet-ghost');
            document.body.append(ghost);
          }
          ghost.style.left = `${e.clientX}px`;
          ghost.style.top = `${e.clientY}px`;
        },
        end: (e, moved) => {
          ghost?.remove();
          ghost = null;
          if (moved < 10) return;
          const r = stage.holder.getBoundingClientRect();
          const near = e.clientX > r.left - 30 && e.clientX < r.right + 30 && e.clientY > r.top - 30 && e.clientY < r.bottom + 30;
          if (near) feed(food, stage);
          else ctx.say(fill('Bring it all the way to {name}.'));
        },
      });
      btn.addEventListener('click', () => {
        if (dragged) return;
        held = food.id;
        for (const other of tray.children) other.classList.toggle('is-held', other === btn);
        ctx.sfx('click');
        ctx.say(fill('Now tap {name} to share the {food}.', { food: food.name }));
      });
      tray.append(btn);
    }
    tray.append(choice('Done', () => go('idle'), 'pets-btn-back'));
    return tray;
  };

  const begin = (stage: Stage) => {
    const start = (kind: 'wash' | 'sleep' | PlayGame, run: () => void) => mode === kind && run();
    start('wash', () => {
      ctx.say(fill('Rub the mud with the sponge.'));
      washGame(ctx, stage, 100 - careOf(ctx.getSave(), ctx.petId()).clean, () => {
        const likes = speciesOf(ctx.petId(), ctx.getSave().pets).likesWater;
        settle(washPet(ctx.getSave(), ctx.petId(), ...now()), fill(likes ? '{name} loves water and splashes about. All clean!' : '{name} shakes itself dry. All clean!'));
        mood = 'happy';
        mode = 'idle';
        ctx.render();
      });
    });
    const played = (game: PlayGame) => (score: number) => {
      const favourite = speciesOf(ctx.petId(), ctx.getSave().pets).game === game;
      const text = favourite ? 'That is the game {name} likes best.' : '{name} had fun.';
      if (!settle(playWithPet(ctx.getSave(), ctx.petId(), game, score, ...now()), fill(score > 0 ? `${text} ${score} of 3 spot on!` : text))) return;
      mood = 'happy';
      mode = 'idle';
      ctx.render();
    };
    start('fetch', () => fetchGame(ctx, stage, played('fetch')));
    start('hide', () => hideGame(ctx, stage, played('hide')));
    start('sleep', () =>
      sleepGame(ctx, stage, () => {
        settle(restPet(ctx.getSave(), ctx.petId(), ...now()), fill('{name} is fast asleep. Sleep well!'));
        mode = 'asleep';
        ctx.render();
      })
    );
  };

  const action = (kind: CareKind, label: string, icon: 'feed' | 'wash' | 'play' | 'sleep', next: Mode) => {
    const care = careOf(ctx.getSave(), ctx.petId());
    const no: CareRefusal | null =
      kind === 'feed' && care.full >= ENOUGH ? 'full'
      : kind === 'wash' && care.clean >= ENOUGH ? 'clean'
      : kind === 'rest' && care.energy >= ENOUGH ? 'rested'
      : kind === 'play' && care.energy < TOO_TIRED ? 'tired'
      : null;
    return el('button', {
      className: `pet-action${no ? ' is-resting' : ''}`,
      attrs: { type: 'button' },
      children: [propArt(icon, 'pet-action-icon'), el('strong', { text: label })],
      onClick: () => {
        ctx.sfx('click');
        if (no) {
          line = fill(REFUSED[no]);
          ctx.say(line);
        } else go(next, next === 'feed' ? fill('Tap a food. Then tap {name}.') : next === 'choose' ? 'Which game?' : '');
      },
    });
  };

  const choice = (label: string, onClick: () => void, className = '') =>
    el('button', { className: `pets-btn ${className}`, text: label, attrs: { type: 'button' }, onClick });

  const dock = (stage: Stage): HTMLElement => {
    const stop = choice('Stop', () => go('idle'), 'pets-btn-back');
    if (mode === 'feed') return el('div', { className: 'pet-dock', children: [foodTray(stage)] });
    if (mode === 'choose') {
      return el('div', {
        className: 'pet-dock',
        children: [
          choice('Throw the ball', () => go('fetch'), 'pets-btn-primary'),
          choice('Hide and find', () => go('hide'), 'pets-btn-primary'),
          stop,
        ],
      });
    }
    if (mode === 'asleep') return el('div', { className: 'pet-dock', children: [choice('Wake up gently', () => { mood = 'happy'; go('idle', fill('{name} blinks and stretches.')); }, 'pets-btn-accent')] });
    if (mode !== 'idle') return el('div', { className: 'pet-dock', children: [stop] });
    return el('div', {
      className: 'pet-dock is-actions',
      children: [
        action('feed', 'Feed', 'feed', 'feed'),
        action('wash', 'Wash', 'wash', 'wash'),
        action('play', 'Play', 'play', 'choose'),
        action('rest', 'Sleep', 'sleep', 'sleep'),
      ],
    });
  };

  const nameRow = (nick: string, scarf: string, hearts: number) => {
    if (!renaming) {
      return el('div', {
        className: 'pet-name-row',
        children: [
          el('h2', { text: ctx.petName() }),
          hearts >= 2
            ? el('button', {
                className: 'pet-link',
                text: 'Scarf',
                attrs: { type: 'button', 'aria-label': 'Change the scarf' },
                onClick: () => {
                  const colors = ['', ...SCARVES];
                  ctx.sfx('click');
                  ctx.commit(wearScarf(ctx.getSave(), ctx.petId(), colors[(colors.indexOf(scarf) + 1) % colors.length]));
                  ctx.render();
                },
              })
            : null,
          el('button', { className: 'pet-link', text: 'Name', attrs: { type: 'button', 'aria-label': 'Change the name' }, onClick: () => { renaming = true; ctx.render(); } }),
        ],
      });
    }
    const input = el('input', { className: 'pet-name-input', attrs: { type: 'text', maxlength: '16', value: nick, placeholder: 'New name', 'aria-label': 'New name', autocomplete: 'off' } });
    const form = el('form', {
      className: 'pet-name-row',
      children: [input, el('button', { className: 'pet-link', text: 'Save', attrs: { type: 'submit' } })],
    });
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      renaming = false;
      ctx.commit(renamePet(ctx.getSave(), ctx.petId(), input.value));
      line = fill('Hello, {name}!');
      ctx.render();
    });
    ctx.later(0, () => input.focus());
    return form;
  };

  const panel = () => {
    const save = ctx.getSave();
    const id = ctx.petId();
    const care = careOf(save, id);
    const rec = save.pets.growth[id];
    const stage = stageOf(care);
    const trait = TRAITS[traitOf(care, speciesOf(id, save.pets).nature)].name;
    const kinds = CARE_KINDS.filter((k) => care.today.date === localDateKey() && care.today.counts[k] > 0).length;
    const nextAt = stage === 'baby' ? GROW_DAYS.young : GROW_DAYS.grown;
    const along = save.equipped.pet === id;
    const hearts = heartsOf(rec?.bond ?? 0);
    const next = FRIEND_STEPS[hearts];
    const skill = SKILLS.find((s) => s.id === activeSkill(care, speciesOf(id, save.pets).skills))!;
    return el('aside', {
      className: 'pet-panel crayon-frame',
      children: [
        nameRow(care.nick, care.scarf, heartsOf(rec?.bond ?? 0)),
        el('p', {
          className: 'pets-small pets-muted',
          text: `${STAGE_NAMES[stage]} · Lv.${petLevelFromXp(rec?.xp ?? 0).level} · ${stage === 'baby' ? 'still finding out who it is' : stage === 'young' ? `turning into: ${trait.toLowerCase()}` : trait}`,
        }),
        ...NEEDS.map(({ key, label, words }) => {
          const v = key === 'mood' ? moodOf(care) : care[key];
          const bar = el('span', { className: `pet-need-fill is-${key}` });
          bar.style.width = `${v}%`;
          return el('div', {
            className: 'pet-need',
            children: [
              propArt(key, 'pet-need-icon'),
              el('span', { className: 'pet-need-text', children: [el('span', { text: label }), el('strong', { text: word(words, v) })] }),
              el('span', { className: 'pet-need-bar', attrs: { 'aria-hidden': 'true' }, children: [bar] }),
            ],
          });
        }),
        el('div', {
          className: 'pet-bond',
          attrs: { 'aria-label': `${FRIENDS[hearts]}, ${hearts} of 5 hearts` },
          children: [
            ...Array.from({ length: 5 }, (_, i) => propArt(i < hearts ? 'heart' : 'heart_off', 'pet-heart')),
            el('span', { text: FRIENDS[hearts] }),
          ],
        }),
        next ? el('p', { className: 'pets-small pets-muted', text: `${hearts + 1} ${hearts === 0 ? 'heart opens' : 'hearts open'}: ${next.name}` }) : null,
        el('p', {
          className: 'pets-small',
          text:
            kinds >= KINDS_FOR_A_DAY
              ? 'That is all it needs today. See you next time!'
              : `Today: ${kinds} of ${KINDS_FOR_A_DAY} kinds of care`,
        }),
        stage === 'grown'
          ? null
          : el('p', { className: 'pets-small pets-muted', text: `Days together: ${care.growth}. Grows at ${nextAt}.` }),
        el('p', { className: 'pets-small', text: `On runs: ${skill.name}` }),
        choice(along ? 'Comes along on runs' : 'Take along on runs', () => {
          ctx.sfx('click');
          ctx.commit(equipPet(ctx.getSave(), id));
          ctx.render();
        }, along ? 'pets-btn-accent' : ''),
      ],
    });
  };

  return {
    /** Feeding needs the space for the food tray */
    busy: () => mode === 'feed',
    greet,
    reset: () => {
      mode = 'idle';
      line = '';
      renaming = false;
      held = '';
    },
    view: (): HTMLElement => {
      const save = ctx.getSave();
      const id = ctx.petId();
      const room = roomScene(save);
      const holder = el('button', { className: 'pet-holder', attrs: { type: 'button', 'aria-label': ctx.petName() } });
      const pose = (act: PetAction) => {
        holder.querySelector('.pet-figure')?.remove();
        holder.prepend(petFigure(save, id, { action: act }));
      };
      const stage: Stage = { room, holder, pose };
      pose(mode === 'asleep' ? 'sleep' : mood);
      if (mood === 'happy' && mode !== 'asleep') ctx.later(1600, () => pose('idle'));
      mood = 'idle';
      if (mode === 'asleep') room.classList.add('is-night');
      holder.addEventListener('click', () => {
        if (mode === 'feed' && held) return feed(FOOD_BY_ID.get(held)!, stage);
        if (mode !== 'idle') return;
        const hearts = heartsOf(save.pets.growth[id]?.bond ?? 0);
        const tricks = TRICKS.filter((trick) => hearts >= trick.hearts);
        const trick = tricks[tapped++ % tricks.length];
        pose('idle');
        holder.querySelector('.pet-figure')?.classList.add(trick.pose);
        ctx.say(fill(trick.line));
        ctx.sfx('tickle');
      });
      room.append(holder);
      const text = el('p', { className: 'pet-line', text: line, attrs: { role: 'status', 'aria-live': 'polite' } });
      const node = el('section', {
        className: `pet-care${mode === 'feed' ? ' is-feeding' : ''}`,
        children: [el('div', { className: 'pet-main', children: [text, el('div', { className: 'pet-room-frame crayon-frame', children: [room] }), dock(stage)] }), panel()],
      });
      // Games write to the line once the screen is in place
      ctx.later(0, () => begin(stage));
      return node;
    },
  };
}
