// A tiny synth: every sound is made live with the Web Audio API (no files).
let ac = null, master = null;
export let muted = false;
try { muted = localStorage.getItem('sproutcrew.mute') === '1'; } catch { }
/** Start (or resume) the audio context: call from a user gesture. */
export function audio() {
  if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
  try { ac = new (window.AudioContext || window.webkitAudioContext)(); master = ac.createGain(); master.gain.value = muted ? 0 : 0.45; master.connect(ac.destination); } catch { ac = null; }
}
export function suspendAudio() { if (ac && ac.state === 'running') ac.suspend(); }
export function setMuted(m) {
  muted = m;
  try { localStorage.setItem('sproutcrew.mute', m ? '1' : '0'); } catch { }
  if (master) master.gain.value = m ? 0 : 0.45;
}
let lastAt = {};
function blip(f, dur, type = 'sine', vol = 0.14, f2 = 0, delay = 0) {
  if (!ac || muted) return;
  const t = ac.currentTime + delay, o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(master); o.start(t); o.stop(t + dur + 0.02);
}
/** At most one of a kind every `gap` seconds (busy colonies would otherwise buzz). */
const once = (name, gap, fn) => (...a) => { const now = performance.now() / 1000; if ((lastAt[name] ?? -9) + gap > now) return; lastAt[name] = now; fn(...a); };
const NOTE = [523, 587, 659, 784, 880];
export const sfx = {
  sel: k => { blip(NOTE[k % 5] * 1.5, 0.09, 'triangle', 0.1); blip(NOTE[k % 5] * 2, 0.08, 'sine', 0.06, 0, 0.05); },
  order: () => { blip(330, 0.12, 'triangle', 0.12, 440); },
  pick: k => { blip(NOTE[k % 5], 0.1, 'triangle', 0.12); blip(NOTE[k % 5] * 1.5, 0.14, 'triangle', 0.1, 0, 0.07); },
  home: once('home', 0.08, () => { [784, 988, 1175].forEach((f, n) => blip(f, 0.22, 'sine', 0.11, 0, n * 0.06)); }),
  takeoff: once('takeoff', 0.1, () => { blip(440, 0.18, 'sine', 0.08, 880); }),
  win: () => { [523, 659, 784, 1047, 1319].forEach((f, n) => blip(f, 0.3, 'triangle', 0.12, 0, n * 0.1)); },
  work: once('work', 0.12, k => { blip(240 + (k % 5) * 30, 0.06, 'square', 0.035, 180); }),
  spawn: () => { [392, 523, 659, 784].forEach((f, n) => blip(f, 0.2, 'sine', 0.12, f * 1.2, n * 0.07)); },
  upgrade: () => { [659, 784, 988, 1319].forEach((f, n) => blip(f, 0.18, 'triangle', 0.11, 0, n * 0.06)); },
  build: () => { [196, 262, 330].forEach((f, n) => blip(f, 0.14, 'square', 0.06, f * 0.8, n * 0.09)); blip(784, 0.3, 'sine', 0.1, 0, 0.3); },
  mission: () => { [523, 659, 784, 1047].forEach((f, n) => blip(f, 0.26, 'sine', 0.12, 0, n * 0.08)); blip(1568, 0.4, 'triangle', 0.06, 0, 0.36); },
  hit: once('hit', 0.12, () => { blip(180, 0.08, 'square', 0.06, 120); }),
  hurt: once('hurt', 0.25, () => { blip(520, 0.14, 'triangle', 0.1, 300); }),
  faint: () => { blip(660, 0.5, 'sine', 0.12, 200); blip(330, 0.5, 'triangle', 0.06, 110, 0.1); },
  poof: once('poof', 0.06, () => { blip(900, 0.12, 'sine', 0.08, 300); }),
  zap: once('zap', 0.2, () => { blip(1200, 0.1, 'sine', 0.05, 2000); }),
  dusk: () => { [392, 330, 262].forEach((f, n) => blip(f, 0.5, 'sine', 0.09, 0, n * 0.22)); },
  dawn: () => { [262, 330, 392, 523].forEach((f, n) => blip(f, 0.4, 'sine', 0.09, 0, n * 0.15)); },
  over: () => { [523, 440, 349, 262].forEach((f, n) => blip(f, 0.45, 'triangle', 0.11, 0, n * 0.22)); },
  region: once('region', 0.5, () => { blip(523, 0.25, 'sine', 0.07, 784); blip(784, 0.3, 'sine', 0.05, 1047, 0.1); }),
  no: once('no', 0.3, () => { blip(220, 0.12, 'square', 0.05, 180); }),
};
