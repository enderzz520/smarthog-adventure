import { ITEM_BY_ID, SKIN_BY_ID, checkedInToday, liveStreak, levelFromXp, localDateKey, petLevelFromXp, type StageAward } from '../rewards';
import { getFxQuote } from '../economy/stocks';
import { MATERIALS, type IslandPlatinumStatus } from '../economy/factory';
import { chestName } from './rewards';
import { playSfx } from '../audio';
import { t } from '../i18n';
import { isStageUnlocked } from '../storage';
import type {
  Equipped,
  HeroId,
  IslandData,
  MaterialId,
  MiniGameId,
  MissedAnswerRecord,
  SaveState,
  SpeedMultiplier,
  StageData,
  StageResult,
} from '../types';
import {
  BIOME_VISUALS,
  COMING_SOON_ISLANDS,
  ISLAND_STICKER_POOL,
  PLAYABLE_ISLANDS,
  SPEED_STEPS,
  bindLongPress,
  buildFilteredStages,
  createHeroAvatar,
  createIslandMascotBadge,
  createIslandThumbSvg,
  el,
  getSpeedVisual,
  getStageSubjectSummary,
  getSubjectVisual,
  type SubjectFilterId,
} from './dom';

export interface IslandSummary {
  age: number;
  topicCount: number;
  stageCount: number;
}

export interface UtilityHandlers {
  save: SaveState;
  onToggleMute: () => void;
  onSelectSpeed: (speed: SpeedMultiplier) => void;
  onSelectHero?: (heroId: HeroId) => void;
  onToggleReducedMotion: () => void;
  onOpenCredits: () => void;
  onOpenTodaySummary?: () => void;
  onOpenSaveTransfer?: () => void;
  onOpenParentMenu?: () => void;
}

function createSpeedGroup(
  current: SpeedMultiplier,
  onSelect: (speed: SpeedMultiplier) => void
): HTMLElement {
  return el('div', {
    className: 'speed-selector-bar',
    attrs: { role: 'group', 'aria-label': t('speedLabel') },
    children: SPEED_STEPS.map((sp) => {
      const v = getSpeedVisual(sp);
      return el('button', {
        className: `btn-speed ${v.cls}${current === sp ? ' is-selected' : ''}`,
        text: `${v.icon} ${v.label}`,
        attrs: {
          type: 'button',
          'aria-pressed': String(current === sp),
        },
        onClick: () => onSelect(sp),
      });
    }),
  });
}

function createHeroPicker(
  current: HeroId,
  onSelect: (heroId: HeroId) => void
): HTMLElement {
  return el('div', {
    className: 'hero-picker-group',
    attrs: { role: 'group', 'aria-label': t('heroSwitchLabel') },
    children: [
      el('button', {
        className: `btn-hero-pick is-smarthog${current === 'smarthog' ? ' is-selected' : ''}`,
        text: `⚔️ ${t('heroSmartHog')}`,
        attrs: {
          type: 'button',
          'aria-pressed': String(current === 'smarthog'),
        },
        onClick: () => onSelect('smarthog'),
      }),
      el('button', {
        className: `btn-hero-pick is-eggyman${current === 'marble' ? ' is-selected' : ''}`,
        text: `🥚 ${t('heroMarble')}`,
        attrs: {
          type: 'button',
          'aria-pressed': String(current === 'marble'),
        },
        onClick: () => onSelect('marble'),
      }),
      el('button', {
        className: `btn-hero-pick is-rosebud${current === 'rosebud' ? ' is-selected' : ''}`,
        text: `🌹 ${t('heroRosebud')}`,
        attrs: {
          type: 'button',
          'aria-pressed': String(current === 'rosebud'),
        },
        onClick: () => onSelect('rosebud'),
      }),
    ],
  });
}

function createUtilityBar(handlers: UtilityHandlers, showHeroSwitch = false): HTMLElement {
  const activeHero: HeroId = handlers.save.heroId ?? 'smarthog';
  return el('div', {
    className: 'utility-bar',
    children: [
      showHeroSwitch && handlers.onSelectHero
        ? createHeroPicker(activeHero, handlers.onSelectHero)
        : null,
      createSpeedGroup(handlers.save.speedMultiplier ?? 1, handlers.onSelectSpeed),
      el('button', {
        className: `btn-utility${handlers.save.muted ? ' is-off' : ''}`,
        text: handlers.save.muted ? `🔇 ${t('soundOff')}` : `🔊 ${t('soundOn')}`,
        attrs: {
          type: 'button',
          'aria-pressed': String(!handlers.save.muted),
        },
        onClick: () => handlers.onToggleMute(),
      }),
      el('button', {
        className: `btn-utility${handlers.save.reducedMotion ? ' is-active' : ''}`,
        text: handlers.save.reducedMotion
          ? `🌿 ${t('calmMotionOn')}`
          : `✨ ${t('calmMotionOff')}`,
        attrs: {
          type: 'button',
          'aria-pressed': String(handlers.save.reducedMotion),
        },
        onClick: () => handlers.onToggleReducedMotion(),
      }),
      handlers.onOpenTodaySummary
        ? el('button', {
            className: 'btn-utility',
            text: `🌞 ${t('todaySummaryBtn')}`,
            attrs: { type: 'button' },
            onClick: () => handlers.onOpenTodaySummary?.(),
          })
        : null,
      handlers.onOpenSaveTransfer
        ? el('button', {
            className: 'btn-utility',
            text: `💾 ${t('syncSaveBtn')}`,
            attrs: { type: 'button' },
            onClick: () => handlers.onOpenSaveTransfer?.(),
          })
        : null,
      handlers.onOpenParentMenu
        ? el('button', {
            className: 'btn-utility',
            text: `🔑 ${t('parentBtn')}`,
            attrs: { type: 'button' },
            onClick: () => handlers.onOpenParentMenu?.(),
          })
        : null,
      el('button', {
        className: 'btn-utility',
        text: `ℹ️ ${t('creditsBtn')}`,
        attrs: { type: 'button' },
        onClick: () => handlers.onOpenCredits(),
      }),
    ],
  });
}

function countIslandStars(save: SaveState, age: number): number {
  let sum = 0;
  const prefix = `${age}-`;
  for (const [k, v] of Object.entries(save.stageStars)) {
    if (k.startsWith(prefix)) sum += v;
  }
  return sum;
}

function getIslandTag(age: number): string {
  if (age === 4) return t('island4Tag');
  if (age === 6) return t('island6Tag');
  if (age === 7) return t('island7Tag');
  if (age === 8) return t('island8Tag');
  if (age === 9) return t('island9Tag');
  return t('comingSoon');
}

