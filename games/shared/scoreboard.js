// The scoreboard panel every score game loads (no libraries, no innerHTML, no network requests; the logic is in scores.js).
//
// Include it after promo.js:
//   <script type="module" src="../shared/scoreboard.js" data-game="<slug>" [data-lang="doc"] [data-legacy="<old best key>"]></script>
//   data-game    the game's slug; it must be in GAMES in scores.js
//   data-lang    "doc": follow <html lang> (games with their own language switch); otherwise ?lang=, the site's choice, then the browser
//   data-legacy  the game's older localStorage best, carried into the board once (a number, or JSON { s, t }); "Clear my scores" clears it too
//   data-board   where the small side board sits while playing on a wide screen: tl|tr|bl|br (default bl), pushed in by data-board-x /
//                data-board-y pixels past the game's own controls. On a phone it is a small "best" pill under the top-left corner instead.
// In the page:
//   data-scores  on the end card: a line with this run's place and the personal best, and a "Scores" button, go in there
//   data-daily   (games with a daily run) where the "Daily run" switch goes, e.g. the title card; the end card gets one as well
// From the game's own script (it runs first, so it always goes through the global, and keeps working if this file fails to load):
//   const round = window.GameScores?.round();        // at the start of each round → { daily, seed, random }; random is Math.random unless
//                                                     // the daily switch is on, then a generator seeded by today's date and the game
//   window.GameScores?.record({ score, time?, combo?, daily: round?.daily })   // once per finished round
//   window.GameScores?.mode?.(slug, label)          // games with modes (GAMES rows with `of: <data-game>`): which board is in use from now on
// The "⋯" corner menu (promo.js) gets a "Scores" button that opens the same panel.
// The side board (.gs-mini) shows the player's name, best, today's best and the last run beside the game; it folds to a pill and remembers
// that choice (localStorage `gamescores.mini`). The player can type a name in the panel; it is kept on this device and stored with each run.
// The end card also gets a "Share" button (share.js: a picture of the run and links to post it).
// The scores are always kept on this device first. The online board (online.js, the adapter described at the end of scores.js) is OFF
// until games/shared/leaderboard-config.js is filled in; then a run is also sent after the local save, never before, and the panel gets an
// "Online" tab. This file itself makes no network request: online.js does, and only when it is switched on.
import { configOf, modesOf, dailySeed, mulberry32, dayKey, load, record as recordRun, clear, todayOf, bestOf, recentOf, formatScore, importLegacy,
  loadName, saveName, countUnnamed, claimRuns, NAME_MAX } from './scores.js';
import { addMenuItem, pickLang, ownKey } from './promo.js';
import { createOnline, words as onlineWords } from './online.js';
import { openShare, words as shareWords } from './share.js';

export const words = {
  scores: { zh: '計分板', en: 'Scores' },
  today: { zh: '今日', en: 'Today' },
  all: { zh: '歷來', en: 'All-time' },
  device: { zh: '目前只存在這台裝置', en: 'Saved on this device only' },
  deviceTabs: { zh: '「今日」「歷來」只算這台裝置', en: 'Today and All-time are this device only' },
  utc: { zh: '日期以 UTC 計', en: 'Days follow UTC' },
  emptyToday: { zh: '今天還沒有紀錄，玩一局吧！', en: 'No runs today yet. Play one!' },
  emptyAll: { zh: '還沒有紀錄。', en: 'No runs yet.' },
  best: { zh: '個人最佳', en: 'Your best' },
  rankToday: { zh: '今日第 {n} 名', en: '#{n} today' },
  rankAll: { zh: '歷來第 {n} 名', en: '#{n} all-time' },
  thisRun: { zh: '這一局', en: 'this run' },
  earlier: { zh: '更早', en: 'earlier' },
  combo: { zh: '連擊 {n}', en: 'combo {n}' },
  daily: { zh: '每日關卡', en: 'Daily run' },
  dailyChip: { zh: '每日', en: 'daily' },
  dailyHint: { zh: '今天大家玩的是同一關（{day}，UTC）', en: 'Everyone gets the same level today ({day}, UTC)' },
  notSaved: { zh: '這個瀏覽器不讓網頁存資料，這局沒有存下來。', en: 'This browser does not let pages save, so this run was not kept.' },
  clear: { zh: '清除我的紀錄', en: 'Clear my scores' },
  confirm: { zh: '再按一次就清除', en: 'Press again to clear' },
  cleared: { zh: '已清除這個遊戲的紀錄。', en: 'Scores for this game cleared.' },
  close: { zh: '關閉', en: 'Close' },
  player: { zh: '玩家', en: 'Player' },
  noName: { zh: '還沒取名字', en: 'No name yet' },
  setName: { zh: '留下名字', en: 'Add your name' },
  changeName: { zh: '改名字', en: 'Change name' },
  nameLabel: { zh: '你的名字（最多 {n} 個字）', en: 'Your name (up to {n} characters)' },
  nameHint: { zh: '名字只存在這台裝置，之後的每一局都會記上；不會傳到任何地方。', en: 'Kept on this device only and written on your next runs; it is never sent anywhere.' },
  save: { zh: '儲存', en: 'Save' },
  cancel: { zh: '取消', en: 'Cancel' },
  removeName: { zh: '不要名字', en: 'Remove name' },
  nameSaved: { zh: '之後的紀錄會記上「{name}」。', en: 'Your next runs will say "{name}".' },
  nameRemoved: { zh: '已拿掉名字，之後的紀錄不記名。', en: 'Name removed; your next runs have no name.' },
  claim: { zh: '也把「{name}」記到這台裝置上 {n} 筆沒有名字的紀錄', en: 'Also put "{name}" on {n} unnamed runs on this device' },
  claimed: { zh: '已把 {n} 筆紀錄記上「{name}」。', en: '{n} runs now say "{name}".' },
  savedAs: { zh: '記在「{name}」名下', en: 'Saved as {name}' },
  todayBest: { zh: '今日最佳', en: 'Today' },
  lastRun: { zh: '上一局', en: 'Last run' },
  mini: { zh: '計分板（這台裝置）', en: 'Scores (this device)' },
  fold: { zh: '收起計分板', en: 'Fold the scores' },
  unfold: { zh: '打開計分板', en: 'Show the scores' },
  bestShort: { zh: '最佳', en: 'Best' },
  open: { zh: '看全部', en: 'All scores' },
  share: shareWords.share,
  ...onlineWords,
};

