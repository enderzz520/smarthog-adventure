// A run left in the middle: same answers, same result, however often it is picked up; every answer is written down once.
// The real scene runs here, without a screen. Test data only. Run: npm run check:halfrun
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';

registerHooks({
  resolve: (spec, ctx, next) =>
    spec === 'phaser'
      ? { url: 'data:text/javascript,export default { Scene: class {}, Math: { Clamp: (v, a, b) => Math.min(b, Math.max(a, v)) } }', shortCircuit: true }
      : next(/^\.\.?\/[\w/]+$/.test(spec) && ctx.parentURL?.endsWith('.ts') ? `${spec}.ts` : spec, ctx),
  load: (url, ctx, next) =>
    url.endsWith('.json') ? { format: 'module', source: `export default ${readFileSync(new URL(url), 'utf8')}`, shortCircuit: true } : next(url, ctx),
});
const store = new Map();
globalThis.window = { localStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) } };
Object.assign(globalThis, { Image: class {}, CanvasRenderingContext2D: class {} });
const { RunnerScene } = await import('../src/game/RunnerScene.ts');
const { buildAdaptivePool, randomSides } = await import('../src/game/adaptive.ts');
const { dropHalfRun, findHalfRun, keepHalfRun } = await import('../src/halfRun.ts');
const { awardStage } = await import('../src/rewards.ts');
const S = await import('../src/storage.ts');
const island = async (age) => JSON.parse(readFileSync(new URL(`../src/data/islands/${age}.json`, import.meta.url)));
const reload = (x) => JSON.parse(JSON.stringify(x));

/** Plays a stage to its Boss. `isRight` decides each answer; the page is refreshed after every answer number in `refreshAt`. */
function play({ stage, pool, age, isRight, refreshAt = [], gentleBoss = false }) {
  const answers = [];
  let result = null;
  let kept = null;
  const start = (goOn, from) => {
    const s = new RunnerScene({
      onHudUpdate() {}, onGateFeedback() {}, onStageReady() {}, onQuestionShown() {},
      onCard: (_card, done) => done(),
      onAnswer: (q, ok, isBonus, state) => {
        answers.push([q, ok, isBonus]);
        kept = reload({ stage: from, state });
      },
      onStageComplete: (res) => (result = res),
    });
    const text = { setText: () => text, setVisible: () => text, setFontSize: () => text, context: { fillText() {} } };
    for (const k of ['leftEmojiTxt', 'rightEmojiTxt', 'leftLabelTxt', 'rightLabelTxt', 'gateRewardTxt']) s[k] = text;
    // Only what draws is left out. A wave pops all its monsters at once, and the pet finds something each time.
    for (const k of ['emitHud', 'showCallout', 'hideGateText', 'renderFrame', 'applyHeroTexture', 'applyPencilWorld', 'syncGear', 'startChapterRun', 'fitGateLabel', 'writeDoorPicture', 'fireHeroVolley', 'fireBuddyVolley', 'fireTurretVolley', 'advanceRoadMonsters']) s[k] = () => {};
    s.getMarbleScreenPos = () => ({ x: 0, y: 0, scale: 1 });
    s.spawnMonsterWave = () => {
      s.monstersCleared += 3;
      s.petHelped += 1;
    };
    // Which boost a sum brings is luck, so here every sum brings the same one
    s.resolveMathBonusGate = (gate) => {
      Object.assign(gate, { resolved: true, fadeTimer: 0.5 });
      s.powerPercent += 3;
    };
    s.beginStage({ age, stage: from, isReview: false, gentleBoss, muted: true, reducedMotion: true, speedMultiplier: 2, heroId: 'smarthog', adaptive: pool, teachTopicIds: [], goOn, loadout: { petSkill: { id: 'nose', amount: 1 } } });
    return s;
  };
  let s = start(undefined, stage);
  const cuts = new Set(refreshAt);
  for (let i = 0; s.phase === 'running'; i++) {
    assert.ok(i < 5000, 'the run comes to an end');
    const gate = s.activeGate;
    if (gate && !gate.resolved) {
      if (!gate.isMathBonus) s.marbleX = (gate.question.correct === 'left') === isRight(gate.question, Boolean(gate.bonus)) ? -0.5 : 0.5;
      gate.z = 0.96;
      gate.speeds = gate.speeds?.map((x) => ({ ...x, sec: 5 }));
    }
    s.feedbackClearTimer = 0;
    s.updateGates(0.1);
    // Refresh right after the answer, with the next gate still to come; an open sum or question is asked again
    if (cuts.delete(answers.length)) s = start(kept.state, kept.stage);
  }
  assert.equal(s.phase, 'boss');
  const power = [s.squadCount, s.wandLevel, s.sizeLevel, s.powerPercent, s.maxHp, s.hp, s.bossMaxHp];
  s.finishStage(true);
  return { answers, result, power };
}

