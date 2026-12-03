// 首頁的星空：每件作品一顆星，同類別連成星座。可以拖曳平移、拉星、聚焦、點開資料面板。SVG 畫，星本身是可用鍵盤操作的按鈕。
import { el, linkAttrs, animate, reducedMotion } from '../../core/site.js';
import { copy, rng, categoryLabel, kindLabel, roman } from './theme.js';

const SPRING = 0.09, DAMP = 0.78, ZOOM = 2.1;
const lerp = (a, b, t) => a + (b - a) * t;

/** 依類別把星放到天空上：類別中心排成一圈，各星依種子散在中心附近，再推開太近的。 */
function layout(site, portrait) {
  const cats = site.categories.map(c => c.id);
  const RX = portrait ? 190 : 430, RY = portrait ? 330 : 215, SPREAD = portrait ? 100 : 190, GAP = portrait ? 70 : 110;
  const centres = Object.fromEntries(cats.map((id, i) => {
    const a = -Math.PI / 2 + (i / cats.length) * Math.PI * 2 + 0.5;
    return [id, { x: Math.cos(a) * RX, y: Math.sin(a) * RY }];
  }));
  const stars = site.projects.map(p => {
    const next = rng('star:' + p.slug);
    const c = centres[p.category] ?? { x: 0, y: 0 };
    const a = next() * Math.PI * 2, d = 50 + next() * SPREAD;
    return { p, x: c.x + Math.cos(a) * d, y: c.y + Math.sin(a) * d * 0.72, r: p.focus ? 5.2 : 2.6 + next() * 1.6, dx: 0, dy: 0, vx: 0, vy: 0 };
  });
  for (let k = 0; k < 60; k++) for (const a of stars) for (const b of stars) {
    if (a === b) continue;
    const ddx = b.x - a.x, ddy = b.y - a.y, dist = Math.hypot(ddx, ddy) || 1;
    if (dist < GAP) { const push = (GAP - dist) / dist * 0.5; a.x -= ddx * push; a.y -= ddy * push; b.x += ddx * push; b.y += ddy * push; }
  }
  // 每個星座的連線：最小生成樹，線最少、看起來像古星圖。
  const edges = [];
  for (const id of cats) {
    const group = stars.filter(s => s.p.category === id);
    if (group.length < 2) continue;
    const inTree = [group[0]];
    const rest = group.slice(1);
    while (rest.length) {
      let best = null;
      for (const a of inTree) for (const b of rest) {
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (!best || d < best.d) best = { a, b, d };
      }
      edges.push({ a: best.a, b: best.b, category: id });
      inTree.push(best.b); rest.splice(rest.indexOf(best.b), 1);
    }
  }
  const labels = cats.map(id => {
    const group = stars.filter(s => s.p.category === id);
    const x = group.reduce((s, g) => s + g.x, 0) / (group.length || 1), y = group.reduce((s, g) => s + g.y, 0) / (group.length || 1);
    return { id, x, y: y - (portrait ? 55 : 70) };
  });
  return { stars, edges, labels };
}

