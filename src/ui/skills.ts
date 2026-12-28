import './skills.css';
import { playSfx } from '../audio';
import { islandName, t } from '../i18n';
import { skillState, type SkillState } from '../learning';
import { pencils } from '../minigames/pencil';
import type { IslandData, SaveState } from '../types';
import { openNativeDialog, type DialogHandle } from './dialogs';
import { drawnEl as el, getSubjectVisual, kidName, type SubjectVisual } from './dom';

interface Skill {
  name: string;
  state: SkillState;
}

/** From the middle of a tree outwards */
const STATES = [
  { state: 'mastered', key: 'skillMastered', hint: 'skillMasteredHint' },
  { state: 'growing', key: 'skillGrowing', hint: 'skillGrowingHint' },
  { state: 'again', key: 'skillAgain', hint: 'skillAgainHint' },
  { state: 'new', key: 'skillNew', hint: 'skillNewHint' },
] as const satisfies ReadonlyArray<{ state: SkillState; key: string; hint: string }>;

/** One mark about 20 units wide around 0,0. Shape and colour both differ, so colour is never the only cue. */
const LINE = 'stroke="#4e4642" stroke-width="1.1" stroke-linejoin="round" stroke-linecap="round"';
/** Cut from paper: a pale rim keeps the mark apart from the leaves of the tree */
const cutOut = (d: string, colour: string, more = '') =>
  `<path d="${d}" stroke="#fffdf6" stroke-width="4.6" stroke-linejoin="round"/><path d="${d}" fill="${colour}" ${LINE}/>${more}`;
const PETALS = [0, 72, 144, 216, 288].map((a) => {
  const at = (r: number, turn: number) => `${(r * Math.sin(((a + turn) * Math.PI) / 180)).toFixed(1)} ${(-r * Math.cos(((a + turn) * Math.PI) / 180)).toFixed(1)}`;
  return `M0 0C${at(7, -48)} ${at(12, -34)} ${at(10.4, 0)}C${at(12, 34)} ${at(7, 48)} 0 0Z`;
}).join('');
const MARKS: Record<SkillState, string> = {
  mastered: cutOut(PETALS, '#f28fb3', `<circle r="3.2" fill="#f7c948" ${LINE}/>`),
  growing: cutOut('M0 -10C8.5 -5 8.5 5 0 10C-8.5 5 -8.5 -5 0 -10Z', '#3f9a55', '<path d="M0 -7V10M0 -1L3.6 -4M0 4L3.6 1M0 -1L-3.6 -4M0 4L-3.6 1" fill="none" stroke="#dff0c8" stroke-width="1" stroke-linecap="round"/>'),
  again: cutOut('M0 -10C4 -4 7.5 -0.5 7.5 3.4A7.5 7 0 0 1 -7.5 3.4C-7.5 -0.5 -4 -4 0 -10Z', '#58aee2', '<path d="M-3.8 3.4C-3.6 5.4 -2.4 6.6 -0.8 7" fill="none" stroke="#fffdf6" stroke-width="1.5" stroke-linecap="round"/>'),
  new: '<circle r="5" fill="#fffdf6" stroke="#5f7a52" stroke-width="1.3" stroke-dasharray="2.4 1.8"/>',
};

function svg(viewBox: string, inner: string, className: string): HTMLElement {
  const wrap = el('span', { className, attrs: { 'aria-hidden': 'true' } });
  wrap.innerHTML = `<svg viewBox="${viewBox}">${inner}</svg>`;
  return wrap;
}

const mark = (state: SkillState) => svg('-12 -12 24 24', MARKS[state], 'skill-mark');

const countOf = (skills: Skill[], state: SkillState) => skills.filter((s) => s.state === state).length;

/** Leaves of a tree nobody has practised, and of one where every skill is started */
const PALE = [227, 224, 212];
const GREEN = [156, 205, 121];
/** The first skill already shows; from there the green grows with the share that is started */
const leafColour = (share: number) => `rgb(${PALE.map((pale, i) => Math.round(pale + (GREEN[i] - pale) * (share && 0.25 + 0.75 * share)))})`;

