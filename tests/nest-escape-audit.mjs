// A rough solvability check for games/nest-escape, used by tests/nest-escape.test.mjs (all of it only with NEST_AUDIT=1: minutes).
// It searches over the real rules with macro moves (walks, jumps of several lengths and directions, tricks, seeds, waiting) from
// state to state, merging states that are close (half a block, same speed sign, same broken tiles, fans, beetles). Ants, soldiers,
// spiders, pebbles and drips are taken out (they can be dodged); the queen counts as beaten. For every chamber and ingredient it tells
//   solved:  the exit can be reached
//   trapped: states from which neither the exit nor a death can ever be reached (a soft-lock: only quitting gets you out)
// With two players each step moves one of them while the other stands still; solved means both got home.
import { loadNestRules } from './nest-escape-rules.mjs';

export const R = loadNestRules();
const I = (d, o = {}) => ({ left: d < 0, right: d > 0, jump: false, down: false, toss: false, ...o });
// [ticks of the first input, first input, input held until landing]
const SOLO = [];
for (const d of [-1, 1]) { SOLO.push([10, I(d), I(0)]); SOLO.push([30, I(d), I(0)]); }
for (const d of [-1, 0, 1]) for (const h of [5, 14, 40]) { SOLO.push([h, I(d, { jump: true }), I(d)]); if (d) SOLO.push([h, I(d, { jump: true }), I(0)]); }
for (const d of [-1, 1]) {
  SOLO.push([200, I(d, { jump: true }), I(d)]); SOLO.push([40, I(d, { jump: true }), I(d, { down: true })]); SOLO.push([24, I(d, { down: true }), I(0)]);
  SOLO.push([2, I(d, { toss: true }), I(0)]); SOLO.push([200, I(d, { jump: true }), I(-d, { jump: true })]);
}
SOLO.push([40, I(0, { jump: true }), I(0, { down: true })], [6, I(0, { down: true, jump: true }), I(0)], [60, I(0), I(0)]);
const DUO = [];
for (const d of [-1, 1]) { DUO.push([14, I(d), I(0)]); DUO.push([45, I(d), I(0)]); }
for (const d of [-1, 0, 1]) for (const h of [8, 40]) DUO.push([h, I(d, { jump: true }), I(d)]);
for (const d of [-1, 1]) { DUO.push([40, I(d, { jump: true }), I(0)]); DUO.push([200, I(d, { jump: true }), I(d)]); DUO.push([2, I(d, { toss: true }), I(0)]); }
DUO.push([40, I(0, { jump: true }), I(0, { down: true })], [60, I(0), I(0)]);

