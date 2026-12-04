// Chapters — focus: one chapter per featured project; the picture is the preview (hover plays the clip, click opens), then facts and case notes.
import { loadSite, previewMedia } from '../../core/site.js';
import { copy, el, linkAttrs, mountChrome, mountRail, chapterHead, pageHead, reveal, drawnCover, blocksFor, footer } from './chapters.js';

const site = await loadSite();
mountChrome(site, { pageId: 'focus' });
const main = document.getElementById('main');
const page = site.page('focus');

site.onLang(() => {
  const t = (k, v) => site.t(k, v);
  document.title = `${site.name} — ${t(page.label)}`;
  const caseOf = (p, i) => {
    const title = t(p.title), category = site.categories.find(c => c.id === p.category);
    const story = p.story && typeof p.story === 'object' ? p.story : {};
    const step = key => el('div', { class: 'step' }, el('b', {}, t(copy[key])), story[key] ? el('span', {}, t(story[key])) : el('span', { class: 'todo' }, t('todo')));
    const cover = previewMedia(site, p, { cover: p.cover ? undefined : drawnCover(site, p, { label: t(copy.noCover) + title }) });
    return el('section', { class: 'case', id: `case-${p.slug}`, 'aria-labelledby': `case-${p.slug}-h` },
      el('div', { class: 'wrap case-grid' },
        el('div', { class: 'reveal' },
          chapterHead(site, i + 2, title, { id: `case-${p.slug}-h` }),
          el('p', { class: 'lede' }, t(p.summary)),
          el('ul', { class: 'facts' },
            el('li', {}, el('b', {}, t(copy.category)), category ? t(category.label) : p.category),
            el('li', {}, el('b', {}, t(copy.kind)), copy.types[p.type] ? t(copy.types[p.type]) : p.type),
            el('li', {}, el('b', {}, t(copy.where)), p.external ? t(copy.external) : t(copy.hosted)),
            el('li', {}, el('b', {}, t(copy.added)), p.added ?? t('todo')),
            el('li', {}, el('b', {}, t(copy.tagsLabel)), p.tags.join(' · '))),
          el('div', { class: 'actions' },
            el('a', { class: 'btn solid', ...linkAttrs(site, p) }, t('open')),
            p.repo && el('a', { class: 'btn', ...linkAttrs(site, p.repo) }, t('source'))),
          el('div', { class: 'story' }, el('p', { class: 'overline', style: 'margin-bottom:.5rem' }, t(copy.caseNotes)), step('problem'), step('approach'), step('result'))),
        el('div', { class: 'case-cover reveal' }, cover)));
  };
  main.replaceChildren(...[
    pageHead(site, t(page.label), t(copy.focusLede)),
    ...site.featured.map(caseOf),
    blocksFor(site, page), footer(site)].flat().filter(Boolean));
  mountRail(site, [{ id: 'top', n: 1, title: t(page.label) }, ...site.featured.map((p, i) => ({ id: `case-${p.slug}`, n: i + 2, title: t(p.title) }))]);
  reveal(main);
});
