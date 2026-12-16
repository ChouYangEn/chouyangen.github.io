// "Open this in your browser": a small notice for players who opened a game inside a chat or social app's built-in browser
// (LINE, Messenger, Facebook, Instagram, Threads, Telegram, WeChat, KakaoTalk, TikTok, other Android WebViews). Those browsers let a drag on
// the joystick pull the page or the whole sheet down, sometimes closing it, and touch-lock.js cannot always stop them.
// Every game and playground gets it through promo.js; the games hub (games/index.html) loads it with its own <script type="module">.
// No libraries, no innerHTML, no network requests. Normal browsers and computers never see it; "Got it" hides it for DISMISS_DAYS.
//
// The best way out differs by app (all built from the page's own address):
//   LINE (iOS and Android)   the same address with ?openExternalBrowser=1: LINE then opens it in the phone's default browser itself
//   KakaoTalk                kakaotalk://web/openExternal?url=…
//   other apps on Android    an intent:// link to Chrome, falling back to the same address if Chrome is missing
//   other apps on iOS        x-safari-https://… (Safari's own scheme, iOS 17 and later; apps may block it, so it is offered as "try"),
//                            plus the menu steps and a "Copy link" button, which always work
// Detection reads the user agent only, plus one hint: Telegram's in-app browser defines window.TelegramWebviewProxy. Known limits:
// Telegram on iOS opens links in Safari's own view by default (it is Safari: nothing to detect, nothing to warn about); apps that copy a
// normal browser's user agent cannot be told apart. The decisions are pure functions, tested in tests/inapp.test.mjs.

export const DISMISS_KEY = 'games.inapp.dismissed';
export const DISMISS_DAYS = 30;

const APPS = [
  // order matters: Messenger before Facebook, Threads before Instagram (their agents can carry the other's marks)
  ['messenger', /FBAN\/Messenger|FB_IAB\/(?:MESSENGER|Orca-Android)|MessengerForiOS|MessengerLiteForiOS/i],
  ['facebook', /FBAN\/|FBAV\/|FB_IAB\/|FBIOS|FB4A/],
  ['threads', /\bBarcelona\b/],
  ['instagram', /\bInstagram\b/],
  ['line', /\bLine\/\d/],
  ['telegram', /Telegram-(?:Android|iOS)|\bTelegram\b/],
  ['wechat', /MicroMessenger/i],
  ['kakaotalk', /KAKAOTALK/i],
  ['tiktok', /musical_ly|BytedanceWebview|\bTikTok\b/i],
];

/**
 * Which in-app browser is this? ua: navigator.userAgent; hints: { telegram: window.TelegramWebviewProxy exists, touchMac: a Mac with a
 * touch screen, i.e. an iPad in desktop mode }. Returns { app, os } — app is one of the names above, 'webview' (an unnamed Android WebView)
 * or null; os is 'ios', 'android' or 'other'.
 */
export function detectInApp(ua, hints = {}) {
  const text = typeof ua === 'string' ? ua : '';
  const os = /iPhone|iPad|iPod/.test(text) || (hints.touchMac && /Macintosh/.test(text)) ? 'ios' : /Android/.test(text) ? 'android' : 'other';
  let app = APPS.find(([, re]) => re.test(text))?.[0] ?? null;
  if (!app && hints.telegram) app = 'telegram';
  if (!app && os === 'android' && /; wv\)/.test(text)) app = 'webview';
  return { app, os };
}

/** Show the notice? Only in an in-app browser on a phone or tablet, and not within DISMISS_DAYS of "Got it". */
export function shouldWarn({ app, os }, dismissedAt = null, now = Date.now()) {
  if (!app || os === 'other') return false;
  const at = Number(dismissedAt);
  return !(Number.isFinite(at) && at > 0 && now - at < DISMISS_DAYS * 86400000);
}

/** The page's address with one query parameter set (keeps the rest and the #hash). */
export function withParam(href, key, value) {
  const url = new URL(href);
  url.searchParams.set(key, value);
  return url.href;
}
/** The address to copy or share: the page as it is, without our own escape parameter. */
export function cleanHref(href) {
  const url = new URL(href);
  url.searchParams.delete('openExternalBrowser');
  return url.href;
}

/**
 * The one-tap way out for this app, or null when there is none (copy the link instead).
 * Returns { href, sure } — sure: false when the app may ignore it (then the menu steps are shown too).
 */
