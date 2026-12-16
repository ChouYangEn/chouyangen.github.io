// Tiny Drive's road trip run: the fuel clock, checkpoints, missions, the score with its combo, and what the garage sells.
// Pure logic: no DOM, no WebGL, no storage, so `node --test` covers it (tests/tiny-drive.test.mjs). game.js feeds it events.
//
// A run: the fuel clock starts at FUEL_START seconds and ticks down while you drive. Every workshop on the road is a checkpoint:
// passing it adds fuel (a little less each time) and points. Three missions are always on; finishing one gives points, a few
// seconds of fuel and coins, and a new one takes its place (a bit harder). Style moves (turbos, rings, stars, critters, crates,
// air time, boost arrows) feed a combo that multiplies their points. The run ends when the fuel is gone or the car is wrecked.
// "Free drive" uses the same missions for coins, but has no fuel clock and no score.

export const FUEL_START = 60, FUEL_MAX = 99, LOW_FUEL = 10;
/** fuel (seconds) for passing checkpoint k (0 is the first workshop) */
export const checkpointFuel = k => Math.max(12, 32 - 2 * k);
/** points for passing checkpoint k */
export const checkpointPts = k => 100 + 25 * k;
export const PLACE_PTS = 150, MATERIAL_PTS = 5;
export const COMBO_T = 4, COMBO_CAP = 20;
export const comboMult = c => 1 + Math.min(c, COMBO_CAP) * 0.1;
export const STYLE = { turbo: [0, 10, 25, 50], ring: 25, star: 40, crate: 10, pad: 10, airPerSec: 20 };
export const RING_FUEL = 1.5, STAR_FUEL = 1;

// Mission kinds:
//   count   progress += amount of event `ev`
//   streak  as count, but event `fail` sets it back to 0
//   best    progress = the largest single amount of `ev` (one long drift)
//   clean   +1 on each `ev` (a checkpoint) reached without a `fail` (getting hurt) since the last one or since the mission began
// `target(tier)` grows with the number of missions done this run. `minDist`: only offered once the run is that far.
export const MISSIONS = {
  noCone: { kind: 'streak', ev: 'dist', fail: 'cone', target: t => 300 + 100 * t, unit: 'm' },
  rings: { kind: 'count', ev: 'ring', target: t => 3 + t },
  wood: { kind: 'count', ev: 'wood', target: t => 6 + 2 * t },
  stone: { kind: 'count', ev: 'stone', target: t => 4 + 2 * t },
  crystal: { kind: 'count', ev: 'crystal', target: t => 1 + (t >> 1), minDist: 150 },
  drift: { kind: 'best', ev: 'drift', target: t => Math.min(4, 2 + 0.5 * t), unit: 's' },
  turbo: { kind: 'count', ev: 'turbo2', target: t => 2 + t },
  critters: { kind: 'count', ev: 'kill', target: t => 2 + t, minDist: 90 },
  stars: { kind: 'count', ev: 'star', target: t => 2 + t },
  glide: { kind: 'count', ev: 'glide', target: t => 6 + 2 * t, unit: 's' },
  pads: { kind: 'count', ev: 'pad', target: t => 2 + t },
  crates: { kind: 'count', ev: 'crate', target: t => 2 + t },
  sail: { kind: 'count', ev: 'sail', target: t => 50 + 25 * t, unit: 'm' },
  clean: { kind: 'clean', ev: 'checkpoint', fail: 'hurt', target: () => 1 },
};
export const MISSION_IDS = Object.keys(MISSIONS);
export const missionReward = tier => ({ pts: 100 + 50 * tier, fuel: 6, coins: 3 + tier });

// Places: the first time a run reaches a biome (ids follow world.js BIOME: meadow 0, forest 1, rocky 2, desert 3, snow 4, sea 5).
export const PLACES = ['meadow', 'forest', 'rocky', 'desert', 'snow', 'sea'];

