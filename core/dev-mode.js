// 開發者模式旗標：存在 localStorage，給其他模組讀（例如 core/site.js 的文章篩選、layout/chapters.js 的隱藏手勢）。
// 同一個旗標決定看的人是哪一種身分：'developer'（開發者）或 'visitor'（一般瀏覽者）。
// 切換時在 window 上發 'viewer-change' 事件（detail 是新身分）；別的分頁切換時也會跟著發（storage 事件）。
// 關掉所有分頁再開網站會回到 visitor（心跳，見下方 heartbeat／expireIfStale）。
// 拿不到 localStorage（例如某些測試環境、被擋的 iframe）就當作沒開；沒有 window（node --test）就只在模組裡發事件。
const DEV_MODE_KEY = 'dev-mode';
export const VIEWER_EVENT = 'viewer-change';
const target = globalThis.window ?? new EventTarget();

/** 目前是不是開發者模式；讀不到或值不是 '1' 都算 false。 */
export function isDevMode() {
  try { return localStorage.getItem(DEV_MODE_KEY) === '1'; } catch { return false; }
}

/** 目前的身分：'developer' 或 'visitor'。 */
export const getViewer = () => isDevMode() ? 'developer' : 'visitor';

// <html data-viewer="developer|visitor">：CSS 用它藏「只有開發者看的標記」（.dev-only）與「只有訪客看的替代文字」（.visitor-only），見 layout/chapters.css。
const mark = viewer => { if (globalThis.document) document.documentElement.dataset.viewer = viewer; };
const emit = viewer => { mark(viewer); target.dispatchEvent(new CustomEvent(VIEWER_EVENT, { detail: viewer })); };

/** 設定開發者模式（on 是布林），回傳設定後的狀態；身分有變才發事件。存不了就只回傳狀態，這次先不記住。 */
export function setDevMode(on) {
  const next = Boolean(on);
  const before = isDevMode();
  try { localStorage.setItem(DEV_MODE_KEY, next ? '1' : '0'); } catch { /* 存不了就算了 */ }
  if (next) heartbeat();   // 剛打開就算一次心跳，不用等下一輪
  if (next !== before) emit(next ? 'developer' : 'visitor');
  return next;
}

/** 開關目前的狀態，回傳切換後的狀態。 */
export const toggleDevMode = () => setDevMode(!isDevMode());

/** 身分改變時呼叫 fn(新身分)；回傳取消訂閱的函式。 */
export function onViewerChange(fn) {
  const handler = e => fn(e.detail);
  target.addEventListener(VIEWER_EVENT, handler);
  return () => target.removeEventListener(VIEWER_EVENT, handler);
}

/** 畫「跟身分有關的東西」的唯一寫法：現在先跑一次 fn(身分)，之後每次切換再跑一次；回傳取消函式。
 *  例：viewerRender(v => { node.hidden = v !== 'developer'; }) 就是只有開發者看得到的區塊。 */
export function viewerRender(fn) {
  fn(getViewer());
  return onViewerChange(fn);
}

/* 生命週期：開發者模式跟著「網站還開著」走——換頁、開新分頁都保持，關掉所有分頁再開就回 visitor。
   瀏覽器沒有「最後一個分頁關掉」的事件，所以用心跳：開發者模式下每個開著的頁面定期把時間寫進 'dev-mode-seen'；
   頁面載入時若旗標是開的、但最後心跳太久以前（沒有分頁活著），就當作重開網站，關掉旗標。
   背景分頁的計時器會被節流變慢，所以門檻比間隔寬很多，分頁回到前景時也立刻補寫一次。 */
const SEEN_KEY = 'dev-mode-seen';
export const HEARTBEAT_MS = 3000;    // 開著的頁面多久寫一次心跳
export const STALE_MS = 30 * 60 * 1000; // 最後心跳超過 30 分鐘 = 沒有分頁活著

/** 開發者模式下寫一次心跳（時間可注入方便測試）；沒開就不寫。回傳有沒有寫。 */
export function heartbeat(now = Date.now()) {
  if (!isDevMode()) return false;
  try { localStorage.setItem(SEEN_KEY, String(now)); return true; } catch { return false; }
}

/** 載入時呼叫：旗標開著但心跳過期（或沒有心跳）就關掉旗標，回到 visitor。回傳有沒有關掉。 */
export function expireIfStale(now = Date.now()) {
  if (!isDevMode()) return false;
  let seen = NaN;
  try { seen = Number(localStorage.getItem(SEEN_KEY)); } catch { /* 讀不到就當過期 */ }
  if (seen && now - seen <= STALE_MS) return false;
  setDevMode(false);
  return true;
}

/* 網址後門：?dev=1 進入、?dev=0 離開（手勢以外的可靠入口）。載入時先處理（在 expireIfStale 之前），再把 dev 參數從網址拿掉，
   其他參數（例如 ?lang=）和 #hash 留著。這時其他模組還沒訂閱 viewer-change，所以不會觸發 core/site.js 的重載。 */
/** 從 search 字串讀出 dev 參數：'1' → true，'0' → false，沒有或其他值 → null（不處理）。 */
export function devParam(search) {
  const v = new URLSearchParams(search).get('dev');
  return v === '1' ? true : v === '0' ? false : null;
}
/** 回傳拿掉 dev 參數後的網址（保留其他參數與 hash）。 */
export function withoutDevParam(href) {
  const u = new URL(href);
  u.searchParams.delete('dev');
  return u.href;
}

if (globalThis.window) {
  const fromUrl = devParam(location.search);
  if (fromUrl !== null) {
    setDevMode(fromUrl);
    try { history.replaceState(history.state, '', withoutDevParam(location.href)); } catch { /* 換不了網址也沒關係 */ }
  }
  // 別的分頁切換：storage 事件只在「其他」分頁觸發，轉成同一個 viewer-change。
  target.addEventListener('storage', e => {
    if (e.key === DEV_MODE_KEY) emit(e.newValue === '1' ? 'developer' : 'visitor');
  });
  expireIfStale();   // 在任何頁面讀身分之前（這個模組載入時）先判斷是不是重開網站
  heartbeat();
  setInterval(() => heartbeat(), HEARTBEAT_MS);
  target.addEventListener('pagehide', () => heartbeat());
  document.addEventListener('visibilitychange', () => heartbeat());
  mark(getViewer());
}
