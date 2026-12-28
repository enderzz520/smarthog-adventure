import '../economy/pets.css';
import './town.css';
import { playSfx } from '../audio';
import { cosmeticArtUrl } from '../avatarArt';
import { CRAFT_RECIPES } from '../economy/factory';
import { getAllOwnedPets } from '../economy/pets';
import { BOOKS } from '../library/books';
import { petFigure } from '../pets/art.ts';
import { follow } from '../pets/context.ts';
import { itemArtUrl, localDateKey } from '../rewards';
import { adventureSteps } from '../today';
import type { SaveState } from '../types';
import { confirmBuy } from '../ui/dialogs';
import { el, kidName } from '../ui/dom';
import { picture, plotArt, townSrc } from './art.ts';
import { collectionOf, rememberWorks, type CollectionEntry, type SectionId } from './collection.ts';
import { DECOR, DECOR_BY_ID, HOUSES, PLACE_BY_ID, PLACES, RESIDENT_BY_ID, WALKS, type HouseId } from './data.ts';
import { buildPlace, decorOf, fitTown, levelOf, nextLevel, petsOut, placeDecor, putDecorAway, residentsOut, treatOf } from './town.ts';

const SECTIONS: ReadonlyArray<{ id: SectionId; label: string }> = [
  { id: 'monsters', label: 'Monsters' },
  { id: 'pets', label: 'Pets' },
  { id: 'works', label: 'Factory' },
  { id: 'books', label: 'Books' },
  { id: 'places', label: 'Town' },
];

type Tab = 'town' | 'decorate' | 'collection';
const TABS: ReadonlyArray<{ id: Tab; label: string }> = [
  { id: 'town', label: 'Town' },
  { id: 'decorate', label: 'Decorate' },
  { id: 'collection', label: 'Collection' },
];

