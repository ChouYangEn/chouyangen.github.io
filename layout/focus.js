// Site layout — focus (copied from style 13; reached from Works and the home story, not the header): one pair of tiles per featured project. The picture is the preview (rest on it to play the clip, click to open);
// beside it the facts and the case notes (problem, approach, result), which say "to be added" until the owner writes them.
import { loadSite, previewMedia } from '../core/site.js';
import { copy, el, linkAttrs, mountChrome, mountElevator, stage, reveal, drawnCover, iconBox, blocksFor, footerStage, categoryOf, LOAD } from './chapters.js';

const site = await loadSite(LOAD);
mountChrome(site, { pageId: 'gallery' });
mountElevator(site, []);
const main = document.getElementById('main');
const page = site.page('focus');

/** Case notes drawn from the deep dive when the owner has not written separate notes: the problem, the first architecture line, the first result. */
function storyFromDeep(d) {
  if (!d || typeof d !== 'object') return {};
  const r = Array.isArray(d.results) ? d.results[0] : null;
  return { problem: d.problem, approach: Array.isArray(d.architecture) ? d.architecture[0] : d.hardest,
    result: r ? { zh: `${r.value} · ${r.label.zh}`, en: `${r.value} · ${r.label.en}` } : undefined };
}

site.onLang(() => {
  const t = (k, v) => site.t(k, v);
  document.title = `${site.name} — ${t(page.label)}`;
  const intro = el('section', { class: 't c4 intro-tile', 'aria-labelledby': 'focus-h' },
    el('span', { class: 'k' }, t(page.label)), el('h1', { class: 'h-page', id: 'focus-h' }, t('featured')), el('p', { class: 'lead' }, t(copy.focusLead)));
  const caseOf = p => {
    const title = t(p.title), story = p.story && typeof p.story === 'object' ? p.story : storyFromDeep(p.deep);
    const step = key => el('div', { class: 'step' }, el('b', {}, t(copy[key])), story[key] ? el('span', {}, t(story[key])) : el('span', { class: 'todo-note' }, t(copy.todo)));
    const picture = el('div', { class: 't c2 case case-pic', id: `case-${p.slug}` }, previewMedia(site, p, { cover: p.cover ? undefined : drawnCover(site, p) }));
    const text = el('article', { class: 't c2 case', 'aria-labelledby': `case-${p.slug}-h` },
      el('div', { class: 'row' }, iconBox(site, p), el('div', { class: 'col gap-6' }, el('h2', { class: 'tt', id: `case-${p.slug}-h` }, title), el('span', { class: 'k' }, categoryOf(site, p)))),
      el('p', { class: 'p' }, t(p.summary)),
      el('ul', { class: 'facts' },
        el('li', {}, el('b', {}, t(copy.kind)), copy.types[p.type] ? t(copy.types[p.type]) : p.type),
        el('li', {}, el('b', {}, t(copy.where)), p.external ? t(copy.external) : t(copy.hosted)),
        el('li', {}, el('b', {}, t(copy.added)), p.added ?? t(copy.todo)),
        el('li', {}, el('b', {}, t(copy.tagsLabel)), el('span', { class: 'tags' }, p.tags.map(s => el('span', { class: 'tag' }, s))))),
      el('div', { class: 'story' }, el('span', { class: 'k' }, t(copy.caseNotes)), step('problem'), step('approach'), step('result')),
      el('div', { class: 'actions', style: 'margin-top:auto' },
        el('a', { class: 'pill pill-dark pill-sm', ...linkAttrs(site, p) }, p.type === 'game' ? t(copy.play) : t(copy.openIt)),
        p.repo && el('a', { class: 'pill pill-line pill-sm', ...linkAttrs(site, p.repo) }, t(copy.source), el('span', { class: 'ext-mark' })),
        el('a', { class: 'pill pill-soft pill-sm', href: `project.html?id=${p.slug}#deep` }, t(copy.deepDive))));
    return [picture, text];
  };
  main.replaceChildren(stage(2, { id: 'focus-stage', plain: true, children: [el('div', { class: 'grid', style: 'padding-top:24px' }, intro, ...site.featured.flatMap(caseOf), ...blocksFor(site, page))] }));
  document.querySelector('footer.lv')?.remove();
  main.after(footerStage(site));
  reveal(document);
});
