// Egg Kitchen: the newer dishes (soft scramble, French omelette, tamagoyaki, poached egg, onsen egg, egg fried rice,
// preserved-radish omelette, egg drop soup). Same shape as dishes-classic.js; the drawing lives in index.html (VIEWS).
// Temperatures and times are real kitchen numbers, simplified: each model keeps the two or three things that decide the dish.
import { T, L, P, P_BOWL, P_PAN, P_POT, fx, clamp, sat, panStep, potStep, eggHeat, brownRate, band, note, browningCss, browningWord } from './kitchen.js';

const sfx = new Proxy({}, { get: (_, n) => (...a) => fx.sfx[n]?.(...a) });
const toast = (...a) => fx.toast(...a), bumpObj = n => fx.bumpObj(n), tr = (k, v) => fx.tr(k, v);
const serve = k => fx.serve(k);
const pct = v => `${Math.round(sat(v) * 100)}%`;
const deg = v => `${Math.round(v)}°C`;

// ---------- the bits every egg dish shares ----------
const crackOn = { at: () => P.carton, into: () => P_BOWL, crack(k, bits) { k.cracked++; k.shells += bits; if (k.beat > 0.3) k.beat *= 0.7; } };
const fishOn = { at: () => P_BOWL, go(k) { k.shells--; } };
const beatOn = (lo, hi = 1.5, rate = 0.3) => ({ at: () => P_BOWL, tool: 'whisk', to: () => P_BOWL,
  hold(k, dt) { if (k.cracked) k.beat = Math.min(1.5, k.beat + dt * rate); },
  meter: k => ({ v: k.beat, max: 1.5, band: [lo, hi], txt: hi < 1.5 && k.beat > hi ? L(T('起泡了！', 'frothy!')) : pct(k.beat), lbl: tr('beaten') }) });
const shellNote = n => n ? T(`吃到 ${n} 片蛋殼，喀滋！`, `${n} bit${n > 1 ? 's' : ''} of shell. Crunch!`) : T('一片蛋殼都沒有。', 'Not a speck of shell.');
const saltScore = (v, none = 55) => v === 0 ? none : band(v, 1, 2.5, 0, 30);
const saltNote = v => v === 0 ? T('忘了鹽，淡淡的。', 'No salt: it tastes flat.') : v > 2.5 ? T('太鹹了，一小撮就夠。', 'Too salty: one pinch is plenty.') : T('鹹淡剛好。', 'Seasoned just right.');
/** Butter left alone in a hot pan goes past nutty to burnt. */
const butterStep = (k, dt) => { if (k.butter > 0 && !k.eggsIn && k.T > 135) k.bb += (k.T - 135) * 0.0006 * dt; };
/** A thin sheet of egg on butter or oil colours faster than a thick fried egg. */
const sheetBrown = T => Math.pow(Math.max(0, T - 115), 1.3) * 1.1e-4;
const panNose = (k, hot) => k.T < 60 ? tr('noseCold') : k.T >= hot ? tr('noseShimmer') : tr('noseWarm');

export const NEW = [];

/* ===== soft scrambled eggs ===== */
NEW.push({
  id: 'scramble', speed: 4, ff: 3, diff: 1, eggs: 3, vessel: 'pan', mins: T('5 分鐘', '5 min'),
  name: T('滑嫩炒蛋', 'Soft scrambled eggs'),
  key: T('小火、一直攪，還亮亮的就起鍋', 'Low heat, keep stirring, off while still glossy'),
  nums: [['flame', T('3–4', '3–4')], ['thermo', T('約 100°C', 'about 100 °C')], ['clock', T('2–3 分鐘', '2–3 min')]],
  ing: T('蛋 3 · 奶油 10 g · 鹽一小撮', '3 eggs · 10 g butter · pinch of salt'),
  intro: T('西式早餐的炒蛋：小火、奶油、不停地攪，蛋會變成細細軟軟的凝乳。離火後還會繼續熟，所以要提早起鍋。', 'Breakfast scrambled eggs: low heat, butter and constant stirring give small, soft curds. They keep cooking off the heat, so take them out early.'),
  ingr: [[T('雞蛋', 'Eggs'), T('3 顆', '3')], [T('奶油', 'Butter'), T('10 g', '10 g')], [T('鹽', 'Salt'), T('一小撮', 'a pinch')]],
  steps: [
    { s: T('敲 3 顆蛋', 'Crack 3 eggs'), ic: 'egg', t: T('打 3 顆蛋到碗裡。', 'Crack 3 eggs into the bowl.'), why: T('在平的檯面上敲，殼渣比較少。', 'Tap them on the flat counter for fewer shell shards.'),
      done: k => k.cracked >= 3 && !k.shells, past: k => k.eggsIn, acts: k => k.shells ? ['fish'] : ['crack'] },
    { s: T('鹽 1 次 · 打勻', '1 salt · beat smooth'), ic: 'whisk', t: T('加一小撮鹽，打到看不見一條條的蛋白。', 'Add a pinch of salt and beat until no streaks of white remain.'), why: T('先加鹽，蛋比較嫩、不出水；打勻了凝乳才細緻。', 'Salting first keeps the eggs tender; an even mix gives fine curds.'),
      done: k => k.saltE > 0 && k.beat >= 0.8, past: k => k.eggsIn, acts: k => k.saltE > 0 ? ['beat'] : ['salt'] },
    { s: T('火力 3–4 · 奶油融到冒小泡', 'Heat 3–4 · melt butter till it foams'), ic: 'butter', t: T('小火（3–4）熱鍋，放 10 g 奶油，融化、冒小泡就好，不要變褐色。', 'Warm the pan on low (3–4), add 10 g butter and let it melt and foam. It must not brown.'),
      why: T('鍋子約 100°C 就夠。太燙蛋一下鍋就結成硬塊，奶油也會焦。', 'About 100 °C is plenty. Any hotter and the eggs seize into tough lumps, and the butter burns.'),
      done: k => k.eggsIn || (k.butter > 0 && k.T >= 85), acts: k => k.butter < 1 ? ['butter'] : [], heat: [3, 4] },
    { s: T('倒蛋液', 'Pour the eggs in'), ic: 'pan', t: T('倒入蛋液。', 'Pour in the eggs.'), done: k => k.eggsIn, acts: () => ['pour'] },
    { s: T('一直攪 · 八分熟就停', 'Stir nonstop · stop at 80 %'), ic: 'spatula', t: T('用鍋鏟不停地攪和刮鍋底，凝成細細軟軟、還亮亮濕濕的八分熟。', 'Stir and scrape the bottom without stopping, until it forms small soft curds that are still wet and glossy: about 80 % set.'),
      why: T('一直攪，蛋才不會結成一大片；鍋子太燙就先離火幾秒。', 'Constant stirring stops it setting in one sheet; if the pan runs hot, lift it off for a few seconds.'),
      done: k => k.D >= 0.75, acts: () => ['stir'], heat: [3, 4] },
    { s: T('馬上盛盤', 'Plate at once'), ic: 'plate', t: T('還亮亮的就馬上盛盤。', 'Plate it at once, while it still shines.'), why: T('餘溫會讓蛋再熟一成；等到看起來全熟才起鍋就太老了。', 'Carry-over heat sets it another 10 %; if it looks done in the pan, it is overdone on the plate.'),
      done: k => k.plated, acts: () => ['plate'] },
  ],
  init(k) { k.saltE = 0; k.butter = 0; k.bb = 0; k.eggsIn = false; k.D = 0; k.bE = 0; k.stirT = 0; k.eggT = 0; k.Tpour = 0; k.Tmax = 0; k.stirring = false; k.inDish = 0; k.burnt = false; },
  acts(k) {
    if (!k.eggsIn) { const a = []; if (k.cracked < 3) a.push('crack'); if (k.shells) a.push('fish'); if (k.cracked) a.push('salt', 'beat'); a.push('butter'); if (k.cracked) a.push('pour'); return a; }
    return ['stir', 'salt', 'plate'];
  },
  on: {
    crack: crackOn, fish: fishOn, beat: beatOn(0.8),
    salt: { at: () => P.salt, tool: 'salt', to: k => k.eggsIn ? P_PAN : P_BOWL, go(k) { k.saltE += 1.5; } },
    butter: { at: () => P.butter, go(k) { k.butter += 10; k.butterAt = fx.now(); sfx.plop(); bumpObj('pan'); } },
    pour: { at: () => P_BOWL, go(k) { k.eggsIn = true; k.Tpour = k.T; k.T -= 20; k.inDish += k.shells; k.shells = 0; k.timer = k.t; sfx.plop(); if (k.Tpour > 120) sfx.spit(); bumpObj('pan'); } },
    stir: { l: T('攪拌', 'Stir'), at: () => P_PAN, tool: 'spatulaS', to: () => P_PAN, hold(k) { k.stirring = true; }, up(k) { k.stirring = false; } },
    plate: { at: () => P_PAN, go: serve },
  },
  sim(k, dt) {
    panStep(k, dt, k.eggsIn ? 22 * (1 - sat(k.D)) : 0);
    butterStep(k, dt);
    if (!k.eggsIn) return;
    const T = k.T, rate = clamp((T - 62) / 60, 0, 1.8) * 0.0085, br = Math.pow(Math.max(0, T - 125), 1.4) * 2.2e-5;
    k.Tmax = Math.max(k.Tmax, T); k.eggT += dt;
    if (k.stirring) { k.D += rate * dt; k.stirT += dt; k.bE += br * 0.2 * dt; } else { k.D += rate * 0.8 * dt; k.bE += br * dt; }
    if (k.bE > 1.9) k.burnt = true;
  },
  smoke: k => sat((k.bE - 0.9) * 1.5) + sat((k.bb - 0.8) * 1.2),
  sound: k => ({ sizzle: k.eggsIn ? sat((k.T - 100) / 90) * 0.4 : k.butter ? sat((k.T - 95) / 80) * 0.2 : 0 }),
  gauges: k => [
    { l: tr('pT'), v: k.T / 260, txt: deg(k.T), band: [85 / 260, 125 / 260], c: '#ff7a59' },
    !k.eggsIn && k.cracked > 0 && { l: tr('beaten'), v: Math.min(1, k.beat), txt: pct(k.beat), band: [0.8, 1], c: '#ffd25a' },
    k.eggsIn && { l: tr('set'), v: k.D / 1.3, txt: pct(k.D), band: [0.75 / 1.3, 0.92 / 1.3], c: '#ffd25a' },
  ],
  nose(k) { return this.smoke(k) > 0.4 ? tr('noseBurnt') : k.eggsIn ? (k.T > 135 ? tr('noseSizzle') : L(T('奶油香，蛋慢慢凝固', 'Buttery; the eggs are slowly setting'))) : k.butter && k.T >= 85 ? L(T('奶油冒小泡了', 'The butter is foaming')) : panNose(k, 999); },
  timerGoal: () => null,
  cam: k => !k.eggsIn && (k.cracked < 3 || k.beat < 0.8 || k.shells) ? 'prep' : 'stove',
  grade(k) {
    const D = k.eggsIn ? k.D + 0.07 : 0;
    const ruined = k.burnt ? 'burnt' : !k.eggsIn || D < 0.5 ? 'raw' : null;
    const done = note(band(D, 0.8, 1.02, 220, 230), D < 0.8 ? T('還太生、水水的：再多攪幾秒。', 'Still runny: a few more seconds of stirring.') : D > 1.15 ? T('炒太老了，又乾又粉：還亮亮的就要起鍋。', 'Overcooked and dry: take it off while it still shines.')
      : D > 1.02 ? T('稍微過頭一點：早幾秒起鍋。', 'A touch past creamy: off a few seconds sooner.') : T('滑嫩濕潤，剛剛好！', 'Creamy and moist. Spot on!'));
    const colour = note(band(k.bE, 0, 0.12, 0, 160) - Math.min(40, k.bb * 60), k.bb > 0.4 ? T('奶油燒焦了，蛋帶褐色和苦味。', 'The butter burned, so the eggs are flecked brown and bitter.') : k.bE > 0.12 ? T('蛋上色了：炒蛋要淡黃色，火太大。', 'The eggs took colour: they should stay pale yellow. Too much heat.') : T('漂亮的淡黃色。', 'A lovely pale yellow.'));
    const share = k.eggT ? k.stirT / k.eggT : 0;
    let tx = 100, tn = null;
    if (share < 0.6) { tx -= (0.6 - share) * 110; tn = T('沒有一直攪，結成一大塊：要不停地攪。', 'Left to sit, it set in one slab: keep stirring.'); }
    if (k.Tmax > 130) { tx -= Math.min(45, (k.Tmax - 130) * 1.2); tn = tn || T('鍋太燙，蛋變硬還出水：用小火。', 'The pan was too hot: tough curds that weep. Keep the heat low.'); }
    const texture = note(tx, tn || T('細細軟軟的凝乳。', 'Small, soft curds.'));
    const season = note(saltScore(k.saltE), saltNote(k.saltE));
    const clean = note(100 - k.inDish * 35, shellNote(k.inDish));
    let me = 100; const mn = [];
    if (k.eggsIn) {
      if (!k.butter) { me -= 30; mn.push(T('沒放奶油，蛋黏鍋了。', 'No butter: the eggs stuck.')); } else if (k.butter > 25) { me -= 10; mn.push(T('奶油太多，油膩。', 'Too much butter: greasy.')); }
      if (k.Tpour < 75) { me -= 20; mn.push(T('鍋還冷就倒蛋，會黏鍋。', 'The pan was cold when the eggs went in: they stick.')); } else if (k.Tpour > 140) { me -= 25; mn.push(T(`倒蛋時鍋子 ${Math.round(k.Tpour)}°C，太燙了。`, `The pan was ${Math.round(k.Tpour)} °C when the eggs went in: too hot.`)); }
      if (k.beat < 0.8) { me -= 15; mn.push(T('蛋沒打勻，有白白的蛋白塊。', 'Not beaten enough: streaks of white.')); }
    } else me = 0;
    const method = note(me, mn[0] || T('小火、奶油、不停攪：做對了。', 'Low heat, butter, constant stirring. That’s the way.'));
    return { ruined, crit: { done, colour, texture, season, clean, method }, w: { done: 0.3, colour: 0.12, texture: 0.23, season: 0.1, clean: 0.1, method: 0.15 } };
  },
});

