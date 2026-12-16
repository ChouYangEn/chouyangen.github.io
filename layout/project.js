// Site layout — one project (project.html?id=<slug>). Two tabs on the same page: "for everyone" (what it is, the picture, the facts, open it)
// and "for engineers" (the deep dive from project.deep: role, problem, constraints, architecture, the hardest part, decisions, results,
// conventions, what I would change, evidence). A field the owner has not written says "to be added"; nothing is invented.
// Published research posts whose refs.projects names this project are listed at the end of the engineer view; with none, the tile is left out.
import { loadSite, previewMedia } from '../core/site.js';
import { loadColumns, isPublicSeries, isColumnSeries, seriesHref } from '../core/columns.js';
import { isColumnPost } from '../core/posts.js';
import { isPlay } from '../core/gallery.js';
import { postRow, copy, el, linkAttrs, icons, mountChrome, mountElevator, stage, reveal, drawnCover, iconBox, footerStage, categoryOf, LOAD, badge, keepTheme, researchCard, showcaseBleed, ratingMark, withRating, markRow } from './chapters.js';

const site = await loadSite(LOAD);
const columns = await loadColumns(site);   // already filtered by viewer (core/columns.js): a visitor gets reviewed series and episodes only
mountChrome(site, { pageId: 'gallery' });
mountElevator(site, []);
const main = document.getElementById('main');
const slug = new URLSearchParams(location.search).get('id') ?? '';
const project = site.projects.find(p => p.slug === slug);
let tab = location.hash === '#deep' ? 'deep' : 'front';

const words = {
  front: { zh: '給大家看', en: 'For everyone' }, deep: { zh: '給工程師看', en: 'For engineers' },
  deepLead: { zh: '信念 → 機制 → 可驗證的例子。數字一定帶脈絡；沒量過的寫明是怎麼來的。', en: 'Belief → mechanism → a verifiable example. Every number carries its context; unmeasured ones say where they come from.' },
  members: { zh: '裡面的 {n} 個{noun}', en: 'The {n} {noun} inside' },
  membersLead: { zh: '點一個看它的原始碼與說明。', en: 'Pick one for its source and README.' },
  downloads: { zh: '下載（Windows 執行檔）', en: 'Download (Windows executables)' },
  shotTodo: { zh: '截圖待補：現在這張是依名稱畫的示意圖。', en: 'Screenshots to come: this picture is drawn from the name.' },
  noDeep: { zh: '這件作品的詳情說明還沒寫。', en: 'The details for this project are not written yet.' },
  role: { zh: '角色', en: 'Role' }, problem: { zh: '問題', en: 'The problem' }, constraints: { zh: '限制', en: 'Constraints' },
  pipeline: { zh: '一行架構', en: 'Architecture in one line' }, architecture: { zh: '邊界為何這樣切', en: 'Why the boundaries sit here' },
  hardest: { zh: '最難的一件事', en: 'The hardest part' }, decisions: { zh: '決策', en: 'Decisions' }, results: { zh: '結果', en: 'Results' },
  conventions: { zh: '替團隊定下的規範', en: 'Conventions set for the team' }, change: { zh: '現在回頭會改什麼', en: 'What I would change' },
  evidence: { zh: '可查的證據', en: 'Evidence' }, private: { zh: '私有，不公開', en: 'Private' },
  topic: { zh: '題目', en: 'Question' }, choice: { zh: '選了什麼', en: 'Chosen' }, why: { zh: '為什麼', en: 'Why' }, cost: { zh: '代價', en: 'Cost' },
  topics: { zh: '主題', en: 'Topics' }, others: { zh: '其他代表作', en: 'Other featured work' }, back: { zh: '回到作品', en: 'Back to works' },
};

