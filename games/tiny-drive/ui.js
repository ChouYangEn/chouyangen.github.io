// Tiny Drive words and screens: zh-Hant / English, the HUD, the tutorial card, the workshop, pause and result cards.
// Text goes in with textContent only. The game calls these; the buttons call the handlers the game hands to init().

const WORDS = {
  zh: {
    sub: '小小兜風 · 教學小島，然後是開不完的路', deskA: '開車', deskB: '轉彎時按住，放開就加速', deskC: '加速（彩虹條）', deskD: '暫停 · 回到路上 · 聲音',
    touchA: '搖桿往哪推，車就往哪開', touchB: '轉彎時按住 DRIFT，放開就加速', touchC: 'BOOST 用彩虹條加速',
    goTut: '開始教學', goTrip: '上路！', skipTut: '跳過教學，直接上路', replayTut: '教學小島',
    best: '最遠 {d} m · 最高 {s} 分', lang: 'EN', langLabel: 'English',
    paused: '暫停中', resume: '繼續', restart: '重新開始', menu: '回到選單',
    shopTitle: '小小修車廠', shopSub: '用材料升級。車子已經免費修好了。', buy: '升級', max: '滿級', driveOn: '繼續上路', keysShop: '按 1–4 升級 · Enter 離開',
    u0: '速度', u1: '操控', u2: '裝甲', u3: '武器',
    e0: '最高速度 {a} → {b} km/h', e1: '抓地與轉向 {a}% → {b}%', e2: '生命 {a} → {b}，受傷更少、回血更快', e3: '星星砲每秒傷害 {a} → {b}', e3a: '車頂加一門會自動瞄準的星星砲',
    r0: '木頭', r1: '石頭', r2: '鐵礦', r3: '水晶',
    wrecked: '車子撞壞了！', newBest: '新紀錄！', bestLine: '最高 {s} 分 · 最遠 {d} m', again: '再上路', toMenu: '回到選單',
    sDist: '距離', sKills: '打倒', sGot: '材料', sStars: '星星', sTime: '時間', sLv: '升級',
    by_bug: '被滾滾蟲撞翻了', by_golem: '被石頭巨人砸扁了', by_jelly: '被水母電暈了', by_shark: '被鯊魚撞沉了', by_crow: '被烏鴉啄壞了', by_drone: '被無人機打下來了',
    by_crash: '撞得太用力了', by_rock: '撞上了大石頭', by_cactus: '被仙人掌刺破了', by_test: '撞壞了',
    step: '第 {n}/{m} 步', skip: '跳過教學 ›', nice: '做得好！',
    t_drive: '先開一圈：WASD 或方向鍵（手機用搖桿）', t_drift: '轉彎時按住空白鍵甩尾，火花變藍後放開，噴出加速！',
    t_drive_t: '先開一圈：搖桿往哪推，車就往哪開', t_drift_t: '轉彎時按住 DRIFT 甩尾，火花變藍後放開，噴出加速！',
    t_cone: '撞一下三角錐。小心，會讓車子頭暈！', t_wood: '撞樹收集木頭', t_stone: '撞石頭收集石頭和鐵礦（橘色斑點的石頭有鐵）',
    t_hp: '撞擊會扣生命 ❤。用力撞一下房子或石頭，再看它慢慢回滿', t_spring: '開上粉紅色彈簧墊，彈上山丘', t_shop: '開到修車廠的綠色墊子，買一個升級',
    t_shopMore: '材料不夠：再去撞樹和石頭', t_gate: '彩虹門開了！開過去，展開公路旅行',
    tripGo: '公路旅行開始！能開多遠就開多遠', zone: '第 {n} 區：怪物變強了', repaired: '車子修好了', allStars: '15 顆星星全收齊！',
    h_water: '撲通！車子變成小船了，可以在海上開', h_fly: '展開翅膀！W 往上，S 俯衝，Shift 用彩虹條升高；穿過金環',
    h_enemy: '有怪物！高速撞牠，或在修車廠買武器', h_telegraph: '看到紅色「!」就是要攻擊了：快閃開！', h_station: '前面有修車廠：開上綠墊子升級',
    h_lowhp: '生命很低！先躲開，等它慢慢回復', h_cone: '頭暈了！三角錐會讓車子打轉', h_crystal: '水晶！高級升級要用',
    drift: '甩尾', dive: '俯衝', boost: '加速', hintKeys: 'WASD 開車 · 空白鍵甩尾 · Shift 加速 · P 暫停',
    scoreLbl: '分數', pauseLabel: '暫停', muteLabel: '聲音開關', shopPill: '修車廠 {n} m', zonePill: '第 {n} 區',
  },
  en: {
    sub: 'a toy car: a tutorial island, then a road that never ends', deskA: 'drive', deskB: 'hold while turning, let go for a turbo', deskC: 'boost (rainbow bar)', deskD: 'pause · back to the road · sound',
    touchA: 'push the stick where you want to go', touchB: 'hold DRIFT while turning, let go for a turbo', touchC: 'BOOST uses the rainbow bar',
    goTut: 'Start the tutorial', goTrip: 'Road trip!', skipTut: 'Skip to the road trip', replayTut: 'Tutorial island',
    best: 'Farthest {d} m · best {s}', lang: '中', langLabel: '中文',
    paused: 'Paused', resume: 'Resume', restart: 'Restart', menu: 'Menu',
    shopTitle: 'Tiny Workshop', shopSub: 'Spend materials on upgrades. Your car is repaired for free.', buy: 'Upgrade', max: 'Max', driveOn: 'Drive on', keysShop: 'Keys 1–4 upgrade · Enter leaves',
    u0: 'Speed', u1: 'Handling', u2: 'Armor', u3: 'Weapon',
    e0: 'Top speed {a} → {b} km/h', e1: 'Grip and steering {a}% → {b}%', e2: 'Health {a} → {b}, less damage, faster healing', e3: 'Star blaster damage per second {a} → {b}', e3a: 'Adds an auto-aiming star blaster on the roof',
    r0: 'wood', r1: 'stone', r2: 'iron', r3: 'crystal',
    wrecked: 'Wrecked!', newBest: 'New best!', bestLine: 'Best {s} · farthest {d} m', again: 'Drive again', toMenu: 'Menu',
    sDist: 'Distance', sKills: 'Critters', sGot: 'Materials', sStars: 'Stars', sTime: 'Time', sLv: 'Upgrades',
    by_bug: 'Bowled over by a roly-poly bug', by_golem: 'Squashed by a rock golem', by_jelly: 'Zapped by a jellyfish', by_shark: 'Sunk by a shark', by_crow: 'Pecked apart by a crow', by_drone: 'Shot down by a drone',
    by_crash: 'Crashed a bit too hard', by_rock: 'Hit a big rock', by_cactus: 'Popped by a cactus', by_test: 'Wrecked',
    step: 'Step {n}/{m}', skip: 'Skip tutorial ›', nice: 'Nice!',
    t_drive: 'Take a spin: W A S D or the arrow keys', t_drift: 'Hold Space while turning to drift. When the sparks turn blue, let go for a turbo!',
    t_drive_t: 'Take a spin: push the stick where you want to go', t_drift_t: 'Hold DRIFT while turning. When the sparks turn blue, let go for a turbo!',
    t_cone: 'Bonk a traffic cone. Careful: cones make you dizzy!', t_wood: 'Ram trees to collect wood', t_stone: 'Smash rocks for stone and iron (rocks with orange specks hold iron)',
    t_hp: 'Crashes cost health ❤. Hit a house or a rock hard, then watch it refill', t_spring: 'Drive onto a pink spring pad to bounce up a hill', t_shop: 'Drive onto the workshop’s green pad and buy an upgrade',
    t_shopMore: 'Not enough materials: ram more trees and rocks', t_gate: 'The rainbow gate is open! Drive through it to start the road trip',
    tripGo: 'Road trip! Go as far as you can', zone: 'Zone {n}: the critters get tougher', repaired: 'Car repaired', allStars: 'All 15 stars!',
    h_water: 'Splash! Your car is a boat now: off you go to sea', h_fly: 'Wings out! W climbs, S dives, Shift lifts with the rainbow bar; fly through the gold rings',
    h_enemy: 'Critters! Ram them at speed, or buy a weapon at a workshop', h_telegraph: 'A red “!” means an attack is coming: get out of the way!', h_station: 'Workshop ahead: drive onto the green pad to upgrade',
    h_lowhp: 'Low health! Back off and let it refill', h_cone: 'Dizzy! Cones send you spinning', h_crystal: 'Crystal! The top upgrades need it',
    drift: 'DRIFT', dive: 'DIVE', boost: 'BOOST', hintKeys: 'WASD drive · Space drift · Shift boost · P pause',
    scoreLbl: 'Score', pauseLabel: 'Pause', muteLabel: 'Sound on / off', shopPill: 'Workshop {n} m', zonePill: 'Zone {n}',
  },
};
function initialLang() {
  const asked = new URLSearchParams(location.search).get('lang');
  if (asked === 'zh' || asked === 'en') return asked;
  try { const s = localStorage.getItem('site-lang'); if (s === 'zh' || s === 'en') return s; } catch { }
  try { const l = window.parent !== window && window.parent.document.documentElement.lang; if (l) return /^zh/i.test(l) ? 'zh' : 'en'; } catch { }
  return /^zh/i.test(navigator.language || '') ? 'zh' : 'en';
}
let lang = initialLang();
export const tr = (k, v = {}) => (WORDS[lang][k] ?? WORDS.en[k] ?? k).replace(/\{(\w+)\}/g, (_, n) => v[n] ?? '');
const $ = s => document.querySelector(s);
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
const TOUCH = () => document.body.classList.contains('touch');

