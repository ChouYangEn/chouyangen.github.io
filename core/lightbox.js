// 文章圖片的燈箱（layout/lightbox.js 用）：純邏輯，不碰畫面，node --test 測得到。
// 換張（頭尾相接）、按鍵對應、手指左右滑的判斷、「適應視窗／放大」兩種尺寸、哪些圖算文章圖、「第 n / 共 m 張」，
// 以及連續縮放與拖曳（2026-12-15）：畫面狀態是 view＝{ s, x, y }——s 是相對原圖像素的倍率，x、y 是圖的左上角在框裡的位置（像素）；
// 以某一點為中心縮放、邊界夾取、兩指的距離與中心、拖曳門檻、點兩下、手勢分流都在這裡，畫面只負責接事件與套 transform。

/** 從 i 往前（-1）或往後（+1）走一步；頭尾相接。n 是 0 或不合理時回傳 0。 */
export function stepIndex(i, delta, n) {
  if (!Number.isInteger(n) || n <= 0) return 0;
  const at = Number.isInteger(i) ? i : 0;
  return (((at + delta) % n) + n) % n;
}

/**
 * 燈箱裡的按鍵 → 動作。帶 Ctrl／Alt／Meta 的一律不處理（Ctrl＋＋ 是瀏覽器自己的縮放）。
 * 'prev' | 'next' | 'first' | 'last' | 'close' | 'zoomIn' | 'zoomOut' | 'reset' | 'panLeft' | 'panRight' | 'panUp' | 'panDown' | null（交給瀏覽器）。
 * zoomed（放大中）時方向鍵改成移動圖片（← 看左邊）；適應視窗時 ← → 照舊換張、↑ ↓ 不處理。Home／End／Esc 兩種狀態都一樣。
 */
