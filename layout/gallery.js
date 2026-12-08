// Site layout — works. One list, each project once: an intro tile with the search box, then the filters (one row of category chips; topic, tag and
// sort behind "more filters"; all of it in the URL), then one card per project. Every card is one picture block: the project's real screenshot
// (cover) as its background, or a cover generated from its mark when there is none; on it the mark, a short status, the kind, the name and one line.
// Resting on a card shows a closer look (the peek: the whole summary, tags, version, the secondary links); on touch the peek is a sheet.
// With no search, category, tag or topic the cards come in two moods: "problems others got stuck on" (focus: true, wide, each with where it got
// hard) and "made because I wanted it" (everything else). Any filter falls back to one plain grid. The split itself lives in core/gallery.js.
// Games are projects of the category play like any other; the games hub (games/) is one link away (the Play filter and the second mood).
// After the cards, the works still being made (site.upcomingWorks, no filter) and the upcoming games (layout/upcoming.js): cards that link nowhere.
// The arrangement is described in core/README.md, "作品頁的排列"; the card in docs/design/showcase-card-template.md.
import { loadSite, createGallery } from '../core/site.js';
import { unfiltered, moods, firstSentence, pack, isPlay } from '../core/gallery.js';
import { HUB } from '../core/games.js';
import { copy, el, linkAttrs, icons, mountChrome, mountElevator, stage, reveal, iconBox, peekCard, mountPeek, blocksFor, footerStage, categoryOf,
  LOAD, keepTheme, markRow, withRating, cardCover } from './chapters.js';
import { upcomingSection } from './upcoming.js';

