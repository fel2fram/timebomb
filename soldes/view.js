// Mise en scène : caméra, combattants animés, impacts, ralentis. Ne modifie jamais l'état du jeu.
import * as S from './sim.js?v=2'; import * as A from './art.js?v=2'; import * as D from './decor.js?v=2';
const { ST, PH } = S, { TAU, INK, circ, ell, rr, poly, line, burst } = A, clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, k) => a + (b - a) * k, R = Math.random;
const cv = document.getElementById('c'), g = cv.getContext('2d'); let W = 1, H = 1, dpr = 1;
export const cam = { x: 0, y: 2, Z: 40, shake: 0, fin: null, flash: 0, t: 0, rect: null, low: 0 };
const backs = []; export const back = a => backs[a] ||= D.paintBack(a);
export function forget() { backs.length = 0; } // repeint quand les polices arrivent
// si l'appareil peine, on baisse la finesse ; si ça ne change rien (images bridées à 30 par seconde), on la rétablit
const Q = { k: 1, avg: 16, n: 0, was: 0, off: false };
export function tune(dt) { if (Q.off || dt > .12) return; Q.avg += (dt * 1000 - Q.avg) * .03; if (++Q.n < 130) return; if (Q.was && Q.avg > Q.was * .88) { Q.k = Math.min(1, Q.k / .75); Q.off = true; resize(); return; } Q.was = 0; if (Q.avg > 22 && Q.k > .5) { Q.was = Q.avg; Q.k *= .75; Q.n = 0; resize(); } else Q.n = 60; }
export function resize() { dpr = Math.min(devicePixelRatio || 1, 2) * Q.k; W = innerWidth; H = innerHeight; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }

// ----- particules -----
let P = [], T = [], rays = []; const add = p => { if (P.length < 420) P.push(p); };
export function clear() { P = []; T = []; rays = []; an.clear(); cam.fin = null; }
export function crumbs(x, y, n, c, dx = 0, dy = 0, sp = 7) { const C = A.CRUMB[c]; for (let i = 0; i < n; i++) { const a = R() * TAU, s = R() * sp; add({ k: 0, x, y, vx: Math.cos(a) * s + dx * R(), vy: Math.sin(a) * s + dy * R() + 2, l: .5 + R() * .5, L: 1, r: .05 + R() * .1, c: C[i % C.length], g: 22, a: R() * 6, w: (R() - .5) * 20 }); } }
export function puff(x, y, n, sp = 2.5, r = .28, c = '#fffdf6') { for (let i = 0; i < n; i++) { const a = R() * TAU; add({ k: 1, x, y, vx: Math.cos(a) * sp * R(), vy: Math.abs(Math.sin(a)) * sp * .5 * R(), l: .32 + R() * .25, L: .5, r: r * (.6 + R() * .7), c, g: -1 }); } }
export function sparks(x, y, n, c, sp = 15) { for (let i = 0; i < n; i++) { const a = R() * TAU, s = sp * (.45 + R() * .75); add({ k: 2, x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, l: .16 + R() * .14, L: .28, r: .07 + R() * .06, c, g: 0 }); } }
export function ring(x, y, r, c = '#fff', w = .2, l = .28) { add({ k: 3, x, y, vx: 0, vy: 0, l, L: l, r, c, w, g: 0 }); }
export function star(x, y, r, c = '#fff', l = .13) { add({ k: 4, x, y, vx: 0, vy: 0, l, L: l, r, c, a: R() * 6, g: 0 }); }
export function coupons(x, y, n, dx, dy, c) { for (let i = 0; i < n; i++) add({ k: 5, x, y, vx: dx * (4 + R() * 15) + (R() - .5) * 13, vy: dy * (4 + R() * 15) + (R() - .5) * 13 + 3, l: 1.1 + R() * .9, L: 2, r: .16 + R() * .13, c: ['#ffe100', '#fff', c, '#ffe100', '#d9122b'][i % 5], g: 9, a: R() * 6, w: (R() - .5) * 16 }); }
export function word(x, y, t, k = 1, c = '#ffe100', l = .62) { if (T.length < 14) T.push({ x, y, t, k, c, l, L: l, a: (R() - .5) * .4, vy: 1.5 }); }
export function shake(v) { cam.shake = Math.min(1, Math.max(cam.shake, v)); }
export function ray(x, y, side, c) { rays.push({ x, y, side, c, l: .8 }); }