const CSS = `
.gs-end{margin-top:12px;display:grid;gap:8px;justify-items:center;font:600 13px/1.35 system-ui,sans-serif}
.gs-end:empty{display:none}
.gs-line{margin:0;opacity:.9}
.gs-line b{font-weight:800}
.gs-btn,.gs-daily{font:600 13px/1.2 system-ui,sans-serif;color:inherit;background:transparent;border:1.5px solid currentColor;border-radius:999px;
  padding:7px 12px;cursor:pointer;opacity:.85;touch-action:manipulation}
.gs-btn:hover,.gs-daily:hover{opacity:1}
.gs-daily{display:inline-flex;align-items:center;gap:7px}
.gs-daily::before{content:"";width:12px;height:12px;border-radius:3px;border:1.5px solid currentColor;box-sizing:border-box}
.gs-daily[aria-pressed="true"]{opacity:1}
.gs-daily[aria-pressed="true"]::before{background:currentColor;box-shadow:inset 0 0 0 2px rgba(255,255,255,.85)}
.gs-dwrap{display:grid;gap:4px;justify-items:center;margin-top:10px;font:500 12px/1.35 system-ui,sans-serif}
.gs-dwrap[hidden]{display:none}
.gs-dwrap p{margin:0;opacity:.8}
.gs-dwrap p[hidden]{display:none}
.gs-dlg{width:min(360px,calc(100vw - 24px));max-height:calc(100dvh - 24px);box-sizing:border-box;margin:auto;padding:16px;border:0;border-radius:16px;
  background:rgba(18,20,26,.96);color:#fff;font:500 14px/1.4 system-ui,sans-serif;box-shadow:0 10px 40px rgba(0,0,0,.45);overflow:auto}
.gs-dlg::backdrop{background:rgba(10,12,18,.45)}
.gs-dlg h2{margin:0 36px 4px 0;font-size:18px;font-weight:800}
.gs-best{margin:0 0 12px;opacity:.85}
.gs-x{position:absolute;top:10px;right:10px;width:32px;height:32px;border:0;border-radius:50%;background:transparent;color:#fff;font:400 22px/32px system-ui;cursor:pointer}
.gs-tabs{display:flex;gap:6px;margin-bottom:10px}
.gs-tab{flex:1;padding:8px 10px;border:0;border-radius:999px;background:rgba(255,255,255,.12);color:#fff;font:700 14px/1.2 system-ui,sans-serif;cursor:pointer}
.gs-tab[aria-selected="true"]{background:#fff;color:#14161c}
.gs-pane[hidden]{display:none}
.gs-pane:focus-visible{outline:2px solid #ffd166;outline-offset:2px;border-radius:8px}
.gs-sub{margin:0 0 6px;font-size:12px;opacity:.7}
.gs-list{list-style:none;margin:0;padding:0;display:grid;gap:4px}
.gs-list li{display:grid;grid-template-columns:2em 1fr;column-gap:8px;align-items:baseline;padding:6px 10px;border-radius:10px;background:rgba(255,255,255,.07)}
.gs-list li.gs-me{background:rgba(255,209,102,.22);box-shadow:inset 0 0 0 1.5px #ffd166}
.gs-rank{font-weight:800;opacity:.75;font-variant-numeric:tabular-nums}
.gs-val{font-weight:800;font-variant-numeric:tabular-nums}
.gs-meta{grid-column:2;font-size:12px;opacity:.75}
.gs-chip{display:inline-block;margin-left:2px;padding:0 7px;border-radius:999px;background:#ffd166;color:#14161c;font-size:11px;font-weight:800;line-height:1.6}
.gs-empty{margin:6px 0;opacity:.8}
.gs-note{margin:12px 0 8px;font-size:12px;opacity:.7}
.gs-clear{padding:7px 12px;border:1.5px solid rgba(255,255,255,.4);border-radius:999px;background:transparent;color:#fff;font:600 12px/1.2 system-ui,sans-serif;cursor:pointer}
.gs-clear.gs-arm{border-color:#ff8a7a;color:#ffb3a8}
.gs-said{margin:8px 0 0;font-size:12px;color:#b8f0c8}
.gs-said:empty{display:none}
.gs-btns{display:flex;flex-wrap:wrap;gap:8px;justify-content:center}
.gs-who{margin:0 0 12px;padding:8px 10px;border-radius:10px;background:rgba(255,255,255,.07);display:flex;flex-wrap:wrap;align-items:center;gap:6px 10px}
.gs-who b{font-weight:800;overflow-wrap:anywhere}
.gs-link{padding:4px 10px;border:1.5px solid rgba(255,255,255,.4);border-radius:999px;background:transparent;color:#fff;font:600 12px/1.2 system-ui,sans-serif;cursor:pointer}
.gs-form{margin:0 0 12px;display:grid;gap:6px}
.gs-form label{font-size:13px;font-weight:700}
.gs-form input{box-sizing:border-box;width:100%;padding:8px 10px;border:1.5px solid rgba(255,255,255,.4);border-radius:10px;background:rgba(255,255,255,.08);color:#fff;font:600 16px/1.3 system-ui,sans-serif}
.gs-form input:focus{outline:2px solid #ffd166;outline-offset:1px}
.gs-row2{display:flex;flex-wrap:wrap;gap:6px}
.gs-form .gs-ok{background:#fff;color:#14161c;border-color:#fff}
.gs-hint{margin:0;font-size:12px;opacity:.7}
.gs-meta .gs-n{font-weight:700}
.gs-mini{position:fixed;z-index:2147482990;box-sizing:border-box;width:190px;padding:8px 10px 9px;border-radius:14px;background:rgba(18,20,26,.62);color:#fff;
  font:500 12px/1.35 system-ui,sans-serif;box-shadow:0 2px 12px rgba(0,0,0,.25);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px)}
.gs-mini[hidden]{display:none}
.gs-mini-h{display:flex;align-items:center;gap:6px;margin-bottom:4px}
.gs-mini-h b{flex:1;min-width:0;font-size:12px;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.gs-mini-tog{flex:none;width:24px;height:24px;border:0;border-radius:50%;background:rgba(255,255,255,.14);color:#fff;font:700 14px/24px system-ui;cursor:pointer;padding:0}
.gs-mini dl{margin:0;display:grid;grid-template-columns:auto minmax(0,1fr);gap:2px 8px}
.gs-mini dt{opacity:.72}
.gs-mini dd{margin:0;font-weight:800;text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.gs-mini .gs-row2{margin-top:7px}
.gs-mini .gs-link{padding:3px 9px;font-size:11px}
.gs-mini.gs-fold{width:auto;padding:0;border-radius:999px}
.gs-pill{display:inline-flex;align-items:center;gap:6px;padding:7px 12px;border:0;border-radius:999px;background:transparent;color:#fff;font:700 12px/1.2 system-ui,sans-serif;cursor:pointer;
  font-variant-numeric:tabular-nums;touch-action:manipulation}
.gs-pill span{opacity:.75;font-weight:600}
.gs-btn.gs-share{background:#ffd166;border-color:#ffd166;color:#14161c;opacity:1}
.gs-btn[hidden]{display:none}
.gs-online{margin:0 0 10px;display:grid;gap:8px}
.gs-online p{margin:0}
.gs-switch{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 10px;border-radius:10px;background:rgba(255,255,255,.07)}
.gs-list li .gs-nick{font-weight:700}
.gs-btn:focus-visible,.gs-daily:focus-visible,.gs-x:focus-visible,.gs-tab:focus-visible,.gs-clear:focus-visible,.gs-link:focus-visible,.gs-mini-tog:focus-visible,.gs-pill:focus-visible{outline:3px solid #ffd166;outline-offset:2px}
@media (prefers-reduced-transparency:reduce){.gs-mini{background:rgba(18,20,26,.92)}}
`;
const POINTER = ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'touchstart', 'touchend', 'click', 'dblclick', 'wheel', 'contextmenu'];
const KEYS = ['keydown', 'keyup', 'keypress'];