export function escapeLink({ app, os }, href) {
  const url = new URL(cleanHref(href));
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  if (app === 'line') return { href: withParam(url.href, 'openExternalBrowser', '1'), sure: true };
  if (app === 'kakaotalk') return { href: `kakaotalk://web/openExternal?url=${encodeURIComponent(url.href)}`, sure: true };
  if (os === 'android') {
    const rest = url.href.slice(url.protocol.length + 2);   // host/path?query#hash without the scheme
    return { href: `intent://${rest.split('#')[0]}#Intent;scheme=${url.protocol.slice(0, -1)};package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(url.href)};end`, sure: false };
  }
  if (os === 'ios' && url.protocol === 'https:') return { href: `x-safari-${url.href}`, sure: false };
  return null;
}

export const APP_NAMES = {
  line: { zh: 'LINE', en: 'LINE' }, messenger: { zh: 'Messenger', en: 'Messenger' }, facebook: { zh: 'Facebook', en: 'Facebook' },
  instagram: { zh: 'Instagram', en: 'Instagram' }, threads: { zh: 'Threads', en: 'Threads' }, telegram: { zh: 'Telegram', en: 'Telegram' },
  wechat: { zh: '微信', en: 'WeChat' }, kakaotalk: { zh: 'KakaoTalk', en: 'KakaoTalk' }, tiktok: { zh: 'TikTok', en: 'TikTok' },
  webview: { zh: '這個 App', en: 'this app' },
};

export const words = {
  title: { zh: '用瀏覽器開，玩起來比較順', en: 'Plays better in your browser' },
  body: {
    zh: '你正在 {app} 的內建瀏覽器裡。在這裡拖搖桿或滑動時，整個畫面可能被往下拉，甚至被關掉。',
    en: 'You are in {app}\'s built-in browser. Dragging the joystick here can pull the whole page down or even close it.',
  },
  steps: {
    zh: '也可以點 {app} 畫面上的「⋯」或「⋮」，選「在瀏覽器開啟」（Safari／Chrome）。',
    en: 'Or tap "⋯" or "⋮" in {app} and choose "Open in browser" (Safari / Chrome).',
  },
  open: { zh: '用瀏覽器開啟', en: 'Open in browser' },
  tryOpen: { zh: '試試用瀏覽器開啟', en: 'Try opening in browser' },
  copy: { zh: '複製連結', en: 'Copy link' },
  copied: { zh: '已複製！貼到 Safari 或 Chrome 的網址列。', en: 'Copied! Paste it into Safari or Chrome.' },
  copyFail: { zh: '請長按下面的網址複製：', en: 'Press and hold the address below to copy it:' },
  ok: { zh: '知道了', en: 'Got it' },
  close: { zh: '關閉提醒', en: 'Close this notice' },
};

/** zh or en: ?lang= first, then the site's saved choice, then the browser language (same rule as promo.js). */
export function pickLang(search, saved, browser) {
  const asked = new URLSearchParams(search).get('lang');
  if (asked === 'zh' || asked === 'en') return asked;
  if (saved === 'zh' || saved === 'en') return saved;
  return /^zh\b/i.test(browser ?? '') ? 'zh' : 'en';
}

