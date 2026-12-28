#!/usr/bin/env node
/**
 * Builds per-island mixed-subject adventure stages (topologically sorted by
 * dependencies while interleaving subjects across every stage) into
 * src/data/islands/<age>.json for every island with a questions/<age>.json file.
 * Also interleaves optional bonus packs (questions/bonus-*.json) into matching
 * islands without modifying questions/<age>.json.
 * Adds same-subject prerequisite links (easier / harder) for adaptive gates, and
 * the 10-second teach cards from questions/teach-cards.json, and the versions with other numbers
 * from questions/variants.mjs.
 *
 * Island 10 is the Year 5 island. Its questions follow the Australian Curriculum codes, not the ages in the taxonomy, so
 * questions/10.json already lists them in playing order (18 stages of 10) with a name and subject of their own.
 */
import fs from 'node:fs';
import path from 'node:path';
import { variantsOf } from '../questions/variants.mjs';

const ROOT = process.cwd();
const TOPICS_PATH = path.join(ROOT, 'os-taxonomy/data/topics.json');
const DEPS_PATH = path.join(ROOT, 'os-taxonomy/data/dependencies.json');
const QUESTIONS_DIR = path.join(ROOT, 'questions');
const TEACH_PATH = path.join(QUESTIONS_DIR, 'teach-cards.json');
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

/**
 * Pairs that trade places after sorting. Everything else keeps its stage, so earned stars still match.
 * Island 7: hard history moves later, where there is room for a teach card; two teach cards per stage is the limit.
 */
const SWAPS = {
  7: [
    ['mt_B1ATUEVNPz', 'mt_MVlTa0XKgo'],
    ['mt_yNGrY9xJ8Y', 'bonus_au_23'], // builds on the Egyptian god above, so it moves too
    ['mt_e1Yr6rhRNW', 'bonus_au_26'],
    ['mt_cJ8CeyRKKs', 'bonus_au_25'],
    ['mt_f4O__f3OU4', 'bonus_au_30'],
    ['bonus_phy_01', 'bonus_phy_09'],
    ['mt_8bIXVKTdtK', 'mt_dSeFrAWE4v'], // abstract nouns are too hard for the very first stage
  ],
  9: [['mt_Yw1_4Nfsql', 'mt_dlm3NspUyy']],
};

/** Each island opens with two easy questions; the first Soroban question comes after them, with its teach card. */
const STAGE1_FIRST = {
  6: ['mt_ezc2m_0dzN', 'mt_RioBUxHz1X'],
  7: ['bonus_au_01', 'mt_MOY_2Cqalz', 'bonus_ab_01'],
  8: ['mt_EedcpioR0v', 'mt_nIl1kKZHsk', 'bonus_ab_09'],
  9: ['mt_dlm3NspUyy', 'mt_JBWMqZVO7S'],
};

const MAX_TEACH_PER_STAGE = 2;

/** The Year 5 island, and the youngest island its Helper questions may come from */
const YEAR5 = 10;
const YEAR5_HELPER_MIN_AGE = 8;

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
  return String(raw || '').trim().replace(/[✅❌✨]/g, '').trim();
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

/** Every question on the playable islands, with its own island and subject. */
function loadPlayableQuestions(bonus) {
  const subjectById = new Map(topics.map((t) => [t.id, t.subject]));
  const byId = new Map();
  for (const age of [6, 7, 8, 9]) {
    const list = JSON.parse(fs.readFileSync(path.join(QUESTIONS_DIR, `${age}.json`), 'utf8'));
    for (const q of [...list, ...(bonus.get(age) || [])]) {
      byId.set(q.topicId, { ...q, age, subject: q.subject ?? subjectById.get(q.topicId) });
    }
  }
  return byId;
}

/** topicId -> [age, topicId][] of direct same-subject prerequisites / follow-ups, nearest age first */
function buildLinks(playable, deps) {
  const easier = new Map();
  const harder = new Map();
  const add = (map, from, to) => map.set(from, [...(map.get(from) || []), [to.age, to.topicId]]);
  for (const d of deps) {
    const low = playable.get(d.prerequisiteId);
    const high = playable.get(d.topicId);
    if (!low || !high || low === high || low.subject !== high.subject || low.age > high.age) continue;
    add(easier, high.topicId, low);
    add(harder, low.topicId, high);
  }
  for (const map of [easier, harder]) for (const list of map.values()) list.sort((a, b) => a[0] - b[0]);
  return { easier, harder };
}

