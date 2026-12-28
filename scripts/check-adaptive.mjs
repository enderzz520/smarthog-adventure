// Adaptive gate check: 2 open misses, in a row or not, give a Helper, 3 right in a row a Challenge, on every real stage.
// Run: npm run check:adaptive
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { registerHooks } from 'node:module';
import { AdaptiveTracker, buildAdaptivePool, swapSides } from '../src/game/adaptive.ts';
import { createMathBoostGate, recordMathBoostAnswer } from '../src/game/mathBoost.ts';

const load = async (age) => JSON.parse(fs.readFileSync(new URL(`../src/data/islands/${age}.json`, import.meta.url)));
const count = { helper: 0, reasked: 0, challenge: 0, noChallenge: 0 };

for (const age of [6, 7, 8, 9, 10]) {
  for (const stage of (await load(age)).stages) {
    const pool = await buildAdaptivePool(stage, load, (q) => !q.teach);
    const own = new Set(stage.questions.map((q) => q.topicId));
    for (let i = 1; i < stage.questions.length; i++) {
      const tr = new AdaptiveTracker(pool);
      tr.answer(stage.questions[i - 1], false);
      assert.equal(tr.helperDue, false);
      tr.answer(stage.questions[i], false);
      const { kind, question: q } = tr.take();
      assert.equal(kind, 'easier');
      if (own.has(q.topicId)) {
        assert.equal(q.swapped, true);
        // Just explained, so it comes back with other numbers; topics without variants keep their answer
        const asked = stage.questions[i];
        if (asked.variants) assert.notEqual([q.prompt, q.right, q.left].join(), [asked.prompt, asked.left, asked.right].join());
        else assert.equal(q[q.correct], asked[asked.correct]);
        count.reasked++;
      } else {
        assert.ok(q.age <= age);
        assert.ok(fs.existsSync(new URL(`../public/audio/tts/${q.age}/${q.topicId}.mp3`, import.meta.url)), q.topicId);
        count.helper++;
      }
      tr.forgive();
      assert.equal(tr.take(), null);
    }
    for (let i = 2; i < stage.questions.length; i++) {
      const tr = new AdaptiveTracker(pool);
      for (const q of stage.questions.slice(i - 2, i + 1)) tr.answer(q, true);
      const got = tr.take();
      if (!got) { count.noChallenge++; continue; }
      assert.equal(got.kind, 'harder');
      assert.ok(got.question.age >= age && !got.question.teach && !own.has(got.question.topicId));
      count.challenge++;
    }
  }
}

const q = (topicId) => ({ topicId, left: 'a', right: 'b', emojiLeft: '1', emojiRight: '2', correct: 'left' });
const pool = { easier: new Map(), harder: new Map([['c', [q('x')]]]) };
let tr = new AdaptiveTracker(pool);
for (const id of ['a', 'b', 'c']) tr.answer(q(id), true);
tr.answer(q('d'), false);
assert.equal(tr.take(), null, 'a miss cancels a waiting Challenge, and one miss needs no Helper');
for (const id of ['a', 'b', 'c']) tr.answer(q(id), true);
tr.answer(q('e'), false);
assert.equal(tr.take().question.topicId, 'e', 'misses far apart still give a Helper');
assert.equal(tr.take().question.topicId, 'd', 'a wrong Helper is followed by a different one');
tr.forgive();
assert.equal(tr.helperDue, false);
tr = new AdaptiveTracker(null);
for (const id of ['a', 'b']) tr.answer(q(id), false);
assert.equal(tr.take(), null, 'Review Cove has no Helpers');
assert.deepEqual({ ...swapSides(swapSides(q('a'))), swapped: undefined }, { ...q('a'), swapped: undefined });

