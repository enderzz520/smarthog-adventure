// Pet raising check: old saves keep their pets, time away is gentle, growth and training neither get stuck nor run away.
// Run: npm run check:pets
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { mock } from 'node:test';

registerHooks({ resolve: (spec, ctx, next) => next(/^\.\.?\/[\w/]+$/.test(spec) ? `${spec}.ts` : spec, ctx) });
const KEY = 'marble_island_run_save_v1';
const store = new Map();
globalThis.window = { localStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) } };
const S = await import('../src/storage.ts');
const C = await import('../src/pets/care.ts');
const D = await import('../src/pets/data.ts');
const P = await import('../src/economy/pets.ts');
const R = await import('../src/rewards.ts');
const raw = () => JSON.parse(store.get(KEY));
const HOUR = 3_600_000;
const T0 = new Date(2026, 11, 25, 9).getTime();
mock.timers.enable({ apis: ['Date'], now: T0 }); // the game reads the clock too: same result at any hour
const dayOf = (now) => R.localDateKey(new Date(now));
const ok = (out) => {
  assert.ok(out.save, `refused: ${out.refused}`);
  return out.save;
};
const inRange = (care) => {
  for (const k of ['full', 'clean', 'energy', 'mood']) assert.ok(care[k] >= 0 && care[k] <= 100, `${k} ${care[k]}`);
};

// 1. A save from before the raising system: pets, levels, bond, names, equipment, coins all stay
const fusedId = 'pet_fuse_wombala';
const wild = 'pet_fuse_pet_joey__pet_mon_puff';
const fusedDef = (id, name, parents) => ({ id, name, emoji: '🐨', parents, tier: 'mythic', createdAt: 5, colorA: '#fff', colorB: '#000', blurb: 'x' });
const old = {
  coins: 777, xp: 900, owned: ['wand_star', 'skin_classic', 'pet_wombat', 'pet_koala', 'pet_joey', 'pet_mon_puff', fusedId, wild],
  equipped: { wand: 'wand_star', skin: 'skin_classic', pet: 'pet_wombat' },
  presets: [{ name: 'Best', equipped: { wand: 'wand_star', skin: 'skin_classic', pet: 'pet_koala' } }],
  factory: { materials: { honey: 3, wood: 1 } },
  pets: {
    growth: { pet_wombat: { xp: 400, fedToday: 3, bond: 88, lastFedDate: '2026-12-24' }, pet_koala: { xp: 50, fedToday: 0, bond: 45, lastFedDate: '' }, [fusedId]: { xp: 190, fedToday: 0, bond: 50, lastFedDate: '' } },
    fused: [fusedDef(fusedId, 'Cloud Wombala', ['pet_wombat', 'pet_koala']), fusedDef(wild, 'Joey Fog Puff', ['pet_joey', 'pet_mon_puff'])],
    treats: { cake: 2 },
  },
};
store.set(KEY, JSON.stringify({ heroId: 'marble', profiles: { marble: old, smarthog: { owned: ['pet_quokka'], coins: 5 } } }));
let save = S.loadSave();
const checkOld = (s) => {
  assert.equal(s.coins, 777);
  assert.deepEqual(s.owned, old.owned);
  assert.equal(s.equipped.pet, 'pet_wombat');
  assert.equal(s.presets[0].equipped.pet, 'pet_koala');
  assert.deepEqual(s.factory.materials, { honey: 3, wood: 1 });
  assert.deepEqual(s.pets.fused, old.pets.fused);
  assert.deepEqual(s.pets.treats, { cake: 2 });
  for (const [id, g] of Object.entries(old.pets.growth)) {
    const { care, ...rest } = s.pets.growth[id];
    assert.deepEqual(rest, g, id);
    assert.ok(care);
  }
};
checkOld(save);
const stages = (s) => Object.fromEntries(Object.entries(s.pets.growth).map(([id, g]) => [id, C.stageOf(g.care)]));
assert.deepEqual(stages(save), {
  pet_wombat: 'grown', pet_koala: 'young', [fusedId]: 'grown', pet_joey: 'young', pet_mon_puff: 'young', [wild]: 'young',
}, 'old pets never turn into babies');
assert.equal(save.pets.growth.pet_wombat.care.trait, 'foodie');
const oldLoadout = R.computeLoadout(save);
assert.deepEqual([oldLoadout.bonusBuddies, oldLoadout.bonusPower, oldLoadout.bonusHp], [2, 14, 14], 'run help from levels is unchanged');
assert.deepEqual(P.getAllOwnedPets(save).map((p) => p.name), ['Wombat', 'Koala', 'Joey', 'Fog Puff', 'Cloud Wombala', 'Joey Fog Puff']);
S.saveState(save);
checkOld(S.loadSave());
assert.equal(C.stageOf(raw().profiles.smarthog.pets.growth.pet_quokka.care), 'young', 'the other girl’s pets move over too');
S.saveState(S.loadSave());
assert.deepEqual(stages(S.loadSave()), stages(save), 'loading again changes nothing');

