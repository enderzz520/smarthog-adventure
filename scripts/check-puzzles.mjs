// Puzzle gates: 500 of each kind on each island can be solved and have one answer; where they go, how they are recorded and come back.
// Run: npm run check:puzzles   (add a folder to also write blind-questions.json and key.json there)
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { registerHooks } from 'node:module';

registerHooks({ resolve: (spec, ctx, next) => next(/^\.\.?\/[\w/]+$/.test(spec) ? `${spec}.ts` : spec, ctx) });
const store = new Map();
globalThis.window = { localStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) } };
const P = await import('../src/game/puzzleGate.ts');
const B = await import('../src/game/puzzleBank.ts');
const { mulberry32 } = await import('../src/random.ts');
const S = await import('../src/storage.ts');
const { toQuestions } = await import('../src/today.ts');
const { fillShortStage, replayMix } = await import('../src/practice.ts');
const { voiceClip } = await import('../src/game/adaptive.ts');
const island = (age) => JSON.parse(readFileSync(new URL(`../src/data/islands/${age}.json`, import.meta.url), 'utf8'));

const KINDS = ['fill', 'order', 'spell', 'sentence'];
const sorted = (list) => [...list].sort();
const num = (text) => Number(String(text).replaceAll(',', ''));
const kindOf = (id) => id.split('_')[1];

/** Every whole number the card can take that makes the sum true. Worked out here, without the generator's own answer. */
function solve(sum) {
  const plain = sum.replaceAll(',', '');
  if (/, □$/.test(sum)) {
    const row = sum.split(', ').slice(0, -1).map(num);
    const steps = row.slice(1).map((x, i) => x - row[i]);
    assert.ok(steps.every((x) => x === steps[0]), sum);
    return [row.at(-1) + steps[0]];
  }
  const code = plain
    .replace('Half of ', '1/2*').replace('A quarter of ', '1/4*').replace(/(\d+)% of /, '$1/100*')
    .replaceAll('×', '*').replaceAll('÷', '/').replaceAll('−', '-').replaceAll('□', 'x');
  assert.match(code, /^[\dx+\-*/= .]+$/, sum);
  const [a, b] = code.split('=');
  const gap = new Function('x', `return Math.abs((${a}) - (${b}))`);
  return Array.from({ length: 10000 }, (_, x) => x).filter((x) => gap(x) < 1e-9);
}

const minutes = (text) => {
  const [, h, m = '0', half] = /^(\d+)(?::(\d\d))?(?: (am|pm))?$/.exec(text);
  return (half ? (Number(h) % 12) + (half === 'pm' ? 12 : 0) : Number(h)) * 60 + Number(m);
};

const fillDoors = { over: 0, under: 0 };
function look(q) {
  const { puzzle: p, topicId: id } = q;
  const where = `${id}: ${p.sum ?? p.tiles.join(' | ')}`;
  assert.ok(p.ask && p.say && p.hint && q.why && q.prompt, where);
  assert.equal(q.correct, 'left');
  assert.notEqual(q.left, q.right, where);
  assert.ok(q.left.length <= 40 && q.right.length <= 40, `${where}: too long for a door`);
  assert.ok(P.isSolved(p.answers, p.answers[0]));
  if (p.kind === 'fill') {
    const all = solve(p.sum);
    assert.deepEqual(all, [Number(p.answers[0].join(''))], where);
    assert.equal(num(q.left), all[0], where);
    assert.ok(num(q.right) > 0 && !all.includes(num(q.right)), where);
    assert.ok(p.answers[0].length <= 4, where);
    // The other door is a slip of a child, not a number that is wrong at first sight (two may jump further: tens taken for ones, and the number copied from the other side)
    const [good, slip] = [all[0], num(q.right)];
    const far = Math.abs(slip - good);
    assert.ok(/_(place|balance)$/.test(id) || far <= 2 || (slip <= good * 2 && slip * 2 >= good), `${where}: ${slip} is too far from ${good}`);
    fillDoors[slip > good ? 'over' : 'under']++;
    return;
  }
  for (const a of p.answers) assert.deepEqual(sorted(a), sorted(p.tiles), `${where}: the tiles make the answer`);
  assert.ok(!P.isSolved(p.answers, p.tiles), `${where}: not solved from the start`);
  if (p.kind === 'order') {
    assert.ok(p.tiles.length >= 3 && p.tiles.length <= 4, where);
    assert.equal(new Set(p.tiles).size, p.tiles.length, where);
    const value = id.endsWith('_numbers') ? num : id.endsWith('_times') ? minutes : null;
    if (value) p.answers[0].map(value).reduce((a, b) => (assert.ok(a < b, where), b));
  } else if (p.kind === 'spell') {
    assert.match(q.left, /^[a-z]{3,8}$/, where);
    assert.equal(p.answers.length, 1);
    assert.ok(!p.ask.toLowerCase().split(/[^a-z]+/).includes(q.left), `${where}: the clue gives the word away`);
  } else {
    const words = p.tiles.filter((w) => !/^[.,?!]$/.test(w));
    assert.ok(words.length >= 4 && words.length <= 6, where);
    for (const a of p.answers) {
      assert.match(a.at(-1), /^[.?!]$/, where);
      assert.match(a[0], /^[A-Z]/, where);
    }
assert.ok(p.answers.every((a) => a[0] === p.answers[0][0]), `${where}: one word starts the sentence`);
    assert.ok(!p.answers.some((a) => P.joinWords(a) === q.right), where);
  }
}