/* ===== French omelette ===== */
NEW.push({
  id: 'omelette', speed: 3, ff: 2, diff: 2, eggs: 3, vessel: 'pan', mins: T('3 分鐘', '3 min'),
  name: T('法式歐姆蛋', 'French omelette'),
  key: T('快攪 20 秒、停手定型、捲起，全程不上色', 'Stir fast for 20 s, let it set, roll. No colour at all'),
  nums: [['flame', T('5', '5')], ['clock', T('攪 20 秒＋停 5 秒', 'stir 0:20 + rest 0:05')], ['eye', T('淡黃不上色', 'pale, no brown')]],
  ing: T('蛋 3 · 奶油 10 g · 鹽一小撮', '3 eggs · 10 g butter · pinch of salt'),
  intro: T('外表光滑淡黃、裡面半熟滑嫩的蛋捲。中火、奶油冒泡時下蛋，快攪成細凝乳，停手讓底部結一層皮，再捲起來。', 'A smooth, pale roll with a soft, just-set middle. Eggs go in when the butter foams on medium heat; stir fast into fine curds, stop so the bottom forms a skin, then roll.'),
  ingr: [[T('雞蛋', 'Eggs'), T('3 顆', '3')], [T('奶油', 'Butter'), T('10 g', '10 g')], [T('鹽', 'Salt'), T('一小撮', 'a pinch')]],
  steps: [
    { s: T('敲 3 顆蛋', 'Crack 3 eggs'), ic: 'egg', t: T('打 3 顆蛋到碗裡。', 'Crack 3 eggs into the bowl.'), done: k => k.cracked >= 3 && !k.shells, past: k => k.eggsIn, acts: k => k.shells ? ['fish'] : ['crack'] },
    { s: T('鹽 1 次 · 打到非常勻', '1 salt · beat very smooth'), ic: 'whisk', t: T('加一小撮鹽，打到完全均勻、提起來像水一樣流下。', 'Add a pinch of salt and beat until completely even, running off the whisk like water.'), why: T('歐姆蛋表面要光滑，蛋液裡有蛋白塊就會留下白斑。', 'The surface must be smooth; any unbeaten white shows up as pale blotches.'),
      done: k => k.saltE > 0 && k.beat >= 1, past: k => k.eggsIn, acts: k => k.saltE > 0 ? ['beat'] : ['salt'] },
    { s: T('火力 5 · 奶油冒泡（約 130°C）', 'Heat 5 · butter foaming (about 130 °C)'), ic: 'butter', t: T('中火（5）熱鍋，放 10 g 奶油，等泡泡變小、還沒變褐色。', 'Heat the pan on medium (5), add 10 g butter and wait until the foam subsides but has not browned.'),
      why: T('泡泡變小表示水分跑掉、鍋子夠熱了；變褐色就太燙，蛋會上色。', 'The foam dying down means the water has gone and the pan is hot enough; brown butter means too hot, and the eggs will colour.'),
      done: k => k.eggsIn || (k.butter > 0 && k.T >= 122), acts: k => k.butter < 1 ? ['butter'] : [], heat: [5, 5] },
    { s: T('倒蛋液', 'Pour the eggs in'), ic: 'pan', t: T('倒入蛋液。', 'Pour in the eggs.'), done: k => k.eggsIn, acts: () => ['pour'] },
    { s: T('快攪約 20 秒 · 細細的、還濕', 'Stir fast, about 20 s · fine and wet'), ic: 'spatula', t: T('馬上快速畫圈攪拌、同時搖鍋，約 20 秒，攪成細細的凝乳、表面還濕濕的。', 'Stir in fast circles while shaking the pan, about 20 seconds, into fine curds that are still wet on top.'),
      why: T('攪得越快，凝乳越細，蛋捲裡面就越滑。', 'The faster you stir, the finer the curds and the creamier the middle.'),
      done: k => k.D >= 0.55 || k.rolled, acts: () => ['stir'], heat: [5, 5] },
    { s: T('停手 5 秒 · 讓底部結皮', 'Hands off 5 s · let a skin form'), ic: 'clock', t: T('停手約 5 秒，讓底部凝成一層薄皮。', 'Stop for about 5 seconds so the bottom sets into a thin skin.'), why: T('這層皮是蛋捲的外衣，沒有它一捲就破。', 'That skin is the omelette’s jacket: without it the roll tears.'),
      done: k => k.skin >= 0.5 || k.rolled, acts: () => [], heat: [5, 5] },
    { s: T('捲起來', 'Roll it'), ic: 'roll', t: T('傾斜鍋子，從把手那邊往外捲成橄欖形。', 'Tilt the pan and roll it from the handle side into a torpedo shape.'), done: k => k.rolled, acts: () => ['roll'] },
    { s: T('馬上盛盤 · 收口朝下', 'Plate at once · seam down'), ic: 'plate', t: T('馬上倒扣到盤子上，收口朝下。', 'Turn it out onto the plate straight away, seam side down.'), why: T('在鍋裡多待幾秒就會上色、變老。', 'A few seconds longer in the pan and it browns and firms up.'),
      done: k => k.plated, acts: () => ['plate'] },
  ],
  init(k) { k.saltE = 0; k.butter = 0; k.bb = 0; k.eggsIn = false; k.D = 0; k.b = 0; k.skin = 0; k.curdT = 0; k.curdStir = 0; k.rolled = false; k.rollT = 0; k.rollD = 0; k.torn = false; k.split = false; k.Tpour = 0; k.stirring = false; k.inDish = 0; k.burnt = false; },
  acts(k) {
    if (!k.eggsIn) { const a = []; if (k.cracked < 3) a.push('crack'); if (k.shells) a.push('fish'); if (k.cracked) a.push('salt', 'beat'); a.push('butter'); if (k.cracked) a.push('pour'); return a; }
    return k.rolled ? ['plate'] : ['stir', 'roll', 'plate'];
  },
  on: {
    crack: crackOn, fish: fishOn, beat: beatOn(1),
    salt: { at: () => P.salt, tool: 'salt', to: () => P_BOWL, go(k) { k.saltE += 1.5; } },
    butter: { at: () => P.butter, go(k) { k.butter += 10; k.butterAt = fx.now(); sfx.plop(); bumpObj('pan'); } },
    pour: { at: () => P_BOWL, go(k) { k.eggsIn = true; k.Tpour = k.T; k.T -= 25; k.inDish += k.shells; k.shells = 0; k.timer = k.t; sfx.plop(); sfx.spit(); bumpObj('pan'); } },
    stir: { at: () => P_PAN, tool: 'spatulaS', to: () => P_PAN, hold(k) { k.stirring = true; }, up(k) { k.stirring = false; } },
    roll: { at: () => P_PAN, go(k) { k.rolled = true; k.rollD = k.D; k.rollAt = fx.now(); k.stirring = false;
      if (k.D < 0.45 || k.skin < 0.3) { k.torn = true; toast(T('還太稀，捲破了！', 'Too runny: it tore!'), 'bad'); } else if (k.D > 0.95) { k.split = true; toast(T('太乾，捲的時候裂開了', 'Too dry: it cracked as it rolled'), 'bad'); }
      sfx.flip(); bumpObj('pan'); } },
    plate: { at: () => P_PAN, go: serve },
  },
  sim(k, dt) {
    panStep(k, dt, k.eggsIn ? (k.rolled ? 6 : 25 * (1 - sat(k.D))) : 0);
    butterStep(k, dt);
    if (!k.eggsIn) return;
    const T = k.T, rate = clamp((T - 70) / 70, 0, 1.6) * 0.024;
    if (!k.rolled) {
      if (k.D < 0.55) { k.curdT += dt; if (k.stirring) k.curdStir += dt; }
      if (k.stirring) { k.D += rate * dt; k.skin = Math.max(0, k.skin - 2 * dt); k.b += sheetBrown(T) * 0.12 * dt; }
      else { k.D += rate * 0.45 * dt; k.skin += clamp((T - 90) / 50, 0, 1.5) * 0.13 * dt; k.b += sheetBrown(T) * dt; }
    } else { k.D += rate * 0.2 * dt; k.b += sheetBrown(T) * dt; k.rollT += dt; }
    if (k.b > 1.75) k.burnt = true;
  },
  smoke: k => sat((k.b - 0.85) * 2) + sat((k.bb - 0.8) * 1.2),
  sound: k => ({ sizzle: k.eggsIn ? sat((k.T - 100) / 90) * 0.45 : k.butter ? sat((k.T - 95) / 80) * 0.25 : 0 }),
  gauges: k => [
    { l: tr('pT'), v: k.T / 260, txt: deg(k.T), band: [120 / 260, 150 / 260], c: '#ff7a59' },
    !k.eggsIn && k.cracked > 0 && { l: tr('beaten'), v: Math.min(1, k.beat / 1.2), txt: pct(k.beat), band: [1 / 1.2, 1], c: '#ffd25a' },
    k.eggsIn && { l: tr('set'), v: k.D / 1.3, txt: pct(k.D), band: [0.55 / 1.3, 0.85 / 1.3], c: '#ffd25a' },
    k.eggsIn && !k.rolled && { l: L(T('底皮', 'Skin')), v: sat(k.skin), txt: k.skin >= 0.5 ? L(T('可以捲了', 'ready to roll')) : '…', band: [0.5, 1], c: '#f3d9a0' },
    k.eggsIn && { l: L(T('上色', 'Colour')), v: k.b / 1.4, txt: browningWord(k.b), band: [0, 0.1 / 1.4], c: browningCss(k.b) },
  ],
  nose(k) { return this.smoke(k) > 0.4 ? tr('noseBurnt') : k.eggsIn ? (k.b > 0.15 ? tr('noseToast') : tr('noseSizzle')) : k.bb > 0.3 ? L(T('奶油變褐色了，太燙', 'The butter is browning: too hot')) : k.butter && k.T >= 122 ? L(T('奶油的泡泡變小了：下蛋！', 'The butter foam is dying down: eggs in!')) : panNose(k, 999); },
  timerGoal: () => null,
  cam: k => !k.eggsIn && (k.cracked < 3 || k.beat < 1 || k.shells) ? 'prep' : 'stove',
  grade(k) {
    const D = k.eggsIn ? k.D + (k.rolled ? 0.12 : 0.05) : 0;
    const ruined = k.burnt ? 'burnt' : !k.eggsIn || D < 0.45 ? 'raw' : null;
    const done = note(band(D, 0.68, 0.98, 220, 200), D < 0.68 ? T('裡面還是生蛋液：多攪幾秒再捲。', 'Raw egg in the middle: stir a few seconds longer before rolling.') : D > 1.1 ? T('整個熟透，乾乾的：歐姆蛋裡面要半熟滑嫩。', 'Cooked through and dry: the middle should stay soft and creamy.')
      : D > 0.98 ? T('稍微熟過頭：捲好馬上盛盤。', 'A little firm: plate it the moment it is rolled.') : T('外面定型、裡面滑嫩，剛剛好！', 'Set outside, creamy inside. Just right!'));
    const colour = note(band(k.b, 0, 0.1, 0, 300) - Math.min(40, k.bb * 60), k.bb > 0.4 ? T('奶油焦了，蛋捲帶褐色斑點。', 'The butter burned and speckled the omelette brown.') : k.b > 0.3 ? T('煎出焦色了：法式歐姆蛋要淡黃、不上色，火小一點、動作快一點。', 'It browned: a French omelette stays pale. Less heat, quicker hands.')
      : k.b > 0.1 ? T('有一點點上色：再快一點。', 'A hint of colour: be a little quicker.') : T('光滑淡黃，一點焦色都沒有。', 'Smooth and pale, not a trace of brown.'));
    const share = k.curdT ? k.curdStir / k.curdT : 0;
    let tx = 100; const tn = [];
    if (!k.rolled) { tx -= 35; tn.push(T('沒有捲起來，只是一片蛋餅。', 'It was never rolled: that is a flat egg pancake.')); }
    if (k.torn) { tx -= 30; tn.push(T('太稀就捲，破掉了：先停手讓底部結皮。', 'Rolled while runny, so it tore: stop stirring and let the skin form first.')); }
    if (k.split) { tx -= 25; tn.push(T('太乾才捲，裂開了。', 'Rolled too late and dry: it cracked.')); }
    if (share < 0.7) { tx -= (0.7 - share) * 80; tn.push(T('一開始攪得不夠快，凝乳太粗。', 'Not stirred fast enough at the start: coarse curds.')); }
    const texture = note(tx, tn[0] || T('外皮光滑、裡面細緻。', 'A smooth skin and a fine, creamy middle.'));
    const season = note(saltScore(k.saltE), saltNote(k.saltE));
    const clean = note(100 - k.inDish * 35, shellNote(k.inDish));
    let me = 100; const mn = [];
    if (k.eggsIn) {
      if (!k.butter) { me -= 30; mn.push(T('沒放奶油，黏鍋了。', 'No butter: it stuck.')); }
      if (k.Tpour < 110) { me -= 25; mn.push(T(`倒蛋時鍋子才 ${Math.round(k.Tpour)}°C：等奶油的泡泡變小。`, `The pan was only ${Math.round(k.Tpour)} °C: wait for the butter foam to die down.`)); } else if (k.Tpour > 170) { me -= 20; mn.push(T('鍋太燙才倒蛋。', 'The pan was too hot when the eggs went in.')); }
      if (k.beat < 1) { me -= 15; mn.push(T('蛋沒打到完全均勻。', 'The eggs were not beaten completely smooth.')); }
      if (k.rollT > 25) { me -= 10; mn.push(T('捲好還留在鍋裡太久。', 'It sat in the pan too long after rolling.')); }
    } else me = 0;
    const method = note(me, mn[0] || T('快攪、停手、捲起，節奏漂亮。', 'Stir, rest, roll: lovely rhythm.'));
    return { ruined, crit: { done, colour, texture, season, clean, method }, w: { done: 0.25, colour: 0.2, texture: 0.22, season: 0.08, clean: 0.1, method: 0.15 } };
  },
});