// 1b. A pet that joins later is a baby, also after saving; export, import and Merge keep everything
save = S.loadSave();
save.owned.push('pet_quokka');
S.saveState(save);
save = S.loadSave();
assert.equal(C.stageOf(save.pets.growth.pet_quokka.care), 'baby');
save = C.renamePet(save, 'pet_quokka', '  Miss   Biscuit the Very Long ');
assert.equal(C.careOf(save, 'pet_quokka').nick, 'Miss Biscuit the');
save = C.placeInRoom(C.buyForRoom(save, 'sea_window'), 'sea_window', 200, 200);
save = C.paintRoom(C.buyForRoom(save, 'wall_sky'), 'wall_sky');
save = C.visitPet(save, 'pet_quokka', '2026-12-25', T0).save;
save = ok(C.feedPet(save, 'pet_quokka', 'berry_biscuit', '2026-12-25', T0));
S.saveState(save);
const before = raw().profiles.marble;
const code = await S.exportSaveCode();
store.set(KEY, JSON.stringify({}));
S.applyImportedSave(await S.parseSaveCode(code));
assert.deepEqual(raw().profiles.marble, before, 'export and import keep pets, room and diary');
assert.deepEqual(before.pets.home.placed.at(-1), { id: 'sea_window', x: 91, y: 42 }, 'pieces stay inside the room');
assert.deepEqual(before.pets.diary.map((e) => e.what), ['met', 'loves:berry_biscuit']);
store.set(KEY, JSON.stringify({ heroId: 'marble', profiles: { marble: { coins: 1, owned: ['pet_koala'] } } }));
S.mergeImportedSave(await S.parseSaveCode(code));
assert.deepEqual(Object.keys(raw().profiles.marble.pets.growth), ['pet_koala'], 'Merge does not move pets');
assert.equal(raw().profiles.marble.coins, 1);
// A family that owns no pet but bought furniture keeps it through export
store.set(KEY, JSON.stringify({ heroId: 'marble', profiles: { marble: { coins: 100 } } }));
S.saveState(C.buyForRoom(S.loadSave(), 'leafy_plant'));
S.applyImportedSave(await S.parseSaveCode(await S.exportSaveCode()));
assert.ok(S.loadSave().pets.home.items.includes('leafy_plant'));

