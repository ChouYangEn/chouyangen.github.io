// A tiny synth: every sound is made live with the Web Audio API (no files).
let ac = null, master = null;
export let muted = false;
try { muted = localStorage.getItem('castlerealm.mute') === '1'; } catch { }
/** Start (or resume) the audio context: call from a user gesture. */
export function audio() {
  if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
  try { ac = new (window.AudioContext || window.webkitAudioContext)(); master = ac.createGain(); master.gain.value = muted ? 0 : 0.42; master.connect(ac.destination); } catch { ac = null; }
}
export function suspendAudio() { if (ac && ac.state === 'running') ac.suspend(); }
export function setMuted(m) {
  muted = m;
  try { localStorage.setItem('castlerealm.mute', m ? '1' : '0'); } catch { }
  if (master) master.gain.value = m ? 0 : 0.42;
}
function blip(f, dur, type = 'sine', vol = 0.14, f2 = 0, delay = 0) {
  if (!ac || muted) return;
  const t = ac.currentTime + delay, o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(master); o.start(t); o.stop(t + dur + 0.02);
}
const lastAt = {};
/** At most one of a kind every `gap` seconds (a big battle would otherwise buzz). */
const once = (name, gap, fn) => (...a) => { const now = performance.now() / 1000; if ((lastAt[name] ?? -9) + gap > now) return; lastAt[name] = now; fn(...a); };
const NOTE = [523, 587, 659, 784, 880];
export const sfx = {
  sel: k => { blip(NOTE[k % 5] * 1.5, 0.08, 'triangle', 0.09); blip(NOTE[k % 5] * 2, 0.07, 'sine', 0.05, 0, 0.04); },
  order: once('order', 0.08, () => blip(330, 0.11, 'triangle', 0.11, 440)),
  attack: once('attackO', 0.08, () => { blip(260, 0.1, 'square', 0.06, 200); blip(390, 0.1, 'triangle', 0.08, 0, 0.06); }),
  place: () => { blip(196, 0.12, 'square', 0.06, 160); blip(392, 0.16, 'triangle', 0.08, 0, 0.08); },
  built: once('built', 0.2, () => { [523, 659, 784].forEach((f, n) => blip(f, 0.18, 'triangle', 0.1, 0, n * 0.07)); }),
  trained: once('trained', 0.15, () => { blip(659, 0.12, 'sine', 0.09); blip(988, 0.16, 'sine', 0.08, 0, 0.07); }),
  chop: once('chop', 0.16, () => blip(240 + Math.random() * 60, 0.05, 'square', 0.03, 170)),
  drop: once('drop', 0.12, () => blip(880, 0.07, 'sine', 0.05, 1175)),
  hit: once('hit', 0.07, () => blip(170 + Math.random() * 40, 0.07, 'square', 0.045, 110)),
  shot: once('shot', 0.09, () => blip(900, 0.06, 'triangle', 0.03, 500)),
  die: once('die', 0.08, () => blip(520, 0.18, 'triangle', 0.07, 200)),
  smash: once('smash', 0.15, () => { blip(90, 0.3, 'sawtooth', 0.08, 50); blip(140, 0.2, 'square', 0.05, 70, 0.03); }),
  fall: once('fall', 0.3, () => { blip(110, 0.5, 'sawtooth', 0.08, 40); blip(70, 0.6, 'square', 0.05, 35, 0.1); }),
  wave: () => { [220, 220, 294].forEach((f, n) => blip(f, n === 2 ? 0.6 : 0.22, 'sawtooth', 0.07, 0, n * 0.26)); },
  cleared: () => { [523, 659, 784, 1047].forEach((f, n) => blip(f, 0.26, 'triangle', 0.11, 0, n * 0.09)); },
  era: () => { [392, 523, 659, 784, 1047].forEach((f, n) => blip(f, 0.34, 'triangle', 0.11, 0, n * 0.12)); blip(1568, 0.5, 'sine', 0.06, 0, 0.6); },
  goal: () => { [659, 784, 1047].forEach((f, n) => blip(f, 0.22, 'sine', 0.1, 0, n * 0.08)); },
  camp: () => { [392, 494, 587, 784].forEach((f, n) => blip(f, 0.3, 'triangle', 0.11, 0, n * 0.1)); },
  alarm: once('alarm', 4, () => { blip(740, 0.14, 'square', 0.05); blip(740, 0.14, 'square', 0.05, 0, 0.22); }),
  no: once('no', 0.3, () => blip(220, 0.12, 'square', 0.05, 180)),
  over: () => { [523, 440, 349, 262].forEach((f, n) => blip(f, 0.45, 'triangle', 0.11, 0, n * 0.22)); },
};
