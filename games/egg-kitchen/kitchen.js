// Egg Kitchen: the cooking engine. No DOM, no WebGL, no audio, so `node --test` covers it (tests/egg-kitchen.test.mjs).
// A dish is a plain object (dishes-classic.js, dishes-new.js): steps, the actions it offers, a temperature-over-time model and a grader.
// The page (index.html) adds the drawing, the sounds and the buttons; anything a dish wants the page to do goes through `fx`.

export const T = (zh, en) => ({ zh, en });
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const sat = v => clamp(v, 0, 1);
export const lerp = (a, b, t) => a + (b - a) * t;
export const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
export const ROOM = 22;
export const SCORE_CAP = 1200;      // one dish: up to 1000, ×1.2 in chef mode (the online board's cap assumes this)

// ---------- layout of the kitchen (world units ≈ 10 cm); a dish's actions point at these ----------
export const P = {
  mascot: [-7.9, 0, 0.9], plate: [-5.5, 0, 1.3], board: [-2.6, 0, 1.0], bowl: [-0.15, 0, 1.25],
  burner: [3.1, 0.41, 0.45], burner2: [5.8, 0.41, 0.45], ice: [5.8, 0.36, 0.45],
  carton: [-3.4, 0, -1.9], butter: [-1.85, 0, -2.25],
  salt: [-0.2, 0, -2.2], sugar: [0.55, 0, -2.25], oil: [-0.95, 0, -2.3], soy: [6.1, 0, -2.25], tea: [7.0, 0, -2.3], jug: [8.0, 0, -1.0], spice: [4.9, 0, -2.3],
  vinegar: [7.0, 0, -2.3], starch: [4.9, 0, -2.3], sesame: [7.0, 0, -2.3], rice: [-2.6, 0, 1.0],
};
export const P_BOWL = [P.bowl[0], 0.1, P.bowl[2]], P_PAN = [P.burner[0], P.burner[1] + 0.08, P.burner[2]], P_POT = [P.burner[0], P.burner[1] + 0.1, P.burner[2]];

// ---------- what the page does for a dish (sounds, toasts, little animations); silent stand-ins under node ----------
const quiet = new Proxy({}, { get: () => () => { } });
export const fx = {
  sfx: quiet, toast() { }, bumpObj() { }, burst() { }, now: () => 0, lang: () => 'en', tr: k => k,
  serve(k) { k.plated = true; k.heat = 0; },
};
export function setFx(o) { Object.assign(fx, o); }
/** A { zh, en } pair (or a plain string) in the current language, with {placeholders}. */
export const L = (o, v = {}) => (o == null ? '' : typeof o === 'string' ? o : (o[fx.lang()] ?? o.en)).replace(/\{(\w+)\}/g, (_, n) => v[n] ?? '');