// ----- animation propre à chaque combattant -----
const an = new Map(); export const anim = id => { let a = an.get(id); if (!a) an.set(id, a = { run: 0, spin: 0, sq: 0, sv: 0, bt: 1 + R() * 3, blink: 0, win: 0, lx: .4, ly: 0, dx: 0, dy: 0, tr: 0, full: 0 }); return a; };
export const squash = (id, v) => { anim(id).sq = v; anim(id).sv = 0; };
function animate(G, f, i, dt) {
  const a = anim(f.id); a.sv += (-520 * a.sq - 19 * a.sv) * dt; a.sq = clamp(a.sq + a.sv * dt, -.5, .5); if (f.hs > 0) return a;
  if (f.gr >= 0) a.run += f.vx * f.fa * dt * 2.15; const k = Math.hypot(f.kx, f.ky);
  if (f.sn > 0) a.spin -= k * .95 * dt; else if (f.st === ST.SPEC && f.c === 2) a.spin += 24 * dt; else a.spin = 0;
  a.bt -= dt; a.blink = a.bt < .1; if (a.bt < 0) a.bt = 1.4 + R() * 3.5; a.win = G.ph === PH.END && G.win === i;
  let o = null, d = 99; for (const q of G.P) if (q !== f && q.al) { const e = Math.hypot(q.x - f.x, q.y - f.y); if (e < d) { d = e; o = q; } } if (o) { a.lx = lerp(a.lx, clamp((o.x - f.x) * f.fa / 2, -1, 1), dt * 9); a.ly = lerp(a.ly, clamp((f.y - o.y) / 2, -1, 1), dt * 9); }
  if (f.sn > .12 && k > 11 && (a.tr -= dt) < 0) { a.tr = .028; add({ k: 1, x: f.x, y: f.y + .7, vx: 0, vy: .4, l: .5, L: .5, r: .3 + k * .008, c: '#fffdf6', g: 0 }); if (k > 20) crumbs(f.x, f.y + .7, 1, f.c, 0, 0, 2); }
  if (f.bu > 0 && R() < dt * 34) add({ k: 1, x: f.x + (R() - .5) * .7, y: f.y + R() * 1.2, vx: 0, vy: 2.6, l: .34, L: .4, r: .2, c: R() < .5 ? '#ff6a1c' : '#ffc21c', g: 0 });
  if (f.p > 110 && f.sn <= 0 && R() < dt * 5) add({ k: 1, x: f.x + (R() - .5) * .5, y: f.y + 1.5, vx: 0, vy: 1.4, l: .6, L: .6, r: .16, c: '#fff', g: 0 });
  if (f.gr >= 0 && Math.abs(f.vx) > 6.5 && f.st === 0 && R() < dt * 9) puff(f.x - f.fa * .2, f.y + .05, 1, 1, .16);
  if (f.bt > 0 && f.bf === 2 && f.gr < 0 && R() < dt * 26) add({ k: 1, x: f.x + (R() - .5) * .3, y: f.y, vx: (R() - .5) * 2, vy: -4, l: .4, L: .4, r: .15, c: '#fff', g: 0 });
  a.dx += (f.x - f.fa * .9 - a.dx) * Math.min(1, dt * 7); a.dy += (f.y + 2.3 - a.dy) * Math.min(1, dt * 7); if (Math.abs(a.dx - f.x) > 6) { a.dx = f.x; a.dy = f.y + 2.3; }
  return a;
}

// ----- caméra : garde tout le monde dans le cadre utile -----
export function frame(G, pos, rect, dt, opt = {}) {
  cam.rect = rect; const L = []; G.P.forEach((f, i) => { if (f.al) L.push(pos[i]); }); if (G.ph === PH.INTRO) L.push([-4, .5], [4, .5]); if (!L.length) L.push([-3, 1], [3, 1]);
  let x0 = 99, x1 = -99, y0 = 99, y1 = -99; for (const [x, y] of L) { const X = clamp(x, -S.BX, S.BX), Y = clamp(y, S.BOT + 1, S.TOP - 1); x0 = Math.min(x0, X - 2.1); x1 = Math.max(x1, X + 2.1); y0 = Math.min(y0, Y - 1.5); y1 = Math.max(y1, Y + 2.9); }
  const tall = rect.h > rect.w * .95, mw = tall ? 10.5 : 16.5, mh = tall ? 8 : 7.4; let w = Math.max(mw, x1 - x0), h = Math.max(mh, y1 - y0), Z = Math.min(rect.w / w, rect.h / h), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const vh = rect.h / Z; if (y0 > -3) cy = Math.max(cy, vh * .5 - (tall ? 2.4 : 2.7)); if (tall) cy = Math.max(cy, y1 - vh * .55); let sp = 5.5; if (cam.fin) { cam.fin.l -= dt; const v = pos[cam.fin.i]; if (cam.fin.l > .35 && v) { cx = lerp(cx, v[0], .75); cy = lerp(cy, v[1] + .7, .75); Z *= 1.42; sp = 13; } if (cam.fin.l <= 0) cam.fin = null; }
  if (opt.snap) { cam.x = cx; cam.y = cy; cam.Z = Z; } else { const k = 1 - Math.exp(-sp * dt), z = 1 - Math.exp(-(Z < cam.Z ? 6 : cam.fin ? 12 : 2) * dt); cam.x += (cx - cam.x) * k; cam.y += (cy - cam.y) * k; cam.Z += (Z - cam.Z) * z; }
}

