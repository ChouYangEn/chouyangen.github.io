// Site layout — works: an intro tile, the counts per category, chips to filter by category and by topic (state in the URL), then one tile per project.
// Resting on a tile shows a closer look (the peek); on touch the peek is a sheet. At the end, the play area: slots for small games, linking nowhere until filled.
// With no search, category, tag or topic the tiles come in two moods: "problems others got stuck on" (focus: true, each with where it got hard and its deep dive)
// and "made because I wanted it" (everything else). Any filter falls back to one plain grid. The split itself lives in core/gallery.js.
import { loadSite, createGallery } from '../core/site.js';
import { unfiltered, moods, interleave, firstSentence, techTags } from '../core/gallery.js';
import { copy, el, linkAttrs, icons, mountChrome, mountElevator, stage, reveal, iconBox, peekCard, mountPeek, blocksFor, footerStage, categoryOf,
  LOAD, queryParam, setQuery, keepTheme } from './chapters.js';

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
  if (live?.release?.tag) return site.t(words.latest, { tag: live.release.tag });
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
  const a = el('a', { class: `t item${p.focus ? ' c2' : ''}${p.cover ? ' has-bg' : ''}`, ...linkAttrs(site, p), 'data-peek': title, 'aria-label': `${open}：${title}` },
    p.cover && el('img', { class: 'item-bg', src: p.cover, alt: '', loading: 'lazy', decoding: 'async' }),
    el('div', { class: 'top' }, iconBox(site, p), placeOf(p)),
    metaLine(p),
    el('b', { class: `name${p.focus ? ' bigname' : ''}` }, title),
    p.blurb && el('span', { class: 'blurb' }, t(p.blurb)),
    el('span', { class: 'p', style: 'font-size:14px' }, t(p.summary)));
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

