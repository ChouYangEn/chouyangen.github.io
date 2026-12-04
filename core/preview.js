// 作品預覽短片的純邏輯：播哪一段、哪個事件該做什麼。不碰 DOM，Node 也能測。畫面的部分在 core/site.js 的 previewMedia。

/**
 * 實際要播的一段（秒）。preview 是作品的 { start, end }；duration 是影片長度（還不知道就給 NaN 或不給）。
 * start 至少 0；end 沒給、超過影片長度，或不比 start 大，就播到影片結尾（回傳 end: null）。
 * 影片長度已知時，start 不會超過結尾前 0.5 秒。
 */
export function clipRange(preview, duration = NaN) {
  const known = Number.isFinite(duration) && duration > 0;
  let start = Number.isFinite(preview?.start) && preview.start > 0 ? preview.start : 0;
  if (known) start = Math.min(start, Math.max(0, duration - 0.5));
  let end = Number.isFinite(preview?.end) ? preview.end : null;
  if (end !== null && (end <= start || known && end >= duration)) end = null;
  return { start, end };
}

/** 播到這裡就該停了嗎？end 是 null 時交給影片自己的 ended。 */
export const pastEnd = (time, range) => range.end !== null && time >= range.end - 0.05;

/**
 * 一個事件該做什麼：'play'、'stop'、'open' 或 'none'。
 * event：
 * - 'enter'：滑鼠或觸控筆移進來（停一下才算，免得只是經過）
 * - 'focus'：鍵盤移到這裡（:focus-visible）
 * - 'leave'、'blur'：移開
 * - 'activate'：點一下或按 Enter；input 是 'mouse' | 'pen' | 'touch' | 'keyboard'
 * - 'end'：播到 end 或影片結尾；'hidden'：分頁被藏起來；'other'：別的預覽開始播；'away'：捲出畫面
 * ctx：{ state: 'still' | 'loading' | 'playing', hasPreview, autoplay, input }
 * autoplay 是 false 代表不自動播（減少動態、省流量、網路很慢），只有點了才播。
 */
export function decide(event, { state = 'still', hasPreview = false, autoplay = true, input = 'mouse' } = {}) {
  const busy = state !== 'still';
  switch (event) {
    case 'enter':
    case 'focus':
      return hasPreview && autoplay && !busy ? 'play' : 'none';
    case 'leave':
    case 'blur':
    case 'end':
    case 'hidden':
    case 'other':
    case 'away':
      return busy ? 'stop' : 'none';
    case 'activate':
      if (!hasPreview || busy) return 'open';
      // 會自己預覽的滑鼠、鍵盤使用者，點下去就是要打開；觸控和「只有點了才播」的人，第一下先播。
      return autoplay && input !== 'touch' ? 'open' : 'play';
    default:
      return 'none';
  }
}

/** 網路狀況：省流量模式或很慢的網路，不預先載入、不自動播。connection 是 navigator.connection（可能沒有）。 */
export const frugal = connection => Boolean(connection && (connection.saveData || ['slow-2g', '2g'].includes(connection.effectiveType)));
