import './pets.css';
import { playSfx, stopSpeech } from '../audio';
import { petFigure } from '../pets/art.ts';
import { createBookTab } from '../pets/bookTab.ts';
import { speciesOf } from '../pets/care.ts';
import { createCareTab } from '../pets/careTab.ts';
import type { PetCtx } from '../pets/context.ts';
import { SKILLS } from '../pets/data.ts';
import { createRoomTab } from '../pets/roomTab.ts';
import { createTrainingTab } from '../pets/trainingTab.ts';
import type { QuestionItem, SaveState } from '../types';
import { artText, drawnEl as el } from '../ui/dom';
import {
  equipPet,
  FUSION_COIN_COST,
  fusePets,
  getAllOwnedPets,
  MAX_FUSED_PETS,
  NAMED_FUSIONS,
  petArtUrl,
  previewFusion,
  type FusionPayWith,
  type OwnedPetView,
} from './pets';

type PetsTab = 'care' | 'train' | 'room' | 'book' | 'fusion';

const COPY = {
  title: 'Pet Sanctuary',
  back: 'Back',
  emptyTitle: 'Your pet home is waiting!',
  emptyBody:
    'Beat Stage 1 to tame your first Fog Puff, visit Style Studio to meet a shop buddy, or craft the Carved Wood Owl in the Factory.',
  parentA: 'Parent A',
  parentB: 'Parent B',
  pickParents: 'Pick two different owned pets.',
  spiritBond: '💖 Spirit Bond: Both parent pets stay safe in your home!',
  payCoins: `🪙 ${FUSION_COIN_COST} Coins`,
  payMats: '💎 1 Crystal + 🍯 1 Honey',
  fuse: '✨ Fuse Pets!',
  fusedCap: `Fusion home is full (${MAX_FUSED_PETS}).`,
  recipes: 'Legendary Fusion Recipes',
  discovered: 'Discovered',
  hint: 'Hint',
  hatchTitle: 'A new friend hatched!',
  equipNew: 'Equip New Friend!',
  needCoins: 'Need more coins.',
  needMats: 'Need 1 Crystal and 1 Honey.',
  fusedOk: 'Spirit Bond complete. Both parents stayed home.',
  inheritXp: 'Inherited XP',
};

function artNode(pet: Pick<OwnedPetView, 'id' | 'name' | 'emoji' | 'fused'>, large = false): HTMLElement {
  const url = petArtUrl(pet.id, pet.fused);
  if (url) {
    return el('img', {
      className: `pets-art${large ? ' pets-art-lg' : ''}`,
      attrs: { src: url, alt: pet.name, decoding: 'async' },
    });
  }
  return el('div', {
    className: 'pets-emoji-fallback',
    text: pet.emoji,
    attrs: { 'aria-hidden': 'true' },
  });
}

