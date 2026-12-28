import '../style-shop.css';
import { cosmeticArtUrl, HERO_ANCHORS } from '../avatarArt';
import { drawHero, REST } from '../heroPuppet';
import { HERO_RIGS } from '../heroRig';
import { GUESTS, isGuest, YEAR5_ISLAND } from '../guests';
import { t } from '../i18n';
import { ITEM_BY_ID, itemArtUrl, SKIN_BY_ID } from '../rewards';
import { drawnParts } from './icons';
import type { BiomeId, Equipped, HeroId, QuestionItem, SpeedMultiplier, StageData } from '../types';

export type SubjectFilterId =
  | 'mix'
  | 'abacus'
  | 'math'
  | 'aussie'
  | 'science'
  | 'english'
  | 'more';

export interface SubjectVisual {
  icon: string;
  label: string;
  bucket: Exclude<SubjectFilterId, 'mix'>;
}

export const SPEED_STEPS: readonly SpeedMultiplier[] = [1, 1.5, 2, 3];

export function getSpeedVisual(speed: SpeedMultiplier): {
  icon: string;
  label: string;
  cls: string;
} {
  if (speed === 1.5) return { icon: '🏃', label: t('speed1_5'), cls: 'speed-15' };
  if (speed === 2) return { icon: '🔥', label: t('speed2'), cls: 'speed-2' };
  if (speed === 3) return { icon: '🚀', label: t('speed3'), cls: 'speed-3' };
  return { icon: '🐢', label: t('speed1'), cls: 'speed-1' };
}

export function getSubjectVisual(subject?: string): SubjectVisual {
  const s = (subject ?? '').trim().toLowerCase();
  if (s.includes('abacus') || s.includes('mental')) {
    return { icon: '🧮', label: t('subjectAbacus'), bucket: 'abacus' };
  }
  if (s.includes('aussie') || s.includes('australian')) {
    return { icon: '🦘', label: t('subjectAussie'), bucket: 'aussie' };
  }
  if (s.includes('physics')) {
    return { icon: '⚡', label: t('subjectPhysics'), bucket: 'science' };
  }
  if (s === 'science') {
    return { icon: '🔬', label: t('subjectScience'), bucket: 'science' };
  }
  if (s === 'mathematics' || s === 'math') {
    return { icon: '🔢', label: t('subjectMath'), bucket: 'math' };
  }
  if (s === 'english') {
    return { icon: '📖', label: t('subjectEnglish'), bucket: 'english' };
  }
  if (s === 'geography') {
    return { icon: '🌍', label: t('subjectGeography'), bucket: 'more' };
  }
  if (s === 'history') {
    return { icon: '🏛️', label: t('subjectHistory'), bucket: 'more' };
  }
  if (s === 'computing') {
    return { icon: '💻', label: t('subjectComputing'), bucket: 'more' };
  }
  if (s === 'life skills') {
    return { icon: '💡', label: t('subjectLifeSkills'), bucket: 'more' };
  }
  if (s.includes('personal') || s.includes('social')) {
    return { icon: '💛', label: t('subjectWellbeing'), bucket: 'more' };
  }
  if (s.includes('learning to learn')) {
    return { icon: '🧠', label: t('subjectThinking'), bucket: 'more' };
  }
  if (s.includes('art & design') || s === 'art') {
    return { icon: '🎨', label: t('subjectArt'), bucket: 'more' };
  }
  if (s.includes('performing')) {
    return { icon: '🎵', label: t('subjectPerformingArts'), bucket: 'more' };
  }
  if (s.includes('fran')) {
    return { icon: '🗣️', label: t('subjectFrench'), bucket: 'more' };
  }
  return { icon: '🌈', label: t('subjectMixed'), bucket: 'more' };
}

