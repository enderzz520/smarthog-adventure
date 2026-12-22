#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const TOPICS_PATH = path.join(ROOT, 'os-taxonomy/data/topics.json');
const QUESTIONS_DIR = path.join(ROOT, 'questions');

function wordCount(str) {
  return String(str || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
}

function getLimits(age) {
  if (age === 4) return { promptMax: 8, optionMax: 2, whyMax: 12 };
  if (age <= 6) return { promptMax: 10, optionMax: 3, whyMax: 12 };
  if (age <= 9) return { promptMax: 10, optionMax: 5, whyMax: 12 };
  return { promptMax: 15, optionMax: 8, whyMax: 12 };
}

function parseIslandsArg() {
  const idx = process.argv.indexOf('--islands');
  if (idx !== -1 && process.argv[idx + 1]) {
    return process.argv[idx + 1]
      .split(',')
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isInteger(n) && n >= 4 && n <= 12);
  }
  return [4, 5, 6, 7, 8, 9, 10, 11, 12];
}

const islands = parseIslandsArg();
const { topics } = JSON.parse(fs.readFileSync(TOPICS_PATH, 'utf8'));

let totalErrors = 0;
let totalChecked = 0;

for (const age of islands) {
  const expected = topics.filter(
    (t) => Math.max(4, Math.min(12, Math.round(t.ageRangeStart ?? 4))) === age
  );
  const expectedIds = new Set(expected.map((t) => t.id));
  const qPath = path.join(QUESTIONS_DIR, `${age}.json`);

  if (!fs.existsSync(qPath)) {
    console.error(`[Island ${age}] FAIL: missing ${path.relative(ROOT, qPath)} (${expected.length} topics needed)`);
    totalErrors++;
    continue;
  }

  let questions;
  try {
    const parsed = JSON.parse(fs.readFileSync(qPath, 'utf8'));
    questions = Array.isArray(parsed) ? parsed : parsed.questions;
  } catch (err) {
    console.error(`[Island ${age}] FAIL: invalid JSON in ${qPath}: ${err.message}`);
    totalErrors++;
    continue;
  }

  if (!Array.isArray(questions)) {
    console.error(`[Island ${age}] FAIL: questions must be an array`);
    totalErrors++;
    continue;
  }

  const limits = getLimits(age);
  const seen = new Set();
  let leftCount = 0;
  let rightCount = 0;
  const errors = [];

  for (const q of questions) {
    if (!q || typeof q !== 'object') {
      errors.push('Invalid question entry (not an object)');
      continue;
    }
    const id = q.topicId;
    if (!id || !expectedIds.has(id)) {
      errors.push(`Unknown or wrong-island topicId: ${id}`);
      continue;
    }
    if (seen.has(id)) {
      errors.push(`Duplicate topicId: ${id}`);
      continue;
    }
    seen.add(id);

    if (q.correct !== 'left' && q.correct !== 'right') {
      errors.push(`${id}: missing or invalid correct="${q.correct}"`);
    } else if (q.correct === 'left') {
      leftCount++;
    } else {
      rightCount++;
    }

    for (const field of ['prompt', 'left', 'right', 'why', 'emojiLeft', 'emojiRight']) {
      if (typeof q[field] !== 'string' || !q[field].trim()) {
        errors.push(`${id}: missing or empty "${field}"`);
      }
    }

    if (q.left && q.right && q.left.trim().toLowerCase() === q.right.trim().toLowerCase()) {
      errors.push(`${id}: left and right options are identical ("${q.left}")`);
    }

    const pWords = wordCount(q.prompt);
    if (pWords > limits.promptMax) {
      errors.push(`${id}: prompt has ${pWords} words (max ${limits.promptMax}): "${q.prompt}"`);
    }

    const lWords = wordCount(q.left);
    if (lWords > limits.optionMax) {
      errors.push(`${id}: left has ${lWords} words (max ${limits.optionMax}): "${q.left}"`);
    }

    const rWords = wordCount(q.right);
    if (rWords > limits.optionMax) {
      errors.push(`${id}: right has ${rWords} words (max ${limits.optionMax}): "${q.right}"`);
    }

    const wWords = wordCount(q.why);
    if (wWords > limits.whyMax) {
      errors.push(`${id}: why has ${wWords} words (max ${limits.whyMax}): "${q.why}"`);
    }
  }

  for (const id of expectedIds) {
    if (!seen.has(id)) {
      errors.push(`Missing question for topicId: ${id}`);
    }
  }

  const ratio = seen.size > 0 ? leftCount / seen.size : 0;
  if (seen.size >= 10 && (ratio < 0.4 || ratio > 0.6)) {
    errors.push(`Left/right balance out of range: left=${leftCount}, right=${rightCount} (${Math.round(ratio * 100)}% left, expected 40-60%)`);
  }

  totalChecked += seen.size;
  if (errors.length > 0) {
    console.error(`[Island ${age}] FAIL (${errors.length} issues):`);
    for (const e of errors.slice(0, 25)) console.error(`  - ${e}`);
    if (errors.length > 25) console.error(`  ... and ${errors.length - 25} more`);
    totalErrors += errors.length;
  } else {
    console.log(
      `[Island ${age}] PASS: ${seen.size}/${expected.length} topics | balance ${leftCount}L/${rightCount}R (${Math.round(ratio * 100)}%L)`
    );
  }
}

if (totalErrors > 0) {
  console.error(`\nCoverage check FAILED with ${totalErrors} error(s).`);
  process.exit(1);
}

console.log(`\nCoverage check PASSED (${totalChecked} topics across islands ${islands.join(', ')}).`);
