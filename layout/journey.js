// Site layout — About (the file keeps the name journey.html so old links still work). Order: who (hero, photo, two counts) → how I work (the three
// sentences of `about`, then the ability cards, short, each opening to its how and examples; see about-cards.js; principles when the owner adds
// them) → the radar charts → what I use (the languages-and-tools tile: tag groups, the table behind a click) → background at
// the end (experience, then education, then competitions; photos and certificates as small thumbnails that open in the project viewer) → where to
// find me (only channels with a real address). The list of things made is not repeated here: that is the Works page. Unwritten entries keep their
// place and say so.
import { isWritingPost, isColumnPost } from '../core/posts.js';
import { viewerRender } from '../core/dev-mode.js';
import { loadSite, previewMedia } from '../core/site.js';
import { words as cardWords, cardTile, radarTile, toolsTile } from './about-cards.js';
import { copy, el, linkAttrs, icons, mountChrome, mountElevator, stage, reveal, blocksFor, footerStage, isTodo, extra, LOAD, devCounts } from './chapters.js';

const site = await loadSite(LOAD);
mountChrome(site, { pageId: 'journey' });
mountElevator(site, []);
const main = document.getElementById('main');
const page = site.page('journey');
const TRACK_ORDER = ['experience', 'education', 'competition'];   // background reads newest work first; school and competitions after
const words = { viewImage: { zh: '看大圖', en: 'view larger' } };
/** A contact address that leads somewhere: https:// or mailto:. Empty slots in the data (null, '') are skipped, with nothing shown in their place. */
const realUrl = url => typeof url === 'string' && /^(https:\/\/\S+|mailto:[^\s@]+@[^\s@]+)$/i.test(url.trim());

