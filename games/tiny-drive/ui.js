// Tiny Drive words and screens: zh-Hant / English, the HUD, the tutorial card, the workshop, pause and result cards.
// Text goes in with textContent only. The game calls these; the buttons call the handlers the game hands to init().
import { MISSIONS, PAINTS, PERKS, tankFuel, kitRes } from './run.js';

const WORDS = {
  zh: {
    sub: '小小兜風 · 教學小島，然後是開不完的路', deskA: '開車', deskB: '轉彎時按住，放開就加速', deskC: '加速（彩虹條）', deskD: '暫停 · 回到路上 · 聲音',
    touchA: '搖桿往哪推，車就往哪開', touchB: '轉彎時按住 DRIFT，放開就加速', touchC: 'BOOST 用彩虹條加速',
    goTut: '開始教學', skipTut: '跳過教學，直接上路', replayTut: '教學小島',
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
    zone: '第 {n} 區：怪物變強了', repaired: '車子修好了', allStars: '15 顆星星全收齊！',
    h_water: '撲通！車子變成小船了，可以在海上開', h_fly: '展開翅膀！W 往上，S 俯衝，Shift 用彩虹條升高；穿過金環',
    h_enemy: '有怪物！高速撞牠，或在修車廠買武器', h_telegraph: '看到紅色「!」就是要攻擊了：快閃開！', h_station: '前面有修車廠：開上綠墊子升級',
    h_lowhp: '生命很低！先躲開，等它慢慢回復', h_cone: '頭暈了！三角錐會讓車子打轉', h_crystal: '水晶！高級升級要用',
    drift: '甩尾', dive: '俯衝', boost: '加速', hintKeys: 'WASD 開車 · 空白鍵甩尾 · Shift 加速 · P 暫停',
    scoreLbl: '分數', pauseLabel: '暫停', muteLabel: '聲音開關', shopPill: '修車廠 {n} m', zonePill: '第 {n} 區',
    goRun: '公路挑戰', goFree: '自由兜風', garage: '車庫', runSub: '油量會一直減少：開到修車廠（檢查點）補油，完成任務拿分數和金幣。',
    bestCoins: '金幣 {c}', fuelLbl: '油量', cpPill: '{n} m', cpLbl: '檢查點', mHead: '任務', comboLbl: '連擊',
    m_noCone: '連續開 {n} m 不撞三角錐', m_rings: '飛過 {n} 個金環', m_wood: '收集 {n} 塊木頭', m_stone: '收集 {n} 塊石頭或鐵礦', m_crystal: '找到 {n} 顆水晶',
    m_drift: '一次甩尾撐 {n} 秒', m_turbo: '放出 {n} 次藍色以上的甩尾加速', m_critters: '打倒 {n} 隻怪物', m_stars: '撿 {n} 顆星星', m_glide: '展翅滑翔 {n} 秒',
    m_pads: '開過 {n} 個加速箭頭', m_crates: '撞破 {n} 個木箱', m_sail: '當小船開 {n} m', m_clean: '不受傷開到下一個修車廠',
    mDone: '任務完成：{m}！+{p} 分 · +{f} 秒油 · +{c} 金幣', mDoneFree: '任務完成：{m}！+{c} 金幣',
    cpTimed: '檢查點 {n}！+{f} 秒油 · +{p} 分', cpFree: '經過第 {n} 個修車廠',
    placeNew: '新地方：{p}！+150 分', placeNewFree: '新地方：{p}！', placeFirst: '（第一次來）', milestone: '{n} m！',
    pl0: '草原', pl1: '森林', pl2: '岩石山', pl3: '沙漠', pl4: '雪地', pl5: '大海',
    outFuel: '沒油了！車子慢慢停下來…', runGo: '公路挑戰開始！油用完前能開多遠？',
    runGoFirst: '公路挑戰：左上的油量一直在減少。開過修車廠（檢查點）補油，星星和金環也補一點；左邊的任務完成就加分。',
    freeGo: '自由兜風：不限油量，慢慢逛（任務還是會給金幣）',
    outHead: '沒油了！', freeHead: '兜風結束', by_fuel: '油用完了，車子停在路邊',
    b_dist: '距離', b_cps: '檢查點', b_missions: '任務', b_style: '花式', b_materials: '材料', b_places: '新地方',
    resLine: '{cp} 個檢查點 · {m} 個任務 · 最高連擊 {c}', resCoins: '+{c} 金幣（共 {t}）', toGarage: '車庫',
    garageTitle: '小小車庫', garageSub: '用金幣換烤漆和永久改裝，存在這台裝置。', coinsHave: '金幣 {n}', paintHead: '烤漆', perkHead: '改裝',
    wear: '換上', wearing: '使用中', close: '好了', keysGarage: 'Esc 關閉',
    p_cherry: '櫻桃紅', p_mint: '薄荷綠', p_sky: '天空藍', p_lemon: '檸檬黃', p_grape: '葡萄紫', p_night: '夜空', p_gold: '金色',
    k_tank: '大油箱', k_tankE: '公路挑戰開局油量 {a} → {b} 秒', k_kit: '工具箱', k_kitE: '每趟開局帶 {a} → {b} 份木頭和石頭',
    t_goal: '公路旅行的目標：油量會一直減少，開到修車廠補油、完成任務拿分。星星也會補油，先撿 2 顆練習！',
  },
  en: {
    sub: 'a toy car: a tutorial island, then a road that never ends', deskA: 'drive', deskB: 'hold while turning, let go for a turbo', deskC: 'boost (rainbow bar)', deskD: 'pause · back to the road · sound',
    touchA: 'push the stick where you want to go', touchB: 'hold DRIFT while turning, let go for a turbo', touchC: 'BOOST uses the rainbow bar',
    goTut: 'Start the tutorial', skipTut: 'Skip to the road trip', replayTut: 'Tutorial island',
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
    zone: 'Zone {n}: the critters get tougher', repaired: 'Car repaired', allStars: 'All 15 stars!',
    h_water: 'Splash! Your car is a boat now: off you go to sea', h_fly: 'Wings out! W climbs, S dives, Shift lifts with the rainbow bar; fly through the gold rings',
    h_enemy: 'Critters! Ram them at speed, or buy a weapon at a workshop', h_telegraph: 'A red “!” means an attack is coming: get out of the way!', h_station: 'Workshop ahead: drive onto the green pad to upgrade',
    h_lowhp: 'Low health! Back off and let it refill', h_cone: 'Dizzy! Cones send you spinning', h_crystal: 'Crystal! The top upgrades need it',
    drift: 'DRIFT', dive: 'DIVE', boost: 'BOOST', hintKeys: 'WASD drive · Space drift · Shift boost · P pause',
    scoreLbl: 'Score', pauseLabel: 'Pause', muteLabel: 'Sound on / off', shopPill: 'Workshop {n} m', zonePill: 'Zone {n}',
    goRun: 'Road trip run', goFree: 'Free drive', garage: 'Garage', runSub: 'The fuel keeps running down: reach each workshop (a checkpoint) for more, and finish missions for points and coins.',
    bestCoins: '{c} coins', fuelLbl: 'Fuel', cpPill: '{n} m', cpLbl: 'Checkpoint', mHead: 'Missions', comboLbl: 'Combo',
    m_noCone: 'Drive {n} m without hitting a cone', m_rings: 'Fly through {n} gold rings', m_wood: 'Collect {n} wood', m_stone: 'Collect {n} stone or iron', m_crystal: 'Find {n} crystal',
    m_drift: 'Hold one drift for {n} s', m_turbo: 'Fire {n} blue (or better) turbos', m_critters: 'Knock out {n} critters', m_stars: 'Grab {n} stars', m_glide: 'Glide for {n} s',
    m_pads: 'Drive over {n} boost arrows', m_crates: 'Smash {n} crates', m_sail: 'Sail {n} m as a boat', m_clean: 'Reach the next workshop without a scratch',
    mDone: 'Mission done: {m}! +{p} · +{f} s fuel · +{c} coins', mDoneFree: 'Mission done: {m}! +{c} coins',
    cpTimed: 'Checkpoint {n}! +{f} s fuel · +{p}', cpFree: 'Workshop {n} passed',
    placeNew: 'New place: {p}! +150', placeNewFree: 'New place: {p}!', placeFirst: '(first time ever)', milestone: '{n} m!',
    pl0: 'the meadow', pl1: 'the forest', pl2: 'the rocky hills', pl3: 'the desert', pl4: 'the snow', pl5: 'the sea',
    outFuel: 'Out of fuel! Rolling to a stop…', runGo: 'Road trip run! How far before the fuel runs out?',
    runGoFirst: 'Road trip run: the fuel (top left) keeps running down. Pass a workshop (checkpoint) for more; stars and rings add a little. Missions on the left give points.',
    freeGo: 'Free drive: no fuel clock, just cruise (missions still pay coins)',
    outHead: 'Out of fuel!', freeHead: 'Drive over', by_fuel: 'The tank ran dry by the roadside',
    b_dist: 'Distance', b_cps: 'Checkpoints', b_missions: 'Missions', b_style: 'Style', b_materials: 'Materials', b_places: 'New places',
    resLine: '{cp} checkpoints · {m} missions · best combo {c}', resCoins: '+{c} coins ({t} in all)', toGarage: 'Garage',
    garageTitle: 'Tiny Garage', garageSub: 'Spend coins on paint and lasting parts. Kept on this device.', coinsHave: '{n} coins', paintHead: 'Paint', perkHead: 'Parts',
    wear: 'Wear', wearing: 'On', close: 'Done', keysGarage: 'Esc closes',
    p_cherry: 'Cherry', p_mint: 'Mint', p_sky: 'Sky', p_lemon: 'Lemon', p_grape: 'Grape', p_night: 'Night', p_gold: 'Gold',
    k_tank: 'Big tank', k_tankE: 'Fuel at the start of a run {a} → {b} s', k_kit: 'Tool kit', k_kitE: 'Start each trip with {a} → {b} wood and stone',
    t_goal: 'The road trip’s goal: the fuel runs down, so reach workshops for more and finish missions for points. Stars add fuel too: grab 2 to practise!',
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
let curMode = 'title', fly = false, lastSave = null, lastResult = null, objState = null, curRun = null, garageFrom = null;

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
  if (garageShown()) showGarage(H.save());
  if (curRun) missions(curRun);
  for (let r = 0; r < 4; r++) $('#res' + r).title = tr('r' + r);
  last.station = -1; last.zone = -1; last.cp = -1;
}
function toggleLang() { lang = lang === 'zh' ? 'en' : 'zh'; try { localStorage.setItem('site-lang', lang); } catch { } applyLang(); }

const stop = e => e.stopPropagation();
export function init(handlers) {
  H = handlers;
  const on = (sel, fn) => { const b = $(sel); b.addEventListener('click', e => { e.stopPropagation(); fn(); }); b.addEventListener('pointerdown', stop); };
  on('#goPrimary', () => H.primary());
  on('#goSecond', () => (lastSave?.tut ? H.tutorial() : H.skipTut()));
  on('#goFree', () => H.free()); on('#goGarage', () => H.garage()); on('#resGarage', () => H.garage()); on('#garageClose', () => hideGarage());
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
export function hideAll() { for (const o of document.querySelectorAll('.overlay')) o.classList.remove('show'); garageFrom = null; }

export function showTitle(save) {
  lastSave = save;
  $('#goPrimary').textContent = tr(save.tut ? 'goRun' : 'goTut');
  $('#goSecond').textContent = tr(save.tut ? 'replayTut' : 'skipTut');
  const b = $('#bestLine');
  const parts = [];
  if (save.bestScore > 0) parts.push(tr('best', { d: Math.round(save.bestDist), s: Math.round(save.bestScore).toLocaleString('en-US') }));
  if (save.coins > 0) parts.push(tr('bestCoins', { c: save.coins }));
  b.textContent = parts.join(' · ');
  $('#title').classList.add('show');
}
export function setRunKind(k) { document.body.dataset.run = k; }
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
  $('#resHead').textContent = tr(!r.timed ? 'freeHead' : r.src === 'fuel' ? 'outHead' : 'wrecked');
  $('#resCause').textContent = tr('by_' + r.src) || tr('wrecked');
  $('#resScore').textContent = r.timed ? r.score.toLocaleString('en-US') : `${r.dist} m`;
  $('#resNew').textContent = r.newBest ? tr('newBest') : '';
  const g = $('#resGrid'); g.replaceChildren();
  const cells = r.timed ? r.parts.map(([k, v]) => ['b_' + k, (k === 'dist' ? '' : '+') + v.toLocaleString('en-US')])
    : [['sDist', `${r.dist} m`], ['sKills', String(r.kills)], ['sGot', String(r.collected)], ['sStars', String(r.stars)], ['sTime', fmtT(r.time)], ['sLv', r.lv.join(' · ')]];
  for (const [k, v] of cells) { const c = el('div', 'stat'); c.append(el('span', null, tr(k)), el('b', null, v)); g.append(c); }
  $('#resLine').textContent = tr('resLine', { cp: r.cps, m: r.missions, c: r.bestCombo }) + (r.timed ? ` · ${fmtT(r.time)}` : '');
  $('#resCoins').textContent = tr('resCoins', { c: r.coins, t: r.coinsTotal });
  $('#resBest').textContent = r.timed ? tr('bestLine', { s: r.bestScore.toLocaleString('en-US'), d: r.bestDist }) : '';
  $('#result').classList.add('show');
  $('#again').focus({ preventScroll: true });
}

/* ---------- garage ---------- */
export const garageShown = () => $('#garage').classList.contains('show');
export function showGarage(save) {
  if (!garageShown()) garageFrom = document.activeElement;
  $('#garageCoins').textContent = tr('coinsHave', { n: save.coins });
  const pb = $('#paints'); pb.replaceChildren();
  PAINTS.forEach((p, i) => {
    const own = !!(save.paints & (1 << i)), on = save.paint === i;
    const b = el('button', 'paint' + (on ? ' on' : '') + (own ? ' own' : ''));
    b.type = 'button';
    const sw = el('i', 'sw'); sw.style.background = `linear-gradient(180deg, ${rgb(p.roof)} 0 34%, ${rgb(p.body)} 34%)`;
    b.append(sw, el('span', 'pn', tr('p_' + p.id)), el('span', 'pc', on ? tr('wearing') : own ? tr('wear') : `${p.cost}`));
    b.disabled = !own && save.coins < p.cost;
    b.setAttribute('aria-pressed', String(on));
    b.addEventListener('click', e => { e.stopPropagation(); H.garageBuy('paint', i); });
    b.addEventListener('pointerdown', stop);
    pb.append(b);
  });
  const kb = $('#perks'); kb.replaceChildren();
  PERKS.forEach((p, i) => {
    const lv = save.perks[i], row = el('div', 'urow');
    const head = el('div', 'uhead'); head.append(el('b', 'uname', tr('k_' + p.id)));
    const pips = el('span', 'pips'); for (let k = 0; k < p.max; k++) pips.append(el('i', k < lv ? 'on' : '')); head.append(pips);
    const val = l => p.id === 'tank' ? tankFuel(l) : kitRes(l)[0];
    const eff = el('div', 'ueff', lv >= p.max ? tr('max') : tr('k_' + p.id + 'E', { a: val(lv), b: val(lv + 1) }));
    const btn = el('button', 'ubuy', lv >= p.max ? tr('max') : `${tr('buy')} · ${p.cost[lv]}`);
    btn.type = 'button'; btn.disabled = lv >= p.max || save.coins < p.cost[lv];
    btn.addEventListener('click', e => { e.stopPropagation(); H.garageBuy('perk', i); });
    btn.addEventListener('pointerdown', stop);
    const mid = el('div', 'umid'); mid.append(head, eff);
    row.append(mid, btn); kb.append(row);
  });
  const g = $('#garage');
  if (!g.classList.contains('show')) { g.classList.add('show'); $('#garageClose').focus({ preventScroll: true }); }
  if (lastSave) showTitleBest(save);
}
const rgb = c => `rgb(${c.map(v => Math.round(v * 255)).join(',')})`;
function showTitleBest(save) { if ($('#title').classList.contains('show')) showTitle(save); }
export function hideGarage() {
  $('#garage').classList.remove('show');
  if (lastResult && $('#result').classList.contains('show')) $('#resCoins').textContent = tr('resCoins', { c: lastResult.coins, t: H.save().coins });
  garageFrom?.focus?.({ preventScroll: true }); garageFrom = null;
}

/* ---------- missions (left side while on the trip) ---------- */
const mRows = [];
const fmtM = (id, v) => (MISSIONS[id].unit === 's' ? (Math.floor(v * 10) / 10).toFixed(1) : String(Math.floor(v)));
export const missionText = m => tr('m_' + m.id, { n: MISSIONS[m.id].unit === 's' ? String(m.target) : m.target });
export function missions(run) {
  curRun = run;
  const box = $('#missions');
  box.hidden = !run;
  if (!run) return;
  const list = $('#mList'); list.replaceChildren(); mRows.length = 0;
  for (let n = 0; n < 3; n++) {
    const li = el('li'), t = el('span', 'mt'), p = el('b', 'mp'), bar = el('i', 'mb'), fill = el('i');
    bar.append(fill); li.append(t, p, bar); list.append(li);
    mRows.push({ li, t, p, fill, key: '' });
  }
  paintMissions(true);
}
function paintMissions(force) {
  const run = curRun; if (!run) return;
  for (let n = 0; n < mRows.length; n++) {
    const m = run.active[n], row = mRows[n];
    const key = m.id + '|' + m.target, prog = Math.min(m.prog, m.target);
    if (force || key !== row.key) { row.t.textContent = missionText(m); if (row.key && !force) { row.li.classList.remove('new'); void row.li.offsetWidth; row.li.classList.add('new'); } row.key = key; row.v = -1; }
    const v = fmtM(m.id, prog);
    if (v !== row.v) { row.p.textContent = `${v}/${m.target}`; row.fill.style.transform = `scaleX(${prog / m.target})`; row.v = v; }
  }
}
export function missionFlash() { const b = $('#missions'); b.classList.remove('flash'); void b.offsetWidth; b.classList.add('flash'); }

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
const last = { hp: -1, maxHp: -1, hpTxt: '', meter: -1, res: [-1, -1, -1, -1], dist: -1, score: -1, stars: -1, station: -1, low: null, regen: null, full: null, vig: -1, zone: -1,
  fuel: -1, fuelTxt: '', lowFuel: null, cp: -1, combo: -1 };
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
  if (s.run) {
    const f = Math.round(s.fuel / 99 * 200) / 200; if (f !== last.fuel) { $('#fuelFill').style.transform = `scaleX(${f})`; last.fuel = f; }
    const ft = String(Math.ceil(s.fuel)); if (ft !== last.fuelTxt) { $('#fuelNum').textContent = ft; last.fuelTxt = ft; }
    if (s.lowFuel !== last.lowFuel) { $('#fuelBox').classList.toggle('low', s.lowFuel); last.lowFuel = s.lowFuel; }
    if (s.cp !== last.cp) { $('#cpNum').textContent = tr('cpPill', { n: s.cp }); last.cp = s.cp; }
    if (s.combo !== last.combo) {
      const c = $('#comboPill'); c.hidden = s.combo < 2;
      if (s.combo >= 2) { $('#comboNum').textContent = `×${s.mult.toFixed(1)}`; c.classList.remove('bump'); void c.offsetWidth; c.classList.add('bump'); }
      last.combo = s.combo;
    }
    paintMissions(false);
  }
  const v = Math.round(s.vig * 20) / 20; if (v !== last.vig) { $('#vignette').style.opacity = v; last.vig = v; }
  if (toastT > 0) { toastT -= dt; if (toastT <= 0) $('#toast').classList.remove('show'); }
}
export function refreshWords() { last.station = -1; last.zone = -1; last.cp = -1; }