// Math gates: each age only meets times tables it has learned, and the better side is always worth more.
const TABLES = { 4: [], 6: [2, 5], 7: [2, 5, 10], 8: [2, 3, 4, 5, 10] };
const worth = (label) => {
  const [first, ...rest] = label.split(' ');
  let v = Number(first);
  for (let i = 0; i < rest.length; i += 2) {
    const n = Number(rest[i + 1]);
    v = { '+': v + n, '−': v - n, '×': v * n, '÷': v / n }[rest[i]];
  }
  return v;
};
const checkGates = (age, level) => {
  for (let i = 0; i < 4000; i++) {
    const gate = createMathBoostGate(age, i);
    const other = gate.betterSide === 'left' ? 'right' : 'left';
    for (const { label } of [gate.left, gate.right]) {
      const [, a, op, b] = label.match(/^(\d+) ([×÷]) (\d+)$/) ?? [];
      if (!op || !TABLES[level]) continue;
      assert.ok(op === '×' || level >= 8, `level ${level} should not divide: ${label}`);
      const known = op === '×' ? [Number(a), Number(b)] : [Number(b)];
      assert.ok(known.some((n) => TABLES[level].includes(n)), `level ${level}: ${label}`);
    }
    if (/^\d+ [+−×÷]/.test(gate.left.label) && /^\d+ [+−×÷]/.test(gate.right.label)) {
      const [good, less] = [worth(gate[gate.betterSide].label), worth(gate[other].label)];
      assert.ok(Number.isInteger(good) && Number.isInteger(less) && good > less, `${gate.left.label} | ${gate.right.label}`);
    }
  }
};
for (const age of [4, 6, 7, 8, 9, 10]) checkGates(age, age);
recordMathBoostAnswer(false);
recordMathBoostAnswer(true);
recordMathBoostAnswer(false);
checkGates(9, 9); // misses apart change nothing
recordMathBoostAnswer(false);
checkGates(9, 8);
for (let i = 0; i < 2; i++) recordMathBoostAnswer(false);
checkGates(9, 7);
for (let i = 0; i < 3; i++) recordMathBoostAnswer(true);
checkGates(9, 8);
// GameController counts math answers by these badges.
const read = (file) => fs.readFileSync(new URL(`../src/game/${file}.ts`, import.meta.url), 'utf8');
for (const badge of ["'⚡ Super Boost!'", "'⚡ Boost!'", "'Maths Gate'"]) {
  for (const file of ['RunnerScene', 'GameController']) assert.ok(read(file).includes(badge), `${file}: ${badge}`);
}

// Monsters while a question is on the screen: they bounce off and cost no HP. Elsewhere, and in every Boss fight, all as before.
// The real scene runs here, without a screen.
registerHooks({
  resolve: (spec, ctx, next) =>
    spec === 'phaser'
      ? { url: 'data:text/javascript,export default { Scene: class {}, Math: { Clamp: (v, a, b) => Math.min(b, Math.max(a, v)) } }', shortCircuit: true }
      : next(/^\.\.?\/[\w/]+$/.test(spec) && ctx.parentURL?.endsWith('.ts') ? `${spec}.ts` : spec, ctx),
  load: (url, ctx, next) =>
    url.endsWith('.json') ? { format: 'module', source: `export default ${fs.readFileSync(new URL(url), 'utf8')}`, shortCircuit: true } : next(url, ctx),
});
globalThis.window ??= { localStorage: { getItem: () => null, setItem: () => {} } };
const { RunnerScene } = await import('../src/game/RunnerScene.ts');
const DAMAGE = { 1: 12, 2: 15, 3: 18 };
/** One monster walks into the hero; what is left of her and of the counts that pay XP and coins */
const bump = ({ age = 8, tier = 1, gate = null, boss = false, hp = 100, petSkill }) => {
  const s = new RunnerScene();
  Object.assign(s, { age, hp, maxHp: 100, muted: true, viewW: 1024, viewH: 690, activeGate: gate, phase: boss ? 'boss' : 'running', combo: 4, marbleX: 0, loadout: { petSkill } });
  Object.assign(s, { showCallout() {}, emitHud() {} });
  s.monsters = [{ lane: 0, z: 0.82, tier, hp: 20, maxHp: 20, hitFlash: 0, alive: true, look: 0 }];
  for (let i = 0; i < 60; i++) s.advanceRoadMonsters(1 / 30, boss);
  return { lost: hp - s.hp, left: s.monsters.length, popped: s.monstersCleared, combo: s.combo, shield: s.sparkShieldUsed, bounced: s.bouncing?.length ?? 0 };
};
const open = { isMathBonus: false, resolved: false, z: 0.5 };
for (const age of [6, 7, 8, 9, 10]) {
  for (const tier of [1, 2, 3]) {
    for (const [name, gate] of Object.entries({ question: open, helper: { ...open, bonus: 'easier' }, sum: { ...open, isMathBonus: true } })) {
      assert.deepEqual(bump({ age, tier, gate }), { lost: 0, left: 0, popped: 0, combo: 0, shield: false, bounced: 1 }, `island ${age}, ${name}: bounces once, costs nothing, is not popped`);
    }
    const hurt = { lost: DAMAGE[tier], left: 0, popped: 0, combo: 0, shield: false, bounced: 0 };
    assert.deepEqual(bump({ age, tier }), hurt, `island ${age}: no question, as before`);
    assert.deepEqual(bump({ age, tier, gate: { ...open, resolved: true } }), hurt, `island ${age}: answered, as before`);
    assert.deepEqual(bump({ age, tier, boss: true }), hurt, `island ${age}: Boss fight, as before`);
    assert.deepEqual(bump({ age, tier, boss: true, gate: { ...open, bossDoor: { swapAt: null } } }), hurt, `island ${age}: Boss doors, as before`);
  }
}
assert.equal(bump({ gate: open, hp: 10 }).shield, false, 'nothing lost, so no rescue is used up');
assert.deepEqual(bump({ gate: open, petSkill: { id: 'guard', amount: 1 } }), { lost: 0, left: 0, popped: 0, combo: 4, shield: false, bounced: 0 }, 'the guard pet blocks as before');
assert.deepEqual([bump({ age: 4 }).lost, bump({ age: 4, gate: open }).lost], [0, 0]);
// Boss orbs: same numbers, also with the doors of a question open
for (const [bossLevel, dmg] of [[1, 24], [4, 30], [7, 36], [18, 36]]) {
  const s = new RunnerScene();
  Object.assign(s, { age: 8, hp: 100, maxHp: 100, muted: true, viewW: 1024, viewH: 690, phase: 'boss', bossLevel, bossHp: 1e6, bossMaxHp: 1e6, bossZ: 0.2, bossAttackTimer: 99, marbleX: 0 });
  Object.assign(s, { showCallout() {}, emitHud() {}, fireAtBoss() {}, bossOrbs: [{ lane: 0, z: 0.82, dodged: false }] });
  s.updateBoss(1 / 30);
  assert.equal(100 - s.hp, dmg, `Boss orb at level ${bossLevel}`);
}