export class Run {
  /** timed: the fuel clock and the score count (a road trip run); otherwise free drive. rand: draws the missions. */
  constructor({ timed = true, rand = Math.random, startFuel = FUEL_START } = {}) {
    this.timed = timed; this.rand = rand;
    this.fuel = Math.min(FUEL_MAX, startFuel); this.empty = false;
    this.dist = 0; this.cps = 0; this.cpPts = 0; this.missionPts = 0; this.style = 0; this.materials = 0; this.placePts = 0;
    this.combo = 0; this.comboT = 0; this.bestCombo = 0;
    this.missionCoins = 0; this.done = 0; this.places = 1;   // the run starts in the meadow
    this.lastDone = '';
    this.active = [];
    for (let n = 0; n < 3; n++) this.active.push(this.pick());
  }
  get tier() { return Math.min(this.done, 8); }
  pick() {
    const busy = new Set(this.active.map(m => m.id));
    const ok = MISSION_IDS.filter(id => !busy.has(id) && id !== this.lastDone && (MISSIONS[id].minDist || 0) <= this.dist);
    const id = ok[Math.min(ok.length - 1, Math.floor(this.rand() * ok.length))];
    return { id, target: MISSIONS[id].target(this.tier), prog: 0, spoiled: false, doneT: 0 };
  }
  /** a second of play: the fuel clock and the combo timer. Returns true the moment the fuel runs out. */
  tick(dt) {
    if (this.comboT > 0) { this.comboT -= dt; if (this.comboT <= 0) this.combo = 0; }
    if (!this.timed || this.empty) return false;
    this.fuel = Math.max(0, this.fuel - dt);
    if (this.fuel <= 0) { this.empty = true; return true; }
    return false;
  }
  addFuel(s) { if (this.timed && !this.empty) this.fuel = Math.min(FUEL_MAX, this.fuel + s); }
  /** a style move worth `pts` before the combo; returns the points it gave */
  addStyle(pts) {
    this.combo++; this.comboT = COMBO_T; this.bestCombo = Math.max(this.bestCombo, this.combo);
    const got = Math.round(pts * comboMult(this.combo - 1));
    this.style += got;
    return got;
  }
  get mult() { return comboMult(this.combo); }   // what the next style move is multiplied by
  setDist(m) { if (m > this.dist) this.dist = m; }
  material() { this.materials++; }
  /** passed checkpoint k: fuel and points */
  checkpoint(k) {
    const fuel = checkpointFuel(k), pts = checkpointPts(k);
    this.addFuel(fuel); this.cps++; this.cpPts += pts;
    return { fuel, pts, done: this.event('checkpoint') };
  }
  /** reached biome b; true (and points) only the first time this run */
  place(b) {
    const bit = 1 << b;
    if (b < 0 || b >= PLACES.length || this.places & bit) return false;
    this.places |= bit; this.placePts += PLACE_PTS;
    return true;
  }
  /** something happened (see MISSIONS ev / fail); returns the missions it finished: [{ id, target, reward }] */
  event(ev, amount = 1) {
    let out = null;
    for (let n = 0; n < this.active.length; n++) {
      const m = this.active[n], d = MISSIONS[m.id];
      if (d.fail === ev) { if (d.kind === 'clean') m.spoiled = true; else m.prog = 0; continue; }
      if (d.ev !== ev) continue;
      if (d.kind === 'best') m.prog = Math.max(m.prog, amount);
      else if (d.kind === 'clean') { if (!m.spoiled) m.prog += 1; m.spoiled = false; }
      else m.prog += amount;
      if (m.prog >= m.target) (out ||= []).push(this.finish(n));
    }
    return out || NONE;
  }
  finish(n) {
    const m = this.active[n], reward = missionReward(this.tier);
    this.done++; this.lastDone = m.id;
    this.missionPts += reward.pts; this.missionCoins += reward.coins; this.addFuel(reward.fuel);
    const fin = { id: m.id, target: m.target, reward };
    this.active[n] = this.pick();
    return fin;
  }
  get score() {
    if (!this.timed) return 0;
    return Math.round(this.dist) + this.cpPts + this.missionPts + this.style + this.materials * MATERIAL_PTS + this.placePts;
  }
  /** the lines of the end card, in order */
  breakdown() {
    return [['dist', Math.round(this.dist)], ['cps', this.cpPts], ['missions', this.missionPts], ['style', this.style],
      ['materials', this.materials * MATERIAL_PTS], ['places', this.placePts]];
  }
  /** coins this run adds to the garage: one per 100 points (timed runs only) plus the missions' coins */
  get coins() { return Math.floor(this.score / 100) + this.missionCoins; }
}
const NONE = Object.freeze([]);

