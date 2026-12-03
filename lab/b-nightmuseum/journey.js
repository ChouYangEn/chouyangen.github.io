// Journey: a room of empty frames, each waiting for its picture.
import { loadSite, el } from '../../core/site.js';
import { T, shell, blocks, colophon, wingHead } from './museum.js';

const site = await loadSite();
const main = shell(site, 'journey');
main.className = 'wing';

site.onLang(() => {
  const page = site.page('journey');
  main.replaceChildren(
    wingHead(site, { no: site.t(T.journeyTitle), title: site.t(page?.label ?? { zh: '經歷', en: 'Journey' }), text: site.t(T.journeyText) }),
    // 依 tracks 分組（學歷、經歷、比賽），每組一面牆；沒有內容的照舊是空框。
    ...site.journeyGroups.filter(g => g.entries.length).flatMap(({ track, entries }) => [
      el('div', { class: 'wing-head' }, el('p', { class: 'room-no' }, site.t(track.label))),
      el('div', { class: 'awaiting' }, entries.map((entry, i) => {
        const empty = !entry.summary;
        const when = site.period(entry);
        return el('article', { class: `await${empty ? ' is-empty' : ''}`, style: `--rot:${(i % 2 ? 1 : -1) * 0.6}deg` },
          el('div', { class: 'frame' }, el('div', { class: 'frame-mat await-mat' },
            empty
              ? el('p', { class: 'await-note' }, site.t(T.awaiting))
              : el('p', { class: 'await-text' }, site.t(entry.summary)))),
          el('div', { class: 'plaque await-plaque' },
            el('h2', { class: 'plaque-title' }, site.t(entry.title)),
            el('p', { class: 'plaque-meta' }, [entry.org && site.t(entry.org), when].filter(Boolean).join(' · ') || site.t('todo')),
            el('p', { class: 'plaque-small' }, el('span', {}, site.t(empty ? T.acquisitionPending : T.thisWing)))));
      }))]),
    ...blocks(site, 'journey'),
    colophon(site, T.guardHome));
});