// ---------- actions: how each one looks and whether it is a tap, a hold or the crack swing; what it does is up to the dish ----------
export const ACT = {
  crack: { icon: 'egg', l: T('敲蛋', 'Crack egg'), kind: 'crack' }, fish: { icon: 'shell', l: T('撈蛋殼', 'Fish out shell') },
  beat: { icon: 'whisk', l: T('打蛋', 'Beat'), kind: 'hold' }, cut: { icon: 'knife', l: T('切一刀', 'Cut') },
  oil: { icon: 'oil', l: T('倒油', 'Oil'), kind: 'hold' }, salt: { icon: 'salt', l: T('撒鹽', 'Salt') }, sugar: { icon: 'sugar', l: T('加糖', 'Sugar') },
  water: { icon: 'jug', l: T('加溫水', 'Warm water'), kind: 'hold' }, fill: { icon: 'jug', l: T('裝水', 'Fill pot'), kind: 'hold' },
  strain: { icon: 'sieve', l: T('過篩', 'Strain') }, cover: { icon: 'plateSm', l: T('蓋盤子', 'Cover bowl') }, lid: { icon: 'lid', l: T('鍋蓋', 'Lid') },
  slide: { icon: 'pan', l: T('滑入鍋', 'Slide in') }, pour: { icon: 'pan', l: T('倒蛋液', 'Pour eggs') }, flip: { icon: 'flip', l: T('翻面！', 'Flip!') },
  peek: { icon: 'eye', l: T('偷看底部', 'Peek under'), kind: 'hold' }, stir: { icon: 'spatula', l: T('翻炒', 'Stir'), kind: 'hold' },
  out: { icon: 'out', l: T('盛起', 'Take out') }, tomato: { icon: 'tomato', l: T('下番茄', 'Tomatoes in') }, back: { icon: 'back', l: T('回鍋', 'Back in') },
  scallion: { icon: 'scallion', l: T('撒蔥花', 'Scallion') }, lower: { icon: 'spoon', l: T('放蛋（按住）', 'Lower (hold)'), kind: 'hold' },
  eggs: { icon: 'egg', l: T('放蛋', 'Eggs in') }, ice: { icon: 'ice', l: T('泡冰水', 'Ice bath') }, lift: { icon: 'out', l: T('撈到砧板', 'Lift out') },
  peel: { icon: 'peel', l: T('剝殼', 'Peel') }, tap: { icon: 'spoon', l: T('敲裂蛋殼', 'Tap shells') }, tea: { icon: 'tea', l: T('茶葉', 'Tea leaves') },
  soy: { icon: 'soy', l: T('醬油', 'Soy sauce'), kind: 'hold' }, spice: { icon: 'anise', l: T('八角肉桂', 'Spices') }, rock: { icon: 'sugar', l: T('冰糖', 'Rock sugar') },
  steam: { icon: 'pot', l: T('放進蒸鍋', 'Into steamer') }, jiggle: { icon: 'jiggle', l: T('晃一晃', 'Wobble test') },
  drizzle: { icon: 'soy', l: T('淋醬油香油', 'Soy & sesame') }, soak: { icon: 'clock', l: T('關火浸泡', 'Heat off, soak') },
  soakH: { icon: 'clock', l: T('泡 1 小時', '1 hour') }, soakC: { icon: 'counter', l: T('室溫泡一晚', 'Overnight, counter') }, soakF: { icon: 'fridge', l: T('冰箱泡一晚', 'Overnight, fridge') },
  plate: { icon: 'plate', l: T('盛盤上菜', 'Plate & serve'), main: true },
  // the newer dishes
  butter: { icon: 'butter', l: T('奶油', 'Butter') }, roll: { icon: 'roll', l: T('捲起來', 'Roll') }, wipe: { icon: 'oil', l: T('抹油', 'Wipe oil') },
  layer: { icon: 'pan', l: T('倒一層', 'Pour a layer') }, vinegar: { icon: 'vinegar', l: T('白醋', 'Vinegar') }, swirl: { icon: 'swirl', l: T('攪漩渦', 'Swirl'), kind: 'hold' },
  slip: { icon: 'cup', l: T('滑入水中', 'Slip in') }, scoop: { icon: 'spoon', l: T('撈起', 'Lift out') }, drain: { icon: 'towel', l: T('吸乾水', 'Drain') },
  cold: { icon: 'jug', l: T('加冷水', 'Cold water') }, riceC: { icon: 'rice', l: T('隔夜冷飯', 'Day-old rice') }, riceH: { icon: 'riceHot', l: T('剛煮熱飯', 'Fresh hot rice') },
  loosen: { icon: 'rice', l: T('撥散', 'Break up') }, riceIn: { icon: 'rice', l: T('下飯', 'Rice in') }, toss: { icon: 'spatula', l: T('翻炒', 'Toss'), kind: 'hold' },
  rim: { icon: 'soy', l: T('鍋邊醬油', 'Soy, round the rim') }, rinse: { icon: 'radish', l: T('泡水去鹹', 'Rinse'), kind: 'hold' }, radish: { icon: 'radish', l: T('下菜脯', 'Radish in') },
  mix: { icon: 'out', l: T('拌進蛋液', 'Into the eggs') }, push: { icon: 'spatula', l: T('往中間推', 'Push in') }, slurry: { icon: 'cup', l: T('太白粉水', 'Starch slurry') },
  stream: { icon: 'stream', l: T('細細倒蛋液', 'Thin stream'), kind: 'hold' }, nudge: { icon: 'spoon', l: T('輕推一下', 'Gentle stir') }, sesame: { icon: 'sesame', l: T('香油', 'Sesame oil') },
  next: { icon: 'plate', l: T('下一道', 'Next dish'), main: true },
};

