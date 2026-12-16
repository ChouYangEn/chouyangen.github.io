// The series banner on a post (2026-12-17): an episode's title card starts with one quiet line (which series, a link to it, "Ep. n of m"),
// and the previous / next episode come after the text. Static checks on the files; what needs eyes is in HumanTestList.md.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildPosts } from '../core/posts.js';
import { buildColumns, episodeOf } from '../core/columns.js';
import { copy } from '../layout/chapters/copy.js';

const read = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const js = read('layout/post.js');
const css = read('layout/column.css').replace(/\/\*[\s\S]*?\*\//g, '');
const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(m => ({ sel: m[1].trim(), body: m[2] }));
const banner = rules.filter(r => /\.post-series/.test(r.sel));

test('episodeOf also counts the planned episodes of the series', () => {
  const post = (id, order, extra = {}) => ({ id, kind: 'research', status: 'published', title: { zh: id, en: id }, date: '2026-01-01', topics: [], tags: [], langs: ['zh'],
    series: { id: 's', order }, ...extra });
  const posts = buildPosts({ posts: [post('a', 1), post('b', 2), post('c', 3, { status: 'planned', date: null, langs: [] })] });
  const columns = buildColumns({ series: [{ id: 's', title: { zh: '系列', en: 'Series' }, episodes: ['a', 'b', 'c'] }] }, posts);
  const b = episodeOf(columns, posts.find(p => p.id === 'b'));
  assert.deepEqual([b.n, b.total, b.planned], [2, 3, 1]);
  const solo = buildColumns({ series: [{ id: 's', title: { zh: '系列' }, episodes: ['a'] }] }, posts);
  const a = episodeOf(solo, posts.find(p => p.id === 'a'));
  assert.deepEqual([a.n, a.total, a.planned, a.prev, a.next], [1, 1, 0, null, null]);
});

test('the banner is the first line of the title card, only for an episode; the old separate series card is gone', () => {
  const head = js.slice(js.indexOf("class: 't c4 post-head'"), js.indexOf('const s = post.source'));
  assert.ok(head.indexOf('episode && seriesBanner(t)') > 0, 'in the title card, and only when the post is an episode');
  assert.ok(head.indexOf('seriesBanner(t)') < head.indexOf("class: 'k row gap-8'") && head.indexOf("class: 'k row gap-8'") < head.indexOf("class: 'h-page'"), 'banner, then the kind line, then the title');
  assert.doesNotMatch(js, /seriesBar\(/, 'no separate series card before the text');
  const order = js.match(/paint\(\[[^\n]*head,[^\n]*\]\);/)[0];
  assert.ok(order.indexOf('bodyTile') < order.indexOf('episode && seriesNav(t)') && order.indexOf('seriesNav(t)') < order.indexOf('...related'), 'previous / next come right after the text');
});

test('the banner says series, title (a labelled link to the series) and the position; a series of one and planned episodes have their own words', () => {
  const fn = js.slice(js.indexOf('function seriesBanner'), js.indexOf('function seriesNav'));
  assert.match(fn, /class: 'post-series-title', href: seriesHref\(series\), 'aria-label': t\(copy\.seriesLink, \{ title \}\)/);
  assert.match(fn, /total === 1 \? t\(series\.status === 'done' \? copy\.epOnlyDone : copy\.epOnly\)/);
  assert.match(fn, /planned \? t\(copy\.epPlanned, \{ k: planned \}\)/);
  assert.match(fn, /series\.reviewed === false && badge\(site, 'devOnly', 'soft dev-only'\)/, 'the developer sees an unreviewed series marked');
  for (const k of ['epOf', 'epOnly', 'epOnlyDone', 'epPlanned', 'seriesLink', 'seriesNavLabel', 'seriesAll', 'seriesAllEps', 'prevEp', 'nextEp'])
    for (const lang of ['zh', 'en']) assert.ok(copy[k]?.[lang], `copy.${k}.${lang}`);
  for (const lang of ['zh', 'en']) assert.ok(copy.seriesLink[lang].includes('{title}'), 'the accessible name contains the visible title (WCAG 2.5.3)');
});

test('after the text: previous and next; the last episode offers the whole series; a series of one has no such card', () => {
  const fn = js.slice(js.indexOf('function seriesNav'), js.indexOf('function relatedTiles'));
  assert.match(fn, /if \(!prev && !next\) return null;/);
  assert.match(fn, /next \? step\(next, 'next', 'nextEp'\) : all/);
  assert.match(fn, /'aria-label': t\(copy\.seriesNavLabel/);
  assert.match(fn, /p\.planned \? el\('div', \{ class: `series-step \$\{cls\} is-planned` \}/, 'a planned neighbour is not a link');
});

test('the banner stays quiet and never clips: small type, tabular figures, a hairline, wraps freely, stacked on a phone', () => {
  const main = banner.find(r => r.sel === '.post-series');
  assert.match(main.body, /font-size: 13\.5px/);
  assert.match(main.body, /color: var\(--mute\)/);
  assert.match(main.body, /border-bottom: 1px solid var\(--line\)/);
  assert.doesNotMatch(main.body, /background/, 'no colour block');
  assert.match(banner.find(r => r.sel === '.post-series-n').body, /font-variant-numeric: tabular-nums/);
  assert.match(banner.find(r => r.sel === '.post-series-name').body, /min-width: 0; overflow-wrap: anywhere/);
  for (const r of banner) {
    assert.doesNotMatch(r.body, /white-space:\s*nowrap|(^|;|\s)(max-)?height:|overflow:\s*(hidden|clip)|line-clamp/, `${r.sel} can grow and wrap`);
    for (const m of r.body.matchAll(/line-height:\s*([^;]+)/g)) assert.match(m[1].trim(), /^\d*\.?\d+$/, `${r.sel}: unitless line-height`);
  }
  assert.match(css, /@media \(max-width: 600px\) \{ \.post-series \{ flex-direction: column;/);
  assert.match(css, /\.post-series-title:hover, \.post-series-title:focus-visible \{[^}]*text-decoration: underline/);
});
