#!/usr/bin/env node
/**
 * Builds per-island mixed-subject adventure stages (topologically sorted by
 * dependencies while interleaving subjects across every stage) into
 * src/data/islands/<age>.json for every island with a questions/<age>.json file.
 * Also interleaves optional bonus packs (questions/bonus-*.json) into matching
 * islands without modifying questions/<age>.json.
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const TOPICS_PATH = path.join(ROOT, 'os-taxonomy/data/topics.json');
const DEPS_PATH = path.join(ROOT, 'os-taxonomy/data/dependencies.json');
const QUESTIONS_DIR = path.join(ROOT, 'questions');
const OUT_DIR = path.join(ROOT, 'src/data/islands');

const BONUS_FILES = [
  'bonus-au-nature.json',
  'bonus-physics.json',
  'bonus-abacus-mental.json',
];

const STAGE1_FEATURED_SUBJECTS = [
  'Abacus & Mental Math',
  'Aussie Nature',
  'Physics & Science',
];

const ADVENTURE_BIOMES = [
  { biome: 'reef', zone: 'Coral Reef' },
  { biome: 'volcano', zone: 'Volcano Valley' },
  { biome: 'crystal', zone: 'Crystal Peaks' },
  { biome: 'meadow', zone: 'Sunny Meadow' },
  { biome: 'ruins', zone: 'Sun Ruins' },
  { biome: 'market', zone: 'Harbor Market' },
  { biome: 'grove', zone: 'Kindness Grove' },
  { biome: 'circuit', zone: 'Spark Lab' },
  { biome: 'lighthouse', zone: 'Lighthouse Cove' },
];

const TITLE_SUFFIXES = ['Adventure', 'Trail', 'Quest', 'Voyage'];

function cleanEmoji(raw) {
  const cleaned = String(raw || '').trim().replace(/[✅❌✨]/g, '').trim();
  return cleaned || '🧮';
}

function loadBonusByAge() {
  const byAge = new Map();
  for (const fname of BONUS_FILES) {
    const full = path.join(QUESTIONS_DIR, fname);
    if (!fs.existsSync(full)) continue;
    const list = JSON.parse(fs.readFileSync(full, 'utf8'));
    for (const item of list) {
      const age = Number(item.age);
      if (!byAge.has(age)) byAge.set(age, []);
      byAge.get(age).push({
        ...item,
        emojiLeft: cleanEmoji(item.emojiLeft),
        emojiRight: cleanEmoji(item.emojiRight),
      });
    }
  }
  return byAge;
}

function topoSortInterleaved(islandTopics, deps) {
  const byId = new Map(islandTopics.map((t) => [t.id, t]));
  const inDegree = new Map(islandTopics.map((t) => [t.id, 0]));
  const dependents = new Map(islandTopics.map((t) => [t.id, []]));

  for (const d of deps) {
    if (byId.has(d.topicId) && byId.has(d.prerequisiteId) && d.topicId !== d.prerequisiteId) {
      inDegree.set(d.topicId, inDegree.get(d.topicId) + 1);
      dependents.get(d.prerequisiteId).push(d.topicId);
    }
  }

  const totalBySubject = new Map();
  const placedBySubject = new Map();
  for (const t of islandTopics) {
    totalBySubject.set(t.subject, (totalBySubject.get(t.subject) || 0) + 1);
    placedBySubject.set(t.subject, 0);
  }

  const ready = [];
  for (const [id, deg] of inDegree.entries()) {
    if (deg === 0) ready.push(id);
  }

  const ordered = [];
  const placed = new Set();
  let lastSubject = null;

  const popNext = () => {
    // Spotlight 1 Abacus & Mental Math, 1 Aussie Nature, and 1 Physics & Science right at the start of Stage 1
    if (ordered.length < STAGE1_FEATURED_SUBJECTS.length) {
      const wantSubj = STAGE1_FEATURED_SUBJECTS[ordered.length];
      const featuredIdx = ready.findIndex((id) => byId.get(id).subject === wantSubj);
      if (featuredIdx !== -1) {
        return ready.splice(featuredIdx, 1)[0];
      }
    }

    // Proportional-progress interleaving spreads every subject evenly across stages
    // while avoiding back-to-back repeats of the same subject whenever possible.
    ready.sort((a, b) => {
      const ta = byId.get(a);
      const tb = byId.get(b);
      const aRepeat = ta.subject === lastSubject ? 1 : 0;
      const bRepeat = tb.subject === lastSubject ? 1 : 0;
      if (aRepeat !== bRepeat) return aRepeat - bRepeat;

      const pa = (placedBySubject.get(ta.subject) + 0.5) / totalBySubject.get(ta.subject);
      const pb = (placedBySubject.get(tb.subject) + 0.5) / totalBySubject.get(tb.subject);
      if (Math.abs(pa - pb) > 1e-9) return pa - pb;

      if (ta.subject !== tb.subject) return ta.subject.localeCompare(tb.subject);
      if ((ta.domain || '') !== (tb.domain || '')) return (ta.domain || '').localeCompare(tb.domain || '');
      return ta.id.localeCompare(tb.id);
    });
    return ready.shift();
  };

  while (ordered.length < islandTopics.length) {
    let nextId;
    if (ready.length > 0) {
      nextId = popNext();
    } else {
      const remaining = islandTopics.filter((t) => !placed.has(t.id));
      remaining.sort((a, b) => inDegree.get(a.id) - inDegree.get(b.id) || a.id.localeCompare(b.id));
      nextId = remaining[0].id;
    }
    if (placed.has(nextId)) continue;
    placed.add(nextId);
    const topic = byId.get(nextId);
    lastSubject = topic.subject;
    placedBySubject.set(topic.subject, placedBySubject.get(topic.subject) + 1);
    ordered.push(topic);

    for (const depId of dependents.get(nextId) || []) {
      const nextDeg = inDegree.get(depId) - 1;
      inDegree.set(depId, nextDeg);
      if (nextDeg === 0 && !placed.has(depId)) {
        ready.push(depId);
      }
    }
  }
  return ordered;
}

const { topics } = JSON.parse(fs.readFileSync(TOPICS_PATH, 'utf8'));
const { dependencies } = JSON.parse(fs.readFileSync(DEPS_PATH, 'utf8'));
const bonusByAge = loadBonusByAge();

fs.mkdirSync(OUT_DIR, { recursive: true });

const builtAges = [];
for (let age = 4; age <= 12; age++) {
  const qPath = path.join(QUESTIONS_DIR, `${age}.json`);
  if (!fs.existsSync(qPath)) continue;

  const qList = JSON.parse(fs.readFileSync(qPath, 'utf8'));
  const qById = new Map(qList.map((q) => [q.topicId, q]));

  const islandTopics = topics.filter(
    (t) => Math.max(4, Math.min(12, Math.round(t.ageRangeStart ?? 4))) === age
  );

  // Merge optional bonus pack items for this island (no taxonomy dependencies)
  const bonusItems = bonusByAge.get(age) || [];
  for (const b of bonusItems) {
    qById.set(b.topicId, b);
    islandTopics.push({
      id: b.topicId,
      name: b.topicName,
      subject: b.subject,
      domain: b.subject,
    });
  }

  const ordered = topoSortInterleaved(islandTopics, dependencies);

  // Verify every intra-island prerequisite edge is respected
  const pos = new Map(ordered.map((t, idx) => [t.id, idx]));
  let depViolations = 0;
  for (const d of dependencies) {
    if (pos.has(d.topicId) && pos.has(d.prerequisiteId) && d.topicId !== d.prerequisiteId) {
      if (pos.get(d.prerequisiteId) >= pos.get(d.topicId)) depViolations++;
    }
  }
  if (depViolations > 0) {
    throw new Error(`Island ${age} has ${depViolations} prerequisite ordering violation(s)!`);
  }

  const stageSize = age === 4 ? 5 : 10;
  const biomeOffset = (age - 4) * 3;

  const stages = [];
  for (let i = 0; i < ordered.length; i += stageSize) {
    const chunk = ordered.slice(i, i + stageSize);
    const subjCounts = new Map();
    for (const t of chunk) subjCounts.set(t.subject, (subjCounts.get(t.subject) || 0) + 1);
    const subjects = [...subjCounts.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([s]) => s);

    const stageIdx = stages.length;
    const { biome, zone } = ADVENTURE_BIOMES[(biomeOffset + stageIdx) % ADVENTURE_BIOMES.length];
    const lap = Math.floor(stageIdx / ADVENTURE_BIOMES.length);
    const suffix = TITLE_SUFFIXES[lap % TITLE_SUFFIXES.length];

    stages.push({
      index: stageIdx,
      title: `${zone} ${suffix}`,
      subject: 'Mixed',
      subjects,
      biome,
      questions: chunk.map((t) => {
        const q = qById.get(t.id);
        if (!q) throw new Error(`Missing question for ${t.id} on island ${age}`);
        const item = {
          topicId: q.topicId,
          topicName: t.name,
          subject: t.subject,
          prompt: q.prompt,
          left: q.left,
          right: q.right,
          correct: q.correct,
          why: q.why,
          emojiLeft: q.emojiLeft,
          emojiRight: q.emojiRight,
        };
        if (typeof q.fact === 'string' && q.fact.trim()) item.fact = q.fact.trim();
        if (typeof q.explain === 'string' && q.explain.trim()) item.explain = q.explain.trim();
        if (Array.isArray(q.abacus) && q.abacus.length > 0) item.abacus = q.abacus;
        return item;
      }),
    });
  }

  const outData = {
    age,
    topicCount: ordered.length,
    stageCount: stages.length,
    stages,
  };
  fs.writeFileSync(path.join(OUT_DIR, `${age}.json`), JSON.stringify(outData));
  builtAges.push(age);
  console.log(
    `Built src/data/islands/${age}.json (${ordered.length} topics [+${bonusItems.length} bonus], ${stages.length} mixed stages, 0 dep violations)`
  );
}

console.log(`Done. Built islands: ${builtAges.join(', ')}`);
