// Site layout — works. One list, each project once: an intro tile with the search box, then the filters (category chips, topic chips, the tag
// and sort selects; all of it in the URL), then one tile per project. A project with a real screenshot (cover) leads with it; the icon stays
// the project's own mark. Resting on a tile shows a closer look (the peek, with the secondary links); on touch the peek is a sheet.
// With no search, category, tag or topic the tiles come in two moods: "problems others got stuck on" (focus: true, each with where it got hard
// and its deep dive) and "made because I wanted it" (everything else). Any filter falls back to one plain grid. The split itself lives in
// core/gallery.js. Games are projects of the category play like any other: there is no second games section here; the games hub (games/)
// is one link away (from the Play filter and from the second mood).
// After the tiles, the works still being made (site.upcomingWorks, no filter) and the upcoming games (layout/upcoming.js): locked cards that
// link nowhere; the games show with no filter or with the Play filter. The arrangement is described in core/README.md, "作品頁的排列".
import { loadSite, createGallery } from '../core/site.js';
import { unfiltered, moods, firstSentence, techTags, pack, isPlay } from '../core/gallery.js';
import { HUB } from '../core/games.js';
import { copy, el, linkAttrs, icons, mountChrome, mountElevator, stage, reveal, iconBox, peekCard, mountPeek, blocksFor, footerStage, categoryOf,
  LOAD, keepTheme, markRow, withRating } from './chapters.js';
import { upcomingSection } from './upcoming.js';

// activity gives project.live (latest release, archived, last update) for the status on each card; without it the status is left out
const site = await loadSite({ ...LOAD, activity: true });
mountChrome(site, { pageId: 'gallery' });
mountElevator(site, []);
const main = document.getElementById('main');
const page = site.page('gallery');
/** Words only this page uses. The opening line is a draft in the owner's voice; ui.worksIntro in data/site.json replaces it. */
const words = {
  intro: { zh: '我做東西有兩種理由：別人解不開的問題，和我自己想用的東西。', en: 'I build for two reasons: problems others couldn\'t crack, and things I wanted to use myself.' },
  hardTitle: { zh: '別人卡住的問題', en: 'Problems others got stuck on' },
  hardLead: { zh: '花最多力氣的幾件。卡片上寫著難在哪，深潛裡有完整的過程。', en: 'The ones that took the most work. Each card says where it got hard; the deep dive has the rest.' },
  freeTitle: { zh: '想做就做', en: 'Made because I wanted it' },
  freeLead: { zh: '為自己的生活做的，做完就自己用著。也有幾個小遊戲。', en: 'Built for my own life, and I use them. A few small games, too.' },
  hardPart: { zh: '難在哪', en: 'Where it got hard' },
  latest: { zh: '最新 {tag}', en: 'latest {tag}' },
  updated: { zh: '{month} 更新', en: 'updated {month}' },
  archived: { zh: '已封存', en: 'Archived' },
  seeMembers: { zh: '看裡面的 {n} 個{noun}', en: 'See the {n} {noun} inside' },
  gamesNote: { zh: '每個遊戲怎麼玩、操作方式和你的最佳紀錄，都在遊戲總覽。', en: 'How each one plays, its controls and your best scores are on the games hub.' },
  shot: { zh: '{title} 的畫面截圖', en: 'Screenshot of {title}' },
  shotTodo: { zh: '截圖待補', en: 'Screenshots to come' },
  sourceLink: { zh: '原始碼', en: 'Source' },
  worksTitle: { zh: '還在做的作品', en: 'Works in progress' },
  worksLead: { zh: '已經做出來、還沒整理成作品的東西。先寫名字和一句話，內容與截圖之後補上。', en: 'Built, but not yet written up as a project. A name and a line for now; the details and screenshots come later.' },
  worksBadge: { zh: '內容待補', en: 'Details to come' },
};