let H = null;   // handlers from the game
let curMode = 'title', fly = false, lastSave = null, lastResult = null, objState = null;

function applyLang() {
  document.documentElement.lang = lang === 'zh' ? 'zh-Hant' : 'en';
  for (const n of document.querySelectorAll('[data-i]')) n.textContent = tr(n.dataset.i);
  for (const b of document.querySelectorAll('.langbtn')) { b.textContent = tr('lang'); b.setAttribute('aria-label', tr('langLabel')); }
  $('#pauseBtn').setAttribute('aria-label', tr('pauseLabel')); $('#mute').setAttribute('aria-label', tr('muteLabel'));
  setFly(fly);
  if (lastSave && $('#title').classList.contains('show')) showTitle(lastSave);
  if (objState) renderObjective();
  if ($('#shop').classList.contains('show')) showShop();
  if (lastResult && $('#result').classList.contains('show')) showResult(lastResult);
  for (let r = 0; r < 4; r++) $('#res' + r).title = tr('r' + r);
  last.station = -1; last.zone = -1;
}
function toggleLang() { lang = lang === 'zh' ? 'en' : 'zh'; try { localStorage.setItem('site-lang', lang); } catch { } applyLang(); }

const stop = e => e.stopPropagation();
export function init(handlers) {
  H = handlers;
  const on = (sel, fn) => { const b = $(sel); b.addEventListener('click', e => { e.stopPropagation(); fn(); }); b.addEventListener('pointerdown', stop); };
  on('#goPrimary', () => H.primary());
  on('#goSecond', () => (lastSave?.tut ? H.tutorial() : H.skipTut()));
  on('#resume', () => H.resume()); on('#restart', () => H.restart()); on('#toMenu', () => H.menu());
  on('#again', () => H.again()); on('#resMenu', () => H.menu());
  on('#shopClose', () => H.closeShop());
  on('#skipBtn', () => H.skipTut());
  on('#pauseBtn', () => H.pause());
  on('#mute', () => H.mute());
  for (const b of document.querySelectorAll('.langbtn')) { b.addEventListener('click', e => { e.stopPropagation(); toggleLang(); }); b.addEventListener('pointerdown', stop); }
  for (const o of document.querySelectorAll('.overlay .card')) o.addEventListener('pointerdown', stop);
  applyLang();
}
export const titleShown = () => $('#title').classList.contains('show');
export function setMuted(m) { $('#mute').classList.toggle('off', m); }
export function setMode(m) { curMode = m; document.body.dataset.mode = m; }
export function hideAll() { for (const o of document.querySelectorAll('.overlay')) o.classList.remove('show'); }