/* ===== tamagoyaki ===== */
NEW.push({
  id: 'tamago', speed: 3, ff: 2, diff: 3, eggs: 3, vessel: 'sqpan', mins: T('6 分鐘', '6 min'),
  name: T('玉子燒', 'Tamagoyaki'),
  key: T('薄薄倒一層，八分熟就捲；抹油再倒，捲三層', 'Thin layer, roll at 80 %; oil, pour again. Three layers'),
  nums: [['flame', T('4–5', '4–5')], ['roll', T('3 層', '3 layers')], ['sugar', T('糖 2 · 醬油 1', 'sugar ×2 · soy ×1')]],
  ing: T('蛋 3 · 糖 2 小匙 · 醬油 1 小匙 · 油少許', '3 eggs · 2 tsp sugar · 1 tsp soy · a little oil'),
  intro: T('日式煎蛋捲：蛋液分三次倒進方鍋，每一層八分熟就捲起來，下一層黏在上一層外面，切開是一圈一圈的。', 'The Japanese rolled omelette: the egg goes into a square pan in three pours, each rolled while still a little wet so the next layer sticks to it. Sliced, it shows its rings.'),
  ingr: [[T('雞蛋', 'Eggs'), T('3 顆', '3')], [T('糖', 'Sugar'), T('2 小匙', '2 tsp')], [T('醬油', 'Soy sauce'), T('1 小匙', '1 tsp')], [T('油', 'Oil'), T('少許（用紙巾抹）', 'a little, wiped on with paper')]],
  steps: [
    { s: T('敲 3 顆蛋', 'Crack 3 eggs'), ic: 'egg', t: T('打 3 顆蛋到碗裡。', 'Crack 3 eggs into the bowl.'), done: k => k.cracked >= 3 && !k.shells, past: k => k.layers > 0, acts: k => k.shells ? ['fish'] : ['crack'] },
    { s: T('糖 2 次 · 醬油 1 次 · 輕輕打散', 'Sugar ×2 · soy ×1 · beat gently'), ic: 'sugar', t: T('加 2 小匙糖、1 小匙醬油，用筷子切拌的方式打散，不要打出泡泡。', 'Add 2 tsp sugar and 1 tsp soy, then beat with a cutting motion, without whipping in air.'), why: T('泡泡會讓蛋皮坑坑洞洞、層與層黏不起來。', 'Bubbles pit the layers and keep them from sticking together.'),
      done: k => k.sugar >= 8 && k.soyT >= 1 && k.beat >= 0.6, past: k => k.layers > 0, acts: k => k.sugar < 8 ? ['sugar'] : k.soyT < 1 ? ['drizzle'] : ['beat'] },
    { s: T('火力 4–5 · 抹油 · 等到 110°C', 'Heat 4–5 · wipe oil · wait for 110 °C'), ic: 'oil', t: T('中小火（4–5）熱方鍋，用紙巾抹一層薄薄的油。', 'Heat the square pan on medium-low (4–5) and wipe it with a thin film of oil.'), why: T('油只要薄薄一層；滴一滴蛋液下去會滋一聲就夠熱了。', 'Only a film of oil; a drop of egg should sizzle softly when the pan is ready.'),
      done: k => k.layers > 0 || (k.oiled && k.T >= 108), acts: k => !k.oiled ? ['wipe'] : [], heat: [4, 5] },
    ...[1, 2, 3].map(n => ({ s: T(`第 ${n} 層：${n > 1 ? '抹油 → ' : ''}倒 → 八分熟就捲`, `Layer ${n}: ${n > 1 ? 'oil → ' : ''}pour → roll at 80 %`), ic: 'roll',
      t: n === 1 ? T('倒三分之一蛋液鋪滿鍋底，表面還有一點濕（約八分熟）就往自己這邊捲。', 'Pour in a third of the egg to cover the pan. While the top is still slightly wet (about 80 % set), roll it toward you.')
        : T('把蛋捲推回去，再抹油、倒一層蛋液（要流到蛋捲底下），八分熟時接著捲。', 'Push the roll back, wipe on oil again, pour the next layer (let it run under the roll) and roll again at 80 %.'),
      why: n === 1 ? T('表面還濕才捲得黏；全乾了才捲，層與層會分開。', 'A wet top glues the roll together; rolled dry, the layers come apart.') : T('每一層都要先抹油，不然會黏鍋撕破。', 'Oil before every layer or it sticks and tears.'),
      done: k => k.rolls >= n, acts: k => k.L ? (k.L.set >= 0.6 ? ['roll'] : []) : k.oiled ? ['layer'] : ['wipe'], heat: [4, 5] })),
    { s: T('盛盤 · 切塊', 'Plate · slice'), ic: 'plate', t: T('盛盤，切成小塊。', 'Plate it and slice.'), done: k => k.plated, acts: () => ['plate'] },
  ],
  init(k) { k.soyT = 0; k.oiled = false; k.L = null; k.layers = 0; k.rolls = 0; k.sets = []; k.bs = []; k.Tp = []; k.tornN = 0; k.stuck = 0; k.outerB = 0; k.bub = 0; k.inDish = 0; k.burnt = false; },
  acts(k) {
    const a = [];
    if (k.layers === 0) { if (k.cracked < 3) a.push('crack'); if (k.shells) a.push('fish'); if (k.cracked) a.push('sugar', 'drizzle', 'beat'); }
    if (k.L) a.push('roll'); else { a.push('wipe'); if (k.cracked && k.layers < 3) a.push('layer'); if (k.rolls >= 1) a.push('plate'); }
    return a;
  },
  on: {
    crack: crackOn, fish: fishOn,
    beat: { ...beatOn(0.6, 1.0), hold(k, dt) { if (!k.cracked) return; k.beat = Math.min(1.5, k.beat + dt * 0.3); if (k.beat > 1) k.bub += dt * 0.5; } },
    sugar: { at: () => P.sugar, tool: 'sugar', to: () => P_BOWL, go(k) { k.sugar += 4; } },
    drizzle: { l: T('醬油 1 小匙', '1 tsp soy'), at: () => P.soy, tool: 'soy', to: () => P_BOWL, go(k) { k.soyT++; } },
    wipe: { at: () => P.oil, tool: 'oil', to: () => P_PAN, go(k) { k.oiled = true; k.oil = 3; } },
    layer: { at: () => P_BOWL, go(k) { if (!k.oiled) { k.stuck++; toast(T('沒抹油，黏鍋了！', 'No oil: it is sticking!'), 'bad'); } k.L = { set: 0, b: 0 }; k.layers++; k.Tp.push(k.T); k.T -= 14; k.oiled = false; k.oil = 0;
      if (k.layers === 1) { k.inDish += k.shells; k.shells = 0; k.timer = k.t; } k.layerAt = fx.now(); sfx.plop(); if (k.T > 100) sfx.spit(); bumpObj('pan'); } },
    roll: { at: () => P_PAN, go(k) { const L_ = k.L; k.sets.push(L_.set); k.bs.push(L_.b); if (L_.set < 0.45) { k.tornN++; toast(T('還太稀，捲破了！', 'Too runny: it tore!'), 'bad'); } k.L = null; k.rolls++; k.rollAt = fx.now(); sfx.flip(); bumpObj('pan'); } },
    plate: { at: () => P_PAN, go: serve },
  },
  sim(k, dt) {
    panStep(k, dt, (k.L ? 14 * (1 - sat(k.L.set)) : 0) + k.rolls * 2);
    const T = k.T;
    if (k.L) { k.L.set += clamp((T - 70) / 70, 0, 1.5) * 0.034 * dt; k.L.b += sheetBrown(T) * dt; if (k.L.b > 1.7) k.burnt = true; }
    if (k.rolls) { k.outerB += sheetBrown(T) * 0.3 * dt; if (k.outerB > 1.7) k.burnt = true; }
  },
  smoke: k => sat(((k.L?.b || 0) - 0.85) * 2) + sat((k.outerB - 0.85) * 2) + (k.oiled ? sat((k.T - 215) / 40) : 0),
  sound: k => ({ sizzle: k.L || k.rolls ? sat((k.T - 95) / 90) * 0.4 : 0 }),
  gauges: k => [
    { l: tr('pT'), v: k.T / 260, txt: deg(k.T), band: [105 / 260, 142 / 260], c: '#ff7a59' },
    k.layers === 0 && k.cracked > 0 && { l: tr('beaten'), v: Math.min(1, k.beat / 1.2), txt: k.beat > 1 ? L(T('起泡了！', 'frothy!')) : pct(k.beat), band: [0.6 / 1.2, 1 / 1.2], c: '#ffd25a' },
    k.L && { l: L(T('這一層', 'This layer')), v: k.L.set / 1.3, txt: pct(k.L.set), band: [0.6 / 1.3, 0.9 / 1.3], c: '#ffd25a' },
    k.layers > 0 && { l: L(T('層數', 'Layers')), v: k.rolls / 3, txt: `${k.rolls}/3`, c: '#f3b65a' },
    k.L && { l: L(T('上色', 'Colour')), v: k.L.b / 1.4, txt: browningWord(k.L.b), band: [0, 0.2 / 1.4], c: browningCss(k.L.b) },
  ],
  nose(k) { return this.smoke(k) > 0.4 ? tr('noseBurnt') : k.L ? ((k.L.b > 0.25) ? tr('noseToast') : L(T('甜甜的蛋香', 'Sweet egg in the air'))) : panNose(k, 108); },
  timerGoal: () => null,
  cam: k => k.layers === 0 && (k.cracked < 3 || k.beat < 0.6 || k.shells || k.sugar < 8 || k.soyT < 1) ? 'prep' : 'stove',
  grade(k) {
    const n = k.sets.length, avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0;
    const ruined = k.burnt ? 'burnt' : n === 0 || avg(k.sets) < 0.4 ? 'raw' : null;
    const dry = k.sets.filter(s => s > 1.05).length, wet = k.sets.filter(s => s < 0.6).length;
    const done = note(avg(k.sets.map(s => band(s, 0.6, 1.0, 200, 160))) * Math.min(1, (n + 1) / 4), n < 3 ? T(`只捲了 ${n} 層：蛋液要分三次倒。`, `Only ${n} layer${n === 1 ? '' : 's'}: the egg goes in three pours.`) : wet ? T('有的層太生就捲，裡面流出蛋液。', 'Some layers were rolled raw and ooze egg.')
      : dry ? T('有的層煎到全乾才捲，口感偏老。', 'Some layers were cooked dry before rolling: firm.') : T('每一層都八分熟就捲，濕潤多汁。', 'Every layer rolled at 80 %: moist and juicy.'));
    const b = Math.max(avg(k.bs), k.outerB);
    const colour = note(band(b, 0, 0.22, 0, 220), b > 0.6 ? T('煎得太焦了：火轉小。', 'Far too brown: turn the heat down.') : b > 0.22 ? T('顏色偏深：玉子燒是淡淡的金黃。', 'On the dark side: tamagoyaki is a pale gold.') : T('均勻的淡金黃色。', 'An even pale gold.'));
    let tx = 100; const tn = [];
    if (k.tornN) { tx -= k.tornN * 20; tn.push(T('太稀就捲，破了。', 'Rolled too runny, so it tore.')); }
    if (k.stuck) { tx -= k.stuck * 15; tn.push(T('沒抹油的那層黏鍋撕破了。', 'The layer poured without oil stuck and tore.')); }
    if (dry) { tx -= dry * 12; tn.push(T('太乾才捲，層與層黏不起來。', 'Rolled dry: the layers do not hold together.')); }
    if (k.bub > 0.3) { tx -= Math.min(20, k.bub * 25); tn.push(T('蛋液打出泡泡，蛋皮有小洞。', 'Air was whipped in, so the layers are pitted.')); }
    const texture = note(tx, tn[0] || T('層次分明、緊實有彈性。', 'Clear layers, tight and springy.'));
    const se = (k.sugar === 0 ? 50 : band(k.sugar, 8, 14, 8, 6)) * 0.6 + (k.soyT === 0 ? 50 : band(k.soyT, 1, 2, 0, 30)) * 0.4;
    const season = note(se, k.sugar === 0 ? T('沒加糖：玉子燒是甜甜的。', 'No sugar: tamagoyaki is gently sweet.') : k.sugar > 14 ? T('太甜了。', 'Too sweet.') : k.sugar < 8 ? T('甜味不夠：2 小匙糖。', 'Not sweet enough: 2 tsp sugar.')
      : k.soyT === 0 ? T('少了醬油的鹹香。', 'Missing the savoury touch of soy.') : k.soyT > 2 ? T('醬油太多，太鹹、顏色也深。', 'Too much soy: salty and dark.') : T('甜甜鹹鹹，剛剛好。', 'Sweet and savoury in balance.'));
    const clean = note(100 - k.inDish * 35, shellNote(k.inDish));
    let me = 100; const mn = [];
    if (n === 0) me = 0;
    else {
      if (n < 3) { me -= (3 - n) * 20; mn.push(T('要捲滿三層。', 'It needs all three layers.')); }
      const tp = avg(k.Tp);
      if (tp < 100) { me -= 25; mn.push(T(`倒蛋液時鍋子平均 ${Math.round(tp)}°C：太冷會黏。`, `The pan averaged ${Math.round(tp)} °C at each pour: too cool, so it sticks.`)); } else if (tp > 155) { me -= 20; mn.push(T('鍋太燙，蛋液一下去就起大泡、上色。', 'The pan was too hot: the egg blistered and coloured at once.')); }
      if (k.stuck) { me -= 10 * k.stuck; mn.push(T('每一層都要先抹油。', 'Oil before every layer.')); }
    }
    const method = note(me, mn[0] || T('抹油、倒、捲，三次都穩。', 'Oil, pour, roll, three times, steady.'));
    return { ruined, crit: { done, colour, texture, season, clean, method }, w: { done: 0.25, colour: 0.2, texture: 0.2, season: 0.12, clean: 0.08, method: 0.15 } };
  },
});

