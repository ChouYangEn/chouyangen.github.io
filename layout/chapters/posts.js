// Part of layout/chapters.js, moved here unchanged (2026-12-14): the pieces the writing, log and topic pages share: badges, post rows and cards, the ADR card, log rows, intro tiles, filter chips.
// Pages import these names from layout/chapters.js as before; see docs/handoff/20261214-architecture-refactor.md.
import { el, linkAttrs } from '../../core/site.js';
import { epLabel } from '../../core/columns.js';
import { adrParts, adrLead, adrLabelKind } from '../../core/posts.js';
import { copy } from './copy.js';
import { isVisited, seriesColor, extra, icons, iconBox } from './marks.js';

/* ---------- writing, log and topics: the pieces the new pages share ---------- */
/** A small label that marks unfinished content: draft, sample, planned, Chinese only. Always visible, never only a colour. */
export const badge = (site, key, cls = '') => el('span', { class: `badge${cls ? ` ${cls}` : ''}` }, site.t(copy[key]));
/** Mark a node as developer-only (hidden from visitors by CSS, see .dev-only in chapters.css). */
export const devOnly = node => { node.classList.add('dev-only'); return node; };
export const kindOf = (site, post) => site.t(copy.kinds[post.kind] ?? { zh: post.kind, en: post.kind });
export const topicName = (site, id) => { const x = site.topic(id); return x ? site.t(x.label) : id; };
export const postHref = post => `post.html?id=${post.hash ?? post.id}`;   // 網址用短 hash；舊的 ?id=<代號> 照樣開得起來
/** "Chinese only" when the English page is showing borrowed Chinese text. */
const zhOnly = (site, text) => site.lang === 'en' && text?.enMissing ? badge(site, 'zhOnly', 'soft') : null;
/** "Developer only" on a post a visitor cannot see (sample, reviewed: false or "final"); such posts only reach the developer's page (core/site.js), so a
    visitor never sees this badge. Two kinds (core/posts.js reviewState): "Not reviewed" (grey) and "Final check" (outlined in the accent colour) —
    a post the author has read once and is giving a last look; still hidden from visitors. */
export const devBadge = (site, post) => post && !post.sample && !site.isPublicPost(post)
  ? post.review === 'final' ? badge(site, 'devFinal', 'dashed dev-only dev-final') : badge(site, 'devOnly', 'soft dev-only') : null;   // samples carry their own badge
/** At the top of a page a visitor cannot see (developer only): a clear note that this is not public yet and how to publish it. */
export const devHiddenNotice = (site, what, post = null) => el('div', { class: 't c4 dev-hidden-note dev-only', role: 'note' },
  site.t(post?.review === 'final' ? copy.devHiddenNoteFinal : copy.devHiddenNote, { what: site.t(what) }));
/** Beside a count of posts, for the developer only: "Developer: all N / public M" (null for a visitor, whose list is already the public one). */
export const devCounts = (site, posts) => site.viewer === 'developer' ? site.t(copy.devCounts, { all: posts.length, pub: posts.filter(site.isPublicPost).length }) : null;

/** One post in a list: title, a line of summary, kind · topics · date. Planned posts are faded and are not links. */
export function postRow(site, post, { topics = true, summary = true } = {}) {
  const t = k => site.t(k);
  const meta = [kindOf(site, post), topics && post.topics.length ? post.topics.map(id => topicName(site, id)).join(site.lang === 'zh' ? '、' : ', ') : null, post.date].filter(Boolean).join(' · ');
  const parts = [
    el('span', { class: 'post-title' }, t(post.title), zhOnly(site, post.title)),
    summary && post.summary && el('span', { class: 'p post-sum' }, t(post.summary)),
    el('span', { class: 'post-meta' }, el('span', { class: 'k' }, meta), post.sample && badge(site, 'sample'), devBadge(site, post), post.planned && badge(site, 'planned', 'soft'))];
  return post.planned ? el('div', { class: 'post-row is-planned' }, ...parts) : el('a', { class: 'post-row', href: postHref(post) }, ...parts);
}

/** The icon of a kind of post (icons above); an unknown kind gets the pen. */
const KIND_ICON = { research: 'flask', article: 'pen', tutorial: 'book', note: 'bookmark' };
export const kindIcon = kind => (icons[KIND_ICON[kind]] ?? icons.pen)();
/**
 * One post as a simple card (the Writing page): the kind's icon and name, the title, one line of summary, then the series and episode when the post
 * is in one (core/columns.js episodeOf) and the date. A planned post is faded and is not a link.
 */