// ---------- the kitchen: one dish at a time ----------
export function newKitchen(r, chef = false, daily = false) {
  const k = { r, chef, daily, t: 0, heat: 0, T: ROOM, boil: 0, ff: false, timer: null, done: new Set(), step: 0, held: null, holdT: 0,
    crackP: 0, ca: null, shells: 0, shellsIn: 0, cracked: 0, beat: 0, warn: 0, ended: false, cust: 0, mood: 0, moodT: 0, bumpT: {}, plated: false,
    oil: 0, salt: 0, sugar: 0, soy: 0, water: 0, lid: false, notes: [], tools: {}, missed: new Set() };
  r.init(k);
  return k;
}
/** The vessel on the burner: temperature eases to what the dial holds it at, minus what the food soaks up. */
export function panStep(k, dt, load = 0) { k.T += (Math.max(ROOM, ROOM + 24 * k.heat - load) - k.T) * (1 - Math.exp(-dt / 24)); }
/** A pot of water: it climbs to the boil (or to where a low flame holds it) and `boil` says how hard it bubbles, 0–1. */
export function potStep(k, dt, ml = 1000, lidSlow = 1) {
  if (ml < 150) { k.T += (ROOM - k.T) * (1 - Math.exp(-dt / 60)); k.boil = 0; return; }
  const ss = 20 + 25 * k.heat, tau = 110 * clamp(ml / 1000, 0.5, 1.5) * (ss < k.T ? lidSlow : 1);
  k.T = Math.min(100, k.T + (Math.min(100.5, ss) - k.T) * (1 - Math.exp(-dt / tau)));
  k.boil = k.T >= 99.5 ? clamp((ss - 100) / 150, 0.03, 1) : 0;
}
/** A whole egg in water at env °C: white and yolk temperatures (calibrated: 6 min runny, 6½ jammy, 10 hard). */
export function eggHeat(e, env, dt, k = 1) {
  e.Tw += (env - e.Tw) * 0.02 * k * dt; e.Ty += (e.Tw - e.Ty) * 0.003 * dt;
  e.Tymax = Math.max(e.Tymax, e.Ty); e.Twmax = Math.max(e.Twmax, e.Tw); e.wc += Math.max(0, e.Tw - 75) / 25 * dt / 120;
}
export const yolkOf = e => clamp((e.Tymax - 60) / 22, 0, 1.2);
export const brownRate = T => Math.pow(Math.max(0, T - 105), 1.2) * 4.8e-5;
/** A score out of 100 for v inside [lo, hi]; falls off by `slope` points per unit outside. */
export const band = (v, lo, hi, slopeLo, slopeHi = slopeLo) => v < lo ? clamp(100 - (lo - v) * slopeLo, 0, 100) : v > hi ? clamp(100 - (v - hi) * slopeHi, 0, 100) : 100;
export const note = (s, n) => ({ s: Math.round(clamp(s, 0, 100)), n });

