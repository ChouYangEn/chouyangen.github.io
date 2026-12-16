// Egg Kitchen: the five dishes the game started with (fried egg, jammy eggs, tomato & egg, steamed custard, tea eggs).
// Each is plain data and pure functions over the kitchen state `k` (see kitchen.js); the drawing lives in index.html (VIEWS).
//   steps[]   s = the short line shown while cooking, ic = its icon, t = the full sentence, why = the reason (behind "why?"),
//             done(k), acts(k) = what the guided mode lights up, heat = the dial range it shows
//   acts(k)   the buttons on the bar right now;  on[id] = what each does (go / hold / up / crack), where it is (at) and its tool
//   sim(k, dt) the cooking model, in kitchen seconds;  grade(k) = six criteria out of 100 with a note each, and their weights
import { T, L, P, P_BOWL, P_PAN, P_POT, ROOM, fx, clamp, sat, panStep, potStep, eggHeat, yolkOf, brownRate, band, note, browningCss, browningWord, yolkWord } from './kitchen.js';

const sfx = new Proxy({}, { get: (_, n) => (...a) => fx.sfx[n]?.(...a) });
const toast = (...a) => fx.toast(...a), bumpObj = n => fx.bumpObj(n), burst = (...a) => fx.burst(...a), tr = (k, v) => fx.tr(k, v);
const serve = k => fx.serve(k);

export const CLASSIC = [];
const RECIPES = CLASSIC;

/* ===== 1. fried egg ===== */
RECIPES.push({
  id: 'fried', speed: 4, ff: 3, diff: 1, eggs: 1, mins: T('4 分鐘', '4 min'), vessel: 'pan',
  key: T('鍋熱、油熱再下蛋；底金黃才翻面', 'Hot pan, hot oil; flip once it is golden underneath'),
  nums: [['flame', T('5–6', '5–6')], ['thermo', T('150°C', '150 °C')], ['clock', T('2 分＋30 秒', '2:00 + 0:30')]],
  ing: T('蛋 1 · 油 15 ml · 鹽一小撮', '1 egg · 15 ml oil · pinch of salt'),
  name: T('煎荷包蛋', 'Fried egg'),
  intro: T('最基本的蛋料理：熱鍋熱油、中小火慢煎，看準時機翻面。蛋白要全熟，蛋黃可以留一點流動。', 'The basic one: hot pan, hot oil, gentle heat and a well-timed flip. Whites fully set, yolk still a little soft.'),
  ingr: [[T('雞蛋', 'Egg'), T('1 顆', '1')], [T('油', 'Oil'), T('1 大匙（15 ml）', '1 tbsp (15 ml)')], [T('鹽', 'Salt'), T('一小撮', 'a pinch')]],
  steps: [
    { s: T('敲蛋進小碗', 'Crack into a bowl'), ic: 'egg', t: T('先把蛋打進小碗。', 'Crack the egg into a small bowl first.'), why: T('在平的檯面上敲，比敲碗邊不容易碎出殼渣；先打進小碗，有殼掉進去也撈得到。', 'Tap it on the flat counter, not the bowl’s rim: a flat surface makes one clean break and fewer shell shards. Cracking into a bowl first means you can fish out any shell.'),
      done: k => k.cracked >= 1 && k.shells === 0, past: k => k.inPan, acts: k => k.shells ? ['fish'] : ['crack'] },
    { s: T('火力 5–6 · 油 15 ml · 等油亮', 'Heat 5–6 · 15 ml oil · shimmer'), ic: 'oil', t: T('中火熱鍋（5–6），倒 1 大匙油，等油面微微發亮（約 150–170°C）。', 'Heat the pan on medium (5–6), add 1 tbsp oil and wait until it shimmers (about 150–170 °C).'),
      why: T('鍋和油夠熱，蛋白一下鍋就定型，不黏鍋也不會攤得太薄；鍋冷會黏，冒煙就太燙，邊緣會焦黑、蛋白變硬。', 'A hot pan and hot oil set the white the moment it lands, so it neither sticks nor spreads thin. A cold pan makes it stick; smoking oil burns the edges and toughens the white.'),
      done: k => k.inPan || (k.oil >= 8 && k.T >= 135), acts: k => k.oil < 10 ? ['oil'] : [], heat: [5, 6] },
    { s: T('貼著鍋面滑入', 'Slide in from low'), ic: 'pan', t: T('把蛋從低處輕輕滑進鍋裡。', 'Slide the egg in gently, from low down.'), why: T('碗口貼近鍋面再滑下去，蛋黃不容易破，油也不會噴。', 'Tip the bowl right at the pan’s surface: the yolk stays whole and the oil doesn’t spit.'),
      done: k => k.inPan, acts: () => ['slide'] },
    { s: T('煎 2 分 · 底金黃就翻', '2 min · golden under → flip'), ic: 'flip', t: T('中小火煎約 2 分鐘，蛋白變白、邊緣金黃再翻面。翻之前可以先偷看底部。', 'Fry on medium-low for about 2 minutes, until the white turns opaque and the edges are golden. Peek underneath before you flip.'),
      why: T('蛋白由下往上熟。蛋白還很稀就翻，蛋黃容易破；底部太久會焦。', 'The white sets from the bottom up. Flip while it’s still runny and the yolk breaks; wait too long and the bottom burns.'),
      done: k => k.flipped, acts: k => (k.w[k.side] > 0.95 && k.w[1 - k.side] > 0.3 && k.b[k.side] > 0.22) ? ['flip'] : ['peek'], heat: [5, 6] },
    { s: T('再煎 30 秒', '30 s more'), ic: 'clock', t: T('翻面後再煎約 30 秒，蛋白全熟、蛋黃半熟；1 分鐘左右比較熟。', 'After the flip, about 30 s more: whites set, yolk still runny. About a minute for a firmer yolk.'), why: T('第二面只要把蛋白燙熟就好，底部淡淡金黃即可。', 'The second side only needs to set the last of the white: a pale gold is plenty.'),
      done: k => k.flipped && k.w[k.side] >= 0.97 && k.t - k.flipT >= 20, acts: () => [], heat: [4, 6] },
    { s: T('撒一小撮鹽', 'Pinch of salt'), ic: 'salt', t: T('起鍋前撒一小撮鹽。', 'Sprinkle a pinch of salt just before it’s done.'), why: T('鹽最後撒在蛋白上。生蛋黃先碰到鹽，會留下白白的小點。', 'Salt goes on at the end, on the white: salt on a raw yolk leaves pale speckles.'),
      done: k => k.salt > 0, acts: () => ['salt'] },
    { s: T('上菜', 'Serve'), ic: 'plate', t: T('盛盤上菜！', 'Plate it and serve!'), done: k => k.plated, acts: () => ['plate'] },
  ],
  init(k) { k.inPan = false; k.side = 0; k.b = [0, 0]; k.w = [0, 0]; k.Ty = 8; k.y = 0; k.flipped = false; k.flipT = 0; k.addT = 0; k.Tadd = 0; k.stuck = false; k.broken = false;
    k.harsh = 0; k.saltYolk = false; k.inDish = 0; k.burnt = false; },
  acts(k) {
    const a = [];
    if (!k.inPan) { if (k.cracked < 1) a.push('crack'); if (k.shells) a.push('fish'); a.push('oil'); if (k.cracked) a.push('slide'); }
    else { if (!k.flipped) a.push('peek'); a.push('flip', 'lid', 'salt', 'plate'); }
    return a;
  },
  on: {
    crack: { at: () => P.carton, into: () => P_BOWL, crack(k, bits) { k.cracked = 1; k.shells += bits; } },
    fish: { at: () => P_BOWL, go(k) { k.shells--; } },
    oil: { at: () => P.oil, tool: 'oil', to: () => P_PAN, hold(k, dt) { k.oil = Math.min(60, k.oil + 12 * dt); }, meter: k => ({ v: k.oil, max: 40, band: [10, 20], txt: `${Math.round(k.oil)} ml` }) },
    slide: { at: () => P_BOWL, go(k) { k.inPan = true; k.addT = k.t; k.Tadd = k.T; k.T -= 30; k.inDish = k.shells; k.shells = 0;
      if (k.oil < 4 || k.Tadd < 115) k.stuck = true; k.timer = k.t; sfx.plop(); if (k.Tadd > 120) sfx.spit(); bumpObj('pan'); } },
    peek: { at: () => P_PAN, hold(k) { k.peeking = 1; }, up(k) { k.peeking = 0; }, meter: k => ({ v: k.b[k.side], max: 1.4, band: [0.25, 0.65], txt: browningWord(k.b[k.side]), lbl: tr('under') }) },
    flip: { at: () => P_PAN, go(k) {
      if (k.w[k.side] < 0.55 || k.w[1 - k.side] < 0.2) k.broken = true;
      if (!k.flipped && k.salt > 0) k.saltYolk = true;
      k.side = 1 - k.side; k.flipped = true; k.flipT = k.t; k.flipAnim = fx.now(); sfx.flip(); bumpObj('pan'); } },
    lid: { at: () => P_PAN, go(k) { k.lid = !k.lid; sfx.clink(); } },
    salt: { at: () => P.salt, tool: 'salt', to: () => P_PAN, go(k) { k.salt += 0.4; if (!k.flipped) k.saltYolk = true; } },
    plate: { at: () => P_PAN, go: serve },
  },
  sim(k, dt) {
    panStep(k, dt, k.inPan ? 10 : 0);
    if (!k.inPan) return;
    const T = k.T, dry = k.oil < 4 ? 1.5 : 1, d = k.side, u = 1 - d;
    k.b[d] += brownRate(T) * dry * dt;
    k.w[d] = Math.min(1, k.w[d] + clamp((T - 65) / 90, 0, 1.5) * 0.03 * dt);
    k.w[u] = Math.min(1, k.w[u] + (clamp((T - 70) / 120, 0, 1) * 0.006 + (k.lid ? 0.02 * sat((T - 90) / 60) : 0)) * dt);
    k.Ty += (30 + 0.5 * (T - 30) + (k.lid ? 12 : 0) - k.Ty) * dt / 90; k.y = Math.max(k.y, clamp((k.Ty - 62) / 16, 0, 1.2));
    if (T > 205) k.harsh += dt;
    if (Math.max(...k.b) > 1.75) k.burnt = true;
  },
  smoke: k => (k.inPan ? sat((Math.max(...k.b) - 0.85) * 2) : 0) + (k.oil > 3 ? sat((k.T - 215) / 40) : 0),
  sound: k => ({ sizzle: k.inPan ? sat((k.T - 95) / 90) * 0.5 : k.oil > 3 ? sat((k.T - 140) / 80) * 0.25 : 0 }),
  gauges: k => [
    { l: tr('pT'), v: k.T / 260, txt: `${Math.round(k.T)}°C`, band: k.inPan ? [120 / 260, 175 / 260] : [135 / 260, 175 / 260], c: '#ff7a59' },
    k.inPan && { l: tr('under'), v: k.b[k.side] / 1.4, txt: browningWord(k.b[k.side]), band: [0.25 / 1.4, 0.65 / 1.4], c: browningCss(k.b[k.side]) },
    k.inPan && { l: tr('whites'), v: (k.w[0] + k.w[1]) / 2, txt: `${Math.round((k.w[0] + k.w[1]) * 50)}%`, c: '#c9c1d6' },
    k.inPan && { l: tr('yolk'), v: k.y / 1.2, txt: yolkWord(k.y * 0.55), band: [0.08 / 1.2, 0.7 / 1.2], c: '#ffb938' },
  ],
  nose(k) {
    if (this.smoke(k) > 0.4) return tr(k.inPan && Math.max(...k.b) > 0.85 ? 'noseBurnt' : 'noseSmoke');
    if (k.inPan) return k.b[k.side] > 0.6 ? tr('noseToast') : tr('noseSizzle');
    return k.T < 60 ? tr('noseCold') : k.oil > 3 && k.T >= 135 ? tr('noseShimmer') : tr('noseWarm');
  },
  timerGoal: () => null,
  cam: k => (k.cracked < 1 || k.shells) && !k.inPan ? 'prep' : 'stove',
  grade(k) {
    const whites = Math.min(k.w[0], k.w[1]), y = k.y;
    const ruined = k.burnt || Math.max(...k.b) > 1.3 ? 'burnt' : whites < 0.6 ? 'raw' : null;
    const wS = whites >= 0.97 ? 100 : whites * 80;
    const yS = y < 0.08 ? 78 : y <= 0.7 ? 100 : y <= 0.95 ? 84 : 64;
    const done = note(0.55 * wS + 0.45 * yS, whites < 0.97 ? T('蛋白還有透明、沒熟的地方：多煎一下，或蓋上鍋蓋讓上面也熟。', 'Some of the white is still clear and raw: give it longer, or put the lid on so the top sets too.')
      : y < 0.08 ? T('蛋白熟了，蛋黃還冰冰生生的；翻面後多等幾秒。', 'Whites set, but the yolk is barely warm; a few more seconds after the flip.')
        : y <= 0.7 ? T('蛋白全熟、蛋黃還軟軟流動，剛剛好。', 'Whites fully set, yolk still soft and runny. Spot on.')
          : y <= 0.95 ? T('蛋黃比較熟了，也好吃，但已經不流動。', 'The yolk is on the firm side: nice, but no longer runny.') : T('蛋黃整個熟透變粉粉的：翻面後早一點起鍋。', 'The yolk is chalky and fully cooked: take it off sooner after the flip.'));
    const first = k.b[k.flipped ? 1 - k.side : k.side], second = k.flipped ? k.b[k.side] : 0;
    const c1 = band(first, 0.22, 0.65, 160, 150), c2 = k.flipped ? band(second, 0.05, 0.5, 300, 150) : 70;
    const colour = note(0.65 * c1 + 0.35 * c2, first > 1.0 ? T('底部焦黑了：下次火轉小一點，或早一點翻面。', 'The underside is scorched black: turn the heat down next time, or flip sooner.')
      : first > 0.65 ? T('底部有點焦：下次火小一點，或早點翻。', 'The underside is a bit too brown: a little less heat, or flip a little sooner.')
        : first < 0.22 ? T('底部白白的沒上色：鍋再熱一點，煎久一點。', 'Pale underneath: a hotter pan, or a little longer before the flip.')
          : !k.flipped ? T('忘記翻面了：這道是兩面煎的荷包蛋。', 'You never flipped it: this one is fried on both sides.') : T('金黃漂亮的底部！', 'A lovely golden underside!'));
    let tx = 100; const tn = [];
    if (k.stuck) { tx -= 35; tn.push(T('蛋黏鍋了：鍋和油要先熱好再下蛋。', 'It stuck: heat the pan and oil before the egg goes in.')); }
    if (k.broken) { tx -= 30; tn.push(T('翻太早，蛋黃破了：等蛋白大部分凝固再翻。', 'Flipped too soon and the yolk broke: wait until most of the white has set.')); }
    if (k.harsh > 25) { tx -= Math.min(30, k.harsh * 0.6); tn.push(T('火太大，蛋白變得又硬又韌。', 'Too much heat made the white tough and rubbery.')); }
    if (whites < 0.9) { tx -= 50 * (1 - whites); tn.unshift(T('上面的蛋白還滑滑水水的。', 'The top of the white is still slippery and runny.')); }
    const texture = note(tx, tn[0] || T('蛋白嫩、邊緣微酥。', 'Tender white with just-crisp edges.'));
    const season = note(k.salt === 0 ? 55 : band(k.salt, 0.2, 1.0, 0, 60) - (k.saltYolk ? 15 : 0), k.salt === 0 ? T('忘了鹽，吃起來淡淡的。', 'No salt: it tastes a bit flat.')
      : k.salt > 1.5 ? T('太鹹了！一小撮就夠。', 'Too salty! A pinch is plenty.') : k.saltYolk ? T('鹽撒太早，碰到生蛋黃留下白點：最後再撒。', 'Salted too early, so the raw yolk got pale speckles: salt at the end.') : T('鹹淡剛好。', 'Seasoned just right.'));
    const clean = note(100 - k.inDish * 35, k.inDish ? T(`吃到 ${k.inDish} 片蛋殼，喀滋！先打進小碗才撈得到。`, `Found ${k.inDish} bit${k.inDish > 1 ? 's' : ''} of shell. Crunch! Crack into a bowl so you can fish them out.`) : T('一片蛋殼都沒有。', 'Not a speck of shell.'));
    let me = 100; const mn = [];
    if (!k.inPan) me = 0;
    else {
      if (k.Tadd < 130) { me -= k.Tadd < 110 ? 45 : 25; mn.push(T(`蛋下鍋時鍋子才 ${Math.round(k.Tadd)}°C：要等油熱。`, `The pan was only ${Math.round(k.Tadd)} °C when the egg went in: wait for the oil to shimmer.`)); }
      if (k.Tadd > 215) { me -= 20; mn.push(T('油冒煙才下蛋，太燙了。', 'The oil was smoking when the egg went in: too hot.')); }
      if (k.oil < 8) { me -= 25; mn.push(T('油太少。', 'Too little oil.')); } else if (k.oil > 30) { me -= 15; mn.push(T('油太多，蛋在油裡游泳。', 'Too much oil: the egg was swimming.')); }
    }
    if (k.inPan && !k.flipped) { me -= 20; mn.push(T('沒翻面就起鍋了：底部金黃、蛋白大致凝固再翻。', 'It came off without a flip: flip once the underside is golden and the white mostly set.')); }
    const method = note(me, mn[0] || T('熱鍋熱油、時機抓得好。', 'Hot pan, hot oil, good timing.'));
    return { ruined, crit: { done, colour, texture, season, clean, method }, w: { done: 0.28, colour: 0.22, texture: 0.15, season: 0.1, clean: 0.1, method: 0.15 } };
  },
});

