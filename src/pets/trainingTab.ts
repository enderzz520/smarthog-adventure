import { primeSpeech, speakQuestion } from '../audio';
import { voiceClip } from '../game/adaptive';
import { localDateKey } from '../rewards';
import type { PetSkillId, QuestionItem } from '../types';
import { createSorobanSvg, el } from '../ui/dom';
import { petFigure } from './art.ts';
import { activeSkill, careOf, chooseSkill, HAPPY, lessonBlock, LESSONS_A_DAY, maxSkillLevel, moodOf, SKILL_POINTS, skillLevel, speciesOf, trainPet } from './care.ts';
import type { PetCtx } from './context.ts';
import { SKILLS } from './data.ts';
import { describeEvent } from './diary.ts';

interface Lesson {
  skill: PetSkillId;
  questions: QuestionItem[];
  right: boolean[];
  /** Picked side of the current question; null while she thinks */
  picked: 'left' | 'right' | null;
}

export function createTrainingTab(ctx: PetCtx) {
  let lesson: Lesson | null = null;
  let loading = false;
  let line = '';
  let run = 0;

  const say = (text: string) => {
    line = text;
    ctx.render();
  };

  const start = async (skill: PetSkillId) => {
    ctx.sfx('click');
    const no = lessonBlock(ctx.getSave(), ctx.petId(), localDateKey(), Date.now());
    if (no === 'lessons') return say(`${ctx.petName()} has learned enough for today. More tomorrow!`);
    if (no) return say(`${ctx.petName()} is too sleepy to learn. A nap would help.`);
    primeSpeech(ctx.getSave().muted); // still inside the tap; iPad blocks speech that starts later
    const mine = ++run;
    loading = true;
    say('Getting the lesson ready…');
    try {
      const questions = await ctx.pickQuestions();
      if (mine !== run) return;
      loading = false;
      lesson = { skill, questions, right: [], picked: null };
      ctx.render();
    } catch (err) {
      console.error(err);
      if (mine !== run) return;
      loading = false;
      say('The lesson could not be loaded. Please try again.');
    }
  };

  const finish = (done: Lesson) => {
    lesson = null;
    const correct = done.right.filter(Boolean).length;
    ctx.recordLesson(done.questions, done.right);
    const out = trainPet(ctx.getSave(), ctx.petId(), done.skill, correct, localDateKey(), Date.now());
    if ('refused' in out) return say('');
    ctx.commit(out.save);
    const news = out.happened.map((what) => describeEvent(what, ctx.petName())).filter(Boolean);
    ctx.sfx(out.happened.some((w) => w.startsWith('skill')) ? 'victory' : 'correct');
    say([`Good lesson! ${correct} of ${done.questions.length} right.`, ...news].join(' '));
  };

  const lessonView = (l: Lesson): HTMLElement => {
    const q = l.questions[l.right.length - (l.picked ? 1 : 0)];
    const step = l.right.length + (l.picked ? 0 : 1);
    const age = q.age ?? 7;
    const read = () => speakQuestion({ age, topicId: voiceClip(q), prompt: q.prompt, left: q.left, right: q.right, muted: ctx.getSave().muted });
    if (!l.picked) ctx.later(150, read);
    const option = (side: 'left' | 'right') => {
      const state = !l.picked ? '' : side === q.correct ? ' is-right' : side === l.picked ? ' is-picked' : ' is-dim';
      const btn = el('button', {
        className: `pet-answer${state}`,
        attrs: { type: 'button' },
        children: [
          q.emojiLeft ? el('span', { className: 'pet-answer-mark', text: side === 'left' ? q.emojiLeft : q.emojiRight, attrs: { 'aria-hidden': 'true' } }) : null,
          el('strong', { text: q[side] }),
        ],
        onClick: () => {
          if (l.picked) return;
          l.picked = side;
          l.right.push(side === q.correct);
          ctx.sfx(side === q.correct ? 'correct' : 'gentle');
          ctx.render();
        },
      });
      if (l.picked) btn.setAttribute('disabled', '');
      return btn;
    };
    const good = l.right.at(-1);
    const last = l.right.length === l.questions.length;
    const name = SKILLS.find((s) => s.id === l.skill)!.name;
    return el('section', {
      className: 'pets-card crayon-frame pet-lesson',
      children: [
        el('div', {
          className: 'pet-lesson-top',
          children: [
            petFigure(ctx.getSave(), ctx.petId(), { action: l.picked && good ? 'happy' : 'idle' }),
            el('div', {
              children: [
                el('p', { className: 'pets-small pets-muted', text: `${name} · question ${step} of ${l.questions.length}` }),
                el('h2', { text: q.prompt }),
              ],
            }),
            ctx.getSave().muted ? null : el('button', { className: 'pet-link', text: 'Read it', attrs: { type: 'button' }, onClick: read }),
          ],
        }),
        q.abacus ? createSorobanSvg(q.abacus) : null,
        el('div', { className: 'pet-answers', children: [option('left'), option('right')] }),
        l.picked
          ? el('div', {
              className: 'pet-why',
              attrs: { role: 'status' },
              children: [
                el('p', { text: good ? `Yes! ${q.fact ?? q.why}` : `Not this time. ${q.why}` }),
                el('button', {
                  className: 'pets-btn pets-btn-primary',
                  text: last ? 'Finish the lesson' : 'Next question',
                  attrs: { type: 'button' },
                  onClick: () => {
                    if (last) return finish(l);
                    l.picked = null;
                    ctx.render();
                  },
                }),
              ],
            })
          : null,
      ],
    });
  };

  return {
    busy: () => lesson !== null,
    reset: () => {
      run += 1;
      lesson = null;
      loading = false;
      line = '';
    },
    view: (): HTMLElement => {
      if (lesson) return lessonView(lesson);
      const save = ctx.getSave();
      const care = careOf(save, ctx.petId());
      const own = speciesOf(ctx.petId(), save.pets).skills;
      const active = activeSkill(care, own);
      const used = care.today.date === localDateKey() ? care.today.counts.train : 0;
      return el('section', {
        className: 'pet-training',
        children: [
          el('div', {
            className: 'pets-card crayon-frame pet-coach',
            children: [
              petFigure(save, ctx.petId()),
              el('div', {
                children: [
                  el('h2', { text: `Teach ${ctx.petName()} a skill` }),
                  el('p', { className: 'pets-small', text: `A lesson is three questions. Lessons left today: ${Math.max(0, LESSONS_A_DAY - used)}.` }),
                  el('p', {
                    className: 'pets-small pets-muted',
                    text: moodOf(care) >= HAPPY ? 'In a great mood: it learns a little faster.' : 'A happy pet learns a little faster.',
                  }),
                  el('p', { className: 'pet-line', text: line, attrs: { role: 'status', 'aria-live': 'polite' } }),
                ],
              }),
            ],
          }),
          el('div', {
            className: 'pet-skills',
            children: [...SKILLS].sort((a, b) => Number(own.includes(b.id)) - Number(own.includes(a.id))).map((def) => {
              const mine = own.includes(def.id);
              const top = mine ? 3 : 2;
              const level = skillLevel(care, own, def.id);
              const points = care.skills[def.id] ?? 0;
              const max = maxSkillLevel(care, own, def.id);
              const target = SKILL_POINTS[Math.min(level, 2)];
              const waits = level === max && level < top;
              const fill = el('span', { className: 'pet-need-fill is-energy' });
              fill.style.width = `${level === top ? 100 : Math.min(100, (points / target) * 100)}%`;
              const amount = def.amounts[Math.max(0, level - 1)];
              const train = el('button', {
                className: 'pets-btn pets-btn-primary',
                text: level === top ? 'Learned' : 'Start lesson',
                attrs: { type: 'button', 'aria-label': `${def.name}: ${level === top ? 'learned' : 'start lesson'}` },
                onClick: () => void start(def.id),
              });
              if (level === top || loading) train.setAttribute('disabled', '');
              const using = active === def.id;
              return el('article', {
                className: `pets-card crayon-frame pet-skill${using ? ' is-used' : ''}`,
                children: [
                  el('h3', { text: level ? `${def.name} · Lv.${level}` : def.name }),
                  mine ? el('span', { className: 'pet-own', text: `${ctx.petName()} was born with this` }) : null,
                  el('p', { className: 'pets-small', text: def.effect.replace('{n}', String(amount)) }),
                  el('span', { className: 'pet-need-bar', attrs: { 'aria-hidden': 'true' }, children: [fill] }),
                  el('p', {
                    className: 'pets-small pets-muted',
                    text: level === top ? (mine ? 'All three levels learned' : 'Both levels learned') : waits ? `Practice ${points}/${target}. Lv.${level + 1} opens when it is ${max === 1 ? 'older' : 'grown up'}.` : `Practice ${points}/${target}`,
                  }),
                  train,
                  level
                    ? el('button', {
                        className: `pets-btn${using ? ' pets-btn-accent' : ''}`,
                        text: using ? 'Used in runs' : 'Use in runs',
                        attrs: { type: 'button', 'aria-pressed': String(using) },
                        onClick: () => {
                          ctx.sfx('click');
                          ctx.commit(chooseSkill(ctx.getSave(), ctx.petId(), def.id));
                          ctx.render();
                        },
                      })
                    : null,
                ],
              });
            }),
          }),
          save.equipped.pet === ctx.petId()
            ? null
            : el('p', { className: 'pets-small pets-muted', text: `Skills work when ${ctx.petName()} comes along on runs. You can choose that under Care.` }),
        ],
      });
    },
  };
}
