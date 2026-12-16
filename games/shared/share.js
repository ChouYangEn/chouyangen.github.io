// "Share my score": the card a player posts after a run. scoreboard.js puts a Share button on every end card (data-scores), so every
// score game has it without touching the game. No libraries, no innerHTML, no network requests: the picture is drawn on a canvas here,
// and the social buttons are plain links that open the app's own share page in a new tab.
//
// The panel: a 1080×1350 picture (game, score, where it placed, the player's name, the game's address), then
//   - "Share…" through the phone's share sheet with the picture attached (navigator.share with files, where canShare says it works),
//     or text and link only where files are not supported
//   - LINE, X, Facebook, Threads and Telegram share links, "Copy text and link", "Save picture"
// The shared address is the game's public page with ?ref=share (no player data in it). The text and the picture follow the page language.
import { GAMES, configOf, gameOf, formatScore, dayKey, hashString } from './scores.js';

export const SITE = 'https://chouyangen.github.io/';
export const CARD_W = 1080, CARD_H = 1350;

/** Each score game's title and public page (titles as in data/lab-projects.json; a test keeps them in step). */
export const GAME_INFO = {
  'sky-hop': { zh: '天空跳躍', en: 'Sky Hop', path: 'games/sky-hop/' },
  'tiny-drive': { zh: '小小開車', en: 'Tiny Drive', path: 'games/tiny-drive/' },
  'paper-boat': { zh: '小紙船', en: 'Paper Boat', path: 'games/paper-boat/' },
  'snack-train': { zh: '點心小火車', en: 'Snack Train', path: 'games/snack-train/' },
  'catch-star': { zh: '接住小星星', en: 'Catch the Little Star', path: 'playground/crazy-game/' },
  'sprout-crew': { zh: '芽芽小隊', en: 'Sprout Crew', path: 'games/sprout-crew/' },
  'castle-clash': { zh: '城堡大作戰', en: 'Castle Clash', path: 'games/castle-clash/' },
  'egg-kitchen': { zh: '蛋蛋小廚房', en: 'Egg Kitchen', path: 'games/egg-kitchen/' },
  'nest-escape': { zh: '逃出蟻穴', en: 'Nest Escape', path: 'games/nest-escape/' },
  'castle-realm': { zh: '城堡王國', en: 'Castle Realm', path: 'games/castle-realm/' },
};

/** The board's game title and mode name: { zh, en, mode: { zh, en } | null }. */
export function titleOf(slug) {
  const info = GAME_INFO[gameOf(slug)];
  if (!info) return null;
  const modes = Object.keys(GAMES).filter(k => gameOf(k) === gameOf(slug));
  return { zh: info.zh, en: info.en, mode: modes.length > 1 ? configOf(slug)?.mode ?? null : null };
}
/** The address that goes into the post: the game's public page, marked as coming from a share. */
export function shareUrl(slug) {
  const info = GAME_INFO[gameOf(slug)];
  const url = new URL(info ? info.path : 'games/', SITE);
  url.searchParams.set('ref', 'share');
  return url.href;
}

