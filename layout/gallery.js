// Site layout — works: an intro tile, the counts per category, chips to filter by category and by topic (state in the URL), then one tile per project.
// Resting on a tile shows a closer look (the peek); on touch the peek is a sheet. At the end, the play area: slots for small games, linking nowhere until filled, and a link to every game (games/).
// With no search, category, tag or topic the tiles come in two moods: "problems others got stuck on" (focus: true, each with where it got hard and its deep dive)
// and "made because I wanted it" (everything else). Any filter falls back to one plain grid. The split itself lives in core/gallery.js.
import { loadSite, createGallery } from '../core/site.js';
import { unfiltered, moods, interleave, firstSentence, techTags } from '../core/gallery.js';
import { copy, el, linkAttrs, icons, mountChrome, mountElevator, stage, reveal, iconBox, peekCard, mountPeek, blocksFor, footerStage, categoryOf,
  LOAD, queryParam, setQuery, keepTheme } from './chapters.js';
import { playArt } from './play-art.js';

// activity gives project.live (latest release, archived, last update) for the status on each card; without it the status is left out
const site = await loadSite({ ...LOAD, activity: true });
mountChrome(site, { pageId: 'gallery' });
mountElevator(site, []);
const main = document.getElementById('main');
const page = site.page('gallery');
let topic = site.topics.some(x => x.public && x.id === queryParam('topic')) ? queryParam('topic') : '';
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
  seeMembers: { zh: '看裡面的 {n} 個工具', en: 'See the {n} tools inside' },
};

const intro = el('section', { class: 't c2 intro-tile', 'aria-labelledby': 'wall-h' });
const counts = el('div', { class: 't c2 counts' });
const chips = el('div', { class: 'chips', role: 'group' });
const topicChips = el('div', { class: 'chips', role: 'group' });
const input = el('input', { type: 'search', id: 'q', autocomplete: 'off' });
const searchLabel = el('label', { class: 'sr-only', for: 'q' });
const tagSel = el('select', { class: 'select', id: 'tag' }), sortSel = el('select', { class: 'select', id: 'sort' });
const tagLabel = el('label', { class: 'sr-only', for: 'tag' }), sortLabel = el('label', { class: 'sr-only', for: 'sort' });
const status = el('span', { class: 'k', role: 'status' });
const resetBtn = el('button', { class: 'reset', type: 'button' });
const hint = el('span', { class: 'k peek-hint hide-m' });
const tools = el('div', { class: 'sec-h', style: 'padding-top:28px' },
  el('div', { class: 'wall-tools' },
    chips,
    el('div', { class: 'row gap-8', style: 'flex-wrap:wrap' },
      el('span', { class: 'search' }, icons.search(), searchLabel, input), tagLabel, tagSel, sortLabel, sortSel)),
  el('div', { class: 'wall-tools' }, topicChips),
  el('div', { class: 'wall-tools' }, el('span', { class: 'row gap-10' }, status, resetBtn), hint));
