// The scoreboard panel every score game loads (no libraries, no innerHTML, no network requests; the logic is in scores.js).
//
// Include it after promo.js:
//   <script type="module" src="../shared/scoreboard.js" data-game="<slug>" [data-lang="doc"] [data-legacy="<old best key>"]></script>
//   data-game    the game's slug; it must be in GAMES in scores.js
//   data-lang    "doc": follow <html lang> (games with their own language switch); otherwise ?lang=, the site's choice, then the browser
//   data-legacy  the game's older localStorage best, carried into the board once (a number, or JSON { s, t }); "Clear my scores" clears it too
// In the page:
//   data-scores  on the end card: a line with this run's place and the personal best, and a "Scores" button, go in there
//   data-daily   (games with a daily run) where the "Daily run" switch goes, e.g. the title card; the end card gets one as well
// From the game's own script (it runs first, so it always goes through the global, and keeps working if this file fails to load):
//   const round = window.GameScores?.round();        // at the start of each round → { daily, seed, random }; random is Math.random unless
//                                                     // the daily switch is on, then a generator seeded by today's date and the game
//   window.GameScores?.record({ score, time?, combo?, daily: round?.daily })   // once per finished round
//   window.GameScores?.mode?.(slug, label)          // games with modes (GAMES rows with `of: <data-game>`): which board is in use from now on
// The "⋯" corner menu (promo.js) gets a "Scores" button that opens the same panel.
// Only this device keeps the scores, and the panel says so. A later online board would be called from record() below, after the local
// save, through the adapter described at the end of scores.js; there is none now.
import { configOf, modesOf, dailySeed, mulberry32, dayKey, load, record as recordRun, clear, todayOf, bestOf, formatScore, importLegacy } from './scores.js';
import { addMenuItem, pickLang, ownKey } from './promo.js';

