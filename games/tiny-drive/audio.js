// Tiny Drive sounds: a tiny synth on the Web Audio API. Nothing is loaded; every sound is made live.
import { rng } from './engine.js';

let ac = null, master = null, eng = null, engGain = null, engF = null, noiseBuf = null;
export const snd = { muted: false };
try { snd.muted = localStorage.getItem('tinydrive.mute') === '1'; } catch { }

export function initAudio() {
  if (ac) { if (ac.state === 'suspended') ac.resume?.(); return; }
  try {
    ac = new (window.AudioContext || window.webkitAudioContext)();
    master = ac.createGain(); master.gain.value = snd.muted ? 0 : 0.5; master.connect(ac.destination);
    eng = ac.createOscillator(); eng.type = 'sawtooth'; eng.frequency.value = 50;
    engF = ac.createBiquadFilter(); engF.type = 'lowpass'; engF.frequency.value = 300;
    engGain = ac.createGain(); engGain.gain.value = 0;
    eng.connect(engF).connect(engGain).connect(master); eng.start();
    noiseBuf = ac.createBuffer(1, ac.sampleRate * 0.6, ac.sampleRate);
    const d = noiseBuf.getChannelData(0), r = rng(9); for (let i = 0; i < d.length; i++) d[i] = r() * 2 - 1;
  } catch { ac = null; }
}
export const suspendAudio = () => { if (ac && ac.state === 'running') ac.suspend(); };
export const resumeAudio = () => { if (ac && ac.state === 'suspended') ac.resume(); };

export function blip(f, dur, type = 'sine', vol = 0.15, f2 = 0, delay = 0) {
  if (!ac || snd.muted) return;
  const t = ac.currentTime + delay, o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(master); o.start(t); o.stop(t + dur + 0.02);
}
export function noise(dur, vol, f, q = 1, f2 = 0, delay = 0) {
  if (!ac || snd.muted) return;
  const t = ac.currentTime + delay, s = ac.createBufferSource(), fl = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = noiseBuf; fl.type = 'bandpass'; fl.frequency.setValueAtTime(f, t); fl.Q.value = q; if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(fl).connect(g).connect(master); s.start(t); s.stop(t + dur);
}
export function setMuted(m) {
  snd.muted = m;
  try { localStorage.setItem('tinydrive.mute', m ? '1' : '0'); } catch { }
  if (master) master.gain.value = m ? 0 : 0.5;
}
/** engine hum: speed in m/s, mode 0 car 1 boat 2 glider */
export function engine(on, speed, thr, boosting, mode) {
  if (!ac || !engGain) return;
  const t = ac.currentTime;
  eng.frequency.setTargetAtTime((mode === 1 ? 38 : mode === 2 ? 70 : 48) + speed * (mode === 2 ? 3 : 6) + (boosting ? 25 : 0), t, 0.08);
  engF.frequency.setTargetAtTime((mode === 1 ? 180 : 250) + speed * (mode === 2 ? 25 : 40), t, 0.1);
  engGain.gain.setTargetAtTime(on && !snd.muted ? (mode === 2 ? 0.02 : 0.03) + Math.abs(thr) * 0.025 : 0, t, 0.1);
}

// named effects
export const sfx = {
  chop: v => { noise(0.12, 0.22, 500, 2); blip(180, 0.12, 'triangle', 0.14, 110); },
  clink: () => { blip(1400, 0.08, 'square', 0.05); blip(2100, 0.1, 'square', 0.035, 0, 0.05); noise(0.08, 0.12, 2500, 3); },
  crumble: () => { noise(0.4, 0.3, 380, 0.8, 120); blip(90, 0.3, 'triangle', 0.15, 50); },
  fell: () => { noise(0.45, 0.22, 300, 1, 90); blip(140, 0.35, 'triangle', 0.12, 60); },
  pick: n => blip(660 + n * 70, 0.08, 'triangle', 0.08, 1100 + n * 90),
  stun: () => { blip(700, 0.5, 'sine', 0.12, 220); blip(760, 0.5, 'sine', 0.06, 240, 0.06); noise(0.15, 0.1, 1200, 2); },
  hurt: () => { noise(0.25, 0.3, 200, 0.8); blip(160, 0.25, 'sawtooth', 0.08, 70); },
  buy: () => { blip(523, 0.12, 'square', 0.06); blip(784, 0.12, 'square', 0.06, 0, 0.09); blip(1047, 0.3, 'square', 0.07, 0, 0.18); },
  nope: () => { blip(220, 0.15, 'square', 0.05, 180); blip(180, 0.2, 'square', 0.05, 140, 0.12); },
  step: () => { blip(880, 0.1, 'triangle', 0.08); blip(1320, 0.2, 'triangle', 0.08, 0, 0.08); },
  pew: () => { blip(1250, 0.09, 'square', 0.035, 420); },
  hit: () => { blip(500, 0.06, 'square', 0.05, 250); noise(0.06, 0.08, 1800, 2); },
  pop: () => { blip(320, 0.18, 'triangle', 0.14, 900); noise(0.2, 0.15, 1400, 1); },
  caw: () => { noise(0.18, 0.18, 1300, 4, 700); noise(0.16, 0.14, 1200, 4, 650, 0.2); },
  beep: () => { blip(1500, 0.08, 'square', 0.04); blip(1500, 0.08, 'square', 0.04, 0, 0.16); blip(1900, 0.12, 'square', 0.05, 0, 0.32); },
  bloop: () => { blip(300, 0.3, 'sine', 0.14, 700); },
  growl: () => { blip(70, 0.6, 'sawtooth', 0.09, 50); noise(0.5, 0.12, 160, 1); },
  slam: () => { noise(0.6, 0.4, 140, 0.7, 60); blip(60, 0.5, 'sine', 0.25, 35); },
  zap: () => { blip(1800, 0.25, 'sawtooth', 0.05, 300); noise(0.25, 0.15, 3000, 2); },
  fire: () => { blip(600, 0.2, 'sawtooth', 0.05, 200); },
  splash: () => { noise(0.45, 0.25, 900, 0.7, 300); blip(400, 0.2, 'sine', 0.06, 150); },
  wings: () => { noise(0.5, 0.2, 600, 0.6, 1800); blip(440, 0.25, 'triangle', 0.08, 880); },
  ring: () => { blip(1047, 0.12, 'sine', 0.08); blip(1568, 0.25, 'sine', 0.08, 0, 0.07); },
  boom: () => { noise(0.6, 0.45, 300, 0.6, 60); blip(110, 0.7, 'sawtooth', 0.12, 30); blip(70, 0.8, 'sine', 0.2, 30, 0.05); },
  star: () => { blip(988, 0.12, 'square', 0.06); blip(1319, 0.22, 'square', 0.06, 0, 0.08); blip(1976, 0.3, 'sine', 0.08, 0, 0.16); },
  fanfare: () => { blip(523, 0.2, 'square', 0.06); blip(659, 0.2, 'square', 0.06, 0, 0.12); blip(784, 0.2, 'square', 0.06, 0, 0.24); blip(1047, 0.5, 'square', 0.07, 0, 0.36); },
};