function prep(def, chars) {
  const G = R.buildState(def, { chars, lives: 99, score: 0, crumbRun: 0 });
  G.ents = G.ents.filter(e => e.kind === 'beetle');
  if (G.boss) { G.boss = null; for (let k = 0; k < G.grid.length; k++) if (G.grid[k] === R.T.SEAL) G.grid[k] = R.T.EMPTY; }
  return G;
}
const pkey = p => p.home ? 'H' : `${Math.round(p.x * 2)},${Math.round(p.y * 2)},${+p.ground},${Math.sign(Math.round(p.vx))},${p.ground ? 0 : Math.round(p.vy / 4)},${+p.roll}`;
// two players: coarser (a block sideways, landed or not), or the joint search takes hours
const pkey2 = p => p.home ? 'H' : `${Math.round(p.x)},${Math.round(p.y * 2)},${+p.ground},${+p.roll}`;
function key(G) {
  let k = G.ps.map(G.ps.length > 1 ? pkey2 : pkey).join('|'), h = 0;
  let gone = 0;
  for (const i of G.dyn) { if (G.grid[i] === R.T.EMPTY) h = (h * 31 + i) | 0; else if (G.grid[i] === 10) gone = 1; }   // broken crust; some sugar crumbled
  k += ',' + h + (gone ? 'g' : '');
  for (const f of G.fans) k += ',' + Math.ceil(f.off / 2);
  for (const v of G.vents) if (v.cyc) k += v.on ? 'v' : 'o';
  for (const e of G.ents) if (e.kind === 'beetle') k += e.x < e.x0 ? '<' : '>';   // which half of its beat a beetle is on (finer explodes the search)
  for (const c in G.chans) k += G.chans[c].on ? 'a' : 'b';
  for (const L of G.lifts) k += ',' + Math.round(L.y * 2);
  return k;
}
function search(G0, moves, movers, cap) {
  const seen = new Map(), nodes = [], edges = [];
  const add = G => { const k = key(G); if (seen.has(k)) return seen.get(k); seen.set(k, nodes.length); nodes.push({ G, at: G.ps.map(p => p.home ? 'home' : `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' / ') }); edges.push([]); return nodes.length - 1; };
  add(G0);
  for (let q = 0; q < nodes.length && nodes.length < cap; q++) {
    const G1 = nodes[q].G;
    for (const who of movers) {
      for (const [t1, a1, a2] of moves) {
        const G = structuredClone(G1), inp = G.ps.map(() => I(0));
        for (let t = 0; t < 300; t++) {
          inp[who] = t < t1 ? a1 : a2; R.tick(G, inp.length > 1 ? inp : inp[0]);
          const p = G.ps[who]; if (G.ps.some(o => o.dead) || G.phase !== 'play' || (p.home && t > 0)) break; if (t >= t1 && p.ground && t > 2) break;
        }
        if (G.ps.length > 1 && G.phase === 'play' && !G.ps.some(o => o.dead)) for (let t = 0; t < 30; t++) R.tick(G, inp.map(() => I(0)));   // let lifts settle
        if (G.ps.some(o => o.dead)) edges[q].push(-1);
        else if (G.phase === 'clear') edges[q].push(-2);
        else edges[q].push(add(G));
      }
    }
    nodes[q].G = null;
  }
  const N = nodes.length, goal = new Uint8Array(N), esc = new Uint8Array(N), rev = Array.from({ length: N }, () => []), qg = [], qe = [];
  edges.forEach((es, i) => es.forEach(e => { if (e >= 0) rev[e].push(i); else { if (e === -2 && !goal[i]) { goal[i] = 1; qg.push(i); } if (!esc[i]) { esc[i] = 1; qe.push(i); } } }));
  for (const [ok, qq] of [[goal, qg], [esc, qe]]) while (qq.length) { const i = qq.pop(); for (const j of rev[i]) if (!ok[j]) { ok[j] = 1; qq.push(j); } }
  const trapped = [];
  for (let i = 0; i < N; i++) if (edges[i].length && !esc[i]) trapped.push(nodes[i].at);
  return { states: N, complete: N < cap, solved: !!goal[0], trapped };
}
/** One single-player chamber (index into LEVELS) with one ingredient. */
export const auditSolo = (lv, char, cap = 150000) => search(prep(R.LEVELS[lv], [char]), SOLO, [0], cap);
/** One two-player chamber (index into DUO_LEVELS) with two different ingredients. */
export const auditDuo = (lv, chars, cap = 150000) => search(prep(R.DUO_LEVELS[lv], chars), DUO, [0, 1], cap);

// The two-plate gate (the last two-player chamber) has too many joint states for the search above, so it is checked as a plan:
// one holds the floor plate while the other climbs to the ledge plate (both roles), then they walk out together, each stage a
// one-player search with the other standing still. True when both get home.
export function auditDuoPlate(chars, climber) {
  const M = [];
  for (const d of [-1, 1]) { M.push([14, I(d), I(0)], [45, I(d), I(0)], [200, I(d, { jump: true }), I(d)]); for (const h of [8, 40]) M.push([h, I(d, { jump: true }), I(d)], [h, I(d, { jump: true }), I(0)]); }
  M.push([8, I(0, { jump: true }), I(0)], [40, I(0, { jump: true }), I(0)], [60, I(0), I(0)]);
  const bfs = (G0, who, goal) => {
    const seen = new Set(), q = [G0];
    for (let n = 0; n < q.length && n < 40000; n++) for (const [t1, a1, a2] of M) {
      const G = structuredClone(q[n]), inp = [I(0), I(0)];
      for (let t = 0; t < 300; t++) { inp[who] = t < t1 ? a1 : a2; R.tick(G, inp); const p = G.ps[who]; if (G.ps.some(o => o.dead) || G.phase !== 'play' || p.home || goal(G)) break; if (t >= t1 && p.ground && t > 2) break; }
      if (G.ps.some(o => o.dead)) continue;
      if (goal(G) || G.phase === 'clear') return G;
      const p = G.ps[who], k = `${Math.round(p.x * 2)},${Math.round(p.y * 2)},${+p.ground}`; if (seen.has(k)) continue; seen.add(k); q.push(G);
    }
    return null;
  };
  const def = R.DUO_LEVELS.find(d => d.links?.chans?.[4]?.latch);
  let G = prep(def, chars);
  const holder = 1 - climber, pl = G.plates.find(p => p.j === Math.min(...G.plates.map(q => q.j))), P = G.ps[holder];
  P.x = pl.i + .5; P.y = pl.j + R.pHH(P) + .01;
  G = bfs(G, climber, G => G.chans[4].on);
  for (let step = 0; G && G.phase === 'play' && step < 12; step++) {
    const [s0, s1] = G.ps, w = s0.home ? 1 : s1.home ? 0 : (s0.x <= s1.x ? 0 : 1), o = G.ps[1 - w], target = o.home ? 99 : o.x + 15;
    G = bfs(G, w, G => G.ps[w].home || (G.ps[w].x > target && G.ps[w].ground));
  }
  return !!G && G.phase === 'clear';
}
