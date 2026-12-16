// Castle Realm: the map grows the same from a seed, paths and the enemy's distance field behave, waves grow, the economy and
// building rules hold, a wave can be beaten headless, a camp can be conquered, and saves stay small and are read safely.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GameMap, reachable } from '../games/castle-realm/src/map.js';
import { MAP, T, N, UNITS, BUILDINGS, START_RES, waveGap } from '../games/castle-realm/src/defs.js';
import { astar, distField, downhill } from '../games/castle-realm/src/path.js';
import { waveDef, waveBudget, edgeCell, campGuards } from '../games/castle-realm/src/waves.js';
import * as S from '../games/castle-realm/src/sim.js';
import { snapshot, cleanSave, fogPack, fogUnpack, seal, unseal } from '../games/castle-realm/src/save.js';

const idx = (i, j) => j * MAP + i;
const run = (sec, each) => { for (let k = 0; k < sec * 20; k++) { S.step(0.05); if (each) each(k); S.G.ev.length = 0; } };
const nearestNode = (G, kind) => {
  const [si, sj] = G.map.start; let best = -1, bd = 1e9;
  for (let c = 0; c < MAP * MAP; c++) if (G.map.res[c] === kind) { const d = Math.hypot(c % MAP - si, ((c / MAP) | 0) - sj); if (d < bd) { bd = d; best = c; } }
  return [best, bd];
};
const spotFor = (kind, r0 = 3) => {
  const [si, sj] = S.G.map.start;
  for (let r = r0; r < 16; r++) for (let a = 0; a < 24; a++) {
    const i = Math.round(si + Math.cos(a / 24 * Math.PI * 2) * r) - 1, j = Math.round(sj + Math.sin(a / 24 * Math.PI * 2) * r) - 1;
    if (!S.placeProblem(kind, i, j)) return [i, j];
  }
  return null;
};

test('the same seed grows the same map; another seed another one', () => {
  const a = new GameMap(4242), b = new GameMap(4242), c = new GameMap(4243);
  assert.deepEqual(Array.from(a.ter), Array.from(b.ter));
  assert.deepEqual(Array.from(a.res), Array.from(b.res));
  assert.deepEqual(a.camps, b.camps);
  assert.notDeepEqual(Array.from(a.res), Array.from(c.res));
});

test('every map has a safe home with wood, food, stone and gold nearby, and camps you can walk to', () => {
  for (const seed of [1, 99, 4242, 123456789, 3000000000]) {
    const m = new GameMap(seed), [si, sj] = m.start;
    for (let j = sj - 4; j <= sj + 4; j++) for (let i = si - 4; i <= si + 4; i++) assert.ok(m.free(idx(i, j)), `seed ${seed}: open ground at home`);
    for (const kind of [N.TREE, N.BERRY, N.STONE, N.GOLD]) {
      let d = 1e9; for (let c = 0; c < MAP * MAP; c++) if (m.res[c] === kind) d = Math.min(d, Math.hypot(c % MAP - si, ((c / MAP) | 0) - sj));
      assert.ok(d < 19, `seed ${seed}: node ${kind} within reach (${d.toFixed(1)})`);
    }
    assert.ok(m.camps.length >= 10, `seed ${seed}: camps (${m.camps.length})`);
    const seen = reachable(m);
    for (const cp of m.camps) assert.ok(seen[idx(cp.i + 1, cp.j + 3)] || seen[idx(cp.i + 1, cp.j - 1)] || seen[idx(cp.i - 1, cp.j + 1)] || seen[idx(cp.i + 3, cp.j + 1)], `seed ${seed}: camp at ${cp.i},${cp.j} reachable`);
    const tiers = m.camps.map(c => c.tier);
    assert.ok(tiers[0] <= tiers[tiers.length - 1], 'tougher camps lie farther out');
  }
});

