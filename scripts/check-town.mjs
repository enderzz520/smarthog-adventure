// Town check: coins leave exactly once and never come back, old saves open, a full town survives export and import.
// Run: npm run check:town
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { registerHooks } from 'node:module';

registerHooks({
  resolve: (spec, ctx, next) => next(/^\.\.?\/[\w/]+$/.test(spec) ? `${spec}.ts` : spec, ctx),
  // The drawings come in through UI files that also import styles and texts
  load: (url, ctx, next) =>
    url.endsWith('.css') || url.endsWith('.json')
      ? { format: 'module', shortCircuit: true, source: url.endsWith('.css') ? '' : `export default ${readFileSync(new URL(url), 'utf8')}` }
      : next(url, ctx),
});
const KEY = 'marble_island_run_save_v1';
const store = new Map();
globalThis.window = { localStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) } };
const S = await import('../src/storage.ts');
const T = await import('../src/town/town.ts');
const D = await import('../src/town/data.ts');
const Col = await import('../src/town/collection.ts');
const Art = await import('../src/town/art.ts');
const Pets = await import('../src/economy/pets.ts');
const F = await import('../src/economy/factory.ts');
const TODAY = '2026-12-25';
const raw = () => JSON.parse(store.get(KEY));
const start = (profile = {}, hero = 'marble') => {
  store.set(KEY, JSON.stringify({ heroId: hero, profiles: { [hero]: profile } }));
  return S.loadSave();
};
const costOf = (town) => D.PLACES.reduce((sum, p) => sum + p.levels.slice(0, T.levelOf(town, p.id)).reduce((s, l) => s + l.price, 0), 0);
const without = ({ coins, town, ...rest }) => rest;

// 1. Prices: a long road, a cheap start, and no single step out of reach
const steps = D.PLACES.flatMap((p) => p.levels);
const total = steps.reduce((sum, l) => sum + l.price, 0);
assert.ok(total >= 15_000, `whole town costs ${total}`);
assert.ok(D.PLACES.length >= 8 && D.PLACES.length <= 12);
assert.ok(Math.min(...steps.map((l) => l.price)) <= 100);
assert.ok(Math.max(...steps.map((l) => l.price)) <= 600, 'a few days of 80 to 150 coins');
for (const p of D.PLACES) {
  assert.ok(p.levels.length >= 3 && p.levels.length <= 5, p.id);
  p.levels.forEach((l, i) => {
    assert.ok(Number.isInteger(l.price) && l.price > 0 && (!i || l.price > p.levels[i - 1].price), `${p.id} ${i + 1}`);
    assert.equal([l.resident, l.decor, l.pet, l.fx].filter(Boolean).length, 1, `${p.id} ${i + 1} brings one thing`);
  });
}

// 2. An old save without a town opens with everything it had, and with an empty town
const old = {
  coins: 777, xp: 900, owned: ['wand_star', 'skin_classic', 'pet_wombat', 'hat_crown'], stageStars: { '7-0': 3, '7-4': 2 },
  factory: { materials: { honey: 3 }, craftedBag: { shell_charm: 2 } }, portfolio: { holdings: { LEGO: { shares: 3, avgCost: 30 } } },
};
let save = start(old);
assert.deepEqual(save.town, { built: {}, placed: [], made: [] });
assert.deepEqual([save.coins, save.xp, save.owned, save.stageStars, save.factory.craftedBag, save.portfolio.holdings], [777, 900, old.owned, old.stageStars, { shell_charm: 2 }, old.portfolio.holdings]);
S.saveState(save);
assert.equal(raw().profiles.marble.coins, 777);

// 3. Paying: exact, once, never on credit, never past the last level
save = start({ coins: 280 });
let next = T.buildPlace(save, 'garden', 1);
assert.deepEqual([next.coins, next.town.built], [180, { garden: 1 }]);
assert.equal(save.coins, 280, 'the old save object is untouched');
assert.equal(T.buildPlace(next, 'garden', 1), null, 'a second tap on the same button does not pay again');
assert.equal(T.buildPlace(next, 'garden', 3), null, 'no level can be skipped');
next = T.buildPlace(next, 'garden', 2);
assert.deepEqual([next.coins, next.town.built], [0, { garden: 2 }], 'exactly enough is enough');
assert.equal(T.buildPlace(next, 'garden', 3), null);
assert.equal(T.buildPlace({ ...next, coins: 279 }, 'garden', 3), null, 'one coin short');
for (const id of ['nowhere', 'constructor', '__proto__', 'factory']) assert.equal(T.buildPlace({ ...next, coins: 1e6 }, id, 1), null, id);
assert.deepEqual(without(next), without(save), 'building changes coins and town only');

