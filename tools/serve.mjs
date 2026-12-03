// 本機預覽，只綁 127.0.0.1。用法：node tools/serve.mjs [port]（預設 8000，給 0 會自動選空的埠）。Ctrl+C 結束。
// studio 也用這裡的 staticHandler 開預覽。
import { createServer } from 'node:http';
import { createReadStream, statSync, realpathSync } from 'node:fs';
import { join, extname, resolve, relative, isAbsolute, sep } from 'node:path';

export const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp',
  '.avif': 'image/avif', '.ico': 'image/x-icon', '.mp4': 'video/mp4', '.webm': 'video/webm', '.mp3': 'audio/mpeg', '.wav': 'audio/wav',
  '.ogg': 'audio/ogg', '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.wasm': 'application/wasm' };

/** 只接受 Host 是 127.0.0.1:<埠> 或 localhost:<埠> 的要求，擋 DNS rebinding。 */
export function hostAllowed(req) {
  const port = req.socket.localPort;
  return [`127.0.0.1:${port}`, `localhost:${port}`].includes(req.headers.host);
}

/**
 * 不公開的東西：. 開頭的檔案或資料夾、最上層 _ 開頭的資料夾（例如 _inbox），
 * 以及最上層除了網頁和圖示以外的檔案（例如沒進版控的筆記）。
 */
function hidden(parts) {
  if (parts.some(p => p.startsWith('.') || p.includes(':'))) return true;
  if (parts[0].startsWith('_')) return true;
  return parts.length === 1 && !['.html', '.ico', '.png', '.svg', '.webmanifest'].includes(extname(parts[0]).toLowerCase());
}

/** 靜態檔案的 handler：只給 root 底下、不在 hidden() 裡的檔案。 */
export function staticHandler(root = '.') {
  const base = realpathSync.native(resolve(root));
  return (req, res) => {
    const fail = (code, headers) => res.writeHead(code, headers).end();
    if (!hostAllowed(req)) return fail(421);
    if (req.method !== 'GET' && req.method !== 'HEAD') return fail(405, { Allow: 'GET, HEAD' });
    try {
      const { pathname } = new URL(req.url, 'http://localhost');
      let file = join(base, decodeURIComponent(pathname));
      let info = statSync(file);
      if (info.isDirectory()) {
        if (!pathname.endsWith('/')) return fail(301, { Location: pathname + '/' });
        file = join(file, 'index.html');
        info = statSync(file);
      }
      // 換成真正的路徑再檢查，連結和短檔名都繞不出去。
      const rel = relative(base, realpathSync.native(file));
      if (!rel || isAbsolute(rel) || rel.split(sep)[0] === '..' || hidden(rel.split(sep))) return fail(404);
      const headers = { 'Content-Type': TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream', 'Cache-Control': 'no-store',
        'Accept-Ranges': 'bytes' };
      // 影片要能拖時間軸，需要支援 Range。
      const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? '');
      const start = range ? Number(range[1]) : 0;
      const end = range?.[2] ? Math.min(Number(range[2]), info.size - 1) : info.size - 1;
      if (range && start > end) return fail(416, { 'Content-Range': `bytes */${info.size}` });
      if (range) headers['Content-Range'] = `bytes ${start}-${end}/${info.size}`;
      res.writeHead(range ? 206 : 200, { ...headers, 'Content-Length': info.size ? end - start + 1 : 0 });
      if (!info.size || req.method === 'HEAD') return res.end();
      createReadStream(file, { start, end }).pipe(res);
    } catch { fail(404); }
  };
}

if (import.meta.main) {
  const server = createServer(staticHandler('.'));
  server.listen(Number(process.argv[2] ?? 8000), '127.0.0.1', () => {
    console.log(`pid ${process.pid}  http://127.0.0.1:${server.address().port}/`);
  });
}
