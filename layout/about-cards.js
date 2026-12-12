// Site layout — About: the ability cards, the radar and the languages-and-tools tile (data: site.json `capabilities` and `radar`, format in
// core/README.md "關於頁：能力卡與雷達圖"). A card shows the belief in a sentence or two; how I act on it, the examples and the techniques are
// behind "how and examples" (a <details>), so the page reads short and opens deep. The tools are tag groups (languages, frameworks, tools) with
// how many projects use each; the full table (level, which projects) is behind "see where each is used". Anything the owner has not written yet
// is labelled "to be added". The radar is one chart with up to three layers, every score with its evidence; while `draft` is true it carries a badge and the note.
import { el } from '../core/site.js';
import { viewerRender } from '../core/dev-mode.js';

export const words = {
  cardsTitle: { zh: '我怎麼做事', en: 'How I work' },
  cardsLead: { zh: '一張卡一個想法；點開看做法和例子。', en: 'One belief a card; open it for how and examples.' },
  moreHow: { zh: '做法與例子', en: 'How and examples' },
  usedWhere: { zh: '看用在哪些作品', en: 'See where each is used' },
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
  radarTitle: { zh: '能力、投入與興趣', en: 'Skills, time and interest' },
  radarLead: { zh: '{n} 個軸疊 {k} 層：{names}。指向或點一個軸，看每個分數的依據。', en: '{n} axes, {k} layers: {names}. Point at or tap an axis to see the evidence behind each score.' },
  draft: { zh: '初稿', en: 'Draft' },
  asOf: { zh: '資料截至 {date}', en: 'data as of {date}' },
  inferred: { zh: '推測', en: 'inferred' },
  layers: { zh: '圖層：按一下隱藏或顯示', en: 'Layers: press to hide or show' },
  chartLabel: { zh: '雷達圖：軸名稱是按鈕，按了在旁邊顯示三個分數和依據', en: 'Radar chart: the axis names are buttons that show the three scores and their evidence' },
  pickAxis: { zh: '指向、點或用 Tab 選一個軸；方向鍵換軸。', en: 'Point at, tap or Tab to an axis; arrow keys move between axes.' },
  from: { zh: '依據作品', en: 'From' },
  numbers: { zh: '看全部的數字與依據', en: 'Show all the numbers and evidence' },
  axis: { zh: '軸', en: 'Axis' },
  outOf: { zh: '{v} / {max}', en: '{v} / {max}' },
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

/** One ability card (not the table one): the belief, the deep-dive links, and the rest behind "how and examples". */
export function cardTile(site, c, { first = false } = {}) {
  const t = v => site.t(v);
  const todo = c.placeholder || !c.text;
  const id = `cap-${c.id}`;
  const more = [
    c.how?.length ? el('div', { class: 'cap-part' }, el('span', { class: 'k' }, t(words.how)), el('ul', { class: 'cap-list' }, c.how.map(h => el('li', {}, t(h))))) : null,
    c.examples?.length ? el('div', { class: 'cap-part' }, el('span', { class: 'k' }, t(words.examples)),
      el('ul', { class: 'cap-list' }, c.examples.map(x => el('li', {}, t(x.text), x.projects?.length ? el('span', { class: 'cap-refs' }, ...refList(site, x.projects)) : null)))) : null,
    c.skills?.length ? el('div', { class: 'cap-part' },
      el('span', { class: 'k' }, t(words.stack)),
      el('ul', { class: 'skills' }, c.skills.map(s => el('li', { class: `skill is-${s.status === 'known' ? 'known' : 'learning'}` },
        t(s.label), el('span', { class: 'sr-only' }, paren(site, t(s.status === 'known' ? words.known : words.learning)))))),
      first ? legend(t) : null) : null,
    c.todo?.length ? el('div', { class: 'cap-todo dev-only' }, c.todo.map(x => todoNote(site, x))) : null,
  ].filter(Boolean);
  return el('article', { class: `t c2 cap-tile${todo ? ' todo-tile' : ''}`, id, 'aria-labelledby': `${id}-h` },
    el('div', { class: 'cap-head' },
      el('span', { class: `icon-box sm${todo ? ' dashed' : ''}`, 'aria-hidden': 'true' }, t(c.label).trim().charAt(0)),
      el('h3', { class: 'tt', id: `${id}-h` }, t(c.label), todo ? el('span', { class: 'badge dashed dev-only' }, t(words.cardTodo)) : null)),
    c.text ? el('p', { class: 'cap-belief' }, t(c.text)) : null,
    c.deep?.length ? el('p', { class: 'cap-deep' }, el('span', { class: 'k' }, t(words.deepLinks), colon(site)), ...refList(site, c.deep, '#deep')) : null,
    more.length ? el('details', { class: 'cap-more' }, el('summary', {}, t(words.moreHow)), el('div', { class: 'cap-body' }, ...more)) : null);
}

/* ---------- radar: one chart, up to three translucent layers ----------
   Layer k (in data order) wears --radar-k (about.css: three hues that pass the colour-blind and contrast checks, day and night) plus its own line
   style and point shape, so a layer is never told by colour alone. The axis names are real buttons laid over the drawing: pointing at, focusing or
   tapping one shows the three values and their evidence in the panel; the legend buttons hide and show layers. The same numbers and evidence are a
   table under the chart. State (which axis, which layers are off) survives a language switch. */
const W = 440, H = 344, CX = W / 2, CY = 172, R = 112;
const LINE = ['', '7 5', '1.5 5'];                       // solid, dashed, dotted
const radarState = { active: 0, off: new Set() };
const point = (i, n, r) => { const a = -Math.PI / 2 + i * 2 * Math.PI / n; return [CX + r * Math.cos(a), CY + r * Math.sin(a)]; };
const pts = list => list.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
const clamp = (v, max) => Math.max(0, Math.min(max, Number(v) || 0));
/** The point shape of layer k, centred on (x, y): a circle, a square, a diamond (biggest last in the data, drawn first, so equal values all show). */
function marker(k, x, y) {
  if (k === 0) return el('circle', { cx: x.toFixed(1), cy: y.toFixed(1), r: 4.5 });
  if (k === 1) return el('rect', { x: (x - 5.5).toFixed(1), y: (y - 5.5).toFixed(1), width: 11, height: 11 });
  return el('polygon', { points: pts([[x, y - 9], [x + 9, y], [x, y + 9], [x - 9, y]]) });
}
/** A small key: the layer's line style with its point shape on it. */
const swatch = k => el('svg', { class: `radar-key k${k + 1}`, viewBox: '0 0 30 14', 'aria-hidden': 'true', focusable: 'false' },
  el('line', { x1: 2, y1: 7, x2: 28, y2: 7, 'stroke-dasharray': LINE[k] || null }), marker(k, 15, 7));
const layerName = (site, l) => `${site.t(l.label)}${l.inferred ? paren(site, site.t(words.inferred)) : ''}`;
const score = (l, a) => l.scores?.[a.id] ?? { value: 0, basis: null, projects: [] };

/** The note under the lead: the draft note while `draft` is true, and the date of the records the evidence was counted from. */
function noteLine(site, radar) {
  const parts = [radar.draft && radar.note ? site.t(radar.note) : null, radar.asOf ? site.t(words.asOf, { date: radar.asOf }) : null].filter(Boolean);
  return parts.length ? el('p', { class: 'radar-note', role: 'note' }, parts.join(' · ')) : null;
}
/** The radar tile: heading and draft note, the legend, the chart with its axis buttons, the evidence panel, and the table. */
let stopRadarView = null;   // cancels the previous tile's viewerRender when the page is rebuilt (language switch)
export function radarTile(site) {
  stopRadarView?.(); stopRadarView = null;
  const radar = site.radar;
  if (!radar?.axes?.length || !radar.layers?.length) return null;
  const t = v => site.t(v);
  const { axes, max } = radar;
  const layers = radar.layers.slice(0, 3);
  const n = axes.length;
  if (radarState.active >= n) radarState.active = 0;
  const outOf = v => site.t(words.outOf, { v, max });

  // the drawing
  const svg = el('svg', { class: 'radar-svg', viewBox: `0 0 ${W} ${H}`, 'aria-hidden': 'true', focusable: 'false' });
  const grid = el('g', { class: 'radar-grid' });
  for (let k = 1; k <= max; k++) grid.append(el('polygon', { points: pts(axes.map((_, i) => point(i, n, R * k / max))) }));
  const spokes = axes.map((_, i) => { const [x, y] = point(i, n, R); return el('line', { x1: CX, y1: CY, x2: x.toFixed(1), y2: y.toFixed(1) }); });
  grid.append(...spokes);
  const areas = layers.map((l, k) => {
    const shape = axes.map((a, i) => point(i, n, R * clamp(score(l, a).value, max) / max));
    return el('g', { class: `radar-layer k${k + 1}`, 'data-layer': l.id },
      el('polygon', { class: 'area', points: pts(shape), 'stroke-dasharray': LINE[k] || null }),
      ...shape.map(([x, y]) => marker(k, x, y)));
  });
  // invisible wedges: pointing anywhere in an axis's slice picks that axis
  const wedges = el('g', { class: 'radar-hit' }, axes.map((_, i) => {
    const half = Math.PI / n, a = -Math.PI / 2 + i * 2 * Math.PI / n, rr = R + 20;
    const p1 = [CX + rr * Math.cos(a - half), CY + rr * Math.sin(a - half)], p2 = [CX + rr * Math.cos(a + half), CY + rr * Math.sin(a + half)];
    return el('polygon', { points: pts([[CX, CY], p1, p2]), onPointerenter: () => pick(i) });
  }));
  svg.append(grid, ...[...areas].reverse(), wedges);

  // the axis names: buttons placed over the drawing in percent, so they keep their real font size at any width
  const axisButtons = axes.map((a, i) => {
    const [x, y] = point(i, n, R + 10);
    const dx = x - CX, dy = y - CY;
    const tx = dx > 1 ? 0 : dx < -1 ? -100 : -50, ty = Math.abs(dx) < 1 ? (dy < 0 ? -100 : 0) : -50;
    const values = layers.map(l => `${layerName(site, l)} ${outOf(score(l, a).value)}`).join(site.lang === 'zh' ? '、' : ', ');
    return el('button', {
      type: 'button', class: `radar-axis ${tx === 0 ? 'is-start' : tx === -100 ? 'is-end' : 'is-mid'}`, 'aria-controls': 'radar-detail',
      'aria-label': `${t(a.label)}${colon(site)}${values}`,
      style: `left:${(x / W * 100).toFixed(2)}%;top:${(y / H * 100).toFixed(2)}%;transform:translate(${tx}%,${ty}%)`,
      onClick: () => pick(i), onFocus: () => pick(i), onPointerenter: () => pick(i),
      onKeydown: e => {
        const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
        const to = step ? (i + step + n) % n : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : null;
        if (to === null) return;
        e.preventDefault();
        axisButtons[to].focus();
      },
    }, t(a.short ?? a.label));
  });

  // the evidence panel for the chosen axis
  const detail = el('div', { class: 'radar-detail', id: 'radar-detail', 'aria-live': 'polite' });
  const drawDetail = () => {
    const a = axes[radarState.active];
    detail.replaceChildren(
      el('h4', { class: 'radar-detail-h' }, t(a.label)),
      el('ul', { class: 'radar-rows' }, layers.map((l, k) => {
        const s = score(l, a);
        return el('li', { class: `radar-row${radarState.off.has(l.id) ? ' is-off' : ''}` },
          el('div', { class: 'radar-row-h' }, swatch(k), el('b', {}, layerName(site, l)), el('span', { class: 'radar-v' }, outOf(s.value))),
          s.basis ? el('p', { class: 'radar-basis' }, t(s.basis)) : null,
          s.projects?.length ? el('p', { class: 'radar-refs' }, el('span', { class: 'k' }, t(words.from), colon(site)), ...refList(site, s.projects)) : null);
      })));
  };
  function pick(i) {
    if (i === radarState.active && detail.childElementCount) return;
    radarState.active = i;
    spokes.forEach((s, j) => s.classList.toggle('is-on', j === i));
    axisButtons.forEach((b, j) => b.setAttribute('aria-pressed', String(j === i)));
    drawDetail();
  }

  // the legend: one toggle per layer
  const legendButtons = layers.map((l, k) => el('button', {
    type: 'button', class: 'radar-toggle', 'aria-pressed': String(!radarState.off.has(l.id)),
    onClick: e => {
      const off = radarState.off.has(l.id) ? (radarState.off.delete(l.id), false) : (radarState.off.add(l.id), true);
      e.currentTarget.setAttribute('aria-pressed', String(!off));
      areas[k].classList.toggle('is-off', off);
      drawDetail();
    },
  }, swatch(k), el('span', {}, layerName(site, l))));
  layers.forEach((l, k) => areas[k].classList.toggle('is-off', radarState.off.has(l.id)));

  const tile = el('section', { class: 't c4 radar-tile', 'aria-labelledby': 'radar-h' },
    el('div', { class: 'row between radar-head' },
      el('h3', { class: 'tt', id: 'radar-h' }, t(words.radarTitle), radar.draft ? el('span', { class: 'badge dashed' }, t(words.draft)) : null)),
    el('p', { class: 'p' }, site.t(words.radarLead, { n, k: layers.length, names: layers.map(l => layerName(site, l)).join(site.lang === 'zh' ? '、' : ', ') })),
    noteLine(site, radar),
    el('div', { class: 'radar-legend', role: 'group', 'aria-label': t(words.layers) }, legendButtons),
    el('div', { class: 'radar-body' },
      el('figure', { class: 'radar', 'aria-label': t(words.chartLabel) }, el('div', { class: 'radar-plot' }, svg, axisButtons),
        el('figcaption', { class: 'radar-hint' }, t(words.pickAxis))),
      detail),
    el('details', { class: 'radar-data' }, el('summary', {}, t(words.numbers)),
      el('dl', { class: 'radar-how' }, layers.filter(l => l.hint).map(l => el('div', {}, el('dt', {}, layerName(site, l)), el('dd', {}, t(l.hint))))),
      el('div', { class: 'table-wrap' }, el('table', { class: 'radar-table' },
        el('thead', {}, el('tr', {}, el('th', { scope: 'col' }, t(words.axis)), layers.map(l => el('th', { scope: 'col' }, layerName(site, l))))),
        el('tbody', {}, axes.map(a => el('tr', {}, el('th', { scope: 'row' }, t(a.label)),
          layers.map(l => { const s = score(l, a); return el('td', { 'data-label': layerName(site, l) }, el('b', { class: 'radar-v' }, outOf(s.value)), s.basis ? el('span', { class: 'radar-basis' }, t(s.basis)) : null); }))))))));
  pick(radarState.active);
  stopRadarView = viewerRender(v => { tile.hidden = v !== 'developer'; });   // developer only
  return tile;
}

/* ---------- languages and tools: tag groups, the table behind "see where each is used" ---------- */
const KIND_ORDER = ['language', 'framework', 'tool'];
export function toolsTile(site, c) {
  const t = v => site.t(v);
  const id = `cap-${c.id}`;
  const groups = KIND_ORDER.map(k => [k, c.rows.filter(r => r.kind === k)]).filter(([, rows]) => rows.length);
  const noLevels = !c.rows.some(r => r.level && words.levels[r.level]);   // levels not filled in yet: the column and the note about it are developer-only
  const lvlCls = noLevels ? ' dev-only' : '';
  const tag = r => el('span', { class: 'tag' }, r.name, r.projects?.length ? el('span', { class: 'n' }, String(r.projects.length)) : null);
  return el('section', { class: 't c4 cap-tile tools-tile', id, 'aria-labelledby': `${id}-h` },
    el('div', { class: 'cap-head' },
      el('span', { class: 'icon-box sm', 'aria-hidden': 'true' }, t(c.label).trim().charAt(0)),
      el('h3', { class: 'tt', id: `${id}-h` }, t(c.label))),
    c.text ? el('p', { class: `cap-belief${lvlCls}` }, t(c.text)) : null,
    el('div', { class: 'tool-groups' }, groups.map(([kind, rows]) => el('div', { class: 'tool-group' },
      el('span', { class: 'k' }, t(words.kinds[kind])), el('div', { class: 'tags' }, rows.map(tag))))),
    el('details', { class: 'cap-more' }, el('summary', {}, t(words.usedWhere)),
    el('div', { class: 'table-wrap' }, el('table', { class: 'tools-table' },
      el('thead', {}, el('tr', {}, el('th', { scope: 'col' }, t(words.name)), el('th', { scope: 'col', class: lvlCls.trim() || null }, t(words.level)), el('th', { scope: 'col' }, t(words.projects)))),
      groups.map(([kind, rows]) => el('tbody', {},
        el('tr', { class: 'group' }, el('th', { scope: 'colgroup', colspan: '3' }, t(words.kinds[kind]))),
        rows.map(r => el('tr', {},
          el('th', { scope: 'row' }, r.name),
          el('td', { class: `lvl${lvlCls}` }, r.level && words.levels[r.level] ? el('span', { class: 'lvl-tag' }, t(words.levels[r.level])) : el('span', { class: 'todo-note dev-only' }, t(words.todo))),
          el('td', { class: 'used' }, ...refList(site, r.projects), r.note ? el('span', { class: 'k used-note' }, r.projects?.length ? ` · ${t(r.note)}` : t(r.note)) : null)))))))));
}
