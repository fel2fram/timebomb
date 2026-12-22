// Sons fabriqués à la volée (aucun fichier), petite bossa de supermarché originale, annonces au micro.
let ac = null, out, sfx, mus, noise, mode = 0; // 0 tout, 1 sans musique, 2 muet
const R = Math.random, now = () => ac.currentTime;
export function unlock() {
  if (!ac) try {
    ac = new (window.AudioContext || window.webkitAudioContext)(); out = ac.createDynamicsCompressor(); out.threshold.value = -14; out.ratio.value = 5; out.connect(ac.destination);
    sfx = ac.createGain(); sfx.connect(out); mus = ac.createGain(); mus.gain.value = .5; mus.connect(out);
    noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = R() * 2 - 1; setMode(mode); setInterval(sched, 40);
  } catch { ac = null; }
  if (ac && ac.state === 'suspended') ac.resume();
}
export function setMode(m) { mode = m; if (ac) { sfx.gain.value = m === 2 ? 0 : .82; mus.gain.value = m === 0 ? .42 : 0; } if (m === 2) try { speechSynthesis.cancel(); } catch { } }
export const ready = () => !!ac && ac.state === 'running';
const env = (v, d, at = 0, a = .003) => { const g = ac.createGain(), t = now() + at; g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(.0001, t + d); return g; };
function tone(f0, f1, d, v, type = 'sine', at = 0, bus = sfx, a) { if (!ac) return; const o = ac.createOscillator(), g = env(v, d, at, a), t = now() + at; o.type = type; o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + d); o.connect(g).connect(bus); o.start(t); o.stop(t + d + .02); return o; }
function hiss(d, f0, f1, q, v, type = 'bandpass', at = 0, bus = sfx, a) { if (!ac) return; const s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = env(v, d, at, a), t = now() + at; s.buffer = noise; s.loop = true; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f0, t); b.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + d); s.connect(b).connect(g).connect(bus); s.start(t, R() * .8); s.stop(t + d + .02); }
const last = {}; const ok = (k, ms) => { const t = performance.now(); if (!ac || mode === 2 || t - (last[k] || 0) < ms) return false; last[k] = t; return true; };

