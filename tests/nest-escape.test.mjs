// Nest Escape (games/nest-escape): the chambers are well formed, the bugs the audit found stay fixed, the two-player pieces work,
// and the progress save is checked on load. The full solvability audit (every chamber × every ingredient / pair) is slow: solo about
// 10 minutes, the two-player chambers about 1.5 hours on one core (1–15 minutes per pair and chamber):
//   NEST_AUDIT=1 node --test tests/nest-escape.test.mjs          (both)      NEST_AUDIT=solo / NEST_AUDIT=duo   (one of them)
//   NEST_AUDIT_LV=3 limits it to one chamber (1-based).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadNestRules } from './nest-escape-rules.mjs';

const R = loadNestRules();
const html = readFileSync(new URL('../games/nest-escape/index.html', import.meta.url), 'utf8');
const IDLE = { left: false, right: false, jump: false, down: false, toss: false };
const run = (G, n, inp) => { for (let k = 0; k < n && G.phase === 'play'; k++) R.tick(G, typeof inp === 'function' ? inp(k) : inp); };
const solo = (lv, char) => R.buildState(R.LEVELS[lv], { chars: [char], lives: 3, score: 0, crumbRun: 0 });
const duo = (lv, chars) => R.buildState(R.DUO_LEVELS[lv], { chars, lives: 5, score: 0, crumbRun: 0 });
const place = (p, x, feet) => { p.x = x; p.y = feet + R.pHH(p) + .002; p.vx = p.vy = 0; };
const quiet = G => G.ents = G.ents.filter(e => e.kind === 'beetle');

test('every chamber is a rectangle with one start and one exit; two-player chambers wire every plate to something', () => {
  for (const def of [...R.LEVELS, ...R.DUO_LEVELS]) {
    const w = def.map[0].length;
    assert.ok(def.map.every(r => r.length === w), `${def.id}: rows are ${w} wide`);
    const all = def.map.join('');
    assert.equal(all.split('S').length - 1, 1, `${def.id}: one start`);
    assert.equal(all.split('E').length - 1, 1, `${def.id}: one exit`);
    assert.ok(def.map[0].split('').every(c => c === '#') && def.map.at(-1).split('').every(c => c === '#'), `${def.id}: closed top and bottom`);
    const G = R.buildState(def, { chars: def.duo ? ['egg', 'tofu'] : ['egg'], lives: 3, score: 0, crumbRun: 0 });
    if (!def.duo) { assert.equal(G.plates.length, 0); continue; }
    for (const pl of G.plates) {
      const gates = G.dyn.filter(k => G.gateCh[k] === pl.ch).length, fans = G.fans.filter(f => f.ch === pl.ch).length, lifts = G.lifts.filter(L => L.ch === pl.ch).length;
      assert.ok(gates + fans + lifts > 0, `${def.id}: plate ${pl.ch} does something`);
    }
    assert.ok(G.plates.length >= 2, `${def.id}: needs both players (at least two plates)`);
  }
});

test('regression: the egg rolled to the edge of a root curtain jumps up instead of sinking into the floor and out of the world', () => {
  const G = solo(0, 'egg'); quiet(G);
  const p = G.ps[0];
  p.x = 44.297044; p.y = 4.2001; p.roll = true; p.ground = true; p.vx = -.37; p.face = -1;   // the spot the audit found (root at column 43)
  run(G, 1, { ...IDLE, jump: true });
  assert.ok(p.y >= 4.2 - 1e-3, `not pushed down (y ${p.y})`);
  run(G, 120, { ...IDLE, left: true });
  assert.ok(p.y > 3.9 && p.x > 30 && p.x < 50, `still standing in the tunnel (${p.x.toFixed(2)}, ${p.y.toFixed(2)})`);
  assert.ok(!R.bodyHits(G, p.x, p.y, p.hw, R.pHH(p)), 'not inside a wall');
});

test('regression: anything that falls into a cellar pool can swim out onto the twigs', () => {
  for (const char of ['egg', 'cabbage', 'mushroom']) {
    const G = solo(3, char); quiet(G);
    const p = G.ps[0]; place(p, 24.5, 4);   // under the surface, between twigs
    run(G, 240, IDLE);                      // float up
    assert.ok(p.water, `${char} floats`);
    let out = false;
    for (let k = 0; k < 6 && !out; k++) { run(G, 90, j => ({ ...IDLE, right: true, jump: j < 40 })); out = !p.water && p.ground && p.y > 8; }
    assert.ok(out, `${char} climbs out (${p.x.toFixed(1)}, ${p.y.toFixed(1)})`);
  }
});

