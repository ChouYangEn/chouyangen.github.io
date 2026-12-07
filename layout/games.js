// Site layout — the games hub (games/index.html): every game and playground from the data (data/site.json play joined with the play
// projects in data/lab-projects.json; see core/games.js), each with its gameplay screenshot (the project's cover; the drawn preview when there
// is none yet), one line, how to play and a way in.
// games/index.html?game=<slug> is one game's intro: title, preview, the pitch, the controls and "Start playing". A game with its own title
// card is opened straight from the lists (its card is the intro); an external game opens only after a leave-the-site confirm.
// The page lives one folder down and sets <base href="../">, so every relative address resolves from the site root like on the other pages;
// in-page anchors (#main) are rewritten to this page's own address for the same reason.
// A game with a local scoreboard shows the visitor's personal best on its card, and a small board beside the intro (the player's name, best,
// today's best and the top runs; read-only from this browser's storage, see games/shared/scores.js). Nothing is shown before a first finished run.
import { loadSite } from '../core/site.js';
import { gamesOf, playTarget, introHref, readGame, externalHost, leaveText, openArgs, HUB } from '../core/games.js';
import { copy, el, linkAttrs, mountChrome, mountElevator, stage, reveal, footerStage, LOAD, keepTheme } from './chapters.js';
import { playArt } from './play-art.js';
import { upcomingSection } from './upcoming.js';
import { configOf, modesOf, readBest, formatScore, load, bestOf, todayOf, loadName, ago } from '../games/shared/scores.js';

const site = await loadSite(LOAD);
mountChrome(site, { pageId: 'games' });
mountElevator(site, []);
const main = document.getElementById('main');
const words = {
  title: { zh: '所有遊戲', en: 'All games' },
  lead: { zh: '這個網站上可以直接玩的小遊戲和小模擬器，都是自己寫的，沒有外部程式庫或素材。', en: 'Every small game and simulator you can play on this site, all written by hand with no libraries or external assets.' },
  games: { zh: '小遊戲', en: 'Games' },
  gamesLead: { zh: '打開就能玩，一局幾分鐘。', en: 'Open and play; a round takes a few minutes.' },
  playgrounds: { zh: '可以玩的筆記與模擬', en: 'Playgrounds' },
  playgroundsLead: { zh: '不是遊戲，是邊玩邊學的互動筆記和模擬器。', en: 'Not games: interactive notes and simulators I learn by playing with.' },
  controls: { zh: '怎麼玩', en: 'How to play' },
  start: { zh: '開始玩', en: 'Start playing' },
  about: { zh: '介紹', en: 'About this one' },
  back: { zh: '所有遊戲', en: 'All games' },
  external: { zh: '外部網站', en: 'External site' },
  notFound: { zh: '找不到這個遊戲。', en: 'This game is not here.' },
  count: { zh: '{n} 個', en: '{n}' },
  best: { zh: '你的最佳', en: 'Your best' },
  board: { zh: '你在這台裝置的紀錄', en: 'Your scores on this device' },
  player: { zh: '玩家', en: 'Player' },
  noName: { zh: '還沒取名字（在遊戲的計分板裡可以留）', en: 'No name yet (add one from the game\'s scores)' },
  today: { zh: '今日最佳', en: 'Best today' },
  top: { zh: '歷來前 3', en: 'Top 3 all-time' },
  boardNote: { zh: '只存在這個瀏覽器，別人看不到；日期以 UTC 計。', en: 'Kept in this browser only; nobody else sees it. Days follow UTC.' },
  shotAlt: { zh: '遊戲畫面截圖', en: 'gameplay screenshot' },
  kindGame: { zh: '小遊戲', en: 'Game' },
  kindPlay: { zh: '互動模擬', en: 'Playground' },
};
const t = (k, v) => site.t(k, v);
const games = gamesOf(site.play, site.projects);
const storage = (() => { try { return window.localStorage; } catch { return null; } })();   // a blocked frame throws on access

/** "Your best" from this browser's scoreboard, or nothing when the game has no board or no run yet. A game with modes (Sky Hop) shows
 * the best of each mode played, with the mode's name. */
function bestLine(g) {
  const lines = modesOf(g.id).map(m => {
    const config = configOf(m), best = readBest(storage, m);
    return best ? el('span', { class: 'game-best' }, el('span', { class: 'k' }, config.mode ? `${t(words.best)} · ${t(config.mode)}` : t(words.best)),
      el('span', { class: 'game-best-v' }, formatScore(config, best, site.lang))) : null;
  }).filter(Boolean);
  return lines.length ? lines : null;
}

/** The small board beside a game's intro: this browser's name, best, today's best and top 3, or nothing before a first run.
 * A game with modes gets the same rows for each mode played, under the mode's name. */