export const words = {
  share: { zh: '分享成績', en: 'Share' },
  title: { zh: '分享這一局', en: 'Share this run' },
  sheet: { zh: '分享…', en: 'Share…' },
  copy: { zh: '複製文字和連結', en: 'Copy text and link' },
  copied: { zh: '已複製，貼到任何地方都可以。', en: 'Copied. Paste it anywhere.' },
  copyFail: { zh: '請長按下面的文字複製：', en: 'Press and hold the text below to copy it:' },
  save: { zh: '儲存圖片', en: 'Save picture' },
  close: { zh: '關閉', en: 'Close' },
  alt: { zh: '{game} 成績卡：{score}', en: '{game} score card: {score}' },
  making: { zh: '正在畫成績卡…', en: 'Drawing your card…' },
  hint: { zh: '用手機的話，按「分享…」可以把圖片直接傳到 IG、LINE、Threads。', en: 'On a phone, "Share…" sends the picture straight to Instagram, LINE or Threads.' },
  // the post text
  textPoints: { zh: '我在「{game}」拿到 {score} 分{rank}！你能超過我嗎？', en: 'I scored {score} in {game}{rank}! Can you beat me?' },
  textTime: { zh: '我在「{game}」跑出 {score}{rank}！你能更快嗎？', en: 'I finished {game} in {score}{rank}! Can you go faster?' },
  rankOnline: { zh: '（線上今日第 {n} 名）', en: ' (#{n} online today)' },
  rankToday: { zh: '（今日第 {n} 名）', en: ' (#{n} today)' },
  // the picture
  brand: { zh: 'CHOU YANGEN · 小遊戲', en: 'CHOU YANGEN · MINI GAMES' },
  myScore: { zh: '我的成績', en: 'MY SCORE' },
  newBest: { zh: '新紀錄！', en: 'NEW BEST!' },
  chipToday: { zh: '今日第 {n} 名', en: '#{n} today' },
  chipAll: { zh: '歷來第 {n} 名', en: '#{n} all-time' },
  chipOnline: { zh: '線上今日第 {n} 名', en: '#{n} online today' },
  device: { zh: '（這台裝置）', en: '(this device)' },
  daily: { zh: '每日關卡', en: 'Daily run' },
  by: { zh: '玩家　{name}', en: 'Player  {name}' },
  cta: { zh: '你能超過我嗎？', en: 'Can you beat me?' },
  ctaTime: { zh: '你能更快嗎？', en: 'Can you go faster?' },
};
const say = (key, lang, vars = {}) => words[key][lang === 'zh' ? 'zh' : 'en'].replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');

/**
 * Everything the card and the post need, from one recorded run.
 * run: { slug, entry (scores.js entry), rankToday, rankAll, newBest, onlineRank?, nickname?: { zh, en } }; lang: 'zh' | 'en'.
 */
export function shareData(run, lang) {
  const config = configOf(run.slug), title = titleOf(run.slug);
  if (!config || !title || !run.entry) return null;
  const l = lang === 'zh' ? 'zh' : 'en';
  const score = formatScore(config, run.entry, l);
  const game = title.mode ? `${title[l]} · ${title.mode[l]}` : title[l];
  const rank = run.onlineRank ? say('rankOnline', l, { n: run.onlineRank }) : run.rankToday ? say('rankToday', l, { n: run.rankToday }) : '';
  const name = run.entry.n || (run.nickname ? run.nickname[l] : '');
  return {
    lang: l, slug: run.slug, unit: config.unit, title, game, score, name, daily: !!run.entry.daily, newBest: !!run.newBest,
    rankToday: run.rankToday || 0, rankAll: run.rankAll || 0, onlineRank: run.onlineRank || 0, day: run.entry.day || dayKey(),
    url: shareUrl(run.slug), text: say(config.unit === 'time' ? 'textTime' : 'textPoints', l, { game, score, rank }),
  };
}

/** The social share links for a post: [{ id, label, href }], all https, opened in a new tab. */
export function shareTargets({ url, text }) {
  const e = encodeURIComponent;
  return [
    { id: 'line', label: 'LINE', href: `https://social-plugins.line.me/lineit/share?url=${e(url)}&text=${e(text)}` },
    { id: 'x', label: 'X', href: `https://x.com/intent/tweet?text=${e(text)}&url=${e(url)}` },
    { id: 'facebook', label: 'Facebook', href: `https://www.facebook.com/sharer/sharer.php?u=${e(url)}` },
    { id: 'threads', label: 'Threads', href: `https://www.threads.net/intent/post?text=${e(`${text} ${url}`)}` },
    { id: 'telegram', label: 'Telegram', href: `https://t.me/share/url?url=${e(url)}&text=${e(text)}` },
  ];
}

/* ---------- the picture ---------- */

