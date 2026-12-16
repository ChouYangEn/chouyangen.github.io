import test from 'node:test';
import assert from 'node:assert/strict';
import { parseMarkdown, parseInline, renderMarkdown, safeHref, safeSrc, quotedText, headings, textLength, plainText } from '../core/markdown.js';

// 假的 el()：建成純資料，看得到標籤、屬性與子節點。文字一律是字串（跟 el() 一樣當純文字）。
const h = (tag, attrs = {}, ...children) => {
  const clean = Object.fromEntries(Object.entries(attrs ?? {}).filter(([, v]) => v != null && v !== false));
  return { tag, attrs: clean, children: children.flat(Infinity).filter(c => c != null && c !== false && c !== '') };
};
const render = (md, opts = {}) => renderMarkdown(parseMarkdown(md), { h, ...opts });
const tags = nodes => nodes.map(n => typeof n === 'string' ? '#text' : n.tag);
const find = (nodes, tag) => {
  for (const n of nodes) {
    if (typeof n === 'string') continue;
    if (n.tag === tag) return n;
    const inner = find(n.children, tag);
    if (inner) return inner;
  }
  return null;
};
const all = (nodes, out = []) => { for (const n of nodes) if (typeof n !== 'string') { out.push(n); all(n.children, out); } return out; };
const text = nodes => nodes.map(n => typeof n === 'string' ? n : text(n.children)).join('');

test('the usual blocks: headings, paragraphs, lists, quote, code, rule, table', () => {
  const md = '# 標題\n\n第一段\n接著寫。\n\n- 一\n- 二\n  - 二之一\n\n3. 三\n4. 四\n\n> 引一句\n\n```js\nconst a = 1 < 2;\n```\n\n---\n\n| 名稱 | 數量 |\n|:--|--:|\n| a | 1 |\n';
  const out = render(md);
  assert.deepEqual(tags(out), ['h2', 'p', 'ul', 'ol', 'blockquote', 'pre', 'hr', 'div']);
  assert.equal(text([out[1]]), '第一段接著寫。', 'Chinese lines join without a space');
  assert.equal(find(out, 'ul').children[1].children.at(-1).tag, 'ul', 'nested list');
  assert.equal(find(out, 'ol').attrs.start, '3');
  assert.equal(find(out, 'pre').attrs['data-lang'], 'js');
  assert.equal(text([find(out, 'pre')]), 'const a = 1 < 2;');
  assert.equal(find(out, 'th').attrs.style, 'text-align:left');
  assert.equal(find(out, 'td').attrs.style, 'text-align:left');
  assert.equal(all(out).filter(n => n.tag === 'td')[1].attrs.style, 'text-align:right');
  assert.equal(find(out, 'div').attrs['data-cols'], '2', 'the wrapper says how many columns (a phone draws two as cards)');
  assert.deepEqual(all(out).filter(n => n.tag === 'td').map(n => n.attrs['data-label']), ['名稱', '數量'], 'each body cell knows its heading');
  assert.equal(find(out, 'th').attrs['data-label'], undefined);
  const blank = render('| | **A** |\n|--|--|\n| x | y |\n');
  assert.deepEqual(all(blank).filter(n => n.tag === 'td').map(n => n.attrs['data-label']), [undefined, 'A'], 'an empty heading gives no label; marks are plain text');
});

test('inline marks, links, images and code', () => {
  const out = render('**粗** *斜* ~~刪~~ `a*b*` [連結](https://example.com) ![圖](assets/posts/x/a.png) snake_case_name <https://example.org>');
  const p = out[0];
  assert.deepEqual(tags(p.children).filter(t => t !== '#text'), ['strong', 'em', 'del', 'code', 'a', 'img', 'a']);
  assert.equal(find(out, 'code').children[0], 'a*b*');
  assert.match(text(out), /snake_case_name/);
  assert.equal(find(out, 'img').attrs.alt, '圖');
});

test('raw HTML is shown as text, never as markup', () => {
  const out = render('<script>alert(1)</script>\n\n<img src=x onerror=alert(1)>');
  assert.deepEqual(tags(out), ['p', 'p']);
  assert.equal(text([out[0]]), '<script>alert(1)</script>');
  assert.equal(all(out).some(n => n.tag === 'script' || n.tag === 'img'), false);
});

test('unsafe link and image addresses are dropped, the text stays', () => {
  const bad = ['javascript:alert(1)', 'JaVaScRiPt:alert(1)', 'java\nscript:alert(1)', ' javascript:alert(1)', 'data:text/html,<b>x</b>', 'vbscript:x', '//evil.example', 'file:///c:/x'];
  for (const url of bad) assert.equal(safeHref(url), null, url);
  for (const url of ['https://a.b/c', 'http://a.b', 'mailto:a@b.c', '#top', 'post.html?id=x', 'assets/a.png']) assert.ok(safeHref(url), url);
  assert.equal(safeSrc('http://a.b/x.png'), null);
  assert.equal(safeSrc('data:image/png;base64,AAAA'), null);
  assert.ok(safeSrc('https://a.b/x.png'));
  const out = render('[點我](javascript:alert(1)) ![x](data:image/svg+xml,<svg onload=alert(1)>)');
  assert.equal(all(out).some(n => n.tag === 'a' || n.tag === 'img'), false);
  assert.match(text(out), /點我/);
});

test('links get the attributes the page gives them; images get full addresses', () => {
  const out = render('[外部](https://example.com) ![](a.png)', { link: url => ({ href: url, target: '_blank' }), image: url => `https://site/${url}` });
  assert.equal(find(out, 'a').attrs.target, '_blank');
  assert.equal(find(out, 'img').attrs.src, 'https://site/a.png');
});

test('odd input does not throw and does not loop', () => {
  for (const md of ['', '*', '**', '[', '[a](', '![', '```', '> ', '|', '| a |\n|--|', '- ', '1.', '\\', '`', '<', '_a_b_', '***x***', '>'.repeat(50) + ' deep', '- '.repeat(40) + 'x']) {
    assert.doesNotThrow(() => render(md), md);
  }
  assert.equal(text(render('a\\*b\\*')), 'a*b*');
});

test('checks can read the quotes and the headings', () => {
  const blocks = parseMarkdown('## 重點\n\n文字\n\n> 這是引文 quoted words here\n\n## 我的看法\n\n…');
  assert.equal(quotedText(blocks).trim(), '這是引文 quoted words here');
  assert.deepEqual(headings(blocks), ['重點', '我的看法']);
  assert.equal(textLength('這是引文 quoted words here'), 4 + 3);
  assert.equal(plainText(parseInline('**a** [b](https://x) `c`')), 'a b c');
});
