// Egg Kitchen: the cooking models, the grading, the chapters and the save, all without a browser.
// Every dish is cooked here by a "cook" that follows the same hints the guided mode lights up (kitchen.js botCook), so a failure
// means the game itself would mislead a player: a hint that leads to a poor grade, a step that can never finish, a heat range
// that does not work.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import * as K from '../games/egg-kitchen/kitchen.js';
import { CLASSIC } from '../games/egg-kitchen/dishes-classic.js';
import { NEW } from '../games/egg-kitchen/dishes-new.js';

const DISHES = [...CLASSIC, ...NEW], BY = Object.fromEntries(DISHES.map(r => [r.id, r]));
const dir = new URL('../games/egg-kitchen/', import.meta.url);
const html = readFileSync(new URL('index.html', dir), 'utf8');
const DT = 1 / 30;

/** A scripted cook, for the runs that go wrong on purpose. Times are real seconds unless they say "kitchen". */
function cook(id) {
  const k = K.newKitchen(BY[id]);
  const c = {
    k,
    heat(n) { k.heat = n; return c; },
    wait(sec) { for (let i = 0; i < sec / DT && !k.plated; i++) K.tick(k, DT); return c; },
    waitKitchen(sec) { const end = k.t + sec; while (k.t < end && !k.plated) K.tick(k, DT); return c; },
    until(pred, maxSec = 600) { for (let i = 0; i < maxSec / DT && !pred(k) && !k.plated; i++) K.tick(k, DT); return c; },
    tap(act, n = 1) { for (let i = 0; i < n; i++) assert.equal(K.press(k, act), 'tap', `${id}: ${act} can be pressed (bar: ${k.r.acts(k)})`); return c; },
    hold(act, sec) { assert.ok(K.press(k, act), `${id}: ${act} can be held (bar: ${k.r.acts(k)})`); c.wait(sec); K.release(k, act); return c; },
    crack(n = 1) { for (let i = 0; i < n; i++) { K.press(k, 'crack'); c.until(q => q.crackP >= 0.45 && q.crackP <= 0.6, 5); K.release(k, 'crack'); } return c; },
    grade: () => K.gradeOf(k),
  };
  return c;
}

test('thirteen dishes, in five chapters, plus the full course', () => {
  assert.equal(DISHES.length, 13);
  assert.equal(new Set(DISHES.map(r => r.id)).size, 13, 'ids are unique');
  assert.deepEqual(CLASSIC.map(r => r.id), ['fried', 'soft', 'tomato', 'steam', 'tea'], 'the first five keep their ids (old saves use them)');
  assert.equal(K.CHAPTERS.length, 5);
  for (const id of K.DISH_IDS) assert.ok(id === K.COURSE_ID || BY[id], `${id} in a chapter exists`);
  for (const r of DISHES) assert.ok(K.chapterOf(r.id), `${r.id} is in a chapter`);
  assert.equal(K.DISH_IDS.length, 14);
  assert.equal(K.CHAPTERS[0].need, 0, 'the first chapter is open from the start');
  for (let i = 1; i < K.CHAPTERS.length; i++) {
    const before = K.CHAPTERS.slice(0, i).reduce((n, c) => n + c.dishes.length * 3, 0);
    assert.ok(K.CHAPTERS[i].need > K.CHAPTERS[i - 1].need, 'each chapter asks for more stars');
    assert.ok(K.CHAPTERS[i].need <= before * 0.6, `chapter ${i + 1} opens with two-star cooking in the earlier chapters (${K.CHAPTERS[i].need} of ${before})`);
  }
  assert.ok(K.COURSE_NEED <= (K.DISH_IDS.length - 1) * 2, 'the course opens with two stars on every dish');
  for (const id of K.COURSE_DISHES) assert.ok(BY[id], `course dish ${id}`);
});