// 1c. Broken values are repaired instead of crashing
store.set(KEY, JSON.stringify({ profiles: { smarthog: { owned: ['pet_koala'], pets: {
  home: { items: ['x', 'fish_tank', 3], placed: [{ id: 'fish_tank', x: 'a', y: 1e9 }, { id: 'telescope', x: 1, y: 1 }, null], wall: 'floor_wood', floor: 7, finds: 99 },
  diary: [null, { pet: 1 }, { date: 'x', pet: 'pet_koala', what: 'met' }],
  growth: { pet_koala: { xp: -5, bond: 900, care: { full: 'NaN', clean: -4, energy: 1e9, mood: null, growth: -2, trait: 'toString', skill: 'x', skills: { toss: 1e9, y: 3 }, tasted: ['oat_bowl', 'oat_bowl', 'z'], habits: 4, today: { date: 5, xp: 1e6 } } } },
} } } }));
save = S.loadSave();
let care = save.pets.growth.pet_koala.care;
inRange(care);
assert.deepEqual([care.growth, care.trait, care.skill, care.skills, care.tasted], [0, '', '', { toss: 70 }, ['oat_bowl']]);
assert.deepEqual([save.pets.home.wall, save.pets.home.floor, save.pets.home.finds], ['wall_cream', 'floor_wood', 3]);
assert.deepEqual(save.pets.home.placed, [{ id: 'fish_tank', x: 50, y: 90 }]);
assert.equal(save.pets.diary.length, 1);

// 2. Time away: one night, a week, a year, a clock that went backwards
const fresh = (coins = 0) => {
  store.set(KEY, JSON.stringify({ profiles: { smarthog: { coins, pets: { home: {} } } } }));
  const s = S.loadSave();
  s.owned.push('pet_koala');
  return C.visitPet(s, 'pet_koala', dayOf(T0), T0).save;
};
const best = { ...C.careOf(fresh(), 'pet_koala'), full: 100, clean: 100, energy: 100, mood: 100 };
const night = C.settle(best, T0 + 24 * HOUR);
assert.deepEqual([night.full, night.clean, night.energy, night.mood], [40, 64, 76, 64], 'after one day she is wanted, not desperate');
for (const days of [3, 7, 30, 365, 3650]) {
  const away = C.settle(best, T0 + days * 24 * HOUR);
  assert.deepEqual([away.full, away.clean, away.energy, away.mood], [30, 30, 60, 40], `${days} days`);
  assert.ok(C.moodOf(away) >= 40);
  assert.equal(away.growth, best.growth);
}
let steps = best;
for (let h = 1; h <= 24 * 4; h++) steps = C.settle(steps, T0 + (h / 4) * HOUR);
for (const k of ['full', 'clean', 'energy', 'mood']) assert.ok(Math.abs(steps[k] - night[k]) < 1e-6, 'looking often costs nothing extra');
assert.deepEqual(C.settle(best, T0 - 90 * 24 * HOUR), { ...best, at: T0 - 90 * 24 * HOUR });
assert.equal(C.settle({ ...best, energy: 5 }, T0 + 12 * HOUR).energy, 60, 'tired pets nap by themselves');
assert.ok(C.settle(best, T0 + 24 * HOUR, true).mood > night.mood, 'a favourite spot keeps the mood up');
const back = C.visitPet({ ...fresh(), pets: { ...fresh().pets } }, 'pet_koala', dayOf(T0 + 72 * HOUR), T0 + 72 * HOUR);
assert.equal(Math.round(back.hoursAway), 72);

// 3. Two free minutes a day for three weeks, without a single coin: grows on day 3 and day 8, never blocked
save = fresh(0);
const grewOn = {};
for (let d = 0; d < 21; d++) {
  const now = T0 + d * 24 * HOUR;
  const today = dayOf(now);
  save = C.visitPet(save, 'pet_koala', today, now).save;
  save = ok(C.feedPet(save, 'pet_koala', 'oat_bowl', today, now));
  save = ok(C.washPet(save, 'pet_koala', today, now));
  save = ok(C.playWithPet(save, 'pet_koala', 'hide', 2, today, now));
  save = ok(C.trainPet(save, 'pet_koala', 'toss', 2, today, now));
  save = ok(C.restPet(save, 'pet_koala', today, now));
  inRange(C.careOf(save, 'pet_koala'));
  grewOn[C.stageOf(C.careOf(save, 'pet_koala'))] ??= d + 1;
  assert.equal(C.careOf(save, 'pet_koala').growth, d + 1, 'one growth day per day');
}
assert.deepEqual(grewOn, { baby: 1, young: 3, grown: 8 });
assert.equal(save.coins, 0);
care = C.careOf(save, 'pet_koala');
const koala = D.SPECIES.pet_koala.skills;
assert.equal(C.skillLevel(care, koala, 'toss'), 2, 'a learned skill stops at level 2');
assert.equal(C.skillLevel({ ...care, skills: { heal: 70 } }, koala, 'heal'), 3, 'its own skill can be mastered');
assert.ok(care.trait);
assert.ok(save.pets.diary.some((e) => e.what === `grown:${care.trait}`));
// Care shapes character: a pet that is mostly trained becomes a quick learner whatever its nature
assert.equal(C.traitOf({ trait: '', habits: { feed: 8, wash: 8, play: 8, rest: 8, train: 16 } }, 'dreamy'), 'clever');
assert.equal(C.traitOf({ trait: '', habits: { feed: 8, wash: 8, play: 8, rest: 8, train: 8 } }, 'dreamy'), 'dreamy');

