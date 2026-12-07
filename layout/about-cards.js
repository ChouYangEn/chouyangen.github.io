// Site layout — About: the ability cards, the radar charts and the languages-and-tools table (data: site.json `capabilities` and `radar`,
// format in core/README.md "關於頁：能力卡與雷達圖"). Each card reads belief → how → examples; anything the owner has not written yet is
// labelled "to be added", and radar values that are still placeholders are labelled "illustrative" on the chart itself. Draws only.
import { el } from '../core/site.js';

export const words = {
  cardsTitle: { zh: '我怎麼做事', en: 'How I work' },
  cardsLead: { zh: '每張卡是一個想法、我的做法，和這個網站上找得到的例子。', en: 'Each card is a belief, how I act on it, and examples you can find on this site.' },
  how: { zh: '我會這樣做', en: 'What I do' },
  examples: { zh: '例子', en: 'Examples' },
  stack: { zh: '技術', en: 'Techniques' },
  known: { zh: '作品裡用過', en: 'Used in a project' },
  learning: { zh: '學習中', en: 'Learning' },
  legend: { zh: '圖例', en: 'Key' },
  usedIn: { zh: '用在：{list}', en: 'Used in: {list}' },
  deepLinks: { zh: '看專案深潛', en: 'See the project deep dives' },
  todo: { zh: '待補', en: 'To be added' },
  cardTodo: { zh: '這張還在寫', en: 'Still being written' },
  radarTitle: { zh: '能力與興趣', en: 'Skills and interests' },
  radarLead: { zh: '兩張圖用同樣的六個軸，一張是我比較會的，一張是我比較想做的。', en: 'Both charts share the same six axes: one for where my skills lean, one for where my interest leans.' },
  sample: { zh: '示意', en: 'Illustrative' },
  sampleNote: { zh: '數值還沒填，圖形只是示意，不代表實際程度。', en: 'The values are not filled in yet; the shape is illustrative and does not show real levels.' },
  numbers: { zh: '看數字', en: 'Show the numbers' },
  axis: { zh: '軸', en: 'Axis' },
  outOf: { zh: '{v} / {max}', en: '{v} of {max}' },
  name: { zh: '名稱', en: 'Name' },
  level: { zh: '熟悉程度', en: 'How well' },
  projects: { zh: '用在哪些作品', en: 'Used in' },
  kinds: { language: { zh: '語言', en: 'Languages' }, framework: { zh: '框架、函式庫與平台', en: 'Frameworks, libraries and platforms' }, tool: { zh: '工具', en: 'Tools' } },
  levels: { fluent: { zh: '熟練', en: 'Fluent' }, working: { zh: '常用', en: 'Day to day' }, basic: { zh: '用過', en: 'Have used' }, learning: { zh: '學習中', en: 'Learning' } },
};

const projectLink = (site, slug, hash = '') => {
  const p = site.projects.find(x => x.slug === slug);
  return p ? el('a', { class: 'cap-ref', href: `project.html?id=${encodeURIComponent(slug)}${hash}` }, site.t(p.title)) : null;
};
const refList = (site, slugs, hash) => {
  const links = (slugs ?? []).map(s => projectLink(site, s, hash)).filter(Boolean);
  return links.flatMap((a, i) => i ? [el('span', { class: 'sep', 'aria-hidden': 'true' }, ' · '), a] : [a]);
};
/** Punctuation that follows the language: full-width in Chinese, ASCII in English. */
const colon = site => site.lang === 'zh' ? '：' : ': ';
const paren = (site, text) => site.lang === 'zh' ? `（${text}）` : ` (${text})`;
const todoNote = (site, text) => el('span', { class: 'todo-note' }, site.t(text));   // the text itself says "to be added"

/** The key for the two tag states; shown once, in the first card that has tags. */
export const legend = t => el('div', { class: 'skill-legend', role: 'note' },
  el('span', { class: 'k' }, t(words.legend)),
  el('span', { class: 'skill is-known' }, t(words.known)),
  el('span', { class: 'skill is-learning' }, t(words.learning)));