// The skeleton is built once and only its words change on a render, so the search box keeps its focus while the visitor types.
const kicker = el('span', { class: 'k' }), heading = el('h1', { class: 'h-page', id: 'wall-h' }), lead = el('p', { class: 'lead' });
const input = el('input', { type: 'search', id: 'q', autocomplete: 'off' });
const searchLabel = el('label', { class: 'sr-only', for: 'q' });
const intro = el('section', { class: 't c4 intro-tile works-intro', 'aria-labelledby': 'wall-h' },
  el('div', { class: 'works-intro-text' }, kicker, heading, lead),
  el('span', { class: 'search' }, icons.search(), searchLabel, input));
/** One row of filter chips with its visible name (category, topic). */
const facet = id => {
  const label = el('span', { class: 'k facet-label', id: `${id}-label` });
  const chips = el('div', { class: 'chips', role: 'group', 'aria-labelledby': `${id}-label` });
  return { label, chips, row: el('div', { class: 'facet' }, label, chips) };
};
const cats = facet('cat'), tops = facet('topic');
const tagSel = el('select', { class: 'select', id: 'tag' }), sortSel = el('select', { class: 'select', id: 'sort' });
const tagLabel = el('label', { class: 'sr-only', for: 'tag' }), sortLabel = el('label', { class: 'sr-only', for: 'sort' });
const status = el('span', { class: 'k', role: 'status' });
const resetBtn = el('button', { class: 'reset', type: 'button' });
const hint = el('span', { class: 'k peek-hint hide-m' });
const tools = el('div', { class: 'sec-h wall-bar' },
  el('div', { class: 'wall-tools' }, cats.row),
  el('div', { class: 'wall-tools' }, tops.row, el('div', { class: 'wall-selects' }, tagLabel, tagSel, sortLabel, sortSel)),
  el('div', { class: 'wall-tools' }, el('span', { class: 'row gap-10' }, status, resetBtn), hint));
const wall = el('div', { class: 'grid', id: 'wall' });
const upcoming = el('div', { class: 'grid', id: 'upcoming-wrap', style: 'margin-top:16px' });
main.append(stage(2, { id: 'wall-stage', plain: true, children: [el('div', { class: 'grid', style: 'padding-top:24px' }, intro, tools), wall, upcoming,
  ...blocksFor(site, page).length ? [el('div', { class: 'grid', style: 'margin-top:16px' }, ...blocksFor(site, page))] : []] }));
document.querySelector('footer.lv')?.remove();
main.after(footerStage(site));

/** Status from data that exists: archived, the latest release, or the month of the last update (project.live); otherwise nothing. */
const statusOf = p => {
  const live = p.live;
  if (live?.archived) return site.t(words.archived);
  // a collection's newest release tag is one member's (e.g. VideoDownloader_v2.1.1), which says nothing about the collection: show the update month instead
  if (live?.release?.tag && !p.members?.length) return site.t(words.latest, { tag: live.release.tag });
  if (typeof live?.pushedAt === 'string') return site.t(words.updated, { month: live.pushedAt.slice(0, 7) });
  return '';
};
/** The meta line: kind · platform/tech · status, each part only when it is there. */
const metaLine = (p, cls = 'k meta') =>
  el('span', { class: cls }, [categoryOf(site, p), techTags(p).join(' / '), statusOf(p)].filter(Boolean).join(' · '));
const placeOf = p => el('span', { class: 'st' }, el('span', { class: `dot${p.external ? '' : ' live'}` }), p.external ? site.t(copy.external) : site.t(copy.hosted));
/** The project's real screenshot (cover), edge to edge at the top of its card; nothing when there is none (no picture is drawn in its place). */
const shotOf = p => p.cover ? el('span', { class: 'item-shot' },
  el('img', { src: p.cover, alt: site.t(words.shot, { title: site.t(p.title) }), loading: 'lazy', decoding: 'async' })) : null;