test('regression: the cabbage blown up the fungus garden vent comes back down', () => {
  const G = solo(2, 'cabbage'); quiet(G);
  const v = G.vents[0], p = G.ps[0];
  place(p, v.i + .5, v.j);
  let top = 0, low = 99;
  run(G, 120 * 12, k => { top = Math.max(top, p.y); if (k > 600) low = Math.min(low, p.y); return IDLE; });
  assert.ok(top > v.j + 6, 'the vent still lifts it high (to the star)');
  assert.ok(low < v.j + 1.5 && !p.dead, `and it lands at the bottom again (lowest ${low.toFixed(1)})`);
});

test('back to the flag: everyone returns to the last flag without losing a life', () => {
  const G = duo(0, ['egg', 'tofu']); quiet(G);
  run(G, 200, [{ ...IDLE, right: true }, { ...IDLE, right: true }]);
  const lives = G.lives;
  R.restartFromFlag(G);
  assert.equal(G.lives, lives);
  assert.ok(G.ps.every(p => Math.abs(p.x - G.start.x) < 1 && !p.dead), 'both back at the start');
});

test('two players: a plate opens its gate only while held, and the gate does not close on someone in it', () => {
  const G = duo(0, ['egg', 'cabbage']); quiet(G);
  const [a, b] = G.ps, gate = G.dyn.find(k => G.gateCh[k] === 1), gi = gate % G.W, pl = G.plates[0];
  run(G, 10, [IDLE, IDLE]);
  assert.equal(G.grid[gate], R.T.GATE, 'closed');
  place(a, pl.i + .5, pl.j); run(G, 10, [IDLE, IDLE]);
  assert.equal(G.grid[gate], R.T.GATE_OPEN, 'open while P1 stands on the plate');
  place(b, gi + .5, pl.j); place(a, pl.i - 2.5, pl.j); run(G, 10, [IDLE, IDLE]);
  assert.equal(G.grid[gate], R.T.GATE_OPEN, 'stays open while P2 is inside it');
  place(b, gi + 4.5, pl.j); run(G, 10, [IDLE, IDLE]);
  assert.equal(G.grid[gate], R.T.GATE, 'closes again');
});

test('two players: the exit needs both; one stands on the other; a lift carries its rider up', () => {
  let G = duo(0, ['egg', 'tofu']); quiet(G);
  const [a, b] = G.ps;
  place(a, G.exit.x, G.exit.y); run(G, 5, [IDLE, IDLE]);
  assert.ok(a.home && G.phase === 'play', 'one player home is not enough');
  run(G, 30, [{ ...IDLE, left: true }, IDLE]);
  assert.ok(!a.home && a.x < G.exit.x - .6, '← steps back out (so nobody is left behind a gate)');
  place(a, G.exit.x, G.exit.y); run(G, 5, [IDLE, IDLE]);
  place(b, G.exit.x, G.exit.y); run(G, 5, [IDLE, IDLE]);
  assert.equal(G.phase, 'clear', 'both home clears the chamber');

  G = duo(0, ['egg', 'tofu']); quiet(G);
  place(G.ps[0], 6.5, 2); place(G.ps[1], 6.5, 3.5);
  run(G, 60, [IDLE, IDLE]);
  assert.ok(Math.abs(G.ps[1].y - R.pHH(G.ps[1]) - (G.ps[0].y + R.pHH(G.ps[0]))) < .05 && G.ps[1].ground, 'the tofu stands on the egg');

  G = duo(1, ['mushroom', 'cabbage']); quiet(G);
  const L = G.lifts[0], pl = G.plates.find(p => p.ch === L.ch);
  place(G.ps[0], pl.i + .5, pl.j); place(G.ps[1], (L.x0 + L.x1) / 2, L.y0);
  run(G, 120 * 5, [IDLE, IDLE]);
  assert.ok(Math.abs(L.y - L.y1) < 1e-6, 'the lift is up');
  assert.ok(G.ps[1].ground && Math.abs(G.ps[1].y - R.pHH(G.ps[1]) - L.y1) < .05, 'with its rider on it');
});

