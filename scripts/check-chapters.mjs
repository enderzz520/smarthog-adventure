// Chapters check: every stage of Islands 6 to 10 has a plan, every twist can be done at every speed, and the numbers on the stones are right.
// Run: npm run check:phase1
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { registerHooks } from 'node:module';

registerHooks({ resolve: (spec, ctx, next) => next(/^\.\.?\/[\w/]+$/.test(spec) ? `${spec}.ts` : spec, ctx) });
const { chaptersOf, stagePlan } = await import('../src/game/chapters.ts');
const { BOSSES, BOSS_MOVES } = await import('../src/game/bosses.ts');
const { Section, sumRows, TIMES_TARGETS } = await import('../src/game/sections.ts');
const read = (p) => JSON.parse(fs.readFileSync(new URL(p, import.meta.url)));
const words = read('../src/i18n/en.json');

const seeded = (seed) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let x = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
  return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
};
/** Square roots of the world speeds in RunnerScene, 1x to 3x */
const PACES = [1, 1.3, 1.65, 2.1].map(Math.sqrt);
const STEER = 14; // RunnerScene: how fast the hero follows the finger
const HERO_Z = 0.8;

// 1. The chapters fill each island exactly and end with a big Boss; everything new across Islands 6, 8 and 9 comes once
const met = new Set();
for (const age of [6, 7, 8, 9, 10]) {
  const chapters = chaptersOf(age);
  const count = read(`../src/data/islands/${age}.json`).stages.length;
  assert.equal(chapters.reduce((n, c) => n + (c.stages ?? 6), 0), count, `Island ${age}: chapters cover ${count} stages`);
  const plans = Array.from({ length: count }, (_, i) => stagePlan(age, i));
  assert.equal(plans.filter((p) => p.ending === 'boss').length, chapters.length);
  plans.forEach((p, i) => assert.equal(p.ending === 'boss', !plans[i + 1] || plans[i + 1].step === 0, `Island ${age} stage ${i + 1}`));
  for (const c of chapters) {
    assert.ok(words[c.name] && BOSSES[c.boss] && BOSSES[c.boss].moves.every((m) => BOSS_MOVES[m]), `${c.name} has a name and a Boss`);
    if (![6, 8, 9].includes(age)) continue;
    assert.ok(!met.has(c.twist), `${c.twist} is new on Island ${age}`);
    met.add(c.twist);
  }
}
for (const m of Object.values(BOSS_MOVES)) assert.ok(words[m.title] && words[m.hint], m.title);

// 2. The sums: exactly one right stone in a row, and no sum twice
const value = (s) => (s.includes('+') ? s.split(' + ').reduce((a, b) => a + +b, 0) : s.includes('×') ? s.split(' × ').reduce((a, b) => a * b, 1) : s.split('/').reduce((a, b) => a / b));
for (let seed = 0; seed < 400; seed++) {
  for (const [id, target] of [['makeTen', 10], ['halves', 0.5], ...TIMES_TARGETS.map((n) => ['times', n])]) {
    const rows = sumRows(id, target, seeded(seed));
    assert.equal(new Set(rows.flat()).size, rows.flat().length, `${id}: no sum twice in ${rows}`);
    for (const [good, ...bad] of rows) {
      assert.equal(value(good), target, good);
      for (const b of bad) assert.ok(b && value(b) !== target, `${b} is not ${target}`);
    }
  }
}

