// Dessins de « Soldés », tous originaux et vectoriels. Unité : une unité du monde ; y vers le bas dans les repères locaux.
import { MV, ST, CARDS, CI } from './sim.js?v=1';
export const TAU = Math.PI * 2, INK = '#2a1712';
export const TEAM = ['#e4262c', '#1e6fe0', '#f59a00', '#14984f'], TEAMD = ['#a3141b', '#124a9c', '#b56b00', '#0b6a36'], TEAMN = ['rouge', 'bleu', 'orange', 'vert'];
export const CRUMB = [['#d29a55', '#9c6630'], ['#e9a948', '#f7dda0'], ['#7b3b1d', '#8db33a'], ['#36c5c0', '#d99a4e', '#ff6fa0'], ['#fff6e8', '#e2a857', '#d92b3a'], ['#b23a6b', '#f0b3cb']];
const lerp = (a, b, k) => a + (b - a) * k, clamp = (v, a, b) => v < a ? a : v > b ? b : v, io = t => t * t * (3 - 2 * t), out = t => 1 - Math.pow(1 - t, 3);

// ----- outils -----
export const circ = (g, x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); };
export const ell = (g, x, y, a, b, c, r = 0) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, a, b, r, 0, TAU); g.fill(); };
export const rr = (g, x, y, w, h, r, c) => { g.fillStyle = c; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };
export const poly = (g, c, ...p) => { g.fillStyle = c; g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.closePath(); g.fill(); };
export const line = (g, c, w, ...p) => { g.strokeStyle = c; g.lineWidth = w; g.lineCap = g.lineJoin = 'round'; g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.stroke(); };
const body = (g, path, c, w = .06) => { g.beginPath(); path(); g.closePath(); g.lineJoin = 'round'; g.strokeStyle = INK; g.lineWidth = w * 2; g.stroke(); g.fillStyle = c; g.fill(); };
const inside = (g, path, f) => { g.save(); g.beginPath(); path(); g.closePath(); g.clip(); f(); g.restore(); };
export function label(g, t, x, y, s, c, stroke = 0) { g.save(); g.translate(x, y); g.scale(s / 40, s / 40); g.font = '40px "Bowlby One",Impact,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; if (stroke) { g.lineJoin = 'round'; g.strokeStyle = INK; g.lineWidth = stroke / s * 40; g.strokeText(t, 0, 0); } g.fillStyle = c; g.fillText(t, 0, 0); g.restore(); }
export const labelW = (g, t, s) => { g.save(); g.font = '40px "Bowlby One",Impact,sans-serif'; const w = g.measureText(t).width * s / 40; g.restore(); return w; };
export function burst(g, x, y, r1, r2, n, c, rot = 0) { g.fillStyle = c; g.beginPath(); for (let i = 0; i < n * 2; i++) { const a = rot + i * Math.PI / n, r = i % 2 ? r2 : r1; g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } g.closePath(); g.fill(); }

// ----- visages -----
// eye : n normal, a en colère, h touché, x sonné, j joyeux, c concentré ; m : s sourire, g dents serrées, o ouvert, u petit rond, t langue
function face(g, x, y, k, L, skin) {
  g.save(); g.translate(x, y); g.scale(k, k); const e = L.eye, lx = clamp(L.lx || 0, -1, 1) * .035, ly = clamp(L.ly || 0, -1, 1) * .035;
  for (const s of [-1, 1]) {
    const ex = s * .15 + .05;
    if (e === 'h') { line(g, INK, .055, ex - .07, -.08, ex + .05 * -s + .02, 0, ex - .07, .08); if (s > 0) { g.clearRect(0, 0, 0, 0); } }
    else if (e === 'x') { line(g, INK, .05, ex - .07, -.07, ex + .07, .07); line(g, INK, .05, ex + .07, -.07, ex - .07, .07); }
    else if (e === 'j') { g.strokeStyle = INK; g.lineWidth = .055; g.lineCap = 'round'; g.beginPath(); g.arc(ex, .04, .085, Math.PI * 1.1, Math.PI * 1.9); g.stroke(); }
    else if (L.blink) line(g, INK, .05, ex - .08, .01, ex + .08, .01);
    else { ell(g, ex, 0, .125, .16, INK); ell(g, ex, 0, .1, .135, '#fff'); const pr = e === 'c' ? .045 : .062; circ(g, ex + .02 + lx, ly + (e === 'a' ? .02 : 0), pr, INK); circ(g, ex + .045 + lx, ly - .025, .02, '#fff');
      if (e === 'a' || e === 'c') { g.fillStyle = skin; g.beginPath(); g.moveTo(ex - .15, -.2); g.lineTo(ex + .15, -.2); g.lineTo(ex + .15, s > 0 ? -.13 : -.02); g.lineTo(ex - .15, s > 0 ? -.02 : -.13); g.fill(); line(g, INK, .06, ex - .13, s > 0 ? -.03 : -.15, ex + .13, s > 0 ? -.15 : -.03); } }
  }
  if (!L.nomouth) mouth(g, .05, .23, L.m); g.restore();
}
function mouth(g, x, y, m) {
  if (m === 'g') { rr(g, x - .13, y - .055, .26, .12, .04, INK); rr(g, x - .1, y - .03, .2, .07, .02, '#fff'); line(g, INK, .015, x, y - .03, x, y + .04); line(g, INK, .015, x - .055, y - .03, x - .055, y + .04); line(g, INK, .015, x + .055, y - .03, x + .055, y + .04); }
  else if (m === 'o') { ell(g, x, y + .02, .11, .12, INK); ell(g, x, y + .07, .07, .05, '#e2474f'); }
  else if (m === 'u') ell(g, x, y, .05, .06, INK);
  else if (m === 'w') { g.strokeStyle = INK; g.lineWidth = .045; g.lineCap = 'round'; g.beginPath(); g.moveTo(x - .11, y + .02); g.quadraticCurveTo(x - .055, y - .07, x, y + .02); g.quadraticCurveTo(x + .055, y + .1, x + .11, y + .02); g.stroke(); }
  else { g.strokeStyle = INK; g.lineWidth = .045; g.lineCap = 'round'; g.beginPath(); g.arc(x, y - .05, .1, .25, Math.PI - .25); g.stroke(); if (m === 't') { ell(g, x + .05, y + .07, .045, .06, '#e2474f'); } }
}

// ----- corps : origine au centre du corps -----
const P = {
  pat: g => { g.moveTo(-.02, -.55); g.bezierCurveTo(.3, -.6, .52, -.3, .47, .04); g.bezierCurveTo(.45, .38, .26, .52, -.02, .5); g.bezierCurveTo(-.34, .52, -.52, .28, -.47, -.04); g.bezierCurveTo(-.45, -.36, -.3, -.53, -.02, -.55); },
  pain: g => { g.moveTo(-.02, -.86); g.bezierCurveTo(.26, -.84, .33, -.5, .31, -.1); g.bezierCurveTo(.32, .3, .27, .62, .02, .64); g.bezierCurveTo(-.24, .64, -.3, .3, -.31, -.08); g.bezierCurveTo(-.33, -.5, -.26, -.84, -.02, -.86); },
  cha: g => { g.moveTo(0, -.5); g.bezierCurveTo(.12, -.42, .5, -.36, .49, .08); g.bezierCurveTo(.48, .4, .24, .48, 0, .48); g.bezierCurveTo(-.24, .48, -.48, .4, -.49, .08); g.bezierCurveTo(-.5, -.36, -.12, -.42, 0, -.5); },
  gno: g => { g.moveTo(0, -.66); g.bezierCurveTo(.05, -.42, .54, -.42, .51, .06); g.bezierCurveTo(.48, .42, .2, .5, 0, .5); g.bezierCurveTo(-.2, .5, -.48, .42, -.51, .06); g.bezierCurveTo(-.54, -.42, -.05, -.42, 0, -.66); }
};
const BODY = [
  (g, L) => { // Patate
    line(g, INK, .1, 0, -.5, .02, -.66); line(g, '#5f9e35', .05, 0, -.5, .02, -.66); ell(g, .11, -.7, .11, .055, INK, -.5); ell(g, .11, -.7, .08, .032, '#7cc244', -.5); ell(g, -.07, -.69, .1, .05, INK, .6); ell(g, -.07, -.69, .07, .028, '#7cc244', .6);
    body(g, () => P.pat(g), '#d9a35d'); inside(g, () => P.pat(g), () => { ell(g, -.12, .42, .6, .3, '#bd843f'); ell(g, -.22, -.34, .2, .13, '#ecc48a', -.5); for (const [x, y, r] of [[-.34, .05, .045], [-.25, .24, .03], [.33, .26, .04], [.3, -.32, .03], [-.05, .38, .035]]) ell(g, x, y, r * 1.4, r, '#96602a'); });
    face(g, .04, -.1, 1, L, '#d9a35d');
  },
  (g, L) => { // Pain
    body(g, () => P.pain(g), '#e5a243'); inside(g, () => P.pain(g), () => { g.fillStyle = '#c77d2b'; g.fillRect(-.4, -.9, .17, 1.7); for (const y of [-.7, -.42]) { g.save(); g.translate(-.06, y); g.rotate(-.5); ell(g, 0, 0, .2, .055, '#f9e2ab'); g.restore(); } g.fillStyle = '#fff'; g.fillRect(-.4, .12, .8, .6); g.fillStyle = '#2f6fb5'; for (let i = 0; i < 6; i++) { g.save(); g.translate(-.42 + i * .17, .4); g.rotate(.35); g.fillRect(-.03, -.5, .06, 1); g.restore(); } g.fillStyle = '#fff'; g.beginPath(); g.moveTo(-.4, .06); for (let i = 0; i < 9; i++) g.lineTo(-.4 + i * .1, i % 2 ? .16 : .06); g.lineTo(.4, .2); g.lineTo(-.4, .2); g.fill(); });
    g.beginPath(); P.pain(g); g.closePath(); g.strokeStyle = INK; g.lineWidth = .05; g.stroke(); face(g, .02, -.24, .92, L, '#e5a243');
  },
  (g, L) => { // Châtaigne
    g.fillStyle = INK; g.beginPath(); for (let i = 0; i <= 26; i++) { const a = Math.PI * (1.12 - 1.24 * i / 26 + 0) + Math.PI, r = i % 2 ? .88 : .6; g.lineTo(-Math.cos(a) * r * .95, Math.sin(a) * r * .92 - .02); } g.closePath(); g.fill(); g.lineWidth = .05; g.strokeStyle = INK; g.lineJoin = 'round'; g.stroke();
    g.fillStyle = '#9ccb3f'; g.beginPath(); for (let i = 0; i <= 26; i++) { const a = Math.PI * (1.12 - 1.24 * i / 26) + Math.PI, r = i % 2 ? .83 : .59; g.lineTo(-Math.cos(a) * r * .95, Math.sin(a) * r * .92 - .02); } g.closePath(); g.fill();
    body(g, () => P.cha(g), '#8a4523'); inside(g, () => P.cha(g), () => { ell(g, 0, .5, .4, .17, '#e3c594'); ell(g, -.24, -.18, .12, .2, '#b9683a', .5); g.strokeStyle = '#6d3216'; g.lineWidth = .03; for (const x of [-.3, .34]) { g.beginPath(); g.moveTo(0, -.5); g.quadraticCurveTo(x * 1.6, -.1, x, .4); g.stroke(); } });
    face(g, .03, -.02, .98, L, '#8a4523');
  },
  (g, L) => { // Beigne
    circ(g, 0, 0, .64, INK); circ(g, 0, 0, .58, '#dfa055'); ell(g, -.05, .4, .42, .13, '#c78339'); g.save(); g.beginPath(); g.arc(0, 0, .58, 0, TAU); g.clip(); g.fillStyle = '#2fbcb7'; g.beginPath(); for (let i = 0; i <= 40; i++) { const a = i / 40 * TAU, r = .5 + Math.sin(a * 7) * .035; g.lineTo(Math.cos(a) * r, Math.sin(a) * r - .03); } g.fill(); ell(g, -.24, -.3, .15, .08, '#86e3de', -.7); g.restore();
    const S = ['#ff6fa0', '#ffe14d', '#fff', '#ff8a3c']; [[-.36, .02, .4], [.38, -.1, 1.2], [-.3, .28, 2], [.3, .26, .3], [.02, -.42, .1], [.28, -.32, 2.2], [-.06, .4, .9], [-.42, -.16, 1.7]].forEach(([x, y, a], i) => { g.save(); g.translate(x, y); g.rotate(a); rr(g, -.05, -.018, .1, .036, .018, S[i % 4]); g.restore(); });
    face(g, .03, -.16, .95, { ...L, nomouth: 1 }, '#2fbcb7'); const o = L.m === 'o' ? .2 : L.m === 'g' ? .17 : .14; circ(g, .07, .16, o + .04, '#c78339'); circ(g, .07, .16, o, INK); if (L.m === 'o' || L.m === 't') ell(g, .07, .16 + o * .5, o * .6, o * .36, '#e2474f'); if (L.m === 'g') { rr(g, .07 - o * .75, .16 - o * .45, o * 1.5, o * .5, .02, '#fff'); }
  },
  (g, L) => { // Tarte
    const cr = () => { g.moveTo(-.4, -.06); g.bezierCurveTo(-.5, -.34, -.3, -.4, -.24, -.42); g.bezierCurveTo(-.3, -.62, -.08, -.66, -.02, -.7); g.bezierCurveTo(.1, -.66, .3, -.6, .24, -.42); g.bezierCurveTo(.36, -.38, .5, -.3, .4, -.06); };
    circ(g, .02, -.74, .15, INK); circ(g, .02, -.74, .105, '#d92b3a'); circ(g, -.01, -.78, .03, '#ffb1b7'); line(g, INK, .045, .04, -.84, .12, -.95);
    body(g, () => cr(), '#fff4e4'); inside(g, () => cr(), () => { g.strokeStyle = '#f2c7c9'; g.lineWidth = .06; g.lineCap = 'round'; g.beginPath(); g.moveTo(-.42, -.2); g.quadraticCurveTo(0, -.06, .4, -.26); g.moveTo(-.26, -.42); g.quadraticCurveTo(0, -.32, .26, -.46); g.stroke(); });
    const tin = () => { g.moveTo(-.6, -.12); for (let i = 0; i <= 8; i++) g.quadraticCurveTo(-.6 + (i - .5) * .15 + .0, -.2, -.6 + i * .15, -.12); g.lineTo(.42, .46); g.quadraticCurveTo(0, .53, -.42, .46); };
    body(g, tin, '#e6ae5c'); inside(g, tin, () => { g.fillStyle = '#c98a3b'; g.fillRect(-.7, .3, 1.4, .3); g.strokeStyle = '#cf9443'; g.lineWidth = .03; for (let i = -4; i < 5; i++) { g.beginPath(); g.moveTo(i * .14, -.1); g.lineTo(i * .1, .5); g.stroke(); } });
    face(g, .02, .1, .98, L, '#e6ae5c');
  },
  (g, L) => { // Gnon
    for (const [x, a] of [[-.1, -.5], [.1, .45], [0, 0]]) { g.save(); g.translate(x * .4, -.56); g.rotate(a); poly(g, INK, -.09, .06, 0, -.42, .09, .06); poly(g, '#7cc244', -.045, .06, 0, -.33, .045, .06); g.restore(); }
    line(g, INK, .04, -.08, .5, -.14, .6); line(g, INK, .04, .06, .5, .1, .6);
    body(g, () => P.gno(g), '#b8407a'); inside(g, () => P.gno(g), () => { g.strokeStyle = '#dc7aa6'; g.lineWidth = .045; for (const x of [-.62, -.32, .34, .64]) { g.beginPath(); g.moveTo(0, -.66); g.quadraticCurveTo(x * 1.5, -.1, x * .4, .54); g.stroke(); } ell(g, -.26, -.18, .09, .17, '#eaa3c4', .5); });
    face(g, .03, -.03, 1, L, '#b8407a'); if (L.eye === 'h' || L.eye === 'x') { ell(g, .26, .12, .05, .08, '#7fd3f7'); ell(g, -.16, .14, .045, .07, '#7fd3f7'); }
  }
];
export const HEAD = [.94, 1.04, .9, 1, .9, .94]; // hauteur du centre du corps
const HALF = [.44, .28, .46, .56, .46, .48];

// étiquettes de solde collées à mesure des dégâts
export function sticker(g, x, y, k, t, a, col = '#ffe100', flip = 1) { g.save(); g.translate(x, y); g.rotate(a); g.scale(k * flip, k); burst(g, 0, 0, .34, .275, 12, INK); burst(g, 0, 0, .3, .24, 12, col); label(g, t, 0, .015, t.length > 4 ? .13 : .2, col === '#ffe100' ? '#d40018' : '#fff'); g.restore(); }
const STICK = [[30, 120, '-30%', .3, .37, -.2], [60, 999, '-50%', -.4, .16, .25], [90, 999, '-70%', -.27, -.38, -.15], [120, 999, 'GRATUIT', .26, .38, -.12]];

// ----- pose : où sont les mains, les pieds, le corps ? -----
const key = (p, k, W, H, R) => p === 0 ? [lerp(R[0], W[0], out(k)), lerp(R[1], W[1], out(k)), 1 + .1 * k] : p === 1 ? [lerp(W[0], H[0], out(Math.min(1, k * 2.6))), lerp(W[1], H[1], out(Math.min(1, k * 2.6))), 1.45] : [lerp(H[0], R[0], io(k)), lerp(H[1], R[1], io(k)), lerp(1.45, 1, k)];
export function pose(f, A, time) {
  const c = f.c, hy = -HEAD[c], hw = HALF[c], ph = A.run, o = { bx: 0, by: hy, rot: 0, sx: 1, sy: 1, F: [hw + .2, hy + .16, 1], B: [-hw - .14, hy + .18, 1], f: [.2, -.06, 0], b: [-.2, -.06, 0], eye: 'n', m: 's', back: 0 };
  const breathe = Math.sin(time * 5 + f.id) * .02, sp = Math.abs(f.vx), gr = f.gr >= 0, vy = f.vy + f.ky;
  if (f.sn > 0 || (f.hs > 0 && f.lt < .05)) { // touché
    const k = clamp(Math.hypot(f.kx, f.ky) / 14, .3, 1); o.eye = f.p > 70 || k > .9 ? 'x' : 'h'; o.m = k > .7 ? 'o' : 'g'; o.F = [hw + .3, hy - .3 * k, 1]; o.B = [-hw - .1, hy - .4 * k, 1]; o.f = [.42, -.25, -.5]; o.b = [.05, -.12, .3]; o.rot = A.spin; o.bx = -.06; return o;
  }
  if (f.fz > 0) { o.eye = 'h'; o.m = 'g'; return o; }
  if (f.st === ST.ATK) {
    const M = MV[f.mv]; let p = 0, k = f.mt / M.su; if (f.mt >= M.su) { p = 1; k = (f.mt - M.su) / M.ac; } if (f.mt >= M.su + M.ac) { p = 2; k = Math.min(1, (f.mt - M.su - M.ac) / M.rc); } const e = p === 0 ? k : p === 1 ? 1 : 1 - k, hit = p === 1 ? 1 : p === 2 ? 1 - k : 0, rx = M.hx * f.m.reach; o.eye = 'a'; o.m = p === 1 ? 'o' : 'g'; o.act = p === 1 ? 1 : 0;
    if (f.mv === 0) { o.F = key(p, k, [.1, hy + .1], [rx + .08, -M.hy], o.F); o.rot = lerp(0, .16, hit); o.bx = .12 * hit; }
    else if (f.mv === 1) { o.B = key(p, k, [-hw - .3, hy + .1], [rx + .08, -M.hy], o.B); o.rot = .2 * hit; o.bx = .16 * hit; o.back = 1; }
    else if (f.mv === 2) { o.F = key(p, k, [-hw - .35, hy + .35], [rx + .1, -M.hy - .1], o.F); o.F[2] *= 1.25; o.rot = lerp(-.28 * e, .34, hit); o.bx = .2 * hit; o.f = [.36, -.06, 0]; }
    else if (f.mv === 3 || f.mv === 6) { o.F = key(p, k, [.45, -.2], [.16, -M.hy * f.m.reach - .1], o.F); o.F[2] *= 1.15; o.sy = 1 + .14 * hit - .12 * (p === 0 ? k : 0); o.sx = 1 / o.sy; o.rot = -.12 * hit; if (!gr) { o.f = [.12, .02, .5]; o.b = [-.16, .06, .7]; } }
    else if (f.mv === 4) { const q = key(p, k, [-.1, -.1], [rx + .1, -.16], [.2, -.06]); o.f = [q[0], q[1], -.2]; o.big = p === 1 ? 1.5 : 1; o.rot = -.32 * hit; o.by += .12 * e; o.F[1] -= .1; }
    else if (f.mv === 5) { const q = key(p, k, [-.05, -.2], [rx + .08, -M.hy + .05], [.2, -.1]); o.f = [q[0], q[1], -.3]; o.big = p === 1 ? 1.6 : 1.1; o.rot = -.42 * hit; o.b = [-.3, -.2, .8]; o.F = [hw * .4, hy - .25, 1]; }
    else if (f.mv === 7) { o.f = [.13, p ? .12 : -.3, 1.2]; o.b = [-.11, p ? .12 : -.3, 1.2]; o.big = p ? 1.5 : 1.1; o.F = [hw + .1, hy - .5, 1]; o.B = [-hw - .1, hy - .5, 1]; o.sy = p ? 1.18 : .86; o.sx = 1 / o.sy; o.act = p ? 1 : 0; }
    else { o.rot = .62; o.bx = .22; o.F = [hw + .42, hy + .02, 1.5]; o.B = [-hw - .2, hy - .2, 1]; o.f = [-.35, -.2, .5]; o.b = [-.55, -.3, .7]; }
    return o;
  }
  if (f.st === ST.CHARGE) { const q = Math.min(1, f.ch / .8), j = Math.sin(time * 70) * .03 * q; o.eye = 'c'; o.m = 'g'; o.F = [-hw * .5 + j, hy - .12 - .1 * q, 1 + .35 * q]; o.B = [-hw - .28 + j, hy + .02, 1 + .2 * q]; o.rot = -.2 - .08 * q; o.bx = -.08 + j; o.sy = 1 - .07 * q; o.sx = 1 + .07 * q; o.f = [.3, -.05, 0]; if (!gr) o.b = [-.3, -.16, .4]; if (f.c === 1) { o.F = [-.25 + j, hy - .75, 1.1]; o.rot = -.22; } return o; }
  if (f.st === ST.SPEC) {
    const T = f.mt; o.eye = 'a'; o.m = 'o';
    if (c === 1) { const p = clamp((T - .06) / .14, 0, 1), an = (125 - 145 * out(p)) * Math.PI / 180; o.F = [Math.cos(an) * .75, hy + .05 - Math.sin(an) * .85, 1.2]; o.rod = -an; o.rot = lerp(-.25, .4, out(p)); o.bx = .15 * p; }
    else if (c === 2) { o.ball = 1; o.rot = A.spin; }
    else if (c === 3) { o.turn = 1; const w = Math.cos(T * 34); o.F = [w * 1.28 * f.m.reach, hy + .05, 1.45]; o.B = [-w * 1.28 * f.m.reach, hy + .1, 1.45]; o.sx = .86 + .14 * Math.abs(w); o.act = 1; o.eye = 'j'; }
    else { const p = clamp(T / .1, 0, 1); o.F = [lerp(-.4, hw + .55, out(p)), hy - .25 + .15 * p, 1.2]; o.rot = lerp(-.25, .28, out(p)); }
    return o;
  }
  if (f.st === ST.DASH) { const k = Math.min(1, f.mt / .05); o.eye = 'c'; o.m = 'u'; o.sx = 1 + .32 * k; o.sy = 1 - .24 * k; o.rot = Math.atan2(-f.dy, Math.abs(f.dx) + .001) * (f.dy ? .8 : 1); o.F = [-hw * .3, hy + .1, .9]; o.B = [-hw - .4, hy + .15, .9]; o.f = [-.35, -.2, .5]; o.b = [-.55, -.25, .6]; return o; }
  if (f.st === ST.LEDGE) { o.F = [hw + .15, hy - .4, 1]; o.B = [hw - .1, hy - .45, 1]; o.f = [-.1, -.1, .5]; o.b = [-.3, -.05, .7]; o.m = 'g'; o.back = 1; return o; }
  if (f.st === ST.CLAW) { o.eye = 'h'; o.m = 'w'; o.F = [hw + .2, hy + .4, 1]; o.B = [-hw - .2, hy + .4, 1]; const w = Math.sin(time * 9) * .12; o.f = [.16 + w, .02, .3]; o.b = [-.16 + w, .02, .3]; o.rot = w * .8; return o; }
  if (f.st === ST.DUEL) { const w = Math.sin(time * 46 + f.id * 2) * .5 + .5; o.eye = 'a'; o.m = 'g'; o.F = [lerp(.5, 1.05, w), hy, 1.25]; o.B = [lerp(1.05, .5, w), hy + .14, 1.25]; o.back = 1; o.rot = .2; o.bx = Math.sin(time * 60) * .025; return o; }
  if (A.win) { const j = Math.abs(Math.sin(time * 7)); o.eye = 'j'; o.m = 'o'; o.F = [hw + .22, hy - .6 - .14 * j, 1.05]; o.B = [-hw - .22, hy - .6 - .14 * (1 - j), 1.05]; if (!gr) o.f = [.24, -.1, .4]; return o; }
  if (!gr) { if (vy > 1) { o.F = [hw + .14, hy + .3, 1]; o.B = [-hw - .1, hy + .32, 1]; o.f = [.2, -.12, .3]; o.b = [-.18, -.02, .8]; o.sy = 1.06; o.sx = .95; } else { const w = Math.sin(time * 22) * .08; o.F = [hw + .24, hy - .3 + w, 1]; o.B = [-hw - .2, hy - .32 - w, 1]; o.f = [.24, -.08, -.2]; o.b = [-.24, -.02, .3]; o.m = 'u'; } o.rot = clamp(f.vx * f.fa * .018, -.2, .2); return o; }
  if (sp > 1.2) { const s = Math.sin(ph), k = Math.cos(ph), r = Math.min(1, sp / 7); o.f = [s * .42 * r, -.06 - Math.max(0, k) * .26 * r, -k * .4]; o.b = [-s * .42 * r, -.06 - Math.max(0, -k) * .26 * r, k * .4]; o.F = [hw * .7 - s * .34 * r, hy + .2 - Math.abs(s) * .1, 1]; o.B = [-hw * .7 + s * .34 * r, hy + .2 - Math.abs(s) * .1, 1]; o.rot = .1 * r * Math.sign(f.vx * f.fa || 1); o.by -= Math.abs(k) * .06 * r; o.m = f.m.run > 9.5 ? 'o' : 's'; return o; }
  o.by += breathe; o.sy = 1 + breathe; o.F[1] += breathe * 2; o.B[1] -= breathe * 2; return o;
}

// ----- un combattant complet ; dessine à l'origine, pieds en bas -----
// A : état d'animation local { run, spin, sq (écrasement), blink, win, lx, ly } ; col : numéro de couleur
export function fighter(g, f, A, col, time, opt = {}) {
  const s = f.m.size, o = pose(f, A, time), C = TEAM[col], D = TEAMD[col], hw = HALF[f.c], gl = .19 * Math.pow(f.m.hr, .8) * (s < .75 ? 1.15 : 1);
  g.save(); g.scale(s * f.fa, s); const q = A.sq || 0; g.scale(1 + q * .5, 1 - q * .6);
  if (o.ball) { // boule de piquants
    g.translate(0, -.72); g.rotate(o.rot); g.fillStyle = INK; const R = 1; burst(g, 0, 0, .92 * R, .6, 16, INK); burst(g, 0, 0, .84 * R, .58, 16, '#9ccb3f'); g.scale(.86, .86); BODY[2](g, { eye: 'a', m: 'g' }); g.restore(); return;
  }
  const limb = (x0, y0, x1, y1, w, c, bend) => { const mx = (x0 + x1) / 2 + bend * .5 * Math.sign(y1 - y0 || 1), my = (y0 + y1) / 2 + Math.abs(bend) * .5; g.lineCap = 'round'; g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(mx, my, x1, y1); g.strokeStyle = INK; g.lineWidth = w + .07; g.stroke(); g.strokeStyle = c; g.lineWidth = w; g.stroke(); };
  const shoe = (p, b, k = 1) => { g.save(); g.translate(p[0], p[1]); g.rotate(p[2]); g.scale(k, k); rr(g, -.17, -.15, .4, .24, .11, INK); rr(g, -.13, -.11, .32, .15, .07, b ? D : C); rr(g, -.13, .0, .33, .055, .02, '#fff'); g.restore(); };
  const glove = (p, b) => { const r = gl * p[2]; g.save(); g.translate(p[0], p[1]); circ(g, 0, 0, r + .045, INK); circ(g, 0, 0, r, b ? D : C); if (f.m.burn) { circ(g, 0, 0, r, '#ff7a1c'); circ(g, 0, r * .2, r * .6, '#ffd23c'); } else if (f.m.ice) { circ(g, 0, 0, r, '#8fd8ff'); } ell(g, -r * .3, -r * .4, r * .34, r * .2, '#ffffff88', -.5); line(g, INK, .035, r * .1, r * .1, r * .62, r * .02); g.restore(); };
  const S = [o.bx + hw * .9, o.by + .1], hip = o.by + .4;
  const skin = CRUMB[f.c][f.c === 1 ? 0 : f.c === 4 ? 1 : 0], arm = f.c === 3 ? '#dfa055' : f.c === 2 ? '#8a4523' : skin;
  limb(-.15 + o.bx, hip, o.b[0], o.b[1] - .08, .1, arm, .06); shoe(o.b, 1);
  if (!o.back) { limb(o.bx - hw * .9, S[1], o.B[0], o.B[1], .1, arm, -.1); glove(o.B, 1); }
  limb(.15 + o.bx, hip, o.f[0], o.f[1] - .08, .1, arm, .06);
  if (o.rod !== undefined) { g.save(); g.translate(o.F[0], o.F[1]); g.rotate(o.rod); const l = 2 * f.m.reach / 1.16; rr(g, -.3, -.19, l + .3, .38, .19, INK); rr(g, -.25, -.14, l + .2, .28, .14, '#e5a243'); for (let i = 0; i < 4; i++) { g.save(); g.translate(.25 + i * l * .23, -.01); g.rotate(.9); ell(g, 0, 0, .13, .035, '#f9e2ab'); g.restore(); } g.restore(); }
  g.save(); g.translate(o.bx, o.by); g.rotate(o.rot); g.scale(o.sx, o.sy);
  const L = { eye: opt.eye || o.eye, m: opt.m || o.m, blink: A.blink, lx: A.lx, ly: A.ly }; BODY[f.c](g, L);
  for (const [lim, max, t, x, y, a] of STICK) if (f.p >= lim && f.p < max) sticker(g, x * (f.c === 1 ? .7 : 1), y, t.length > 4 ? .8 : .64, t, a * f.fa, undefined, f.fa);
  if (f.lead) { g.save(); g.translate(0, [-.62, -.84, -.62, -.58, -.86, -.72][f.c]); poly(g, INK, -.3, .1, -.36, -.3, -.14, -.12, 0, -.38, .14, -.12, .36, -.3, .3, .1); poly(g, '#ffc917', -.24, .05, -.28, -.2, -.12, -.05, 0, -.27, .12, -.05, .28, -.2, .24, .05); circ(g, 0, -.05, .05, C); g.restore(); }
  g.restore();
  if (o.back) { limb(o.bx + hw * .3, S[1] + .06, o.B[0], o.B[1], .1, arm, -.03); }
  if (o.act && f.st === ST.ATK) { const q = f.mv === 1 ? o.B : f.mv === 4 || f.mv === 5 ? [o.f[0], o.f[1] - .05, .9] : f.mv === 7 ? null : o.F; if (q) { const an = Math.atan2(q[1] - o.by, q[0] - o.bx), r = gl * q[2] * 1.15, nx = -Math.sin(an) * r, ny = Math.cos(an) * r; poly(g, '#ffffffb8', o.bx + Math.cos(an) * .2, o.by + Math.sin(an) * .2, q[0] + nx, q[1] + ny, q[0] - nx, q[1] - ny); } else { poly(g, '#ffffffa0', -.3, -1.9, .3, -1.9, .2, 0, -.2, 0); } }
  shoe(o.f, 0, o.big || 1); limb(S[0], S[1], o.F[0], o.F[1], .1, arm, o.act ? 0 : .1); glove(o.F, 0); if (o.back) glove(o.B, 1);
  g.restore();
}
export function portrait(cv, c, col, look = {}) { // vignette
  const g = cv.getContext('2d'), k = cv.width; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, k, k); g.translate(k / 2, k * (c === 1 ? .62 : c === 4 ? .66 : c === 5 ? .6 : c === 0 ? .58 : .55)); const z = k / (c === 1 ? 1.75 : c === 4 ? 1.72 : c === 2 ? 1.95 : c === 5 ? 1.75 : 1.5); g.scale(z, z); BODY[c](g, { eye: 'n', m: 's', ...look });
}
// combattant en pied, pour les menus
export function mannequin(cv, c, col, time, st = {}) {
  const g = cv.getContext('2d'), w = cv.width, h = cv.height; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h); const z = h / 2.35; g.translate(w / 2, h * .93); g.scale(z, z); ell(g, 0, .02, .5, .09, '#0003');
  fighter(g, { c, id: c, st: 0, sn: 0, hs: 0, lt: 9, fz: 0, vx: 0, vy: 0, kx: 0, ky: 0, gr: 0, p: 0, fa: 1, mt: 0, m: { size: 1, reach: 1, hr: 1 }, ...st }, { run: 0, spin: 0, sq: 0, lx: .3, ly: 0, blink: time % 3.4 > 3.28, win: st.win }, col, time);
}