const MINI_GAME_IDS: readonly MiniGameId[] = ['wordwheel', 'starstruck', 'sudoku', 'jigsaw', 'tangram', 'coder', 'balance', 'rhythm'];

export interface StagePostExtras {
  materialsGained?: Partial<Record<MaterialId, number>>;
  capturedPets?: Array<{ id: string; name: string; emoji: string; kind: 'monster' | 'boss'; isNew: boolean }>;
  starlightAwarded?: number;
  marketNews?: string;
  petLeveledUp?: { name: string; level: number };
}

export function renderWorldScreen(opts: {
  save: SaveState;
  summaries: Record<number, IslandSummary>;
  onSelectIsland: (age: number) => void;
  onOpenTeacherMenu: () => void;
  onOpenRewards: () => void;
  onOpenFactory: () => void;
  onOpenPets: () => void;
  onOpenStocks: () => void;
  onOpenContracts: () => void;
  onOpenMiniGames: (initialGame?: MiniGameId) => void;
  onOpenCoop: () => void;
  onOpenLibrary: () => void;
  onDismissCheers: () => void;
  breachedNotice?: string;
  onDismissBreach?: () => void;
  heroXp: Record<HeroId, number>;
  heroEquipped: Record<HeroId, Equipped>;
  utilities: UtilityHandlers;
}): { element: HTMLElement; cleanup: () => void } {
  const logoBtn = el('div', {
    className: 'marble-logo-wrap',
    attrs: {
      'aria-label': t('appTitle'),
      title: t('appTitle'),
    },
    children: [
      createHeroAvatar(opts.save.heroId, 88, 'logo-marble-img', opts.save.equipped),
      el('div', { className: 'logo-hold-ring', attrs: { 'aria-hidden': 'true' } }),
    ],
  });

  const openParentMenu = () => {
    playSfx('click', opts.save.muted);
    opts.onOpenTeacherMenu();
  };
  const unbindLongPress = bindLongPress(logoBtn, openParentMenu);

  const hero = el('header', {
    className: 'world-header',
    children: [
      el('div', {
        className: 'world-topbar',
        children: [
          el('div', {
            className: 'brand-lockup',
            children: [
              logoBtn,
              el('div', {
                className: 'brand-copy',
                children: [
                  el('h1', { className: 'brand-title', text: t('appTitle') }),
                  el('p', { className: 'brand-tagline', text: t('appTagline') }),
                ],
              }),
            ],
          }),
          createUtilityBar({ ...opts.utilities, onOpenParentMenu: openParentMenu }, true),
          createLevelBoard(opts.heroXp, opts.heroEquipped, opts.save.heroId),
          createStreakCard(opts.save),
        ],
      }),
      el('div', {
        className: 'story-banner',
        children: [
          el('span', { className: 'story-emoji', text: '🏝️' }),
          el('p', { text: t('storyBanner') }),
          opts.save.teacherUnlockAll
            ? el('span', { className: 'teacher-pill', text: `🔓 ${t('teacherUnlocked')}` })
            : null,
        ],
      }),
    ],
  });

  const unseenCheers = opts.save.coop.cheers.filter((c) => c.to === opts.save.heroId && !c.seen);
  const cheerBanner = unseenCheers.length
    ? (() => {
        const latest = unseenCheers[unseenCheers.length - 1];
        const fromName = BOARD_HEROES.find((h) => h.id === latest.from)?.name ?? 'Sister';
        return el('section', {
          className: 'sister-cheer-banner',
          attrs: { role: 'status' },
          children: [
            el('span', { className: 'sister-cheer-sticker', text: latest.sticker }),
            el('div', {
              className: 'sister-cheer-copy',
              children: [
                el('strong', { text: t('cheerBannerFrom', { from: fromName }) }),
                el('span', { text: latest.message }),
              ],
            }),
            el('button', {
              className: 'btn btn-accent',
              text: t('cheerBannerDismiss'),
              attrs: { type: 'button' },
              onClick: () => {
                playSfx('click', opts.save.muted);
                opts.onDismissCheers();
              },
            }),
          ],
        });
      })()
    : null;

  const wishId = opts.save.wishlistId;
  const wishPrice = wishId ? (ITEM_BY_ID.get(wishId)?.price ?? SKIN_BY_ID.get(wishId)?.price) : undefined;
  const wishReady = Boolean(
    wishId && wishPrice !== undefined && !opts.save.owned.includes(wishId) && opts.save.coins >= wishPrice
  );

  const workshopStars = Object.values(opts.save.miniGames.starsByGame).reduce(
    (sum, n) => sum + (Number.isFinite(Number(n)) ? Number(n) : 0),
    0
  );
  const today = localDateKey();
  const workshopDailyReady = MINI_GAME_IDS.some(
    (id) => opts.save.miniGames.lastDailyCoins[id] !== today
  );
  const sisterHave = opts.save.coop.sisterStars % 5;
  const basketReady = opts.save.factory.lastDailyGatherDate !== today;
  const stallCount = opts.save.stallListings.filter((l) => !l.soldTo).length;
  const petCount =
    opts.save.owned.filter((id) => ITEM_BY_ID.get(id)?.slot === 'pet').length +
    opts.save.pets.fused.length;
  const eqPetLv = opts.save.equipped.pet
    ? petLevelFromXp(opts.save.pets.growth[opts.save.equipped.pet]?.xp ?? 0).level
    : 0;
  const fx = getFxQuote(opts.save.market.fx);
  const activeContractsCount = opts.save.contracts.active.length;

  const breachBanner = opts.breachedNotice
    ? el('section', {
        className: 'breach-banner',
        attrs: { role: 'status' },
        children: [
          el('span', { className: 'breach-banner-copy', text: `⚠️ ${opts.breachedNotice}` }),
          el('button', {
            className: 'btn btn-secondary',
            text: t('breachNoticeDismiss'),
            attrs: { type: 'button' },
            onClick: () => {
              playSfx('click', opts.save.muted);
              opts.onDismissBreach?.();
            },
          }),
        ],
      })
    : null;

  const activityDock = el('section', {
    className: 'activity-dock',
    children: [
      el('button', {
        className: 'dock-card dock-shop',
        attrs: { type: 'button' },
        onClick: () => {
          playSfx('click', opts.save.muted);
          opts.onOpenRewards();
        },
        children: [
          el('span', { className: 'dock-icon', text: '🎨' }),
          el('div', {
            className: 'dock-copy',
            children: [
              el('strong', { className: 'dock-title', text: t('dockShopTitle') }),
              el('span', { className: 'dock-sub', text: t('dockShopSub') }),
            ],
          }),
          el('div', {
            className: 'dock-badges',
            children: [
              el('span', { className: 'coin-pill', text: `🪙 ${opts.save.coins}` }),
              opts.save.chests.length
                ? el('span', { className: 'chest-badge', text: `🎁 ${opts.save.chests.length}` })
                : null,
              wishReady ? el('span', { className: 'dock-pill is-ready', text: t('dockWishlistReady') }) : null,
            ],
          }),
        ],
      }),
      el('button', {
        className: 'dock-card dock-factory',
        attrs: { type: 'button' },
        onClick: () => {
          playSfx('click', opts.save.muted);
          opts.onOpenFactory();
        },
        children: [
          el('span', { className: 'dock-icon', text: '🏭' }),
          el('div', {
            className: 'dock-copy',
            children: [
              el('strong', { className: 'dock-title', text: t('dockFactoryTitle') }),
              el('span', { className: 'dock-sub', text: t('dockFactorySub') }),
            ],
          }),
          el('div', {
            className: 'dock-badges',
            children: [
              basketReady
                ? el('span', { className: 'dock-pill is-ready', text: `🧺 ${t('dockBasketReady')}` })
                : null,
              stallCount > 0
                ? el('span', { className: 'dock-pill', text: `🏪 ${t('dockStallCount', { count: stallCount })}` })
                : null,
            ],
          }),
        ],
      }),
      el('button', {
        className: 'dock-card dock-pets',
        attrs: { type: 'button' },
        onClick: () => {
          playSfx('click', opts.save.muted);
          opts.onOpenPets();
        },
        children: [
          el('span', { className: 'dock-icon', text: '🐾' }),
          el('div', {
            className: 'dock-copy',
            children: [
              el('strong', { className: 'dock-title', text: t('dockPetsTitle') }),
              el('span', { className: 'dock-sub', text: t('dockPetsSub') }),
            ],
          }),
          el('div', {
            className: 'dock-badges',
            children: [
              el('span', { className: 'dock-pill', text: `🐾 ${t('dockPetCount', { count: petCount })}` }),
              eqPetLv > 0
                ? el('span', { className: 'dock-pill is-ready', text: t('dockPetLv', { lv: eqPetLv }) })
                : null,
            ],
          }),
        ],
      }),
      el('button', {
        className: 'dock-card dock-stocks',
        attrs: { type: 'button' },
        onClick: () => {
          playSfx('click', opts.save.muted);
          opts.onOpenStocks();
        },
        children: [
          el('span', { className: 'dock-icon', text: '📈' }),
          el('div', {
            className: 'dock-copy',
            children: [
              el('strong', { className: 'dock-title', text: t('dockStocksTitle') }),
              el('span', { className: 'dock-sub', text: t('dockStocksSub') }),
            ],
          }),
          el('div', {
            className: 'dock-badges',
            children: [
              el('span', { className: 'dock-pill', text: `💱 ${t('dockFxBadge', { sym: fx.symbol, rate: fx.cashOutRate })}` }),
            ],
          }),
        ],
      }),
      el('button', {
        className: 'dock-card dock-contracts',
        attrs: { type: 'button' },
        onClick: () => {
          playSfx('click', opts.save.muted);
          opts.onOpenContracts();
        },
        children: [
          el('span', { className: 'dock-icon', text: '📜' }),
          el('div', {
            className: 'dock-copy',
            children: [
              el('strong', { className: 'dock-title', text: t('dockContractsTitle') }),
              el('span', { className: 'dock-sub', text: t('dockContractsSub') }),
            ],
          }),
          el('div', {
            className: 'dock-badges',
            children: [
              el('span', { className: 'dock-pill', text: `⭐ ${t('dockTrustScore', { score: opts.save.contracts.creditScore })}` }),
              activeContractsCount > 0
                ? el('span', { className: 'dock-pill is-ready', text: t('dockActiveContracts', { count: activeContractsCount }) })
                : null,
            ],
          }),
        ],
      }),
      el('button', {
        className: 'dock-card dock-workshop',
        attrs: { type: 'button' },
        onClick: () => {
          playSfx('click', opts.save.muted);
          opts.onOpenMiniGames();
        },
        children: [
          el('span', { className: 'dock-icon', text: '🧩' }),
          el('div', {
            className: 'dock-copy',
            children: [
              el('strong', { className: 'dock-title', text: t('dockWorkshopTitle') }),
              el('span', { className: 'dock-sub', text: t('dockWorkshopSub') }),
            ],
          }),
          el('div', {
            className: 'dock-badges',
            children: [
              el('span', { className: 'dock-pill', text: t('dockWorkshopStars', { stars: workshopStars }) }),
              workshopDailyReady
                ? el('span', { className: 'dock-pill is-ready', text: `● ${t('dockDailyDot')}` })
                : null,
            ],
          }),
        ],
      }),
      el('button', {
        className: 'dock-card dock-library',
        attrs: { type: 'button' },
        onClick: () => {
          playSfx('click', opts.save.muted);
          opts.onOpenLibrary();
        },
        children: [
          el('span', { className: 'dock-icon', text: '📚' }),
          el('div', {
            className: 'dock-copy',
            children: [
              el('strong', { className: 'dock-title', text: t('dockLibraryTitle') }),
              el('span', { className: 'dock-sub', text: t('dockLibrarySub') }),
            ],
          }),
          el('div', {
            className: 'dock-badges',
            children: [
              el('span', {
                className: 'dock-pill',
                text: `🗓️ ${t('dockLibraryDays', { count: opts.save.library.readDays.length })}`,
              }),
            ],
          }),
        ],
      }),
      el('button', {
        className: 'dock-card dock-coop',
        attrs: { type: 'button' },
        onClick: () => {
          playSfx('click', opts.save.muted);
          opts.onOpenCoop();
        },
        children: [
          el('span', { className: 'dock-icon', text: '👯' }),
          el('div', {
            className: 'dock-copy',
            children: [
              el('strong', { className: 'dock-title', text: t('dockCoopTitle') }),
              el('span', { className: 'dock-sub', text: t('dockCoopSub') }),
            ],
          }),
          el('div', {
            className: 'dock-badges',
            children: [
              el('span', { className: 'dock-pill', text: t('dockSisterStars', { have: sisterHave }) }),
              opts.save.coop.teamChestCount > 0
                ? el('span', { className: 'dock-pill is-ready', text: t('dockTeamChestReady') })
                : null,
            ],
          }),
        ],
      }),
    ],
  });

  // Playable Islands 6, 7, 8, 9 — bright glossy cards
  const playableGrid = el('div', { className: 'island-grid' });
  for (const age of PLAYABLE_ISLANDS) {
    const info = opts.summaries[age];
    const isAge78 = age === 7 || age === 8;
    const earned = countIslandStars(opts.save, age);
    const maxStars = info.stageCount * 3;
    const progressText = `★ ${t('starsProgress', { earned, total: maxStars })}`;

    const card = el('article', {
      className: `island-card island-age-${age}${isAge78 ? ' is-featured-78' : ''}`,
      children: [
        el('div', {
          className: `island-card-hero island-hero-${age}`,
          children: [
            el('div', {
              className: 'island-card-top',
              children: [
                el('span', { className: 'age-badge', text: t('ageBadge', { age }) }),
                isAge78
                  ? el('span', { className: 'featured-78-badge', text: `⭐ ${t('ages78Highlight')}` })
                  : null,
              ],
            }),
            createIslandMascotBadge(age),
          ],
        }),
        el('div', {
          className: 'island-card-body',
          children: [
            el('h2', { className: 'island-card-title', text: t('islandLabel', { age }) }),
            el('p', { className: 'island-card-tag', text: getIslandTag(age) }),
            el('div', {
              className: 'island-card-meta',
              children: [
                el('span', { text: t('topicsCount', { count: info.topicCount }) }),
                el('span', { text: '•' }),
                el('span', { text: t('stagesCount', { count: info.stageCount }) }),
              ],
            }),
            el('div', { className: 'island-card-progress', text: progressText }),
          ],
        }),
        el('div', {
          className: 'island-card-footer',
          children: [
            el('button', {
              className: 'btn btn-primary btn-block island-play-btn',
              text: `▶ ${t('play')} ${t('islandLabel', { age })}`,
              attrs: { type: 'button' },
              onClick: () => {
                playSfx('click', opts.save.muted);
                opts.onSelectIsland(age);
              },
            }),
          ],
        }),
      ],
    });
    playableGrid.append(card);
  }

  // Coming Soon islands (omitted cleanly when empty)
  const soonSection =
    COMING_SOON_ISLANDS.length > 0
      ? (() => {
          const soonTrack = el('div', { className: 'archipelago-soon-track' });
          for (const age of COMING_SOON_ISLANDS) {
            soonTrack.append(
              el('div', {
                className: 'soon-island-card',
                attrs: { 'aria-disabled': 'true' },
                children: [
                  createIslandThumbSvg(age, true),
                  el('div', {
                    className: 'soon-island-info',
                    children: [
                      el('span', { className: 'soon-age', text: t('islandLabel', { age }) }),
                      el('span', { className: 'soon-pill', text: `☁️ ${t('comingSoon')}` }),
                    ],
                  }),
                ],
              })
            );
          }
          return el('section', {
            className: 'world-section world-section-soon',
            children: [
              el('h2', {
                className: 'section-heading section-heading-muted',
                text: t('moreIslandsSoon'),
              }),
              soonTrack,
            ],
          });
        })()
      : null;

  const main = el('main', {
    className: 'screen screen-world',
    children: [
      hero,
      cheerBanner,
      breachBanner,
      activityDock,
      el('section', {
        className: 'world-section',
        children: [
          el('h2', { className: 'section-heading', text: t('playableNow') }),
          playableGrid,
        ],
      }),
      soonSection,
    ],
  });

  return {
    element: main,
    cleanup: unbindLongPress,
  };
}

