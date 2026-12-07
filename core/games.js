// Games and playgrounds: the pure logic behind the games hub (games/index.html), the game tiles on Works and the links to each game.
// No DOM, so `node --test` covers it. A game is a project in data/lab-projects.json with category play plus a slot in data/site.json play
// with the same id (see core/README.md, "加一個遊戲").

/** The hub page, relative to the site root (pages in the root link to it as is; the hub itself sets <base href="../">). */
export const HUB = 'games/';
const SLUG = /^[a-z0-9][a-z0-9-]*$/;

/** True for an absolute https:// address on another site; only these may be external games. */
export const isExternalUrl = url => typeof url === 'string' && /^https:\/\/[^/?#\s]+/i.test(url);

/**
 * Every live game in the order of the play slots: { id, slot, project, url, external, kind, titleCard }.
 * kind is 'game' (project type game) or 'playground' (anything else, e.g. a simulator or learning notes).
 * Slots that are placeholders or have no project with the same id are left out.
 */
export function gamesOf(play, projects) {
  const list = Array.isArray(play) ? play : [];
  const byId = new Map((Array.isArray(projects) ? projects : []).filter(p => p?.category === 'play').map(p => [p.slug, p]));
  return list.filter(s => s && s.url && !s.placeholder && byId.has(s.id)).map(slot => {
    const project = byId.get(slot.id);
    const external = isExternalUrl(slot.url);
    return { id: slot.id, slot, project, url: slot.url, external, kind: project.type === 'game' ? 'game' : 'playground', titleCard: !external && slot.titleCard === true };
  });
}

/** The intro view of one game on the hub. */
export const introHref = id => `${HUB}?game=${encodeURIComponent(id)}`;
/** Which game the hub was asked to introduce (?game=<slug>), or null. */
export function readGame(search) {
  const id = new URLSearchParams(search).get('game');
  return id && SLUG.test(id) ? id : null;
}

/**
 * Where "play" goes from Works and the hub: a game with its own title card (title, controls, a start button) opens straight away,
 * because that card already is its intro; every other game, and every external game, goes to the hub's intro view first.
 * Returns { intro: true, href } or { intro: false } (then the caller opens the game itself, e.g. in the project viewer).
 */
export function playTarget(game) {
  if (!game) return { intro: false };
  return game.titleCard ? { intro: false } : { intro: true, href: introHref(game.id) };
}

/** The host name to show before leaving for an external game, or null when the address is not an external https:// one. */
export function externalHost(url, origin = '') {
  if (!isExternalUrl(url)) return null;
  try {
    const u = new URL(url);
    return u.origin === origin ? null : u.host;
  } catch { return null; }
}

/** The words of the leave-the-site dialog. */
export const leaveWords = {
  title: { zh: '要離開這個網站了', en: 'Leaving this site' },
  body: { zh: '你即將前往外部網站：{host}。要繼續嗎？', en: 'You\'re about to leave for an external site: {host}. Continue?' },
  go: { zh: '繼續前往', en: 'Continue' },
  stay: { zh: '留在這裡', en: 'Stay here' },
};
/** One line of the dialog in a language, with the host filled in. */
export const leaveText = (key, lang, host = '') => (leaveWords[key]?.[lang === 'en' ? 'en' : 'zh'] ?? '').replace('{host}', host);
/** window.open arguments for an external game after the visitor confirmed: a new tab that cannot reach back to this page. */
export const openArgs = url => [url, '_blank', 'noopener,noreferrer'];
