// Adaptive gate check: 2 open misses, in a row or not, give a Helper, 3 right in a row a Challenge, on every real stage.
// Run: npm run check:adaptive
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { AdaptiveTracker, buildAdaptivePool, swapSides } from '../src/game/adaptive.ts';

const load = async (age) => JSON.parse(fs.readFileSync(new URL(`../src/data/islands/${age}.json`, import.meta.url)));
const count = { helper: 0, reasked: 0, challenge: 0, noChallenge: 0 };

for (const age of [6, 7, 8, 9]) {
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
        assert.equal(q[q.correct], stage.questions[i][stage.questions[i].correct]);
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
console.log('adaptive check passed', count);
