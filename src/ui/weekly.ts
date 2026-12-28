import { playSfx } from '../audio';
import { puzzleName } from '../game/puzzleGate';
import { GUEST_IDS } from '../guests';
import { t } from '../i18n';
import { MIN_ANSWERS_FOR_PERCENT, weeklyReport, type TopicRef } from '../learning';
import { localDateKey } from '../rewards';
import type { AnswerTally, HeroId, LearningLog, LibraryProgress, QuestionItem } from '../types';
import { el, getSubjectVisual, kidName } from './dom';

const FAMILY: HeroId[] = ['marble', 'smarthog', 'rook'];
const NAMES_SHOWN = 4;

type Profiles = Record<HeroId, { learning: LearningLog; library: LibraryProgress }>;

function showDay(day: string, format: Intl.DateTimeFormatOptions): string {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-AU', format);
}

/** The family always, a visitor once there is something to report */
export const reportKids = (profiles: Profiles): HeroId[] => [
  ...FAMILY,
  ...GUEST_IDS.filter((id) => {
    const { learning, library } = profiles[id];
    return !FAMILY.includes(id) && (Object.keys(learning.topics).length > 0 || library.readDays.length > 0);
  }),
];

const topicLabel = (q: QuestionItem) => `${getSubjectVisual(q.subject).icon} ${q.topicName ?? q.prompt}`;

