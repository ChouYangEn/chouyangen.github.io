// 專欄的圖（assets/columns/<系列>/*.svg）與文章裡透明底的圖（assets/posts/<id>/ink-*.svg）：每張有 <title>、不帶腳本或外部資源、有文章用到，文章用到的也都在。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));   // not .pathname: on Windows that is "/C:/…" and join() makes "C:\C:\…"
const DIR = join(ROOT, 'assets/columns');
const walk = dir => readdirSync(dir, { withFileTypes: true })
  .flatMap(e => e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]);
const svgs = existsSync(DIR) ? walk(DIR).filter(f => f.endsWith('.svg')) : [];
const POSTS_DIR = join(ROOT, 'assets/posts');
if (existsSync(POSTS_DIR)) svgs.push(...walk(POSTS_DIR).filter(f => /[\\/]ink-[^\\/]*\.svg$/.test(f)));
const rel = f => relative(ROOT, f).split('\\').join('/');
const bodies = readdirSync(join(ROOT, 'posts')).filter(f => f.endsWith('.md'))
  .map(f => readFileSync(join(ROOT, 'posts', f), 'utf8')).join('\n');

test('every column diagram is a self-contained, titled SVG', () => {
  for (const file of svgs) {
    const text = readFileSync(file, 'utf8');
    const name = rel(file);
    assert.match(text, /^<svg\b[^>]*\sxmlns="http:\/\/www\.w3\.org\/2000\/svg"/, `${name}: 要從 <svg xmlns=…> 開始`);
    assert.match(text, /^<svg\b[^>]*\sviewBox="[\d.\s-]+"/, `${name}: 要有 viewBox（才會跟著寬度縮）`);
    assert.match(text, /<title\b[^>]*>[^<]+<\/title>/, `${name}: 要有 <title>`);
    assert.doesNotMatch(text, /<script|<foreignObject|\son[a-z]+\s*=/i, `${name}: 不准有腳本、事件屬性或 foreignObject`);
    assert.doesNotMatch(text, /(?:href|src)\s*=\s*"(?!#)/i, `${name}: 不准連到外部資源`);
    assert.doesNotMatch(text, /url\(\s*['"]?(?!#)/i, `${name}: url() 只能指向檔案內的 #id`);
    assert.doesNotMatch(text, /<rect\b[^>]*\swidth="100%"[^>]*\sfill="(?!none)/i, `${name}: 背景要透明（暗色主題會反相）`);
  }
});

test('every column diagram is used by a post, and every one a post uses exists', () => {
  for (const file of svgs) assert.ok(bodies.includes(rel(file)), `${rel(file)}: 沒有文章用到`);
  for (const [, src] of bodies.matchAll(/!\[[^\]]*\]\((assets\/(?:columns\/|posts\/[^)\s]*\/ink-)[^)\s]+)\)/g))
    assert.ok(existsSync(join(ROOT, src)), `${src}: 文章用到但檔案不在`);
});