test('A* goes around water and never cuts a blocked corner; the distance field leads to buildings', () => {
  const pass = new Uint8Array(MAP * MAP).fill(1);
  for (let j = 10; j < 30; j++) pass[idx(20, j)] = 0;      // a wall with a gap at the bottom
  const p = astar(c => pass[c] === 1, idx(15, 20), c => c === idx(25, 20), 25.5, 20.5);
  assert.ok(p && p[p.length - 1] === idx(25, 20));
  assert.ok(p.every(c => pass[c]), 'walks only on open cells');
  for (let k = 1; k < p.length; k++) {
    const a = p[k - 1], b = p[k], di = b % MAP - a % MAP, dj = ((b / MAP) | 0) - ((a / MAP) | 0);
    if (di && dj) assert.ok(pass[a + di] && pass[a + dj * MAP], 'no corner cutting');
  }
  const part = astar(c => pass[c] === 1 && c !== idx(1, 1), idx(0, 0), c => c === idx(1, 1), 1.5, 1.5, 500);
  assert.ok(part && !part.includes(idx(1, 1)), 'an unreachable goal gives a path toward it, never into it');
  const f = distField(c => pass[c] === 1, [idx(40, 40)]);
  assert.equal(f[idx(40, 40)], 0);
  let c = idx(10, 20), steps = 0;
  while (f[c] > 0 && steps++ < 200) c = downhill(f, c);
  assert.equal(c, idx(40, 40), 'walking downhill arrives');
});

test('waves grow without end, bring a chief every fifth wave and enter from the map edge', () => {
  let last = 0;
  for (let n = 1; n <= 40; n++) {
    const b = waveBudget(n); assert.ok(b > last, 'budget grows'); last = b;
    const w = waveDef(77, n), units = w.groups.flatMap(g => g.units);
    assert.deepEqual(w, waveDef(77, n), 'the same every time');
    assert.equal(w.boss, n % 5 === 0); assert.equal(units.includes('chief'), n % 5 === 0);
    assert.ok(units.every(u => UNITS[u] && UNITS[u].side === 1));
    if (n < 4) assert.ok(!units.includes('bat') && !units.includes('brute') && !units.includes('ram'), 'early waves are gentle');
    for (const g of w.groups) { const [i, j] = edgeCell(g.side, g.at); assert.ok(i >= 0 && j >= 0 && i < MAP && j < MAP && Math.min(i, j, MAP - 1 - i, MAP - 1 - j) <= 2); }
  }
  assert.ok(waveDef(77, 30).groups.flatMap(g => g.units).length > 3 * waveDef(77, 3).groups.flatMap(g => g.units).length);
  assert.ok(waveGap(1) > waveGap(20) && waveGap(100) >= 90);
  assert.ok(campGuards(5, 1).length > campGuards(1, 1).length);
});

test('workers gather and bring resources home; houses add room; training needs room and the price', () => {
  const G = S.newGame(2024);
  assert.deepEqual(G.res, START_RES);
  const ws = G.units.filter(u => u.kind === 'worker');
  S.cmdGather(ws.slice(0, 3), nearestNode(G, N.TREE)[0]);
  S.cmdGather(ws.slice(3), nearestNode(G, N.BERRY)[0]);
  run(60);
  assert.ok(G.stats.got.wood >= 60, `wood came in (${G.stats.got.wood})`);
  assert.ok(G.stats.got.food >= 30, `food came in (${G.stats.got.food})`);
  const cap = S.popCap();
  const house = S.place('house', ...spotFor('house'));
  assert.ok(house && !house.done);
  run(40);
  assert.ok(house.done, 'workers built it');
  assert.equal(S.popCap(), cap + BUILDINGS.house.pop);
  const hall = G.buildings.find(b => b.kind === 'hall');
  G.res.food = 0;
  assert.equal(S.train(hall, 'worker'), 'cost');
  assert.equal(S.train(hall, 'soldier'), 'no', 'a hall does not train soldiers');
  G.res.food = 1000;
  for (let k = 0; k < 6; k++) S.train(hall, 'worker');
  assert.equal(S.train(hall, 'worker'), 'full');
  const before = G.units.length;
  run(70);
  assert.ok(G.units.length >= before + 6, 'six workers came out');
  assert.ok(S.popUsed() <= S.popCap(), 'never past the room there is');
});

