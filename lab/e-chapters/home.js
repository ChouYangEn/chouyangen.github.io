// Chapters — home: the whole story on one page, eight chapters at most (empty ones are skipped and the numbering closes up).
import { loadSite, previewMedia } from '../../core/site.js';
import { copy, el, linkAttrs, mountChrome, mountRail, chapterHead, chapterNo, reveal, card, drawnCover, blocksFor, footer, isTodo, latestFirst, extra } from './chapters.js';

const site = await loadSite();
mountChrome(site, { pageId: 'home' });
const main = document.getElementById('main');
const page = site.page('home');

function render() {
  const t = (k, v) => site.t(k, v);
  const x = extra(site);
  const chapters = [];   // { id, n, title, node }
  const add = (id, key, build) => {
    const n = chapters.length + 1, title = t(copy.ch[key]);
    const body = build(n, title);
    if (!body) return;
    chapters.push({ id, n, title, node: el('section', { class: `chapter ch-${id}`, id, 'aria-labelledby': `${id}-h` }, el('div', { class: 'wrap' }, chapterHead(site, n, title, { id: `${id}-h` }), body)) });
  };
  const categoryOf = p => { const c = site.categories.find(c => c.id === p.category); return c ? t(c.label) : p.category; };
  const nf = n => n.toLocaleString(site.lang === 'zh' ? 'zh-Hant-TW' : 'en');

  // 1 — opening: who, in three beats; a live status line when there is one; photo and the one honest number
  add('open', 'open', () => el('div', { class: 'hero' },
    el('div', {},
      el('p', { class: 'overline hello' }, t(copy.hello)),
      el('h1', {}, site.name),
      el('p', { class: 'lede' }, t(site.intro)),
      x.now && el('p', { class: 'now' }, el('span', {}, t(copy.nowLabel)), el('b', {}, t(x.now))),
      el('div', { class: 'actions' },
        el('a', { class: 'btn solid', href: 'gallery.html' }, t(copy.seeWorks)),
        el('a', { class: 'btn', href: 'journey.html' }, t(copy.seeJourney)),
        el('a', { class: 'btn', ...linkAttrs(site, site.github) }, 'GitHub'))),
    el('div', { class: 'aside-tiles' },
      el('div', { class: 'tile portrait reveal', role: 'img', 'aria-label': site.photo ? site.name : t(copy.photoNote) },
        site.photo ? el('img', { src: site.photo, alt: '' }) : el('span', { class: 'photo-note' }, t(copy.photoNote))),
      el('div', { class: 'tile reveal' },
        el('p', { class: 'num', 'data-count': String(site.projects.length) }, String(site.projects.length)),
        el('p', { class: 'num-k' }, t(copy.projectsCount))))));

  // 2 — how I work: the about line; principles only when the owner has written some
  add('how', 'how', () => el('div', {},
    el('p', { class: 'lede reveal' }, t(site.about)),
    x.principles.length ? el('ol', { class: 'principles' }, x.principles.map(p => el('li', { class: 'reveal' },
      p.title && el('h3', {}, t(p.title)), p.text && el('p', { class: 'muted' }, t(p.text))))) : null));

  // 3 — selected work: the first featured project as the headline (its clip plays in place), the rest as cards
  const [first, ...others] = site.featured;
  const alsoMade = site.projects.filter(p => !p.focus).sort(latestFirst).slice(0, 4);
  const headline = p => {
    const title = t(p.title), story = p.story && typeof p.story === 'object' ? p.story : null;
    const cover = previewMedia(site, p, { cover: p.cover ? undefined : drawnCover(site, p, { label: t(copy.noCover) + title }) });
    return el('div', { class: 'headline' },
      el('div', { class: 'reveal' }, cover),
      el('div', { class: 'headline-text reveal' },
        el('p', { class: 'overline' }, `${t(copy.firstPick)} · ${categoryOf(p)}`),
        el('h3', {}, title),
        el('p', { class: 'lede' }, t(p.summary)),
        el('ul', { class: 'tags', 'aria-label': t(copy.tagsLabel) }, p.tags.map(s => el('li', {}, s))),
        el('div', { class: 'actions' },
          el('a', { class: 'btn solid', ...linkAttrs(site, p) }, t('open')),
          p.repo && el('a', { class: 'btn', ...linkAttrs(site, p.repo) }, t('source')),
          el('a', { class: 'btn', href: 'focus.html' }, t(copy.caseNotes))),
        story?.problem && el('div', { class: 'story' }, el('div', { class: 'step' }, el('b', {}, t(copy.problem)), el('span', {}, t(story.problem))))));
  };
  add('works', 'works', () => site.projects.length ? el('div', {},
    first && headline(first),
    (others.length || alsoMade.length) ? el('div', { class: 'more-works' },
      el('p', { class: 'overline' }, t(copy.alsoMade)),
      el('div', { class: 'cards' }, [...others, ...alsoMade].map(p => card(site, p)))) : null,
    el('p', { class: 'see-all' }, el('a', { class: 'btn', href: 'gallery.html' }, `${t('seeAll')} · ${site.projects.length}`))) : null);

  // 4 — the road so far: three lines per entry, only entries that are really filled in; an empty track gets one honest line
  add('path', 'path', () => el('div', {},
    el('div', { class: 'tracks' }, site.journeyGroups.map(({ track, entries }) => {
      const real = entries.filter(e => !isTodo(e));
      return el('div', { class: 'track reveal' },
        el('h3', {}, t(track.label)),
        real.length ? el('ol', {}, real.slice(0, 3).map(e => el('li', {},
          el('b', {}, t(e.title)),
          e.org && el('span', {}, t(e.org)),
          site.period(e) && el('span', {}, site.period(e))))) : el('p', { class: 'todo' }, t(copy.trackTodo)),
        real.length > 3 && el('p', { class: 'more muted' }, t(copy.more, { n: real.length - 3 })));
    })),
    el('p', { class: 'see-all' }, el('a', { class: 'btn', href: 'journey.html' }, t(copy.fullJourney)))));

  // 5 — what I use: the owner's skill groups when written; otherwise the tags the projects already carry
  const tagCounts = [...site.projects.flatMap(p => p.tags).reduce((m, s) => m.set(s, (m.get(s) ?? 0) + 1), new Map())].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  add('skills', 'skills', () => x.skills.length
    ? el('div', { class: 'skills' }, x.skills.map(g => el('div', { class: 'skill-group reveal' }, g.group && el('h3', {}, t(g.group)), el('ul', { class: 'tags' }, g.items.map(s => el('li', {}, s))))))
    : tagCounts.length ? el('div', {},
      el('ul', { class: 'tags reveal', 'aria-label': t(copy.tagsLabel) }, tagCounts.map(([tag, n]) => el('li', {}, tag, el('small', { class: 'muted' }, ` ${n}`)))),
      el('p', { class: 'muted small', style: 'margin-top:1rem' }, t(copy.fromTags))) : null);

  // 6 — now: the status line and the projects with a date; skipped entirely when there is nothing true to say
  const dated = site.projects.filter(p => p.added).sort(latestFirst).slice(0, 3);
  add('now', 'now', () => (x.now || dated.length) ? el('div', {},
    x.now && el('p', { class: 'lede reveal' }, t(x.now)),
    dated.length ? el('div', { class: 'reveal' },
      el('p', { class: 'overline', style: 'margin-top:1.5rem' }, t(copy.latest)),
      el('ol', { class: 'latest' }, dated.map(p => el('li', {},
        el('time', { datetime: p.added }, p.added),
        el('div', {}, el('a', linkAttrs(site, p), t(p.title)), el('p', {}, t(p.summary))))))) : null) : null);

  // 7 — in numbers: only what can be counted from the data
  const hosted = site.projects.filter(p => !p.external).length, clips = site.projects.filter(p => p.preview).length;
  const figures = [[site.projects.length, copy.nProjects], [site.categories.length, copy.nCategories], [hosted, copy.nHosted], clips > 0 && [clips, copy.nPreview]].filter(Boolean);
  add('numbers', 'numbers', () => el('div', {},
    el('div', { class: 'numbers' }, figures.map(([n, k]) => el('div', { class: 'tile reveal' }, el('p', { class: 'num', 'data-count': String(n) }, nf(n)), el('p', { class: 'num-k' }, t(k))))),
    el('p', { class: 'muted small', style: 'margin-top:1rem' }, t(copy.numbersNote))));

  // 8 — closing: GitHub always; an email only when the owner has filled one in
  const c = x.contact, mail = typeof c?.email === 'string' && c.email.includes('@') ? c.email : null;
  add('end', 'end', () => el('div', { class: 'closing' },
    el('p', { class: 'lede reveal' }, t(copy.closing)),
    el('div', { class: 'contact-row reveal' },
      el('a', { class: 'btn solid', ...linkAttrs(site, site.github) }, 'GitHub'),
      mail && el('a', { class: 'btn mail', href: `mailto:${mail}` }, mail),
      mail && el('button', { class: 'btn', type: 'button', onclick(e) { navigator.clipboard?.writeText(mail).then(() => { e.target.textContent = t(copy.copied); }).catch(() => { location.href = `mailto:${mail}`; }); } }, t(copy.copyMail)),
      ...(Array.isArray(c?.links) ? c.links.filter(l => l?.url && l?.label).map(l => el('a', { class: 'btn', ...linkAttrs(site, l.url) }, t(l.label))) : []))));

  // the contents row (phones and narrow screens; the fixed ruler takes over on wide ones)
  const contents = el('ol', { class: 'contents-row', 'aria-label': t(copy.contents) }, chapters.map(ch => el('li', {}, el('a', { href: `#${ch.id}` }, el('span', { class: 'rail-no', 'aria-hidden': 'true' }, chapterNo(site, ch.n)), ch.title))));
  chapters[0].node.querySelector('.wrap').append(contents);
  chapters[0].node.id = 'open'; chapters[0].node.insertAdjacentElement('afterbegin', el('span', { id: 'top' }));

  main.replaceChildren(...[...chapters.map(ch => ch.node), blocksFor(site, page), footer(site)].flat().filter(Boolean));
  mountRail(site, chapters);
  reveal(main);
}
site.onLang(render);