/* ===== poached egg ===== */
NEW.push({
  id: 'poach', speed: 4, ff: 3, diff: 2, eggs: 1, vessel: 'pot', mins: T('8 分鐘', '8 min'),
  name: T('水波蛋', 'Poached egg'),
  key: T('水不能滾：小泡泡、加醋、攪漩渦、3 分鐘', 'Never a rolling boil: tiny bubbles, vinegar, a swirl, 3 minutes'),
  nums: [['thermo', T('85–95°C', '85–95 °C')], ['flame', T('10 → 3', '10 → 3')], ['clock', T('3 分鐘', '3:00')]],
  ing: T('新鮮蛋 1 · 水 1 L · 白醋 1 匙 · 鹽', '1 fresh egg · 1 L water · 1 tbsp vinegar · salt'),
  intro: T('沒有殼的水煮蛋：蛋白包住流動的蛋黃。水保持在快滾不滾，加一點醋、攪出漩渦，把蛋從低處滑進去。', 'A boiled egg without its shell: set white wrapped round a runny yolk. Keep the water just under a simmer, add a little vinegar, stir a whirlpool and slip the egg in from low down.'),
  ingr: [[T('雞蛋（越新鮮越好）', 'Egg, as fresh as possible'), T('1 顆', '1')], [T('水', 'Water'), T('約 1 公升', 'about 1 L')], [T('白醋', 'White vinegar'), T('1 大匙', '1 tbsp')], [T('鹽', 'Salt'), T('一小撮', 'a pinch')]],
  steps: [
    { s: T('水 1 L · 大火煮滾', '1 L water · high · boil'), ic: 'pot', t: T('鍋裡裝水（至少 5 公分深），大火煮滾。', 'Fill the pot (at least 5 cm deep) and bring it to a boil on high.'), done: k => k.inW || (k.water >= 700 && k.T >= 99), acts: k => k.water < 700 ? ['fill'] : [], heat: [8, 10] },
    { s: T('蛋先敲進小杯', 'Crack the egg into a cup'), ic: 'cup', t: T('把蛋敲進小杯子裡。', 'Crack the egg into a small cup.'), why: T('從杯子才能貼著水面滑進去；直接敲進鍋裡蛋白會散開。', 'A cup lets you slip it in at the surface; cracked straight into the pot, the white scatters.'),
      done: k => k.cracked >= 1 && !k.shells, acts: k => k.shells ? ['fish'] : ['crack'] },
    { s: T('火力 3 · 只剩小泡泡 · 加醋', 'Heat 3 · tiny bubbles only · vinegar'), ic: 'vinegar', t: T('轉小火（3）到水不再翻滾、只在鍋底冒小泡泡（85–95°C），加 1 大匙白醋。', 'Turn down (3) until the water stops rolling and only tiny bubbles cling to the bottom (85–95 °C). Add 1 tbsp vinegar.'),
      why: T('大滾會把蛋白沖散。醋讓蛋白更快凝固，比較不會散成絲。', 'A rolling boil tears the white apart. Vinegar makes the white set faster, so less of it drifts off in wisps.'),
      done: k => k.inW || (k.vin >= 1 && k.boil === 0 && k.T >= 85 && k.heat <= 3), acts: k => k.vin < 1 ? ['vinegar'] : [], heat: [3, 3] },
    { s: T('攪出漩渦 · 滑入中心', 'Swirl · slip it into the middle'), ic: 'swirl', t: T('用湯匙攪出一個漩渦，杯口貼著水面，把蛋滑進漩渦中心。', 'Stir a whirlpool with a spoon, hold the cup at the surface and slip the egg into the centre.'), why: T('漩渦會把蛋白捲回來包住蛋黃。', 'The swirl wraps the white back round the yolk.'),
      done: k => k.inW, acts: k => k.swirl >= 0.8 ? ['slip'] : ['swirl'], heat: [3, 3] },
    { s: T('3 分鐘 → 撈起', '3 min → lift out'), ic: 'clock', t: T('不要動它，煮 3 分鐘，用湯匙撈起。', 'Leave it alone for 3 minutes, then lift it out with a spoon.'), why: T('2 分半蛋黃很流動、3 分鐘濃稠、4 分鐘以上就凝固了。', '2½ min gives a very runny yolk, 3 a thick one; past 4 it sets.'),
      done: k => k.out, acts: k => k.t - k.timer >= 176 ? ['scoop'] : [], heat: [3, 3] },
    { s: T('吸乾水 · 撒鹽', 'Drain · salt'), ic: 'towel', t: T('放在紙巾上吸乾水，撒一小撮鹽。', 'Rest it on paper towel to drain, then add a pinch of salt.'), why: T('不吸乾，盤子和吐司會被水泡濕。', 'Skip this and the plate (and the toast) gets soggy.'),
      done: k => k.drained && k.salt > 0, acts: k => !k.drained ? ['drain'] : ['salt'] },
    { s: T('上菜', 'Serve'), ic: 'plate', t: T('盛盤上菜！', 'Plate it and serve!'), done: k => k.plated, acts: () => ['plate'] },
  ],
  init(k) { k.water = 0; k.vin = 0; k.swirl = 0; k.inW = false; k.out = false; k.w = 0; k.y = 0; k.rag = 0; k.toughT = 0; k.Tin = 0; k.boilIn = 0; k.vinIn = 0; k.swirlIn = 0; k.drained = false; k.inDish = 0; },
  acts(k) {
    if (!k.inW) return [k.water < 1300 && 'fill', k.cracked < 1 && 'crack', k.shells && 'fish', 'vinegar', k.water >= 150 && 'swirl', k.cracked >= 1 && k.water >= 150 && 'slip'].filter(Boolean);
    if (!k.out) return ['scoop'];
    return [!k.drained && 'drain', 'salt', 'plate'].filter(Boolean);
  },
  on: {
    fill: { at: () => P.jug, tool: 'jug', to: () => P_POT, hold(k, dt) { k.water = Math.min(1700, k.water + 260 * dt); }, meter: k => ({ v: k.water, max: 1600, band: [800, 1300], txt: `${Math.round(k.water)} ml` }) },
    crack: crackOn, fish: fishOn,
    vinegar: { at: () => P.vinegar, tool: 'vinegar', to: () => P_POT, go(k) { k.vin++; } },
    swirl: { at: () => P_POT, tool: 'spoonS', to: () => P_POT, hold(k, dt) { k.swirl = Math.min(1.2, k.swirl + dt * 0.8); }, meter: k => ({ v: k.swirl, max: 1.2, band: [0.8, 1.2], txt: k.swirl >= 0.8 ? L(T('漩渦！', 'whirlpool!')) : '…', lbl: L(T('漩渦', 'Swirl')) }) },
    slip: { at: () => P_BOWL, go(k) { k.inW = true; k.Tin = k.T; k.boilIn = k.boil; k.vinIn = k.vin; k.swirlIn = k.swirl; k.timer = k.t; k.T = Math.max(k.T - 2, 20); k.inDish = k.shells; k.shells = 0;
      k.rag = clamp(0.5 - 0.2 * Math.min(1, k.vin) - 0.25 * sat(k.swirl / 0.7) + (k.boil > 0 ? 0.3 + k.boil * 0.5 : 0) + Math.max(0, 80 - k.T) * 0.02, 0, 1.5);
      if (k.rag > 0.45) toast(T('蛋白散開了…', 'The white is drifting apart…'), 'bad'); k.slipAt = fx.now(); sfx.plop(); bumpObj('pot'); } },
    scoop: { at: () => P_POT, go(k) { k.out = true; k.timerStop = k.t; k.scoopAt = fx.now(); sfx.clink(); } },
    drain: { at: () => P.board, go(k) { k.drained = true; sfx.peel(); } },
    salt: { at: () => P.salt, tool: 'salt', to: () => P.board, go(k) { k.salt += 0.4; } },
    plate: { at: () => P.board, go: serve },
  },
  sim(k, dt) {
    potStep(k, dt, k.water);
    if (k.held !== 'swirl') k.swirl = Math.max(0, k.swirl - dt / 25);
    if (k.inW && !k.out) {
      k.w = Math.min(1, k.w + clamp((k.T - 62) / 30, 0, 1.2) * dt / 95); k.y += clamp((k.T - 64) / 30, 0, 1.2) * dt / 400;
      if (k.boil > 0.2) { k.rag += k.boil * dt * 0.012; k.toughT += dt; }
    }
  },
  smoke: () => 0,
  sound: k => ({ boil: k.boil * 0.5 + (k.T > 85 && !k.boil ? 0.06 : 0) }),
  gauges: k => [
    { l: tr('wT'), v: k.T / 100, txt: deg(k.T), band: [0.85, 0.97], c: '#63c7e8' },
    !k.inW && { l: L(T('漩渦', 'Swirl')), v: k.swirl / 1.2, txt: k.swirl >= 0.8 ? L(T('可以下蛋', 'egg in now')) : '…', band: [0.8 / 1.2, 1], c: '#9fd6ff' },
    k.inW && { l: tr('whites'), v: k.w, txt: pct(k.w), band: [0.95, 1], c: '#c9c1d6' },
    k.inW && { l: tr('yolk'), v: k.y / 1.2, txt: k.y < 0.2 ? L(T('生', 'raw')) : k.y <= 0.62 ? L(T('流動', 'runny')) : L(T('凝固', 'set')), band: [0.3 / 1.2, 0.62 / 1.2], c: '#ffb938' },
  ],
  nose: k => k.boil > 0.3 ? tr('noseBoil') : k.boil > 0 ? tr('noseSimmer') : k.T >= 85 ? L(T('鍋底冒小泡泡，剛好', 'Tiny bubbles on the bottom: just right')) : k.water > 150 ? tr('noseWarmW') : '',
  timerGoal: () => 180,
  cam: k => k.out ? 'prep' : !k.inW && k.cracked < 1 && k.water >= 700 ? 'prep' : 'stove',
  grade(k) {
    const ruined = !k.inW || k.w < 0.6 ? 'raw' : null;
    const wS = k.w >= 0.95 ? 100 : k.w * 75, yS = k.y < 0.2 ? 70 : k.y <= 0.62 ? 100 : k.y <= 0.8 ? 75 : 50;
    const done = note(0.5 * wS + 0.5 * yS, k.w < 0.95 ? T('蛋白還透明、滑滑的：水要夠熱，煮滿 3 分鐘。', 'The white is still clear and slippery: hotter water, the full 3 minutes.') : k.y < 0.2 ? T('蛋黃還涼涼的：再煮 30 秒。', 'The yolk is barely warm: another 30 seconds.')
      : k.y <= 0.62 ? T('蛋白凝固、一切開蛋黃就流出來，完美！', 'Set white, and the yolk runs when you cut it. Perfect!') : k.y <= 0.8 ? T('蛋黃已經半凝固：早一點撈。', 'The yolk has half set: lift it out sooner.') : T('蛋黃全熟了，這是水煮蛋：3 分鐘就撈。', 'The yolk is hard: that’s a boiled egg. Out at 3 minutes.'));
    const colour = note(100 - k.rag * 120, k.rag > 0.45 ? (k.boilIn > 0 ? T('水在滾，蛋白被沖成一絲一絲。', 'The water was boiling and shredded the white into wisps.') : T('蛋白散成一片：加醋、攪漩渦再下蛋。', 'The white spread out: vinegar and a swirl before the egg goes in.'))
      : k.rag > 0.15 ? T('有一些蛋白絲：漩渦再明顯一點。', 'A few wisps of white: a stronger swirl next time.') : T('圓滾滾、包得很漂亮。', 'Plump and neatly wrapped.'));
    let tx = 100, tn = null;
    if (k.w < 0.95) { tx -= 30; tn = T('蛋白沒全熟，滑滑的。', 'The white is not fully set: slippery.'); }
    if (k.toughT > 20) { tx -= Math.min(45, k.toughT * 0.4); tn = tn || T('水滾太久，蛋白變得又老又韌。', 'Boiled, so the white turned tough and rubbery.'); }
    const texture = note(tx, tn || T('蛋白嫩得像豆花。', 'A white as tender as soft tofu.'));
    const season = note((k.salt === 0 ? 60 : band(k.salt, 0.2, 1.0, 0, 60)) - Math.max(0, k.vinIn - 2) * 15, k.vinIn > 2 ? T('醋加太多，吃得到酸味。', 'Too much vinegar: you can taste it.') : k.salt === 0 ? T('忘了鹽。', 'No salt.') : k.salt > 1.5 ? T('太鹹了。', 'Too salty.') : T('一小撮鹽剛好。', 'A pinch of salt, just right.'));
    const clean = note(100 - k.inDish * 35 - (k.drained ? 0 : 25), k.inDish ? shellNote(k.inDish) : !k.drained ? T('沒吸乾水，盤子濕答答。', 'Not drained: a puddle on the plate.') : T('乾乾淨淨，盤子沒有水。', 'Clean, and no water on the plate.'));
    let me = 100; const mn = [];
    if (!k.inW) me = 0;
    else {
      if (k.boilIn > 0) { me -= 30; mn.push(T('水還在滾就下蛋：先轉小火等泡泡變小。', 'The egg went into boiling water: turn it down and wait for the bubbles to calm.')); }
      else if (k.Tin < 85) { me -= 25; mn.push(T(`下蛋時水才 ${Math.round(k.Tin)}°C：太涼，蛋白來不及凝固就散了。`, `The water was only ${Math.round(k.Tin)} °C: too cool, so the white spread before it could set.`)); }
      if (k.vinIn < 1) { me -= 15; mn.push(T('沒加醋。', 'No vinegar.')); }
      if (k.swirlIn < 0.4) { me -= 10; mn.push(T('沒攪漩渦。', 'No swirl.')); }
    }
    const method = note(me, mn[0] || T('小泡泡、醋、漩渦、低處滑入，全做到了。', 'Tiny bubbles, vinegar, a swirl, slipped in low. All there.'));
    return { ruined, crit: { done, colour, texture, season, clean, method }, w: { done: 0.32, colour: 0.2, texture: 0.12, season: 0.08, clean: 0.13, method: 0.15 }, names: { colour: T('形狀', 'Shape') } };
  },
});