export function renderIslandScreen(opts: {
  island: IslandData;
  save: SaveState;
  activeFilter: SubjectFilterId;
  onChangeFilter: (filter: SubjectFilterId) => void;
  onBack: () => void;
  onStartStage: (stage: StageData, isSubjectPractice: boolean, practiceList?: StageData[]) => void;
  onOpenStickerBook: () => void;
  onOpenReviewCove: () => void;
  platinum?: IslandPlatinumStatus;
  onClaimPlatinum?: () => void;
  utilities: UtilityHandlers;
}): HTMLElement {
  const isIsland4 = opts.island.age === 4;
  const missedCount = (opts.save.missedByIsland[String(opts.island.age)] ?? []).length;

  const specialActionBtn = isIsland4
    ? el('button', {
        className: 'btn btn-accent island-feature-btn',
        text: `📔 ${t('stickerBookBtn', { count: opts.save.stickers.length })}`,
        attrs: { type: 'button' },
        onClick: () => {
          playSfx('click', opts.save.muted);
          opts.onOpenStickerBook();
        },
      })
    : el('button', {
        className: `btn ${missedCount > 0 ? 'btn-accent' : 'btn-secondary'} island-feature-btn`,
        text: `🏝️ ${t('reviewCoveBtn', { count: missedCount })}`,
        attrs: { type: 'button' },
        onClick: () => {
          playSfx('click', opts.save.muted);
          opts.onOpenReviewCove();
        },
      });

  // Compute available subject buckets on this island (only render tabs that have questions)
  const bucketCounts: Record<Exclude<SubjectFilterId, 'mix'>, number> = {
    abacus: 0,
    math: 0,
    aussie: 0,
    science: 0,
    english: 0,
    more: 0,
  };
  for (const st of opts.island.stages) {
    for (const q of st.questions) {
      const bucket = getSubjectVisual(q.subject ?? st.subject).bucket;
      bucketCounts[bucket] += 1;
    }
  }

  const filterDefs: Array<{ id: SubjectFilterId; label: string; show: boolean }> = [
    { id: 'mix', label: `🌈 ${t('filterMix')}`, show: true },
    { id: 'abacus', label: `🧮 ${t('filterAbacus')}`, show: bucketCounts.abacus > 0 },
    { id: 'math', label: `🔢 ${t('filterMath')}`, show: bucketCounts.math > 0 },
    { id: 'aussie', label: `🦘 ${t('filterAussie')}`, show: bucketCounts.aussie > 0 },
    { id: 'science', label: `⚡ ${t('filterScience')}`, show: bucketCounts.science > 0 },
    { id: 'english', label: `📖 ${t('filterEnglish')}`, show: bucketCounts.english > 0 },
    { id: 'more', label: `🌍 ${t('filterMore')}`, show: bucketCounts.more > 0 },
  ];

  const activeFilter: SubjectFilterId = filterDefs.some(
    (f) => f.id === opts.activeFilter && f.show
  )
    ? opts.activeFilter
    : 'mix';

  const filterBar = el('div', {
    className: 'subject-filter-bar',
    attrs: { role: 'tablist', 'aria-label': t('filterMix') },
    children: filterDefs
      .filter((f) => f.show)
      .map((f) =>
        el('button', {
          className: `btn-filter${activeFilter === f.id ? ' is-selected' : ''}`,
          text: f.label,
          attrs: {
            type: 'button',
            role: 'tab',
            'aria-selected': String(activeFilter === f.id),
          },
          onClick: () => {
            if (activeFilter === f.id) return;
            playSfx('click', opts.save.muted);
            opts.onChangeFilter(f.id);
          },
        })
      ),
  });

  const platinumBanner =
    !isIsland4 && opts.platinum
      ? (() => {
          const p = opts.platinum;
          const pct = p.totalStages > 0 ? Math.min(100, Math.round((p.perfectCount / p.totalStages) * 100)) : 0;
          const fill = el('div', { className: 'platinum-bar-fill' });
          fill.style.width = `${pct}%`;
          return el('section', {
            className: `platinum-banner${p.readyToClaim ? ' is-ready' : ''}`,
            children: [
              el('div', {
                className: 'platinum-banner-copy',
                children: [
                  el('strong', {
                    className: 'platinum-banner-title',
                    text: p.claimed
                      ? t('platinumClaimed', { age: p.age })
                      : `💎 ${t('platinumProgress', { age: p.age, done: p.perfectCount, total: p.totalStages })}`,
                  }),
                  el('span', { className: 'platinum-banner-hint', text: t('platinumHint') }),
                  p.claimed ? null : el('div', { className: 'platinum-bar', children: [fill] }),
                ],
              }),
              p.readyToClaim && opts.onClaimPlatinum
                ? el('button', {
                    className: 'btn btn-accent',
                    text: `💎 ${t('platinumReady', { age: p.age })}`,
                    attrs: { type: 'button' },
                    onClick: () => {
                      playSfx('victory', opts.save.muted);
                      opts.onClaimPlatinum?.();
                    },
                  })
                : null,
            ],
          });
        })()
      : null;

  const header = el('header', {
    className: 'island-header',
    children: [
      el('div', {
        className: 'island-header-row',
        children: [
          el('button', {
            className: 'btn btn-secondary back-btn',
            text: `← ${t('backToMap')}`,
            attrs: { type: 'button' },
            onClick: () => {
              playSfx('click', opts.save.muted);
              opts.onBack();
            },
          }),
          el('div', {
            className: 'island-title-group',
            children: [
              el('span', { className: 'age-badge', text: t('ageBadge', { age: opts.island.age }) }),
              el('h1', { className: 'island-heading', text: t('islandLabel', { age: opts.island.age }) }),
            ],
          }),
          createUtilityBar(opts.utilities, false),
        ],
      }),
      el('div', {
        className: 'island-sub-row',
        children: [
          el('p', {
            className: 'island-sub-copy',
            text: `${getIslandTag(opts.island.age)} • ${t('topicsCount', { count: opts.island.topicCount })}`,
          }),
          specialActionBtn,
        ],
      }),
      platinumBanner,
      filterBar,
    ],
  });

  const isPracticeFilter = activeFilter !== 'mix';
  const displayedStages = isPracticeFilter
    ? buildFilteredStages(opts.island.age, opts.island.stages, activeFilter)
    : opts.island.stages;

  const stageGrid = el('div', { className: 'stage-grid' });
  for (const stage of displayedStages) {
    const unlocked = isPracticeFilter || isStageUnlocked(opts.save, opts.island.age, stage.index);
    const stars = isPracticeFilter ? 0 : (opts.save.stageStars[`${opts.island.age}-${stage.index}`] ?? 0);
    const biome = BIOME_VISUALS[stage.biome] ?? BIOME_VISUALS.meadow;

    const progressBadge = isPracticeFilter
      ? el('span', { className: 'stage-practice-pill', text: t('practiceBadge') })
      : isIsland4
        ? el('div', {
            className: `stage-badge-i4${stars > 0 ? ' is-done' : ''}`,
            text: stars > 0 ? `✓ 🌟 ${t('island4DoneBadge')}` : '✨',
          })
        : el('div', {
            className: 'stage-stars',
            attrs: { 'aria-label': `${stars} of 3 stars` },
            children: [1, 2, 3].map((n) =>
              el('span', {
                className: `star-pip${stars >= n ? ' is-earned' : ''}`,
                text: stars >= n ? '★' : '☆',
              })
            ),
          });

    const cardBtn = el('button', {
      className: `stage-card biome-${stage.biome}${unlocked ? '' : ' is-locked'}`,
      attrs: {
        type: 'button',
        ...(unlocked ? {} : { disabled: 'true', 'aria-disabled': 'true' }),
      },
      children: [
        el('div', {
          className: 'stage-card-banner',
          children: [
            el('span', { className: 'stage-biome-icon', text: biome.icon }),
            el('span', { className: 'stage-num', text: t('stageNumber', { num: stage.index + 1 }) }),
            unlocked ? progressBadge : el('span', { className: 'stage-lock', text: '🔒' }),
          ],
        }),
        el('div', {
          className: 'stage-card-body',
          children: [
            el('h2', { className: 'stage-title', text: stage.title }),
            el('div', { className: 'stage-subjects', text: getStageSubjectSummary(stage) }),
            el('p', {
              className: 'stage-meta',
              text: unlocked
                ? t('topicsCount', { count: stage.questions.length })
                : t('lockedStage'),
            }),
          ],
        }),
      ],
      onClick: () => {
        if (!unlocked) return;
        playSfx('click', opts.save.muted);
        opts.onStartStage(stage, isPracticeFilter, isPracticeFilter ? displayedStages : undefined);
      },
    });

    cardBtn.style.setProperty('--biome-accent', biome.accent);
    cardBtn.style.setProperty('--biome-tint', biome.tint);
    stageGrid.append(cardBtn);
  }

  return el('main', {
    className: 'screen screen-island',
    children: [header, stageGrid],
  });
}

