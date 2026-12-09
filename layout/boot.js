// Runs in <head> before the page paints (a plain script, not a module): picks the theme and day or night, turns motion on, and puts a
// message in <main> if the page's module never draws anything. Themes are drawn in chapters.css (atlas, the base) and themes.css (the rest).
(function () {
  // keep in step with THEMES in chapters.js and the table at the top of themes.css; the first one is the default
  var THEMES = ['gallery', 'mint', 'starmap', 'dusk', 'atlas', 'graphite', 'blueprint', 'observatory'];
  var DAY_FIRST = { gallery: true };   // themes that open in daylight until the visitor picks night themselves
  var root = document.documentElement;
  var asked = null, mode = null, kept = null;
  try { asked = new URLSearchParams(location.search).get('theme'); } catch (e) { /* very old browser: the default theme */ }
  if (THEMES.indexOf(asked) < 0) asked = null;
  try {
    mode = localStorage.getItem('chapters-theme');   // day or night, remembered across visits (the key keeps its old name so earlier choices stay)
    if (asked) sessionStorage.setItem('site-theme', asked);   // the theme, remembered for this visit
    kept = sessionStorage.getItem('site-theme');
  } catch (e) { /* storage blocked: this page only */ }
  var theme = asked || (THEMES.indexOf(kept) >= 0 ? kept : THEMES[0]);
  root.dataset.skin = theme;
  if (mode === 'light' || (mode !== 'dark' && DAY_FIRST[theme])) root.dataset.theme = 'light';
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    root.classList.add('anim');
    setTimeout(function () { if (!window.__motion) root.classList.remove('anim'); }, 2500);
    // the page switch (chapters.css @view-transition) is opted into here as well: the browser reads the opt-in as soon as the page starts, which
    // can be before the stylesheet has arrived, and a page without it then gets no transition (seen with an uncached stylesheet)
    var vt = document.createElement('style');
    vt.textContent = '@view-transition { navigation: auto; }';
    document.head.appendChild(vt);
  }
  // The last page's header, kept by chapters.js (keepChrome, sessionStorage) with the language and day/night it was drawn for: put up before this
  // page's first paint, so the page switch (chapters.css @view-transition) has the pills to carry over; mountChrome swaps in the real one.
  // It is our own markup from this origin; the nav's current tab is reset to this page.
  var chrome = null;
  try { chrome = JSON.parse(sessionStorage.getItem('site-chrome')); } catch (e) { /* nothing kept */ }
  function putChrome() {
    if (!chrome || !document.body || document.querySelector('.site-header')) return;
    var lang = null;
    try { lang = new URLSearchParams(location.search).get('lang') || localStorage.getItem('site-lang'); } catch (e) { /* the default */ }
    if (chrome.lang !== (lang === 'en' ? 'en' : 'zh') || chrome.theme !== (root.dataset.theme === 'light' ? 'light' : 'dark')) return;
    var tpl = document.createElement('template');
    tpl.innerHTML = chrome.html;
    var h = tpl.content.firstElementChild;
    if (!h || !h.classList.contains('site-header')) return;
    h.classList.add('is-kept');
    var here = location.pathname.replace(/.*\//, '') || 'index.html';
    var links = h.querySelectorAll('.navp a');
    for (var i = 0; i < links.length; i++) {
      var file = (links[i].getAttribute('href') || '').split(/[?#]/)[0];
      if (file === here || (file === 'index.html' && here === '')) links[i].setAttribute('aria-current', 'page'); else links[i].removeAttribute('aria-current');
    }
    document.body.insertBefore(h, document.body.firstChild);
  }
  window.addEventListener('pagereveal', putChrome);   // before the view transition captures the new page
  document.addEventListener('DOMContentLoaded', putChrome);
  setTimeout(function () {
    var m = document.getElementById('main');
    if (m && !m.firstChild) { m.textContent = '內容沒有載入成功，請重新整理。 The content did not load. Please refresh.'; m.style.cssText = 'padding:2rem;font:16px system-ui'; }
  }, 2500);
})();
