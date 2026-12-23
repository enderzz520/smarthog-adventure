import { playSfx } from '../audio';
import { t } from '../i18n';
import {
  COUPONS,
  COUPON_BY_ID,
  ITEMS,
  ITEM_BY_ID,
  SKINS,
  TRAINING,
  TRAINING_COSTS,
  TRAINING_MAX,
  CHEST_ART,
  buy,
  levelFromXp,
  buyCoupon,
  equip,
  itemArtUrl,
  markCouponUsed,
  openChest,
  train,
  type ChestPrize,
  type ItemDef,
  type SkinDef,
} from '../rewards';
import type { ChestRarity, ItemSlot, SaveState } from '../types';
import { openNativeDialog, type DialogHandle } from './dialogs';
import { createHeroAvatar, el } from './dom';

type Tab = 'stuff' | 'shop' | 'training' | 'real';

const SLOT_ORDER: ItemSlot[] = ['wand', 'hat', 'shield', 'pet'];
const SLOT_LABEL: Record<ItemSlot, string> = {
  wand: '🪄 Wands',
  hat: '🎩 Hats',
  shield: '🛡️ Shields',
  pet: '🐾 Pets',
  hair: '💇 Hair',
  glasses: '👓 Glasses',
  makeup: '✨ Face Paint',
  cape: '🦋 Capes',
};
const CHEST_EMOJI: Record<ChestRarity, string> = { wood: '📦', silver: '🎁', gold: '👑' };

export function chestName(r: ChestRarity): string {
  return r === 'gold' ? t('chestGold') : r === 'silver' ? t('chestSilver') : t('chestWood');
}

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
    const url = itemArtUrl(def.id);
    if (url) return el('img', { className: `item-art item-art-${size}`, attrs: { src: url, alt: '' } });
    return el('span', { className: `item-emoji item-art-${size}`, text: def.emoji });
  }
  const sw = el('span', { className: `skin-swatch item-art-${size}` });
  sw.style.background = def.swatch;
  return sw;
}