/** One child at a time, so the report never puts the sisters side by side. */
export function renderWeeklyScreen(opts: {
  profiles: Profiles;
  /** What each child should practise first */
  practiseFirst: Partial<Record<HeroId, { weak: QuestionItem[]; next: QuestionItem[] }>>;
  /** topicId -> topic name */
  topicNames: Map<string, string>;
  hasVariants: (topicId: string) => boolean;
  lastMergedOn: string;
  initialHero: HeroId;
  muted: boolean;
  onOpenSheet: (heroId: HeroId) => void;
  onPractise: (heroId: HeroId) => void;
  onBack: () => void;
}): HTMLElement {
  const kids = reportKids(opts.profiles);
  const root = el('main', { className: 'screen screen-weekly' });

  function topicRow(icon: string, label: string, hint: string, topics: TopicRef[]): HTMLElement {
    const names = topics.map((r) => opts.topicNames.get(r.id) ?? puzzleName(r.id) ?? r.id);
    const more = names.length - NAMES_SHOWN;
    const list = el('dd', { text: names.slice(0, NAMES_SHOWN).join(' · ') || t('weeklyNone') });
    if (more > 0) {
      list.append(
        el('button', {
          className: 'weekly-more',
          text: t('weeklyMore', { count: more }),
          attrs: { type: 'button', 'aria-label': `${label}: ${t('weeklyMore', { count: more })}` },
          onClick: () => (list.textContent = names.join(' · ')),
        })
      );
    }
    return el('div', {
      className: 'weekly-row',
      children: [
        el('dt', { children: [el('strong', { text: `${icon} ${label}: ${topics.length}` }), el('span', { text: hint })] }),
        list,
      ],
    });
  }

  function subjectTable(subjects: Record<string, AnswerTally>): HTMLElement {
    const rows = Object.entries(subjects).sort(([, a], [, b]) => b[0] + b[1] - a[0] - a[1]);
    if (rows.length === 0) return el('p', { text: t('weeklyNoRuns') });
    return el('table', {
      className: 'weekly-table',
      children: [
        el('thead', {
          children: [
            el('tr', {
              children: [t('weeklySubject'), t('weeklyRight'), t('weeklyPercent')].map((text) =>
                el('th', { text, attrs: { scope: 'col' } })
              ),
            }),
          ],
        }),
        el('tbody', {
          children: rows.map(([subject, [ok, bad]]) => {
            const v = getSubjectVisual(subject);
            const total = ok + bad;
            return el('tr', {
              children: [
                el('th', { text: `${v.icon} ${v.label}`, attrs: { scope: 'row' } }),
                el('td', { text: `${ok} / ${total}` }),
                el('td', {
                  text: total < MIN_ANSWERS_FOR_PERCENT ? t('weeklyFewData') : `${Math.round((ok / total) * 100)}%`,
                }),
              ],
            });
          }),
        }),
      ],
    });
  }

  function show(heroId: HeroId) {
    const { weak, next } = opts.practiseFirst[heroId] ?? { weak: [], next: [] };
    const r = weeklyReport(opts.profiles[heroId], localDateKey(), opts.hasVariants);
    const date = (day: string) => showDay(day, { day: 'numeric', month: 'short' });
    root.replaceChildren(
      el('header', {
        className: 'weekly-head',
        children: [
          el('button', {
            className: 'btn btn-secondary',
            text: `← ${t('backToMap')}`,
            attrs: { type: 'button' },
            onClick: () => {
              playSfx('click', opts.muted);
              opts.onBack();
            },
          }),
          el('h1', { text: `📊 ${t('weeklyTitle')}` }),
          el('p', { text: t('weeklyRange', { from: date(r.from), to: date(r.to) }) }),
          el('button', {
            className: 'btn btn-accent',
            text: `🖨️ ${t('sheetOpen')}`,
            attrs: { type: 'button' },
            onClick: () => {
              playSfx('click', opts.muted);
              opts.onOpenSheet(heroId);
            },
          }),
        ],
      }),
      el('div', {
        className: 'weekly-kids',
        children: kids.map((id) =>
          el('button', {
            className: `btn ${id === heroId ? 'btn-accent' : 'btn-secondary'}`,
            text: kidName(id),
            attrs: { type: 'button', 'aria-pressed': String(id === heroId) },
            onClick: () => {
              playSfx('click', opts.muted);
              show(id);
            },
          })
        ),
      }),
      el('section', {
        className: 'weekly-card weekly-first',
        children: [
          el('div', {
            children: [
              el('h2', { text: weak.length ? `🎯 ${t('weeklyFirst')}` : `🌟 ${t('weeklyFirstNone')}` }),
              weak.length ? el('ol', { children: weak.map((q) => el('li', { text: topicLabel(q) })) }) : null,
              next.length ? el('p', { text: t('weeklyFirstNext', { topics: next.map(topicLabel).join(' · ') }) }) : null,
              el('p', { text: t('weeklyFirstHint') }),
            ],
          }),
          el('button', {
            className: 'btn btn-primary',
            text: `▶ ${t('weeklyFirstGo', { name: kidName(heroId) })}`,
            attrs: { type: 'button' },
            onClick: () => opts.onPractise(heroId),
          }),
        ],
      }),
      el('section', {
        className: 'weekly-card',
        attrs: { 'aria-label': kidName(heroId) },
        children: [
          el('dl', {
            children: [
              topicRow('🌟', t('weeklyMastered'), t('weeklyMasteredHint'), r.mastered),
              topicRow('✅', t('weeklyTwoDays'), t('weeklyTwoDaysHint'), r.twoDays),
              topicRow('🌱', t('weeklyPractising'), t('weeklyPractisingHint'), r.practising),
              topicRow('🧗', t('weeklyStuck'), t('weeklyStuckHint'), r.stuck),
              el('div', {
                className: 'weekly-row',
                children: [
                  el('dt', {
                    children: [
                      el('strong', { text: `📚 ${t('weeklyReading')}` }),
                      el('span', { text: t('weeklyReadingTotal', { count: r.totalReadDays }) }),
                    ],
                  }),
                  el('dd', {
                    text: r.readDays.length
                      ? t('weeklyReadingLine', {
                          count: r.readDays.length,
                          days: r.readDays.map((d) => showDay(d, { weekday: 'short' })).join(', '),
                        })
                      : t('weeklyReadingNone'),
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
      el('section', {
        className: 'weekly-card',
        children: [
          el('h2', { text: t('weeklySubjects') }),
          el('p', { text: t('weeklySubjectsHint') }),
          subjectTable(r.subjects),
        ],
      }),
      el('p', {
        className: 'weekly-merge-note',
        text: opts.lastMergedOn
          ? `🔄 ${t('weeklyMerged', { date: date(opts.lastMergedOn) })}`
          : `🔄 ${t('weeklyNotMerged')}`,
      })
    );
  }

  show(kids.find((id) => id === opts.initialHero) ?? kids[0]);
  return root;
}