// activity gives project.live (latest release, archived, last update) for the status on each card and the facts in the peek; without it they are left out
const site = await loadSite({ ...LOAD, activity: true });
mountChrome(site, { pageId: 'gallery' });
mountElevator(site, []);
const main = document.getElementById('main');
const page = site.page('gallery');
/** Words only this page uses. The opening line is a draft in the owner's voice; ui.worksIntro in data/site.json replaces it. */
const words = {
  intro: { zh: '我做東西有兩種理由：別人解不開的問題，和我自己想用的東西。', en: 'I build for two reasons: problems others couldn\'t crack, and things I wanted to use myself.' },
  hardTitle: { zh: '別人卡住的問題', en: 'Problems others got stuck on' },
  freeTitle: { zh: '想做就做', en: 'Made because I wanted it' },
  hardPart: { zh: '難在哪', en: 'Where it got hard' },
  latest: { zh: '最新 {tag}', en: 'latest {tag}' },
  updated: { zh: '{month} 更新', en: 'updated {month}' },
  archived: { zh: '已封存', en: 'Archived' },
  playable: { zh: '可以玩', en: 'Playable' },
  released: { zh: '有發布', en: 'Released' },
  onSite: { zh: '本站', en: 'On site' },
  offSite: { zh: '外部', en: 'External' },
  count: { zh: '{n} 個{noun}', en: '{n} {noun}' },
  more: { zh: '更多篩選', en: 'More filters' },
  seeMembers: { zh: '看裡面的 {n} 個{noun}', en: 'See the {n} {noun} inside' },
  gamesNote: { zh: '每個遊戲怎麼玩、操作方式和你的最佳紀錄，都在遊戲總覽。', en: 'How each one plays, its controls and your best scores are on the games hub.' },
  shotTodo: { zh: '截圖待補', en: 'Screenshots to come' },
  worksTitle: { zh: '還在做的作品', en: 'Works in progress' },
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
const hint = el('span', { class: 'k peek-hint' });
// one row: the category chips (label + count) and "more filters", which opens topic, tag and sort; then the count and the hint
const moreBtn = el('button', { class: 'chip more-btn', type: 'button', 'aria-expanded': 'false', 'aria-controls': 'more-filters' });
const morePanel = el('div', { class: 'wall-tools more-filters', id: 'more-filters', hidden: true },
  tops.row, el('div', { class: 'wall-selects' }, tagLabel, tagSel, sortLabel, sortSel));
let moreOpen = null;   // null: follows the filters (open while one of its filters is on); true/false once the visitor has used the button
const tools = el('div', { class: 'sec-h wall-bar' },
  el('div', { class: 'wall-tools wall-primary' }, cats.row, moreBtn),
  morePanel,
  el('div', { class: 'wall-tools wall-count' }, el('span', { class: 'row gap-10' }, status, resetBtn), hint));
const wall = el('div', { class: 'grid', id: 'wall' });
const upcoming = el('div', { class: 'grid', id: 'upcoming-wrap', style: 'margin-top:16px' });
main.append(stage(2, { id: 'wall-stage', plain: true, children: [el('div', { class: 'grid', style: 'padding-top:24px' }, intro, tools), wall, upcoming,
  ...blocksFor(site, page).length ? [el('div', { class: 'grid', style: 'margin-top:16px' }, ...blocksFor(site, page))] : []] }));
document.querySelector('footer.lv')?.remove();
main.after(footerStage(site));

/**
 * The status on a card: a dot and two to four characters, from data that exists and nothing else. In this order: archived (project.live), a game
 * played here, a published release (project.live.release; a collection's newest tag is one member's, so not for collections), an external link,
 * otherwise a page on this site. The version and the dates are in the peek (factsOf).
 */
const statusOf = p => {
  if (p.live?.archived) return { kind: 'off', text: site.t(words.archived) };
  if (p.type === 'game') return { kind: 'play', text: site.t(words.playable) };
  if (p.live?.release?.tag && !p.members?.length) return { kind: 'rel', text: site.t(words.released) };
  return p.external && !p.members?.length ? { kind: 'ext', text: site.t(words.offSite) } : { kind: 'site', text: site.t(words.onSite) };
};
const statusPill = p => { const s = statusOf(p); return el('span', { class: `st st-${s.kind}` }, el('span', { class: 'dot' }), s.text); };
/** What the small card leaves out, for the peek: the latest release, the month of the last update, screenshots still to be taken. */
const factsOf = p => [
  p.live?.release?.tag && !p.members?.length && site.t(words.latest, { tag: p.live.release.tag }),
  typeof p.live?.pushedAt === 'string' && site.t(words.updated, { month: p.live.pushedAt.slice(0, 7) }),
  p.coverTodo && !p.cover && site.t(words.shotTodo)];
/** The name as a card shows it: without the real name in parentheses (the whole title is in the card's label, the peek and the project's page). */
const shortName = p => { const title = site.t(p.title); return title.replace(/\s*[（(].*$/, '') || title; };
/** A collection says how many it holds and shows the first few members' marks. */
const membersOf = (p, t) => el('span', { class: 'member-strip', 'aria-hidden': 'true' },
  el('span', { class: 'member-n' }, t(words.count, { n: p.members.length, noun: t(p.memberNoun) })),
  p.members.slice(0, 5).map(m => iconBox(site, m, 'xs')),
  p.members.length > 5 && el('span', { class: 'member-more' }, `+${p.members.length - 5}`));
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
    cardCover(site, p),
    el('span', { class: 'top' }, markRow(site, p), statusPill(p)),
    el('span', { class: 'item-body' },
      el('span', { class: 'kind' }, categoryOf(site, p)),
      el('b', { class: 'name' }, shortName(p)),
      el('span', { class: 'desc' }, t(p.summary)),
      many && membersOf(p, t)));
  a.__peek = () => peekCard(site, p, factsOf(p));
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
 * A featured project in the first mood, a wide card: the picture, and on it a panel with what it is (positioning), the name, one line, where it got
 * hard (the first sentence of deep.hardest, as written) and one button. One link covers the whole card (.cover-link), the button says where
 * it goes; a collection (members, e.g. SYNOX_Libs) opens its own page. The deep dive is a quiet link beside the button.
 */
const hardCard = (p, wide = false) => {
  const t = (k, v) => site.t(k, v), title = t(p.title), id = `hard-${p.slug}`;
  const pick = [p.deep?.hardest, p.deep?.problem].find(v => v && typeof v === 'object');
  const line = pick ? firstSentence(t(pick)) : '';
  const many = p.members?.length ? p.members : null;
  const href = `project.html?id=${p.slug}`;
  const link = many ? { href } : linkAttrs(site, p);
  const go = many ? t(words.seeMembers, { n: many.length, noun: t(p.memberNoun) }) : p.type === 'game' ? t(copy.play) : t(copy.openIt);
  return el('article', { class: `t ${wide ? 'c4' : 'c2'} item hard${p.cover ? ' has-shot' : ''}${many ? ' collection' : ''}`, 'aria-labelledby': id },
    cardCover(site, p),
    el('a', { class: 'cover-link', ...link, 'aria-label': withRating(site, p, `${go}：${title}`) }),
    el('div', { class: 'top' }, markRow(site, p), statusPill(p)),
    el('div', { class: 'item-body' },
      el('span', { class: 'kind' }, p.positioning ? t(p.positioning) : categoryOf(site, p)),
      el('h3', { class: 'name', id }, shortName(p)),
      el('p', { class: 'desc' }, t(p.summary)),
      line ? el('p', { class: 'hard-line' }, el('span', { class: 'hard-k' }, t(words.hardPart)), el('span', { class: 'hard-t' }, line)) : null,
      many && membersOf(p, t),
      el('div', { class: 'actions' },
        el('span', { class: 'pill pill-sm card-go', 'aria-hidden': 'true' }, go, many ? ' →' : p.external && el('span', { class: 'ext-mark' })),
        p.deep && el('a', { class: 'quiet-link', href: `${href}#deep` }, t(copy.deepDive), ' →'))));
};
/** The featured cards in pairs, half the row each; one left alone at the end takes the whole row. */
const hardCards = list => list.map((p, i) => hardCard(p, i === list.length - 1 && i % 2 === 0));
const moodHead = (id, title, more = null) => el('div', { class: 'sec-h mood-h', id }, el('div', { class: 'stack' }, el('h2', { class: 'h-sec' }, title)), more);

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
  // more filters: open while one of them is on, until the visitor opens or closes it; the button says how many are on
  const extra = [state.topic, state.tag, state.sort !== 'newest'].filter(Boolean).length;
  const open = moreOpen ?? extra > 0;
  moreBtn.replaceChildren(t(words.more), extra ? el('span', { class: 'n' }, String(extra)) : '');
  moreBtn.setAttribute('aria-expanded', String(open)); morePanel.hidden = !open;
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
      ...hard.length ? [moodHead('mood-hard', t(words.hardTitle)), ...hardCards(hard)] : [],
      ...tiles.length ? [moodHead('mood-free', t(words.freeTitle), free.some(p => p.category === 'play') ? hubLink() : null), ...tiles] : []);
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
    ...plain ? upcomingSection(site, { list: site.upcomingWorks, headingId: 'works-upcoming', words: { title: words.worksTitle } }) : [],
    ...(plain || state.category === 'play') ? upcomingSection(site) : []);
  keepTheme(document);
  reveal(document);
});
input.addEventListener('input', () => gallery.set({ q: input.value }));
tagSel.addEventListener('change', () => gallery.set({ tag: tagSel.value }));
sortSel.addEventListener('change', () => gallery.set({ sort: sortSel.value }));
resetBtn.addEventListener('click', () => { moreOpen = null; gallery.reset(); });
moreBtn.addEventListener('click', () => { moreOpen = morePanel.hidden; moreBtn.setAttribute('aria-expanded', String(moreOpen)); morePanel.hidden = !moreOpen; });
// links from before the play area was folded into the list (gallery.html#play) land on the Play filter
if (location.hash === '#play') { history.replaceState(history.state, '', location.pathname + location.search); gallery.set({ category: 'play' }); }