/** Card label such as "🔬 Science 4 · 🔢 Math 3 · +3 more"; the numbers add up to the stage's questions. */
export function getStageSubjectSummary(stage: StageData): string {
  const counts = new Map<string, number>();
  for (const q of stage.questions) {
    const v = getSubjectVisual(q.subject ?? stage.subject);
    const name = `${v.icon} ${v.label}`;
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  const ranked = [...counts].sort((a, b) => b[1] - a[1]);
  const top = ranked.slice(0, 2);
  const rest = ranked.slice(2).reduce((sum, [, n]) => sum + n, 0);
  return [
    ...top.map(([subject, count]) => t('stageSubjectCount', { subject, count })),
    ...(rest > 0 ? [t('stageSubjectMore', { count: rest })] : []),
  ]
    .map((part) => part.replaceAll(' ', '\u00a0')) // wrap between subjects, not inside one
    .join('\u00a0· ');
}

const FILTER_BIOMES: Record<Exclude<SubjectFilterId, 'mix'>, BiomeId[]> = {
  abacus: ['circuit', 'crystal'],
  math: ['crystal', 'circuit'],
  aussie: ['reef', 'meadow'],
  science: ['volcano', 'reef'],
  english: ['meadow', 'grove'],
  more: ['ruins', 'market', 'lighthouse', 'circuit'],
};

export function buildFilteredStages(
  age: number,
  stages: StageData[],
  filter: Exclude<SubjectFilterId, 'mix'>
): StageData[] {
  const matched: QuestionItem[] = [];
  for (const st of stages) {
    for (const q of st.questions) {
      const subj = q.subject ?? st.subject;
      if (getSubjectVisual(subj).bucket === filter) {
        matched.push(q);
      }
    }
  }
  const chunkSize = age === 4 ? 5 : 10;
  const biomes = FILTER_BIOMES[filter];
  const label =
    filter === 'abacus'
      ? t('filterAbacus')
      : filter === 'math'
        ? t('filterMath')
        : filter === 'aussie'
          ? t('filterAussie')
          : filter === 'science'
            ? t('filterScience')
            : filter === 'english'
              ? t('filterEnglish')
              : t('filterMore');

  const out: StageData[] = [];
  for (let i = 0; i < matched.length; i += chunkSize) {
    const slice = matched.slice(i, i + chunkSize);
    const idx = out.length;
    const subjects = Array.from(
      new Set(slice.map((q) => q.subject).filter((s): s is string => Boolean(s)))
    );
    out.push({
      index: idx,
      title: t('practiceStageTitle', { subject: label, num: idx + 1 }),
      subject: label,
      subjects,
      biome: biomes[idx % biomes.length] ?? 'meadow',
      questions: slice,
    });
  }
  return out;
}

export interface BiomeVisual {
  icon: string;
  accent: string;
  tint: string;
}

export const BIOME_VISUALS: Record<BiomeId, BiomeVisual> = {
  meadow: { icon: '🌻', accent: '#22c55e', tint: '#dcfce7' },
  crystal: { icon: '💎', accent: '#06b6d4', tint: '#cffafe' },
  volcano: { icon: '🌋', accent: '#f97316', tint: '#ffedd5' },
  circuit: { icon: '⚡', accent: '#eab308', tint: '#fef9c3' },
  reef: { icon: '🐠', accent: '#0ea5e9', tint: '#e0f2fe' },
  ruins: { icon: '🏛️', accent: '#d97706', tint: '#fef3c7' },
  market: { icon: '🧺', accent: '#ec4899', tint: '#fce7f3' },
  grove: { icon: '🌳', accent: '#16a34a', tint: '#d1fae5' },
  lighthouse: { icon: '🗼', accent: '#6366f1', tint: '#e0e7ff' },
  castle: { icon: '🏰', accent: '#2f7fc4', tint: '#e3f1d5' },
  library: { icon: '📚', accent: '#8b5cb8', tint: '#f0e6f5' },
  fire: { icon: '🔥', accent: '#b3382c', tint: '#ffe4cf' },
};

export const COMING_SOON_ISLANDS: readonly number[] = [];

export const ISLAND_STICKER_POOL = [
  '🐚', '🦀', '🐬', '⭐', '🐢', '🦋',
  '🌺', '🌈', '🐙', '🍍', '🦜', '🐳',
  '🌻', '🍄', '🦩', '🐠', '🌴', '✨',
] as const;

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  opts?: {
    className?: string;
    text?: string;
    attrs?: Record<string, string>;
    children?: Array<Node | string | null | undefined>;
    onClick?: (e: MouseEvent) => void;
  }
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (opts?.className) node.className = opts.className;
  if (opts?.text !== undefined) node.textContent = opts.text;
  if (opts?.attrs) {
    for (const [k, v] of Object.entries(opts.attrs)) {
      node.setAttribute(k, v);
    }
  }
  if (opts?.children) {
    for (const child of opts.children) {
      if (child == null) continue;
      node.append(typeof child === 'string' ? document.createTextNode(child) : child);
    }
  }
  if (opts?.onClick) {
    const handler = opts.onClick;
    node.addEventListener('click', (e) => handler(e as MouseEvent));
  }
  return node;
}

