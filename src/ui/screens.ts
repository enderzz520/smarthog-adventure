import { cosmeticArtUrl } from '../avatarArt';
import { careOf, stageOf } from '../pets/care';
import { petFrame } from '../pets/frames';
import { ITEM_BY_ID, SKIN_BY_ID, checkedInToday, chestOffer, itemArtUrl, levelFromXp, type StageAward } from '../rewards';
import { MATERIALS, type IslandPlatinumStatus } from '../economy/factory';
import { bossCard, dockCard } from './menu';
import { chestIcon, chestName } from './rewards';
import { openNativeDialog } from './dialogs';
import { createTodayCard } from './today';
import { playSfx } from '../audio';
import { GUEST_IDS, GUESTS, isGuest, islandsOf, isYear5, YEAR5_ISLAND } from '../guests';
import { stagePlan } from '../game/chapters';
import type { HalfRun } from '../halfRun';
import { islandName, t } from '../i18n';
import { reviewCount } from '../practice';
import { isStageUnlocked } from '../storage';
import type {
  ChestRarity,
  Equipped,
  HeroId,
  IslandData,
  MaterialId,
  MissedAnswerRecord,
  SaveState,
  StageData,
  StageResult,
} from '../types';
import {
  BIOME_VISUALS,
  COMING_SOON_ISLANDS,
  ISLAND_STICKER_POOL,
  artText,
  bindLongPress,
  buildFilteredStages,
  createHeroAvatar,
  createIslandMascotBadge,
  createIslandThumbSvg,
  drawnEl as el, el as plainEl,
  getStageSubjectSummary,
  getSubjectVisual,
  inlineArt,
  setDrawn,
  kidName,
  uiArt,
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
  onOpenSettings: () => void;
}

export function createHeroPicker(
  current: HeroId,
  onSelect: (heroId: HeroId) => void
): HTMLElement {
  const family = [
    { id: 'smarthog', look: 'is-smarthog', text: `⚔️ ${t('heroSmartHog')}` },
    { id: 'marble', look: 'is-eggyman', text: `🥚 ${t('heroMarble')}` },
    { id: 'rook', look: 'is-guest', text: `${GUESTS.rook.emoji} ${GUESTS.rook.name}` },
  ] as const;
  const visitors = GUEST_IDS.filter((id) => !isYear5(id));
  const visitor = visitors.find((id) => id === current);

  const openGuests = () => {
    const dialog = openNativeDialog({
      titleId: 'dialog-guests-title',
      titleText: `🎈 ${t('heroGuestList')}`,
      body: [
        el('div', {
          className: 'guest-list',
          children: visitors.map((id) => {
            const btn = el('button', {
              className: `btn-hero-pick is-guest${current === id ? ' is-selected' : ''}`,
              attrs: { type: 'button', 'aria-pressed': String(current === id) },
              onClick: () => {
                dialog.close();
                onSelect(id);
              },
            });
            btn.append(createHeroAvatar(id, 96), GUESTS[id].name);
            return btn;
          }),
        }),
      ],
      actions: [
        el('button', { className: 'btn btn-secondary', text: t('close'), attrs: { type: 'button' }, onClick: () => dialog.close() }),
      ],
    });
  };

  return el('div', {
    className: 'hero-picker-group',
    attrs: { role: 'group', 'aria-label': t('heroSwitchLabel') },
    children: [
      ...family.map(({ id, look, text }) =>
        el('button', {
          className: `btn-hero-pick ${look}${current === id ? ' is-selected' : ''}`,
          text,
          attrs: { type: 'button', 'aria-pressed': String(current === id) },
          onClick: () => onSelect(id),
        })
      ),
      el('button', {
        className: `btn-hero-pick btn-guest-toggle is-guest${visitor ? ' is-selected' : ''}`,
        text: visitor ? `${GUESTS[visitor].emoji} ${t('heroGuestPicked', { name: GUESTS[visitor].name })}` : `🎈 ${t('heroGuest')}`,
        attrs: { type: 'button', 'aria-haspopup': 'dialog' },
        onClick: openGuests,
      }),
    ],
  });
}

