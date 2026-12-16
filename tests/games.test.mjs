import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { gamesOf, playTarget, introHref, readGame, externalHost, isExternalUrl, leaveText, openArgs, HUB } from '../core/games.js';
import { siteRoot, links, targetFor, pickLang, ownKey, HOME } from '../games/shared/promo.js';
import { brokenLinks } from '../tools/content.mjs';

const root = new URL('../', import.meta.url);
const json = path => JSON.parse(readFileSync(new URL(path, root), 'utf8'));
const site = json('data/site.json'), { projects } = json('data/lab-projects.json');

test('the hub lists every live play slot with its project, games and playgrounds apart', () => {
  const games = gamesOf(site.play, projects);
  assert.deepEqual(games.map(g => g.id), site.play.filter(s => s.url && !s.placeholder).map(s => s.id), 'in the order of the play slots');
  assert.ok(games.every(g => ['play', 'sim'].includes(g.project.category) && g.project.slug === g.id));
  assert.deepEqual(games.filter(g => g.kind === 'playground').map(g => g.id), ['4d-slicer', 'balance-bot', 'robot-arm']);
  assert.ok(games.every(g => !g.external));
  // placeholders and slots without a project are left out
  assert.deepEqual(gamesOf([{ id: 'x', url: 'games/x/' }, { id: 'sky-hop', url: null, placeholder: true }], projects), []);
  assert.deepEqual(gamesOf(null, null), []);
});