export const words = {
  scores: { zh: '計分板', en: 'Scores' },
  today: { zh: '今日', en: 'Today' },
  all: { zh: '歷來', en: 'All-time' },
  device: { zh: '目前只存在這台裝置', en: 'Saved on this device only' },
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
.gs-btn:focus-visible,.gs-daily:focus-visible,.gs-x:focus-visible,.gs-tab:focus-visible,.gs-clear:focus-visible{outline:3px solid #ffd166;outline-offset:2px}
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

  let dailyOn = false, lastRun = null, lastResult = null;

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
    const block = isolate(make('div', { class: 'gs-end' }, line, open, anyDaily ? dailySwitch() : null));
    const row = [...card.children].find(n => n.classList?.contains('gp-row'));   // above the promo links
    card.insertBefore(block, row ?? null);
    return { line, open };
  });
  function paintEnd() {
    // the game's own card already shows the score and its best; this line adds where the run landed on the board
    const r = lastResult;
    for (const { line, open } of endBlocks) {
      const parts = [r?.entry.daily ? t('daily') : '', r?.rankToday ? t('rankToday', { n: r.rankToday }) : '', r?.rankAll ? t('rankAll', { n: r.rankAll }) : ''].filter(Boolean);
      line.replaceChildren(parts.length ? make('p', { class: 'gs-line' }, make('b', {}, parts.join(' · '))) : '', r && !r.saved ? make('p', { class: 'gs-line' }, t('notSaved')) : '');
      open.textContent = t('scores');
    }
    if (anyDaily) paintSwitches();
  }

  /* ---------- the panel ---------- */
  let dialog = null, tab = 'today', opener = null, armed = 0;
  function openPanel(which = 'today', from = document.activeElement) {
    tab = which === 'all' ? 'all' : 'today';
    opener = from?.closest?.('#gp-panel') ? document.querySelector('.gp-btn') : from;   // the corner menu closes itself: come back to its button
    if (!dialog) {
      dialog = isolate(make('dialog', { class: 'gs-dlg', 'aria-labelledby': 'gs-h' }), true);
      dialog.addEventListener('close', () => { armed = 0; if (opener?.isConnected) opener.focus({ preventScroll: true }); });
      dialog.addEventListener('click', e => {   // a tap on the backdrop (outside the box) closes it
        const r = dialog.getBoundingClientRect();
        if (e.target === dialog && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) dialog.close();
      });
      document.body.append(dialog);
    }
    paintPanel();
    if (!dialog.open) dialog.showModal();
    dialog.querySelector('.gs-tab[aria-selected="true"]')?.focus();
  }
  function entryRow(e, rank, mode) {
    const me = lastResult && e.at === lastResult.entry.at && e.s === lastResult.entry.s;
    const when = e.at === 0 ? t('earlier') : new Date(e.at).toLocaleString(lang() === 'zh' ? 'zh-TW' : 'en-GB',
      mode === 'today' ? { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' } : { year: 'numeric', month: '2-digit', day: '2-digit' });
    const meta = [when];
    if (e.x?.combo) meta.push(t('combo', { n: e.x.combo }));
    // the ' ' between the parts is not drawn (white space between grid items), but keeps the row's text apart: "1 8,285 …", not "18,285…"
    return make('li', { class: me ? 'gs-me' : null, 'aria-current': me ? 'true' : null },
      make('span', { class: 'gs-rank' }, String(rank)), ' ',
      make('span', { class: 'gs-val' }, formatScore(config, e, lang())), ' ',
      make('span', { class: 'gs-meta' }, meta.join(' · '), e.daily ? ' ' : null, e.daily ? make('span', { class: 'gs-chip' }, t('dailyChip')) : null,
        me ? ' ' : null, me ? make('span', { class: 'gs-chip' }, t('thisRun')) : null));
  }
  function paintPanel(said = '') {
    const board = load(store(), slug), best = bestOf(board), today = todayOf(board);
    const tabs = ['today', 'all'].map(k => {
      const b = make('button', { type: 'button', role: 'tab', class: 'gs-tab', id: `gs-tab-${k}`, 'aria-controls': `gs-pane-${k}`, 'aria-selected': String(k === tab), tabindex: k === tab ? '0' : '-1' }, t(k));
      b.addEventListener('click', () => { tab = k; paintPanel(); dialog.querySelector(`#gs-tab-${k}`).focus(); });
      return b;
    });
    const list = make('div', { role: 'tablist', class: 'gs-tabs', 'aria-label': t('scores') }, ...tabs);
    list.addEventListener('keydown', e => {
      const keys = { ArrowLeft: -1, ArrowRight: 1, Home: -9, End: 9 };
      if (!(e.key in keys)) return;
      e.preventDefault();
      tab = keys[e.key] < 0 ? 'today' : 'all';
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
      close, list,
      pane('today', today, 'emptyToday', `${dayKey()} (UTC)`),
      pane('all', board.all, 'emptyAll', ''),
      make('p', { class: 'gs-note' }, `${t('device')} · ${t('utc')}`),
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
      return { daily, seed, random: daily ? mulberry32(seed) : Math.random };
    },
    /** Once per finished round: { score, time?, combo?, daily? }. Returns the place it took (see scores.js record) or null. */
    record(run) {
      const daily = run?.daily ?? lastRun?.daily ?? false;
      lastResult = recordRun(store(), slug, { ...run, daily: config.daily && daily === true });
      lastRun = null;
      paintEnd();
      return lastResult;
    },
    open: which => openPanel(which, document.activeElement),
    /** A game with modes picks the board in use: its own slug or a GAMES row with `of` pointing at it; label names it in the panel. */
    mode(m, name = '') {
      if (!modes.includes(m)) return slug;
      if (m !== slug) lastResult = null;
      slug = m; config = configOf(m); label = name;
      paintEnd(); if (dialog?.open) paintPanel();
      return slug;
    },
  });
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount, { once: true }); else mount();
}