/** What the project is (positioning: an IME product, an agent-loop product, an SDK…), above its name; nothing when not written. */
const whatOf = p => p.positioning ? el('span', { class: 'positioning' }, site.t(p.positioning)) : null;
/** A project whose real screenshots are still to be taken (coverTodo) says so in words; no picture is drawn in their place. */
const shotTodoOf = p => p.coverTodo && !p.cover ? el('span', { class: 'k shot-todo' }, site.t(words.shotTodo)) : null;
/** The one link to the games hub; the games themselves are tiles in the list like every other project. */
const hubLink = () => el('a', { class: 'pill pill-line pill-sm hub-link', href: HUB }, site.t(copy.allGames), ' →');

const tile = p => {
  const t = (k, v) => site.t(k, v), title = t(p.title);
  const open = p.type === 'game' ? t(copy.play) : t(copy.openIt);
  // a collection (members, e.g. PersonalToolZoo) is one wide tile with its members' marks; it opens its own page, where every member is shown
  const many = p.members?.length ? p.members : null;
  const link = many ? { href: `project.html?id=${p.slug}` } : linkAttrs(site, p);
  const label = withRating(site, p, many ? `${t(words.seeMembers, { n: many.length, noun: t(p.memberNoun) })}：${title}` : `${open}：${title}`);
  const a = el('a', { class: `t item${p.focus || many ? ' c2' : ''}${p.cover ? ' has-shot' : ''}${many ? ' collection' : ''}`, ...link, 'data-peek': title, 'aria-label': label },
    shotOf(p),
    el('div', { class: 'top' }, markRow(site, p), many ? placeOf({ external: false }) : placeOf(p)),
    metaLine(p),
    whatOf(p),
    el('b', { class: `name${p.focus ? ' bigname' : ''}` }, title),
    p.blurb && el('span', { class: 'blurb' }, t(p.blurb)),
    el('span', { class: 'p', style: 'font-size:14px' }, t(p.summary)),
    many && el('span', { class: 'member-strip', 'aria-hidden': 'true' }, many.map(m => iconBox(site, m, 'xs'))),
    many && el('span', { class: 'k' }, t(words.seeMembers, { n: many.length, noun: t(p.memberNoun) }), ' →'),
    shotTodoOf(p));
  a.__peek = () => peekCard(site, p);
  a.__project = p;
  return a;
};

/**
 * The tiles (the wall's last children) in an order that leaves no empty cell for the current column count (core/gallery.js pack):
 * a wide tile that would not fit the rest of its row waits for the next row while a later narrow tile fills the gap, and the last row
 * is stretched to fill. A widened tile gets the wide picture band (.stretch). Run again when the column count changes.
 */
let packed = [];
const arrange = () => {
  if (!packed.length) return;
  // clear the old spans first: a span wider than the new grid would add implicit columns and be counted as real ones
  for (const a of packed) a.style.gridColumn = '';
  const cols = getComputedStyle(wall).gridTemplateColumns.split(' ').filter(v => v && v !== 'none').length || 1;
  const plan = pack(packed, cols, { span: a => a.classList.contains('c2') ? 2 : 1, play: a => isPlay(a.__project) });
  for (const { item: a, span } of plan) {
    a.style.gridColumn = span > 1 ? `span ${span}` : '';
    a.classList.toggle('stretch', span > 1 && !a.classList.contains('c2'));
  }
  wall.append(...plan.map(x => x.item));
};
for (const q of ['(max-width: 900px)', '(max-width: 600px)']) matchMedia(q).addEventListener('change', arrange);

/**
 * A featured project in the first mood: what it is (positioning), where it got hard (the first sentence of deep.hardest, as written), open it,
 * read the deep dive. A featured collection (members, e.g. SYNOX_Libs) spans the row, lists its members' marks and opens its own page.
 */