const FONT = '"Noto Sans TC", "PingFang TC", "Microsoft JhengHei", "Hiragino Sans", system-ui, sans-serif';
const font = (weight, size) => `${weight} ${size}px ${FONT}`;
/** The largest size ≤ size at which text fits in width (never below min). */
export function fitSize(ctx, text, weight, size, width, min = 20) {
  let s = size;
  for (; s > min; s -= 4) { ctx.font = font(weight, s); if (ctx.measureText(text).width <= width) break; }
  ctx.font = font(weight, s);
  return s;
}
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
/** A row of pills centred at y: [{ text, gold? }]. */
function chips(ctx, list, y) {
  ctx.font = font(800, 36);
  const pad = 30, gap = 18, widths = list.map(c => ctx.measureText(c.text).width + pad * 2);
  let x = (CARD_W - widths.reduce((a, b) => a + b, 0) - gap * (list.length - 1)) / 2;
  list.forEach((c, i) => {
    roundRect(ctx, x, y - 34, widths[i], 68, 34);
    ctx.fillStyle = c.gold ? '#ffd166' : 'rgba(255,255,255,.16)'; ctx.fill();
    ctx.fillStyle = c.gold ? '#1d1b33' : '#ffffff';
    ctx.textAlign = 'center'; ctx.fillText(c.text, x + widths[i] / 2, y + 2);
    x += widths[i] + gap;
  });
}
/** Draws the share card for shareData() on a 1080×1350 2D context. */
export function drawCard(ctx, d) {
  const l = d.lang, cx = CARD_W / 2;
  ctx.textBaseline = 'middle';
  // night sky to sunrise
  const bg = ctx.createLinearGradient(0, 0, 0, CARD_H);
  bg.addColorStop(0, '#1d1b33'); bg.addColorStop(0.55, '#3b2f63'); bg.addColorStop(1, '#e8875f');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, CARD_W, CARD_H);
  // the same little stars for the same game
  let seed = hashString(d.slug);
  const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < 70; i++) {
    const x = rnd() * CARD_W, y = rnd() * CARD_H * 0.75, r = 1.5 + rnd() * 3.5;
    ctx.globalAlpha = 0.25 + rnd() * 0.55; ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  // brand and game
  ctx.textAlign = 'center'; ctx.fillStyle = '#ffd166'; ctx.font = font(800, 34);
  ctx.fillText(say('brand', l), cx, 110);
  ctx.fillStyle = '#ffffff';
  fitSize(ctx, d.title[l], 900, 104, 940);
  ctx.fillText(d.title[l], cx, 220);
  const other = l === 'zh' ? d.title.en : d.title.zh;
  ctx.globalAlpha = 0.78; fitSize(ctx, other, 600, 46, 900); ctx.fillText(other, cx, 305); ctx.globalAlpha = 1;
  const tags = [d.title.mode?.[l], d.daily ? say('daily', l) : ''].filter(Boolean);
  if (tags.length) chips(ctx, tags.map(text => ({ text })), 385);
  // the score panel
  roundRect(ctx, 70, 450, CARD_W - 140, 560, 48);
  ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,255,255,.28)'; ctx.stroke();
  ctx.fillStyle = '#ffffff'; ctx.globalAlpha = 0.8; ctx.font = font(800, 36);
  ctx.fillText(d.newBest ? say('newBest', l) : say('myScore', l), cx, 525); ctx.globalAlpha = 1;
  ctx.fillStyle = d.newBest ? '#ffd166' : '#ffffff';
  fitSize(ctx, d.score, 900, 230, 860, 60);
  ctx.fillText(d.score, cx, 690);
  const ranks = [];
  if (d.onlineRank) ranks.push({ text: say('chipOnline', l, { n: d.onlineRank }), gold: true });
  if (d.rankToday) ranks.push({ text: say('chipToday', l, { n: d.rankToday }) });
  if (d.rankAll) ranks.push({ text: say('chipAll', l, { n: d.rankAll }) });
  if (ranks.length) {
    chips(ctx, ranks, 850);
    if (d.rankToday || d.rankAll) { ctx.font = font(600, 28); ctx.fillStyle = '#ffffff'; ctx.globalAlpha = 0.65; ctx.fillText(say('device', l), cx, 920); ctx.globalAlpha = 1; }
  }
  if (d.name) { ctx.fillStyle = '#ffffff'; fitSize(ctx, say('by', l, { name: d.name }), 700, 40, 860); ctx.fillText(say('by', l, { name: d.name }), cx, 970); }
  // the invitation and the address
  ctx.fillStyle = '#ffffff'; ctx.font = font(900, 64);
  ctx.fillText(say(d.unit === 'time' ? 'ctaTime' : 'cta', l), cx, 1110);
  const shown = d.url.replace(/^https:\/\//, '').replace(/\?.*$/, '').replace(/\/$/, '');
  roundRect(ctx, 150, 1170, CARD_W - 300, 84, 42);
  ctx.fillStyle = '#ffd166'; ctx.fill();
  ctx.fillStyle = '#1d1b33'; fitSize(ctx, shown, 800, 38, CARD_W - 360);
  ctx.fillText(shown, cx, 1213);
  ctx.globalAlpha = 0.7; ctx.fillStyle = '#1d1b33'; ctx.font = font(600, 26);
  ctx.fillText(`${d.day} UTC`, cx, 1300); ctx.globalAlpha = 1;
}

