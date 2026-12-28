// Adaptive gate check: 2 open misses, in a row or not, give a Helper, 3 right in a row a Challenge, on every real stage.
// Run: npm run check:adaptive
import assert from 'node:assert/strict';
import fs from 'node:fs';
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
for (const badge of ["'⚡ Super Boost!'", "'⚡ Boost!'", "'Math Gate'"]) {
  for (const file of ['RunnerScene', 'GameController']) assert.ok(read(file).includes(badge), `${file}: ${badge}`);
}
console.log('adaptive check passed', count);
