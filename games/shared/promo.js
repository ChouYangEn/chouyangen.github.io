// A small "more from the maker" layer that every game and playground loads (no libraries, no innerHTML, no network requests):
// - a round menu button in one corner (data-corner="tl|tr|bl|br" on the script tag, default "tr"; data-x / data-y move it that many
//   pixels further in, past the game's own buttons) that opens a small panel with
//   one link, "More games", to the games hub (deliberately not to the maker's home page: "back to the site" from a game lands on the hub);
// - the same link appended once to every element marked data-promo (each game marks its pause and end/score cards).
// The button hides while one of those cards is showing, and opening the panel sends the page a blur event, so games that pause when the
// window loses focus pause politely. Pointer and touch events on the layer stop here, and so do keys inside the open panel; on the
// button and the card links only Enter, Space and Esc stop, so the game's own keys keep working when the button has the focus.
// On the site itself (or a local preview) the links are relative to the site and open in the top window (the site shows games in a frame);
// anywhere else, for example a game portal, they point at https://chouyangen.github.io/games/ and open in a new tab.
// Other shared layers can add a button to the panel with addMenuItem (the scoreboard adds "Scores"); importing this file from them gives the
// same module instance as the page's own <script> tag, so there is still only one corner button.
// Include it with <script type="module" src="../shared/promo.js"></script> (playground/<name>/ uses ../../games/shared/promo.js).
// It also brings touch-lock.js, the phone layer that keeps the page from being pulled, scrolled or zoomed while playing, and inapp.js, the
// notice that asks players inside LINE, Messenger, Instagram and other in-app browsers to open the game in their real browser.

import './touch-lock.js';
import './inapp.js';

export const HOME = 'https://chouyangen.github.io/';
const LOCAL = ['127.0.0.1', 'localhost'];

export const words = {
  menu: { zh: '更多小遊戲', en: 'More games' },
  heading: { zh: '喜歡這個小遊戲嗎？', en: 'Enjoying this one?' },
  games: { zh: '更多小遊戲', en: 'More games' },
  close: { zh: '關閉', en: 'Close' },
};

/** The site root these links point at: next to this script on the site or a local preview, the public site anywhere else. */
export function siteRoot(pageHref, scriptHref) {
  const page = new URL(pageHref);
  const onSite = page.origin === new URL(HOME).origin || LOCAL.includes(page.hostname);
  return onSite ? new URL('../../', scriptHref).href : HOME;
}
/** The one destination, as an absolute address: the games hub. */
export const links = root => ({ games: new URL('games/', root).href });
/** Where a link opens: the top window on the site (games run inside the site's viewer frame), a new tab on any other site. */
export const targetFor = (root, pageHref) => (new URL(root).origin === new URL(pageHref).origin ? '_top' : '_blank');
/** zh or en: ?lang= first, then the site's saved choice, then the browser language. */
export function pickLang(search, saved, browser) {
  const asked = new URLSearchParams(search).get('lang');
  if (asked === 'zh' || asked === 'en') return asked;
  if (saved === 'zh' || saved === 'en') return saved;
  return /^zh\b/i.test(browser ?? '') ? 'zh' : 'en';
}

/* extra panel buttons from other layers: { label: () => string, onSelect: () => void }; added now if the panel exists, else when it mounts */
const extras = [];
let addExtra = null;
export function addMenuItem(item) {
  if (!item || typeof item.label !== 'function' || typeof item.onSelect !== 'function') return;
  extras.push(item);
  addExtra?.(item);
}

const CSS = `
.gp-btn{position:fixed;z-index:2147483000;width:38px;height:38px;border-radius:50%;border:0;padding:0;cursor:pointer;
  background:rgba(18,20,26,.55);color:#fff;font:700 20px/38px system-ui,sans-serif;text-align:center;box-shadow:0 2px 10px rgba(0,0,0,.25);
  -webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);touch-action:manipulation}
.gp-btn:hover{background:rgba(18,20,26,.75)}
.gp-btn[hidden],.gp-panel[hidden]{display:none}
.gp-panel{position:fixed;z-index:2147483001;width:min(240px,calc(100vw - 20px));box-sizing:border-box;padding:14px;border-radius:14px;
  background:rgba(18,20,26,.94);color:#fff;font:500 14px/1.35 system-ui,sans-serif;box-shadow:0 8px 30px rgba(0,0,0,.35)}
.gp-panel p{margin:0 28px 10px 0;font-weight:700}
.gp-panel a,.gp-item{display:block;width:100%;box-sizing:border-box;margin-top:8px;padding:9px 12px;border:0;border-radius:10px;background:rgba(255,255,255,.12);
  color:#fff;text-decoration:none;text-align:left;font:inherit;cursor:pointer}
.gp-panel a:hover,.gp-item:hover{background:rgba(255,255,255,.22)}
.gp-x{position:absolute;top:8px;right:8px;width:28px;height:28px;border:0;border-radius:50%;background:transparent;color:#fff;font:400 20px/28px system-ui;cursor:pointer}
.gp-row{display:flex;flex-wrap:wrap;gap:8px;justify-content:center;margin-top:14px;font:600 13px/1.2 system-ui,sans-serif}
.gp-row a{color:inherit;text-decoration:none;border:1.5px solid currentColor;border-radius:999px;padding:7px 12px;opacity:.85}
.gp-row a:hover{opacity:1}
.gp-btn:focus-visible,.gp-panel a:focus-visible,.gp-item:focus-visible,.gp-x:focus-visible,.gp-row a:focus-visible{outline:3px solid #ffd166;outline-offset:2px}
`;
const POINTER = ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'touchstart', 'touchend', 'click', 'dblclick', 'wheel', 'contextmenu'];
const KEYS = ['keydown', 'keyup', 'keypress'];
/** Keys that operate a focused button or link; on the button and the card links only these stop, so the game's own keys still reach it. */
export const ownKey = key => key === 'Enter' || key === ' ' || key === 'Spacebar' || key === 'Escape';