// ---------- colours and words the gauges and the drawing share ----------
export const browned = (base, b) => b < 0.5 ? mix3(base, [0.98, 0.78, 0.40], b / 0.5) : b < 1 ? mix3([0.98, 0.78, 0.40], [0.62, 0.36, 0.16], (b - 0.5) / 0.5) : mix3([0.62, 0.36, 0.16], [0.16, 0.11, 0.09], sat((b - 1) / 0.5));
export const browningCss = b => { const c = browned([1, 0.98, 0.94], b); return `rgb(${c.map(v => Math.round(v * 255)).join(',')})`; };
export const browningWord = b => L(b < 0.12 ? T('白白的', 'pale') : b < 0.25 ? T('淡金', 'light gold') : b < 0.65 ? T('金黃', 'golden') : b < 1 ? T('深褐', 'dark brown') : T('焦黑！', 'burnt!'));
export const yolkWord = y => L(y < 0.12 ? T('生', 'raw') : y < 0.22 ? T('流心', 'runny') : y < 0.55 ? T('溏心', 'jammy') : y < 0.85 ? T('偏熟', 'firm') : T('全熟', 'hard'));
export const yolkCol = (y, broken, green) => green ? [0.86, 0.80, 0.46] : mix3([1.0, 0.62, 0.12], [1.0, 0.86, 0.45], sat(y));
export const waterCol = t => mix3([0.62, 0.84, 0.95], [0.45, 0.24, 0.12], t);

// ---------- playing a dish: press, release, time passing ----------
export const CRACK_OK = [0.3, 0.72];
export const kindOf = (k, id) => k.r.on[id]?.kind || ACT[id]?.kind || 'tap';
/** Start an action. Returns 'tap', 'hold' or 'crack' when it happened, null when it cannot happen now. */
export function press(k, id) {
  if (!k || k.plated || k.held || !k.r.acts(k).includes(id)) return null;
  const on = k.r.on[id], kind = kindOf(k, id);
  if (kind === 'tap') { on.go(k); return 'tap'; }
  k.held = id; k.holdT = 0;
  if (kind === 'crack') k.crackP = 0;
  return kind;
}
/** Let go of a held action. For a crack: { kind, soft } (too gentle, nothing broke) or { kind, bits } (shell bits that fell in). */
export function release(k, id) {
  if (!k || k.held !== id) return null;
  const on = k.r.on[id], kind = kindOf(k, id);
  k.held = null;
  if (kind === 'crack') {
    const p = k.crackP;
    if (p < CRACK_OK[0]) return { kind, soft: true };
    const bits = p <= CRACK_OK[1] ? 0 : Math.min(3, 1 + Math.floor((p - CRACK_OK[1]) / 0.09));
    on.crack(k, bits);
    return { kind, bits };
  }
  on.up?.(k);
  return { kind };
}
/** `dt` real seconds pass: the held action does its work and the dish cooks (each dish runs at its own rate). */
export function tick(k, dt) {
  if (k.plated) return;
  if (k.held) {
    if (!k.r.acts(k).includes(k.held)) release(k, k.held);
    else {
      k.holdT += dt;
      if (kindOf(k, k.held) === 'crack') { const x = (k.holdT * 0.75) % 2; k.crackP = 1 - Math.abs(x - 1); }
      else k.r.on[k.held].hold?.(k, dt);
    }
  }
  const kdt = dt * k.r.speed * (k.ff ? k.r.ff : 1), n = Math.max(1, Math.ceil(kdt / 0.25));
  for (let i = 0; i < n; i++) k.r.sim(k, kdt / n);
  k.t += kdt;
}
/**
 * Marks the steps whose condition holds; returns the indexes that just completed. A step the cook has gone past without doing
 * (its `past(k)` is true: the eggs are already in the pan, so there is no more cracking) is marked too, and noted in `k.missed`,
 * so the guided mode never waits on something that can no longer happen.
 */
export function markSteps(k) {
  const s = k.r.steps, fresh = [];
  for (let i = 0; i < s.length; i++) if (!k.done.has(i)) {
    if (s[i].done(k)) { k.done.add(i); fresh.push(i); }
    else if (s[i].past?.(k)) { k.done.add(i); k.missed.add(i); }
  }
  return fresh;
}
export function curStep(k) { const s = k.r.steps; for (let i = 0; i < s.length; i++) if (!k.done.has(i)) return i; return s.length; }
/** What the guided mode would light up right now. */
export function hintOf(k) {
  markSteps(k);
  const step = k.r.steps[curStep(k)];
  if (!step || k.plated) return { acts: [], heat: null, step: null };
  const open = k.r.acts(k), heatOf = s => (typeof s.heat === 'function' ? s.heat(k) : s.heat) || null;
  const want = step.acts(k), can = want.filter(id => open.includes(id));
  // the step's own action is not on the bar right now (the tomatoes still need cutting, but the eggs are in the wok): point at the
  // next thing that can be done, so there is always something glowing
  if (want.length && !can.length) for (let j = curStep(k) + 1; j < k.r.steps.length; j++) if (!k.done.has(j)) {
    const next = k.r.steps[j].acts(k).filter(id => open.includes(id));
    if (next.length) return { acts: next, heat: heatOf(k.r.steps[j]), step: k.r.steps[j] };
  }
  return { acts: can, heat: heatOf(step), step };
}

