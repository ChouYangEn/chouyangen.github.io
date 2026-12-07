// Atlas — home: the whole story in up to six stages. Start (who, the main line, now, two counts) → Topics (one tile per public topic)
// → Works (one big, one medium, a row of small) → Writing (the latest posts and the planned titles) → Lately (heat map, this week, the latest log lines,
// big numbers) → Goal (contact and footer). A stage with nothing to show is left out and the stage numbers close up; background lives on the About page.
// Everything comes from the shared data; where the owner has not filled something in, the tile says so instead of inventing.
import { loadSite, previewMedia } from '../../core/site.js';
import { copy, el, linkAttrs, icons, mountChrome, mountElevator, stage, stageTag, reveal, heatMap, drawnCover, iconBox, miniTile, blocksFor, goalStage,
  latestFirst, extra, categoryOf, currentTheme, onTheme, themeClick, LOAD, badge, postRow, logRow } from './chapters.js';

const site = await loadSite({ ...LOAD, activity: true });
mountChrome(site, { pageId: 'home' });
const main = document.getElementById('main');
const page = site.page('home');

function render() {
  const t = (k, v) => site.t(k, v);
  const x = extra(site);
  const act = site.activity;                     // GitHub activity and the owner's notes; status 'missing' means: draw it as before
  const gh = act.status !== 'missing';
  const nf = n => n.toLocaleString(site.lang === 'zh' ? 'zh-Hant-TW' : 'en');
  const dated = site.projects.filter(p => p.added).sort(latestFirst);
  const hosted = site.projects.filter(p => !p.external);
  const clips = site.projects.filter(p => p.preview);
  const published = site.postsBy({ status: 'published' });
  const realPosts = published.filter(p => !p.sample);
  const planned = site.postsBy({ status: 'planned' });
  const topics = site.topics.filter(tp => tp.public);
  document.title = `${site.name} — ${t(copy.theme)}`;

  // which stages have something to show; numbers close up when one is left out
  const plan = [
    { key: 'start', name: t(copy.s1) },
    topics.length && { key: 'topics', name: t(copy.sTopics) },
    { key: 'works', name: t(copy.s2) },
    (published.length || planned.length) && { key: 'writing', name: t(copy.sWriting) },
    { key: 'lately', name: t(copy.s3) },
    { key: 'goal', name: t(copy.s5) }].filter(Boolean).map((s, i) => ({ ...s, n: i + 1, id: s.key === 'goal' ? 'lv-goal' : `lv-${s.key}` }));
  const at = key => plan.find(s => s.key === key);
  const head = (key, title, action) => el('div', { class: 'sec-h lv-sec' },
    el('div', { class: 'stack' }, stageTag(site, at(key).n, at(key).name), el('h2', { class: 'h-sec' }, title)), action);

  /* ---- start ---- */
  const latest = dated[0];
  const nowText = act.now?.text ?? x.now;          // the studio "now" (until it expires), then the older site.now
  const doing = nowText
    ? el('span', { class: 'k doing' }, el('span', { class: 'dot live' }), el('span', { class: 'doing-text' }, `${t(copy.nowLabel)} · ${t(nowText)}`))
    : latest ? el('a', { class: 'k doing', ...linkAttrs(site, latest) }, el('span', { class: 'dot live' }), el('span', { class: 'doing-text' }, `${t(copy.latestAdded)} · ${t(latest.title)} · ${latest.added}`)) : null;
  const identity = site.identity?.text ? t(site.identity.text) : null;   // the main line; until the owner rewrites it, it is labelled draft
  const intro = t(site.intro).split(/(?<=[。.!?])\s*/).filter(Boolean);
  const hero = el('section', { class: 't c2 r2 hero', 'aria-labelledby': 'hero-h' },
    el('div', { class: 'hero-fade' }),
    el('div', { class: 'hero-top' },
      site.photo ? el('img', { class: 'avatar', src: site.photo, alt: '', width: 56, height: 56 }) : el('span', { class: 'avatar-ph', 'aria-hidden': 'true' }, site.name.trim().charAt(0)),
      doing),
    el('h1', { class: 'h-hero', id: 'hero-h' }, `${t(copy.hi)} `, el('span', { class: 'acc' }, site.name), el('br'),
      identity ?? intro[0] ?? '', identity && site.identity.draft ? badge(site, 'draft', 'dashed') : null),
    el('p', { class: 'p small' }, identity ? t(site.intro) : intro.slice(1).join(' ')),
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
    site.photo ? el('img', { class: 'fill', src: site.photo, alt: '' }) : el('span', { class: 'photo-ph', 'aria-hidden': 'true' }, placeholderPortrait()),
    el('span', { class: 'cap' }, el('b', {}, site.photo ? site.name : t(copy.photoTodo)), el('span', { class: 'k' }, t(copy.photoCap))));
  // two counts: things made, and posts written (only once there is a real one; samples do not count)
  const countTile = (href, label, n, unit, note) => el('a', { class: 't count', href },
    el('span', { class: 'count-mark', 'aria-hidden': 'true' }, icons.grid()),
    el('span', { class: 'k' }, label),
    el('span', { class: 'num' }, el('span', { 'data-count': String(n) }, nf(n)), el('span', { class: 'unit' }, unit)),
    note && el('span', { class: 'p', style: 'font-size:14px' }, note));
  const counts = [countTile('gallery.html', t(copy.madeThings), site.projects.length, t(copy.piece), t(copy.countNote)),
    realPosts.length ? countTile('writing.html', t(copy.madePosts), realPosts.length, t(copy.postUnit), null) : null].filter(Boolean);
  const s1 = stage(1, { id: at('start').id, children: [
    el('div', { class: 'lv-head' }, stageTag(site, 1, at('start').name)),
    el('div', { class: 'grid' }, hero, themeTile, photo, ...counts)] });

  /* ---- topics ---- */
  const topicTile = tp => {
    // the newest thing in the topic: a post, a log line or a project (by date where there is one)
    const newest = [
      ...tp.posts.map(p => ({ date: p.date, label: t(p.title), kind: t(copy.sWriting) })),
      ...tp.entries.slice(0, 1).map(e => ({ date: e.date, label: t(e.text), kind: t(copy.topicLog) })),
      ...tp.projects.filter(p => p.added).map(p => ({ date: p.added, label: t(p.title), kind: t(copy.s2) }))]
      .sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''))[0] ?? (tp.projects[0] && { date: null, label: t(tp.projects[0].title), kind: t(copy.s2) });
    return el('a', { class: `t topic-tile${topics.length === 1 ? ' c4' : topics.length === 2 ? ' c2' : ''}`, href: `topic.html?id=${tp.id}`, 'aria-label': `${t(copy.topicOpen)}：${t(tp.label)}` },
      el('span', { class: 'k' }, t(copy.topicN, { n: tp.count })),
      el('b', { class: 'tt' }, t(tp.label), tp.draft ? badge(site, 'draft', 'dashed') : null),
      tp.line ? el('p', { class: 'topic-line' }, t(tp.line)) : el('span', { class: 'todo-note' }, t(copy.introTodo)),
      el('div', { class: 'topic-latest' }, el('span', { class: 'k' }, newest ? `${t(copy.topicLatest)} · ${newest.kind}${newest.date ? ` · ${newest.date}` : ''}` : t(copy.nothingYet)), newest && el('b', {}, newest.label)));
  };
  const sTopics = at('topics') && stage(at('topics').n, { id: at('topics').id, children: [el('div', { class: 'grid grid-auto' },
    head('topics', t(copy.topicsTitle)),
    ...topics.map(topicTile))] });

  /* ---- works ---- */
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
      el('a', { class: 'pill pill-soft pill-sm', href: `project.html?id=${p.slug}#deep` }, t(copy.deepDive))));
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
  const sWorks = stage(at('works').n, { id: at('works').id, children: [el('div', { class: 'grid' },
    head('works', t(copy.pickTitle), el('a', { class: 'pill pill-line', href: 'gallery.html' }, t(copy.allN, { n: site.projects.length }), icons.arrow())),
    first && bigTile(first),
    second && mediumTile(second),
    ...small.slice(0, 2).map(p => miniTile(site, p)),
    catsTile,
    ...small.slice(2).map(p => miniTile(site, p)))] });

  /* ---- writing ---- */
  let sWriting = null;
  if (at('writing')) {
    const latestPosts = published.slice(0, 3);
    const listTile = el('div', { class: `t ${planned.length ? 'c2' : 'c4'} writing-tile` },
      el('div', { class: 'row between' }, el('b', { class: 'tt' }, t(copy.sWriting)), el('span', { class: 'k' }, t(copy.allPosts, { n: published.length }))),
      latestPosts.length ? el('div', { class: 'post-list' }, latestPosts.map(p => postRow(site, p, { summary: false })))
        : el('span', { class: 'todo-note' }, t(copy.firstPost)));
    const plannedTile = planned.length ? el('div', { class: 't c2 planned-tile' },
      el('div', { class: 'row between' }, el('b', { class: 'tt' }, t(copy.plannedTitle)), el('span', { class: 'k' }, t(copy.piecesN, { n: planned.length }))),
      el('div', { class: 'post-list' }, planned.slice(0, 5).map(p => postRow(site, p, { summary: false })))) : null;
    sWriting = stage(at('writing').n, { id: at('writing').id, children: [el('div', { class: 'grid grid-auto' },
      head('writing', t(copy.writingTitle), el('a', { class: 'pill pill-line', href: 'writing.html' }, t(copy.allPosts, { n: published.length }), icons.arrow())),
      listTile, plannedTile)] });
  }

  /* ---- lately ---- */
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
  // the latest log lines: the owner's own first, then GitHub; with neither, the newest additions as before
  const lines = site.log.latest(weekRow ? 2 : 3);
  const latestRows = lines.length ? lines.map(e => logRow(site, e))
    : dated.slice(0, weekRow ? 2 : 3).map(p => el('div', { class: 'li' }, iconBox(site, p, 'xs'), el('span', { class: 'entry' }, t(p.title), ' · ', t(p.summary)), el('span', { class: 'k' }, p.added)));
  const logTile = heat && el('div', { class: 't c2 log' },
    el('div', { class: 'row between' }, el('b', { class: 'tt' }, t(ghHeat ? copy.ghTitle : copy.logTitle)), el('span', { class: 'k' }, t(copy.logRange, { from: heat.from, to: heat.to, weeks: heat.weeks }))),
    heat.grid,
    el('div', { class: 'row between' }, el('span', { class: 'k', style: 'font-weight:500' }, heatNote),
      el('span', { class: 'heat-legend' }, t(copy.less), el('span', { class: 'hc' }), el('span', { class: 'hc l1' }), el('span', { class: 'hc l2' }), el('span', { class: 'hc l3' }), el('span', { class: 'hc l4' }), t(copy.more))),
    el('div', {}, weekRow, latestRows));
  const hereTile = hosted.length ? el('div', { class: 't here-list' },
    el('b', { class: 'tt' }, t(copy.hereTitle)), el('span', { class: 'k' }, t(copy.hereNote)),
    el('div', { class: 'list' }, hosted.slice(0, 3).map(p => el('a', { class: 'li', ...linkAttrs(site, p) }, iconBox(site, p, 'sm'), el('b', {}, t(p.title)))))) : null;
  const figures = gh && act.totals.length ? act.totals.slice(0, 3).map(f => [f.n, f.label, f.hint])
    : [[site.projects.length, copy.nProjects], [site.categories.length, copy.nCategories], [hosted.length, copy.nHosted], clips.length && [clips.length, copy.nClips]].filter(Boolean).slice(0, 3);
  const statsTile = el('div', { class: 't stats' }, figures.map(([n, k, hint]) => el('div', { title: hint ? t(hint) : null }, el('div', { class: 'num', 'data-count': String(n), style: 'font-size:40px' }, nf(n)), el('div', { class: 'k' }, t(k)))));
  const sLately = stage(at('lately').n, { id: at('lately').id, children: [el('div', { class: 'grid' },
    head('lately', t(copy.latelyTitle), el('a', { class: 'pill pill-line', href: 'log.html' }, t(copy.openLog), icons.arrow())),
    logTile, hereTile, statsTile, ...blocksFor(site, page))] });

  /* ---- goal + footer ---- */
  const sGoal = goalStage(site, at('goal').n);

  main.replaceChildren(...[s1, sTopics, sWorks, sWriting, sLately].filter(Boolean));
  document.querySelector('footer.lv')?.remove();
  main.after(sGoal);
  mountElevator(site, plan.map(s => ({ id: s.id, n: s.n, name: s.name })));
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
