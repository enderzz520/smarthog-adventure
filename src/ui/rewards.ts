import '../style-shop.css';
import { cosmeticArtUrl, fusedPetArtUrl } from '../avatarArt';
import { playSfx } from '../audio';
import { t } from '../i18n';
import { pinReadyDay, pinRequest } from '../parentPin';
import {
  COUPON_BY_ID,
  ITEMS,
  ITEM_BY_ID,
  SKINS,
  SKIN_BY_ID,
  TRAINING,
  TRAINING_COSTS,
  TRAINING_MAX,
  CHEST_ART,
  applyOutfitPreset,
  buyWithPrice,
  deleteOutfitPreset,
  getActiveCoupons,
  getDailySpotlight,
  levelFromXp,
  buyCoupon,
  chestOffer,
  equip,
  itemArtUrl,
  markCouponUsed,
  saveOutfitPreset,
  setWishlist,
  takeFromChest,
  train,
  type ChestOffer,
  type CouponDef,
  type ItemDef,
  type SkinDef,
} from '../rewards';
import type { ChestRarity, Equipped, ItemSlot, SaveState } from '../types';
import { cheerPicture } from './cheer';
import { confirmBuy, forgotPinButton, openNativeDialog, type DialogHandle } from './dialogs';
import { artText, createHeroAvatar, drawnEl as el, inlineArt } from './dom';
import { siteTime } from './flow';

type Tab = 'stuff' | 'shop' | 'training' | 'real';
type CatFilter = 'all' | ItemSlot | 'skin';

const CAT_FILTERS: Array<{ id: CatFilter; label: () => string }> = [
  { id: 'all', label: () => t('filterAll') },
  { id: 'hair', label: () => t('filterHair') },
  { id: 'glasses', label: () => t('filterGlasses') },
  { id: 'makeup', label: () => t('filterFacePaint') },
  { id: 'hat', label: () => t('filterHats') },
  { id: 'cape', label: () => t('filterCapes') },
  { id: 'shoes', label: () => t('filterShoes') },
  { id: 'wand', label: () => t('filterWands') },
  { id: 'shield', label: () => t('filterShields') },
  { id: 'pet', label: () => t('filterPets') },
  { id: 'skin', label: () => t('filterColours') },
];
const CHEST_EMOJI: Record<ChestRarity, string> = { wood: '📦', silver: '🎁', gold: '👑' };

export function chestName(r: ChestRarity): string {
  return r === 'gold' ? t('chestGold') : r === 'silver' ? t('chestSilver') : t('chestWood');
}

/** The closed chest, small, beside words */
export const chestIcon = (r: ChestRarity): HTMLElement => inlineArt(`./assets/items/chest_${r}_closed.png`);

function chestVisual(r: ChestRarity, open: boolean): HTMLElement {
  if (CHEST_ART) {
    return el('img', {
      className: 'chest-img',
      attrs: { src: `./assets/items/chest_${r}_${open ? 'open' : 'closed'}.png`, alt: chestName(r) },
    });
  }
  return el('span', { className: `chest-emoji chest-${r}`, text: open ? '✨' : CHEST_EMOJI[r] });
}

function itemVisual(def: ItemDef | SkinDef, size = 'md'): HTMLElement {
  if ('slot' in def) {
    const url = itemArtUrl(def.id) ?? cosmeticArtUrl(def.id);
    if (url) return el('img', { className: `item-art item-art-${size}`, attrs: { src: url, alt: '' } });
    return el('span', { className: `item-emoji item-art-${size}`, text: def.emoji });
  }
  const sw = el('span', { className: `skin-swatch item-art-${size}` });
  sw.style.background = def.swatch;
  return sw;
}

/** Pets walk beside the hero; everything else is worn */
const isBuddy = (id: string) => ITEM_BY_ID.get(id)?.slot === 'pet';

type PinStep = 'check' | 'sum' | 'set' | 'again';

/** A sum most grown-ups can do and most children under eleven cannot: 3 digits × 2 digits, no easy zeros or ones */
function grownupSum(): [number, number] {
  const digit = () => 3 + Math.floor(Math.random() * 7);
  return [digit() * 100 + digit() * 10 + digit(), digit() * 10 + digit()];
}

/**
 * The one place that asks for the grown-up PIN. With no PIN yet, the sum comes first and then
 * a new PIN is typed twice. `start: 'set'` is for a grown-up who has just typed it. A forgotten PIN takes two visits:
 * a sum to ask, and a day later (by the clock of the site) a sum to set a new one. `start: 'forgot'` begins there.
 */
