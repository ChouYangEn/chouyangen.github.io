// tools/content.mjs 的一部分（純搬移，邏輯沒改）：設定檔的路徑、共用常數與讀寫（read／format／write／writeAtomic）。
// 對外請一律從 tools/content.mjs import；這個檔的切法見 docs/handoff/20261214-architecture-refactor.md。
import { readFileSync, writeFileSync, existsSync, renameSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';

export const FILES = { site: 'data/site.json', projects: 'data/lab-projects.json', activity: 'data/activity.json', posts: 'data/posts.json', log: 'data/log.json', columns: 'data/columns.json' };
/** 文章正文放這裡：posts/<id>.<lang>.md，不寫檔頭。 */
export const POSTS_DIR = 'posts';
/** 精選筆記裡引文（> 開頭）合計超過這麼多字就提醒（中文一字算一，英文一個字算一）。 */
export const QUOTE_LIMIT = 150;
export const SLUG = /^[a-z0-9][a-z0-9-]*$/;
export const BLOCK_TYPES = ['text', 'projects', 'links', 'image', 'embed'];
export const TYPES = ['hosted', 'external', 'repo', 'game'];
export const OPEN = ['page', 'embed'];
/** 封面、照片能上傳的圖片（不收 svg，因為裡面可以放程式）。 */
export const IMAGE_EXT = ['.png', '.jpg', '.jpeg', '.webp', '.gif', '.avif'];
/** 預覽短片能用的影片。 */
export const VIDEO_EXT = ['.mp4', '.webm'];
/** GitHub 單一檔案的上限。 */
export const MAX_FILE = 100 * 1024 * 1024;

export const read = (name, root = '.') => JSON.parse(readFileSync(join(root, FILES[name]), 'utf8'));

const inline = v => v === null || typeof v !== 'object' ? JSON.stringify(v)
  : Array.isArray(v) ? `[${v.map(inline).join(', ')}]`
  : Object.keys(v).length ? `{ ${Object.entries(v).map(([k, x]) => `${JSON.stringify(k)}: ${inline(x)}`).join(', ')} }` : '{}';
/** 放得進一行（120 字內）的就寫成一行，其他兩格縮排。 */
function pretty(v, pad = '', key = '') {
  const flat = inline(v);
  if (v === null || typeof v !== 'object' || pad && (pad + key + flat).length <= 120) return key + flat;
  const inner = pad + '  ', isList = Array.isArray(v);
  const items = (isList ? v.map(x => ['', x]) : Object.entries(v).map(([k, x]) => [JSON.stringify(k) + ': ', x]))
    .map(([k, x]) => inner + pretty(x, inner, k));
  return key + (items.length ? `${isList ? '[' : '{'}\n${items.join(',\n')}\n${pad}${isList ? ']' : '}'}` : flat);
}

/** 作品一個一行，其他短的放一行，git diff 才看得清楚。 */
export function format(name, data) {
  if (name !== 'projects') return pretty(data) + '\n';
  const lines = data.projects.map(p => '    ' + JSON.stringify(p)).join(',\n');
  return `{\n  "categories": ${JSON.stringify(data.categories, null, 2).replace(/\n/g, '\n  ')},\n  "projects": [\n${lines}\n  ]\n}\n`;
}

/** 先寫暫存檔再改名，寫到一半當掉也不會留下半個檔案。 */
export function writeAtomic(file, content) {
  const temp = `${file}.${randomBytes(4).toString('hex')}.tmp`;
  try {
    writeFileSync(temp, content);
    renameSync(temp, file);
  } catch (error) {
    rmSync(temp, { force: true });
    throw error;
  }
}

/** 寫設定檔；原本是 CRLF 換行就照樣用 CRLF。 */
export function write(name, data, root = '.') {
  const file = join(root, FILES[name]);
  let text = format(name, data);
  if (existsSync(file) && readFileSync(file, 'utf8').includes('\r\n')) text = text.replace(/\n/g, '\r\n');
  writeAtomic(file, text);
}
