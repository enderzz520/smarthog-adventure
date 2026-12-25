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

    for (const field of ['prompt', 'left', 'right', 'why']) {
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

/* Pictures on the answer doors: every built island, with the bonus questions and the versions with other numbers */

const NUMBER_WORDS = 'zero one two three four five six seven eight nine ten eleven twelve'.split(' ');
const COUNTS_AS = { '✌️': 2, '👥': 2 };
const MAX_PICTURES = 5; // more would be too small to see on a door
const pictures = (s) => [...new Intl.Segmenter('en', { granularity: 'grapheme' }).segment(s)].map((x) => x.segment).filter((x) => x.trim());
/** The number a row of pictures shows: a keycap or a clock says it, one kind of picture is counted, anything else shows none */
function numberShown(list) {
  if (list.length === 1 && list[0] === '🔟') return 10;
  if (list.every((x) => /^\d\uFE0F?\u20E3$/.test(x))) return list.length === 1 ? Number(list[0][0]) : NaN;
  if (list.length === 1 && /[\u{1F550}-\u{1F55B}]/u.test(list[0])) return list[0].codePointAt(0) - 0x1f54f; // clock face
  if (list.some((x) => x in COUNTS_AS)) return list.reduce((n, x) => n + (COUNTS_AS[x] ?? 1), 0);
  return new Set(list).size === 1 ? list.length : NaN;
}
/** "3 frogs", "Two ideas", "9": the answer is an amount. "18 cm" and "1/2" cannot be counted, so they may have no picture. */
function amount(text) {
  const m = text.match(/^(?:(?:just|only|about) )?(\S+)(?: [a-z][a-z ]*)?$/i);
  if (!m) return null;
  const word = NUMBER_WORDS.indexOf(m[1].toLowerCase());
  return word >= 0 ? word : /^\d+$/.test(m[1]) ? Number(m[1]) : /^\W*\d/.test(m[1]) ? NaN : null;
}
function pictureErrors(q) {
  const errors = [];
  if (!q.emojiLeft !== !q.emojiRight) return ['a picture on one door only'];
  if (!q.emojiLeft) return errors;
  if (q.emojiLeft === q.emojiRight) errors.push('the same picture on both doors');
  for (const [text, emoji] of [[q.left, q.emojiLeft], [q.right, q.emojiRight]]) {
    const list = pictures(emoji);
    if (/[✅❌✨]/u.test(emoji)) errors.push(`${emoji} gives the answer away`);
    if (list.length > MAX_PICTURES) errors.push(`${emoji} is too wide for a door (${list.length} pictures, max ${MAX_PICTURES})`);
    const want = amount(text);
    if (want !== null && numberShown(list) !== want) errors.push(`${emoji} does not show the number in "${text}"`);
  }
  return errors;
}

let doorsWith = 0;
let doorsWithout = 0;
for (const file of fs.readdirSync(path.join(ROOT, 'src/data/islands')).sort()) {
  const island = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/islands', file), 'utf8'));
  for (const base of island.stages.flatMap((s) => s.questions)) {
    for (const q of [base, ...(base.variants ?? []).map((v) => ({ ...base, ...v }))]) {
      if (q.emojiLeft) doorsWith++;
      else doorsWithout++;
      for (const e of pictureErrors(q)) {
        console.error(`[Door pictures] ${island.age}/${q.topicId}: ${e} — ${q.prompt} [${q.left} ${q.emojiLeft} | ${q.right} ${q.emojiRight}]`);
        totalErrors++;
      }
    }
  }
}
console.log(`[Door pictures] ${doorsWith} questions with pictures, ${doorsWithout} without (all islands, all versions)`);

if (totalErrors > 0) {
  console.error(`\nCoverage check FAILED with ${totalErrors} error(s).`);
  process.exit(1);
}

console.log(`\nCoverage check PASSED (${totalChecked} topics across islands ${islands.join(', ')}).`);
