// Site layout — "your game activity" on the home page (the end of the Works stage): which small games this browser played lately, under
// which name, and its best per game. Everything comes from this browser's own scoreboards (games/shared/scores.js `activity`); there is
// no server, so the tile only ever shows the visitor's own runs and says so. Before a first run it invites a game instead.
// It repaints itself when a game in the project viewer (an iframe on the same site) saves a run: the browser sends a `storage` event.
import { gamesOf } from '../core/games.js';
import { activity, formatScore, ago, gameOf, KEY_PREFIX, NAME_KEY } from '../games/shared/scores.js';
import { el, linkAttrs, icons } from './chapters.js';
import { playArt } from './play-art.js';

const words = {
  title: { zh: '你的遊戲紀錄', en: 'Your game activity' },
  device: { zh: '只存在這個瀏覽器', en: 'This browser only' },
  recent: { zh: '最近玩的', en: 'Played lately' },
  bests: { zh: '各遊戲最佳', en: 'Your best per game' },
  all: { zh: '所有遊戲', en: 'All games' },
  empty: { zh: '還沒在這裡玩過小遊戲。玩一局，你最近玩的和最佳成績就會出現在這裡。', en: 'No games played here yet. Play a round and your latest runs and bests show up here.' },
  play: { zh: '挑一個小遊戲', en: 'Pick a game' },
  note: { zh: '紀錄和名字只存在你的瀏覽器，不會傳到任何地方；別人的紀錄這裡看不到，你的別人也看不到。', en: 'Scores and your name stay in your browser and are never sent anywhere: you cannot see other people\'s runs here, and they cannot see yours.' },
  daily: { zh: '每日關卡', en: 'daily' },
};

const storage = () => { try { return window.localStorage; } catch { return null; } };   // a blocked frame throws on access

/** The tile (a full-width row of the Works grid). `now` is only there for tests and screenshots. */
export function playActivityTile(site, now = Date.now()) {
  const t = (k, v) => site.t(k, v);
  const games = new Map(gamesOf(site.play, site.projects).map(g => [g.id, g]));
  const { recent, bests } = activity(storage(), 4);
  const head = el('div', { class: 'row between' },
    el('div', { class: 'col gap-6' }, el('b', { class: 'tt' }, t(words.title)), el('span', { class: 'k' }, t(words.device))),
    el('a', { class: 'pill pill-line pill-sm', href: 'games/' }, t(words.all), icons.arrow()));
  if (!recent.length && !bests.length) {
    return el('div', { class: 't c4 play-activity is-empty', 'data-play-activity': '' }, head,
      el('p', { class: 'p' }, t(words.empty)),
      el('div', { class: 'actions' }, el('a', { class: 'pill pill-dark', href: 'games/' }, t(words.play), icons.arrow())),
      el('p', { class: 'k play-note' }, t(words.note)));
  }
  // a game with several boards (Sky Hop's two modes) lists each board under the game, with the mode's name after it
  const name = (slug, config) => { const g = games.get(gameOf(slug)); return [g ? t(g.slot.label) : slug, config?.mode ? t(config.mode) : ''].filter(Boolean).join(' · '); };
  const art = slug => {
    const g = games.get(gameOf(slug)), a = g ? playArt(g.slot.icon, null) : null;
    a?.setAttribute?.('preserveAspectRatio', 'xMidYMid slice');
    return el('span', { class: 'play-art pa-badge', 'aria-hidden': 'true' }, a);
  };
  const open = (slug, ...kids) => {
    const g = games.get(gameOf(slug));
    return g ? el('a', { class: 'li', ...linkAttrs(site, g.project) }, ...kids) : el('div', { class: 'li' }, ...kids);
  };
  const recentRows = recent.map(({ slug, config, entry }) => open(slug, art(slug),
    el('span', { class: 'grow' }, el('b', {}, name(slug, config)),
      el('span', { class: 'k' }, [entry.n, formatScore(config, entry, site.lang), entry.daily ? t(words.daily) : ''].filter(Boolean).join(' · '))),
    el('span', { class: 'k when' }, ago(entry.at, now, site.lang))));
  const bestRows = bests.map(({ slug, config, entry }) => open(slug, art(slug),
    el('span', { class: 'grow' }, el('b', {}, name(slug, config)), entry.n ? el('span', { class: 'k' }, entry.n) : null),
    el('span', { class: 'play-best' }, formatScore(config, entry, site.lang))));
  return el('div', { class: 't c4 play-activity', 'data-play-activity': '' }, head,
    el('div', { class: 'play-cols' },
      el('div', {}, el('p', { class: 'k play-sub' }, t(words.recent)), el('div', { class: 'list' }, recentRows)),
      el('div', {}, el('p', { class: 'k play-sub' }, t(words.bests)), el('div', { class: 'list' }, bestRows))),
    el('p', { class: 'k play-note' }, t(words.note)));
}

/** Repaint the tile in place when a game (in the viewer frame or another tab) saves a run or a name. */
export function keepPlayActivity(site) {
  addEventListener('storage', e => {
    if (e.key !== null && !e.key.startsWith(KEY_PREFIX) && e.key !== NAME_KEY) return;
    const old = document.querySelector('[data-play-activity]');
    if (!old) return;
    const fresh = playActivityTile(site);
    fresh.classList.add('is-in', 'is-done');   // already on screen: no second entrance animation
    fresh.dataset.seen = '1';
    old.replaceWith(fresh);
  });
}
