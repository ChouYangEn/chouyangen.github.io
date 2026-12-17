// 網站編輯室的畫面。資料從 /api/state 來，改完按「存檔」送回 /api/save。
// 規則（什麼算填好）都在 tools/content.mjs，這裡不重複；存檔時伺服器檢查，錯誤顯示在存檔按鈕旁邊。
import { el } from '/core/site.js';
import { sortJourney, period, DATE, NOW } from '/core/journey.js';
import { clipRange, pastEnd } from '/core/preview.js';
import { allowList, isoWeek, dayIn, addDays, weekRange, MAX_FOCUS } from '/core/activity.js';
import { REVIEW_STATES, REVIEW_LABELS } from '/core/posts.js';

const token = document.querySelector('meta[name="studio-token"]').content;
const SLUG = /^[a-z0-9][a-z0-9-]*$/;
const IMAGE_ACCEPT = '.png,.jpg,.jpeg,.webp,.gif,.avif';
const VIDEO_ACCEPT = '.mp4,.webm';
const MAX_VIDEO = 100 * 1024 * 1024;
const TABS = [['projects', '作品'], ['import', '匯入作品'], ['text', '網站文字'], ['journey', '經歷'], ['topics', '主題'], ['pages', '頁面與板塊'], ['activity', '最近動態'], ['review', '文章審核'], ['publish', '檢查與發布']];
const TYPE_NAMES = [['hosted', '放在網站裡的作品'], ['external', '外部網站'], ['repo', '只有原始碼'], ['game', '小遊戲']];
const OPEN_NAMES = [['page', '整頁打開'], ['embed', '在網站裡的小視窗打開']];
const BLOCK_NAMES = { text: '文字', projects: '作品', links: '連結', image: '圖片', embed: '嵌入頁面' };
const SKIP = /^(\.|thumbs\.db$|desktop\.ini$)/i;

let S = null;        // 伺服器給的狀態
let docs = null;     // 正在改的兩份設定 { site, projects }
let dirty = false;
let errors = [];
let saved = '';
let note = null;     // 上方的提示 { kind: ok|warn|error, text, list, reload }
const view = { tab: TABS.some(([id]) => `#${id}` === location.hash) ? location.hash.slice(1) : 'projects', project: null, page: null, entry: null, pending: null, catsOpen: false, tracksOpen: false, reviewFilter: 'all' };

// ---- 跟伺服器說話 ----

async function api(path, body, type) {
  let res;
  try {
    res = await fetch(path, { method: body === undefined ? 'GET' : 'POST', body,
      headers: { 'x-studio-token': token, ...(type && { 'content-type': type }) } });
  } catch {
    throw Object.assign(new Error('連不到 studio，可能已經關掉了。請重新打開 studio.cmd，再重新整理這一頁。'), { status: 0 });
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error ?? `出了點問題（${res.status}）`), data, { status: res.status });
  return data;
}

function load(state) {
  S = state;
  docs = structuredClone({ site: state.site, projects: state.projects });
  errors = state.errors;
  dirty = false;
}

/** 只更新圖片、apps 和改過的檔案清單，不動正在改的內容。 */
async function refreshLists() {
  try {
    const fresh = await api('/api/state');
    Object.assign(S, { images: fresh.images, apps: fresh.apps, changed: fresh.changed });
  } catch { /* 下次存檔會再拿 */ }
}

async function save() {
  const button = document.querySelector('#save');
  button.disabled = true;
  button.textContent = '存檔中…';
  try {
    load(await api('/api/save', JSON.stringify({ ...docs, versions: S.versions }), 'application/json'));
    saved = `存好了（${new Date().toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit' })}）`;
    note = { kind: 'ok', text: '存好了。要放上網站，到「檢查與發布」照著做。' };
  } catch (error) {
    if (error.status === 422) errors = error.errors;
    else note = { kind: 'error', text: error.message, reload: error.status === 409 };
  }
  render();
}

function discard() {
  if (!confirm('放棄還沒存的修改，回到上次存檔的樣子？')) return;
  load(S);
  note = null;
  render();
}

// ---- 小零件 ----

function touch() {
  if (dirty) return;
  dirty = true;
  renderBar();
}
const button = (text, onclick, attrs = {}) => el('button', { type: 'button', onclick, ...attrs }, text);
const input = (value, set, attrs = {}) => el('input', { type: 'text', value: value ?? '', ...attrs,
  oninput: e => { set(e.target.value); touch(); } });
const area = (value, set, attrs = {}) => el('textarea', { rows: 3, ...attrs, oninput: e => { set(e.target.value); touch(); } }, value ?? '');
const select = (value, options, set, attrs = {}) => el('select', { ...attrs, onchange: e => { set(e.target.value); touch(); } },
  options.map(([v, label]) => el('option', { value: v, selected: v === value }, label)));
const checkbox = (checked, set, label) => el('label', { class: 'check' },
  el('input', { type: 'checkbox', checked: Boolean(checked), onchange: e => { set(e.target.checked); touch(); } }), label);
const field = (label, control, hint) => el('label', { class: 'field' }, el('span', { class: 'label' }, label), control,
  hint && el('span', { class: 'hint' }, hint));
const zhOf = v => v?.zh || '';
const move = (list, i, step) => { const j = i + step; if (j < 0 || j >= list.length) return; [list[i], list[j]] = [list[j], list[i]]; touch(); render(); };
const rowTools = (list, i, onRemove, removeText = '刪除') => el('div', { class: 'tools' },
  button('↑', () => move(list, i, -1), { title: '往上移', 'aria-label': '往上移', disabled: i === 0 }),
  button('↓', () => move(list, i, 1), { title: '往下移', 'aria-label': '往下移', disabled: i === list.length - 1 }),
  button(removeText, onRemove, { class: 'quiet' }));

/** 中英兩格。optional：兩格都空就存成 null（網站會顯示「待補」或不顯示）。 */
function pair(label, holder, key, { multi = false, optional = false, hint } = {}) {
  const box = (lang, name) => (multi ? area : input)(holder[key]?.[lang], text => {
    const next = { ...(holder[key] ?? { zh: '', en: '' }), [lang]: text };
    holder[key] = optional && !next.zh.trim() && !next.en.trim() ? null : next;
  }, { lang: lang === 'zh' ? 'zh-Hant' : 'en', placeholder: name, 'aria-label': `${label}（${name}）` });
  return el('div', { class: 'field' }, el('span', { class: 'label' }, label),
    el('div', { class: 'pair' }, box('zh', '中文'), box('en', 'English')), hint && el('span', { class: 'hint' }, hint));
}

/** 圖片：從網站裡已有的圖挑一張，或上傳新的（放到 assets/uploads/）。 */
function imagePicker(value, set, none) {
  const thumb = v => !v ? el('span', { class: 'thumb-empty' }, none)
    : /^https:/i.test(v) ? el('span', { class: 'thumb-empty' }, '網路上的圖片')
    : el('img', { src: `${S.preview}/${v}`, alt: '' });
  const preview = el('div', { class: 'thumb' }, thumb(value));
  const options = [['', none], ...S.images.map(i => [i, i])];
  if (value && !S.images.includes(value)) options.push([value, value]);
  const file = el('input', { type: 'file', accept: IMAGE_ACCEPT, hidden: true, onchange: async e => {
    const chosen = e.target.files[0];
    if (!chosen) return;
    try {
      const { path } = await api(`/api/upload?name=${encodeURIComponent(chosen.name)}`, chosen, 'application/octet-stream');
      await refreshLists();
      set(path);
      touch();
      note = { kind: 'ok', text: `圖片放好了：${path}` };
    } catch (error) { note = { kind: 'error', text: error.message }; }
    render();
  } });
  return el('div', { class: 'picker' }, preview, el('div', { class: 'picker-controls' },
    select(value ?? '', options, v => { set(v || null); preview.replaceChildren(thumb(v)); }, { 'aria-label': '選一張圖' }),
    button('上傳新圖片', () => file.click()), file,
    el('span', { class: 'hint' }, 'png、jpg、webp、gif、avif，一張 20 MB 以內。')));
}

// ---- 畫面 ----

function render() {
  document.querySelector('#tabs').replaceChildren(...TABS.map(([id, label]) =>
    button(label, () => { view.tab = id; note = null; history.replaceState(null, '', `#${id}`); render(); },
      { class: 'tab', 'aria-current': view.tab === id ? 'page' : null })));
  const tabs = { projects: projectsTab, import: importTab, text: textTab, journey: journeyTab, topics: topicsTab, pages: pagesTab, activity: activityTab, review: reviewTab, publish: publishTab };
  document.querySelector('#main').replaceChildren(...[noteBox(), tabs[view.tab](),
    el('datalist', { id: 'app-urls' }, S.apps.map(a => el('option', { value: `apps/${a}/` })))].filter(Boolean));
  renderBar();
}