const names = (answers) => answers.map(([q, ok, isBonus]) => `${q.topicId}${q.variant ?? ''} ${q.correct} ${ok} ${isBonus}`);
let runs = 0;
for (const [age, index] of [[6, 2], [7, 3], [8, 0], [8, 9], [9, 5]]) {
  const stage = (await island(age)).stages[index];
  const plain = { ...stage, questions: stage.questions.map(randomSides) };
  const pool = await buildAdaptivePool(plain, island, () => true);
  const ids = plain.questions.map((q) => q.topicId);
  for (const missed of [[], [1, 2], [0, 4, 5, 8], ids.map((_, i) => i)]) {
    const wrong = new Set(missed.map((i) => ids[i]));
    const isRight = (q, isBonus) => (isBonus ? q.topicId.charCodeAt(q.topicId.length - 1) % 3 > 0 : !wrong.has(q.topicId));
    const run = (refreshAt) => {
      return play({ stage: reload(plain), pool, age, isRight, refreshAt });
    };
    const whole = run([]);
    const count = whole.answers.length;
    const all = Array.from({ length: count }, (_, i) => i + 1);
    for (const cuts of [[1], [2], [5], [count], [1, 3, 4, 6, 9], all]) {
      const parts = run(cuts);
      assert.deepEqual(names(parts.answers), names(whole.answers), `island ${age}: the same questions, none twice`);
      assert.deepEqual(reload(parts.result), reload(whole.result), `island ${age}, refresh after ${cuts}: same result`);
      assert.deepEqual(parts.power, whole.power);
      runs++;
    }

    // Written down one by one = written down at the end; the end adds only the stars, and pays the same
    const fresh = (deviceId) => {
      store.clear();
      S.saveState({ ...S.loadSave(), heroId: 'smarthog', deviceId, coins: 50, missedByIsland: { [age]: [ids[3]] } });
      return S.loadSave();
    };
    const untimed = (save) => JSON.parse(JSON.stringify([save.learning, save.missedByIsland, save.stageStars, save.coins, save.xp, save.chests], (k, v) => (k === 'at' ? 0 : v)));
    const { result } = whole;
    fresh('00000001');
    const before = awardStage(S.recordStageResult(result, plain.questions), result, 0).save;
    fresh('00000001');
    for (const [q, ok, isBonus] of whole.answers) S.recordAnswer(age, q, ok, isBonus);
    assert.deepEqual([S.loadSave().coins, S.loadSave().xp, S.loadSave().stageStars, S.loadSave().chests], [50, 0, {}, []], 'half a run pays nothing');
    const after = awardStage(S.recordStageResult({ ...result, clearedTopicIds: [], missedTopicIds: [], bonusAnswers: [] }, plain.questions), result, 0).save;
    assert.deepEqual(untimed(after), untimed(before));
  }
}

// Where the run is kept: found by the same hero on the same day only, and never in the save
{
  store.clear();
  S.saveState(S.loadSave());
  const saved = [...store];
  const stage = (await island(7)).stages[0];
  const run = { heroId: 'marble', day: '2027-01-05', age: 7, stage, isAdventure: false, state: { index: 3, wasExtra: false, run: {}, adaptive: {}, challenges: 0, teachTopicIds: [] } };
  const find = () => findHalfRun('marble', '2027-01-05');
  const KEY = 'smarthog_half_run';
  keepHalfRun(run);
  assert.equal(find().state.index, 3);
  assert.equal(find().state.index, 3, 'looking does not use it up');
  const kept = store.get(KEY);
  for (const [why, hero, day, text] of [
    ['another hero', 'smarthog', '2027-01-05', kept],
    ['the next day', 'marble', '2027-01-06', kept],
    ['another release', 'marble', '2027-01-05', kept.replace('halfRun', 'halfRun-old')],
    ['cut off', 'marble', '2027-01-05', kept.slice(0, 90)],
    ['another shape', 'marble', '2027-01-05', '{"question":4}'],
    ['not a run', 'marble', '2027-01-05', 'null'],
    ['no such question', 'marble', '2027-01-05', kept.replace('"index":3', '"index":99')],
  ]) {
    store.set(KEY, text);
    assert.equal(findHalfRun(hero, day), null, why);
    assert.equal(store.has(KEY), false, `${why}: dropped`);
  }
  keepHalfRun(run);
  const { setItem } = window.localStorage;
  window.localStorage.setItem = () => { throw new Error('full'); };
  keepHalfRun({ ...run, state: { ...run.state, index: 4 } });
  window.localStorage.setItem = setItem;
  assert.equal(find(), null, 'no room: no old place either');
  dropHalfRun();
  assert.deepEqual([...store], saved, 'the save is not touched');
}
console.log(`Half run check PASSED (${runs} interrupted runs end like the whole one).`);