export function openParentPinDialog(opts: {
  pin: string;
  title: string;
  start?: 'set' | 'forgot';
  forgotAt: number;
  checkPin: (typed: string) => boolean;
  /** The sum was right: `now` is the time of the site */
  onForgot: (now: number) => void;
  /** `forgotten`: only the PIN changes, and onOk is not called */
  onNewPin: (pin: string, forgotten: boolean) => void;
  onOk: () => void;
}): DialogHandle {
  let step: PinStep = opts.start === 'set' ? 'set' : opts.pin ? 'check' : 'sum';
  /** On the way to a new PIN without the old one: asking for it, or setting it after the day */
  let forgot: 'ask' | 'set' | null = null;
  let sum = grownupSum();
  let first = '';
  const msg = el('p', { className: 'dialog-copy' });
  const input = el('input', {
    className: 'pin-input',
    attrs: { inputmode: 'numeric', autocomplete: 'off', 'aria-labelledby': 'dialog-pin-title' },
  });
  const status = el('p', { className: 'teacher-notice', attrs: { 'aria-live': 'polite' } });
  const submit = el('button', { className: 'btn btn-primary btn-block', text: t('pinOk'), attrs: { type: 'submit' } });
  const forgotBtn = opts.pin ? forgotPinButton(opts.forgotAt, () => void startForgot()) : null;
  const form = el('form', {
    className: 'dialog-stack',
    children: [msg, input, submit, status, forgotBtn],
  });
  const handle = openNativeDialog({
    titleId: 'dialog-pin-title',
    titleText: opts.title,
    plainTitle: true,
    className: 'dialog-teacher',
    body: [form],
    actions: [
      el('button', {
        className: 'btn btn-secondary',
        text: t('close'),
        attrs: { type: 'button' },
        onClick: () => handle.close(),
      }),
    ],
  });

  function go(next: PinStep, warning = '') {
    step = next;
    const title = document.getElementById('dialog-pin-title');
    if (title && step !== 'check') title.textContent = `🔑 ${t(opts.pin ? 'pinTitleNew' : 'pinTitleFirst')}`;
    if (step === 'sum') sum = grownupSum();
    msg.textContent =
      step === 'sum'
        ? t(forgot === 'ask' ? 'pinForgotSum' : 'pinSum', { a: sum[0], b: sum[1] })
        : t(step === 'check' ? 'pinCheckPrompt' : step === 'set' ? 'pinSetPrompt' : 'pinSetAgain');
    input.value = '';
    input.type = step === 'sum' ? 'text' : 'password';
    input.maxLength = step === 'sum' ? 6 : 4;
    input.placeholder = step === 'sum' ? '' : '••••';
    status.textContent = warning;
    status.className = 'teacher-notice is-warn';
    forgotBtn?.classList.toggle('is-hidden', step !== 'check');
    input.focus();
  }

  /** The time of the site; nothing else can be tapped meanwhile. Null when it is not known, or the card was closed. */
  async function lookUpTime(): Promise<number | null> {
    submit.disabled = true;
    if (forgotBtn) forgotBtn.disabled = true;
    status.textContent = t('pinForgotChecking');
    const now = await siteTime();
    submit.disabled = false;
    if (forgotBtn) forgotBtn.disabled = false;
    status.textContent = now === null ? t('pinForgotOffline') : '';
    return handle.isOpen() ? now : null;
  }

  async function startForgot() {
    const now = await lookUpTime();
    if (now === null) return;
    const state = pinRequest(opts.forgotAt, now);
    if (state === 'waiting') {
      status.textContent = t('pinForgotWait', { when: pinReadyDay(opts.forgotAt) });
      return;
    }
    forgot = state === 'ready' ? 'set' : 'ask';
    go('sum');
  }

  async function sendRequest() {
    const now = await lookUpTime();
    if (now === null) return;
    handle.close();
    opts.onForgot(now);
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const v = input.value.trim();
    if (step === 'sum') {
      if (Number(v) !== sum[0] * sum[1]) go('sum', t('pinSumWrong'));
      else if (forgot === 'ask') void sendRequest();
      else go('set');
    } else if (!/^\d{4}$/.test(v)) go(step, t('pinFourDigits'));
    else if (step === 'check') {
      if (!opts.checkPin(v)) return go('check', t('pinWrong'));
      handle.close();
      opts.onOk();
    } else if (step === 'set') {
      // Every family once knew 1234, the children too
      if (v === '1234') return go('set', t('pinTooEasy'));
      first = v;
      go('again');
    } else if (v !== first) go('set', t('pinMismatch'));
    else {
      handle.close();
      opts.onNewPin(v, forgot !== null);
      if (!forgot) opts.onOk();
    }
  });
  go(step);
  if (opts.start === 'forgot') void startForgot();
  return handle;
}