// ---------- 1. 500 of each kind on each island ----------
const rand = mulberry32(20261229);
for (const age of P.PUZZLE_AGES) {
  const ids = P.puzzleTopicIds(age);
  assert.equal(new Set(ids).size, ids.length);
  for (const kind of KINDS) {
    const own = ids.filter((id) => kindOf(id) === kind);
    const seen = new Set();
    for (let i = 0; i < 500; i++) {
      const q = P.makePuzzle(own[i % own.length], rand);
      look(q);
      seen.add(q.puzzle.sum ?? q.puzzle.tiles.join('|'));
    }
    console.log(`Island ${age} ${kind}: ${own.length} topics, 500 puzzles right (${seen.size} different)`);
  }
}

// Picking the smaller (or the bigger) number must not be a trick that works
assert.ok(Math.min(fillDoors.over, fillDoors.under) > 0.3 * (fillDoors.over + fillDoors.under), JSON.stringify(fillDoors));

// ---------- 2. One per stage, in a good place, and not always the same kind ----------
const blank = () => ({ learning: { daily: {}, topics: {} }, missedByIsland: {}, stageStars: { '7-0': 2 } });
for (const age of P.PUZZLE_AGES) {
  for (const stage of island(age).stages.filter((s) => s.questions.length >= 4)) {
    const out = P.withPuzzle(blank(), age, stage, undefined, rand);
    const at = out.questions.flatMap((q, i) => (q.puzzle ? [i] : []));
    assert.equal(at.length, 1);
    assert.ok(at[0] > 0 && at[0] < stage.questions.length - 1, 'not first, not last before the Boss');
    assert.equal(out.questions.length, stage.questions.length);
    assert.deepEqual(out.questions.filter((_, i) => i !== at[0]), stage.questions.filter((_, i) => i !== at[0]), 'the others stay');
    const again = P.withPuzzle(blank(), age, stage, out.questions[at[0]].puzzle.kind, rand);
    assert.notEqual(again.questions.find((q) => q.puzzle).puzzle.kind, out.questions[at[0]].puzzle.kind, 'restart: another kind');
  }
}
// Playing a stage again, put together as in startRun (src/main.ts): still one puzzle, in a good place, nothing twice
for (const age of P.PUZZLE_AGES) {
  const isle = island(age);
  for (const stage of isle.stages) {
    const topics = Object.fromEntries(stage.questions.map((q, i) => [q.topicId, { age, at: i + 1, ok: true, okDays: ['2026-12-28'], badDays: [] }]));
    const save = { ...blank(), stageStars: { [`${age}-${stage.index}`]: 2 }, learning: { daily: {}, topics } };
    const mix = fillShortStage(save, isle, replayMix(save, isle, stage));
    const { questions } = P.withPuzzle(save, age, mix, undefined, rand);
    const at = questions.flatMap((q, i) => (q.puzzle ? [i] : []));
    assert.ok(at.length === 1 && at[0] > 0 && at[0] < questions.length - 1, `replay ${age}-${stage.index}`);
    assert.equal(new Set(questions.map((q) => q.topicId)).size, mix.questions.length);
  }
}
const first = island(7).stages[0];
assert.equal(P.withPuzzle({ ...blank(), stageStars: {} }, 7, first), first, 'none in the very first stage of a hero');
assert.equal(P.withPuzzle(blank(), 4, island(4).stages[0]).questions.some((q) => q.puzzle), false, 'none on Island 4');
{
  const save = blank();
  const kinds = [];
  for (let i = 0; i < 12; i++) {
    const { questions } = P.withPuzzle(save, 7, first, undefined, rand);
    const { topicId, puzzle } = questions.find((q) => q.puzzle);
    kinds.push(puzzle.kind);
    save.learning.topics[topicId] = { age: 7, at: 1000 + i, ok: true, okDays: ['2026-12-29'], badDays: [] };
  }
  for (let i = 0; i < 12; i += 4) assert.deepEqual(sorted(kinds.slice(i, i + 4)), sorted(KINDS), 'every kind once before one comes back');
  // The one she missed is the next of its kind
  save.learning.topics['pz_spell_7_because'] = { age: 7, at: 5, ok: false, okDays: [], badDays: ['2026-12-28'] };
  for (const id of Object.keys(save.learning.topics)) if (kindOf(id) !== 'spell') save.learning.topics[id].at += 1e6;
  assert.equal(P.withPuzzle(save, 7, first, undefined, rand).questions.find((q) => q.puzzle).topicId, 'pz_spell_7_because');
  // Questions that wait in the Review Cove keep their place while there is another one
  const wait = { ...blank(), missedByIsland: { 7: first.questions.slice(1, 8).map((q) => q.topicId) } };
  assert.ok(P.withPuzzle(wait, 7, first, undefined, rand).questions[8].puzzle);
}

