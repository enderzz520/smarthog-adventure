// Playing without internet: public/sw.js runs here for real, with a pretend site and store. Test data only.
// Run: npm run check:offline
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, statSync } from 'node:fs';
import { registerHooks } from 'node:module';

const PAGE = 'https://game.test/app/';
const code = readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8');
assert.match(code, /^const OFF = false;$/m, 'the offline copy is on');

const stores = new Map([['someone-else', new Map()]]);
const text = (r) => (typeof r === 'string' ? r : r.url);
const caches = {
  keys: async () => [...stores.keys()],
  delete: async (name) => stores.delete(name),
  open: async (name) => {
    if (!stores.has(name)) stores.set(name, new Map());
    const m = stores.get(name);
    return {
      keys: async () => [...m.keys()].map((url) => ({ url })),
      match: async (r) => m.get(text(r))?.clone(),
      put: async (r, res) => {
        const body = await res.arrayBuffer();
        m.delete(text(r));
        m.set(text(r), new Response(body, { headers: res.headers }));
      },
      delete: async (r) => m.delete(text(r)),
    };
  },
};

let site = {}; // path -> text
let net = 'ok'; // ok | cut | deaf
const fetch = (r) => {
  if (net === 'cut') return Promise.reject(new TypeError('Failed to fetch'));
  if (net === 'deaf') return new Promise(() => {});
  const body = site[text(r).slice(PAGE.length)];
  return Promise.resolve(body === undefined ? new Response('', { status: 404 }) : new Response(body, { headers: { etag: body } }));
};
/** A release: its page starts `index` with one style sheet; `extra` are the other files */
const release = (v, extra) => {
  const files = { [`assets/index-${v}${v}${v}${v}.js`]: `code ${v}`, [`assets/index-${v}${v}${v}${v}.css`]: `css ${v}`, ...extra };
  const list = Object.fromEntries(Object.entries(files).map(([p, b]) => [p, createHash('sha1').update(b).digest('hex').slice(0, 10)]));
  site = { ...files, '': `<script src="./assets/index-${v}${v}${v}${v}.js"></script><link href="./assets/index-${v}${v}${v}${v}.css">`, 'offline.json': JSON.stringify(list) };
};

function worker(source = code) {
  const on = {};
  const self = {
    registration: { scope: PAGE, unregister: async () => (self.gone = true) },
    clients: { claim: async () => {} },
    skipWaiting: () => {},
    addEventListener: (name, fn) => (on[name] = fn),
  };
  // The 4 seconds a slow connection gets are 40 ms here
  new Function('self', 'caches', 'fetch', 'setTimeout', source)(self, caches, fetch, (fn, ms, ...args) => setTimeout(fn, ms / 100, ...args));
  const send = async (name, data) => {
    const waits = [];
    on[name]?.({ ...data, waitUntil: (p) => waits.push(p) });
    await Promise.all(waits);
  };
  const get = async (path, { mode = 'cors', range, cache = 'default' } = {}) => {
    let answer;
    const waits = [];
    const request = { url: PAGE + path, method: 'GET', mode, cache, headers: new Headers(range ? { range } : {}) };
    on.fetch?.({ request, respondWith: (p) => (answer = p), waitUntil: (p) => waits.push(p) });
    if (!answer) return null;
    const res = await answer;
    if (net === 'ok') await Promise.all(waits);
    return res;
  };
  const open = async () => (await (await get('', { mode: 'navigate' })).text()).match(/index-(\w+)\.js/)[1];
  const keep = (script, urls = []) => send('message', { data: { script: PAGE + script, urls: urls.map((u) => PAGE + u) } });
  return { self, send, get, open, keep };
}
const inStore = () => [...stores].flatMap(([name, m]) => (name === 'someone-else' ? [] : [...m.keys()])).map((u) => u.slice(PAGE.length)).sort();

// 1. First visit, then no internet: one whole version, and only what was opened
const seven = { 'assets/7-aaaaaaaa.js': 'island 7', 'assets/8-aaaaaaaa.js': 'island 8', 'assets/art/hero.png': 'hero', 'assets/art/sea.webp': 'sea', 'audio/tts/7/a.mp3': '0123456789' };
release('11', seven);
let sw = worker();
await sw.keep('assets/index-11111111.js', ['assets/art/hero.png']);
await sw.get('assets/7-aaaaaaaa.js');
await sw.get('assets/art/sea.webp');
await sw.get('audio/tts/7/a.mp3', { range: 'bytes=0-1' });
net = 'cut';
sw = worker(); // the browser ends and restarts a worker whenever it likes
assert.equal(await sw.open(), '11111111');
for (const path of ['assets/index-11111111.js', 'assets/index-11111111.css', 'assets/7-aaaaaaaa.js', 'assets/art/hero.png']) assert.equal(await (await sw.get(path)).text(), site[path]);
await assert.rejects(sw.get('assets/8-aaaaaaaa.js'), 'never opened: the game says so');
const piece = await sw.get('audio/tts/7/a.mp3', { range: 'bytes=2-5' });
assert.deepEqual([piece.status, piece.headers.get('content-range'), await piece.text()], [206, 'bytes 2-5/10', '2345']);
assert.equal(await sw.get('', { cache: 'no-store' }), null, 'the question "is there internet" is never answered from the store');