export function keyAction(event, { zoomed = false } = {}) {
  if (!event || event.ctrlKey || event.altKey || event.metaKey) return null;
  switch (event.key) {
    case 'ArrowLeft': case 'Left': return zoomed ? 'panLeft' : 'prev';
    case 'ArrowRight': case 'Right': return zoomed ? 'panRight' : 'next';
    case 'ArrowUp': case 'Up': return zoomed ? 'panUp' : null;
    case 'ArrowDown': case 'Down': return zoomed ? 'panDown' : null;
    case 'Home': return 'first';
    case 'End': return 'last';
    case 'Escape': case 'Esc': return 'close';
    case '+': case '=': case 'Add': return 'zoomIn';
    case '-': case '_': case 'Subtract': return 'zoomOut';
    case '0': return 'reset';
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
 * zoom＝點一下（或按「放大」）跳到的倍率（原尺寸與 fit 的兩倍取大的；所以大截圖是原尺寸、小圖與向量圖是兩倍）。
 * 滾輪、捏合、+ － 在 fit 與 zoomLimits().max 之間連續縮放，zoom 只是點一下的落點。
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
 * 連續縮放與拖曳的參數：最大倍率＝適應視窗的 maxFit 倍與原圖像素的 maxNatural 倍取大的；鍵盤一次縮放 keyStep 倍、一次移動框的 keyPan；
 * 滑鼠或手指移動超過 slop 像素就算拖曳（放開時不當成點一下）；兩次點擊相隔 doubleTapMs 毫秒、doubleTapPx 像素以內算點兩下；
 * 滾輪每像素的縮放量 wheel（觸控板的雙指捏合會送 Ctrl＋滾輪，數值小、要靈敏一點，用 pinchWheel），一次最多算 wheelMax 像素。
 */
export const ZOOM = { maxFit: 8, maxNatural: 4, keyStep: 1.25, keyPan: 0.15, slop: 5, doubleTapMs: 350, doubleTapPx: 24,
  wheel: 0.002, pinchWheel: 0.01, wheelMax: 240, swipeFollow: 0.35 };

const finite = (...v) => v.every(Number.isFinite);

/** 倍率的範圍：最小是適應視窗，最大是適應視窗的 8 倍與原圖 4 倍取大的。fitScale 不合理時回傳 null。 */
export function zoomLimits(fitScale, { maxFit, maxNatural } = ZOOM) {
  if (!(Number.isFinite(fitScale) && fitScale > 0)) return null;
  return { min: fitScale, max: Math.max(fitScale * maxFit, maxNatural, fitScale) };
}

/** 把倍率夾在範圍內。 */
export const clampScale = (s, { min, max }) => Math.min(max, Math.max(min, s));

/**
 * 夾住位置。geom＝{ natW, natH, boxW, boxH }（框是整個看圖區，不扣內距）；有 min、max 時也順便夾倍率。
 * 基本規則：圖比框大的那一邊，圖的邊不能離開框的邊（拖不出空白，也就拖不到看不見）；圖比框小的那一邊置中。
 * 給了 prev（這個動作開始時的 view）時放寬成「空白不比 prev 多」：每一邊露出的空白最多和 prev 一樣寬。所以從適應視窗以某一點放大時，
 * 那一點可以一直留在游標下（放大只會讓兩邊的空白變窄），不會在圖剛好比框大一點時被推到貼邊；拖曳也不會突然跳去貼邊。
 * 空白從適應視窗開始只會變少，所以圖永遠大半在框裡。縮小到圖比框小時，空白沒辦法不變多，就回到置中。
 */
export function clampView(view, { natW, natH, boxW, boxH, min, max }, prev = null) {
  const s = finite(min, max) ? clampScale(view.s, { min, max }) : view.s;
  const axis = (pos, size, box, prevPos, prevSize) => {
    const lo = size <= box ? (box - size) / 2 : box - size, hi = size <= box ? (box - size) / 2 : 0;
    if (!finite(prevPos, prevSize)) return Math.min(hi, Math.max(lo, pos));
    const gapA = Math.max(0, prevPos), gapB = Math.max(0, box - prevPos - prevSize);   // the empty bands at the start of the move
    const relaxedLo = box - size - gapB, relaxedHi = gapA;
    if (relaxedLo > relaxedHi) return Math.min(hi, Math.max(lo, pos));   // smaller than before and than the box: centre it
    return Math.min(Math.max(hi, relaxedHi), Math.max(Math.min(lo, relaxedLo), pos));
  };
  return { s, x: axis(view.x, natW * s, boxW, prev?.x, prev && natW * prev.s), y: axis(view.y, natH * s, boxH, prev?.y, prev && natH * prev.s) };
}

/** 適應視窗：倍率 fitScale、在框裡置中。 */
export const fitView = (fitScale, geom) => clampView({ s: fitScale, x: 0, y: 0 }, geom);

/** 以框裡的一點 p 為中心換成倍率 s：那一點底下的圖上位置不動。不夾邊界（要夾再交給 clampView）。 */
export function zoomAround(view, s, p) {
  const k = s / view.s;
  return { s, x: p.x - (p.x - view.x) * k, y: p.y - (p.y - view.y) * k };
}

/**
 * 以 p 為中心乘上 factor 倍，倍率與位置都夾好（geom 要有 min、max；空白不比原本多，見 clampView）。
 * 放大時 p 底下那一點不動（p 在圖外的空白上時，那條空白不會變寬）；縮小時貼邊、最後回到置中。
 */
export function zoomAt(view, factor, p, geom) {
  return clampView(zoomAround(view, clampScale(view.s * factor, geom), p), geom, view);
}

/** 從 view 拖曳 dx、dy 像素（夾邊界；空白不比 view 多）。拖曳中每次都從按下時的 view 算，不要一小步一小步累加。 */
export const panBy = (view, dx, dy, geom) => clampView({ s: view.s, x: view.x + dx, y: view.y + dy }, geom, view);

/** 有沒有放大（比適應視窗大一點點以上）。 */
export const isZoomed = (view, fitScale) => !!view && Number.isFinite(fitScale) && view.s > fitScale * 1.001;

/** 目前倍率，以適應視窗為 100%（整數）。 */
export const zoomPercent = (s, fitScale) => finite(s, fitScale) && fitScale > 0 ? Math.round((s / fitScale) * 100) : 100;

/** 兩點的距離與中點（雙指捏合用）。 */
export const distance = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);
export const midpoint = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

/**
 * 雙指捏合：從開始時的 view 與兩指位置 [a0, b0]，到現在的兩指位置 [a1, b1]。倍率乘上兩指距離的比，
 * 開始時兩指中點底下的那一點跟著現在的中點走（所以兩指一起移動也會帶著圖走）。geom 要有 min、max。
 */
export function pinchView(start, [a0, b0], [a1, b1], geom) {
  const d0 = distance(a0, b0), d1 = distance(a1, b1);
  if (!(d0 > 0 && d1 > 0)) return clampView(start, geom, start);
  const s = clampScale(start.s * (d1 / d0), geom);
  const m0 = midpoint(a0, b0), m1 = midpoint(a1, b1);
  const ix = (m0.x - start.x) / start.s, iy = (m0.y - start.y) / start.s;   // 開始時中點底下的那一點，在原圖上的位置
  return clampView({ s, x: m1.x - ix * s, y: m1.y - iy * s }, geom, start);
}

/**
 * 一次滾輪事件 → 乘上的倍數（> 1 放大、< 1 縮小；往上滾＝deltaY 負＝放大）。deltaMode 1 是「行」、2 是「頁」，換成像素再算；
 * ctrlKey（觸控板捏合、或使用者按著 Ctrl 滾）用比較靈敏的係數。一次最多算 wheelMax 像素，免得一格跳太多。
 */
export function wheelFactor({ deltaY, deltaMode = 0, ctrlKey = false }, { wheel, pinchWheel, wheelMax } = ZOOM) {
  if (!Number.isFinite(deltaY) || deltaY === 0) return 1;
  const px = deltaY * (deltaMode === 1 ? 16 : deltaMode === 2 ? 400 : 1);
  const limited = Math.max(-wheelMax, Math.min(wheelMax, px));
  return Math.exp(-limited * (ctrlKey ? pinchWheel : wheel));
}

/** 手指或滑鼠從按下的地方移動 dx、dy 之後，算不算拖曳（超過 slop 像素）：算的話放開時不當成點一下。 */
export const movedPast = (dx, dy, slop = ZOOM.slop) => finite(dx, dy) && Math.hypot(dx, dy) > slop;

/** 這次點擊（{ t, x, y }，t 毫秒）是不是上一次的第二下：時間與距離都夠近。是的話不要再切換一次（點兩下＝切換一次）。 */
export function isDoubleTap(prev, cur, { doubleTapMs, doubleTapPx } = ZOOM) {
  if (!prev || !cur || !finite(prev.t, prev.x, prev.y, cur.t, cur.x, cur.y)) return false;
  return cur.t - prev.t >= 0 && cur.t - prev.t <= doubleTapMs && Math.hypot(cur.x - prev.x, cur.y - prev.y) <= doubleTapPx;
}

/**
 * 手勢分流：按下時有幾個指標（pointers）、現在有沒有放大（zoomed）、是滑鼠還是手指（pointerType）→
 * 'pinch'（兩指以上：縮放）| 'pan'（放大中：拖曳移動）| 'swipe'（適應視窗的手指或觸控筆：左右滑換張）| 'none'（適應視窗的滑鼠：不移動）。
 */
export function gestureMode({ pointers, zoomed, pointerType }) {
  if (pointers >= 2) return 'pinch';
  if (zoomed) return 'pan';
  return pointerType === 'mouse' ? 'none' : 'swipe';
}

/** 「第 n / 共 m 張」（n 從 1 算）。 */
export const counterText = (lang, n, m) => lang === 'en' ? `${n} of ${m}` : `第 ${n} / 共 ${m} 張`;
