// Side galleries: owner-made pages (page.html?id=...) and a friendly closed-wing state.
import { loadSite, el } from '../../core/site.js';
import { T, shell, blocks, colophon, wingHead } from './museum.js';

const site = await loadSite();
const id = new URLSearchParams(location.search).get('id');
const main = shell(site, id);
main.className = 'wing';

site.onLang(() => {
  const page = site.page();
  if (!page) {
    document.title = `${site.name} · ${site.t(T.museum)}`;
    main.replaceChildren(
      el('div', { class: 'closed' },
        el('div', { class: 'frame' }, el('div', { class: 'frame-mat closed-mat' },
          el('p', { class: 'room-no' }, site.t(T.sideGallery)),
          el('h1', {}, site.t(T.notFound)),
          el('p', {}, site.t(T.notFoundText)))),
        el('a', { class: 'door', href: 'index.html' }, site.t(T.backHome))),
      colophon(site));
    return;
  }
  main.replaceChildren(
    wingHead(site, { no: site.t(T.sideGallery), title: site.t(page.label) }),
    ...blocks(site, page.id),
    colophon(site));
});