/** PIN pad dialog: mode 'set' asks twice; 'check' compares against pin. */
export function openParentPinDialog(opts: {
  mode: 'set' | 'check';
  pin?: string;
  title: string;
  onOk: (pin: string) => void;
}): DialogHandle {
  let first = '';
  const msg = el('p', {
    className: 'dialog-copy',
    text: opts.mode === 'set' ? t('pinSetPrompt') : t('pinCheckPrompt'),
  });
  const input = el('input', {
    className: 'pin-input',
    attrs: {
      type: 'password',
      inputmode: 'numeric',
      maxlength: '4',
      autocomplete: 'off',
      placeholder: '••••',
      'aria-label': t('pinCheckPrompt'),
    },
  });
  const status = el('p', { className: 'teacher-notice', attrs: { 'aria-live': 'polite' } });
  const form = el('form', {
    className: 'dialog-stack',
    children: [
      msg,
      input,
      el('button', { className: 'btn btn-primary btn-block', text: t('pinOk'), attrs: { type: 'submit' } }),
      status,
    ],
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const v = input.value.trim();
    input.value = '';
    if (!/^\d{4}$/.test(v)) {
      status.textContent = t('pinFourDigits');
      status.className = 'teacher-notice is-warn';
      return;
    }
    if (opts.mode === 'check') {
      if (v === opts.pin) {
        handle.close();
        opts.onOk(v);
      } else {
        status.textContent = t('pinWrong');
        status.className = 'teacher-notice is-warn';
      }
      return;
    }
    if (!first) {
      first = v;
      msg.textContent = t('pinSetAgain');
      status.textContent = '';
    } else if (v === first) {
      handle.close();
      opts.onOk(v);
    } else {
      first = '';
      msg.textContent = t('pinSetPrompt');
      status.textContent = t('pinMismatch');
      status.className = 'teacher-notice is-warn';
    }
  });
  const handle = openNativeDialog({
    titleId: 'dialog-pin-title',
    titleText: opts.title,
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
  window.setTimeout(() => input.focus(), 30);
  return handle;
}

/** Tap-to-open chest reveal. The prize is already in the save; this is the show. */
export function openChestDialog(opts: {
  rarity: ChestRarity;
  prize: ChestPrize;
  muted: boolean;
  onWear?: (itemId: string) => void;
  onClose?: () => void;
}): DialogHandle {
  const stage = el('div', { className: `chest-stage chest-stage-${opts.rarity}` });
  const hint = el('p', { className: 'chest-hint', text: t('chestTapToOpen') });
  const closedBtn = el('button', {
    className: 'chest-btn is-shaking',
    attrs: { type: 'button', 'aria-label': t('chestTapToOpen') },
    children: [chestVisual(opts.rarity, false)],
  });
  const actions = el('div', { className: 'chest-actions' });

  closedBtn.addEventListener('click', () => {
    playSfx('victory', opts.muted);
    const prize = opts.prize;
    const item = prize.kind === 'item' ? ITEM_BY_ID.get(prize.itemId) : undefined;
    stage.replaceChildren(
      el('div', { className: 'chest-opened', children: [chestVisual(opts.rarity, true)] }),
      item
        ? el('div', {
            className: `prize-card rarity-${item.rarity}`,
            children: [
              itemVisual(item, 'lg'),
              el('span', { className: 'prize-rarity', text: t(item.rarity === 'epic' ? 'rarityEpic' : item.rarity === 'rare' ? 'rarityRare' : 'rarityCommon') }),
              el('h3', { className: 'prize-name', text: item.name }),
              el('p', { className: 'prize-blurb', text: item.blurb }),
              item.effect ? el('p', { className: 'prize-effect', text: item.effect }) : null,
            ],
          })
        : el('div', {
            className: 'prize-card rarity-coins',
            children: [
              el('span', { className: 'item-emoji item-art-lg', text: '🪙' }),
              el('h3', { className: 'prize-name', text: t('chestCoins', { coins: prize.kind === 'coins' ? prize.coins : 0 }) }),
            ],
          })
    );
    hint.textContent = t('chestYay');
    actions.replaceChildren(
      ...[
      item && opts.onWear
        ? el('button', {
            className: 'btn btn-primary',
            text: `✨ ${t('wearIt')}`,
            attrs: { type: 'button' },
            onClick: () => {
              opts.onWear?.(item.id);
              handle.close();
            },
          })
        : null,
      el('button', {
        className: 'btn btn-accent',
        text: `🎉 ${t('chestYayBtn')}`,
        attrs: { type: 'button' },
        onClick: () => handle.close(),
      }),
      ].filter((n): n is HTMLButtonElement => n !== null)
    );
  });

  stage.append(closedBtn);
  const handle = openNativeDialog({
    titleId: 'dialog-chest-title',
    titleText: `${CHEST_EMOJI[opts.rarity]} ${chestName(opts.rarity)}`,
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
  heroName: string;
  onBack: () => void;
}): { element: HTMLElement; cleanup: () => void } {
  const root = el('main', { className: 'screen screen-rewards' });
  let tab: Tab = 'stuff';
  let toast = '';

  const muted = () => opts.getSave().muted;
  const commit = (next: SaveState, msg = '') => {
    opts.commit(next);
    toast = msg;
    render();
  };

  const doOpenChest = () => {
    const res = openChest(opts.getSave());
    if (!res) return;
    commit(res.save);
    openChestDialog({
      rarity: res.rarity,
      prize: res.prize,
      muted: muted(),
      onWear: (id) => commit(equip(opts.getSave(), id), t('nowWearing', { name: ITEM_BY_ID.get(id)?.name ?? '' })),
    });
  };

  const priceBtn = (price: number, onBuy: () => void) => {
    const coins = opts.getSave().coins;
    const short = price - coins;
    return el('button', {
      className: `btn ${short > 0 ? 'btn-secondary is-disabled' : 'btn-accent'} btn-price`,
      text: short > 0 ? t('needMore', { coins: short }) : `🪙 ${price}`,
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

  const renderStuff = (save: SaveState) => {
    const wrap = el('div', { className: 'rewards-sections' });
    for (const slot of SLOT_ORDER) {
      const owned = ITEMS.filter((i) => i.slot === slot && save.owned.includes(i.id));
      const grid = el('div', { className: 'shop-grid' });
      for (const item of owned) {
        const on = save.equipped[slot] === item.id;
        grid.append(
          itemCard(
            item,
            el('button', {
              className: `btn ${on ? 'btn-primary' : 'btn-secondary'} btn-price`,
              text: on ? `✓ ${t('wearing')}` : t('wear'),
              attrs: { type: 'button' },
              onClick: () => {
                playSfx('click', muted());
                commit(equip(opts.getSave(), item.id));
              },
            }),
            on
          )
        );
      }
      if (!owned.length) grid.append(el('p', { className: 'empty-note', text: t('nothingYet') }));
      wrap.append(el('h2', { className: 'rewards-h2', text: SLOT_LABEL[slot] }), grid);
    }
    const skinGrid = el('div', { className: 'shop-grid' });
    for (const skin of SKINS.filter((s) => save.owned.includes(s.id))) {
      const on = save.equipped.skin === skin.id;
      skinGrid.append(
        itemCard(
          skin,
          el('button', {
            className: `btn ${on ? 'btn-primary' : 'btn-secondary'} btn-price`,
            text: on ? `✓ ${t('wearing')}` : t('wear'),
            attrs: { type: 'button' },
            onClick: () => commit(equip(opts.getSave(), skin.id)),
          }),
          on
        )
      );
    }
    wrap.append(el('h2', { className: 'rewards-h2', text: `🎨 ${t('skins')}` }), skinGrid);
    return wrap;
  };

  const renderShop = (save: SaveState) => {
    const wrap = el('div', { className: 'rewards-sections' });
    const forSale = [...SKINS, ...ITEMS].filter((d) => d.price > 0 && !save.owned.includes(d.id));
    const grid = el('div', { className: 'shop-grid' });
    for (const def of forSale) {
      grid.append(
        itemCard(
          def,
          priceBtn(def.price, () => {
            const next = buy(opts.getSave(), def.id);
            if (next) commit(equip(next, def.id), t('bought', { name: def.name }));
          })
        )
      );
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
              : priceBtn(TRAINING_COSTS[lvl], () => {
                  const next = train(opts.getSave(), kind);
                  if (next) commit(next, t('trained', { name: def.name, lvl: lvl + 1 }));
                }),
          ],
        })
      );
    }
    return el('div', {
      className: 'rewards-sections',
      children: [el('p', { className: 'rewards-tip', text: t('trainTip') }), grid],
    });
  };

  const renderReal = (save: SaveState) => {
    const grid = el('div', { className: 'shop-grid coupon-grid' });
    for (const c of COUPONS) {
      grid.append(
        el('article', {
          className: 'shop-card coupon-card',
          children: [
            el('span', { className: 'item-emoji item-art-md', text: c.emoji }),
            el('h3', { className: 'shop-name', text: c.title }),
            el('p', { className: 'shop-blurb', text: c.detail }),
            priceBtn(c.price, () => {
              const s = opts.getSave();
              if (!s.parentPin) {
                commit(s, t('askGrownupPin'));
                return;
              }
              openParentPinDialog({
                mode: 'check',
                pin: s.parentPin,
                title: `🔑 ${t('pinTitleCheck')}`,
                onOk: () => {
                  const next = buyCoupon(opts.getSave(), c.id);
                  if (next) commit(next, t('couponBought', { title: c.title }));
                },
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
      const def = COUPON_BY_ID.get(rec.couponId);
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
                  onClick: () => {
                    const s = opts.getSave();
                    if (!s.parentPin) {
                      commit(s, t('askGrownupPin'));
                      return;
                    }
                    openParentPinDialog({
                      mode: 'check',
                      pin: s.parentPin,
                      title: `🔑 ${t('pinTitleCheck')}`,
                      onOk: () => commit(markCouponUsed(opts.getSave(), rec.boughtAt)),
                    });
                  },
                }),
          ],
        })
      );
    }
    return el('div', {
      className: 'rewards-sections',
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
      className: 'chest-bar',
      children: save.chests.length
        ? [
            el('div', {
              className: 'chest-pile',
              children: save.chests.map((r) => el('span', { className: `chest-mini chest-${r}`, text: CHEST_EMOJI[r] })),
            }),
            el('button', {
              className: 'btn btn-accent btn-open-chest',
              text: `🎁 ${t('openChestBtn', { count: save.chests.length })}`,
              attrs: { type: 'button' },
              onClick: doOpenChest,
            }),
          ]
        : [el('p', { className: 'rewards-tip', text: t('noChests') })],
    });

    const body =
      tab === 'stuff' ? renderStuff(save) : tab === 'shop' ? renderShop(save) : tab === 'training' ? renderTraining(save) : renderReal(save);

    root.replaceChildren(
      el('header', {
        className: 'rewards-header',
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
              createHeroAvatar(save.heroId, 96, 'marble-art-img', save.equipped),
              el('div', {
                children: [
                  el('h1', { text: t('rewardsTitle', { name: opts.heroName }) }),
                  el('p', { className: 'dress-hint', text: t('dressUpHint') }),
                ],
              }),
              el('span', { className: 'level-badge', text: t('levelShort', { level: levelFromXp(save.xp).level }) }),
            ],
          }),
          el('span', { className: 'coin-pill', text: `🪙 ${save.coins}` }),
        ],
      }),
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
      body
    );
  }

  render();
  return { element: root, cleanup: () => {} };
}