// 2. A new release: there at the first opening, old files gone, opened things renewed, unchanged ones kept
net = 'ok';
const next = { 'assets/7-bbbbbbbb.js': 'new island 7', 'assets/8-bbbbbbbb.js': 'new island 8', 'assets/art/hero.png': 'new hero', 'assets/art/sea.webp': 'sea', 'audio/tts/7/a.mp3': 'new voice!' };
release('22', next);
assert.equal(await sw.open(), '22222222');
await sw.keep('assets/index-11111111.js');
assert.ok(inStore().includes('assets/index-11111111.js'), 'a tab with the old game changes nothing');
await sw.keep('assets/index-22222222.js', ['assets/art/hero.png']);
assert.deepEqual(inStore(), ['', 'assets/7-bbbbbbbb.js', 'assets/art/hero.png', 'assets/art/sea.webp', 'assets/index-22222222.css', 'assets/index-22222222.js', 'audio/tts/7/a.mp3', 'offline.json']);
net = 'cut';
assert.equal(await sw.open(), '22222222');
assert.deepEqual([await (await sw.get('audio/tts/7/a.mp3')).text(), await (await sw.get('assets/art/hero.png')).text()], ['new voice!', 'new hero']);

// 3. The connection ends while a release is being stored: the version before stays whole
net = 'ok';
release('33', next);
delete site['assets/index-33333333.css'];
await sw.keep('assets/index-33333333.js');
net = 'cut';
assert.equal(await sw.open(), '22222222');
assert.equal(await (await sw.get('assets/index-22222222.js')).text(), 'code 22');

// 4. Wifi without internet behind it: the stored game after one wait, not one wait for each picture
net = 'deaf';
let from = Date.now();
assert.equal(await sw.open(), '22222222');
for (let i = 0; i < 20; i++) await sw.get('assets/art/sea.webp');
assert.ok(Date.now() - from < 400, `${Date.now() - from} ms`);

// 5. Recordings have a limit
net = 'ok';
for (let i = 0; i < 405; i++) site[`audio/tts/7/x${i}.mp3`] = `voice ${i}`;
for (let i = 0; i < 405; i++) await sw.get(`audio/tts/7/x${i}.mp3`);
assert.equal(stores.get('smarthog-voice').size, 400);

// 6. The off switch: everything of ours goes, nothing of others
const off = worker(code.replace('const OFF = false', 'const OFF = true'));
await off.send('activate');
assert.deepEqual([[...stores.keys()], off.self.gone, await off.get('')], [['someone-else'], true, null]);

// 7. The pictures of the last pages of a run: all in the site, each chest look and star among them, and few enough to store
registerHooks({
  resolve: (spec, ctx, next) => next(/^\.\.?\/[\w/]+$/.test(spec) ? `${spec}.ts` : spec, ctx),
  load: (url, ctx, next) =>
    url.endsWith('.css') || url.endsWith('.json')
      ? { format: 'module', shortCircuit: true, source: url.endsWith('.css') ? '' : `export default ${readFileSync(new URL(url), 'utf8')}` }
      : next(url, ctx),
});
globalThis.window = { localStorage: { getItem: () => null, setItem: () => {} } };
const { endPictures } = await import('../src/endPictures.ts');
const { loadSave } = await import('../src/storage.ts');
const { ITEMS } = await import('../src/rewards.ts');
const fresh = loadSave();
const isle = { age: 7, stages: [0, 1, 2].map((index) => ({ index, biome: 'reef' })) };
const bytes = (list) => [...new Set(list)].reduce((sum, src) => sum + statSync(new URL(`../public/${src.slice(2)}`, import.meta.url)).size, 0);
const first = endPictures(fresh, 7, 0, isle);
assert.ok(bytes(first) < 5e6, `${bytes(first)} bytes`);
for (const name of ['ui/star.webp', 'ui/star_empty.webp', 'items/coin.png', 'chest_gold_big.webp', 'chest_silver_closed.png', 'chest_wood_open.png']) assert.ok(first.some((src) => src.endsWith(name)), name);
assert.ok(bytes(endPictures({ ...fresh, owned: ITEMS.map((i) => i.id) }, 7, 0, isle)) < 2.5e6, 'prizes she owns are not fetched');
const last = endPictures({ ...fresh, stageStars: { '7-0': 1, '7-1': 1 } }, 7, 2, isle);
assert.ok(!first.some((src) => src.includes('/bg-')) && last.some((src) => src.includes('/bg-')) && last.length > first.length, 'the photo of the island only before its last stage');
bytes(last);
console.log('Offline check PASSED.');