/* ---------- the panel ---------- */

const CSS = `
.gsh-dlg{width:min(420px,calc(100vw - 20px));max-height:calc(100dvh - 20px);box-sizing:border-box;margin:auto;padding:16px;border:0;border-radius:18px;
  background:rgba(18,20,26,.97);color:#fff;font:500 14px/1.4 system-ui,"Noto Sans TC",sans-serif;box-shadow:0 10px 40px rgba(0,0,0,.45);overflow:auto}
.gsh-dlg::backdrop{background:rgba(10,12,18,.5)}
.gsh-dlg h2{margin:0 36px 10px 0;font-size:18px;font-weight:800}
.gsh-x{position:absolute;top:10px;right:10px;width:32px;height:32px;border:0;border-radius:50%;background:transparent;color:#fff;font:400 22px/32px system-ui;cursor:pointer}
.gsh-pic{display:block;margin:0 auto 12px;width:auto;max-width:100%;max-height:min(46vh,420px);aspect-ratio:1080/1350;border-radius:12px;background:#2b2550;object-fit:contain}
.gsh-wait{margin:0 0 10px;text-align:center;opacity:.8}
.gsh-wait:empty{display:none}
.gsh-main{display:block;width:100%;margin:0 0 10px;padding:11px 14px;border:0;border-radius:999px;background:#ffd166;color:#14161c;font:800 15px/1.2 system-ui,"Noto Sans TC",sans-serif;cursor:pointer}
.gsh-main[hidden]{display:none}
.gsh-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(110px,1fr));gap:8px}
.gsh-grid a,.gsh-grid button{display:block;padding:9px 10px;border:1.5px solid rgba(255,255,255,.4);border-radius:999px;background:transparent;color:#fff;
  font:700 13px/1.2 system-ui,"Noto Sans TC",sans-serif;text-align:center;text-decoration:none;cursor:pointer}
.gsh-grid [hidden]{display:none}
.gsh-grid a:hover,.gsh-grid button:hover{background:rgba(255,255,255,.12)}
.gsh-hint{margin:10px 0 0;font-size:12px;opacity:.7}
.gsh-said{margin:8px 0 0;font-size:12.5px;color:#b8f0c8}
.gsh-said:empty{display:none}
.gsh-text{display:block;width:100%;box-sizing:border-box;margin-top:6px;padding:7px 9px;border-radius:8px;border:1px solid rgba(255,255,255,.35);background:rgba(255,255,255,.08);color:#fff;font:500 12px/1.3 system-ui}
.gsh-dlg a:focus-visible,.gsh-dlg button:focus-visible{outline:3px solid #ffd166;outline-offset:2px}
`;
const POINTER = ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'touchstart', 'touchend', 'click', 'dblclick', 'wheel', 'contextmenu'];
const KEYS = ['keydown', 'keyup', 'keypress'];
let dialog = null, styled = false, picUrl = null;

