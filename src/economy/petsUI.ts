import './pets.css';
import { playSfx } from '../audio';
import { localDateKey, petLevelFromXp } from '../rewards';
import type { MaterialId, SaveState } from '../types';
import { el } from '../ui/dom';
import {
  DAILY_FEED_CAP,
  equipPet,
  feedPetWithCoins,
  feedPetWithMaterial,
  FUSION_COIN_COST,
  fusePets,
  getAllOwnedPets,
  getPetBonus,
  getTotalFeedsToday,
  MATERIAL_FEED_ORDER,
  MATERIAL_FEED_VALUES,
  MAX_FUSED_PETS,
  NAMED_FUSIONS,
  PET_TREATS,
  petArtUrl,
  previewFusion,
  type FusionPayWith,
  type OwnedPetView,
  type PetKind,
  type TreatId,
} from './pets';

type PetsTab = 'home' | 'fusion';
type PetFilter = 'all' | 'classic' | 'tamed' | 'fused';

const COPY = {
  title: 'Pet Sanctuary',
  back: 'Back',
  tabHome: '🐾 My Pets & Feed',
  tabFusion: '✨ Fusion Lab',
  filterAll: 'All',
  filterClassic: 'Classic',
  filterTamed: '👾 Monsters & Bosses',
  filterFused: '✨ Fused',
  feedsToday: 'Feeds today',
  coins: 'Coins',
  emptyTitle: 'Your pet home is waiting!',
  emptyBody:
    'Beat Stage 1 to tame your first Fog Puff, visit Style Studio to meet a shop buddy, or craft the Carved Wood Owl in the Factory.',
  equip: 'Equip',
  equipped: 'Equipped',
  feedTray: 'Feed Tray',
  snackHint: 'Snacks and factory treats help XP and Bond. Daily feeds stay calm.',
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
  feedCap: 'All 10 feeds for today are done. Come back tomorrow!',
  fedOk: 'Yum! Your pet grew closer.',
  fusedOk: 'Spirit Bond complete. Both parents stayed home.',
  inheritXp: 'Inherited XP',
};

function kindLabel(kind: PetKind): string {
  if (kind === 'monster') return 'Monster';
  if (kind === 'boss') return 'Boss';
  if (kind === 'fused') return 'Fused';
  return 'Classic';
}

function matchesFilter(pet: OwnedPetView, filter: PetFilter): boolean {
  if (filter === 'all') return true;
  if (filter === 'classic') return pet.kind === 'classic';
  if (filter === 'fused') return pet.kind === 'fused';
  return pet.kind === 'monster' || pet.kind === 'boss';
}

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

function meter(pct: number, bond = false): HTMLElement {
  const fill = el('div', { className: `pets-meter-fill${bond ? ' is-bond' : ''}` });
  fill.style.width = `${Math.max(0, Math.min(100, pct))}%`;
  return el('div', { className: 'pets-meter', children: [fill] });
}