function noteBox() {
  if (!note) return null;
  return el('div', { class: `note is-${note.kind}`, role: note.kind === 'error' ? 'alert' : 'status' },
    el('p', {}, note.text),
    note.list?.length ? el('ul', {}, note.list.map(t => el('li', {}, t))) : null,
    note.reload ? button('重新載入（這裡還沒存的修改會不見）', async () => { load(await api('/api/state')); note = null; render(); }) : null,
    button('知道了', () => { note = null; render(); }, { class: 'quiet note-close' }));
}

function renderBar() {
  const bar = document.querySelector('#bar');
  bar.replaceChildren(el('div', { class: 'bar-inner' },
    errors.length ? el('details', { class: 'errors', open: true },
      el('summary', {}, `還有 ${errors.length} 個地方要修正，修好才會存檔`),
      el('ul', {}, errors.map(e => el('li', {}, e)))) : null,
    el('div', { class: 'bar-row' },
      el('span', { class: `status${dirty ? ' is-dirty' : ''}` }, dirty ? '有修改還沒存' : saved || '全部都存好了'),
      dirty ? button('放棄修改', discard, { class: 'quiet' }) : null,
      button('存檔', save, { id: 'save', class: 'primary', disabled: !dirty }))));
}

// ---- 作品 ----

function projectsTab() {
  const data = docs.projects;
  const current = data.projects.find(p => p.slug === view.project);
  const catName = id => zhOf(data.categories[id]) || id;
  return el('div', { class: 'split' },
    el('aside', { class: 'side' },
      el('p', { class: 'side-title' }, `${data.projects.length} 件作品`),
      el('ul', { class: 'items' }, data.projects.map(p => el('li', {},
        button([el('span', { class: 'item-title' }, zhOf(p.title) || p.slug),
          el('span', { class: 'item-meta' }, [catName(p.category), p.focus && '主要作品'].filter(Boolean).join(' · '))],
        () => { view.project = p.slug; note = null; render(); }, { class: 'item', 'aria-current': p === current ? 'true' : null })))),
      newProjectForm(), categoriesBox()),
    el('section', { class: 'editor' }, current ? projectForm(current) : el('p', { class: 'empty' }, '從左邊選一件作品來改，或新增一件。')));
}

function projectForm(p) {
  const cats = Object.entries(docs.projects.categories).map(([id, label]) => [id, zhOf(label) || id]);
  return el('div', { class: 'card' },
    el('div', { class: 'card-head' }, el('h2', {}, zhOf(p.title) || p.slug), el('code', {}, p.slug)),
    pair('標題', p, 'title'),
    pair('簡介', p, 'summary', { multi: true }),
    pair('一句閒聊（可以不填）', p, 'blurb', { optional: true,
      hint: '作品頁「想做就做」那一組的卡片上多一句輕鬆的話，例如為什麼做。一行就好（中文 40 字、英文 90 字內），中英文都要填。' }),
    el('div', { class: 'grid' },
      field('分類', select(p.category, cats, v => { p.category = v; })),
      field('類型', select(p.type, TYPE_NAMES, v => { p.type = v; })),
      field('打開方式', select(p.open, OPEN_NAMES, v => { p.open = v; })),
      field('加入日期', input(p.added, v => { p.added = v || null; }, { type: 'date' }), '小遊戲（分類 play）不填：作品頁不照日期排遊戲，日期寫在遊戲的 README。')),
    field('連結', input(p.url, v => { p.url = v.trim(); }, { list: 'app-urls', placeholder: 'apps/代號/ 或 https://…' }),
      '網站裡的作品寫 apps/代號/；外面的網站寫完整網址。'),
    field('原始碼', input(p.repo, v => { p.repo = v.trim() || null; }, { placeholder: 'https://github.com/…' }), '沒有就空著。'),
    field('標籤', input(p.tags?.join(', '), v => { p.tags = v.split(/[,，、]/).map(t => t.trim()).filter(Boolean); },
      { placeholder: '例如：Python, 遊戲' }), '用逗號分開。'),
    el('div', { class: 'field' }, el('span', { class: 'label' }, '封面'),
      imagePicker(p.cover, v => { p.cover = v; }, '沒有封面（版型會自己畫一張）')),
    previewBox(p),
    checkbox(p.focus, v => { p.focus = v; }, '放在首頁的主要作品'),
    docs.site.topics?.length ? el('div', { class: 'field' }, el('span', { class: 'label' }, '主題'),
      el('div', { class: 'checks' }, docs.site.topics.map(tp => checkbox(p.topics?.includes(tp.id), on => {
        const next = new Set(p.topics ?? []);
        on ? next.add(tp.id) : next.delete(tp.id);
        if (next.size) p.topics = docs.site.topics.map(x => x.id).filter(id => next.has(id)); else delete p.topics;
      }, zhOf(tp.label) || tp.id))),
      el('span', { class: 'hint' }, '這件作品屬於哪個領域（在「主題」分頁管理）。主題頁、首頁的主題那一關和作品頁的主題篩選會用到。')) : null,
    el('div', { class: 'card-foot' }, button('從清單移除', () => removeProject(p), { class: 'danger' })));
}

const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** 預覽短片：挑網站裡已有的影片或上傳一支，選靜態圖、要播的那一段，在這裡先播一次看看。不要了按「清除」。 */
function previewBox(p) {
  const clip = p.preview;
  const status = el('span', { class: 'hint' });
  const setSrc = src => {
    if (src) p.preview = Object.assign({ src, poster: null, start: 0, end: null }, p.preview, { src });
    else delete p.preview;
    touch();
    render();
  };
  const options = [['', '沒有預覽影片'], ...S.videos.map(v => [v, v])];
  if (clip?.src && !S.videos.includes(clip.src)) options.push([clip.src, clip.src]);
  const file = el('input', { type: 'file', accept: VIDEO_ACCEPT, hidden: true, onchange: async e => {
    const chosen = e.target.files[0];
    if (!chosen) return;
    if (chosen.size > MAX_VIDEO) { note = { kind: 'error', text: '這支影片超過 100 MB，GitHub 放不下。剪短一點或壓小一點再試。' }; render(); return; }
    status.textContent = `上傳中…（${sizeText(chosen.size)}）`;
    try {
      const { path } = await api(`/api/upload-video?name=${encodeURIComponent(chosen.name)}&slug=${encodeURIComponent(p.slug)}`, chosen, 'application/octet-stream');
      await refreshLists();
      note = { kind: 'ok', text: `影片放好了：${path}` };
      setSrc(path);
    } catch (error) { note = { kind: 'error', text: error.message }; render(); }
  } });
  const choose = el('div', { class: 'picker-controls' },
    el('div', { class: 'inline' },
      select(clip?.src ?? '', options, setSrc, { 'aria-label': '選一支預覽影片' }),
      button('上傳影片', () => file.click()),
      clip ? button('清除', () => setSrc(null), { class: 'quiet' }) : null),
    file, status,
    el('span', { class: 'hint' }, 'mp4 或 webm，一支 100 MB 以內。放在網站裡的作品存到 apps/代號/media/，其他存到 assets/previews/。' +
      '主要作品的頁面上，滑鼠停在作品上就會播這一段（靜音）。'));
  const box = (...children) => el('div', { class: 'field preview-box' }, el('span', { class: 'label' }, '預覽影片'), ...children);
  if (!clip) return box(choose);

  const seconds = (value, set, attrs) => el('input', { type: 'number', min: 0, step: 0.1, value: value ?? '', ...attrs,
    oninput: e => { set(e.target.value === '' ? null : Number(e.target.value)); touch(); } });
  const remote = /^https:/i.test(clip.src);
  const video = remote ? null : el('video', { class: 'preview-test', src: `${S.preview}/${clip.src}`, muted: true, playsinline: true,
    preload: 'metadata', 'aria-label': '預覽影片' });
  const length = el('span', { class: 'hint' }, remote ? '網路上的影片，這裡不能試播。' : '');
  let range = null;
  if (video) {
    video.muted = true;
    video.addEventListener('loadedmetadata', () => { length.textContent = `影片長度 ${clock(video.duration)}（${Math.round(video.duration)} 秒）`; });
    video.addEventListener('error', () => { length.textContent = '這支影片打不開。'; });
    video.addEventListener('timeupdate', () => { if (range && !video.paused && pastEnd(video.currentTime, range)) video.pause(); });
  }
  const test = video && button('播放這一段', () => {
    range = clipRange(clip, video.duration);
    video.currentTime = range.start;
    video.play().catch(() => { length.textContent = '這支影片打不開。'; });
  });
  return box(choose,
    el('div', { class: 'preview-grid' },
      el('div', {},
        el('div', { class: 'grid two' },
          field('從第幾秒開始', seconds(clip.start, v => { clip.start = v ?? 0; })),
          field('播到第幾秒', seconds(clip.end, v => { clip.end = v; }, { placeholder: '影片結尾' }), '空著就播到結尾。')),
        el('div', { class: 'field' }, el('span', { class: 'label' }, '靜態圖'),
          el('span', { class: 'hint' }, '沒在播的時候顯示這張；挑短片開頭那一格最順。'),
          imagePicker(clip.poster, v => { clip.poster = v; }, '沒有（用作品的封面）'))),
      el('div', { class: 'preview-try' }, video, el('div', { class: 'inline' }, test, length))));
}