/** 建立星空。回傳 {root, destroy}。root 放進頁面後呼叫 fit() 一次。 */
export function createSky(site) {
  const portrait = innerWidth < 700;
  const { stars, edges, labels } = layout(site, portrait);
  const dust = rng('dust');
  const motionOff = () => reducedMotion();
  const cam = { x: 0, y: 0, s: 1, tx: 0, ty: 0, ts: 1 };
  let W = 1200, H = 700, hover = null, open = null, hiCat = null, fitted = false, twinkled = 0, drawn = '';

  const svg = el('svg', { class: 'sky-svg', role: 'group', 'aria-roledescription': 'map', 'aria-describedby': 'sky-hint', tabindex: '0' });
  const world = el('g', { class: 'world' });
  const gDust = el('g', { class: 'dust', 'aria-hidden': 'true' });
  const dustPts = Array.from({ length: 220 }, () => ({ x: (dust() - 0.5) * 2600, y: (dust() - 0.5) * 1500, r: 0.5 + dust() * 1.1, ph: dust() * 6.28, node: null }));
  for (const d of dustPts) { d.node = el('circle', { cx: d.x, cy: d.y, r: d.r }); gDust.append(d.node); }
  const gGrid = el('g', { class: 'grid', 'aria-hidden': 'true' },
    el('ellipse', { cx: 0, cy: 0, rx: 760, ry: 390 }),
    el('ellipse', { cx: 0, cy: 0, rx: 540, ry: 270, class: 'grid-inner' }),
    el('path', { d: 'M-1300 60 C -700 -170, 700 230, 1300 -40', class: 'ecliptic' }),
    el('line', { x1: -1300, y1: 0, x2: 1300, y2: 0 }), el('line', { x1: 0, y1: -800, x2: 0, y2: 800 }));
  for (let a = 0; a < 360; a += 5) {
    const t = a * Math.PI / 180, big = a % 30 === 0, r1 = 1, r2 = big ? 0.965 : 0.982;
    gGrid.append(el('line', { x1: Math.cos(t) * 760 * r1, y1: Math.sin(t) * 390 * r1, x2: Math.cos(t) * 760 * r2, y2: Math.sin(t) * 390 * r2, class: big ? 'tick big' : 'tick' }));
  }
  const gLines = el('g', { class: 'lines', 'aria-hidden': 'true' }, edges.map(e => (e.node = el('line', { 'data-cat': e.category }))));
  const gLabels = el('g', { class: 'cat-labels', 'aria-hidden': 'true' }, labels.map(l => (l.node = el('text', { x: l.x, y: l.y, 'data-cat': l.id }))));
  const gStars = el('g', { class: 'stars' });
  const label = el('g', { class: 'star-name', 'aria-hidden': 'true' }, el('line', {}), el('text', { class: 'name' }), el('text', { class: 'cat' }));

  for (const s of stars) {
    const sz = s.r;
    s.node = el('g', { class: 'star' + (s.p.focus ? ' is-focus' : ''), role: 'button', tabindex: '0', 'data-cat': s.p.category },
      el('circle', { class: 'hit', r: 22 }),
      el('path', { class: 'rays', d: `M0 ${-sz * 3.2}V${sz * 3.2}M${-sz * 3.2} 0H${sz * 3.2}` }),
      el('circle', { class: 'halo', r: sz * 2.2 }),
      el('circle', { class: 'core', r: sz }));
    s.node.addEventListener('pointerenter', () => setHover(s));
    s.node.addEventListener('pointerleave', () => { if (hover === s && !s.dragging) setHover(null); });
    s.node.addEventListener('focus', () => setHover(s));
    s.node.addEventListener('blur', () => { if (hover === s) setHover(null); });
    s.node.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openStar(s); } });
    s.node.addEventListener('pointerdown', e => {
      if (e.button) return;
      e.stopPropagation();
      s.dragging = { id: e.pointerId, x0: e.clientX, y0: e.clientY, moved: false };
      s.node.setPointerCapture(e.pointerId);
    });
    s.node.addEventListener('pointermove', e => {
      const d = s.dragging; if (!d || d.id !== e.pointerId) return;
      const mx = e.clientX - d.x0, my = e.clientY - d.y0;
      if (Math.hypot(mx, my) > 4) d.moved = true;
      s.dx = mx / cam.s; s.dy = my / cam.s; s.vx = s.vy = 0;
      render();
    });
    const release = e => {
      const d = s.dragging; if (!d || d.id !== e.pointerId) return;
      s.dragging = null;
      if (!d.moved) openStar(s); else if (motionOff()) { s.dx = s.dy = 0; render(); }
      if (e.pointerType !== 'mouse') setHover(null);
    };
    s.node.addEventListener('pointerup', release);
    s.node.addEventListener('pointercancel', release);
    gStars.append(s.node);
  }
  world.append(gDust, gGrid, gLines, gLabels, gStars, label);
  svg.append(world);

  // 儀器邊框：上緣與左緣的座標刻度，跟著平移走。
  const ticksTop = el('div', { class: 'ticks ticks-top', 'aria-hidden': 'true' });
  const ticksLeft = el('div', { class: 'ticks ticks-left', 'aria-hidden': 'true' });

  // 右側（窄螢幕是下方）的資料面板。
  const panel = el('aside', { class: 'star-panel', role: 'dialog', 'aria-labelledby': 'star-panel-title', hidden: true });
  const closeBtn = el('button', { type: 'button', class: 'panel-close' });
  closeBtn.addEventListener('click', () => closeStar());

  // 星座圖例：類別與數量，點了就飛去看那個星座。
  const legend = el('ul', { class: 'legend', 'aria-label': site.t(copy.constellations) });
  const hint = el('p', { class: 'sky-hint', id: 'sky-hint' });
  const starList = el('nav', { class: 'sr-only', 'aria-label': site.t(copy.starList) });

  const root = el('section', { class: 'sky' }, svg, ticksTop, ticksLeft, legend, hint, panel, starList);

  // ---- 狀態 ----
  function setHover(s) {
    hover = s;
    for (const t of stars) t.node.classList.toggle('is-hover', t === s);
    setHiCat(s ? s.p.category : open ? open.p.category : null);
    render();
  }
  function setHiCat(id) {
    hiCat = id;
    root.classList.toggle('has-hi', Boolean(id));
    for (const e of edges) e.node.classList.toggle('is-hi', e.category === id);
    for (const l of labels) l.node.classList.toggle('is-hi', l.id === id);
    for (const s of stars) s.node.classList.toggle('is-dim', Boolean(id) && s.p.category !== id);
    for (const li of legend.children) li.classList.toggle('is-hi', li.dataset.cat === id);
  }
  function panelOffset() { return W > 760 ? (Math.min(400, W * 0.3) + 60) / 2 : 0; }
  function flyTo(x, y, s) {
    cam.tx = x; cam.ty = y; cam.ts = s;
    if (motionOff()) { cam.x = x; cam.y = y; cam.s = s; }
    render();
  }
  function openStar(s) {
    open = s;
    s.dx = s.dy = 0;
    renderPanel();
    panel.hidden = false;
    root.classList.add('is-open');
    setHiCat(s.p.category);
    flyTo(s.x + panelOffset() / ZOOM, s.y + (W <= 760 ? 110 / ZOOM : 0), ZOOM);
    for (const t of stars) t.node.classList.toggle('is-open', t === s);
    requestAnimationFrame(() => closeBtn.focus());
  }
  function closeStar() {
    const was = open; open = null;
    panel.hidden = true;
    root.classList.remove('is-open');
    for (const t of stars) t.node.classList.remove('is-open');
    setHiCat(hover ? hover.p.category : null);
    flyTo(cam.tx, cam.ty, 1);
    was?.node.focus();
  }
  function renderPanel() {
    if (!open) return;
    const p = open.p, idx = site.projects.indexOf(p) + 1;
    panel.replaceChildren(
      el('p', { class: 'panel-kicker' }, `${site.t(copy.plate)} ${roman(idx)} · ${categoryLabel(site, p.category)}`),
      el('h2', { id: 'star-panel-title', class: 'panel-title' }, site.t(p.title)),
      el('p', { class: 'panel-summary' }, site.t(p.summary)),
      el('dl', { class: 'panel-facts' },
        el('dt', {}, site.t(copy.kind)), el('dd', {}, kindLabel(site, p)),
        p.added ? el('dt', {}, site.t(copy.added)) : null, p.added ? el('dd', {}, el('time', { datetime: p.added }, p.added)) : null,
        el('dt', {}, site.t('tags')), el('dd', {}, p.tags.join(' · '))),
      el('p', { class: 'panel-actions' },
        el('a', { class: 'btn', ...linkAttrs(site, p) }, site.t('open')),
        p.repo && p.repo !== p.url ? el('a', { class: 'btn ghost', href: p.repo, target: '_blank', rel: 'noopener' }, site.t('source')) : null),
      closeBtn);
    closeBtn.textContent = site.t('close');
    panel.setAttribute('aria-label', site.t(copy.detail));
  }

  // ---- 文字（換語言重畫）----
  site.onLang(() => {
    svg.setAttribute('aria-label', site.t(copy.skyLabel));
    hint.textContent = site.t(copy.skyHint);
    for (const s of stars) s.node.setAttribute('aria-label', `${site.t(s.p.title)} · ${categoryLabel(site, s.p.category)}`);
    for (const l of labels) l.node.textContent = categoryLabel(site, l.id);
    legend.replaceChildren(...site.categories.map(c => {
      const n = stars.filter(s => s.p.category === c.id).length;
      const btn = el('button', { type: 'button' }, el('span', { class: 'legend-dot' }), el('span', {}, site.t(c.label)), el('span', { class: 'legend-n' }, site.t(n === 1 ? copy.star : copy.stars, { n })));
      btn.addEventListener('pointerenter', () => !open && setHiCat(c.id));
      btn.addEventListener('pointerleave', () => !open && setHiCat(hover?.p.category ?? null));
      btn.addEventListener('focus', () => !open && setHiCat(c.id));
      btn.addEventListener('blur', () => !open && setHiCat(hover?.p.category ?? null));
      btn.addEventListener('click', () => { if (open) closeStar(); const l = labels.find(l => l.id === c.id); flyTo(l.x, l.y + 70, 1.25); });
      return el('li', { 'data-cat': c.id }, btn);
    }));
    starList.replaceChildren(el('ul', {}, stars.map(s => el('li', {}, el('a', linkAttrs(site, s.p), `${site.t(s.p.title)} · ${categoryLabel(site, s.p.category)}`)))));
    renderPanel();
    render();
  });

  // ---- 平移天空 ----
  let pan = null;
  svg.addEventListener('pointerdown', e => {
    if (e.button) return;
    pan = { id: e.pointerId, x: e.clientX, y: e.clientY };
    svg.setPointerCapture(e.pointerId);
    svg.classList.add('is-panning');
  });
  svg.addEventListener('pointermove', e => {
    if (!pan || pan.id !== e.pointerId) return;
    cam.tx -= (e.clientX - pan.x) / cam.s; cam.ty -= (e.clientY - pan.y) / cam.s;
    cam.x = cam.tx; cam.y = cam.ty;
    pan.x = e.clientX; pan.y = e.clientY;
    render();
  });
  const endPan = e => { if (pan && pan.id === e.pointerId) { pan = null; svg.classList.remove('is-panning'); } };
  svg.addEventListener('pointerup', endPan);
  svg.addEventListener('pointercancel', endPan);
  svg.addEventListener('keydown', e => {
    if (e.target !== svg) return;
    const step = 80 / cam.s;
    const moves = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    if (moves[e.key]) { e.preventDefault(); cam.tx += moves[e.key][0]; cam.ty += moves[e.key][1]; if (motionOff()) { cam.x = cam.tx; cam.y = cam.ty; } render(); }
    if (e.key === 'Home') { e.preventDefault(); flyTo(0, 0, 1); }
  });
  root.addEventListener('keydown', e => { if (e.key === 'Escape' && open) { e.preventDefault(); closeStar(); } });

  // ---- 畫 ----
  function render(now = performance.now()) {
    const cx = W / 2, cy = H / 2;
    world.setAttribute('transform', `translate(${cx} ${cy}) scale(${cam.s}) translate(${-cam.x} ${-cam.y})`);
    for (const s of stars) {
      s.node.setAttribute('transform', `translate(${s.x + s.dx} ${s.y + s.dy}) scale(${1 / Math.sqrt(cam.s)})`);
    }
    for (const e of edges) {
      e.node.setAttribute('x1', e.a.x + e.a.dx); e.node.setAttribute('y1', e.a.y + e.a.dy);
      e.node.setAttribute('x2', e.b.x + e.b.dx); e.node.setAttribute('y2', e.b.y + e.b.dy);
    }
    const target = hover ?? open;
    if (target) {
      const x = target.x + target.dx, y = target.y + target.dy, k = 1 / cam.s;
      label.setAttribute('transform', `translate(${x} ${y}) scale(${k})`);
      label.style.display = '';
      const [line, name, cat] = label.children;
      line.setAttribute('x1', 10); line.setAttribute('y1', -10); line.setAttribute('x2', 26); line.setAttribute('y2', -26);
      name.setAttribute('x', 30); name.setAttribute('y', -28); name.textContent = site.t(target.p.title);
      cat.setAttribute('x', 30); cat.setAttribute('y', -12); cat.textContent = categoryLabel(site, target.p.category);
    } else label.style.display = 'none';
    gLabels.setAttribute('font-size', 15 / Math.sqrt(cam.s));
    // 邊框刻度：每 100 個單位一格，標成時角與赤緯的樣子。
    const stepPx = 100 * cam.s;
    const topStart = -((cam.x * cam.s - cx) % stepPx + stepPx) % stepPx;
    const leftStart = -((cam.y * cam.s - cy) % stepPx + stepPx) % stepPx;
    const tops = [], lefts = [];
    for (let px = topStart, i = 0; px <= W; px += stepPx, i++) {
      const wx = Math.round((px - cx) / cam.s + cam.x);
      const hour = (((wx / 100) % 24) + 24) % 24;
      tops.push(el('span', { style: `left:${px}px`, class: hour % 6 === 0 ? 'big' : '' }, hour % 2 === 0 ? `${hour}h` : ''));
    }
    for (let px = leftStart; px <= H; px += stepPx) {
      const wy = Math.round((px - cy) / cam.s + cam.y);
      const deg = -Math.round(wy / 100) * 10;
      lefts.push(el('span', { style: `top:${px}px`, class: deg % 30 === 0 ? 'big' : '' }, deg % 20 === 0 ? `${deg > 0 ? '+' : ''}${deg}°` : ''));
    }
    ticksTop.replaceChildren(...tops); ticksLeft.replaceChildren(...lefts);
    twinkle(now);
  }
  function twinkle(now) {
    if (motionOff() || now - twinkled < 100) return;
    twinkled = now;
    for (let i = 0; i < dustPts.length; i += 3) {
      const d = dustPts[i];
      d.node.setAttribute('opacity', 0.45 + 0.4 * Math.sin(now / 1400 + d.ph));
    }
  }
  // 畫面會變的東西湊成一個字串；跟上一格一樣就不用重畫。
  const snapshot = () => [cam.x.toFixed(2), cam.y.toFixed(2), cam.s.toFixed(4), stars.map(s => s.dx.toFixed(1) + ',' + s.dy.toFixed(1)).join(), stars.indexOf(hover ?? open), site.lang, W, H].join('|');
  function step(now, dt) {
    const k = Math.min(1, dt / 16);
    cam.x = lerp(cam.x, cam.tx, 0.08 * k); cam.y = lerp(cam.y, cam.ty, 0.08 * k); cam.s = lerp(cam.s, cam.ts, 0.08 * k);
    for (const s of stars) {
      if (s.dragging) continue;
      s.vx = (s.vx - s.dx * SPRING) * DAMP; s.vy = (s.vy - s.dy * SPRING) * DAMP;
      s.dx += s.vx; s.dy += s.vy;
      if (Math.abs(s.dx) < 0.05 && Math.abs(s.vx) < 0.05) s.dx = s.vx = 0;
      if (Math.abs(s.dy) < 0.05 && Math.abs(s.vy) < 0.05) s.dy = s.vy = 0;
    }
    const next = snapshot();
    if (next === drawn) return twinkle(now);
    drawn = next;
    render(now);
  }
  function fit() {
    const box = svg.getBoundingClientRect();
    W = Math.max(320, box.width); H = Math.max(320, box.height);
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    // 窄螢幕整體縮小一點，星座才看得全。
    if (!open) { cam.ts = portrait ? 0.66 : W < 1100 ? 0.8 : 1; if (portrait && !fitted) cam.y = cam.ty = -70; if (!fitted || motionOff()) cam.s = cam.ts; }
    fitted = true;
    render();
  }
  const ro = new ResizeObserver(fit);
  ro.observe(svg);
  const stop = animate(step);
  return { root, fit, destroy: () => { stop(); ro.disconnect(); } };
}
