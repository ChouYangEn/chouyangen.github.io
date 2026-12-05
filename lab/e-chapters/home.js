// Chapters — home: the whole story in five stages. Start (who, now, a count), Work (one big, one medium, a row of small),
// Lately (a heat map, this week, the latest items, big numbers: from GitHub via site.activity, else from the additions), Path (experience and tools), Goal (contact and footer).
// Everything comes from the shared data; where the owner has not filled something in, the tile says so instead of inventing.
import { loadSite, previewMedia } from '../../core/site.js';
import { copy, el, linkAttrs, icons, mountChrome, mountElevator, stage, stageTag, reveal, heatMap, drawnCover, iconBox, miniTile, blocksFor, goalStage, isTodo, latestFirst, extra, categoryOf, currentTheme, onTheme, themeClick } from './chapters.js';

const site = await loadSite({ activity: true });
mountChrome(site, { pageId: 'home' });
const main = document.getElementById('main');
const page = site.page('home');

function render() {
  const t = (k, v) => site.t(k, v);
  const x = extra(site);
  const act = site.activity;                     // GitHub activity and the owner's notes; status 'missing' means: draw it as before
  const gh = act.status !== 'missing';
  const nf = n => n.toLocaleString(site.lang === 'zh' ? 'zh-Hant-TW' : 'en');
  const byDate = [...site.projects].sort(latestFirst);
  const dated = site.projects.filter(p => p.added).sort(latestFirst);
  const hosted = site.projects.filter(p => !p.external);
  const clips = site.projects.filter(p => p.preview);
  const names = [t(copy.s1), t(copy.s2), t(copy.s3), t(copy.s4), t(copy.s5)];
  document.title = `${site.name} — ${t(copy.theme)}`;

  /* ---- stage 1: start ---- */
  // the status line: the owner's "now" when written; otherwise the latest addition, which is a fact the data holds
  const latest = dated[0];
  const nowText = act.now?.text ?? x.now;          // the studio "now" (until it expires), then the older site.now
  const doing = nowText
    ? el('span', { class: 'k doing' }, el('span', { class: 'dot live' }), el('span', { class: 'doing-text' }, `${t(copy.nowLabel)} · ${t(nowText)}`))
    : latest ? el('a', { class: 'k doing', ...linkAttrs(site, latest) }, el('span', { class: 'dot live' }), el('span', { class: 'doing-text' }, `${t(copy.latestAdded)} · ${t(latest.title)} · ${latest.added}`)) : null;
  const intro = t(site.intro).split(/(?<=[。.!?])\s*/).filter(Boolean);
  const hero = el('section', { class: 't c2 r2 hero', 'aria-labelledby': 'hero-h' },
    el('div', { class: 'hero-fade' }),
    el('div', { class: 'hero-top' },
      site.photo ? el('img', { class: 'avatar', src: site.photo, alt: '', width: 56, height: 56 }) : el('span', { class: 'avatar-ph', 'aria-hidden': 'true' }, site.name.trim().charAt(0)),
      doing),
    el('h1', { class: 'h-hero', id: 'hero-h' }, `${t(copy.hi)} `, el('span', { class: 'acc' }, site.name), el('br'), intro[0] ?? ''),
    el('p', { class: 'p small' }, intro.slice(1).join(' ')),
    el('p', { class: 'p small' }, t(site.about)),
    el('div', { class: 'hero-actions' },
      el('a', { class: 'pill pill-dark', href: '#contact' }, t(copy.contactMe)),
      el('a', { class: 'pill pill-line', href: 'journey.html' }, t(copy.aboutMe)),
      el('span', { class: 'socials' }, el('a', { class: 'pill pill-line pill-ic', ...linkAttrs(site, site.github), 'aria-label': 'GitHub' }, icons.github()))));
  const themeTile = el('button', { class: 't t-inv theme-tile', type: 'button' });
  const paintThemeTile = () => {
    const dark = currentTheme() === 'dark';
    themeTile.replaceChildren(dark ? icons.sun() : icons.moon(), el('span', { class: 'theme-text' }, t(dark ? copy.themeTileLight : copy.themeTileDark)));
    themeTile.setAttribute('aria-label', t(dark ? copy.toLight : copy.toDark));
  };
  paintThemeTile();
  themeTile.addEventListener('click', themeClick(themeTile));
  const photo = el('a', { class: 't t-img r2 photo', href: 'journey.html', 'aria-label': site.photo ? `${site.name} · ${t(copy.photoCap)}` : `${t(copy.photoTodo)} · ${t(copy.photoCap)}` },
    site.photo ? el('img', { class: 'fill', src: site.photo, alt: '' })
      : el('span', { class: 'photo-ph', 'aria-hidden': 'true' }, placeholderPortrait()),
    el('span', { class: 'cap' }, el('b', {}, site.photo ? site.name : t(copy.photoTodo)), el('span', { class: 'k' }, t(copy.photoCap))));
  const count = el('a', { class: 't count', href: 'gallery.html' },
    el('span', { class: 'count-mark', 'aria-hidden': 'true' }, icons.grid()),
    el('span', { class: 'k' }, t(copy.madeThings)),
    el('span', { class: 'num' }, el('span', { 'data-count': String(site.projects.length) }, nf(site.projects.length)), el('span', { class: 'unit' }, t(copy.piece))),
    el('span', { class: 'p', style: 'font-size:14px' }, t(copy.countNote)));
  const s1 = stage(1, { id: 'lv-1', children: [
    el('div', { class: 'lv-head' }, stageTag(site, 1, names[0])),
    el('div', { class: 'grid' }, hero, themeTile, photo, count)] });

  /* ---- stage 2: work ---- */
  const [first, second] = site.featured;
  const small = site.projects.filter(p => !p.focus).sort(latestFirst).slice(0, 4);
  const openLabel = p => p.type === 'game' ? t(copy.play) : t(copy.openIt);
  const bigTile = p => el('article', { class: 't c2 r2 big', 'aria-labelledby': `big-${p.slug}` },
    el('div', { class: 'row' }, iconBox(site, p), el('div', { class: 'col gap-6' }, el('b', { class: 'name', id: `big-${p.slug}` }, t(p.title)), el('span', { class: 'k' }, categoryOf(site, p), p.added ? ` · ${p.added.slice(0, 4)}` : ''))),
    el('p', { class: 'p big-text', style: 'margin-top:8px' }, t(p.summary)),
    el('div', { class: 'tags' }, p.tags.map(s => el('span', { class: 'tag' }, s))),
    el('div', { class: 'shot hide-m' }, previewMedia(site, p, { cover: p.cover ? undefined : drawnCover(site, p) })),
    el('div', { class: 'actions row gap-8', style: 'margin-top:auto;flex-wrap:wrap' },
      el('a', { class: 'pill pill-dark pill-sm', ...linkAttrs(site, p) }, openLabel(p)),
      p.repo && el('a', { class: 'pill pill-line pill-sm', ...linkAttrs(site, p.repo) }, t(copy.source), el('span', { class: 'ext-mark' })),
      el('a', { class: 'pill pill-soft pill-sm', href: `focus.html#case-${p.slug}` }, t(copy.caseNotes))));
  const mediumTile = p => el('a', { class: 't c2 shot-tile', ...linkAttrs(site, p), 'aria-label': `${openLabel(p)}：${t(p.title)}` },
    p.cover ? el('img', { class: 'shot-img', src: p.cover, alt: '', loading: 'lazy', decoding: 'async' }) : el('span', { class: 'shot-img' }, drawnCover(site, p)),
    el('div', { class: 'col shot-text' },
      el('span', { class: 'k' }, categoryOf(site, p)),
      el('b', { class: 'name tt' }, t(p.title)),
      el('p', { class: 'p', style: 'font-size:14px' }, t(p.summary)),
      el('span', { class: 'pill pill-line pill-sm', style: 'margin-top:auto;align-self:flex-start' }, openLabel(p))));
  const catsTile = el('a', { class: 't c2 cats', href: 'gallery.html' },
    el('div', { class: 'row between' }, el('b', { class: 'tt' }, t(copy.byCategory)), el('span', { class: 'k' }, t(copy.piecesN, { n: site.projects.length }))),
    el('div', {}, site.categories.map(c => {
      const n = site.projects.filter(p => p.category === c.id).length;
      return el('div', { class: 'li' }, el('span', { class: 'icon-box', 'aria-hidden': 'true' }),
        el('span', { class: 'grow' }, el('b', {}, t(c.label))), el('span', { class: 'k' }, t(copy.piecesN, { n })));
    })));
  const s2 = stage(2, { id: 'lv-2', children: [el('div', { class: 'grid' },
    el('div', { class: 'sec-h lv-sec' },
      el('div', { class: 'stack' }, stageTag(site, 2, names[1]), el('h2', { class: 'h-sec' }, t(copy.pickTitle))),
      el('a', { class: 'pill pill-line', href: 'gallery.html' }, t(copy.allN, { n: site.projects.length }), icons.arrow())),
    first && bigTile(first),
    second && mediumTile(second),
    ...small.slice(0, 2).map(p => miniTile(site, p)),
    catsTile,
    ...small.slice(2).map(p => miniTile(site, p)))] });

  /* ---- stage 3: lately ---- */
  // GitHub data when there is some: the heat map counts real activity and ends today; otherwise the additions, as before
  const ghHeat = gh && act.heat.source !== 'added';
  const heat = ghHeat
    ? heatMap(site, act.heat.days, { weeks: 12, end: act.heat.end, label: t(copy.ghHeatLabel, { weeks: 12 }) })
    : heatMap(site, dated.map(p => p.added), { weeks: 12 });
  heat?.grid.classList.add('heat-lg');
  const heatNote = !ghHeat ? t(copy.logNote)
    : t(act.heat.source === 'repos' ? copy.ghNoteRepos : act.heat.private === true ? copy.ghNotePrivate : act.heat.private === false ? copy.ghNotePublic : copy.ghNoteProfile, { date: act.updated });
  const week = act.week(0);                        // null when there is nothing true to say about this week
  const weekRow = week && el('div', { class: 'li' }, el('span', { class: 'icon-box xs', 'aria-hidden': 'true' }, 'W'),
    el('span', { class: 'entry' }, [week.note && t(week.note), week.auto && t(copy.weekNums, { commits: nf(week.commits), releases: nf(week.releases) })].filter(Boolean).join(' · ')),
    el('span', { class: 'k' }, t(copy.thisWeek)));
  const latestRows = gh && act.items.length
    ? act.items.slice(0, weekRow ? 2 : 3).map(i => el('div', { class: 'li' },
      i.project ? iconBox(site, i.project, 'xs') : el('span', { class: 'icon-box xs', 'aria-hidden': 'true' }, t(i.name).trim().charAt(0).toUpperCase()),
      el('span', { class: 'entry' }, t(i.text)), el('span', { class: 'k' }, i.date)))
    : dated.slice(0, weekRow ? 2 : 3).map(p => el('div', { class: 'li' }, iconBox(site, p, 'xs'), el('span', { class: 'entry' }, t(p.title), ' · ', t(p.summary)), el('span', { class: 'k' }, p.added)));
  const logTile = heat && el('a', { class: 't c2 log', href: 'gallery.html?sort=newest' },
    el('div', { class: 'row between' }, el('b', { class: 'tt' }, t(ghHeat ? copy.ghTitle : copy.logTitle)), el('span', { class: 'k' }, t(copy.logRange, { from: heat.from, to: heat.to, weeks: heat.weeks }))),
    heat.grid,
    el('div', { class: 'row between' }, el('span', { class: 'k', style: 'font-weight:500' }, heatNote),
      el('span', { class: 'heat-legend' }, t(copy.less), el('span', { class: 'hc' }), el('span', { class: 'hc l1' }), el('span', { class: 'hc l2' }), el('span', { class: 'hc l3' }), el('span', { class: 'hc l4' }), t(copy.more))),
    el('div', {}, weekRow, latestRows));
  const hereTile = hosted.length ? el('div', { class: 't here-list' },
    el('b', { class: 'tt' }, t(copy.hereTitle)), el('span', { class: 'k' }, t(copy.hereNote)),
    el('div', { class: 'list' }, hosted.slice(0, 3).map(p => el('a', { class: 'li', ...linkAttrs(site, p) }, iconBox(site, p, 'sm'), el('b', {}, t(p.title)))))) : null;
  // big numbers: GitHub totals (the hint says what is counted) when there is data; otherwise counts from the project list
  const figures = gh && act.totals.length ? act.totals.slice(0, 3).map(f => [f.n, f.label, f.hint])
    : [[site.projects.length, copy.nProjects], [site.categories.length, copy.nCategories], [hosted.length, copy.nHosted], clips.length && [clips.length, copy.nClips]].filter(Boolean).slice(0, 3);
  const statsTile = el('div', { class: 't stats' }, figures.map(([n, k, hint]) => el('div', { title: hint ? t(hint) : null }, el('div', { class: 'num', 'data-count': String(n), style: 'font-size:40px' }, nf(n)), el('div', { class: 'k' }, t(k)))));
  const s3 = stage(3, { id: 'lv-3', children: [el('div', { class: 'grid' },
    el('div', { class: 'sec-h lv-sec' }, el('div', { class: 'stack' }, stageTag(site, 3, names[2]), el('h2', { class: 'h-sec' }, t(copy.latelyTitle)))),
    logTile, hereTile, statsTile)] });

  /* ---- stage 4: path ---- */
  const real = site.journey.filter(e => !isTodo(e));
  const expRows = real.length
    ? real.slice(0, 3).map(e => el('div', { class: 'li' }, el('span', { class: 'icon-box sm', 'aria-hidden': 'true' }, t(e.title).trim().charAt(0)),
      el('span', { class: 'grow' }, el('b', {}, e.org ? t(e.org) : t(e.title)), el('span', { class: 'p', style: 'display:block' }, e.org ? t(e.title) : t(site.tracks.find(tr => tr.id === e.track)?.label ?? { zh: '', en: '' }))),
      el('span', { class: 'k' }, site.period(e) ?? t(copy.todo))))
    : site.journeyGroups.map(({ track, entries }) => el('div', { class: 'li is-todo' }, el('span', { class: 'icon-box sm dashed', 'aria-hidden': 'true' }, '·'),
      el('span', { class: 'grow' }, el('b', {}, t(track.label)), el('span', { class: 'todo-note' }, t(copy.todoN, { n: entries.length }))), el('span', { class: 'k' }, t(copy.todo))));
  const expTile = el('div', { class: `t c2 exp${real.length ? '' : ' todo-tile'}` }, el('b', { class: 'tt' }, t(copy.pathTile)), el('div', {}, expRows));
  const tagCounts = [...site.projects.flatMap(p => p.tags).reduce((m, s) => m.set(s, (m.get(s) ?? 0) + 1), new Map())].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const toolsTile = el('div', { class: 't c2 tools-tile' },
    el('div', { class: 'row between' }, el('b', { class: 'tt' }, x.skills.length ? t(copy.skills) : t(copy.toolsTitle)), !x.skills.length && el('span', { class: 'k', style: 'font-weight:500' }, t(copy.toolsNote))),
    x.skills.length
      ? el('div', { class: 'col gap-10' }, x.skills.map(g => el('div', {}, g.group && el('span', { class: 'k' }, t(g.group)), el('div', { class: 'tags', style: 'margin-top:6px' }, g.items.map(s => el('span', { class: 'tag' }, s))))))
      : el('div', { class: 'tags' }, tagCounts.map(([tag, n]) => el('span', { class: 'tag' }, tag, el('span', { class: 'n' }, String(n))))));
  const s4 = stage(4, { id: 'lv-4', children: [el('div', { class: 'grid' },
    el('div', { class: 'sec-h lv-sec' },
      el('div', { class: 'stack' }, stageTag(site, 4, names[3]), el('h2', { class: 'h-sec' }, t(copy.pathTitle))),
      el('a', { class: 'pill pill-line', href: 'journey.html' }, t(copy.fullPath), icons.arrow())),
    expTile, toolsTile,
    ...blocksFor(site, page))] });

  /* ---- stage 5: goal + footer ---- */
  const s5 = goalStage(site, { home: true });

  main.replaceChildren(s1, s2, s3, s4);
  document.querySelector('footer.lv')?.remove();
  main.after(s5);
  mountElevator(site, [1, 2, 3, 4, 5].map(n => ({ id: `lv-${n}`, n, name: names[n - 1] })));
  reveal(document);
  repaintThemeTile = paintThemeTile;
}
let repaintThemeTile = null;
onTheme(() => repaintThemeTile?.());

/** A drawn stand-in for the missing photo: a plain bust, clearly not a person's picture. */
function placeholderPortrait() {
  const s = el('svg', { viewBox: '0 0 200 240', 'aria-hidden': 'true', focusable: 'false' });
  s.innerHTML = '<circle class="ph-skin" cx="100" cy="86" r="52"/><path class="ph-shirt" d="M20 240 C20 170 60 150 100 150 C140 150 180 170 180 240 Z"/>';
  return s;
}

site.onLang(render);