test('every dish is complete, in both languages, and short where it is shown while cooking', () => {
  const pair = (o, what) => { assert.ok(o && typeof o.zh === 'string' && o.zh && typeof o.en === 'string' && o.en, `${what} has zh and en`); };
  const iconsInPage = new Set([...html.matchAll(/^\s{2}(\w+): '<(?:path|ellipse|rect|circle)/gm)].map(m => m[1]));
  for (const r of DISHES) {
    for (const f of ['name', 'key', 'intro', 'ing', 'mins']) pair(r[f], `${r.id}.${f}`);
    assert.ok(['pan', 'sqpan', 'wok', 'pot'].includes(r.vessel), `${r.id}.vessel`);
    assert.ok(r.diff >= 1 && r.diff <= 3 && r.speed > 0 && r.ff > 1, `${r.id} difficulty, speed`);
    assert.equal(r.nums.length, 3, `${r.id} shows three key numbers`);
    for (const [ic, tx] of r.nums) { pair(tx, `${r.id} number`); assert.ok(iconsInPage.has(ic), `${r.id} number icon ${ic} is drawn in the page`); }
    assert.ok(r.key.zh.length <= 30 && r.key.en.length <= 90, `${r.id} key line is one line`);
    assert.ok(r.steps.length >= 6 && r.steps.length <= 9, `${r.id} has 6–9 steps`);
    assert.equal(r.steps.at(-1).done({ plated: true }), true, `${r.id} ends on plating`);
    const k = K.newKitchen(r);
    for (const [i, s] of r.steps.entries()) {
      pair(s.s, `${r.id} step ${i + 1} short`); pair(s.t, `${r.id} step ${i + 1} full`); if (s.why) pair(s.why, `${r.id} step ${i + 1} why`);
      assert.ok(s.s.zh.length <= 24, `${r.id} step ${i + 1} zh short line is short: ${s.s.zh}`);
      assert.ok(s.s.en.length <= 52, `${r.id} step ${i + 1} en short line is short: ${s.s.en}`);
      assert.ok(iconsInPage.has(s.ic), `${r.id} step ${i + 1} icon ${s.ic} is drawn in the page`);
      const h = typeof s.heat === 'function' ? s.heat(k) : s.heat;
      if (h) assert.ok(h[0] >= 0 && h[1] <= 10 && h[0] <= h[1], `${r.id} step ${i + 1} heat range`);
    }
    for (const [id, on] of Object.entries(r.on)) {
      assert.ok(K.ACT[id], `${r.id}: action ${id} has a button`);
      assert.ok(iconsInPage.has(K.ACT[id].icon), `${r.id}: action ${id} icon ${K.ACT[id].icon}`);
      assert.equal(typeof on.at, 'function', `${r.id}: ${id} sits somewhere in the kitchen`);
      const kind = on.kind || K.ACT[id].kind || 'tap';
      assert.ok(kind === 'tap' ? on.go : kind === 'crack' ? on.crack && on.into : on.hold, `${r.id}: ${id} does something as a ${kind}`);
    }
    assert.ok(r.on.plate, `${r.id} can be plated`);
    assert.match(html, new RegExp(`VIEWS\\.${r.id} = \\{`), `${r.id} is drawn`);
    assert.match(html, new RegExp(`^  ${r.id}: '<`, 'm'), `${r.id} has a picture in the recipe book`);
  }
});

test('following the hints earns three stars on every dish, guided and in chef mode', () => {
  for (const r of DISHES) {
    const k = K.botCook(r), g = K.gradeOf(k);
    assert.ok(k.plated, `${r.id}: the hints lead all the way to the plate (stopped at step ${K.curStep(k) + 1})`);
    assert.equal(g.ruined, null, `${r.id}: not ruined`);
    assert.equal(g.stars, 3, `${r.id}: three stars (base ${g.base.toFixed(1)}: ${K.CRITERIA.map(c => `${c} ${g.crit[c].s}`).join(', ')})`);
    assert.ok(g.base >= 92, `${r.id}: a clean run scores high (${g.base.toFixed(1)})`);
    for (const c of K.CRITERIA) assert.ok(g.crit[c].s >= 85, `${r.id}: ${c} is not marked down on a clean run (${g.crit[c].s}: ${g.crit[c].n.en})`);
    assert.ok(g.score <= 1000, `${r.id}: guided score stays within 1000`);
    assert.equal(k.missed.size, 0, `${r.id}: no step is skipped on a clean run`);
    const chef = K.gradeOf(K.botCook(r, { chef: true }));
    assert.equal(chef.stars, 3, `${r.id}: chef mode can reach three stars too`);
    assert.ok(chef.score > g.score && chef.score <= K.SCORE_CAP, `${r.id}: chef mode scores ×1.2, capped at ${K.SCORE_CAP} (${chef.score})`);
  }
});

test('both ends of every heat range the dial shows still work', () => {
  for (const r of DISHES) for (const end of [0, 1]) {
    const k = K.newKitchen(r), mem = {};
    for (let i = 0; i < 900 / DT && !k.plated; i++) { K.botStep(k, mem); const h = K.hintOf(k).heat; if (h) k.heat = h[end]; K.tick(k, DT); }
    const g = K.gradeOf(k);
    assert.ok(k.plated, `${r.id}: finishes at the ${end ? 'high' : 'low'} end of each range (stuck at step ${K.curStep(k) + 1}: ${r.steps[K.curStep(k)]?.s.en})`);
    assert.equal(g.stars, 3, `${r.id}: three stars at the ${end ? 'high' : 'low'} end (base ${g.base.toFixed(1)})`);
  }
});

test('the guided mode can always finish the dish, whatever the cook did first', () => {
  const rng = seed => () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  for (const r of DISHES) for (let seed = 1; seed <= 12; seed++) {
    const R = rng(seed * 7919), k = K.newKitchen(r), mem = {};
    for (let i = 0; i < (3 + R() * 45) / DT && !k.plated && !k.burnt; i++) {       // a while of random button mashing…
      if (R() < 0.05) k.heat = Math.floor(R() * 11);
      if (k.held) { if (R() < 0.04) K.release(k, k.held); }
      else if (R() < 0.08) { const a = r.acts(k).filter(id => id !== 'plate' || R() < 0.02); if (a.length) K.press(k, a[Math.floor(R() * a.length)]); }
      K.tick(k, DT);
    }
    if (k.held) K.release(k, k.held);
    for (let i = 0; i < 1500 / DT && !k.plated && !k.burnt; i++) { K.botStep(k, mem); K.tick(k, DT); }   // …then follow the hints
    assert.ok(k.plated || k.burnt, `${r.id} seed ${seed}: stuck at step ${K.curStep(k) + 1} "${r.steps[K.curStep(k)]?.s.en}" with [${r.acts(k)}] on the bar`);
    const g = K.gradeOf(k);
    assert.ok(Number.isFinite(g.base) && g.base >= 0 && g.base <= 100, `${r.id} seed ${seed}: a sane grade (${g.base})`);
    assert.ok(Number.isInteger(g.score) && g.score >= 1 && g.score <= 1000, `${r.id} seed ${seed}: a sane score (${g.score})`);
    for (const c of K.CRITERIA) { assert.ok(g.crit[c].s >= 0 && g.crit[c].s <= 100, `${r.id}: ${c} in 0–100`); assert.ok(g.crit[c].n?.zh && g.crit[c].n?.en, `${r.id}: ${c} has a note`); }
  }
});

test('the weights of the six criteria add up to one on every dish', () => {
  for (const r of DISHES) {
    const g = r.grade(K.newKitchen(r));
    assert.ok(Math.abs(K.CRITERIA.reduce((n, c) => n + g.w[c], 0) - 1) < 1e-9, `${r.id}: weights sum to 1`);
    assert.equal(K.gradeOf(K.newKitchen(r)).stars, 0, `${r.id}: serving nothing earns nothing`);
  }
});

// ---------- what goes wrong, dish by dish: each is the mistake the dish is there to teach ----------
const full = { heat: 10, delay: 40 };       // the dial on full and slow hands

test('fried egg: full heat and slow hands burn it', () => {
  const g = K.gradeOf(K.botCook(BY.fried, full));
  assert.equal(g.ruined, 'burnt'); assert.equal(g.stars, 0); assert.ok(g.crit.colour.s <= 20);
});
test('fried egg: medium (5) is enough to reach a shimmer, and a cold pan makes it stick', () => {
  const c = cook('fried').crack().heat(5).hold('oil', 1.2).until(k => k.T >= 135, 120);
  assert.ok(c.k.T >= 135, 'heat 5 gets the pan to 135 °C (it used to stall below the step’s target)');
  const cold = cook('fried').crack().hold('oil', 1.2).tap('slide');
  assert.equal(cold.k.stuck, true);
  cold.heat(6).until(k => k.w[0] > 0.95 && k.b[0] > 0.22, 300).tap('flip').waitKitchen(40).tap('salt').tap('plate');
  assert.ok(cold.grade().crit.method.s <= 60 && cold.grade().crit.texture.s <= 70, 'a cold start is marked down for method and texture');
});
test('jammy eggs: six and a half minutes is jammy; twelve at a rolling boil with no ice bath is not', () => {
  const good = K.botCook(BY.soft);
  assert.ok(K.yolkOf(good.e) >= 0.22 && K.yolkOf(good.e) <= 0.55, `a jammy yolk (${K.yolkOf(good.e).toFixed(2)})`);
  const c = cook('soft').heat(10).hold('fill', 4).hold('lower', 0.5);     // dropped into cold water
  assert.equal(c.k.dropped, true);
  c.waitKitchen(1000).tap('lift').tap('peel', 4).tap('plate');
  const g = c.grade();
  assert.ok(g.stars <= 1, `overboiled, dropped, never iced: ${g.stars} stars (base ${g.base.toFixed(1)})`);
  assert.ok(g.crit.done.s <= 50 && g.crit.method.s <= 20);
});
test('tomato and egg: full heat and slow hands leave dry eggs and scorched tomato', () => {
  const g = K.gradeOf(K.botCook(BY.tomato, full));
  assert.ok(g.stars <= 1, `${g.stars} stars`); assert.ok(g.crit.done.s <= 30);
});
test('steamed custard: a hard boil makes honeycomb, and with no boil it never sets', () => {
  const g = K.gradeOf(K.botCook(BY.steam, full));
  assert.ok(g.stars <= 1, `${g.stars} stars at full heat`); assert.ok(g.crit.texture.s <= 40 && g.crit.colour.s <= 50);
  const low = cook('steam').heat(10).crack(2).tap('salt').hold('beat', 1.6).hold('water', 3.8).tap('strain').tap('cover').until(k => k.T >= 99, 400).tap('steam').heat(3).waitKitchen(1500);
  assert.ok(low.k.S < 0.5, `below the boil there is no steam: the custard stays liquid (${low.k.S.toFixed(2)})`);
});
test('tea eggs: a night on the counter, no tea and a hard boil are all marked down', () => {
  const good = K.botCook(BY.tea);
  assert.equal(good.soak, 'fridge'); assert.ok(good.tea >= 2 && good.soy >= 45, 'the hints ask for enough tea and soy to colour the eggs');
  const c = cook('tea').tap('eggs').hold('fill', 4).heat(10).until(k => k.boiled > 120, 600).tap('ice').tap('tap', 8).tap('back').hold('soy', 1).tap('lid').waitKitchen(400).tap('soak').tap('soakC').tap('peel').tap('plate');
  const g = c.grade();
  assert.ok(g.stars <= 1, `${g.stars} stars (base ${g.base.toFixed(1)})`);
  assert.ok(g.crit.method.s <= 30, 'room-temperature soaking is the big mistake');
});
test('soft scramble: high heat makes tough, brown eggs', () => {
  const g = K.gradeOf(K.botCook(BY.scramble, full));
  assert.ok(g.stars <= 1, `${g.stars} stars`); assert.ok(g.crit.done.s <= 50 && g.crit.texture.s <= 60);
});
test('French omelette: a pale roll gets three stars, a browned or torn one does not', () => {
  const good = K.botCook(BY.omelette);
  assert.ok(good.b <= 0.1, `no colour on a clean run (${good.b.toFixed(3)})`); assert.equal(good.torn, false); assert.equal(good.rolled, true);
  const g = K.gradeOf(K.botCook(BY.omelette, full));
  assert.equal(g.stars, 0, 'full heat burns it');
  const c = cook('omelette').crack(3).tap('salt').hold('beat', 3.6).heat(5).tap('butter').until(k => k.T >= 125, 200).tap('pour').tap('roll');   // rolled while still liquid
  assert.equal(c.k.torn, true);
  c.tap('plate');
  assert.ok(c.grade().stars <= 1, 'rolled raw: torn and runny');
});
test('tamagoyaki: three layers rolled at 80 %; scorched or unoiled layers are marked down', () => {
  const good = K.botCook(BY.tamago);
  assert.equal(good.rolls, 3); assert.ok(good.sets.every(s => s >= 0.6 && s <= 1), `each layer rolled at 60–100 % (${good.sets.map(s => s.toFixed(2))})`); assert.equal(good.stuck, 0);
  const g = K.gradeOf(K.botCook(BY.tamago, full));
  assert.equal(g.stars, 0, 'full heat burns the first layer');
  const c = cook('tamago').crack(3).tap('sugar', 2).tap('drizzle').hold('beat', 2.2).heat(5).until(k => k.T >= 110, 200);
  c.tap('layer').tap('roll');                                           // no oil, rolled at once
  assert.equal(c.k.stuck, 1); assert.equal(c.k.tornN, 1);
  c.tap('plate');
  assert.ok(c.grade().stars <= 1, 'one raw, torn layer');
});
test('poached egg: a bare simmer with vinegar and a swirl holds together; a rolling boil shreds it', () => {
  const good = K.botCook(BY.poach);
  assert.ok(good.Tin >= 85 && good.Tin < 99.5 && good.boilIn === 0, `slipped in under the boil (${good.Tin.toFixed(1)} °C)`); assert.ok(good.rag <= 0.15);
  assert.ok(good.y >= 0.2 && good.y <= 0.62 && good.w >= 0.95, 'set white, runny yolk at three minutes');
  const c = cook('poach').heat(10).hold('fill', 4).until(k => k.boil > 0.5, 600).crack().tap('slip').waitKitchen(420).tap('scoop').tap('plate');
  const g = c.grade();
  assert.ok(c.k.rag > 0.8, 'the white is in shreds');
  assert.ok(g.stars <= 1, `${g.stars} stars (base ${g.base.toFixed(1)})`); assert.ok(g.crit.colour.s <= 10 && g.crit.method.s <= 50);
});
test('onsen egg: 65–72 °C sets the yolk and not the white; boiling water makes an ordinary boiled egg', () => {
  const good = K.botCook(BY.onsen);
  assert.ok(good.e.Tymax >= 63.6 && good.e.Tymax <= 69.2, `yolk at ${good.e.Tymax.toFixed(1)} °C`); assert.ok(good.e.Twmax <= 76, `white stayed under 76 °C (${good.e.Twmax.toFixed(1)})`);
  assert.ok(good.Tin <= 78 && good.Tin >= 66, `eggs went in at ${good.Tin.toFixed(1)} °C after the cold water`);
  const c = cook('onsen').heat(10).hold('fill', 3.5).until(k => k.T >= 99, 600).hold('lower', 1.3).waitKitchen(720).tap('ice').crack().tap('plate');
  const g = c.grade();
  assert.ok(g.stars <= 1, `${g.stars} stars (base ${g.base.toFixed(1)})`); assert.ok(g.crit.colour.s <= 10, 'the white set hard');
  const cool = cook('onsen').heat(10).hold('fill', 3.5).until(k => k.T >= 99, 600).heat(0).tap('cold', 2).hold('lower', 1.3).tap('lid').waitKitchen(1080).tap('ice').crack().tap('drizzle').tap('plate');
  assert.ok(cool.grade().crit.done.s < 80, 'with the heat off the pot cools and the yolk stays thin: the low flame is what holds it');
});
test('egg fried rice: day-old rice in a hot wok; fresh rice in a warm one turns to mush', () => {
  const good = K.botCook(BY.rice);
  assert.equal(good.rice, 'cold'); assert.ok(good.Tpour >= 190); assert.ok(good.m <= 0.18 && good.m >= 0.04 && good.clump <= 0.15 && good.hei >= 0.6);
  const c = cook('rice').tap('riceH').crack(2).hold('beat', 2.8).heat(4).hold('oil', 1.5).wait(5).tap('pour').waitKitchen(15).tap('riceIn').hold('toss', 4).tap('plate');
  const g = c.grade();
  assert.ok(g.stars <= 1, `${g.stars} stars (base ${g.base.toFixed(1)})`); assert.ok(g.crit.done.s <= 20 && g.crit.method.s <= 50);
  const burnt = K.gradeOf(K.botCook(BY.rice, full));
  assert.equal(burnt.ruined, 'burnt', 'left untossed on full heat, it scorches');
});
test('radish omelette: rinsed, fragrant, golden on both sides; unrinsed and salted is far too salty', () => {
  const good = K.botCook(BY.caipu);
  assert.ok(good.rinse >= 0.8 && good.rinse <= 1.3 && good.fr >= 0.8 && good.mixed && good.flipped); assert.ok(Math.min(...good.b) >= 0.3 && Math.max(...good.b) <= 0.85);
  assert.equal(good.salt, 0, 'the hints never ask for salt');
  assert.equal(K.gradeOf(K.botCook(BY.caipu, full)).stars, 0, 'full heat burns it');
  const c = cook('caipu').tap('radish').heat(5).hold('toss', 3).crack(3).hold('beat', 3).tap('salt', 2).tap('mix').heat(8).hold('oil', 2.5).until(k => k.T >= 180, 200).tap('pour').tap('push', 3).heat(5)
    .until(k => k.S >= 0.7 && k.b[0] >= 0.35, 300).tap('flip').until(k => k.S >= 0.97 && k.b[1] >= 0.3, 300).tap('plate');
  const g = c.grade();
  assert.ok(g.crit.season.s <= 10, `unrinsed radish plus salt (${g.crit.season.s})`); assert.ok(g.stars <= 2, 'one criterion that low is never a three-star dish');
});
test('egg drop soup: off the boil in a thin stream; into a rolling boil and stirred at once it is foam and bits', () => {
  const good = K.botCook(BY.soup);
  assert.ok(good.good >= 0.95 && good.foam === 0 && good.cloud === 0 && !good.early && good.boiled, 'every bit of egg went in under the boil');
  const c = cook('soup').heat(10).hold('fill', 3.2).until(k => k.boil > 0.5, 600).crack(2).hold('stream', 4.2).tap('nudge', 5).waitKitchen(120).tap('plate');
  const g = c.grade();
  assert.ok(c.k.foam > 0.9); assert.ok(g.stars <= 1, `${g.stars} stars (base ${g.base.toFixed(1)})`); assert.ok(g.crit.colour.s <= 10 && g.crit.method.s <= 60);
});

// ---------- the engine ----------
test('pressing, holding and cracking', () => {
  const k = K.newKitchen(BY.fried);
  assert.equal(K.press(k, 'flip'), null, 'an action that is not on the bar does nothing');
  assert.equal(K.press(k, 'crack'), 'crack');
  assert.equal(K.press(k, 'oil'), null, 'one held action at a time');
  for (let i = 0; i < 10; i++) K.tick(k, DT);
  assert.deepEqual(K.release(k, 'crack'), { kind: 'crack', soft: true }, 'let go too early: nothing breaks');
  assert.equal(k.cracked, 0);
  K.press(k, 'crack'); for (let i = 0; i < 38; i++) K.tick(k, DT);          // near the top of the swing
  const hard = K.release(k, 'crack');
  assert.ok(hard.bits >= 1 && k.shells === hard.bits, 'too hard: shell in the bowl');
  assert.deepEqual(K.hintOf(k).acts, ['fish'], 'the guided mode asks for the shell to be fished out');
  for (let i = 0; i < hard.bits; i++) K.press(k, 'fish');
  assert.equal(K.press(k, 'oil'), 'hold'); for (let i = 0; i < 30; i++) K.tick(k, DT);
  assert.deepEqual(K.release(k, 'oil'), { kind: 'hold' });
  assert.ok(k.oil > 10 && k.oil < 14, `a second of pouring is about a tablespoon (${k.oil.toFixed(1)} ml)`);
});
test('a pan with the heat off never drops below room temperature, and the heat can always be read back', () => {
  const k = K.newKitchen(BY.tamago);
  k.L = { set: 0, b: 0 }; k.rolls = 2;
  for (let i = 0; i < 3000; i++) K.tick(k, DT);
  assert.ok(k.T >= K.ROOM - 0.01, `pan at ${k.T.toFixed(1)} °C`);
});
test('a step the cook went past is skipped, so the hints move on', () => {
  const c = cook('tomato').crack(1);
  c.tap('pour');                                                         // one egg, unbeaten, no salt, straight into a cold wok
  const h = K.hintOf(c.k);
  assert.ok(c.k.missed.has(1) && c.k.missed.has(2), 'cracking and beating are marked as missed');
  assert.ok(h.acts.length > 0, `something still glows (${h.acts})`);
});

// ---------- stars, chapters, the save ----------
test('progress: unknown dishes and odd numbers are dropped on load', () => {
  const p = K.cleanProgress({ best: { fried: { s: 950, st: 3 }, soft: { s: 99999, st: 9 }, nope: { s: 5, st: 1 }, tea: { s: 'x', st: 2 }, steam: { s: -4, st: 1 }, rice: null, poach: { s: 500.6, st: 1.2 } }, mute: 'yes', extra: { wok: true } });
  assert.deepEqual(p.best, { fried: { s: 950, st: 3 }, soft: { s: 1200, st: 3 }, poach: { s: 501, st: 1 } });
  assert.equal(p.mute, false); assert.deepEqual(Object.keys(p).sort(), ['best', 'mute'], 'nothing unknown is carried along');
  for (const bad of [null, 'x', 7, [], { best: 5 }]) assert.deepEqual(K.cleanProgress(bad), K.newProgress());
});
test('progress: the older save moves over, and its dishes stay open', () => {
  const p = K.migrateOld(JSON.stringify({ best: { fried: { s: 800, st: 2 }, tomato: { s: 700, st: 2 }, tea: { s: 990, st: 3 } } }), '1');
  assert.equal(K.totalStars(p), 7); assert.equal(p.mute, true);
  assert.ok(K.isOpen(p, 'tea'), 'tea eggs were already earned, so they stay open though chapter 5 needs 15 stars');
  assert.ok(K.isOpen(p, 'poach') && !K.isOpen(p, 'rice') && !K.isOpen(p, 'soup'), '7 stars open chapters 1–3');
  assert.deepEqual(K.migrateOld('{broken', null), K.newProgress());
});
test('progress: stars open chapters in order, and a result reports what it opened', () => {
  const p = K.newProgress();
  assert.deepEqual(K.DISH_IDS.filter(id => K.isOpen(p, id)), ['fried', 'soft', 'scramble']);
  assert.deepEqual(K.recordResult(p, 'fried', 870, 2), { newBest: true, opened: [] });
  const r = K.recordResult(p, 'soft', 600, 1);
  assert.deepEqual(r.opened, ['omelette', 'tamago'], 'three stars open the pan chapter');
  assert.deepEqual(K.recordResult(p, 'fried', 400, 1), { newBest: false, opened: [] }); assert.deepEqual(p.best.fried, { s: 870, st: 2 }, 'a worse run changes nothing');
  K.recordResult(p, 'fried', 500, 3); assert.deepEqual(p.best.fried, { s: 870, st: 3 }, 'best score and best stars are kept separately');
  for (const id of K.DISH_IDS.filter(d => d !== K.COURSE_ID)) K.recordResult(p, id, 700, 2);
  assert.ok(K.isOpen(p, K.COURSE_ID), 'two stars everywhere opens the full course');
  assert.equal(K.MAX_STARS, 42);
});
test('the full course is the average of its three dishes, and one ruined dish caps it at a star', () => {
  const g = (base, ruined = null, chef = false) => ({ base, ruined, score: Math.max(1, Math.round(base * 10 * (ruined ? 0.2 : 1) * (chef ? 1.2 : 1))) });
  assert.deepEqual(K.courseResult([g(100), g(90), g(95)], false), { score: 950, base: 95, stars: 3, chef: false });
  assert.equal(K.courseResult([g(100, null, true), g(100, null, true), g(100, null, true)], true).score, 1200);
  const r = K.courseResult([g(100), g(100), g(60, 'burnt')], false);
  assert.equal(r.stars, 1); assert.equal(r.score, Math.round((1000 + 1000 + 120) / 3));
  assert.equal(K.courseResult([g(100), g(100)], false).stars, 0, 'an unfinished course earns no stars');
  assert.ok(K.courseResult([g(100, null, true), g(100, null, true), g(100, null, true)], true).score <= K.SCORE_CAP);
});

// ---------- the page ----------
test('the page loads the engine and keeps progress with the shared device save', () => {
  for (const f of ['kitchen.js', 'dishes-classic.js', 'dishes-new.js']) { assert.ok(existsSync(new URL(f, dir)), f); assert.match(html, new RegExp(`from '\\./${f.replace('.', '\\.')}'`)); }
  const m = html.match(/import \{ loadSave, writeSave \} from '([^']+)'/);
  assert.ok(m && existsSync(new URL(m[1], dir)), 'imports ../shared/save.js');
  assert.match(html, /const SAVE_SLUG = 'egg-kitchen'/);
  assert.match(html, /prog = cleanProgress\(saved\)/, 'a save is checked before it is used');
  assert.match(html, /migrateOld\(old, mute\)/, 'the older keys are moved over once');
  assert.doesNotMatch(html, /localStorage\.setItem\('eggkitchen/, 'nothing writes the old keys any more');
  for (const f of ['kitchen.js', 'dishes-classic.js', 'dishes-new.js']) assert.doesNotMatch(readFileSync(new URL(f, dir), 'utf8'), /\b(document|window|localStorage)\b/, `${f} stays free of the page`);
});
test('the page records one run per dish, or one per full course, and every word exists in both languages', () => {
  assert.equal(html.match(/GameScores\?\.record\(/g)?.length, 2, 'two record calls: a dish, or the meal');
  assert.match(html, /if \(!course\) window\.GameScores\?\.record\(\{ score: g\.score, daily: k\.daily \}\);/);
  assert.match(html, /else if \(meal\) window\.GameScores\?\.record\(\{ score: meal\.score, daily: false \}\);/);
  assert.match(html, /data-promo data-scores/, 'the end card still carries the shared score line and share button');
  const words = html.slice(html.indexOf('const WORDS = {'), html.indexOf('function initialLang'));
  const zh = words.slice(words.indexOf('zh: {'), words.indexOf('en: {')), en = words.slice(words.indexOf('en: {'));
  const keys = s => new Set([...s.matchAll(/(?:^|[\s,{])(\w+): '/g)].map(m => m[1]));
  const kz = keys(zh), ke = keys(en);
  for (const k of kz) assert.ok(ke.has(k), `${k} has an English text`);
  for (const k of ke) assert.ok(kz.has(k), `${k} has a Chinese text`);
  const used = new Set([...html.matchAll(/\btr\('(\w+)'/g)].map(m => m[1]).concat([...html.matchAll(/data-i="(\w+)"/g)].map(m => m[1])));
  for (const f of ['dishes-classic.js', 'dishes-new.js']) for (const m of readFileSync(new URL(f, dir), 'utf8').matchAll(/\btr\('(\w+)'/g)) used.add(m[1]);
  for (const k of used) if (!k.endsWith('_')) assert.ok(kz.has(k), `the word "${k}" is defined`);
  for (const c of K.CRITERIA) assert.ok(kz.has('crit_' + c), `crit_${c} is defined`);
});
