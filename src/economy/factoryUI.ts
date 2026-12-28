import './factory.css';
import { playSfx } from '../audio';
import { cosmeticArtUrl } from '../avatarArt';
import { materialArt } from '../pets/art.ts';
import { equip, ITEM_BY_ID, itemArtUrl, localDateKey } from '../rewards';
import { MATERIAL_IDS } from '../storage';
import type { HeroId, MaterialId, SaveState, StallListing } from '../types';
import { t } from '../i18n';
import { confirmBuy } from '../ui/dialogs';
import { artText, drawnEl as el, kidName } from '../ui/dom';
import {
  buyStallListingAsParent,
  buyStallListingAsSister,
  canCraft,
  basketTaken,
  cancelListing,
  claimDailyGatherBasket,
  CRAFT_RECIPES,
  craftRecipe,
  creditSaleToHero,
  DAILY_DROP_CAP,
  dropsOn,
  getRecipeById,
  listCraftedItem,
  MATERIALS,
  priceTag,
  processNpcStallBuyers,
  type CraftRecipe,
} from './factory';

type FactoryTab = 'gather' | 'craft' | 'stall';
type CraftFilter = 'all' | 'goods' | 'gear' | 'platinum';

const SPECIAL_MATERIAL_BADGE: Partial<Record<MaterialId, string>> = {
  starlight: '3★ Milestone',
  platinum: 'All-3★ Platinum Pack',
};

function buyerLabel(soldTo: StallListing['soldTo']): string {
  if (soldTo === 'npc') return 'Island Shopper';
  if (soldTo === 'parent') return 'Mum/Dad Bank';
  if (soldTo) return kidName(soldTo);
  return '';
}

function recipeArtNode(recipe: CraftRecipe): HTMLElement {
  const platCls = recipe.tier === 3 ? ' fac-art-platinum' : '';
  if (recipe.wearableItemId) {
    const url = itemArtUrl(recipe.wearableItemId) ?? cosmeticArtUrl(recipe.wearableItemId);
    if (url) {
      return el('div', {
        className: `fac-art-frame fac-art-wearable${platCls}`,
        children: [
          el('img', {
            className: 'fac-art-img',
            attrs: { src: url, alt: recipe.name, decoding: 'async' },
          }),
        ],
      });
    }
  }
  return el('div', {
    className: `fac-art-frame fac-art-good${platCls}`,
    children: [el('span', { className: 'fac-art-emoji', text: recipe.emoji, attrs: { 'aria-hidden': 'true' } })],
  });
}

function gainedNodes(gained: Partial<Record<MaterialId, number>>): Array<Node | string> {
  return (Object.entries(gained) as Array<[MaterialId, number]>)
    .filter(([, n]) => n > 0)
    .flatMap(([id, n], i) => [i ? ', ' : '', materialArt(id), ` ${MATERIALS[id].name} +${n}`]);
}

function priceBadgeInfo(askPrice: number, fairPrice: number): { cls: string; text: string } {
  const tag = priceTag(askPrice, fairPrice);
  if (tag === 'bargain') return { cls: 'is-bargain', text: '🟢 ★ Bargain — Sells fast!' };
  if (tag === 'fair') return { cls: 'is-fair', text: '🟡 ● Fair Price' };
  return { cls: 'is-high', text: '🟠 ▲ High Price — Shoppers may wait' };
}

