// Site layout — one post (post.html?id=…): the title and facts, for a curated note the source card before the text, for a research post the ADR
// summary card (context, options, decision, consequences, evidence) before the text, for an episode of a series (data/columns.json) a quiet
// banner line at the top of the title card (which series, back to its page, "Ep. n of m") and, after the text, the previous and next episode;
// a line when the text is in the other language, the body
// (core/markdown.js through site.postBody, no innerHTML; its pictures open in the viewer of layout/lightbox.js), then related work and posts. A planned post says it is planned;
// a missing body says the text is not up yet; an unknown id says there is no such post; a post that exists but a visitor cannot see yet (not reviewed)
// gets the friendly "still being reviewed" tile (layout/pending.js) without its title, summary, series or any other detail.
import { loadSite } from '../core/site.js';
import { loadColumns, episodeOf, seriesHref } from '../core/columns.js';
import { mountLightbox } from './lightbox.js';
import { pendingTile } from './pending.js';
import { devHiddenNotice, copy, el, linkAttrs, icons, mountChrome, mountElevator, stage, reveal, footerStage, LOAD, badge, devBadge, kindOf, topicName, postRow, postHref, extra, iconBox, keepTheme, adrCard, markVisited } from './chapters.js';

const site = await loadSite(LOAD);
const key = new URLSearchParams(location.search).get('id') ?? '';
const post = site.post(key);
const access = post ? { status: 'open' } : site.postAccess(key);   // not shown to this viewer: reviewing (exists, not reviewed yet) or really missing
const episode = post?.series ? episodeOf(await loadColumns(site), post) : null;
mountChrome(site, { pageId: episode ? 'column' : access.place === 'column' ? 'column' : 'writing' });   // an episode of a column series belongs to the column page
mountElevator(site, []);
const main = document.getElementById('main');
let drawn = 0;   // a newer render (language switch) wins over an older body still loading

async function render() {
  const t = (k, v) => site.t(k, v);
  const run = ++drawn;
  const back = el('a', { class: 'pill pill-line pill-sm', href: 'writing.html' }, t(copy.backWriting));
  if (!post && access.status === 'pending') {   // still being reviewed: no title, no summary, no series — only that it is on its way (layout/pending.js)
    const column = access.place === 'column';
    return paint([pendingTile(site, { what: 'post', back: { href: column ? 'column.html' : 'writing.html', label: t(column ? copy.pendingBackColumn : copy.backWriting) } })]);
  }
  if (!post) {
    document.title = `${site.name} — ${t(copy.postNotFound)}`;
    return paint([el('div', { class: 't c4 notfound' }, el('h1', { class: 'h-page' }, t(copy.postNotFound)), el('p', {}, back))]);
  }
  document.title = `${site.name} — ${t(post.title)}`;
  if (!post.planned) markVisited(post.id);   // reading this page is "having seen it"; a card on writing.html still being planned never counts
  const facts = el('div', { class: 'post-facts' },
    el('span', {}, kindOf(site, post)),
    post.date && el('span', { class: 'mono' }, post.date),
    post.hash && el('span', { class: 'mono post-hash', title: 'hash' }, `#${post.hash}`),
    post.updated && el('span', {}, `${t(copy.updatedOn)} ${post.updated}`),
    ...post.topics.map(id => site.topic(id)?.public ? el('a', { href: `topic.html?id=${id}`, class: 'tag' }, topicName(site, id)) : el('span', { class: 'tag' }, topicName(site, id))),
    post.tags.length ? el('span', { class: 'tags' }, post.tags.map(x => el('span', { class: 'tag' }, x))) : null,
    post.tested?.env && el('span', {}, `${t(copy.testedEnv)}：${post.tested.env}`),
    post.tested?.on && el('span', {}, `${t(copy.testedOn)} ${post.tested.on}`));
  const head = el('section', { class: 't c4 post-head', 'aria-labelledby': 'post-h' },
    episode && seriesBanner(t),
    el('span', { class: 'k row gap-8' }, el('a', { href: 'writing.html' }, t(copy.sWriting)), ' / ', kindOf(site, post), post.adr && badge(site, 'adrBadge', 'dashed'), post.sample && badge(site, 'sample'), devBadge(site, post), post.planned && badge(site, 'planned', 'soft')),
    el('h1', { class: 'h-page', id: 'post-h' }, t(post.title), site.lang === 'en' && post.title.enMissing ? badge(site, 'zhOnly', 'soft') : null),
    post.summary && el('p', { class: 'lead' }, t(post.summary)),
    facts);
  const s = post.source;
  const sourceCard = s && el('section', { class: 't c4 src-card', 'aria-labelledby': 'src-h' },
    el('b', { class: 'tt', id: 'src-h' }, t(copy.sourceCard)),
    el('dl', {},
      el('dt', {}, t(copy.srcTitle)), el('dd', { class: 'src-title' }, s.url ? el('a', linkAttrs(site, s.url), s.title, el('span', { class: 'ext-mark' })) : s.title),
      el('dt', {}, t(copy.srcAuthor)), el('dd', {}, s.author ?? t(copy.todo)),
      s.site && [el('dt', {}, t(copy.srcSite)), el('dd', {}, s.site)],
      s.published && [el('dt', {}, t(copy.srcPublished)), el('dd', { class: 'mono' }, s.published)],
      el('dt', {}, t(copy.srcAccessed)), el('dd', { class: 'mono' }, s.accessed ?? t(copy.todo)),
      s.license && [el('dt', {}, t(copy.srcLicense)), el('dd', {}, s.license)]),
    el('p', { class: 'p' }, t(copy.noteRule)),
    s.url && el('a', { class: 'pill pill-dark pill-sm', ...linkAttrs(site, s.url), style: 'align-self:flex-start' }, t(copy.readOriginal), el('span', { class: 'ext-mark' })));

  // the body: fetched and rendered by core; planned and missing say so in words
  const bodyTile = el('article', { class: 't c4 post-body', 'aria-labelledby': 'post-h' }, el('div', { class: 'prose' }, el('p', { class: 'k' }, '…')));
  const related = relatedTiles(t);
  paint([!post.planned && !post.sample && !site.isPublicPost(post) && devHiddenNotice(site, copy.devWhatPost, post), head, sourceCard, post.adr && adrCard(site, post.adr), bodyTile, episode && seriesNav(t), ...related, el('div', { class: 'sec-h' }, back)]);
  const body = await site.postBody(post, { postUrl: id => postHref(site.post(id) ?? { id }) });
  if (run !== drawn) return;
  const mail = extra(site).contact?.email;
  const prose = el('div', { class: 'prose' },
    body.status === 'planned' ? el('p', { class: 'notice' }, t(copy.plannedPost))
      : body.status === 'missing' ? el('p', { class: 'notice' }, t(copy.bodyMissing))
      : [body.fallback && el('p', { class: 'notice' }, t(copy.onlyIn, { lang: t(copy.langName[body.lang]) })), ...body.nodes],
    post.kind === 'note' && typeof mail === 'string' && mail.includes('@') && el('p', { class: 'post-foot' }, t(copy.takedown), el('a', { href: `mailto:${mail}` }, mail)));
  bodyTile.replaceChildren(prose);
  mountLightbox(site, prose);   // the pictures in the text open large in a viewer (layout/lightbox.js)
  watchTables(prose);
  keepTheme(bodyTile);
}

