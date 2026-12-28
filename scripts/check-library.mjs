// "Check what you read": every question has its answer in the chapter, word for word, and no option gives itself away.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { registerHooks } from 'node:module';

// The game's own files import each other without an extension
registerHooks({
  resolve: (name, context, next) => next(/^\.{1,2}\//.test(name) && !/\.\w+$/.test(name) ? `${name}.ts` : name, context),
});
const { splitSentences } = await import('../src/library/sentences.ts');
const { BOOKS } = await import('../src/library/books.ts');

const read = (file) => JSON.parse(fs.readFileSync(new URL(`../src/library/${file}`, import.meta.url)));
const questions = read('questions.json');
const FILES = { 'wizard-of-oz': 'oz' };
const LONGEST_GAP = 8;

const inGame = BOOKS.filter((b) => b.load);
assert.deepEqual(Object.keys(questions).sort(), inGame.map((b) => b.id).sort());

const all = [];
for (const book of inGame) {
  const { chapters } = read(`texts/${FILES[book.id] ?? book.id}.json`);
  assert.equal(book.pages, chapters.reduce((sum, c) => sum + c.pages.length, 0), `${book.id}: pages in books.ts`);
  assert.equal(questions[book.id].length, chapters.length, `${book.id}: a set for every chapter`);
  questions[book.id].forEach((set, c) => {
    const where = `${book.id} ${c + 1}`;
    assert.equal(set.length, chapters.length > 1 ? 2 : 4, `${where}: number of questions`);
    for (const item of set) {
      const { q, options, answer, page, proof } = item;
      const at = `${where}: ${q}`;
      assert.ok(q.length > 0 && q.length <= 70, `${at}: length of the question`);
      assert.equal(options.length, 3, at);
      assert.equal(new Set(options.map((o) => o.toLowerCase())).size, 3, `${at}: options differ`);
      assert.ok([0, 1, 2].includes(answer), at);
      const lengths = options.map((o) => o.length);
      assert.ok(Math.max(...lengths) - Math.min(...lengths) <= LONGEST_GAP, `${at}: options as long as each other`);
      const pars = chapters[c].pages[page - 1] ?? [];
      assert.ok(proof.length >= 10 && pars.some((p) => p.includes(proof)), `${at}: the proof is on page ${page}`);
      // Same rule as reader.ts: what Look back marks
      const marked = pars.flatMap(splitSentences).map((s) => s.text.trim()).filter((s) => proof.includes(s) || s.includes(proof));
      assert.ok(marked.length > 0, `${at}: Look back marks a sentence`);
      all.push(item);
    }
  });
}

const share = (test) => all.filter(test).length / all.length;
const others = ({ options, answer }) => options.filter((_, i) => i !== answer).map((o) => o.length);
for (const place of [0, 1, 2]) assert.ok(Math.abs(share((x) => x.answer === place) - 1 / 3) < 0.05, `answers in place ${place + 1}`);
assert.ok(share((x) => x.options[x.answer].length > Math.max(...others(x))) < 0.4, 'the longest option is not the answer too often');
assert.ok(share((x) => x.options[x.answer].length < Math.min(...others(x))) < 0.4, 'nor the shortest');

console.log(`library check passed (${all.length} questions; answers in place 1/2/3: ${[0, 1, 2].map((p) => all.filter((x) => x.answer === p).length).join('/')})`);