/** Tap the chest, see up to three things, pick one. Closing without picking keeps the chest and its three things. */
export function openChestDialog(opts: {
  offer: ChestOffer;
  muted: boolean;
  /** Saves the picked item, or the coins when there was nothing to pick */
  onTake: (itemId?: string) => void;
  onWear: (itemId: string) => void;
  onClose?: () => void;
}): DialogHandle {
  const { rarity, choices, coins } = opts.offer;
  const stage = el('div', { className: `chest-stage chest-stage-${rarity}` });
  const hint = el('p', { className: 'chest-hint', text: t('chestTapToOpen'), attrs: { 'aria-live': 'polite' } });
  const closedBtn = el('button', {
    className: 'chest-btn is-shaking',
    attrs: { type: 'button', 'aria-label': t('chestTapToOpen') },
    children: [chestVisual(rarity, false)],
  });
  const actions = el('div', { className: 'chest-actions' });

  const button = (className: string, text: string, onClick: () => void) =>
    el('button', { className: `btn ${className}`, text, attrs: { type: 'button' }, onClick });

  const itemCard = (item: ItemDef, extra: HTMLElement | null) =>
    el('div', {
      className: `prize-card rarity-${item.rarity}`,
      children: [
        itemVisual(item, 'lg'),
        el('span', { className: 'prize-rarity', text: t(item.rarity === 'epic' ? 'rarityEpic' : item.rarity === 'rare' ? 'rarityRare' : 'rarityCommon') }),
        el('h3', { className: 'prize-name', text: item.name }),
        el('p', { className: 'prize-blurb', text: item.blurb }),
        item.effect ? el('p', { className: 'prize-effect', text: item.effect }) : null,
        extra,
      ],
    });

  const reveal = (card: HTMLElement, wearId?: string, buddy?: string) => {
    stage.replaceChildren(cheerPicture({ kind: 'chest', chest: chestVisual(rarity, true) }), card);
    hint.textContent = t(wearId ? 'chestYours' : 'chestYay');
    if (wearId) {
      actions.append(
        button('btn-primary', `✨ ${buddy ? t('bringBuddy', { name: buddy }) : t('wearIt')}`, () => {
          opts.onWear(wearId);
          handle.close();
        })
      );
    }
    actions.append(button('btn-accent', `🎉 ${t('chestYayBtn')}`, () => handle.close()));
  };

  closedBtn.addEventListener('click', () => {
    playSfx('victory', opts.muted);
    if (!choices.length) {
      opts.onTake();
      reveal(
        el('div', {
          className: 'prize-card rarity-coins',
          children: [
            el('img', { className: 'item-art item-art-lg', attrs: { src: './assets/items/coin.png', alt: '' } }),
            el('h3', { className: 'prize-name', text: t('chestCoins', { coins }) }),
          ],
        })
      );
      return;
    }
    stage.replaceChildren(
      el('div', {
        className: 'chest-choices',
        children: choices.map((item) =>
          itemCard(
            item,
            button('btn-primary', t('chestPick'), () => {
              playSfx('correct', opts.muted);
              opts.onTake(item.id);
              reveal(itemCard(item, null), item.id, item.slot === 'pet' ? item.name : undefined);
            })
          )
        ),
      })
    );
    hint.textContent = t(choices.length > 1 ? 'chestPickOne' : 'chestLastOne');
  });

  stage.append(closedBtn);
  const handle = openNativeDialog({
    titleId: 'dialog-chest-title',
    titleText: `${CHEST_EMOJI[rarity]} ${chestName(rarity)}`,
    className: 'dialog-chest',
    body: [stage, hint],
    actions: [actions],
    dismissibleBackdrop: false,
    onClose: opts.onClose,
  });
  return handle;
}

