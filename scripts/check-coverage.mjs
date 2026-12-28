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
  if (age <= 6) return { promptMax: 12, optionMax: 3, whyMax: 12 };
  if (age <= 9) return { promptMax: 14, optionMax: 5, whyMax: 12 };
  return { promptMax: 15, optionMax: 8, whyMax: 12 };
}

/** Maths needs room for a first and a second step */
const WHY_STEPS = 20;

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

/* The Year 5 island (10) is picked by Australian Curriculum codes, not by the ages in the taxonomy */

const YEAR5 = 10;
const YEAR5_SUBJECTS = { M: 80, E: 60, S: 22, HS: 18 };
/** Every maths and English code of Year 5 has a question; a code that two doors cannot test would be listed here with the reason */
const YEAR5_NOT_TESTABLE = {};
/** The years a stage may use, by its number from 1 */
const year5Years = (stage) => (stage <= 3 ? ['4'] : stage <= 15 ? ['5'] : ['5', '6']);

function year5Errors(questions) {
  const errors = [];
  const curriculum = JSON.parse(fs.readFileSync(path.join(ROOT, 'os-taxonomy/data/curriculum-standards.json'), 'utf8'));
  const codes = new Set(curriculum.curricula.find((c) => c.slug === 'acara-v9').topics.map((t) => t.code));
  const topicById = new Map(topics.map((t) => [t.id, t]));
  const otherIds = new Set(
    fs.readdirSync(QUESTIONS_DIR).filter((f) => f.endsWith('.json') && f !== `${YEAR5}.json`)
      .flatMap((f) => JSON.parse(fs.readFileSync(path.join(QUESTIONS_DIR, f), 'utf8')).map((q) => q.topicId))
  );
  const bySubject = { M: 0, E: 0, S: 0, HS: 0 };
  const covered = new Set();
  let year6 = 0;
  if (questions.length !== 180) errors.push(`${questions.length} questions (expected 18 stages of 10)`);
  questions.forEach((q, i) => {
    const stage = Math.floor(i / 10) + 1;
    const code = String(q.standard).match(/^AC9(M|E|S|HS)(\d)/);
    if (!code || !codes.has(q.standard)) return errors.push(`${q.topicId}: unknown curriculum code ${q.standard}`);
    if (!year5Years(stage).includes(code[2])) errors.push(`${q.topicId}: ${q.standard} does not belong in stage ${stage}`);
    if (!topicById.get(q.topic)?.standards?.some((s) => s.endsWith(`:${q.standard}`))) {
      errors.push(`${q.topicId}: taxonomy topic ${q.topic} does not list ${q.standard}`);
    }
    if (!q.topicId.startsWith('y5_') || otherIds.has(q.topicId)) errors.push(`${q.topicId}: needs an id of its own starting with y5_`);
    for (const field of ['topicName', 'subject', 'fact']) if (!q[field]?.trim()) errors.push(`${q.topicId}: missing "${field}"`);
    if (/\b(Mia|Zoe)\b/.test(JSON.stringify(q))) errors.push(`${q.topicId}: uses the name of a real child`);
    bySubject[code[1]]++;
    if (code[2] === '6') year6++;
    covered.add(q.standard);
  });
  for (const [k, n] of Object.entries(YEAR5_SUBJECTS)) if (bySubject[k] !== n) errors.push(`AC9${k}: ${bySubject[k]} questions (expected ${n})`);
  if (year6 > 6) errors.push(`${year6} Year 6 questions (only a small preview)`);
  for (const code of codes) {
    if (/^AC9(M|E)5/.test(code) && !covered.has(code) && !YEAR5_NOT_TESTABLE[code]) errors.push(`No question for ${code}`);
  }
  // Picking the longer door every time must not work
  const words = questions.filter((q) => q.subject !== 'Mathematics');
  const longer = words.filter((q) => q[q.correct]?.length > q[q.correct === 'left' ? 'right' : 'left']?.length).length;
  if (longer > words.length * 0.55) errors.push(`The right door is the longer one in ${longer} of ${words.length} questions`);
  return errors;
}

const islands = parseIslandsArg();
const { topics } = JSON.parse(fs.readFileSync(TOPICS_PATH, 'utf8'));