function pickStickerChoices(collected: string[]): string[] {
  const unseen = ISLAND_STICKER_POOL.filter((s) => !collected.includes(s));
  const pool = unseen.length >= 3 ? [...unseen] : [...ISLAND_STICKER_POOL];
  const choices: string[] = [];
  while (choices.length < 3 && pool.length > 0) {
    const idx = Math.floor(Math.random() * pool.length);
    const [picked] = pool.splice(idx, 1);
    if (picked) choices.push(picked);
  }
  return choices;
}

function createMissedQuestionsSection(
  missed: MissedAnswerRecord[],
  muted: boolean,
  onExplain: (rec: MissedAnswerRecord) => void
): HTMLElement | null {
  if (!missed || missed.length === 0) return null;

  return el('section', {
    className: 'missed-review-section',
    children: [
      el('h2', {
        className: 'missed-review-heading',
        text: `🔎 ${t('missedReviewHeading')}`,
      }),
      el('div', {
        className: 'missed-review-list',
        children: missed.map((rec) => {
          const subj = rec.subject ? getSubjectVisual(rec.subject) : null;
          return el('button', {
            className: 'missed-review-btn',
            attrs: { type: 'button' },
            children: [
              el('span', {
                className: 'missed-review-emoji',
                text: rec.correctEmoji || subj?.icon || '💡',
              }),
              el('span', {
                className: 'missed-review-copy',
                children: [
                  el('span', { className: 'missed-review-prompt', text: rec.prompt }),
                  el('span', {
                    className: 'missed-review-ans',
                    text: `✓ ${rec.correctText}`,
                  }),
                ],
              }),
              el('span', { className: 'missed-review-cue', text: '🔎' }),
            ],
            onClick: () => {
              playSfx('click', muted);
              onExplain(rec);
            },
          });
        }),
      }),
    ],
  });
}