function render() {
  const t = (k, v) => site.t(k, v);
  if (!project) {
    document.title = `${site.name} — ${t(copy.notFound)}`;
    return paint([el('div', { class: 't c4 notfound' }, el('h1', { class: 'h-page' }, t(copy.notFound)), el('p', {}, el('a', { class: 'pill pill-dark', href: 'gallery.html' }, t(words.back))))]);
  }
  const p = project, title = t(p.title), d = p.deep && typeof p.deep === 'object' ? p.deep : null;
  document.title = `${site.name} — ${title}`;
  const openLabel = p.type === 'game' ? t(copy.play) : t(copy.openIt);
  const head = el('section', { class: 't c4 post-head proj-head', 'aria-labelledby': 'proj-h' },
    el('div', { class: 'row' }, iconBox(site, p), el('span', { class: 'k' }, categoryOf(site, p), ' · ', p.external ? t(copy.external) : t(copy.hosted), p.added ? ` · ${p.added.slice(0, 4)}` : ''), ratingMark(site, p, { said: true })),
    p.positioning ? el('span', { class: 'positioning' }, t(p.positioning)) : null,
    el('h1', { class: 'h-page', id: 'proj-h' }, title, p.focus ? badge(site, 'featuredBadge') : null),
    el('p', { class: 'lead' }, t(p.summary)),
    el('div', { class: 'tags' }, p.tags.map(s => el('span', { class: 'tag' }, s))),
    el('div', { class: 'actions' },
      el('a', { class: 'pill pill-dark', ...linkAttrs(site, p) }, openLabel),
      p.repo && p.repo !== p.url && el('a', { class: 'pill pill-line', ...linkAttrs(site, p.repo) }, t(copy.source), el('span', { class: 'ext-mark' }))));

  // the two tabs; the choice is kept in the hash so a link can open the engineer view directly
  const panels = {};
  const tabBtn = key => el('button', { class: 'tab', type: 'button', role: 'tab', id: `tab-${key}`, 'aria-selected': String(tab === key), 'aria-controls': `panel-${key}`,
    onclick: () => { tab = key; history.replaceState(history.state, '', location.pathname + location.search + (key === 'deep' ? '#deep' : '')); show(); } }, t(words[key]));
  const tabs = el('div', { class: 'tabs c4', role: 'tablist', 'aria-label': title }, tabBtn('front'), tabBtn('deep'));
  const show = () => {
    for (const key of ['front', 'deep']) { panels[key].hidden = key !== tab; tabs.querySelector(`#tab-${key}`).setAttribute('aria-selected', String(tab === key)); }
    reveal(document);
  };

  /* ---- for everyone ---- */
  const facts = el('article', { class: 't c2 case' },
    el('ul', { class: 'facts' },
      el('li', {}, el('b', {}, t(copy.kind)), copy.types[p.type] ? t(copy.types[p.type]) : p.type),
      el('li', {}, el('b', {}, t(copy.where)), p.external ? t(copy.external) : t(copy.hosted)),
      // games and playgrounds are listed without a date (it is in the game's own README), so no row and no 'to be added'
      isPlay(p) ? null : el('li', {}, el('b', {}, t(copy.added)), p.added ?? t(copy.todo)),
      Array.isArray(p.topics) && p.topics.length ? el('li', {}, el('b', {}, t(words.topics)), el('span', { class: 'row gap-8', style: 'flex-wrap:wrap' },
        p.topics.map(id => site.topic(id)).filter(x => x?.public).map(x => el('a', { class: 'pill pill-soft pill-sm', href: `topic.html?id=${x.id}` }, t(x.label))))) : null),
    d?.role && el('div', { class: 'story' }, el('span', { class: 'k' }, t(words.role)), el('p', { class: 'p' }, t(d.role))));
  const picture = el('div', { class: `t c2 case case-pic${p.cover ? ' has-shot' : ''}` }, previewMedia(site, p, { cover: p.cover ? undefined : drawnCover(site, p) }),
    // real screenshots still to be taken (coverTodo): said in words under the drawn cover
    p.coverTodo && !p.cover ? el('span', { class: 'k shot-todo' }, t(words.shotTodo)) : null);
  // a collection's members: the ones with a real screenshot as the full-bleed showcase card, the rest as small tiles with their own mark
  const members = p.members ?? [];
  const memberTiles = members.length ? [
    el('div', { class: 'sec-h', id: 'members' }, el('div', { class: 'stack' }, el('h2', { class: 'h-sec' }, t(words.members, { n: members.length, noun: t(p.memberNoun) }))), el('span', { class: 'k' }, t(words.membersLead))),
    ...members.filter(m => m.cover).map(m => showcaseBleed(site, m, { meta: [m.version, (m.tags ?? []).join(' / ')].filter(Boolean).join(' · ') })),
    ...members.filter(m => !m.cover).map(m => el('a', { class: 't mini member', ...linkAttrs(site, m), 'aria-label': withRating(site, m, `${t(copy.source)}：${t(m.title)}`) },
      markRow(site, m), el('b', {}, t(m.title)), el('span', { class: 'p' }, el('span', { class: 'ver' }, m.version ?? ''), m.version ? ' · ' : '', t(m.summary)))),
    // each member that has a GitHub release: one pill to its release page (the cards above are whole links, so the pills cannot live inside them)
    members.some(m => m.download) ? el('article', { class: 't c2 member-downloads' },
      el('span', { class: 'k' }, t(words.downloads)),
      el('div', { class: 'row gap-8', style: 'flex-wrap:wrap;margin-top:10px' }, members.filter(m => m.download).map(m =>
        el('a', { class: 'pill pill-line pill-sm', ...linkAttrs(site, m.download) }, t(m.title), m.version ? ` ${m.version}` : '', el('span', { class: 'ext-mark' }))))) : null,
  ] : [];
  const others = site.featured.filter(x => x.slug !== p.slug);
  panels.front = el('div', { class: 'grid grid-auto tab-panel', id: 'panel-front', role: 'tabpanel', 'aria-labelledby': 'tab-front' },
    picture, facts,
    ...memberTiles,
    others.length ? el('div', { class: 'sec-h' }, el('h2', { class: 'h-sec' }, t(words.others))) : null,
    ...others.map(x => el('a', { class: 't mini', href: `project.html?id=${x.slug}`, 'aria-label': withRating(site, x, t(x.title)) }, markRow(site, x), el('b', {}, t(x.title)), el('span', { class: 'p' }, categoryOf(site, x), ' · ', t(x.summary)))));

  /* ---- for engineers ---- */
  const todo = () => el('span', { class: 'todo-note' }, t(copy.todo));
  const sect = (key, cls, body) => el('section', { class: `t ${cls} deep-tile${body ? '' : ' todo-tile'}`, 'aria-labelledby': `deep-${key}` },
    el('h2', { class: 'k', id: `deep-${key}` }, t(words[key])), body ?? todo());
  const text = v => v ? el('p', { class: 'p deep-text' }, t(v)) : null;
  const list = v => Array.isArray(v) && v.length ? el('ul', { class: 'deep-list' }, v.map(x => el('li', {}, t(x)))) : null;
  const decisions = Array.isArray(d?.decisions) && d.decisions.length ? el('div', { class: 'dec-list' }, d.decisions.map(x => el('div', { class: 'dec' },
    el('b', { class: 'dec-topic' }, t(x.topic)),
    el('dl', {}, el('dt', {}, t(words.choice)), el('dd', {}, t(x.choice)), el('dt', {}, t(words.why)), el('dd', {}, t(x.why)),
      x.cost && el('dt', {}, t(words.cost)), x.cost && el('dd', {}, t(x.cost)))))) : null;
  const results = Array.isArray(d?.results) && d.results.length ? el('div', { class: 'res-grid' }, d.results.map(x => el('div', { class: 'res' },
    el('span', { class: 'res-value' }, x.value), el('span', { class: 'p' }, t(x.label)), x.note && el('span', { class: 'k res-note' }, t(x.note))))) : null;
  const evidence = Array.isArray(d?.evidence) && d.evidence.length ? el('ul', { class: 'deep-list ev-list' }, d.evidence.map(x => el('li', {},
    x.url ? el('a', linkAttrs(site, x.url), t(x.label), /^https?:/.test(x.url) && el('span', { class: 'ext-mark' })) : [el('span', {}, t(x.label)), ' ', badge(site, 'privateBadge', 'soft')]))) : null;
  const pipe = d?.pipeline ? el('code', { class: 'pipe' }, d.pipeline) : null;
  panels.deep = el('div', { class: 'grid grid-auto tab-panel', id: 'panel-deep', role: 'tabpanel', 'aria-labelledby': 'tab-deep' },
    el('div', { class: 't c4 deep-lead' }, el('p', { class: 'p' }, t(words.deepLead)), !d && el('p', {}, todo(), ' ', t(words.noDeep))),
    sect('role', 'c2', text(d?.role)), sect('problem', 'c2', text(d?.problem)),
    sect('pipeline', 'c4', pipe),
    sect('constraints', 'c2', list(d?.constraints)), sect('architecture', 'c2', list(d?.architecture)),
    sect('hardest', 'c4', text(d?.hardest)),
    sect('decisions', 'c4', decisions),
    sect('results', 'c4', results),
    sect('conventions', 'c2', list(d?.conventions)), sect('change', 'c2', text(d?.change)),
    sect('evidence', 'c4', evidence),
    researchTile(t, p));

  paint([head, tabs, panels.front, panels.deep]);
  show();
}

