// Sprout Crew's colony mode: the endless world is the same for the same seed, traits open up terrain, and saves are read safely.
import test from 'node:test';
import assert from 'node:assert/strict';
import { World, K, F, CS, TUT_I0, TUT_J0, features } from '../games/sprout-crew/src/world.js';
import { plan, capsOf, canStand, MAX_E } from '../games/sprout-crew/src/plan.js';
import { readSave, cleanSave, SAVE_VERSION } from '../games/sprout-crew/src/save.js';
import { ck } from '../games/sprout-crew/src/util.js';

const revealAround = (w, r) => { for (let cj = -r; cj < r; cj++) for (let ci = -r; ci < r; ci++) w.chunk(ci, cj).revealed = true; };
const snapshot = (w, ci, cj) => { const ch = w.chunk(ci, cj); return [Array.from(ch.kind), Array.from(ch.lvl), [...ch.nodes.values()].map(n => `${n.i},${n.j},${n.type}`)]; };

test('the same seed grows the same world, in whatever order its chunks are visited', () => {
  const a = new World('colony', 4242), b = new World('colony', 4242), c = new World('colony', 4243);
  const far = [[5, -3], [-7, 2], [0, 0], [12, 12]];
  for (const [ci, cj] of far) a.chunk(ci, cj);
  for (const [ci, cj] of far.slice().reverse()) b.chunk(ci, cj);
  for (const [ci, cj] of far) assert.deepEqual(snapshot(a, ci, cj), snapshot(b, ci, cj), `chunk ${ci},${cj}`);
  assert.notDeepEqual(snapshot(a, 0, 0)[0], snapshot(c, 0, 0)[0], 'another seed, another world');
  assert.equal(a.chunk(1, 1).kind.length, CS * CS);
});

test('every colony has a safe home, a sea island, a peak and a lava field', () => {
  for (const seed of [1, 777, 4242, 3341992125]) {
    const w = new World('colony', seed), f = features(seed);
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) assert.ok(![K.WATER, K.LAVA].includes(w.kind(i, j)), `seed ${seed}: dry land at home (${i},${j})`);
    assert.equal(w.kind(f.island[0], f.island[1]), K.SAND, `seed ${seed}: island`);
    assert.ok(w.lvl(f.peak[0], f.peak[1]) >= 6, `seed ${seed}: peak`);
    assert.ok([K.LAVA, K.BASALT].includes(w.kind(f.lava[0], f.lava[1])), `seed ${seed}: lava field`);
  }
});

test('traits open up terrain: swimmers reach the island, climbers the peak, fire-proof sprouts walk on lava', () => {
  const w = new World('colony', 12345);
  revealAround(w, 4);
  const home = ck(1, 0), f = w.feat, isl = ck(f.island[0], f.island[1]), peak = ck(f.peak[0], f.peak[1]);
  const plain = capsOf([], w, false), swim = capsOf(['swim'], w, false), climb = capsOf(['climb'], w, false), fire = capsOf(['fire'], w, false);
  const toIsland = plan(w, plain, home, isl, 'mix', 0.06);
  assert.ok(!toIsland || toIsland.energy > MAX_E, 'a plain sprout cannot get to the island on one leaf charge');
  const swimIsland = plan(w, swim, home, isl, 'mix', 0.06);
  assert.ok(swimIsland && swimIsland.energy <= MAX_E, 'a swimmer can');
  assert.equal(plan(w, plain, home, peak, 'mix', 0.06), null, 'a plain sprout cannot climb the peak');
  assert.ok(plan(w, climb, home, peak, 'mix', 0.06), 'a climber can');
  // a lava tile: only fire-proof sprouts stand on it
  let lava = null;
  for (let r = 0; r < 12 && !lava; r++) for (let dz = -r; dz <= r && !lava; dz++) for (let dx = -r; dx <= r && !lava; dx++) {
    const i = f.lava[0] + dx, j = f.lava[1] + dz; w.chunk(Math.floor(i / CS), Math.floor(j / CS)).revealed = true;
    if (w.kind(i, j) === K.LAVA) lava = [i, j];
  }
  assert.ok(lava, 'the lava field has lava');
  const fl = w.flags(lava[0], lava[1]);
  assert.ok(fl & F.LAVA);
  assert.equal(canStand(fl, plain), false);
  assert.equal(canStand(fl, fire), true);
});