function removeProject(p) {
  const pages = docs.site.pages.filter(page => page.blocks?.some(b => b.slugs?.includes(p.slug)));
  const lines = [`把「${zhOf(p.title) || p.slug}」從作品清單移除？`];
  if (/^apps\//.test(p.url ?? '')) lines.push(`${p.url} 裡的檔案不會刪掉；真的不要了再自己刪。`);
  if (pages.length) lines.push(`也會從這些頁面的作品板塊拿掉：${pages.map(page => zhOf(page.label) || page.id).join('、')}`);
  if (!confirm(lines.join('\n\n'))) return;
  docs.projects.projects.splice(docs.projects.projects.indexOf(p), 1);
  for (const page of pages) for (const b of page.blocks) if (b.slugs) b.slugs = b.slugs.filter(s => s !== p.slug);
  view.project = null;
  touch();
  render();
}

function newProjectForm() {
  const slug = el('input', { type: 'text', placeholder: '代號，例如 my-tool', 'aria-label': '新作品的代號' });
  const hint = el('span', { class: 'hint' }, '網站裡的 HTML 作品請用「匯入作品」。');
  return el('form', { class: 'side-box', onsubmit(e) {
    e.preventDefault();
    const id = slug.value.trim();
    if (!SLUG.test(id)) { hint.textContent = '代號只能用小寫英文、數字和 -，而且要英文或數字開頭。'; return; }
    if (docs.projects.projects.some(p => p.slug === id)) { hint.textContent = '這個代號已經有了。'; return; }
    const empty = () => ({ zh: '', en: '' });
    docs.projects.projects.push({ slug: id, title: empty(), summary: empty(), category: Object.keys(docs.projects.categories)[0],
      tags: [], cover: null, type: 'external', open: 'page', url: '', repo: null, added: new Date().toISOString().slice(0, 10), focus: false });
    view.project = id;
    touch();
    render();
  } }, el('p', { class: 'side-title' }, '新增一件（外部網站或原始碼）'), el('div', { class: 'inline' }, slug, el('button', { type: 'submit' }, '新增')), hint);
}

function categoriesBox() {
  const data = docs.projects;
  const used = id => data.projects.some(p => p.category === id) || docs.site.pages.some(page => page.blocks?.some(b => b.category === id));
  const id = el('input', { type: 'text', placeholder: '代號', 'aria-label': '新分類的代號' });
  const zh = el('input', { type: 'text', placeholder: '中文', 'aria-label': '新分類的中文名稱' });
  const en = el('input', { type: 'text', placeholder: 'English', 'aria-label': '新分類的英文名稱' });
  const hint = el('span', { class: 'hint' }, '名稱可以直接改；代號是網址用的，不能改。');
  return el('details', { class: 'side-box', open: view.catsOpen, ontoggle: e => { view.catsOpen = e.target.open; } },
    el('summary', {}, '分類'),
    Object.entries(data.categories).map(([key, label]) => el('div', { class: 'cat-row' },
      el('code', {}, key),
      input(label.zh, v => { label.zh = v; }, { 'aria-label': `${key} 的中文名稱` }),
      input(label.en, v => { label.en = v; }, { 'aria-label': `${key} 的英文名稱` }),
      used(key) ? el('span', { class: 'cat-used', title: '有作品在用，不能刪' }, '使用中')
        : button('刪除', () => { delete data.categories[key]; touch(); render(); }, { class: 'quiet' }))),
    el('form', { class: 'cat-row cat-new', onsubmit(e) {
      e.preventDefault();
      const key = id.value.trim();
      if (!SLUG.test(key) || key === 'all') { hint.textContent = '代號只能用小寫英文、數字和 -。'; return; }
      if (Object.hasOwn(data.categories, key)) { hint.textContent = '這個代號已經有了。'; return; }
      data.categories[key] = { zh: zh.value.trim(), en: en.value.trim() };
      touch();
      render();
    } }, id, zh, en, el('button', { type: 'submit' }, '加入')), hint);
}

// ---- 匯入 ----

const slugify = text => text.toLowerCase().replace(/\.html?$/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
const sizeText = bytes => bytes > 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;

async function walkDir(dir, prefix = '') {
  const reader = dir.createReader();
  const out = [];
  for (;;) {
    const batch = await new Promise((done, fail) => reader.readEntries(done, fail));
    if (!batch.length) return out;
    for (const entry of batch) {
      const path = prefix + entry.name;
      if (entry.isDirectory) out.push(...await walkDir(entry, path + '/'));
      else out.push({ path, file: await new Promise((done, fail) => entry.file(done, fail)) });
    }
  }
}

/** 拖進來的東西：一個 HTML 檔，或一個資料夾。 */
async function fromDrop(transfer) {
  const entries = [...transfer.items].map(item => item.webkitGetAsEntry?.()).filter(Boolean);
  if (entries.length !== 1) throw new Error('一次拖一個 HTML 檔，或一個資料夾。');
  const [entry] = entries;
  if (entry.isDirectory) return { name: entry.name, files: await walkDir(entry) };
  const file = await new Promise((done, fail) => entry.file(done, fail));
  return { name: file.name, files: [{ path: 'index.html', file }], single: true };
}

async function choose(picked) {
  if (picked.single && !/\.html?$/i.test(picked.name)) throw new Error('單一檔案要是 .html。整個作品請拖資料夾進來。');
  const skipped = picked.files.filter(f => f.path.split('/').some(part => SKIP.test(part)));
  const files = picked.files.filter(f => !skipped.includes(f));
  let slug = slugify(picked.name);
  if (!slug || slug === 'index') {
    const index = files.find(f => f.path === 'index.html');
    const title = index ? (await index.file.slice(0, 64 * 1024).text()).match(/<title>([^<]*)/i)?.[1] ?? '' : '';
    slug = slugify(title);
  }
  if (!SLUG.test(slug)) { let n = 1; while (S.apps.includes(`work-${n}`)) n++; slug = `work-${n}`; }
  view.pending = { name: picked.name, files, skipped, slug };
  note = null;
  render();
}

function importTab() {
  const pick = (attrs, toPicked) => el('input', { type: 'file', hidden: true, ...attrs, onchange: e => {
    const list = [...e.target.files];
    if (list.length) choose(toPicked(list)).catch(error => { note = { kind: 'error', text: error.message }; render(); });
  } });
  const fileIn = pick({ accept: '.html,.htm' }, ([file]) => ({ name: file.name, files: [{ path: 'index.html', file }], single: true }));
  const dirIn = pick({ webkitdirectory: true }, list => ({ name: list[0].webkitRelativePath.split('/')[0],
    files: list.map(file => ({ path: file.webkitRelativePath.split('/').slice(1).join('/'), file })) }));
  const drop = el('div', { class: 'drop',
    ondragover: e => { e.preventDefault(); drop.classList.add('is-over'); },
    ondragleave: () => drop.classList.remove('is-over'),
    ondrop: e => {
      e.preventDefault();
      drop.classList.remove('is-over');
      fromDrop(e.dataTransfer).then(choose).catch(error => { note = { kind: 'error', text: error.message }; render(); });
    } },
  el('p', { class: 'drop-title' }, '把 .html 檔或整個資料夾拖到這裡'),
  el('p', { class: 'hint' }, '檔案會原封不動放進 apps/代號/。資料夾的最外層要有 index.html。'),
  el('div', { class: 'inline center' }, button('選一個 HTML 檔', () => fileIn.click()), button('選一個資料夾', () => dirIn.click())),
  fileIn, dirIn);
  return el('div', { class: 'stack narrow' }, el('h2', { class: 'page-title' }, '匯入作品'), drop, view.pending && pendingCard(view.pending));
}

function pendingCard(pending) {
  const total = pending.files.reduce((sum, f) => sum + f.file.size, 0);
  const hasIndex = pending.files.some(f => f.path === 'index.html');
  const tooBig = pending.files.filter(f => f.file.size > 100 * 1024 * 1024);
  const status = el('span', { class: 'hint' });
  const go = button('匯入', () => runImport(pending, go), { class: 'primary', disabled: !hasIndex || tooBig.length > 0 });
  const check = () => {
    const slug = pending.slug;
    go.disabled = !hasIndex || tooBig.length > 0 || !SLUG.test(slug);
    status.className = 'hint';
    if (!SLUG.test(slug)) { status.textContent = '只能用小寫英文、數字和 -，而且要英文或數字開頭。'; status.className = 'hint is-warn'; }
    else if (S.apps.includes(slug)) { status.textContent = `apps/${slug} 已經有了。匯入會換掉裡面同名的檔案，清單裡的設定會留著。`; status.className = 'hint is-warn'; }
    else status.textContent = `網址會是 apps/${slug}/`;
  };
  // 代號不是設定檔的內容，改它不算「有修改還沒存」。
  const slugIn = el('input', { type: 'text', value: pending.slug, 'aria-label': '代號', spellcheck: 'false',
    oninput: e => { pending.slug = e.target.value.trim(); check(); } });
  check();
  return el('section', { class: 'card' },
    el('h2', {}, `準備匯入：${pending.name}`),
    el('p', {}, `${pending.files.length} 個檔案，共 ${sizeText(total)}`),
    !hasIndex && el('p', { class: 'hint is-warn' }, '資料夾的最外層沒有 index.html，沒辦法匯入。'),
    tooBig.length > 0 && el('p', { class: 'hint is-warn' }, `這些檔案超過 100 MB，GitHub 放不下：${tooBig.map(f => f.path).join('、')}`),
    pending.skipped.length > 0 && el('p', { class: 'hint' }, `略過 ${pending.skipped.length} 個隱藏檔或系統檔（例如 ${pending.skipped[0].path}）。`),
    el('label', { class: 'field' }, el('span', { class: 'label' }, '代號'), slugIn, status),
    el('div', { class: 'inline' }, go, button('取消', () => { view.pending = null; render(); }, { class: 'quiet' })));
}

async function runImport(pending, go) {
  const { slug, files } = pending;
  const replace = S.apps.includes(slug);
  if (replace && !confirm(`apps/${slug} 已經有東西了。\n\n要用這次的檔案換掉裡面同名的檔案嗎？其他檔案和清單裡的設定會留著。`)) return;
  const head = new TextEncoder().encode(JSON.stringify({ files: files.map(f => ({ path: f.path, size: f.file.size })) }));
  const length = new Uint8Array(4);
  new DataView(length.buffer).setUint32(0, head.length, true);
  go.disabled = true;
  go.textContent = '匯入中…';
  try {
    const result = await api(`/api/import?slug=${encodeURIComponent(slug)}${replace ? '&replace=1' : ''}`,
      new Blob([length, head, ...files.map(f => f.file)]), 'application/octet-stream');
    await refreshLists();
    const existing = docs.projects.projects.find(p => p.slug === slug);
    if (!existing && result.entry) { docs.projects.projects.push(result.entry); touch(); }
    let text = existing ? `apps/${slug}/ 換成新的檔案了，清單裡原本的設定沒動。`
      : `放好了：apps/${slug}/（${result.files} 個檔案）。看一下標題、簡介和分類，按下面的「存檔」才會出現在網站上。`;
    if (existing && existing.url !== `apps/${slug}/`) text += ` 這筆作品的連結目前是 ${existing.url}，不是 apps/${slug}/。`;
    note = { kind: result.warnings.length ? 'warn' : 'ok', text, list: result.warnings };
    Object.assign(view, { pending: null, tab: 'projects', project: slug });
  } catch (error) {
    note = { kind: 'error', text: error.message };
  }
  render();
}

// ---- 網站文字 ----

function textTab() {
  const s = docs.site;
  return el('div', { class: 'stack narrow' },
    el('h2', { class: 'page-title' }, '網站文字'),
    el('section', { class: 'card' }, el('h3', {}, '基本資料'),
      el('div', { class: 'grid two' },
        field('名字', input(s.name, v => { s.name = v; })),
        field('GitHub 網址', input(s.github, v => { s.github = v.trim() || null; }, { placeholder: 'https://github.com/…' })))),
    el('section', { class: 'card' }, el('h3', {}, '介紹'),
      pair('自我介紹', s, 'intro', { multi: true, hint: '首頁最上面的那段話。' }),
      pair('關於我', s, 'about', { multi: true })),
    el('section', { class: 'card' }, el('h3', {}, '照片'),
      imagePicker(s.photo, v => { s.photo = v; }, '還沒有照片（網站會顯示「照片待補」）')),
    el('section', { class: 'card' }, el('h3', {}, '頁面名稱'),
      el('p', { class: 'hint' }, '選單上看到的名字。取消勾選就不會出現在網站上。要加新頁面或改內容，到「頁面與板塊」。'),
      s.pages.map(page => el('div', { class: 'page-row' },
        checkbox(page.show, v => { page.show = v; }, '顯示'),
        el('div', { class: 'pair' },
          input(page.label?.zh, v => { page.label = { ...page.label, zh: v }; }, { 'aria-label': `${page.id} 的中文名稱`, lang: 'zh-Hant' }),
          input(page.label?.en, v => { page.label = { ...page.label, en: v }; }, { 'aria-label': `${page.id} 的英文名稱`, lang: 'en' }))))));
}

// ---- 主題 ----

const SHOW_NAMES = [['auto', '有內容才公開（建議）'], ['true', '一定公開'], ['false', '不公開']];

/** site.json 的 topics：AI、交易、程式這種領域。文章（data/posts.json）與日誌（data/log.json）還沒有表單，欄位說明在 core/README.md。 */
function topicsTab() {
  const s = docs.site;
  s.topics ??= [];
  const used = id => docs.projects.projects.some(p => p.topics?.includes(id));
  return el('div', { class: 'stack narrow' },
    el('h2', { class: 'page-title' }, '主題'),
    el('p', { class: 'hint' }, '作品、文章、日誌用 topics 指到這裡的代號。「有內容才公開」的主題，要等有作品、已發表的文章或日誌（範例不算）才會出現在網站上。會出現在首頁的主題那一關、頁首頁尾和主題頁。'),
    el('p', { class: 'hint' }, '文章與日誌還沒有表單：直接改 data/posts.json、posts/<代號>.<zh|en>.md、data/log.json（欄位說明在 core/README.md），再用「檢查與發布」檢查。'),
    s.topics.map((tp, i) => el('section', { class: 'card' },
      el('div', { class: 'sub-head' }, el('h3', {}, zhOf(tp.label) || tp.id, ' ', el('code', {}, tp.id)),
        rowTools(s.topics, i, () => {
          if (used(tp.id) && !confirm(`還有作品用到「${zhOf(tp.label) || tp.id}」，刪掉後存檔會被擋下來，要先把作品的主題拿掉。還是要刪嗎？`)) return;
          s.topics.splice(i, 1); touch(); render();
        })),
      pair('名稱', tp, 'label'),
      pair('首頁那一句', tp, 'line', { optional: true, hint: '英文可以空著，英文頁會顯示中文。' }),
      pair('介紹', tp, 'intro', { multi: true, optional: true, hint: '主題頁最上面那段。' }),
      el('div', { class: 'grid two' },
        field('什麼時候公開', select(String(tp.show ?? 'auto'), SHOW_NAMES, v => { tp.show = v === 'auto' ? 'auto' : v === 'true'; })),
        field('學習路線', input((tp.path ?? []).join(', '), v => { tp.path = v.split(/[,，、\s]+/).filter(Boolean); }, { placeholder: '例如：agent-architecture, mcp-basics' }),
          '文章代號（data/posts.json 的 id），照順序，用逗號分開。')),
      checkbox(tp.draft, v => { tp.draft = v; }, '介紹還是草稿（網站上會標「草稿」）'))),
    newTopicForm());
}

function newTopicForm() {
  const s = docs.site;
  const id = el('input', { type: 'text', placeholder: '代號，例如 trading', 'aria-label': '新主題的代號' });
  const hint = el('span', { class: 'hint' }, '小寫英文、數字和 -；之後不要改，作品和文章靠它指過來。');
  return el('form', { class: 'card', onsubmit(e) {
    e.preventDefault();
    const v = id.value.trim();
    if (!SLUG.test(v)) { hint.textContent = '代號只能用小寫英文、數字和 -，而且要用英文或數字開頭。'; return; }
    if (s.topics.some(t => t.id === v)) { hint.textContent = `「${v}」已經有了。`; return; }
    s.topics.push({ id: v, label: { zh: '', en: '' }, intro: null, line: null, path: [], show: 'auto', draft: true });
    touch(); render();
  } }, el('h3', {}, '新增主題'), el('div', { class: 'inline' }, id, el('button', { type: 'submit' }, '新增')), hint);
}

// ---- 經歷 ----

const DATE_HINT = '寫年（2020）或年-月（2020-09）；不知道就空著，網站會顯示「待補」。';
const trackName = id => zhOf(docs.site.tracks?.find(t => t.id === id)?.label) || id || '沒有分類';

function journeyTab() {
  const s = docs.site;
  s.tracks ??= [];
  s.journey ??= [];
  const current = s.journey.find(j => j.id === view.entry);
  const sorted = sortJourney(s.tracks, s.journey);
  const groups = [...s.tracks.map(t => t.id), ...new Set(sorted.map(j => j.track).filter(id => !s.tracks.some(t => t.id === id)))];
  return el('div', { class: 'split' },
    el('aside', { class: 'side' },
      el('p', { class: 'side-title' }, `${s.journey.length} 筆經歷（照網站上的順序）`),
      groups.map(id => el('div', { class: 'journey-group' },
        el('p', { class: 'side-title' }, trackName(id)),
        el('ul', { class: 'items' }, sorted.filter(j => j.track === id).map(j => el('li', {},
          button([el('span', { class: 'item-title' }, zhOf(j.title) || j.id),
            el('span', { class: 'item-meta' }, [period(j, 'zh') ?? '還沒有時間', j.placeholder && '待補'].filter(Boolean).join(' · '))],
          () => { view.entry = j.id; note = null; render(); }, { class: 'item', 'aria-current': j === current ? 'true' : null })))),
        sorted.some(j => j.track === id) ? null : el('p', { class: 'hint' }, '這一類還沒有。'))),
      newEntryForm(), tracksBox()),
    el('section', { class: 'editor' }, current ? entryForm(current)
      : el('p', { class: 'empty' }, '從左邊選一筆來改，或新增一筆。同一類裡會自動照時間排，新的在前，沒有時間的放最後。')));
}

function entryForm(j) {
  j.details ??= [];
  const s = docs.site;
  const tracks = s.tracks.map(t => [t.id, zhOf(t.label) || t.id]);
  if (!tracks.some(([id]) => id === j.track)) tracks.push([j.track ?? '', j.track || '（沒有分類）']);
  const isNow = j.to === NOW;
  const date = (value, set, attrs) => input(value, v => { set(v.trim() || null); }, { placeholder: '2020 或 2020-09', inputmode: 'numeric', ...attrs });
  const shown = period(j, 'zh');
  return el('div', { class: 'card' },
    el('div', { class: 'card-head' }, el('h2', {}, zhOf(j.title) || j.id), el('code', {}, j.id)),
    field('分類', select(j.track, tracks, v => { j.track = v; render(); })),
    pair('標題', j, 'title'),
    pair('單位（可以不填）', j, 'org', { optional: true, hint: '學校、公司或主辦單位。' }),
    el('div', { class: 'grid two' },
      field('開始', date(j.from, v => { j.from = v; }, { 'aria-label': '開始時間' })),
      el('div', { class: 'field' }, el('span', { class: 'label' }, '結束'),
        date(isNow ? '' : j.to, v => { j.to = v; }, { 'aria-label': '結束時間', disabled: isNow, placeholder: isNow ? '至今' : '2020 或 2020-09' }),
        el('label', { class: 'check' }, el('input', { type: 'checkbox', checked: isNow, onchange: e => {
          j.to = e.target.checked ? NOW : null;
          touch();
          render();
        } }), '到現在（至今）'))),
    el('p', { class: 'hint journey-period' }, [DATE_HINT, shown ? `網站上會寫：${shown}` : null, bad(j) ? '時間的格式不對，存檔時會列出來。' : null].filter(Boolean).join(' ')),
    pair('簡介（可以不填）', j, 'summary', { multi: true, optional: true }),
    el('div', { class: 'field' }, el('span', { class: 'label' }, j.details.length ? `細節（${j.details.length}）` : '細節'),
      j.details.length ? null : el('p', { class: 'hint' }, '一條一件事，例如做了什麼、得了什麼。可以不填。'),
      j.details.map((d, i) => el('div', { class: 'sub-card' },
        el('div', { class: 'sub-head' }, el('span', { class: 'label' }, `第 ${i + 1} 條`),
          rowTools(j.details, i, () => { j.details.splice(i, 1); touch(); render(); })),
        pair('內容', j.details, i, { multi: true }))),
      button('再加一條細節', () => { j.details.push({ zh: '', en: '' }); touch(); render(); })),
    field('連結（可以不填）', input(j.link, v => { j.link = v.trim() || null; }, { placeholder: 'https://…' }), '例如學校、比賽或作品的網頁。'),
    checkbox(j.placeholder, v => { j.placeholder = v; }, '這一筆還是待補的佔位（真的資料填好後取消勾選）'),
    el('div', { class: 'card-foot' }, button('刪除這一筆', () => {
      if (!confirm(`刪除「${zhOf(j.title) || j.id}」這一筆經歷？`)) return;
      s.journey.splice(s.journey.indexOf(j), 1);
      view.entry = null;
      touch();
      render();
    }, { class: 'danger' })));
}
const bad = j => [j.from, j.to].some(v => v != null && v !== NOW && !DATE.test(v)) || j.from === NOW;

function newEntryForm() {
  const s = docs.site;
  const track = el('select', { 'aria-label': '新經歷的分類' }, s.tracks.map(t => el('option', { value: t.id }, zhOf(t.label) || t.id)));
  const hint = el('span', { class: 'hint' }, '先挑分類，新增後在右邊填內容。');
  return el('form', { class: 'side-box', onsubmit(e) {
    e.preventDefault();
    if (!track.value) { hint.textContent = '先在下面的「經歷分類」加一個分類。'; return; }
    let n = 1;
    while (s.journey.some(j => j.id === `${track.value}-${n}`)) n++;
    const id = `${track.value}-${n}`;
    s.journey.push({ id, track: track.value, title: { zh: '', en: '' }, org: null, from: null, to: null, summary: null, details: [], link: null, placeholder: false });
    view.entry = id;
    touch();
    render();
  } }, el('p', { class: 'side-title' }, '新增一筆'), el('div', { class: 'inline' }, track, el('button', { type: 'submit' }, '新增')), hint);
}

function tracksBox() {
  const s = docs.site;
  const used = id => s.journey.some(j => j.track === id);
  const id = el('input', { type: 'text', placeholder: '代號', 'aria-label': '新分類的代號' });
  const zh = el('input', { type: 'text', placeholder: '中文', 'aria-label': '新分類的中文名稱' });
  const en = el('input', { type: 'text', placeholder: 'English', 'aria-label': '新分類的英文名稱' });
  const hint = el('span', { class: 'hint' }, '網站上照這個順序分組。名稱可以直接改；代號不能改。');
  return el('details', { class: 'side-box', open: view.tracksOpen, ontoggle: e => { view.tracksOpen = e.target.open; } },
    el('summary', {}, '經歷分類'),
    s.tracks.map((t, i) => el('div', { class: 'cat-row track-row' },
      el('code', {}, t.id),
      input(t.label?.zh, v => { t.label = { ...t.label, zh: v }; }, { 'aria-label': `${t.id} 的中文名稱` }),
      input(t.label?.en, v => { t.label = { ...t.label, en: v }; }, { 'aria-label': `${t.id} 的英文名稱` }),
      el('div', { class: 'tools' },
        button('↑', () => move(s.tracks, i, -1), { title: '往上移', 'aria-label': `${t.id} 往上移`, disabled: i === 0 }),
        button('↓', () => move(s.tracks, i, 1), { title: '往下移', 'aria-label': `${t.id} 往下移`, disabled: i === s.tracks.length - 1 }),
        used(t.id) ? el('span', { class: 'cat-used', title: '有經歷在用，不能刪' }, '使用中')
          : button('刪除', () => { s.tracks.splice(i, 1); touch(); render(); }, { class: 'quiet' })))),
    el('form', { class: 'cat-row cat-new track-row', onsubmit(e) {
      e.preventDefault();
      const key = id.value.trim();
      if (!SLUG.test(key)) { hint.textContent = '代號只能用小寫英文、數字和 -。'; return; }
      if (s.tracks.some(t => t.id === key)) { hint.textContent = '這個代號已經有了。'; return; }
      s.tracks.push({ id: key, label: { zh: zh.value.trim(), en: en.value.trim() } });
      touch();
      render();
    } }, id, zh, en, el('button', { type: 'submit' }, '加入')), hint);
}

// ---- 頁面與板塊 ----

const NEW_BLOCK = {
  text: () => ({ type: 'text', text: { zh: '', en: '' } }),
  projects: () => ({ type: 'projects', slugs: [] }),
  links: () => ({ type: 'links', items: [{ label: { zh: '', en: '' }, url: '' }] }),
  image: () => ({ type: 'image', url: '', alt: { zh: '', en: '' } }),
  embed: () => ({ type: 'embed', url: '' }),
};

function pagesTab() {
  const pages = docs.site.pages;
  const current = pages.find(p => p.id === view.page);
  return el('div', { class: 'split' },
    el('aside', { class: 'side' },
      el('p', { class: 'side-title' }, '頁面（照選單順序）'),
      el('ul', { class: 'items' }, pages.map((page, i) => el('li', { class: 'item-row' },
        button([el('span', { class: 'item-title' }, zhOf(page.label) || page.id),
          el('span', { class: 'item-meta' }, [page.show ? null : '隱藏', page.blocks?.length ? `${page.blocks.length} 個板塊` : null].filter(Boolean).join(' · '))],
        () => { view.page = page.id; note = null; render(); }, { class: 'item', 'aria-current': page === current ? 'true' : null }),
        el('div', { class: 'tools' },
          button('↑', () => move(pages, i, -1), { title: '往上移', 'aria-label': `${page.id} 往上移`, disabled: i === 0 }),
          button('↓', () => move(pages, i, 1), { title: '往下移', 'aria-label': `${page.id} 往下移`, disabled: i === pages.length - 1 }))))),
      newPageForm()),
    el('section', { class: 'editor' }, current ? pageForm(current) : el('p', { class: 'empty' }, '從左邊選一頁。')));
}

function newPageForm() {
  const id = el('input', { type: 'text', placeholder: '代號，例如 talks', 'aria-label': '新頁面的代號' });
  const zh = el('input', { type: 'text', placeholder: '中文名稱', 'aria-label': '新頁面的中文名稱' });
  const en = el('input', { type: 'text', placeholder: 'English', 'aria-label': '新頁面的英文名稱' });
  const hint = el('span', { class: 'hint' }, '網址會是 page.html?id=代號。');
  return el('form', { class: 'side-box', onsubmit(e) {
    e.preventDefault();
    const key = id.value.trim();
    if (!SLUG.test(key)) { hint.textContent = '代號只能用小寫英文、數字和 -。'; return; }
    if (docs.site.pages.some(p => p.id === key)) { hint.textContent = '這個代號已經有了。'; return; }
    docs.site.pages.push({ id: key, file: `page.html?id=${key}`, label: { zh: zh.value.trim(), en: en.value.trim() }, show: true, blocks: [] });
    view.page = key;
    touch();
    render();
  } }, el('p', { class: 'side-title' }, '新增一頁'), id, el('div', { class: 'pair' }, zh, en), el('button', { type: 'submit' }, '新增'), hint);
}

function pageForm(page) {
  page.blocks ??= [];
  const custom = page.file?.startsWith('page.html');
  const type = el('select', { 'aria-label': '板塊種類' }, Object.entries(BLOCK_NAMES).map(([v, label]) => el('option', { value: v }, label)));
  return el('div', { class: 'stack' },
    el('div', { class: 'card' },
      el('div', { class: 'card-head' }, el('h2', {}, zhOf(page.label) || page.id), el('code', {}, page.file)),
      pair('名稱', page, 'label'),
      checkbox(page.show, v => { page.show = v; }, '顯示在網站上'),
      custom ? el('div', { class: 'card-foot' }, button('刪除這一頁', () => {
        if (!confirm(`刪除「${zhOf(page.label) || page.id}」這一頁和它的板塊？`)) return;
        docs.site.pages.splice(docs.site.pages.indexOf(page), 1);
        view.page = null;
        touch();
        render();
      }, { class: 'danger' })) : el('p', { class: 'hint' }, '版型內建的頁面不能刪，可以取消「顯示」。')),
    el('h3', { class: 'section-title' }, page.blocks.length ? `板塊（${page.blocks.length}）` : '板塊'),
    page.blocks.length ? null : el('p', { class: 'empty' }, '這一頁還沒有板塊。'),
    page.blocks.map((b, i) => blockCard(page, b, i)),
    el('div', { class: 'card add-block' }, el('span', { class: 'label' }, '加一個板塊'), type,
      button('加入', () => { page.blocks.push(NEW_BLOCK[type.value]()); touch(); render(); })));
}

function blockCard(page, b, i) {
  return el('div', { class: 'card block-card' },
    el('div', { class: 'sub-head' }, el('strong', {}, `${i + 1}. ${BLOCK_NAMES[b.type] ?? b.type}`),
      rowTools(page.blocks, i, () => { if (confirm('刪除這個板塊？')) { page.blocks.splice(i, 1); touch(); render(); } })),
    BLOCK_NAMES[b.type] ? pair('標題（可以不填）', b, 'title', { optional: true }) : null,
    blockBody(b));
}

function blockBody(b) {
  if (b.type === 'text') return pair('內容', b, 'text', { multi: true, hint: '空一行就是新段落。' });
  if (b.type === 'projects') {
    const byCategory = !b.slugs?.length && b.category !== undefined;
    const cats = Object.entries(docs.projects.categories).map(([id, label]) => [id, zhOf(label) || id]);
    const mode = (value, label) => el('label', { class: 'check' }, el('input', { type: 'radio', name: `mode-${Math.random()}`, checked: byCategory === value,
      onchange: () => {
        if (value) { delete b.slugs; b.category = cats[0]?.[0]; } else { delete b.category; b.slugs = []; }
        touch();
        render();
      } }), label);
    return el('div', { class: 'field' },
      el('div', { class: 'inline' }, mode(false, '自己挑作品'), mode(true, '放整個分類')),
      byCategory ? select(b.category, cats, v => { b.category = v; }, { 'aria-label': '分類' })
        : el('div', { class: 'checks' }, docs.projects.projects.map(p => checkbox(b.slugs?.includes(p.slug), on => {
          b.slugs = on ? [...(b.slugs ?? []), p.slug] : (b.slugs ?? []).filter(s => s !== p.slug);
        }, zhOf(p.title) || p.slug))));
  }
  if (b.type === 'links') {
    b.items ??= [];
    return el('div', { class: 'field' },
      b.items.map((item, i) => el('div', { class: 'sub-card' },
        el('div', { class: 'sub-head' }, el('span', { class: 'label' }, `連結 ${i + 1}`),
          rowTools(b.items, i, () => { b.items.splice(i, 1); touch(); render(); })),
        pair('文字', item, 'label'),
        field('網址', input(item.url, v => { item.url = v.trim(); }, { placeholder: 'https://… 或網站裡的路徑' })))),
      button('再加一個連結', () => { b.items.push({ label: { zh: '', en: '' }, url: '' }); touch(); render(); }));
  }
  if (b.type === 'image') {
    return el('div', {}, el('div', { class: 'field' }, el('span', { class: 'label' }, '圖片'),
      imagePicker(b.url, v => { b.url = v ?? ''; }, '還沒選圖片')), pair('圖片說明（給看不到圖的人）', b, 'alt'));
  }
  if (b.type === 'embed') {
    return field('要嵌入的頁面', input(b.url, v => { b.url = v.trim(); }, { list: 'app-urls', placeholder: 'apps/代號/ 或 https://…' }),
      '通常是網站裡的作品，例如 apps/guitar/。外面的網站不一定允許被嵌入。');
  }
  return el('p', { class: 'hint' }, 'studio 不認得這種板塊，會原樣保留。');
}

// ---- 最近動態 ----

/** site.json 的 activity；第一次改的時候才建立，沒改過就不會多出這個欄位。 */
const act = () => (docs.site.activity ??= {});
const ITEM_TYPES = { release: '發布', commits: 'commit' };

function activityTab() {
  const a = docs.site.activity ?? {};
  const today = dayIn(new Date());
  const thisWeek = isoWeek(today);
  return el('div', { class: 'stack narrow' },
    el('h2', { class: 'page-title' }, '最近動態'),
    el('p', { class: 'hint' }, '首頁的「最近」那一關和日誌頁。GitHub 上的公開活動每天自動更新（data/activity.json）；這裡寫的是手寫的部分，改完按下面的「存檔」。'),
    nowCard(a, today), focusCard(a), weeksCard(a, thisWeek), reposCard(a), itemsCard(a));
}

function nowCard(a, today) {
  const now = a.now;
  const card = (...children) => el('section', { class: 'card' }, el('h3', {}, '正在做'),
    el('p', { class: 'hint' }, '首頁最上面那一行。過了到期日就自動不顯示。'), ...children);
  if (!now) return card(button('寫一個「正在做」', () => {
    act().now = { text: { zh: '', en: '' }, since: today, until: addDays(today, 14) };
    touch(); render();
  }));
  return card(pair('在做什麼', now, 'text'),
    el('div', { class: 'grid two' },
      field('開始日', input(now.since, v => { now.since = v || null; }, { type: 'date' })),
      field('到期日', input(now.until, v => { now.until = v || null; }, { type: 'date' }), '空著就不會過期。')),
    now.until && now.until < today ? el('p', { class: 'hint is-warn' }, '已經過了到期日，網站上不會顯示。') : null,
    el('div', { class: 'card-foot' }, button('拿掉', () => { delete act().now; touch(); render(); }, { class: 'quiet' })));
}

function focusCard(a) {
  const picked = a.focus ?? [];
  return el('section', { class: 'card' }, el('h3', {}, '最近在忙'),
    el('p', { class: 'hint' }, `首頁「最近」那一關的「最近在忙」：勾選現在花最多時間的作品（最多 ${MAX_FOCUS} 件，照勾的順序列）。不勾就不顯示這一格。跟作品的「放在首頁的主要作品」是兩回事。`),
    el('div', { class: 'checks' }, docs.projects.projects.map(p => checkbox(picked.includes(p.slug), on => {
      const rest = (act().focus ?? []).filter(x => x !== p.slug);
      act().focus = on ? [...rest, p.slug] : rest;
      if (!act().focus.length) delete act().focus;
    }, zhOf(p.title) || p.slug))),
    picked.length > MAX_FOCUS ? el('p', { class: 'hint is-warn' }, `勾了 ${picked.length} 件，最多 ${MAX_FOCUS} 件，存檔時會被擋下。`) : null);
}

function weeksCard(a, thisWeek) {
  const weeks = [...(a.weeks ?? [])].sort((x, y) => x.week < y.week ? 1 : -1);
  const range = w => { const r = weekRange(w); return r ? `${r.from} ～ ${r.to}` : '週的格式不對'; };
  return el('section', { class: 'card' }, el('h3', {}, '每週一句話'),
    el('p', { class: 'hint' }, '寫一句這週在做什麼，網站的「這週」會顯示。可以只寫幾週。'),
    weeks.some(w => w.week === thisWeek) ? null : button(`寫這週的一句話（${thisWeek}）`, () => {
      (act().weeks ??= []).push({ week: thisWeek, text: { zh: '', en: '' } });
      touch(); render();
    }),
    weeks.map(w => el('div', { class: 'sub-card' },
      el('div', { class: 'sub-head' }, el('span', { class: 'label' }, `${w.week}（${range(w.week)}）`),
        button('刪除', () => { act().weeks = act().weeks.filter(x => x !== w); touch(); render(); }, { class: 'quiet' })),
      pair('這週', w, 'text'))));
}

function reposCard(a) {
  const list = allowList(a, docs.projects.projects);
  const excluded = new Set((a.exclude ?? []).map(r => r.toLowerCase()));
  return el('section', { class: 'card' }, el('h3', {}, '要列哪些 repo'),
    el('p', { class: 'hint' }, '作品的「原始碼」是 GitHub repo 的會自動列進來；取消勾選就不列。只會抓公開的 repo。'),
    list.fromProjects.length ? el('div', { class: 'checks' }, list.fromProjects.map(r => checkbox(!excluded.has(r.toLowerCase()), on => {
      const rest = (act().exclude ?? []).filter(x => x.toLowerCase() !== r.toLowerCase());
      act().exclude = on ? rest : [...rest, r];
    }, r.split('/')[1]))) : el('p', { class: 'empty' }, '還沒有作品填 GitHub 的原始碼網址。'),
    field('額外的公開 repo', input((a.repos ?? []).join(', '), v => { act().repos = v.split(/[,，、\s]+/).map(x => x.trim()).filter(Boolean); },
      { placeholder: '帳號/名稱, 帳號/名稱' }),
      '用逗號分開。注意：這裡的名字會寫進公開的 data/site.json，只填公開的 repo；作品已經有的不用寫。'));
}

function itemsCard(a) {
  const file = S.activity;
  const hide = new Set(a.hide ?? []), pin = new Set(a.pin ?? []);
  const status = el('span', { class: 'hint' });
  const toggle = (key, id, on) => { const rest = (act()[key] ?? []).filter(x => x !== id); act()[key] = on ? [...rest, id] : rest; };
  const go = button('重新抓一次', async () => {
    go.disabled = true;
    status.textContent = '抓取中…（大約十幾秒）';
    try {
      const result = await api('/api/refresh-activity', '');
      Object.assign(S, { activity: result.activity, changed: result.changed });
      note = { kind: result.written ? 'ok' : 'warn', text: result.message + (result.written ? ' data/activity.json 要跟著 commit 才會上網站。' : '') };
    } catch (error) { note = { kind: 'error', text: error.message }; }
    render();
  });
  return el('section', { class: 'card' }, el('h3', {}, '自動項目'),
    el('p', { class: 'hint' }, file ? `本機資料日期 ${file.generated ?? '不明'}（${file.source === 'actions' ? 'GitHub Actions 產生' : '這台電腦產生'}），${Object.keys(file.repos ?? {}).length} 個 repo。`
      : '本機還沒有 data/activity.json。按「重新抓一次」，或等每天的自動更新後 git pull。'),
    el('div', { class: 'inline' }, go, status),
    el('p', { class: 'hint' }, '只連到 GitHub、不帶任何 token；未登入每小時 60 次，一次大約用 30～50 次（所以一小時大約只能抓一次）。用的是已經存檔的設定（改了要列的 repo 先存檔）。'),
    file?.items?.length ? el('ul', { class: 'activity-items' }, file.items.map(i => el('li', {},
      el('span', {}, `${i.date} · ${i.repo.split('/')[1]} · ${i.type === 'release' ? `發布 ${i.tag}` : `${i.count} 個 ${ITEM_TYPES.commits}`}`), ' ',
      checkbox(hide.has(i.id), on => toggle('hide', i.id, on), '藏起來'), ' ',
      checkbox(pin.has(i.id), on => toggle('pin', i.id, on), '釘選在最前面')))) : null);
}

// ---- 文章審核 ----

const KIND_NAMES = { article: '原創', tutorial: '教學', note: '精選筆記', research: '研究專欄' };
const STATUS_NAMES = { published: '已發表', planned: '規劃中' };

/**
 * data/posts.json 的每篇文章一列，三態（core/posts.js reviewState）：未審（不寫 reviewed）、待終審（"reviewed": "final"，訪客仍看不到）、
 * 已審（"reviewed": true，公開）。點一下就馬上寫回，不用按下面的「存檔」。上面的篩選可以只看某一態，例如把待終審的抓出來交給 AI 做最後檢查。
 */
const REVIEW_FILTERS = [['all', '全部'], ['hidden', '還沒公開（未審＋待終審）'], ...REVIEW_STATES.map(s => [s, REVIEW_LABELS[s]])];
const reviewMatches = (p, f) => f === 'all' || (f === 'hidden' ? p.review !== 'reviewed' : p.review === f);
/** 給 AI 或命令列用的一行：hash、代號、標題、正文檔（跟 node tools/inventory.mjs --list 同一個格式）。 */
const reviewLine = p => [p.hash ?? '-', p.id, p.title, p.langs.map(l => `posts/${p.id}.${l}.md`).join(',') || '-'].join('\t');

function reviewTab() {
  const posts = S.posts;
  const intro = el('p', { class: 'hint' }, '每篇三種狀態：「未審」還沒看過；「待終審」你初審過、還在做最後確認（例如交給 AI 再檢查一次），一般訪客仍然看不到；「已審」才公開。',
    '沒公開的只有開發者模式看得到——先按「在網站上看」（會用開發者模式打開預覽）把內容看過。點選會馬上寫進 data/posts.json，不用按下面的「存檔」；放上網站一樣要 commit、push（見「檢查與發布」）。');
  if (!posts) return el('div', { class: 'stack' }, el('h2', { class: 'page-title' }, '文章審核'), intro,
    el('p', { class: 'empty' }, '找不到 data/posts.json，或它的格式壞了。'));
  const count = f => posts.filter(p => reviewMatches(p, f)).length, published = posts.filter(p => p.status === 'published').length;
  const filter = REVIEW_FILTERS.some(([f]) => f === view.reviewFilter) ? view.reviewFilter : 'all';
  const shown = posts.filter(p => reviewMatches(p, filter));
  const listable = shown.filter(p => p.status !== 'planned');   // 規劃中沒有正文，跟 --list 一樣不列
  const setState = async (p, state, input) => {
    input.disabled = true;
    try {
      const result = await api('/api/review', JSON.stringify({ id: p.id, state }), 'application/json');
      Object.assign(S, { posts: result.posts, changed: result.changed });
      note = { kind: 'ok', text: `改成「${REVIEW_LABELS[state]}」：${p.title}。data/posts.json 要 commit、push 才會上網站。` };
    } catch (error) { note = { kind: 'error', text: error.message }; }
    render();
  };
  const row = p => {
    const states = el('div', { class: 'review-states', role: 'radiogroup', 'aria-label': `${p.title}：審核狀態` },
      REVIEW_STATES.map(state => el('label', { class: `review-state is-${state}` },
        el('input', { type: 'radio', name: `review-${p.id}`, value: state, checked: p.review === state,
          onchange: e => setState(p, state, e.target) }), REVIEW_LABELS[state])));
    return el('tr', { class: `is-${p.review}` },
      el('td', { class: 'review-check' }, states),
      el('td', {}, el('div', { class: 'review-title' }, p.title), el('code', { class: 'hint' }, p.hash ? `${p.hash} · ${p.id}` : p.id)),
      el('td', {}, KIND_NAMES[p.kind] ?? p.kind ?? '—'),
      el('td', {}, STATUS_NAMES[p.status] ?? p.status ?? '—', p.sample ? el('span', { class: 'hint' }, '（範例）') : null),
      el('td', {}, p.series ? `${p.series.id}${p.series.order ? ` #${p.series.order}` : ''}` : el('span', { class: 'hint' }, '—')),
      el('td', {}, el('a', { href: `${S.preview}/post.html?id=${encodeURIComponent(p.id)}&dev=1`, target: '_blank', rel: 'noopener noreferrer' }, '在網站上看')));
  };
  const copied = el('span', { class: 'hint', role: 'status' });
  const copy = listable.length && filter !== 'all' ? el('button', { type: 'button', class: 'secondary', onclick: async () => {
    try { await navigator.clipboard.writeText(listable.map(reviewLine).join('\n') + '\n'); copied.textContent = `已複製 ${listable.length} 篇（hash、代號、標題、正文檔）。`; }
    catch { copied.textContent = '瀏覽器不讓複製；改用命令列：node tools/inventory.mjs --list final'; }
  } }, '複製這份清單') : null;
  return el('div', { class: 'stack' },
    el('h2', { class: 'page-title' }, '文章審核'), intro,
    el('section', { class: 'card' },
      el('div', { class: 'review-head' },
        el('strong', { class: 'review-count' }, `已審 ${count('reviewed')}／待終審 ${count('final')}／未審 ${count('unreviewed')}／全部 ${posts.length}（已發表 ${published}）`)),
      el('div', { class: 'review-filters', role: 'radiogroup', 'aria-label': '只看哪一種' },
        REVIEW_FILTERS.map(([f, label]) => el('label', { class: 'check' },
          el('input', { type: 'radio', name: 'review-filter', value: f, checked: filter === f, onchange: () => { view.reviewFilter = f; render(); } }),
          `${label}（${count(f)}）`))),
      filter === 'final' ? el('p', { class: 'hint' }, '待終審的清單也可以從命令列拿：node tools/inventory.mjs --list final（每行 hash、代號、標題、正文檔，方便整批丟給 AI 檢查）。') : null,
      copy ? el('div', { class: 'inline' }, copy, copied) : null,
      shown.length ? el('table', { class: 'review-table' },
        el('thead', {}, el('tr', {}, ['審核', '標題', '類型', '狀態', '系列', ''].map(h => el('th', {}, h)))),
        el('tbody', {}, shown.map(row)))
        : el('p', { class: 'empty' }, !posts.length ? 'posts.json 裡還沒有文章。' : filter === 'hidden' || filter === 'unreviewed' ? '全部都審過了。' : '這一種目前沒有文章。')));
}

// ---- 檢查與發布 ----

function publishTab() {
  const uploads = S.images.some(i => i.startsWith('assets/uploads/'));
  const paths = S.changed.length ? S.changed : ['data/site.json', 'data/lab-projects.json', 'apps', ...(uploads ? ['assets/uploads'] : [])];
  const commands = [`git add ${paths.join(' ')}`, 'git commit -m "Update site content"', 'git push'].join('\n');
  const copy = button('複製', async () => {
    try { await navigator.clipboard.writeText(commands); copy.textContent = '複製好了'; } catch { copy.textContent = '請自己選取複製'; }
  });
  // the site's pages that exist (one layout, pages in the root), then the gallery of the eight themes
  const pageLinks = (S.sitePages ?? []).length ? [['首頁', 'index.html'], ...docs.site.pages.filter(p => p.show && p.file !== 'index.html')
    .map(p => [zhOf(p.label) || p.id, p.file]).filter(([, file]) => S.sitePages.includes(file.split('?')[0])),
    ...(S.sitePages.includes('index_style.html') ? [['八種主題', 'index_style.html']] : [])] : [];
  return el('div', { class: 'stack narrow' },
    el('h2', { class: 'page-title' }, '檢查與發布'),
    el('section', { class: 'card' }, el('h3', {}, '檢查'),
      errors.length ? el('ul', { class: 'error-list' }, errors.map(e => el('li', {}, e)))
        : el('p', { class: 'ok-line' }, dirty ? '上次存檔的內容沒有問題。按存檔時會再檢查一次。' : '目前的內容沒有問題。')),
    el('section', { class: 'card' }, el('h3', {}, '預覽'),
      el('p', { class: 'hint' }, '預覽看到的是已經存檔的內容；改完先存檔再看。會在新分頁打開。'),
      pageLinks.length ? el('ul', { class: 'designs' }, el('li', {},
        el('strong', {}, '網站'),
        el('span', { class: 'links' }, pageLinks.map(([label, file]) =>
          el('a', { href: `${S.preview}/${file}`, target: '_blank', rel: 'noopener noreferrer' }, label)))))
        : el('p', {}, '找不到網站的首頁（index.html）。可以先看 ',
          el('a', { href: `${S.preview}/`, target: '_blank', rel: 'noopener noreferrer' }, '預覽的根目錄'), '。')),
    el('section', { class: 'card' }, el('h3', {}, '放上網站'),
      dirty ? el('p', { class: 'hint is-warn' }, '還有修改沒存，先按下面的「存檔」。') : null,
      el('p', {}, '在網站資料夾打開終端機，貼上這三行。推上去之後，GitHub Pages 過一兩分鐘就會更新。'),
      el('div', { class: 'code' }, el('pre', {}, commands), copy),
      el('p', { class: 'hint' }, S.changed.length ? '第一行列的是這次 studio 改過的檔案。'
        : '這次還沒有存過東西，所以列出 studio 會改到的地方。不確定的話先用 git status 看看改了什麼。'),
      el('p', { class: 'hint' }, 'studio 不會自己 commit 或 push，什麼時候放上網站由你決定。')));
}

// ---- 開始 ----

addEventListener('beforeunload', e => { if (dirty) e.preventDefault(); });
try {
  load(await api('/api/state'));
  view.project = docs.projects.projects[0]?.slug;
  view.page = docs.site.pages[0]?.id;
  render();
} catch (error) {
  document.querySelector('#main').replaceChildren(el('div', { class: 'note is-error', role: 'alert' }, el('p', {}, error.message)));
}
