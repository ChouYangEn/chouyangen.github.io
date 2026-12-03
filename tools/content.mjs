// 設定檔的讀寫、驗證與匯入規則。import-app、check-site、studio 共用這一份。
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

export const FILES = { site: 'data/site.json', projects: 'data/lab-projects.json' };
export const SLUG = /^[a-z0-9][a-z0-9-]*$/;
export const BLOCK_TYPES = ['text', 'projects', 'links', 'image', 'embed'];

export const read = name => JSON.parse(readFileSync(FILES[name], 'utf8'));

/** 一個作品一行，其他照兩格縮排，git diff 才看得清楚。 */
export function format(name, data) {
  if (name !== 'projects') return JSON.stringify(data, null, 2) + '\n';
  const lines = data.projects.map(p => '    ' + JSON.stringify(p)).join(',\n');
  return `{\n  "categories": ${JSON.stringify(data.categories, null, 2).replace(/\n/g, '\n  ')},\n  "projects": [\n${lines}\n  ]\n}\n`;
}
export const write = (name, data) => writeFileSync(FILES[name], format(name, data));

const both = v => Boolean(v && typeof v.zh === 'string' && typeof v.en === 'string' && v.zh && v.en);
const safeUrl = url => typeof url === 'string' && url !== '' && (/^https:\/\//i.test(url) || !/^([a-z][a-z0-9+.-]*:|\/|\\)/i.test(url) && !url.split(/[\\/]/).includes('..'));
const isRemote = url => /^https:/i.test(url);
const fileOf = url => decodeURIComponent(url.replace(/[?#].*$/, ''));

/** 回傳錯誤清單；空的就是沒問題。 */
export function validate(site, data) {
  const errors = [];
  const bad = (ok, message) => { if (!ok) errors.push(message); };
  const local = (url, at) => {
    if (!safeUrl(url)) return errors.push(`${at}: bad url ${url}`);
    if (isRemote(url)) return;
    const file = fileOf(url);
    bad(existsSync(file.endsWith('/') ? join(file, 'index.html') : file), `${at}: missing ${url}`);
  };
  const slugs = new Set();
  for (const [id, label] of Object.entries(data.categories)) bad(SLUG.test(id) && id !== 'all' && both(label), `category ${id}: needs a valid id, zh and en`);
  for (const p of data.projects) {
    const at = `project ${p.slug}`;
    bad(SLUG.test(p.slug ?? '') && !slugs.has(p.slug), `${at}: slug must be unique, a-z 0-9 -`);
    slugs.add(p.slug);
    bad(both(p.title), `${at}: title needs zh and en`);
    bad(both(p.summary), `${at}: summary needs zh and en`);
    bad(data.categories[p.category], `${at}: unknown category ${p.category}`);
    bad(Array.isArray(p.tags) && p.tags.every(t => typeof t === 'string'), `${at}: tags must be a list of text`);
    bad(['hosted', 'external', 'repo', 'game'].includes(p.type), `${at}: bad type`);
    bad(['page', 'embed'].includes(p.open), `${at}: bad open`);
    local(p.url, at);
    if (p.cover) local(p.cover, `${at} cover`);
    if (p.repo) bad(isRemote(p.repo), `${at}: repo must start with https://`);
  }
  const pages = new Set();
  for (const page of site.pages) {
    const at = `page ${page.id}`;
    bad(SLUG.test(page.id ?? '') && !pages.has(page.id), `${at}: id must be unique, a-z 0-9 -`);
    pages.add(page.id);
    bad(both(page.label), `${at}: label needs zh and en`);
    for (const [i, b] of (page.blocks ?? []).entries()) {
      const where = `${at} block ${i + 1}`;
      bad(BLOCK_TYPES.includes(b.type), `${where}: unknown type ${b.type}`);
      if (b.title) bad(both(b.title), `${where}: title needs zh and en`);
      if (b.type === 'text') bad(both(b.text), `${where}: text needs zh and en`);
      if (b.type === 'projects') for (const s of b.slugs ?? []) bad(slugs.has(s), `${where}: unknown project ${s}`);
      if (b.type === 'projects') bad(b.slugs?.length || data.categories[b.category], `${where}: needs slugs or a category`);
      if (b.type === 'links') bad(b.items?.length && b.items.every(l => both(l.label)), `${where}: links need labels in zh and en`);
      if (b.type === 'links') for (const l of b.items ?? []) local(l.url, where);
      if (b.type === 'image' || b.type === 'embed') local(b.url, where);
      if (b.type === 'image') bad(both(b.alt), `${where}: alt needs zh and en`);
    }
  }
  if (site.photo) local(site.photo, 'photo');
  return errors;
}

/** 內容保持原樣；只去掉分享平台外加的執行環境，缺 doctype 時在最前面補開頭。 */
export function hostable(html) {
  if (/^<!doctype html><html><head><!-- frame-runtime -->/.test(html)) {
    html = html.slice(html.indexOf('\n') + 1).replace(/\s*<\/body><\/html>\s*$/, '\n');
  }
  if (/^\s*<!doctype/i.test(html)) return html;
  return '<!doctype html>\n<html lang="zh-Hant">\n<meta charset="utf-8">\n' +
    '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">\n' +
    '<style>body{margin:0}img{max-width:100%}[hidden]:not([hidden=until-found i]){display:none!important}</style>\n' + html;
}

/** 匯入後的預設設定；已經有同一個 slug 就回傳 null，不覆蓋你改過的內容。 */
export function newEntry(data, slug, html) {
  if (data.projects.some(p => p.slug === slug)) return null;
  const title = html.match(/<title>([^<]*)/i)?.[1].trim() || slug;
  const text = () => ({ zh: title, en: title });
  return { slug, title: text(), summary: text(), category: Object.keys(data.categories)[0], tags: [], cover: null, type: 'hosted',
    open: 'page', url: `apps/${slug}/`, repo: null, added: new Date().toISOString().slice(0, 10), focus: false };
}