/* ===== 2. jammy soft-boiled eggs ===== */
RECIPES.push({
  id: 'soft', speed: 10, ff: 4, diff: 1, mins: T('12 分鐘', '12 min'), vessel: 'pot',
  key: T('滾水下蛋、準時、馬上冰鎮', 'Boiling start, on the clock, straight into ice'),
  nums: [['flame', T('10 → 6', '10 → 6')], ['clock', T('6 分 30 秒', '6:30')], ['ice', T('3 分鐘', '3 min')]],
  ing: T('冰蛋 2 · 水 1 L · 冰水 · 鹽', '2 cold eggs · 1 L water · ice water · salt'),
  name: T('溏心蛋', 'Jammy eggs'),
  intro: T('滾水下蛋、計時 6 分半、馬上冰鎮。蛋白剛好凝固，蛋黃像果醬一樣濃稠。', 'Into boiling water, 6½ minutes on the fx.now(), straight into ice. Just-set whites and a yolk like thick jam.'),
  ingr: [[T('雞蛋（冷藏）', 'Eggs, fridge-cold'), T('2 顆', '2')], [T('水', 'Water'), T('約 1 公升', 'about 1 L')], [T('冰水', 'Ice water'), T('一碗', 'a bowl')], [T('鹽或醬油', 'Salt or soy sauce'), T('少許', 'a little')]],
  steps: [
    { s: T('水 1 L · 大火煮滾', '1 L water · high · boil'), ic: 'pot', t: T('鍋裡裝水，大火煮到大滾。', 'Fill the pot with water and bring it to a rolling boil on high.'), why: T('水先滾再下蛋，每次的時間才準；冷水下蛋，熟度要用猜的。', 'Eggs into already-boiling water make the timing repeatable; starting cold turns it into a guess.'),
      done: k => k.inPot || (k.water >= 700 && k.T >= 99), acts: k => k.water < 700 ? ['fill'] : [], heat: [8, 10] },
    { s: T('用湯匙慢慢放蛋', 'Lower eggs on a spoon'), ic: 'spoon', t: T('用湯匙把蛋輕輕放進水裡（按住到底再放開）。', 'Lower the eggs in gently with a spoon (hold until they reach the bottom).'), why: T('直接丟下去蛋殼會裂，蛋白跑出來變成蛋花。', 'Drop them and the shells crack, and the white leaks out in wisps.'),
      done: k => k.inPot, acts: () => ['lower'] },
    { s: T('火力 5–7 · 6 分 30 秒 → 冰水', 'Heat 5–7 · 6:30 → ice'), ic: 'clock', t: T('轉中火保持小滾，計時 6 分 30 秒，時間到馬上泡冰水。', 'Turn down to a gentle boil (medium) and time 6 min 30 s, then straight into ice water.'),
      why: T('6 分鐘流心、6 分半到 7 分鐘溏心、9–10 分鐘全熟。大滾會讓蛋互相碰撞而裂開。', '6 min is runny, 6½–7 jammy, 9–10 hard. A rolling boil knocks the eggs about and cracks them.'),
      done: k => k.out, acts: k => k.t - k.timer >= 388 ? ['ice'] : [], heat: [5, 7] },
    { s: T('冰鎮 3 分鐘', 'Ice bath 3 min'), ic: 'ice', t: T('在冰水裡泡 3 分鐘。', 'Leave them in the ice water for 3 minutes.'), why: T('冰水讓蛋停止變熟（餘溫還會把蛋黃煮硬），蛋白也會微微收縮，比較好剝。', 'Ice stops the carry-over cooking (left alone, the heat inside keeps firming the yolk), and the white shrinks from the shell, so it peels cleanly.'),
      done: k => k.peel > 0 || k.iced >= 150, past: k => k.out && !k.iced, acts: () => [] },
    { s: T('剝殼', 'Peel'), ic: 'peel', t: T('剝殼。', 'Peel them.'), why: T('從比較寬的那端（有氣室）開始剝；在水裡剝更順。', 'Start at the wide end, where the air pocket is; peeling under water helps.'),
      done: k => k.peel >= 4, acts: () => ['peel'] },
    { s: T('撒鹽 · 切半上菜', 'Salt · halve · serve'), ic: 'salt', t: T('撒一點鹽（或淋幾滴醬油），切半上菜！', 'A pinch of salt (or a few drops of soy), cut in half and serve!'), done: k => k.plated, acts: k => k.salt + k.soy > 0 ? ['plate'] : ['salt'] },
  ],
  init(k) { k.water = 0; k.inPot = false; k.lowerP = 0; k.e = { Tw: 5, Ty: 5, Tymax: 5, Twmax: 5, wc: 0 }; k.out = false; k.iced = 0; k.peel = 0; k.dropped = false; k.knock = 0; k.cracks = 0;
    k.Tin = 0; k.outT = 0; k.wait = 0; k.boilAll = 0; k.icedAt = 0; },
  acts(k) {
    if (!k.inPot) return [k.water < 1300 && 'fill', k.water >= 150 && 'lower'].filter(Boolean);
    if (!k.out) return ['ice', 'lift'];
    return [k.peel < 4 && 'peel', 'salt', 'drizzle', k.peel >= 4 && 'plate'].filter(Boolean);
  },
  on: {
    fill: { at: () => P.jug, tool: 'jug', to: () => P_POT, hold(k, dt) { k.water = Math.min(1700, k.water + 260 * dt); }, meter: k => ({ v: k.water, max: 1600, band: [800, 1300], txt: `${Math.round(k.water)} ml` }) },
    lower: { at: () => P.carton, tool: 'spoon', to: () => P_POT, hold(k, dt) { k.lowerP += dt * 0.85; }, meter: k => ({ v: k.lowerP, max: 1.2, band: [1, 1.2], txt: k.lowerP >= 1 ? L(T('放開', 'let go')) : '…' }),
      up(k) { if (k.lowerP <= 0) return; k.inPot = true; k.Tin = k.T; k.timer = k.t; k.T -= 6; if (k.lowerP < 1) { k.dropped = true; k.cracks++; toast(T('咚！蛋殼撞裂了', 'Clunk! A shell cracked'), 'bad'); } sfx.plop(); k.lowerP = 0; } },
    ice: { at: () => P_POT, go(k) { k.out = true; k.timerStop = k.t; k.iced = 0.01; k.outT = k.t; k.icedAt = k.t; sfx.plop(); sfx.clink(); } },
    lift: { at: () => P_POT, go(k) { k.out = true; k.timerStop = k.t; k.outT = k.t; sfx.clink(); } },
    peel: { at: k => (k.iced ? P.ice : P.board), go(k) { k.peel++; sfx.peel(); } },
    salt: { at: () => P.salt, tool: 'salt', to: () => P.board, go(k) { k.salt += 0.4; } },
    drizzle: { l: T('醬油', 'Soy'), at: () => P.soy, tool: 'soy', to: () => P.board, go(k) { k.soy += 3; } },
    plate: { at: () => P.board, go: serve },
  },
  sim(k, dt) {
    potStep(k, dt, k.water);
    if (k.inPot && !k.out) { eggHeat(k.e, k.T, dt); if (k.boil > 0.65) { k.knock += dt * (k.boil - 0.65); if (k.knock > 8) { k.knock = 0; k.cracks++; } } if (k.T > 99) k.boilAll += dt; }
    else if (k.out) { if (k.iced) { k.iced += dt; eggHeat(k.e, 3, dt); } else eggHeat(k.e, 25, dt, 0.15); }
  },
  smoke: () => 0,
  sound: k => ({ boil: k.boil * 0.5 + (k.T > 85 && !k.boil ? 0.06 : 0) }),
  gauges: k => [
    { l: tr('wT'), v: k.T / 100, txt: `${Math.round(k.T)}°C`, band: k.inPot ? null : [0.99, 1], c: '#63c7e8' },
    k.inPot && { l: tr('core'), v: (k.e.Ty - 5) / 85, txt: `${Math.round(k.e.Ty)}°C · ${yolkWord(yolkOf(k.e))}`, band: [(64.8 - 5) / 85, (72 - 5) / 85], c: '#ffb938' },
  ],
  nose: k => k.boil > 0.65 ? tr('noseBoil') : k.boil > 0 ? tr('noseSimmer') : k.water > 150 ? tr('noseWarmW') : '',
  timerGoal: () => 390,
  cam: k => k.out ? (k.iced && k.peel < 4 ? 'ice' : 'prep') : 'stove',
  grade(k) {
    const y = yolkOf(k.e), ws = clamp((k.e.Twmax - 60) / 20, 0, 1);
    const ruined = !k.inPot || ws < 0.6 ? 'raw' : null;
    const done = note(ws < 0.9 ? ws * 70 : y < 0.08 ? 55 : y < 0.22 ? 82 : y <= 0.55 ? 100 : y <= 0.8 ? 72 : 48,
      ws < 0.9 ? T('蛋白還沒凝固：水要先滾，時間要夠。', 'The white hasn’t set: water at a boil first, and give it the full time.')
        : y < 0.08 ? T('蛋黃還是生的冷冷的。', 'The yolk is still raw and cool.') : y < 0.22 ? T('流心蛋！很好吃，但溏心要再多 30 秒。', 'Runny! Lovely, but jammy needs another 30 seconds.')
          : y <= 0.55 ? T('完美的溏心，像果醬一樣！', 'Perfectly jammy, just like thick jam!') : y <= 0.8 ? T('偏熟了，蛋黃已經凝固：早一點撈起、馬上冰鎮。', 'On the firm side: lift them out sooner and ice them straight away.')
            : T('變成全熟蛋了：6 分半就要撈起。', 'That’s hard-boiled: they come out at 6½ minutes.'));
    const colour = note(100 - (y > 0.98 ? 40 : 0) - k.cracks * 15, y > 0.98 ? T('蛋黃外圈發綠：煮太久了。', 'A green ring round the yolk: cooked too long.') : k.cracks ? T('蛋殼裂了，蛋白跑出來一點。', 'A shell cracked and a little white leaked out.') : T('蛋白光滑漂亮。', 'Smooth, glossy whites.'));
    const texture = note((ws < 0.95 ? 60 : k.boilAll > 720 ? 65 : 100) - k.cracks * 12, ws < 0.95 ? T('蛋白還軟軟像果凍。', 'The white is still jelly-soft.') : k.boilAll > 720 ? T('滾太久，蛋白變得有點韌。', 'Boiled too long: the white turned a bit rubbery.')
      : k.cracks ? T('大滾讓蛋互相碰撞，殼裂了、蛋白流出來變老：下蛋後轉中火。', 'A rolling boil knocked the eggs about; the shells cracked and the leaked white toughened: turn it down once they are in.') : T('蛋白嫩、蛋黃綿密。', 'Tender white, creamy yolk.'));
    const season = note(k.salt + k.soy > 0 ? (k.salt > 1.6 ? 60 : 100) : 80, k.salt + k.soy > 0 ? (k.salt > 1.6 ? T('鹽撒太多了。', 'That’s a lot of salt.') : T('一點鹽讓蛋黃更香。', 'A touch of salt makes the yolk sing.')) : T('沒調味也可以，加一小撮鹽更好吃。', 'Fine plain, but a pinch of salt makes it shine.'));
    const iceT = k.iced;
    const clean = note(iceT >= 120 ? 100 : iceT >= 30 ? 75 : 45, iceT >= 120 ? T('冰鎮過，殼一剝就掉。', 'Iced, so the shell slipped right off.') : iceT >= 30 ? T('冰得不夠久，剝殼時帶走一些蛋白。', 'Not iced for long enough: the shell took some white with it.') : T('沒冰鎮，剝得坑坑洞洞：冰水讓殼好剝。', 'No ice bath, so the peel left craters: ice makes eggs easy to peel.'));
    let me = 100; const mn = [];
    if (k.Tin < 97) { me -= 40; mn.push(T('水還沒滾就下蛋：計時就不準了。', 'The eggs went in before the water boiled, so the timer means little.')); }
    if (k.dropped) { me -= 25; mn.push(T('蛋是丟下去的：用湯匙慢慢放。', 'The eggs were dropped in: lower them on a spoon.')); }
    if (!k.iced) { me -= 25; mn.push(T('沒泡冰水，餘溫繼續把蛋黃煮熟了。', 'No ice bath, so the leftover heat kept cooking the yolk.')); }
    const method = note(me, mn[0] || T('滾水下蛋、準時、冰鎮：教科書等級。', 'Boiling start, on time, iced: textbook.'));
    return { ruined, crit: { done, colour, texture, season, clean, method }, w: { done: 0.4, colour: 0.1, texture: 0.1, season: 0.08, clean: 0.17, method: 0.15 } };
  },
});