/** Teach cards must take about 10 seconds to read aloud and must not say the answer. */
function loadTeachCards(playable) {
  const cards = new Map();
  for (const { topicId, emoji, title, text } of JSON.parse(fs.readFileSync(TEACH_PATH, 'utf8'))) {
    const q = playable.get(topicId);
    if (!q) throw new Error(`Teach card for unknown topic ${topicId}`);
    if (cards.has(topicId)) throw new Error(`Duplicate teach card for ${topicId}`);
    const words = text.split(/\s+/).length;
    if (words > 28) throw new Error(`Teach card ${topicId} is too long (${words} words)`);
    const answer = q[q.correct].toLowerCase();
    if (` ${text.toLowerCase().replace(/[.,?!:]/g, ' ')} `.includes(` ${answer} `)) {
      throw new Error(`Teach card ${topicId} gives away the answer "${answer}"`);
    }
    cards.set(topicId, { emoji, title, text });
  }
  return cards;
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

/** Taken-out questions whose stand-in still practises the same skill, so Year 5 keeps its Helper questions */
const STAND_INS = {
  'mt_WfrE_4r-kY': 'y3_minutes_to',
  mt_AQo4u7O4sM: 'y3_split_times',
  mt_vXRzMbiPff: 'y3_warmer',
  mt_kdWoAel3Zl: 'y4_hundredths',
  mt_TgHxujL81r: 'y4_add_same',
  mt_ZLqYE7la4Z: 'y4_metres_cm',
  mt_FHIAv6dfhU: 'y4_both_tables',
  mt_q9EaJc2FP8: 'y4_three_digits',
  'mt_-c4Ca_nBzX': 'y4_impossible',
};

/** Helper questions for the Year 5 island: the island 8 or 9 question on the same topic, or on what that topic builds on. */
function year5Easier(q, playable, deps) {
  const ids = [q.topic, ...deps.filter((d) => d.topicId === q.topic).map((d) => d.prerequisiteId)];
  const found = [...new Set(ids)].map((id) => playable.get(STAND_INS[id] ?? id));
  return found.filter((p) => p && p.age >= YEAR5_HELPER_MIN_AGE && p.subject === q.subject).map((p) => [p.age, p.topicId]);
}

function arrange(ordered, age) {
  const at = (id) => {
    const i = ordered.findIndex((t) => t.id === id);
    if (i === -1) throw new Error(`Island ${age}: cannot arrange unknown topic ${id}`);
    return i;
  };
  for (const [a, b] of SWAPS[age] ?? []) {
    const [i, j] = [at(a), at(b)];
    [ordered[i], ordered[j]] = [ordered[j], ordered[i]];
  }
  (STAGE1_FIRST[age] ?? []).forEach((id, to) => {
    if (at(id) >= 10) throw new Error(`Island ${age}: ${id} is not in stage 1`);
    ordered.splice(to, 0, ...ordered.splice(at(id), 1));
  });
  return ordered;
}

const { topics } = JSON.parse(fs.readFileSync(TOPICS_PATH, 'utf8'));
const { dependencies } = JSON.parse(fs.readFileSync(DEPS_PATH, 'utf8'));
const bonusByAge = loadBonusByAge();
const playable = loadPlayableQuestions(bonusByAge);
const links = buildLinks(playable, dependencies);
const teachCards = loadTeachCards(playable);

fs.mkdirSync(OUT_DIR, { recursive: true });

const builtAges = [];
for (let age = 4; age <= 12; age++) {
  const qPath = path.join(QUESTIONS_DIR, `${age}.json`);
  if (!fs.existsSync(qPath)) continue;

  const qList = JSON.parse(fs.readFileSync(qPath, 'utf8'));
  const qById = new Map(qList.map((q) => [q.topicId, q]));

  const islandTopics =
    age === YEAR5
      ? qList.map((q) => ({ id: q.topicId, name: q.topicName, subject: q.subject }))
      : topics.filter((t) => Math.max(4, Math.min(12, Math.round(t.ageRangeStart ?? 4))) === age);

  // Merge optional bonus pack items for this island (no taxonomy dependencies)
  const bonusItems = bonusByAge.get(age) || [];
  for (const b of bonusItems) {
    qById.set(b.topicId, b);
    islandTopics.push({
      id: b.replaces ?? b.topicId,
      name: b.topicName,
      subject: b.subject,
      domain: b.subject,
    });
  }

  const ordered = age === YEAR5 ? islandTopics : arrange(topoSortInterleaved(islandTopics, dependencies), age);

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

  // A question written for this game takes the exact place of the topic it replaces, so stages and stars stay the same
  for (const q of [...qList, ...bonusItems].filter((x) => x.replaces)) {
    ordered[ordered.findIndex((t) => t.id === q.replaces)] = { id: q.topicId, name: q.topicName, subject: q.subject };
  }

  // The bank may name a better subject than the taxonomy
  ordered.forEach((t, i) => {
    const subject = qById.get(t.id)?.subject;
    if (subject) ordered[i] = { ...t, subject };
  });

  const stageSize = age === 4 ? 5 : 10;
  const biomeOffset = (age - 4) * 3;

  const stages = [];
  for (let i = 0; i < ordered.length; i += stageSize) {
    const chunk = ordered.slice(i, i + stageSize);
    if (chunk.filter((t) => teachCards.has(t.id)).length > MAX_TEACH_PER_STAGE) {
      throw new Error(`Island ${age} stage ${stages.length} has more than ${MAX_TEACH_PER_STAGE} teach cards`);
    }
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
        const variants = variantsOf(item);
        if (variants) item.variants = variants;
        if (teachCards.has(t.id)) item.teach = teachCards.get(t.id);
        const easier = age === YEAR5 ? year5Easier(q, playable, dependencies) : links.easier.get(t.id) ?? [];
        if (easier.length > 0) item.easier = easier;
        if (links.harder.has(t.id)) item.harder = links.harder.get(t.id);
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
