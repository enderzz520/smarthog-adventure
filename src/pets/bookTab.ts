import { getAllOwnedPets, NAMED_FUSIONS } from '../economy/pets';
import { ITEM_BY_ID } from '../rewards';
import { el } from '../ui/dom';
import { petFigure, petLook, propArt } from './art.ts';
import { careOf, GROW_DAYS, heartsOf, speciesOf, stageOf, traitOf } from './care.ts';
import type { PetCtx } from './context.ts';
import { FOOD_BY_ID, FRIEND_STEPS, ROOM_ITEM_BY_ID, HABITATS, helpText, SKILLS, STAGE_NAMES, TRAITS } from './data.ts';
import { describeEvent } from './diary.ts';
import { PET_STAGES } from './frames.ts';

const HOW_TO_MEET = (id: string): string => {
  const item = ITEM_BY_ID.get(id);
  if (id.startsWith('pet_fuse_')) return 'Mix two friends';
  if (item && item.price > 0) return 'In the Style Studio';
  return id === 'pet_wood_owl' ? 'Make it in the Factory' : 'Win island stages';
};

const niceDate = (key: string) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' });
};

export function createBookTab(ctx: PetCtx) {
  let openId = '';

  const page = (id: string): HTMLElement => {
    const save = ctx.getSave();
    const pet = getAllOwnedPets(save).find((p) => p.id === id)!;
    const care = careOf(save, id);
    const species = speciesOf(id, save.pets);
    const reached = PET_STAGES.indexOf(stageOf(care));
    const diary = save.pets.diary.filter((e) => e.pet === id);
    const loves = care.tasted.filter((f) => diary.some((e) => e.what === `loves:${f}`)).map((f) => FOOD_BY_ID.get(f)!.name);
    const game = diary.find((e) => e.what.startsWith('game:'))?.what;
    const spotFound = save.pets.home.items.includes(species.spot);
    const fact = (label: string, value: string) => el('li', { children: [el('span', { text: label }), el('strong', { text: value })] });
    return el('section', {
      className: 'pets-card crayon-frame pet-page',
      children: [
        el('div', {
          className: 'pet-page-top',
          children: [
            el('button', { className: 'pets-btn pets-btn-back', text: 'All pets', attrs: { type: 'button' }, onClick: () => { ctx.sfx('click'); openId = ''; ctx.render(); } }),
            el('h2', { text: pet.name === pet.species ? pet.name : `${pet.name} the ${pet.species}` }),
          ],
        }),
        el('div', {
          className: 'pet-stages',
          children: PET_STAGES.map((stage, i) =>
            el('figure', {
              children: [petFigure(save, id, { stage }), el('figcaption', { text: i > reached && stage !== 'baby' ? `${STAGE_NAMES[stage]}, after ${GROW_DAYS[stage]} days` : STAGE_NAMES[stage] })],
            })
          ),
        }),
        el('p', { className: 'pet-help', text: helpText(species.skills) }),
        el('p', { text: species.about }),
        el('ul', {
          className: 'pet-facts',
          children: [
            fact('Trick on runs', species.skills.map((id) => SKILLS.find((s) => s.id === id)!.name).join(' or ')),
            fact('Favourite food', loves.length ? loves.join(', ') : 'Try different foods'),
            fact('Favourite game', game ? (game === 'game:fetch' ? 'Throw the ball' : 'Hide and find') : 'Play both to find out'),
            fact('Favourite spot', spotFound ? ROOM_ITEM_BY_ID.get(species.spot)!.name : 'Something for the room'),
            fact('Character', stageOf(care) === 'grown' ? TRAITS[traitOf(care, species.nature)].name : 'Shows when grown up'),
            fact('Days together', String(care.growth)),
          ],
        }),
        el('h3', { text: 'Friendship' }),
        el('ol', {
          className: 'pet-steps',
          children: FRIEND_STEPS.map((step) => {
            const open = heartsOf(save.pets.growth[id]?.bond ?? 0) >= step.hearts;
            return el('li', {
              className: open ? 'is-open' : '',
              children: [propArt(open ? 'heart' : 'heart_off', 'pet-heart'), el('strong', { text: step.name }), el('span', { text: step.about.replace('{name}', pet.name) })],
            });
          }),
        }),
        el('h3', { text: 'Diary' }),
        diary.length
          ? el('ol', {
              className: 'pet-diary',
              children: [...diary].reverse().map((e) =>
                el('li', { children: [el('time', { text: e.date ? niceDate(e.date) : 'Long ago' }), el('span', { text: describeEvent(e.what, pet.name) })] })
              ),
            })
          : el('p', { className: 'pets-muted', text: 'The first page is still empty. Visit this pet under Care.' }),
      ],
    });
  };

  return {
    reset: () => {
      openId = '';
    },
    view: (): HTMLElement => {
      if (openId) return page(openId);
      const save = ctx.getSave();
      const owned = getAllOwnedPets(save);
      const friend = (pet: (typeof owned)[number]) =>
        el('button', {
          className: 'pet-spot',
          attrs: { type: 'button' },
          children: [petFigure(save, pet.id), el('span', { className: 'pet-tag', children: [el('strong', { text: pet.name }), el('span', { text: STAGE_NAMES[stageOf(careOf(save, pet.id))] })] })],
          onClick: () => { ctx.sfx('click'); openId = pet.id; ctx.render(); },
        });
      /** Not met yet: a pencil shadow. No name and no trick, only where to look. */
      const shadow = (id: string) => {
        const shape = el('span', { className: 'pet-shadow', attrs: { 'aria-hidden': 'true' } });
        shape.style.setProperty('--shape', `url(${new URL(petLook(save, id, 'young', 'idle').src, document.baseURI).href})`);
        return el('div', {
          className: 'pet-spot',
          children: [shape, el('span', { className: 'pet-tag', children: [el('strong', { text: '?', attrs: { 'aria-label': 'A pet you have not met' } }), el('span', { text: HOW_TO_MEET(id) })] })],
        });
      };
      const mixed = owned.filter((p) => p.id.startsWith('pet_fuse_')).map((p) => p.id);
      const homes = [...HABITATS, { name: 'Mixed Friends Meadow', art: 'home-meadow', pets: [...new Set([...NAMED_FUSIONS.map((f) => f.id), ...mixed])] }];
      return el('section', {
        className: 'pet-book',
        children: [
          el('p', {
            className: 'pet-book-note',
            text: `You have met ${owned.length} ${owned.length === 1 ? 'friend' : 'friends'}. ${owned.length ? 'Tap one to read about it.' : 'The shadows are pets you can meet.'} Food here is only for the game: wild animals find their own.`,
          }),
          ...homes.map((home) => {
            const node = el('section', {
              className: 'pet-habitat crayon-frame',
              children: [
                el('h2', { className: 'pet-tag', text: home.name }),
                el('div', {
                  className: 'pet-spots',
                  children: home.pets.map((id) => {
                    const pet = owned.find((p) => p.id === id);
                    return pet ? friend(pet) : shadow(id);
                  }),
                }),
              ],
            });
            node.style.backgroundImage = `url(./assets/art/bg/${home.art}.webp)`;
            node.style.flexGrow = String(home.pets.length);
            node.style.flexBasis = `${Math.min(home.pets.length, 6) * 150}px`;
            return node;
          }),
        ],
      });
    },
  };
}
