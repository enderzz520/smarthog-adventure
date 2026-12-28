import './pets.css';
import { playSfx, stopSpeech } from '../audio';
import { petFigure } from '../pets/art.ts';
import { createBookTab } from '../pets/bookTab.ts';
import { speciesOf } from '../pets/care.ts';
import { createCareTab } from '../pets/careTab.ts';
import type { PetCtx } from '../pets/context.ts';
import { helpText } from '../pets/data.ts';
import { createRoomTab } from '../pets/roomTab.ts';
import { createTrainingTab } from '../pets/trainingTab.ts';
import type { QuestionItem, SaveState } from '../types';
import { confirmBuy } from '../ui/dialogs';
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
  back: '← Back',
  emptyTitle: 'Your pet home is waiting!',
  emptyBody: 'Win Stage 1 and a new friend comes home with you.',
  mixTitle: 'Mix two friends',
  mixNoPet: 'Two friends together can make a brand new one. Meet your first friends in Stage 1.',
  mixOnePet: 'You need one more friend to mix. Win Stage 1 and a new one comes home with you.',
  meetFirst: 'Play Stage 1 to meet a pet',
  meetNext: 'Play Stage 1 to meet a new friend',
  parentA: 'Friend 1',
  parentB: 'Friend 2',
  pickParents: 'Pick two different friends. Then you can see who they make together.',
  spiritBond: '💖 Both friends stay with you!',
  payCoins: `🪙 ${FUSION_COIN_COST} Coins`,
  payMats: '💎 1 Crystal + 🍯 1 Honey',
  fuse: '✨ Mix them!',
  fuseFirst: 'Pick two friends first',
  fusedCap: `Your home is full of mixed friends (${MAX_FUSED_PETS}).`,
  recipes: 'Secret mixes',
  discovered: 'You made this one!',
  hint: 'Try',
  hatchTitle: 'A new friend hatched!',
  equipNew: 'Take my new friend along!',
  needCoins: 'Need more coins.',
  needMats: 'Need 1 Crystal and 1 Honey.',
  fusedOk: 'It worked! Both friends are still with you.',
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
  /** Straight into Stage 1, where the first pets are */
  onMeetPet: () => void;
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

  const emptyView = (title: string, body: string, action: string, friend?: string): HTMLElement =>
    el('section', {
      className: 'pets-empty crayon-frame',
      children: [
        el('div', {
          className: 'pets-empty-art',
          children: [
            friend ? petFigure(opts.getSave(), friend) : null,
            el('img', { className: 'pets-eggs', attrs: { src: './assets/pencil/pets/eggs.webp', alt: 'Three eggs in a nest' } }),
          ],
        }),
        el('div', {
          className: 'pets-empty-note',
          children: [
            el('h2', { text: title }),
            el('p', { text: body }),
            el('button', { className: 'pets-btn pets-btn-primary', text: action, attrs: { type: 'button' }, onClick: () => { clickSfx(); opts.onMeetPet(); } }),
          ],
        }),
      ],
    });

  const renderFusion = (save: SaveState): HTMLElement => {
    const pets = getAllOwnedPets(save);
    if (pets.length < 2) return emptyView(COPY.mixTitle, pets.length ? COPY.mixOnePet : COPY.mixNoPet, pets.length ? COPY.meetNext : COPY.meetFirst, pets[0]?.id);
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
      text: !preview ? COPY.fuseFirst : already || full || canPay ? COPY.fuse : payWith === 'coins' ? COPY.needCoins : COPY.needMats,
      attrs: { type: 'button' },
    });
    if (!preview || already || full || !canPay) fuseBtn.setAttribute('disabled', 'true');
    const fuse = () => {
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
    };
    on(fuseBtn, 'click', () => {
      if (payWith !== 'coins' || !preview) return fuse();
      confirmBuy({ title: `Mix: ${preview.name}?`, price: FUSION_COIN_COST, coins: opts.getSave().coins, onBuy: fuse });
    });

    const previewCard = preview
      ? el('section', {
          className: 'pets-card is-result crayon-frame',
          children: [
            el('div', {
              className: 'pets-preview-main',
              children: [
                artNode({ id: preview.id, name: preview.name, emoji: preview.emoji, fused: preview }, true),
                el('div', {
                  children: [
                    el('h2', { text: `${preview.emoji} ${preview.name}` }),
                    el('p', {
                      className: 'pets-muted',
                      text: findNamedLabel(preview.id),
                    }),
                    el('p', { text: `${helpText(speciesOf(preview.id, { fused: [preview] }).skills)} It starts as a baby.` }),
                    inherit ? el('p', { text: `It learns ${inherit} XP from its friends.` }) : null,
                    el('p', { text: COPY.spiritBond }),
                  ],
                }),
              ],
            }),
            already ? el('p', { className: 'pets-muted', text: 'This friend already lives with you. Try another pair.' }) : null,
            full ? el('p', { className: 'pets-muted', text: COPY.fusedCap }) : null,
          ],
        })
      : el('section', {
          className: 'pets-card is-result crayon-frame',
          children: [el('h2', { text: COPY.mixTitle }), el('p', { text: COPY.pickParents })],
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
          .map((id) => pets.find((p) => p.id === id)?.name ?? `${ITEM_NAME(id)} (not met yet)`)
          .join(' + ');
        return el('div', {
          className: `pets-recipe${found ? ' is-found' : ''}`,
          children: [
            el('span', { text: found ? `${recipe.emoji} ${recipe.name}` : '❔ Secret friend' }),
            el('span', {
              className: 'pets-muted',
              text: found ? COPY.discovered : `${COPY.hint}: ${parentNames}`,
            }),
          ],
        });
      }),
    });

    return el('div', {
      className: 'pets-fusion',
      children: [
        el('div', {
          className: 'pets-pair',
          children: [
            el('section', { className: 'pets-card is-one crayon-frame', children: [el('h2', { text: COPY.parentA }), pickGrid('a')] }),
            el('section', { className: 'pets-card is-two crayon-frame', children: [el('h2', { text: COPY.parentB }), pickGrid('b')] }),
          ],
        }),
        previewCard,
        el('div', { className: 'pets-pay-row', children: [payCoins, payMats, fuseBtn] }),
        banner,
        el('section', {
          className: 'pets-card is-secret crayon-frame',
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
    paintCoins: () => {
      root.querySelector('.pets-pill')?.replaceWith(coinPill());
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

  const coinPill = () => {
    const { coins } = opts.getSave();
    return el('span', {
      className: 'pets-pill',
      attrs: { 'aria-label': `${coins} ${coins === 1 ? 'coin' : 'coins'}` },
      children: [el('img', { attrs: { src: './assets/items/coin.png', alt: '' } }), String(coins)],
    });
  };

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
        coinPill(),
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
        ? emptyView(COPY.emptyTitle, COPY.emptyBody, COPY.meetFirst)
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
    // In Care the picker sits right under the four buttons, above the menu bar
    if (strip) root.querySelector('.pet-main')?.append(strip);
    // In Training it sits under the pet, above the skills
    if (strip) root.querySelector('.pet-coach')?.after(strip);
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
  return NAMED_FUSIONS.some((r) => r.id === id) ? 'You found a secret mix!' : 'A brand new friend, made by you';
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