function mount() {
  const script = document.querySelector('script[src*="shared/promo.js"]');
  const corner = ['tl', 'tr', 'bl', 'br'].includes(script?.dataset.corner) ? script.dataset.corner : 'tr';
  const dx = Math.max(0, Number(script?.dataset.x) || 0), dy = Math.max(0, Number(script?.dataset.y) || 0);
  const v = corner[0] === 't' ? 'top' : 'bottom', h = corner[1] === 'l' ? 'left' : 'right';
  const place = (node, down) => {
    node.style[v] = `calc(${10 + dy + down}px + env(safe-area-inset-${v}))`;
    node.style[h] = `calc(${10 + dx}px + env(safe-area-inset-${h}))`;
  };
  const root = siteRoot(location.href, import.meta.url);
  const to = links(root), target = targetFor(root, location.href);
  let saved = null;
  try { saved = localStorage.getItem('site-lang'); } catch { /* storage blocked: fall back to the browser language */ }
  const lang = pickLang(location.search, saved, navigator.language);
  const t = key => words[key][lang];
  const make = (tag, attrs = {}, text = '') => {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    if (text) node.textContent = text;
    return node;
  };
  const link = (key, extra = {}) => make('a', { href: to[key], target, ...(target === '_blank' ? { rel: 'noopener noreferrer' } : {}), ...extra }, t(key));
  // pointer and touch never reach the game; keys: all of them inside the open panel, only the activation keys on the button and card links
  const isolate = (node, allKeys = false) => {
    for (const type of POINTER) node.addEventListener(type, e => e.stopPropagation());
    for (const type of KEYS) node.addEventListener(type, e => { if (allKeys || ownKey(e.key)) e.stopPropagation(); });
    return node;
  };

  const style = make('style');
  style.textContent = CSS;
  document.head.append(style);

  // the corner button and its panel
  const button = isolate(make('button', { type: 'button', class: 'gp-btn', 'aria-label': t('menu'), title: t('menu'), 'aria-expanded': 'false', 'aria-controls': 'gp-panel' }, '⋯'));
  const close = make('button', { type: 'button', class: 'gp-x', 'aria-label': t('close') }, '×');
  const panel = isolate(make('div', { id: 'gp-panel', class: 'gp-panel', role: 'group', 'aria-label': t('menu'), hidden: '' }), true);
  panel.append(make('p', {}, t('heading')), link('games'), close);
  place(button, 0);
  place(panel, 46);
  const open = show => {
    panel.hidden = !show;
    button.setAttribute('aria-expanded', String(show));
    if (show) {
      for (const [node, item] of extraButtons) node.textContent = item.label();   // the game may have switched language since
      dispatchEvent(new Event('blur')); panel.querySelector('a').focus();
    }
  };
  const extraButtons = [];
  addExtra = item => {
    const node = make('button', { type: 'button', class: 'gp-item' }, item.label());
    node.addEventListener('click', () => { open(false); item.onSelect(); });
    extraButtons.push([node, item]);
    panel.insertBefore(node, close);
  };
  for (const item of extras) addExtra(item);
  button.addEventListener('click', () => open(panel.hidden));
  close.addEventListener('click', () => { open(false); button.focus(); });
  panel.addEventListener('keydown', e => { if (e.key === 'Escape') { open(false); button.focus(); } });
  document.addEventListener('pointerdown', e => { if (!panel.hidden && !panel.contains(e.target) && e.target !== button) open(false); });
  document.body.append(button, panel);

  // the links on the game's own pause and end cards
  const cards = [...document.querySelectorAll('[data-promo]')];
  for (const card of cards) {
    const row = isolate(make('div', { class: 'gp-row', role: 'group', 'aria-label': t('menu') }));
    row.append(link('games'));
    card.append(row);
  }
  // hide the corner button while one of those cards is on screen (cheap check, twice a second)
  const showing = el => {
    if (!el.getClientRects().length) return false;
    for (let n = el; n && n !== document.body; n = n.parentElement) {
      const cs = getComputedStyle(n);
      if (cs.visibility === 'hidden' || Number(cs.opacity) < 0.05) return false;
    }
    return true;
  };
  if (cards.length) setInterval(() => {
    const covered = cards.some(showing);
    if (covered && !panel.hidden) open(false);
    button.hidden = covered;
  }, 500);
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount, { once: true }); else mount();
}