export function renderPetsScreen(opts: {
  getSave: () => SaveState;
  commit: (next: SaveState) => void;
  heroName: string;
  /** Three questions for a training lesson, picked for this hero */
  pickQuestions: () => Promise<QuestionItem[]>;
  recordLesson: (questions: QuestionItem[], right: boolean[]) => void;
  onBack: () => void;
}): { element: HTMLElement; cleanup: () => void } {
  const ac = new AbortController();
  let activeTab: PetsTab = 'care';
  const timers = new Set<number>();
  let selectedPetId = '';
  let parentA = '';
  let parentB = '';
  let payWith: FusionPayWith = 'coins';
  let toastText = '';
  let toastTone: 'info' | 'good' | 'warn' = 'info';
  let hatchedId = '';

  const root = el('main', { className: 'screen pets-screen' });

  const on = (target: HTMLElement, type: string, handler: EventListener) => {
    target.addEventListener(type, handler, { signal: ac.signal });
  };

  const setNotice = (text: string, tone: 'info' | 'good' | 'warn' = 'good') => {
    toastText = text;
    toastTone = tone;
  };

  const clickSfx = () => playSfx('click', opts.getSave().muted);

  const renderFusion = (save: SaveState): HTMLElement => {
    const pets = getAllOwnedPets(save);
    const pickGrid = (slot: 'a' | 'b') =>
      el('div', {
        className: 'pets-pick-grid',
        children: pets.map((pet) => {
          const selected = slot === 'a' ? parentA === pet.id : parentB === pet.id;
          const card = el('button', {
            className: `pets-pet-card${selected ? ' is-selected' : ''}`,
            attrs: { type: 'button' },
            children: [artNode(pet), el('span', { text: pet.name })],
          });
          on(card, 'click', () => {
            clickSfx();
            if (slot === 'a') parentA = pet.id;
            else parentB = pet.id;
            hatchedId = '';
            render();
          });
          return card;
        }),
      });

    const preview = parentA && parentB ? previewFusion(save, parentA, parentB) : null;
    const xpA = save.pets.growth[parentA]?.xp ?? 0;
    const xpB = save.pets.growth[parentB]?.xp ?? 0;
    const inherit = Math.round(Math.max(xpA, xpB) * 0.5);
    const already = preview ? save.pets.fused.some((f) => f.id === preview.id) : false;
    const full = save.pets.fused.length >= MAX_FUSED_PETS;
    const canPay =
      payWith === 'coins'
        ? save.coins >= FUSION_COIN_COST
        : (save.factory.materials.crystal ?? 0) >= 1 && (save.factory.materials.honey ?? 0) >= 1;

    const payCoins = el('button', {
      className: `pets-btn${payWith === 'coins' ? ' is-selected' : ''}`,
      children: [artText(COPY.payCoins)],
      attrs: { type: 'button' },
    });
    const payMats = el('button', {
      className: `pets-btn${payWith === 'materials' ? ' is-selected' : ''}`,
      text: COPY.payMats,
      attrs: { type: 'button' },
    });
    on(payCoins, 'click', () => {
      clickSfx();
      payWith = 'coins';
      render();
    });
    on(payMats, 'click', () => {
      clickSfx();
      payWith = 'materials';
      render();
    });

    const fuseBtn = el('button', {
      className: 'pets-btn pets-btn-primary',
      text: COPY.fuse,
      attrs: { type: 'button' },
    });
    if (!preview || already || full || !canPay) fuseBtn.setAttribute('disabled', 'true');
    on(fuseBtn, 'click', () => {
      const res = fusePets(opts.getSave(), parentA, parentB, payWith);
      if (!res) {
        const cur = opts.getSave();
        if (cur.pets.fused.length >= MAX_FUSED_PETS) setNotice(COPY.fusedCap, 'warn');
        else if (payWith === 'coins') setNotice(COPY.needCoins, 'warn');
        else setNotice(COPY.needMats, 'warn');
        render();
        return;
      }
      playSfx('victory', opts.getSave().muted);
      opts.commit(res.save);
      hatchedId = res.fused.id;
      setNotice(COPY.fusedOk, 'good');
      render();
    });

    const previewCard = preview
      ? el('section', {
          className: 'pets-card crayon-frame',
          children: [
            el('div', {
              className: 'pets-preview-main',
              children: [
                artNode({ id: preview.id, name: preview.name, emoji: preview.emoji, fused: preview }, true),
                el('div', {
                  children: [
                    el('h2', { text: `${preview.emoji} ${preview.name}` }),
                    el('p', {
                      className: 'pets-muted pets-small',
                      text: findNamedLabel(preview.id),
                    }),
                    el('p', {
                      className: 'pets-small',
                      text: `On runs: ${speciesOf(preview.id, { fused: [preview] }).skills.map((id) => SKILLS.find((s) => s.id === id)!.name).join(' or ')}. Starts as a baby.`,
                    }),
                    el('p', { className: 'pets-small', text: `${COPY.inheritXp}: ${inherit}` }),
                    el('p', { className: 'pets-small', text: COPY.spiritBond }),
                  ],
                }),
              ],
            }),
            already ? el('p', { className: 'pets-muted', text: 'This fusion is already in your home.' }) : null,
            full ? el('p', { className: 'pets-muted', text: COPY.fusedCap }) : null,
          ],
        })
      : el('section', {
          className: 'pets-empty crayon-frame',
          children: [el('p', { className: 'pets-muted', text: COPY.pickParents })],
        });

    const hatched = hatchedId ? save.pets.fused.find((f) => f.id === hatchedId) : undefined;
    const banner = hatched
      ? el('section', {
          className: 'pets-banner crayon-frame',
          children: [
            el('h2', { text: COPY.hatchTitle }),
            el('p', { text: `${hatched.emoji} ${hatched.name}` }),
            (() => {
              const btn = el('button', {
                className: 'pets-btn pets-btn-accent',
                text: COPY.equipNew,
                attrs: { type: 'button' },
              });
              on(btn, 'click', () => {
                clickSfx();
                const cur = opts.getSave();
                const next = equipPet(cur, hatched.id);
                opts.commit(next.equipped.pet === hatched.id ? next : { ...next, equipped: { ...next.equipped, pet: hatched.id } });
                selectedPetId = hatched.id;
                activeTab = 'care';
                ctx.select(hatched.id);
              });
              return btn;
            })(),
          ],
        })
      : null;

    const recipes = el('div', {
      className: 'pets-recipe-grid',
      children: NAMED_FUSIONS.map((recipe) => {
        const found = save.pets.fused.some((f) => f.id === recipe.id);
        const parentNames = recipe.parents
          .map((id) => pets.find((p) => p.id === id)?.name ?? ITEM_NAME(id))
          .join(' + ');
        return el('div', {
          className: `pets-recipe${found ? ' is-found' : ''}`,
          children: [
            el('span', { text: found ? `${recipe.emoji} ${recipe.name}` : '❔ Mystery Fusion' }),
            el('span', {
              className: 'pets-muted pets-small',
              text: found ? COPY.discovered : `${COPY.hint}: ${parentNames}`,
            }),
          ],
        });
      }),
    });

    return el('div', {
      className: 'pets-fusion',
      children: [
        el('section', {
          className: 'pets-card crayon-frame',
          children: [el('h2', { text: COPY.parentA }), pickGrid('a')],
        }),
        el('section', {
          className: 'pets-card crayon-frame',
          children: [el('h2', { text: COPY.parentB }), pickGrid('b')],
        }),
        previewCard,
        el('div', { className: 'pets-pay-row', children: [payCoins, payMats, fuseBtn] }),
        banner,
        el('section', {
          className: 'pets-card crayon-frame',
          children: [el('h2', { text: COPY.recipes }), recipes],
        }),
      ],
    });
  };

  const ctx: PetCtx = {
    getSave: opts.getSave,
    commit: opts.commit,
    petId: () => selectedPetId,
    petName: () => getAllOwnedPets(opts.getSave()).find((p) => p.id === selectedPetId)?.name ?? '',
    select: (id) => {
      selectedPetId = id;
      care.greet();
      render();
    },
    render: () => render(),
    later: (ms, run) => {
      const timer = window.setTimeout(() => {
        timers.delete(timer);
        run();
      }, ms);
      timers.add(timer);
    },
    say: (text) => {
      const line = root.querySelector('.pet-line');
      if (line && line.textContent !== text) line.textContent = text;
    },
    sfx: (kind) => playSfx(kind, opts.getSave().muted),
    calm: () => opts.getSave().reducedMotion,
    pickQuestions: opts.pickQuestions,
    recordLesson: opts.recordLesson,
  };
  const care = createCareTab(ctx);
  const training = createTrainingTab(ctx);
  const room = createRoomTab(ctx);
  const book = createBookTab(ctx);
  const stopTimers = () => {
    for (const timer of timers) window.clearTimeout(timer);
    timers.clear();
  };

  const TABS: Array<{ id: PetsTab; label: string; view: () => HTMLElement }> = [
    { id: 'care', label: 'Care', view: care.view },
    { id: 'train', label: 'Training', view: training.view },
    { id: 'room', label: 'Room', view: room.view },
    { id: 'book', label: 'Pet Book', view: book.view },
    { id: 'fusion', label: 'Fusion Lab', view: () => renderFusion(opts.getSave()) },
  ];

  const render = () => {
    stopTimers();
    stopSpeech();
    const save = opts.getSave();
    root.classList.toggle('is-calm', Boolean(save.reducedMotion));
    const pets = getAllOwnedPets(save);
    const button = (className: string, text: string, onClick: () => void, attrs: Record<string, string> = {}) =>
      el('button', { className, text, attrs: { type: 'button', ...attrs }, onClick });

    const header = el('header', {
      className: 'pets-topbar crayon-frame',
      children: [
        button('pets-btn pets-btn-back', COPY.back, () => {
          clickSfx();
          opts.onBack();
        }),
        el('h1', { className: 'pets-hidden', text: `${COPY.title}, ${opts.heroName}` }),
        el('div', {
          className: 'pets-tabs',
          attrs: { role: 'tablist', 'aria-label': COPY.title },
          children: TABS.map((tab) =>
            button(
              `pets-tab-btn${activeTab === tab.id ? ' is-selected' : ''}`,
              tab.label,
              () => {
                clickSfx();
                activeTab = tab.id;
                toastText = '';
                for (const part of [care, training, room, book]) part.reset();
                render();
              },
              { role: 'tab', 'aria-selected': String(activeTab === tab.id) }
            )
          ),
        }),
        el('span', {
          className: 'pets-pill',
          attrs: { 'aria-label': `${save.coins} ${save.coins === 1 ? 'coin' : 'coins'}` },
          children: [el('img', { attrs: { src: './assets/items/coin.png', alt: '' } }), String(save.coins)],
        }),
      ],
    });

    const toastNode = toastText
      ? el('div', {
          className: `pets-toast is-${toastTone}`,
          text: toastText,
          attrs: { role: 'status', 'aria-live': 'polite' },
        })
      : null;

    const needsPet = activeTab === 'care' || activeTab === 'train';
    const body =
      needsPet && !pets.length
        ? el('section', {
            className: 'pets-empty crayon-frame',
            children: [el('h2', { text: COPY.emptyTitle }), el('p', { className: 'pets-muted', text: COPY.emptyBody })],
          })
        : TABS.find((tab) => tab.id === activeTab)!.view();
    const strip =
      needsPet && pets.length > 1 && !(activeTab === 'care' ? care : training).busy()
        ? el('nav', {
            className: 'pet-strip',
            attrs: { 'aria-label': 'Choose a pet' },
            children: pets.map((pet) =>
              el('button', {
                className: `pet-chip${pet.id === selectedPetId ? ' is-selected' : ''}`,
                attrs: { type: 'button', 'aria-pressed': String(pet.id === selectedPetId) },
                children: [petFigure(save, pet.id), el('span', { text: pet.name })],
                onClick: () => {
                  if (pet.id === selectedPetId) return;
                  clickSfx();
                  for (const part of [care, training]) part.reset();
                  ctx.select(pet.id);
                },
              })
            ),
          })
        : null;
    const scrolled = root.querySelector('.pet-strip')?.scrollLeft ?? 0;
    const shelfAt = root.querySelector('.pet-shelf')?.scrollTop ?? 0;
    root.replaceChildren(el('div', { className: 'pets-shell', children: [header, toastNode, body, strip] }));
    if (strip) strip.scrollLeft = scrolled;
    const shelf = root.querySelector('.pet-shelf');
    if (shelf) shelf.scrollTop = shelfAt;
  };

  const firstPets = getAllOwnedPets(opts.getSave());
  selectedPetId = (firstPets.find((p) => p.id === opts.getSave().equipped.pet) ?? firstPets[0])?.id ?? '';
  if (selectedPetId) care.greet();
  render();

  return {
    element: root,
    cleanup: () => {
      stopTimers();
      stopSpeech();
      ac.abort();
    },
  };
}

function findNamedLabel(id: string): string {
  return NAMED_FUSIONS.some((r) => r.id === id) ? 'Named Legendary Fusion' : 'Wildcard Hybrid Fusion';
}

function ITEM_NAME(id: string): string {
  const named: Record<string, string> = {
    pet_wombat: 'Wombat',
    pet_koala: 'Koala',
    pet_joey: 'Joey',
    pet_platypus: 'Platypus',
    pet_kookaburra: 'Kookaburra',
    pet_quokka: 'Quokka',
    pet_wood_owl: 'Carved Wood Owl',
    pet_boss_cloud_dragon: 'Cloud-Dragon',
    pet_boss_storm_king: 'Storm King',
  };
  return named[id] ?? id;
}