export function renderTown(opts: {
  getSave: () => SaveState;
  commit: (next: SaveState) => void;
  /** Short notes on the four houses, e.g. "Basket ready" */
  notes: Partial<Record<HouseId, string>>;
  onOpen: (house: HouseId) => void;
  onBack: () => void;
}): HTMLElement {
  const today = localDateKey();
  let tab: Tab = 'town';
  let section: SectionId = 'monsters';
  /** The place, or in Decorate the piece, she looks at */
  let picked = '';
  let line = '';

  const root = el('main', { className: 'screen pets-screen town-screen' });
  const mapBox = el('div', { className: 'town-map-box crayon-frame' });
  /** Left of the map: where she is and what she can do. Right of it: the place she picked, or the shelf. */
  const info = el('section', { className: 'town-panel is-info crayon-frame' });
  const panel = el('section', { className: 'town-panel crayon-frame' });
  const sfx = (kind: Parameters<typeof playSfx>[0]) => playSfx(kind, opts.getSave().muted);

  const button = (text: string, onClick: () => void, className = 'pets-btn-primary', off = false) => {
    const b = el('button', { className: `pets-btn ${className}`, text, attrs: { type: 'button' }, onClick });
    b.disabled = off;
    return b;
  };
  /** The point under the feet of a building, a walker or a piece */
  const stand = <T extends HTMLElement>(node: T, spot: { x: number; y: number }, layer = spot.y): T => {
    node.style.left = `${spot.x}%`;
    node.style.top = `${spot.y}%`;
    node.style.zIndex = String(Math.round(layer * 10));
    return node;
  };

  const pick = (id: string, text = '') => {
    sfx('click');
    picked = id;
    line = text;
    for (const node of mapBox.querySelectorAll<HTMLElement>('[data-id]')) node.classList.toggle('is-picked', node.dataset.id === id);
    renderPanel();
  };

  const spotNode = (id: string, name: string, img: HTMLElement, at: { x: number; y: number }, extra: string, note: string, onClick: () => void) =>
    stand(
      el('button', {
        className: `town-spot ${extra}`,
        attrs: { type: 'button', 'data-id': id, 'aria-label': note ? `${name}, ${note}` : name },
        children: [el('span', { className: 'town-look', children: [img, el('span', { className: 'town-sign', text: name })] })],
        onClick,
      }),
      at
    );

  const decorNode = (spot: { id: string; x: number; y: number }): HTMLElement => {
    const def = DECOR_BY_ID.get(spot.id)!;
    const img = picture(townSrc.decor(spot.id), 'town-decor-img');
    if (tab !== 'decorate') {
      const still = stand(el('div', { className: 'town-decor', children: [img] }), spot);
      still.style.width = `${def.w}%`;
      return still;
    }
    const node = stand(
      el('button', {
        className: `town-decor is-movable${picked === spot.id ? ' is-picked' : ''}`,
        attrs: { type: 'button', 'data-id': spot.id, 'aria-label': `${def.name}. Arrow keys move it.` },
        children: [img],
      }),
      spot
    );
    node.style.width = `${def.w}%`;
    const now = () => opts.getSave().town.placed.find((p) => p.id === spot.id)!;
    let from = { x: 0, y: 0 };
    let to = spot;
    follow(node, {
      start: (e) => {
        from = { x: e.clientX, y: e.clientY };
        to = now();
      },
      move: (e, moved) => {
        if (moved < 6) return;
        const map = mapBox.firstElementChild!.getBoundingClientRect();
        const was = now();
        to = fitTown(spot.id, was.x + ((e.clientX - from.x) / map.width) * 100, was.y + ((e.clientY - from.y) / map.height) * 100);
        stand(node, to);
      },
      end: (_e, moved) => {
        if (moved >= 6) opts.commit(placeDecor(opts.getSave(), spot.id, to.x, to.y));
        stand(node, now());
        pick(spot.id);
      },
    });
    node.addEventListener('keydown', (e) => {
      const step = { ArrowLeft: [-3, 0], ArrowRight: [3, 0], ArrowUp: [0, -3], ArrowDown: [0, 3] }[e.key];
      if (!step) return;
      e.preventDefault();
      const was = now();
      opts.commit(placeDecor(opts.getSave(), spot.id, was.x + step[0], was.y + step[1]));
      stand(node, now());
    });
    return node;
  };

  const renderMap = (justBuilt = '') => {
    const save = opts.getSave();
    const map = el('div', { className: `town-map${tab === 'decorate' ? ' is-decorating' : ''}`, children: [picture(townSrc.map(), 'town-ground')] });
    for (const h of HOUSES) {
      const note = opts.notes[h.id] ?? '';
      const node = spotNode(h.id, h.name, picture(townSrc.house(h.id), 'town-spot-img'), h, 'is-house', note, () => {
        if (tab === 'town') opts.onOpen(h.id);
      });
      if (note) node.firstElementChild!.append(el('span', { className: 'town-note', text: note }));
      map.append(node);
    }
    for (const p of PLACES) {
      const level = levelOf(save.town, p.id);
      const node = spotNode(
        p.id,
        p.name,
        level ? picture(townSrc.place(p.id, level), 'town-spot-img') : plotArt(p.id),
        p,
        `${level ? '' : 'is-plot'}${justBuilt === p.id ? ' is-new' : ''}${picked === p.id ? ' is-picked' : ''}`,
        level ? `level ${level} of ${p.levels.length}` : 'not built yet',
        () => pick(p.id)
      );
      for (const { fx } of p.levels.slice(0, level)) {
        if (!fx) continue;
        const img = picture(townSrc.fx(fx.id), `town-fx fx-${fx.id}`);
        img.style.left = `${fx.x}%`;
        img.style.top = `${fx.y}%`;
        img.style.width = `${fx.w}%`;
        node.firstElementChild!.append(img);
      }
      map.append(node);
    }
    for (const spot of save.town.placed) map.append(decorNode(spot));

    const treat = treatOf(save, Object.values(adventureSteps(save, today)).every(Boolean), today);
    if (treat) {
      const img = stand(picture(townSrc.treat(treat.id), `town-treat${treat.y < 20 ? ' is-floating' : ''}`), treat, treat.y < 20 ? 1 : treat.y);
      img.style.width = `${treat.w}%`;
      map.append(img);
    }

    const walkers = [
      ...residentsOut(save, today).map((id) => {
        const who = RESIDENT_BY_ID.get(id)!;
        return { name: who.name, art: picture(townSrc.resident(id)), hello: `${who.name}: “${who.hello}”` };
      }),
      ...petsOut(save, getAllOwnedPets(save).map((p) => p.id), today).map((id) => {
        const { name } = getAllOwnedPets(save).find((p) => p.id === id)!;
        return { name, art: petFigure(save, id), hello: `${name} is out for a walk and happy to see you.` };
      }),
    ];
    walkers.forEach((w, i) => {
      const node = el('button', {
        className: 'town-walker',
        attrs: { type: 'button', 'aria-label': `Say hello to ${w.name}` },
        children: [el('span', { className: 'town-walk', children: [w.art] })],
        onClick: () => {
          if (tab === 'town') pick('', w.hello);
        },
      });
      node.style.setProperty('--walk-delay', `${-i * 2.3}s`);
      map.append(stand(node, WALKS[i]));
    });
    mapBox.replaceChildren(map);
  };

  const placePanel = (id: string): Array<HTMLElement | null> => {
    const save = opts.getSave();
    const place = PLACE_BY_ID.get(id)!;
    const level = levelOf(save.town, id);
    const next = nextLevel(save.town, id);
    return [
      el('h2', { text: place.name }),
      el('p', { className: 'pets-muted', text: level ? `Now: ${place.levels[level - 1].name} (${level} of ${place.levels.length})` : 'An empty plot, ready for you.' }),
      line ? el('p', { className: 'town-line', text: line, attrs: { role: 'status' } }) : null,
      next
        ? el('div', {
            className: 'town-next',
            children: [
              picture(townSrc.place(id, level + 1), 'town-preview'),
              el('div', { children: [el('h3', { text: next.name }), el('p', { text: next.brings })] }),
            ],
          })
        : el('div', { className: 'town-next', children: [picture(townSrc.place(id, level), 'town-preview'), el('p', { text: 'All finished. It looks wonderful!' })] }),
      next
        ? button(
            `${level ? 'Grow' : 'Build'} for ${next.price} coins`,
            () =>
              confirmBuy({
                title: `${level ? 'Grow' : 'Build'}: ${next.name}?`,
                price: next.price,
                coins: opts.getSave().coins,
                onBuy: () => {
                  const built = buildPlace(opts.getSave(), id, level + 1);
                  if (!built) return;
                  opts.commit(built);
                  sfx('levelUp');
                  line = `${next.name}: done! ${next.brings}${next.decor ? ' Look under Decorate.' : ''}`;
                  render(id);
                },
              }),
            'pets-btn-primary',
            save.coins < next.price
          )
        : null,
      next && save.coins < next.price ? el('p', { className: 'pets-muted', text: `You have ${save.coins} ${save.coins === 1 ? 'coin' : 'coins'}. The plot will wait for you.` }) : null,
    ];
  };

  const welcomePanel = (): Array<HTMLElement | null> => {
    const save = opts.getSave();
    const built = PLACES.filter((p) => levelOf(save.town, p.id) > 0).length;
    const treat = treatOf(save, Object.values(adventureSteps(save, today)).every(Boolean), today);
    return [
      el('h2', { text: `${kidName(save.heroId)}’s Town` }),
      el('p', { className: 'town-line', text: (!picked && line) || 'Tap a house to go in. Tap a plot to see what you can build.', attrs: { role: 'status' } }),
      treat ? el('p', { text: treat.text }) : null,
      built ? el('p', { className: 'pets-muted', text: built === 1 ? 'You have built 1 place.' : `You have built ${built} places.` }) : null,
    ];
  };

  const isPlaced = (id: string) => opts.getSave().town.placed.some((p) => p.id === id);

  const decorInfo = (): Array<HTMLElement | null> => {
    const owned = decorOf(opts.getSave().town);
    const def = DECOR_BY_ID.get(picked);
    return [
      el('h2', { text: 'Decorate' }),
      el('p', {
        className: 'town-line',
        attrs: { role: 'status' },
        text: !owned.length ? 'These pieces come with the places you build. Tap one to see its place.' : def ? `${def.name}: drag it where you like.` : 'Tap a piece to put it in town. Then drag it around.',
      }),
      def && isPlaced(picked)
        ? button('Put it away', () => {
            opts.commit(putDecorAway(opts.getSave(), picked));
            sfx('click');
            picked = '';
            render();
          }, 'pets-btn-back')
        : null,
    ];
  };

  const decorShelf = (): HTMLElement[] => {
    const { town } = opts.getSave();
    const owned = decorOf(town);
    const card = (id: string, note: string, extra: string, onClick: () => void) =>
      el('button', {
        className: `pet-shelf-card${extra}`,
        attrs: { type: 'button' },
        children: [picture(townSrc.decor(id), 'pet-room-thumb'), el('strong', { text: DECOR_BY_ID.get(id)!.name }), el('span', { className: 'pets-muted', text: note })],
        onClick: () => {
          sfx('click');
          onClick();
          render();
        },
      });
    return [
      el('div', {
        className: 'town-shelf',
        children: [
          ...owned.map((id) =>
            card(id, isPlaced(id) ? 'In town' : 'On the shelf', picked === id ? ' is-selected' : '', () => {
              picked = id;
              // New pieces start in the open middle of the town, a little apart from each other
              if (!isPlaced(id)) opts.commit(placeDecor(opts.getSave(), id, 44 + (town.placed.length % 4) * 4, 60 + (town.placed.length % 3) * 3));
            })
          ),
          // Not hers yet: what it looks like and where it comes from. A tap shows that place.
          ...DECOR.filter((d) => !owned.includes(d.id)).map((d) => {
            const place = PLACES.find((p) => p.levels.some((l) => l.decor === d.id))!;
            const level = place.levels.find((l) => l.decor === d.id)!;
            return card(d.id, `Comes with the ${level.name} (${place.name})`, ' is-later', () => {
              tab = 'town';
              picked = place.id;
              line = `${d.name}: comes free with the ${level.name}.`;
            });
          }),
        ],
      }),
    ];
  };

  const renderPanel = () => {
    const fill = (node: HTMLElement, parts: Array<HTMLElement | null>) => {
      node.replaceChildren(...parts.filter((n) => n !== null));
      node.hidden = !parts.length;
    };
    fill(info, tab === 'decorate' ? decorInfo() : welcomePanel());
    fill(panel, tab === 'decorate' ? decorShelf() : picked ? placePanel(picked) : []);
    info.classList.toggle('is-under', tab === 'town' && Boolean(picked));
  };

  const entryArt = (entry: CollectionEntry): HTMLElement => {
    const save = opts.getSave();
    if (section === 'monsters' || section === 'pets') return petFigure(save, entry.id, save.pets.growth[entry.id] ? {} : { stage: 'young' });
    if (section === 'places') return picture(townSrc.place(entry.id, Math.max(1, levelOf(save.town, entry.id))), 'town-card-img');
    if (section === 'books') {
      const book = BOOKS.find((b) => b.id === entry.id)!;
      const cover = el('span', { className: 'town-card-book', text: book.emoji, attrs: { 'aria-hidden': 'true' } });
      cover.style.background = book.colors[0];
      return cover;
    }
    const recipe = CRAFT_RECIPES.find((r) => r.id === entry.id)!;
    const src = recipe.wearableItemId ? itemArtUrl(recipe.wearableItemId) ?? cosmeticArtUrl(recipe.wearableItemId) : null;
    return src ? picture(src, 'town-card-img') : el('span', { className: 'town-card-mark', text: recipe.emoji, attrs: { 'aria-hidden': 'true' } });
  };

  const collection = (): HTMLElement => {
    const all = collectionOf(opts.getSave());
    return el('section', {
      className: 'town-book crayon-frame',
      children: [
        el('div', {
          className: 'town-sections',
          children: SECTIONS.map((s) => {
            const b = button(`${s.label} ${all[s.id].filter((e) => e.found).length} of ${all[s.id].length}`, () => {
              sfx('click');
              section = s.id;
              render();
            }, section === s.id ? 'is-selected' : '');
            b.setAttribute('aria-pressed', String(section === s.id));
            return b;
          }),
        }),
        el('div', {
          className: 'pets-grid',
          children: all[section].map((e) =>
            el('div', {
              className: `pets-pet-card town-card${e.found ? '' : ' is-unknown'}`,
              children: [entryArt(e), el('strong', { text: e.name }), e.found ? null : el('span', { className: 'pets-muted', text: e.how })],
            })
          ),
        }),
      ],
    });
  };

  // Full address: town.css reads it, and in the built site that file sits in another folder
  root.style.setProperty('--town-sea', `url(${new URL(townSrc.sea(), document.baseURI).href})`);

  const render = (justBuilt = '') => {
    const save = opts.getSave();
    root.classList.toggle('is-calm', save.reducedMotion);
    const header = el('header', {
      className: 'pets-topbar crayon-frame',
      children: [
        button('← Back', () => {
          sfx('click');
          opts.onBack();
        }, 'pets-btn-back'),
        el('h1', { className: 'pets-hidden', text: `${kidName(save.heroId)}’s Town` }),
        el('div', {
          className: 'pets-tabs town-tabs',
          children: TABS.map((t) =>
            el('button', {
              className: `pets-tab-btn${tab === t.id ? ' is-selected' : ''}`,
              text: t.label,
              attrs: { type: 'button', 'aria-pressed': String(tab === t.id) },
              onClick: () => {
                sfx('click');
                tab = t.id;
                picked = '';
                line = '';
                render();
              },
            })
          ),
        }),
        el('span', {
          className: 'pets-pill',
          attrs: { 'aria-label': `${save.coins} ${save.coins === 1 ? 'coin' : 'coins'}` },
          children: [el('img', { attrs: { src: './assets/items/coin.png', alt: '' } }), String(save.coins)],
        }),
      ],
    });
    if (tab !== 'collection') {
      renderMap(justBuilt);
      renderPanel();
    }
    const body = tab === 'collection' ? collection() : el('div', { className: 'town-main crayon-frame', children: [info, mapBox, panel] });
    root.replaceChildren(el('div', { className: 'pets-shell town-shell', children: [header, body] }));
  };

  // Works made before the town existed are kept in the Collection from now on, also after they are sold
  const remembered = rememberWorks(opts.getSave());
  if (remembered !== opts.getSave()) opts.commit(remembered);
  render();
  return root;
}