export function showTitle(save) {
  lastSave = save;
  $('#goPrimary').textContent = tr(save.tut ? 'goTrip' : 'goTut');
  $('#goSecond').textContent = tr(save.tut ? 'replayTut' : 'skipTut');
  const b = $('#bestLine');
  b.textContent = save.bestScore > 0 ? tr('best', { d: Math.round(save.bestDist), s: Math.round(save.bestScore).toLocaleString('en-US') }) : '';
  $('#title').classList.add('show');
}
export function showPause() { $('#pause').classList.add('show'); $('#resume').focus({ preventScroll: true }); }
export function hidePause() { $('#pause').classList.remove('show'); }

/* ---------- workshop ---------- */
const RES_CLS = ['wood', 'stone', 'iron', 'crystal'];
const icon = r => el('i', 'ic ' + RES_CLS[r]);
export function showShop() {
  const box = $('#shopRows'), res = H.res();
  box.replaceChildren();
  const have = $('#shopHave'); have.replaceChildren();
  for (let r = 0; r < 4; r++) { const c = el('span', 'cost'); c.append(icon(r), el('b', null, String(res[r]))); c.title = tr('r' + r); have.append(c); }
  for (let i = 0; i < 4; i++) {
    const info = H.info(i), row = el('div', 'urow u' + i);
    const head = el('div', 'uhead');
    head.append(el('span', 'uico u' + i), el('b', 'uname', tr('u' + i)));
    const pips = el('span', 'pips'); for (let k = 0; k < info.max; k++) pips.append(el('i', k < info.lv ? 'on' : ''));
    head.append(pips);
    const eff = el('div', 'ueff');
    if (info.next === null) eff.textContent = tr('max');
    else if (i === 3 && info.lv === 0) eff.textContent = tr('e3a');
    else eff.textContent = tr('e' + i, { a: i === 3 ? info.cur.toFixed(1) : info.cur, b: i === 3 ? info.next.toFixed(1) : info.next });
    const costs = el('div', 'ucost');
    if (info.cost) info.cost.forEach((c, r) => { if (!c) return; const s = el('span', 'cost' + (res[r] < c ? ' lack' : '')); s.append(icon(r), el('b', null, String(c))); s.title = tr('r' + r); costs.append(s); });
    const btn = el('button', 'ubuy', info.next === null ? tr('max') : `${tr('buy')} ${i + 1}`);
    btn.type = 'button'; btn.disabled = !info.can;
    btn.addEventListener('click', e => { e.stopPropagation(); H.buy(i); });
    btn.addEventListener('pointerdown', stop);
    const mid = el('div', 'umid'); mid.append(head, eff, costs);
    row.append(mid, btn);
    box.append(row);
  }
  $('#shop').classList.add('show');
}
export function hideShop() { $('#shop').classList.remove('show'); }
export function shake(i) { const r = document.querySelector('.urow.u' + i); if (r) { r.classList.remove('no'); void r.offsetWidth; r.classList.add('no'); } }