const subjectOf = new Map(topics.map((t) => [t.id, t.subject]));

let totalErrors = 0;
let totalChecked = 0;

for (const age of islands) {
  const expected = topics.filter(
    (t) => Math.max(4, Math.min(12, Math.round(t.ageRangeStart ?? 4))) === age
  );
  let expectedIds = new Set(expected.map((t) => t.id));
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
  if (age === YEAR5) expectedIds = new Set(questions.map((q) => q.topicId));
  const seen = new Set();
  let leftCount = 0;
  let rightCount = 0;
  const errors = age === YEAR5 ? year5Errors(questions) : [];
  // A question written for this game stands in for the topic it replaces
  for (const q of questions.filter((x) => x.replaces)) {
    if (!expectedIds.delete(q.replaces)) errors.push(`${q.topicId}: replaces unknown topic ${q.replaces}`);
    if (!q.topicName?.trim() || !q.subject?.trim()) errors.push(`${q.topicId}: needs a name and a subject of its own`);
    expectedIds.add(q.topicId);
  }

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
    const whyMax = q.replaces || (q.subject ?? subjectOf.get(id)) === 'Mathematics' ? WHY_STEPS : limits.whyMax;
    if (wWords > whyMax) {
      errors.push(`${id}: why has ${wWords} words (max ${whyMax}): "${q.why}"`);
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
      `[Island ${age}] PASS: ${seen.size}/${expectedIds.size} topics | balance ${leftCount}L/${rightCount}R (${Math.round(ratio * 100)}%L)`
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

/* The length of a door must not give the answer away (Islands 6 to 9; Year 5 has its own rule above) */

/** Names and terms that cannot be made as long as the other one */
const LENGTH_OK = new Set(['mt_PJZf6WGfzl', 'mt_DbI1kNg_0R']);
const isNumber = (s) => /^[−$]?\d/.test(s);
function lengthErrors(island) {
  const errors = [];
  const bySubject = Map.groupBy(island.stages.flatMap((s) => s.questions), (q) => q.subject);
  for (const [subject, questions] of bySubject) {
    let [longer, shorter] = [0, 0];
    for (const q of questions) {
      const [right, wrong] = q.correct === 'left' ? [q.left, q.right] : [q.right, q.left];
      if (right.length > wrong.length) longer++;
      if (right.length < wrong.length) shorter++;
      // Two single words or two numbers are as long as they are
      if ((!/\s/.test(right) && !/\s/.test(wrong)) || (isNumber(right) && isNumber(wrong)) || LENGTH_OK.has(q.topicId)) continue;
      const [short, long] = [right.length, wrong.length].sort((a, b) => a - b);
      if (long >= short * 1.5 && long - short >= 4) errors.push(`${q.topicId}: one door is much longer: "${right}" or "${wrong}"`);
    }
    if (Math.abs(longer - shorter) > Math.max(2, 0.3 * Math.max(longer, shorter))) {
      errors.push(`${subject}: the right door is longer in ${longer} questions and shorter in ${shorter}`);
    }
  }
  return errors;
}

let doorsWith = 0;
let doorsWithout = 0;
for (const file of fs.readdirSync(path.join(ROOT, 'src/data/islands')).sort()) {
  const island = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/islands', file), 'utf8'));
  for (const e of island.age >= 6 && island.age <= 9 ? lengthErrors(island) : []) {
    console.error(`[Door lengths] ${island.age}/${e}`);
    totalErrors++;
  }
  for (const base of island.stages.flatMap((s) => s.questions)) {
    for (const q of [base, ...(base.variants ?? []).map((v) => ({ ...base, ...v }))]) {
      if (q.emojiLeft) doorsWith++;
      else doorsWithout++;
      if (island.age === YEAR5) {
        const max = getLimits(YEAR5);
        for (const [field, limit] of [['prompt', max.promptMax], ['left', max.optionMax], ['right', max.optionMax], ['why', base.subject === 'Mathematics' ? WHY_STEPS : max.whyMax]]) {
          if (wordCount(q[field]) <= limit) continue;
          console.error(`[Versions] 10/${q.topicId}: ${field} is too long (max ${limit}): "${q[field]}"`);
          totalErrors++;
        }
      }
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