/**
 * A table wider than the column scrolls sideways in its frame (.md-table in chapters.css). Mark the side that has more (data-more = end,
 * start or both; the frame fades there) and, only while it scrolls, let the keyboard reach it (tabindex 0, a named region).
 */
function watchTables(root) {
  const sync = box => {
    const more = box.scrollWidth - box.clientWidth > 1, atStart = box.scrollLeft < 2, atEnd = box.scrollLeft + box.clientWidth >= box.scrollWidth - 2;
    const side = !more ? null : atStart ? 'end' : atEnd ? 'start' : 'both';
    if (side) box.dataset.more = side; else delete box.dataset.more;
    if (more && !box.hasAttribute('tabindex')) { box.tabIndex = 0; box.setAttribute('role', 'region'); box.setAttribute('aria-label', site.t(copy.tableScroll)); }
    if (!more && box.hasAttribute('tabindex')) { box.removeAttribute('tabindex'); box.removeAttribute('role'); box.removeAttribute('aria-label'); }
  };
  const boxes = [...root.querySelectorAll('.md-table')];
  if (!boxes.length) return;
  const seen = typeof ResizeObserver === 'function' ? new ResizeObserver(entries => entries.forEach(e => sync(e.target))) : null;
  for (const box of boxes) { box.addEventListener('scroll', () => sync(box), { passive: true }); seen?.observe(box); sync(box); }
}

/**
 * The series banner, the first line of the title card of an episode: "Series", the series title (a link to the series on the column or
 * writing page) and where this post stands ("Ep. n of m"; a series of one says so; planned episodes are counted and named). Small and grey
 * above a hairline, so the title stays the loudest thing. The developer also sees when the series itself is not reviewed yet.
 */
