// UI flow check: rest reminders wait, load problems are named right, the next stage, and undo after a reset. Test data only.
// Run: npm run check:ui
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';

registerHooks({ resolve: (spec, ctx, next) => next(/^\.\.?\/[\w/]+$/.test(spec) ? `${spec}.ts` : spec, ctx) });
const store = new Map();
const tab = new Map();
globalThis.window = {
  sessionStorage: { getItem: (k) => tab.get(k) ?? null, removeItem: (k) => tab.delete(k), setItem: (k, v) => tab.set(k, v) },
  localStorage: { getItem: (k) => store.get(k) ?? null, removeItem: (k) => store.delete(k), setItem: (k, v) => store.set(k, v) },
};
const { nextStage, rememberPlace, siteState, siteTime, takePlace, whenFree, withTimeout } = await import('../src/ui/flow.ts');
const S = await import('../src/storage.ts');
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));

// 1. Rest reminder: shown at once when free, held while busy, shown once afterwards, and can be dropped
{
  let shown = 0;
  whenFree(() => false, () => shown++, 5);
  assert.equal(shown, 1);
  let busy = true;
  whenFree(() => busy, () => shown++, 5);
  await wait(40);
  assert.equal(shown, 1, 'nothing opens over a run, a pause or another card');
  busy = false;
  await wait(40);
  assert.equal(shown, 2, 'opens once, after the stage');
  busy = true;
  const drop = whenFree(() => busy, () => shown++, 5);
  drop();
  busy = false;
  await wait(40);
  assert.equal(shown, 2, 'a new timer drops the waiting reminder');
}

// 2. Load problems: same version, new version, no internet, a half finished release, a page that never answers
{
  const page = 'https://game.test/app/';
  const running = `${page}assets/index-OLD1.js`;
  const site = (name, scriptOk = true) => async (url) =>
    url === page
      ? { ok: true, text: async () => `<link href="./x.css"><script type="module" crossorigin src="./assets/index-${name}.js"></script>` }
      : { ok: scriptOk };
  assert.equal(await siteState(page, running, site('OLD1')), 'same');
  assert.equal(await siteState(page, running, site('NEW2')), 'new');
  assert.equal(await siteState(page, running, site('NEW2', false)), 'offline', 'no refresh into a page that cannot start');
  assert.equal(await siteState(page, running, async () => { throw new TypeError('Failed to fetch'); }), 'offline');
  assert.equal(await siteState(page, running, async () => ({ ok: true, text: async () => 'Log in to the wifi' })), 'offline');
  await assert.rejects(withTimeout(new Promise(() => {}), 5), /too long/);
  assert.equal(await withTimeout(Promise.resolve(7), 5), 7);
}

