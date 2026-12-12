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
  const byId = new Map((Array.isArray(projects) ? projects : []).filter(p => ['play', 'sim'].includes(p?.category)).map(p => [p.slug, p]));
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

/* ---------- upcoming games (data/site.json upcoming; see core/README.md「即將推出的遊戲」) ---------- */
/** The status words an upcoming game may have. */
export const UPCOMING_STATUS = ['in-development', 'coming-soon'];
export const upcomingWords = {
  title: { zh: '即將推出', en: 'Coming soon' },
  lead: { zh: '還在做的遊戲。先寫名字和一句話，畫面等做好了再給你看。', en: 'Games still in the works. Names and a line for now; the screens come when they are ready.' },
  badge: { zh: '即將推出', en: 'Coming soon' },
  'in-development': { zh: '開發中', en: 'In development' },
  'coming-soon': { zh: '即將推出', en: 'Coming soon' },
  locked: { zh: '畫面尚未公開', en: 'Screens not shown yet' },
  coverAlt: { zh: '封面', en: 'cover' },
};
/**
 * The upcoming games (or works) in data order: { id, title, pitch, genre, status, target, cover, coverTodo } where cover is the image address only when the
 * entry says reveal: true and has a cover; otherwise null and the card draws the locked pattern. Entries without an id or title are left out.
 */
export function upcomingOf(list) {
  return (Array.isArray(list) ? list : []).filter(u => u && SLUG.test(u.id ?? '') && u.title).map(u => ({
    id: u.id, title: u.title, pitch: u.pitch ?? null, genre: u.genre ?? null,
    status: UPCOMING_STATUS.includes(u.status) ? u.status : 'in-development',
    target: typeof u.target === 'string' && u.target ? u.target : null,
    cover: u.reveal === true && typeof u.cover === 'string' && u.cover ? u.cover : null,
    coverTodo: u.coverTodo === true,
  }));
}
/** A small 32-bit FNV-1a hash: the same id always draws the same pattern. */
function hash(s) { let h = 0x811c9dc5; for (const c of String(s)) { h ^= c.codePointAt(0); h = Math.imul(h, 0x01000193) >>> 0; } return h; }
/**
 * The locked cover as SVG markup (deterministic per id): a grid of rounded tiles, some lit, with a padlock in the middle.
 * Colours are the theme's own tokens (--soft, --line, --acc, --ink), so every theme applies. No gameplay is shown.
 */
export function lockSvg(id) {
  let h = hash(id); const next = () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; h >>>= 0; return h; };
  const cols = 10, rows = 6, size = 16, gap = 4, cells = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const v = next() % 10, x = c * (size + gap) + 2, y = r * (size + gap) + 2;
    const fill = v < 2 ? 'var(--acc)' : v < 5 ? 'var(--line)' : 'none';
    if (fill !== 'none') cells.push(`<rect x="${x}" y="${y}" width="${size}" height="${size}" rx="4" fill="${fill}" opacity="${v < 2 ? 0.55 : 0.9}"/>`);
  }
  return `<svg viewBox="0 0 200 120" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">`
    + `<rect width="200" height="120" fill="var(--soft)"/>${cells.join('')}`
    + `<g transform="translate(100 60)"><circle r="26" fill="var(--tile)" stroke="var(--line)" stroke-width="2"/>`
    + `<path d="M-8 -3 v-6 a8 8 0 0 1 16 0 v6" fill="none" stroke="var(--ink)" stroke-width="3" stroke-linecap="round"/>`
    + `<rect x="-12" y="-3" width="24" height="17" rx="4" fill="var(--ink)"/><circle cy="5" r="2.6" fill="var(--tile)"/></g></svg>`;
}