export function renderFactoryScreen(opts: {
  getSave: () => SaveState;
  commit: (next: SaveState) => void;
  creditHero: (heroId: HeroId, fn: (p: SaveState) => SaveState) => void;
  onRequestParentPin: (title: string, onOk: () => void) => void;
  onCrafted?: (recipeId: string) => void;
  heroName: string;
  onBack: () => void;
}): { element: HTMLElement; cleanup: () => void } {
  const ac = new AbortController();
  let destroyed = false;

  let activeTab: FactoryTab = 'gather';
  let craftFilter: CraftFilter = 'all';
  let selectedBagId = '';
  let draftAskPrice = 50;
  let toast: Array<Node | string> = [];
  let toastTone: 'info' | 'good' | 'warn' = 'info';

  const root = el('main', { className: 'screen fac-screen' });

  const setNotice = (text: string | Array<Node | string>, tone: 'info' | 'good' | 'warn' = 'good') => {
    toast = typeof text === 'string' ? [artText(text)] : text;
    toastTone = tone;
  };

  const on = (target: HTMLElement, type: string, handler: EventListener) => {
    target.addEventListener(type, handler, { signal: ac.signal });
  };

  const applyNpcSweep = (forceBell: boolean): boolean => {
    const save = opts.getSave();
    const res = processNpcStallBuyers(save, Date.now(), forceBell);
    if (!res.sales.length) return false;
    opts.commit(res.save);
    for (const s of res.sales) {
      if (s.seller !== save.heroId) {
        opts.creditHero(s.seller, (p) => creditSaleToHero(p, s.coins));
      }
    }
    const summary = res.sales
      .map((s) => `${s.buyerName} bought ${s.itemName} (🪙 ${s.coins})`)
      .join(' · ');
    playSfx('victory', save.muted);
    setNotice(`🔔 ${summary}`, 'good');
    return true;
  };

  const ensureSelectedBagItem = (save: SaveState) => {
    const entries = Object.entries(save.factory.craftedBag).filter(
      ([id, count]) => count > 0 && Boolean(getRecipeById(id))
    );
    if (!entries.length) {
      selectedBagId = '';
      return entries;
    }
    if (!entries.some(([id]) => id === selectedBagId)) {
      selectedBagId = entries[0][0];
      const rec = getRecipeById(selectedBagId);
      draftAskPrice = rec ? rec.fairPrice : 50;
    }
    return entries;
  };

  const renderGatherTab = (save: SaveState): HTMLElement => {
    const today = localDateKey();
    const claimedToday = basketTaken(save, today);
    const dropsUsed = dropsOn(save, today);
    const dropPct = Math.max(0, Math.min(100, Math.round((dropsUsed / DAILY_DROP_CAP) * 100)));

    const basketBtn = el('button', {
      className: `fac-btn ${claimedToday ? 'fac-btn-claimed' : 'fac-btn-primary'}`,
      text: claimedToday ? '✓ Daily Basket Claimed' : '🧺 Open Daily Gather Basket (+3)',
      attrs: { type: 'button', ...(claimedToday ? { disabled: 'true' } : {}) },
    });
    if (!claimedToday) {
      on(basketBtn, 'click', () => {
        const current = opts.getSave();
        const res = claimDailyGatherBasket(current, localDateKey());
        if (!res) {
          setNotice('Daily gather basket already claimed today!', 'info');
          render();
          return;
        }
        opts.commit(res.save);
        playSfx('correct', current.muted);
        setNotice(['🧺 Gathered: ', ...gainedNodes(res.gained), '!'], 'good');
        render();
      });
    }

    const gatherBanner = el('section', {
      className: 'fac-card crayon-frame fac-gather-hero',
      children: [
        el('div', {
          className: 'fac-gather-copy',
          children: [
            el('h2', { text: '🧺 Daily Island Gather Basket' }),
            el('p', {
              className: 'fac-muted',
              text: claimedToday
                ? 'You already opened today’s basket. Play stages or Workshop games for more materials!'
                : 'Claim 3 free island materials every day to start crafting.',
            }),
          ],
        }),
        basketBtn,
      ],
    });

    const dropBar = el('section', {
      className: 'fac-card crayon-frame fac-drop-card',
      children: [
        el('div', {
          className: 'fac-drop-head',
          children: [
            el('strong', { text: '✨ Adventure & Workshop Drops Today' }),
            el('span', { className: 'fac-pill', text: `${dropsUsed} / ${DAILY_DROP_CAP} today` }),
          ],
        }),
        el('div', {
          className: 'fac-meter',
          attrs: {
            role: 'progressbar',
            'aria-valuenow': String(dropsUsed),
            'aria-valuemin': '0',
            'aria-valuemax': String(DAILY_DROP_CAP),
          },
          children: [
            Object.assign(el('div', { className: 'fac-meter-fill' }), {
              style: `width: ${dropPct}%`,
            }),
          ],
        }),
        el('p', {
          className: 'fac-muted fac-small',
          text:
            dropsUsed >= DAILY_DROP_CAP
              ? 'Today’s discovery bag is full! Come back tomorrow for fresh drops.'
              : 'Clear stages and Workshop mini-games to discover up to 12 materials each day.',
        }),
      ],
    });

    const matGrid = el('div', {
      className: 'fac-mat-grid',
      children: MATERIAL_IDS.map((id) => {
        const def = MATERIALS[id];
        const count = save.factory.materials[id] ?? 0;
        const specialBadge = SPECIAL_MATERIAL_BADGE[id];
        const specialCls =
          id === 'platinum'
            ? ' fac-mat-shimmer fac-mat-platinum'
            : id === 'starlight'
              ? ' fac-mat-shimmer fac-mat-starlight'
              : '';
        return el('article', {
          className: `fac-card crayon-frame fac-mat-card fac-rarity-${def.rarity}${specialCls}`,
          children: [
            el('div', {
              className: 'fac-mat-top',
              children: [
                materialArt(id, 'fac-mat-art'),
                el('span', { className: 'fac-count-badge', text: `×${count}` }),
              ],
            }),
            el('h3', { className: 'fac-card-title', text: def.name }),
            el('div', {
              className: 'fac-mat-badges',
              children: [
                el('span', { className: `fac-rarity-pill is-${def.rarity}`, text: def.rarity }),
                specialBadge
                  ? el('span', {
                      className: `fac-source-pill ${id === 'platinum' ? 'is-platinum' : 'is-starlight'}`,
                      text: specialBadge,
                    })
                  : null,
              ],
            }),
            el('p', { className: 'fac-muted fac-small', text: def.blurb }),
          ],
        });
      }),
    });

    return el('div', { className: 'fac-stack', children: [gatherBanner, dropBar, matGrid] });
  };

  const renderCraftTab = (save: SaveState): HTMLElement => {
    const goodsCount = CRAFT_RECIPES.filter((r) => r.tier === 1).length;
    const gearCount = CRAFT_RECIPES.filter((r) => r.tier === 2).length;
    const platinumCount = CRAFT_RECIPES.filter((r) => r.tier === 3).length;

    const filterDef: Array<{ id: CraftFilter; label: string }> = [
      { id: 'all', label: `All (${CRAFT_RECIPES.length})` },
      { id: 'goods', label: `Workshop Goods (${goodsCount})` },
      { id: 'gear', label: `Wearable Gear (${gearCount})` },
      { id: 'platinum', label: `✨ Platinum Unique (${platinumCount})` },
    ];
    const filterRow = el('div', {
      className: 'fac-filter-row',
      children: filterDef.map((f) => {
        const btn = el('button', {
          className: `fac-filter-btn${f.id === 'platinum' ? ' is-platinum' : ''}${craftFilter === f.id ? ' is-selected' : ''}`,
          text: f.label,
          attrs: { type: 'button', 'aria-pressed': String(craftFilter === f.id) },
        });
        on(btn, 'click', () => {
          playSfx('click', opts.getSave().muted);
          craftFilter = f.id;
          render();
        });
        return btn;
      }),
    });

    const recipes = CRAFT_RECIPES.filter((r) =>
      craftFilter === 'all'
        ? true
        : craftFilter === 'goods'
          ? r.tier === 1
          : craftFilter === 'gear'
            ? r.tier === 2
            : r.tier === 3
    );

    const grid = el('div', {
      className: 'fac-recipe-grid',
      children: recipes.map((recipe) => {
        const ready = canCraft(save, recipe.id);
        const inBag = save.factory.craftedBag[recipe.id] ?? 0;
        const wearableId = recipe.wearableItemId;
        const wearableItem = wearableId ? ITEM_BY_ID.get(wearableId) : undefined;
        const ownsWearable = Boolean(wearableId && save.owned.includes(wearableId));
        const wearingNow = Boolean(
          wearableItem && save.equipped[wearableItem.slot] === wearableItem.id
        );

        const ingNodes: HTMLElement[] = [];
        if (recipe.goods) {
          for (const [goodId, need] of Object.entries(recipe.goods)) {
            const good = getRecipeById(goodId);
            const have = save.factory.craftedBag[goodId] ?? 0;
            const ok = have >= need;
            ingNodes.push(
              el('span', {
                className: `fac-ing-pill ${ok ? 'is-ok' : 'is-short'}`,
                text: `${ok ? '✓' : '▲'} ${good?.emoji ?? '📦'} ${good?.name ?? goodId} ${have}/${need}`,
              })
            );
          }
        }
        for (const [matId, need] of Object.entries(recipe.materials) as Array<[MaterialId, number]>) {
          const mat = MATERIALS[matId];
          const have = save.factory.materials[matId] ?? 0;
          const ok = have >= need;
          ingNodes.push(
            el('span', {
              className: `fac-ing-pill ${ok ? 'is-ok' : 'is-short'}`,
              children: [ok ? '✓ ' : '▲ ', materialArt(matId), ` ${mat.name} ${have}/${need}`],
            })
          );
        }

        const actions: HTMLElement[] = [];

        if (wearableId && !ownsWearable) {
          const wearCraftBtn = el('button', {
            className: 'fac-btn fac-btn-accent',
            text: '✨ Craft & Wear',
            attrs: { type: 'button', ...(ready ? {} : { disabled: 'true' }) },
          });
          on(wearCraftBtn, 'click', () => {
            const current = opts.getSave();
            const res = craftRecipe(current, recipe.id, 'wear');
            if (!res) return;
            const nextSave = res.unlockedWearable
              ? equip(res.save, res.unlockedWearable)
              : res.save;
            opts.commit(nextSave);
            opts.onCrafted?.(recipe.id);
            playSfx('levelUp', current.muted);
            setNotice(`✨ Crafted & wearing ${recipe.name}! Also saved in Style Studio.`, 'good');
            render();
          });
          actions.push(wearCraftBtn);
        }

        const bagCraftBtn = el('button', {
          className: `fac-btn ${wearableId && !ownsWearable ? 'fac-btn-secondary' : 'fac-btn-primary'}`,
          text: recipe.tier === 1 ? '🛠️ Craft for Stall' : '🏪 Craft for Stall',
          attrs: { type: 'button', ...(ready ? {} : { disabled: 'true' }) },
        });
        on(bagCraftBtn, 'click', () => {
          const current = opts.getSave();
          const res = craftRecipe(current, recipe.id, 'bag');
          if (!res) return;
          opts.commit(res.save);
          opts.onCrafted?.(recipe.id);
          playSfx('correct', current.muted);
          setNotice(`🛠️ Crafted ${recipe.emoji} ${recipe.name}! Ready in your bag.`, 'good');
          render();
        });
        actions.push(bagCraftBtn);

        if (wearableId && ownsWearable) {
          const toggleWearBtn = el('button', {
            className: `fac-btn ${wearingNow ? 'fac-btn-claimed' : 'fac-btn-secondary'}`,
            text: wearingNow ? '✓ Wearing' : '👗 Wear Now',
            attrs: { type: 'button' },
          });
          on(toggleWearBtn, 'click', () => {
            const current = opts.getSave();
            const nextSave = equip(current, wearableId);
            opts.commit(nextSave);
            playSfx('click', current.muted);
            const nowOn = wearableItem ? nextSave.equipped[wearableItem.slot] === wearableId : false;
            setNotice(nowOn ? `👗 Now wearing ${recipe.name}!` : `Took off ${recipe.name}.`, 'info');
            render();
          });
          actions.push(toggleWearBtn);
        }

        const tierPillCls =
          recipe.tier === 3 ? 'is-platinum' : recipe.tier === 2 ? 'is-gear' : 'is-good';
        const tierPillText =
          recipe.tier === 3
            ? '💠 Platinum Unique'
            : recipe.tier === 2
              ? '✨ Wearable Gear'
              : '🧺 Workshop Good';

        return el('article', {
          className: `fac-card crayon-frame fac-recipe-card${recipe.tier === 3 ? ' is-platinum' : ''}${ready ? ' is-ready' : ''}`,
          children: [
            el('div', {
              className: 'fac-recipe-head',
              children: [
                recipeArtNode(recipe),
                el('div', {
                  className: 'fac-recipe-meta',
                  children: [
                    el('span', {
                      className: `fac-tier-pill ${tierPillCls}`,
                      text: tierPillText,
                    }),
                    el('h3', { className: 'fac-card-title', text: recipe.name }),
                    el('div', {
                      className: 'fac-mini-stats',
                      children: [
                        el('span', { className: 'fac-pill-sm', children: [artText(`Fair 🪙 ${recipe.fairPrice}`)] }),
                        inBag > 0 ? el('span', { className: 'fac-pill-sm is-bag', text: `In Bag: ${inBag}` }) : null,
                        ownsWearable ? el('span', { className: 'fac-pill-sm is-owned', text: '✓ Wardrobe' }) : null,
                      ],
                    }),
                  ],
                }),
              ],
            }),
            el('p', { className: 'fac-muted fac-small', text: recipe.blurb }),
            wearableItem?.effect
              ? el('p', { className: 'fac-effect-line', text: `⭐ Bonus: ${wearableItem.effect}` })
              : null,
            el('div', { className: 'fac-ing-list', children: ingNodes }),
            el('div', { className: 'fac-card-actions', children: actions }),
          ],
        });
      }),
    });

    return el('div', { className: 'fac-stack', children: [filterRow, grid] });
  };

  const renderStallTab = (save: SaveState): HTMLElement => {
    const bagEntries = ensureSelectedBagItem(save);
    const selectedRecipe = selectedBagId ? getRecipeById(selectedBagId) : undefined;

    // 1) List an item from Crafted Bag
    let listSection: HTMLElement;
    if (!bagEntries.length || !selectedRecipe) {
      const goCraftBtn = el('button', {
        className: 'fac-btn fac-btn-primary',
        text: '🛠️ Go to Craft Factory',
        attrs: { type: 'button' },
      });
      on(goCraftBtn, 'click', () => {
        playSfx('click', opts.getSave().muted);
        activeTab = 'craft';
        render();
      });
      listSection = el('section', {
        className: 'fac-card crayon-frame fac-empty-card',
        children: [
          el('h2', { text: '🧺 Put Your Crafts on the Stall' }),
          el('p', {
            className: 'fac-muted',
            text: 'Your craft bag is empty right now. Make something in the Craft Factory to sell it here!',
          }),
          goCraftBtn,
        ],
      });
    } else {
      const maxPrice = Math.max(5, selectedRecipe.fairPrice * 3);
      draftAskPrice = Math.max(5, Math.min(maxPrice, draftAskPrice));
      const badge = priceBadgeInfo(draftAskPrice, selectedRecipe.fairPrice);

      const minusBtn = el('button', {
        className: 'fac-btn fac-btn-step',
        text: '−10',
        attrs: { type: 'button', 'aria-label': 'Lower price by 10 coins' },
      });
      on(minusBtn, 'click', () => {
        playSfx('click', opts.getSave().muted);
        draftAskPrice = Math.max(5, draftAskPrice - 10);
        render();
      });

      const plusBtn = el('button', {
        className: 'fac-btn fac-btn-step',
        text: '+10',
        attrs: { type: 'button', 'aria-label': 'Raise price by 10 coins' },
      });
      on(plusBtn, 'click', () => {
        playSfx('click', opts.getSave().muted);
        draftAskPrice = Math.min(maxPrice, draftAskPrice + 10);
        render();
      });

      const postBtn = el('button', {
        className: 'fac-btn fac-btn-primary',
        children: [artText(`🏪 Put on Stall for 🪙 ${draftAskPrice}`)],
        attrs: { type: 'button' },
      });
      on(postBtn, 'click', () => {
        const current = opts.getSave();
        const next = listCraftedItem(current, selectedRecipe.id, draftAskPrice, Date.now());
        if (!next) return;
        opts.commit(next);
        playSfx('correct', current.muted);
        setNotice(`🏪 Listed ${selectedRecipe.name} for 🪙 ${draftAskPrice}!`, 'good');
        render();
      });

      const pickerRow = el('div', {
        className: 'fac-bag-picker',
        children: bagEntries.map(([id, count]) => {
          const rec = getRecipeById(id);
          if (!rec) return null;
          const picked = id === selectedBagId;
          const btn = el('button', {
            className: `fac-bag-pill${picked ? ' is-selected' : ''}`,
            text: `${rec.emoji} ${rec.name} ×${count}`,
            attrs: { type: 'button', 'aria-pressed': String(picked) },
          });
          on(btn, 'click', () => {
            playSfx('click', opts.getSave().muted);
            selectedBagId = id;
            draftAskPrice = rec.fairPrice;
            render();
          });
          return btn;
        }),
      });

      listSection = el('section', {
        className: 'fac-card crayon-frame fac-list-panel',
        children: [
          el('h2', { text: '🏷️ Price & List from Your Bag' }),
          pickerRow,
          el('div', {
            className: 'fac-price-box',
            children: [
              el('div', {
                className: 'fac-price-selected',
                children: [
                  recipeArtNode(selectedRecipe),
                  el('div', {
                    children: [
                      el('strong', { text: selectedRecipe.name }),
                      el('p', {
                        className: 'fac-muted fac-small',
                        children: [artText(`Island Fair Price: 🪙 ${selectedRecipe.fairPrice}`)],
                      }),
                    ],
                  }),
                ],
              }),
              el('div', {
                className: 'fac-stepper-row',
                children: [
                  minusBtn,
                  el('span', { className: 'fac-ask-readout', children: [artText(`🪙 ${draftAskPrice}`)] }),
                  plusBtn,
                ],
              }),
              el('span', { className: `fac-price-tag ${badge.cls}`, text: badge.text }),
              postBtn,
            ],
          }),
        ],
      });
    }

    // 2) Shoppers Bell Bar
    const activeListings = save.stallListings.filter((l) => !l.soldTo);
    const bellBtn = el('button', {
      className: 'fac-btn fac-btn-accent',
      text: '🔔 Ring Shoppers Bell',
      attrs: { type: 'button', ...(activeListings.length ? {} : { disabled: 'true' }) },
    });
    on(bellBtn, 'click', () => {
      const sold = applyNpcSweep(true);
      if (!sold) {
        playSfx('gentle', opts.getSave().muted);
        setNotice(
          '🔔 Shoppers looked around! Try pricing items at Fair or Bargain so NPC shoppers buy right away.',
          'warn'
        );
      }
      render();
    });

    const bellBar = el('section', {
      className: 'fac-card crayon-frame fac-bell-bar',
      children: [
        el('div', {
          children: [
            el('h2', { text: '🛎️ Invite Island Shoppers' }),
            el('p', {
              className: 'fac-muted fac-small',
              text: 'Island friends love Bargain and Fair prices — or trade with your sister & Mum/Dad Bank!',
            }),
          ],
        }),
        bellBtn,
      ],
    });

    // 3) Active Stall Shelf
    const shelfContent = activeListings.length
      ? el('div', {
          className: 'fac-stall-grid',
          children: activeListings.map((listing) => {
            const recipe = getRecipeById(listing.recipeId);
            const isMine = listing.seller === save.heroId;
            const badge = priceBadgeInfo(listing.askPrice, listing.fairPrice);
            const sellerText = isMine ? `Your Stall (${opts.heroName})` : `${kidName(listing.seller)}'s Stall`;

            const btns: HTMLElement[] = [];
            if (isMine) {
              const cancelBtn = el('button', {
                className: 'fac-btn fac-btn-secondary',
                text: '↩️ Cancel Listing',
                attrs: { type: 'button' },
              });
              on(cancelBtn, 'click', () => {
                const current = opts.getSave();
                const next = cancelListing(current, listing.id);
                if (!next) return;
                opts.commit(next);
                playSfx('click', current.muted);
                setNotice(`↩️ Returned ${recipe?.name ?? listing.recipeId} to your bag.`, 'info');
                render();
              });
              btns.push(cancelBtn);
            } else {
              const canAfford = save.coins >= listing.askPrice;
              const buyBtn = el('button', {
                className: 'fac-btn fac-btn-primary',
                children: [artText(`🛍️ Buy as ${opts.heroName} (🪙 ${listing.askPrice})`)],
                attrs: { type: 'button', ...(canAfford ? {} : { disabled: 'true' }) },
              });
              const buy = () => {
                const current = opts.getSave();
                const res = buyStallListingAsSister(current, listing.id, Date.now());
                if (!res) return;
                opts.commit(res.buyerSave);
                opts.creditHero(res.seller, (p) => creditSaleToHero(p, res.coins));
                playSfx('correct', current.muted);
                const extra = res.unlockedWearable
                  ? ' Unlocked in your wardrobe!'
                  : ' Added to your craft bag!';
                setNotice(
                  `🛍️ Bought ${res.itemName} from ${kidName(res.seller)} for 🪙 ${res.coins}!${extra}`,
                  'good'
                );
                render();
              };
              on(buyBtn, 'click', () =>
                confirmBuy({
                  title: t('confirmBuyTitle', { name: recipe?.name ?? listing.recipeId }),
                  price: listing.askPrice,
                  coins: opts.getSave().coins,
                  onBuy: buy,
                })
              );
              btns.push(buyBtn);
            }

            const parentBtn = el('button', {
              className: 'fac-btn fac-btn-parent',
              text: '🔒 Buy as Mum/Dad (PIN)',
              attrs: { type: 'button' },
            });
            on(parentBtn, 'click', () => {
              opts.onRequestParentPin(
                `Buy ${recipe?.name ?? listing.recipeId} for 🪙 ${listing.askPrice}?`,
                () => {
                  if (destroyed) return;
                  const current = opts.getSave();
                  const res = buyStallListingAsParent(current, listing.id, Date.now());
                  if (!res) return;
                  opts.commit(res.save);
                  if (res.seller !== current.heroId) {
                    opts.creditHero(res.seller, (p) => creditSaleToHero(p, res.coins));
                  }
                  playSfx('victory', current.muted);
                  setNotice(
                    `🏦 Mum/Dad Bank bought ${res.itemName} — ${kidName(res.seller)} earned 🪙 ${res.coins}!`,
                    'good'
                  );
                  render();
                }
              );
            });
            btns.push(parentBtn);

            return el('article', {
              className: `fac-card crayon-frame fac-stall-card${isMine ? ' is-mine' : ' is-sister'}`,
              children: [
                el('div', {
                  className: 'fac-recipe-head',
                  children: [
                    recipe
                      ? recipeArtNode(recipe)
                      : el('div', {
                          className: 'fac-art-frame fac-art-good',
                          children: [el('span', { className: 'fac-art-emoji', text: '📦' })],
                        }),
                    el('div', {
                      className: 'fac-recipe-meta',
                      children: [
                        el('span', {
                          className: `fac-seller-pill ${isMine ? 'is-mine' : 'is-sister'}`,
                          text: sellerText,
                        }),
                        el('h3', { className: 'fac-card-title', text: recipe?.name ?? listing.recipeId }),
                        el('div', { className: 'fac-stall-price', children: [artText(`🪙 ${listing.askPrice}`)] }),
                      ],
                    }),
                  ],
                }),
                el('span', { className: `fac-price-tag ${badge.cls}`, text: badge.text }),
                el('div', { className: 'fac-card-actions', children: btns }),
              ],
            });
          }),
        })
      : el('p', {
          className: 'fac-muted fac-center',
          text: 'No crafts on the shelf yet. Put one up for sale above!',
        });

    const shelfSection = el('section', {
      className: 'fac-card crayon-frame fac-shelf-section',
      children: [
        el('h2', { text: `🏪 Active Stall Shelf (${activeListings.length})` }),
        shelfContent,
      ],
    });

    // 4) Recent Sales History Strip
    const soldListings = save.stallListings.filter((l) => Boolean(l.soldTo)).slice(-8).reverse();
    const historySection = el('section', {
      className: 'fac-card crayon-frame fac-history-section',
      children: [
        el('div', {
          className: 'fac-drop-head',
          children: [
            el('h2', { text: '📜 Recent Sales History' }),
            el('span', {
              className: 'fac-pill',
              children: [artText(`${opts.heroName}: ${save.factory.totalSold} sold · 🪙 ${save.factory.totalSalesCoins}`)],
            }),
          ],
        }),
        soldListings.length
          ? el('div', {
              className: 'fac-history-list',
              children: soldListings.map((l) => {
                const rec = getRecipeById(l.recipeId);
                return el('div', {
                  className: 'fac-history-item',
                  children: [
                    el('span', { className: 'fac-history-emoji', text: rec?.emoji ?? '📦' }),
                    el('div', {
                      className: 'fac-history-copy',
                      children: [
                        el('strong', { text: rec?.name ?? l.recipeId }),
                        el('span', {
                          className: 'fac-muted fac-small',
                          text: `${kidName(l.seller)} → ${buyerLabel(l.soldTo)}`,
                        }),
                      ],
                    }),
                    el('span', { className: 'fac-history-coins', children: [artText(`+🪙 ${l.soldPrice ?? l.askPrice}`)] }),
                  ],
                });
              }),
            })
          : el('p', {
              className: 'fac-muted fac-small',
              text: 'Sales will appear here once island shoppers, your sister, or Mum/Dad Bank buys a craft.',
            }),
      ],
    });

    return el('div', {
      className: 'fac-stack',
      children: [listSection, bellBar, shelfSection, historySection],
    });
  };

  function render(): void {
    if (destroyed) return;
    const save = opts.getSave();

    const backBtn = el('button', {
      className: 'fac-btn fac-btn-back',
      text: '← Back',
      attrs: { type: 'button' },
    });
    on(backBtn, 'click', () => {
      playSfx('click', save.muted);
      opts.onBack();
    });

    const header = el('header', {
      className: 'fac-topbar crayon-frame',
      children: [
        backBtn,
        el('div', {
          className: 'fac-title-wrap',
          children: [
            el('h1', { text: '🏭 Craft Factory & Market Stall' }),
            el('span', { className: 'fac-muted fac-small', text: `${opts.heroName}'s Workshop` }),
          ],
        }),
        el('div', {
          className: 'fac-stats-row',
          children: [
            el('span', { className: 'fac-pill is-coins', children: [artText(`🪙 ${save.coins}`)] }),
            el('span', { className: 'fac-pill', text: `🛠️ ${save.factory.totalCrafted}` }),
          ],
        }),
      ],
    });

    const tabs: Array<{ id: FactoryTab; label: string }> = [
      { id: 'gather', label: '🧺 Materials & Gather' },
      { id: 'craft', label: '🛠️ Craft Factory' },
      { id: 'stall', label: '🏪 Island Market Stall' },
    ];
    const tabBar = el('nav', {
      className: 'fac-tabs',
      attrs: { role: 'tablist', 'aria-label': 'Factory sections' },
      children: tabs.map((tDef) => {
        const selected = activeTab === tDef.id;
        const btn = el('button', {
          className: `fac-tab-btn${selected ? ' is-selected' : ''}`,
          text: tDef.label,
          attrs: { type: 'button', role: 'tab', 'aria-selected': String(selected) },
        });
        on(btn, 'click', () => {
          playSfx('click', opts.getSave().muted);
          activeTab = tDef.id;
          if (activeTab === 'stall') {
            applyNpcSweep(false);
          }
          render();
        });
        return btn;
      }),
    });

    const toastNode = toast.length
      ? el('div', {
          className: `fac-toast is-${toastTone}`,
          children: toast,
          attrs: { role: 'status', 'aria-live': 'polite' },
        })
      : null;

    const body =
      activeTab === 'gather'
        ? renderGatherTab(save)
        : activeTab === 'craft'
          ? renderCraftTab(save)
          : renderStallTab(save);

    root.replaceChildren(
      el('div', {
        className: 'fac-shell',
        children: [header, tabBar, toastNode, body],
      })
    );
  }

  // Gentle initial check for matured NPC purchases (15s+) without disturbing if none
  applyNpcSweep(false);
  render();

  return {
    element: root,
    cleanup: () => {
      destroyed = true;
      ac.abort();
    },
  };
}