/** A small drawing beside words. `alt` only when the words do not say it already. */
export const inlineArt = (src: string, alt = ''): HTMLElement =>
  el('img', { className: 'inline-art', attrs: { src, alt, draggable: 'false' } });

/** Drawn by scripts/pencil-ui.py */
export const uiArt = (name: 'xp' | 'star' | 'star_empty' | `nav_${string}`): string => `./assets/pencil/ui/${name}.webp`;

/** `el` for children's pages: emoji in its words become our drawings. Question and book words stay with `el`. */
export const drawnEl: typeof el = (tag, opts) => {
  if (!opts) return el(tag);
  const { text, children, ...rest } = opts;
  const words = text === undefined ? children?.flatMap((c) => (typeof c === 'string' ? drawnParts(c) : [c])) : drawnParts(text);
  return el(tag, { ...rest, children: words });
};

/** `node.textContent = text`, with emoji drawn. Leaves the page alone when nothing changed. */
export function setDrawn(node: Element, text: string): void {
  if (node.textContent !== text) node.replaceChildren(...drawnParts(text));
}

/** Words with a drawing in place of an emoji: the one gold coin unless told otherwise */
export function artText(text: string, emoji = '🪙', art: () => HTMLElement = () => inlineArt('./assets/items/coin.png', 'coin')): HTMLElement {
  return el('span', { children: text.split(emoji).flatMap((part, i) => [...(i ? [art()] : []), ...drawnParts(part)]) });
}

export function kidName(heroId: HeroId): string {
  if (isGuest(heroId)) return GUESTS[heroId].name;
  return heroId === 'marble' ? 'Mia' : 'Zoe';
}

/** Who gets this hero's messages: the other sister, or both when a guest writes. */
export function listenersOf(heroId: HeroId): HeroId[] {
  return isGuest(heroId) ? ['marble', 'smarthog'] : [heroId === 'marble' ? 'smarthog' : 'marble'];
}

/** Their names as they stand in a sentence: "Zoe", or "Mia & Zoe" */
export const listenerNames = (heroId: HeroId): string => listenersOf(heroId).map(kidName).join(' & ');

/**
 * Fallback inline SVG explorer illustration if studio PNG is unavailable.
 */
export function createMarbleSvg(size = 84): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 120 120');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('marble-svg');
  svg.innerHTML = `
    <ellipse cx="60" cy="108" rx="30" ry="7" fill="rgba(27,53,86,0.18)"/>
    <rect x="82" y="48" width="24" height="36" rx="11" fill="#f97316" stroke="#1b3556" stroke-width="4"/>
    <path d="M84 62 H104" stroke="#1b3556" stroke-width="3.5" stroke-linecap="round"/>
    <circle cx="94" cy="69" r="3" fill="#fde047"/>
    <ellipse cx="44" cy="99" rx="10" ry="7" fill="#0284c7" stroke="#1b3556" stroke-width="4"/>
    <ellipse cx="72" cy="99" rx="10" ry="7" fill="#0284c7" stroke="#1b3556" stroke-width="4"/>
    <path d="M60 22 C84 22 96 42 94 67 C92 88 79 98 58 98 C35 98 22 86 24 64 C26 39 38 22 60 22 Z" fill="#fef3c7" stroke="#1b3556" stroke-width="4.5"/>
    <path d="M37 35 C45 27 56 26 65 28" stroke="#ffffff" stroke-width="5" stroke-linecap="round" opacity="0.85" fill="none"/>
    <path d="M60 23 C58 12 45 9 41 16 C47 22 54 24 60 23 Z" fill="#22c55e" stroke="#1b3556" stroke-width="3.5" stroke-linejoin="round"/>
    <path d="M60 23 C65 11 77 10 80 17 C74 23 66 24 60 23 Z" fill="#4ade80" stroke="#1b3556" stroke-width="3.5" stroke-linejoin="round"/>
    <path d="M35 76 C50 84 74 82 86 73" stroke="#f97316" stroke-width="6" stroke-linecap="round" fill="none"/>
    <circle cx="46" cy="56" r="6" fill="#1b3556"/>
    <circle cx="71" cy="56" r="6" fill="#1b3556"/>
    <circle cx="48" cy="54" r="2.2" fill="#ffffff"/>
    <circle cx="73" cy="54" r="2.2" fill="#ffffff"/>
    <ellipse cx="36" cy="64" rx="6" ry="3.8" fill="#fb7185" opacity="0.65"/>
    <ellipse cx="81" cy="64" rx="6" ry="3.8" fill="#fb7185" opacity="0.65"/>
    <path d="M51 66 Q59 74 67 66" stroke="#1b3556" stroke-width="4" stroke-linecap="round" fill="none"/>
  `;
  return svg;
}