/* ---------- the garage: paint (looks only) and two perks, bought with coins, kept on the device ---------- */
export const PAINTS = [
  { id: 'cherry', body: [1.0, 0.45, 0.47], roof: [1.0, 0.95, 0.86], cost: 0 },
  { id: 'mint', body: [0.45, 0.86, 0.66], roof: [1.0, 0.97, 0.88], cost: 30 },
  { id: 'sky', body: [0.42, 0.70, 1.0], roof: [1.0, 0.95, 0.86], cost: 40 },
  { id: 'lemon', body: [1.0, 0.84, 0.30], roof: [0.98, 0.98, 0.95], cost: 50 },
  { id: 'grape', body: [0.66, 0.50, 1.0], roof: [1.0, 0.86, 0.94], cost: 70 },
  { id: 'night', body: [0.28, 0.27, 0.42], roof: [1.0, 0.74, 0.36], cost: 100 },
  { id: 'gold', body: [1.0, 0.76, 0.22], roof: [1.0, 0.45, 0.47], cost: 160 },
];
export const PERKS = [
  { id: 'tank', cost: [30, 60, 100], max: 3 },   // +6 s of fuel at the start of a run per level
  { id: 'kit', cost: [25, 50, 90], max: 3 },     // start each trip with 3 wood and 2 stone per level
];
export const tankFuel = lv => FUEL_START + 6 * lv;
export const kitRes = lv => [3 * lv, 2 * lv, 0, 0];

/** what is kept on the device (games/shared/save.js data); anything odd becomes the default */
export function defaultSave() {
  return { tut: 0, bestScore: 0, bestDist: 0, runs: 0, coins: 0, paint: 0, paints: 1, perks: [0, 0], places: 1, missions: 0 };
}
export function cleanSave(raw) {
  const d = defaultSave();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return d;
  const num = (v, max = 1e9) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= max ? Math.floor(v) : 0);
  d.tut = raw.tut === 1 ? 1 : 0;
  d.bestScore = num(raw.bestScore); d.bestDist = num(raw.bestDist); d.runs = num(raw.runs); d.coins = num(raw.coins); d.missions = num(raw.missions);
  d.paints = (num(raw.paints, 2 ** PAINTS.length - 1) | 1);
  d.paint = num(raw.paint, PAINTS.length - 1); if (!(d.paints & (1 << d.paint))) d.paint = 0;
  d.places = num(raw.places, 2 ** PLACES.length - 1) | 1;
  if (Array.isArray(raw.perks)) d.perks = PERKS.map((p, i) => Math.min(p.max, num(raw.perks[i], p.max)));
  return d;
}
/** the old save (localStorage tinydrive.v2: tutorial done, best score and distance, runs) carried over once */
export function fromLegacy(raw) {
  const d = defaultSave();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return d;
  return cleanSave({ ...d, tut: raw.tut, bestScore: raw.bestScore, bestDist: raw.bestDist, runs: raw.runs });
}
/** buy paint i or perk i (kind 'paint' | 'perk'); returns the new save or null when it cannot */
export function buyItem(save, kind, i) {
  if (kind === 'paint') {
    const p = PAINTS[i]; if (!p) return null;
    if (save.paints & (1 << i)) return { ...save, paint: i };   // owned: just put it on
    if (save.coins < p.cost) return null;
    return { ...save, coins: save.coins - p.cost, paints: save.paints | (1 << i), paint: i };
  }
  const p = PERKS[i]; if (!p) return null;
  const lv = save.perks[i];
  if (lv >= p.max || save.coins < p.cost[lv]) return null;
  const perks = save.perks.slice(); perks[i]++;
  return { ...save, coins: save.coins - p.cost[lv], perks };
}