// ---------- grading ----------
export const CRITERIA = ['done', 'colour', 'texture', 'season', 'clean', 'method'];
export const STAR_AT = [40, 65, 85];
export function gradeOf(k) {
  const g = k.r.grade(k);
  let base = 0; for (const c of CRITERIA) base += g.w[c] * g.crit[c].s;
  let stars = base >= STAR_AT[2] ? 3 : base >= STAR_AT[1] ? 2 : base >= STAR_AT[0] ? 1 : 0;
  if (CRITERIA.some(c => g.crit[c].s <= 20)) stars = Math.min(stars, 2);     // one thing badly wrong is never a three-star dish
  if (g.ruined) stars = 0;
  const score = clamp(Math.round(base * 10 * (g.ruined ? 0.2 : 1) * (k.chef ? 1.2 : 1)), 1, SCORE_CAP);
  return { ...g, base, stars, score, order: CRITERIA };
}
/** The full course: three dishes in a row, judged as one meal (the average; any ruined dish costs a star). */
export function courseResult(grades, chef) {
  const n = grades.length || 1;
  const score = clamp(Math.round(grades.reduce((a, g) => a + g.score, 0) / n), 1, SCORE_CAP);
  const base = grades.reduce((a, g) => a + g.base * (g.ruined ? 0.2 : 1), 0) / n;
  let stars = base >= STAR_AT[2] ? 3 : base >= STAR_AT[1] ? 2 : base >= STAR_AT[0] ? 1 : 0;
  if (grades.some(g => g.ruined)) stars = Math.min(stars, 1);
  if (grades.length < 3) stars = 0;
  return { score, base, stars, chef: !!chef };
}

