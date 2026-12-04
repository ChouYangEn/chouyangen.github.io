// Drawing on the desk with the pencil: a canvas under the objects. Strokes are drawn straight from pointer events, so nothing
// runs between moves; the width follows the speed of the hand (quick lines go thin), which is enough to read as graphite.
export function createDrawing(desk, canvas) {
  const ctx = canvas.getContext('2d');
  const api = { active: false, dirty: false, start, stop, clear };
  let dpr = 1, w = 0, h = 0, pointer = null, last = null, width = 2;

  function fit() {
    const W = desk.clientWidth, H = desk.clientHeight, next = Math.min(2, devicePixelRatio || 1);
    if (W === w && H === h && next === dpr) return;
    const keep = api.dirty && w && h ? ctx.getImageData(0, 0, canvas.width, canvas.height) : null;
    const ow = canvas.width, oh = canvas.height;
    dpr = next; w = W; h = H;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    canvas.style.width = `${W}px`; canvas.style.height = `${H}px`;
    if (keep) {   // the desk changed size: keep what was drawn, scaled with it
      const tmp = document.createElement('canvas'); tmp.width = ow; tmp.height = oh; tmp.getContext('2d').putImageData(keep, 0, 0);
      ctx.drawImage(tmp, 0, 0, canvas.width, canvas.height);
    }
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  }
  function start() {
    if (api.active) return;
    api.active = true; fit();
    desk.classList.add('drawing');
    canvas.addEventListener('pointerdown', down);
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    addEventListener('resize', fit);
  }
  function stop() {
    if (!api.active) return;
    api.active = false; pointer = null;
    desk.classList.remove('drawing');
    canvas.removeEventListener('pointerdown', down);
    canvas.removeEventListener('pointermove', move);
    canvas.removeEventListener('pointerup', up);
    canvas.removeEventListener('pointercancel', up);
    removeEventListener('resize', fit);
  }
  function clear() { ctx.clearRect(0, 0, canvas.width, canvas.height); api.dirty = false; }

  // offsetX/Y are in the canvas's own coordinates, so the desk's perspective tilt is already undone for us
  const at = e => ({ x: e.offsetX, y: e.offsetY, t: e.timeStamp, p: e.pressure });
  function down(e) {
    if (e.button || pointer !== null) return;
    pointer = e.pointerId; last = at(e); width = 2;
    canvas.setPointerCapture(e.pointerId);
    dot(last);
    e.preventDefault();
  }
  function move(e) {
    if (e.pointerId !== pointer) return;
    const pts = e.getCoalescedEvents?.() ?? [e];
    ctx.save(); ctx.scale(dpr, dpr);
    for (const ev of pts) {
      const p = at(ev), d = Math.hypot(p.x - last.x, p.y - last.y);
      if (d < .7) continue;
      const speed = d / Math.max(1, p.t - last.t);                      // px per ms
      const target = p.p && p.p !== .5 ? 1.2 + p.p * 2.4 : Math.max(1.3, Math.min(3, 2.9 - speed * 1.4));
      width += (target - width) * .3;
      ctx.strokeStyle = `rgba(222, 214, 202, ${Math.min(.85, .6 + width * .08).toFixed(2)})`;
      ctx.lineWidth = width;
      ctx.beginPath(); ctx.moveTo(last.x, last.y); ctx.lineTo(p.x, p.y); ctx.stroke();
      last = p;
    }
    ctx.restore();
    api.dirty = true;
  }
  function up(e) {
    if (e.pointerId !== pointer) return;
    pointer = null;
  }
  function dot(p) {
    ctx.save(); ctx.scale(dpr, dpr);
    ctx.fillStyle = 'rgba(222, 214, 202, .7)';
    ctx.beginPath(); ctx.arc(p.x, p.y, 1.1, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    api.dirty = true;
  }
  return api;
}