/**
 * Simple inline cartoon island thumbnail for each island card.
 */
export function createIslandThumbSvg(age: number, muted = false): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 180 96');
  svg.setAttribute('width', '180');
  svg.setAttribute('height', '96');
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('island-thumb-svg');

  const palettes: Record<number, { sky: string; hill: string; sand: string; accent: string }> = {
    4: { sky: '#bae6fd', hill: '#4ade80', sand: '#fde68a', accent: '#f472b6' },
    6: { sky: '#a5f3fc', hill: '#22c55e', sand: '#fcd34d', accent: '#f97316' },
    7: { sky: '#c7d2fe', hill: '#10b981', sand: '#fde047', accent: '#eab308' },
    8: { sky: '#ddd6fe', hill: '#0ea5e9', sand: '#fed7aa', accent: '#ec4899' },
  };
  const p = muted
    ? { sky: '#e2e8f0', hill: '#cbd5e1', sand: '#f1f5f9', accent: '#94a3b8' }
    : palettes[age] ?? { sky: '#bae6fd', hill: '#4ade80', sand: '#fde68a', accent: '#38bdf8' };

  svg.innerHTML = `
    <rect x="0" y="0" width="180" height="96" rx="16" fill="${p.sky}"/>
    <circle cx="148" cy="24" r="13" fill="${muted ? '#cbd5e1' : '#fde047'}" stroke="#1b3556" stroke-width="3"/>
    <path d="M0 72 Q45 64 90 72 T180 72 L180 96 L0 96 Z" fill="${muted ? '#cbd5e1' : '#38bdf8'}"/>
    <path d="M22 76 Q90 54 158 76 Q90 88 22 76 Z" fill="${p.sand}" stroke="#1b3556" stroke-width="3.5"/>
    <path d="M40 72 Q90 22 140 72 Z" fill="${p.hill}" stroke="#1b3556" stroke-width="3.5" stroke-linejoin="round"/>
    <circle cx="72" cy="54" r="7" fill="${p.accent}" stroke="#1b3556" stroke-width="2.5"/>
    <circle cx="106" cy="59" r="5.5" fill="#ffffff" opacity="0.7"/>
  `;
  return svg;
}

export function heroArt(heroId: HeroId): string {
  return `./assets/art/hero-${heroId}.png`;
}

export const ART_ASSETS = {
  smarthog: './assets/art/hero-smarthog.png',
  marble: './assets/art/hero-marble.png',
  rosebud: './assets/art/hero-rosebud.png',
  buddy: './assets/pencil/scene/buddy.webp',
  monsterT1: './assets/pencil/pets/pet_mon_puff-grown.webp',
  monsterT2: './assets/pencil/pets/pet_mon_sparkling-grown.webp',
  monsterT3: './assets/pencil/pets/pet_boss_cloud_dragon-grown.webp',
  bossStormKing: './assets/pencil/pets/pet_boss_storm_king-grown.webp',
  backdrop: './assets/art/bg-archipelago.webp',
} as const;

/** Puppet canvas compared with the avatar frame: room for tall hats and wands */
const PUPPET_ROOM = 1.8;

/**
 * Renders the selected hero (SmartHog heroine by default, or Marble) with automatic SVG fallback.
 */