/* ===== onsen tamago ===== */
NEW.push({
  id: 'onsen', speed: 12, ff: 5, diff: 2, eggs: 0, vessel: 'pot', mins: T('25 分鐘', '25 min'),
  name: T('溫泉蛋', 'Onsen egg'),
  key: T('水不滾：65–72°C 泡 18 分鐘，蛋黃凝、蛋白還嫩', 'Never boiling: 65–72 °C for 18 minutes sets the yolk and leaves the white soft'),
  nums: [['thermo', T('65–72°C', '65–72 °C')], ['flame', T('10 → 關 → 2', '10 → off → 2')], ['clock', T('18 分鐘', '18:00')]],
  ing: T('冰蛋 2 · 水 1 L＋冷水 · 醬油', '2 cold eggs · 1 L water + cold water · soy sauce'),
  intro: T('蛋黃在 65–70°C 會凝成濃稠的膏狀，蛋白要到 80°C 才會變硬。把水保持在這兩個溫度之間，就會得到蛋黃濃、蛋白像豆花的溫泉蛋。', 'Yolk thickens at 65–70 °C, but the white only turns firm near 80 °C. Hold the water between the two and you get a custardy yolk in a white as soft as silken tofu.'),
  ingr: [[T('雞蛋（冷藏）', 'Eggs, fridge-cold'), T('2 顆', '2')], [T('水', 'Water'), T('約 1 公升', 'about 1 L')], [T('冷水', 'Cold water'), T('約 400 ml', 'about 400 ml')], [T('醬油', 'Soy sauce'), T('1 小匙', '1 tsp')]],
  steps: [
    { s: T('水 1 L · 大火煮滾', '1 L water · high · boil'), ic: 'pot', t: T('鍋裡裝約 1 公升水，大火煮滾。', 'Put about 1 L of water in the pot and bring it to a boil on high.'), done: k => k.eggsIn || (k.water >= 800 && k.T >= 99), acts: k => k.water < 800 ? ['fill'] : [], heat: [8, 10] },
    { s: T('關火 · 冷水 2 次 → 約 75°C', 'Heat off · cold water ×2 → about 75 °C'), ic: 'jug', t: T('關火，加兩次冷水，讓水溫降到 70–78°C。', 'Turn the heat off and add cold water twice to bring it down to 70–78 °C.'), why: T('加冷水比等它自己涼快得多；放蛋進去還會再降幾度。', 'Cold water is much quicker than waiting; the eggs will drop it a few degrees more.'),
      done: k => k.eggsIn || (k.heat <= 2 && k.T <= 78 && k.T >= 66), acts: k => k.T > 78 ? ['cold'] : [], heat: [0, 0] },
    { s: T('用湯匙放蛋 · 蓋鍋蓋', 'Lower the eggs · lid on'), ic: 'spoon', t: T('用湯匙把蛋輕輕放進去（按住到底再放開），蓋上鍋蓋。', 'Lower the eggs in on a spoon (hold until they reach the bottom) and put the lid on.'), why: T('鍋蓋幫忙保溫，水溫才穩。', 'The lid holds the heat, so the temperature stays steady.'),
      done: k => k.eggsIn && k.lid, past: k => k.out, acts: k => !k.eggsIn ? ['lower'] : ['lid'] },
    { s: T('火力 2 · 泡 18 分鐘 → 冰水', 'Heat 2 · hold 18 min → ice'), ic: 'clock', t: T('開最小火（2）讓水溫保持在 65–72°C，泡 18 分鐘，時間到泡冰水。', 'Lowest flame (2) to hold 65–72 °C for 18 minutes, then into ice water.'),
      why: T('超過 76°C 蛋白就會變硬，變成一般的半熟蛋；低於 63°C 蛋黃凝不起來。', 'Above 76 °C the white firms up and you have an ordinary soft-boiled egg; below 63 °C the yolk never thickens.'),
      done: k => k.out, acts: k => k.t - k.timer >= 1076 ? ['ice'] : [], heat: [2, 2] },
    { s: T('敲開，倒進小碗', 'Crack it into a bowl'), ic: 'egg', t: T('把蛋敲開，整顆滑進小碗。', 'Crack the egg and let it slide whole into a small bowl.'), done: k => k.cracked >= 1 && !k.shells, acts: k => k.shells ? ['fish'] : ['crack'] },
    { s: T('醬油 1 次 · 上菜', 'Soy ×1 · serve'), ic: 'soy', t: T('淋 1 小匙醬油，上菜。', 'Add 1 tsp soy sauce and serve.'), done: k => k.plated, acts: k => k.soyT > 0 ? ['plate'] : ['drizzle'] },
  ],
  init(k) { k.water = 0; k.eggsIn = false; k.lowerP = 0; k.e = { Tw: 5, Ty: 5, Tymax: 5, Twmax: 5, wc: 0 }; k.out = false; k.hot = 0; k.Tin = 0; k.dropped = false; k.soyT = 0; k.inDish = 0; k.colds = 0; k.lidT = 0; k.holdT2 = 0; },
  acts(k) {
    if (!k.eggsIn) return [k.water < 1300 && 'fill', k.water >= 150 && 'cold', k.water >= 150 && 'lower', 'lid'].filter(Boolean);
    if (!k.out) return ['cold', 'lid', 'ice'];
    return [k.cracked < 1 && 'crack', k.shells && 'fish', k.cracked >= 1 && 'drizzle', k.cracked >= 1 && 'plate'].filter(Boolean);
  },
  on: {
    fill: { at: () => P.jug, tool: 'jug', to: () => P_POT, hold(k, dt) { k.water = Math.min(1300, k.water + 260 * dt); }, meter: k => ({ v: k.water, max: 1300, band: [800, 1000], txt: `${Math.round(k.water)} ml` }) },
    cold: { at: () => P.jug, tool: 'jug', to: () => P_POT, go(k) { if (k.water > 1900) return; k.T = (k.T * k.water + 18 * 200) / (k.water + 200); k.water += 200; k.colds++; sfx.plop(); } },
    lower: { at: () => P.carton, tool: 'spoon', to: () => P_POT, hold(k, dt) { k.lowerP += dt * 0.85; }, meter: k => ({ v: k.lowerP, max: 1.2, band: [1, 1.2], txt: k.lowerP >= 1 ? L(T('放開', 'let go')) : '…' }),
      up(k) { if (k.lowerP <= 0) return; k.eggsIn = true; k.Tin = k.T; k.timer = k.t; k.T -= 4; if (k.lowerP < 1) { k.dropped = true; toast(T('咚！蛋殼撞裂了', 'Clunk! A shell cracked'), 'bad'); } sfx.plop(); k.lowerP = 0; } },
    lid: { at: () => P_POT, go(k) { k.lid = !k.lid; sfx.clink(); } },
    ice: { at: () => P_POT, go(k) { k.out = true; k.timerStop = k.t; k.lid = false; sfx.plop(); sfx.clink(); } },
    crack: { at: () => P.ice, from: () => P.ice, into: () => P_BOWL, crack(k, bits) { k.cracked++; k.shells += bits; } },
    fish: fishOn,
    drizzle: { l: T('醬油 1 小匙', '1 tsp soy'), at: () => P.soy, tool: 'soy', to: () => P_BOWL, go(k) { k.soyT++; } },
    plate: { at: () => P_BOWL, go(k) { k.inDish = k.shells; serve(k); } },
  },
  sim(k, dt) {
    potStep(k, dt, k.water, k.lid ? 2.5 : 1);
    if (k.eggsIn && !k.out) { eggHeat(k.e, k.T, dt); k.holdT2 += dt; if (k.lid) k.lidT += dt; if (k.T > 76) k.hot += dt; }
    else if (k.out) eggHeat(k.e, 3, dt);
  },
  smoke: () => 0,
  sound: k => ({ boil: k.boil * 0.5 + (k.T > 85 && !k.boil ? 0.06 : 0) }),
  gauges: k => [
    { l: tr('wT'), v: k.T / 100, txt: deg(k.T), band: k.water >= 800 && (k.T >= 99 || k.colds || k.eggsIn) ? [0.65, 0.72] : null, c: '#63c7e8' },
    k.eggsIn && { l: tr('core'), v: (k.e.Ty - 5) / 85, txt: `${deg(k.e.Ty)} · ${k.e.Tymax < 63.6 ? L(T('還稀', 'still thin')) : k.e.Tymax <= 69.2 ? L(T('濃稠', 'custardy')) : L(T('太硬', 'too firm'))}`, band: [(63.6 - 5) / 85, (69.2 - 5) / 85], c: '#ffb938' },
    k.eggsIn && { l: tr('whites'), v: sat((k.e.Twmax - 55) / 30), txt: k.e.Twmax > 76 ? L(T('變硬了', 'firming up')) : k.e.Twmax < 62 ? L(T('透明', 'clear')) : L(T('嫩嫩的', 'soft')), band: [(62 - 55) / 30, (76 - 55) / 30], c: '#c9c1d6' },
  ],
  nose: k => k.boil > 0.3 ? tr('noseBoil') : k.boil > 0 ? tr('noseSimmer') : k.T > 78 ? L(T('還太燙，冒很多蒸氣', 'Still too hot: lots of steam')) : k.T >= 63 ? L(T('一點點蒸氣、沒有泡泡：剛好', 'A wisp of steam, no bubbles: just right')) : k.water > 150 ? L(T('水太涼了', 'The water is too cool')) : '',
  timerGoal: () => 1080,
  cam: k => k.out ? (k.cracked < 1 ? 'ice' : 'prep') : 'stove',
  grade(k) {
    const Y = clamp((k.e.Tymax - 60) / 8, 0, 1.6), Wm = k.e.Twmax;
    const ruined = !k.eggsIn || k.e.Tymax < 58 ? 'raw' : null;
    const done = note(band(Y, 0.45, 1.15, 150, 120), Y < 0.45 ? T('蛋黃還是稀的：水溫太低或時間太短。', 'The yolk is still thin: the water was too cool or the time too short.') : Y > 1.3 ? T('蛋黃整個凝固了：水太燙或泡太久。', 'The yolk has set solid: water too hot, or left too long.')
      : Y > 1.15 ? T('蛋黃稍微偏硬。', 'The yolk is a little firm.') : T('蛋黃濃稠得像卡士達，完美！', 'A yolk as thick as custard. Perfect!'));
    const colour = note(Wm > 76 ? 100 - (Wm - 76) * 5 : Wm < 62 ? 50 : 100, Wm > 84 ? T('蛋白整個變硬了，這是半熟水煮蛋：水溫不能超過 76°C。', 'The white set firm: that’s a soft-boiled egg. Keep the water under 76 °C.') : Wm > 76 ? T('蛋白偏硬：水溫高了一點。', 'The white is on the firm side: the water ran a little hot.')
      : Wm < 62 ? T('蛋白還是透明的生蛋白。', 'The white is still clear and raw.') : T('蛋白像豆花一樣嫩。', 'A white as soft as silken tofu.'));
    let tx = 100, tn = null;
    if (k.hot > 120) { tx -= Math.min(45, k.hot / 10); tn = T('水溫超過 76°C 太久，口感變老。', 'Too long above 76 °C: it toughened.'); }
    if (k.dropped) { tx -= 20; tn = tn || T('蛋殼撞裂，蛋白漏進水裡。', 'A shell cracked and white leaked into the water.'); }
    const texture = note(tx, tn || T('滑進嘴裡，幾乎不用嚼。', 'It slips down; you barely need to chew.'));
    const season = note(k.soyT === 0 ? 60 : band(k.soyT, 1, 2, 0, 30), k.soyT === 0 ? T('淋一點醬油更好吃。', 'A little soy sauce lifts it.') : k.soyT > 2 ? T('醬油太多，蓋過蛋味。', 'Too much soy: it drowns the egg.') : T('一點醬油提味，剛好。', 'A touch of soy, just right.'));
    const clean = note(100 - k.inDish * 35, shellNote(k.inDish));
    let me = 100; const mn = [];
    if (!k.eggsIn) me = 0;
    else {
      if (k.Tin > 82) { me -= 30; mn.push(T(`放蛋時水還有 ${Math.round(k.Tin)}°C：先加冷水降到 75°C 左右。`, `The water was still ${Math.round(k.Tin)} °C when the eggs went in: cool it to about 75 °C first.`)); } else if (k.Tin < 62) { me -= 30; mn.push(T('水沒先煮熱就放蛋。', 'The eggs went into water that was never heated.')); }
      if (k.holdT2 > 60 && k.lidT < k.holdT2 * 0.5) { me -= 15; mn.push(T('沒蓋鍋蓋，水溫不穩。', 'No lid, so the temperature drifted.')); }
      if (k.dropped) { me -= 20; mn.push(T('蛋是丟下去的：用湯匙慢慢放。', 'The eggs were dropped in: lower them on a spoon.')); }
    }
    const method = note(me, mn[0] || T('煮滾、降溫、保溫、計時，很準。', 'Boil, cool, hold, time. Precise.'));
    return { ruined, crit: { done, colour, texture, season, clean, method }, w: { done: 0.35, colour: 0.2, texture: 0.1, season: 0.08, clean: 0.12, method: 0.15 }, names: { colour: T('蛋白', 'White') } };
  },
});