// 4. All day long with a full purse: daily limits hold and no state is a dead end
save = fresh(1_000_000);
const foods = D.FOODS.filter((f) => !f.material).map((f) => f.id);
let rnd = 7;
const roll = (n) => (rnd = (rnd * 16807) % 2147483647) % n;
for (let d = 0; d < 40; d++) {
  const day0 = T0 + d * 24 * HOUR;
  const today = dayOf(day0);
  const start = save.pets.growth.pet_koala;
  const startXp = start.xp;
  const startGrowth = start.care.growth;
  const startPoints = start.care.skills.toss ?? 0;
  for (let i = 0; i < 200; i++) {
    const now = day0 + i * 60_000;
    const outs = [
      () => C.feedPet(save, 'pet_koala', foods[roll(foods.length)], today, now),
      () => C.washPet(save, 'pet_koala', today, now),
      () => C.playWithPet(save, 'pet_koala', roll(2) ? 'fetch' : 'hide', roll(4), today, now),
      () => C.restPet(save, 'pet_koala', today, now),
      () => C.trainPet(save, 'pet_koala', 'toss', 3, today, now),
    ];
    const out = outs[roll(5)]();
    if (out.save) save = out.save;
    const c = C.careOf(save, 'pet_koala');
    inRange(c);
    assert.ok(outs.some((f) => f().save), 'there is always something to do');
    if (c.energy < C.TOO_TIRED) ok(C.restPet(save, 'pet_koala', today, now));
  }
  const end = save.pets.growth.pet_koala;
  assert.ok(end.xp - startXp <= C.DAY_XP, 'XP per day is limited');
  assert.ok(end.care.growth - startGrowth <= 1);
  assert.ok((end.care.skills.toss ?? 0) - startPoints <= 20, 'two lessons a day count');
  assert.ok(end.bond <= 100);
}
assert.ok(save.pets.home.items.includes('friend_photo'), 'best friends give their photo');
assert.equal(save.pets.home.items.filter((i) => i === 'friend_photo').length, 1);
assert.equal(new Set(save.pets.diary.map((e) => e.pet + e.what)).size, save.pets.diary.length, 'the diary never repeats itself');
assert.equal(C.buyForRoom(save, 'friend_photo'), null);
assert.equal(C.buyForRoom({ ...save, coins: 199 }, 'fish_tank'), null);

// 5. Refusals cost nothing
save = fresh(5);
assert.deepEqual(C.feedPet(save, 'pet_koala', 'gum_leaves', dayOf(T0), T0), { refused: 'coins' });
assert.deepEqual(C.feedPet(save, 'pet_koala', 'mat_honey', dayOf(T0), T0), { refused: 'material' });
save.factory.materials.honey = 1;
save = ok(C.feedPet(save, 'pet_koala', 'mat_honey', dayOf(T0), T0));
assert.equal(save.factory.materials.honey, undefined);
save = ok(C.feedPet(fresh(500), 'pet_koala', 'star_feast', dayOf(T0), T0));
assert.deepEqual(C.feedPet(save, 'pet_koala', 'star_feast', dayOf(T0), T0), { refused: 'full' });
assert.equal(save.coins, 440);

