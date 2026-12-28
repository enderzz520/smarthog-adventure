import { t } from '../i18n';
import { confirmBuy } from '../ui/dialogs';
import { el } from '../ui/dom';
import { paintArt, roomArt, roomScene } from './art.ts';
import { buyForRoom, fitRoom, paintRoom, placeInRoom, putAway } from './care.ts';
import { follow, type PetCtx } from './context.ts';
import { PAINT_BY_ID, PAINTS, ROOM_ITEM_BY_ID, ROOM_ITEMS } from './data.ts';

export function createRoomTab(ctx: PetCtx) {
  /** The piece she looks at: in the room or on the shelf */
  let picked = '';
  let line = '';

  const pick = (id: string) => {
    picked = id;
    line = '';
    ctx.sfx('click');
    ctx.render();
  };
  const change = (next: ReturnType<typeof buyForRoom>, text = '') => {
    if (!next) return;
    ctx.commit(next);
    line = text;
    ctx.render();
  };

  const movable = (id: string, img: HTMLElement, room: () => HTMLElement): HTMLElement => {
    const name = ROOM_ITEM_BY_ID.get(id)!.name;
    const node = el('button', {
      className: `is-movable${picked === id ? ' is-picked' : ''}`,
      attrs: { type: 'button', 'aria-label': `${name}. Arrow keys move it.` },
      children: [img],
    });
    const spot = () => ctx.getSave().pets.home.placed.find((p) => p.id === id)!;
    let from = { x: 0, y: 0 };
    let to = fitRoom(id, 50, 50);
    follow(node, {
      start: (e) => {
        from = { x: e.clientX, y: e.clientY };
        to = spot();
      },
      move: (e, moved) => {
        if (moved < 6) return;
        const r = room().getBoundingClientRect();
        const start = spot();
        to = fitRoom(id, start.x + ((e.clientX - from.x) / r.width) * 100, start.y + ((e.clientY - from.y) / r.height) * 100);
        node.style.left = `${to.x}%`;
        node.style.top = `${to.y}%`;
      },
      end: (_e, moved) => {
        picked = id;
        line = '';
        if (moved >= 6) ctx.commit(placeInRoom(ctx.getSave(), id, to.x, to.y));
        else ctx.sfx('click');
        ctx.render();
      },
    });
    node.addEventListener('keydown', (e) => {
      const step = { ArrowLeft: [-4, 0], ArrowRight: [4, 0], ArrowUp: [0, -4], ArrowDown: [0, 4] }[e.key];
      if (!step) return;
      e.preventDefault();
      const start = spot();
      ctx.commit(placeInRoom(ctx.getSave(), id, start.x + step[0], start.y + step[1]));
      const next = spot();
      node.style.left = `${next.x}%`;
      node.style.top = `${next.y}%`;
    });
    return node;
  };

  const bar = (): HTMLElement => {
    const save = ctx.getSave();
    const { home } = save.pets;
    const def = ROOM_ITEM_BY_ID.get(picked) ?? PAINT_BY_ID.get(picked);
    const button = (text: string, onClick: () => void, className = 'pets-btn-primary', off = false) => {
      const b = el('button', { className: `pets-btn ${className}`, text, attrs: { type: 'button' }, onClick });
      if (off) b.setAttribute('disabled', '');
      return b;
    };
    if (!def) {
      return el('div', { className: 'pet-room-bar', children: [el('p', { text: line || 'Drag things around, or choose something from the shelf.' })] });
    }
    const paint = PAINT_BY_ID.get(picked);
    const use = (s = ctx.getSave()) => (paint ? paintRoom(s, picked) : placeInRoom(s, picked));
    const owned = home.items.includes(picked);
    const placed = home.placed.some((p) => p.id === picked);
    const action = !owned
      ? 'gift' in def && def.gift
        ? null
        : button(`Buy for ${def.price} coins`, () =>
            confirmBuy({
              title: t('confirmBuyTitle', { name: def.name }),
              price: def.price,
              coins: ctx.getSave().coins,
              onBuy: () => {
                const bought = buyForRoom(ctx.getSave(), picked);
                if (!bought) return;
                ctx.sfx('levelUp');
                change(use(bought), `${def.name} is yours.`);
              },
            }), 'pets-btn-primary', save.coins < def.price)
      : paint
        ? home[paint.part] === picked
          ? null
          : button('Use it', () => change(use()))
        : placed
          ? button('Put on the shelf', () => change(putAway(ctx.getSave(), picked)), 'pets-btn-back')
          : button('Put in the room', () => change(use()));
    const hint = line
      ? line
      : !owned && 'gift' in def && def.gift
        ? `${def.name}: a pet gives you this when you are best friends.`
        : !owned && save.coins < def.price
          ? `${def.name} costs ${def.price} coins. You have ${save.coins}.`
          : placed
            ? `${def.name}: drag it where you like.`
            : def.name;
    return el('div', { className: 'pet-room-bar', children: [el('p', { text: hint, attrs: { role: 'status' } }), action] });
  };

  const card = (id: string, name: string, price: number, inUse: boolean, art: HTMLElement, gift = false) => {
    const owned = ctx.getSave().pets.home.items.includes(id);
    return el('button', {
      className: `pet-shelf-card${picked === id ? ' is-selected' : ''}${owned ? '' : ' is-new'}`,
      attrs: { type: 'button' },
      children: [
        art,
        el('strong', { text: name }),
        el('span', { className: 'pets-small pets-muted', text: owned ? (inUse ? 'In the room' : 'On the shelf') : gift ? 'A gift' : `${price} coins` }),
      ],
      onClick: () => pick(id),
    });
  };

  return {
    reset: () => {
      picked = '';
      line = '';
    },
    view: (): HTMLElement => {
      const save = ctx.getSave();
      const { home } = save.pets;
      const room: HTMLElement = roomScene(save, (id, img) => movable(id, img, () => room));
      return el('section', {
        className: 'pet-decor',
        children: [
          el('div', { className: 'pet-room-frame crayon-frame', children: [room] }),
          bar(),
          el('div', {
            className: 'pet-shelf',
            children: [
              ...ROOM_ITEMS.map((i) => card(i.id, i.name, i.price, home.placed.some((p) => p.id === i.id), roomArt(i.id), i.gift)),
              ...PAINTS.map((p) => {
                const swatch = el('span', { className: `pet-swatch pet-room-${p.part}` });
                paintArt(swatch, p);
                return card(p.id, p.name, p.price, home[p.part] === p.id, swatch);
              }),
            ],
          }),
        ],
      });
    },
  };
}
