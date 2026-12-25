import './skills.css';
import { playSfx } from '../audio';
import { t } from '../i18n';
import { skillState, type SkillState } from '../learning';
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
const MARKS: Record<SkillState, string> = {
  mastered: `${[0, 72, 144, 216, 288]
    .map((a) => `<circle cx="0" cy="-5.6" r="4.6" transform="rotate(${a})" fill="#f58fb0" stroke="#2b2d42" stroke-width="1.3"/>`)
    .join('')}<circle r="3.4" fill="#f7c948" stroke="#2b2d42" stroke-width="1.3"/>`,
  growing:
    '<path d="M0 -10 C8.5 -5 8.5 5 0 10 C-8.5 5 -8.5 -5 0 -10 Z" fill="#4fa65b" stroke="#2b2d42" stroke-width="1.3"/><path d="M0 -6 V6" stroke="#2b2d42" stroke-width="1" stroke-linecap="round"/>',
  again:
    '<path d="M0 -10 C4 -4 7.5 -0.5 7.5 3.4 A7.5 7 0 0 1 -7.5 3.4 C-7.5 -0.5 -4 -4 0 -10 Z" fill="#5fb4e5" stroke="#2b2d42" stroke-width="1.3"/>',
  new: '<circle r="5" fill="#fffdf6" stroke="#6f8a72" stroke-width="1.4" stroke-dasharray="2.4 1.8"/>',
};

function svg(viewBox: string, inner: string, className: string): HTMLElement {
  const wrap = el('span', { className, attrs: { 'aria-hidden': 'true' } });
  wrap.innerHTML = `<svg viewBox="${viewBox}">${inner}</svg>`;
  return wrap;
}

const mark = (state: SkillState) => svg('-12 -12 24 24', MARKS[state], 'skill-mark');

const countOf = (skills: Skill[], state: SkillState) => skills.filter((s) => s.state === state).length;

/** Every mark is one real skill, set out in a spiral like the seeds of a sunflower. */
function createTree(skills: Skill[]): HTMLElement {
  const n = skills.length;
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
  const puffWidth = 2 * canopy * Math.sin(Math.PI / puffs);
  const crown = Array.from({ length: puffs + 1 }, (_, i) => {
    const a = (i / puffs) * 2 * Math.PI;
    const at = `${(100 + canopy * Math.cos(a)).toFixed(1)} ${(cy + canopy * Math.sin(a)).toFixed(1)}`;
    return i === 0 ? `M${at}` : `A${(puffWidth * 0.62).toFixed(1)} ${(puffWidth * 0.62).toFixed(1)} 0 0 1 ${at}`;
  }).join(' ');
  return svg(
    `0 ${Math.floor(cy - canopy * 1.2)} 200 ${Math.ceil(182 - cy + canopy * 1.2)}`,
    `<ellipse cx="100" cy="173" rx="${canopy * 0.7 + 14}" ry="7" fill="#cfe3b4"/>
    <path d="M${100 - w - 4} 174 C${100 - w} 160 ${100 - w} 150 ${100 - w * 0.7} ${cy} L${100 + w * 0.7} ${cy} C${100 + w} 150 ${100 + w} 160 ${100 + w + 4} 174 Z" fill="#b98556" stroke="#2b2d42" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="${crown}" fill="#e3f1d3" stroke="#2b2d42" stroke-width="2.2" stroke-linejoin="round"/>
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
          button('btn-secondary', `← ${t('navToday')}`, opts.onBack),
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
          const btn = button(i === island ? 'btn-accent' : 'btn-secondary', t('islandLabel', { age: i.age }), () => show(i));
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