/* ===== egg fried rice ===== */
NEW.push({
  id: 'rice', speed: 3, ff: 2, diff: 2, eggs: 2, vessel: 'wok', mins: T('6 分鐘', '6 min'),
  name: T('蛋炒飯', 'Egg fried rice'),
  key: T('隔夜冷飯、鍋要夠熱、蛋半熟就下飯', 'Day-old rice, a very hot wok, rice in while the egg is half set'),
  nums: [['flame', T('9–10', '9–10')], ['thermo', T('190°C 以上', '190 °C +')], ['clock', T('炒約 1 分鐘', 'toss about 1 min')]],
  ing: T('冷飯 1 碗 · 蛋 2 · 油 20 ml · 鹽 · 醬油 · 蔥', '1 bowl cold rice · 2 eggs · 20 ml oil · salt · soy · scallion'),
  intro: T('粒粒分明的蛋炒飯：用隔夜的冷飯（比較乾），大火熱鍋，蛋半熟就下飯，讓蛋液裹住飯粒，一直翻炒到飯粒在鍋裡跳。', 'Fried rice with every grain separate: day-old rice (it is drier), a very hot wok, rice in while the egg is half set so it coats the grains, then toss until the grains jump.'),
  ingr: [[T('隔夜冷飯', 'Day-old cooked rice'), T('1 碗', '1 bowl')], [T('雞蛋', 'Eggs'), T('2 顆', '2')], [T('油', 'Oil'), T('1½ 大匙（20 ml）', '1½ tbsp (20 ml)')], [T('鹽', 'Salt'), T('一小撮', 'a pinch')], [T('醬油', 'Soy sauce'), T('1 小匙', '1 tsp')], [T('蔥', 'Scallion'), T('1 根', '1')]],
  steps: [
    { s: T('選隔夜冷飯 · 撥散 3 次', 'Day-old rice · break it up ×3'), ic: 'rice', t: T('用隔夜的冷飯，先把結塊的飯撥散。', 'Use day-old cold rice, and break up the clumps first.'), why: T('剛煮好的飯水分多，一炒就黏成一團；冷飯比較乾，才炒得粒粒分明。', 'Freshly cooked rice is wet and turns to mush in the wok; day-old rice is drier, so the grains stay separate.'),
      done: k => !!k.rice && k.loose >= 3, past: k => k.riceIn || (k.eggsIn && !!k.rice), acts: k => !k.rice ? ['riceC'] : ['loosen'] },
    { s: T('敲 2 顆蛋 · 鹽 1 次 · 打勻', 'Crack 2 eggs · 1 salt · beat'), ic: 'whisk', t: T('打 2 顆蛋，加一小撮鹽，打勻。', 'Crack 2 eggs, add a pinch of salt and beat.'), done: k => k.cracked >= 2 && !k.shells && k.saltE > 0 && k.beat >= 0.8, past: k => k.eggsIn, acts: k => k.shells ? ['fish'] : k.cracked < 2 ? ['crack'] : !k.saltE ? ['salt'] : ['beat'] },
    { s: T('大火 · 油 20 ml · 190°C', 'High 9–10 · 20 ml oil · 190 °C'), ic: 'oil', t: T('大火熱鍋，倒 20 ml 油，燒到快冒煙（190°C 以上）。', 'Heat the wok on high, add 20 ml oil and take it nearly to smoking (190 °C or more).'), why: T('鍋夠熱，飯才不會黏鍋，也才炒得出鍋氣。', 'A hot wok keeps the rice from sticking and gives it that seared, smoky edge.'),
      done: k => k.eggsIn || (k.oil >= 15 && k.T >= 190), acts: k => k.oil < 15 ? ['oil'] : [], heat: [9, 10] },
    { s: T('倒蛋 · 半熟就下飯', 'Eggs in · rice in when half set'), ic: 'pan', t: T('倒入蛋液，幾秒後半熟（還會流動）就把飯倒進去。', 'Pour in the egg; after a few seconds, while it is half set and still runny, tip in the rice.'), why: T('蛋還沒全熟時下飯，蛋液才會裹住飯粒。', 'Rice goes in before the egg has set, so the egg coats the grains.'),
      done: k => k.riceIn, acts: k => !k.eggsIn ? ['pour'] : k.D >= 0.3 ? ['riceIn'] : [], heat: [9, 10] },
    { s: T('大火一直翻炒 · 炒到飯粒會跳', 'Keep tossing on high · until the grains jump'), ic: 'spatula', t: T('大火不停地壓散、翻炒約 1 分鐘，炒到飯粒乾爽、會在鍋裡跳。', 'Press and toss on high heat for about a minute, until the grains are dry and start jumping in the wok.'), why: T('一停手飯就會黏鍋燒焦。', 'Stop and the rice sticks and scorches.'),
      done: k => k.riceIn && k.m <= 0.16 && k.clump <= 0.15, acts: () => ['toss'], heat: [9, 10] },
    { s: T('鍋邊醬油 1 次 · 蔥花 · 再炒 5 秒', 'Soy round the rim ×1 · scallion · toss 5 s'), ic: 'soy', t: T('沿著鍋邊淋 1 小匙醬油，撒蔥花，再翻炒幾秒。', 'Run 1 tsp soy sauce round the rim of the wok, add the scallion and toss for a few seconds.'), why: T('醬油碰到燒熱的鍋邊會焦香；直接淋在飯上只會濕濕的。', 'Soy on the hot rim caramelises and smells wonderful; poured onto the rice, it only makes it wet.'),
      done: k => k.soyT >= 1 && k.scallion && k.lastToss >= 4, acts: k => k.soyT < 1 ? ['rim'] : !k.scallion ? ['scallion'] : ['toss'], heat: [9, 10] },
    { s: T('上菜', 'Serve'), ic: 'plate', t: T('盛盤上菜！', 'Plate it and serve!'), done: k => k.plated, acts: () => ['plate'] },
  ],
  init(k) { k.rice = ''; k.loose = 0; k.saltE = 0; k.eggsIn = false; k.riceIn = false; k.D = 0; k.Drice = 0; k.bE = 0; k.m = 0; k.clump = 0; k.hei = 0; k.scorch = 0; k.dry = 0; k.soyT = 0; k.soyHot = true; k.scallion = false; k.scT = 0;
    k.lastToss = 0; k.Tpour = 0; k.tossing = false; k.inDish = 0; k.burnt = false; },
  acts(k) {
    if (!k.eggsIn) { const a = []; if (!k.rice) a.push('riceC', 'riceH'); else if (k.loose < 4) a.push('loosen'); if (k.cracked < 2) a.push('crack'); if (k.shells) a.push('fish'); if (k.cracked) a.push('salt', 'beat'); a.push('oil'); if (k.cracked) a.push('pour'); return a; }
    if (!k.riceIn) return k.rice ? ['toss', 'riceIn'] : ['toss', 'riceC', 'riceH'];
    return ['toss', 'rim', 'salt', 'scallion', 'plate'];
  },
  on: {
    riceC: { at: () => P.rice, go(k) { k.rice = 'cold'; sfx.pop(1); } }, riceH: { at: () => P.rice, go(k) { k.rice = 'hot'; sfx.pop(0); toast(T('剛煮好的飯又濕又黏…', 'Fresh rice is wet and sticky…')); } },
    loosen: { at: () => P.rice, go(k) { k.loose++; k.looseAt = fx.now(); sfx.tap(); } },
    crack: crackOn, fish: fishOn, beat: beatOn(0.8),
    salt: { at: () => P.salt, tool: 'salt', to: k => k.eggsIn ? P_PAN : P_BOWL, go(k) { k.saltE += 1.5; } },
    oil: { at: () => P.oil, tool: 'oil', to: () => P_PAN, hold(k, dt) { k.oil = Math.min(60, k.oil + 12 * dt); }, meter: k => ({ v: k.oil, max: 40, band: [15, 25], txt: `${Math.round(k.oil)} ml` }) },
    pour: { at: () => P_BOWL, go(k) { k.eggsIn = true; k.Tpour = k.T; k.T -= 35; k.inDish += k.shells; k.shells = 0; k.timer = k.t; sfx.spit(); sfx.plop(); bumpObj('pan'); } },
    riceIn: { at: () => P.rice, go(k) { k.riceIn = true; k.Drice = k.D; k.T -= 40; k.m = k.rice === 'hot' ? 0.8 : 0.36; k.clump = k.rice === 'hot' ? 0.75 : Math.max(0.1, 1 - k.loose * 0.25); k.riceAt = fx.now(); sfx.plop(); sfx.spit(); bumpObj('pan'); } },
    toss: { at: () => P_PAN, tool: 'spatulaS', to: () => P_PAN, hold(k) { k.tossing = true; }, up(k) { k.tossing = false; } },
    rim: { at: () => P.soy, tool: 'soy', to: () => P_PAN, go(k) { k.soyT++; if (k.T < 160) k.soyHot = false; k.m += 0.02; k.lastToss = 0; sfx.spit(); } },
    scallion: { at: () => P.board, go(k) { k.scallion = true; k.scT = k.t; k.lastToss = 0; sfx.shake(); } },
    plate: { at: () => P_PAN, go: serve },
  },
  sim(k, dt) {
    panStep(k, dt, k.riceIn ? 34 * (0.4 + k.m) : k.eggsIn ? 20 * (1 - sat(k.D)) : 0);
    if (!k.eggsIn) return;
    const T = k.T, rate = clamp((T - 70) / 100, 0, 1.6) * 0.03;
    if (!k.riceIn) { k.D += rate * (k.tossing ? 1 : 0.8) * dt; k.bE += Math.pow(Math.max(0, T - 130), 1.5) * 1.6e-5 * (k.tossing ? 0.3 : 1) * dt; if (k.bE > 1.9) k.burnt = true; return; }
    k.D = Math.min(1.5, k.D + rate * 0.12 * dt);
    const hot = clamp((T - 100) / 100, 0, 1.4);
    if (k.tossing) { k.m = Math.max(0, k.m - hot * (k.m < 0.16 ? 0.0017 : 0.0034) * dt); k.clump = Math.max(0, k.clump - 0.02 * dt); k.hei += clamp((T - 170) / 50, 0, 1) * 0.016 * dt; k.lastToss += dt; }
    else { k.m = Math.max(0, k.m - hot * 0.0012 * dt); k.scorch += Math.pow(Math.max(0, T - 150), 1.2) * 0.00018 * dt; }
    if (k.rice === 'hot' && k.m > 0.5) k.clump = Math.min(1, k.clump + 0.006 * dt);
    if (k.m < 0.04) k.dry += dt;
    if (k.scorch > 1.6) k.burnt = true;
  },
  smoke: k => sat((k.scorch - 0.6) * 1.5) + sat((k.bE - 0.9) * 1.5) + (k.oil > 3 && !k.eggsIn ? sat((k.T - 245) / 30) : 0),
  sound: k => ({ sizzle: k.eggsIn ? sat((k.T - 95) / 90) * 0.6 : k.oil > 3 ? sat((k.T - 140) / 80) * 0.25 : 0 }),
  gauges: k => [
    { l: tr('pT'), v: k.T / 260, txt: deg(k.T), band: [190 / 260, 245 / 260], c: '#ff7a59' },
    k.eggsIn && !k.riceIn && { l: tr('egg'), v: k.D / 1.3, txt: pct(k.D), band: [0.3 / 1.3, 0.6 / 1.3], c: '#ffd25a' },
    k.riceIn && { l: L(T('飯的水分', 'Rice moisture')), v: k.m / 0.8, txt: k.m <= 0.18 ? L(T('乾爽', 'dry')) : k.m < 0.5 ? L(T('還濕', 'damp')) : L(T('很濕', 'wet')), band: [0.05 / 0.8, 0.18 / 0.8], c: '#9fd6ff' },
    k.riceIn && { l: L(T('結塊', 'Clumps')), v: k.clump, txt: pct(k.clump), band: [0, 0.15], c: '#c9c1d6' },
    k.riceIn && { l: L(T('鍋氣', 'Wok hei')), v: sat(k.hei), txt: pct(k.hei), band: [0.6, 1], c: '#ff9a6b' },
  ],
  nose(k) { return this.smoke(k) > 0.4 ? tr('noseBurnt') : k.riceIn ? (k.hei > 0.5 ? L(T('鍋氣出來了，飯粒在跳', 'That seared smell: the grains are jumping')) : tr('noseSizzle')) : k.eggsIn ? tr('noseSizzle') : k.T < 60 ? tr('noseCold') : k.oil > 3 && k.T >= 190 ? tr('noseShimmer') : tr('noseWarm'); },
  timerGoal: () => null,
  cam: k => !k.eggsIn && (!k.rice || k.loose < 3 || k.cracked < 2 || k.beat < 0.8 || k.shells) ? 'prep' : 'stove',
  grade(k) {
    const ruined = k.burnt ? 'burnt' : !k.riceIn ? 'raw' : null;
    const done = note(band(k.m, 0.04, 0.18, 800, 260), !k.riceIn ? T('飯呢？這盤只有蛋。', 'Where is the rice? This is just egg.') : k.m > 0.3 ? T('飯還濕濕黏黏的：大火多炒一下。', 'The rice is still damp and sticky: toss it longer on high heat.') : k.m > 0.18 ? T('還有一點濕：再炒幾秒。', 'A little damp: a few seconds more.')
      : k.m < 0.04 ? T('炒太久，飯粒又乾又硬。', 'Tossed too long: hard, dried-out grains.') : T('粒粒分明、乾爽！', 'Every grain separate and dry!'));
    const colour = note(100 - k.scorch * 60 - Math.max(0, k.soyT - 2) * 15 - (k.soyT === 0 ? 15 : 0), k.scorch > 0.4 ? T('鍋底有焦飯：要一直翻。', 'Rice scorched on the bottom: keep it moving.') : k.soyT > 2 ? T('醬油太多，顏色太深。', 'Too much soy: too dark.') : k.soyT === 0 ? T('沒加醬油，顏色偏白。', 'No soy: a bit pale.') : T('金黃的蛋裹著飯，好看！', 'Golden egg round every grain. Pretty!'));
    let tx = 100; const tn = [];
    if (k.rice === 'hot') { tx -= 25; tn.push(T('用剛煮的熱飯，飯粒糊在一起。', 'Fresh hot rice: the grains mashed together.')); }
    if (k.clump > 0.15) { tx -= (k.clump - 0.15) * 120; tn.push(T('有結塊的飯：下鍋前先撥散。', 'Clumps of rice: break them up before they go in.')); }
    if (k.hei < 0.6) { tx -= (0.6 - k.hei) * 50; tn.push(T('鍋氣不夠：火要大、鍋要熱。', 'Not much sear: more heat, a hotter wok.')); }
    if (k.Drice > 0.85) { tx -= 10; tn.push(T('蛋全熟才下飯，蛋和飯各自分開。', 'The egg was fully set before the rice went in, so they stayed apart.')); }
    const texture = note(tx, tn[0] || T('蛋香、有嚼勁、有鍋氣。', 'Eggy, chewy, with that seared edge.'));
    const salt = k.saltE + k.soyT * 1.5;
    const season = note((salt === 0 ? 45 : band(salt, 2.5, 5, 25, 25)) - (k.soyHot ? 0 : 10) - (k.scallion ? 0 : 8), salt === 0 ? T('完全沒調味。', 'No seasoning at all.') : salt < 2.5 ? T('有點淡：蛋裡一撮鹽、鍋邊一圈醬油。', 'A bit bland: a pinch of salt in the egg, soy round the rim.') : salt > 5 ? T('太鹹了！', 'Too salty!')
      : !k.soyHot ? T('醬油要淋在燒熱的鍋邊才香。', 'Soy needs a hot rim to smell good.') : !k.scallion ? T('少了蔥花的香氣。', 'Missing the scallion.') : T('鹹香剛好。', 'Savoury and balanced.'));
    const clean = note(100 - k.inDish * 30, shellNote(k.inDish));
    let me = 100; const mn = [];
    if (k.rice === 'hot') { me -= 30; mn.push(T('要用隔夜的冷飯。', 'Use day-old cold rice.')); } else if (k.riceIn && k.loose < 3) { me -= 15; mn.push(T('飯沒先撥散。', 'The rice was not broken up first.')); }
    if (k.eggsIn && k.Tpour < 180) { me -= 25; mn.push(T(`倒蛋時鍋子才 ${Math.round(k.Tpour)}°C：炒飯的鍋要非常熱。`, `The wok was only ${Math.round(k.Tpour)} °C when the egg went in: fried rice wants it very hot.`)); }
    if (k.eggsIn && k.oil < 12) { me -= 15; mn.push(T('油太少，會黏鍋。', 'Too little oil: it sticks.')); }
    if (!k.riceIn) me = Math.min(me, 30);
    const method = note(me, mn[0] || T('冷飯、熱鍋、快手，標準！', 'Cold rice, hot wok, quick hands. Textbook!'));
    return { ruined, crit: { done, colour, texture, season, clean, method }, w: { done: 0.25, colour: 0.13, texture: 0.25, season: 0.12, clean: 0.1, method: 0.15 }, names: { done: T('飯粒', 'Grains') } };
  },
});