test('the tutorial garden is still the original 2-minute round', () => {
  const w = new World('tut');
  const pad = ck(3 + TUT_I0, 4 + TUT_J0), island = ck(10 + TUT_I0, 6 + TUT_J0);
  const cp = capsOf([], w, false);
  assert.equal(plan(w, cp, pad, island, 'walk', 0.06), null, 'the pond island needs a glide');
  const p = plan(w, cp, pad, island, 'mix', 0.06);
  assert.ok(p && p.modes.includes(1) && p.energy <= MAX_E);
  let seeds = 0; for (const ch of w.chunks.values()) for (const n of ch.nodes.values()) if (n.type === 'tseed') seeds++;
  assert.equal(seeds, 12);
});

const goodSave = () => ({
  v: SAVE_VERSION, seed: 99, at: 1, time: 300, day: 2, dayT: 40, night: false,
  res: { seed: 5, wood: 3, stone: 0, pearl: 0, crystal: 0, ember: 0 }, seen: { seed: true, wood: true },
  stats: { got: { seed: 4, wood: 3 }, spawned: 1, upgrades: 1, nights: 1, built: { bridge: 1 }, kills: 2, lost: 0, reached: 0 },
  hut: { level: 2, hp: 100 }, missions: { next: 4, gen: 0, done: 3, active: [{ kind: 'bring', res: 'wood', n: 5, base: 2, reward: { seed: 4 } }] },
  tips: ['colony'], units: [{ k: 0, t: ['swim'], x: 1.5, z: 0.5, hp: 10, en: 80 }], mods: [[3, 4, 'bridge']], nodes: [[2, 2, 0, 400]],
  revealed: [[0, 0], [-1, 0]], cam: [1, 2], gardenT: 0,
});

test('a save round-trips, and anything odd in it is dropped or clamped instead of crashing', () => {
  const ok = readSave(JSON.stringify(goodSave()));
  assert.equal(ok.ok, true);
  assert.equal(ok.data.seed, 99); assert.deepEqual(ok.data.units[0].t, ['swim']); assert.deepEqual(ok.data.mods, [[3, 4, 'bridge']]);
  assert.deepEqual(readSave(null), { ok: false, reason: 'none' });
  for (const bad of ['{', 'null', '[]', '"x"', JSON.stringify({ ...goodSave(), v: 2 }), JSON.stringify({ ...goodSave(), seed: 'x' }), JSON.stringify({ ...goodSave(), revealed: [] }), 'x'.repeat(700000)])
    assert.deepEqual(readSave(bad), { ok: false, reason: 'corrupt' }, bad.slice(0, 40));
  const odd = cleanSave({
    ...goodSave(), res: { seed: -5, wood: 'lots', stone: 1e99 }, hut: { level: 9, hp: 'x' }, day: -3,
    units: [{ x: Infinity, z: 0 }, { k: 2, t: ['laser', 'fly', 'fly', 'swim'], x: 2.5, z: 1.5, hp: -4 }, ...Array(20).fill({ x: 0, z: 0 })],
    missions: { active: [{ kind: 'nope' }, { kind: 'kills', n: 3 }, { kind: 'bring', res: 'gold' }, { kind: 'reach' }] },
    mods: [[1, 1, 'castle'], [2, 2, 'lantern']], tips: ['ok', '<script>'], revealed: [[0, 0], [1, 'a']],
  });
  assert.deepEqual(odd.res, { seed: 0, wood: 0, stone: 1e7, pearl: 0, crystal: 0, ember: 0 });
  assert.equal(odd.hut.level, 3); assert.equal(odd.day, 1);
  assert.ok(odd.units.length <= 12); assert.deepEqual(odd.units[0].t, ['fly']); assert.equal(odd.units[0].hp, 0.5);
  assert.deepEqual(odd.missions.active.map(m => m.kind), ['kills']);
  assert.deepEqual(odd.mods, [[2, 2, 'lantern']]); assert.deepEqual(odd.tips, ['ok']); assert.deepEqual(odd.revealed, [[0, 0]]);
});