const hardCard = (p, wide = false) => {
  const t = (k, v) => site.t(k, v), title = t(p.title), id = `hard-${p.slug}`;
  const pick = [p.deep?.hardest, p.deep?.problem].find(v => v && typeof v === 'object');
  const line = pick ? firstSentence(t(pick)) : '';
  const many = p.members?.length ? p.members : null;
  const href = `project.html?id=${p.slug}`;
  return el('article', { class: `t ${many || wide ? 'c4' : 'c2'} item hard${p.cover ? ' has-shot' : ''}${many ? ' collection' : ''}`, 'aria-labelledby': id },
    shotOf(p),
    el('div', { class: 'top' }, markRow(site, p), placeOf(many ? { external: false } : p)),
    metaLine(p, 'k meta'),
    whatOf(p),
    el('h3', { class: 'name bigname', id }, many ? el('a', { href }, title) : title),
    el('p', { class: 'p', style: 'font-size:14px' }, t(p.summary)),
    line ? el('p', { class: 'hard-line' }, el('span', { class: 'k' }, t(words.hardPart)), el('span', {}, line)) : null,
    // the members by mark and short name (the part before the real name in parentheses), so the card says what is inside
    many && el('a', { class: 'member-chips', href, 'aria-label': `${t(words.seeMembers, { n: many.length, noun: t(p.memberNoun) })}：${title}` },
      many.map(m => el('span', { class: 'member-chip' }, iconBox(site, m, 'xs'), t(m.title).replace(/\s*[（(].*$/, '')))),
    el('div', { class: 'actions' },
      many
        ? el('a', { class: 'pill pill-dark pill-sm', href }, t(words.seeMembers, { n: many.length, noun: t(p.memberNoun) }), ' →')
        : el('a', { class: 'pill pill-dark pill-sm', ...linkAttrs(site, p) }, p.type === 'game' ? t(copy.play) : t(copy.openIt), p.external && el('span', { class: 'ext-mark' })),
      many && p.repo && el('a', { class: 'pill pill-line pill-sm', ...linkAttrs(site, p.repo) }, t(words.sourceLink), el('span', { class: 'ext-mark' })),
      p.deep && el('a', { class: 'pill pill-soft pill-sm', href: `${href}#deep` }, t(copy.deepDive))),
    shotTodoOf(p));
};
/** The featured cards: half-width pairs, a collection across the row; a half card left alone at the end of its row takes the whole row. */
const hardCards = list => {
  let half = 0;
  return list.map((p, i) => {
    if (p.members?.length) { half = 0; return hardCard(p); }
    const next = list[i + 1];
    const alone = half % 2 === 0 && (!next || next.members?.length);
    half++;
    return hardCard(p, alone);
  });
};
const moodHead = (id, title, lead, more = null) => el('div', { class: 'sec-h mood-h', id },
  el('div', { class: 'stack' }, el('h2', { class: 'h-sec' }, title)), el('span', { class: 'row gap-10 mood-lead' }, el('span', { class: 'k' }, lead), more));

const chip = ({ label, n, on, disabled = false, pick }) => el('button', { class: 'chip', type: 'button', 'aria-pressed': String(on), disabled: disabled && !on, onclick: pick },
  label, n != null && el('span', { class: 'n' }, String(n)));
const gallery = createGallery(site, ({ items, counts: byCat, topics: byTopic, total, state, tags }) => {
  const t = (k, v) => site.t(k, v);
  const plain = unfiltered(state);
  document.title = `${site.name} — ${t(copy.nav.gallery)}`;
  kicker.textContent = t(copy.nav.gallery); heading.textContent = t(copy.wallTitle); lead.textContent = t(site.ui?.worksIntro ?? words.intro);
  input.placeholder = t('search'); searchLabel.textContent = t('search');
  if (input.value !== state.q) input.value = state.q;
  // each chip's number is what picking it shows (core/gallery.js query); a chip that would show nothing is switched off, not hidden, so the row stays put
  cats.label.textContent = t(copy.category);
  cats.chips.replaceChildren(...[{ id: 'all', label: t('all') }, ...site.categories.map(c => ({ id: c.id, label: t(c.label) }))].map(c =>
    chip({ label: c.label, n: byCat[c.id] ?? 0, on: state.category === c.id, disabled: c.id !== 'all' && !(byCat[c.id] > 0), pick: () => gallery.set({ category: c.id }) })));
  // topics: only the public ones that have projects; with none the row is left out
  const withWork = site.topics.filter(x => x.public && x.projects.length);
  tops.row.hidden = !withWork.length;
  tops.label.textContent = t(copy.topicLabel);
  tops.chips.replaceChildren(...[{ id: '', label: t('all'), n: null }, ...withWork.map(x => ({ id: x.id, label: t(x.label), n: byTopic[x.id] ?? 0 }))].map(x =>
    chip({ label: x.label, n: x.n, on: state.topic === x.id, disabled: x.n === 0, pick: () => gallery.set({ topic: x.id }) })));
  tagLabel.textContent = t(copy.tagsLabel); sortLabel.textContent = t('sort');
  const named = (name, value) => `${name}${site.lang === 'en' ? ': ' : '：'}${value}`;   // a select says what it is: "Sort: Newest"
  tagSel.replaceChildren(el('option', { value: '' }, named(t(copy.tagsLabel), t('all'))), ...tags.map(x => el('option', { value: x.tag }, `${x.tag} (${x.count})`)));
  tagSel.value = state.tag;
  sortSel.replaceChildren(...['newest', 'name'].map(v => el('option', { value: v }, named(t('sort'), t(`sort.${v}`)))));
  sortSel.value = state.sort;
  status.textContent = t('count', { shown: items.length, total });
  resetBtn.textContent = t('reset'); resetBtn.hidden = plain;   // nothing to clear, no button
  hint.textContent = t(copy.peekHint);
  let tiles;
  if (plain && items.length) {
    // two moods; a group with nothing in it is left out
    const { hard, free } = moods(items, { interleaved: state.sort === 'newest' });
    tiles = free.map(tile);
    wall.replaceChildren(
      ...hard.length ? [moodHead('mood-hard', t(words.hardTitle), t(words.hardLead)), ...hardCards(hard)] : [],
      ...tiles.length ? [moodHead('mood-free', t(words.freeTitle), t(words.freeLead), free.some(p => p.category === 'play') ? hubLink() : null), ...tiles] : []);
  } else {
    tiles = items.map(tile);
    wall.replaceChildren(
      // the Play filter: the same tiles, plus the way to the hub (controls, personal bests)
      ...state.category === 'play' && tiles.length ? [el('p', { class: 'wall-note' }, el('span', {}, t(words.gamesNote)), hubLink())] : [],
      ...tiles.length ? tiles : [el('div', { class: 'wall-empty' }, el('p', {}, t('empty')), el('button', { class: 'pill pill-line', type: 'button', onclick: () => gallery.reset() }, t('reset')))]);
  }
  wall.classList.toggle('by-mood', plain && items.length > 0);
  packed = tiles;
  arrange();
  mountPeek(site, tiles);
  // works still being made (site.upcomingWorks: locked, no page yet) with no filter; the upcoming games with no filter or the Play filter
  upcoming.replaceChildren(
    ...plain ? upcomingSection(site, { list: site.upcomingWorks, headingId: 'works-upcoming', words: { title: words.worksTitle, lead: words.worksLead, badge: words.worksBadge }, todo: words.shotTodo }) : [],
    ...(plain || state.category === 'play') ? upcomingSection(site) : []);
  keepTheme(document);
  reveal(document);
});
input.addEventListener('input', () => gallery.set({ q: input.value }));
tagSel.addEventListener('change', () => gallery.set({ tag: tagSel.value }));
sortSel.addEventListener('change', () => gallery.set({ sort: sortSel.value }));
resetBtn.addEventListener('click', () => gallery.reset());
// links from before the play area was folded into the list (gallery.html#play) land on the Play filter
if (location.hash === '#play') { history.replaceState(history.state, '', location.pathname + location.search); gallery.set({ category: 'play' }); }
