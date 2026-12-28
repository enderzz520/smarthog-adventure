import { playSfx } from '../audio';
import { t, type I18nKey } from '../i18n';
import { localDateKey } from '../rewards';
import { MINI_GAME_IDS } from '../storage';
import type { SaveState } from '../types';
import { ART_ASSETS, drawnEl as el, uiArt } from './dom';

export function dockCard(opts: {
  id: string;
  icon: string;
  /** A picture in place of the icon */
  art?: string;
  title: string;
  sub: string;
  badges?: Array<Node | null>;
  muted: boolean;
  onClick: () => void;
}): HTMLElement {
  return el('button', {
    className: `dock-card crayon-frame dock-${opts.id}`,
    attrs: { type: 'button' },
    onClick: () => {
      playSfx('click', opts.muted);
      opts.onClick();
    },
    children: [
      opts.art ? el('img', { className: 'dock-art', attrs: { src: opts.art, alt: '' } }) : el('span', { className: 'dock-icon', text: opts.icon }),
      el('div', {
        className: 'dock-copy',
        children: [
          el('strong', { className: 'dock-title', text: opts.title }),
          el('span', { className: 'dock-sub', text: opts.sub }),
        ],
      }),
      el('div', { className: 'dock-badges', children: opts.badges ?? [] }),
    ],
  });
}

const pill = (text: string, ready = false) => el('span', { className: `dock-pill${ready ? ' is-ready' : ''}`, text });

/** The way sign to the sisters' Boss, on the home page and the Play page */
export const bossCard = (muted: boolean, onClick: () => void, badges?: Array<Node | null>): HTMLElement =>
  dockCard({ id: 'boss', icon: '⛈️', art: ART_ASSETS.bossStormKing, title: t('dockBossTitle'), sub: t('dockBossSub'), badges, muted, onClick });

function menuScreen(icon: string, title: string, cards: HTMLElement[]): HTMLElement {
  return el('main', {
    className: 'screen screen-menu',
    children: [
      el('h1', { className: 'section-heading crayon-frame', text: `${icon} ${title}` }),
      el('section', { className: 'activity-dock', children: cards }),
    ],
  });
}

/** Short notes on the four houses of the town map. */
export function townNotes(save: SaveState): Partial<Record<'factory' | 'contracts', string>> {
  const stallCount = save.stallListings.filter((l) => !l.soldTo).length;
  const jobs = save.contracts.active.length;
  return {
    factory:
      save.factory.lastDailyGatherDate !== localDateKey()
        ? t('dockBasketReady')
        : stallCount > 0
          ? t('dockStallCount', { count: stallCount })
          : undefined,
    contracts: jobs > 0 ? t('dockActiveContracts', { count: jobs }) : undefined,
  };
}

export function renderPlayScreen(opts: {
  save: SaveState;
  onOpenMiniGames: () => void;
  onOpenCoop: () => void;
  onOpenBossBridge: () => void;
}): HTMLElement {
  const { save } = opts;
  const { muted } = save;
  const today = localDateKey();
  const stars = Object.values(save.miniGames.starsByGame).reduce((sum, n) => sum + (Number(n) || 0), 0);
  return menuScreen('🎮', t('playTitle'), [
    dockCard({
      id: 'workshop',
      icon: '🧩',
      title: t('dockWorkshopTitle'),
      sub: t('dockWorkshopSub'),
      badges: [
        pill(t('dockWorkshopStars', { stars })),
        MINI_GAME_IDS.some((id) => save.miniGames.daily[id]?.date !== today || !save.miniGames.daily[id]?.done.includes(0))
          ? pill(`● ${t('dockDailyDot')}`, true)
          : null,
      ],
      muted,
      onClick: opts.onOpenMiniGames,
    }),
    dockCard({
      id: 'coop',
      icon: '👯',
      title: t('dockCoopTitle'),
      sub: t('dockCoopSub'),
      badges: [
        pill(t('dockSisterStars', { have: save.coop.sisterStars % 5 })),
        save.coop.teamChestCount > 0 ? pill(t('dockTeamChestReady'), true) : null,
      ],
      muted,
      onClick: opts.onOpenCoop,
    }),
    bossCard(muted, opts.onOpenBossBridge, [
      pill(t('dockBossSame')),
      save.coop.daily.bridgeDash?.date !== today || !save.coop.daily.bridgeDash.done.includes(0) ? pill(`● ${t('dockBossNew')}`, true) : null,
    ]),
  ]);
}

const TABS = [
  { id: 'today', key: 'navToday' },
  { id: 'islands', key: 'navIslands' },
  { id: 'library', key: 'navLibrary' },
  { id: 'play', key: 'navPlay' },
  { id: 'parent', key: 'navParent' },
] as const satisfies ReadonlyArray<{ id: string; key: I18nKey }>;

export type NavTab = (typeof TABS)[number]['id'];

/** The bar at the bottom of every menu. `show(null)` hides it during runs. */
export function createNavBar(onSelect: (tab: NavTab) => void): { element: HTMLElement; show: (tab: NavTab | null) => void } {
  const buttons = TABS.map((tab) =>
    el('button', {
      className: 'nav-tab',
      attrs: { type: 'button' },
      children: [
        el('img', { className: 'nav-tab-icon', attrs: { src: uiArt(`nav_${tab.id}`), alt: '', draggable: 'false' } }),
        el('span', { text: t(tab.key) }),
      ],
      onClick: () => onSelect(tab.id),
    })
  );
  const element = el('nav', { className: 'nav-bar', attrs: { 'aria-label': t('navLabel') }, children: buttons });
  return {
    element,
    show: (active) => {
      document.body.classList.toggle('has-nav', active !== null);
      TABS.forEach((tab, i) => {
        if (tab.id === active) buttons[i].setAttribute('aria-current', 'page');
        else buttons[i].removeAttribute('aria-current');
      });
    },
  };
}