export function createHeroAvatar(
  heroId: HeroId = 'smarthog',
  size = 84,
  className = 'marble-art-img',
  look?: Equipped
): HTMLElement {
  const wrap = document.createElement('span');
  wrap.className = `marble-avatar-frame ${className}-wrap${look ? ' dressed-hero' : ''}`;
  wrap.style.width = `${size}px`;
  wrap.style.height = `${size}px`;

  const img = document.createElement('img');
  img.src = heroArt(heroId);
  img.alt = '';
  img.width = size;
  img.height = size;
  img.decoding = 'async';
  img.className = `${className}`;
  img.addEventListener('error', () => {
    if (heroId !== 'marble' && !img.src.includes('hero-marble')) {
      img.src = ART_ASSETS.marble;
    } else {
      wrap.replaceChildren(createMarbleSvg(size));
    }
  });

  wrap.append(img);
  if (look) {
    wrap.dataset.hero = heroId;
    // Same puppet as in the runner, so gear sits in the same place everywhere
    const canvas = document.createElement('canvas');
    canvas.className = 'hero-puppet';
    const side = size * PUPPET_ROOM;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = canvas.height = Math.round(side * dpr);
    const rig = HERO_RIGS[heroId];
    const height = size * Math.min(1, rig.h / rig.w);
    const ctx = canvas.getContext('2d');
    const skin = SKIN_BY_ID.get(look.skin);
    const draw = () => {
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, side, side);
      const at = { footX: side / 2, footY: side / 2 + height / 2, height, skin };
      if (drawHero(ctx, heroId, look, REST, at, draw)) img.style.visibility = 'hidden';
    };
    draw();
    wrap.append(canvas);

    if (look.pet) {
      const url = itemArtUrl(look.pet) ?? cosmeticArtUrl(look.pet);
      const piece = url
        ? Object.assign(document.createElement('img'), { src: url, alt: '' })
        : Object.assign(document.createElement('span'), {
            textContent: ITEM_BY_ID.get(look.pet)?.emoji ?? '',
          });
      piece.className = 'dressed-gear dressed-gear-pet';
      const a = HERO_ANCHORS[heroId].pet;
      piece.style.left = `${a.x}%`;
      piece.style.top = `${a.y}%`;
      piece.style.width = `${a.w}%`;
      piece.style.height = `${a.h}%`;
      wrap.append(piece);
    }
    if (skin && skin.tint !== 0xffffff) wrap.title = skin.name;
  }
  return wrap;
}

export function createMarbleAvatar(size = 84, className = 'marble-art-img'): HTMLElement {
  return createHeroAvatar('marble', size, className);
}

/**
 * Renders an illustrated island character sprite badge with graceful fallback.
 */
export function createIslandMascotBadge(age: number): HTMLElement {
  const src =
    age === 6
      ? ART_ASSETS.monsterT1
      : age === 7
        ? ART_ASSETS.monsterT2
        : age === 8
          ? ART_ASSETS.monsterT3
          : age === 9
            ? ART_ASSETS.bossStormKing
            : age === YEAR5_ISLAND
              ? './assets/pencil/pets/pet_boss_star_emperor-grown.webp'
              : ART_ASSETS.buddy;

  const badge = document.createElement('div');
  badge.className = `island-mascot-stage island-mascot-age-${age}`;

  const img = document.createElement('img');
  img.src = src;
  img.alt = '';
  img.decoding = 'async';
  img.className = 'island-mascot-img';
  img.addEventListener('error', () => {
    badge.replaceChildren(createIslandThumbSvg(age, false));
  });

  badge.append(img);
  return badge;
}

/**
 * Visual Japanese Soroban Abacus SVG:
 * Each rod has 1 top Heaven bead (=5, pushed down when digit >= 5)
 * and 4 bottom Earth beads (=1 each, top `digit % 5` pushed up to the beam).
 */