export const play = {
  hit(d, n = 0) { if (!ok('hit', 25)) return; const p = (1 + Math.min(8, n) * .055) * (.94 + R() * .12), k = Math.min(1, d / 18); tone((210 - 60 * k) * p, 48, .1 + .12 * k, .5 + .3 * k); hiss(.045 + .05 * k, 2600 * p, 700, .8, .38 + .2 * k); if (d > 5.5) { tone(120 * p, 40, .16 + .14 * k, .22, 'square'); hiss(.14 + .16 * k, 900, 160, .7, .34 * k + .1, 'lowpass'); } if (d > 13) { hiss(.35, 5200, 1200, 1.4, .1); } },
  doom() { if (!ok('doom', 200)) return; tone(1900, 300, .4, .13, 'sawtooth'); hiss(.5, 6500, 500, 1.1, .26); tone(95, 30, .7, .6); },
  fin() { if (!ok('fin', 600)) return; tone(70, 26, 1.5, .85); tone(420, 60, .9, .16, 'sawtooth'); hiss(1.1, 7000, 200, .8, .34); tone(1320, 1310, 1.2, .07); },
  swing(m) { if (!ok('sw', 30)) return; const b = m === 2 || m === 8 || m === 7; hiss(b ? .16 : .1, b ? 420 : 700, b ? 2100 : 2500, 1.1, b ? .5 : .3); },
  jump(n) { if (ok('jump', 30)) tone(n ? 360 : 240, n ? 760 : 520, .12, .17, 'triangle'); },
  land(v) { if (ok('land', 60)) { hiss(.07, 380, 120, .8, Math.min(.2, v * .012), 'lowpass'); } },
  dash() { if (ok('dash', 40)) hiss(.17, 3800, 700, .9, .17); },
  thud() { if (ok('thud', 50)) { tone(130, 45, .14, .4); hiss(.1, 700, 200, .8, .2, 'lowpass'); } },
  spec(c, q) { if (!ok('spec', 40)) return; const k = .6 + .4 * q; [() => { tone(300, 820, .14, .16 * k, 'triangle'); hiss(.12, 900, 2400, 1.2, .14 * k); }, () => hiss(.3, 300, 2600, 1.1, .36 * k), () => { tone(180, 520, .32, .1 * k, 'sawtooth'); hiss(.3, 1200, 4200, 2, .16 * k); }, () => { for (let i = 0; i < 4; i++) hiss(.12, 400, 1700, 1.4, .2 * k, 'bandpass', i * .13); }, () => hiss(.2, 700, 2600, 1.6, .24 * k), () => { hiss(.18, 1500, 3800, 3, .2 * k); tone(620, 930, .16, .06 * k, 'triangle'); }][c](); },
  full() { if (ok('full', 120)) { tone(1760, 1760, .3, .1); tone(2637, 2637, .34, .07); } },
  perf() { if (!ok('perf', 120)) return;[1047, 1568, 2093].forEach((f, i) => tone(f, f * 1.01, .28, .26, 'triangle', i * .045)); hiss(.3, 2000, 9000, 1, .26); },
  ko() { if (!ok('ko', 150)) return; tone(1480, 1480, .11, .16, 'square'); tone(150, 28, .9, .8, 'sine', .05); hiss(.85, 3200, 90, .6, .6, 'lowpass', .05); play.crowd(1); },
  crowd(v) { if (!ok('crowd', 300)) return; hiss(1.5 * v + .4, 620, 900, .9, .16 * v, 'bandpass', 0, sfx, .18); hiss(1.3 * v + .4, 1500, 1150, 1.2, .08 * v, 'bandpass', .05, sfx, .22); },
  boom(v) { if (!ok('boom', 40)) return; tone(120, 30, .45, .6 * v); hiss(.42, 1900, 90, .6, .5 * v, 'lowpass'); },
  splat() { if (ok('splat', 60)) { hiss(.16, 500, 1300, 2.2, .4); hiss(.24, 1600, 220, 1.2, .24, 'lowpass', .03); tone(190, 80, .14, .22); } },
  clash() { if (ok('clash', 80)) { for (const f of [880, 1190, 1657, 2210]) tone(f, f * .985, .35, .07, 'square'); hiss(.12, 6000, 2500, 1, .3); } },
  duel() { if (ok('duel', 300)) for (let i = 0; i < 6; i++) { tone(170, 90, .09, .34, 'triangle', i * .07); hiss(.05, 1500, 800, 1, .14, 'bandpass', i * .07); } },
  get() { if (ok('get', 60)) [660, 880, 1320].forEach((f, i) => tone(f, f, .14, .24, 'triangle', i * .055)); },
  pick() { if (!ok('pick', 100)) return; hiss(.05, 5200, 3800, 3, .3); hiss(.05, 4200, 3000, 3, .3, 'bandpass', .07);[1568, 2093, 2637].forEach((f, i) => tone(f, f, .55, .2, 'triangle', .1 + i * .02)); },
  ui() { if (ok('ui', 30)) tone(720, 900, .06, .09, 'triangle'); },
  ice() { if (ok('ice', 80)) for (let i = 0; i < 6; i++) tone(2200 + R() * 2600, 1700 + R() * 800, .13, .05, 'triangle', i * .022); },
  bub() { if (ok('bub', 60)) { tone(260, 980, .08, .26); hiss(.05, 3500, 1500, 1, .2); } },
  claw() { if (ok('claw', 200)) { tone(190, 330, .7, .09, 'square'); tone(196, 337, .7, .06, 'sawtooth'); tone(990, 990, .1, .1, 'square', .72); } },
  back() { if (ok('back', 200)) [523, 659, 784, 1047].forEach((f, i) => tone(f, f, .2, .14, 'square', i * .07)); },
  tick() { if (ok('tick', 60)) tone(880, 620, .05, .1, 'triangle'); },
  pew() { if (ok('pew', 60)) tone(1300, 420, .09, .06, 'square'); },
  cart() { if (ok('cart', 300)) { for (let i = 0; i < 7; i++) hiss(.05, 3000 + R() * 1500, 2000, 4, .12, 'bandpass', i * .075); tone(400, 300, .5, .04, 'sawtooth'); } },
  bump() { if (ok('bump', 300)) { tone(90, 40, .22, .5); hiss(.12, 2600, 900, 2, .18); } },
  go() { if (ok('go', 300)) { tone(784, 784, .1, .2, 'square'); tone(1175, 1175, .34, .2, 'square', .1); play.crowd(.7); } },
  count() { if (ok('count', 100)) tone(587, 587, .1, .15, 'square'); },
  win() { if (ok('win', 800)) { [[523, 0], [659, .12], [784, .24], [1047, .36], [784, .52], [1047, .64]].forEach(([f, t]) => { tone(f, f, .24, .15, 'square', t); tone(f / 2, f / 2, .24, .14, 'triangle', t); }); play.crowd(1.2); } },
  chime() { if (ok('chime', 400)) [784, 659, 523].forEach((f, i) => { tone(f, f, .55, .12, 'sine', i * .2); tone(f * 2, f * 2, .4, .03, 'sine', i * .2); }); }
};
// son qui monte pendant la charge
const chg = new Map();
export function charging(i, on, q) { if (!ac) return; let c = chg.get(i); if (on && !c && mode < 2) { const o = ac.createOscillator(), g = ac.createGain(); o.type = 'sawtooth'; g.gain.value = .0001; o.connect(g).connect(sfx); o.start(); c = { o, g }; chg.set(i, c); } if (c) { if (on) { c.o.frequency.setTargetAtTime(90 + 260 * q, now(), .03); c.g.gain.setTargetAtTime(.018 + .02 * q, now(), .03); } else { c.g.gain.setTargetAtTime(.0001, now(), .02); c.o.stop(now() + .12); chg.delete(i); } } }