// Wordy questions glide a little longer at 1.5x, 2x and 3x; 1x, short questions and Boss doors stay as they were
const { readingSec, wordCount } = await import('../src/game/readingTime.ts');
/** Seconds from the question coming up to the door, with the sound off */
const gateTime = (speedMultiplier, readingSec) => {
  const s = Object.assign(new RunnerScene(), { speedMultiplier, waveSpawnTimer: 0 });
  const sp = s.getSpeedProfile();
  const gate = { z: 0.04, cruiseElapsed: 0, postVoiceRemaining: sp.postVoice, readingSec };
  let sec = 0;
  for (; gate.z < 0.96; sec += 1 / 240) s.advanceKnowledgeGate(gate, 1 / 240, sp);
  return { sec, held: s.waveSpawnTimer / sp.worldSpeed };
};
const asked = (words) => ({ prompt: Array(words - 2).fill('word').join(' '), left: 'yes', right: 'no' });
assert.equal(wordCount(asked(9)), 9);
assert.deepEqual([9, 10, 12, 16, 30].map((n) => +readingSec(asked(n), [asked(n)]).toFixed(2)), [0, 0.3, 0.9, 2, 2]);
for (const [speed, usual] of [[1, 12.81], [1.5, 8.48], [2, 5.99], [3, 4.04]]) {
  assert.ok(Math.abs(gateTime(speed).sec - usual) < 0.02, `${speed}x: ${gateTime(speed).sec}`);
  const long = gateTime(speed, 2);
  assert.ok(Math.abs(long.sec - usual - (speed === 1 ? 0 : 2)) < 0.03, `${speed}x, long question: ${long.sec}`);
  assert.ok(Math.abs(long.sec - gateTime(speed).sec - long.held) < 0.05, 'the next monsters wait just as long');
}
let mostExtra = 0;
for (const age of [4, 6, 7, 8, 9, 10]) {
  const island = JSON.parse(fs.readFileSync(new URL(`../src/data/islands/${age}.json`, import.meta.url), 'utf8'));
  for (const { index, questions } of island.stages) {
    const extra = questions.reduce((sum, q) => sum + readingSec(q, questions), 0);
    assert.ok(extra <= 10.001, `island ${age}, stage ${index}: ${extra} s longer`);
    mostExtra = Math.max(mostExtra, extra);
  }
}
assert.ok(mostExtra > 9);

console.log('adaptive check passed', count);