// 6. Skills in runs: every pet has one from the start, at least six kinds, daily limits, nothing for the Boss
const withSkill = (skill, points, growth = 8, pet = 'pet_koala') => {
  const s = fresh(0);
  s.equipped = { ...s.equipped, pet };
  s.pets.growth[pet] ??= { xp: 0, bond: 30, fedToday: 0, lastFedDate: '' };
  s.pets.growth[pet].care = { ...C.careOf(s, pet), skill, skills: skill ? { [skill]: points } : {}, growth };
  return s;
};
const inRun = (s) => R.computeLoadout(s).petSkill;
assert.equal(new Set(Object.values(D.SPECIES).flatMap((sp) => sp.skills)).size, 6);
for (const [id, sp] of Object.entries(D.SPECIES)) assert.equal(inRun(withSkill('', 0, 0, id)).id, sp.skills[0], `${id} helps from day one`);
assert.deepEqual(inRun(withSkill('', 0, 0)), { id: 'heal', amount: 2 });
assert.deepEqual(inRun(withSkill('heal', 70)), { id: 'heal', amount: 5 });
assert.deepEqual(inRun(withSkill('heal', 70, 0)), { id: 'heal', amount: 2 }, 'babies stop at level 1 but keep their practice');
assert.deepEqual(inRun(withSkill('toss', 70)), { id: 'toss', amount: 12 });
assert.deepEqual(inRun(withSkill('toss', 5)), { id: 'heal', amount: 2 }, 'an unlearned skill falls back to its own');
assert.equal(inRun({ ...withSkill('toss', 70), equipped: { wand: 'wand_star', skin: 'skin_classic' } }), null);
const today0 = dayOf(T0);
save = withSkill('nose', 70);
for (let i = 0; i < 10; i++) save = C.bringHome(save, 99, today0).save;
assert.equal(save.coins, 12, 'three runs with at most four coins');
assert.equal(C.petRunSkill(save, today0), null);
assert.ok(C.petRunSkill(save, dayOf(T0 + 24 * HOUR)));
save = withSkill('gather', 70, 8, 'pet_platypus');
for (let i = 0; i < 10; i++) save = C.bringHome(save, 1, today0).save;
assert.deepEqual(save.factory.materials, { wood: 1, shell: 1, silk: 1 });
assert.equal(C.bringHome(withSkill('guard', 70), 3, today0).coins, 0);
save = withSkill('', 0);
for (let i = 0; i < 10; i++) save = P.grantStagePetXp(save, true);
assert.ok(save.pets.growth.pet_koala.care.full >= 40, 'runs never make a pet uncomfortable');
assert.equal(P.grantStagePetXp(save, false), save);

// 6b. Every heart opens something; gifts come once; a scarf needs two hearts
assert.deepEqual(D.FRIEND_STEPS.map((x) => x.hearts), [1, 2, 3, 4, 5]);
save = fresh(0);
assert.equal(C.wearScarf(save, 'pet_koala', D.SCARVES[0]), save);
save.pets.growth.pet_koala.bond = 79;
const up = C.washPet(save, 'pet_koala', today0, T0);
assert.ok(up.happened.includes('hearts:4') && up.happened.includes('gift:pet_house'));
save = C.wearScarf(up.save, 'pet_koala', D.SCARVES[0]);
S.saveState(save);
assert.equal(S.loadSave().pets.growth.pet_koala.care.scarf, D.SCARVES[0]);

// 6c. More than 30 growth records: none is dropped
const many = Object.fromEntries(Array.from({ length: 60 }, (_, i) => [`pet_x${i}`, { xp: i, bond: 1, fedToday: 0, lastFedDate: '' }]));
store.set(KEY, JSON.stringify({ profiles: { smarthog: { owned: ['pet_koala'], pets: { growth: { ...many, pet_koala: { xp: 200, bond: 90 } } } } } }));
S.saveState(S.loadSave());
assert.equal(Object.keys(S.loadSave().pets.growth).length, 61);
assert.equal(S.loadSave().pets.growth.pet_koala.xp, 200);