/** The columns and writing that name this project (refs.projects), for the details page; links go to column.html (that series opened) and to
 *  each post. Everything comes from the viewer's own lists (site.postsBy, loadColumns), so a visitor never sees an unreviewed post or series.
 *  null when there is nothing, so no empty tile is drawn. */
function researchTile(t, p) {
  const posts = site.postsBy({ status: 'published', project: p.slug });
  const ids = new Set(posts.map(x => x.id));
  const series = columns.filter(s => isColumnSeries(s) && (s.id === p.slug || s.episodes.some(e => ids.has(e.id))));
  const loose = posts.filter(x => !isColumnPost(x));
  if (!series.length && !loose.length) return null;
  const seriesCard = s => el('a', { class: 'li', href: seriesHref(s) },
    el('span', { class: 'grow' }, el('b', {}, t(s.title)), s.dek ? el('span', { class: 'k', style: 'display:block' }, t(s.dek)) : null),
    !isPublicSeries(s) && badge(site, 'devOnly', 'soft dev-only'),   // developer: this series is not public yet
    el('span', { class: 'k mono' }, t(copy.seriesEpisodesN, { n: s.episodes.filter(e => !e.planned).length })), icons.arrow());
  return el('section', { class: 't c4 research-tile', 'aria-labelledby': 'deep-research' },
    el('h2', { class: 'k', id: 'deep-research' }, t(copy.relatedReading)),
    series.length ? el('div', {}, el('b', { class: 'tt' }, t(copy.sColumns)), el('div', {}, series.map(seriesCard))) : null,
    loose.length ? el('div', { style: 'margin-top:16px' }, el('b', { class: 'tt' }, t(copy.sWriting)),
      el('div', { class: 'research-grid' }, loose.filter(x => x.kind === 'research').map(x => researchCard(site, x))),
      el('div', { class: 'post-list' }, loose.filter(x => x.kind !== 'research').map(x => postRow(site, x, { topics: false })))) : null);
}

function paint(children) {
  main.replaceChildren(stage(2, { id: 'project-stage', plain: true, children: [el('div', { class: 'grid grid-auto', style: 'padding-top:24px' }, ...children.filter(Boolean))] }));
  document.querySelector('footer.lv')?.remove();
  main.after(footerStage(site));
  keepTheme(document);
  reveal(document);
}
site.onLang(render);
addEventListener('hashchange', () => { tab = location.hash === '#deep' ? 'deep' : 'front'; render(); });