test('a game\'s gameplay screenshot is its cover: one picture for the hub card and the Works tile', () => {
  const play = projects.filter(p => ['play', 'sim'].includes(p.category));   // games and simulators both have a hub card
  // every still in assets/games/ belongs to the play project of the same name, and that project names it as its cover
  for (const file of readdirSync(new URL('assets/games/', root))) {
    const p = play.find(x => `${x.slug}.webp` === file);
    assert.ok(p, `assets/games/${file}: no play project with this slug`);
    assert.equal(p.cover, `assets/games/${file}`, `${p.slug}: cover should be its screenshot`);
  }
  // a cover is optional (a new game may not have one yet: the hub then shows the drawn preview), but when written the file is there
  for (const p of play) if (p.cover) assert.ok(existsSync(new URL(p.cover, root)), `${p.slug}: ${p.cover} is missing`);
  // the layouts read the picture from the data, not from a path they make up
  const hub = readFileSync(new URL('layout/games.js', root), 'utf8');
  assert.match(hub, /g\.project\.cover/);
  assert.doesNotMatch(hub, /assets\/games\/\$\{/);
});

test('Works lists each game once: no second games section, one link to the hub', () => {
  const works = readFileSync(new URL('layout/gallery.js', root), 'utf8');
  assert.doesNotMatch(works, /site\.play\b|play-slot|playArt/, 'the play slots (data/site.json play) are the hub\'s; Works draws the play projects as tiles');
  assert.match(works, /import \{ HUB \} from '\.\.\/core\/games\.js'/);
  assert.doesNotMatch(readFileSync(new URL('layout/games.js', root), 'utf8'), /gallery\.html#play/, 'the old anchor of the play area is gone');
});

test('play goes to the intro unless the game has its own title card; external games always get the intro', () => {
  const games = gamesOf(site.play, projects);
  const own = games.filter(g => g.titleCard).map(g => g.id);
  assert.deepEqual(own, ['sky-hop', 'tiny-drive', 'paper-boat', 'snack-train', 'catch-star', 'sprout-crew', 'castle-clash', 'egg-kitchen', 'nest-escape', 'castle-realm']);
  assert.deepEqual(playTarget(games.find(g => g.id === 'sky-hop')), { intro: false });
  assert.deepEqual(playTarget(games.find(g => g.id === 'robot-arm')), { intro: true, href: 'games/?game=robot-arm' });
  const ext = gamesOf([{ id: 'far', url: 'https://games.example/far/', titleCard: true }], [{ slug: 'far', category: 'play', type: 'game', url: 'https://games.example/far/' }]);
  assert.equal(ext[0].external, true);
  assert.equal(ext[0].titleCard, false, 'an external game never skips the intro');
  assert.deepEqual(playTarget(ext[0]), { intro: true, href: introHref('far') });
  assert.deepEqual(playTarget(undefined), { intro: false });
});

test('the intro address round-trips and refuses odd slugs', () => {
  assert.equal(HUB, 'games/');
  assert.equal(readGame(new URL(introHref('4d-slicer'), 'https://x.test/').search), '4d-slicer');
  assert.equal(readGame('?game=Bad%20One'), null);
  assert.equal(readGame('?game=../x'), null);
  assert.equal(readGame(''), null);
});

test('leaving for an external game: https only, the host is named, the new tab cannot reach back', () => {
  assert.equal(isExternalUrl('https://games.example/a'), true);
  for (const url of ['http://games.example/a', 'javascript:alert(1)', '//games.example/a', 'games/sky-hop/', 'https://', null]) assert.equal(isExternalUrl(url), false, String(url));
  assert.equal(externalHost('https://games.example:8443/a?b', 'https://chouyangen.github.io'), 'games.example:8443');
  assert.equal(externalHost('https://chouyangen.github.io/games/', 'https://chouyangen.github.io'), null, 'the same site is not external');
  assert.equal(externalHost('http://games.example/', 'https://chouyangen.github.io'), null);
  assert.equal(leaveText('body', 'en', 'games.example'), 'You\'re about to leave for an external site: games.example. Continue?');
  assert.equal(leaveText('body', 'zh', 'games.example'), '你即將前往外部網站：games.example。要繼續嗎？');
  assert.equal(leaveText('go', 'fr'), '繼續前往', 'unknown languages fall back to Chinese');
  assert.deepEqual(openArgs('https://games.example/a'), ['https://games.example/a', '_blank', 'noopener,noreferrer']);
});

test('promo links: relative on the site and local previews, the public site anywhere else', () => {
  const script = 'http://127.0.0.1:8000/games/shared/promo.js';
  assert.equal(siteRoot('http://127.0.0.1:8000/games/sky-hop/', script), 'http://127.0.0.1:8000/');
  assert.equal(siteRoot('https://chouyangen.github.io/playground/robot-arm/', 'https://chouyangen.github.io/games/shared/promo.js'), 'https://chouyangen.github.io/');
  assert.equal(siteRoot('https://portal.example/play/sky-hop/', 'https://portal.example/play/shared/promo.js'), HOME);
  assert.deepEqual(links(HOME), { games: 'https://chouyangen.github.io/games/' });
  assert.equal(targetFor('http://127.0.0.1:8000/', 'http://127.0.0.1:8000/games/sky-hop/'), '_top', 'on the site the links leave the viewer frame');
  assert.equal(targetFor(HOME, 'https://portal.example/play/'), '_blank');
  assert.equal(pickLang('?lang=en', 'zh', 'zh-TW'), 'en');
  assert.equal(pickLang('', 'zh', 'en-US'), 'zh');
  assert.equal(pickLang('', null, 'zh-TW'), 'zh');
  assert.equal(pickLang('?lang=xx', 'xx', 'de'), 'en');
  // on the corner button only the keys that operate it stop; the game's own keys pass
  for (const key of ['Enter', ' ', 'Escape']) assert.equal(ownKey(key), true, key);
  for (const key of ['w', 'p', 'ArrowLeft', 'Shift', 'm']) assert.equal(ownKey(key), false, key);
});

test('every game and playground loads the promo layer; pause and end cards carry data-promo', () => {
  for (const g of gamesOf(site.play, projects)) {
    const file = new URL(`${g.url}index.html`, root);
    const html = readFileSync(file, 'utf8');
    const tag = html.match(/<script type="module" src="([^"]*shared\/promo\.js)"[^>]*><\/script>/);
    assert.ok(tag, `${g.id} includes promo.js`);
    assert.ok(existsSync(new URL(tag[1], file)), `${g.id}: ${tag[1]} resolves`);
  }
  const marked = { 'games/paper-boat/': 2, 'games/sky-hop/': 2, 'games/snack-train/': 2, 'games/sprout-crew/': 2, 'games/tiny-drive/': 1, 'playground/crazy-game/': 2, 'games/castle-clash/': 2, 'games/nest-escape/': 2, 'games/castle-realm/': 2 };
  for (const [dir, n] of Object.entries(marked)) assert.equal(readFileSync(new URL(`${dir}index.html`, root), 'utf8').match(/\sdata-promo[\s>]/g)?.length, n, dir);
  const promo = readFileSync(new URL('games/shared/promo.js', root), 'utf8').replace(/^\s*\/\/.*$/gm, '');   // code only, not the comments
  assert.doesNotMatch(promo, /innerHTML|insertAdjacentHTML|eval\(|fetch\(/, 'no HTML strings, no network');
});

test('broken-link check honours a relative <base href>', () => {
  const html = '<base href="../"><link rel="stylesheet" href="layout/chapters.css"><a href="gallery.html">x</a><a href="nope.html">y</a>';
  assert.deepEqual(brokenLinks(html, 'games/index.html'), ['nope.html']);
  assert.deepEqual(brokenLinks(readFileSync(new URL('games/index.html', root), 'utf8'), 'games/index.html'), []);
});

test('upcoming games: locked by default, a cover only with reveal, a stable pattern per id', async () => {
  const { upcomingOf, lockSvg, UPCOMING_STATUS } = await import('../core/games.js');
  const list = upcomingOf(site.upcoming);
  assert.ok(list.length >= 1);
  assert.ok(list.every(u => u.cover === null), 'nothing is revealed yet');
  assert.ok(list.every(u => UPCOMING_STATUS.includes(u.status)));
  assert.ok(list.every(u => !projects.some(p => p.slug === u.id)), 'an upcoming game is not also a work');
  const [hidden, shown] = upcomingOf([{ id: 'a', title: { zh: 'A', en: 'A' }, cover: 'x.png', reveal: false }, { id: 'b', title: { zh: 'B', en: 'B' }, cover: 'x.png', reveal: true }]);
  assert.equal(hidden.cover, null);
  assert.equal(shown.cover, 'x.png');
  assert.deepEqual(upcomingOf([{ id: 'Bad Id', title: {} }, null]), []);
  assert.equal(lockSvg('ninja'), lockSvg('ninja'));
  assert.notEqual(lockSvg('ninja'), lockSvg('aracsabie'));
  assert.ok(!/<img|https?:\/\/(?!www\.w3\.org)/.test(lockSvg('ninja')), 'only drawn shapes');
});

test('check-site guards the upcoming list', async () => {
  const { validate } = await import('../tools/content.mjs');
  const root = new URL('../', import.meta.url).pathname;
  const data = json('data/lab-projects.json');
  const ok = { id: 'zz-next', title: { zh: '甲', en: 'A' }, pitch: { zh: '甲', en: 'A' }, genre: null, status: 'coming-soon', target: null, reveal: false, cover: null };
  const errs = u => validate({ ...site, upcoming: [u] }, data, root).filter(e => e.startsWith('即將推出'));
  assert.deepEqual(errs(ok), []);
  assert.equal(errs({ ...ok, reveal: true }).length, 1, 'reveal needs a cover');
  assert.equal(errs({ ...ok, status: 'soon' }).length, 1);
  assert.equal(errs({ ...ok, id: 'sky-hop' }).length, 1, 'already a work');
  assert.equal(errs({ ...ok, extra: 1 }).length, 1);
  assert.equal(errs({ ...ok, cover: 'assets/nope.png' }).length, 1);
});