const store = () => { try { return window.localStorage; } catch { return null; } };   // a blocked frame throws on access

function mount() {
  const script = document.querySelector('script[src*="shared/scoreboard.js"]');
  const base = script?.dataset.game ?? '', modes = modesOf(base);
  let slug = base, config = configOf(slug), label = '';
  if (!config) return;
  const anyDaily = modes.some(m => configOf(m).daily);
  const followDoc = script.dataset.lang === 'doc';
  const lang = () => {
    if (followDoc) return /^zh/i.test(document.documentElement.lang) ? 'zh' : 'en';
    let saved = null;
    try { saved = localStorage.getItem('site-lang'); } catch { /* blocked */ }
    return pickLang(location.search, saved, navigator.language);
  };
  const t = (key, vars = {}) => words[key][lang()].replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
  const make = (tag, attrs = {}, ...kids) => {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) if (v != null && v !== false) node.setAttribute(k, v === true ? '' : v);
    node.append(...kids.filter(k => k != null && k !== ''));
    return node;
  };
  // pointer and touch never reach the game; keys: all of them inside the panel, only the activation keys on the card controls
  const isolate = (node, allKeys = false) => {
    for (const type of POINTER) node.addEventListener(type, e => e.stopPropagation());
    for (const type of KEYS) node.addEventListener(type, e => { if (allKeys || ownKey(e.key)) e.stopPropagation(); });
    return node;
  };
  const style = make('style');
  style.textContent = CSS;
  document.head.append(style);

  // an older per-game best, carried in once so a returning player keeps it
  if (script.dataset.legacy) {
    let raw = null;
    try { raw = localStorage.getItem(script.dataset.legacy); } catch { /* blocked */ }
    if (raw) {
      let legacy = { score: Number(raw) };
      try { const j = JSON.parse(raw); if (j && typeof j === 'object') legacy = { score: Number(j.s), time: j.t == null ? undefined : Number(j.t) }; } catch { /* a plain number */ }
      if (Number.isFinite(legacy.score)) importLegacy(store(), slug, legacy);
    }
  }

  let dailyOn = false, lastRun = null, lastResult = null, lastOnline = null;
  // the online board: null (no request of any kind) until leaderboard-config.js is filled in
  const online = createOnline({ storage: store() });
  online?.prepare(slug);

  /* ---------- the daily switch ---------- */
  const dailySwitches = [];
  function dailySwitch() {
    const button = make('button', { type: 'button', class: 'gs-daily', 'aria-pressed': String(dailyOn) });
    const hint = make('p', { hidden: !dailyOn });
    button.addEventListener('click', () => { dailyOn = !dailyOn; paintSwitches(); });
    const wrap = isolate(make('div', { class: 'gs-dwrap' }, button, hint));
    dailySwitches.push({ button, hint, wrap });
    return wrap;
  }
  function paintSwitches() {
    for (const { button, hint, wrap } of dailySwitches) {
      wrap.hidden = !config.daily;
      button.textContent = t('daily');
      button.setAttribute('aria-pressed', String(dailyOn));
      hint.textContent = t('dailyHint', { day: dayKey() });
      hint.hidden = !dailyOn;
    }
  }
  if (anyDaily) for (const spot of document.querySelectorAll('[data-daily]')) spot.append(dailySwitch());

  /* ---------- the line on the end card ---------- */
  const endBlocks = [...document.querySelectorAll('[data-scores]')].map(card => {
    const line = make('div', { 'aria-live': 'polite' });
    const open = make('button', { type: 'button', class: 'gs-btn', 'aria-haspopup': 'dialog' });
    open.addEventListener('click', () => openPanel('today', open));
    const name = make('button', { type: 'button', class: 'gs-btn', 'aria-haspopup': 'dialog' });
    name.addEventListener('click', () => openPanel('today', name, true));
    const share = make('button', { type: 'button', class: 'gs-btn gs-share', 'aria-haspopup': 'dialog', hidden: true });
    share.addEventListener('click', () => shareRun(share));
    const block = isolate(make('div', { class: 'gs-end' }, line, make('div', { class: 'gs-btns' }, share, open, name), anyDaily ? dailySwitch() : null));
    const row = [...card.children].find(n => n.classList?.contains('gp-row'));   // above the promo links
    card.insertBefore(block, row ?? null);
    return { line, open, name, share };
  });
  function shareRun(from) {
    if (!lastResult) return;
    const r = lastResult, o = lastOnline?.ok ? lastOnline : null;
    openShare({ slug, entry: r.entry, rankToday: r.rankToday, rankAll: r.rankAll, newBest: r.newBest, onlineRank: o?.rank ?? 0, nickname: o?.nickname ?? online?.nickname ?? null }, lang(), from);
  }
  /** The online line under the run's place: sending…, the online rank and nickname, or why it did not go. */
  function onlineLine() {
    if (!online || !lastResult || !lastOnline) return '';
    if (lastOnline.pending) return make('p', { class: 'gs-line' }, t('sending'));
    if (lastOnline.ok) return make('p', { class: 'gs-line' }, make('b', {}, t('sent', { n: lastOnline.rank ?? '?', name: lastOnline.nickname?.[lang()] ?? '' })));
    if (lastOnline.reason === 'off' || lastOnline.reason === 'no-token') return '';
    return make('p', { class: 'gs-line' }, t(lastOnline.reason === 'closed' ? 'closed' : 'notSent'));
  }
  function paintEnd() {
    // the game's own card already shows the score and its best; this line adds where the run landed on the board
    const r = lastResult;
    const who = loadName(store());
    for (const { line, open, name, share } of endBlocks) {
      const parts = [r?.entry.daily ? t('daily') : '', r?.rankToday ? t('rankToday', { n: r.rankToday }) : '', r?.rankAll ? t('rankAll', { n: r.rankAll }) : ''].filter(Boolean);
      line.replaceChildren(parts.length ? make('p', { class: 'gs-line' }, make('b', {}, parts.join(' · '))) : '',
        r?.entry.n ? make('p', { class: 'gs-line' }, t('savedAs', { name: r.entry.n })) : '',
        r && !r.saved ? make('p', { class: 'gs-line' }, t('notSaved')) : '', onlineLine());
      open.textContent = t('scores');
      name.textContent = t(who ? 'changeName' : 'setName');
      share.textContent = t('share');
      share.hidden = !r;
    }
    if (anyDaily) paintSwitches();
    paintMini();
  }

  /* ---------- the side board beside the game ---------- */
  // data-board-pill adds screens where the game's own controls need the room (e.g. touch sticks on the left): the board is the pill there too
  const narrow = matchMedia(['(max-width: 640px)', script.dataset.boardPill].filter(Boolean).join(', '));
  const corner = ['tl', 'tr', 'bl', 'br'].includes(script.dataset.board) ? script.dataset.board : 'bl';
  const bx = Math.max(0, Number(script.dataset.boardX) || 0), by = Math.max(0, Number(script.dataset.boardY) || 0);
  const mini = isolate(make('section', { class: 'gs-mini' }));
  let folded = null;   // the player's own choice; until there is one: folded on a phone, open on a wide screen
  try { const f = localStorage.getItem('gamescores.mini'); if (f === 'open' || f === 'folded') folded = f === 'folded'; } catch { /* blocked */ }
  const isFolded = () => folded ?? narrow.matches;
  function placeMini() {
    for (const side of ['top', 'bottom', 'left', 'right']) mini.style[side] = '';
    const [v, h, dx, dy] = narrow.matches ? ['top', 'left', 0, 92] : [corner[0] === 't' ? 'top' : 'bottom', corner[1] === 'l' ? 'left' : 'right', bx, by];
    mini.style[v] = `calc(${10 + dy}px + env(safe-area-inset-${v}))`;
    mini.style[h] = `calc(${10 + dx}px + env(safe-area-inset-${h}))`;
  }
  function paintMini() {
    const board = load(store(), slug), best = bestOf(board), today = todayOf(board)[0], last = recentOf(board)[0] ?? lastResult?.entry, who = loadName(store());
    const fmt = e => (e ? formatScore(config, e, lang()) : '—');
    mini.setAttribute('aria-label', t('mini'));
    mini.classList.toggle('gs-fold', isFolded());
    if (isFolded()) {
      const pill = make('button', { type: 'button', class: 'gs-pill', 'aria-expanded': 'false', 'aria-label': `${t('unfold')} · ${t('bestShort')} ${fmt(best)}` },
        make('span', {}, t('bestShort')), fmt(best));
      pill.addEventListener('click', () => setFold(false));
      mini.replaceChildren(pill);
      return;
    }
    const tog = make('button', { type: 'button', class: 'gs-mini-tog', 'aria-expanded': 'true', 'aria-label': t('fold'), title: t('fold') }, '–');
    tog.addEventListener('click', () => setFold(true));
    const all = make('button', { type: 'button', class: 'gs-link', 'aria-haspopup': 'dialog' }, t('open'));
    all.addEventListener('click', () => openPanel('today', all));
    const nameBtn = make('button', { type: 'button', class: 'gs-link', 'aria-haspopup': 'dialog' }, t(who ? 'changeName' : 'setName'));
    nameBtn.addEventListener('click', () => openPanel('today', nameBtn, true));
    mini.replaceChildren(
      make('div', { class: 'gs-mini-h' }, make('b', {}, label ? `${t('mini')} · ${label}` : t('mini')), tog),
      make('dl', {},
        make('dt', {}, t('player')), make('dd', {}, who || t('noName')),
        make('dt', {}, t('best')), make('dd', {}, fmt(best)),
        make('dt', {}, t('todayBest')), make('dd', {}, fmt(today)),
        make('dt', {}, t('lastRun')), make('dd', {}, fmt(last))),
      make('div', { class: 'gs-row2' }, all, nameBtn));
  }
  function setFold(value) {
    folded = value;
    try { localStorage.setItem('gamescores.mini', value ? 'folded' : 'open'); } catch { /* blocked: this visit only */ }
    paintMini();
    mini.querySelector('button')?.focus();
  }
  placeMini();
  narrow.addEventListener?.('change', () => { placeMini(); paintMini(); });
  document.body.append(mini);
  // on a phone the pill steps aside while the game's own pause or end card is up (that card has its own scores button)
  const cards = [...document.querySelectorAll('[data-promo], [data-scores]')];
  const showing = node => {
    if (!node.getClientRects().length) return false;
    for (let n = node; n && n !== document.body; n = n.parentElement) {
      const cs = getComputedStyle(n);
      if (cs.visibility === 'hidden' || Number(cs.opacity) < 0.05) return false;
    }
    return true;
  };
  if (cards.length) setInterval(() => { mini.hidden = narrow.matches && cards.some(showing); }, 500);

  /* ---------- the panel ---------- */
  let dialog = null, tab = 'today', opener = null, armed = 0, editing = false;
  function openPanel(which = 'today', from = document.activeElement, editName = false) {
    tab = which === 'all' ? 'all' : 'today';
    editing = editName;
    opener = from?.closest?.('#gp-panel') ? document.querySelector('.gp-btn') : from;   // the corner menu closes itself: come back to its button
    if (!dialog) {
      dialog = isolate(make('dialog', { class: 'gs-dlg', 'aria-labelledby': 'gs-h' }), true);
      dialog.addEventListener('close', () => { armed = 0; editing = false; if (opener?.isConnected) opener.focus({ preventScroll: true }); });
      dialog.addEventListener('click', e => {   // a tap on the backdrop (outside the box) closes it
        const r = dialog.getBoundingClientRect();
        if (e.target === dialog && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) dialog.close();
      });
      document.body.append(dialog);
    }
    paintPanel();
    if (!dialog.open) dialog.showModal();
    (editing ? dialog.querySelector('#gs-name-in') : dialog.querySelector('.gs-tab[aria-selected="true"]'))?.focus();
  }
  /** The player line at the top of the panel: the name and a button to change it, or the little form. */
  function whoBlock() {
    const who = loadName(store());
    if (!editing) {
      const change = make('button', { type: 'button', class: 'gs-link' }, t(who ? 'changeName' : 'setName'));
      change.addEventListener('click', () => { editing = true; paintPanel(); dialog.querySelector('#gs-name-in')?.focus(); });
      const unnamed = who ? countUnnamed(store()) : 0;
      const claim = unnamed ? make('button', { type: 'button', class: 'gs-link' }, t('claim', { name: who, n: unnamed })) : null;
      claim?.addEventListener('click', () => {
        const n = claimRuns(store(), who);
        paintPanel(t('claimed', { n, name: who })); paintEnd();
        dialog.querySelector('.gs-who .gs-link')?.focus();
      });
      return make('div', { class: 'gs-who' }, `${t('player')} `, who ? make('b', {}, who) : make('span', {}, t('noName')), change, claim);
    }
    const input = make('input', { id: 'gs-name-in', type: 'text', maxlength: String(NAME_MAX * 2), autocomplete: 'nickname', enterkeyhint: 'done', spellcheck: 'false', 'aria-describedby': 'gs-name-hint' });
    input.value = who;
    const ok = make('button', { type: 'submit', class: 'gs-link gs-ok' }, t('save'));
    const cancel = make('button', { type: 'button', class: 'gs-link' }, t('cancel'));
    const remove = who ? make('button', { type: 'button', class: 'gs-link' }, t('removeName')) : null;
    const form = make('form', { class: 'gs-form' }, make('label', { for: 'gs-name-in' }, t('nameLabel', { n: NAME_MAX })), input,
      make('p', { class: 'gs-hint', id: 'gs-name-hint' }, t('nameHint')), make('div', { class: 'gs-row2' }, ok, cancel, remove));
    const done = text => {
      const name = saveName(store(), text);
      editing = false;
      paintPanel(name === null ? t('notSaved') : name ? t('nameSaved', { name }) : t('nameRemoved')); paintEnd();
      dialog.querySelector('.gs-who .gs-link')?.focus();
    };
    form.addEventListener('submit', e => { e.preventDefault(); done(input.value); });
    cancel.addEventListener('click', () => { editing = false; paintPanel(); dialog.querySelector('.gs-who .gs-link')?.focus(); });
    remove?.addEventListener('click', () => done(''));
    return form;
  }
  function entryRow(e, rank, mode) {
    const me = lastResult && e.at === lastResult.entry.at && e.s === lastResult.entry.s;
    const when = e.at === 0 ? t('earlier') : new Date(e.at).toLocaleString(lang() === 'zh' ? 'zh-TW' : 'en-GB',
      mode === 'today' ? { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' } : { year: 'numeric', month: '2-digit', day: '2-digit' });
    const meta = [when];
    const who = e.n ? make('span', { class: 'gs-n' }, e.n) : null;
    if (e.x?.combo) meta.push(t('combo', { n: e.x.combo }));
    // the ' ' between the parts is not drawn (white space between grid items), but keeps the row's text apart: "1 8,285 …", not "18,285…"
    return make('li', { class: me ? 'gs-me' : null, 'aria-current': me ? 'true' : null },
      make('span', { class: 'gs-rank' }, String(rank)), ' ',
      make('span', { class: 'gs-val' }, formatScore(config, e, lang())), ' ',
      make('span', { class: 'gs-meta' }, who, who ? ' · ' : '', meta.join(' · '), e.daily ? ' ' : null, e.daily ? make('span', { class: 'gs-chip' }, t('dailyChip')) : null,
        me ? ' ' : null, me ? make('span', { class: 'gs-chip' }, t('thisRun')) : null));
  }
  /* the Online tab: today's best run per device from the Worker, read when the tab opens (cached there for a minute) */
  let onlineBoard = { slug: '', state: 'idle', data: null };
  function loadOnline(force = false) {
    if (!online || (!force && onlineBoard.slug === slug && (onlineBoard.state === 'loading' || onlineBoard.state === 'done'))) return;
    const want = slug;
    onlineBoard = { slug: want, state: 'loading', data: null };
    online.top(want).then(data => {
      if (onlineBoard.slug !== want) return;
      onlineBoard = { slug: want, state: data ? 'done' : 'failed', data };
      if (dialog?.open && tab === 'online') paintPanel();
    });
  }
  function onlinePane() {
    const k = 'online', nick = lastOnline?.nickname ?? online.nickname, me = lastOnline?.ok ? lastResult?.entry : null;
    const toggle = make('button', { type: 'button', class: 'gs-link', role: 'switch', 'aria-checked': String(online.uploading) }, t(online.uploading ? 'uploadOn' : 'uploadOff'));
    toggle.addEventListener('click', () => { online.setUploading(!online.uploading); if (online.uploading) online.prepare(slug, true); paintPanel(); dialog.querySelector('.gs-switch .gs-link')?.focus(); });
    let body;
    if (onlineBoard.slug !== slug || onlineBoard.state === 'loading' || onlineBoard.state === 'idle') body = make('p', { class: 'gs-empty' }, t('loading'));
    else if (onlineBoard.state === 'failed') {
      const retry = make('button', { type: 'button', class: 'gs-link' }, t('retry'));
      retry.addEventListener('click', () => { loadOnline(true); paintPanel(); });
      body = make('div', { class: 'gs-online' }, make('p', { class: 'gs-empty' }, t('failed')), make('div', {}, retry));
    } else if (!onlineBoard.data.entries.length) body = make('p', { class: 'gs-empty' }, t('emptyOnline'));
    else body = make('ol', { class: 'gs-list' }, ...onlineBoard.data.entries.map(e => {
      const mine = !!(me && nick && e.nickname.zh === nick.zh && e.score === me.s);
      const shown = formatScore(config, { s: e.score, t: e.time }, lang());
      return make('li', { class: mine ? 'gs-me' : null, 'aria-current': mine ? 'true' : null },
        make('span', { class: 'gs-rank' }, String(e.rank)), ' ',
        make('span', { class: 'gs-val' }, shown), ' ',
        make('span', { class: 'gs-meta' }, make('span', { class: 'gs-nick' }, e.nickname[lang()]), e.daily ? ' ' : null, e.daily ? make('span', { class: 'gs-chip' }, t('dailyChip')) : null));
    }));
    return make('div', { role: 'tabpanel', class: 'gs-pane', id: `gs-pane-${k}`, 'aria-labelledby': `gs-tab-${k}`, tabindex: '0', hidden: k !== tab },
      make('p', { class: 'gs-sub' }, t('onlineToday', { day: onlineBoard.data?.day ?? dayKey() })),
      make('div', { class: 'gs-online' },
        make('p', {}, nick ? t('you', { name: nick[lang()] }) : t('youNot')),
        make('div', { class: 'gs-switch' }, make('span', {}, t('upload')), toggle)),
      body,
      make('p', { class: 'gs-note' }, t('privacy')));
  }
  function paintPanel(said = '') {
    const board = load(store(), slug), best = bestOf(board), today = todayOf(board);
    const tabs = (online ? ['today', 'all', 'online'] : ['today', 'all']).map(k => {
      const b = make('button', { type: 'button', role: 'tab', class: 'gs-tab', id: `gs-tab-${k}`, 'aria-controls': `gs-pane-${k}`, 'aria-selected': String(k === tab), tabindex: k === tab ? '0' : '-1' }, t(k));
      b.addEventListener('click', () => { tab = k; if (k === 'online') loadOnline(); paintPanel(); dialog.querySelector(`#gs-tab-${k}`).focus(); });
      return b;
    });
    const list = make('div', { role: 'tablist', class: 'gs-tabs', 'aria-label': t('scores') }, ...tabs);
    list.addEventListener('keydown', e => {
      const keys = { ArrowLeft: -1, ArrowRight: 1, Home: -9, End: 9 }, order = online ? ['today', 'all', 'online'] : ['today', 'all'];
      if (!(e.key in keys)) return;
      e.preventDefault();
      tab = order[Math.max(0, Math.min(order.length - 1, order.indexOf(tab) + keys[e.key]))];
      if (tab === 'online') loadOnline();
      paintPanel(); dialog.querySelector(`#gs-tab-${tab}`).focus();
    });
    const pane = (k, entries, empty, sub) => make('div', { role: 'tabpanel', class: 'gs-pane', id: `gs-pane-${k}`, 'aria-labelledby': `gs-tab-${k}`, tabindex: '0', hidden: k !== tab },
      sub ? make('p', { class: 'gs-sub' }, sub) : null,
      entries.length ? make('ol', { class: 'gs-list' }, ...entries.map((e, i) => entryRow(e, i + 1, k))) : make('p', { class: 'gs-empty' }, t(empty)));
    const close = make('button', { type: 'button', class: 'gs-x', 'aria-label': t('close') }, '×');
    close.addEventListener('click', () => dialog.close());
    const wipe = make('button', { type: 'button', class: armed ? 'gs-clear gs-arm' : 'gs-clear' }, t(armed ? 'confirm' : 'clear'));
    wipe.addEventListener('click', () => {
      if (!armed) { armed = setTimeout(() => { armed = 0; if (dialog?.open) paintPanel(); }, 4000); paintPanel(); dialog.querySelector('.gs-clear').focus(); return; }
      clearTimeout(armed); armed = 0;
      clear(store(), slug); lastResult = null;
      if (script.dataset.legacy && slug === base) try { localStorage.removeItem(script.dataset.legacy); } catch { /* blocked */ }   // the game's own older best too
      paintPanel(t('cleared')); paintEnd(); dialog.querySelector('.gs-clear').focus();
    });
    dialog.replaceChildren(
      make('h2', { id: 'gs-h' }, label ? `${t('scores')} · ${label}` : t('scores')),
      make('p', { class: 'gs-best' }, `${t('best')} `, best ? make('b', {}, formatScore(config, best, lang())) : '—'),
      close, whoBlock(), list,
      pane('today', today, 'emptyToday', `${dayKey()} (UTC)`),
      pane('all', board.all, 'emptyAll', ''),
      online ? onlinePane() : null,
      make('p', { class: 'gs-note' }, `${t(online ? 'deviceTabs' : 'device')} · ${t('utc')}`),
      wipe,
      make('p', { class: 'gs-said', role: 'status' }, said));
  }

  addMenuItem({ label: () => t('scores'), onSelect: () => openPanel('today', document.activeElement) });
  if (followDoc) new MutationObserver(() => { paintEnd(); if (dialog?.open) paintPanel(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
  paintEnd();

  window.GameScores = Object.freeze({
    get slug() { return slug; },
    get daily() { return config.daily && dailyOn; },
    /** At the start of each round: { daily, seed, random } — random draws today's level when the daily switch is on. */
    round() {
      const daily = config.daily && dailyOn, seed = daily ? dailySeed(slug) : null;
      lastRun = { daily };
      online?.prepare(slug, true);   // a fresh start token for the online board (no request when it is off)
      return { daily, seed, random: daily ? mulberry32(seed) : Math.random };
    },
    /** Once per finished round: { score, time?, combo?, daily? }. Returns the place it took (see scores.js record) or null. */
    record(run) {
      const daily = run?.daily ?? lastRun?.daily ?? false;
      lastResult = recordRun(store(), slug, { ...run, daily: config.daily && daily === true, name: loadName(store()) || undefined });
      lastRun = null;
      lastOnline = null;
      // saved on this device first; then, if the online board is on, sent there too (the game never waits for it)
      if (online && lastResult && online.uploading) {
        const sent = lastResult, e = sent.entry;
        lastOnline = { pending: true };
        online.submit({ game: slug, score: e.s, time: e.t, daily: !!e.daily }).then(res => {
          if (lastResult !== sent) return;
          lastOnline = res;
          if (res.ok && onlineBoard.slug === slug) onlineBoard = { slug: '', state: 'idle', data: null };   // read again next time
          paintEnd();
          if (dialog?.open && tab === 'online') { loadOnline(); paintPanel(); }
        });
      }
      paintEnd();
      return lastResult;
    },
    open: which => openPanel(which, document.activeElement),
    /** A game with modes picks the board in use: its own slug or a GAMES row with `of` pointing at it; label names it in the panel. */
    mode(m, name = '') {
      if (!modes.includes(m)) return slug;
      if (m !== slug) { lastResult = null; lastOnline = null; }
      slug = m; config = configOf(m); label = name;
      online?.prepare(slug);
      paintEnd(); if (dialog?.open) paintPanel();
      return slug;
    },
  });
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount, { once: true }); else mount();
}