let stopBackgroundView = null;   // cancels the previous render's viewerRender when the page is rebuilt (language switch)
site.onLang(() => {
  stopBackgroundView?.(); stopBackgroundView = null;
  const t = (k, v) => site.t(k, v);
  const x = extra(site);
  document.title = `${site.name} — ${t(copy.nav.journey)}`;
  const hero = el('section', { class: 't c2 r2 me-hero', 'aria-labelledby': 'me-h' },
    el('span', { class: 'k row gap-8' }, el('span', { class: 'dot live' }), t(copy.nav.journey)),
    el('h1', { class: 'h-page', id: 'me-h' }, site.name),
    site.identity?.text && el('p', { class: 'role' }, t(site.identity.text), site.identity.draft ? el('span', { class: 'badge dashed dev-only', style: 'margin-left:10px' }, t(copy.draft)) : null),
    el('p', { class: 'lead' }, t(site.intro)),
    el('div', { class: 'actions', style: 'margin-top:auto' },
      el('a', { class: 'pill pill-dark', ...linkAttrs(site, site.github) }, icons.github(), 'GitHub', el('span', { class: 'ext-mark' })),
      el('a', { class: 'pill pill-line', href: 'gallery.html' }, t(copy.seeWall), icons.arrow())));
  const photo = el('div', { class: 't t-img r2 photo', role: 'img', 'aria-label': site.photo ? site.name : t(copy.photoTodo) },
    site.photo ? el('img', { class: 'fill', src: site.photo, alt: '' }) : el('span', { class: 'photo-ph' }, portrait()),
    !site.photo && el('span', { class: 'cap dev-only' }, el('b', {}, t(copy.photoTodo))));
  // the viewer's own list (core/site.js): public posts for a visitor, all of them for the developer, with "all N / public M" beside it
  const published = site.postsBy({ status: 'published' });
  const stats = el('div', { class: 't stats' },
    el('div', {}, el('div', { class: 'num', 'data-count': String(site.projects.length) }, String(site.projects.length)), el('div', { class: 'k' }, t(copy.nProjects))),
    el('div', {}, el('div', { class: 'num', 'data-count': String(site.categories.length) }, String(site.categories.length)), el('div', { class: 'k' }, t(copy.nCategories)),
      el('div', { class: 'k', style: 'font-weight:400;opacity:.8' }, site.categories.map(c => t(c.label)).join(site.lang === 'zh' ? '、' : ', '))),   // which kinds, so the number reads on its own
    ...[[published.filter(isWritingPost), copy.nArticles], [published.filter(isColumnPost), copy.nColumnPosts]].map(([list, label]) => {
      const dev = devCounts(site, list);   // articles and column episodes apart, as on writing.html and column.html
      return list.length ? el('div', { title: dev }, el('div', { class: 'num', 'data-count': String(list.length) }, String(list.length)), el('div', { class: 'k' }, t(label)),
        dev && el('div', { class: 'k dev-counts' }, dev)) : null;
    }));
  const topicTile = el('div', { class: 't find' }, el('b', { class: 'tt' }, t(copy.sTopics)),
    el('div', { class: 'list' }, site.topics.filter(tp => tp.public).map(tp => el('a', { class: 'li', href: `topic.html?id=${tp.id}` }, el('b', {}, t(tp.label)), icons.arrow()))));

  // how I work: the ability cards (labelled placeholders until written), then principles if the owner has written any; a card with rows is the table
  const caps = Array.isArray(site.capabilities) ? site.capabilities.filter(c => c && typeof c === 'object') : [];
  const firstTagged = caps.find(c => c.skills?.length);
  const capTiles = caps.filter(c => !c.rows?.length).map(c => cardTile(site, c, { first: c === firstTagged }));
  const tables = caps.filter(c => c.rows?.length).map(c => toolsTile(site, c));
  const radar = radarTile(site);
  const principles = x.principles.map(p => el('div', { class: 't c2 cap-tile' }, p.title && el('b', { class: 'tt' }, t(p.title)), p.text && el('p', { class: 'p' }, t(p.text))));

  const tagCounts = [...site.projects.flatMap(p => p.tags).reduce((m, s) => m.set(s, (m.get(s) ?? 0) + 1), new Map())].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const skills = el('div', { class: 't c4 skill' },
    !x.skills.length && el('span', { class: 'k', style: 'font-weight:500' }, t(copy.toolsNote)),
    x.skills.length
      ? el('div', { class: 'col gap-10' }, x.skills.map(g => el('div', {}, g.group && el('span', { class: 'k' }, t(g.group)), el('div', { class: 'tags', style: 'margin-top:6px' }, g.items.map(s => el('span', { class: 'tag' }, s))))))
      : el('div', { class: 'tags' }, tagCounts.map(([tag, n]) => el('span', { class: 'tag' }, tag, el('span', { class: 'n', style: 'opacity:.6;margin-left:6px' }, String(n))))));

  // background, at the end
  const entryTile = (j, i) => {
    const todo = isTodo(j), when = site.period(j);
    return el('article', { class: `t c4 job wide${todo ? ' is-todo' : ''}`, id: `j-${j.id}`, 'aria-labelledby': `j-${j.id}-h` },
      el('div', { class: 'job-head' },
        el('span', { class: `icon-box${todo ? ' dashed' : ''}`, 'aria-hidden': 'true' }, todo ? '·' : String(i + 1)),
        el('div', {}, el('h3', { id: `j-${j.id}-h` }, t(j.title)), el('span', { class: 'k' }, [when ?? t(copy.todo), j.org && ' · ', j.org && t(j.org)]))),
      el('div', { class: 'job-body' },
        j.summary ? el('p', { class: 'p' }, t(j.summary)) : todo ? el('span', { class: 'todo-note' }, t(copy.entryTodo)) : null,
        j.details?.length ? el('ul', {}, j.details.map(d => el('li', {}, t(d)))) : null,
        j.images?.length ? el('div', { class: 'job-thumbs' }, j.images.map(img => thumb(j, img))) : null,
        j.link && el('div', { class: 'tags' }, el('a', { class: 'pill pill-line pill-sm', ...linkAttrs(site, j.link) }, t(copy.link), el('span', { class: 'ext-mark' })))));
  };
  // a photo or certificate: a small thumbnail that opens the full image in the same viewer the works use (previewMedia → openProject)
  const thumb = (j, img) => {
    const title = img.alt ?? j.title;
    const link = previewMedia(site, { slug: img.slug, title, url: img.src, cover: img.src, preview: null, open: 'embed', external: false });
    link.setAttribute('aria-label', `${t(title)}：${t(words.viewImage)}`);
    return el('figure', { class: 'job-thumb' }, link, img.caption && el('figcaption', { class: 'k' }, t(img.caption)));
  };
  const rank = id => { const i = TRACK_ORDER.indexOf(id); return i === -1 ? TRACK_ORDER.length : i; };
  const groups = site.journeyGroups.filter(g => g.entries.length).sort((a, b) => rank(a.track.id) - rank(b.track.id)).flatMap(g => [
    el('div', { class: 'sec-h', id: `track-${g.track.id}`, style: 'padding-top:24px' }, el('h3', { class: 'tt' }, t(g.track.label)), el('span', { class: 'k' }, t(copy.piecesN, { n: g.entries.length }))),
    ...g.entries.map((j, i) => entryTile(j, i))]);

  // where to find me: only channels with a real address; empty slots stay in the data but draw nothing (no placeholder)
  const mail = typeof x.contact?.email === 'string' && realUrl(`mailto:${x.contact.email.trim()}`) ? x.contact.email.trim() : null;
  const links = [['GitHub', site.github], ...(Array.isArray(x.contact?.links) ? x.contact.links.filter(l => l?.label).map(l => [t(l.label), l.url]) : [])]
    .filter(([label, url]) => label && realUrl(url)).map(([label, url]) => [label, url.trim()]);
  const find = links.length || mail ? el('div', { class: 't c4 find' }, el('b', { class: 'tt' }, t(copy.findMe)),
    el('div', { class: 'list' },
      links.map(([label, url]) => el('a', { class: 'li', ...linkAttrs(site, url) }, el('b', {}, label), icons.up())),
      mail && el('a', { class: 'li', href: `mailto:${mail}` }, el('b', { class: 'mono' }, mail), icons.up()))) : null;

  main.replaceChildren(stage(4, { id: 'about', plain: true, children: [el('div', { class: 'me' }, el('div', { class: 'grid' },
    hero, photo, stats, topicTile,
    capTiles.length || principles.length ? el('div', { class: 'sec-h', id: 'how-i-work' }, el('h2', { class: 'h-sec' }, t(cardWords.cardsTitle)), el('span', { class: 'k' }, t(cardWords.cardsLead))) : null,
    site.about && (capTiles.length || principles.length) ? el('div', { class: 't c4 cap-lead' }, el('p', { class: 'lead' }, t(site.about))) : null,
    ...capTiles, ...principles,
    radar,
    el('div', { class: 'sec-h' }, el('h2', { class: 'h-sec' }, t(copy.skills))),
    ...(tables.length ? tables : [skills]),
    groups.length ? el('div', { class: 'sec-h', id: 'background' }, el('h2', { class: 'h-sec' }, t(copy.backgroundTitle)), el('span', { class: 'k' }, t(copy.backgroundLead))) : null,
    ...groups,
    find,
    ...blocksFor(site, page)))] }));
  // the background section (heading, track headings, entries) is for developers only
  const bgNodes = [...main.querySelectorAll('#background, #background ~ .sec-h[id^="track-"], #background ~ .job')];
  stopBackgroundView = viewerRender(v => bgNodes.forEach(n => { n.hidden = v !== 'developer'; }));
  document.querySelector('footer.lv')?.remove();
  main.after(footerStage(site));
  reveal(document);
});

function portrait() {
  const s = el('svg', { viewBox: '0 0 200 240', 'aria-hidden': 'true', focusable: 'false' });
  s.innerHTML = '<circle class="ph-skin" cx="100" cy="86" r="52"/><path class="ph-shirt" d="M20 240 C20 170 60 150 100 150 C140 150 180 170 180 240 Z"/>';
  return s;
}