/* ===== preserved-radish omelette (菜脯蛋) ===== */
NEW.push({
  id: 'caipu', speed: 3, ff: 2, diff: 3, eggs: 3, vessel: 'wok', mins: T('8 分鐘', '8 min'),
  name: T('菜脯蛋', 'Radish omelette'),
  key: T('菜脯先泡水、乾炒出香味；油多火大，兩面煎到金黃', 'Rinse the radish, dry-fry it till fragrant; plenty of hot oil, golden on both sides'),
  nums: [['thermo', T('180°C 下蛋', 'eggs in at 180 °C')], ['flame', T('8 → 5', '8 → 5')], ['salt', T('不加鹽', 'no salt')]],
  ing: T('蛋 3 · 碎菜脯 40 g · 油 30 ml（不用鹽）', '3 eggs · 40 g chopped dried radish · 30 ml oil (no salt)'),
  intro: T('台灣家常的菜脯蛋：菜脯（醃蘿蔔乾）很鹹，要先泡水去鹹、乾炒出香味，拌進蛋液後用多一點的熱油煎成厚厚圓圓、兩面金黃的蛋餅。', 'A Taiwanese home classic. Dried salted radish is very salty, so it is rinsed, dry-fried until fragrant, mixed into the eggs and fried in plenty of hot oil into a thick round, golden on both sides.'),
  ingr: [[T('雞蛋', 'Eggs'), T('3 顆', '3')], [T('碎菜脯', 'Chopped dried radish'), T('40 g', '40 g')], [T('油', 'Oil'), T('2 大匙（30 ml）', '2 tbsp (30 ml)')], [T('鹽', 'Salt'), T('不用', 'none')]],
  steps: [
    { s: T('菜脯泡水去鹹（按住）', 'Rinse the radish (hold)'), ic: 'radish', t: T('菜脯泡水、搓洗一下再擠乾。', 'Soak and rub the radish in water, then squeeze it dry.'), why: T('不洗會太鹹；洗太久香味也洗掉了。', 'Unrinsed it is far too salty; rinsed too long, the flavour goes too.'),
      done: k => k.rinse >= 0.8, past: k => k.radIn || k.eggsIn, acts: () => ['rinse'] },
    { s: T('火力 4–6 · 乾鍋炒香菜脯', 'Heat 4–6 · dry-fry the radish'), ic: 'spatula', t: T('中火、不放油，把菜脯炒到乾、聞到香味。', 'On medium heat with no oil, stir the radish until dry and fragrant.'), why: T('把水分炒乾，菜脯才香、才脆。', 'Driving off the water is what makes the radish fragrant and crunchy.'),
      done: k => k.mixed || k.fr >= 0.8, past: k => k.eggsIn, acts: k => !k.radIn ? ['radish'] : ['toss'], heat: [4, 6] },
    { s: T('敲 3 顆蛋 · 打勻 · 拌入菜脯', 'Crack 3 eggs · beat · radish in'), ic: 'whisk', t: T('打 3 顆蛋、打勻，把炒香的菜脯拌進去。不用加鹽。', 'Crack and beat 3 eggs, then stir in the fried radish. No salt needed.'), why: T('菜脯本身就夠鹹了。', 'The radish brings all the salt.'),
      done: k => k.cracked >= 3 && !k.shells && k.beat >= 0.8 && k.mixed, past: k => k.eggsIn, acts: k => k.shells ? ['fish'] : k.cracked < 3 ? ['crack'] : k.beat < 0.8 ? ['beat'] : ['mix'] },
    { s: T('大火 8 · 油 30 ml · 180°C', 'High 8 · 30 ml oil · 180 °C'), ic: 'oil', t: T('大火熱鍋，倒 2 大匙油，燒到 180°C。', 'Heat the wok on high with 2 tbsp oil until it reaches 180 °C.'), why: T('油多、油熱，蛋一下鍋就膨起來，才會又厚又鬆。', 'Plenty of hot oil puffs the egg up the moment it lands: that is what makes it thick and fluffy.'),
      done: k => k.eggsIn || (k.oil >= 25 && k.T >= 180), acts: k => k.oil < 25 ? ['oil'] : [], heat: [8, 8] },
    { s: T('倒蛋 · 往中間推 3 次', 'Eggs in · push to the middle ×3'), ic: 'pan', t: T('倒入蛋液，趁還沒凝固，把邊緣往中間推 3 次，再整成圓形。', 'Pour in the eggs and, before they set, push the edges to the middle three times, then shape it into a round.'), why: T('推幾下讓生蛋液流到底部，蛋餅才厚。', 'Pushing lets raw egg run underneath, which builds the thickness.'),
      done: k => k.eggsIn && (k.pushes >= 3 || k.S >= 0.5), past: k => k.flipped, acts: k => !k.eggsIn ? ['pour'] : ['push'], heat: [5, 8] },
    { s: T('火力 5–6 · 底金黃就翻面', 'Heat 5–6 · flip when golden'), ic: 'flip', t: T('轉中火，不要再動它；底部金黃、表面大致凝固就整片翻面。', 'Turn down to medium and leave it alone; when the bottom is golden and the top mostly set, flip it in one piece.'), why: T('太早翻會散掉；可以先偷看底部。', 'Flip too soon and it falls apart; peek underneath first.'),
      done: k => k.flipped, acts: k => k.S >= 0.7 && k.b[0] >= 0.35 ? ['flip'] : ['peek'], heat: [5, 6] },
    { s: T('另一面也金黃 → 上菜', 'Golden on the other side → serve'), ic: 'plate', t: T('另一面也煎到金黃，盛盤。', 'Fry the other side golden too, then plate.'), done: k => k.plated, acts: k => k.S >= 0.97 && Math.min(...k.b) >= 0.3 ? ['plate'] : k.b[k.side] >= 0.6 && Math.min(...k.b) < 0.3 ? ['flip'] : [], heat: [5, 6] },
  ],
  init(k) { k.rinse = 0; k.radIn = false; k.fr = 0; k.radScorch = 0; k.mixed = false; k.eggsIn = false; k.S = 0; k.b = [0, 0]; k.side = 0; k.pushes = 0; k.torn = 0; k.flipped = false; k.broken = false; k.Tpour = 0; k.tossing = false; k.inDish = 0; k.burnt = false; k.flipT = 0; },
  acts(k) {
    if (k.eggsIn) return k.flipped ? ['flip', 'plate'] : ['push', 'peek', 'flip', 'plate'];
    const a = [];
    if (!k.radIn) a.push('rinse', 'radish'); else if (!k.mixed) a.push('toss');
    if (k.cracked < 3) a.push('crack'); if (k.shells) a.push('fish'); if (k.cracked) a.push('beat', 'salt');
    if (k.radIn && !k.mixed && k.cracked) a.push('mix');
    if (!k.radIn || k.mixed) a.push('oil'); if (k.cracked && (!k.radIn || k.mixed)) a.push('pour');
    return a;
  },
  on: {
    rinse: { at: () => P.board, hold(k, dt) { k.rinse = Math.min(2, k.rinse + dt * 0.4); }, meter: k => ({ v: k.rinse, max: 2, band: [0.8, 1.3], txt: k.rinse < 0.8 ? L(T('還很鹹', 'still very salty')) : k.rinse <= 1.3 ? L(T('剛好', 'just right')) : L(T('沒味道了', 'washed out')), lbl: L(T('去鹹', 'Rinsing')) }) },
    radish: { at: () => P.board, go(k) { k.radIn = true; k.radAt = fx.now(); sfx.plop(); bumpObj('pan'); } },
    toss: { at: () => P_PAN, tool: 'spatulaS', to: () => P_PAN, hold(k) { k.tossing = true; }, up(k) { k.tossing = false; } },
    crack: crackOn, fish: fishOn, beat: beatOn(0.8),
    salt: { at: () => P.salt, tool: 'salt', to: () => P_BOWL, go(k) { k.salt += 1.5; } },
    mix: { at: () => P_PAN, go(k) { k.mixed = true; k.tossing = false; k.mixAt = fx.now(); sfx.plop(); } },
    oil: { at: () => P.oil, tool: 'oil', to: () => P_PAN, hold(k, dt) { k.oil = Math.min(70, k.oil + 12 * dt); }, meter: k => ({ v: k.oil, max: 50, band: [25, 38], txt: `${Math.round(k.oil)} ml` }) },
    pour: { at: () => P_BOWL, go(k) { k.eggsIn = true; k.Tpour = k.T; k.T -= 40; k.inDish += k.shells; k.shells = 0; k.timer = k.t; sfx.spit(); sfx.plop(); bumpObj('pan'); } },
    push: { at: () => P_PAN, tool: 'spatulaS', to: () => P_PAN, go(k) { if (k.S < 0.5) k.pushes++; else { k.torn++; if (k.torn === 1) toast(T('已經凝固了，再推會破', 'It has set: pushing now tears it'), 'bad'); } k.pushAt = fx.now(); sfx.whisk(); } },
    peek: { at: () => P_PAN, hold(k) { k.peeking = 1; }, up(k) { k.peeking = 0; }, meter: k => ({ v: k.b[0], max: 1.4, band: [0.35, 0.85], txt: browningWord(k.b[0]), lbl: tr('under') }) },
    flip: { at: () => P_PAN, go(k) { if (k.S < 0.55) { k.broken = true; toast(T('還沒凝固，翻散了！', 'Not set yet: it fell apart!'), 'bad'); } k.side = 1 - k.side; k.flipped = true; k.flipT = k.t; k.flipAnim = fx.now(); sfx.flip(); bumpObj('pan'); } },
    plate: { at: () => P_PAN, go: serve },
  },
  sim(k, dt) {
    panStep(k, dt, k.eggsIn ? 20 * (1 - sat(k.S)) : k.radIn && !k.mixed ? 6 : 0);
    const T = k.T;
    if (k.radIn && !k.mixed) { k.fr = Math.min(1.5, k.fr + clamp((T - 90) / 60, 0, 1.2) * 0.022 * (k.tossing ? 1 : 0.5) * dt); if (!k.tossing) k.radScorch += Math.pow(Math.max(0, T - 150), 1.2) * 0.0004 * dt; if (k.radScorch > 1.6) k.burnt = true; }
    if (!k.eggsIn) return;
    k.S += clamp((T - 70) / 100, 0, 1.5) * 0.012 * dt;
    k.b[k.side] += brownRate(T) * 1.5 * dt;
    if (Math.max(...k.b) > 1.75) k.burnt = true;
  },
  smoke: k => sat((Math.max(...k.b) - 0.95) * 2) + sat((k.radScorch - 0.6) * 1.5) + (k.oil > 3 && !k.eggsIn ? sat((k.T - 225) / 40) : 0),
  sound: k => ({ sizzle: k.eggsIn ? sat((k.T - 95) / 90) * 0.55 : k.radIn && !k.mixed ? sat((k.T - 100) / 90) * 0.3 : k.oil > 3 ? sat((k.T - 140) / 80) * 0.25 : 0 }),
  gauges: k => [
    { l: tr('pT'), v: k.T / 260, txt: deg(k.T), band: k.eggsIn ? [125 / 260, 170 / 260] : k.mixed ? [180 / 260, 215 / 260] : k.radIn ? [110 / 260, 170 / 260] : null, c: '#ff7a59' },
    k.radIn && !k.mixed && { l: L(T('菜脯香氣', 'Radish aroma')), v: sat(k.fr), txt: pct(k.fr), band: [0.8, 1], c: '#d9a441' },
    !k.eggsIn && k.cracked > 0 && { l: tr('beaten'), v: Math.min(1, k.beat), txt: pct(k.beat), band: [0.8, 1], c: '#ffd25a' },
    k.eggsIn && { l: tr('set'), v: k.S / 1.4, txt: pct(k.S), band: [0.97 / 1.4, 1.3 / 1.4], c: '#ffd25a' },
    k.eggsIn && { l: tr('under'), v: k.b[k.side] / 1.4, txt: browningWord(k.b[k.side]), band: [0.35 / 1.4, 0.85 / 1.4], c: browningCss(k.b[k.side]) },
  ],
  nose(k) { return this.smoke(k) > 0.4 ? tr('noseBurnt') : k.eggsIn ? (k.b[k.side] > 0.5 ? tr('noseToast') : tr('noseSizzle')) : k.radIn && !k.mixed ? (k.fr >= 0.8 ? L(T('菜脯炒香了！', 'The radish smells toasty!')) : L(T('菜脯還濕濕的', 'The radish is still damp'))) : k.T < 60 ? tr('noseCold') : k.oil > 3 && k.T >= 180 ? tr('noseShimmer') : tr('noseWarm'); },
  timerGoal: () => null,
  cam: k => k.eggsIn ? 'stove' : !k.radIn ? 'prep' : !k.mixed ? (k.fr >= 0.8 && (k.cracked < 3 || k.beat < 0.8 || k.shells) ? 'prep' : 'stove') : (k.cracked < 3 || k.beat < 0.8 || k.shells) ? 'prep' : 'stove',
  grade(k) {
    const S = k.S;
    const ruined = k.burnt ? 'burnt' : !k.eggsIn || S < 0.6 ? 'raw' : null;
    const done = note(band(S, 0.97, 1.3, 250, 150), S < 0.97 ? T('中間還有生蛋液：厚蛋餅要多煎一下。', 'Raw egg in the middle: a thick omelette needs longer.') : S > 1.3 ? T('煎太久，乾乾的。', 'Fried too long: dry.') : T('裡面熟透又濕潤。', 'Cooked through and still moist.'));
    const c1 = band(k.b[0], 0.35, 0.85, 200, 160), c2 = k.flipped ? band(k.b[1], 0.3, 0.85, 200, 160) : 40, mb = Math.max(...k.b);
    const colour = note(0.5 * c1 + 0.5 * c2, mb > 1.0 ? T('煎焦了：下蛋後要轉中火。', 'Scorched: turn down to medium once the eggs are in.') : !k.flipped ? T('只煎了一面。', 'Only one side was fried.') : mb > 0.85 ? T('顏色太深了一點。', 'A shade too dark.')
      : Math.min(...k.b) < 0.3 ? T('有一面還白白的：煎到金黃。', 'One side is still pale: fry it golden.') : T('兩面金黃酥香，「恰恰」！', 'Golden and crisp on both sides!'));
    let tx = 100; const tn = [];
    if (k.broken) { tx -= 30; tn.push(T('太早翻面，散掉了。', 'Flipped too soon: it fell apart.')); }
    if (k.pushes < 3) { tx -= (3 - k.pushes) * 8; tn.push(T('沒往中間推，蛋餅薄薄的不夠鬆。', 'Not pushed to the middle, so it is thin rather than fluffy.')); }
    if (k.torn) { tx -= Math.min(30, k.torn * 10); tn.push(T('凝固後還去推，把蛋餅推破了。', 'Pushed after it set, so it tore.')); }
    if (k.radScorch > 0.5) { tx -= 15; tn.push(T('菜脯炒焦了，有苦味。', 'The radish scorched: bitter.')); }
    const texture = note(tx, tn[0] || T('外酥內鬆，菜脯脆脆的。', 'Crisp outside, fluffy inside, with crunchy radish.'));
    let se = !k.mixed ? 40 : k.rinse < 0.8 ? 100 - (0.8 - k.rinse) * 90 : k.rinse > 1.3 ? 100 - (k.rinse - 1.3) * 80 : 100;
    se -= k.salt / 1.5 * 25; if (k.mixed && k.fr < 0.8) se -= (0.8 - k.fr) * 40;
    const season = note(se, !k.mixed ? T('菜脯呢？這只是煎蛋。', 'Where is the radish? This is just fried egg.') : k.salt > 0 ? T('又加了鹽，太鹹：菜脯本身就夠鹹。', 'Salt on top of salted radish: far too salty.') : k.rinse < 0.8 ? T('菜脯沒泡夠，太鹹了。', 'The radish was not rinsed enough: too salty.')
      : k.rinse > 1.3 ? T('菜脯洗太久，味道淡了。', 'The radish was rinsed too long: bland.') : k.fr < 0.8 ? T('菜脯沒炒香。', 'The radish was not fried until fragrant.') : T('鹹香下飯！', 'Salty, fragrant, made for rice!'));
    const clean = note(100 - k.inDish * 30, shellNote(k.inDish));
    let me = 100; const mn = [];
    if (!k.eggsIn) me = 0;
    else {
      if (!k.mixed) { me -= 40; mn.push(T('菜脯沒有拌進蛋液。', 'The radish never went into the eggs.')); }
      if (k.Tpour < 170) { me -= 25; mn.push(T(`倒蛋時油才 ${Math.round(k.Tpour)}°C：油要熱蛋才會膨。`, `The oil was only ${Math.round(k.Tpour)} °C: hot oil is what puffs the egg.`)); }
      if (k.oil < 20) { me -= 20; mn.push(T('油太少：菜脯蛋要多一點油。', 'Too little oil: this one wants plenty.')); } else if (k.oil > 45) { me -= 10; mn.push(T('油太多了。', 'Too much oil.')); }
      if (!k.flipped) { me -= 20; mn.push(T('沒有翻面。', 'It was never flipped.')); }
    }
    const method = note(me, mn[0] || T('去鹹、炒香、油熱、翻面，樣樣到位。', 'Rinsed, toasted, hot oil, one clean flip. All there.'));
    return { ruined, crit: { done, colour, texture, season, clean, method }, w: { done: 0.22, colour: 0.23, texture: 0.18, season: 0.15, clean: 0.08, method: 0.14 } };
  },
});

