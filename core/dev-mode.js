// 開發者模式旗標：存在 localStorage，給其他模組讀（例如 core/posts.js 的篩選、layout/chapters.js 的隱藏手勢）。
// 不碰畫面，只讀寫一個鍵；拿不到 localStorage（例如某些測試環境、被擋的 iframe）就當作沒開。
const DEV_MODE_KEY = 'dev-mode';

/** 目前是不是開發者模式；讀不到或值不是 '1' 都算 false。 */
export function isDevMode() {
  try { return localStorage.getItem(DEV_MODE_KEY) === '1'; } catch { return false; }
}

/** 設定開發者模式（on 是布林），回傳設定後的狀態。存不了就只回傳狀態，這次先不記住。 */
export function setDevMode(on) {
  const next = Boolean(on);
  try { localStorage.setItem(DEV_MODE_KEY, next ? '1' : '0'); } catch { /* 存不了就算了 */ }
  return next;
}

/** 開關目前的狀態，回傳切換後的狀態。 */
export const toggleDevMode = () => setDevMode(!isDevMode());