// 3. Every on-demand import in main.ts goes through a guard, so none can leave an empty screen
{
  const main = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8');
  const loose = main.match(/^\s*(const|let) .*= await import\('\.\/(?!game\/GameController)[^)]*\).*$/gm) ?? [];
  assert.deepEqual(loose, []);
}

// 3b. After an update she is back where she was, once; the save is not touched; every remembered page can be opened
{
  assert.equal(takePlace(), null);
  rememberPlace(['minigames', undefined, 'play']);
  assert.equal(store.size, 0, 'nothing is written into the save');
  assert.deepEqual(takePlace(), ['minigames', undefined, 'play']);
  assert.equal(takePlace(), null, 'only once, so a second refresh starts at home');
  tab.set('smarthog_come_back', '{broken');
  assert.equal(takePlace(), null);
  const main = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8');
  const pages = [...main.match(/const PAGES[^{]*\{([^}]*)\}/)[1].matchAll(/^\s*(\w+):/gm)].map((m) => m[1]);
  const used = [...main.matchAll(/(?<=loadOr[\s\S]{0,260})\['(\w+)'(?:, [\w.]+)*\]/g)].map((m) => m[1]);
  assert.ok(used.length >= 14, `${used.length} on-demand pages found`);
  assert.deepEqual(used.filter((p) => p !== 'world' && !pages.includes(p)), []);
}

// 4. The big button: the first stage without a star, then the next islands
{
  const main = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8');
  const islands = {};
  for (const age of [6, 7, 8, 9]) {
    const { stages } = JSON.parse(readFileSync(new URL(`../src/data/islands/${age}.json`, import.meta.url), 'utf8'));
    islands[age] = { stageCount: stages.length };
    assert.match(main, new RegExp(`${age}: \\{ age: ${age}, topicCount: \\d+, stageCount: ${stages.length} \\}`), `stage count of island ${age}`);
  }
  const save = (stageStars) => ({ learning: { topics: {} }, missedByIsland: {}, stageStars });
  const all = (...ages) => Object.fromEntries(ages.flatMap((a) => Array.from({ length: islands[a].stageCount }, (_, i) => [`${a}-${i}`, 1])));
  assert.deepEqual(nextStage(save({}), islands), { age: 7, index: 0 });
  assert.deepEqual(nextStage(save({ '7-0': 3, '7-1': 1 }), islands), { age: 7, index: 2 });
  assert.deepEqual(nextStage(save(all(7)), islands), { age: 8, index: 0 });
  assert.deepEqual(nextStage(save(all(9)), islands), { age: 6, index: 0 });
  assert.equal(nextStage(save(all(6, 7, 8, 9)), islands), null);
  // Year 5 Island: nobody else is ever sent there, and its player is not sent to the older islands
  islands[10] = { stageCount: 18 };
  for (const heroId of ['marble', 'smarthog']) assert.equal(nextStage({ ...save(all(6, 7, 8, 9)), heroId }, islands), null);
  const year5 = (stars) => nextStage({ ...save(stars), heroId: 'rook' }, islands);
  assert.deepEqual([year5({}), year5({ '9-0': 3, '10-0': 1 }), year5(all(10))], [{ age: 10, index: 0 }, { age: 10, index: 1 }, null]);
}

// 5. Reset keeps a copy first, asks for the PIN in the menu, and can be undone
{
  const KEY = 'marble_island_run_save_v1';
  store.set(KEY, JSON.stringify({ heroId: 'marble', parentPin: '9876', profiles: { marble: { coins: 500, xp: 900, stageStars: { '7-0': 3 } } } }));
  assert.equal(S.undoCopyTime(), null);
  const cleared = S.resetProgress();
  assert.deepEqual([cleared.coins, cleared.stageStars, cleared.parentPin], [0, {}, '9876']);
  assert.ok(S.undoCopyTime() > 0);
  const back = S.undoLastReset();
  assert.deepEqual([back.coins, back.xp, back.stageStars], [500, 900, { '7-0': 3 }]);
  const main = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8');
  assert.match(main, /onResetProgress: \(\) => \{\s*requestParentPin\(/);
}

// 6. One of something is never "1 books"; a book marked as having a cover picture has the file, small enough for a shelf of 12; so has a chapter with a picture
{
  const words = (text, count) => text.replace(/\{(\w+)\|([^|}]*)\|([^}]*)\}/g, (_, _k, one, many) => (count === 1 ? one : many)).replaceAll('{count}', count);
  const en = JSON.parse(readFileSync(new URL('../src/i18n/en.json', import.meta.url), 'utf8'));
  assert.equal(words(en.libraryNeedDays, 1), '1 reading day');
  assert.equal(words(en.libraryNeedBooks, 5), '5 finished books');
  const { BOOKS } = await import('../src/library/books.ts');
  for (const b of BOOKS.filter((b) => b.cover)) {
    const file = new URL(`../public/assets/library/cover-${b.id}.webp`, import.meta.url);
    assert.ok(existsSync(file) && readFileSync(file).length <= 60 * 1024, `cover of ${b.id}`);
  }
  const texts = new URL('../src/library/texts/', import.meta.url);
  for (const name of readdirSync(texts)) {
    const { chapters } = JSON.parse(readFileSync(new URL(name, texts), 'utf8'));
    for (const art of chapters.flatMap((c) => c.art ?? [])) {
      const file = new URL(`../public/${art}`, import.meta.url);
      assert.ok(existsSync(file) && readFileSync(file).length <= 180 * 1024, `chapter picture ${art}`);
    }
  }
}

// 7. The price stays on the button when coins are short; library: a shelf before the reading days, no empty "Reading now";
//    the weekly report has its own words for "no weak spots"
{
  const read = (path) => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8');
  const button = read('ui/rewards.ts').match(/const priceBtn = [\s\S]*?\n  };/)[0];
  assert.match(button, /\n\s*artText\(`🪙 \$\{price\}`\),\n\s*short > 0 \? .*t\('needMore'/);
  const library = read('library/index.ts');
  assert.match(library, /firstShelf,\s*createStampCard\(\),\s*\.\.\.otherShelves,/);
  assert.match(library, /if \(shelf === 'reading' && !books\.length\) return null;/);
  assert.match(read('ui/weekly.ts'), /weak\.length \? `🎯 \$\{t\('weeklyFirst'\)\}` : `🌟 \$\{t\('weeklyFirstNone'\)\}`/);
}

// 8. Coins never leave on one tap: every way to spend them on the spot asks first, with one shared question.
//    (Real rewards ask for the PIN, a contract has its own page to sign, the stock page has its own review.)
{
  const read = (path) => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8');
  for (const [file, ask] of [
    ['ui/rewards.ts', /askFirst\(def\.name, price, \(\) => \{\s*const next = buyWithPrice\(/],
    ['ui/rewards.ts', /askFirst\(def\.name, TRAINING_COSTS\[lvl\], \(\) => \{\s*const next = train\(/],
    ['town/index.ts', /confirmBuy\(\{[^}]*\}[^}]*\}[^}]*onBuy: \(\) => \{\s*const built = buildPlace\(/],
    ['pets/roomTab.ts', /onBuy: \(\) => \{\s*const bought = buyForRoom\(/],
    ['pets/careTab.ts', /if \(food\.cost && !paid\) \{\s*confirmBuy\(/],
    ['economy/petsUI.ts', /if \(payWith !== 'coins' \|\| !preview\) return fuse\(\);\s*confirmBuy\(/],
    ['economy/factoryUI.ts', /onBuy: buy,/],
  ]) assert.match(read(file), ask, `${file} asks before it takes coins`);
  const calls = (name) => ['ui/rewards.ts', 'town/index.ts', 'pets/roomTab.ts', 'economy/petsUI.ts', 'economy/factoryUI.ts'].reduce((n, f) => n + read(f).split(`${name}(`).length - 1, 0);
  for (const name of ['buyWithPrice', 'train', 'buildPlace', 'buyForRoom', 'fusePets', 'buyStallListingAsSister']) assert.equal(calls(name), 1, `${name} is called in one place`);
  // Two quick taps buy once: the first tap on Buy closes the question, and it ignores the tap that opened it
  assert.match(read('ui/dialogs.ts'), /if \(!handle\.isOpen\(\) \|\| performance\.now\(\) - openedAt < 400\) return;\s*handle\.close\(\);\s*opts\.onBuy\(\);/);
}

// 9. A forgotten PIN: a sum, then a whole day by the clock of the site. The iPad's own clock never counts.
{
  const { PIN_WAIT_MS, askNewPin, checkPin, pinReadyDay, pinRequest } = await import('../src/parentPin.ts');
  const page = 'https://game.test/app/';
  const asked = Date.parse('Tue, 29 Dec 2026 05:15:30 GMT');
  const answer = (date, ok = true) => async (url, method) => {
    assert.deepEqual([url, method], [page, 'HEAD']);
    return { ok, headers: new Headers(date ? { Date: date } : {}) };
  };
  const at = (ms) => siteTime(page, answer(new Date(ms).toUTCString()));
  assert.equal(await at(asked), asked);
  for (const get of [answer(''), answer('soon'), answer(new Date(asked).toUTCString(), false), async () => { throw new TypeError('Failed to fetch'); }]) {
    assert.equal(await siteTime(page, get), null);
  }
  assert.equal(PIN_WAIT_MS, 86_400_000);
  assert.equal(pinRequest(asked, await at(asked + PIN_WAIT_MS - 60_000)), 'waiting', 'one minute short');
  assert.equal(pinRequest(asked, await at(asked + PIN_WAIT_MS)), 'ready');
  assert.equal(pinRequest(asked, null), 'offline');
  assert.equal(pinRequest(0, asked), 'none');
  assert.equal(pinRequest(asked + 3_600_000, asked), 'none', 'a request from the future');
  const clock = Date.now;
  Date.now = () => asked + 3 * PIN_WAIT_MS;
  assert.equal(pinRequest(asked, await at(asked + 3_600_000)), 'waiting', 'the iPad three days ahead');
  assert.equal(pinRequest(asked, await siteTime(page, answer(''))), 'offline', 'and not its clock instead');
  Date.now = clock;
  assert.ok(!readFileSync(new URL('../src/parentPin.ts', import.meta.url), 'utf8').includes('Date.now'));

  const save = { parentPin: '9876', pinForgotAt: 0, coins: 5 };
  const waiting = askNewPin(save, asked);
  assert.deepEqual(waiting, { ...save, pinForgotAt: asked });
  assert.equal(askNewPin(waiting, asked + 3_600_000).pinForgotAt, asked, 'asking again does not start the day again');
  assert.deepEqual(checkPin(waiting, ' 9876 '), { ok: true, save }, 'the old PIN cancels');
  assert.deepEqual([checkPin(waiting, '1111'), checkPin(save, '9876'), checkPin({ ...save, parentPin: '' }, '')], [{ ok: false }, { ok: true }, { ok: false }]);
  assert.match(pinReadyDay(asked), /day.*\d+:\d\d/, 'a weekday and a time');

  // The PIN is compared in one place only, and all three cards ask there
  const read = (path) => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8');
  assert.equal(read('ui/dialogs.ts').match(/opts\.checkPin\(/g).length, 2);
  assert.equal(read('ui/rewards.ts').match(/opts\.checkPin\(/g).length, 1);
  assert.equal(read('main.ts').match(/checkPin: isParentPin,/g).length, 3);
  for (const file of ['ui/dialogs.ts', 'ui/rewards.ts', 'main.ts']) assert.doesNotMatch(read(file), /[!=]== (opts\.pin|opts\.existingParentPin|currentParentPin|.*\.parentPin)\b/, file);
}

console.log('check:ui passed');