function seriesBanner(t) {
  const { series, n, total, planned } = episode;
  const title = t(series.title);
  const where = total === 1 ? t(series.status === 'done' ? copy.epOnlyDone : copy.epOnly) : t(copy.epOf, { n, m: total }) + (planned ? t(copy.epPlanned, { k: planned }) : '');
  return el('p', { class: 'post-series' },
    el('span', { class: 'post-series-name' },
      el('span', { class: 'k' }, t(copy.seriesKicker)),
      el('a', { class: 'post-series-title', href: seriesHref(series), 'aria-label': t(copy.seriesLink, { title }) }, title),
      series.reviewed === false && badge(site, 'devOnly', 'soft dev-only')),
    el('span', { class: 'post-series-n' }, where));
}

/**
 * After the text: the previous and the next episode of the series (planned ones faded, not links). The last episode offers the whole series
 * in the place of "next", so a reader who finished always has somewhere to go; a series of one has no such card (the banner links to the series).
 */
function seriesNav(t) {
  const { series, total, prev, next } = episode;
  if (!prev && !next) return null;
  const step = (p, cls, key) => {
    const parts = [el('span', { class: 'k' }, t(copy[key])), el('b', {}, t(p.title)), p.planned && badge(site, 'planned', 'soft')];
    return p.planned ? el('div', { class: `series-step ${cls} is-planned` }, ...parts) : el('a', { class: `series-step ${cls}`, href: postHref(p), rel: cls }, ...parts);
  };
  const all = el('a', { class: 'series-step next series-step-all', href: seriesHref(series) }, el('span', { class: 'k' }, t(copy.seriesAll)), el('b', {}, t(copy.seriesAllEps, { m: total })));
  return el('nav', { class: 't c4 series-bar', 'aria-label': t(copy.seriesNavLabel, { title: t(series.title) }) },
    el('div', { class: 'series-steps' }, prev && step(prev, 'prev', 'prevEp'), next ? step(next, 'next', 'nextEp') : all));
}

function relatedTiles(t) {
  const work = post.refs.projects.map(s => site.projects.find(p => p.slug === s)).filter(Boolean);
  const posts = post.refs.posts.map(id => site.post(id)).filter(Boolean);
  return [
    work.length && el('section', { class: `t ${posts.length ? 'c2' : 'c4'} related-work` }, el('b', { class: 'tt' }, t(copy.relatedWork)),
      el('div', { class: 'list' }, work.map(p => el('a', { class: 'li', ...linkAttrs(site, p) }, iconBox(site, p, 'sm'), el('b', {}, t(p.title)), icons.up())))),
    posts.length && el('section', { class: `t ${work.length ? 'c2' : 'c4'} writing-tile` }, el('b', { class: 'tt' }, t(copy.relatedPosts)),
      el('div', { class: 'post-list' }, posts.map(p => postRow(site, p, { summary: false }))))].filter(Boolean);
}

function paint(children) {
  main.replaceChildren(stage(4, { id: 'post-stage', plain: true, children: [el('div', { class: 'grid grid-auto', style: 'padding-top:24px' }, ...children.filter(Boolean))] }));
  document.querySelector('footer.lv')?.remove();
  main.after(footerStage(site));
  keepTheme(document);
  reveal(document);
}
site.onLang(render);

// the reading-width switch (see .pw-toggle and :root[data-pw] in chapters.css): the text measure of every card on this page, narrow about
// 34 characters a line, medium (the default) about 40, wide about 52. The choice is kept in this browser only (localStorage "post-width";
// the old "post-width-trial" key of the trial is dropped, not read). Hidden on screens of 900px and less, which are narrower than the columns anyway.
{
  const KEY = 'post-width', widths = [['narrow', 'pwNarrow'], ['mid', 'pwMid'], ['wide', 'pwWide']];
  const apply = w => { document.documentElement.dataset.pw = w; bar.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.w === w))); };
  const label = el('span', { class: 'k', 'aria-hidden': 'true' });
  const buttons = widths.map(([w]) => el('button', { type: 'button', 'data-w': w, onclick: () => { try { localStorage.setItem(KEY, w); } catch {} apply(w); } }));
  const bar = el('div', { class: 'pw-toggle', role: 'group' }, label, ...buttons);
  site.onLang(() => {   // the words follow the language switch
    bar.setAttribute('aria-label', site.t(copy.pwGroup));
    label.textContent = site.t(copy.pwLabel);
    buttons.forEach((b, i) => { b.textContent = site.t(copy[widths[i][1]]); b.title = site.t(copy[`${widths[i][1]}Title`]); });
  });
  document.body.append(bar);
  let saved = 'mid'; try { localStorage.removeItem('post-width-trial'); saved = localStorage.getItem(KEY) || 'mid'; } catch {}
  apply(widths.some(([w]) => w === saved) ? saved : 'mid');
}