// ----- projectiles et objets ; origine au centre -----
export function shotArt(g, s, time) {
  const q = s.q || 0;
  if (s.k === 0) { const hot = Math.sin(time * (s.s >= 0 ? 40 : 16)) * .5 + .5; g.save(); g.rotate(s.t * 9); circ(g, 0, 0, .33 + .06 * q, INK); ell(g, 0, 0, .29 + .06 * q, .24 + .06 * q, hot > .5 ? '#ff5a2c' : '#d9823d'); circ(g, .08, .06, .04, '#8a2a12'); circ(g, -.1, -.05, .035, '#8a2a12'); g.restore(); for (let i = 0; i < 3; i++) { const p = (time * 2 + i * .33) % 1; ell(g, Math.sin(i * 2 + time * 5) * .12, -.3 - p * .5, .05, .1 * (1 - p), `rgba(255,255,255,${.7 * (1 - p)})`); } }
  if (s.k === 1) { g.rotate(Math.sign(s.vx || 1) * .15); const k = s.r / .42; g.scale(k, k); ell(g, 0, .08, .5, .22, INK); ell(g, 0, .08, .45, .17, '#e6ae5c'); ell(g, 0, -.04, .43, .24, INK); ell(g, 0, -.04, .38, .2, '#fff4e4'); circ(g, .02, -.2, .09, '#d92b3a'); }
  if (s.k === 2) { g.rotate(time * 26); const r = s.r * .92; for (const [w, c] of [[.26, INK], [.17, '#f3d3e2'], [.07, '#b8407a']]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.arc(0, 0, r, .5, TAU - .2); g.stroke(); } }
  if (s.k === 3) { g.rotate(s.t * 12); for (const [x, y] of [[-.1, 0], [.1, .02], [0, -.1], [0, .1]]) circ(g, x, y, .14, INK); for (const [x, y] of [[-.1, 0], [.1, .02], [0, -.1], [0, .1]]) circ(g, x, y, .105, '#fff3cf'); circ(g, 0, 0, .05, '#e8b23c'); }
  if (s.k === 4) { g.rotate(Math.atan2(-s.vy, s.vx)); rr(g, -.22, -.17, .44, .34, .05, INK); rr(g, -.18, -.13, .36, .26, .03, '#c99455'); g.fillStyle = '#f3e3b8'; g.fillRect(-.04, -.13, .08, .26); }
  if (s.k === 5) cart(g, Math.sign(s.vx), time, 1);
  if (s.k === 6) { g.rotate(Math.sin(s.i) * .4 + s.t); rr(g, -.55, -.5, 1.1, 1, .06, INK); rr(g, -.49, -.44, .98, .88, .03, '#c99455'); g.fillStyle = '#e8c88e'; g.fillRect(-.1, -.44, .2, .88); sticker(g, .22, .18, .7, '-70%', .2, '#d40018'); }
  if (s.k === 7) { const a = Math.min(1, (1.9 - s.t) * 1.5) * .62; for (let i = 0; i < 4; i++) { const w = time * 2 + i * 1.6 + s.i; ell(g, Math.cos(w) * .28, Math.sin(w * 1.3) * .2, s.r * .55, s.r * .48, `rgba(140,190,50,${a * .6})`); } circ(g, 0, 0, .06, `rgba(80,120,20,${a})`); }
}
export function cart(g, d, time, k = 1) { g.save(); g.scale(d * k, k); line(g, INK, .16, -.95, -.55, -.72, -.5, -.5, .42, .75, .42); line(g, '#c9d3da', .08, -.95, -.55, -.72, -.5, -.5, .42, .75, .42); poly(g, INK, -.72, -.55, .95, -.42, .74, .22, -.5, .22); poly(g, '#eef3f6', -.62, -.46, .83, -.35, .66, .14, -.44, .14); g.strokeStyle = '#8d9aa4'; g.lineWidth = .035; g.beginPath(); for (let i = 1; i < 7; i++) { g.moveTo(-.62 + i * .2, -.44); g.lineTo(-.44 + i * .157, .14); } g.moveTo(-.56, -.26); g.lineTo(.77, -.17); g.moveTo(-.5, -.06); g.lineTo(.72, -.01); g.stroke(); rr(g, -.5, -.68, 1.1, .16, .04, INK); rr(g, -.46, -.64, .4, .3, .03, '#e4262c'); rr(g, .02, -.66, .24, .3, .03, '#f59a00'); rr(g, .32, -.62, .3, .26, .03, '#14984f'); for (const x of [-.38, .6]) { circ(g, x, .6, .15, INK); circ(g, x, .6, .08, '#aab6bf'); line(g, INK, .03, x + Math.cos(time * 20) * .07, .6 + Math.sin(time * 20) * .07, x - Math.cos(time * 20) * .07, .6 - Math.sin(time * 20) * .07); } g.restore(); }
// échantillon gratuit
export const ITEMC = ['#ff8a00', '#14984f', '#1e6fe0', '#e4262c', '#ff5fa0', '#38b6d9'];
export function itemArt(g, k, time, fly) {
  if (fly) { g.strokeStyle = INK; g.lineWidth = .035; g.beginPath(); for (const x of [-.55, 0, .55]) { g.moveTo(x, -.95); g.lineTo(0, -.2); } g.stroke(); g.fillStyle = INK; g.beginPath(); g.arc(0, -.95, .68, Math.PI, 0); g.fill(); for (let i = 0; i < 4; i++) { g.fillStyle = i % 2 ? '#fff' : '#e4262c'; g.beginPath(); g.moveTo(0, -.97); g.arc(0, -.97, .62, Math.PI + i * Math.PI / 4, Math.PI + (i + 1) * Math.PI / 4); g.fill(); } }
  const b = fly ? 0 : Math.sin(time * 5) * .06; g.translate(0, b - .04); circ(g, 0, 0, .46, INK); circ(g, 0, 0, .4, '#fff'); circ(g, 0, 0, .34, ITEMC[k]);
  if (k === 0) poly(g, '#fff', .06, -.26, -.17, .05, -.02, .05, -.07, .27, .18, -.06, .03, -.06);
  if (k === 1) { poly(g, '#fff', 0, -.26, .2, -.02, .08, -.02, .08, .22, -.08, .22, -.08, -.02, -.2, -.02); }
  if (k === 2) { rr(g, -.09, -.1, .18, .32, .05, '#fff'); rr(g, -.045, -.24, .09, .16, .02, '#fff'); circ(g, .17, -.12, .035, '#fff'); circ(g, -.17, -.2, .03, '#fff'); }
  if (k === 3) { rr(g, -.17, -.14, .32, .26, .1, '#fff'); rr(g, -.12, .1, .2, .1, .03, '#fff'); line(g, ITEMC[3], .03, -.06, -.14, -.06, .0); line(g, ITEMC[3], .03, .04, -.14, .04, .0); }
  if (k === 4) { g.save(); g.rotate(-.6); rr(g, -.25, -.1, .5, .2, .1, '#fff'); g.fillStyle = '#ffd9e6'; g.fillRect(-.08, -.1, .16, .2); for (const x of [-.03, .03]) for (const y of [-.03, .03]) circ(g, x, y, .014, ITEMC[4]); g.restore(); }
  if (k === 5) for (const [x, y] of [[-.13, -.1], [.1, -.13], [-.02, .1], [.17, .1], [-.2, .12]]) { circ(g, x, y, .1, '#ffffffcc'); circ(g, x - .03, y - .03, .03, ITEMC[5]); }
}