const BOARD_HEROES: Array<{ id: HeroId; name: string }> = [
  { id: 'marble', name: 'Mia' },
  { id: 'smarthog', name: 'Zoe' },
  { id: 'rosebud', name: 'Guest' },
];

function nextStreakGiftDay(streak: number): number {
  if (streak < 3) return 3;
  if (streak < 7) return 7;
  if (streak < 14) return 14;
  return Math.ceil((streak + 1) / 7) * 7;
}

function createStreakCard(save: SaveState): HTMLElement {
  const streak = liveStreak(save);
  const today = checkedInToday(save);
  const heroName = BOARD_HEROES.find((h) => h.id === save.heroId)?.name ?? 'You';
  const title = streak > 0 ? t('streakDays', { days: streak }) : t('streakStart');
  const detail = today ? t('streakDone') : streak > 0 ? t('streakKeep', { days: streak }) : '';
  return el('section', {
    className: `streak-card${today ? ' is-done' : ''}`,
    attrs: { 'aria-label': t('streakNamed', { name: heroName }) },
    children: [
      el('span', { className: 'streak-flame', text: streak > 0 ? '🔥' : '📅' }),
      el('div', {
        className: 'streak-copy',
        children: [
          el('strong', { text: t('streakNamed', { name: heroName }) }),
          el('span', { text: title }),
          detail ? el('span', { text: detail }) : null,
          el('span', { className: 'streak-next', text: t('streakNext', { day: nextStreakGiftDay(streak) }) }),
        ],
      }),
    ],
  });
}