/** Sound is one tap away; speed and calm motion are behind the gear. */
function createUtilityBar({ save, onToggleMute, onOpenSettings }: UtilityHandlers): HTMLElement {
  const sound = t(save.muted ? 'soundOff' : 'soundOn');
  return el('div', {
    className: 'utility-bar',
    children: [
      el('button', {
        className: `btn-icon${save.muted ? ' is-off' : ''}`,
        text: save.muted ? '🔇' : '🔊',
        attrs: { type: 'button', 'aria-label': sound, title: sound },
        onClick: () => onToggleMute(),
      }),
      el('button', {
        className: 'btn-icon',
        text: '⚙️',
        attrs: { type: 'button', 'aria-label': t('settingsTitle'), title: t('settingsTitle') },
        onClick: () => onOpenSettings(),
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

const ageBadge = (age: number): string => (age === YEAR5_ISLAND ? t('islandYear5Badge') : t('ageBadge', { age }));

function getIslandTag(age: number): string {
  if (age === 4) return t('island4Tag');
  if (age === 6) return t('island6Tag');
  if (age === 7) return t('island7Tag');
  if (age === 8) return t('island8Tag');
  if (age === 9) return t('island9Tag');
  if (age === YEAR5_ISLAND) return t('islandYear5Tag');
  return t('comingSoon');
}

export interface StagePostExtras {
  materialsGained?: Partial<Record<MaterialId, number>>;
  capturedPets?: Array<{ id: string; name: string; emoji: string; kind: 'monster' | 'boss'; isNew: boolean }>;
  starlightAwarded?: number;
  marketNews?: string;
  petLeveledUp?: { name: string; level: number };
  /** Coins found by the pet's Treasure Nose skill */
  petCoins?: number;
}

export function renderWorldScreen(opts: {
  save: SaveState;
  summaries: Record<number, IslandSummary>;
  onSelectIsland: (age: number) => void;
  onSelectHero: (heroId: HeroId) => void;
  /** The stage behind the big button; null when every stage has a star */
  next: { age: number; index: number } | null;
  onContinue: () => void;
  /** A run left in the middle: it takes the place of the big button's stage */
  halfRun: HalfRun | null;
  onContinueHalf: () => void;
  onOpenTeacherMenu: () => void;
  onOpenRewards: () => void;
  onOpenTown: () => void;
  onStartToday: () => void;
  onDismissCheers: () => void;
  onOpenBossBridge: () => void;
  /** Someone asked for a new grown-up PIN: when it can be set */
  pinNotice?: string;
  onKeepPin: () => void;
  jobNotice?: string;
  onDismissJobNotice?: () => void;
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
      createHeroAvatar(opts.save.heroId, 56, 'logo-marble-img', opts.save.equipped),
      el('div', { className: 'logo-hold-ring', attrs: { 'aria-hidden': 'true' } }),
    ],
  });

  const openParentMenu = () => {
    playSfx('click', opts.save.muted);
    opts.onOpenTeacherMenu();
  };
  const unbindLongPress = bindLongPress(logoBtn, openParentMenu);

  const topbar = el('header', {
    className: 'home-top crayon-frame',
    children: [
      logoBtn,
      el('h1', { className: 'brand-title', text: t('appTitle') }),
      createHeroPicker(opts.save.heroId, opts.onSelectHero),
      createUtilityBar(opts.utilities),
    ],
  });

  const { next, halfRun: half } = opts;
  const bigButton = (title: string, sub: string, onTap: () => void) =>
    el('button', {
      className: 'btn btn-primary home-continue',
      attrs: { type: 'button' },
      children: [el('strong', { text: `▶ ${title}` }), el('span', { text: sub })],
      onClick: () => {
        playSfx('click', opts.save.muted);
        onTap();
      },
    });
  const goRow = el('section', {
    className: 'home-go',
    children: [
      half
        ? bigButton(
            half.state.index + 1 < half.stage.questions.length ? t('halfRunFrom', { num: half.state.index + 2 }) : t('halfRunEnd'),
            half.isAdventure ? half.stage.title : t('continueStage', { island: islandName(half.age), num: half.stage.index + 1 }),
            opts.onContinueHalf
          )
        : next
          ? bigButton(
              t(Object.keys(opts.save.stageStars).length > 0 ? 'continuePlay' : 'continueStart'),
              t('continueStage', { island: islandName(next.age), num: next.index + 1 }),
              opts.onContinue
            )
          : null,
      createTodayCard(opts.save, opts.onStartToday),
    ],
  });

  const story = el('div', {
    className: 'story-banner crayon-frame',
    children: [
      el('span', { className: 'story-emoji', text: '🏝️' }),
      el('p', { text: t('storyBanner') }),
      opts.save.teacherUnlockAll
        ? el('span', { className: 'teacher-pill', text: `🔓 ${t('teacherUnlocked')}` })
        : null,
    ],
  });

  const unseenCheers = opts.save.coop.cheers.filter((c) => c.to === opts.save.heroId && !c.seen);
  const cheerBanner = unseenCheers.length
    ? (() => {
        const latest = unseenCheers[unseenCheers.length - 1];
        const fromName = BOARD_HEROES.find((h) => h.id === latest.from)?.name ?? 'Sister';
        return el('section', {
          className: 'sister-cheer-banner crayon-frame',
          attrs: { role: 'status' },
          children: [
            el('span', { className: 'sister-cheer-sticker', text: latest.sticker }),
            el('div', {
              className: 'sister-cheer-copy',
              children: [
                el('strong', { text: t(isGuest(latest.from) ? 'cheerBannerGuest' : 'cheerBannerFrom', { from: fromName }) }),
                el('span', { text: latest.message }),
              ],
            }),
            el('button', {
              className: 'btn btn-secondary',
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

  const jobBanner = opts.jobNotice
    ? el('section', {
        className: 'job-banner crayon-frame',
        attrs: { role: 'status' },
        children: [
          el('span', { className: 'job-banner-copy', text: `📌 ${opts.jobNotice}` }),
          el('button', {
            className: 'btn btn-secondary',
            text: t('gotIt'),
            attrs: { type: 'button' },
            onClick: () => {
              playSfx('click', opts.save.muted);
              opts.onDismissJobNotice?.();
            },
          }),
        ],
      })
    : null;

  // One PIN for the whole iPad, so every hero's home page says it
  const pinBanner = opts.pinNotice
    ? el('section', {
        className: 'job-banner pin-banner crayon-frame',
        attrs: { role: 'status' },
        children: [
          el('span', { className: 'job-banner-copy', text: `🔑 ${t('pinHomeNote', { when: opts.pinNotice })}` }),
          el('button', {
            className: 'btn btn-secondary',
            text: t('pinHomeKeep'),
            attrs: { type: 'button' },
            onClick: () => {
              playSfx('click', opts.save.muted);
              opts.onKeepPin();
            },
          }),
        ],
      })
    : null;

  const activityDock = el('section', {
    className: 'activity-dock',
    children: [
      dockCard({
        id: 'shop',
        icon: '🎨',
        title: t('dockShopTitle'),
        sub: t('dockShopSub'),
        badges: [
          el('span', { className: 'coin-pill', children: [artText(`🪙 ${opts.save.coins}`)] }),
          opts.save.chests.length
            ? el('span', { className: 'chest-badge', children: [artText(`🎁 ${opts.save.chests.length}`, '🎁', () => chestIcon(opts.save.chests[0]))] })
            : null,
          wishReady ? el('span', { className: 'dock-pill is-ready', text: t('dockWishlistReady') }) : null,
        ],
        muted: opts.save.muted,
        onClick: opts.onOpenRewards,
      }),
      dockCard({
        id: 'town',
        icon: '🏘️',
        title: t('townTitle'),
        sub: t('townSub'),
        muted: opts.save.muted,
        onClick: opts.onOpenTown,
      }),
      bossCard(opts.save.muted, opts.onOpenBossBridge),
    ],
  });

  // Playable islands — bright glossy cards. The Year 5 player's own island gets a row to itself.
  const ownIsland = el('div', { className: 'island-own' });
  const playableGrid = el('div', { className: 'island-grid' });
  for (const age of islandsOf(opts.save.heroId)) {
    const info = opts.summaries[age];
    const isAge78 = age === 7 || age === 8;
    const earned = countIslandStars(opts.save, age);
    const maxStars = info.stageCount * 3;
    const progressText = `★ ${t('starsProgress', { earned, total: maxStars })}`;

    const card = el('article', {
      className: `island-card crayon-frame island-age-${age}${isAge78 ? ' is-featured-78' : ''}`,
      children: [
        el('div', {
          className: `island-card-hero island-hero-${age}`,
          children: [
            el('div', {
              className: 'island-card-top',
              children: [
                el('span', { className: 'age-badge', text: ageBadge(age) }),
              ],
            }),
            createIslandMascotBadge(age),
          ],
        }),
        el('div', {
          className: 'island-card-body',
          children: [
            el('h2', { className: 'island-card-title', text: islandName(age) }),
            el('p', { className: 'island-card-tag', text: getIslandTag(age) }),
            el('div', { className: 'island-card-progress', text: progressText }),
          ],
        }),
        el('div', {
          className: 'island-card-footer',
          children: [
            el('button', {
              className: 'btn btn-secondary btn-block island-play-btn',
              text: `▶ ${t('play')} ${islandName(age)}`,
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
    (age === YEAR5_ISLAND ? ownIsland : playableGrid).append(card);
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
      topbar,
      goRow,
      cheerBanner || jobBanner || pinBanner
        ? el('div', { className: 'home-notes', children: [cheerBanner, jobBanner, pinBanner] })
        : null,
      el('section', { attrs: { 'aria-label': t('playableNow') }, children: [ownIsland.hasChildNodes() ? ownIsland : playableGrid] }),
      activityDock,
      ownIsland.hasChildNodes()
        ? el('section', { children: [el('h2', { className: 'section-heading', text: t('olderIslands') }), playableGrid] })
        : null,
      story,
      soonSection,
      el('section', {
        className: 'world-section world-progress',
        children: [
          createDaysCard(opts.save),
          createLevelBoard(opts.heroXp, opts.heroEquipped, opts.save.heroId),
        ],
      }),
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
  const missedCount = reviewCount(opts.save, opts.island);

  const specialActionBtn = isIsland4
    ? el('button', {
        className: 'btn btn-secondary island-feature-btn',
        text: `📔 ${t('stickerBookBtn', { count: opts.save.stickers.length })}`,
        attrs: { type: 'button' },
        onClick: () => {
          playSfx('click', opts.save.muted);
          opts.onOpenStickerBook();
        },
      })
    : el('button', {
        className: 'btn btn-secondary island-feature-btn',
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

  // One row that slides sideways: bring the chosen subject into view
  requestAnimationFrame(() => {
    const chosen = filterBar.querySelector<HTMLElement>('.is-selected');
    if (chosen) filterBar.scrollLeft = chosen.offsetLeft - (filterBar.clientWidth - chosen.offsetWidth) / 2;
  });

  const platinumBanner =
    !isIsland4 && opts.platinum
      ? (() => {
          const p = opts.platinum;
          const pct = p.totalStages > 0 ? Math.min(100, Math.round((p.perfectCount / p.totalStages) * 100)) : 0;
          const fill = el('div', { className: 'platinum-bar-fill' });
          fill.style.width = `${pct}%`;
          return el('section', {
            className: 'platinum-banner crayon-frame',
            children: [
              el('div', {
                className: 'platinum-banner-copy',
                children: [
                  el('strong', {
                    className: 'platinum-banner-title',
                    text: p.claimed
                      ? t('platinumClaimed', { island: islandName(p.age) })
                      : `💎 ${t('platinumProgress', { island: islandName(p.age), done: p.perfectCount, total: p.totalStages })}`,
                  }),
                  el('span', { className: 'platinum-banner-hint', children: [artText(t('platinumHint'))] }),
                  p.claimed ? null : el('div', { className: 'platinum-bar', children: [fill] }),
                ],
              }),
              p.readyToClaim && opts.onClaimPlatinum
                ? el('button', {
                    className: 'btn btn-accent',
                    text: `💎 ${t('platinumReady', { island: islandName(p.age) })}`,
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

  const next =
    activeFilter === 'mix'
      ? opts.island.stages.find((s) => !opts.save.stageStars[`${opts.island.age}-${s.index}`])
      : undefined;
  const nextCard = next
    ? el('button', {
        className: 'btn btn-primary island-next',
        attrs: { type: 'button' },
        children: [
          el('span', { className: 'island-next-icon', text: (BIOME_VISUALS[next.biome] ?? BIOME_VISUALS.meadow).icon }),
          el('span', {
            className: 'island-next-copy',
            children: [
              el('strong', { text: `▶ ${t('nextStageCard', { num: next.index + 1 })}` }),
              el('span', { text: next.title }),
            ],
          }),
        ],
        onClick: () => {
          playSfx('click', opts.save.muted);
          opts.onStartStage(next, false);
        },
      })
    : null;

  const topbar = el('header', {
    className: 'home-top island-top crayon-frame',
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
          el('span', { className: 'age-badge', text: ageBadge(opts.island.age) }),
          el('h1', { className: 'island-heading', text: islandName(opts.island.age) }),
        ],
      }),
      createUtilityBar(opts.utilities),
    ],
  });

  const isPracticeFilter = activeFilter !== 'mix';
  const displayedStages = isPracticeFilter
    ? buildFilteredStages(opts.island.age, opts.island.stages, activeFilter)
    : opts.island.stages;

  const chapters = el('div', { className: 'stage-chapters' });
  let stageGrid = el('div');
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

    const plan = isPracticeFilter ? null : stagePlan(opts.island.age, stage.index);
    const startsChapter = plan?.step === 0;
    if (startsChapter || !chapters.hasChildNodes()) {
      stageGrid = el('div', { className: 'stage-grid' });
      chapters.append(
        el('section', {
          className: 'stage-chapter crayon-frame',
          children: [
            startsChapter
              ? el('h2', {
                  className: 'chapter-heading',
                  text: `${plan.chapter.icon} ${t('chapterHeading', { num: plan.at + 1, name: t(plan.chapter.name) })}`,
                })
              : null,
            stageGrid,
          ],
        })
      );
    }

    const cardBtn = el('button', {
      className: `stage-card biome-${stage.biome}${unlocked ? '' : ' is-locked'}${stage === next ? ' is-next' : ''}`,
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
              text: !unlocked ? t('lockedStage', { num: stage.index }) : plan?.ending === 'boss' ? `👾 ${t('chapterBossTag')}` : '',
            }),
            stage === next ? el('span', { className: 'stage-play', text: `▶ ${t('stagePlay')}` }) : null,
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
    className: `screen screen-island island-age-${opts.island.age}`,
    children: [topbar, el('div', { className: 'island-go', children: [nextCard, specialActionBtn] }), filterBar, platinumBanner, chapters],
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
              (rec.correctEmoji ? plainEl : el)('span', {
                className: 'missed-review-emoji',
                text: rec.correctEmoji || subj?.icon || '💡',
              }),
              el('span', {
                className: 'missed-review-copy',
                children: [
                  plainEl('span', { className: 'missed-review-prompt', text: rec.prompt }),
                  plainEl('span', {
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
  ...GUEST_IDS.map((id) => ({ id, name: GUESTS[id].name })),
];

function nextGiftDay(days: number): number {
  if (days < 3) return 3;
  if (days < 7) return 7;
  if (days < 14) return 14;
  return Math.ceil((days + 1) / 7) * 7;
}

/** Total adventure days. A day off changes nothing, so there is nothing to warn about. */
function createDaysCard(save: SaveState): HTMLElement {
  const today = checkedInToday(save);
  return el('section', {
    className: `streak-card crayon-frame${today ? ' is-done' : ''}`,
    children: [
      el('span', { className: 'streak-flame', text: '📅' }),
      el('div', {
        className: 'streak-copy',
        children: [
          el('strong', { text: t('adventureDaysNamed', { name: kidName(save.heroId), days: save.streakDays }) }),
          el('span', { text: t(today ? 'adventureDaysDone' : 'adventureDaysHint') }),
          el('span', { className: 'streak-next', text: t('adventureDaysNext', { day: nextGiftDay(save.streakDays) }) }),
        ],
      }),
    ],
  });
}

/** Home-screen levels: each child's own progress plus the family total, no ranking. Visitors show once they have played. */
function createLevelBoard(
  heroXp: Record<HeroId, number>,
  heroEquipped: Record<HeroId, Equipped>,
  active: HeroId
): HTMLElement {
  const inFamily = (id: HeroId) => !isGuest(id) || isYear5(id);
  const levels = BOARD_HEROES.map((h) => ({ ...h, ...levelFromXp(heroXp[h.id] ?? 0), xp: heroXp[h.id] ?? 0 })).filter(
    (l) => inFamily(l.id) || l.xp > 0
  );
  const together = levels.filter((l) => inFamily(l.id)).reduce((sum, l) => sum + l.level, 0);
  return el('section', {
    className: 'level-board crayon-frame',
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
            el('span', { className: 'level-xp', text: t('levelXpOf', { into: l.into, need: l.need }) }),
          ],
        });
      }),
      el('p', { className: 'level-board-together', text: `💞 ${t('levelBoardTogether', { levels: together })}` }),
    ],
  });
}

/** What the stage gave, and the chest with its button. All of it is saved before this page opens. */
function createRewards(award: StageAward, chests: ChestRarity[], onOpenChest: () => void): { earned: HTMLElement; chest: HTMLElement | null } {
  const chestCount = chests.length;
  const leveled = award.levelAfter > award.levelBefore;
  const row = (children: Array<HTMLElement | null>) => el('div', { className: 'post-reward-strip', children });
  const chestRow = [
    award.checkIn?.chest
      ? el('p', {
          className: 'checkin-banner',
          children: [chestIcon(award.checkIn.chest), ` ${t('checkInChest', { days: award.checkIn.days, chest: chestName(award.checkIn.chest) })}`],
        })
      : null,
    award.chest ? el('span', { className: 'post-chest-won', children: [chestIcon(award.chest), ` ${t('postChest', { chest: chestName(award.chest) })}`] }) : null,
    chestCount > 0
      ? el('button', {
          className: 'btn btn-accent btn-open-chest',
          children: [artText(`🎁 ${chestCount === 1 ? t('postOpenChestOne') : t('postOpenChests', { count: chestCount })}`, '🎁', () => chestIcon(chests[0]))],
          attrs: { type: 'button' },
          onClick: () => onOpenChest(),
        })
      : null,
  ];
  return {
    earned: row([
      leveled ? el('p', { className: 'level-up-banner', text: `🎉 ${t('levelUp', { level: award.levelAfter })}` }) : null,
      award.checkIn
        ? el('p', { className: 'checkin-banner', text: `📅 ${t('checkInBanner', { days: award.checkIn.days, coins: award.checkIn.coins })}` })
        : null,
      award.coins > 0 ? el('span', { className: 'coin-pill coin-pill-lg', children: [artText(`🪙 ${t('postCoins', { coins: award.coins })}`)] }) : null,
      award.xp > 0 ? el('span', { className: 'xp-pill', children: [artText(`⚔️ ${t('postXp', { xp: award.xp })}`, '⚔️', () => inlineArt(uiArt('xp')))] }) : null,
      award.hadLossCoins ? el('p', { className: 'post-sub', text: t('postHadLossCoins') }) : null,
    ]),
    chest: chestRow.some(Boolean) ? row(chestRow) : null,
  };
}

const CARD_EVERY_MS = 900;

export function renderPostStageScreen(opts: {
  result: StageResult;
  save: SaveState;
  award: StageAward;
  onOpenChest: () => void;
  hasNextStage: boolean;
  /** Questions waiting in the Review Cove of this island */
  reviewCount: number;
  onPickSticker: (sticker: string) => void;
  onExplainMissed: (record: MissedAnswerRecord) => void;
  onNextStage: () => void;
  onReplay: () => void;
  onRetryBoss: () => void;
  onBackToIsland: () => void;
  onOpenReviewCove: () => void;
  onOpenMiniGameBreak?: () => void;
  onOpenRewards?: () => void;
  wishlistReadyName?: string;
  stageExtras?: StagePostExtras;
  /** Back from a chest: the cards were shown before, so all are there at once */
  allShown?: boolean;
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
          setDrawn(timerPill, `🌞 ${t('beachDone')}`);
        } else {
          setDrawn(timerPill, `⏱ ${t('beachTimer', { sec: remaining })}`);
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
          className: 'beach-card crayon-frame',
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
        className: 'post-card crayon-frame',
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
  const missedCount = opts.reviewCount;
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

  const bossTips = (opts.result.bossTips ?? []).map((tip) =>
    el('p', {
      className: 'retry-tip-box',
      text: tip === 'read' ? `🚪 ${t('bossTipRead')}` : tip === 'hold' ? `👆 ${t('bossTipHold')}` : `↔️ ${t('bossTipDodge')}`,
    })
  );

  const mainBtn = (text: string, onClick: () => void) =>
    el('button', {
      className: 'btn btn-primary',
      text,
      attrs: { type: 'button' },
      onClick: () => {
        playSfx('click', opts.save.muted);
        onClick();
      },
    });

  if (!didWin) {
    const rewards = createRewards(opts.award, opts.save.chests, opts.onOpenChest);
    // What she did to the Boss, never what was left; nothing done, nothing said
    const { bossShields: shields, bossHpLeftPct = 100 } = opts.result;
    const done = shields
      ? shields.broken > 0 && `🛡️ ${t('retryBossShields', shields)}`
      : bossHpLeftPct < 100 && `✨ ${t('retryBossHpTaken', { pct: 100 - bossHpLeftPct })}`;
    const retryActions = el('div', {
      className: 'post-actions',
      children: [
        el('button', {
          className: 'btn btn-secondary',
          text: `🔄 ${t('retryStageBtn')}`,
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
        : opts.result.lossReason === 'flew_away'
          ? `💪 ${t('retryBossFlewTitle')}`
          : opts.result.lossReason === 'hp_zero'
            ? `💔 ${t('retryHpZeroTitle')}`
            : `💪 ${t('retryTitle')}`;
    const stormArmorTip =
      (opts.result.wrongCount ?? 0) >= 2 && !opts.result.bossTips?.includes('read') // shield Bosses have no armor
        ? el('p', {
            className: 'retry-tip-box post-storm-tip',
            text: `🛡️ ${t('retryStormArmorTip')}`,
          })
        : null;

    const retryCard = el('div', {
      className: 'post-card post-card-retry crayon-frame',
      children: [
        el('div', { className: 'post-hero-art', children: [createHeroAvatar(heroId, 108, 'marble-art-img', opts.save.equipped)] }),
        el('h1', { className: 'post-title', text: retryTitle }),
        rewards.earned,
        rewards.chest,
        done ? el('div', { className: 'retry-boss-pill', text: done }) : null,
        ...bossTips,
        stormArmorTip,
        statsSummary,
        missedSection,
        retryActions,
        // Part of the bar that always shows, so a low screen never cuts it off
        el('div', {
          className: 'post-next',
          children: [
            el('p', { className: 'post-sub', text: t('retryBossKeeps', { correct: opts.result.correctCount }) }),
            mainBtn(`⚔️ ${t('retryBossBtn')}`, opts.onRetryBoss),
          ],
        }),
      ],
    });

    return {
      element: el('main', {
        className: `screen screen-post island-age-${opts.result.age}`,
        children: [retryCard],
      }),
      cleanup: () => {},
    };
  }

  const starRow = el('div', {
    className: 'celebration-stars',
    attrs: { 'aria-label': `${opts.result.stars} of 3 stars` },
    children: [1, 2, 3].map((n) =>
      el('img', { className: 'big-star', attrs: { src: uiArt(opts.result.stars >= n ? 'star' : 'star_empty'), alt: '' } })
    ),
  });

  // The chest that opens next, the same one the card shows
  const chest = chestOffer(opts.save)?.rarity;
  const chestsLeft = opts.save.chests.length;
  const hasNext = !opts.result.isReview && opts.hasNextStage;
  // Stays above the bottom bar, however long the page is. One bright button: the chest first, then the next stage
  const nextBtn = hasNext ? mainBtn(`▶ ${t('nextStage')}`, opts.onNextStage) : mainBtn(`🗺️ ${t('backToIsland')}`, opts.onBackToIsland);
  if (chest) nextBtn.className = 'btn btn-secondary';
  const nextBar = el('div', {
    className: 'post-next',
    children: [
      chest
        ? el('button', {
            className: 'btn btn-primary btn-open-chest',
            children: [artText(`🎁 ${t('postOpenThis', { chest: chestName(chest) })}`, '🎁', () => chestIcon(chest))],
            attrs: { type: 'button' },
            onClick: () => opts.onOpenChest(),
          })
        : null,
      nextBtn,
    ],
  });
  const actions = el('div', {
    className: 'post-actions',
    children: [
      el('button', {
        className: 'btn btn-secondary',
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
            className: 'btn btn-secondary',
            text: `🧩 ${t('postMiniGameBreak')}`,
            attrs: { type: 'button' },
            onClick: () => {
              playSfx('click', opts.save.muted);
              opts.onOpenMiniGameBreak?.();
            },
          })
        : null,
      hasNext
        ? el('button', {
            className: 'btn btn-secondary',
            text: `🗺️ ${t('backToIsland')}`,
            attrs: { type: 'button' },
            onClick: () => {
              playSfx('click', opts.save.muted);
              opts.onBackToIsland();
            },
          })
        : null,
    ],
  });

  const wishlistBtn =
    opts.wishlistReadyName && opts.onOpenRewards
      ? el('button', {
          className: 'btn btn-secondary post-wishlist-btn',
          text: t('postWishlistReady', { name: opts.wishlistReadyName }),
          attrs: { type: 'button' },
          onClick: () => {
            playSfx('click', opts.save.muted);
            opts.onOpenRewards?.();
          },
        })
      : null;

  // The same pictures as in the pet room and the Factory
  const petIcon = (id: string | undefined, emoji: string): HTMLElement => {
    const src = id && (petFrame(id, stageOf(careOf(opts.save, id)), 'idle') ?? itemArtUrl(id) ?? cosmeticArtUrl(id));
    return src ? inlineArt(src) : el('span', { text: emoji });
  };
  const materialIcon = (id: MaterialId) => inlineArt(`./assets/pencil/food/mat_${id}.webp`);
  const buddyPills: HTMLElement[] = [];
  const extrasPills: HTMLElement[] = [];
  const ex = opts.stageExtras;
  if (ex) {
    for (const c of ex.capturedPets ?? []) {
      buddyPills.push(
        el('span', {
          className: 'post-extra-pill is-capture',
          children: [
            artText(t(c.isNew ? 'postCapturedNew' : 'postCapturedXp', { emoji: c.emoji, name: c.name }), c.emoji, () => petIcon(c.id, c.emoji)),
          ],
        })
      );
    }
    if (ex.petLeveledUp) {
      buddyPills.push(
        el('span', {
          className: 'post-extra-pill is-capture',
          children: [artText(`🎉 ${ex.petLeveledUp.name} → ${t('postPetLevelUp', { level: ex.petLeveledUp.level })}`, '🎉', () => petIcon(opts.save.equipped.pet, '🎉'))],
        })
      );
    }
    if (ex.petCoins) {
      buddyPills.push(el('span', { className: 'post-extra-pill is-capture', children: [artText(`🐾 ${t('postPetCoins', { coins: ex.petCoins })}`, '🐾', () => petIcon(opts.save.equipped.pet, '🐾'))] }));
    }
    if (ex.materialsGained) {
      for (const [matId, amt] of Object.entries(ex.materialsGained)) {
        if (!amt || amt <= 0) continue;
        const m = MATERIALS[matId as MaterialId];
        if (m) extrasPills.push(el('span', { className: 'post-extra-pill', children: [artText(`+${amt} ${m.emoji} ${m.name}`, m.emoji, () => materialIcon(m.id))] }));
      }
    }
    if (ex.starlightAwarded && ex.starlightAwarded > 0) {
      extrasPills.push(
        el('span', {
          className: 'post-extra-pill',
          children: [artText(t('postStarlightBonus', { count: ex.starlightAwarded }), '🌟', () => materialIcon('starlight'))],
        })
      );
    }
    if (ex.marketNews) {
      extrasPills.push(el('span', { className: 'post-extra-pill is-news', text: `📰 ${ex.marketNews}` }));
    }
  }
  const { award } = opts;
  const pill = (className: string, child: HTMLElement | string) => el('span', { className: `post-extra-pill ${className}`, children: [child] });
  const giftPills = [
    award.chest ? pill('is-gift', artText(`🎁 ${t('postChest', { chest: chestName(award.chest) })}`, '🎁', () => chestIcon(award.chest!))) : null,
    award.checkIn ? pill('is-gift', artText(`📅 ${t('checkInBanner', { days: award.checkIn.days, coins: award.checkIn.coins })}`)) : null,
    award.checkIn?.chest
      ? pill('is-gift', artText(`🎁 ${t('checkInChest', { days: award.checkIn.days, chest: chestName(award.checkIn.chest) })}`, '🎁', () => chestIcon(award.checkIn!.chest!)))
      : null,
  ].filter((p) => p !== null);

  // Everything else that was won: a row of its pictures, and a tap opens the words
  const treats = [...buddyPills, ...extrasPills, ...giftPills];
  const treatRow = treats.length
    ? el('details', {
        className: 'post-treats',
        children: [
          el('summary', {
            children: [
              el('span', { className: 'post-treat-pics', children: treats.map((p) => p.querySelector('.inline-art, .icon')?.cloneNode(true)) }),
              el('span', { className: 'post-treat-open', text: t('postTreatsOpen', { count: treats.length }) }),
              el('span', { className: 'post-treat-close', text: t('postTreatsClose') }),
            ],
          }),
          el('div', { className: 'post-extras-strip', children: treats }),
        ],
      })
    : null;
  treatRow?.addEventListener('toggle', () => treatRow.open && treatRow.lastElementChild?.scrollIntoView({ block: 'nearest' }));

  // One card after the other; a tap shows them all. They keep their place, so nothing jumps.
  const cardOf = (...children: Array<HTMLElement | null>) => el('div', { className: 'post-slot', children });
  const speedLine = (bonus: number) => (bonus ? el('p', { className: 'post-sub', text: `⚡ ${t('postSpeedBonus', { bonus })}` }) : null);
  const coinCard = cardOf(el('span', { className: 'coin-pill coin-pill-lg', children: [artText(`🪙 ${t('postCoins', { coins: award.coins })}`)] }), speedLine(award.speedBonus.coins));
  const xpCard = cardOf(el('span', { className: 'xp-pill', children: [artText(`⚔️ ${t('postXp', { xp: award.xp })}`, '⚔️', () => inlineArt(uiArt('xp')))] }), speedLine(award.speedBonus.xp));
  const treatCard = treatRow && cardOf(treatRow);
  const wishCard = wishlistBtn && cardOf(wishlistBtn);
  const statsCard = cardOf(statsSummary);
  // Review Cove pays no coins. What her right answers did there is the news instead.
  const inCove = opts.save.missedByIsland[String(opts.result.age)] ?? [];
  const staying = opts.result.clearedTopicIds.filter((id) => inCove.includes(id)).length;
  const leaving = opts.result.clearedTopicIds.length - staying;
  const coveCard =
    opts.result.isReview && staying + leaving > 0
      ? cardOf(
          leaving ? el('p', { className: 'post-cove', text: `🎉 ${t('reviewLeaves', { count: leaving })}` }) : null,
          staying ? el('p', { className: 'post-cove', text: `🏝️ ${t('reviewStays', { count: staying })}` }) : null
        )
      : null;
  const cards = [award.coins ? coinCard : null, award.xp ? xpCard : null, coveCard, treatCard, wishCard, statsCard].filter((c) => c !== null);
  const star = chest
    ? el('button', {
        className: 'post-chest',
        attrs: { type: 'button' },
        children: [
          el('img', { attrs: { src: `./assets/items/chest_${chest}_big.webp`, alt: t('postOpenThis', { chest: chestName(chest) }) } }),
          el('span', { text: t('postChestsLeft', { count: chestsLeft }) }),
        ],
        onClick: () => opts.onOpenChest(),
      })
    : el('div', { className: 'post-hero', children: [createHeroAvatar(heroId, 236, 'marble-art-img', opts.save.equipped)] });
  const tapHint = el('p', { className: 'post-tap', text: `👆 ${t('postTapAll')}` });
  let timer = 0;
  const showCards = (count: number) => {
    cards.forEach((c, i) => c.classList.toggle('is-waiting', i >= count));
    tapHint.classList.toggle('is-waiting', count >= cards.length);
    window.clearTimeout(timer);
    if (count < cards.length) timer = window.setTimeout(() => showCards(count + 1), CARD_EVERY_MS);
  };
  showCards(opts.allShown ? cards.length : 0);

  const card = el('div', {
    className: 'post-card crayon-frame',
    children: [
      el('div', {
        className: 'post-head',
        children: [
          chest ? createHeroAvatar(heroId, 92, 'marble-art-img', opts.save.equipped) : null,
          el('div', {
            children: [
              el('h1', {
                className: 'post-title',
                text: opts.result.isReview ? t('reviewClearedAll') : t('stageCompleteTitle'),
              }),
              tapHint,
            ],
          }),
          opts.result.isReview ? null : starRow,
        ],
      }),
      award.levelAfter > award.levelBefore ? el('p', { className: 'level-up-banner', text: `🎉 ${t('levelUp', { level: award.levelAfter })}` }) : null,
      ...(opts.result.bossFled
        ? [
            el('p', { className: 'post-sub', text: `🌈 ${t('bossFledMessage')} ${opts.result.isReview || opts.result.stars >= 3 ? '' : t('bossFledStarTip')}` }),
          ]
        : []),
      el('div', {
        className: `post-stage${award.coins && award.xp ? '' : ' has-gap'}`,
        children: [award.coins ? coinCard : null, star, award.xp ? xpCard : null],
      }),
      coveCard,
      treatCard || wishCard ? el('div', { className: 'post-more', children: [treatCard, wishCard] }) : null,
      nextBar,
      actions,
      ...(opts.result.bossFled ? bossTips : []),
      statsCard,
      missedSection,
    ],
  });
  card.addEventListener('click', () => showCards(cards.length));

  return {
    element: el('main', {
      className: `screen screen-post screen-win island-age-${opts.result.age}`,
      children: [card],
    }),
    cleanup: () => window.clearTimeout(timer),
  };
}
