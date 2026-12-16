// The post page's reading layout (2026-12-16): the width switch, the text rhythm, tables, the ADR card, and a static WCAG 1.4.12 floor
// (a reader's own text spacing never clips the text). Static checks on the files; what needs eyes is in HumanTestList.md.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { scan, suspectLine } from '../tools/adr-labels.mjs';

const read = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const css = read('layout/chapters.css').replace(/\/\*[\s\S]*?\*\//g, '');
/** every innermost rule: { sel, body } (an @media prelude is not part of the selector) */
const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(m => ({ sel: m[1].trim(), body: m[2] }));
const reading = rules.filter(r => /\.prose|\.adr-|\.md-table|\.post-body/.test(r.sel));
const decls = (r, prop) => [...r.body.matchAll(new RegExp(`(?:^|;)\\s*${prop}\\s*:\\s*([^;]+)`, 'g'))].map(m => m[1].trim());
const hidden = r => /clip-path:\s*inset\(50%\)/.test(r.body);   // the visually hidden table heading on a phone, kept for screen readers

test('WCAG 1.4.12: the text of a post, its tables and the ADR card never have a fixed height or clip their text', () => {
  assert.ok(reading.length > 40, 'the reading rules were found');
  for (const r of reading) {
    if (hidden(r)) continue;
    for (const v of [...decls(r, 'height'), ...decls(r, 'max-height')]) assert.match(v, /^(auto|none)$/, `${r.sel}: height ${v}`);
    for (const v of [...decls(r, 'overflow'), ...decls(r, 'overflow-y')]) assert.doesNotMatch(v, /hidden|clip/, `${r.sel}: overflow ${v}`);
    assert.equal(decls(r, '-webkit-line-clamp').length + decls(r, 'line-clamp').length, 0, `${r.sel}: no line clamp`);
    for (const v of decls(r, 'white-space')) assert.ok(v !== 'nowrap' || /adr-tag/.test(r.sel), `${r.sel}: only the short ADR tags keep one line`);
  }
});

test('WCAG 1.4.12: line height is unitless and the spacing between blocks is in em, so it grows with the type and a reader\'s settings', () => {
  for (const r of reading) for (const v of decls(r, 'line-height')) assert.match(v, /^\d*\.?\d+$/, `${r.sel}: line-height ${v}`);
  const prose = rules.filter(r => /^\.prose\b/.test(r.sel) && !/code|pre|table|th|td|img|zoomable/.test(r.sel));
  for (const r of prose) for (const prop of ['margin-top', 'gap', 'row-gap']) for (const v of decls(r, prop)) assert.match(v, /^(0|-?[\d.]+em|var\(--flow\))$/, `${r.sel}: ${prop} ${v}`);
  assert.match(css, /\.prose \{ --flow: 1\.3em;/, 'paragraphs about 1.3em apart');
  for (const r of rules.filter(r => /^\.adr-(lines|options|card dl)/.test(r.sel))) for (const v of decls(r, 'gap')) assert.match(v, /^[\d.]+em( \d+px)?$/, `${r.sel}: gap ${v}`);
});

test('the body text keeps the browser\'s own line breaking: no balance/pretty wrapping, no word-break or line-break rules, no first-line indent', () => {
  for (const r of rules.filter(r => /\.prose/.test(r.sel) && !/h[1-6]/.test(r.sel))) {
    assert.equal(decls(r, 'text-wrap').length, 0, `${r.sel}: text-wrap`);
    assert.equal(decls(r, 'word-break').length + decls(r, 'line-break').length, 0, `${r.sel}: word-break / line-break`);
    assert.equal(decls(r, 'text-indent').length, 0, `${r.sel}: text-indent`);
  }
});

test('the width switch: narrow / medium (default) / wide measures, every card on one edge, kept as post-width', () => {
  assert.match(css, /#post-stage \{ --measure: 680px; \}/, 'medium, about 40 characters of 17px, is the default even before the script runs');
  assert.match(css, /:root\[data-pw="narrow"\] #post-stage \{ --measure: 578px; \}/);
  assert.match(css, /:root\[data-pw="wide"\] #post-stage \{ --measure: 884px; \}/);
  assert.match(css, /#post-stage \.grid \{ max-width: calc\(var\(--measure\) \+ 2 \* 34px\); margin-inline: auto; \}/);
  assert.match(css, /#post-stage \.grid > \.t \{ padding-left: 34px; padding-right: 34px; \}/, 'all cards share the 34px inner edge');
  assert.match(css, /@media \(max-width: 900px\) \{ \.pw-toggle \{ display: none; \} \}/);
  assert.match(css, /\.pw-toggle button\[aria-pressed="true"\] \{[^}]*background/);
  assert.match(css, /\.pw-toggle button:focus-visible \{ outline/);
  const post = read('layout/post.js');
  assert.match(post, /const KEY = 'post-width'/);
  assert.doesNotMatch(post, /getItem\('post-width-trial'\)/, 'the trial preference is not read');
  assert.doesNotMatch(post, /試用|trial\)/);
  assert.match(post, /'aria-pressed'/);
  assert.match(post, /\[\['narrow', 'pwNarrow'\], \['mid', 'pwMid'\], \['wide', 'pwWide'\]\]/);
  return import('../layout/chapters/copy.js').then(({ copy }) => {
    for (const k of ['pwLabel', 'pwGroup', 'pwNarrow', 'pwMid', 'pwWide', 'pwNarrowTitle', 'pwMidTitle', 'pwWideTitle', 'tableScroll']) assert.ok(copy[k]?.zh && copy[k]?.en, k);
    assert.equal(copy.pwLabel.zh, '版寬');
    assert.equal(copy.pwLabel.en, 'Width');
  });
});

test('tables: a framed table whose first column is never squeezed, cards on a phone for two columns, a scroll hint for wider ones', () => {
  assert.match(css, /\.md-table \{ overflow-x: auto; border: 1px solid var\(--line\); border-radius: var\(--r-sm\);/);
  assert.match(css, /\.prose th:first-child, \.prose td:first-child \{ min-width: 8\.5em; \}/);
  assert.match(css, /\.prose th, \.prose td \{[^}]*overflow-wrap: break-word;/, 'words and code are not cut in the middle');
  assert.match(css, /\.prose table \{[^}]*line-height: 1\.65;[^}]*tabular-nums/);
  assert.match(css, /\.md-table\[data-more="end"\] \{[^}]*mask-image/);
  assert.match(css, /@media \(max-width: 600px\) \{\s*\.md-table:not\(\[data-cols="2"\]\)[\s\S]*?\.md-table\[data-cols="2"\] :is\(table, tbody, tr, td\) \{ display: block;/);
  assert.match(css, /td \+ td\[data-label\]::before \{ content: attr\(data-label\)/);
  const post = read('layout/post.js');
  assert.match(post, /watchTables\(prose\);/);
  assert.match(post, /box\.dataset\.more = side/);
  assert.match(post, /box\.tabIndex = 0; box\.setAttribute\('role', 'region'\)/, 'a table that scrolls can be reached and scrolled with the keyboard');
});

test('the ADR card: the decision is not one bold block; labels are small tags with a tone, options grouped', () => {
  assert.match(css, /\.adr-decision \{[^}]*background: var\(--soft\);[^}]*font-weight: 400;/);
  assert.match(css, /\.adr-lead, \.adr-decision\.adr-lines > \.adr-line:first-child \{ font-weight: 600; \}/);
  assert.match(css, /\.adr-tag-pro \{[^}]*\}/);
  assert.match(css, /\.adr-tag-con \{[^}]*\}/);
  assert.match(css, /\.adr-options li > b \+ \* \{[^}]*border-left: 2px solid var\(--line\);/);
  const js = read('layout/chapters/posts.js');
  assert.match(js, /row\('adrDecision', adrDecision\(site, adr\.decision\)\)/);
  assert.match(js, /lines\.map\(l => el\('p'/, 'each part is its own <p>');
  assert.match(js, /adr-tag adr-tag-\$\{kind \?\? 'note'\}/);
});

test('the ADR tag colours keep text on tag at 4.5:1 or more, day and night', () => {
  const lum = h => { const c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const sets = [...css.matchAll(/\.adr-card \{ (--tag-[^}]+)\}/g)].map(m => Object.fromEntries([...m[1].matchAll(/--tag-([a-z]+)-(bg|ink): (#[0-9a-f]{6})/g)].map(x => [`${x[1]}-${x[2]}`, x[3]])));
  assert.equal(sets.length, 2, 'night and day');
  for (const s of sets) for (const k of ['pro', 'con', 'note']) assert.ok(ratio(s[`${k}-ink`], s[`${k}-bg`]) >= 4.5, `${k}: ${s[`${k}-ink`]} on ${s[`${k}-bg`]}`);
});

test('ADR labels across every post: nothing that looks like a label is missed (tools/adr-labels.mjs)', () => {
  const data = JSON.parse(read('data/posts.json'));
  const rows = scan(data.posts ?? data);
  assert.ok(rows.length > 100);
  assert.deepEqual(rows.flatMap(r => r.suspects.map(s => `${r.id} ${r.lang} ${r.field}: ${s.why}`)), []);
  assert.equal(suspectLine('好處:快'), '中文標籤用了半形冒號「:」');
  assert.equal(suspectLine('1. 好處：快'), '標籤前有編號或項目符號（1.）');
  assert.equal(suspectLine('好處'), '只寫了標籤詞、沒有冒號');
  assert.equal(suspectLine('Costs：slow'), '英文標籤用了全形冒號「：」');
  assert.equal(suspectLine('這是一般的句子：沒問題'), null);
});