export function renderPetsScreen(opts: {
  getSave: () => SaveState;
  commit: (next: SaveState) => void;
  heroName: string;
  onBack: () => void;
}): { element: HTMLElement; cleanup: () => void } {
  const ac = new AbortController();
  let activeTab: PetsTab = 'home';
  let filter: PetFilter = 'all';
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

  const renderHome = (save: SaveState): HTMLElement => {
    const today = localDateKey();
    const pets = getAllOwnedPets(save);
    const feeds = getTotalFeedsToday(save, today);
    if (!selectedPetId || !pets.some((p) => p.id === selectedPetId)) {
      selectedPetId = save.equipped.pet && pets.some((p) => p.id === save.equipped.pet) ? save.equipped.pet : pets[0]?.id ?? '';
    }
    const selected = pets.find((p) => p.id === selectedPetId);
    const shown = pets.filter((p) => matchesFilter(p, filter));

    const filters: Array<{ id: PetFilter; label: string }> = [
      { id: 'all', label: COPY.filterAll },
      { id: 'classic', label: COPY.filterClassic },
      { id: 'tamed', label: COPY.filterTamed },
      { id: 'fused', label: COPY.filterFused },
    ];

    const filterRow = el('div', {
      className: 'pets-filter-row',
      children: filters.map((f) => {
        const btn = el('button', {
          className: `pets-filter-btn${filter === f.id ? ' is-selected' : ''}`,
          text: f.label,
          attrs: { type: 'button' },
        });
        on(btn, 'click', () => {
          clickSfx();
          filter = f.id;
          render();
        });
        return btn;
      }),
    });

    let spotlight: HTMLElement;
    if (!selected) {
      spotlight = el('section', {
        className: 'pets-empty',
        children: [
          el('h2', { text: COPY.emptyTitle }),
          el('p', { className: 'pets-muted', text: COPY.emptyBody }),
        ],
      });
    } else {
      const growth = save.pets.growth[selected.id] ?? { xp: 0, fedToday: 0, bond: 30, lastFedDate: '' };
      const lv = petLevelFromXp(growth.xp);
      const bonus = getPetBonus(selected.id, save);
      const xpPct = lv.isMax ? 100 : lv.need > 0 ? (lv.into / lv.need) * 100 : 0;
      const equipped = save.equipped.pet === selected.id;
      const equipBtn = el('button', {
        className: `pets-btn ${equipped ? 'pets-btn-accent' : 'pets-btn-primary'}`,
        text: equipped ? COPY.equipped : COPY.equip,
        attrs: { type: 'button' },
      });
      on(equipBtn, 'click', () => {
        clickSfx();
        opts.commit(equipPet(opts.getSave(), selected.id));
        render();
      });
      spotlight = el('section', {
        className: 'pets-spot',
        children: [
          el('div', {
            className: 'pets-spot-main',
            children: [
              artNode(selected, true),
              el('div', {
                children: [
                  el('h2', { text: `${selected.emoji} ${selected.name}` }),
                  el('p', { className: 'pets-muted pets-small', text: kindLabel(selected.kind) }),
                  el('span', { className: 'pets-level-badge', text: lv.isMax ? 'Lv.5 MAX' : `Lv.${lv.level}` }),
                ],
              }),
            ],
          }),
          el('p', {
            className: 'pets-small',
            text: lv.isMax ? `XP ${growth.xp} · MAX` : `XP ${lv.into} / ${lv.need}`,
          }),
          meter(xpPct),
          el('p', { className: 'pets-small', text: `Bond ${growth.bond} / 100` }),
          meter(growth.bond, true),
          el('p', {
            className: 'pets-small',
            text: `+${bonus.buddies} Buddies · +${bonus.power}% Power · +${bonus.hp} ❤️`,
          }),
          equipBtn,
        ],
      });
    }

    const grid = el('div', {
      className: 'pets-grid',
      children: shown.map((pet) => {
        const card = el('button', {
          className: `pets-pet-card${pet.id === selectedPetId ? ' is-selected' : ''}`,
          attrs: { type: 'button' },
          children: [
            artNode(pet),
            el('span', { text: pet.name }),
            el('span', { className: 'pets-muted pets-small', text: kindLabel(pet.kind) }),
          ],
        });
        on(card, 'click', () => {
          clickSfx();
          selectedPetId = pet.id;
          render();
        });
        return card;
      }),
    });

    const feedDisabled = !selected || feeds >= DAILY_FEED_CAP;
    const snackBtns = (Object.keys(PET_TREATS) as TreatId[]).map((id) => {
      const treat = PET_TREATS[id];
      const btn = el('button', {
        className: 'pets-feed-btn',
        attrs: { type: 'button' },
        children: [
          el('span', { text: `${treat.emoji} ${treat.name}` }),
          el('span', { className: 'pets-small', text: `🪙 ${treat.cost} · +${treat.xp} XP · +${treat.bond} Bond` }),
        ],
      });
      if (feedDisabled || save.coins < treat.cost) btn.setAttribute('disabled', 'true');
      on(btn, 'click', () => {
        if (!selectedPetId) return;
        const next = feedPetWithCoins(opts.getSave(), selectedPetId, id, localDateKey());
        if (!next) {
          setNotice(getTotalFeedsToday(opts.getSave(), localDateKey()) >= DAILY_FEED_CAP ? COPY.feedCap : COPY.needCoins, 'warn');
          render();
          return;
        }
        playSfx('spark', opts.getSave().muted);
        opts.commit(next);
        setNotice(COPY.fedOk, 'good');
        render();
      });
      return btn;
    });

    const matBtns = MATERIAL_FEED_ORDER.map((id: MaterialId) => {
      const feed = MATERIAL_FEED_VALUES[id];
      const have = save.factory.materials[id] ?? 0;
      const btn = el('button', {
        className: 'pets-feed-btn',
        attrs: { type: 'button' },
        children: [
          el('span', { text: `${feed.emoji} ${feed.name}` }),
          el('span', { className: 'pets-small', text: `Owned ${have} · +${feed.xp} XP · +${feed.bond} Bond` }),
        ],
      });
      if (feedDisabled || have < 1) btn.setAttribute('disabled', 'true');
      on(btn, 'click', () => {
        if (!selectedPetId) return;
        const next = feedPetWithMaterial(opts.getSave(), selectedPetId, id, localDateKey());
        if (!next) {
          setNotice(getTotalFeedsToday(opts.getSave(), localDateKey()) >= DAILY_FEED_CAP ? COPY.feedCap : 'Need that factory treat.', 'warn');
          render();
          return;
        }
        playSfx('spark', opts.getSave().muted);
        opts.commit(next);
        setNotice(COPY.fedOk, 'good');
        render();
      });
      return btn;
    });

    return el('div', {
      className: 'pets-home',
      children: [
        filterRow,
        spotlight,
        shown.length ? grid : pets.length ? el('p', { className: 'pets-muted', text: 'No pets in this group yet.' }) : null,
        el('section', {
          className: 'pets-card',
          children: [
            el('h2', { text: COPY.feedTray }),
            el('p', { className: 'pets-muted pets-small', text: `${COPY.feedsToday}: ${feeds} / ${DAILY_FEED_CAP}` }),
            el('p', { className: 'pets-muted pets-small', text: COPY.snackHint }),
            el('div', { className: 'pets-feed-grid', children: snackBtns }),
            el('div', { className: 'pets-feed-grid', children: matBtns }),
          ],
        }),
      ],
    });
  };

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
      text: COPY.payCoins,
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
          className: 'pets-card',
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
          className: 'pets-empty',
          children: [el('p', { className: 'pets-muted', text: COPY.pickParents })],
        });

    const hatched = hatchedId ? save.pets.fused.find((f) => f.id === hatchedId) : undefined;
    const banner = hatched
      ? el('section', {
          className: 'pets-banner',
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
                activeTab = 'home';
                render();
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
          className: 'pets-card',
          children: [el('h2', { text: COPY.parentA }), pickGrid('a')],
        }),
        el('section', {
          className: 'pets-card',
          children: [el('h2', { text: COPY.parentB }), pickGrid('b')],
        }),
        previewCard,
        el('div', { className: 'pets-pay-row', children: [payCoins, payMats, fuseBtn] }),
        banner,
        el('section', {
          className: 'pets-card',
          children: [el('h2', { text: COPY.recipes }), recipes],
        }),
      ],
    });
  };

  const render = () => {
    const save = opts.getSave();
    root.classList.toggle('is-calm', Boolean(save.reducedMotion));
    const today = localDateKey();
    const feeds = getTotalFeedsToday(save, today);

    const backBtn = el('button', {
      className: 'pets-btn pets-btn-back',
      text: COPY.back,
      attrs: { type: 'button' },
    });
    on(backBtn, 'click', () => {
      clickSfx();
      opts.onBack();
    });

    const header = el('header', {
      className: 'pets-topbar',
      children: [
        backBtn,
        el('div', {
          className: 'pets-title-wrap',
          children: [
            el('h1', { text: COPY.title }),
            el('p', { className: 'pets-muted pets-small', text: opts.heroName }),
          ],
        }),
        el('div', {
          className: 'pets-stats-row',
          children: [
            el('span', { className: 'pets-pill', text: `🪙 ${COPY.coins}: ${save.coins}` }),
            el('span', { className: 'pets-pill', text: `${COPY.feedsToday}: ${feeds} / ${DAILY_FEED_CAP}` }),
          ],
        }),
      ],
    });

    const tabs: Array<{ id: PetsTab; label: string }> = [
      { id: 'home', label: COPY.tabHome },
      { id: 'fusion', label: COPY.tabFusion },
    ];
    const tabBar = el('div', {
      className: 'pets-tabs',
      attrs: { role: 'tablist', 'aria-label': 'Pet Sanctuary sections' },
      children: tabs.map((tDef) => {
        const selected = activeTab === tDef.id;
        const btn = el('button', {
          className: `pets-tab-btn${selected ? ' is-selected' : ''}`,
          text: tDef.label,
          attrs: { type: 'button', role: 'tab', 'aria-selected': String(selected) },
        });
        on(btn, 'click', () => {
          clickSfx();
          activeTab = tDef.id;
          render();
        });
        return btn;
      }),
    });

    const toastNode = toastText
      ? el('div', {
          className: `pets-toast is-${toastTone}`,
          text: toastText,
          attrs: { role: 'status', 'aria-live': 'polite' },
        })
      : null;

    const body = activeTab === 'home' ? renderHome(save) : renderFusion(save);
    root.replaceChildren(
      el('div', {
        className: 'pets-shell',
        children: [header, tabBar, toastNode, body],
      })
    );
  };

  render();

  return {
    element: root,
    cleanup: () => {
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