// ----- musique : bossa de rayon, qui s'emballe pendant la bagarre -----
const CH = [[36, [52, 55, 59, 62]], [36, [52, 55, 59, 64]], [33, [49, 55, 59, 64]], [33, [49, 55, 58, 64]], [38, [53, 57, 60, 64]], [31, [53, 57, 59, 64]], [40, [50, 55, 59, 62], 33, [49, 55, 58, 61]], [38, [53, 57, 60, 65], 31, [53, 55, 59, 65]]];
const LEAD = [[[0, 67, 3], [3, 76, 3], [6, 74, 3], [10, 71, 4]], [[0, 72, 6], [10, 67, 2], [12, 69, 3]], [[0, 70, 3], [3, 73, 3], [6, 76, 4], [12, 79, 3]], [[0, 77, 2], [2, 76, 2], [4, 73, 5], [10, 69, 5]], [[0, 74, 3], [3, 77, 3], [6, 81, 5], [12, 79, 2], [14, 77, 2]], [[0, 76, 3], [3, 74, 3], [6, 71, 5], [12, 67, 4]], [[0, 71, 3], [3, 74, 3], [6, 79, 2], [8, 73, 3], [11, 76, 4]], [[0, 77, 3], [3, 74, 3], [6, 69, 2], [8, 71, 4], [12, 67, 3]]];
const hz = m => 440 * Math.pow(2, (m - 69) / 12); let step = 0, next = 0, fight = 0, heat = 0;
export function mood(f, h) { fight = f; heat = h; }
function sched() {
  if (!ac || ac.state !== 'running' || mode !== 0) { next = 0; return; } if (!next || next < now() - .3) next = now() + .06; const spb = 60 / (fight ? 128 + 14 * heat : 100) / 4;
  while (next < now() + .16) {
    const t = next - now(), bar = (step >> 4) % 8, s = step % 16, pass = (step >> 7) % 2, C = CH[bar], half = s >= 8 && C.length > 2, root = half ? C[2] : C[0], ch = half ? C[3] : C[1], n = (m, d, v, ty, a) => tone(hz(m), hz(m), d, v, ty, t, mus, a);
    if (s === 0 || s === 8) n(root, .3, .5, 'triangle'); if (s === 6 || s === 14) n(root + 7 - (root + 7 > 43 ? 12 : 0), .2, .4, 'triangle'); if (fight && heat > .5 && s % 4 === 2) n(root + 12, .1, .22, 'sawtooth');
    if ([0, 3, 6, 10, 13].includes((s + (bar & 1) * 2) % 16)) ch.forEach((m, i) => n(m + 12, .16, .055, 'triangle', .005 + i * .002));
    if (pass === 0 || fight) for (const [k, m, l] of LEAD[bar]) if (k === s) { n(m, spb * l * .95, fight ? .07 : .085, fight ? 'square' : 'triangle', .01); n(m + 12, spb * l * .5, .018, 'sine', .01); }
    if (fight) { if (s % 4 === 0) tone(130, 42, .13, .55, 'sine', t, mus); if (s === 4 || s === 12) hiss(.11, 2400, 1300, .7, .2, 'bandpass', t, mus); if (s % 2 === 0) hiss(.03, 8500, 8000, 1, s % 4 === 2 ? .12 : .06, 'highpass', t, mus); if (heat > .5 && s % 2) hiss(.02, 9500, 9000, 1, .045, 'highpass', t, mus); }
    else { if (s % 2 === 0) hiss(.035, 7000, 6500, 1, s % 4 ? .05 : .03, 'highpass', t, mus); if ([0, 6, 12].includes(s) && !(bar & 1) || [4, 8].includes(s) && bar & 1) tone(1650, 1500, .03, .07, 'triangle', t, mus); }
    next += spb; step++;
  }
}

// ----- annonces au micro : la voix de synthèse du navigateur, parfaite dans ce rôle -----
let voice = null; const find = () => { try { const v = speechSynthesis.getVoices(); voice = v.find(x => /^fr[-_]FR/i.test(x.lang) && x.localService) || v.find(x => /^fr/i.test(x.lang)) || null; } catch { } }; try { find(); speechSynthesis.addEventListener?.('voiceschanged', find); } catch { }
export function say(t, chime = true) { if (mode === 2 || !ready()) return; if (chime) play.chime(); try { if (!voice) find(); if (!voice) return; speechSynthesis.cancel(); setTimeout(() => { if (mode === 2) return; const u = new SpeechSynthesisUtterance(t); u.voice = voice; u.lang = voice.lang; u.rate = 1.12; u.pitch = 1.15; u.volume = .8; speechSynthesis.speak(u); }, chime ? 560 : 0); } catch { } }
export const hush = () => { try { speechSynthesis.cancel(); } catch { } };
