// Site layout — one topic (topic.html?id=ai): the intro (labelled draft until the owner rewrites it), what is happening now (the newest log line),
// the work, the writing (published, then planned), the learning path in order, and the last ten log lines. Every block is left out when empty.
// A topic that is not public (show: auto with no real content yet) says it is still being prepared, with a way back.
import { loadSite } from '../core/site.js';
import { devOnly, copy, el, icons, mountChrome, mountElevator, stage, reveal, footerStage, LOAD, badge, devCounts, postRow, logRow, workCard, keepTheme } from './chapters.js';

const site = await loadSite(LOAD);
mountChrome(site, { pageId: null });
mountElevator(site, []);
const main = document.getElementById('main');
const topic = site.topic(new URLSearchParams(location.search).get('id') ?? '');

function render() {
  const t = (k, v) => site.t(k, v);
  if (!topic?.public) {
    document.title = `${site.name} — ${t(copy.topicNotReady)}`;
    return paint([el('div', { class: 't c4 notfound' },
      el('h1', { class: 'h-page' }, topic ? t(topic.label) : t(copy.notFound)),
      el('p', { class: 'lead' }, t(copy.topicNotReady)),
      el('p', {}, el('a', { class: 'pill pill-dark', href: 'index.html' }, t(copy.backHome))))]);
  }
  document.title = `${site.name} — ${t(topic.label)}`;
  const devNote = devCounts(site, topic.posts);   // developer only: all vs public posts in this topic
  const head = el('section', { class: 't c4 post-head', 'aria-labelledby': 'topic-h' },
    el('span', { class: 'k' }, t(copy.sTopics), ' · ', t(copy.topicN, { n: topic.count })),
    devNote && el('span', { class: 'k dev-counts' }, `${t(copy.sWriting)} · ${devNote}`),
    el('h1', { class: 'h-page', id: 'topic-h' }, t(topic.label), topic.draft ? devOnly(badge(site, 'draft', 'dashed')) : null),
    topic.line && el('p', { class: 'topic-line' }, t(topic.line)),
    topic.intro ? el('p', { class: `lead${topic.draft ? ' dev-only' : ''}` }, t(topic.intro)) : el('span', { class: 'todo-note dev-only' }, t(copy.introTodo)));
  const now = topic.latest && el('section', { class: 't c4 log' }, el('b', { class: 'tt' }, t(copy.topicNow)), logRow(site, topic.latest));
  const section = (title, extra) => el('div', { class: 'sec-h' }, el('h2', { class: 'h-sec' }, title), extra);
  const works = topic.projects.length ? [section(t(copy.topicWorks), el('a', { class: 'pill pill-line', href: `gallery.html?topic=${topic.id}` }, t(copy.allN, { n: topic.projects.length }), icons.arrow())),
    ...topic.projects.slice(0, 8).map(p => workCard(site, p))] : [];
  const writing = topic.posts.length || topic.planned.length ? [section(t(copy.topicWriting), el('a', { class: 'pill pill-line', href: `writing.html?topic=${topic.id}` }, t(copy.sWriting), icons.arrow())),
    el('section', { class: `t ${topic.planned.length && topic.posts.length ? 'c2' : 'c4'} writing-tile` },
      el('b', { class: 'tt' }, t(copy.sWriting)),
      topic.posts.length ? el('div', { class: 'post-list' }, topic.posts.map(p => postRow(site, p, { topics: false }))) : el('span', { class: 'todo-note' }, t(copy.firstPost))),
    topic.planned.length && topic.posts.length ? el('section', { class: 't c2 planned-tile' }, el('b', { class: 'tt' }, t(copy.plannedTitle)),
      el('div', { class: 'post-list' }, topic.planned.map(p => postRow(site, p, { topics: false, summary: false })))) : null] : [];
  const path = topic.path.length ? [section(t(copy.topicPath)), el('section', { class: 't c4 writing-tile' },
    el('ol', { class: 'path-list' }, topic.path.map(p => el('li', {}, postRow(site, p, { topics: false })))))] : [];
  const log = topic.entries.length ? [section(t(copy.topicLog), el('a', { class: 'pill pill-line', href: `log.html?topic=${topic.id}` }, t(copy.openLog), icons.arrow())),
    el('section', { class: 't c4 log' }, topic.entries.slice(0, 10).map(e => logRow(site, e)))] : [];
  const others = site.topics.filter(x => x.public && x.id !== topic.id);
  const more = others.length ? [section(t(copy.otherTopics)), ...others.map(x => el('a', { class: 't mini', href: `topic.html?id=${x.id}` },
    el('b', {}, t(x.label)), x.line ? el('span', { class: 'p' }, t(x.line)) : null))] : [];
  paint([head, now, ...works, ...writing, ...path, ...log, ...more]);
}

function paint(children) {
  main.replaceChildren(stage(2, { id: 'topic-stage', plain: true, children: [el('div', { class: 'grid grid-auto', style: 'padding-top:24px' }, ...children.filter(Boolean))] }));
  document.querySelector('footer.lv')?.remove();
  main.after(footerStage(site));
  keepTheme(document);
  reveal(document);
}
site.onLang(render);