const wall = el('div', { class: 'grid', id: 'wall' });
const play = el('div', { class: 'grid', id: 'play', style: 'margin-top:16px' });
main.append(stage(2, { id: 'wall-stage', plain: true, children: [el('div', { class: 'grid', style: 'padding-top:24px' }, intro, counts, tools), wall, play,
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
const metaLine = (p, cls = 'k mt-auto meta') =>
  el('span', { class: cls }, [categoryOf(site, p), techTags(p).join(' / '), statusOf(p)].filter(Boolean).join(' · '));
const placeOf = p => el('span', { class: 'st' }, el('span', { class: `dot${p.external ? '' : ' live'}` }), p.external ? site.t(copy.external) : site.t(copy.hosted));

const tile = p => {
  const t = (k, v) => site.t(k, v), title = t(p.title);
  const open = p.type === 'game' ? t(copy.play) : t(copy.openIt);
  // a collection (members, e.g. PersonalToolZoo) is one wide tile with its members' marks; it opens its own page, where every member is shown
  const many = p.members?.length ? p.members : null;
  const link = many ? { href: `project.html?id=${p.slug}` } : linkAttrs(site, p);
  const label = many ? `${t(words.seeMembers, { n: many.length })}：${title}` : `${open}：${title}`;
  const a = el('a', { class: `t item${p.focus || many ? ' c2' : ''}${p.cover ? ' has-bg' : ''}${many ? ' collection' : ''}`, ...link, 'data-peek': title, 'aria-label': label },
    p.cover && el('img', { class: 'item-bg', src: p.cover, alt: '', loading: 'lazy', decoding: 'async' }),
    el('div', { class: 'top' }, iconBox(site, p), many ? placeOf({ external: false }) : placeOf(p)),
    metaLine(p),
    el('b', { class: `name${p.focus ? ' bigname' : ''}` }, title),
    p.blurb && el('span', { class: 'blurb' }, t(p.blurb)),
    el('span', { class: 'p', style: 'font-size:14px' }, t(p.summary)),
    many && el('span', { class: 'member-strip', 'aria-hidden': 'true' }, many.map(m => iconBox(site, m, 'xs'))),
    many && el('span', { class: 'k' }, t(words.seeMembers, { n: many.length }), ' →'));
  a.__peek = () => peekCard(site, p);
  return a;
};

/** A featured project in the first mood: what it is, where it got hard (the first sentence of deep.hardest, as written), open it, read the deep dive. */
const hardCard = p => {
  const t = (k, v) => site.t(k, v), title = t(p.title), id = `hard-${p.slug}`;
  const pick = [p.deep?.hardest, p.deep?.problem].find(v => v && typeof v === 'object');
  const line = pick ? firstSentence(t(pick)) : '';
  return el('article', { class: `t c2 item hard${p.cover ? ' has-bg' : ''}`, 'aria-labelledby': id },
    p.cover && el('img', { class: 'item-bg', src: p.cover, alt: '', loading: 'lazy', decoding: 'async' }),
    el('div', { class: 'top' }, iconBox(site, p), placeOf(p)),
    metaLine(p, 'k meta'),
    el('h3', { class: 'name bigname', id }, title),
    el('p', { class: 'p', style: 'font-size:14px' }, t(p.summary)),
    line ? el('p', { class: 'hard-line' }, el('span', { class: 'k' }, t(words.hardPart)), el('span', {}, line)) : null,
    el('div', { class: 'actions' },
      el('a', { class: 'pill pill-dark pill-sm', ...linkAttrs(site, p) }, p.type === 'game' ? t(copy.play) : t(copy.openIt), p.external && el('span', { class: 'ext-mark' })),
      p.deep && el('a', { class: 'pill pill-soft pill-sm', href: `project.html?id=${p.slug}#deep` }, t(copy.deepDive))));
};
const moodHead = (id, title, lead) => el('div', { class: 'sec-h mood-h', id },
  el('div', { class: 'stack' }, el('h2', { class: 'h-sec' }, title)), el('span', { class: 'k' }, lead));

/** The play area: one tile per entry in site.json play. A live slot opens the game in the project viewer; a placeholder is a dashed tile.
    The heading links to the games hub (games/index.html), which lists the same games with their controls. */
function drawPlay() {
  const t = (k, v) => site.t(k, v);
  const slots = Array.isArray(site.play) ? site.play : [];
  if (!slots.length) { play.replaceChildren(); return; }
  play.replaceChildren(
    el('div', { class: 'sec-h', id: 'play-h' }, el('div', { class: 'stack' }, el('h2', { class: 'h-sec' }, t(copy.playTitle))),
      el('div', { class: 'row gap-10', style: 'flex-wrap:wrap' }, el('span', { class: 'k' }, t(copy.playLead)), el('a', { class: 'pill pill-line pill-sm', href: 'games/', id: 'all-games' }, t(copy.allGames), ' →'))),
    ...slots.map((s, i) => {
      const live = s.url && !s.placeholder;
      // the slot's project (same id) knows where play goes: its own title card in the viewer, or its intro on the games hub;
      // a slot without one (should not pass check-site) still opens in the viewer, which only needs these fields
      const game = live && (site.projects.find(p => p.slug === s.id && p.category === 'play')
        ?? { slug: s.id, title: s.label, url: new URL('../' + s.url, import.meta.url).href, open: 'page', external: false, type: 'game' });
      const art = el('span', { class: `play-art${live ? '' : ' dashed'}`, 'aria-hidden': 'true' }, playArt(s.icon, live ? null : i));
      const body = [art, el('b', { class: 'tt' }, t(s.label)), s.text ? el('span', { class: 'p' }, t(s.text)) : el('span', { class: 'todo-note' }, t(copy.todo))];
      return live
        ? el('a', { class: 't c2 play-slot', ...linkAttrs(site, game), 'aria-label': `${t(copy.play)}：${t(s.label)}` }, ...body, el('span', { class: 'pill pill-dark pill-sm mt-auto', style: 'align-self:flex-start' }, t(copy.play)))
        : el('div', { class: 't c2 play-slot todo-tile' }, ...body);
    }));
}
const gallery = createGallery(site, ({ items, counts: byCat, total, state, tags }) => {
  const t = (k, v) => site.t(k, v);
  document.title = `${site.name} — ${t(copy.nav.gallery)}`;
  // a topic filter keeps the order; in the default order the play items are spread again so the spacing still holds
  const byTopic = topic ? items.filter(p => Array.isArray(p.topics) && p.topics.includes(topic)) : items;
  const shownItems = topic && state.sort === 'newest' ? interleave(byTopic) : byTopic;
  intro.replaceChildren(el('span', { class: 'k' }, t(copy.nav.gallery)), el('h1', { class: 'h-page', id: 'wall-h' }, t(copy.wallTitle)), el('p', { class: 'lead mt-auto' }, t(site.ui?.worksIntro ?? words.intro)));
  counts.replaceChildren(
    el('div', {}, el('div', { class: 'num', 'data-count': String(total) }, String(total)), el('div', { class: 'k' }, t(copy.total))),
    ...site.categories.map(c => el('div', {}, el('div', { class: 'num', 'data-count': String(byCat[c.id] ?? 0) }, String(byCat[c.id] ?? 0)), el('div', { class: 'k' }, t(c.label)))));
  chips.setAttribute('aria-label', t(copy.category));
  chips.replaceChildren(...[{ id: 'all', label: { zh: t('all'), en: t('all') } }, ...site.categories].map(c =>
    el('button', { class: 'chip', type: 'button', 'aria-pressed': state.category === c.id ? 'true' : 'false', onclick: () => gallery.set({ category: c.id }) },
      t(c.label), el('span', { class: 'n' }, String(byCat[c.id] ?? 0)))));
  // topics: only the public ones that have projects
  const withWork = site.topics.filter(x => x.public && x.projects.length);
  topicChips.setAttribute('aria-label', t(copy.topicLabel));
  topicChips.replaceChildren(...withWork.length ? [{ id: '', label: copy.topicAll, n: null }, ...withWork.map(x => ({ id: x.id, label: x.label, n: x.projects.length }))].map(x =>
    el('button', { class: 'chip', type: 'button', 'aria-pressed': String(topic === x.id), onclick: () => { topic = x.id; setQuery({ topic: x.id }); gallery.set({}); } },
      t(x.label), x.n != null && el('span', { class: 'n' }, String(x.n)))) : []);
  input.placeholder = t('search'); searchLabel.textContent = t('search');
  if (input.value !== state.q) input.value = state.q;
  tagLabel.textContent = t(copy.tagsLabel); sortLabel.textContent = t('sort');
  tagSel.replaceChildren(el('option', { value: '' }, t(copy.tagsLabel)), ...tags.map(x => el('option', { value: x.tag }, `${x.tag} (${x.count})`)));
  tagSel.value = state.tag;
  sortSel.replaceChildren(el('option', { value: 'newest' }, t('sort.newest')), el('option', { value: 'name' }, t('sort.name')));
  sortSel.value = state.sort;
  status.textContent = t('count', { shown: shownItems.length, total }); resetBtn.textContent = t('reset'); hint.textContent = t(copy.peekHint);
  let tiles;
  if (unfiltered(state) && !topic && shownItems.length) {
    // two moods; a group with nothing in it is left out
    const { hard, free } = moods(shownItems, { interleaved: state.sort === 'newest' });
    tiles = free.map(tile);
    wall.replaceChildren(
      ...hard.length ? [moodHead('mood-hard', t(words.hardTitle), t(words.hardLead)), ...hard.map(hardCard)] : [],
      ...tiles.length ? [moodHead('mood-free', t(words.freeTitle), t(words.freeLead)), ...tiles] : []);
  } else {
    tiles = shownItems.map(tile);
    wall.replaceChildren(...tiles.length ? tiles : [el('div', { class: 'wall-empty' }, el('p', {}, t('empty')), el('button', { class: 'pill pill-line', type: 'button', onclick: reset }, t('reset')))]);
  }
  wall.classList.toggle('by-mood', unfiltered(state) && !topic && shownItems.length > 0);
  mountPeek(site, tiles);
  drawPlay();
  keepTheme(document);
  reveal(document);
});
function reset() { topic = ''; setQuery({ topic: '' }); gallery.reset(); }
input.addEventListener('input', () => gallery.set({ q: input.value }));
tagSel.addEventListener('change', () => gallery.set({ tag: tagSel.value }));
sortSel.addEventListener('change', () => gallery.set({ sort: sortSel.value }));
resetBtn.addEventListener('click', reset);
if (location.hash === '#play') requestAnimationFrame(() => play.scrollIntoView());