// 3. Whoever does the right thing never slips, also when it takes her 0.35 s to see it, at every speed and with Calm Motion.
const dt = 1 / 60;
let runs = 0;
for (const [age, from, to] of [[6, 0, 0.4], [8, 0.3, 0.8], [9, 0.45, 1]]) {
  const ids = new Set(chaptersOf(age).flatMap((c) => [c.twist, ...BOSSES[c.boss].moves.flatMap((m) => BOSS_MOVES[m].section?.id ?? [])]));
  for (const id of ids) for (const pace of PACES) for (const calm of [false, true]) for (const level of [from, to]) for (let seed = 0; seed < 40; seed++) {
    const timed = !['rocks', 'raft', 'rope'].includes(id);
    const late = ['raft', 'rope'].includes(id) ? 0 : 0.35;
    const s = new Section(id, { level, age, pace, calm, guide: seed % 2 === 0, big: seed % 3 === 0, target: TIMES_TARGETS[seed % 5], random: seeded(seed) });
    const seen = [];
    let x = 0;
    let t = 0;
    for (; !s.done && t < 60; t += dt) {
      seen.push(s.bestX(x, HERO_Z));
      x += (seen[Math.max(0, seen.length - 1 - Math.round(late / dt))] - x) * (1 - Math.exp(-STEER * dt));
      s.update(dt * (timed ? s.rate(pace ** 2) : 1), x, HERO_Z);
    }
    assert.ok(s.done, `${id} ends`);
    assert.equal(s.slips, 0, `Island ${age} ${id}, pace ${pace.toFixed(2)}, calm ${calm}, level ${level}, seed ${seed}: slipped after ${t.toFixed(1)} s`);
    runs++;
  }
}
// 4. Math gates: a smaller door says what both come to, and the sentence is right on every island and with any number of buddies
const { createMathBoostGate, compareSides } = await import('../src/game/mathBoost.ts');
/** "7 + 7 = 14" → 14, with every step worked out again; a bare "+3" is worth 3 */
const worth = (text) => {
  const [sum, result] = text.split(' = ');
  if (result === undefined) {
    assert.match(sum, /^[+−]?\d+%?$/, text);
    return Number(sum.replace('−', '-').replace('%', ''));
  }
  const [first, ...rest] = sum.split(' ');
  let v = +first;
  for (let i = 0; i < rest.length; i += 2) v = { '+': v + +rest[i + 1], '−': v - rest[i + 1], '×': v * rest[i + 1], '÷': v / rest[i + 1] }[rest[i]];
  assert.ok(Number.isInteger(v) && v === +result, text);
  return v;
};
const signs = new Set();
let ties = 0;
for (const age of [4, 6, 7, 8, 9, 10]) for (let i = 0; i < 6000; i++) {
  const gate = createMathBoostGate(age, i);
  const buddies = 1 + (i % 17);
  const { good, less, same } = compareSides(gate, buddies);
  const [bigger, smaller] = gate.betterSide === 'left' ? [gate.left, gate.right] : [gate.right, gate.left];
  for (const [text, { label }] of [[good, bigger], [less, smaller]]) assert.ok(text.replaceAll(' ', '').includes(label.replaceAll(' ', '')), `${text} is about ${label}`);
  assert.ok(same ? worth(good) === worth(less) : worth(good) > worth(less), `Island ${age}: ${good} | ${less}`);
  if (same) assert.ok(buddies === 1 && bigger.op === 'mul', `only one buddy times something ties: ${good} | ${less}`);
  ties += same;
  for (const c of good + less) if ('+−×÷'.includes(c)) signs.add(c);
}
assert.ok(signs.size === 4 && ties > 0, 'all four signs and ties were met');
for (const [good, less, buddies, want] of [
  ['9 + 13', '7 + 7', 3, ['9 + 13 = 22', '7 + 7 = 14', false]],
  ['20 − 7', '20 − 12', 3, ['20 − 7 = 13', '20 − 12 = 8', false]],
  ['5 × 6', '5 + 6', 3, ['5 × 6 = 30', '5 + 6 = 11', false]],
  ['24 ÷ 3', '7 + 5 − 6', 3, ['24 ÷ 3 = 8', '7 + 5 − 6 = 6', false]],
  ['+3', '−1', 3, ['+3', '−1', false]],
  ['×2', '+1', 3, ['3 × 2 = 6', '3 + 1 = 4', false]],
  ['×2', '+1', 1, ['1 × 2 = 2', '1 + 1 = 2', true]],
]) assert.deepEqual(Object.values(compareSides({ left: { label: good }, right: { label: less }, betterSide: 'left' }, buddies)), want);
assert.ok(words.mathMore.includes('{good}') && words.mathMore.includes('{less}') && words.mathSame.includes('{good}'));

console.log(`Chapters check PASSED (${met.size} new things on Islands 6, 8 and 9; ${runs} stretches walked).`);
