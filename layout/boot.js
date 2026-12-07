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
  }
  setTimeout(function () {
    var m = document.getElementById('main');
    if (m && !m.firstChild) { m.textContent = '內容沒有載入成功，請重新整理。 The content did not load. Please refresh.'; m.style.cssText = 'padding:2rem;font:16px system-ui'; }
  }, 2500);
})();