/** Home-screen levels: each sister's own progress plus their shared total, no ranking. */
function createLevelBoard(
  heroXp: Record<HeroId, number>,
  heroEquipped: Record<HeroId, Equipped>,
  active: HeroId
): HTMLElement {
  const levels = BOARD_HEROES.map((h) => ({ ...h, ...levelFromXp(heroXp[h.id] ?? 0), xp: heroXp[h.id] ?? 0 })).filter(
    (l) => l.id !== 'rosebud' || l.xp > 0
  );
  const together = levels.filter((l) => l.id !== 'rosebud').reduce((sum, l) => sum + l.level, 0);
  return el('section', {
    className: 'level-board',
    attrs: { 'aria-label': t('levelBoardTitle') },
    children: [
      el('h2', { className: 'level-board-title', text: `🌟 ${t('levelBoardTitle')}` }),
      ...levels.map((l) => {
        const bar = el('span', { className: 'level-bar-fill' });
        bar.style.width = `${Math.round((l.into / l.need) * 100)}%`;
        return el('div', {
          className: `level-row${l.id === active ? ' is-active' : ''}`,
          children: [
            createHeroAvatar(l.id, 48, 'marble-art-img', heroEquipped[l.id]),
            el('span', { className: 'level-name', text: l.name }),
            el('span', { className: 'level-badge', text: t('levelShort', { level: l.level }) }),
            el('span', {
              className: 'level-bar',
              attrs: { title: t('levelXpOf', { into: l.into, need: l.need }) },
              children: [bar],
            }),
          ],
        });
      }),
      el('p', { className: 'level-board-together', text: `💞 ${t('levelBoardTogether', { levels: together })}` }),
    ],
  });
}

function createRewardStrip(award: StageAward, chestCount: number, onOpenChest: () => void): HTMLElement {
  const leveled = award.levelAfter > award.levelBefore;
  const openBtn = chestCount > 0
    ? el('button', {
        className: 'btn btn-accent btn-open-chest',
        text: `🎁 ${chestCount === 1 ? t('postOpenChestOne') : t('postOpenChests', { count: chestCount })}`,
        attrs: { type: 'button' },
        onClick: () => onOpenChest(),
      })
    : null;
  return el('div', {
    className: 'post-reward-strip',
    children: [
      leveled
        ? el('p', {
            className: 'level-up-banner',
            text: `🎉 ${t('levelUp', { level: award.levelAfter })}`,
          })
        : null,
      award.checkIn
        ? el('p', {
            className: 'checkin-banner',
            text: `🔥 ${t('checkInBanner', { days: award.checkIn.streak, coins: award.checkIn.coins })}`,
          })
        : null,
      award.checkIn?.chest
        ? el('p', {
            className: 'checkin-banner',
            text: t('checkInChest', { days: award.checkIn.streak, chest: chestName(award.checkIn.chest) }),
          })
        : null,
      el('span', { className: 'coin-pill coin-pill-lg', text: `🪙 ${t('postCoins', { coins: award.coins })}` }),
      el('span', { className: 'xp-pill', text: `⚔️ ${t('postXp', { xp: award.xp })}` }),
      award.chest ? el('span', { className: 'post-chest-won', text: t('postChest', { chest: chestName(award.chest) }) }) : null,
      openBtn,
    ],
  });
}