/* ---------- result ---------- */
const fmtT = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
export function showResult(r) {
  lastResult = r; $('#toast').classList.remove('show'); toastT = 0;
  $('#resCause').textContent = tr('by_' + r.src) || tr('wrecked');
  $('#resScore').textContent = r.score.toLocaleString('en-US');
  $('#resNew').textContent = r.newBest ? tr('newBest') : '';
  const g = $('#resGrid'); g.replaceChildren();
  for (const [k, v] of [['sDist', `${r.dist} m`], ['sKills', String(r.kills)], ['sGot', String(r.collected)], ['sStars', String(r.stars)], ['sTime', fmtT(r.time)], ['sLv', r.lv.join(' · ')]]) {
    const c = el('div', 'stat'); c.append(el('span', null, tr(k)), el('b', null, v)); g.append(c);
  }
  $('#resBest').textContent = tr('bestLine', { s: r.bestScore.toLocaleString('en-US'), d: r.bestDist });
  $('#result').classList.add('show');
  $('#again').focus({ preventScroll: true });
}

/* ---------- toast, flashes ---------- */
let toastT = 0;
export function toast(msg, t = 2.2) { const n = $('#toast'); n.textContent = msg; n.classList.add('show'); toastT = t; }
export function flash() { const n = $('#hurtfx'); n.classList.remove('on'); void n.offsetWidth; n.classList.add('on'); }
export function fade(on) { $('#fader').classList.toggle('on', on); }
export function bumpRes(r) { const n = $('#res' + r); n.classList.remove('bump'); void n.offsetWidth; n.classList.add('bump'); }
export function setFly(f) {
  fly = f;
  $('#bDrift').textContent = tr(f ? 'dive' : 'drift');
  $('#bBoost').textContent = tr('boost');
  document.body.classList.toggle('flying', f);
}