test('placing: not in the fog, on water, on top of things or by a camp; later eras unlock buildings', () => {
  const G = S.newGame(5);
  const [si, sj] = G.map.start;
  assert.equal(S.placeProblem('house', si - 1, sj - 1), 'blocked', 'the hall is there');
  assert.equal(S.placeProblem('house', 2, 2), 'fog');
  assert.equal(S.placeProblem('stable', si + 4, sj + 4), 'era');
  G.res.wood = 0; assert.equal(S.placeProblem('house', si + 3, sj + 3), 'cost');
  G.res.wood = 999;
  let wet = -1; for (let c = 0; c < MAP * MAP && wet < 0; c++) if (G.map.ter[c] === T.WATER) wet = c;
  G.explored.fill(1);
  if (wet >= 0) assert.equal(S.placeProblem('tower', wet % MAP, (wet / MAP) | 0), 'blocked');
  const cp = G.map.camps[0];
  let byCamp = null;
  for (let j = cp.j - 3; j <= cp.j + 5 && !byCamp; j++) for (let i = cp.i - 3; i <= cp.i + 5 && !byCamp; i++) if (G.map.free(idx(i, j))) byCamp = [i, j];
  assert.equal(S.placeProblem('tower', ...byCamp), 'camp');
  assert.equal(S.placeLine('wall', si + 4, sj - 3, si + 4, sj + 3), 7, 'a wall line of seven pieces');
});

test('a first wave is beaten by towers and soldiers, headless, and scores', () => {
  const G = S.newGame(31337);
  Object.assign(G.res, { food: 3000, wood: 3000, stone: 3000, gold: 3000 });
  const ws = G.units.filter(u => u.kind === 'worker');
  const bar = S.place('barracks', ...spotFor('barracks', 4), ws.slice(0, 3));
  for (const r of [3, 4, 5]) S.place('tower', ...spotFor('tower', r));
  run(40);
  assert.ok(bar.done);
  for (let k = 0; k < 6; k++) S.train(bar, 'soldier');
  G.wave.next = 120;
  let waved = false;
  run(400, () => { if (G.ev.some(e => e.t === 'wave')) waved = true; });
  assert.ok(waved && G.wave.n >= 1, 'a wave came');
  assert.ok(G.wave.cleared >= 1, `and was beaten (kills ${G.stats.kills})`);
  assert.ok(!G.over, 'the hall stands');
  assert.ok(G.score > 0);
});

test('a camp that falls gives loot and becomes our outpost', () => {
  const G = S.newGame(8080);
  const camp = G.buildings.find(b => b.kind === 'camp');
  const gold = G.res.gold;
  S.internals.hurt(camp, 1e6, G.units[0]);
  run(1);
  assert.equal(G.stats.camps, 1);
  assert.ok(G.res.gold > gold);
  const out = G.buildings.find(b => b.kind === 'outpost');
  assert.ok(out && out.side === 0 && out.done);
  assert.ok(!G.buildings.includes(camp));
});