// ----- pictogrammes des promos, dans un carré de -1 à 1 -----
export function icon(g, n) {
  const k = CARDS[n].k, W = '#fff', T = (t, x, y, s, c = W) => label(g, t, x, y, s, c), arm = (x, y, r, c = '#e4262c') => { circ(g, x, y, r + .06, INK); circ(g, x, y, r, c); ell(g, x - r * .3, y - r * .35, r * .3, r * .18, '#ffffffaa', -.5); };
  const I = {
    geant: () => { g.save(); g.translate(.05, .2); g.scale(1.25, 1.25); BODY[0](g, { eye: 'a', m: 'g' }); g.restore(); g.save(); g.translate(-.72, .72); g.scale(.3, .3); BODY[0](g, { eye: 'h', m: 'o' }); g.restore(); },
    saut: () => { for (let i = 0; i < 3; i++) { const y = .55 - i * .5, a = 1 - i * .22; g.globalAlpha = a; ell(g, 0, y + .16, .62 - i * .12, .1, INK); ell(g, 0, y + .14, .54 - i * .12, .06, '#7fd3f7'); } g.globalAlpha = 1; poly(g, INK, 0, -1, .46, -.42, .2, -.42, .2, -.1, -.2, -.1, -.2, -.42, -.46, -.42); poly(g, '#ffe100', 0, -.86, .28, -.5, .12, -.5, .12, -.18, -.12, -.18, -.12, -.5, -.28, -.5); },
    feu: () => { const F = (s, c) => { g.fillStyle = c; g.beginPath(); g.moveTo(0, -.95 * s); g.bezierCurveTo(.15 * s, -.5 * s, .75 * s, -.2 * s, .6 * s, .35 * s); g.bezierCurveTo(.5 * s, .85 * s, -.5 * s, .85 * s, -.6 * s, .35 * s); g.bezierCurveTo(-.68 * s, .0, -.38 * s, -.12 * s, -.34 * s, -.45 * s); g.bezierCurveTo(-.15 * s, -.3 * s, -.05 * s, -.6 * s, 0, -.95 * s); g.fill(); }; F(1.08, INK); F(.96, '#ff5a1c'); g.translate(0, .25); F(.62, '#ffb21c'); g.translate(0, .14); F(.32, '#fff2b0'); },
    poing: () => { rr(g, -.95, -.2, .5, .46, .08, INK); rr(g, -.9, -.14, .42, .34, .05, '#fff'); arm(.12, 0, .62); line(g, INK, .07, .3, -.1, .62, -.12); line(g, INK, .07, .3, .12, .62, .12); },
    double: () => { arm(-.3, -.25, .4, '#1e6fe0'); arm(.3, .2, .48); T('x2', .32, .22, .5); },
    cafe: () => { rr(g, -.5, -.25, .86, .92, .16, INK); rr(g, -.43, -.18, .72, .78, .12, '#fff'); g.strokeStyle = INK; g.lineWidth = .13; g.beginPath(); g.arc(.4, .15, .24, -1.3, 1.3); g.stroke(); ell(g, -.07, -.15, .32, .1, '#6b3a1c'); for (const x of [-.28, -.05, .18]) { g.strokeStyle = '#fff'; g.lineWidth = .08; g.beginPath(); g.moveTo(x, -.38); g.quadraticCurveTo(x + .15, -.55, x, -.7); g.quadraticCurveTo(x - .12, -.82, x, -.95); g.stroke(); } },
    vol: () => { g.save(); g.rotate(-.15); rr(g, -.88, -.55, 1.76, 1.1, .14, INK); rr(g, -.8, -.47, 1.6, .94, .1, '#ff5fa0'); g.fillStyle = INK; g.fillRect(-.8, -.3, 1.6, .2); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(.35, .38); g.bezierCurveTo(-.1, .1, .12, -.14, .35, .08); g.bezierCurveTo(.58, -.14, .8, .1, .35, .38); g.fill(); g.restore(); },
    dash: () => { for (const [y, l] of [[-.4, .6], [0, .85], [.4, .5]]) line(g, W, .13, -.9, y, -.9 + l, y); g.save(); g.translate(.3, 0); g.scale(.75, .75); BODY[2](g, { eye: 'a', m: 'g' }); g.restore(); },
    crit: () => { g.save(); g.rotate(-.2); rr(g, -.9, -.5, 1.8, 1, .08, INK); rr(g, -.82, -.42, 1.64, .84, .05, '#ffe100'); for (let i = -4; i < 5; i++) { circ(g, i * .2, -.46, .06, INK); circ(g, i * .2, .46, .06, INK); } T('x3', 0, .03, .7, '#d40018'); g.restore(); },
    bulle: () => { for (let y = -2; y < 3; y++) for (let x = -2; x < 3; x++) { const px = x * .38 + (y & 1 ? .19 : 0) - .08, py = y * .36; if (Math.hypot(px, py) > .9) continue; circ(g, px, py, .19, '#ffffff66'); circ(g, px, py, .15, '#bfeeff'); circ(g, px - .05, py - .05, .045, '#fff'); } },
    seisme: () => { arm(0, -.3, .42); poly(g, INK, -.95, .55, -.5, .3, -.3, .5, 0, .16, .3, .5, .5, .3, .95, .55, .95, .85, -.95, .85); poly(g, '#ffe100', -.8, .62, -.48, .44, -.3, .62, 0, .34, .3, .62, .48, .44, .8, .62, .8, .76, -.8, .76); },
    epine: () => { burst(g, 0, 0, .95, .55, 11, INK); burst(g, 0, 0, .84, .5, 11, '#9ccb3f'); circ(g, 0, 0, .4, INK); circ(g, 0, 0, .33, '#fff'); T('!', 0, .03, .5, '#d40018'); },
    mini: () => { g.save(); g.translate(0, .1); g.scale(.55, .55); BODY[5](g, { eye: 'j', m: 'o' }); g.restore(); for (const a of [.8, 2.35, -.8, -2.35]) { g.save(); g.rotate(a); line(g, W, .1, .95, 0, .62, 0); poly(g, W, .52, 0, .7, -.12, .7, .12); g.restore(); } },
    rage: () => { g.save(); g.translate(0, .15); g.scale(1.1, 1.1); BODY[2](g, { eye: 'a', m: 'g' }); g.restore(); sticker(g, .5, -.5, 1.1, '-99%', .2); },
    glace: () => { for (let i = 0; i < 6; i++) { g.save(); g.rotate(i * TAU / 6); line(g, INK, .2, 0, 0, .85, 0); line(g, INK, .16, .5, 0, .72, .22); line(g, INK, .16, .5, 0, .72, -.22); g.restore(); } for (let i = 0; i < 6; i++) { g.save(); g.rotate(i * TAU / 6); line(g, '#dff5ff', .1, 0, 0, .85, 0); line(g, '#dff5ff', .07, .5, 0, .72, .22); line(g, '#dff5ff', .07, .5, 0, .72, -.22); g.restore(); } },
    tete: () => { rr(g, -.55, -.75, 1.15, .42, .18, INK); rr(g, -.48, -.68, 1.01, .28, .12, '#e4262c'); g.strokeStyle = INK; g.lineWidth = .2; g.lineJoin = 'round'; const z = () => { g.beginPath(); g.moveTo(-.35, -.25); g.lineTo(.4, -.05); g.lineTo(-.35, .15); g.lineTo(.4, .35); g.lineTo(-.35, .55); g.stroke(); }; z(); g.strokeStyle = '#c9d3da'; g.lineWidth = .1; z(); rr(g, -.6, .6, 1.2, .2, .08, INK); },
    pop: () => { poly(g, INK, -.6, -.1, .6, -.1, .42, .95, -.42, .95); for (let i = 0; i < 5; i++) poly(g, i % 2 ? '#fff' : '#e4262c', -.52 + i * .208, -.04, -.52 + (i + 1) * .208, -.04, -.36 + (i + 1) * .144, .88, -.36 + i * .144, .88); for (const [x, y] of [[-.42, -.2], [0, -.28], [.42, -.2], [-.22, -.48], [.22, -.5], [.6, -.75], [-.65, -.7]]) { circ(g, x, y, .22, INK); circ(g, x, y, .16, '#fff3cf'); circ(g, x + .03, y + .02, .06, '#e8b23c'); } },
    drone: () => { drone(g, 0); g.translate(0, .62); rr(g, -.32, -.22, .64, .5, .05, INK); rr(g, -.26, -.16, .52, .38, .03, '#c99455'); g.fillStyle = '#f3e3b8'; g.fillRect(-.06, -.16, .12, .38); },
    soda: () => { g.save(); g.rotate(Math.PI); rr(g, -.3, -.35, .6, 1.1, .12, INK); rr(g, -.23, -.28, .46, .96, .08, '#e4262c'); g.fillStyle = '#fff'; g.fillRect(-.23, .05, .46, .28); g.restore(); for (const [x, y, r] of [[0, .6, .2], [-.3, .72, .16], [.32, .74, .15], [0, .88, .14], [-.55, .9, .1], [.58, .92, .1]]) circ(g, x, y, r, '#fff'); },
    chariot: () => { g.scale(.95, .95); cart(g, 1, .3); },
    copie: () => { g.save(); g.translate(-.35, .05); g.globalAlpha = .55; g.scale(.95, .95); BODY[3](g, { eye: 'x', m: 'u' }); g.restore(); g.save(); g.translate(.3, .05); g.scale(1, 1); BODY[3](g, { eye: 'n', m: 's' }); g.restore(); },
    aimant: () => { for (const [w, c] of [[.5, INK], [.34, '#e4262c']]) { g.strokeStyle = c; g.lineWidth = w; g.lineCap = 'butt'; g.beginPath(); g.moveTo(-.45, .75); g.lineTo(-.45, -.1); g.arc(0, -.1, .45, Math.PI, 0); g.lineTo(.45, .75); g.stroke(); } g.fillStyle = '#fff'; g.fillRect(-.62, .45, .34, .3); g.fillRect(.28, .45, .34, .3); },
    lourd: () => { g.strokeStyle = INK; g.lineWidth = .2; g.beginPath(); g.arc(0, -.55, .26, 0, TAU); g.stroke(); poly(g, INK, -.5, -.42, .5, -.42, .9, .85, -.9, .85); poly(g, '#59636b', -.43, -.34, .43, -.34, .79, .77, -.79, .77); T('10 T', 0, .32, .42); },
    perime: () => { for (const [x, y, r] of [[-.4, .3, .4], [.35, .35, .42], [0, -.1, .5], [.5, -.3, .28], [-.5, -.35, .25]]) circ(g, x, y, r, '#8cbe32'); circ(g, 0, 0, .34, INK); rr(g, -.18, .2, .36, .26, .05, INK); circ(g, 0, 0, .28, '#fff'); rr(g, -.13, .16, .26, .24, .03, '#fff'); circ(g, -.11, .02, .08, INK); circ(g, .11, .02, .08, INK); line(g, INK, .03, -.04, .24, -.04, .38); line(g, INK, .03, .05, .24, .05, .38); },
    sac: () => { g.strokeStyle = W; g.lineWidth = .06; g.beginPath(); for (const x of [-.7, 0, .7]) { g.moveTo(x, -.25); g.lineTo(0, .5); } g.stroke(); g.fillStyle = INK; g.beginPath(); g.arc(0, -.2, .86, Math.PI, 0); g.quadraticCurveTo(.43, -.02, 0, -.2); g.quadraticCurveTo(-.43, -.02, -.86, -.2); g.fill(); g.fillStyle = '#ffe100'; g.beginPath(); g.arc(0, -.24, .76, Math.PI, 0); g.quadraticCurveTo(.4, -.1, 0, -.26); g.quadraticCurveTo(-.4, -.1, -.76, -.24); g.fill(); g.save(); g.translate(0, .66); g.scale(.42, .42); BODY[2](g, { eye: 'j', m: 'o' }); g.restore(); },
    sav: () => { g.save(); g.translate(0, .1); g.scale(.8, .8); BODY[4](g, { eye: 'j', m: 'o' }); g.restore(); g.strokeStyle = INK; g.lineWidth = .16; g.beginPath(); g.ellipse(0, -.82, .4, .13, 0, 0, TAU); g.stroke(); g.strokeStyle = '#fff'; g.lineWidth = .08; g.stroke(); },
    monstre: () => { arm(.1, .1, .7, '#8b0012'); burst(g, .15, .1, .5, .25, 9, '#ffe100', .2); T('+', .15, .12, .5, '#d40018'); },
    pluie: () => { for (const [x, y, a, z] of [[-.45, -.45, .3, .8], [.45, -.2, -.4, .95], [-.2, .5, .15, 1.05]]) { g.save(); g.translate(x, y); g.rotate(a); g.scale(z, z); rr(g, -.36, -.32, .72, .64, .05, INK); rr(g, -.3, -.26, .6, .52, .03, '#c99455'); g.fillStyle = '#f3e3b8'; g.fillRect(-.07, -.26, .14, .52); g.restore(); } },
    vip: () => { g.save(); g.rotate(-.12); rr(g, -.9, -.58, 1.8, 1.16, .14, INK); rr(g, -.82, -.5, 1.64, 1, .1, '#1b1b1f'); T('VIP', 0, .04, .66, '#ffc917'); g.restore(); },
    artifice: () => { for (let i = 0; i < 10; i++) { const a = i * TAU / 10; line(g, INK, .16, Math.cos(a) * .25, Math.sin(a) * .25, Math.cos(a) * .85, Math.sin(a) * .85); } for (let i = 0; i < 10; i++) { const a = i * TAU / 10, c = ['#ffe100', '#ff5fa0', '#7fe3ff'][i % 3]; line(g, c, .08, Math.cos(a) * .25, Math.sin(a) * .25, Math.cos(a) * .8, Math.sin(a) * .8); circ(g, Math.cos(a) * .85, Math.sin(a) * .85, .08, c); } circ(g, 0, 0, .16, '#fff'); },
    panier: () => { g.strokeStyle = INK; g.lineWidth = .16; g.beginPath(); g.arc(0, 0, .62, Math.PI, 0); g.stroke(); g.save(); g.translate(-.3, -.12); g.scale(.45, .45); BODY[0](g, { eye: 'j', m: 'o' }); g.restore(); g.save(); g.translate(.32, -.14); g.scale(.45, .45); BODY[5](g, { eye: 'j', m: 'o' }); g.restore(); poly(g, INK, -.85, 0, .85, 0, .62, .8, -.62, .8); poly(g, '#d08a3f', -.75, .08, .75, .08, .55, .72, -.55, .72); for (let i = -3; i < 4; i++) line(g, '#8a5522', .05, i * .2, .08, i * .16, .72); }
  };
  g.save(); I[k](); g.restore();
}
export function drone(g, time) { line(g, INK, .1, -.62, -.18, .62, -.18); for (const x of [-.62, .62]) { ell(g, x, -.32, .38 * Math.abs(Math.cos(time * 40)) + .06, .05, '#5a6b76'); circ(g, x, -.2, .08, INK); } rr(g, -.34, -.32, .68, .38, .14, INK); rr(g, -.28, -.26, .56, .26, .1, '#eef3f6'); circ(g, .1, -.13, .07, '#e4262c'); }
export function claw(g, open) { line(g, INK, .14, 0, -14, 0, -.5); line(g, '#c9d3da', .06, 0, -14, 0, -.5); rr(g, -.3, -.6, .6, .3, .08, INK); rr(g, -.24, -.54, .48, .18, .05, '#ffc917'); for (const s of [-1, 1]) { line(g, INK, .17, s * .15, -.35, s * (.6 + open), .05, s * (.42 + open * .6), .5); line(g, '#c9d3da', .08, s * .15, -.35, s * (.6 + open), .05, s * (.42 + open * .6), .5); } }