// ---------- chapters and progress (kept on this device with ../shared/save.js) ----------
export const COURSE_ID = 'course';
export const COURSE_DISHES = ['omelette', 'poach', 'rice'];
export const CHAPTERS = [
  { id: 'basics', need: 0, name: T('基本功', 'Basics'), dishes: ['fried', 'soft', 'scramble'] },
  { id: 'pan', need: 3, name: T('平底鍋', 'Pan skills'), dishes: ['omelette', 'tamago'] },
  { id: 'water', need: 6, name: T('水與蒸氣', 'Water & steam'), dishes: ['poach', 'steam', 'onsen'] },
  { id: 'wok', need: 10, name: T('大火快炒', 'Wok'), dishes: ['tomato', 'rice', 'caipu'] },
  { id: 'chef', need: 15, name: T('主廚特製', 'Chef’s specials'), dishes: ['soup', 'tea', COURSE_ID] },
];
export const COURSE_NEED = 24;
export const DISH_IDS = CHAPTERS.flatMap(c => c.dishes);
export const chapterOf = id => CHAPTERS.find(c => c.dishes.includes(id));
export const needOf = id => id === COURSE_ID ? COURSE_NEED : chapterOf(id)?.need ?? 0;
export const newProgress = () => ({ best: {}, mute: false, seen: {} });
/** A saved object read back: anything that is not a known dish with a sane score and 0–3 stars is dropped. */
export function cleanProgress(raw) {
  const p = newProgress();
  if (!raw || typeof raw !== 'object') return p;
  if (raw.best && typeof raw.best === 'object') for (const id of DISH_IDS) {
    const b = raw.best[id]; if (!b || typeof b !== 'object') continue;
    const s = Math.round(Number(b.s)), st = Math.round(Number(b.st));
    if (!Number.isFinite(s) || !Number.isFinite(st) || s < 1) continue;
    p.best[id] = { s: clamp(s, 1, SCORE_CAP), st: clamp(st, 0, 3) };
  }
  p.mute = raw.mute === true;
  if (raw.seen && typeof raw.seen === 'object') for (const c of CHAPTERS) if (raw.seen[c.id] === true) p.seen[c.id] = true;
  return p;
}
/** The older save (`eggkitchen.v1` = { best: { id: { s, st } } }, `eggkitchen.mute` = '1') as a progress object. */
export function migrateOld(oldJson, oldMute) {
  let raw = null;
  try { raw = JSON.parse(oldJson || 'null'); } catch { raw = null; }
  const p = cleanProgress(raw);
  p.mute = oldMute === '1';
  return p;
}
export const starsOf = (p, id) => p.best[id]?.st ?? 0;
export const totalStars = p => DISH_IDS.reduce((n, id) => n + starsOf(p, id), 0);
export const MAX_STARS = DISH_IDS.length * 3;
/** A dish is open when its chapter is (enough stars), or it already has stars from before the chapters existed. */
export const isOpen = (p, id) => totalStars(p) >= needOf(id) || starsOf(p, id) > 0;
/** Records a result; returns { newBest, opened: [dish ids that just became open] }. */
export function recordResult(p, id, score, stars) {
  const before = DISH_IDS.filter(d => isOpen(p, d)), prev = p.best[id];
  const newBest = !prev || score > prev.s;
  p.best[id] = { s: clamp(Math.max(prev?.s || 0, Math.round(score)), 1, SCORE_CAP), st: clamp(Math.max(prev?.st || 0, stars), 0, 3) };
  return { newBest, opened: DISH_IDS.filter(d => isOpen(p, d) && !before.includes(d)) };
}

// ---------- a player that follows the glowing hints (tests, and the page's ?debug=1 autoplay) ----------
/**
 * One decision for a hint-following cook: what to press or release and where to put the dial.
 * `o.heat` overrides the dial (a careless cook on full blast), `o.delay` waits that many kitchen seconds before each tap.
 */
export function botStep(k, mem, o = {}) {
  const h = hintOf(k);
  if (h.heat) { const want = o.heat ?? Math.round((h.heat[0] + h.heat[1]) / 2); if (k.heat !== want) k.heat = want; }
  else if (o.heat != null && k.heat !== o.heat) k.heat = o.heat;
  if (k.held) {
    const on = k.r.on[k.held], kind = kindOf(k, k.held);
    if (kind === 'crack') { if (k.crackP >= 0.45 && k.crackP <= 0.6) release(k, k.held); return; }
    const m = on.meter?.(k);
    const enough = m?.band ? m.v >= (m.band[0] + m.band[1]) / 2 : false;
    if (!h.acts.includes(k.held) || enough) release(k, k.held);
    return;
  }
  const id = h.acts[0];
  if (!id) { mem.wantSince = null; return; }
  if (mem.want !== id || mem.wantSince == null) { mem.want = id; mem.wantSince = k.t; }
  if (o.delay && kindOf(k, id) === 'tap' && k.t - mem.wantSince < o.delay) return;
  // a held pour that is already past the middle of its band: nothing more to add, wait for the step to move on
  const m = k.r.on[id].meter?.(k);
  if (kindOf(k, id) === 'hold' && m?.band && m.v >= (m.band[0] + m.band[1]) / 2) return;
  mem.wantSince = null;
  press(k, id);
}
/** Cook a whole dish by following the hints. Returns the finished kitchen (k.plated) or the one that ran out of time. */
export function botCook(r, o = {}) {
  const k = newKitchen(r, !!o.chef, false), mem = {}, dt = 1 / 30;
  for (let i = 0; i < (o.maxSec || 900) * 30 && !k.plated; i++) {
    botStep(k, mem, o); tick(k, dt); o.watch?.(k);
    if (k.burnt && !k.plated) fx.serve(k);
  }
  return k;
}
