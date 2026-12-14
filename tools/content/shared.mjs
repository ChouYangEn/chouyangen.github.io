// tools/content.mjs 的一部分（純搬移，邏輯沒改）：各個檢查共用的小工具（中英兩格、網址、日期、本地檔案檢查…）。不對外；tools/content.mjs 不轉出這些名字。
// 對外請一律從 tools/content.mjs import；這個檔的切法見 docs/handoff/20261214-architecture-refactor.md。
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { DATE } from '../../core/journey.js';
import { DAY } from '../../core/activity.js';

export const both = v => Boolean(v && typeof v.zh === 'string' && typeof v.en === 'string' && v.zh.trim() && v.en.trim());
export const isRemote = url => typeof url === 'string' && /^https:\/\//i.test(url);
export const fileOf = url => { try { return decodeURIComponent(url.replace(/[?#].*$/, '')); } catch { return null; } };
export const safeUrl = url => typeof url === 'string' && url !== '' && (isRemote(url) ||
  !/^([a-z][a-z0-9+.-]*:|\/|\\)/i.test(url) && fileOf(url) !== null && !fileOf(url).split(/[\\/]/).includes('..'));
export const isObject = v => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
export const list = v => Array.isArray(v) ? v : [];

export const extOf = url => (fileOf(url) ?? '').match(/.[a-z0-9]+$/i)?.[0].toLowerCase() ?? '';
export const seconds = v => typeof v === 'number' && Number.isFinite(v);

/** 中英兩格：null（或兩格都空）算沒填；一格有、一格沒有就是 false。 */
export const pairOk = v => v == null || both(v) ||
  isObject(v) && typeof v.zh === 'string' && typeof v.en === 'string' && !v.zh.trim() && !v.en.trim();
export const isDate = v => typeof v === 'string' && DATE.test(v);
export const zhOr = (v, fallback) => typeof v?.zh === 'string' && v.zh.trim() ? v.zh : fallback;

export const isDay = v => typeof v === 'string' && DAY.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) &&
  new Date(`${v}T00:00:00Z`).toISOString().startsWith(v);
export const lowerSet = list => new Set(list.map(s => s.toLowerCase()));

/** 中文一定要有、英文可以是 null 的兩格（文章標題、日誌、主題介紹）。optional 是 true 時整個 null 也可以。 */
export const zhFirst = (v, optional = false) => v == null ? optional
  : isObject(v) && typeof v.zh === 'string' && v.zh.trim() !== '' && (v.en == null || typeof v.en === 'string');
export const topicIdsOf = site => new Set(list(site?.topics).filter(t => isObject(t) && typeof t.id === 'string').map(t => t.id));
/** 網站裡的相對路徑要找得到檔案（資料夾就找 index.html）；https:// 不檢查。 */
export const localChecker = (root, errors) => (url, at) => {
  if (!safeUrl(url)) return errors.push(`${at}：網址「${String(url ?? '').slice(0, 100)}」不能用，要是 https:// 開頭或網站裡的相對路徑`);
  if (isRemote(url)) return;
  const file = join(root, fileOf(url));
  if (!existsSync(fileOf(url).endsWith('/') ? join(file, 'index.html') : file)) errors.push(`${at}：找不到檔案 ${url}`);
};

export const walkInline = nodes => nodes.flatMap(n => [n, ...walkInline(n.children ?? [])]);
/** 正文裡所有的行內節點（連結、圖片……）。 */
export const inlineNodes = blocks => blocks.flatMap(b =>
  b.type === 'quote' ? inlineNodes(b.children) : b.type === 'list' ? b.items.flatMap(inlineNodes)
  : b.type === 'table' ? [b.head, ...b.rows].flat().flatMap(walkInline) : walkInline(b.children ?? []));