// ---------- 3. Recorded like any question, and a missed one comes back with two doors. The save keeps its shape. ----------
{
  const stage = P.withPuzzle(blank(), 7, first, undefined, rand);
  const puzzle = stage.questions.find((q) => q.puzzle);
  const run = { age: 7, stageIndex: 0, isReview: false, won: true, stars: 2, missedDetails: [] };
  const before = Object.keys(S.loadSave());
  let save = S.recordStageResult({ ...run, clearedTopicIds: [], missedTopicIds: [puzzle.topicId] }, stage.questions);
  assert.deepEqual(save.missedByIsland['7'], [puzzle.topicId]);
  assert.equal(save.learning.topics[puzzle.topicId].ok, false);
  assert.deepEqual(Object.keys(save), before);
  assert.ok(![...store.values()].join('').includes('"tiles"'), 'nothing of the puzzle itself is saved');
  const [back] = await toQuestions([{ id: puzzle.topicId, age: 7 }], async (age) => island(age));
  assert.ok(back.topicId === puzzle.topicId && !back.puzzle && back.left && back.right);
  assert.equal(voiceClip(back), '', 'no recorded clip is asked for');
  save = S.recordStageResult({ ...run, clearedTopicIds: [puzzle.topicId], missedTopicIds: [] }, stage.questions);
  assert.equal(save.learning.topics[puzzle.topicId].ok, true);
  assert.ok(P.puzzleName(puzzle.topicId));
  assert.equal(P.puzzleQuestion('pz_spell_7_gone'), null, 'a topic that left the game is left out');
}

// ---------- 4. All words, stories and sentences for a second reader, without answers, and the key ----------
if (process.argv[2]) {
  const blind = [];
  const key = [];
  const fixed = mulberry32(7);
  for (const id of P.puzzleTopicIds()) {
    const q = P.makePuzzle(id, fixed);
    const [left, right] = fixed() < 0.5 ? [q.left, q.right] : [q.right, q.left];
    const { kind, ask, sum, tiles } = q.puzzle;
    blind.push({ n: blind.length + 1, island: q.age, kind, ask, ...(sum ? { sum } : { tiles }), twoDoors: { prompt: q.prompt, left, right } });
    key.push({ n: key.length + 1, id, answers: q.puzzle.answers.map((a) => (kind === 'fill' || kind === 'spell' ? a.join('') : kind === 'sentence' ? P.joinWords(a) : a)), hint: q.puzzle.hint, why: q.why, say: q.puzzle.say, twoDoors: q.left });
  }
  writeFileSync(`${process.argv[2]}/blind-questions.json`, JSON.stringify(blind, null, 1));
  writeFileSync(`${process.argv[2]}/key.json`, JSON.stringify(key, null, 1));
  console.log(`${blind.length} topics written`);
}
console.log('Puzzle gates OK:', Object.values(B.SPELL_WORDS).flat().length, 'words,', Object.values(B.STORIES).flat().length, 'stories,', Object.values(B.SENTENCES).flat().length, 'sentences');