export function createSorobanSvg(digits: number[]): HTMLElement {
  const cleanDigits = digits
    .map((d) => Math.max(0, Math.min(9, Math.floor(d))))
    .slice(0, 4);
  const safeDigits = cleanDigits.length > 0 ? cleanDigits : [0];
  const rodCount = safeDigits.length;

  const rodSpacing = 66;
  const padX = 36;
  const svgW = Math.max(180, padX * 2 + (rodCount - 1) * rodSpacing + 48);
  const svgH = 204;
  const frameX = 12;
  const frameY = 12;
  const frameW = svgW - 24;
  const frameH = 148;
  const beamY = 62;

  const placeLabelsAll = [
    t('abacusPlace1000'),
    t('abacusPlace100'),
    t('abacusPlace10'),
    t('abacusPlace1'),
  ];
  const placeLabels = placeLabelsAll.slice(4 - rodCount);
  const totalValue = safeDigits.reduce((acc, d) => acc * 10 + d, 0);

  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', `0 0 ${svgW} ${svgH}`);
  svg.setAttribute('width', String(svgW));
  svg.setAttribute('height', String(svgH));
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', `${t('abacusHeading')}: ${totalValue}`);
  svg.classList.add('soroban-svg');

  const parts: string[] = [];
  // Wooden outer frame
  parts.push(
    `<rect x="${frameX}" y="${frameY}" width="${frameW}" height="${frameH}" rx="14" fill="#fef3c7" stroke="#78350f" stroke-width="6"/>`
  );

  const startX = (svgW - (rodCount - 1) * rodSpacing) / 2;

  safeDigits.forEach((d, idx) => {
    const cx = startX + idx * rodSpacing;
    const hasHeaven = d >= 5;
    const earthCount = d % 5;

    // Vertical bamboo rod
    parts.push(
      `<line x1="${cx}" y1="${frameY + 4}" x2="${cx}" y2="${frameY + frameH - 4}" stroke="#b45309" stroke-width="4"/>`
    );

    // Heaven bead (= 5): pushed down to beamY - 12 if active, else up near frameY + 15
    const hy = hasHeaven ? beamY - 13 : frameY + 15;
    const hFill = hasHeaven ? '#f97316' : '#e2e8f0';
    const hStroke = hasHeaven ? '#7c2d12' : '#64748b';
    parts.push(
      `<ellipse cx="${cx}" cy="${hy}" rx="17" ry="9.5" fill="${hFill}" stroke="${hStroke}" stroke-width="2.5"/>`
    );
    if (hasHeaven) {
      parts.push(
        `<text x="${cx}" y="${hy + 5.5}" text-anchor="middle" font-size="16" font-weight="900" fill="#ffffff">5</text>`
      );
    }

    // 4 Earth beads (= 1 each)
    for (let b = 0; b < 4; b++) {
      const isUp = b < earthCount;
      const ey = isUp
        ? beamY + 14 + b * 18
        : frameY + frameH - 13 - (3 - b) * 18;
      const eFill = isUp ? '#0ea5e9' : '#e2e8f0';
      const eStroke = isUp ? '#0c4a6e' : '#64748b';
      parts.push(
        `<ellipse cx="${cx}" cy="${ey}" rx="17" ry="8.5" fill="${eFill}" stroke="${eStroke}" stroke-width="2.5"/>`
      );
    }

    // Place value + digit readout under rod
    parts.push(
      `<text x="${cx}" y="${frameY + frameH + 19}" text-anchor="middle" font-size="16" font-weight="800" fill="#475569">${placeLabels[idx] ?? ''}</text>`
    );
    parts.push(
      `<text x="${cx}" y="${frameY + frameH + 38}" text-anchor="middle" font-size="18" font-weight="900" fill="#172e52">${d}</text>`
    );
  });

  // Horizontal center reckoning beam
  parts.push(
    `<rect x="${frameX + 2}" y="${beamY - 4}" width="${frameW - 4}" height="8" fill="#78350f"/>`
  );
  // Unit dot on the ones rod
  const onesX = startX + (rodCount - 1) * rodSpacing;
  parts.push(`<circle cx="${onesX}" cy="${beamY}" r="2.8" fill="#fef08a"/>`);

  svg.innerHTML = parts.join('');

  return el('div', {
    className: 'soroban-card',
    children: [
      el('div', {
        className: 'soroban-header',
        children: [
          el('span', { className: 'soroban-title', text: `🧮 ${t('abacusHeading')}` }),
          el('span', {
            className: 'soroban-total-pill',
            text: t('abacusTotal', { total: totalValue }),
          }),
        ],
      }),
      svg,
    ],
  });
}

/**
 * Bind a touch & mouse long-press handler (~1.2s) with visual holding state.
 */
export function bindLongPress(
  target: HTMLElement,
  onTrigger: () => void,
  durationMs = 1200
): () => void {
  let timer: number | null = null;

  const cancel = () => {
    if (timer !== null) {
      window.clearTimeout(timer);
      timer = null;
    }
    target.classList.remove('is-holding');
  };

  const onDown = (e: PointerEvent) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    cancel();
    target.classList.add('is-holding');
    timer = window.setTimeout(() => {
      timer = null;
      target.classList.remove('is-holding');
      onTrigger();
    }, durationMs);
  };

  const onContext = (e: Event) => e.preventDefault();

  target.addEventListener('pointerdown', onDown);
  target.addEventListener('pointerup', cancel);
  target.addEventListener('pointerleave', cancel);
  target.addEventListener('pointercancel', cancel);
  target.addEventListener('contextmenu', onContext);

  return () => {
    cancel();
    target.removeEventListener('pointerdown', onDown);
    target.removeEventListener('pointerup', cancel);
    target.removeEventListener('pointerleave', cancel);
    target.removeEventListener('pointercancel', cancel);
    target.removeEventListener('contextmenu', onContext);
  };
}