// 4. Any mix of town actions: coins only fall, by exactly the price of what was built
let seed = 7;
const rnd = (n) => (seed = (seed * 48271) % 2147483647) % n;
const pickOf = (list) => list[rnd(list.length)];
save = start({ coins: 20_000, owned: ['pet_koala'], factory: { craftedBag: { shell_charm: 1 } } });
const before = without(save);
let refused = 0;
for (let i = 0; i < 6000; i++) {
  const coins = save.coins;
  const place = pickOf(D.PLACES).id;
  const decor = pickOf(D.DECOR).id;
  const kind = rnd(6);
  let price = 0;
  let out = save;
  if (kind <= 1) {
    const level = T.levelOf(save.town, place) + (rnd(3) ? 1 : rnd(4) - 1);
    const built = T.buildPlace(save, place, level);
    if (built) price = D.PLACE_BY_ID.get(place).levels[level - 1].price;
    else refused++;
    out = built ?? save;
  } else if (kind === 2) out = T.placeDecor(save, decor, rnd(300) - 100, rnd(300) - 100);
  else if (kind === 3) out = T.putDecorAway(save, decor);
  else if (kind === 4) out = Col.rememberWorks(save, pickOf(F.CRAFT_RECIPES).id);
  else {
    T.residentsOut(save, TODAY);
    T.petsOut(save, ['pet_koala'], TODAY);
    T.treatOf(save, true, TODAY);
    Col.collectionOf(save);
    if (i % 10 === 0) {
      S.saveState(save);
      out = S.loadSave();
    }
  }
  assert.equal(out.coins, coins - price);
  assert.ok(out.coins >= 0);
  save = out;
}
assert.ok(refused > 0);
assert.equal(costOf(save.town), total, 'the whole town got built');
assert.equal(save.coins, 20_000 - total);
assert.deepEqual(without(save), before, 'nothing outside the town changed');

// 5. A full town with every piece out goes through export and import; Merge leaves both towns alone
for (const d of D.DECOR) save = T.placeDecor(save, d.id, 50, 60);
assert.equal(save.town.placed.length, D.DECOR.length);
assert.ok(S.saveState(save));
const kept = raw().profiles.marble;
assert.deepEqual(kept.town, save.town);
const code = await S.exportSaveCode();
store.set(KEY, JSON.stringify({}));
S.applyImportedSave(await S.parseSaveCode(code));
assert.deepEqual(raw().profiles.marble, kept);
start({ coins: 5, town: { built: { park: 2 } } });
S.mergeImportedSave(await S.parseSaveCode(code));
assert.deepEqual([raw().profiles.marble.coins, raw().profiles.marble.town.built], [5, { park: 2 }]);
// A guest who spent every coin on the town is still part of the export
start({ town: { built: { garden: 1 } } }, 'rosebud');
S.applyImportedSave(await S.parseSaveCode(await S.exportSaveCode()));
assert.deepEqual(S.loadSave().town.built, { garden: 1 });

// 6. Each girl has her own town
start({ coins: 100 });
S.saveState(T.buildPlace(S.loadSave(), 'garden', 1));
save = S.switchHero(S.loadSave(), 'smarthog');
assert.deepEqual(save.town.built, {});
assert.deepEqual(S.switchHero(save, 'marble').town.built, { garden: 1 });

// 7. Broken values are repaired; pieces from places that are not built are dropped
save = start({ town: { built: { garden: 99, park: -1, post: 'x', moon: 2, __proto__: { a: 1 } }, placed: [null, { id: 'flower_pot', x: 1e9, y: 'a' }, { id: 'flower_pot', x: 1, y: 1 }, { id: 'anchor', x: 5, y: 5 }], made: [1, 'a', 'a', 'x'.repeat(99)] } });
assert.deepEqual(save.town, { built: { garden: 4 }, placed: [{ id: 'flower_pot', x: 93.5, y: 60 }], made: ['a'] });
for (const junk of [null, 5, 'x', [], { built: [], placed: {}, made: 3 }]) assert.deepEqual(start({ town: junk }).town, T.defaultTown());

// 8. Time away changes nothing; the daily surprise only depends on that day
save = start({ coins: 3, town: { built: { garden: 2, park: 4, bakery: 1, post: 1, bookshop: 1, treehouse: 1 } } });
assert.deepEqual(T.readTown(save.town), save.town);
assert.equal(T.treatOf(save, false, TODAY), null);
assert.equal(T.treatOf(save, true, TODAY), T.treatOf(save, true, TODAY));
assert.ok(new Set(Array.from({ length: 28 }, (_, i) => T.treatOf(save, true, `2027-02-${String(i + 1).padStart(2, '0')}`).id)).size >= 4);
assert.equal(T.residentsOut(save, TODAY).length, D.MAX_RESIDENTS_OUT);
save.equipped.pet = 'pet_koala';
assert.equal(T.petsOut(save, ['pet_joey', 'pet_quokka', 'pet_wombat', 'pet_koala'], TODAY)[0], 'pet_koala');
const mostPets = D.PETS_OUT + steps.filter((l) => l.pet).length;
assert.ok(D.WALKS.length >= D.MAX_RESIDENTS_OUT + mostPets, `${mostPets} pets and ${D.MAX_RESIDENTS_OUT} residents need a free place each`);