/* ===== 3. tomato and egg stir-fry ===== */
RECIPES.push({
  id: 'tomato', speed: 3, ff: 3, diff: 2, eggs: 3, mins: T('8 分鐘', '8 min'), vessel: 'wok',
  key: T('蛋七分熟先盛起，最後再回鍋合體', 'Eggs out at 70 %, back in at the very end'),
  nums: [['flame', T('9 → 7', '9 → 7')], ['thermo', T('180°C', '180 °C')], ['salt', T('鹽 2 · 糖 1', 'salt ×2 · sugar ×1')]],
  ing: T('蛋 3 · 番茄 2 · 油 30 ml · 鹽 · 糖 · 蔥', '3 eggs · 2 tomatoes · 30 ml oil · salt · sugar · scallion'),
  name: T('番茄炒蛋', 'Tomato & egg stir-fry'),
  intro: T('家常第一名。蛋先炒到七分熟盛起，番茄炒出汁、加糖加鹽，蛋再回鍋。', 'The home-cooking classic. Scramble the eggs only 70% and set them aside, cook the tomatoes into a sauce with a little sugar and salt, then bring them back together.'),
  ingr: [[T('雞蛋', 'Eggs'), T('3 顆', '3')], [T('番茄', 'Tomatoes'), T('2 顆（約 300 g）', '2 (about 300 g)')], [T('油', 'Oil'), T('2 大匙（分兩次）', '2 tbsp, in two goes')],
    [T('鹽', 'Salt'), T('½ 小匙（分兩次）', '½ tsp, in two goes')], [T('糖', 'Sugar'), T('1–2 小匙', '1–2 tsp')], [T('蔥', 'Scallion'), T('1 根', '1')]],
  steps: [
    { s: T('番茄切 6 刀', 'Tomatoes: 6 cuts'), ic: 'knife', t: T('番茄切成小塊（一顆切 6–8 刀）。', 'Cut the tomatoes into wedges (6–8 cuts).'), why: T('一口大小的塊容易出汁，又留得住一點口感。', 'Bite-sized wedges give up their juice but keep some shape.'), done: k => k.cuts >= 6, past: k => k.tomIn || k.back, acts: () => ['cut'] },
    { s: T('敲 3 顆蛋', 'Crack 3 eggs'), ic: 'egg', t: T('打 3 顆蛋到碗裡。', 'Crack 3 eggs into the bowl.'), why: T('在平的檯面上敲，殼渣比較少。', 'Tap them on the flat counter for fewer shell shards.'), done: k => k.cracked >= 3 && !k.shells, past: k => k.eggsIn, acts: k => k.shells ? ['fish'] : ['crack'] },
    { s: T('鹽 1 次 · 打勻', '1 salt · beat smooth'), ic: 'whisk', t: T('加 ¼ 小匙鹽，把蛋打勻，看不到一條條的蛋白。', 'Add ¼ tsp salt and beat until smooth, with no streaks of white.'), why: T('先加鹽打勻，蛋炒起來比較嫩、不容易出水。', 'Salting the eggs before cooking keeps them tender and moist.'),
      done: k => k.saltE > 0 && k.beat >= 0.8, past: k => k.eggsIn, acts: k => k.saltE > 0 ? ['beat'] : ['salt'] },
    { s: T('大火 · 油 20 ml · 180°C 倒蛋', 'High · 20 ml oil · pour at 180 °C'), ic: 'pan', t: T('大火熱鍋，倒 1½ 大匙油；油熱了（約 180°C）再倒蛋液。', 'Heat the wok on high with 1½ tbsp oil; when it’s hot (about 180 °C), pour in the eggs.'), why: T('油要夠熱，蛋一下鍋就會膨起來，才會蓬鬆。', 'Hot oil puffs the eggs up the moment they hit the pan, which makes them fluffy.'),
      done: k => k.eggsIn, acts: k => k.oil1 < 15 ? ['oil'] : k.T < 170 ? [] : ['pour'], heat: [8, 10] },
    { s: T('推成大塊 · 七分熟盛起', 'Big curds · out at 70 %'), ic: 'out', t: T('等幾秒讓蛋膨起，再大塊推動；七分熟、還亮亮的就盛起。', 'Let them puff for a few seconds, then push them into big soft curds. Take them out while still glossy, about 70% set.'),
      why: T('蛋起鍋後還會繼續熟，等一下還要回鍋；現在炒到全熟，最後會又乾又老。', 'They keep cooking off the heat and go back in later; fully cook them now and they end up dry.'),
      done: k => k.eggsOut, acts: k => k.D >= 0.55 ? ['out'] : k.t - k.inT > 4 ? ['stir'] : [], heat: [8, 10] },
    { s: T('補油 · 下番茄 · 炒出汁', 'Oil · tomatoes · stir till juicy'), ic: 'tomato', t: T('補 ½ 大匙油，下番茄，中大火炒到軟、出汁（約 2 分鐘）。', 'Add ½ tbsp oil and the tomatoes; stir-fry on medium-high until soft and juicy (about 2 minutes).'), why: T('要一直翻炒，不然番茄會黏鍋燒焦。', 'Keep stirring or the tomato catches and scorches.'),
      done: k => k.tomIn && k.S >= 0.6, past: k => k.back && !k.tomIn, acts: k => !k.tomIn ? (k.oil2 < 5 ? ['oil'] : ['tomato']) : ['stir'], heat: [6, 9] },
    { s: T('鹽 1 次 · 糖 1 次', '1 salt · 1 sugar'), ic: 'sugar', t: T('加 ¼ 小匙鹽、1 小匙糖調味。', 'Season with ¼ tsp salt and 1 tsp sugar.'), why: T('鹽把番茄的汁逼出來變成醬汁；糖平衡酸味，是這道菜的招牌味道。', 'Salt draws the juice out into a sauce; sugar balances the sourness and is the dish’s signature taste.'),
      done: k => k.saltT > 0 && k.sugar > 0, acts: k => k.saltT > 0 ? ['sugar'] : ['salt'] },
    { s: T('蛋回鍋 · 炒 20 秒', 'Eggs back · toss 20 s'), ic: 'back', t: T('蛋回鍋，翻炒 20–30 秒，讓蛋裹上醬汁。', 'Put the eggs back and toss for 20–30 s to coat them in the sauce.'), why: T('只是讓蛋吸飽醬汁，炒太久蛋會變老。', 'Just long enough to soak up the sauce; any longer and the eggs toughen.'),
      done: k => k.back && k.tossT >= 15, acts: k => k.back ? ['stir'] : k.J < 0.3 ? ['stir'] : ['back'], heat: [6, 9] },
    { s: T('蔥花 · 上菜', 'Scallion · serve'), ic: 'scallion', t: T('撒蔥花，盛盤！', 'Scatter the scallion and plate up!'), done: k => k.plated, acts: k => k.scallion ? ['plate'] : ['scallion'] },
  ],
  init(k) { k.cuts = 0; k.saltE = 0; k.saltT = 0; k.oil1 = 0; k.oil2 = 0; k.eggsIn = false; k.eggsOut = false; k.D = 0; k.Db = 0; k.bE = 0; k.stirT = 0; k.inT = 0; k.Tpour = 0; k.Dout = 0;
    k.tomIn = false; k.S = 0; k.J = 0; k.scorch = 0; k.back = false; k.tossT = 0; k.scallion = false; k.outT = 0; k.stirring = false; k.eggT = 0; k.saltLate = false; k.burnt = false; k.inDish = 0; },
  acts(k) {
    const a = [];
    if (!k.eggsIn) {
      if (k.cuts < 14) a.push('cut');
      if (k.cracked < 3) a.push('crack'); if (k.shells) a.push('fish');
      if (k.cracked) a.push('salt', 'beat');
      a.push('oil'); if (k.cracked) a.push('pour');
    } else if (!k.eggsOut) a.push('stir', 'out');
    else if (!k.back) { if (!k.tomIn) { if (k.cuts < 6) a.push('cut'); a.push('oil', 'tomato'); } else a.push('stir', 'salt', 'sugar'); a.push('back'); }
    else a.push('stir', 'salt', 'sugar', 'scallion', 'plate');
    return a;
  },
  on: {
    cut: { at: () => P.board, go(k) { k.cuts++; k.chopT = fx.now(); sfx.chop(); } },
    crack: { at: () => P.carton, into: () => P_BOWL, crack(k, bits) { k.cracked++; k.shells += bits; if (k.beat > 0.3) k.beat *= 0.7; } },
    fish: { at: () => P_BOWL, go(k) { k.shells--; } },
    salt: { at: () => P.salt, tool: 'salt', to: k => k.eggsIn ? P_PAN : P_BOWL, go(k) { if (!k.eggsIn) { k.saltE += 1.5; if (k.beat > 0.8) k.saltLate = true; } else k.saltT += 1.5; } },
    beat: { at: () => P_BOWL, tool: 'whisk', to: () => P_BOWL, hold(k, dt) { if (k.cracked) k.beat = Math.min(1.5, k.beat + dt * 0.32 / Math.max(1, k.cracked / 2)); },
      meter: k => ({ v: k.beat, max: 1.5, band: [0.8, 1.5], txt: `${Math.round(Math.min(1, k.beat) * 100)}%`, lbl: tr('beaten') }) },
    oil: { at: () => P.oil, tool: 'oil', to: () => P_PAN, hold(k, dt) { if (!k.eggsIn) k.oil1 += 12 * dt; else k.oil2 += 12 * dt; k.oil = k.oil1 + k.oil2; },
      meter: k => k.eggsIn ? { v: k.oil2, max: 20, band: [5, 10], txt: `${Math.round(k.oil2)} ml` } : { v: k.oil1, max: 40, band: [15, 25], txt: `${Math.round(k.oil1)} ml` } },
    pour: { at: () => P_BOWL, go(k) { k.eggsIn = true; k.inT = k.t; k.Tpour = k.T; k.T -= 45; k.inDish += k.shells; k.shells = 0; k.timer = k.t; sfx.spit(); sfx.plop(); bumpObj('pan'); } },
    stir: { at: () => P_PAN, tool: 'spatulaS', to: () => P_PAN, hold(k) { k.stirring = true; }, up(k) { k.stirring = false; } },
    out: { at: () => P_PAN, go(k) { k.eggsOut = true; k.Dout = k.D; k.outT = k.t; sfx.clink(); } },
    tomato: { at: () => P.board, go(k) { k.tomIn = true; k.T -= 35; k.tomT = k.t; sfx.spit(); sfx.plop(); bumpObj('pan'); } },
    sugar: { at: () => P.sugar, tool: 'sugar', to: () => P_PAN, go(k) { k.sugar += 4; } },
    back: { at: () => P.plate, go(k) { k.back = true; k.backT = k.t; sfx.plop(); bumpObj('pan'); } },
    scallion: { at: () => P.board, go(k) { k.scallion = true; sfx.shake(); } },
    plate: { at: () => P_PAN, go: serve },
  },
  sim(k, dt) {
    const eggLoad = k.eggsIn && !k.eggsOut ? 25 * (1 - sat(k.D)) : 0, tomLoad = k.tomIn ? 28 : 0;
    panStep(k, dt, eggLoad + tomLoad);
    if (k.tomIn) k.T = Math.min(k.T, 112 + 80 * (1 - sat(0.3 + k.J)));   // wet tomatoes and their juice keep the wok near boiling
    const T = k.T, rate = clamp((T - 70) / 100, 0, 1.6) * 0.03, br = Math.pow(Math.max(0, T - 130), 1.5) * 1.6e-5;
    const cooking = (k.eggsIn && !k.eggsOut) || k.back;
    if (cooking) {
      const r = k.back ? rate * 0.5 : rate;
      if (k.stirring) { k.D += r * dt; k.Db = Math.max(k.Db, k.D); k.bE += br * 0.3 * dt; if (!k.back) k.stirT += dt; }
      else { k.Db += r * 2.0 * dt; k.D += r * 0.65 * dt; k.bE += br * (k.back ? 0.4 : 1) * dt; }
      if (!k.back) k.eggT += dt;
      if (k.back && k.stirring) k.tossT += dt;
    } else if (k.eggsOut && !k.back && k.t - k.outT < 40) k.D += 0.0015 * dt;
    if (k.tomIn) {
      k.S += clamp((T - 70) / 90, 0, 1.5) * 0.012 * dt * (k.stirring ? 1.1 : 1);
      k.J = Math.min(1.2, k.J + (k.S * 0.01 + (k.saltT > 0 ? 0.008 : 0)) * sat(T / 100) * dt);
      k.J = Math.max(0, k.J - Math.max(0, T - 112) * 0.00008 * dt);
      if (!k.stirring) k.scorch += Math.pow(Math.max(0, T - 150), 1.2) * 0.00025 * dt * (1 - sat(k.J) * 0.7);
    }
    if (k.bE > 1.9 || k.scorch > 1.6) k.burnt = true;
  },
  smoke: k => sat((k.bE - 0.9) * 1.5) + sat((k.scorch - 0.6) * 1.5) + (k.oil > 3 && !k.eggsIn ? sat((k.T - 225) / 40) : 0),
  sound: k => ({ sizzle: (k.eggsIn && !k.eggsOut) || k.tomIn ? sat((k.T - 95) / 90) * 0.55 : k.oil > 3 ? sat((k.T - 140) / 80) * 0.25 : 0 }),
  gauges: k => [
    { l: tr('pT'), v: k.T / 260, txt: `${Math.round(k.T)}°C`, band: !k.eggsIn ? [175 / 260, 215 / 260] : null, c: '#ff7a59' },
    !k.eggsIn && k.cracked > 0 && { l: tr('beaten'), v: Math.min(1, k.beat), txt: `${Math.round(Math.min(1, k.beat) * 100)}%`, band: [0.8, 1], c: '#ffd25a' },
    k.eggsIn && { l: tr('egg'), v: k.D / 1.3, txt: `${Math.round(k.D * 100)}%`, band: k.eggsOut ? [0.8 / 1.3, 1.05 / 1.3] : [0.55 / 1.3, 0.85 / 1.3], c: '#ffd25a' },
    k.eggsIn && { l: tr('under'), v: k.bE / 1.4, txt: browningWord(k.bE), c: browningCss(k.bE) },
    k.tomIn && { l: tr('tomato'), v: k.S / 1.8, txt: `${Math.round(k.S * 100)}%`, band: [0.6 / 1.8, 1.4 / 1.8], c: '#f2554a' },
    k.tomIn && { l: tr('sauce'), v: k.J / 1.2, txt: `${Math.round(k.J * 100)}%`, band: [0.3 / 1.2, 1], c: '#ff9a6b' },
  ],
  nose(k) {
    if (this.smoke(k) > 0.4) return tr('noseBurnt');
    if (k.tomIn) return k.sugar ? tr('noseSweet') : tr('noseSizzle');
    if (k.eggsIn && !k.eggsOut) return tr('noseSizzle');
    return k.T < 60 ? tr('noseCold') : k.oil > 3 && k.T >= 170 ? tr('noseShimmer') : tr('noseWarm');
  },
  timerGoal: () => null,
  cam: k => !k.eggsIn && (k.cuts < 6 || k.cracked < 3 || k.beat < 0.8 || k.shells) ? 'prep' : 'stove',
  grade(k) {
    const D = k.D;
    const ruined = k.burnt ? 'burnt' : !k.eggsIn || D < 0.45 ? 'raw' : null;
    const done = note(D < 0.8 ? 100 - (0.8 - D) * 200 : D > 1.08 ? 100 - (D - 1.08) * 220 : 100,
      D < 0.8 ? T('蛋還有點生、水水的：回鍋後多炒幾秒。', 'The eggs are still a little runny: a few more seconds after they go back in.') : D > 1.2 ? T('蛋炒太老，又乾又硬：第一次要七分熟就盛起。', 'Overcooked, dry eggs: take them out at 70% the first time.') : D > 1.08 ? T('蛋嫩，只是稍微熟過頭一點點。', 'Soft eggs, just a touch past silky.') : T('蛋又嫩又滑！', 'Soft, silky eggs!'));
    const colour = note(band(k.bE, 0, 0.4, 0, 90) - k.scorch * 55, k.scorch > 0.5 ? T('番茄黏鍋燒焦了：要一直翻炒。', 'The tomato caught and scorched: keep it moving.') : k.scorch > 0.15 ? T('番茄有一點點黏鍋：記得一直翻炒。', 'The tomato caught a little: keep it moving.') : k.bE > 0.4 ? T('蛋炒得太焦黃：蛋下鍋後要推動，火別太久。', 'The eggs browned too much: push them around once they set.') : T('金黃的蛋配紅通通的番茄，好看！', 'Golden egg and glossy red tomato. Pretty!'));
    const eggShare = k.eggT ? k.stirT / k.eggT : 0;
    let tx = band(k.S, 0.6, 1.4, 90, 70); let tn = !k.tomIn ? T('番茄呢？這盤只有蛋。', 'Where are the tomatoes? This is just eggs.') : k.S < 0.6 ? T('番茄還硬硬的、沒出汁：多炒一下。', 'The tomatoes are still firm and dry: cook them longer.') : k.S > 1.4 ? T('番茄炒到太爛了。', 'The tomatoes have collapsed into mush.') : null;
    if (!k.tomIn) tx = 30;
    else if (k.cuts < 6) { tx -= 20; tn = tn || T('番茄沒切小，太大塊：一顆切 6–8 刀。', 'The tomatoes went in barely cut: 6–8 cuts each.'); }
    else if (k.J < 0.3) { tx -= 15; tn = tn || T('醬汁太少：加鹽讓番茄出汁。', 'Not much sauce: salt pulls the juice out of the tomatoes.'); }
    if (eggShare > 0.85) { tx -= 15; tn = tn || T('蛋一直炒，變成碎碎的：先讓蛋膨起再大塊推。', 'Stirred nonstop, so the eggs crumbled: let them puff, then push in big curds.'); }
    const texture = note(tx, tn || T('大塊滑蛋、番茄軟嫩多汁。', 'Big soft curds and juicy tomatoes.'));
    const salt = k.saltE + k.saltT;
    let se = band(salt, 2.5, 4.5, 30, 35) * 0.6 + (k.sugar === 0 ? 40 : band(k.sugar, 3, 9, 10, 12)) * 0.4;
    const season = note(se, salt < 2.5 ? T('有點淡：鹽分兩次加，蛋裡一次、番茄一次。', 'A bit bland: salt goes in twice, once in the eggs, once in the tomatoes.') : salt > 4.5 ? T('太鹹了！', 'Too salty!')
      : k.sugar === 0 ? T('有點酸：一小匙糖能平衡番茄的酸。', 'A bit sour: a teaspoon of sugar balances the tomato’s acidity.') : k.sugar > 9 ? T('太甜了，像在吃甜點。', 'So sweet it’s nearly dessert.') : T('酸酸甜甜鹹鹹，剛剛好。', 'Sweet, sour and salty in balance.'));
    const clean = note(100 - k.inDish * 30, k.inDish ? T(`吃到 ${k.inDish} 片蛋殼！`, `${k.inDish} bit${k.inDish > 1 ? 's' : ''} of shell! Crunch.`) : T('乾乾淨淨。', 'Clean as a whistle.'));
    let me = 100; const mn = [];
    if (k.Tpour < 165) { me -= 30; mn.push(T(`倒蛋時鍋子只有 ${Math.round(k.Tpour)}°C：油要熱，蛋才會膨。`, `The wok was only ${Math.round(k.Tpour)} °C when the eggs went in: hot oil is what makes them puff.`)); }
    if (k.eggsOut && (k.Dout > 0.9 || k.Dout < 0.45)) { me -= 25; mn.push(k.Dout > 0.9 ? T('第一次盛起時蛋已經全熟了。', 'The eggs were fully cooked before they came out the first time.') : T('蛋太生就盛起，等一下會出水。', 'The eggs came out too raw and turned watery later.')); }
    if (!k.eggsOut) { me -= 30; mn.push(T('蛋沒有先盛起：蛋跟番茄一起炒太久會變老。', 'The eggs never came out: cooked all the way with the tomatoes, they toughen.')); }
    if (k.saltE === 0) { me -= 15; mn.push(T('蛋液裡沒加鹽。', 'No salt in the eggs.')); } else if (k.saltLate) { me -= 5; }
    if (k.oil1 < 10) { me -= 15; mn.push(T('炒蛋的油太少，蛋會黏。', 'Too little oil for the eggs: they stick.')); }
    const method = note(me, mn[0] || T('先炒蛋、再炒番茄、最後合體，順序完美。', 'Eggs first, then tomatoes, then together: perfect order.'));
    return { ruined, crit: { done, colour, texture, season, clean, method }, w: { done: 0.25, colour: 0.15, texture: 0.2, season: 0.15, clean: 0.1, method: 0.15 } };
  },
});