test('two players: neither walks more than DUO_SEP away from the other; the two-plate gate stays open once both pressed', () => {
  let G = duo(0, ['egg', 'mushroom']); quiet(G);
  place(G.ps[1], 3.5, 2);
  run(G, 120 * 4, [{ ...IDLE, right: true }, IDLE]);
  assert.ok(G.ps[0].x - G.ps[1].x <= R.DUO_SEP + .05, `held back (${(G.ps[0].x - G.ps[1].x).toFixed(2)})`);

  G = duo(4, ['tofu', 'cabbage']); quiet(G);
  const pls = G.plates.filter(p => p.ch === 4);
  place(G.ps[0], pls[0].i + .5, pls[0].j); run(G, 10, [IDLE, IDLE]);
  assert.ok(!G.chans[4].on, 'one plate is not enough');
  place(G.ps[1], pls[1].i + .5, pls[1].j); run(G, 10, [IDLE, IDLE]);
  assert.ok(G.chans[4].on, 'both at once opens it');
  place(G.ps[0], 5.5, 2); place(G.ps[1], 6.5, 2); run(G, 10, [IDLE, IDLE]);
  assert.ok(G.chans[4].on, 'and it stays open');
});

test('the page keeps progress with the shared save module and checks it on load; duo has its own board', () => {
  assert.match(html, /import\('\.\.\/shared\/save\.js'\)/);
  assert.match(html, /function cleanSave\(/);
  assert.match(html, /GameScores\?\.mode\?\.\(duo \? 'nest-escape-duo' : 'nest-escape'/);
  // the cleaner itself, run on odd saves
  const start = html.indexOf('function cleanSave('), body = html.slice(start, html.indexOf('\nlet save = ', start));
  const clean = new Function('CHAR_IDS', 'LEVELS', 'DUO_LEVELS', body + '\nreturn cleanSave;')(R.CHAR_IDS, R.LEVELS, R.DUO_LEVELS);
  assert.deepEqual(clean(null).solo, { cleared: [], reached: 0, chars: ['egg'] });
  const odd = clean({ solo: { cleared: [0, 1, 1, 99, -1, 'x', 2.5], reached: 5, chars: ['pizza'] }, duo: { cleared: [0], reached: 1, chars: ['egg', 'egg'] }, players: 7 });
  assert.deepEqual(odd.solo.cleared, [0, 1]);
  assert.equal(odd.solo.reached, 2, 'cannot continue past the chamber after the last one cleared');
  assert.deepEqual(odd.solo.chars, ['egg']);
  assert.deepEqual(odd.duo.chars, ['egg', 'tofu'], 'a pair must be two different ingredients');
  assert.equal(odd.duo.reached, 1);
  assert.equal(odd.players, 1);
});

// the full audit: minutes, so only on request
const AUDIT = process.env.NEST_AUDIT || '', ONLY = parseInt(process.env.NEST_AUDIT_LV, 10) - 1;
const pickLv = n => [...Array(n).keys()].filter(k => !(ONLY >= 0) || k === ONLY);
test('audit: every single-player chamber can be finished by every ingredient and has no soft-lock', { skip: !/^(1|solo)$/.test(AUDIT) && 'set NEST_AUDIT=1 or solo' }, async () => {
  const { auditSolo } = await import('./nest-escape-audit.mjs');
  for (const lv of pickLv(R.LEVELS.length)) for (const char of R.CHAR_IDS) {
    const r = auditSolo(lv, char);
    assert.ok(r.complete, `${R.LEVELS[lv].id} ${char}: search finished`);
    assert.ok(r.solved, `${R.LEVELS[lv].id} ${char}: exit reachable`);
    assert.deepEqual(r.trapped, [], `${R.LEVELS[lv].id} ${char}: no soft-lock`);
  }
});
test('audit: every two-player chamber can be finished by every pair and has no soft-lock', { skip: !/^(1|duo)$/.test(AUDIT) && 'set NEST_AUDIT=1 or duo' }, async () => {
  const { auditDuo, auditDuoPlate } = await import('./nest-escape-audit.mjs');
  const ids = R.CHAR_IDS;
  for (const lv of pickLv(R.DUO_LEVELS.length)) for (let a = 0; a < ids.length; a++) for (let b = a + 1; b < ids.length; b++) {
    if (R.DUO_LEVELS[lv].links?.chans?.[4]?.latch) {   // too many joint states: checked as a plan, both ways round
      for (const climber of [0, 1]) assert.ok(auditDuoPlate([ids[a], ids[b]], climber), `${R.DUO_LEVELS[lv].id} ${ids[a]}+${ids[b]}: climber ${climber + 1}P`);
      continue;
    }
    const r = auditDuo(lv, [ids[a], ids[b]]);
    assert.ok(r.solved, `${R.DUO_LEVELS[lv].id} ${ids[a]}+${ids[b]}: both reach the exit`);
    assert.deepEqual(r.trapped, [], `${R.DUO_LEVELS[lv].id} ${ids[a]}+${ids[b]}: no soft-lock`);
  }
});