export function renderPostStageScreen(opts: {
  result: StageResult;
  save: SaveState;
  award: StageAward;
  onOpenChest: () => void;
  hasNextStage: boolean;
  onPickSticker: (sticker: string) => void;
  onExplainMissed: (record: MissedAnswerRecord) => void;
  onNextStage: () => void;
  onReplay: () => void;
  onBackToIsland: () => void;
  onOpenReviewCove: () => void;
  onOpenMiniGameBreak?: () => void;
  onOpenRewards?: () => void;
  wishlistReadyName?: string;
  stageExtras?: StagePostExtras;
}): { element: HTMLElement; cleanup: () => void } {
  let cleanupFn = () => {};
  const heroId = opts.save.heroId ?? 'smarthog';

  if (opts.result.age === 4 && !opts.result.isReview) {
    const container = el('main', { className: 'screen screen-post screen-island4-post' });

    const renderBeach = () => {
      container.replaceChildren();
      let remaining = 30;

      const timerPill = el('div', {
        className: 'beach-timer-pill',
        text: `⏱ ${t('beachTimer', { sec: remaining })}`,
      });

      const intervalId = window.setInterval(() => {
        remaining -= 1;
        if (remaining <= 0) {
          window.clearInterval(intervalId);
          timerPill.textContent = `🌞 ${t('beachDone')}`;
        } else {
          timerPill.textContent = `⏱ ${t('beachTimer', { sec: remaining })}`;
        }
      }, 1000);

      cleanupFn = () => window.clearInterval(intervalId);

      const beachItems: Array<{
        emoji: string;
        label: string;
        sfx: 'shell' | 'crab' | 'spark' | 'bird' | 'dolphin' | 'wave';
        zone: string;
      }> = [
        { emoji: '🐦', label: t('beachSeagull'), sfx: 'bird', zone: 'sky' },
        { emoji: '🐬', label: t('beachDolphin'), sfx: 'dolphin', zone: 'sea' },
        { emoji: '🌊', label: t('beachWaves'), sfx: 'wave', zone: 'sea' },
        { emoji: '🐚', label: t('beachShell'), sfx: 'shell', zone: 'sand' },
        { emoji: '🦀', label: t('beachCrab'), sfx: 'crab', zone: 'sand' },
        { emoji: '⭐', label: t('beachStarfish'), sfx: 'spark', zone: 'sand' },
      ];

      const beachStage = el('div', { className: 'beach-scene' });
      for (const item of beachItems) {
        const propBtn = el('button', {
          className: `beach-prop beach-zone-${item.zone}`,
          attrs: { type: 'button', 'aria-label': item.label },
          children: [
            el('span', { className: 'beach-prop-emoji', text: item.emoji }),
            el('span', { className: 'beach-prop-label', text: item.label }),
          ],
          onClick: () => {
            playSfx(item.sfx, opts.save.muted);
            propBtn.classList.remove('is-bouncing');
            void propBtn.offsetWidth;
            propBtn.classList.add('is-bouncing');
          },
        });
        beachStage.append(propBtn);
      }

      const actions = el('div', {
        className: 'post-actions',
        children: [
          opts.hasNextStage
            ? el('button', {
                className: 'btn btn-primary',
                text: `▶ ${t('beachSkip')}`,
                attrs: { type: 'button' },
                onClick: () => {
                  playSfx('click', opts.save.muted);
                  opts.onNextStage();
                },
              })
            : null,
          el('button', {
            className: 'btn btn-secondary',
            text: `← ${t('backToIsland')}`,
            attrs: { type: 'button' },
            onClick: () => {
              playSfx('click', opts.save.muted);
              opts.onBackToIsland();
            },
          }),
        ],
      });

      container.append(
        el('div', {
          className: 'beach-card',
          children: [
            el('div', {
              className: 'beach-header',
              children: [
                el('div', {
                  children: [
                    el('h1', { className: 'post-title', text: `🏖️ ${t('beachTitle')}` }),
                    el('p', { className: 'post-sub', text: t('beachSub') }),
                  ],
                }),
                timerPill,
              ],
            }),
            beachStage,
            actions,
          ],
        })
      );
    };

    // Step 1: Pick a Sticker
    const choices = pickStickerChoices(opts.save.stickers);
    const pickerRow = el('div', { className: 'sticker-pick-grid' });
    choices.forEach((sticker) => {
      pickerRow.append(
        el('button', {
          className: 'sticker-pick-card',
          text: sticker,
          attrs: { type: 'button', 'aria-label': `${t('stickerPickTitle')} ${sticker}` },
          onClick: () => {
            playSfx('victory', opts.save.muted);
            opts.onPickSticker(sticker);
            renderBeach();
          },
        })
      );
    });

    container.append(
      el('div', {
        className: 'post-card',
        children: [
          el('div', { className: 'post-hero-art', children: [createHeroAvatar(heroId, 108, 'marble-art-img', opts.save.equipped)] }),
          el('p', { className: 'post-kicker', text: `🎉 ${t('island4StageDone')}` }),
          el('h1', { className: 'post-title', text: t('stickerPickTitle') }),
          el('p', { className: 'post-sub', text: t('stickerPickSub') }),
          pickerRow,
        ],
      })
    );

    return {
      element: container,
      cleanup: () => cleanupFn(),
    };
  }

  // Islands 6–8 (or Review Cove) Post-Stage Celebration OR Friendly Retry Screen
  const didWin = opts.result.won !== false;
  const missedCount = (opts.save.missedByIsland[String(opts.result.age)] ?? []).length;
  const missedSection = createMissedQuestionsSection(
    opts.result.missedDetails ?? [],
    opts.save.muted,
    opts.onExplainMissed
  );

  const statsSummary = el('div', {
    className: 'post-stats-grid',
    children: [
      el('div', {
        className: 'post-stat-tile',
        children: [
          el('span', { className: 'post-stat-val', text: `🚪 ${opts.result.correctCount}/${opts.result.totalCount}` }),
          el('span', { className: 'post-stat-lbl', text: t('statGates') }),
        ],
      }),
      el('div', {
        className: 'post-stat-tile',
        children: [
          el('span', { className: 'post-stat-val', text: `✨ ${opts.result.monstersCleared ?? 0}` }),
          el('span', { className: 'post-stat-lbl', text: t('statPopped') }),
        ],
      }),
      el('div', {
        className: 'post-stat-tile',
        children: [
          el('span', { className: 'post-stat-val', text: `🔥 ${opts.result.maxCombo ?? 0}` }),
          el('span', { className: 'post-stat-lbl', text: t('statMaxCombo') }),
        ],
      }),
    ],
  });

  if (!didWin) {
    const bossPct = Math.max(1, Math.min(100, Math.round(opts.result.bossHpLeftPct ?? 1)));
    const retryActions = el('div', {
      className: 'post-actions',
      children: [
        el('button', {
          className: 'btn btn-primary',
          text: `🔄 ${t('retryStageBtn')}`,
          attrs: { type: 'button' },
          onClick: () => {
            playSfx('click', opts.save.muted);
            opts.onReplay();
          },
        }),
        missedCount > 0
          ? el('button', {
              className: 'btn btn-accent',
              text: `🏝️ ${t('reviewCoveBtn', { count: missedCount })}`,
              attrs: { type: 'button' },
              onClick: () => {
                playSfx('click', opts.save.muted);
                opts.onOpenReviewCove();
              },
            })
          : null,
        el('button', {
          className: 'btn btn-secondary',
          text: `🗺️ ${t('backToIsland')}`,
          attrs: { type: 'button' },
          onClick: () => {
            playSfx('click', opts.save.muted);
            opts.onBackToIsland();
          },
        }),
      ],
    });

    const retryTitle =
      opts.result.lossReason === 'boss_contact'
        ? `💥 ${t('retryBossContactTitle')}`
        : opts.result.lossReason === 'hp_zero'
          ? `💔 ${t('retryHpZeroTitle')}`
          : `💪 ${t('retryTitle')}`;
    const stormArmorTip =
      (opts.result.wrongCount ?? 0) >= 2
        ? el('p', {
            className: 'retry-tip-box post-storm-tip',
            text: `🛡️ ${t('retryStormArmorTip', { wrong: opts.result.wrongCount ?? 2 })}`,
          })
        : null;

    const retryCard = el('div', {
      className: 'post-card post-card-retry',
      children: [
        el('div', { className: 'post-hero-art', children: [createHeroAvatar(heroId, 108, 'marble-art-img', opts.save.equipped)] }),
        el('h1', { className: 'post-title', text: retryTitle }),
        createRewardStrip(opts.award, opts.save.chests.length, opts.onOpenChest),
        el('div', {
          className: 'retry-boss-pill',
          text: `👾 ${t('retryBossHpLeft', { pct: bossPct })}`,
        }),
        stormArmorTip,
        statsSummary,
        el('p', { className: 'retry-tip-box', text: `💡 ${t('retryTip')}` }),
        missedSection,
        retryActions,
      ],
    });

    return {
      element: el('main', {
        className: 'screen screen-post',
        children: [retryCard],
      }),
      cleanup: () => {},
    };
  }

  const starRow = el('div', {
    className: 'celebration-stars',
    attrs: { 'aria-label': `${opts.result.stars} of 3 stars` },
    children: [1, 2, 3].map((n) =>
      el('span', {
        className: `big-star${opts.result.stars >= n ? ' is-earned' : ''}`,
        text: opts.result.stars >= n ? '★' : '☆',
      })
    ),
  });

  const actions = el('div', {
    className: 'post-actions',
    children: [
      !opts.result.isReview && opts.hasNextStage
        ? el('button', {
            className: 'btn btn-primary',
            text: `▶ ${t('nextStage')}`,
            attrs: { type: 'button' },
            onClick: () => {
              playSfx('click', opts.save.muted);
              opts.onNextStage();
            },
          })
        : null,
      el('button', {
        className: 'btn btn-accent',
        text: `↻ ${t('replayStage')}`,
        attrs: { type: 'button' },
        onClick: () => {
          playSfx('click', opts.save.muted);
          opts.onReplay();
        },
      }),
      missedCount > 0
        ? el('button', {
            className: 'btn btn-secondary',
            text: `🏝️ ${t('reviewCoveBtn', { count: missedCount })}`,
            attrs: { type: 'button' },
            onClick: () => {
              playSfx('click', opts.save.muted);
              opts.onOpenReviewCove();
            },
          })
        : null,
      opts.onOpenMiniGameBreak
        ? el('button', {
            className: 'btn btn-accent',
            text: `🧩 ${t('postMiniGameBreak')}`,
            attrs: { type: 'button' },
            onClick: () => {
              playSfx('click', opts.save.muted);
              opts.onOpenMiniGameBreak?.();
            },
          })
        : null,
      el('button', {
        className: 'btn btn-secondary',
        text: `🗺️ ${t('backToIsland')}`,
        attrs: { type: 'button' },
        onClick: () => {
          playSfx('click', opts.save.muted);
          opts.onBackToIsland();
        },
      }),
    ],
  });

  const wishlistBtn =
    opts.wishlistReadyName && opts.onOpenRewards
      ? el('button', {
          className: 'btn btn-accent post-wishlist-btn',
          text: t('postWishlistReady', { name: opts.wishlistReadyName }),
          attrs: { type: 'button' },
          onClick: () => {
            playSfx('click', opts.save.muted);
            opts.onOpenRewards?.();
          },
        })
      : null;

  const extrasPills: Node[] = [];
  const ex = opts.stageExtras;
  if (ex) {
    for (const c of ex.capturedPets ?? []) {
      extrasPills.push(
        el('span', {
          className: 'post-extra-pill is-capture',
          text: c.isNew
            ? t('postCapturedNew', { emoji: c.emoji, name: c.name })
            : t('postCapturedXp', { emoji: c.emoji, name: c.name }),
        })
      );
    }
    if (ex.petLeveledUp) {
      extrasPills.push(
        el('span', {
          className: 'post-extra-pill is-capture',
          text: `🎉 ${ex.petLeveledUp.name} → ${t('postPetLevelUp', { level: ex.petLeveledUp.level })}`,
        })
      );
    }
    if (ex.materialsGained) {
      for (const [matId, amt] of Object.entries(ex.materialsGained)) {
        if (!amt || amt <= 0) continue;
        const m = MATERIALS[matId as MaterialId];
        if (m) extrasPills.push(el('span', { className: 'post-extra-pill', text: `+${amt} ${m.emoji} ${m.name}` }));
      }
    }
    if (ex.starlightAwarded && ex.starlightAwarded > 0) {
      extrasPills.push(
        el('span', {
          className: 'post-extra-pill',
          text: t('postStarlightBonus', { count: ex.starlightAwarded }),
        })
      );
    }
    if (ex.marketNews) {
      extrasPills.push(el('span', { className: 'post-extra-pill is-news', text: `📰 ${ex.marketNews}` }));
    }
  }
  const extrasStrip = extrasPills.length > 0 ? el('div', { className: 'post-extras-strip', children: extrasPills }) : null;

  const card = el('div', {
    className: 'post-card',
    children: [
      el('div', { className: 'post-hero-art', children: [createHeroAvatar(heroId, 108, 'marble-art-img', opts.save.equipped)] }),
      el('h1', {
        className: 'post-title',
        text: opts.result.isReview ? t('reviewClearedAll') : t('stageCompleteTitle'),
      }),
      opts.result.isReview ? null : starRow,
      createRewardStrip(opts.award, opts.save.chests.length, opts.onOpenChest),
      extrasStrip,
      wishlistBtn,
      el('p', {
        className: 'post-score',
        text: t('stageCompleteScore', {
          correct: opts.result.correctCount,
          total: opts.result.totalCount,
        }),
      }),
      statsSummary,
      missedSection,
      actions,
    ],
  });

  return {
    element: el('main', {
      className: 'screen screen-post',
      children: [card],
    }),
    cleanup: () => {},
  };
}
