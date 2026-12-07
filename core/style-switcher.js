// 暫時功能：挑設計用的側邊清單。挑好後要移除：刪掉這個檔，再刪 core/site.js 與 assets/js/site.js 裡載入它的那一行。
const ROOT = new URL('../', import.meta.url);
// the fourth field marks a style that is on hold: still listed and still opens, but shown struck through
const STYLES = [
  ['01', 'Editorial Atelier', 'index_style_01_editorial.html', true],
  ['02', 'Swiss Grid', 'index_style_02_swiss.html', true],
  ['03', 'Playful Studio', 'index_style_03_playful.html', true],
  ['04', 'Nocturne Digital', 'index_style_04_nocturne.html', true],
  ['05', 'Obsidian Atelier', 'index_style_05_obsidian.html', true],
  ['06', 'Field Notes', 'index_style_06_fieldnotes.html', true],
  ['07', 'Signal', 'index_style_07_signal.html', true],
  ['08', 'Monumental Type', 'index_style_08_monument.html', true],
  ['09', '星圖 Star Map', 'lab/a-starmap/index.html', true],
  ['10', '夜間展館 Night Museum', 'lab/b-nightmuseum/index.html', true],
  ['11', '工作桌 Work Desk', 'lab/c-desk/index.html', true],
  ['12', '黃昏到黎明 Dusk to Dawn', 'lab/d-duskdawn/index.html', true],
  ['13A', '基本 Base', 'lab/e-chapters/index.html?theme=a', true],
  ['13B', '石墨 Graphite', 'lab/e-chapters/index.html?theme=b', true],
  ['13C', '紙與墨 Paper & Ink', 'lab/e-chapters/index.html?theme=c', true],
  ['13D', '薄荷 Studio Mint', 'lab/e-chapters/index.html?theme=d'],
  ['13E', '星空 Starmap', 'lab/e-chapters/index.html?theme=e'],
  ['13F', '黃昏到黎明 Dusk to Dawn', 'lab/e-chapters/index.html?theme=f'],
  ['13G', '畫廊白 Gallery White', 'lab/e-chapters/index.html?theme=g'],
  ['13H', '色塊 Colour Block', 'lab/e-chapters/index.html?theme=h', true],
  ['14A', '地圖 Atlas', 'lab/f-atlas/index.html?theme=a'],
  ['14B', '地圖・石墨 Atlas Graphite', 'lab/f-atlas/index.html?theme=b'],
  ['14C', '地圖・藍圖薄荷 Atlas Blueprint Mint', 'lab/f-atlas/index.html?theme=c'],
  ['14D', '地圖・暮色指數 Atlas Dusk Index', 'lab/f-atlas/index.html?theme=d'],
  ['14E', '地圖・觀測站 Atlas Observatory', 'lab/f-atlas/index.html?theme=e'],
];
// a folder with several looks remembers its pick per session under its own key
const SKIN_KEYS = { 'lab/f-atlas/': 'atlas-skin' };

const host = document.createElement('div');
const root = host.attachShadow({ mode: 'open' });   // 跟各款的樣式互不影響
root.innerHTML = `<style>
  :host { all: initial; }
  * { box-sizing: border-box; font-family: system-ui, "Noto Sans TC", sans-serif; }
  button { position: fixed; z-index: 99990; right: 0; top: 50%; transform: translateY(-50%); padding: 14px 8px; border: 1px solid #ffffff40; border-right: 0;
    border-radius: 8px 0 0 8px; background: #17181c; color: #fff; font-size: 13px; letter-spacing: 2px; writing-mode: vertical-rl; cursor: pointer; }
  nav { position: fixed; z-index: 99991; right: 44px; top: 50%; transform: translateY(-50%); width: min(270px, calc(100vw - 60px)); max-height: 86vh; overflow: auto;
    overscroll-behavior: contain; padding: 8px; border: 1px solid #ffffff30; border-radius: 10px; background: #17181c; box-shadow: 0 16px 60px #000a; }
  nav[hidden] { display: none; }
  a { display: flex; gap: 12px; padding: 9px 10px; border-radius: 6px; color: #e9e9ec; font-size: 14px; line-height: 1.5; text-decoration: none; }
  a span { color: #9a9ca5; font-variant-numeric: tabular-nums; }
  a:hover { background: #2a2c33; }
  a[aria-current] { background: #f2b45c; color: #17181c; } a[aria-current] span { color: inherit; }
  a:focus-visible, button:focus-visible { outline: 2px solid #f2b45c; outline-offset: 2px; }
  @media (max-width: 760px) { button { top: auto; bottom: 14px; transform: none; writing-mode: horizontal-tb; padding: 8px 12px; letter-spacing: 1px; } nav { top: auto; bottom: 60px; right: 12px; transform: none; max-height: 70vh; } }
  a.out { color: #8d8f98; opacity: .7; } a.out s { text-decoration-thickness: 1px; text-decoration-color: #c0c2c9; }
  a.out .hold { margin-left: auto; align-self: center; padding: 1px 6px; border: 1px solid #ffffff26; border-radius: 4px; font-size: 10px; letter-spacing: .5px; color: #9a9ca5; white-space: nowrap; }
  a.out:hover, a.out[aria-current] { opacity: 1; } a.out[aria-current] .hold { color: inherit; border-color: #17181b55; }
  hr { margin: 6px 4px; border: 0; border-top: 1px solid #ffffff25; }
</style><button type="button" aria-expanded="false" aria-controls="list">看 Style</button><nav id="list" aria-label="Style" hidden></nav>`;
const button = root.querySelector('button');
const nav = root.querySelector('nav');
const here = location.href.replace(/[?#].*$/, '').replace(/\/$/, '/index.html');
// one folder can hold several themes (?theme=); the current one is the parameter in the URL, else the one the page remembered
const skinKey = Object.entries(SKIN_KEYS).find(([folder]) => here.startsWith(new URL(folder, ROOT).href))?.[1] ?? 'chapters-skin';
let skin = null;
try { skin = new URLSearchParams(location.search).get('theme') || sessionStorage.getItem(skinKey) || 'a'; } catch { skin = 'a'; }

const link = (number, name, file, out = false) => {
  const a = document.createElement('a');
  const href = new URL(file, ROOT).href;
  const [path, theme] = file.split('?theme=');
  const folder = path.startsWith('lab/') ? new URL(path, ROOT).href.replace(/index\.html$/, '') : href;
  a.href = href;
  if (here.startsWith(folder) && (!theme || theme === skin)) a.setAttribute('aria-current', 'true');
  const no = document.createElement('span');
  no.textContent = number;
  a.append(no, out ? Object.assign(document.createElement('s'), { textContent: name }) : name);
  if (out) {   // on hold: struck through, dimmed, a small note; the link still works
    a.classList.add('out');
    a.title = '暫緩 · on hold';
    a.append(Object.assign(document.createElement('span'), { className: 'hold', textContent: '暫緩 on hold' }));
  }
  return a;
};
nav.append(link('00', '正式首頁', 'index.html'), document.createElement('hr'), ...STYLES.map(s => link(...s)));

const toggle = open => { nav.hidden = !open; button.setAttribute('aria-expanded', String(open)); };
button.addEventListener('click', () => toggle(nav.hidden));
addEventListener('keydown', event => { if (event.key === 'Escape' && !nav.hidden) { toggle(false); button.focus(); } });
addEventListener('pointerdown', event => { if (!nav.hidden && !event.composedPath().includes(host)) toggle(false); });
host.addEventListener('wheel', event => event.stopPropagation());
document.body.append(host);
