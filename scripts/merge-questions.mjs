#!/usr/bin/env node
/**
 * Merges per-island question batch files into questions/<age>.json,
 * removes answer-spoiler emojis, deterministically enforces ~50/50 left/right
 * balance, and validates all fields and age word limits.
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const TOPICS_PATH = path.join(ROOT, 'os-taxonomy/data/topics.json');
const QUESTIONS_DIR = path.join(ROOT, 'questions');
const DEFAULT_BATCH_DIR =
  '/Users/zhengzeng/Library/Application Support/orca/agy-sessions/c09b93142ae317cfe00e02b22503f84d/brain/022e9dec-b4df-4be4-bf39-afdafb474e14/scratch/question-batches';

function fnv1a(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function wordCount(str) {
  return String(str || '').trim().split(/\s+/).filter(Boolean).length;
}

function getLimits(age) {
  if (age === 4) return { promptMax: 8, optionMax: 2, whyMax: 12 };
  if (age <= 6) return { promptMax: 10, optionMax: 3, whyMax: 12 };
  if (age <= 9) return { promptMax: 10, optionMax: 5, whyMax: 12 };
  return { promptMax: 15, optionMax: 8, whyMax: 12 };
}

function cleanEmoji(raw) {
  // Strip giveaway emojis that spoil which gate is correct
  return String(raw || '').trim().replace(/[✅❌✨]/g, '').trim();
}

function swapSides(q) {
  return {
    ...q,
    left: q.right,
    right: q.left,
    emojiLeft: q.emojiRight,
    emojiRight: q.emojiLeft,
    correct: q.correct === 'left' ? 'right' : 'left',
  };
}

function balanceSides(questions) {
  const result = questions.map((q) => ({ ...q }));
  let leftCount = result.filter((q) => q.correct === 'left').length;
  const target = Math.floor(result.length / 2);

  // Only rebalance if outside 45%–55%; swap deterministically by topicId hash
  const ratio = result.length ? leftCount / result.length : 0.5;
  if (ratio >= 0.45 && ratio <= 0.55) return result;

  const overSide = leftCount > target ? 'left' : 'right';
  const needFlips = Math.abs(leftCount - target);
  const candidates = result
    .map((q, idx) => ({ idx, hash: fnv1a(q.topicId) }))
    .filter(({ idx }) => result[idx].correct === overSide)
    .sort((a, b) => a.hash - b.hash);

  for (let i = 0; i < Math.min(needFlips, candidates.length); i++) {
    const idx = candidates[i].idx;
    result[idx] = swapSides(result[idx]);
  }
  return result;
}

function parseArgs() {
  const args = process.argv.slice(2);
  let batchDir = DEFAULT_BATCH_DIR;
  let onlyIslands = null;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--islands' && args[i + 1]) {
      onlyIslands = new Set(args[++i].split(',').map((s) => Number(s.trim())).filter(Number.isInteger));
    } else if (!args[i].startsWith('--')) {
      batchDir = args[i];
    }
  }
  return { batchDir, onlyIslands };
}

const { batchDir, onlyIslands } = parseArgs();
const { topics } = JSON.parse(fs.readFileSync(TOPICS_PATH, 'utf8'));

if (!fs.existsSync(batchDir)) {
  console.error(`Batch directory not found: ${batchDir}`);
  process.exit(1);
}

const batchFiles = fs.readdirSync(batchDir).filter((f) => /^island-\d+-batch-\d+\.json$/.test(f));
const byIsland = new Map();
for (const f of batchFiles) {
  const [, ageStr, batchStr] = f.match(/^island-(\d+)-batch-(\d+)\.json$/);
  const age = Number(ageStr);
  if (!byIsland.has(age)) byIsland.set(age, []);
  byIsland.get(age).push({ file: f, batch: Number(batchStr) });
}

fs.mkdirSync(QUESTIONS_DIR, { recursive: true });
let hasErrors = false;

for (const age of [...byIsland.keys()].sort((a, b) => a - b)) {
  if (onlyIslands && !onlyIslands.has(age)) continue;
  const files = byIsland.get(age).sort((a, b) => a.batch - b.batch);
  const expectedIds = new Set(
    topics
      .filter((t) => Math.max(4, Math.min(12, Math.round(t.ageRangeStart ?? 4))) === age)
      .map((t) => t.id)
  );
  const limits = getLimits(age);

  const merged = [];
  const seen = new Set();
  const errors = [];

  for (const { file } of files) {
    const raw = JSON.parse(fs.readFileSync(path.join(batchDir, file), 'utf8'));
    const list = Array.isArray(raw) ? raw : raw.questions;
    for (const item of list) {
      const q = {
        topicId: String(item.topicId || '').trim(),
        prompt: String(item.prompt || '').trim(),
        left: String(item.left || '').trim(),
        right: String(item.right || '').trim(),
        correct: item.correct,
        why: String(item.why || '').trim(),
        emojiLeft: cleanEmoji(item.emojiLeft),
        emojiRight: cleanEmoji(item.emojiRight),
      };
      if (typeof item.explain === 'string' && item.explain.trim()) {
        q.explain = item.explain.trim();
      }

      if (!expectedIds.has(q.topicId)) errors.push(`Unknown topicId: ${q.topicId}`);
      if (seen.has(q.topicId)) errors.push(`Duplicate topicId: ${q.topicId}`);
      seen.add(q.topicId);

      if (q.correct !== 'left' && q.correct !== 'right') errors.push(`${q.topicId}: bad correct`);
      for (const k of ['prompt', 'left', 'right', 'why']) {
        if (!q[k]) errors.push(`${q.topicId}: empty ${k}`);
      }
      if (!q.emojiLeft !== !q.emojiRight) errors.push(`${q.topicId}: a picture on one door only`);
      if (q.left.toLowerCase() === q.right.toLowerCase()) {
        errors.push(`${q.topicId}: duplicate left/right "${q.left}"`);
      }
      if (wordCount(q.prompt) > limits.promptMax) errors.push(`${q.topicId}: prompt > ${limits.promptMax}w`);
      if (wordCount(q.left) > limits.optionMax) errors.push(`${q.topicId}: left > ${limits.optionMax}w`);
      if (wordCount(q.right) > limits.optionMax) errors.push(`${q.topicId}: right > ${limits.optionMax}w`);
      if (wordCount(q.why) > limits.whyMax) errors.push(`${q.topicId}: why > ${limits.whyMax}w`);

      merged.push(q);
    }
  }

  for (const id of expectedIds) {
    if (!seen.has(id)) errors.push(`Missing topicId: ${id}`);
  }

  if (errors.length > 0) {
    hasErrors = true;
    console.error(`[Island ${age}] Merge validation FAILED (${errors.length} errors):`);
    for (const e of errors.slice(0, 20)) console.error(`  - ${e}`);
    continue;
  }

  const balanced = balanceSides(merged);
  const leftCount = balanced.filter((q) => q.correct === 'left').length;
  const rightCount = balanced.length - leftCount;
  const outPath = path.join(QUESTIONS_DIR, `${age}.json`);
  fs.writeFileSync(outPath, JSON.stringify(balanced, null, 2) + '\n');
  console.log(
    `[Island ${age}] Wrote ${path.relative(ROOT, outPath)} (${balanced.length}/${expectedIds.size} topics, ${leftCount}L/${rightCount}R, ${Math.round((leftCount / balanced.length) * 100)}%L)`
  );
}

if (hasErrors) process.exit(1);