/** Every mark is one real skill, set out in a spiral like the seeds of a sunflower. */
function createTree(skills: Skill[]): HTMLElement {
  const n = skills.length;
  const share = 1 - countOf(skills, 'new') / n;
  // Named after its colour: a paint is found by name in the whole page, and every tree brings its own
  const leaves = `leaves${Math.round(share * 1000)}`;
  const step = Math.min(13, 70 / Math.sqrt(n));
  const canopy = step * Math.sqrt(n) + 9;
  const cy = 172 - 34 - canopy;
  const marks = STATES.flatMap(({ state }) => skills.filter((s) => s.state === state)).map(({ state }, i) => {
    const r = step * Math.sqrt(i + 0.5);
    const a = i * 2.39996;
    const at = `${(100 + r * Math.cos(a)).toFixed(1)} ${(cy + r * Math.sin(a)).toFixed(1)}`;
    return `<g transform="translate(${at}) scale(${((step / 13) * (state === 'new' ? 1 : 1.3)).toFixed(2)})">${MARKS[state]}</g>`;
  });
  const w = 4 + canopy / 10;
  const puffs = 11;
  /** A ring of leafy puffs; `from` and `to` cut a piece out of it */
  const puffy = (cx: number, y: number, r: number, from = 0, to = puffs) => {
    const width = 2 * r * Math.sin(Math.PI / puffs) * 0.62;
    return Array.from({ length: to - from + 1 }, (_, i) => {
      const a = ((from + i) / puffs) * 2 * Math.PI;
      const at = `${(cx + r * Math.cos(a)).toFixed(1)} ${(y + r * Math.sin(a)).toFixed(1)}`;
      return i === 0 ? `M${at}` : `A${width.toFixed(1)} ${width.toFixed(1)} 0 0 1 ${at}`;
    }).join('');
  };
  const crown = `${puffy(100, cy, canopy)}Z`;
  const trunk = `M${100 - w - 7} 175C${100 - w - 1} 166 ${100 - w} 150 ${100 - w * 0.8} ${cy}L${100 + w * 0.8} ${cy}C${100 + w} 150 ${100 + w + 1} 166 ${100 + w + 7} 175Q100 170 ${100 - w - 7} 175Z`;
  return svg(
    `0 ${Math.floor(cy - canopy * 1.2)} 200 ${Math.ceil(182 - cy + canopy * 1.2)}`,
    `${pencils({ [leaves]: leafColour(share), bark: '#a8764c', meadow: '#a9d183' }, 150)}
    <ellipse cx="100" cy="174" rx="${canopy * 0.7 + 14}" ry="6.5" fill="url(#pencil-meadow)"/>
    <path d="${trunk}${crown}" fill="none" stroke="#c9c3b8" stroke-width="8" stroke-linejoin="round"/>
    <path d="${trunk}${crown}" fill="#fffdf6" stroke="#fffdf6" stroke-width="6.5" stroke-linejoin="round"/>
    <path d="${trunk}" fill="url(#pencil-bark)"/><path d="${trunk}" fill="url(#pencil-light)" ${LINE}/>
    <path d="M${100 - w * 0.3} 168Q${100 - w * 0.1} 156 ${100 - w * 0.3} 146M${100 + w * 0.4} 164Q${100 + w * 0.5} 154 ${100 + w * 0.3} 148" fill="none" stroke="#6d4a30" stroke-width="1" stroke-linecap="round"/>
    <path d="${crown}" fill="url(#pencil-${leaves})"/><path d="${crown}" fill="url(#pencil-light)" ${LINE}/>
    <path d="${puffy(100 - canopy * 0.3, cy - canopy * 0.12, canopy * 0.56, 0, 4)}${puffy(100 + canopy * 0.3, cy - canopy * 0.3, canopy * 0.5, 1, 5)}${puffy(100 + canopy * 0.16, cy + canopy * 0.4, canopy * 0.42, 0, 3)}" fill="none" stroke="${share ? '#4d8a45' : '#8d877a'}" stroke-width="1.2" opacity="0.55"/>
    ${marks.join('')}`,
    'skill-tree-art'
  );
}

