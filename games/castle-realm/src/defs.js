// Everything the rules need to know about resources, units, buildings, eras and research, as plain data.
// No DOM: sim.js, save.js and the Node tests import it. Names are word keys (words.js); numbers are seconds, cells and hit points.

export const RES = ['food', 'wood', 'stone', 'gold'];
export const MAP = 160;            // the map is MAP × MAP cells; one cell is one world unit
export const START_RES = { food: 200, wood: 200, stone: 100, gold: 50 };
export const MAX_POP = 200;

/** Terrain kinds (map.ter). Water is never walkable; the rest are. */
export const T = { GRASS: 0, MEADOW: 1, SAND: 2, WATER: 3, DIRT: 4, FLOWER: 5 };
/** Resource node kinds (map.res). A cell with a node blocks walking. */
export const N = { NONE: 0, TREE: 1, STONE: 2, GOLD: 3, BERRY: 4 };
export const NODE_RES = [null, 'wood', 'stone', 'gold', 'food'];
export const NODE_AMT = [0, 80, 220, 260, 140];

// side: 0 the player, 1 the enemy (waves and camps)
// Unit stats: hp, sp (cells/s), dmg, rng (reach in cells from edge to edge), cd (s between hits), arm (armour, taken off every hit),
// vis (sight), r (body radius), pop, cost, time (s to train), from (building), era, pts (score for knocking one out, enemies only).
export const UNITS = {
  worker:   { side: 0, hp: 32,  sp: 2.5, dmg: 3,  rng: 0.35, cd: 1.2, arm: 0, vis: 6,  r: 0.26, pop: 1, cost: { food: 50 }, time: 9, from: 'hall', era: 1 },
  soldier:  { side: 0, hp: 85,  sp: 2.35, dmg: 9, rng: 0.35, cd: 1.0, arm: 1, vis: 7,  r: 0.3, pop: 1, cost: { food: 55, wood: 20 }, time: 12, from: 'barracks', era: 1 },
  archer:   { side: 0, hp: 48,  sp: 2.45, dmg: 7, rng: 5.5,  cd: 1.4, arm: 0, vis: 8,  r: 0.28, pop: 1, cost: { wood: 40, gold: 15 }, time: 12, from: 'range', era: 1, ranged: 'arrow' },
  knight:   { side: 0, hp: 160, sp: 3.6, dmg: 14, rng: 0.4,  cd: 1.1, arm: 2, vis: 8,  r: 0.36, pop: 2, cost: { food: 90, gold: 70 }, time: 18, from: 'stable', era: 2 },
  catapult: { side: 0, hp: 100, sp: 1.5, dmg: 34, rng: 8.5,  cd: 4.2, arm: 1, vis: 9,  r: 0.42, pop: 3, cost: { wood: 160, gold: 100 }, time: 24, from: 'workshop', era: 3, ranged: 'stone', splash: 1.3, vsB: 3 },
  // the enemy
  grunt:    { side: 1, hp: 48,  sp: 2.05, dmg: 6, rng: 0.35, cd: 1.1, arm: 0, vis: 6,  r: 0.32, pts: 10 },
  slinger:  { side: 1, hp: 34,  sp: 2.1, dmg: 5,  rng: 5,    cd: 1.6, arm: 0, vis: 7,  r: 0.3, pts: 12, ranged: 'pebble' },
  bat:      { side: 1, hp: 28,  sp: 3.1, dmg: 4,  rng: 0.3,  cd: 0.9, arm: 0, vis: 6,  r: 0.26, pts: 10, fly: true },
  brute:    { side: 1, hp: 230, sp: 1.55, dmg: 19, rng: 0.45, cd: 1.7, arm: 2, vis: 6, r: 0.5, pts: 40, splash: 1.0 },
  ram:      { side: 1, hp: 280, sp: 1.45, dmg: 42, rng: 0.4,  cd: 2.2, arm: 3, vis: 5, r: 0.55, pts: 40, onlyB: true },
  chief:    { side: 1, hp: 700, sp: 1.7, dmg: 26, rng: 0.5,  cd: 1.4, arm: 3, vis: 8,  r: 0.55, pts: 220, splash: 1.2 },
};
export const PLAYER_UNITS = Object.keys(UNITS).filter(k => UNITS[k].side === 0);
export const ENEMY_UNITS = Object.keys(UNITS).filter(k => UNITS[k].side === 1);
export const CARRY = 10;            // a worker carries this much before walking back
export const GATHER_T = 0.7;        // seconds per item