function boardTile(g) {
  const played = modesOf(g.id).map(m => ({ config: configOf(m), board: load(storage, m) })).filter(b => bestOf(b.board));
  if (!played.length) return null;
  const who = loadName(storage);
  const row = (k, v) => el('div', { class: 'game-board-row' }, el('span', { class: 'k' }, k), el('b', {}, v));
  const part = ({ config, board }) => {
    const best = bestOf(board), today = todayOf(board)[0], fmt = e => formatScore(config, e, site.lang);
    return [
      config.mode ? el('h3', { class: 'game-board-mode' }, t(config.mode)) : null,
      row(t(words.best), fmt(best)),
      today ? row(t(words.today), fmt(today)) : null,
      el('p', { class: 'k game-board-sub' }, t(words.top)),
      el('ol', { class: 'game-board-list' }, ...board.all.slice(0, 3).map(e => el('li', {}, el('b', {}, fmt(e)),
        el('span', { class: 'k' }, [e.n, ago(e.at, Date.now(), site.lang)].filter(Boolean).join(' · ')))))];
  };
  return el('section', { class: 'game-board', 'aria-labelledby': 'game-board-h' },
    el('h2', { class: 'game-board-h', id: 'game-board-h' }, t(words.board)),
    row(t(words.player), who || t(words.noName)),
    ...played.flatMap(part),
    el('p', { class: 'k game-board-note' }, t(words.boardNote)));
}

/** "Start playing": an external game asks first; a site game opens in the project viewer (Ctrl/middle click as a normal link). */
function startLink(g, cls = 'pill pill-dark') {
  if (g.external) {
    return el('a', { class: cls, href: g.url, rel: 'noopener noreferrer', target: '_blank', 'data-external': '', onclick: e => { e.preventDefault(); confirmLeave(g, e.currentTarget); } },
      t(words.start), el('span', { class: 'ext-mark' }));
  }
  return el('a', { class: cls, ...linkAttrs(site, g.project, { intro: false }) }, t(words.start));
}
/** The way in from a list: the intro view, or straight into a game that has its own title card. */
function enterLink(g, cls) {
  const where = playTarget(g);
  return where.intro ? el('a', { class: cls, href: where.href }, t(words.start)) : startLink(g, cls);
}

/** The gameplay still captured from the running game: the project's cover (assets/games/<id>.webp, made with Playwright), shown in a little
    browser frame. The same picture leads the game's tile on Works. A game without one yet shows its drawn preview instead. */
const shotOf = (g, title) => g.project.cover
  ? el('img', { src: g.project.cover, alt: `${title} — ${t(words.shotAlt)}`, loading: 'lazy', decoding: 'async', width: 1280, height: 800 })
  : el('span', { class: 'play-art' }, playArt(g.slot.icon, null));
/** The drawn icon cropped to a small square badge beside the title. */
function badge(icon) { const a = playArt(icon, null); a.setAttribute?.('preserveAspectRatio', 'xMidYMid slice'); return a; }
function card(g) {
  const s = g.slot, title = t(s.label), id = `game-${g.id}`;
  const host = g.external ? externalHost(g.url, location.origin) : s.url.replace(/\/$/, '');
  return el('article', { class: 't game-card', 'aria-labelledby': id, 'data-game': g.id },
    el('a', { class: 'game-shot', href: introHref(g.id), tabindex: '-1', 'aria-hidden': 'true' },
      el('span', { class: 'game-bar' }, el('i'), el('i'), el('i'), el('span', { class: 'game-url' }, host ?? '')),
      shotOf(g, title)),
    el('div', { class: 'game-body' },
      el('h3', { class: 'tt game-title', id }, el('span', { class: 'play-art game-badge', 'aria-hidden': 'true' }, badge(s.icon)),
        el('a', { href: introHref(g.id) }, title)),
      el('p', { class: 'p' }, t(g.project.summary)),
      el('p', { class: 'game-meta' }, el('span', { class: 'game-chip' }, t(g.kind === 'game' ? words.kindGame : words.kindPlay)),
        g.external ? el('span', { class: 'game-chip' }, t(words.external)) : null, bestLine(g)),
      el('div', { class: 'actions mt-auto' }, enterLink(g, 'pill pill-dark game-play'), el('a', { class: 'pill pill-soft pill-sm', href: introHref(g.id) }, t(words.about)))));
}