/* ===== egg drop soup ===== */
NEW.push({
  id: 'soup', speed: 4, ff: 3, diff: 2, eggs: 2, vessel: 'pot', mins: T('8 分鐘', '8 min'),
  name: T('蛋花湯', 'Egg drop soup'),
  key: T('湯不滾才倒蛋：細細倒、數到 8 再輕推', 'Egg goes in off the boil: a thin stream, count to 8, one gentle stir'),
  nums: [['flame', T('10 → 3 → 關', '10 → 3 → off')], ['stream', T('細細倒', 'thin stream')], ['clock', T('等 8 秒', 'wait 8 s')]],
  ing: T('水 600 ml · 蛋 2 · 鹽 · 太白粉水 · 香油 · 蔥', '600 ml water · 2 eggs · salt · starch slurry · sesame oil · scallion'),
  intro: T('蛋花要像絲綢一樣一片一片：湯先勾一點薄芡，轉小火到不再翻滾，蛋液細細地繞圈倒，等它凝固了再輕輕推開。', 'Egg ribbons as soft as silk: thicken the soup very slightly, turn it down until it stops bubbling, pour the egg in a thin circling stream and let it set before one gentle stir.'),
  ingr: [[T('水或高湯', 'Water or stock'), T('600 ml', '600 ml')], [T('雞蛋', 'Eggs'), T('2 顆', '2')], [T('鹽', 'Salt'), T('½ 小匙', '½ tsp')], [T('太白粉水', 'Starch slurry'), T('1 大匙粉＋2 大匙水', '1 tbsp starch + 2 tbsp water')], [T('香油、蔥花', 'Sesame oil, scallion'), T('少許', 'a little')]],
  steps: [
    { s: T('水 600 ml · 大火煮滾', '600 ml water · high · boil'), ic: 'pot', t: T('鍋裡裝 600 ml 水，大火煮滾。', 'Put 600 ml water in the pot and bring it to a boil on high.'), done: k => k.poured > 0 || (k.water >= 500 && k.T >= 99), acts: k => k.water < 500 ? ['fill'] : [], heat: [8, 10] },
    { s: T('敲 2 顆蛋 · 打勻', 'Crack 2 eggs · beat smooth'), ic: 'whisk', t: T('打 2 顆蛋，打到完全均勻。', 'Crack 2 eggs and beat until completely even.'), why: T('沒打勻，蛋花會有一塊一塊的白色硬塊。', 'Unbeaten white turns into rubbery white lumps in the soup.'),
      done: k => k.cracked >= 2 && !k.shells && k.beat >= 0.8, past: k => k.poured > 0, acts: k => k.shells ? ['fish'] : k.cracked < 2 ? ['crack'] : ['beat'] },
    { s: T('鹽 2 次 · 太白粉水 1 次', 'Salt ×2 · slurry ×1'), ic: 'cup', t: T('湯裡加 ½ 小匙鹽，倒入太白粉水勾薄芡。', 'Season the soup with ½ tsp salt and stir in the starch slurry.'), why: T('一點點芡讓湯變稠，蛋花才浮得起來、不會沉底結塊。', 'A little thickening holds the ribbons up, so they do not sink and clump.'),
      done: k => k.saltT >= 3 && k.slurry >= 1, acts: k => k.saltT < 3 ? ['salt'] : ['slurry'] },
    { s: T('火力 3 · 等湯不再翻滾', 'Heat 3 · wait for the bubbling to stop'), ic: 'flame', t: T('轉小火（3），等湯面不再翻滾。', 'Turn down (3) and wait until the surface stops rolling.'), why: T('滾著倒蛋，蛋會被沖碎、起泡、變老。', 'Egg poured into a rolling boil breaks up, foams and toughens.'),
      done: k => k.poured > 0 || (k.boil === 0 && k.T >= 85 && k.heat <= 3 && k.water >= 500), acts: () => [], heat: [3, 3] },
    { s: T('蛋液細細繞圈倒（按住）', 'Pour the egg in a thin circle (hold)'), ic: 'stream', t: T('把蛋液從高一點的地方，細細地繞圈倒進湯裡。', 'From a little height, pour the egg into the soup in a thin, circling stream.'), why: T('細細倒，蛋花才是薄薄一片；一次倒下去會變成一大團。', 'A thin stream makes thin ribbons; dumped in, it sets as one lump.'),
      done: k => k.left <= 0.02, acts: () => ['stream'], heat: [3, 3] },
    { s: T('等 8 秒 · 輕推 1 下', 'Wait 8 s · one gentle stir'), ic: 'spoon', t: T('倒完先不要動，數到 8，再用湯匙輕輕推一下。', 'Leave it alone after pouring, count to eight, then give one gentle push with the spoon.'), why: T('蛋花要先凝固；馬上攪會變成混濁的碎渣。', 'The ribbons must set first; stirred straight away they break into cloudy bits.'),
      done: k => k.nudges >= 1, acts: k => k.t - k.pourEnd >= 8 ? ['nudge'] : [], heat: [3, 3] },
    { s: T('關火 · 香油 · 蔥花', 'Heat off · sesame oil · scallion'), ic: 'sesame', t: T('關火，滴幾滴香油，撒蔥花。', 'Turn the heat off, add a few drops of sesame oil and the scallion.'), done: k => k.sesame && k.scallion && k.heat === 0, acts: k => !k.sesame ? ['sesame'] : !k.scallion ? ['scallion'] : [], heat: [0, 0] },
    { s: T('盛碗上菜', 'Ladle and serve'), ic: 'plate', t: T('盛碗上菜！', 'Ladle it into a bowl and serve!'), done: k => k.plated, acts: () => ['plate'] },
  ],
  init(k) { k.water = 0; k.saltT = 0; k.slurry = 0; k.left = 1; k.poured = 0; k.good = 0; k.foam = 0; k.cloud = 0; k.bits = 0; k.tough = 0; k.nudges = 0; k.pourEnd = 1e9; k.early = false; k.sesame = false; k.scallion = false; k.boiled = false; k.inDish = 0; k.pouring = false; k.sink = 0; },
  acts(k) {
    const a = [];
    if (k.water < 900 && !k.poured) a.push('fill');
    if (k.cracked < 2 && !k.poured) a.push('crack'); if (k.shells) a.push('fish'); if (k.cracked && !k.poured) a.push('beat');
    a.push('salt'); if (k.water >= 150) a.push('slurry');
    if (k.cracked && k.water >= 150 && k.left > 0.02) a.push('stream');
    if (k.poured > 0) a.push('nudge', 'sesame', 'scallion', 'plate');
    return a;
  },
  on: {
    fill: { at: () => P.jug, tool: 'jug', to: () => P_POT, hold(k, dt) { k.water = Math.min(1000, k.water + 200 * dt); }, meter: k => ({ v: k.water, max: 1000, band: [550, 700], txt: `${Math.round(k.water)} ml` }) },
    crack: crackOn, fish: fishOn, beat: beatOn(0.8),
    salt: { at: () => P.salt, tool: 'salt', to: () => P_POT, go(k) { k.saltT += 1.5; } },
    slurry: { at: () => P.starch, go(k) { k.slurry++; k.slurryAt = fx.now(); sfx.plop(); } },
    stream: { at: () => P_BOWL,
      hold(k, dt) {
        const dq = Math.min(k.left, dt / 4); if (dq <= 0) return;
        if (k.poured === 0) { k.inDish += k.shells; k.shells = 0; k.timer = k.t; }
        k.left -= dq; k.poured += dq; k.pouring = true; k.pourEnd = k.t;
        const roll = k.T >= 95 && k.heat >= 5 ? Math.max(k.boil, (k.heat - 4) / 6) : k.boil;     // the egg cools the pot a little, but a big flame keeps it rolling
        if (roll > 0.1) k.foam += dq * (0.6 + roll); else if (k.T < 82) k.cloud += dq * sat((82 - k.T) / 15 + 0.3); else k.good += dq;
        if (k.slurry < 1) k.sink += dq;
        k.T = Math.max(20, k.T - dq * 3);
      },
      up(k) { k.pouring = false; k.pourEnd = k.t; },
      meter: k => ({ v: 1 - k.left, max: 1, band: [0.98, 1], txt: pct(1 - k.left), lbl: L(T('蛋液', 'Egg')) }) },
    nudge: { at: () => P_POT, tool: 'spoonS', to: () => P_POT, go(k) { k.nudges++; if (k.t - k.pourEnd < 6) { k.early = true; k.bits += 0.5; toast(T('太早攪，蛋花碎掉了', 'Too soon: the ribbons broke up'), 'bad'); } else if (k.nudges > 3) k.bits += 0.2; k.nudgeAt = fx.now(); sfx.clink(); } },
    sesame: { at: () => P.sesame, tool: 'sesame', to: () => P_POT, go(k) { k.sesame = true; } },
    scallion: { at: () => P.board, go(k) { k.scallion = true; sfx.shake(); } },
    plate: { at: () => P_POT, go: serve },
  },
  sim(k, dt) {
    potStep(k, dt, k.water);
    if (k.T >= 98.5) k.boiled = true;
    if (k.poured > 0 && k.boil > 0.1) k.tough += dt * (0.5 + k.boil);
  },
  smoke: () => 0,
  sound: k => ({ boil: k.boil * 0.5 + (k.T > 85 && !k.boil ? 0.06 : 0) }),
  gauges: k => [
    { l: tr('wT'), v: k.T / 100, txt: deg(k.T), band: k.boiled ? [0.85, 0.97] : null, c: '#63c7e8' },
    !k.poured && k.cracked > 0 && { l: tr('beaten'), v: Math.min(1, k.beat), txt: pct(k.beat), band: [0.8, 1], c: '#ffd25a' },
    k.poured > 0 && { l: L(T('蛋花', 'Ribbons')), v: sat(1 - k.foam * 0.9 - k.cloud * 0.7 - k.bits * 0.5), txt: k.foam > 0.2 ? L(T('起泡', 'foamy')) : k.cloud > 0.2 ? L(T('混濁', 'cloudy')) : k.bits > 0.3 ? L(T('碎碎的', 'broken')) : L(T('一片片', 'silky')), band: [0.85, 1], c: '#ffd25a' },
  ],
  nose: k => k.boil > 0.3 ? tr('noseBoil') : k.boil > 0 ? tr('noseSimmer') : k.sesame ? L(T('香油香！', 'Sesame oil in the air!')) : k.boiled && k.T >= 85 ? L(T('湯面平靜了：可以倒蛋', 'The surface is calm: pour the egg')) : k.water > 150 ? tr('noseWarmW') : '',
  timerGoal: () => null,
  cam: k => !k.poured && k.water >= 500 && (k.cracked < 2 || k.beat < 0.8 || k.shells) ? 'prep' : 'stove',
  grade(k) {
    const ruined = k.left > 0.7 ? 'raw' : null;
    const done = note(100 - Math.max(0, k.left - 0.03) * 100 - k.cloud * 60, k.left > 0.1 ? T('蛋液沒倒完。', 'Not all the egg went in.') : k.cloud > 0.2 ? T('湯不夠熱，蛋液沒凝固，化在湯裡。', 'The soup was too cool: the egg dissolved instead of setting.') : T('蛋花都熟了。', 'The egg is cooked through.'));
    const colour = note(100 - k.foam * 90 - k.cloud * 70 - k.bits * 50 - k.sink * 15, k.foam > 0.2 ? T('湯在滾的時候倒蛋：蛋花碎碎的還起泡。', 'Poured into a rolling boil: broken, foamy egg.') : k.cloud > 0.2 ? T('湯混濁了：湯要先滾過、再轉小火。', 'Cloudy soup: boil first, then turn it down.')
      : k.bits > 0.3 ? T('太早攪或攪太多，蛋花碎了。', 'Stirred too soon or too much: the ribbons broke.') : k.sink > 0.3 ? T('沒勾芡，蛋花沉到鍋底。', 'No slurry, so the egg sank to the bottom.') : T('一片片像絲綢的蛋花！', 'Ribbons like silk!'));
    let tx = 100, tn = null;
    if (k.tough > 20) { tx -= Math.min(45, k.tough * 0.5); tn = T('倒了蛋還大滾，蛋花變老。', 'Boiled after the egg went in: tough ribbons.'); }
    if (k.slurry > 2) { tx -= (k.slurry - 2) * 20; tn = tn || T('芡勾太濃，像漿糊。', 'Too much slurry: gluey.'); }
    if (k.poured > 0 && k.beat < 0.8) { tx -= 15; tn = tn || T('蛋沒打勻，有白色硬塊。', 'The egg was not beaten: white lumps.'); }
    const texture = note(tx, tn || T('滑順好入口。', 'Smooth and easy to drink.'));
    const season = note((k.saltT === 0 ? 45 : band(k.saltT, 3, 4.5, 25, 30)) - (k.sesame ? 0 : 12) - (k.scallion ? 0 : 8), k.saltT === 0 ? T('忘了加鹽。', 'No salt.') : k.saltT < 3 ? T('有點淡。', 'A bit bland.') : k.saltT > 4.5 ? T('太鹹了！', 'Too salty!')
      : !k.sesame ? T('起鍋前滴幾滴香油更香。', 'A few drops of sesame oil at the end lift it.') : !k.scallion ? T('少了蔥花。', 'Missing the scallion.') : T('清爽鹹香。', 'Light and savoury.'));
    const clean = note(100 - k.inDish * 35, shellNote(k.inDish));
    let me = 100; const mn = [];
    if (!k.poured) me = 0;
    else {
      if (!k.boiled) { me -= 25; mn.push(T('湯沒先煮滾。', 'The soup never came to a boil first.')); }
      if (k.foam > 0.2) { me -= 30; mn.push(T('要先轉小火、等湯不滾再倒蛋。', 'Turn it down and wait for the bubbling to stop before the egg goes in.')); }
      if (k.early) { me -= 15; mn.push(T('倒完要等幾秒再推。', 'Wait a few seconds after pouring before you stir.')); } else if (k.nudges === 0) { me -= 5; mn.push(T('輕推一下，蛋花才會散開。', 'One gentle push spreads the ribbons.')); }
      if (k.slurry < 1) { me -= 10; mn.push(T('沒勾芡。', 'No slurry.')); }
    }
    const method = note(me, mn[0] || T('先滾、轉小火、細細倒、等一下再推：完美。', 'Boil, turn down, thin stream, wait, one push. Perfect.'));
    return { ruined, crit: { done, colour, texture, season, clean, method }, w: { done: 0.2, colour: 0.3, texture: 0.15, season: 0.12, clean: 0.08, method: 0.15 }, names: { colour: T('蛋花', 'Ribbons') } };
  },
});