export function renderSkillsScreen(opts: {
  save: SaveState;
  islands: IslandData[];
  initialAge: number;
  onOpenSheet: () => void;
  onBack: () => void;
}): { element: HTMLElement; cleanup: () => void } {
  const { save } = opts;
  const name = kidName(save.heroId);
  const root = el('main', { className: 'screen screen-skills' });
  let dialog: DialogHandle | null = null;
  const button = (className: string, text: string, onClick: () => void) =>
    el('button', {
      className: `btn ${className}`,
      text,
      attrs: { type: 'button' },
      onClick: () => {
        playSfx('click', save.muted);
        onClick();
      },
    });

  function openSubject(visual: SubjectVisual, skills: Skill[]) {
    dialog = openNativeDialog({
      titleId: 'dialog-skills-title',
      titleText: `${visual.icon} ${visual.label}`,
      className: 'dialog-skills',
      body: STATES.filter(({ state }) => countOf(skills, state) > 0).map(({ state, key, hint }) =>
        el('section', {
          children: [
            el('h3', { children: [mark(state), `${t(key)} (${countOf(skills, state)})`] }),
            el('p', { text: t(hint) }),
            el('ul', { children: skills.filter((s) => s.state === state).map((s) => el('li', { text: s.name })) }),
          ],
        })
      ),
      actions: [button('btn-primary', t('close'), () => dialog?.close())],
    });
  }

  function show(island: IslandData) {
    const missedBefore = new Set(save.missedByIsland[String(island.age)] ?? []);
    const subjects = new Map<string, { visual: SubjectVisual; skills: Skill[] }>();
    /** Finished before answers were saved: there are stars, but nothing says which answers were right */
    let unrecorded = false;
    for (const stage of island.stages) {
      const hasStars = Boolean(save.stageStars[`${island.age}-${stage.index}`]);
      for (const q of stage.questions) {
        const visual = getSubjectVisual(q.subject ?? stage.subject);
        const state = skillState(save.learning.topics[q.topicId], missedBefore.has(q.topicId));
        if (hasStars && state === 'new') unrecorded = true;
        const group = subjects.get(visual.label) ?? { visual, skills: [] };
        group.skills.push({ name: q.topicName ?? q.prompt, state });
        subjects.set(visual.label, group);
      }
    }
    const all = [...subjects.values()].flatMap((g) => g.skills);
    const started = (skills: Skill[]) => skills.length - countOf(skills, 'new');
    const trees = [...subjects.values()].sort(
      (a, b) => started(b.skills) - started(a.skills) || b.skills.length - a.skills.length
    );

    root.replaceChildren(
      el('header', {
        className: 'skills-head crayon-frame',
        children: [
          button('btn-secondary', `← ${t('back')}`, opts.onBack),
          el('div', {
            children: [
              el('h1', { text: t('skillsTitle', { name }) }),
              el('p', {
                text: started(all) > 0 ? t('skillsStarted', { count: started(all), total: all.length }) : t('skillsNone'),
              }),
            ],
          }),
          button('btn-secondary', `🖨️ ${t('sheetOpen')}`, opts.onOpenSheet),
        ],
      }),
      el('div', {
        className: 'skills-islands',
        children: opts.islands.map((i) => {
          const btn = button(i === island ? 'btn-accent' : 'btn-secondary', islandName(i.age), () => show(i));
          btn.setAttribute('aria-pressed', String(i === island));
          return btn;
        }),
      }),
      el('ul', {
        className: 'skills-legend crayon-frame',
        children: STATES.map(({ state, key }) =>
          el('li', { children: [mark(state), el('span', { text: t(key) }), el('strong', { text: String(countOf(all, state)) })] })
        ),
      }),
      el('div', {
        className: 'skills-trees',
        children: trees.map(({ visual, skills }) => {
          const card = button('skill-tree', '', () => openSubject(visual, skills));
          card.classList.remove('btn');
          card.append(
            createTree(skills),
            el('strong', { text: `${visual.icon} ${visual.label}` }),
            el('span', {
              text: started(skills)
                ? t('skillsStarted', { count: started(skills), total: skills.length })
                : t('skillsWaiting', { count: skills.length }),
            })
          );
          return card;
        }),
      }),
      unrecorded ? el('p', { className: 'skills-note crayon-frame', text: t('skillsUnrecorded') }) : ''
    );
  }

  show(opts.islands.find((i) => i.age === opts.initialAge) ?? opts.islands[0]);
  return { element: root, cleanup: () => dialog?.close() };
}
