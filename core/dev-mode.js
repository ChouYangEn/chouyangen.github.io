// 開發者模式旗標：存在 localStorage，給其他模組讀（例如 core/site.js 的文章篩選、layout/chapters.js 的隱藏手勢）。
// 同一個旗標決定看的人是哪一種身分：'developer'（開發者）或 'visitor'（一般瀏覽者）。
// 切換時在 window 上發 'viewer-change' 事件（detail 是新身分）；別的分頁切換時也會跟著發（storage 事件）。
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

const emit = viewer => target.dispatchEvent(new CustomEvent(VIEWER_EVENT, { detail: viewer }));

/** 設定開發者模式（on 是布林），回傳設定後的狀態；身分有變才發事件。存不了就只回傳狀態，這次先不記住。 */
export function setDevMode(on) {
  const next = Boolean(on);
  const before = isDevMode();
  try { localStorage.setItem(DEV_MODE_KEY, next ? '1' : '0'); } catch { /* 存不了就算了 */ }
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

// 別的分頁切換：storage 事件只在「其他」分頁觸發，轉成同一個 viewer-change。
if (globalThis.window) target.addEventListener('storage', e => {
  if (e.key === DEV_MODE_KEY) emit(e.newValue === '1' ? 'developer' : 'visitor');
});
