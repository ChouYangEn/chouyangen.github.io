// Tiny Drive's road trip run: fuel clock, checkpoints, missions, combo score, garage and the device save (games/tiny-drive/run.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { Run, MISSIONS, MISSION_IDS, FUEL_START, FUEL_MAX, checkpointFuel, checkpointPts, comboMult, COMBO_T, PLACE_PTS, missionReward,
  cleanSave, defaultSave, fromLegacy, buyItem, PAINTS, PERKS } from '../games/tiny-drive/run.js';

const seq = (...xs) => { let i = 0; return () => xs[i++ % xs.length]; };
const withMissions = (ids, opts = {}) => {
  const r = new Run({ rand: () => 0, ...opts });
  r.active = ids.map(id => ({ id, target: MISSIONS[id].target(0), prog: 0, spoiled: false, doneT: 0 }));
  return r;
};

test('the fuel clock runs down while timed and ends the run once; free drive has none', () => {
  const r = new Run();
  assert.equal(r.fuel, FUEL_START);
  assert.equal(r.tick(FUEL_START - 1), false);
  assert.equal(r.tick(2), true, 'runs out');
  assert.equal(r.fuel, 0);
  assert.equal(r.tick(1), false, 'only once');
  r.addFuel(10); assert.equal(r.fuel, 0, 'an empty tank stays empty');
  const f = new Run({ timed: false });
  for (let k = 0; k < 100; k++) assert.equal(f.tick(5), false);
  f.setDist(900); assert.equal(f.score, 0, 'free drive scores nothing');
});

test('checkpoints add less fuel each time (never under 12 s), and the tank has a cap', () => {
  assert.deepEqual([0, 1, 5, 10, 30].map(checkpointFuel), [32, 30, 22, 12, 12]);
  const r = new Run({ startFuel: 90 });
  const c = r.checkpoint(0);
  assert.equal(c.fuel, 32); assert.equal(c.pts, checkpointPts(0));
  assert.equal(r.fuel, FUEL_MAX);
  assert.equal(r.cps, 1);
});

test('combo: each style move multiplies the next, the chain breaks after a quiet spell', () => {
  const r = new Run();
  assert.equal(r.addStyle(100), 100);
  assert.equal(r.addStyle(100), 110);
  assert.equal(r.addStyle(100), 120);
  assert.equal(r.bestCombo, 3);
  assert.equal(r.mult, comboMult(3));
  r.tick(COMBO_T + 0.1);
  assert.equal(r.combo, 0);
  assert.equal(r.addStyle(100), 100);
  assert.equal(comboMult(999), 3, 'capped at x3');
});

test('missions: counting, streaks that reset, a best single drift, and clean checkpoints', () => {
  const r = withMissions(['wood', 'noCone', 'drift']);
  r.event('wood', 5); assert.equal(r.active[0].prog, 5);
  const fin = r.event('wood');
  assert.equal(fin.length, 1); assert.equal(fin[0].id, 'wood');
  assert.notEqual(r.active[0].id, 'wood', 'a new mission takes its place');
  r.event('dist', 250); r.event('cone'); assert.equal(r.active[1].prog, 0, 'a cone breaks the streak');
  r.event('drift', 1.2); r.event('drift', 0.8); assert.equal(r.active[2].prog, 1.2, 'the longest drift counts');
  const c = withMissions(['clean', 'rings', 'stars']);
  c.event('hurt'); c.checkpoint(0); assert.equal(c.active[0].prog, 0, 'hurt on the way: this checkpoint does not count');
  const out = c.checkpoint(1).done;
  assert.equal(out.length, 1, 'the next clean one does');
});

test('a finished mission pays points, fuel and coins, and the next ones get harder', () => {
  const r = withMissions(['stars', 'rings', 'pads']);
  r.fuel = 20;
  r.event('star', 2);
  assert.equal(r.missionPts, missionReward(0).pts);
  assert.equal(r.fuel, 20 + missionReward(0).fuel);
  assert.equal(r.missionCoins, missionReward(0).coins);
  assert.equal(r.done, 1);
  const next = r.active[0];
  assert.equal(next.target, MISSIONS[next.id].target(1));
  assert.ok(!['rings', 'pads', 'stars'].includes(next.id), 'no duplicate and not the one just done');
});

test('missions that need a farther road are not offered at the start', () => {
  for (let k = 0; k < 50; k++) {
    const r = new Run({ rand: Math.random });
    for (const m of r.active) assert.ok(!MISSIONS[m.id].minDist, m.id);
    assert.equal(new Set(r.active.map(m => m.id)).size, 3);
  }
  assert.ok(MISSION_IDS.length >= 10);
});

test('the same draws give the same missions (the daily run)', () => {
  const a = new Run({ rand: seq(0.1, 0.5, 0.9, 0.3) }), b = new Run({ rand: seq(0.1, 0.5, 0.9, 0.3) });
  assert.deepEqual(a.active.map(m => m.id), b.active.map(m => m.id));
});

test('score = distance + checkpoints + missions + style + materials + new places', () => {
  const r = withMissions(['wood', 'stone', 'rings']);
  r.setDist(812.4); r.setDist(500);
  r.checkpoint(0); r.checkpoint(1);
  r.addStyle(50);
  r.material(); r.material();
  assert.equal(r.place(0), false, 'the meadow is where you start');
  assert.equal(r.place(3), true); assert.equal(r.place(3), false);
  const want = 812 + checkpointPts(0) + checkpointPts(1) + 50 + 10 + PLACE_PTS;
  assert.equal(r.score, want);
  assert.equal(r.breakdown().reduce((s, [, v]) => s + v, 0), want);
  assert.equal(r.coins, Math.floor(want / 100));
});

test('the device save: odd data becomes the default, the old save carries the tutorial and the best over', () => {
  assert.deepEqual(cleanSave(null), defaultSave());
  assert.deepEqual(cleanSave([1, 2]), defaultSave());
  const s = cleanSave({ tut: 1, coins: 55.7, bestScore: -3, paint: 4, paints: 1, perks: [9, 'x'], places: 1e12, runs: Infinity });
  assert.equal(s.tut, 1); assert.equal(s.coins, 55); assert.equal(s.bestScore, 0); assert.equal(s.runs, 0);
  assert.equal(s.paint, 0, 'a paint you do not own is not worn');
  assert.deepEqual(s.perks, [0, 0]);
  assert.equal(s.places, 1);
  const old = fromLegacy({ tut: 1, bestDist: 812, bestScore: 2400, runs: 7, coins: 9999 });
  assert.deepEqual([old.tut, old.bestDist, old.bestScore, old.runs, old.coins], [1, 812, 2400, 7, 0]);
});

test('the garage: paint and perks cost coins, owned paint is free to wear, perks stop at their top level', () => {
  let s = { ...defaultSave(), coins: 100 };
  assert.equal(buyItem(s, 'paint', 6), null, 'too dear');
  s = buyItem(s, 'paint', 1);
  assert.equal(s.coins, 100 - PAINTS[1].cost); assert.equal(s.paint, 1); assert.ok(s.paints & 2);
  s = buyItem(s, 'paint', 0); assert.equal(s.paint, 0); assert.equal(s.coins, 100 - PAINTS[1].cost);
  s = { ...s, coins: 1000 };
  for (let k = 0; k < PERKS[0].max; k++) s = buyItem(s, 'perk', 0);
  assert.equal(s.perks[0], PERKS[0].max);
  assert.equal(buyItem(s, 'perk', 0), null);
  assert.equal(s.coins, 1000 - PERKS[0].cost.reduce((a, b) => a + b, 0));
});