/** The play area: one tile per entry in site.json play. A live slot opens the game in the project viewer; a placeholder is a dashed tile. */
function drawPlay() {
  const t = (k, v) => site.t(k, v);
  const slots = Array.isArray(site.play) ? site.play : [];
  if (!slots.length) { play.replaceChildren(); return; }
  play.replaceChildren(
    el('div', { class: 'sec-h', id: 'play-h' }, el('div', { class: 'stack' }, el('h2', { class: 'h-sec' }, t(copy.playTitle))), el('span', { class: 'k' }, t(copy.playLead))),
    ...slots.map((s, i) => {
      const live = s.url && !s.placeholder;
      // a slot is not a project, but the viewer only needs these fields
      const game = live && { slug: s.id, title: s.label, url: new URL('../' + s.url, import.meta.url).href, open: 'page', external: false, type: 'game' };
      const art = el('span', { class: `play-art${live ? '' : ' dashed'}`, 'aria-hidden': 'true' }, playArt(s.icon, live ? null : i));
      const body = [art, el('b', { class: 'tt' }, t(s.label)), s.text ? el('span', { class: 'p' }, t(s.text)) : el('span', { class: 'todo-note' }, t(copy.todo))];
      return live
        ? el('a', { class: 't c2 play-slot', ...linkAttrs(site, game), 'aria-label': `${t(copy.play)}：${t(s.label)}` }, ...body, el('span', { class: 'pill pill-dark pill-sm mt-auto', style: 'align-self:flex-start' }, t(copy.play)))
        : el('div', { class: 't c2 play-slot todo-tile' }, ...body);
    }));
}
/** A drawn preview for a play slot (the repo keeps no images): a drone over a town, a toy car on tiles, sprouts on a dotted route, a star; anything else is a numbered square. */
function playArt(icon, n) {
  const s = (inner, cls) => { const v = el('svg', { viewBox: '0 0 160 90', class: `art ${cls}`, focusable: 'false' }); v.innerHTML = inner; return v; };
  if (icon === 'drone') return s('<rect class="sky" width="160" height="90"/><path class="hill" d="M0 70 Q30 52 60 66 T120 62 T160 68 V90 H0Z"/><rect class="house" x="40" y="58" width="12" height="10"/><rect class="house" x="96" y="56" width="14" height="10"/><rect class="roof" x="38" y="54" width="16" height="4"/><rect class="roof" x="94" y="52" width="18" height="4"/><circle class="ring" cx="128" cy="30" r="9"/><circle class="ring" cx="146" cy="44" r="6"/><rect class="body" x="66" y="30" width="28" height="8" rx="3"/><rect class="arm" x="54" y="33" width="52" height="2"/><ellipse class="rotor" cx="56" cy="31" rx="9" ry="2"/><ellipse class="rotor" cx="104" cy="31" rx="9" ry="2"/><ellipse class="shadow" cx="80" cy="66" rx="12" ry="3"/>', 'art-drone');
  if (icon === 'car') return s('<rect class="sky" width="160" height="90"/><g class="tiles">' + Array.from({ length: 36 }, (_, i) => `<rect x="${(i % 9) * 18 - 1}" y="${44 + Math.floor(i / 9) * 12}" width="16" height="10" rx="2"/>`).join('') + '</g><path class="star" d="M128 20 l3 7 7 .6 -5.4 4.6 1.6 7.2 -6.2 -3.8 -6.2 3.8 1.6 -7.2 -5.4 -4.6 7 -.6z"/><rect class="body" x="52" y="46" width="44" height="16" rx="5"/><rect class="cab" x="62" y="36" width="24" height="12" rx="4"/><circle class="wheel" cx="62" cy="64" r="6"/><circle class="wheel" cx="88" cy="64" r="6"/><path class="skid" d="M20 72 q10 -4 22 0"/>', 'art-car');
  if (icon === 'boat') return s('<rect class="sky" width="160" height="90"/><path class="hill" d="M0 58 Q40 50 80 56 T160 54 V90 H0Z"/><path class="water" d="M0 62 H160 V90 H0Z"/><circle class="lamp" cx="30" cy="40" r="4"/><circle class="lamp" cx="128" cy="34" r="4"/><circle class="lamp" cx="112" cy="72" r="3"/><path class="hull" d="M54 64 H106 L96 76 H64Z"/><path class="sail" d="M80 36 L80 64 L100 64Z"/><path class="skid" d="M40 82 q12 -4 24 0 M96 84 q12 -4 24 0"/>', 'art-boat');
  if (icon === 'train') return s('<rect class="sky" width="160" height="90"/><g class="tiles">' + Array.from({ length: 27 }, (_, i) => `<rect x="${(i % 9) * 18 - 1}" y="${54 + Math.floor(i / 9) * 12}" width="16" height="10" rx="2"/>`).join('') + '</g><rect class="cab" x="96" y="40" width="26" height="18" rx="3"/><rect class="body" x="104" y="32" width="12" height="10" rx="2"/><rect class="roof" x="62" y="46" width="28" height="12" rx="3"/><rect class="house" x="28" y="46" width="28" height="12" rx="3"/><circle class="wheel" cx="102" cy="60" r="4"/><circle class="wheel" cx="116" cy="60" r="4"/><circle class="wheel" cx="68" cy="60" r="4"/><circle class="wheel" cx="84" cy="60" r="4"/><circle class="wheel" cx="34" cy="60" r="4"/><circle class="wheel" cx="50" cy="60" r="4"/><circle class="star" cx="76" cy="42" r="4"/><circle class="lamp" cx="42" cy="42" r="4"/>', 'art-train');
  if (icon === 'sprout') return s('<rect class="sky" width="160" height="90"/><g class="tiles">' + Array.from({ length: 36 }, (_, i) => `<rect x="${(i % 9) * 18 - 1}" y="${44 + Math.floor(i / 9) * 12}" width="16" height="10" rx="2"/>`).join('') + '</g><path class="skid" stroke-dasharray="1 5" d="M54 62 Q80 70 100 60 T134 54"/><circle class="ring" cx="134" cy="54" r="7"/><ellipse class="star" cx="134" cy="40" rx="5" ry="6"/><ellipse class="roof" cx="44" cy="56" rx="15" ry="13"/><path class="hill" d="M44 43 q-10 -9 -14 -3 q6 5 14 3 q10 -9 14 -3 q-6 5 -14 3z"/><circle class="body" cx="39" cy="55" r="2"/><circle class="body" cx="49" cy="55" r="2"/><ellipse class="roof" cx="78" cy="38" rx="10" ry="9" opacity=".7"/><circle class="body" cx="75" cy="38" r="1.5"/><circle class="body" cx="81" cy="38" r="1.5"/>', 'art-sprout');
  if (icon === 'slice') return s('<rect class="sky" width="160" height="90"/><path class="ring" d="M56 30 H96 V70 H56Z M74 20 H114 V60 H96 M56 30 L74 20 M96 30 L114 20 M96 70 L114 60"/><path class="ring" d="M56 70 L74 60 V20 M74 60 H96" stroke-dasharray="3 3"/><path class="water" d="M18 60 L112 38 L146 54 L52 78Z" opacity=".75"/><path class="roof" d="M56 51 L96 42 L114 46 L114 52 L74 61 L56 60Z"/><circle class="ring" cx="136" cy="22" r="9"/><circle class="star" cx="136" cy="22" r="3"/>', 'art-slice');
  if (icon === 'bot') return s('<rect class="sky" width="160" height="90"/><path class="hill" d="M0 74 H160 V90 H0Z"/><path class="skid" d="M8 30 q8 -14 16 0 t16 0 t16 0"/><line class="ring" x1="80" y1="14" x2="83" y2="22"/><circle class="lamp" cx="80" cy="13" r="3.5"/><rect class="cab" x="70" y="22" width="26" height="46" rx="10" transform="rotate(6 80 70)"/><rect class="body" x="74" y="27" width="18" height="11" rx="3" transform="rotate(6 80 70)"/><circle class="wheel" cx="80" cy="70" r="8"/><circle class="star" cx="80" cy="70" r="2.5"/><path class="skid" d="M104 60 h18 M116 55 l6 5 -6 5"/>', 'art-bot');
  if (icon === 'arm') return s('<rect class="sky" width="160" height="90"/><g class="tiles">' + Array.from({ length: 9 }, (_, i) => `<rect x="${i * 18 - 1}" y="78" width="16" height="12" rx="2"/>`).join('') + '</g><rect class="house" x="61" y="64" width="18" height="14" rx="3"/><rect class="roof" x="66" y="58" width="44" height="8" rx="4" transform="rotate(-57 70 62)"/><rect class="cab" x="88" y="25" width="40" height="8" rx="4" transform="rotate(30 92 29)"/><rect class="arm" x="116" y="44" width="3" height="16" rx="1"/><rect class="arm" x="129" y="44" width="3" height="16" rx="1"/><rect class="star" x="119.5" y="49" width="9" height="9" rx="2"/><rect class="lamp" x="28" y="68" width="12" height="10" rx="2"/><rect class="lamp" x="140" y="70" width="9" height="8" rx="2"/><ellipse class="ring" cx="124" cy="47" rx="16" ry="6" transform="rotate(-30 124 47)"/><circle class="wheel" cx="70" cy="62" r="4"/><circle class="wheel" cx="92" cy="29" r="4"/><circle class="wheel" cx="124" cy="46" r="3"/>', 'art-arm');
  if (icon === 'star') return s('<rect class="sky" width="160" height="90"/><path class="star" d="M80 18 l7 16 17 1.5 -13 11 4 17 -15 -9 -15 9 4 -17 -13 -11 17 -1.5z"/>', 'art-star');
  return el('span', { class: 'art art-plain' }, n == null ? '' : String(n + 1));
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