/* ---------- tutorial card ---------- */
export function objective(n, total, id, prog) { objState = { n, total, id, prog, more: false, done: false }; renderObjective(); $('#obj').classList.add('show'); }
function renderObjective() {
  const o = objState; if (!o) return;
  $('#objStep').textContent = tr('step', { n: o.n + 1, m: o.total });
  const touchKey = TOUCH() && (o.id === 'drive' || o.id === 'drift') ? '_t' : '';
  $('#objText').textContent = o.more ? tr('t_shopMore') : tr('t_' + o.id + touchKey);
  const p = $('#objProg');
  if (o.prog) { p.textContent = `${o.prog[0]} / ${o.prog[1]}`; p.hidden = false; } else p.hidden = true;
  $('#obj').classList.toggle('done', o.done);
}
export function objectiveProgress(prog, more) {
  const o = objState; if (!o) return;
  const same = (!prog && !o.prog) || (prog && o.prog && prog[0] === o.prog[0] && prog[1] === o.prog[1]);
  if (same && more === o.more) return;
  o.prog = prog; o.more = more; renderObjective();
}
export function objectiveDone() {
  const n = $('#obj'); n.classList.remove('pop'); void n.offsetWidth; n.classList.add('pop');
  toast(tr('nice'), 1);
}
export function hideObjective() { objState = null; $('#obj').classList.remove('show'); }

/* ---------- HUD (writes only what changed) ---------- */
const last = { hp: -1, maxHp: -1, hpTxt: '', meter: -1, res: [-1, -1, -1, -1], dist: -1, score: -1, stars: -1, station: -1, low: null, regen: null, full: null, vig: -1, zone: -1 };
export function hud(s, dt) {
  const hpF = Math.max(0, s.hp) / s.maxHp;
  const q = Math.round(hpF * 200) / 200;
  if (q !== last.hp) { $('#hpFill').style.transform = `scaleX(${q})`; last.hp = q; }
  const txt = String(Math.ceil(Math.max(0, s.hp)));
  if (txt !== last.hpTxt) { $('#hpNum').textContent = txt; last.hpTxt = txt; }
  const low = hpF < 0.35; if (low !== last.low) { $('#hpBox').classList.toggle('low', low); last.low = low; }
  if (s.regen !== last.regen) { $('#hpBox').classList.toggle('regen', s.regen); last.regen = s.regen; }
  const m = Math.round(s.meter * 100) / 100; if (m !== last.meter) { $('#boostFill').style.transform = `scaleX(${m})`; last.meter = m; }
  const full = s.meter > 0.98; if (full !== last.full) { $('#boostBar').classList.toggle('full', full); last.full = full; }
  for (let r = 0; r < 4; r++) if (s.res[r] !== last.res[r]) { $('#res' + r).querySelector('b').textContent = s.res[r]; last.res[r] = s.res[r]; }
  if (s.dist !== last.dist) { $('#distNum').textContent = s.dist; last.dist = s.dist; }
  if (s.score !== last.score) { $('#scoreNum').textContent = s.score.toLocaleString('en-US'); last.score = s.score; }
  if (s.stars !== last.stars) { $('#starNum').textContent = s.stars; last.stars = s.stars; }
  if (s.station !== last.station) { $('#shopNum').textContent = tr('shopPill', { n: s.station }); last.station = s.station; }
  if (s.zone !== last.zone) { $('#zoneNum').textContent = tr('zonePill', { n: s.zone }); last.zone = s.zone; }
  const v = Math.round(s.vig * 20) / 20; if (v !== last.vig) { $('#vignette').style.opacity = v; last.vig = v; }
  if (toastT > 0) { toastT -= dt; if (toastT <= 0) $('#toast').classList.remove('show'); }
}
export function refreshWords() { last.station = -1; last.zone = -1; }