export function postCard(site, post, episode = null) {
  const t = k => site.t(k);
  const visited = !post.planned && isVisited(post.id);
  // the series banner: same fixed colour (seriesColor) for every post of the same series, so a glance at the grid groups them even unsorted
  const seriesTag = episode && el('span', { class: 'series-tag', style: `--sc:${seriesColor(episode.series.id)}`, title: site.t(copy.seriesTagTitle, { name: t(episode.series.title) }) }, t(episode.series.title));
  const parts = [
    el('span', { class: 'post-card-head', 'data-visited-label': visited ? t(copy.visitedBadge) : null },
      el('span', { class: `icon-box sm kind-${post.kind}`, 'aria-hidden': 'true' }, kindIcon(post.kind)),
      el('span', { class: 'k' }, kindOf(site, post)), post.sample && badge(site, 'sample'), devBadge(site, post), post.planned && badge(site, 'planned', 'soft')),
    seriesTag,
    el('span', { class: 'post-title' }, t(post.title), zhOnly(site, post.title)),
    post.summary && el('span', { class: 'p post-sum' }, t(post.summary)),
    el('span', { class: 'post-meta post-foot' },
      episode && el('span', { class: 'k post-ep' }, `${t(episode.series.title)} · ${epLabel(episode.n)}`),
      post.date && el('span', { class: 'k' }, post.date))];
  return post.planned ? el('div', { class: 't post-card is-planned' }, ...parts)
    : el('a', { class: `t post-card${visited ? ' is-visited' : ''}`, href: postHref(post) }, ...parts);
}

/** A research post as a larger card: kind, ADR and sample labels, the title, the summary, the decision in one line, topics and date. */
export function researchCard(site, post) {
  const t = k => site.t(k);
  const meta = [post.topics.map(id => topicName(site, id)).join(site.lang === 'zh' ? '、' : ', '), post.date].filter(Boolean).join(' · ');
  return el('a', { class: 'research-card', href: postHref(post) },
    el('span', { class: 'post-meta' }, el('span', { class: 'k' }, kindOf(site, post)), post.adr && badge(site, 'adrBadge', 'dashed'), post.sample && badge(site, 'sample'), devBadge(site, post)),
    el('span', { class: 'post-title' }, t(post.title), zhOnly(site, post.title)),
    post.summary && el('span', { class: 'p post-sum' }, t(post.summary)),
    post.adr && el('span', { class: 'p research-decision' }, el('b', {}, t(copy.adrDecision), site.lang === 'zh' ? '：' : ': '), t(post.adr.decision)),
    meta && el('span', { class: 'k' }, meta));
}

/**
 * One ADR text field: as written when it has no labels and no line break; with "\n", or with "好處：…。代價：…" written in one paragraph,
 * one <p> per part (core/posts.js adrParts). A label at the start of a part ("好處：", "Costs:") is drawn as a small tag (.adr-tag) in the
 * text's line, the text running on after it to the right edge; its tone says the kind (adrLabelKind: pro, con, or neutral), the word itself
 * is always there. A long neutral label (more a sentence than a label) and the lead word of a bullet line stay bold text (.adr-label).
 * A label alone on its line sits close to the lines it heads (.is-head); bullet lines ("・…") hang their bullet (.is-bullet).
 */
const TAG_MAX = { zh: 10, en: 24 };
function adrLabel(site, l) {
  const kind = adrLabelKind(l.label);
  if (l.bullet || (!kind && l.label.length > TAG_MAX[site.lang === 'en' ? 'en' : 'zh'])) return el('b', { class: 'adr-label' }, l.label);
  return el('span', { class: `adr-tag adr-tag-${kind ?? 'note'}` }, l.label);
}
function adrText(site, value, tag = 'span', cls = '') {
  const text = site.t(value), lines = adrParts(text);
  if (!lines) return el(tag, { class: cls || null }, text);
  return el('div', { class: `adr-lines${cls ? ` ${cls}` : ''}` }, lines.map(l => el('p', { class: ['adr-line', l.bullet && 'is-bullet', l.label && !l.text && 'is-head'].filter(Boolean).join(' ') },
    l.label && adrLabel(site, l), l.text && el('span', {}, l.text))));
}

/**
 * The decision, on its grey card: no longer one bold block. In parts (adrText) the first part is a little stronger
 * (.adr-decision > .adr-line:first-child); one paragraph gets its first sentence a little stronger (core/posts.js adrLead) and the rest in
 * the normal weight.
 */