test('a long game saves under 64 KB, loads back the same, and junk saves are refused or cleaned', () => {
  const G = S.newGame(99);
  G.res.food = G.res.gold = G.res.wood = 9999;
  const hall = G.buildings.find(b => b.kind === 'hall');
  const ws = G.units.filter(u => u.kind === 'worker');
  S.cmdGather(ws, nearestNode(G, N.TREE)[0]);
  for (let k = 0; k < 4; k++) S.place('house', ...spotFor('house'));
  run(120, k => { if (k % 200 === 0) S.train(hall, 'worker'); });
  // a crowd: 180 soldiers and 80 enemies on the map
  for (let k = 0; k < 180; k++) S.addUnit('soldier', 0, 60 + (k % 20), 60 + Math.floor(k / 20));
  for (let k = 0; k < 80; k++) { const u = S.addUnit('grunt', 1, 20 + (k % 10), 20 + Math.floor(k / 10)); if (u) u.wave = 3; }
  G.explored.fill(1, 0, MAP * 90);
  const snap = snapshot(G, [80, 80, 30]);
  const text = JSON.stringify({ v: 1, at: 0, data: snap });
  assert.ok(text.length < 65536, `save is ${text.length} bytes`);
  const clean = cleanSave(JSON.parse(JSON.stringify(snap)));
  assert.ok(clean);
  const res = { ...G.res }, units = G.units.length, buildings = G.buildings.length, amt = G.map.amt.slice(), explored = G.explored.slice(), time = G.time;
  const G2 = S.loadGame(clean);
  assert.ok(G2);
  for (const r of Object.keys(res)) assert.equal(G2.res[r], Math.floor(res[r]));
  assert.equal(G2.units.length, units);
  assert.equal(G2.buildings.length, buildings);
  assert.deepEqual(Array.from(G2.map.amt), Array.from(amt), 'used-up nodes stay used up');
  assert.deepEqual(Array.from(G2.explored), Array.from(explored));
  assert.ok(Math.abs(G2.time - time) < 0.1);
  run(2);   // and it runs
  // junk
  for (const bad of [null, 1, 'x', [], {}, { v: 2, seed: 1 }, { v: 1, seed: -1 }, { v: 1, seed: 5, b: [] }, { v: 1, seed: 5, b: [[0, 0, 300, 300, 10, 1000]] }]) assert.equal(cleanSave(bad), null, JSON.stringify(bad));
  const odd = JSON.parse(JSON.stringify(snap));
  odd.b.push([...odd.b[0]]);                       // a second hall on the same cells
  odd.u.push([0, 0, 'x', 5, 10], [99, 0, 5, 5, 10], [5, 0, 5, 5, 10]);   // bad numbers, a bad kind, an enemy kind on our side
  odd.res = [-5, 1e12, 'a', 3]; odd.fog = 'zz,zz'; odd.research = ['blades', 'nope'];
  const c2 = cleanSave(odd);
  assert.equal(c2.b.filter(Boolean).length, snap.b.length, 'the overlapping copy is dropped');
  assert.equal(c2.u.length, snap.u.length);
  assert.deepEqual(c2.res, { food: 0, wood: 1e7, stone: 0, gold: 3 });
  assert.equal(c2.fog, null);
  assert.deepEqual(c2.research, { blades: true });
  const a = new Uint8Array(MAP * MAP); a.fill(1, 100, 900); a.fill(1, 25000);
  assert.deepEqual(Array.from(fogUnpack(fogPack(a))), Array.from(a));
});

test('a sealed save tells an untouched game from an edited or test one (the score is only kept for untouched ones)', () => {
  const G = S.newGame(3);
  const box = JSON.parse(JSON.stringify(seal(snapshot(G))));
  assert.equal(unseal(box).honest, true);
  const edited = JSON.parse(JSON.stringify(box)); edited.s.res[3] = 99999;
  assert.equal(unseal(edited).honest, false, 'more gold typed into storage');
  assert.ok(cleanSave(unseal(edited).snap), 'an edited save still loads');
  assert.equal(unseal(JSON.parse(JSON.stringify(seal(snapshot(G), false)))).honest, false, 'a test game stays marked after saving again');
  assert.equal(unseal({ s: box.s, h: box.h }).honest, false);
  assert.equal(unseal(null), null); assert.equal(unseal({ h: 'x' }), null);
});

test('workers whose castle is boxed in by other buildings still bring their load home', () => {
  const G = S.newGame(77);
  const [si, sj] = G.map.start;
  G.res.wood = 9999;
  // houses all around the castle, touching it, with no gap
  for (const [i, j] of [[si - 3, sj - 3], [si - 1, sj - 3], [si + 1, sj - 3], [si + 2, sj - 1], [si + 2, sj + 1], [si - 3, sj - 1], [si - 3, sj + 1], [si - 1, sj + 2], [si + 1, sj + 2]]) {
    const b = S.addBuilding('house', 0, i, j, true); assert.ok(b);
  }
  const ws = G.units.filter(u => u.kind === 'worker');
  S.cmdGather(ws, nearestNode(G, N.TREE)[0]);
  run(90);
  assert.ok(G.stats.got.wood > 20, `wood still came in (${G.stats.got.wood})`);
});

test('the rules modules stay free of the page and the network', () => {
  for (const f of ['defs', 'map', 'path', 'waves', 'sim', 'save', 'util']) {
    const src = readFileSync(new URL(`../games/castle-realm/src/${f}.js`, import.meta.url), 'utf8').replace(/^\s*\/\/.*$/gm, '');
    assert.doesNotMatch(src, /\bdocument\b|\bwindow\b|fetch\(|localStorage|XMLHttpRequest/, f);
  }
});
