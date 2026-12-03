// 本機預覽，只綁 127.0.0.1。用法：node tools/serve.mjs [port]（預設 8000，給 0 會自動選空的埠）。Ctrl+C 結束。
import { createServer } from 'node:http';
import { createReadStream, statSync } from 'node:fs';
import { join, extname, resolve, sep } from 'node:path';

const root = resolve('.');
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.webp': 'image/webp', '.mp4': 'video/mp4', '.woff2': 'font/woff2' };

const server = createServer((req, res) => {
  const fail = (code, headers) => res.writeHead(code, headers).end();
  try {
    const { pathname } = new URL(req.url, 'http://localhost');
    let file = resolve(join(root, decodeURIComponent(pathname)));
    if (file !== root && !file.startsWith(root + sep)) return fail(403);
    let info = statSync(file);
    if (info.isDirectory()) {
      if (!pathname.endsWith('/')) return fail(301, { Location: pathname + '/' });
      file = join(file, 'index.html');
      info = statSync(file);
    }
    const headers = { 'Content-Type': types[extname(file).toLowerCase()] ?? 'application/octet-stream', 'Cache-Control': 'no-store', 'Accept-Ranges': 'bytes' };
    // 影片要能拖時間軸，需要支援 Range。
    const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? '');
    const start = range ? Number(range[1]) : 0;
    const end = range?.[2] ? Math.min(Number(range[2]), info.size - 1) : info.size - 1;
    if (range && start > end) return fail(416, { 'Content-Range': `bytes */${info.size}` });
    if (range) headers['Content-Range'] = `bytes ${start}-${end}/${info.size}`;
    res.writeHead(range ? 206 : 200, { ...headers, 'Content-Length': info.size ? end - start + 1 : 0 });
    if (!info.size) return res.end();
    createReadStream(file, { start, end }).pipe(res);
  } catch { fail(404); }
});
server.listen(Number(process.argv[2] ?? 8000), '127.0.0.1', () => {
  console.log(`pid ${process.pid}  http://127.0.0.1:${server.address().port}/`);
});
