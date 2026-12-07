// One layout, eight themes: the theme ids in boot.js, chapters.js and themes.css agree, gallery is the default, and every site page boots them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const IDS = ['gallery', 'mint', 'starmap', 'dusk', 'atlas', 'graphite', 'blueprint', 'observatory'];

test('boot.js, chapters.js and themes.css list the same eight themes, gallery first', () => {
  const boot = read('layout/boot.js').match(/var THEMES = \[([^\]]*)\]/)?.[1];
  assert.ok(boot, 'THEMES in boot.js');
  assert.deepEqual([...boot.matchAll(/'([a-z]+)'/g)].map(m => m[1]), IDS);
  const chapters = read('layout/chapters.js');
  const list = chapters.slice(chapters.indexOf('export const THEMES = ['), chapters.indexOf('export const DEFAULT_THEME'));
  assert.deepEqual([...list.matchAll(/\{ id: '([a-z]+)', label: \{ zh: '[^']+', en: '[^']+' \} \}/g)].map(m => m[1]), IDS, 'ids with zh and en names');
  assert.match(chapters, /export const DEFAULT_THEME = THEMES\[0\]\.id;/);
  const css = read('layout/themes.css');
  const table = css.slice(0, css.indexOf('*/'));
  for (const id of IDS) assert.match(table, new RegExp(`^\\s+${id}\\s`, 'm'), `${id} in the table at the top of themes.css`);
  const styled = new Set([...css.matchAll(/data-skin="([a-z]+)"/g)].map(m => m[1]));
  assert.deepEqual([...styled].sort(), IDS.filter(id => id !== 'atlas').sort(), 'every theme but atlas (the base look) has rules, and nothing else does');
});

test('gallery opens in daylight until the visitor picks night; the others follow the stored choice', () => {
  const boot = read('layout/boot.js');
  assert.match(boot, /var DAY_FIRST = \{ gallery: true \};/);
  assert.match(boot, /if \(mode === 'light' \|\| \(mode !== 'dark' && DAY_FIRST\[theme\]\)\) root\.dataset\.theme = 'light';/);
  assert.match(boot, /THEMES\[0\]/, 'an unknown or missing theme falls back to the first one');
});

test('every site page loads boot.js, the base look and the themes, and nothing from the removed styles', () => {
  const pages = readdirSync(new URL('../', import.meta.url)).filter(f => f.endsWith('.html') && f !== 'index_style.html');
  assert.ok(pages.length >= 11, pages.join(', '));
  for (const page of pages) {
    const html = read(page);
    assert.match(html, /<script src="layout\/boot\.js"><\/script>/, page);
    assert.match(html, /href="layout\/chapters\.css"/, page);
    assert.match(html, /href="layout\/themes\.css"/, page);
    assert.match(html, /<script type="module" src="layout\/[a-z]+\.js"><\/script>/, page);
    assert.doesNotMatch(html, /lab\/|skins\.css|style-switcher|assets\/(css|js)\//, page);
    assert.ok(html.indexOf('layout/boot.js') < html.indexOf('layout/chapters.css'), `${page}: the theme is set before the styles load`);
  }
});

test('the header logo frame stays in the header: themes style it as .site-header .logo, and the footer name is reset for every theme', () => {
  const css = read('layout/themes.css');
  const framed = [...css.matchAll(/[^{}]*\{[^}]*(box-shadow|border-radius)[^}]*\}/g)].map(m => m[0]);
  for (const rule of framed) {
    const selectors = rule.slice(0, rule.indexOf('{')).split(',').map(s => s.trim());
    for (const sel of selectors) if (/\.logo$/.test(sel)) assert.match(sel, /\.site-header \.logo$|\.footer-brand \.logo$/, sel);
  }
  assert.match(css, /:root\[data-skin\] \.footer-brand \.logo \{ padding: 0; background: transparent; box-shadow: none; border-radius: 0; \}/);
});
