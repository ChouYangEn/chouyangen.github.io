// 根目錄頁面的樣板（tools/build-pages.mjs + tools/pages/）：產出與 git 裡的頁面逐位元相同，不一致時 --check 會失敗。
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, rmSync, readdirSync, copyFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
import { loadPages, renderPage, checkPages, buildPages, TEMPLATE } from '../tools/build-pages.mjs';

test('every templated page is byte-identical to the file in the repository', () => {
  const loaded = loadPages();
  for (const page of loaded.pages) assert.equal(renderPage(page, loaded), readFileSync(page.file, 'utf8').replace(/\r\n/g, '\n'), page.file);
  assert.deepEqual(checkPages(), []);
});

test('every root page that boots the layout is in the manifest (index_style.html is its own page)', () => {
  const listed = new Set(loadPages().pages.map(p => p.file));
  const roots = readdirSync('.').filter(f => f.endsWith('.html'));
  for (const f of roots) {
    const usesLayout = readFileSync(f, 'utf8').includes('layout/boot.js');
    assert.equal(listed.has(f), usesLayout, f);
  }
  assert.ok(!listed.has('index_style.html'));
});

test('a page that drifts from the template fails the check; building puts it back', () => {
  const root = mkdtempSync(join(tmpdir(), 'pages-'));
  try {
    const { pages } = loadPages();
    for (const p of pages) copyFileSync(p.file, join(root, p.file));
    assert.deepEqual(checkPages(root), []);
    writeFileSync(join(root, 'post.html'), readFileSync('post.html', 'utf8').replace('<title>Chou YangEn — Post</title>', '<title>Edited by hand</title>'));
    rmSync(join(root, 'log.html'));
    const errors = checkPages(root).join('\n');
    assert.match(errors, /post\.html: 跟樣板（tools\/pages\/）不一致，第 9 行/);
    assert.match(errors, /log\.html: 在 tools\/pages\/pages\.json 裡，但根目錄沒有這個檔/);
    assert.deepEqual(buildPages(root).sort(), ['log.html', 'post.html']);
    assert.deepEqual(checkPages(root), []);
    // CRLF (a Windows checkout) is not a difference
    writeFileSync(join(root, 'page.html'), readFileSync('page.html', 'utf8').replace(/\r?\n/g, '\r\n'));   // the checkout may already be CRLF
    assert.deepEqual(checkPages(root), []);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('an unknown placeholder in the template is an error, and the CLI --check passes on the repository', () => {
  const loaded = loadPages();
  assert.throws(() => renderPage(loaded.pages[0], { ...loaded, template: '{{nope}}' }), /不認得的 \{\{nope\}\}/);
  assert.match(readFileSync(TEMPLATE, 'utf8'), /\{\{modulepreload\}\}/);
  assert.match(execFileSync(process.execPath, ['tools/build-pages.mjs', '--check'], { encoding: 'utf8' }), /^ok: 12 pages/);
});