// 9. Collection: read from the save; a work stays in it after it is sold
save = start({ owned: ['pet_koala', 'pet_mon_ember'], stageStars: { '9-2': 1 }, factory: { craftedBag: { shell_charm: 1 } }, library: { books: { alice: { shelf: 'done', finishedOn: TODAY, at: 1 }, matilda: { shelf: 'done', at: 1 } }, readDays: [] }, town: { built: { dock: 1 } } });
const found = (s) => Object.fromEntries(Object.entries(Col.collectionOf(s)).map(([k, list]) => [k, list.filter((e) => e.found).map((e) => e.id)]));
assert.deepEqual(found(save), {
  monsters: ['pet_mon_ember', 'pet_mon_frost', 'pet_boss_storm_king', 'pet_boss_star_emperor'],
  pets: ['pet_koala'], works: ['shell_charm'], books: ['alice'], places: ['dock'],
});
save = Col.rememberWorks(save);
assert.equal(Col.rememberWorks(save), save, 'nothing new, nothing written');
save = F.listCraftedItem(save, 'shell_charm', 10);
save = { ...(save.save ?? save), stallListings: [] };
assert.deepEqual(save.factory.craftedBag, {});
assert.deepEqual(found(save).works, ['shell_charm']);
for (const list of Object.values(Col.collectionOf(start()))) for (const e of list) assert.ok(e.found || e.how, e.id);
// The hints are true: the named stage really shows that monster
const wins = { pet_mon_puff: [6, 0], pet_mon_sparkling: [6, 1], pet_mon_ember: [7, 0], pet_mon_frost: [8, 0], pet_boss_cloud_dragon: [6, 0], pet_boss_storm_king: [6, 2], pet_boss_reef_titan: [7, 4], pet_boss_star_emperor: [9, 0] };
assert.deepEqual(D.MONSTERS.map((m) => m.id), Object.keys(wins));
for (const [id, [age, stage]] of Object.entries(wins)) assert.ok(Pets.captureIdsForStage(age, stage).some((m) => m.id === id), id);

// 10. No tap lands on two things: the buttons on the map (town.css) never overlap, and a finger fits on each
{
  const css = readFileSync(new URL('../src/town/town.css', import.meta.url), 'utf8');
  const rule = (name) => css.match(new RegExp(`^\\.${name} \\{ (width: .*)\\}$`, 'm'))[1];
  const number = (text, what) => Number(text.match(new RegExp(`(?:^|; )${what}: ([\\d.]+)`))[1]);
  const [spot, walker] = [rule('town-spot'), rule('town-walker')];
  const PETS_HIGH = 64 + 16; // pixels; the drawings of walkers are square, with some room to spare
  // Width of the map at 1024x690, 768x950, 1180x770 and 820x1106
  for (const map of [637, 736, 744, 788]) {
    const box = ({ id, x, y }, w, h) => ({ id, left: (x / 100) * map - w / 2, right: (x / 100) * map + w / 2, top: (y / 100) * map * 0.75 - h, bottom: (y / 100) * map * 0.75, w, h });
    const wide = (text) => Math.max(number(text, 'min-width'), (number(text, 'width') / 100) * map);
    const all = [
      ...[...D.PLACES, ...D.HOUSES].map((p) => box(p, wide(spot), (number(spot, 'height') / 100) * map * 0.75)),
      ...D.WALKS.map((p, i) => box({ ...p, id: `walker ${i + 1}` }, wide(walker), PETS_HIGH)),
    ];
    all.forEach((a, i) => {
      assert.ok(a.w >= 44 && a.h >= 44, `${a.id} is ${a.w.toFixed()}x${a.h.toFixed()} on a map of ${map}`);
      for (const b of all.slice(i + 1)) assert.ok(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top, `${a.id} and ${b.id} overlap on a map of ${map}`);
    });
  }
}

// 11. Every picture file exists, each level has its own
const files = new Set([Art.townSrc.map(), Art.townSrc.sea(), Art.townSrc.plots()]);
for (const p of D.PLACES) {
  const looks = p.levels.map((_, i) => i + 1).map((level) => Art.townSrc.place(p.id, level));
  assert.equal(new Set(looks).size, looks.length, p.id);
  looks.forEach((src) => files.add(src));
  for (const l of p.levels) {
    if (l.decor) assert.ok(D.DECOR_BY_ID.has(l.decor));
    if (l.resident) assert.ok(D.RESIDENT_BY_ID.has(l.resident));
    if (l.fx) files.add(Art.townSrc.fx(l.fx.id));
  }
}
for (const h of D.HOUSES) files.add(Art.townSrc.house(h.id));
for (const r of D.RESIDENTS) files.add(Art.townSrc.resident(r.id));
for (const d of D.DECOR) files.add(Art.townSrc.decor(d.id));
for (const x of D.TREATS) files.add(Art.townSrc.treat(x.id));
assert.equal(new Set([...D.PLACES, ...D.HOUSES].map((p) => p.id)).size, D.PLACES.length + D.HOUSES.length);
for (const file of files) assert.ok(existsSync(new URL(`../public/${file.replace('./', '')}`, import.meta.url)), file);
assert.equal(readdirSync(new URL('../public/assets/pencil/town/', import.meta.url)).length, files.size, 'no picture is left over');

console.log(`town check passed (whole town: ${steps.length} steps, ${total} coins)`);