/* ===== 4. silky steamed egg ===== */
RECIPES.push({
  id: 'steam', speed: 12, ff: 4, diff: 2, eggs: 2, mins: T('15 分鐘', '15 min'), vessel: 'pot',
  key: T('蛋：水 = 1：1.5，過篩、加蓋、小滾慢蒸', 'Egg : water 1 : 1.5, strained, covered, gentle steam'),
  nums: [['jug', T('150–200 ml', '150–200 ml')], ['flame', T('4–5', '4–5')], ['clock', T('11 分鐘', '11 min')]],
  ing: T('蛋 2 · 溫水 150–200 ml · 鹽 · 醬油香油', '2 eggs · 150–200 ml warm water · salt · soy & sesame'),
  name: T('蒸蛋', 'Silky steamed egg'),
  intro: T('蛋液加溫水、過篩、蓋上盤子，用中小火慢慢蒸，表面才會像鏡子一樣光滑。', 'Egg plus warm water, strained, covered, steamed low and slow, for a surface as smooth as a mirror.'),
  ingr: [[T('雞蛋', 'Eggs'), T('2 顆（約 100 ml）', '2 (about 100 ml)')], [T('溫水', 'Warm water'), T('150–200 ml', '150–200 ml')], [T('鹽', 'Salt'), T('¼ 小匙', '¼ tsp')],
    [T('醬油、香油', 'Soy sauce, sesame oil'), T('各少許', 'a little each')], [T('蔥花', 'Scallion'), T('少許', 'a little')]],
  steps: [
    { s: T('先開大火燒水', 'Water on high first'), ic: 'pot', t: T('先開火，大火把蒸鍋的水煮滾。', 'Start the steamer first: water in the pot on high heat.'), why: T('水要滾了才能放蛋進去；先開火，備料的時間剛好等水滾。', 'The custard goes in once the water boils; start it now and it boils while you prep.'),
      done: k => k.heat >= 7 || k.T >= 90, acts: () => [], heat: [8, 10] },
    { s: T('敲 2 顆蛋', 'Crack 2 eggs'), ic: 'egg', t: T('打 2 顆蛋到碗裡。', 'Crack 2 eggs into the bowl.'), why: T('在平的檯面上敲，殼渣比較少。', 'Tap them on the flat counter for fewer shell shards.'), done: k => k.cracked >= 2 && !k.shells, past: k => k.inS, acts: k => k.shells ? ['fish'] : ['crack'] },
    { s: T('鹽 1 次 · 輕輕打散', '1 salt · beat gently'), ic: 'whisk', t: T('加 ¼ 小匙鹽，輕輕打散就好，不要打出泡泡。', 'Add ¼ tsp salt and beat gently, just until mixed; don’t whip in air.'), why: T('打太用力會打進空氣，蒸好表面就坑坑洞洞。鹽也幫蛋凝固得更細緻。', 'Whipping traps air, and air becomes pits on the surface. Salt also helps it set more finely.'),
      done: k => k.saltE > 0 && k.beat >= 0.5, past: k => k.inS, acts: k => k.saltE > 0 ? ['beat'] : ['salt'] },
    { s: T('溫水 150–200 ml', 'Warm water 150–200 ml'), ic: 'jug', t: T('倒入溫水，約蛋液的 1.5–2 倍（150–200 ml），攪勻。', 'Pour in warm water, 1.5–2× the egg (150–200 ml), and stir.'), why: T('用溫水（約 40°C），太燙會把蛋燙熟。水越多越嫩，太多就蒸不凝固。', 'Warm (about 40 °C), not hot: hot water starts cooking the egg. More water is silkier; too much and it won’t set.'),
      done: k => k.water >= 140, past: k => k.inS, acts: () => ['water'] },
    { s: T('過篩', 'Strain'), ic: 'sieve', t: T('用濾網過篩，濾掉泡泡和繫帶。', 'Strain it through a sieve to remove bubbles and stringy bits.'), why: T('過篩後的蛋液最滑順，表面才會光滑。', 'Straining is the secret to a silky, smooth top.'), done: k => k.strained, past: k => k.inS, acts: () => ['strain'] },
    { s: T('蓋盤子', 'Cover with a plate'), ic: 'plateSm', t: T('碗上蓋一個盤子。', 'Cover the bowl with a plate.'), why: T('擋住鍋蓋滴下來的水珠，不然表面會被打出小坑。', 'It stops drips from the lid pitting the surface.'), done: k => k.covered, past: k => k.inS, acts: () => ['cover'] },
    { s: T('水滾進鍋 · 火力 4–5 · 蒸 11 分', 'In at the boil · heat 4–5 · 11 min'), ic: 'pot', t: T('水滾後放進蒸鍋，轉中小火（4–5，水保持小滾）蒸 10–12 分鐘，晃一晃中間微微顫動就好。', 'Once the water boils, put it in and steam on medium-low (4–5, the water just bubbling) for 10–12 minutes, until the middle just wobbles.'),
      why: T('火太大，蛋液裡面會沸騰，變成一個個蜂窩洞；火太小水不滾，沒有蒸氣就蒸不熟。', 'Too much heat boils the custard from the inside and riddles it with honeycomb holes; too little and the water stops bubbling, so there is no steam to cook it.'),
      done: k => k.out, acts: k => !k.inS ? (k.T >= 99 ? ['steam'] : []) : k.S >= 0.95 ? ['out'] : k.t - (k.jigT ?? -999) > 150 ? ['jiggle'] : [], heat: k => k.inS ? [4, 5] : [8, 10] },
    { s: T('醬油香油 · 上菜', 'Soy & sesame · serve'), ic: 'soy', t: T('淋一點醬油和香油，撒蔥花，上菜。', 'Drizzle with soy and sesame oil, scatter scallion and serve.'), done: k => k.plated, acts: k => k.drizzle ? ['plate'] : ['drizzle'] },
  ],
  init(k) { k.saltE = 0; k.bub = 0; k.strained = false; k.covered = false; k.inS = false; k.out = false; k.S = 0; k.H = 0; k.Tc = 30; k.pits = 0; k.drizzle = false; k.Tput = 0; k.inDish = 0; k.scallion = false; k.lid = true; k.jig = 0; },
  acts(k) {
    if (!k.inS) {
      const a = [];
      if (k.cracked < 2) a.push('crack'); if (k.shells) a.push('fish');
      if (k.cracked) a.push('salt', 'beat', 'water', 'strain', 'cover', 'steam');
      return a;
    }
    if (!k.out) return ['jiggle', 'out'];
    return ['drizzle', 'scallion', 'plate'];
  },
  on: {
    crack: { at: () => P.carton, into: () => P_BOWL, crack(k, bits) { k.cracked++; k.shells += bits; } },
    fish: { at: () => P_BOWL, go(k) { k.shells--; } },
    salt: { at: () => P.salt, tool: 'salt', to: () => P_BOWL, go(k) { k.saltE += 1.5; } },
    beat: { at: () => P_BOWL, tool: 'whisk', to: () => P_BOWL, hold(k, dt) { if (!k.cracked) return; k.beat = Math.min(1.5, k.beat + dt * 0.4); k.bub += dt * (k.beat > 0.75 ? 0.5 : 0.06); },
      meter: k => ({ v: k.beat, max: 1.5, band: [0.5, 0.75], txt: k.beat > 0.75 ? L(T('起泡了！', 'frothy!')) : `${Math.round(Math.min(1, k.beat) * 100)}%`, lbl: tr('beaten') }) },
    water: { at: () => P.jug, tool: 'jug', to: () => P_BOWL, hold(k, dt) { if (k.water < 400) { k.water += 45 * dt; k.bub += 0.0015 * 45 * dt; } }, meter: k => ({ v: k.water, max: 320, band: [150, 200], txt: `${Math.round(k.water)} ml` }) },
    strain: { at: () => P_BOWL, go(k) { k.strained = true; k.bub *= 0.12; k.inDish = 0; k.shellsStrained = k.shells; k.shells = 0; k.strainT = fx.now(); sfx.pour?.(); sfx.clink(); } },
    cover: { at: () => P_BOWL, go(k) { k.covered = !k.covered; sfx.clink(); } },
    steam: { at: () => P_BOWL, go(k) { k.inS = true; k.Tput = k.T; k.timer = k.t; k.inDish += k.shells; k.shells = 0; sfx.clink(); bumpObj('pot'); } },
    jiggle: { at: () => P_POT, go(k) { k.jig = fx.now(); k.jigT = k.t; sfx.clink(); toast(k.S < 0.5 ? T('還是液體，晃得像水', 'Still liquid: it sloshes like water') : k.S < 0.95 ? T('邊邊凝固了，中間還會流動', 'Set at the edges, the middle still flows') : T('整個微微顫動：好了！', 'It wobbles as one: done!'), k.S >= 0.95 ? 'good' : ''); } },
    out: { at: () => P_POT, go(k) { k.out = true; k.timerStop = k.t; sfx.clink(); } },
    drizzle: { at: () => P.soy, tool: 'soy', to: () => P.board, go(k) { k.drizzle = true; } },
    scallion: { at: () => P.board, go(k) { k.scallion = true; sfx.shake(); } },
    plate: { at: () => P.board, go: serve },
  },
  sim(k, dt) {
    potStep(k, dt, 900);
    if (k.inS && !k.out) {
      const s = k.boil, boiling = k.T >= 99.5;
      const kk = boiling ? 0.003 + 0.006 * s : 0.0012;
      // gentle steam (water just bubbling) holds the custard near 85 °C; a hard boil drives it to 100 °C and it puffs into honeycomb.
      // Below the boil there is no steam to speak of: the custard only drifts toward lukewarm and never sets.
      k.Tc += ((boiling ? 82 + 18 * s : Math.min(k.Tc, 60 + 0.1 * k.T)) - k.Tc) * kk * dt;
      const r = Math.max(0.3, k.water / 100), f = 1.6 / (0.6 + r);
      k.S += clamp((k.Tc - 72) / 8, 0, 1.5) * 0.005 * f * dt;
      k.H += Math.max(0, k.Tc - 88) / 12 * (0.3 + s) * 0.012 * dt;
      if (!k.covered && boiling) k.pits += s * 0.0025 * dt;
    } else if (k.out) k.Tc += (40 - k.Tc) * 0.002 * dt;
  },
  smoke: () => 0,
  sound: k => ({ boil: k.boil * 0.35 + (k.T > 85 && !k.boil ? 0.05 : 0), steam: k.boil * 0.18 }),
  gauges: k => [
    { l: tr('wT'), v: k.T / 100, txt: `${Math.round(k.T)}°C`, c: '#63c7e8' },
    !k.inS && k.cracked > 0 && { l: tr('beaten'), v: Math.min(1, k.beat / 1.5), txt: `${Math.round(Math.min(1, k.beat) * 100)}%`, band: [0.5 / 1.5, 0.75 / 1.5], c: '#ffd25a' },
    k.inS && { l: tr('set'), v: k.S / 1.6, txt: `${Math.round(Math.min(1, k.S) * 100)}%`, band: [0.95 / 1.6, 1.6 / 1.6], c: '#ffd25a' },
    k.inS && { l: tr('honey'), v: sat(k.H / 0.6), txt: k.Tc > 88 ? L(T('沸騰中！', 'boiling inside!')) : `${Math.round(k.Tc)}°C`, c: k.Tc > 88 ? '#e0473a' : '#c9c1d6' },
  ],
  nose: k => k.boil > 0.65 ? tr('noseBoil') : k.boil > 0 ? tr('noseSteam') : k.inS && !k.out ? tr('noseNoSteam') : k.heat > 0 ? tr('noseWarmW') : '',
  timerGoal: () => 660,
  cam: k => k.inS && !k.out ? 'stove' : 'prep',
  grade(k) {
    const S = k.S;
    const ruined = !k.inS || S < 0.5 ? 'raw' : null;
    const done = note(S >= 0.95 ? (k.H > 0.5 ? 60 : S > 2.4 ? 82 : 100) : S >= 0.75 ? 70 : 40, S >= 0.95 ? (k.H > 0.5 ? T('大火把蛋蒸到膨起來又塌掉，又老又粗。', 'The hard boil puffed it up and it collapsed: tough and coarse.') : S > 2.4 ? T('蒸太久，有點老了。', 'Steamed a bit too long: slightly firm.') : T('剛好凝固，輕輕一碰就顫動。', 'Just set, trembling at a touch.'))
      : S >= 0.75 ? T('中間還沒凝固：再蒸 1–2 分鐘。', 'The middle hasn’t set: another minute or two.') : T('還是蛋液，要蒸更久。', 'Still liquid: it needs longer.'));
    const surf = 100 - Math.min(60, k.bub * 120) - Math.min(60, k.pits * 140) - Math.min(70, Math.max(0, k.H - 0.15) * 90);
    const colour = note(surf, k.H > 0.4 ? T('表面膨起來、坑坑洞洞：火太大了。', 'The top puffed and cratered: far too much heat.') : k.pits > 0.15 ? T('表面被水珠打出小坑：碗要蓋盤子。', 'Drips pitted the surface: cover the bowl with a plate.') : k.bub > 0.2 ? T('表面有很多小洞：輕輕打、記得過篩。', 'Lots of little holes on top: beat gently and strain it.') : T('表面像鏡子一樣光滑！', 'A surface like a mirror!'));
    const r = k.water / 100;
    let tx = 100 - Math.max(0, k.H - 0.1) * 110; let tn = k.H > 0.15 ? T('裡面有蜂窩洞：火太大了，下次用中小火。', 'Honeycomb holes inside: the heat was too high, use medium-low next time.') : null;
    if (r < 1.2) { tx -= 25; tn = tn || T('水太少，口感偏硬，像煎蛋卷。', 'Too little water: dense, more like an omelette.'); }
    if (r > 2.4) { tx -= 30; tn = tn || T('水太多，水水的不成形。', 'Too much water: soft and watery.'); }
    const texture = note(tx, tn || T('嫩得像布丁。', 'Silky as a pudding.'));
    const season = note((k.saltE === 0 ? 60 : band(k.saltE, 1, 2.5, 0, 30)) - (k.drizzle ? 0 : 15), k.saltE === 0 ? T('蛋液裡忘了加鹽。', 'No salt in the egg.') : k.saltE > 2.5 ? T('有點鹹。', 'A little salty.') : !k.drizzle ? T('淋一點醬油和香油會更香。', 'A drizzle of soy and sesame oil makes it sing.') : T('鹹香剛好。', 'Nicely seasoned.'));
    const clean = note(100 - k.inDish * 35, k.inDish ? T('碗裡有蛋殼！', 'There’s shell in it!') : T('乾乾淨淨。', 'Clean.'));
    let me = 100; const mn = [];
    if (k.Tput < 97) { me -= 25; mn.push(T('水還沒滾就放進去，蒸的時間就不準。', 'It went in before the water boiled, so the timing drifted.')); }
    if (!k.strained) { me -= 20; mn.push(T('沒有過篩。', 'It wasn’t strained.')); }
    if (!k.covered) { me -= 20; mn.push(T('碗沒蓋。', 'The bowl wasn’t covered.')); }
    const method = note(me, mn[0] || T('每個步驟都做到了。', 'Every step, done right.'));
    return { ruined, crit: { done, colour, texture, season, clean, method }, w: { done: 0.25, colour: 0.2, texture: 0.25, season: 0.1, clean: 0.08, method: 0.12 }, names: { colour: T('表面', 'Surface') } };
  },
});