/** One ability card (not the table one). */
export function cardTile(site, c, { first = false } = {}) {
  const t = v => site.t(v);
  const todo = c.placeholder || !c.text;
  const wide = Boolean(c.skills?.length);
  const id = `cap-${c.id}`;
  return el('article', { class: `t ${wide ? 'c4 cap-wide' : 'c2'} cap-tile${todo ? ' todo-tile' : ''}`, id, 'aria-labelledby': `${id}-h` },
    el('div', { class: 'cap-head' },
      el('span', { class: `icon-box sm${todo ? ' dashed' : ''}`, 'aria-hidden': 'true' }, t(c.label).trim().charAt(0)),
      el('h3', { class: 'tt', id: `${id}-h` }, t(c.label), todo ? el('span', { class: 'badge dashed' }, t(words.cardTodo)) : null)),
    el('div', { class: 'cap-body' },
      el('div', { class: 'cap-col' },
        c.text ? el('p', { class: 'cap-belief' }, t(c.text)) : null,
        c.how?.length ? el('div', { class: 'cap-part' }, el('span', { class: 'k' }, t(words.how)), el('ul', { class: 'cap-list' }, c.how.map(h => el('li', {}, t(h))))) : null,
        c.deep?.length ? el('p', { class: 'cap-deep' }, el('span', { class: 'k' }, t(words.deepLinks), colon(site)), ...refList(site, c.deep, '#deep')) : null),
      c.examples?.length || c.skills?.length || c.todo?.length ? el('div', { class: 'cap-col' },
        c.examples?.length ? el('div', { class: 'cap-part' }, el('span', { class: 'k' }, t(words.examples)),
          el('ul', { class: 'cap-list' }, c.examples.map(x => el('li', {}, t(x.text), x.projects?.length ? el('span', { class: 'cap-refs' }, ...refList(site, x.projects)) : null)))) : null,
        c.skills?.length ? el('div', { class: 'cap-part' },
          el('span', { class: 'k' }, t(words.stack)),
          el('ul', { class: 'skills' }, c.skills.map(s => el('li', { class: `skill is-${s.status === 'known' ? 'known' : 'learning'}` },
            t(s.label), el('span', { class: 'sr-only' }, paren(site, t(s.status === 'known' ? words.known : words.learning)))))),
          first ? legend(t) : null) : null,
        c.todo?.length ? el('div', { class: 'cap-todo' }, c.todo.map(x => todoNote(site, x))) : null) : null));
}