// 7. Data: every pet can be fed, housed and drawn from data
const petItems = R.ITEMS.filter((i) => i.slot === 'pet').map((i) => i.id);
assert.deepEqual(Object.keys(D.SPECIES).sort(), petItems.sort());
for (const [id, sp] of Object.entries(D.SPECIES)) {
  assert.ok(D.ROOM_ITEM_BY_ID.has(sp.spot), id);
  assert.ok(!sp.loves.includes(sp.avoids), id);
  assert.ok(sp.skills.every((k) => D.SKILLS.some((d) => d.id === k)), id);
  assert.ok(D.FOODS.some((f) => !f.material && f.cost <= 30 && C.tasteFor(id, f) === 'loved'), `${id} has a favourite she can buy`);
}
for (const f of P.NAMED_FUSIONS) assert.equal(C.speciesOf(f.id, { fused: [{ ...f, parents: f.parents }] }).loves.length > 0, true);

// 8. Every pet she can own has a picture where only its id is known (runs, dressed heroes), also self-made fusions
const { cosmeticArtUrl } = await import('../src/avatarArt.ts');
const { petFrame, PET_FRAMES, PET_STAGES } = await import('../src/pets/frames.ts');
const drawn = (id) => assert.ok(R.itemArtUrl(id) ?? cosmeticArtUrl(id), `${id} would be invisible in a run`);
save = fresh(1e6);
save.owned = [...petItems];
for (const a of petItems) {
  for (const b of petItems) {
    if (a >= b) continue;
    const { save: fusedSave, fused } = P.fusePets(save, a, b, 'coins');
    const worn = { ...fusedSave, equipped: { ...fusedSave.equipped, pet: fused.id } };
    drawn(R.computeLoadout(worn).petId);
    if (fused.id.includes('__')) assert.equal(cosmeticArtUrl(fused.id), P.petArtUrl(fused.id, fused), 'same picture everywhere');
  }
}
let chain = save;
for (const parent of ['pet_joey', 'pet_quokka', 'pet_koala', 'pet_mon_ember']) {
  const out = P.fusePets(chain, chain.pets.fused.at(-1)?.id ?? 'pet_mon_puff', parent, 'coins');
  chain = out.save;
  drawn(out.fused.id);
  assert.ok(P.petArtUrl(out.fused.id, out.fused));
}
// New drawings plugged into frames.ts are used in runs too, per stage
const babyRun = R.computeLoadout(withSkill('', 0, 0, 'pet_quokka'));
assert.deepEqual([babyRun.petId, cosmeticArtUrl(babyRun.petId), babyRun.petScale], ['pet_quokka@baby', petFrame('pet_quokka', 'baby', 'idle'), 0.7]);
// The first five keep their own picture awake; only their sleep is new
assert.deepEqual([petFrame('pet_koala', 'baby', 'idle'), R.computeLoadout(withSkill('toss', 0, 0)).petId], [null, 'pet_koala']);
const drawnFiles = [
  ...Object.values(PET_FRAMES).flatMap((files) => Object.values(files)),
  ...D.FOODS.map((f) => `assets/pencil/food/${f.id}.webp`),
  ...[...D.ROOM_ITEMS, ...D.PAINTS].map((i) => `assets/pencil/room/${i.id}.webp`),
  ...D.SCARVES.map((c) => `assets/pencil/pets/scarf-${c.slice(1)}.webp`),
];
for (const file of drawnFiles) assert.ok(existsSync(new URL(`../public/${file}`, import.meta.url)), file);
for (const key of Object.keys(PET_FRAMES)) assert.ok(PET_STAGES.includes(key.split('@')[1]), key);

console.log('pets check passed');