/* ===== 5. tea eggs ===== */
RECIPES.push({
  id: 'tea', speed: 15, ff: 6, diff: 3, mins: T('45 分鐘＋一晚', '45 min + a night'), vessel: 'pot',
  key: T('裂紋越細、泡越久，花紋越漂亮', 'Finer cracks and a longer soak make prettier marbling'),
  nums: [['clock', T('煮 8 分', 'boil 8 min')], ['flame', T('3–4', '3–4')], ['fridge', T('滷 20 分＋泡一晚', '20 min + overnight')]],
  ing: T('蛋 6 · 紅茶 2 匙 · 醬油 60 ml · 八角肉桂 · 鹽 · 冰糖', '6 eggs · 2 tbsp tea · 60 ml soy · spices · salt · rock sugar'),
  name: T('茶葉蛋', 'Tea eggs'),
  intro: T('先把蛋煮熟、冰鎮，再把蛋殼敲出滿滿的裂紋，跟茶葉、醬油、香料一起滷。泡越久，花紋越漂亮。', 'Boil the eggs, cool them, tap the shells into a web of cracks, then simmer them with tea, soy and spices. The longer they soak, the prettier the marbling.'),
  ingr: [[T('雞蛋', 'Eggs'), T('6 顆', '6')], [T('水', 'Water'), T('蓋過蛋（約 1 公升）', 'to cover (about 1 L)')], [T('紅茶葉', 'Black tea leaves'), T('2 大匙', '2 tbsp')], [T('醬油', 'Soy sauce'), T('4 大匙（60 ml）', '4 tbsp (60 ml)')],
    [T('八角、肉桂', 'Star anise, cinnamon'), T('2 顆、1 根', '2, and 1 stick')], [T('鹽', 'Salt'), T('1 小匙', '1 tsp')], [T('冰糖', 'Rock sugar'), T('1 大匙', '1 tbsp')]],
  steps: [
    { s: T('蛋＋冷水 · 大火煮滾', 'Eggs + cold water · boil'), ic: 'pot', t: T('蛋放進鍋裡，加冷水蓋過，大火煮滾。', 'Put the eggs in the pot, cover with cold water and bring to a boil on high.'), why: T('冷水下鍋一起加熱，蛋殼比較不會因為溫差而破。', 'Heating them up with the water means the shells don’t crack from a sudden temperature jump.'),
      done: k => k.boiled > 0 || (k.eggsIn && k.water >= 700 && k.T >= 99), past: k => k.out, acts: k => !k.eggsIn ? ['eggs'] : k.water < 700 ? ['fill'] : [], heat: [8, 10] },
    { s: T('火力 5–7 · 小滾 8 分', 'Heat 5–7 · simmer 8 min'), ic: 'clock', t: T('轉中小火，小滾 8 分鐘。', 'Turn down and simmer for 8 minutes.'), why: T('蛋白要先煮硬，等一下敲殼時才不會連蛋白一起敲破。', 'The white must be firm first, so tapping the shell won’t break the white too.'),
      done: k => k.out, acts: k => k.boiled >= 470 ? ['ice'] : [], heat: [5, 7] },
    { s: T('泡冷水 1 分鐘', 'Cold water 1 min'), ic: 'ice', t: T('撈起來泡冷水降溫。', 'Lift them into cold water to cool.'), why: T('冷卻後蛋白微微收縮，殼比較容易敲出細紋。', 'A cooled white shrinks slightly, so the shell cracks into fine lines.'), done: k => k.cool >= 60, past: k => k.back, acts: () => [] },
    { s: T('敲滿裂紋 · 不要剝', 'Crack all over · don’t peel'), ic: 'spoon', t: T('用湯匙把每顆蛋殼敲出滿滿的裂紋，不要剝掉！', 'Tap each shell all over with a spoon until it’s covered in fine cracks. Don’t peel!'),
      why: T('茶湯從裂縫滲進去，才會畫出大理石花紋；殼掉了的地方會整片變深色、變硬。', 'The tea seeps in through the cracks and draws the marbling; where shell falls off, the white just goes flat brown and tough.'),
      done: k => Math.min(...k.cov) >= 0.55, past: k => k.back, acts: () => ['tap'] },
    { s: T('回鍋 · 茶 2 · 醬油 60 ml＋香料', 'Back in · tea ×2 · soy 60 ml · spices'), ic: 'tea', t: T('蛋放回鍋，加茶葉、醬油、八角、肉桂、鹽和冰糖。', 'Back into the pot with the tea leaves, soy sauce, star anise, cinnamon, salt and rock sugar.'),
      why: T('茶葉 2 匙、醬油 60 ml 才夠深色；太少花紋會很淡。', 'Two spoonfuls of tea and 60 ml of soy give the colour; with less, the marbling stays pale.'),
      done: k => k.back && k.tea >= 2 && k.soy >= 45 && k.spice && k.saltT > 0 && k.rock > 0, past: k => !!k.soak,
      acts: k => !k.back ? ['back'] : k.tea < 2 ? ['tea'] : k.soy < 45 ? ['soy'] : !k.spice ? ['spice'] : !k.saltT ? ['salt'] : ['rock'] },
    { s: T('蓋鍋 · 火力 3–4 · 滷 20 分', 'Lid · heat 3–4 · 20 min'), ic: 'lid', t: T('蓋上鍋蓋，小火滷 20–30 分鐘。', 'Lid on, and simmer on low for 20–30 minutes.'), why: T('大滾會讓蛋互相碰撞，蛋白也會變老。', 'A hard boil knocks the eggs together and turns the whites rubbery.'),
      done: k => k.braise >= 1200, past: k => !!k.soak, acts: k => k.water < 700 ? ['fill'] : !k.lid ? ['lid'] : [], heat: [3, 4] },
    { s: T('關火 · 冰箱泡一晚', 'Off · overnight in the fridge'), ic: 'fridge', t: T('關火浸泡：放涼後進冰箱泡一晚，顏色最深最入味。', 'Heat off and let them soak: once cool, overnight in the fridge for the deepest colour.'), why: T('要泡好幾個小時，在室溫放太久不安全，一定要冷藏。', 'Soaking takes hours, and hours at room temperature isn’t safe: refrigerate them.'),
      done: k => !!k.soak, acts: k => k.choose ? ['soakF'] : ['soak'] },
    { s: T('剝殼 · 上菜', 'Peel · serve'), ic: 'peel', t: T('剝一顆，欣賞花紋！', 'Peel one and admire the marbling!'), done: k => k.plated, acts: k => k.peeled ? ['plate'] : ['peel'] },
  ],
  init(k) { k.water = 0; k.eggsIn = false; k.e = { Tw: 5, Ty: 5, Tymax: 5, Twmax: 5, wc: 0 }; k.boiled = 0; k.out = false; k.cool = 0; k.cov = [0, 0, 0, 0, 0, 0]; k.tears = 0; k.back = false;
    k.tea = 0; k.spice = false; k.saltT = 0; k.rock = 0; k.braise = 0; k.rough = 0; k.F = 0; k.soak = ''; k.choose = false; k.peeled = false; k.tapAt = -1; k.tapT = 0; k.boilAll = 0; },
  acts(k) {
    if (k.choose) return ['soakH', 'soakC', 'soakF'];
    if (!k.out) return [!k.eggsIn && 'eggs', k.water < 1300 && 'fill', k.eggsIn && 'ice'].filter(Boolean);
    if (!k.back) return ['tap', 'back'];
    if (!k.soak) return [k.water < 700 && 'fill', 'tea', 'soy', 'spice', 'salt', 'rock', 'lid', 'soak'].filter(Boolean);
    return [!k.peeled && 'peel', k.peeled && 'plate'].filter(Boolean);
  },
  on: {
    eggs: { at: () => P.carton, go(k) { k.eggsIn = true; k.eggAt = fx.now(); sfx.clink(); bumpObj('pot'); } },
    fill: { at: () => P.jug, tool: 'jug', to: () => P_POT, hold(k, dt) { k.water = Math.min(1700, k.water + 260 * dt); }, meter: k => ({ v: k.water, max: 1600, band: [800, 1300], txt: `${Math.round(k.water)} ml` }) },
    ice: { at: () => P_POT, go(k) { k.out = true; k.timerStop = k.t; k.outT = k.t; sfx.plop(); sfx.clink(); } },
    tap: { at: () => P.ice, go(k) {
      let i = 0; for (let j = 1; j < 6; j++) if (k.cov[j] < k.cov[i] - 1e-6) i = j;
      if (k.cov[i] >= 0.95) i = (k.tapAt + 1) % 6;
      k.cov[i] += 0.26; k.tapAt = i; k.tapT = fx.now(); sfx.tap();
      if (k.e.wc < 1.2) { k.tears++; if (k.tears === 1) toast(T('蛋白還太軟，敲破了！', 'The white is too soft and tore!'), 'bad'); }
      if (k.cov[i] > 1.02 && k.cov[i] - 0.26 <= 1.02) toast(T('殼掉了一片', 'A piece of shell came off'), 'bad');
    } },
    back: { at: () => P.ice, go(k) { k.back = true; k.backT = k.t; k.T -= 10; k.timer = k.t; k.timerStop = null; sfx.plop(); bumpObj('pot'); } },
    tea: { at: () => P.tea, tool: 'tea', to: () => P_POT, go(k) { k.tea++; } },
    soy: { at: () => P.soy, tool: 'soy', to: () => P_POT, hold(k, dt) { k.soy = Math.min(160, k.soy + 22 * dt); }, meter: k => ({ v: k.soy, max: 110, band: [45, 75], txt: `${Math.round(k.soy)} ml` }) },
    spice: { at: () => P.spice, go(k) { k.spice = true; sfx.plop(); } },
    salt: { at: () => P.salt, tool: 'salt', to: () => P_POT, go(k) { k.saltT += 6; } },
    rock: { at: () => P.sugar, tool: 'sugar', to: () => P_POT, go(k) { k.rock++; } },
    lid: { at: () => P_POT, go(k) { k.lid = !k.lid; sfx.clink(); } },
    soak: { at: () => P_POT, go(k) { k.choose = true; toast(T('要泡多久？', 'Soak for how long?')); } },
    soakH: { at: () => P_POT, go: k => soakFor(k, 'hour') }, soakC: { at: () => P_POT, go: k => soakFor(k, 'counter') }, soakF: { at: () => P_POT, go: k => soakFor(k, 'fridge') },
    peel: { at: () => P.board, go(k) { k.peeled = true; sfx.peel(); burst(P.board[0], 0.8, P.board[2], 10, [0.95, 0.85, 0.7], 2, 5, 0.06); } },
    plate: { at: () => P.board, go: serve },
  },
  sim(k, dt) {
    potStep(k, dt, k.water);
    if (k.eggsIn && !k.out) { eggHeat(k.e, k.water > 150 ? k.T : ROOM, dt); if (k.T >= 99) k.boiled += dt; if (k.T > 99) k.boilAll += dt; if (k.boiled > 0 && k.timer == null) k.timer = k.t; }
    else if (k.out && !k.back) { k.cool += dt; eggHeat(k.e, 6, dt); }
    else if (k.back && !k.soak) {
      eggHeat(k.e, k.T, dt);
      if (k.T >= 85) k.braise += dt * (k.lid ? 1 : 0.8);
      if (k.boil > 0.6) k.rough += dt;
      const teaN = Math.min(k.tea / 2, 1.3), soyN = Math.min(k.soy / 60, 1.4);
      k.F += (teaN * 0.5 + soyN * 0.5) * sat((k.T - 60) / 40) * 0.0003 * dt;
    }
  },
  smoke: () => 0,
  sound: k => ({ boil: k.boil * 0.5 + (k.T > 85 && !k.boil ? 0.06 : 0) }),
  gauges: k => [
    { l: tr('wT'), v: k.T / 100, txt: `${Math.round(k.T)}°C`, c: '#63c7e8' },
    k.eggsIn && !k.back && { l: tr('firm'), v: sat(k.e.wc / 3), txt: k.e.wc >= 1.2 ? L(T('夠硬', 'firm')) : L(T('還軟', 'soft')), band: [1.2 / 3, 1], c: '#c9c1d6' },
    k.out && !k.back && { l: tr('cracks'), v: sat(k.cov.reduce((a, b) => a + Math.min(b, 1), 0) / 6), txt: `${Math.round(k.cov.reduce((a, b) => a + Math.min(b, 1), 0) / 6 * 100)}%`, band: [0.55, 1], c: '#8a6a52' },
    k.back && { l: tr('flavor'), v: sat(k.F / 1.2), txt: `${Math.round(k.F * 100)}%`, c: '#8a4d34' },
  ],
  nose: k => k.back && k.tea && k.boil > 0 ? tr('noseTea') : k.boil > 0.65 ? tr('noseBoil') : k.boil > 0 ? tr('noseSimmer') : k.water > 150 && k.heat ? tr('noseWarmW') : '',
  timerGoal: k => k.back ? 1320 : 480,
  timerLbl: k => k.back ? L(T('滷', 'Simmer')) : null,
  cam: k => k.out && !k.back ? 'ice' : k.peeled || k.soak ? 'prep' : 'stove',
  grade(k) {
    const covs = k.cov.map(c => Math.min(1, c)), cov = covs.reduce((a, b) => a + b, 0) / 6, bald = k.cov.filter(c => c > 1.02).length;
    const ruined = !k.out ? 'raw' : null;
    const depth = sat(k.F / 0.85);
    const pat = cov * depth;
    const colour = note(100 * sat(pat / 0.72) - bald * 8 - Math.min(30, Math.max(0, k.rough - 120) / 30), cov < 0.6 ? T('裂紋太少，花紋稀稀落落：多敲幾下。', 'Too few cracks, so the pattern is sparse: tap a bit more.') : depth < 0.6 ? T('花紋顏色太淡：滷久一點、泡久一點。', 'The marbling is pale: simmer and soak longer.')
      : bald ? T('有幾顆殼掉了，那一塊變成整片咖啡色。', 'Some shell came off, leaving flat brown patches.')
        : k.rough > 300 ? T('大滾把蛋殼撞掉了好幾片，花紋糊成一片。', 'The hard boil knocked shell off, so the pattern smeared into patches.') : T('漂亮的大理石花紋！', 'Gorgeous marbling!'));
    let se = 100; const sn = [];
    if (k.tea < 1) { se -= 25; sn.push(T('沒放茶葉，就不是茶葉蛋了！', 'No tea, no tea egg!')); } else if (k.tea > 3) { se -= 10; sn.push(T('茶葉太多，有點苦。', 'Too much tea: a little bitter.')); }
    if (k.soy < 30) { se -= 25; sn.push(T('醬油太少，味道和顏色都淡。', 'Too little soy: pale and bland.')); } else if (k.soy > 90) { se -= 20; sn.push(T('醬油太多，太鹹了。', 'Too much soy: very salty.')); }
    if (!k.spice) { se -= 12; sn.push(T('少了八角和肉桂的香氣。', 'Missing the star anise and cinnamon.')); }
    if (!k.saltT) se -= 8; if (!k.rock) { se -= 8; sn.push(T('加一點冰糖讓滷汁更圓潤。', 'A little rock sugar rounds out the braise.')); }
    se -= (1 - depth) * 25;
    const season = note(se, sn[0] || (depth < 0.7 ? T('不夠入味：泡久一點。', 'Not soaked through: give it longer.') : T('茶香、醬香、八角香，層次豐富。', 'Tea, soy and star anise, layered and deep.')));
    let tx = 100; const tn = [];
    if (k.rough > 120) { tx -= Math.min(60, k.rough / 12); tn.push(T('滷的時候大滾，蛋白變老了：用小火。', 'It boiled hard while braising, so the whites toughened: keep it low.')); }
    if (k.tears) { tx -= Math.min(30, k.tears * 6); tn.push(T('蛋白還軟就敲殼，把蛋白敲破了。', 'Tapped while the white was soft, so the white tore.')); }
    if (bald) tx -= bald * 5;
    const texture = note(tx, tn[0] || T('蛋白Q彈、蛋黃綿密。', 'Springy white, creamy yolk.'));
    const y = yolkOf(k.e);
    const done = note(y >= 0.85 ? 100 : y >= 0.6 ? 75 : 45, y >= 0.85 ? T('蛋煮得全熟，適合長時間浸泡。', 'Cooked through: right for a long soak.') : T('蛋黃沒煮熟：茶葉蛋要泡好幾個小時，先煮熟比較安全。', 'The yolk is undercooked: tea eggs soak for hours, so cook them through first.'));
    const clean = note(100 - k.tears * 8 - bald * 6, k.tears || bald ? T('有些蛋白破了、殼掉了。', 'Some whites tore and some shell fell off.') : T('每顆都完整漂亮。', 'Every egg whole and neat.'));
    let me = 100; const mn = [];
    if (k.soak === 'counter') { me -= 55; mn.push(T('在室溫泡一整晚不安全！放涼後要冷藏。', 'A whole night on the counter isn’t safe! Refrigerate once cool.')); }
    else if (k.soak === 'hour') { me -= 15; mn.push(T('只泡 1 小時，顏色還淺：冰箱泡一晚最好。', 'Only an hour: still pale. A night in the fridge is best.')); }
    if (k.boiled < 360) { me -= 15; mn.push(T('第一次煮的時間太短。', 'The first boil was too short.')); }
    if (k.cool < 30) { me -= 10; mn.push(T('蛋還很燙就敲，殼不好敲出細紋。', 'Tapped while still hot: the shell doesn’t craze finely.')); }
    if (k.braise < 900) { me -= 15; mn.push(T('滷的時間太短。', 'Not braised long enough.')); }
    const method = note(me, mn[0] || T('煮、冰、敲、滷、泡，一步不差。', 'Boil, chill, tap, braise, soak. Not a step missed.'));
    return { ruined, crit: { done, colour, texture, season, clean, method }, w: { done: 0.12, colour: 0.25, texture: 0.15, season: 0.2, clean: 0.06, method: 0.22 }, names: { colour: T('花紋', 'Marbling') } };
  },
});
function soakFor(k, how) {
  k.soak = how; k.choose = false; k.heat = 0;
  const add = { hour: 0.12, counter: 0.5, fridge: 0.5 }[how];
  k.F += add * (0.5 * Math.min(k.tea / 2, 1.3) + 0.5 * Math.min(k.soy / 60, 1.4));
  k.t += how === 'hour' ? 3600 : 12 * 3600; k.T = how === 'fridge' ? 4 : ROOM; k.boil = 0;
  toast(how === 'hour' ? T('一小時後…', 'An hour later…') : T('隔天早上…', 'The next morning…'));
  sfx.ding();
}