function listView() {
  const group = (kind, title, lead) => {
    const list = games.filter(g => g.kind === kind);
    return list.length ? [el('div', { class: 'sec-h', id: `games-${kind}` }, el('div', { class: 'stack' }, el('h2', { class: 'h-sec' }, t(title), ' ', el('span', { class: 'k' }, t(words.count, { n: list.length })))), el('span', { class: 'k' }, t(lead))),
      el('div', { class: 'c4 games-grid' }, ...list.map(card))] : [];
  };
  document.title = `${site.name} — ${t(words.title)}`;
  return [el('div', { class: 'grid', style: 'padding-top:24px' },
    el('section', { class: 't c4 intro-tile', 'aria-labelledby': 'games-h' },
      el('a', { class: 'k', href: 'gallery.html?category=play' }, '← ', t(copy.nav.gallery), ' · ', t(site.categories.find(c => c.id === 'play')?.label ?? copy.nav.gallery)),
      el('h1', { class: 'h-page', id: 'games-h' }, t(words.title)),
      el('p', { class: 'lead' }, t(words.lead))),
    ...group('game', words.games, words.gamesLead),
    ...group('playground', words.playgrounds, words.playgroundsLead),
    ...upcomingSection(site, { headingId: 'games-upcoming' }))];
}

function introView(g) {
  if (!g) {
    document.title = `${site.name} — ${t(words.title)}`;
    return [el('div', { class: 'grid', style: 'padding-top:24px' }, el('div', { class: 't c4 notfound' }, el('h1', { class: 'h-page' }, t(words.notFound)),
      el('p', {}, el('a', { class: 'pill pill-dark', href: HUB }, t(words.back)))))];
  }
  const s = g.slot, title = t(s.label);
  document.title = `${site.name} — ${title}`;
  return [el('div', { class: 'grid game-intro', style: 'padding-top:24px' },
    el('div', { class: 't c2 game-intro-art' }, el('span', { class: 'play-art' , 'aria-hidden': 'true' }, playArt(s.icon, null))),
    el('section', { class: 't c2 intro-tile', 'aria-labelledby': 'game-h' },
      el('a', { class: 'k', href: HUB }, '← ', t(words.back)),
      el('h1', { class: 'h-page', id: 'game-h' }, title),
      el('p', { class: 'lead' }, t(g.project.summary)),
      el('p', { class: 'game-controls' }, el('span', { class: 'k' }, t(words.controls)), el('span', {}, t(s.controls))),
      boardTile(g),
      el('div', { class: 'actions mt-auto' }, startLink(g, 'pill pill-dark pill-lg'),
        g.external ? el('span', { class: 'k' }, t(words.external), ' · ', externalHost(g.url, location.origin) ?? '') : null)),
    s.text ? el('section', { class: 't c4 game-text' }, el('p', { class: 'p' }, t(s.text))) : null)];
}

/* ---------- leaving for an external game: a modal <dialog> (the rest of the page is inert, so focus stays inside), Esc or "Stay" cancels ---------- */
let leaveDialog = null;
function confirmLeave(g, opener) {
  const host = externalHost(g.url, location.origin);
  if (!host) return;
  leaveDialog?.remove();
  const go = el('button', { class: 'pill pill-dark', type: 'button', 'data-go': '' }, leaveText('go', site.lang));
  const stay = el('button', { class: 'pill pill-soft', type: 'button', 'data-stay': '' }, leaveText('stay', site.lang));
  leaveDialog = el('dialog', { class: 'leave-dialog', 'aria-labelledby': 'leave-h', 'aria-describedby': 'leave-p' },
    el('h2', { class: 'tt', id: 'leave-h' }, leaveText('title', site.lang)),
    el('p', { class: 'p', id: 'leave-p' }, leaveText('body', site.lang, host)),
    el('div', { class: 'actions' }, stay, go));
  const done = () => { leaveDialog.close(); };
  stay.addEventListener('click', done);
  go.addEventListener('click', () => { done(); window.open(...openArgs(g.url)); });
  leaveDialog.addEventListener('close', () => { leaveDialog.remove(); leaveDialog = null; opener?.focus(); });
  document.body.append(leaveDialog);
  leaveDialog.showModal();
  stay.focus();   // the safe choice has the focus
}

/** <base href="../"> would send #anchors to the site root: point them at this page instead. */
function fixAnchors(root = document) {
  for (const a of root.querySelectorAll('a[href^="#"]')) a.setAttribute('href', location.pathname + location.search + a.getAttribute('href'));
}

function render() {
  const asked = readGame(location.search);
  const body = asked ? introView(games.find(g => g.id === asked)) : listView();
  main.replaceChildren(stage(2, { id: 'games-stage', plain: true, children: body }));
  document.querySelector('footer.lv')?.remove();
  main.after(footerStage(site));
  keepTheme(document);
  fixAnchors();
  reveal(document);
}
site.onLang(render);   // a shared ?view=<slug> link opens that game in the viewer: core does it, as on Works
