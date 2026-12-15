// 文章圖片的燈箱（layout/lightbox.js 用）：純邏輯，不碰畫面，node --test 測得到。
// 換張（頭尾相接）、按鍵對應、手指左右滑的判斷、「適應視窗／放大」兩種尺寸、哪些圖算文章圖、「第 n / 共 m 張」。

/** 從 i 往前（-1）或往後（+1）走一步；頭尾相接。n 是 0 或不合理時回傳 0。 */
export function stepIndex(i, delta, n) {
  if (!Number.isInteger(n) || n <= 0) return 0;
  const at = Number.isInteger(i) ? i : 0;
  return (((at + delta) % n) + n) % n;
}

/** 燈箱裡的按鍵 → 動作：'prev' | 'next' | 'first' | 'last' | 'close' | null（不處理，交給瀏覽器）。帶 Ctrl／Alt／Meta 的一律不處理。 */
export function keyAction(event) {
  if (!event || event.ctrlKey || event.altKey || event.metaKey) return null;
  switch (event.key) {
    case 'ArrowLeft': case 'Left': return 'prev';
    case 'ArrowRight': case 'Right': return 'next';
    case 'Home': return 'first';
    case 'End': return 'last';
    case 'Escape': case 'Esc': return 'close';
    default: return null;
  }
}

/** 手指滑動的門檻：水平至少這麼多像素、水平是垂直的這麼多倍、整段在這麼多毫秒內。 */
export const SWIPE = { minDx: 48, ratio: 1.5, maxMs: 900 };

/**
 * 一次單指滑動 → 'prev'（往右滑，看上一張）| 'next'（往左滑，看下一張）| null。
 * dx、dy 是結束點減開始點（像素），ms 是經過的時間。太短、太斜、太慢都不算。
 */
export function swipeAction({ dx, dy, ms }, { minDx, ratio, maxMs } = SWIPE) {
  if (![dx, dy, ms].every(Number.isFinite)) return null;
  if (Math.abs(dx) < minDx || Math.abs(dx) < Math.abs(dy) * ratio || ms > maxMs) return null;
  return dx < 0 ? 'next' : 'prev';
}

/** 網址的檔名是不是向量圖（.svg）；問號與 # 後面不算。 */
export const isSvgUrl = url => typeof url === 'string' && /\.svg$/i.test(url.replace(/[?#].*$/, ''));
/** 網址看起來是不是一張圖（常見的點陣圖與 svg）。 */
export const isImageUrl = url => typeof url === 'string' && /\.(svg|webp|png|jpe?g|gif|avif)$/i.test(url.replace(/[?#].*$/, ''));

/**
 * 正文裡一張圖外面包著連結時，那個連結是不是「點了看大圖」：連到圖本身（同一個網址），或連到另一張圖。
 * 連到別的頁面的圖片連結不是放大用的，保留原本的連結。沒有連結（href 是 null）時圖片本身就可以點開。
 */
export function opensImage(href, src) {
  if (href == null) return true;
  const strip = u => String(u).replace(/#.*$/, '');
  return strip(href) === strip(src) || isImageUrl(href);
}

/**
 * 兩種尺寸：fit＝整張放進框裡（向量圖可以放大到填滿；點陣圖最多原尺寸，不放大糊掉），
 * zoom＝放大看細節（原尺寸與 fit 的兩倍取大的；所以大截圖是原尺寸、小圖與向量圖是兩倍）。
 * 輸入圖的原始寬高（natW、natH）與框的寬高（boxW、boxH），回傳 { fit: {w, h, scale}, zoom: {w, h, scale} }；zoom 一定比 fit 大。
 * 寬高不合理（例如還沒載入、向量圖沒寫尺寸）時回傳 null，畫面就照瀏覽器預設排、不提供放大。
 */
export function sizes({ natW, natH, boxW, boxH, svg = false }) {
  if (![natW, natH, boxW, boxH].every(v => Number.isFinite(v) && v > 0)) return null;
  const contain = Math.min(boxW / natW, boxH / natH);
  const fitScale = svg ? contain : Math.min(1, contain);
  const zoomScale = Math.max(1, fitScale * 2);
  const box = s => ({ w: Math.round(natW * s), h: Math.round(natH * s), scale: s });
  return { fit: box(fitScale), zoom: box(zoomScale) };
}

/**
 * 放大時讓點下去的那一點留在手指／滑鼠底下：rx、ry 是點在圖上的相對位置（0–1），px、py 是那一點在框裡的位置，
 * w、h 是放大後的圖、boxW、boxH 是框。回傳框要捲到的 { left, top }（不會超出範圍）。
 */
export function zoomScroll({ rx, ry, px, py, w, h, boxW, boxH }) {
  const clamp = (v, max) => Math.max(0, Math.min(Math.max(0, max), v));
  return { left: Math.round(clamp(rx * w - px, w - boxW)), top: Math.round(clamp(ry * h - py, h - boxH)) };
}

/** 「第 n / 共 m 張」（n 從 1 算）。 */
export const counterText = (lang, n, m) => lang === 'en' ? `${n} of ${m}` : `第 ${n} / 共 ${m} 張`;
