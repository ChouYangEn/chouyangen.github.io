// 文章正文用的小型 Markdown：先 parse 成純資料（node --test 測得到），再用版型給的 h()（就是 core 的 el()）建元素。
// 不用 innerHTML、不支援原始 HTML（寫了會照字面顯示）；連結只收 https:、http:、mailto:、#錨點與網站裡的相對路徑，圖片只收 https: 與相對路徑。
// 支援：標題、段落、清單（可以有層次、可以有編號）、引文、程式碼區塊（``` 或 ~~~；認得的語言會上色，見 core/highlight.js）、分隔線、表格、行內碼、粗體、斜體、刪除線、連結、圖片、<https://…>。

import { highlight } from './highlight.js';

const CJK = /[⺀-鿿豈-﫿＀-￯　-〿]/;
const FENCE = /^ {0,3}(`{3,}|~{3,})\s*([\w+#.-]*)\s*$/;
const HEADING = /^ {0,3}(#{1,6})\s+(.*?)\s*#*\s*$/;
const HR = /^ {0,3}([-*_])(\s*\1){2,}\s*$/;
const QUOTE = /^ {0,3}>\s?/;
const BULLET = /^( {0,3})([-*+])\s+(.*)$/;
const ORDERED = /^( {0,3})(\d{1,9})[.)]\s+(.*)$/;
const TABLE_SEP = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;

/** 連結能不能用：https／http／mailto、#錨點、網站裡的相對路徑。其他（javascript:、data:、//別的網站…）一律不行。 */
export function safeHref(url) {
  if (typeof url !== 'string') return null;
  const u = url.trim();
  const plain = u.replace(/[\u0000- \u007f-\u009f]/g, '');
  if (!plain || plain.startsWith('//') || plain.startsWith('\\')) return null;
  const scheme = plain.match(/^([a-z][a-z0-9+.-]*):/i);
  if (scheme) return ['https', 'http', 'mailto'].includes(scheme[1].toLowerCase()) ? u : null;
  return u;
}
/** 圖片網址：只收 https: 與網站裡的相對路徑。 */
export function safeSrc(url) {
  const u = safeHref(url);
  if (!u || u.startsWith('#')) return null;
  const scheme = u.match(/^([a-z][a-z0-9+.-]*):/i);
  return !scheme || scheme[1].toLowerCase() === 'https' ? u : null;
}

/* ---------- 行內 ---------- */

/** 一段文字 → 行內節點：{type:'text',text} {type:'code',text} {type:'strong'|'em'|'del',children} {type:'link',url,children} {type:'image',url,alt} {type:'br'} */
export function parseInline(src) {
  const out = [];
  let text = '';
  const flush = () => { if (text) { out.push({ type: 'text', text }); text = ''; } };
  const push = node => { flush(); out.push(node); };
  let i = 0;
  while (i < src.length) {
    const c = src[i], rest = src.slice(i);
    if (c === '\\' && i + 1 < src.length && /[\\`*_{}\[\]()#+\-.!|~<>]/.test(src[i + 1])) { text += src[i + 1]; i += 2; continue; }
    if (c === '\\' && src[i + 1] === '\n') { push({ type: 'br' }); i += 2; continue; }
    if (c === '\n') {
      if (/ {2,}$/.test(text)) { text = text.replace(/ +$/, ''); push({ type: 'br' }); }
      else {
        // 中文接中文不加空白；其他照一般換行變成一個空白
        const before = text.slice(-1) || lastChar(out), after = src[i + 1] ?? '';
        if (!(CJK.test(before) && CJK.test(after))) text += ' ';
      }
      i++; continue;
    }
    if (c === '`') {
      const ticks = rest.match(/^`+/)[0];
      const end = src.indexOf(ticks, i + ticks.length);
      if (end > -1) { push({ type: 'code', text: src.slice(i + ticks.length, end).replace(/\n/g, ' ').replace(/^ (.+) $/, '$1') }); i = end + ticks.length; continue; }
      text += ticks; i += ticks.length; continue;
    }
    if (c === '<') {
      const auto = rest.match(/^<((?:https?:\/\/|mailto:)[^\s<>]+)>/i);
      if (auto) { push({ type: 'link', url: auto[1], children: [{ type: 'text', text: auto[1].replace(/^mailto:/i, '') }] }); i += auto[0].length; continue; }
    }
    if (c === '!' && src[i + 1] === '[') {
      const m = linkAt(src, i + 1);
      if (m) { push({ type: 'image', url: m.url, alt: plainText(parseInline(m.label)) }); i = m.end; continue; }
    }
    if (c === '[') {
      const m = linkAt(src, i);
      if (m) { push({ type: 'link', url: m.url, children: parseInline(m.label) }); i = m.end; continue; }
    }
    if (c === '*' || c === '_' || c === '~') {
      const run = rest.match(c === '~' ? /^~~/ : c === '*' ? /^\*{1,2}/ : /^_{1,2}/)?.[0];
      if (run) {
        // _ 只在字的邊界算數（snake_case 不會變斜體）
        const prev = src[i - 1] ?? ' ';
        const wordy = ch => /[\p{L}\p{N}]/u.test(ch ?? '');
        if (!(c === '_' && wordy(prev) && !CJK.test(prev))) {
          const close = findClose(src, i + run.length, run, c === '_');
          if (close > i + run.length) {
            const inner = parseInline(src.slice(i + run.length, close));
            push({ type: c === '~' ? 'del' : run.length === 2 ? 'strong' : 'em', children: inner });
            i = close + run.length; continue;
          }
        }
      }
    }
    text += c; i++;
  }
  flush();
  return out;
}
const lastChar = nodes => { const n = nodes[nodes.length - 1]; return n?.type === 'text' ? n.text.slice(-1) : ''; };
function findClose(src, from, run, underscore) {
  let at = from;
  while ((at = src.indexOf(run, at)) > -1) {
    const inside = src.slice(from, at);
    const after = src[at + run.length];
    const okEdge = !/\s$/.test(inside) && inside.length > 0 && !(underscore && /[\p{L}\p{N}]/u.test(after ?? '') && !CJK.test(after ?? ''));
    if (okEdge && src[at + run.length] !== run[0]) return at;
    at += run.length;
  }
  return -1;
}
/** [文字](網址 "標題") 從 i（指著 [）開始；不像連結就回傳 null。 */
function linkAt(src, i) {
  let depth = 0, j = i;
  for (; j < src.length; j++) {
    if (src[j] === '\\') { j++; continue; }
    if (src[j] === '[') depth++;
    else if (src[j] === ']' && --depth === 0) break;
  }
  if (j >= src.length || src[j + 1] !== '(') return null;
  const m = src.slice(j + 2).match(/^\s*(<[^<>\n]*>|[^\s()]*(?:\([^\s()]*\)[^\s()]*)*)(?:\s+"[^"\n]*")?\s*\)/);
  if (!m) return null;
  return { label: src.slice(i + 1, j), url: m[1].replace(/^<|>$/g, ''), end: j + 2 + m[0].length };
}
/** 行內節點的純文字（圖片說明、標題文字用）。 */
export function plainText(nodes) {
  return nodes.map(n => n.type === 'text' || n.type === 'code' ? n.text : n.type === 'image' ? n.alt : n.type === 'br' ? ' ' : plainText(n.children ?? [])).join('');
}

/* ---------- 區塊 ---------- */

const indentOf = line => line.match(/^ */)[0].length;
const splitRow = line => {
  let s = line.trim();
  if (s.startsWith('|')) s = s.slice(1);
  if (s.endsWith('|') && !s.endsWith('\\|')) s = s.slice(0, -1);
  const cells = [];
  let cur = '';
  for (let k = 0; k < s.length; k++) {
    if (s[k] === '\\' && s[k + 1] === '|') { cur += '|'; k++; continue; }
    if (s[k] === '|') { cells.push(cur.trim()); cur = ''; continue; }
    cur += s[k];
  }
  cells.push(cur.trim());
  return cells;
};
const startsBlock = (line, next) => FENCE.test(line) || HEADING.test(line) || HR.test(line) || QUOTE.test(line) || BULLET.test(line) || ORDERED.test(line) ||
  (line.includes('|') && next !== undefined && TABLE_SEP.test(next) && next.includes('-'));

/**
 * 整篇文字 → 區塊：{type:'heading',level,children} {type:'paragraph',children} {type:'list',ordered,start,items:[blocks…]}
 * {type:'quote',children:blocks} {type:'code',lang,text} {type:'hr'} {type:'table',align,head,rows}
 */
export function parseMarkdown(text) {
  const lines = String(text ?? '').replace(/\r\n?/g, '\n').replace(/\t/g, '    ').split('\n');
  return parseLines(lines, 0);
}
function parseLines(lines, depth) {
  const blocks = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i++; continue; }
    let m;
    if ((m = line.match(FENCE))) {
      const fence = m[1], body = [];
      i++;
      while (i < lines.length && !new RegExp(`^ {0,3}${fence[0]}{${fence.length},}\\s*$`).test(lines[i])) body.push(lines[i++]);
      i++;
      blocks.push({ type: 'code', lang: m[2] || null, text: body.join('\n') });
      continue;
    }
    if ((m = line.match(HEADING))) { blocks.push({ type: 'heading', level: m[1].length, children: parseInline(m[2]) }); i++; continue; }
    if (HR.test(line)) { blocks.push({ type: 'hr' }); i++; continue; }
    if (QUOTE.test(line)) {
      const body = [];
      while (i < lines.length && lines[i].trim() && (QUOTE.test(lines[i]) || !startsBlock(lines[i], lines[i + 1]))) body.push(lines[i++].replace(QUOTE, ''));
      blocks.push({ type: 'quote', children: depth > 8 ? [] : parseLines(body, depth + 1) });
      continue;
    }
    if (BULLET.test(line) || ORDERED.test(line)) {
      const ordered = ORDERED.test(line);
      const marker = ordered ? ORDERED : BULLET;
      const first = line.match(marker);
      const items = [];
      while (i < lines.length) {
        const mm = lines[i].match(marker);
        if (!mm || indentOf(lines[i]) > first[1].length + 1) break;
        const width = mm[0].length - mm[3].length;
        const body = [mm[3]];
        i++;
        let blank = false;
        while (i < lines.length) {
          const l = lines[i];
          if (!l.trim()) { blank = true; body.push(''); i++; continue; }
          if (indentOf(l) >= Math.min(width, first[1].length + 2)) { body.push(l.slice(Math.min(indentOf(l), width))); blank = false; i++; continue; }
          if (blank || startsBlock(l, lines[i + 1])) break;
          body.push(l); i++;   // 懶惰的接續行
        }
        while (body.length && !body[body.length - 1].trim()) body.pop();
        items.push(depth > 8 ? [] : parseLines(body, depth + 1));
        if (blank && !(lines[i] ?? '').match(marker)) break;
      }
      blocks.push({ type: 'list', ordered, start: ordered ? Number(first[2]) : 1, items });
      continue;
    }
    if (line.includes('|') && i + 1 < lines.length && TABLE_SEP.test(lines[i + 1]) && lines[i + 1].includes('-')) {
      const head = splitRow(line);
      const align = splitRow(lines[i + 1]).map(c => c.startsWith(':') && c.endsWith(':') ? 'center' : c.endsWith(':') ? 'right' : c.startsWith(':') ? 'left' : null);
      i += 2;
      const rows = [];
      while (i < lines.length && lines[i].trim() && lines[i].includes('|')) rows.push(splitRow(lines[i++]));
      const n = head.length;
      const fit = r => Array.from({ length: n }, (_, k) => parseInline(r[k] ?? ''));
      blocks.push({ type: 'table', align: Array.from({ length: n }, (_, k) => align[k] ?? null), head: fit(head), rows: rows.map(fit) });
      continue;
    }
    const para = [];
    while (i < lines.length && lines[i].trim() && (para.length === 0 || !startsBlock(lines[i], lines[i + 1]))) para.push(lines[i++].replace(/^ {0,3}/, ''));
    blocks.push({ type: 'paragraph', children: parseInline(para.join('\n').replace(/\s+$/, '')) });
  }
  return blocks;
}

/* ---------- 給檢查用 ---------- */

/** 中文字一個字算一個，英文一個字（word）算一個。 */
export const textLength = s => (s.match(new RegExp(CJK.source, 'g')) ?? []).length + (s.replace(new RegExp(CJK.source, 'g'), ' ').match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) ?? []).length;
const blockText = b => b.type === 'paragraph' || b.type === 'heading' ? plainText(b.children)
  : b.type === 'quote' ? b.children.map(blockText).join(' ') : b.type === 'list' ? b.items.flat().map(blockText).join(' ')
  : b.type === 'code' ? b.text : b.type === 'table' ? [b.head, ...b.rows].flat().map(plainText).join(' ') : '';
/** 全篇引文（> 開頭）的文字，給「引文不要太長」的檢查。 */
export const quotedText = blocks => blocks.flatMap(b => b.type === 'quote' ? [blockText(b)] : b.type === 'list' ? b.items.map(quotedText) : []).join(' ');
/** 所有標題的文字。 */
export const headings = blocks => blocks.flatMap(b => b.type === 'heading' ? [plainText(b.children)] : b.type === 'list' ? b.items.flatMap(headings) : b.type === 'quote' ? headings(b.children) : []);

/* ---------- 建元素 ---------- */

/**
 * 區塊 → 元素陣列。h 是 core 的 el()；link(url) 回傳 <a> 的屬性（例如 linkAttrs），image(url) 回傳完整網址，
 * post(id) 回傳另一篇文章的網址（正文裡寫 [文字](post:<id>)；沒給就只留文字）。
 * 網址不安全的連結只留文字、不安全的圖片只留說明文字。正文的 # 與 ## 都畫成 <h2>（頁面的 <h1> 是文章標題）。
 * class：.md-table（表格外面一層，窄的時候可以左右捲；data-cols＝欄數，每個 <td> 的 data-label＝那一欄表頭的純文字）、
 * .md-code（<pre>）、程式碼語言在 data-lang；
 * 認得的語言（core/highlight.js）程式碼切成 <span class="tok-<kind>">，不上色的部分是純文字。
 */
export function renderMarkdown(blocks, { h, link = url => ({ href: url }), image = url => url, post = null } = {}) {
  const inline = nodes => nodes.map(n => {
    switch (n.type) {
      case 'text': return n.text;
      case 'br': return h('br');
      case 'code': return h('code', {}, n.text);
      case 'strong': return h('strong', {}, inline(n.children));
      case 'em': return h('em', {}, inline(n.children));
      case 'del': return h('del', {}, inline(n.children));
      case 'link': {
        const other = n.url.match(/^post:([a-z0-9][a-z0-9-]*)$/);   // [另一篇](post:<id>)：連到網站上的另一篇文章，網址由版型決定
        if (other) return post ? h('a', { href: post(other[1]) }, inline(n.children)) : h('span', {}, inline(n.children));
        const href = safeHref(n.url);
        return href ? h('a', link(href), inline(n.children)) : h('span', {}, inline(n.children));
      }
      case 'image': { const src = safeSrc(n.url); return src ? h('img', { src: image(src), alt: n.alt, loading: 'lazy', decoding: 'async' }) : n.alt ? `[${n.alt}]` : ''; }
      default: return '';
    }
  });
  const tight = blocks => blocks.length === 1 && blocks[0].type === 'paragraph' ? inline(blocks[0].children) : block(blocks);
  const block = list => list.map(b => {
    switch (b.type) {
      case 'heading': return h(`h${Math.max(2, b.level)}`, {}, inline(b.children));
      case 'paragraph': return h('p', {}, inline(b.children));
      case 'hr': return h('hr');
      case 'code': return h('pre', { class: 'md-code', 'data-lang': b.lang }, h('code', {}, highlight(b.text, b.lang).map(t => t.kind ? h('span', { class: `tok-${t.kind}` }, t.text) : t.text)));
      case 'quote': return h('blockquote', {}, block(b.children));
      case 'list': return h(b.ordered ? 'ol' : 'ul', { start: b.ordered && b.start !== 1 ? String(b.start) : null }, b.items.map(item => h('li', {}, tight(item))));
      case 'table': {
        // data-cols on the wrapper, and on each body cell data-label (its column's heading as plain text), let the layout draw a two-column
        // table as one small card per row on a phone (.md-table[data-cols="2"] in layout/chapters.css); the markup stays a normal table
        const label = i => (b.head[i] ? plainText(b.head[i]).trim() : '') || null;
        const cell = tag => (c, i) => h(tag, { style: b.align[i] ? `text-align:${b.align[i]}` : null, scope: tag === 'th' ? 'col' : null, 'data-label': tag === 'td' ? label(i) : null }, inline(c));
        return h('div', { class: 'md-table', 'data-cols': String(b.head.length) }, h('table', {},
          h('thead', {}, h('tr', {}, b.head.map(cell('th')))),
          b.rows.length ? h('tbody', {}, b.rows.map(r => h('tr', {}, r.map(cell('td'))))) : null));
      }
      default: return null;
    }
  });
  return block(blocks).filter(Boolean);
}