function adrDecision(site, value) {
  const text = site.t(value);
  if (adrParts(text)) return adrText(site, value, 'span', 'adr-decision');
  const split = adrLead(text);
  return el('p', { class: 'adr-decision' }, split ? [el('strong', { class: 'adr-lead' }, split.lead), split.rest] : text);
}

/** The ADR summary card shown before a research post's text: context, options with their trade-offs, decision, consequences, evidence. */
export function adrCard(site, adr) {
  const t = k => site.t(k);
  const row = (key, body) => [el('dt', {}, t(copy[key])), el('dd', {}, body)];
  return el('section', { class: 't c4 adr-card', 'aria-labelledby': 'adr-h' },
    el('b', { class: 'tt', id: 'adr-h' }, t(copy.adrCard)),
    el('dl', {},
      row('adrContext', adrText(site, adr.context)),
      row('adrOptions', el('ol', { class: 'adr-options' }, adr.options.map(o => el('li', {}, el('b', {}, t(o.name)), o.tradeoff && adrText(site, o.tradeoff, 'span', 'p'))))),
      row('adrDecision', adrDecision(site, adr.decision)),
      row('adrConsequences', adrText(site, adr.consequences)),
      adr.evidence.length ? row('adrEvidence', el('ul', { class: 'adr-evidence' }, adr.evidence.map(x => el('li', {},
        x.url ? el('a', linkAttrs(site, x.url), t(x.label), /^https?:/.test(x.url) && el('span', { class: 'ext-mark' })) : t(x.label))))) : null));
}

/** One log line: a mark (the project's icon, ✎ for a hand-written note, G for GitHub), the sentence, its links and labels, the date. */
export function logRow(site, entry, { date = true } = {}) {
  const t = k => site.t(k);
  const links = [
    ...entry.refs.posts.map(id => site.post(id)).filter(p => p && !p.planned).map(p => el('a', { href: postHref(p) }, t(p.title))),
    ...entry.refs.projects.map(s => site.projects.find(p => p.slug === s)).filter(p => p && p !== entry.project).map(p => el('a', linkAttrs(site, p), t(p.title)))];
  const mark = entry.project ? iconBox(site, entry.project, 'xs')
    : el('span', { class: 'icon-box xs', 'aria-hidden': 'true', title: t(entry.source === 'github' ? copy.ghSrc : copy.ownerSrc) }, entry.source === 'github' ? 'G' : '✎');
  const extra = [entry.sample && badge(site, 'sample'), zhOnly(site, entry.text), ...links].filter(Boolean);
  return el('div', { class: `li log-row src-${entry.source}` }, mark,
    el('span', { class: 'grow' },
      el('span', { class: 'entry' }, entry.url ? el('a', linkAttrs(site, entry.url), t(entry.text)) : t(entry.text)),
      extra.length ? el('span', { class: 'log-extra' }, ...extra) : null),
    date && el('span', { class: 'k mono', title: entry.approx ? site.t(copy.approxDate) : null }, entry.approx ? `~${entry.date.slice(0, 7)}` : entry.date));
}

/** The intro tile at the top of the new pages: a small label, the page title, a lead line, and the developer's all-vs-public note (devCounts). */
export const introTile = (site, { label, title, lead, id = 'page-h', cls = 'c4', devNote = null }) => el('section', { class: `t ${cls} intro-tile`, 'aria-labelledby': id },
  label && el('span', { class: 'k' }, label), el('h1', { class: 'h-page', id }, title), lead && el('p', { class: 'lead' }, lead),
  devNote && el('p', { class: 'k dev-counts' }, devNote));
/** A row of filter chips; value is the current id ('' is "all"). */
export function chipRow(site, { label, items, value, onPick }) {
  return el('div', { class: 'chips', role: 'group', 'aria-label': label }, items.map(x =>
    el('button', { class: 'chip', type: 'button', 'aria-pressed': String(value === x.id), onclick: () => onPick(x.id) }, x.label, x.n != null && el('span', { class: 'n' }, String(x.n)))));
}
/** Read and write one filter in the URL query, keeping the other parameters (lang, theme). */
export const queryParam = name => new URLSearchParams(location.search).get(name) ?? '';
export function setQuery(patch) {
  const url = new URL(location.href);
  for (const [k, v] of Object.entries(patch)) v ? url.searchParams.set(k, v) : url.searchParams.delete(k);
  history.replaceState(history.state, '', url);
}