// Buildings: s (footprint, s × s cells), hp, cost, time (worker-seconds to build), era, pop (room it adds), vis, drop (resources workers may
// bring here), trains (units), shoot ({ dmg, rng, cd }), food (food per second it grows), wall (one-cell piece that can be dragged in a line),
// gate (own units walk through), max (how many may stand at once).
export const BUILDINGS = {
  hall:     { s: 3, hp: 1600, cost: { wood: 350, stone: 250 }, time: 90, era: 1, pop: 10, vis: 10, drop: RES, trains: ['worker'], shoot: { dmg: 6, rng: 7, cd: 1.6 }, max: 3 },
  house:    { s: 2, hp: 320, cost: { wood: 50 }, time: 14, era: 1, pop: 5, vis: 4 },
  farm:     { s: 2, hp: 220, cost: { wood: 60 }, time: 14, era: 1, vis: 4, food: 0.4 },
  lumber:   { s: 2, hp: 320, cost: { wood: 70 }, time: 14, era: 1, vis: 5, drop: ['wood'] },
  mine:     { s: 2, hp: 320, cost: { wood: 70 }, time: 14, era: 1, vis: 5, drop: ['stone', 'gold'] },
  barracks: { s: 3, hp: 650, cost: { wood: 150 }, time: 26, era: 1, vis: 6, trains: ['soldier'] },
  range:    { s: 3, hp: 560, cost: { wood: 170 }, time: 26, era: 1, vis: 6, trains: ['archer'] },
  tower:    { s: 1, hp: 420, cost: { wood: 40, stone: 90 }, time: 20, era: 1, vis: 9, shoot: { dmg: 8, rng: 7.5, cd: 1.25 } },
  wall:     { s: 1, hp: 340, cost: { stone: 6 }, time: 3, era: 1, vis: 2, wall: true },
  gate:     { s: 1, hp: 520, cost: { wood: 15, stone: 20 }, time: 8, era: 1, vis: 3, wall: true, gate: true },
  smith:    { s: 2, hp: 450, cost: { wood: 140, stone: 60 }, time: 24, era: 2, vis: 5 },
  stable:   { s: 3, hp: 620, cost: { wood: 200, gold: 60 }, time: 30, era: 2, vis: 6, trains: ['knight'] },
  workshop: { s: 3, hp: 620, cost: { wood: 260, gold: 120 }, time: 34, era: 3, vis: 6, trains: ['catapult'] },
  // not built: a conquered camp becomes an outpost
  outpost:  { s: 2, hp: 500, cost: {}, time: 1, era: 9, vis: 9, drop: RES, pop: 2 },
  // the enemy's camps (one per site on the map)
  camp:     { s: 3, hp: 700, cost: {}, time: 1, era: 9, vis: 6, side: 1 },
};
export const BUILD_MENU = ['house', 'farm', 'lumber', 'mine', 'barracks', 'range', 'tower', 'wall', 'gate', 'smith', 'stable', 'workshop', 'hall'];

/** Ages: the hall grows into a town hall and then a castle. Each needs the one before. */
export const ERAS = [
  null,
  { name: 'era1' },
  { name: 'era2', cost: { food: 400, gold: 200 }, time: 45, hp: 600 },
  { name: 'era3', cost: { food: 700, stone: 300, gold: 450 }, time: 60, hp: 900 },
];

/** Research at the smithy (hall for the barrow). One level each; `need` is another research done first. */
export const RESEARCH = {
  blades:  { at: 'smith', era: 2, cost: { food: 100, gold: 120 }, time: 30 },        // +2 melee damage
  fletch:  { at: 'smith', era: 2, cost: { wood: 120, gold: 100 }, time: 30 },        // archers and towers +2 damage, +1 reach
  armor:   { at: 'smith', era: 2, cost: { food: 120, gold: 140 }, time: 35 },        // +1 armour for every unit
  barrow:  { at: 'hall', era: 1, cost: { food: 120, wood: 80 }, time: 30 },          // workers carry 15 and walk 15 % faster
  plough:  { at: 'hall', era: 2, cost: { wood: 150, gold: 50 }, time: 30 },          // farms grow food twice as fast
  masonry: { at: 'smith', era: 3, cost: { stone: 200, gold: 150 }, time: 40 },       // buildings +40 % hit points, towers +1 reach
  steel:   { at: 'smith', era: 3, cost: { food: 200, gold: 250 }, time: 45, need: 'blades' }, // +3 more melee damage
};

/** Seconds before the first wave and between waves (the gap shrinks to a floor). */
export const FIRST_WAVE = 270;
export const waveGap = n => Math.max(95, 175 - n * 5);

/** Score for things that are not knockouts. */
export const PTS = { wave: 60, camp: 250, era: 400, build: 5, research: 40, goal: 50, unit: 2 };

export const canAfford = (res, cost) => Object.entries(cost).every(([r, n]) => (res[r] ?? 0) >= n);
export const pay = (res, cost) => { for (const [r, n] of Object.entries(cost)) res[r] -= n; };
export const refund = (res, cost, f = 1) => { for (const [r, n] of Object.entries(cost)) res[r] += Math.floor(n * f); };