// ----- dessin -----
export function draw(G, pos, qpos, dt, o = {}) {
  const ts = G.slow > 0 ? .22 : 1, sd = dt * ts; cam.t += sd; cam.shake = Math.max(0, cam.shake - dt * 1.9); cam.flash = Math.max(0, cam.flash - dt * 3.4); const t = cam.t, r = cam.rect, Z = cam.Z, sh = cam.shake * cam.shake * 26, sx = (R() - .5) * sh, sy = (R() - .5) * sh, ox = r.l + r.w / 2 - cam.x * Z + sx, oy = r.t + r.h / 2 + cam.y * Z + sy;
  g.setTransform(dpr, 0, 0, dpr, 0, 0); g.globalAlpha = 1; D.drawBack(g, back(G.ar), W, H, { x: cam.x, y: cam.y }, Z);
  if (cam.fin && cam.fin.l > .3) { // coup décisif : le décor s'assombrit, lignes de vitesse
    g.fillStyle = '#1b0a08b0'; g.fillRect(0, 0, W, H); const v = pos[cam.fin.i]; if (v) { const X = ox + v[0] * Z, Y = oy - (v[1] + .7) * Z, M = Math.max(W, H) * 1.2; g.fillStyle = '#ffffff26'; for (let i = 0; i < 26; i++) { const a = i * TAU / 26 + R() * .12, q = Z * (2.2 + R() * 2); g.beginPath(); g.moveTo(X + Math.cos(a) * q, Y + Math.sin(a) * q); g.lineTo(X + Math.cos(a - .035) * M, Y + Math.sin(a - .035) * M); g.lineTo(X + Math.cos(a + .035) * M, Y + Math.sin(a + .035) * M); g.fill(); } }
  }
  const base = () => g.setTransform(dpr * Z, 0, 0, dpr * Z, dpr * ox, dpr * oy); base();
  // bords de sortie, visibles quand quelqu'un s'en approche
  for (const s of [-1, 1]) { let near = 0; G.P.forEach((f, i) => { if (f.al) near = Math.max(near, 1 - (S.BX - pos[i][0] * s) / 6); }); if (near > 0) { g.globalAlpha = clamp(near, 0, .75); g.setLineDash([.5, .35]); line(g, '#d9122b', .16, s * S.BX, -14, s * S.BX, 9); g.setLineDash([]); g.globalAlpha = 1; } }
  D.drawStage(g, G.ar, G.pl, t, G.t);
  for (const s of G.Q) if (s.k === 7) at(...qp(s, qpos), () => A.shotArt(g, s, t));
  for (const s of G.I) at(...qp(s, qpos), () => { if (s.t > 10 && Math.sin(t * 22) > 0) g.globalAlpha = .35; A.itemArt(g, s.k, t, !s.g); });
  const order = G.P.map((f, i) => i).filter(i => G.P[i].al).sort((a, b) => pr(G.P[a]) - pr(G.P[b])), top = Math.max(...G.P.map(f => f.w)), solo = G.P.filter(f => f.w === top).length === 1 && top > 0;
  for (const i of order) { const f = G.P[i], a = animate(G, f, i, sd); f.lead = solo && f.w === top; body(G, f, i, a, pos[i], t, o); }
  for (const s of G.Q) if (s.k !== 7 && s.k !== 9) at(...qp(s, qpos), () => A.shotArt(g, s, t));
  if (G.dt > 0 && G.ph === PH.FIGHT) duel(G, pos, t);
  fxDraw(sd, t); for (const q of rays) beam(q, dt); rays = rays.filter(q => q.l > 0);
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  // repères : toi, et ceux qui sortent du cadre
  G.P.forEach((f, i) => { if (!f.al) return; const X = ox + pos[i][0] * Z, Y = oy - pos[i][1] * Z, s = f.m.size, c = A.TEAM[i], top = r.t + 6, bot = r.t + r.h - 6; const m = o.marks?.[i];
    if (X < 8 || X > W - 8 || Y < top || Y - 1.4 * Z > bot + 40) { const px = clamp(X, 30, W - 30), py = clamp(Y - .7 * Z, top + 30, bot - 26); g.save(); g.translate(px, py); circ(g, 0, 0, 25, INK); circ(g, 0, 0, 21, '#fff'); g.save(); const k = f.c === 1 ? 20 : 25; g.scale(k, k); g.translate(0, f.c === 1 ? .15 : .06); A.fighter; bust(f.c); g.restore(); const an = Math.atan2(Y - py, X - px); g.rotate(an); poly(g, INK, 26, -9, 41, 0, 26, 9); poly(g, c, 28, -5, 36, 0, 28, 5); g.restore(); }
    else if (m) { const y = Y - (f.c === 1 ? 2.25 : 1.95) * s * Z - 6; g.font = '800 13px Rubik,sans-serif'; const w = g.measureText(m).width + 14; rr(g, X - w / 2 - 2, y - 21, w + 4, 21, 8, INK); rr(g, X - w / 2, y - 19, w, 17, 6, c); poly(g, INK, X - 7, y - 1, X + 7, y - 1, X, y + 8); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(m, X, y - 10); } });
  if (cam.flash > 0) { g.globalAlpha = cam.flash; g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.globalAlpha = 1; }
}
const pr = f => f.st === ST.ATK || f.st === ST.SPEC ? 2 : f.sn > 0 ? 0 : 1, qp = (s, q) => q?.get(s.i) || [s.x, s.y], bust = c => { const cvx = busts[c] ||= (() => { const k = document.createElement('canvas'); k.width = k.height = 96; A.portrait(k, c, 0, { eye: 'h', m: 'o' }); return k; })(); g.drawImage(cvx, -.72, -.78, 1.44, 1.44); }, busts = [];
function at(x, y, f) { g.save(); g.translate(x, -y); f(); g.restore(); }
function body(G, f, i, a, p, t, o) {
  const s = f.m.size, [x, y] = p; let gy = -99; for (const q of G.pl) if (x > q.x0 && x < q.x1 && q.y <= y + .2) gy = Math.max(gy, q.y);
  if (gy > -90) ell(g, x, -gy, clamp(.55 - (y - gy) * .05, .2, .55) * s, .09, '#2a171238');
  g.save(); g.translate(x + (f.hs > 0 && f.sn > 0 ? (R() - .5) * .16 : 0), -y);
  if (f.m.drone) { g.save(); g.translate(a.dx - x, y - a.dy); A.drone(g, t); g.restore(); }
  if (f.st === ST.CLAW) { g.save(); g.translate(0, -2.1 * s); A.claw(g, 0); g.restore(); }
  if (f.st === ST.CHARGE) { const q = Math.min(1, f.ch / .8), col = q >= 1 ? '#fff' : '#ffe100'; g.globalAlpha = .25 + .3 * q; burst(g, 0, -.8 * s, (1 + .6 * q) * s, (.6 + .4 * q) * s, 9, col, t * 6); g.globalAlpha = 1; if (R() < .5) { const an = R() * TAU; add({ k: 2, x: x + Math.cos(an) * 1.7, y: y + .8 + Math.sin(an) * 1.7, vx: -Math.cos(an) * 7, vy: -Math.sin(an) * 7, l: .18, L: .28, r: .06, c: col, g: 0 }); } if (f.m.mag) { g.strokeStyle = '#d9122b66'; g.lineWidth = .1; for (let k = 0; k < 3; k++) { g.beginPath(); g.arc(0, -.8, 6 * (1 - (t * 1.4 + k / 3) % 1), 0, TAU); g.stroke(); } } }
  if (f.hr > 0 || f.ct > 0) { g.globalAlpha = .5 + .2 * Math.sin(t * 22); burst(g, 0, -.8 * s, 1.15 * s, .78 * s, 12, f.hr > 0 ? '#ff5a3c' : '#7fe3ff', -t * 5); g.globalAlpha = 1; }
  if (f.inv > 1.05 && f.m.vip) { g.globalAlpha = .55; circ(g, 0, -.8 * s, 1.1 * s, '#ffc917'); g.globalAlpha = 1; }
  if (f.st === ST.DASH) for (let k = 1; k < 4; k++) { g.save(); g.globalAlpha = .3 - .07 * k; g.translate(-f.dx * k * .55, f.dy * k * .5); ell(g, 0, -.85 * s, .55 * s, .5 * s, A.TEAM[i]); g.restore(); }
  if (f.inv > 0 && f.st !== ST.DASH && f.st !== ST.CLAW && !(f.m.vip && f.inv > 1.05) && Math.sin(t * 46) > .1) g.globalAlpha = .5;
  A.fighter(g, f, a, i, t); g.globalAlpha = 1;
  if (f.sl > .1) { const Y = (f.c === 1 ? -1.55 : -1.2) * s; ell(g, 0, Y, .4 * s, .2 * s, '#fff'); ell(g, -.24 * s, Y + .16, .13, .2, '#fff'); ell(g, .2 * s, Y + .2, .11, .24, '#fff'); }
  if (f.fz > 0) { g.globalAlpha = .62; rr(g, -.75 * s, -1.75 * s, 1.5 * s, 1.8 * s, .15, '#9fe0fb'); g.globalAlpha = 1; g.strokeStyle = '#fff'; g.lineWidth = .07; g.beginPath(); g.roundRect(-.75 * s, -1.75 * s, 1.5 * s, 1.8 * s, .15); g.stroke(); line(g, '#fff', .07, -.5 * s, -1.45 * s, -.2 * s, -1.6 * s); line(g, '#fff', .05, -.55 * s, -1.1 * s, .1 * s, -1.5 * s); }
  if (f.sh > 0) { const R0 = 1.12 * s; g.globalAlpha = .3; circ(g, 0, -.82 * s, R0, '#9fe6ff'); g.globalAlpha = .9; g.strokeStyle = '#fff'; g.lineWidth = .06; g.beginPath(); g.arc(0, -.82 * s, R0, 0, TAU); g.stroke(); for (let k = 0; k < 7; k++) { const q = k * TAU / 7 + t * .6; g.globalAlpha = .6; circ(g, Math.cos(q) * R0 * .78, -.82 * s + Math.sin(q) * R0 * .78, .13, '#ffffff'); } g.globalAlpha = 1; }
  if (f.sn > .25 && f.p > 60) for (let k = 0; k < 3; k++) { const q = t * 8 + k * TAU / 3; burst(g, Math.cos(q) * .6, -2 * s + Math.sin(q) * .16, .14, .06, 5, '#ffe100', q); }
  if (f.et > 0) { const w = o.emotes?.[f.em] || ''; const l = A.labelW(g, w, .42) + .5, k = Math.min(1, (2 - f.et) * 9), Y = -(f.c === 1 ? 2.9 : 2.6) * s; g.translate(0, Y); g.scale(k, k); rr(g, -l / 2 - .07, -.42, l + .14, .84, .3, INK); poly(g, INK, -.16, .3, .22, .3, 0, .72); rr(g, -l / 2, -.35, l, .7, .24, '#fff'); poly(g, '#fff', -.07, .28, .13, .28, .01, .54); A.label(g, w, 0, .02, .42, INK); }
  g.restore();
}
function duel(G, pos, t) { const D2 = G.P.map((f, i) => i).filter(i => G.P[i].st === ST.DUEL); if (D2.length < 2) return; const [a, b] = D2.sort((p, q) => pos[p][0] - pos[q][0]), x = (pos[a][0] + pos[b][0]) / 2, y = pos[a][1] + 3.3, n = G.P[a].dn - G.P[b].dn, k = clamp(n / 10, -1, 1), w = 4.4; at(x, y, () => { const z = 1 + Math.sin(t * 30) * .05; if (R() < .4) sparks(x, y - 2.4, 2, '#ffe100', 11); g.save(); g.scale(z, z); A.label(g, 'MARTÈLE !', 0, -.62, .82, '#ffe100', .24); g.restore(); rr(g, -w / 2 - .1, -.05, w + .2, .62, .2, INK); g.save(); g.beginPath(); g.roundRect(-w / 2, .05, w, .42, .13); g.clip(); g.fillStyle = A.TEAM[a]; g.fillRect(-w / 2, 0, w / 2 + k * w / 2, .5); g.fillStyle = A.TEAM[b]; g.fillRect(k * w / 2, 0, w, .5); g.fillStyle = '#fff'; g.fillRect(k * w / 2 - .06, 0, .12, .5); g.restore(); }); }
function beam(q, dt) { q.l -= dt; const k = q.l / .8, a = [Math.PI / 2, Math.PI, -Math.PI / 2, 0][q.side]; g.save(); g.translate(q.x, -q.y); g.rotate(-a); for (let i = 0; i < 9; i++) { const s = (i - 4) * .17, l = (16 + (i * 7 % 5) * 3) * Math.sin(Math.min(1, (1 - k) * 5) * Math.PI / 2); g.globalAlpha = k; g.fillStyle = [q.c, '#fff', '#ffe100'][i % 3]; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(s - .045) * l, Math.sin(s - .045) * l); g.lineTo(Math.cos(s + .045) * l, Math.sin(s + .045) * l); g.fill(); } burst(g, 0, 0, 3.6 * k + .4, 2 * k, 13, '#fff', k * 2); g.globalAlpha = 1; g.restore(); }
function fxDraw(dt, t) {
  for (const p of P) { p.l -= dt; if (p.l <= 0) continue; p.x += p.vx * dt; p.y += p.vy * dt; p.vy -= p.g * dt; const k = clamp(p.l / p.L, 0, 1);
    if (p.k === 0) { p.a += p.w * dt; g.save(); g.translate(p.x, -p.y); g.rotate(p.a); g.globalAlpha = Math.min(1, k * 3); rr(g, -p.r - .03, -p.r * .8 - .03, p.r * 2 + .06, p.r * 1.6 + .06, p.r * .5, INK); rr(g, -p.r, -p.r * .8, p.r * 2, p.r * 1.6, p.r * .5, p.c); g.restore(); }
    else if (p.k === 1) { g.globalAlpha = k * .8; p.vx *= 1 - 3 * dt; circ(g, p.x, -p.y, p.r * (1.5 - k * .7), p.c); }
    else if (p.k === 2) { g.globalAlpha = 1; line(g, p.c, p.r * k + .02, p.x, -p.y, p.x - p.vx * .035 * k, -p.y + p.vy * .035 * k); }
    else if (p.k === 3) { g.globalAlpha = k; g.strokeStyle = p.c; g.lineWidth = p.w * k + .02; g.beginPath(); g.arc(p.x, -p.y, p.r * (1 - k * k * .75), 0, TAU); g.stroke(); }
    else if (p.k === 4) { g.globalAlpha = 1; burst(g, p.x, -p.y, p.r * (1.25 - k * .35), p.r * .42, 8, INK, p.a); burst(g, p.x, -p.y, p.r * (1.1 - k * .35), p.r * .38, 8, p.c, p.a); burst(g, p.x, -p.y, p.r * .6, p.r * .24, 8, '#fff', p.a + .3); }
    else { p.a += p.w * dt; p.vx *= 1 - 1.6 * dt; if (p.vy < -5) p.vy = -5; g.save(); g.translate(p.x, -p.y); g.rotate(p.a); g.scale(1, Math.cos(p.a * 1.7)); g.globalAlpha = Math.min(1, k * 4); rr(g, -p.r - .03, -p.r * .65 - .03, p.r * 2 + .06, p.r * 1.3 + .06, .04, INK); rr(g, -p.r, -p.r * .65, p.r * 2, p.r * 1.3, .03, p.c); g.restore(); }
  } P = P.filter(p => p.l > 0); g.globalAlpha = 1;
  for (const w of T) { w.l -= dt; if (w.l <= 0) continue; w.y += w.vy * dt; w.vy *= 1 - 3 * dt; const e = 1 - w.l / w.L, s = w.k * (e < .14 ? .5 + e / .14 * .75 : e < .25 ? 1.25 - (e - .14) / .11 * .25 : 1); g.save(); g.translate(clamp(w.x, cam.x - cam.rect.w / cam.Z / 2 + 1.2, cam.x + cam.rect.w / cam.Z / 2 - 1.2), -w.y); g.rotate(w.a); g.scale(s, s); g.globalAlpha = Math.min(1, w.l / w.L * 3.5); A.label(g, w.t, 0, 0, .8, w.c, .26); g.restore(); } T = T.filter(w => w.l > 0); g.globalAlpha = 1;
}
export const size = () => [W, H];