/* ---------- radar ---------- */
const W = 440, H = 292, CX = W / 2, CY = 142, R = 96;
const point = (i, n, r) => { const a = -Math.PI / 2 + i * 2 * Math.PI / n; return [CX + r * Math.cos(a), CY + r * Math.sin(a)]; };
const pts = list => list.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
/** Long axis names go on two lines so the chart stays inside its box on a phone. */
function wrap(text, max = 14) {
  if (text.length <= max) return [text];
  const words = text.split(/(?<=[\s／/])/);
  if (words.length < 2) return [text];
  let best = 1, bestDiff = Infinity;
  for (let i = 1; i < words.length; i++) { const d = Math.abs(words.slice(0, i).join('').length - words.slice(i).join('').length); if (d < bestDiff) { bestDiff = d; best = i; } }
  return [words.slice(0, best).join('').trim(), words.slice(best).join('').trim()];
}
function chartSvg(site, radar, chart) {
  const t = v => site.t(v);
  const n = radar.axes.length, max = radar.max;
  const label = `${t(chart.label)}${chart.placeholder ? paren(site, t(words.sample)) : ''}${colon(site)}` +
    radar.axes.map(a => `${t(a.label)} ${site.t(words.outOf, { v: chart.values[a.id], max })}`).join(site.lang === 'zh' ? '、' : ', ');
  const svg = el('svg', { class: 'radar-svg', viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': label });
  const rings = el('g', { class: 'radar-grid', 'aria-hidden': 'true' });
  for (let k = 1; k <= max; k++) rings.append(el('polygon', { points: pts(radar.axes.map((_, i) => point(i, n, R * k / max))) }));
  radar.axes.forEach((_, i) => { const [x, y] = point(i, n, R); rings.append(el('line', { x1: CX, y1: CY, x2: x.toFixed(1), y2: y.toFixed(1) })); });
  const shape = radar.axes.map((a, i) => point(i, n, R * Math.max(0, Math.min(max, chart.values[a.id])) / max));
  const area = el('g', { class: `radar-area${chart.placeholder ? ' is-sample' : ''}`, 'aria-hidden': 'true' },
    el('polygon', { points: pts(shape) }), ...shape.map(([x, y]) => el('circle', { cx: x.toFixed(1), cy: y.toFixed(1), r: 4 })));
  const labels = el('g', { class: 'radar-labels', 'aria-hidden': 'true' });
  radar.axes.forEach((a, i) => {
    const [x, y] = point(i, n, R + 16);
    const dx = x - CX, anchor = Math.abs(dx) < 1 ? 'middle' : dx > 0 ? 'start' : 'end';
    const lines = wrap(t(a.label));
    const top = y < CY - 1 ? y - (lines.length - 1) * 16 - 2 : y > CY + 1 ? y + 12 : y + 5 - (lines.length - 1) * 8;
    lines.forEach((line, j) => labels.append(el('text', { x: x.toFixed(1), y: (top + j * 16).toFixed(1), 'text-anchor': anchor }, line)));
  });
  svg.append(rings, area, labels);
  if (chart.placeholder) svg.append(el('text', { class: 'radar-stamp', x: CX, y: CY + 8, 'text-anchor': 'middle', 'aria-hidden': 'true' }, t(words.sample)));
  return svg;
}
/** The radar tile: the charts side by side (stacked on a phone), the "illustrative" note, and the numbers as a table. */
export function radarTile(site) {
  const radar = site.radar;
  if (!radar?.axes?.length || !radar.charts?.length) return null;
  const t = v => site.t(v);
  const sample = radar.charts.some(c => c.placeholder);
  return el('section', { class: 't c4 radar-tile', 'aria-labelledby': 'radar-h' },
    el('div', { class: 'row between radar-head' },
      el('h3', { class: 'tt', id: 'radar-h' }, t(words.radarTitle), sample ? el('span', { class: 'badge dashed' }, t(words.sample)) : null)),
    el('p', { class: 'p' }, t(words.radarLead)),
    sample ? el('p', { class: 'radar-note' }, el('b', {}, t(words.sample)), colon(site), t(words.sampleNote)) : null,
    el('div', { class: 'radar-charts' }, radar.charts.map(c => el('figure', { class: 'radar' },
      el('figcaption', {}, el('b', {}, t(c.label)), c.placeholder ? el('span', { class: 'badge dashed' }, t(words.sample)) : null),
      chartSvg(site, radar, c)))),
    el('details', { class: 'radar-data' }, el('summary', {}, t(words.numbers)),
      el('div', { class: 'table-wrap' }, el('table', {},
        el('thead', {}, el('tr', {}, el('th', { scope: 'col' }, t(words.axis)), radar.charts.map(c => el('th', { scope: 'col' }, t(c.label), c.placeholder ? paren(site, t(words.sample)) : '')))),
        el('tbody', {}, radar.axes.map(a => el('tr', {}, el('th', { scope: 'row' }, t(a.label)),
          radar.charts.map(c => el('td', {}, site.t(words.outOf, { v: c.values[a.id], max: radar.max }))))))))));
}

/* ---------- the languages-and-tools table ---------- */
const KIND_ORDER = ['language', 'framework', 'tool'];
export function toolsTile(site, c) {
  const t = v => site.t(v);
  const id = `cap-${c.id}`;
  const groups = KIND_ORDER.map(k => [k, c.rows.filter(r => r.kind === k)]).filter(([, rows]) => rows.length);
  return el('section', { class: 't c4 cap-tile tools-tile', id, 'aria-labelledby': `${id}-h` },
    el('div', { class: 'cap-head' },
      el('span', { class: 'icon-box sm', 'aria-hidden': 'true' }, t(c.label).trim().charAt(0)),
      el('h3', { class: 'tt', id: `${id}-h` }, t(c.label))),
    c.text ? el('p', { class: 'cap-belief' }, t(c.text)) : null,
    el('div', { class: 'table-wrap' }, el('table', { class: 'tools-table' },
      el('thead', {}, el('tr', {}, el('th', { scope: 'col' }, t(words.name)), el('th', { scope: 'col' }, t(words.level)), el('th', { scope: 'col' }, t(words.projects)))),
      groups.map(([kind, rows]) => el('tbody', {},
        el('tr', { class: 'group' }, el('th', { scope: 'colgroup', colspan: '3' }, t(words.kinds[kind]))),
        rows.map(r => el('tr', {},
          el('th', { scope: 'row' }, r.name),
          el('td', { class: 'lvl' }, r.level && words.levels[r.level] ? el('span', { class: 'lvl-tag' }, t(words.levels[r.level])) : el('span', { class: 'todo-note' }, t(words.todo))),
          el('td', { class: 'used' }, ...refList(site, r.projects), r.note ? el('span', { class: 'k used-note' }, r.projects?.length ? ` · ${t(r.note)}` : t(r.note)) : null))))))));
}