/** Opens the share panel for one run (see shareData). from: the button to give the focus back to. */
export function openShare(run, lang, from = document.activeElement) {
  const d = shareData(run, lang);
  if (!d) return;
  const t = (key, vars) => say(key, d.lang, vars);
  const make = (tag, attrs = {}, ...kids) => {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) if (v != null && v !== false) node.setAttribute(k, v === true ? '' : v);
    node.append(...kids.filter(k => k != null && k !== ''));
    return node;
  };
  if (!styled) { const s = make('style'); s.textContent = CSS; document.head.append(s); styled = true; }
  if (!dialog) {
    dialog = make('dialog', { class: 'gsh-dlg', 'aria-labelledby': 'gsh-h' });
    for (const type of POINTER) dialog.addEventListener(type, e => e.stopPropagation());
    for (const type of KEYS) dialog.addEventListener(type, e => e.stopPropagation());
    dialog.addEventListener('click', e => {
      const r = dialog.getBoundingClientRect();
      if (e.target === dialog && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) dialog.close();
    });
    dialog.addEventListener('close', () => { if (dialog.opener?.isConnected) dialog.opener.focus({ preventScroll: true }); });
    document.body.append(dialog);
  }
  dialog.opener = from;
  const post = `${d.text} ${d.url}`;
  const pic = make('img', { class: 'gsh-pic', alt: t('alt', { game: d.game, score: d.score }), width: '1080', height: '1350' });
  const wait = make('p', { class: 'gsh-wait', role: 'status' }, t('making'));
  const said = make('p', { class: 'gsh-said', role: 'status' });
  const sheet = make('button', { type: 'button', class: 'gsh-main', hidden: true }, t('sheet'));
  const save = make('a', { href: '#', download: `${d.slug}-score.png`, hidden: true }, t('save'));
  const copy = make('button', { type: 'button' }, t('copy'));
  const close = make('button', { type: 'button', class: 'gsh-x', 'aria-label': t('close') }, '×');
  close.addEventListener('click', () => dialog.close());
  copy.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(post); said.textContent = t('copied'); } catch {
      said.textContent = t('copyFail');
      const box = make('textarea', { class: 'gsh-text', readonly: true, rows: '3' });
      box.value = post; said.after(box); box.focus(); box.select();
    }
  });
  const links = shareTargets(d).map(s => make('a', { href: s.href, target: '_blank', rel: 'noopener noreferrer', 'data-share': s.id }, s.label));
  dialog.replaceChildren(make('h2', { id: 'gsh-h' }, t('title')), close, pic, wait, sheet,
    make('div', { class: 'gsh-grid' }, ...links, copy, save), said, make('p', { class: 'gsh-hint' }, t('hint')));
  // text-only share sheet right away; the picture joins it once drawn (the file must be ready before the tap)
  let file = null;
  if (typeof navigator.share === 'function') sheet.hidden = false;
  if (!dialog.open) dialog.showModal();
  (sheet.hidden ? links[0] : sheet).focus();
  sheet.addEventListener('click', async () => {
    try {
      if (file && navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], text: post });
      else await navigator.share({ title: d.game, text: d.text, url: d.url });
    } catch { /* cancelled */ }
  });
  const canvas = make('canvas', { width: String(CARD_W), height: String(CARD_H) });
  const ctx = canvas.getContext('2d');
  if (!ctx) { wait.textContent = ''; pic.remove(); return; }
  const draw = () => {
    drawCard(ctx, d);
    canvas.toBlob(blob => {
      wait.textContent = '';
      if (!blob) return;
      if (picUrl) URL.revokeObjectURL(picUrl);
      picUrl = URL.createObjectURL(blob);
      pic.src = picUrl; save.href = picUrl; save.hidden = false;
      try { file = new File([blob], `${d.slug}-score.png`, { type: 'image/png' }); } catch { file = null; }
    }, 'image/png');
  };
  // wait (briefly) for the page's web fonts so Chinese text uses them when they are there
  Promise.race([document.fonts?.ready ?? Promise.resolve(), new Promise(r => setTimeout(r, 400))]).then(draw, draw);
}