const CSS = `
.gi-bar{position:fixed;z-index:2147483200;left:50%;top:calc(10px + env(safe-area-inset-top));transform:translateX(-50%);box-sizing:border-box;
  width:min(440px,calc(100vw - 20px));max-height:calc(100dvh - 20px);overflow:auto;padding:14px 14px 12px;border-radius:16px;
  background:rgba(18,20,26,.96);color:#fff;font:500 14px/1.45 system-ui,"Noto Sans TC",sans-serif;box-shadow:0 10px 36px rgba(0,0,0,.45);
  -webkit-user-select:none;user-select:none}
.gi-bar[hidden]{display:none}
.gi-bar h2{margin:0 34px 6px 0;font-size:16px;font-weight:800;color:#ffd166}
.gi-bar p{margin:0 0 8px}
.gi-bar .gi-steps{font-size:12.5px;opacity:.8}
.gi-row{display:flex;flex-wrap:wrap;gap:8px;margin-top:4px}
.gi-row a,.gi-row button{flex:1 1 auto;padding:9px 12px;border-radius:999px;border:1.5px solid rgba(255,255,255,.45);background:transparent;color:#fff;
  font:700 13px/1.2 system-ui,"Noto Sans TC",sans-serif;text-align:center;text-decoration:none;cursor:pointer;touch-action:manipulation}
.gi-row .gi-main{background:#ffd166;border-color:#ffd166;color:#14161c}
.gi-x{position:absolute;top:8px;right:8px;width:30px;height:30px;border:0;border-radius:50%;background:transparent;color:#fff;font:400 22px/30px system-ui;cursor:pointer}
.gi-said{font-size:12.5px;color:#b8f0c8}
.gi-said:empty{display:none}
.gi-url{display:block;width:100%;box-sizing:border-box;margin-top:6px;padding:7px 9px;border-radius:8px;border:1px solid rgba(255,255,255,.35);background:rgba(255,255,255,.08);
  color:#fff;font:500 12px/1.3 ui-monospace,monospace;-webkit-user-select:text;user-select:text}
.gi-bar a:focus-visible,.gi-bar button:focus-visible{outline:3px solid #ffd166;outline-offset:2px}
`;
const POINTER = ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'touchstart', 'touchend', 'touchmove', 'click', 'dblclick', 'wheel', 'contextmenu'];

function mount() {
  if (document.querySelector('.gi-bar')) return;
  // a game shown in a frame on a page that already has this notice (the games hub) leaves it to that page
  try { if (window.top !== window && window.top.document.querySelector('script[src*="shared/inapp.js"]')) return; } catch { /* another site's frame */ }
  const found = detectInApp(navigator.userAgent, { telegram: typeof window.TelegramWebviewProxy !== 'undefined', touchMac: navigator.maxTouchPoints > 1 });
  let dismissed = null, saved = null;
  try { dismissed = localStorage.getItem(DISMISS_KEY); saved = localStorage.getItem('site-lang'); } catch { /* storage blocked */ }
  if (!shouldWarn(found, dismissed)) return;
  const lang = pickLang(location.search, saved, navigator.language);
  const app = APP_NAMES[found.app][lang];
  const t = key => words[key][lang].replace('{app}', app);
  let pageHref = location.href;
  try { pageHref = window.top.location.href; } catch { /* a cross-site frame: this page's own address */ }
  const href = cleanHref(pageHref);
  const make = (tag, attrs = {}, text = '') => {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    if (text) node.textContent = text;
    return node;
  };
  const style = make('style');
  style.textContent = CSS;
  document.head.append(style);

  const bar = make('section', { class: 'gi-bar', role: 'dialog', 'aria-labelledby': 'gi-h', 'aria-describedby': 'gi-b' });
  for (const type of POINTER) bar.addEventListener(type, e => e.stopPropagation());
  bar.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape') hide(); });
  const way = escapeLink(found, href);
  const said = make('p', { class: 'gi-said', role: 'status' });
  const row = make('div', { class: 'gi-row' });
  if (way) row.append(make('a', { class: 'gi-main', href: way.href, target: '_top', rel: 'noopener' }, t(way.sure ? 'open' : 'tryOpen')));
  const copy = make('button', { type: 'button', class: way ? '' : 'gi-main' }, t('copy'));
  copy.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(href); said.textContent = t('copied'); } catch {
      said.textContent = t('copyFail');
      const box = make('input', { class: 'gi-url', type: 'text', readonly: '', value: href, 'aria-label': t('copy') });
      said.after(box);
      box.focus(); box.select();
    }
  });
  const ok = make('button', { type: 'button' }, t('ok'));
  ok.addEventListener('click', () => hide(true));
  const x = make('button', { type: 'button', class: 'gi-x', 'aria-label': t('close') }, '×');
  x.addEventListener('click', () => hide(true));
  row.append(copy, ok);
  bar.append(make('h2', { id: 'gi-h' }, t('title')), make('p', { id: 'gi-b' }, t('body')), way?.sure ? '' : make('p', { class: 'gi-steps' }, t('steps')), row, said, x);
  function hide(remember = false) {
    bar.hidden = true;
    if (remember) try { localStorage.setItem(DISMISS_KEY, String(Date.now())); } catch { /* this visit only */ }
  }
  document.body.append(bar);
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount, { once: true }); else mount();
}