export function renderRewardsScreen(opts: {
  getSave: () => SaveState;
  commit: (next: SaveState) => void;
  onRequestParentPin: (title: string, onOk: () => void) => void;
  heroName: string;
  onBack: () => void;
}): { element: HTMLElement; cleanup: () => void } {
  const root = el('main', { className: 'screen screen-rewards' });
  let tab: Tab = 'stuff';
  let toast = '';
  let cat: CatFilter = 'all';
  let tryOn: Equipped | null = null;

  const muted = () => opts.getSave().muted;
  const commit = (next: SaveState, msg = '') => {
    opts.commit(next);
    toast = msg;
    render();
  };

  const doOpenChest = (rarity?: ChestRarity) => {
    const offer = chestOffer(opts.getSave(), rarity);
    if (!offer) return;
    openChestDialog({
      offer,
      muted: muted(),
      onTake: (id) => commit(takeFromChest(opts.getSave(), offer, id) ?? opts.getSave()),
      onWear: (id) => commit(equip(opts.getSave(), id), t(isBuddy(id) ? 'nowWithYou' : 'nowWearing', { name: ITEM_BY_ID.get(id)?.name ?? '' })),
    });
  };

  const previewLook = (save: SaveState): Equipped => tryOn ?? save.equipped;

  const applyTryOn = (save: SaveState, id: string): Equipped => {
    const next = { ...(tryOn ?? save.equipped) };
    const skin = SKIN_BY_ID.get(id);
    if (skin) return { ...next, skin: id };
    const item = ITEM_BY_ID.get(id);
    if (!item) return next;
    if (item.slot === 'wand') next.wand = id;
    else next[item.slot] = id;
    return next;
  };

  const couponLookup = (save: SaveState, id: string): CouponDef | undefined =>
    COUPON_BY_ID.get(id) ?? save.customCoupons.find((c) => c.id === id);

  const defPrice = (id: string) => ITEM_BY_ID.get(id)?.price ?? SKIN_BY_ID.get(id)?.price ?? 0;
  const defName = (id: string) => ITEM_BY_ID.get(id)?.name ?? SKIN_BY_ID.get(id)?.name ?? id;

  const matchesCat = (def: ItemDef | SkinDef) => {
    if (cat === 'all') return true;
    if (cat === 'skin') return !('slot' in def);
    return 'slot' in def && def.slot === cat;
  };

  const randomizeOwnedLook = (save: SaveState): SaveState => {
    const pick = (slot: ItemSlot) => {
      const owned = ITEMS.filter((i) => i.slot === slot && save.owned.includes(i.id));
      if (!owned.length) return undefined;
      return owned[Math.floor(Math.random() * owned.length)]?.id;
    };
    const skins = SKINS.filter((s) => save.owned.includes(s.id));
    const wands = ITEMS.filter((i) => i.slot === 'wand' && save.owned.includes(i.id));
    return {
      ...save,
      equipped: {
        wand: wands[Math.floor(Math.random() * wands.length)]?.id ?? save.equipped.wand,
        skin: skins[Math.floor(Math.random() * skins.length)]?.id ?? save.equipped.skin,
        hat: pick('hat'),
        shield: pick('shield'),
        pet: pick('pet'),
        hair: pick('hair'),
        glasses: pick('glasses'),
        makeup: pick('makeup'),
        cape: pick('cape'),
        shoes: pick('shoes'),
      },
    };
  };

  // Real rewards ask for the PIN instead
  const askFirst = (name: string, price: number, onBuy: () => void) =>
    confirmBuy({ title: t('confirmBuyTitle', { name }), price, coins: opts.getSave().coins, onBuy });

  const priceBtn = (price: number, onBuy: () => void) => {
    const coins = opts.getSave().coins;
    const short = price - coins;
    return el('button', {
      className: `btn ${short > 0 ? 'btn-secondary is-disabled' : 'btn-accent'} btn-price`,
      children: [
        artText(`🪙 ${price}`),
        short > 0 ? el('span', { className: 'price-short', text: t('needMore', { coins: short }) }) : null,
      ],
      attrs: short > 0 ? { type: 'button', disabled: 'true' } : { type: 'button' },
      onClick: () => {
        if (short > 0) return;
        playSfx('click', muted());
        onBuy();
      },
    });
  };

  const itemCard = (def: ItemDef | SkinDef, footer: Node | null, isOn = false) =>
    el('article', {
      className: `shop-card${isOn ? ' is-equipped' : ''}${'rarity' in def ? ` rarity-${def.rarity}` : ''}`,
      children: [
        itemVisual(def),
        el('h3', { className: 'shop-name', text: def.name }),
        el('p', { className: 'shop-blurb', text: def.blurb }),
        'effect' in def && def.effect ? el('p', { className: 'shop-effect', text: def.effect }) : null,
        footer,
      ],
    });

  const catPills = () =>
    el('div', {
      className: 'cat-pills',
      attrs: { role: 'toolbar', 'aria-label': t('filterAll') },
      children: CAT_FILTERS.map((f) =>
        el('button', {
          className: `btn-filter${cat === f.id ? ' is-selected' : ''}`,
          text: f.label(),
          attrs: { type: 'button', 'aria-pressed': String(cat === f.id) },
          onClick: () => {
            cat = f.id;
            render();
          },
        })
      ),
    });

  const wearBtn = (id: string, on: boolean) =>
    el('button', {
      className: `btn ${on ? 'btn-primary' : 'btn-secondary'} btn-price`,
      text: isBuddy(id) ? (on ? `✓ ${t('withYou')}` : t('bringAlong')) : on ? `✓ ${t('wearing')}` : t('wear'),
      attrs: { type: 'button' },
      onClick: () => {
        playSfx('click', muted());
        tryOn = null;
        commit(equip(opts.getSave(), id));
      },
    });

  const renderStuff = (save: SaveState) => {
    const wrap = el('div', { className: 'rewards-sections crayon-frame' });
    wrap.append(catPills());
    const grid = el('div', { className: 'shop-grid' });
    const ownedItems = ITEMS.filter((i) => save.owned.includes(i.id) && matchesCat(i));
    const ownedSkins = SKINS.filter((s) => save.owned.includes(s.id) && matchesCat(s));
    for (const item of ownedItems) {
      const on = save.equipped[item.slot] === item.id;
      grid.append(itemCard(item, wearBtn(item.id, on), on));
    }
    for (const skin of ownedSkins) {
      const on = save.equipped.skin === skin.id;
      grid.append(itemCard(skin, wearBtn(skin.id, on), on));
    }
    if (cat === 'all' || cat === 'pet') {
      for (const fused of save.pets.fused) {
        const on = save.equipped.pet === fused.id;
        grid.append(
          el('article', {
            className: `shop-card rarity-epic${on ? ' is-equipped' : ''}`,
            children: [
              el('img', { className: 'item-art item-art-md', attrs: { src: fusedPetArtUrl(fused), alt: '' } }),
              el('h3', { className: 'shop-name', text: `${fused.emoji} ${fused.name}` }),
              el('p', { className: 'shop-blurb', text: fused.blurb }),
              wearBtn(fused.id, on),
            ],
          })
        );
      }
    }
    if (!ownedItems.length && !ownedSkins.length && !(cat === 'all' || cat === 'pet' ? save.pets.fused.length : 0)) {
      grid.append(el('p', { className: 'empty-note', text: t('nothingYet') }));
    }
    wrap.append(grid);
    return wrap;
  };

  const shopFooter = (save: SaveState, def: ItemDef | SkinDef, price: number) => {
    const pinned = save.wishlistId === def.id;
    return el('div', {
      className: 'shop-card-actions',
      children: [
        el('button', {
          className: 'btn btn-secondary btn-tryon',
          text: `👀 ${t('tryOn')}`,
          attrs: { type: 'button' },
          onClick: () => {
            playSfx('click', muted());
            tryOn = applyTryOn(opts.getSave(), def.id);
            render();
          },
        }),
        el('button', {
          className: `btn ${pinned ? 'btn-primary' : 'btn-secondary'} wish-star`,
          text: pinned ? `⭐ ${t('wishlistPinned')}` : `☆ ${t('wishlistPin')}`,
          attrs: { type: 'button', 'aria-pressed': String(pinned) },
          onClick: () => {
            playSfx('click', muted());
            commit(setWishlist(opts.getSave(), pinned ? undefined : def.id));
          },
        }),
        priceBtn(price, () =>
          askFirst(def.name, price, () => {
            const next = buyWithPrice(opts.getSave(), def.id, price);
            if (next) {
              tryOn = null;
              commit(equip(next, def.id), t(isBuddy(def.id) ? 'boughtBuddy' : 'bought', { name: def.name }));
            }
          })
        ),
      ],
    });
  };

  const renderShop = (save: SaveState) => {
    const wrap = el('div', { className: 'rewards-sections crayon-frame' });
    const deals = getDailySpotlight();
    const spot = el('section', {
      className: 'spotlight-card',
      children: [
        el('h2', { text: `🌟 ${t('spotlightTitle')}` }),
        el('p', { className: 'rewards-tip', text: t('spotlightBlurb') }),
        el('div', {
          className: 'spotlight-grid',
          children: deals.map((deal) => {
            const def = ITEM_BY_ID.get(deal.id);
            if (!def) return null;
            const owned = save.owned.includes(deal.id);
            return el('article', {
              className: 'spotlight-deal',
              children: [
                itemVisual(def),
                el('strong', { text: def.name }),
                el('span', { className: 'sale-was', children: [artText(`🪙 ${deal.price}`)] }),
                el('span', { className: 'sale-price', children: [artText(`${t('spotlightOff')} · 🪙 ${deal.salePrice}`)] }),
                owned
                  ? wearBtn(deal.id, save.equipped[def.slot] === deal.id)
                  : shopFooter(save, def, deal.salePrice),
              ],
            });
          }),
        }),
      ],
    });
    wrap.append(spot, catPills());
    const forSale = [...SKINS, ...ITEMS].filter(
      (d) => d.price > 0 && !('craftOnly' in d && d.craftOnly) && !save.owned.includes(d.id) && matchesCat(d)
    );
    const saleById = new Map(deals.map((d) => [d.id, d.salePrice]));
    const grid = el('div', { className: 'shop-grid' });
    for (const def of forSale) {
      grid.append(itemCard(def, shopFooter(save, def, saleById.get(def.id) ?? def.price)));
    }
    if (!forSale.length) grid.append(el('p', { className: 'empty-note', text: t('shopSoldOut') }));
    wrap.append(el('p', { className: 'rewards-tip', text: t('shopTip') }), grid);
    return wrap;
  };

  const renderTraining = (save: SaveState) => {
    const grid = el('div', { className: 'shop-grid training-grid' });
    for (const kind of ['power', 'heart'] as const) {
      const def = TRAINING[kind];
      const lvl = save.training[kind];
      const pips = el('div', {
        className: 'train-pips',
        children: Array.from({ length: TRAINING_MAX }, (_, i) =>
          el('span', { className: `train-pip${i < lvl ? ' is-on' : ''}` })
        ),
      });
      grid.append(
        el('article', {
          className: 'shop-card',
          children: [
            el('span', { className: 'item-emoji item-art-md', text: def.emoji }),
            el('h3', { className: 'shop-name', text: def.name }),
            el('p', {
              className: 'shop-effect',
              text: t('trainNow', { now: `+${lvl * def.perLevel}${def.unit}` }),
            }),
            pips,
            lvl >= TRAINING_MAX
              ? el('p', { className: 'shop-blurb', text: `🏆 ${t('trainMax')}` })
              : priceBtn(TRAINING_COSTS[lvl], () =>
                  askFirst(def.name, TRAINING_COSTS[lvl], () => {
                    const next = train(opts.getSave(), kind);
                    if (next) commit(next, t('trained', { name: def.name, lvl: lvl + 1 }));
                  })
                ),
          ],
        })
      );
    }
    return el('div', {
      className: 'rewards-sections crayon-frame',
      children: [el('p', { className: 'rewards-tip', text: t('trainTip') }), grid],
    });
  };

  const renderReal = (save: SaveState) => {
    const grid = el('div', { className: 'shop-grid coupon-grid' });
    for (const c of getActiveCoupons(save)) {
      grid.append(
        el('article', {
          className: 'shop-card coupon-card',
          children: [
            el('span', { className: 'item-emoji item-art-md', text: c.emoji }),
            el('h3', { className: 'shop-name', text: c.title }),
            el('p', { className: 'shop-blurb', text: c.detail }),
            priceBtn(c.price, () => {
              opts.onRequestParentPin(`🔑 ${t('pinTitleCheck')}`, () => {
                const next = buyCoupon(opts.getSave(), c.id);
                if (next) commit(next, t('couponBought', { title: c.title }));
              });
            }),
          ],
        })
      );
    }
    const unused = save.coupons.filter((c) => !c.usedAt).sort((a, b) => b.boughtAt - a.boughtAt);
    const used = save.coupons.filter((c) => c.usedAt).sort((a, b) => b.boughtAt - a.boughtAt).slice(0, 10);
    const mine = [...unused, ...used];
    const list = el('div', { className: 'my-coupons' });
    for (const rec of mine) {
      const def = couponLookup(save, rec.couponId);
      if (!def) continue;
      list.append(
        el('div', {
          className: `my-coupon${rec.usedAt ? ' is-used' : ''}`,
          children: [
            el('span', { className: 'my-coupon-emoji', text: def.emoji }),
            el('span', { className: 'my-coupon-title', text: def.title }),
            rec.usedAt
              ? el('span', { className: 'my-coupon-state', text: `✓ ${t('couponUsed')}` })
              : el('button', {
                  className: 'btn btn-primary btn-price',
                  text: t('couponUseBtn'),
                  attrs: { type: 'button' },
                  onClick: () =>
                    opts.onRequestParentPin(`🔑 ${t('pinTitleCheck')}`, () =>
                      commit(markCouponUsed(opts.getSave(), rec.boughtAt))
                    ),
                }),
          ],
        })
      );
    }
    return el('div', {
      className: 'rewards-sections crayon-frame',
      children: [
        el('p', { className: 'rewards-tip', text: t('realTip') }),
        mine.length ? el('h2', { className: 'rewards-h2', text: `🎟️ ${t('myCoupons')}` }) : null,
        mine.length ? list : null,
        el('h2', { className: 'rewards-h2', text: `🛒 ${t('realShop')}` }),
        grid,
      ],
    });
  };

  function render() {
    const save = opts.getSave();
    const tabBtn = (id: Tab, label: string) =>
      el('button', {
        className: `btn-filter${tab === id ? ' is-selected' : ''}`,
        text: label,
        attrs: { type: 'button', role: 'tab', 'aria-selected': String(tab === id) },
        onClick: () => {
          tab = id;
          toast = '';
          render();
        },
      });

    const chestRow = el('section', {
      className: 'chest-bar crayon-frame',
      children: save.chests.length
        ? [
            el('div', {
              className: 'chest-pile',
              children: save.chests.map((r) =>
                el('button', {
                  className: `chest-mini-btn chest-mini chest-${r}`,
                  children: [chestVisual(r, false)],
                  attrs: { type: 'button', 'aria-label': t('openThisChest', { chest: chestName(r) }) },
                  onClick: () => doOpenChest(r),
                })
              ),
            }),
            el('button', {
              className: 'btn btn-accent btn-open-chest',
              children: [artText(`🎁 ${t('openChestBtn', { count: save.chests.length })}`, '🎁', () => chestIcon(save.chests[0]))],
              attrs: { type: 'button' },
              onClick: () => doOpenChest(),
            }),
          ]
        : [el('p', { className: 'rewards-tip', text: t('noChests') })],
    });

    const wishId = save.wishlistId;
    const wishPrice = wishId ? defPrice(wishId) : 0;
    const wishPct = wishPrice > 0 ? Math.max(0, Math.min(100, Math.round((save.coins / wishPrice) * 100))) : 0;
    const wishBar = el('section', {
      className: 'wish-bar crayon-frame',
      children: [
        el('h2', { text: `⭐ ${t('wishlistTitle')}` }),
        wishId
          ? el('div', {
              children: [
                el('p', { className: 'wish-copy', text: defName(wishId) }),
                el('div', {
                  className: 'wish-track',
                  attrs: { role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': String(wishPrice), 'aria-valuenow': String(Math.min(save.coins, wishPrice)) },
                  children: [el('div', { className: 'wish-fill' })],
                }),
                el('p', {
                  className: 'wish-copy',
                  text:
                    save.coins >= wishPrice
                      ? t('wishlistReady', { name: defName(wishId) })
                      : `${t('wishlistKeepGoing', { name: defName(wishId) })} ${t('wishlistProgress', { have: save.coins, price: wishPrice })}`,
                }),
              ],
            })
          : el('p', { className: 'rewards-tip', text: t('wishlistEmpty') }),
      ],
    });
    const fill = wishBar.querySelector('.wish-fill') as HTMLElement | null;
    if (fill) fill.style.width = `${wishPct}%`;

    const look = previewLook(save);
    const mirror = el('section', {
      className: 'style-mirror crayon-frame',
      children: [
        tryOn ? el('p', { className: 'style-tryon-pill', text: t('tryOnActive') }) : el('h2', { text: t('styleMirrorTitle') }),
        el('div', {
          className: 'style-podium',
          children: [createHeroAvatar(save.heroId, 180, 'marble-art-img', look)],
        }),
        el('div', {
          className: 'style-mirror-actions',
          children: [
            tryOn
              ? el('button', {
                  className: 'btn btn-secondary',
                  text: t('clearTryOn'),
                  attrs: { type: 'button' },
                  onClick: () => {
                    tryOn = null;
                    render();
                  },
                })
              : null,
            el('button', {
              className: 'btn btn-secondary',
              text: `✨ ${t('randomizeLook')}`,
              attrs: { type: 'button' },
              onClick: () => {
                playSfx('click', muted());
                tryOn = null;
                commit(randomizeOwnedLook(opts.getSave()), t('randomizedLook'));
              },
            }),
          ],
        }),
        el('div', {
          className: 'preset-row',
          children: [0, 1, 2].map((idx) => {
            const preset = save.presets[idx];
            const name = preset?.name ?? t('presetDefault', { n: idx + 1 });
            return el('div', {
              className: 'preset-slot',
              children: [
                el('span', { className: 'preset-name', text: preset ? name : t('presetEmpty') }),
                el('button', {
                  className: 'btn btn-secondary',
                  text: t('presetSave'),
                  attrs: { type: 'button' },
                  onClick: () => commit(saveOutfitPreset(opts.getSave(), idx, name), t('presetSaved', { name })),
                }),
                el('button', {
                  className: 'btn btn-primary',
                  text: t('presetWear'),
                  attrs: preset ? { type: 'button' } : { type: 'button', disabled: 'true' },
                  onClick: () => {
                    if (!preset) return;
                    tryOn = null;
                    commit(applyOutfitPreset(opts.getSave(), idx), t('presetWorn', { name }));
                  },
                }),
                el('button', {
                  className: 'btn btn-secondary',
                  text: t('presetDelete'),
                  attrs: preset ? { type: 'button' } : { type: 'button', disabled: 'true' },
                  onClick: () => {
                    if (!preset) return;
                    commit(deleteOutfitPreset(opts.getSave(), idx), t('presetDeleted'));
                  },
                }),
              ],
            });
          }),
        }),
      ],
    });

    const body =
      tab === 'stuff' ? renderStuff(save) : tab === 'shop' ? renderShop(save) : tab === 'training' ? renderTraining(save) : renderReal(save);

    root.replaceChildren(
      el('header', {
        className: 'rewards-header crayon-frame',
        children: [
          el('button', {
            className: 'btn btn-secondary',
            text: `← ${t('backToMap')}`,
            attrs: { type: 'button' },
            onClick: () => opts.onBack(),
          }),
          el('div', {
            className: 'rewards-title',
            children: [
              createHeroAvatar(save.heroId, 96, 'marble-art-img', look),
              el('div', {
                children: [
                  el('h1', { text: t('styleStudioTitle') }),
                  el('p', { className: 'dress-hint', text: t('rewardsTitle', { name: opts.heroName }) }),
                ],
              }),
              el('span', { className: 'level-badge', text: t('levelShort', { level: levelFromXp(save.xp).level }) }),
            ],
          }),
          el('span', { className: 'coin-pill', children: [artText(`🪙 ${save.coins}`)] }),
        ],
      }),
      wishBar,
      mirror,
      el('div', {
        className: 'shop-side',
        children: [
          chestRow,
          el('div', {
            className: 'subject-filter-bar rewards-tabs',
            attrs: { role: 'tablist' },
            children: [
              tabBtn('stuff', `🎒 ${t('tabStuff')}`),
              tabBtn('shop', `🛒 ${t('tabShop')}`),
              tabBtn('training', `💪 ${t('tabTraining')}`),
              tabBtn('real', `🎟️ ${t('tabReal')}`),
            ],
          }),
          el('p', { className: `rewards-toast${toast ? '' : ' is-hidden'}`, attrs: { role: 'status' }, text: toast }),
          body,
        ],
      })
    );
    // One row to swipe: a kind picked at its far end stays in view
    const pill = root.querySelector<HTMLElement>('.cat-pills .is-selected');
    const row = pill?.parentElement;
    if (pill && row) row.scrollLeft = pill.offsetLeft - row.offsetLeft - (row.clientWidth - pill.offsetWidth) / 2;
  }

  render();
  return { element: root, cleanup: () => {} };
}
