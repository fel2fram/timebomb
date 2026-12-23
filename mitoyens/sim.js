// Mitoyens : le moteur. Une ville commune, des portefeuilles séparés : chaque bâtiment ne paie que celui qui l'a créé.
// L'hôte fait tourner step() ; tout le monde peut recalculer derive() pour l'affichage.
import { N, NN, BEAT, MONTH, TERM, NIGHT, Z, NEED, CITY, KD, SRV, GOAL, LIM, INF, JOBS, CARDS, CITIES, LVN } from './data.js?v=4';
export const at = (x, y) => y * N + x, inMap = (x, y) => x >= 0 && y >= 0 && x < N && y < N, cl = (v, a, b) => v < a ? a : v > b ? b : v;
export const ROAD = 4, RUB = 5; // couverture d'une case : 0 rien, 1-3 arbres, 4 route, 5 gravats
export const rnd = G => { let t = G.rs = (G.rs + 0x6D2B79F5) | 0; t = Math.imul(t ^ t >>> 15, 1 | t); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const ri = (G, n) => Math.floor(rnd(G) * n), one = (G, a) => a[ri(G, a.length)], ev = (G, ...e) => { G.ev.push(e); };
const mix = (G, a) => { for (let i = a.length - 1; i > 0; i--) { const j = ri(G, i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };

// ---------- terrain ----------
function noise(G, s) { const g = Math.ceil(N / s) + 2, a = Array.from({ length: g * g }, () => rnd(G)), f = t => t * t * (3 - 2 * t); return (x, y) => { const u = x / s, v = y / s, i = u | 0, j = v | 0, p = f(u - i), q = f(v - j), A = (m, n) => a[n * g + m]; return (A(i, j) * (1 - p) + A(i + 1, j) * p) * (1 - q) + (A(i, j + 1) * (1 - p) + A(i + 1, j + 1) * p) * q; }; }
function terrain(G) {
  const { h, r, cx, cy } = G, a = noise(G, 13), b = noise(G, 6), c = noise(G, 3), w = noise(G, 8), f = noise(G, 7), kind = ri(G, 4), an = rnd(G) * Math.PI * 2, ca = Math.cos(an), sa = Math.sin(an), off = 6.5 + rnd(G) * 1.5, bend = rnd(G) * 6;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = at(x, y), dx = x - cx, dy = y - cy, u = dx * ca + dy * sa, v = -dx * sa + dy * ca, wob = (w(x, y) - .5) * 5, e = a(x, y) * .6 + b(x, y) * .3 + c(x, y) * .1;
    let wet; if (kind === 0) wet = u > off + 1 + wob * .8; else if (kind === 1) wet = Math.abs(u - off - 1.6 - Math.sin((v + bend) / 7) * 1.8 - wob * .3) < 2.1; else if (kind === 2) wet = Math.hypot((u - off - 4.5) * 1.05, v * .72) < 5.2 + wob; else wet = Math.hypot(dx, dy) > 23 + wob * 1.4 || Math.hypot(u - off - 2.5, v * .8) < 2.6 + wob * .4;
    h[i] = wet ? 0 : e > .68 ? 4 : e > .58 ? 3 : e > .47 ? 2 : 1; }
  for (let k = 0; k < 3; k++) { const o = h.slice(); for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) { const i = at(x, y); if (!o[i]) continue; const n = [i - 1, i + 1, i - N, i + N, i - N - 1, i + N + 1, i - N + 1, i + N - 1].map(j => o[j]).filter(v => v), up = n.filter(v => v > o[i]).length, dn = n.filter(v => v < o[i]).length; if (up >= 5) h[i]++; else if (dn >= 5) h[i]--; } } // plateaux lissés
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = at(x, y), d = Math.max(Math.abs(x - cx), Math.abs(y - cy)); if (d < 5.5) h[i] = 1; else if (d < 8 && h[i] > 2) h[i] = 2; if (!h[i]) continue; const p = f(x, y); if (d > 2 && (p > .61 ? rnd(G) < .6 : rnd(G) < .05)) r[i] = 1 + ri(G, 3); }
  // une route ne monte que d'un étage à la fois : jamais de marche plus haute, et des rives basses pour les ponts
  for (let k = 0, ch = true; ch && k < 12; k++) { ch = false; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = at(x, y); if (!h[i]) continue; let m = 9; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (inMap(x + a, y + b)) { const v = h[at(x + a, y + b)]; m = Math.min(m, v ? v + 1 : 2); } if (h[i] > m) { h[i] = m; ch = true; } } }
}

// ---------- ville, joueurs ----------
export function newCity(seed, o = {}) {
  const G = { seed, rs: seed | 0, t: 0, name: '', h: new Uint8Array(NN), r: new Uint8Array(NN), b: new Int16Array(NN), B: new Map(), P: [], nid: 1, cx: N >> 1, cy: N >> 1, lv: 1, lim: LIM[1], goal: 0, tl: 0, sat: 62, D: .35, dem: { R: 1, C: .4, I: .4 }, pop: 0, jc: 0, ji: 0, cap: 0, use: 0, term: null, cr: null, gd: null, plan: [], seen: {}, won: 0, lastR: 4, pop0: 0, hist: [], log: [], pause: 0, spd: 1, solo: 0, ev: [], F: null, dirty: true };
  net(G); G.name = o.name || one(G, CITIES); terrain(G); const { cx, cy } = G; const hall = put(G, 'hall', cx - 1, cy - 1, -1, 1); hall.v = 0;
  for (let x = cx - 5; x <= cx + 4; x++) { G.r[at(x, cy + 1)] = ROAD; G.log.push([0, -1, at(x, cy + 1)]); } derive(G); return G;
}
const net = G => { G.db = new Set; G.dx = []; G.dc = new Set; G.dp = new Set; };
export function addPlayer(G, o) { // un nouvel associé démarre avec de quoi rattraper les autres
  const avg = G.P.length ? G.P.reduce((s, p) => s + p.worth, 0) / G.P.length : 0, p = { id: o.id, n: o.n || 'Associé', j: o.j | 0, bot: o.bot | 0, on: 1, cash: Math.round(200 + avg * .3), inc: 0, worth: 0, help: 1, nz: 0, sk: .3, cards: [], pick: [], msn: null, mn: 0, str: 0, bub: [], cmb: 0, cmt: 0, perm: {}, free: 0, se: 0, st: { earn: 0, earnT: 0, tap: 0, fire: 0, msn: 0, gold: 0, mit: 0, fus: 0, best: 0, gift: 0 } };
  p.m = mods(p); G.P.push(p); const i = G.P.length - 1; G.dp.add(i); if (!G.term) startTerm(G); if (!G.goal) G.goal = goalFor(G, 2); mission(G, i); G.dirty = true; ev(G, 'join', i); return i;
}
const act = G => G.P.filter(p => p.on || p.bot).length || 1, crew = G => 1 + .5 * (act(G) - 1); // une équipe plus nombreuse vise plus haut
const NOM = [0, 0, 60, 150, 210, 300, 360, 420, 480]; // durée visée de chaque rang, en secondes
const goalFor = (G, lv) => { const nom = NOM[lv] ?? 480, el = lv > 2 ? (G.t - G.tl) / 8 : nom, f = cl((NOM[lv - 1] || nom) / Math.max(30, el), .8, 1.25); return Math.round(Math.max((GOAL[lv] ?? G.pop * 2.2) * crew(G) * (.8 + .5 * G.D) * (lv > 2 ? f : 1), G.pop * 1.45) / 10) * 10; };

export function mods(p) {
  const m = { R: 1, C: 1, I: 1, E: 1, S: 1, P: 1, all: 1, lot: 1, cE: 1, cS: 1, cP: 1, pow: 1, pol: 1, grow: 1, mit: 1, bub: 1, gold: 1, ins: 1, pr: 0, terr: 0, haus: 1, int: 0, noct: 0, view: 0, chain: 0, roof: 0, sky: 0, big: 0 };
  const j = JOBS[p.j]?.k; if (j === 'prom') m.R += .25; if (j === 'com') m.C += .25; if (j === 'ind') m.I += .3; if (j === 'elec') { m.cE = .7; m.pow = 1.3; } if (j === 'pays') { m.cP = .5; m.P = 3; } if (j === 'adj') { m.cS = .65; m.S = 1.6; }
  for (const k of p.cards) switch (k) { case 'loyR': m.R += .2; break; case 'loyC': m.C += .2; break; case 'loyI': m.I += .25; break; case 'elec': m.pow += .35; break; case 'lot': m.lot *= .75; break; case 'fast': m.grow += .6; break; case 'bub': m.bub += 1; break; case 'park': m.pr += 1; m.cP *= .7; break; case 'srv': m.S += 1; break; case 'ins': m.ins = 2; break; case 'mit': m.mit += 1; break; case 'terr': m.terr = .6; break; case 'filt': m.pol = .5; break; case 'haus': m.haus += .45; break; case 'gold': m.gold += 2; break; case 'int': m.int = .02; break; case 'noct': m.noct = 2; break; case 'view': m.view = .5; break; case 'chain': m.chain = .12; break; case 'roof': m.roof = 1; break; case 'age': m.all += .35; break; case 'sky': m.sky = .03; break; case 'big': m.big = 1; break; }
  return m;
}
const M0 = mods({ j: -1, cards: [] }), md = (G, o) => G.P[o]?.m || M0;

// ---------- bâtiments ----------
const own = (G, o, k) => { let n = 0; for (const b of G.B.values()) if (b.o === o && b.k === k) n++; return n; };
export function price(G, o, k) {
  const d = KD[k], p = G.P[o], m = p.m, f = .84 + .46 * G.D; if (k === 'road') return Math.round(2 * INF[G.lv]); if (k === 'tree') return Math.round(3 * INF[G.lv]); if (!d) return 1 / 0;
  if (d.z) return p.free > 0 ? 0 : Math.max(2, Math.round(d.c * lotP(G, p) * m.lot * f)); if (d.g === 'X') return 0;
  if (d.g === 'W') return Math.round(fund(G, d) * .1); return Math.round(Math.max(d.c, d.u * 12 * lotP(G, p)) * (1 + .1 * own(G, o, k)) * (d.g === 'E' ? m.cE : d.g === 'S' ? m.cS : m.cP) * f);
}
const lotP = (G, p) => { let z = 0; for (const q of G.P) z += q.nz; return 1 + ((p.nz + (z - p.nz) * .27) / 18.5) ** 2.22; }; // le terrain se fait rare quand la ville grandit, et surtout quand ton propre parc grandit : le plus petit joueur paie moins cher
export const upCost = (G, o, b) => Math.round([0, .25, .45, 2, 5, 0][b.l] * 12 * lotP(G, G.P[o]) * (.84 + .46 * G.D));
export function upWhy(G, b) { // pourquoi ce bâtiment ne peut pas grandir tout de suite ('' : il peut)
  const z = Z[b.k], l = b.l; if (!z || !l) return 'Le chantier n’a pas encore démarré'; if (l > 4) return 'Il est au maximum'; if (b.w === 1 && l === 3 && G.lv < CITY[4]) return `Il faut une ${LVN[CITY[4]].toLowerCase()}`; if (G.lv < CITY[l + 1]) return `Il faut le rang ${LVN[CITY[l + 1]].toLowerCase()}`; if (b.q < NEED[l + 1]) return `Il lui manque ${NEED[l + 1] - b.q} points d’attrait`; if (!b.on) return 'Pas de courant'; if (G.dem[b.k] < -.15) return 'Personne ne veut s’installer pour l’instant'; if (l === 3 && !fusable(G, b)) return 'Il en faut quatre pareils à toi, en carré'; if (G.cap - G.use < (l === 3 ? z.use[4] / 4 - z.use[3] : z.use[l + 1] - z.use[l])) return 'La ville manque de courant'; return '';
}
const fund = (G, d) => Math.max(400, G.P.reduce((s, p) => s + p.inc, 0)) * d.mo; // un grand projet coûte des mois de revenus de toute l'équipe
function put(G, k, x, y, o, l, w = KD[k].w) {
  const b = { id: G.nid++, k, x, y, w, o, l, v: ri(G, 12), g: 0, f: 0, br: 0, val: 0, t: G.t, inc: 0, q: 0, on: 1, mit: 0, mx: 1, off: 0 }; G.B.set(b.id, b); const hh = G.h[at(x, y)];
  for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) { const c = at(x + i, y + j); G.b[c] = b.id; if (G.r[c] || G.h[c] !== hh) { G.r[c] = 0; G.h[c] = hh; G.dc.add(c); } } G.db.add(b.id); G.dirty = true; G.log.push([G.t >> 2, b.id, k, x, y, w, o, l]); return b;
}
function drop(G, b, rub) { for (let j = 0; j < b.w; j++) for (let i = 0; i < b.w; i++) { const c = at(b.x + i, b.y + j); G.b[c] = 0; if (rub) { G.r[c] = RUB; G.dc.add(c); } } G.B.delete(b.id); G.db.delete(b.id); G.dx.push(b.id); G.dirty = true; G.log.push([G.t >> 2, b.id, 0]); }
const inLim = (G, x, y) => x >= G.cx - G.lim && x < G.cx + G.lim && y >= G.cy - G.lim && y < G.cy + G.lim;
export { inLim };
export function shore(G, x, y, w) { for (let j = -1; j <= w; j++) for (let i = -1; i <= w; i++) { const X = x + i, Y = y + j; if (inMap(X, Y) && !G.h[at(X, Y)]) return true; } return false; }
// ses propres petits bâtiments peuvent laisser la place à un équipement ou à une rue
export const small = (o, b) => !!b && b.o === o && b.w === 1 && !!(Z[b.k] || b.k === 'sq') && !b.g && !(b.f > 0);
export const under = (G, o, k, x, y) => { const L = [], w = KD[k].w; for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) { const b = inMap(x + i, y + j) && G.B.get(G.b[at(x + i, y + j)]); if (small(o, b)) L.push(b); } return L; };
// '' si on peut poser, sinon la raison ; over : remplacer ses propres bâtiments est permis
export function can(G, o, k, x, y, over) {
  const d = KD[k], p = G.P[o]; if (!d || !d.w) return 'Impossible'; if (d.lv > G.lv) return 'Pas encore débloqué'; if (d.g === 'X' && !(p.perm[k] > 0)) return 'Il te faut le permis'; if (d.g === 'W' && [...G.B.values()].some(b => b.k === k)) return 'Il existe déjà';
  let acc = false; for (let j = 0; j < d.w; j++) for (let i = 0; i < d.w; i++) { const X = x + i, Y = y + j; if (!inMap(X, Y) || !inLim(G, X, Y)) return 'Hors de la commune'; const c = at(X, Y); if (!G.h[c]) return 'Dans l’eau'; if (G.b[c] && !(over && under(G, o, k, X - i, Y - j).some(b => b.id === G.b[c]))) return 'Déjà occupé'; if (G.r[c] === ROAD) return 'Il y a une route'; if (G.F.acc[c] < 999) acc = true; }
  if (d.shore && !shore(G, x, y, d.w)) return 'Doit toucher l’eau'; if (!acc && d.g !== 'P') return 'Trop loin d’une route'; return '';
}
const refund = (G, b) => { const p = G.P[b.o]; return p ? Math.round(b.val * (G.t - b.t < 96 ? 1 : .5)) : 0; };

// ---------- calcul des champs et des revenus ----------
function spread(A, b, r, v) { const x1 = b.x + b.w - 1, y1 = b.y + b.w - 1; for (let y = Math.max(0, b.y - r); y <= Math.min(N - 1, y1 + r); y++) for (let x = Math.max(0, b.x - r); x <= Math.min(N - 1, x1 + r); x++) { const dx = x < b.x ? b.x - x : x > x1 ? x - x1 : 0, dy = y < b.y ? b.y - y : y > y1 ? y - y1 : 0, d = dx > dy ? dx + dy * .4 : dy + dx * .4; if (d <= r + .3) A[y * N + x] += v * (1 - d / (r + 1.2)); } }
export function around(b, r, f) { const x1 = b.x + b.w - 1, y1 = b.y + b.w - 1; for (let y = Math.max(0, b.y - r); y <= Math.min(N - 1, y1 + r); y++) for (let x = Math.max(0, b.x - r); x <= Math.min(N - 1, x1 + r); x++) { const dx = x < b.x ? b.x - x : x > x1 ? x - x1 : 0, dy = y < b.y ? b.y - y : y > y1 ? y - y1 : 0, d = dx > dy ? dx + dy * .4 : dy + dx * .4; if (d <= r + .3) f(y * N + x, d); } }
const cover = (A, b, r) => around(b, r, i => { A[i]++; }), avg = (A, b) => { if (b.w === 1) return A[at(b.x, b.y)]; let s = 0; for (let j = 0; j < b.w; j++) for (let i = 0; i < b.w; i++) s += A[at(b.x + i, b.y + j)]; return s / (b.w * b.w); };
export const reach = (G, b) => { const d = KD[b.k]; return d.r ? d.r + (d.park ? md(G, b.o).pr : 0) : 0; };
export const season = G => G.term ? (G.term.n - 1) % 4 : 0, night = G => !!G.term && G.term.end - G.t < NIGHT;
export const maxL = (q, lv) => { let l = 1; while (l < 5 && q >= NEED[l + 1] && lv >= CITY[l + 1]) l++; return l; };
export const powOf = (G, b) => { const d = KD[b.k]; return d.pow ? (d.pow + (b.k === 'wind' ? (G.h[at(b.x, b.y)] - 1) * 7 : 0)) * md(G, b.o).pow : 0; };
export const fresh = k => ({ net: new Uint8Array(NN), acc: new Uint16Array(NN).fill(999), park: new Float32Array(NN), pol: new Float32Array(NN), cust: new Float32Array(NN), shop: new Float32Array(NN), ind: new Float32Array(NN), hab: new Float32Array(NN), mus: new Uint8Array(NN), cas: new Uint8Array(NN), gar: new Uint8Array(NN), green: new Uint8Array(NN), eau: k?.eau || null, srv: Object.fromEntries(SRV.map(s => [s, new Uint8Array(NN)])) });
export function derive(G) {
  const F = fresh(G.F), { h, r } = G, B = [...G.B.values()], hall = B[0]?.k === 'hall' ? B[0] : B.find(b => b.k === 'hall'), Q = []; G.F = F; G.dirty = false;
  if (!F.eau) { F.eau = new Uint8Array(NN); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (!h[at(x, y)]) for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) if (inMap(x + i, y + j)) { const c = at(x + i, y + j), v = Math.max(Math.abs(i), Math.abs(j)) < 2 ? 2 : 1; if (v > F.eau[c]) F.eau[c] = v; } }
  // routes reliées à la mairie, puis cases desservies (à deux cases d'une route)
  const D = new Uint16Array(NN).fill(999), push = (c, d) => { if (r[c] === ROAD && D[c] === 999) { D[c] = d; F.net[c] = 1; Q.push(c); } };
  if (hall) for (let i = -1; i <= hall.w; i++) for (let j = -1; j <= hall.w; j++) if ((i < 0 || i === hall.w) !== (j < 0 || j === hall.w)) push(at(hall.x + i, hall.y + j), 1);
  for (let q = 0; q < Q.length; q++) { const c = Q[q], x = c % N, y = (c / N) | 0, d = D[c]; const go = e => { if (Math.abs((h[e] || h[c]) - (h[c] || h[e])) <= 1) push(e, d + 1); }; if (x) go(c - 1); if (x < N - 1) go(c + 1); if (y) go(c - N); if (y < N - 1) go(c + N); for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) if (inMap(x + i, y + j)) { const e = at(x + i, y + j), v = d + Math.max(Math.abs(i), Math.abs(j)); if (v < F.acc[e]) F.acc[e] = v; } }
  // ce que chaque bâtiment diffuse autour de lui
  for (const b of B) { const z = Z[b.k], d = KD[b.k], m = md(G, b.o); if (z) { if (!b.l) continue; if (b.k === 'R') { const p = z.pop[b.l] / (b.w * b.w); for (let j = 0; j < b.w; j++) for (let i = 0; i < b.w; i++) F.hab[at(b.x + i, b.y + j)] = p; spread(F.cust, b, 5, z.pop[b.l]); } else if (b.k === 'C') spread(F.shop, b, 3, b.w * b.w); else { spread(F.ind, b, 2, b.w * b.w); spread(F.pol, b, b.l > 3 ? 5 : 3, z.pol[b.l] * m.pol); } if (m.roof && b.l > 2) spread(F.park, b, 2, 6); }
    else if (!b.br && !(b.fu > 0)) { if (d.park) { spread(F.park, b, reach(G, b), d.park); around(b, 1, i => { F.green[i] = 1; }); } if (d.pol) spread(F.pol, b, d.pr, d.pol * m.pol); if (d.srv) cover(F.srv[d.srv], b, d.r); if (b.k === 'scrub') spread(F.pol, b, d.r, -22); if (b.k === 'casino') spread(F.park, b, d.r, -14); if (b.k === 'fair') spread(F.park, b, 1, -8); if (b.k === 'marina') spread(F.cust, b, 5, 120); if (b.k === 'museum') cover(F.mus, b, d.r); if (b.k === 'castle') cover(F.cas, b, d.r); if (b.k === 'gare') cover(F.gar, b, d.r); } }
  // courant : les quartiers les plus éloignés de la mairie sont coupés les premiers
  let cap = 24 * crew(G), use = 0; const heat = season(G) === 3 ? 1.2 : 1, cons = [], plants = []; for (const b of B) { b.ac = 999; for (let j = 0; j < b.w; j++) for (let i = 0; i < b.w; i++) b.ac = Math.min(b.ac, F.acc[at(b.x + i, b.y + j)]); const d = KD[b.k]; if (d.pow) { b.on = b.ac < 999 && !b.br ? 1 : 0; b.pw = powOf(G, b); if (b.on) { cap += b.pw; plants.push(b); } } else { b.us = Z[b.k] ? Z[b.k].use[b.l] * heat : (d.use || 0); if (b.us) cons.push(b); else b.on = b.ac < 999 || d.g === 'P' || d.g === 'M' ? 1 : 0; } }
  cons.sort((a, b) => a.ac - b.ac || a.id - b.id); let left = cap; for (const b of cons) { use += b.us; b.on = b.ac < 999 && left >= b.us ? 1 : 0; if (b.on) left -= b.us; } G.cap = Math.round(cap); G.use = Math.round(use);
  // attrait, voisins et revenus
  const P = G.P, sea = season(G), nt = night(G), won = k => B.some(b => b.k === k && !(b.fu > 0)), wS = won('stade') ? 1.15 : 1, wA = won('aero') ? 1.2 : 1, wT = won('tour') ? 1.15 : 1, tvs = P.map(() => 0), tow = P.map(() => 0); for (const b of B) { if (b.k === 'tv' && b.o >= 0) tvs[b.o]++; if (b.l > 3 && b.o >= 0) tow[b.o]++; } for (const p of P) { p.inc = 0; p.worth = p.cash; p.nz = 0; p.mitn = 0; p.by = {}; }
  G.pop = 0; G.jc = 0; G.ji = 0; const usedShare = cap > 0 ? Math.min(1, use / cap) : 0;
  for (const b of B) { const p = P[b.o]; if (!p) { if (b.fu === undefined) continue; }
    const z = Z[b.k], d = KD[b.k], m = md(G, b.o); let v = 0, nb = 0, tC = 0, tCm = 0, tM = 0; const ids = [];
    for (let e = 0; e < b.w * 4; e++) { const s = e / b.w | 0, t = e % b.w, X = b.x + (s === 0 ? t : s === 1 ? b.w : s === 2 ? t : -1), Y = b.y + (s === 0 ? -1 : s === 1 ? t : s === 2 ? b.w : t); if (!inMap(X, Y)) continue; const n = G.b[at(X, Y)]; if (!n || ids.includes(n)) continue; ids.push(n); const o = G.B.get(n); if (!o || o.o < 0) continue; if (o.o !== b.o && (o.l > 0 || !Z[o.k])) nb++; if (o.k === 'C' && o.l) { tC++; if (o.o === b.o) tCm++; } if (o.k === 'market' && !o.br) tM = 1; }
    b.mit = Math.min(4, nb); const mit = b.mit * .05 * m.mit;
    if (z) { const park = avg(F.park, b), pol = Math.max(0, avg(F.pol, b)), eau = avg(F.eau, b), hh = h[at(b.x, b.y)], S = s => F.srv[s][at(b.x, b.y)] > 0 ? 1 : 0; b.po = pol; let q;
      if (b.k === 'R') q = 31 + eau * 5 + (hh - 1) * 3 + cl(park, -30, 34) + Math.min(8, avg(F.shop, b) * 2) + S('fire') * 4 + S('school') * 10 + S('police') * 7 + S('bus') * 7 + S('hosp') * 9 + b.mit * 1.5 - pol * 1.6;
      else if (b.k === 'C') q = 20 + Math.min(44, 8.2 * Math.log2(1 + avg(F.cust, b) / 11)) + cl(park * .35, -4, 9) + S('fire') * 2 + S('police') * 8 + S('bus') * 11 + Math.min(8, Math.max(0, avg(F.shop, b) - b.w * b.w) * 1.2) + b.mit * 1.5 - pol * .5;
      else q = 36 + Math.min(20, Math.max(0, avg(F.ind, b) - b.w * b.w) * 3) + S('fire') * 6 + S('school') * 9 + S('police') * 3 + S('bus') * 6 + b.mit * 1.5 + (won('aero') ? 8 : 0);
      b.q = Math.round(cl(q, 0, 100)); b.mx = maxL(b.q, G.lv); G.pop += z.pop[b.l]; if (b.k === 'C') G.jc += z.job[b.l]; if (b.k === 'I') G.ji += z.job[b.l];
      if (b.l && b.on) { v = z.pay[b.l] * (.5 + b.q / 100) * m[b.k]; if (b.k === 'R') v *= wT * (F.cas[at(b.x, b.y)] ? 1.4 : 1); if (b.k === 'C') { v *= wS * (sea === 1 ? 1.1 : 1) * (F.mus[at(b.x, b.y)] ? 1.4 : 1) * (tM ? 2 : 1) * (1 + .25 * (tvs[b.o] || 0)) * (nt ? 1 + m.noct : 1) * (1 + m.chain * tCm) * (m.terr && F.green[at(b.x, b.y)] ? 1 + m.terr : 1) * (G.gd?.k === 'sales' ? 2 : 1); } if (b.k === 'I') v *= wA * (sea === 2 ? 1.1 : 1) * (F.gar[at(b.x, b.y)] ? 1.4 : 1); if (b.l === 3) v *= m.haus; if (m.view && eau > 0) v *= 1 + m.view; if (b.g) v *= 3; } if (p) p.nz += b.w * b.w; }
    else if (b.br || b.fu > 0) v = 0;
    else if (d.pow) v = b.on ? .18 * b.pw * usedShare * m.E : 0;
    else if (d.srv) { let s = 0; around(b, d.r, i => { if (F.hab[i]) s += F.hab[i] / Math.max(1, F.srv[d.srv][i]); }); v = (2 + s * { fire: .012, school: .03, police: .02, bus: .03, hosp: .03 }[d.srv]) * m.S; }
    else if (b.k === 'market') v = 4 + tC * 3 * INF[G.lv]; else if (b.k === 'fair') { let s = 0; around(b, d.r, i => { s += F.hab[i]; }); v = 6 + s * .09; } else if (b.k === 'scrub') { let s = 0; around(b, d.r, i => { const o = G.B.get(G.b[i]); if (o && o.k === 'I' && o.l) s += o.l / (o.w * o.w); }); v = 3 + s * 1.6 * INF[G.lv]; } else if (b.k === 'casino') v = 30 * INF[G.lv]; else if (b.k === 'marina') { let s = 0; around(b, 7, i => { s += F.hab[i]; }); v = 10 + s * .06; } else if (b.k === 'museum' || b.k === 'castle' || b.k === 'tv') v = 8 * INF[G.lv];
    else if (d.g === 'W') v = b.vw || 0;
    if (d.park) { let s = 0; around(b, reach(G, b), i => { const o = G.B.get(G.b[i]); if (o && (o.k === 'R' || o.k === 'C') && o.l) s += o.l / (o.w * o.w); }); v += s * .22 * INF[G.lv] ** .5 * m.P; }
    if (d.g === 'W') { b.inc = Math.round(v * 10) / 10; if (v) P.forEach((q, i) => { const s = b.sh?.[i] || 0; if (s) { q.inc += v * s; q.by.W = (q.by.W || 0) + v * s; } }); continue; }
    if (!p) continue; v *= (1 + mit) * m.all * (1 + (m.sky ? Math.min(1, m.sky * tow[b.o]) : 0)) * p.help * (G.gd?.k === 'film' && G.gd.b === b.id ? 6 : 1); b.inc = Math.round(v * 10) / 10; p.inc += b.inc; p.worth += b.val; p.mitn += b.mit; const c = d.g === 'X' ? 'X' : d.g || b.k; p.by[c] = (p.by[c] || 0) + b.inc; }
  for (const p of P) p.inc = Math.round(p.inc * 10) / 10; demand(G);
}
export function demand(G) { // qui veut venir ? les emplois attirent les habitants, les habitants font vivre commerces et usines
  const e = 16 + 9 * G.lv + (G.gd?.k === 'boom' ? 60 + G.pop * .25 : 0), W = G.pop * .5, J = G.jc + G.ji, s = (G.sat - 55) / 100, a = won2(G, 'aero') ? 1.25 : 1; G.dem.R = cl((J * 1.14 + e - W) / (8 + .13 * W) + s * .7, -1, 1); G.dem.C = cl((G.pop * .21 + 4 - G.jc) / (4 + .045 * G.pop), -1, 1); G.dem.I = cl((G.pop * .31 * a + 6 + 4 * G.lv - G.ji) / (6 + .065 * G.pop), -1, 1);
}
const won2 = (G, k) => { for (const b of G.B.values()) if (b.k === k && !(b.fu > 0)) return true; return false; };

// aperçu exact : ce que rapporterait un bâtiment posé là, à moi et aux autres
export function whatIf(G, o, k, x, y) {
  const d = KD[k], B0 = [...G.B.values()].map(b => [b, b.inc, b.q, b.on, b.mx, b.mit, b.ac]), F0 = G.F, P0 = G.P.map(p => [p.inc, p.worth, p.nz, p.mitn, p.by]), g0 = [G.pop, G.jc, G.ji, G.cap, G.use, { ...G.dem }, G.dirty], b = { id: -7, k, x, y, w: d.w, o, l: d.z ? 1 : 1, v: 0, g: 0, f: 0, br: 0, val: 0, t: 0, inc: 0, q: 0, on: 1, mit: 0 }, old = [], gone = under(G, o, k, x, y);
  for (let j = 0; j < d.w; j++) for (let i = 0; i < d.w; i++) { const c = at(x + i, y + j); old.push([c, G.b[c]]); G.b[c] = -7; } for (const q of gone) G.B.delete(q.id); G.B.set(-7, b); derive(G);
  const R = { self: b.inc, q: b.q, mx: b.mx, mit: b.mit, ch: [], sum: G.P.map(() => 0), up: 0, cap: G.cap, use: G.use }; for (const [c, i0, q0, , m0] of B0) { if (gone.includes(c)) { R.sum[o] -= i0; continue; } const e = c.inc - i0, u = Z[c.k] && c.l ? (c.mx > c.l && m0 <= c.l ? 1 : 0) - (c.mx < c.l && m0 >= c.l ? 1 : 0) : 0; if (Math.abs(e) >= .1 || u) { R.ch.push([c.id, e, u, c.q - q0]); if (c.o >= 0) R.sum[c.o] += e; R.up += u; } } R.sum[o] += b.inc;
  G.B.delete(-7); for (const q of gone) G.B.set(q.id, q); R.gone = gone.length; for (const [c, v] of old) G.b[c] = v; for (const [c, a, q, n, m, t, ac] of B0) { c.inc = a; c.q = q; c.on = n; c.mx = m; c.mit = t; c.ac = ac; } G.F = F0; G.P.forEach((p, i) => { [p.inc, p.worth, p.nz, p.mitn, p.by] = P0[i]; }); [G.pop, G.jc, G.ji, G.cap, G.use, G.dem, G.dirty] = g0; return R;
}
// attrait qu'aurait une zone à la case (x, y), pour colorer le terrain
export function lure(G, k, x, y) {
  const F = G.F, c = at(x, y), S = s => F.srv[s][c] > 0 ? 1 : 0, park = F.park[c], pol = Math.max(0, F.pol[c]); if (k === 'R') return cl(31 + F.eau[c] * 5 + (G.h[c] - 1) * 3 + cl(park, -30, 34) + Math.min(8, F.shop[c] * 2) + S('fire') * 4 + S('school') * 10 + S('police') * 7 + S('bus') * 7 + S('hosp') * 9 - pol * 1.6, 0, 100);
  if (k === 'C') return cl(20 + Math.min(44, 8.2 * Math.log2(1 + F.cust[c] / 11)) + cl(park * .35, -4, 9) + S('fire') * 2 + S('police') * 8 + S('bus') * 11 + Math.min(8, F.shop[c] * 1.2) - pol * .5, 0, 100); return cl(36 + Math.min(20, F.ind[c] * 3) + S('fire') * 6 + S('school') * 9 + S('police') * 3 + S('bus') * 6, 0, 100);
}

// ---------- croissance ----------
const UP = [0, .042, .02, .045, .011];
export const bump = (G, o, k, n = 1) => { const p = G.P[o], m = p?.msn; if (!m || m.k !== k) return; m.h = Math.min(m.n, m.h + n); G.dp.add(o); };
function setL(G, b, l) {
  const z = Z[b.k], a = b.l, dn = z.pop[l] - z.pop[a], dj = z.job[l] - z.job[a]; if (l === a) return; G.pop += dn; if (b.k === 'C') G.jc += dj; else if (b.k === 'I') G.ji += dj; b.l = l; b.off = 0; G.db.add(b.id); G.dirty = true; G.log.push([G.t >> 2, b.id, b.k, b.x, b.y, b.w, b.o, l]);
  const p = G.P[b.o]; if (l > a) { ev(G, 'up', b.id, l, a); if (p) { if (!a) bump(G, b.o, 'n' + b.k); if (l === 2) bump(G, b.o, 'up2'); if (l === 3) bump(G, b.o, 'up3'); if (l >= 3 && !b.g && rnd(G) < .022 * p.m.gold) golden(G, b); if (l === 5) bubble(G, b.o, b, .8, 1); } } else ev(G, 'down', b.id, l); demand(G);
}
function golden(G, b) { if (b.g) return; b.g = 1; G.db.add(b.id); G.dirty = true; const p = G.P[b.o]; if (p) p.st.gold++; ev(G, 'gold', b.id); }
const quad = (G, b, x, y) => { const L = []; for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) { const o = inMap(x + i, y + j) && G.B.get(G.b[at(x + i, y + j)]); if (!o || o.k !== b.k || o.o !== b.o || o.l !== 3 || o.w !== 1 || o.f > 0 || G.h[at(x + i, y + j)] !== G.h[at(b.x, b.y)]) return null; L.push(o); } return L.reduce((s, o) => s + o.q, 0) / 4 >= NEED[4] ? L : null; };
export const fusable = (G, b) => { for (const [i, j] of [[0, 0], [-1, 0], [0, -1], [-1, -1]]) { const L = quad(G, b, b.x + i, b.y + j); if (L) return [b.x + i, b.y + j, L]; } return null; };
function fuse(G, b) { // quatre immeubles voisins du même propriétaire deviennent un seul grand
  const Q = fusable(G, b); if (!Q) return 0; const [x, y, L] = Q, p = G.P[b.o], l = p?.m.big && G.lv >= 5 ? 5 : 4, g = L.some(o => o.g), val = L.reduce((s, o) => s + o.val, 0), ids = L.map(o => o.id), z = Z[b.k]; for (const o of L) drop(G, o); const n = put(G, b.k, x, y, b.o, l, 2); n.val = val; n.t = G.t - 200; n.g = g ? 1 : 0; G.pop += z.pop[l] - 4 * z.pop[3]; if (b.k === 'C') G.jc += z.job[l] - 4 * z.job[3]; if (b.k === 'I') G.ji += z.job[l] - 4 * z.job[3];
  ev(G, 'fuse', n.id, ids); if (p) { p.st.fus++; bump(G, b.o, 'fuse'); if (!n.g && rnd(G) < .05 * p.m.gold) golden(G, n); bubble(G, b.o, n, .7, 1); } demand(G); return z.use[l] - 4 * z.use[3];
}
function split(G, b, l) { const { x, y, k, o, val } = b; drop(G, b); for (let j = 0; j < b.w; j++) for (let i = 0; i < b.w; i++) { const n = put(G, k, x + i, y + j, o, l, 1); n.val = val / 4; n.t = G.t - 200; } }
export function hurt(G, b, dead) { // un coup dur ne supprime jamais un terrain : il repousse
  if (Z[b.k]) { if (b.w > 1) { if (b.l === 5 && !dead) setL(G, b, 4); else split(G, b, dead ? 0 : 2); } else { b.f = 0; setL(G, b, dead ? 0 : Math.max(0, b.l - 1)); } } else if (KD[b.k].g !== 'M' && KD[b.k].g !== 'W') { b.br = G.t + 160; b.f = 0; G.db.add(b.id); G.dirty = true; ev(G, 'broke', b.id); }
  const p = G.P[b.o]; if (p && dead) { p.cash += b.val * (p.m.ins > 1 ? 2 : .5); } G.lostT = (G.lostT || 0) + 1;
}
function grow(G) {
  const L = [...G.B.values()], n = L.length, s0 = ri(G, n), P = G.P, av = P.length ? P.reduce((s, p) => s + p.nz, 0) / P.length : 0, gs = (season(G) === 0 ? 1.2 : 1) * (1.12 - .3 * G.D); let left = G.cap - G.use; G.short = 0;
  for (let q = 0; q < n; q++) { const b = L[(s0 + q) % n], z = Z[b.k]; if (b.br && G.t > b.br) { b.br = 0; G.db.add(b.id); G.dirty = true; ev(G, 'fixed', b.id); } if (!z || b.f > 0 || !G.B.has(b.id)) continue; const m = md(G, b.o), d = G.dem[b.k], fair = P.length > 1 ? cl((av + 8) / ((P[b.o]?.nz || 0) + 8), .6, 1.9) : 1;
    if (!b.l) { if (b.ac < 999 && d > .02) { if (left < z.use[1]) G.short++; else if (rnd(G) < .34 * d ** .6 * m.grow * fair * gs) { setL(G, b, 1); left -= z.use[1]; } } continue; }
    const nx = b.l + 1; if (nx < 6 && b.on && b.q >= NEED[nx] && G.lv >= CITY[nx] && d > -.25) { const need = b.l === 3 ? z.use[4] / 4 - z.use[3] : z.use[nx] - z.use[b.l], g = cl(d + .3, .06, 1) * m.grow * fair * gs; if (left < need) G.short++; else if (b.l === 3) { if (b.w === 1 && rnd(G) < UP[3] * g) left -= fuse(G, b); } else if (rnd(G) < UP[b.l] * g) { setL(G, b, nx); left -= need; } }
    if (!G.B.has(b.id)) continue; if (!b.on) { if (++b.off > 28) { b.off = 6; if (b.w === 1 && b.l > 1) setL(G, b, b.l - 1); } } else b.off = 0;
    if (b.w === 1 && b.l > 1 && b.q < NEED[b.l] - 9 && rnd(G) < .02) setL(G, b, b.l - 1); else if (d < -.7 && b.w === 1 && b.l > 1 && rnd(G) < .004) setL(G, b, b.l - 1); }
}
function month(G) {
  derive(G); const P = G.P; P.forEach(p => { let v = p.inc; if (p.m.int) v += Math.min(p.cash * p.m.int, p.inc * .6 + 20); p.cash += v; p.st.earn += v; p.st.earnT += v; });
  if (P.length > 1) { const e = i => P[i]?.st.earnT || 0, b = P.map((_, i) => i).sort((x, y) => e(y) - e(x))[0]; if (b !== G.lead && e(b) > 20 && e(b) > e(G.lead ?? -1) * 1.04) { const a = G.lead ?? -1; G.lead = b; ev(G, 'lead', b, a); } } // la couronne du mandat
  let s = 0, w = 0; for (const b of G.B.values()) if (b.k === 'R' && b.l) { const h = Z.R.pop[b.l]; s += h * cl(33 + b.q * 1.02 - 5.2 * (G.lv - 1) - (b.on ? 0 : 28), 0, 100); w += h; } const bag = G.cr?.k === 'trash' ? G.cr.b.length * .7 : 0, tg = w ? s / w - bag + (won2(G, 'tour') ? 5 : 0) : 62; G.sat = cl(G.sat + (tg - G.sat) * .3, 0, 100);
  const av = P.reduce((q, p) => q + p.worth, 0) / (P.length || 1); for (const p of P) p.help = P.length > 1 ? cl(1 + .9 * (1 - p.worth / Math.max(60, av)), 1, 1.6) : 1 + Math.max(0, .25 - G.D) * 1.2; // coup de pouce à celui qui est derrière
  if ((G.t - G.tl) / 8 > (NOM[G.lv + 1] ?? 480) * 1.2 && P.length) G.goal = Math.min(G.goal, Math.max(G.pop, Math.round(G.goal * .982))); // une ville qui piétine voit son objectif baisser
  if ((G.t / MONTH) % 6 === 0) { G.hist.push([G.pop, ...P.map(p => Math.round(p.inc))]); if (G.hist.length > 240) G.hist = G.hist.filter((_, i) => i % 2); } ev(G, 'pay');
}

// ---------- bulles : de petites primes à cueillir sur ses propres bâtiments ----------
function bubble(G, o, b, f, big = 0) { const p = G.P[o]; if (!p || p.bub.length > 6 || p.bub.some(u => u.b === b.id)) return; p.bub.push({ i: G.nid++, b: b.id, v: Math.max(big ? 8 : 3, Math.round(p.inc * f * p.m.bub)), e: G.t + (big ? 200 : 128), g: big }); G.dp.add(o); }
function bubbles(G) { G.P.forEach((p, o) => { const n = p.bub.length; p.bub = p.bub.filter(u => u.e > G.t && G.B.has(u.b)); if (p.bub.length !== n) G.dp.add(o); if (p.cmb && G.t - p.cmt > 32) { p.cmb = 0; G.dp.add(o); } if (p.bub.length < 3 && p.nz > 2 && rnd(G) < .1) { const L = []; for (const b of G.B.values()) if (b.o === o && b.inc > 0 && !b.f) L.push(b); if (L.length) bubble(G, o, one(G, L), .32); } }); }

// ---------- missions : la mairie demande à chacun ce dont la ville manque ----------
const MS = { nR: n => `Fais pousser ${n} logements`, nC: n => `Fais pousser ${n} commerces`, nI: n => `Fais pousser ${n} usines`, up2: n => `Fais grandir ${n} bâtiments au niveau 2`, up3: n => `Fais grandir ${n} bâtiments au niveau 3`, fuse: n => n > 1 ? `Réussis ${n} fusions` : 'Réussis une fusion : 4 bâtiments de niveau 3 en carré', pow: n => `Ajoute ${n} de courant`, park: n => `Embellis ${n} logements avec un parc`, bub: n => `Touche ${n} bulles sur tes bâtiments`, mit: n => `Colle ${n} murs à ceux des autres joueurs`, srv: (n, s) => `Ouvre ${{ fire: 'une caserne', school: 'une école', police: 'un commissariat', bus: 'une station de métro', hosp: 'un hôpital' }[s]}` };
export const msText = m => MS[m.k](m.n, m.s);
const TUTO = [['nR', 6], ['nC', 2], ['nI', 2], ['bub', 3], ['pow', 14], ['park', 4]];
function mission(G, o, skip) {
  const p = G.P[o], sk = p.sk, F = G.F, last = p.msn?.k, C = []; let m; const hid = s => ![...G.B.values()].some(b => KD[b.k].srv === s), many = P => Math.max(1, Math.round(P * (.7 + sk)));
  if (skip === 'pow') m = { k: 'pow', n: many(G.lv > 3 ? 170 : G.lv > 1 ? 60 : 14), h: 0, u: 1 };
  else if (p.mn < TUTO.length && G.lv < 3 && !skip) { const [k, n] = TUTO[p.mn]; m = { k, n, h: 0 }; }
  else { const z = own2(G, o), D = G.dem; if (D.R > .15) C.push(['nR', many(8), 2]); if (D.C > .15) C.push(['nC', many(5), 2]); if (D.I > .15) C.push(['nI', many(4), 2]); if (z.l1 > 4) C.push(['up2', many(5), 1]); if (z.l2 > 4 && G.lv >= 3) C.push(['up3', many(4), 1.4]); if (z.l3 > 7 && G.lv >= 4) C.push(['fuse', many(1.4), 2]); if (G.short || G.cap < G.use * 1.12) C.push(['pow', many(G.lv > 3 ? 170 : G.lv > 1 ? 60 : 21), 4]); if (z.R > 5) C.push(['park', many(8), 1]); if (G.P.length > 1 && G.lv > 1) C.push(['mit', many(6), 1.2]); for (const s of SRV) { const d = KD[s]; if (d.lv <= G.lv && hid(s) && !G.P.some(q => q !== p && q.msn?.s === s)) C.push(['srv', 1, 5, s]); } C.push(['bub', many(6), .5]);
    const L = C.filter(c => c[0] !== last || C.length < 2), tot = L.reduce((s, c) => s + c[2], 0); let r = rnd(G) * tot, c = L[0]; for (const q of L) { r -= q[2]; if (r <= 0) { c = q; break; } } m = { k: c[0], n: c[1], h: 0, s: c[3] }; }
  const cost = m.k === 'srv' ? price(G, o, m.s) * .6 : m.k === 'pow' ? price(G, o, G.lv > 1 ? 'coal' : 'wind') * .5 : m.k[0] === 'n' ? price(G, o, m.k[1]) * m.n * .7 : 0; m.r = Math.round((Math.max(20, p.inc * (1.2 + 1 * sk)) + cost) * (1 + .1 * Math.min(8, p.str)) / 5) * 5; m.t = G.t; if (m.k === 'mit') m.b0 = p.mitn; p.msn = m; G.dp.add(o);
}
const own2 = (G, o) => { const r = { R: 0, C: 0, I: 0, l1: 0, l2: 0, l3: 0 }; for (const b of G.B.values()) if (b.o === o && Z[b.k]) { r[b.k]++; if (b.l > 0 && b.l < 4) r['l' + b.l]++; } return r; };
function missions(G) {
  // plus rien ne pousse faute de courant : la mairie le demande d'urgence au joueur le plus à l'aise
  G.dark = G.short > 1 ? (G.dark || 0) + 1 : 0; if (G.dark > 12 && G.P.length && !G.P.some(p => p.msn?.k === 'pow')) { G.dark = 0; const o = G.P.map((p, i) => [p.cash - (p.on || p.bot ? 0 : 1e9), i]).sort((a, b) => b[0] - a[0])[0][1]; mission(G, o, 'pow'); }
  G.P.forEach((p, o) => { const m = p.msn; if (!m) return; if (m.k === 'mit') { const h = cl(p.mitn - m.b0, 0, m.n); if (h !== m.h) { m.h = h; G.dp.add(o); } } if (m.h >= m.n) { const s = (G.t - m.t) / 8; p.cash += m.r; p.st.earn += m.r; p.st.msn++; p.mn++; p.str++; p.sk = cl(p.sk + (s < 30 ? .05 : s > 100 ? -.05 : .01), 0, 1); ev(G, 'msn', o, m.r, p.str); mission(G, o); } }); }

// ---------- conseil : ce qui débloquerait le plus la ville quand l'argent d'un joueur dort ----------
const vary = (G, ...L) => L[(G.t / 280 | 0) % L.length], LACK = { fire: 'de caserne', school: 'd’école', police: 'de commissariat', bus: 'de métro', hosp: 'd’hôpital' };
export function advice(G, o) {
  const p = G.P[o], F = G.F, D = G.dem; if (!p || !F || p.cash < Math.max(60, price(G, o, 'R') * 7)) return null;
  if (G.cap - G.use < Math.max(6, G.use * .04)) { const k = ['nuke', 'sun', 'coal', 'wind'].find(k => KD[k].lv <= G.lv && price(G, o, k) <= p.cash); if (k) return { k: 'E', s: k, t: vary(G, 'Le courant va manquer. Ajoute une centrale et tout repart.', 'Les ampoules faiblissent : il faut une centrale de plus.') }; }
  let free = 0, idle = 0, hab = 0, up = 0; const ok = {}; for (let y = Math.max(0, G.cy - G.lim); y < Math.min(N, G.cy + G.lim); y++) for (let x = Math.max(0, G.cx - G.lim); x < Math.min(N, G.cx + G.lim); x++) { const i = at(x, y); if (G.h[i] && !G.b[i] && G.r[i] !== ROAD && F.acc[i] < 999) free++; }
  const k = ['R', 'C', 'I'].sort((a, b) => D[b] - D[a])[0]; for (const b of G.B.values()) { if (b.k === k && !b.l) idle++; if (b.k === 'R' && b.l) { const h = Z.R.pop[b.l]; hab += h; for (const s of SRV) if (F.srv[s][at(b.x, b.y)]) ok[s] = (ok[s] || 0) + h; } if (b.o === o && Z[b.k] && b.l && b.mx > b.l && !upWhy(G, b) && upCost(G, o, b) < p.cash * .4) up++; }
  if (D[k] > .3 && idle < 6) return free < 8 ? { k: 'road', t: vary(G, 'Plus de place au bord des routes. Trace une nouvelle rue, quitte à traverser tes maisons.', 'Pour t’étendre, il faut une rue. Elle peut couper à travers tes propres maisons.') } : { k, t: { R: vary(G, 'Des familles cherchent un toit, et tu as de quoi bâtir.', 'La file d’attente pour un logement fait le tour de la mairie.', 'Ton argent dort. Des logements le feraient travailler.'), C: vary(G, 'Les habitants réclament des commerces, et tu as de quoi bâtir.', 'Il faut traverser la ville pour une baguette : pose des commerces.'), I: vary(G, 'Il manque des emplois. Pose des usines, à l’écart des logements.', 'Tout le monde cherche du travail : la ville veut des usines.') }[k] };
  if (up > 2) return { k: 'up', t: `${up} de tes bâtiments peuvent grandir tout de suite avec Agrandir.` };
  const m = SRV.filter(s => KD[s].lv <= G.lv && price(G, o, s) < p.cash * .7 && (ok[s] || 0) < hab * .75).sort((a, b) => (ok[a] || 0) - (ok[b] || 0))[0]; if (m && hab > 60) return { k: 'S', s: m, t: `${Math.round(100 - 100 * (ok[m] || 0) / hab)} % des habitants n’ont pas ${LACK[m]} près de chez eux.` };
  return { k: 'P', s: 'sq', t: vary(G, 'Un parc près de tes immeubles les aiderait à monter.', 'Un peu de verdure au pied de tes immeubles, et les loyers montent.') };
}

// ---------- mandats : une promesse, un vote, une récompense ----------
export const cur = (G, k) => { if (k === 'pop') return G.pop; if (k === 'job') return G.jc + G.ji; if (k === 'sat') return Math.round(G.sat); if (k === 'inc') return Math.round(G.P.reduce((s, p) => s + p.inc, 0)); if (k === 'mit') return G.P.reduce((s, p) => s + (p.mitn || 0), 0); let n = 0; for (const b of G.B.values()) if (Z[b.k] && b.l >= 3) n += b.w > 1 ? 4 : 1; return n; };
export const prog = (G, r = G.term?.pr) => !r ? 0 : r.k === 'sat' ? cur(G, 'sat') / r.b : cl((cur(G, r.k) - r.a) / Math.max(1, r.b - r.a), 0, 9);
const nice = v => { const s = v > 4000 ? 100 : v > 800 ? 50 : v > 200 ? 10 : v > 40 ? 5 : 1; return Math.max(1, Math.round(v / s) * s); };
function offers(G) { // les objectifs partent de ce que l'équipe a réussi au mandat d'avant, puis suivent la forme de l'opposition
  const f = .5 + .95 * G.D, c = crew(G), b0 = G.b0 || {}, push = G.term?.n === 2 ? 1.15 : 1, FL = { pop: 30 * G.lv * c, job: 13 * G.lv * c, inc: Math.max(15, cur(G, 'inc') * .1), big: 3 + G.lv, mit: 3 + G.lv }, S = mix(G, [1, 2, 3]), K = mix(G, ['job', 'inc', ...(G.sat < 86 ? ['sat'] : []), ...(G.lv > 2 ? ['big'] : []), ...(G.P.length > 1 ? ['mit'] : [])]).slice(0, 2);
  return ['pop', ...K].map((k, i) => { const s = S[i], g = [.46, .74, 1.08][s - 1], a = cur(G, k); return k === 'sat' ? { k, a, b: Math.round(cl(G.sat + [-5, 0, 5][s - 1] + (G.D - .35) * 10, 45, 92)), s } : { k, a, b: a + nice(Math.max(FL[k], (a - (b0[k] || 0)) * push) * f * g), s }; }).sort((a, b) => a.s - b.s);
}
function startTerm(G) {
  const n = (G.term?.n || 0) + 1, T = G.term = { n, end: G.t + TERM, pr: null, op: null, vo: {}, ve: 0, ra: 0, rv: null, re: 0 }; G.pop0 = G.pop; G.lostT = 0; for (const p of G.P) p.st.earnT = 0;
  if (n === 1) T.pr = { k: 'pop', a: 0, b: Math.round(130 * crew(G) / 10) * 10, s: 1 }; else { T.op = offers(G); T.ve = G.t + 176; } G.b0 = {}; for (const k of ['pop', 'job', 'inc', 'big', 'mit']) G.b0[k] = cur(G, k); plan(G); G.dirty = true; ev(G, 'term', n);
}
const humans = G => G.P.map((p, i) => i).filter(i => G.P[i].on && !G.P[i].bot);
export const raised = r => r.k === 'sat' ? Math.min(96, r.b + 6) : r.a + nice((r.b - r.a) * 1.55);
function term(G) {
  const T = G.term, H = humans(G); if (!T.pr && (G.t >= T.ve || (H.length && H.every(i => T.vo[i] !== undefined)))) { const c = [0, 0, 0]; for (const i in T.vo) c[T.vo[i]]++; const m = Math.max(...c), w = m ? c.map((v, i) => v === m ? i : -1).filter(i => i >= 0) : [0]; T.pr = T.op[one(G, w)]; T.op = null; ev(G, 'promise'); }
  if (!T.pr) return; const f = prog(G); if (!T.ra && !T.rv && f >= 1 && T.end - G.t > TERM * .28 && T.pr.s < 5) { T.rv = {}; T.re = G.t + 160; ev(G, 'raise?'); }
  if (T.rv && !T.ra) { const v = H.map(i => T.rv[i]); if (v.some(x => x === 0) || G.t > T.re) { T.ra = -1; T.rv = null; } else if (H.length && v.every(x => x === 1)) { T.rv = null; T.ups = (T.ups || 0) + 1; const r = T.pr; r.b = raised(r); r.s++; ev(G, 'raise'); } }
  if (G.t >= T.end) { const r = T.pr, v = cur(G, r.k), ok = v >= r.b, b = G.P.map((p, i) => [p.st.earnT, i]).sort((x, y) => y[0] - x[0])[0]; G.lastR = cl((G.pop + 40) / (G.pop0 + 40), 1.1, 6); G.D = cl(G.D + (ok ? .03 + .03 * r.s : f < .5 ? -.15 : -.09), .02, 1); // l'opposition se réveille quand tout va bien, et s'endort quand on peine
    G.res = { n: T.n, ok, k: r.k, a: r.a, b: r.b, v, s: r.s, p0: G.pop0, p1: G.pop, best: b ? [b[1], Math.round(b[0])] : null, cr: G.lastC || 'fire', nm: G.name, lost: G.lostT, sat: Math.round(G.sat), tap: G.P.map(p => p.st.tap) }; if (ok) G.wins = (G.wins || 0) + 1; if (b && G.P.length > 1) { const p = G.P[b[1]]; p.st.top = (p.st.top || 0) + 1; G.dp.add(b[1]); } ev(G, 'vote', G.res); G.P.forEach((p, i) => { if (!ok) deal(G, i, 0, 2, 'v'); else { deal(G, i, Math.min(2, r.s - 1), 3, 'v'); if (r.s > 3) deal(G, i, r.s > 4 ? 2 : 1, 3, 'v'); } }); startTerm(G); }
}
function deal(G, o, t, n, why) {
  const p = G.P[o], have = k => p.cards.filter(c => c === k).length + p.pick.reduce((s, q) => s + (q.o.includes(k) ? 1 : 0), 0), wet = coast(G), fit = CARDS.filter(c => have(c.k) < c.x && (!c.b || !KD[c.b].shore || wet) && (c.k !== 'mit' || G.P.length > 1) && (c.k !== 'big' || G.lv > 3)); const O = [];
  for (let i = 0; i < n; i++) { const w = i === 0 ? t : rnd(G) < .6 ? t : Math.max(0, t - 1); let L = fit.filter(c => c.t === w && !O.includes(c.k)); if (!L.length) L = fit.filter(c => !O.includes(c.k)); if (L.length) O.push(one(G, L).k); } p.pick.push({ i: G.nid++, t, o: mix(G, O), w: why }); G.dp.add(o);
}
const coast = G => { let n = 0; for (let y = G.cy - G.lim; y < G.cy + G.lim; y++) for (let x = G.cx - G.lim; x < G.cx + G.lim; x++) if (inMap(x, y) && !G.h[at(x, y)]) n++; return n > 5; };
function levelUp(G) {
  G.lv++; G.lim = LIM[G.lv] ?? 28; G.tl = G.t; G.goal = goalFor(G, G.lv + 1); G.dirty = true; ev(G, 'level', G.lv); G.P.forEach((p, i) => { deal(G, i, G.lv > 6 ? 2 : G.lv > 3 ? 1 : 0, 3, 'l'); p.cash += p.inc * 1.5; }); derive(G);
}

// ---------- chef d'orchestre : bonnes surprises et crises, dosées selon la forme de l'équipe ----------
function plan(G) {
  const T = G.term, n = T.n, t = f => G.t + Math.round(TERM * f), L = [], last = G.lastC, bad = ['fire', ...(G.lv > 2 ? ['trash', 'bird'] : []), ...(G.lv > 2 && G.D > .2 ? ['wind'] : [])].filter(k => k !== last), good = () => one(G, ['boom', 'sales', 'film', 'balloon', ...(G.P.length > 1 ? ['fete', 'fete'] : [])]), se = season(G);
  if (n === 1) L.push([t(.4), 'balloon', 0], [t(.66), 'fire', .1]); else { let k = n === 2 && G.lv > 1 ? 'bird' : se === 2 && G.lv > 2 && last !== 'wind' ? 'wind' : se === 1 && last !== 'fire' ? 'fire' : bad.length ? one(G, bad) : 'fire'; L.push([t(.17 + rnd(G) * .08), good(), 0], [t(.42 + rnd(G) * .12), k, cl(.2 + G.D * .8 + n * .025, .2, 1.5)], [t(.7 + rnd(G) * .06), rnd(G) < G.D * .9 && n > 2 ? 'fire' : good(), cl(G.D * .6, .15, 1)]); G.lastC = k; } G.plan = L;
}
const surprise = ['boom', 'sales', 'film', 'balloon', 'fete'];
function events(G) {
  const p = G.plan[0], T = G.term; if (!p || G.t < p[0] || G.cr || G.gd || !T?.pr || (G.won && G.t - G.won < 170)) return; G.plan.shift(); let k = p[1]; const el = 1 - (T.end - G.t) / TERM, dur = !surprise.includes(k); if (dur && el > .38 && T.n > 1 && prog(G) < el * .35 && G.D < .6) k = 'boom'; // l'équipe rame : pas de catastrophe, un coup de main
  surprise.includes(k) ? treat(G, k) : crisis(G, k, p[2]);
}
export function treat(G, k) {
  if (k === 'fete') { const L = [...G.B.values()].filter(b => b.mit && b.l > 0 && b.o >= 0), b = L.length && one(G, L); let o = null; if (b) around(b, 1, i => { const q = G.B.get(G.b[i]); if (q && q.o >= 0 && q.o !== b.o && q.l > 0) o = q; }); if (o) G.gd = { k, a: b.id, b: o.id, oa: b.o, ob: o.o, ta: 0, tb: 0, end: G.t + 144 }; else k = 'boom'; }
  if (k === 'film') { const L = [...G.B.values()].filter(b => b.inc > 0 && b.o >= 0 && Z[b.k]).sort((a, b) => b.inc - a.inc); if (L.length) G.gd = { k, b: L[ri(G, Math.min(6, L.length))].id, end: G.t + 280 }; else k = 'boom'; }
  if (k === 'balloon') { const a = rnd(G) * 6.283, R = G.lim + 3; G.gd = { k, x: G.cx - Math.cos(a) * R, y: G.cy - Math.sin(a) * R, vx: Math.cos(a + .25) * .125 * .95, vy: Math.sin(a + .25) * .125 * .95, hit: {}, end: G.t + Math.round(R * 2.1 / .95 * 8) }; }
  if (k === 'boom') G.gd = { k, end: G.t + 280 }; if (k === 'sales') G.gd = { k, end: G.t + 240 }; G.dirty = true; ev(G, 'treat', k);
}
export function crisis(G, k, p) {
  const W = 1 + .55 * (humans(G).length - 1 > 0 ? humans(G).length - 1 : 0); if (k === 'fire') { const L = [...G.B.values()].filter(b => Z[b.k] && b.l > 0 && b.o >= 0); if (!L.length) return; const dry = L.filter(b => !G.F.srv.fire[at(b.x, b.y)]); G.cr = { k, p, t: G.t, lost: 0 }; const n = 1 + (p > .6 ? 1 : 0) + (p > 1 ? 1 : 0); for (let i = 0; i < n; i++) ignite(G, one(G, dry.length > 3 ? dry : L), p); }
  else if (k === 'trash') G.cr = { k, p, t: G.t, end: G.t + Math.round((16 + 10 * p) * 8), b: [], n: 0, lost: 0 };
  else if (k === 'wind') { const a = rnd(G) * 6.283, R = G.lim + 2, s = (.17 + .07 * p); G.cr = { k, p, t: G.t, x: G.cx - Math.cos(a) * R, y: G.cy - Math.sin(a) * R, vx: Math.cos(a) * s, vy: Math.sin(a) * s, end: G.t + 200, lost: 0 }; }
  else if (k === 'bird') { const hp = Math.round((13 + 20 * p) * W); G.cr = { k, p, t: G.t, x: G.cx - G.lim - 4, y: G.cy - G.lim - 4, hp, mx: hp, tg: 0, st: 0, tt: 0, sx: 0, sy: 0, lost: 0, by: {} }; prey(G); }
  ev(G, 'crisis', k, G.cr.p);
}
function ignite(G, b, p) { if (b.f > 0) return; b.f = Math.round(3 + 4 * p + b.w); b.ft = G.t; G.db.add(b.id); ev(G, 'fire', b.id); }
function prey(G) { const c = G.cr, L = [...G.B.values()].filter(b => Z[b.k] && b.l > 0 && b.o >= 0 && b.id !== c.tg), C = L.filter(b => b.k === 'C'), b = L.length ? one(G, C.length && rnd(G) < .7 ? C : L) : null; c.sx = c.x; c.sy = c.y; c.st = 0; c.tt = G.t + 18; c.t0 = G.t; c.tg = b ? b.id : 0; if (b) { c.tx = b.x + (b.w - 1) / 2; c.ty = b.y + (b.w - 1) / 2; } else c.st = 2; }
function trouble(G) {
  const c = G.cr; if (!c) return; const done = () => { G.cr = null; ev(G, 'calm', c.k, c.lost); };
  if (c.k === 'fire') { if (G.t % 8) return; let n = 0; for (const b of [...G.B.values()]) if (b.f > 0) { n++; const cov = G.F.srv.fire[at(b.x, b.y)] > 0; if (cov) { b.f -= .9; G.db.add(b.id); if (b.f <= 0) { b.f = 0; ev(G, 'out', b.id, -1); continue; } }
      if (n < 4 + 4 * c.p && rnd(G) < (.05 + .09 * c.p) * (cov ? .3 : 1) * (season(G) === 1 ? 1.35 : 1)) { const N0 = []; around(b, 1, i => { const o = G.B.get(G.b[i]); if (o && o !== b && !(o.f > 0) && o.o >= 0 && (Z[o.k] ? o.l > 0 : KD[o.k].g !== 'W' && KD[o.k].g !== 'P')) N0.push(o); }); if (N0.length) ignite(G, one(G, N0), c.p * .7); }
      if (G.t - b.ft > (22 - 7 * Math.min(1, c.p)) * 8) { ev(G, 'burnt', b.id, b.o); hurt(G, b, 1); c.lost++; } } if (n && (c.lost >= 3 + 4 * c.p || G.t - c.t > 55 * 8)) { for (const b of G.B.values()) if (b.f > 0) { b.f = 0; G.db.add(b.id); } ev(G, 'rain'); n = 0; } if (!n) done(); }
  else if (c.k === 'trash') { if (G.t < c.end && G.t % Math.max(3, Math.round(8 - 4 * c.p)) === 0 && c.b.length < 24 + 14 * c.p) { for (let k = 0; k < 12; k++) { const x = G.cx - G.lim + ri(G, G.lim * 2), y = G.cy - G.lim + ri(G, G.lim * 2), i = at(x, y); if (inMap(x, y) && G.F.net[i] && !c.b.some(q => q[1] === i)) { c.b.push([++c.n, i]); break; } } } if (G.t >= c.end && (!c.b.length || G.t > c.end + 120)) { c.lost = c.b.length; done(); } }
  else if (c.k === 'wind') { c.x += c.vx; c.y += c.vy; const s = Math.hypot(c.vx, c.vy), v = .17 + .07 * c.p; c.vx *= 1 + (v / Math.max(.01, s) - 1) * .08; c.vy *= 1 + (v / Math.max(.01, s) - 1) * .08; if (G.t % 4 === 0) { const X = Math.round(c.x), Y = Math.round(c.y); for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (inMap(X + i, Y + j) && (!i || !j)) { const e = at(X + i, Y + j), b = G.B.get(G.b[e]); if (b && b.o >= 0 && rnd(G) < (i || j ? .1 : .3) * (.5 + c.p)) { if (!Z[b.k] ? !b.br && KD[b.k].g !== 'W' : b.l > 0) { ev(G, 'blown', b.id, b.o); hurt(G, b, 0); c.lost++; } } else if (G.r[e] > 0 && G.r[e] < 4 && rnd(G) < .5) { G.r[e] = 0; G.dc.add(e); } } } if (G.t > c.end || c.lost >= 5 + 6 * c.p || Math.max(Math.abs(c.x - G.cx), Math.abs(c.y - G.cy)) > G.lim + 5) done(); }
  else if (c.k === 'bird') { const b = G.B.get(c.tg); if (c.hp <= 0 && c.st < 2) { c.st = 2; c.tt = G.t + 24; c.sx = c.x; c.sy = c.y; const top = Object.entries(c.by).sort((p, q) => q[1] - p[1])[0]; const L = top ? [...G.B.values()].filter(q => q.o === +top[0] && Z[q.k] && q.l > 0 && !q.g).sort((p, q) => q.inc - p.inc) : []; if (L.length) { const e = L[ri(G, Math.min(4, L.length))]; golden(G, e); ev(G, 'egg', e.id, e.o); } else ev(G, 'fled'); }
    if (c.st === 0) { const f = cl((G.t - c.t0) / (c.tt - c.t0), 0, 1); c.x = c.sx + (c.tx - c.sx) * f; c.y = c.sy + (c.ty - c.sy) * f; if (f >= 1) { c.st = 1; c.tt = G.t + Math.round((7.5 - 2.5 * Math.min(1, c.p)) * 8); } } else if (c.st === 1) { if (!b || (Z[b.k] && !b.l)) prey(G); else if (G.t >= c.tt) { ev(G, 'eaten', b.id, b.o); hurt(G, b, b.w > 1 ? 0 : 1); c.lost++; if (G.t - c.t > 34 * 8 || c.lost > 3 + c.p * 3) { c.st = 2; c.tt = G.t + 24; c.sx = c.x; c.sy = c.y; } else prey(G); } } else if (c.st === 2 && G.t >= c.tt) done(); }
}
function treats(G) { const g = G.gd; if (!g) return; if (g.k === 'balloon') { g.x += g.vx; g.y += g.vy; } if (g.k === 'fete') { for (const s of ['a', 'b']) if (G.P[g['o' + s]]?.bot && !g['t' + s] && G.t > g.end - 100) g['t' + s] = 1; if (g.ta && g.tb) { for (const o of [g.oa, g.ob]) { const p = G.P[o], v = Math.round(Math.max(25, p.inc * 1.6)); p.cash += v; p.st.earn += v; ev(G, 'cheers', o, v, o === g.oa ? g.a : g.b); } G.gd = null; G.sat = cl(G.sat + 2, 0, 100); return; } } if (G.t >= g.end) { G.gd = null; G.dirty = true; ev(G, 'over', g.k); } }

// ---------- un pas de temps ----------
export function step(G) {
  G.t++; if (G.gd) treats(G); if (G.cr) trouble(G); if (G.t % BEAT === 0) { if (G.dirty) derive(G); grow(G); bubbles(G); missions(G); if (G.dirty) derive(G); if (G.pop >= G.goal && G.lv < 9 && G.P.length) levelUp(G); events(G); } if (G.t % MONTH === 0) month(G); if (G.term) term(G);
}

// ---------- ordres des joueurs ; renvoie '' ou la raison du refus ----------
export function lots(G, o, k, x0, y0, x1, y1) { // cases constructibles d'un rectangle, dans l'ordre du geste
  const L = [], sx = x1 < x0 ? -1 : 1, sy = y1 < y0 ? -1 : 1, F = G.F; for (let y = y0; sy > 0 ? y <= y1 : y >= y1; y += sy) for (let x = x0; sx > 0 ? x <= x1 : x >= x1; x += sx) { if (!inMap(x, y) || !inLim(G, x, y)) continue; const c = at(x, y); if (!G.h[c] || G.b[c] || G.r[c] === ROAD || F.acc[c] >= 999) continue; L.push([x, y]); } return L;
}
export function line(x0, y0, x1, y1) { const L = [[x0, y0]], h = Math.abs(x1 - x0) >= Math.abs(y1 - y0); let x = x0, y = y0; const mx = () => { while (x !== x1) { x += Math.sign(x1 - x); L.push([x, y]); } }, my = () => { while (y !== y1) { y += Math.sign(y1 - y); L.push([x, y]); } }; h ? (mx(), my()) : (my(), mx()); return L; }
export function paves(G, L, o = -9) { // cases à paver ; avec un propriétaire, la rue peut traverser jusqu'à quatre de ses petits bâtiments
  const q = ([x, y]) => inMap(x, y) && G.B.get(G.b[at(x, y)]), cut = L.filter(c => small(o, q(c))).length < 5; return L.filter(c => { const [x, y] = c; if (!inMap(x, y) || !inLim(G, x, y)) return false; const b = q(c); return b ? cut && small(o, b) : G.r[at(x, y)] !== ROAD; });
}
export function lotCost(G, o, k, n) { const p = G.P[o]; let s = 0; const z = p.nz, f = p.free; for (let i = 0; i < n; i++) { s += price(G, o, k); if (p.free > 0) p.free--; p.nz++; } p.nz = z; p.free = f; return s; }
export function order(G, o, c) {
  const p = G.P[o]; if (!p || !c) return 'non'; const pay = n => { p.cash -= n; G.dp.add(o); }, XY = v => Number.isInteger(v) && v > -9 && v < N + 9;
  if (G.dirty) derive(G);
  switch (c.a) {
    case 'z': { if (!KD[c.k]?.z || ![c.x0, c.y0, c.x1, c.y1].every(XY)) return 'non'; const L = lots(G, o, c.k, c.x0, c.y0, c.x1, c.y1); if (!L.length) return 'Trop loin d’une route'; let n = 0; for (const [x, y] of L) { const v = price(G, o, c.k); if (p.cash < v) break; pay(v); if (p.free > 0) p.free--; const b = put(G, c.k, x, y, o, 0); b.val = v; p.nz++; n++; } if (n) { derive(G); ev(G, 'lots', o, c.k, n, L[0][0], L[0][1]); } return n ? '' : 'Pas assez d’argent'; }
    case 'r': { if (!Array.isArray(c.l) || c.l.length > 140 || !c.l.every(q => XY(q[0]) && XY(q[1]))) return 'non'; const L = paves(G, c.l, c.r ? o : -9), u = price(G, o, 'road'); let n = 0; for (const [x, y] of L) { const i = at(x, y), v = G.h[i] ? u : u * 6, b = G.B.get(G.b[i]); if (p.cash < v) break; pay(v); if (b) { p.cash += refund(G, b); ev(G, 'razed', b.id, o, b.x, b.y, b.w); drop(G, b); G.dp.add(o); } G.r[i] = ROAD; G.dc.add(i); G.log.push([G.t >> 2, -1, i]); n++; } if (n) { G.dirty = true; derive(G); ev(G, 'road', o, n, c.l[0][0], c.l[0][1]); } return n || !L.length ? '' : 'Pas assez d’argent'; }
    case 'u': { if (![c.x0, c.y0, c.x1, c.y1].every(XY)) return 'non'; const S0 = new Set(); let n = 0, w = ''; for (let y = Math.min(c.y0, c.y1); y <= Math.max(c.y0, c.y1); y++) for (let x = Math.min(c.x0, c.x1); x <= Math.max(c.x0, c.x1); x++) { const b = inMap(x, y) && G.B.get(G.b[at(x, y)]); if (b && b.o === o && Z[b.k]) S0.add(b); } if (!S0.size) return 'Choisis tes propres bâtiments'; const L = [...S0].sort((a, b) => a.l - b.l || b.q - a.q);
      for (const b of L) { if (!G.B.has(b.id)) continue; const e = upWhy(G, b); if (e) { w ||= e; continue; } const v = upCost(G, o, b); if (p.cash < v) { w = 'Pas assez d’argent'; break; } pay(v); if (b.l === 3) fuse(G, b); else { b.val += v; setL(G, b, b.l + 1); } n++; derive(G); } if (n) ev(G, 'grew', o, n); return n ? '' : w; }
    case 'n': { const i = XY(c.x) && XY(c.y) && inMap(c.x, c.y) ? at(c.x, c.y) : -1, v = price(G, o, 'tree'); if (i < 0 || !inLim(G, c.x, c.y) || !G.h[i] || G.b[i] || G.r[i]) return 'Il faut une case vide'; if (p.cash < v) return 'Pas assez d’argent'; pay(v); G.r[i] = 1 + ri(G, 3); G.dc.add(i); return ''; }
    case 'b': {
      if (!XY(c.x) || !XY(c.y)) return 'non'; const e = can(G, o, c.k, c.x, c.y, c.r), d = KD[c.k]; if (e) return e; const v = price(G, o, c.k); if (p.cash < v) return 'Pas assez d’argent'; if (d.g === 'M' || d.z) return 'non'; const tot = d.g === 'W' ? fund(G, d) : 0; let homes = 0; if (d.park) around({ x: c.x, y: c.y, w: d.w }, d.r, i => { const q = G.B.get(G.b[i]); if (q && q.k === 'R' && q.l) homes += 1 / (q.w * q.w); }); pay(v); if (c.r) for (const q of under(G, o, c.k, c.x, c.y)) { p.cash += refund(G, q); drop(G, q); } const b = put(G, c.k, c.x, c.y, d.g === 'W' ? -1 : o, 1); b.val = v || 20 * INF[G.lv]; if (d.g === 'X') { p.perm[c.k]--; if (!p.perm[c.k]) delete p.perm[c.k]; }
      if (d.g === 'W') { b.ft = Math.round(tot); b.fu = Math.max(1, Math.round(tot - v)); b.sh = G.P.map((_, i) => i === o ? v : 0); b.by = o; } derive(G); if (d.pow) bump(G, o, 'pow', Math.round(b.pw)); if (d.srv && p.msn?.s === d.srv) bump(G, o, 'srv'); if (homes) bump(G, o, 'park', Math.round(homes)); ev(G, 'built', b.id, o); return ''; }
    case 'd': { const i = XY(c.x) && XY(c.y) && inMap(c.x, c.y) ? at(c.x, c.y) : -1; if (i < 0) return 'non'; const b = G.B.get(G.b[i]); if (b) { if (b.o !== o) return b.o < 0 ? 'On ne rase pas ça' : `C’est à ${G.P[b.o].n}`; if (b.l > 0 && Z[b.k]) { G.pop -= Z[b.k].pop[b.l]; } p.cash += refund(G, b); ev(G, 'razed', b.id, o, b.x, b.y, b.w); drop(G, b, b.l > 0 && G.t - b.t > 96); derive(G); G.dp.add(o); return ''; } if (G.r[i] === ROAD) { if (G.h[i] === 1 && c.y === G.cy + 1 && Math.abs(c.x - G.cx) < 2) return 'La mairie y tient'; G.r[i] = 0; G.log.push([G.t >> 2, -2, i]); } else if (G.r[i]) { if (G.r[i] === RUB) p.cash += 1; G.r[i] = 0; } else return ''; G.dc.add(i); G.dirty = true; derive(G); ev(G, 'razed', 0, o, c.x, c.y, 1); return ''; }
    case 't': return tap(G, o, p, c);
    case 'c': { const q = p.pick.find(q => q.i === c.i), k = q?.o[c.n | 0]; if (!k) return 'non'; p.pick.splice(p.pick.indexOf(q), 1); const d = CARDS.find(e => e.k === k); if (d.b) p.perm[d.b] = (p.perm[d.b] || 0) + 1; if (k === 'free') p.free += 24; if (k === 'mida') [...G.B.values()].filter(b => b.o === o && Z[b.k] && b.l && !b.g).sort((a, b) => b.inc - a.inc).slice(0, 3).forEach(b => golden(G, b)); p.cards.push(k); p.m = mods(p); G.dirty = true; derive(G); G.dp.add(o); ev(G, 'card', o, k); return ''; }
    case 'v': if (G.term?.op && c.n >= 0 && c.n < 3) { G.term.vo[o] = c.n | 0; ev(G, 'voted', o); } return '';
    case 's': if (G.term?.rv) { G.term.rv[o] = c.y ? 1 : 0; ev(G, 'voted', o); } return '';
    case 'g': { const q = G.P[c.to], n = Math.floor(Math.min(+c.n || 0, p.cash)); if (!q || q === p || n < 1) return 'non'; pay(n); q.cash += n; p.st.gift += n; G.dp.add(c.to); ev(G, 'gift', o, c.to, n); return ''; }
    case 'w': { const b = G.B.get(c.i), n = Math.ceil(Math.min(+c.n || 0, p.cash, b?.fu || 0)); if (!b || !(b.fu > 0) || n < 1) return 'non'; pay(n); b.fu = Math.max(0, b.fu - n); b.sh[o] = (b.sh[o] || 0) + n; G.db.add(b.id); ev(G, 'fund', b.id, o, n); if (b.fu <= 0) { const t = b.sh.reduce((s, v) => s + (v || 0), 0); b.sh = b.sh.map(v => Math.round((v || 0) / t * 1000) / 1000); b.vw = Math.round(b.ft / 30); b.fu = 0; G.dirty = true; derive(G); ev(G, 'wonder', b.id); if (b.k === 'rocket' && !G.won) { G.won = G.t; G.cr = G.gd = null; for (const q of G.B.values()) if (q.f > 0) { q.f = 0; G.db.add(q.id); } ev(G, 'launch', b.id); } } return ''; }
    case 'q': ev(G, 'say', o, c.n | 0); return '';
    case 'p': if (!XY(c.x) || !XY(c.y)) return 'non'; ev(G, 'ping', o, c.x, c.y); return '';
    case 'm': if (p.msn && G.t - p.msn.t > 64 && p.mn >= 0) { p.str = 0; mission(G, o, p.mn >= TUTO.length || G.lv > 2); return ''; } return 'Attends un peu';
    case 'x': G.pause = c.y ? 1 : 0; ev(G, 'pause', o, G.pause); return '';
    case 'y': G.spd = c.n === 2 ? 2 : 1; ev(G, 'speed', o, G.spd); return '';
  } return 'non';
}
function tap(G, o, p, c) {
  if (c.k === 'b') { const u = p.bub.find(q => q.i === c.i); if (!u) return 'non'; p.bub.splice(p.bub.indexOf(u), 1); p.cmb = Math.min(20, p.cmb + 1); p.cmt = G.t; const v = Math.round(u.v * (1 + .1 * Math.min(10, p.cmb - 1))); p.cash += v; p.st.earn += v; p.st.earnT += v; bump(G, o, 'bub'); G.dp.add(o); ev(G, 'pop', o, u.b, v, p.cmb); return ''; }
  const n = cl(c.n | 0 || 1, 1, 12), k = G.cr; p.st.tap += n;
  if (c.k === 'f') { const b = G.B.get(c.i); if (!b || !(b.f > 0)) return 'non'; b.f -= n * (G.F.srv.fire[at(b.x, b.y)] ? 1.6 : 1); G.db.add(b.id); if (b.f <= 0) { b.f = 0; p.st.fire++; ev(G, 'out', b.id, o); } else ev(G, 'splash', b.id, o); return ''; }
  if (c.k === 'g' && k?.k === 'trash') { const i = k.b.findIndex(q => q[0] === c.i); if (i < 0) return 'non'; const q = k.b[i]; k.b.splice(i, 1); ev(G, 'bag', o, q[1]); return ''; }
  if (c.k === 'p' && k?.k === 'bird' && k.st < 2) { k.hp = Math.max(0, k.hp - n); k.by[o] = (k.by[o] || 0) + n; ev(G, 'peck', o); return ''; }
  if (c.k === 'w' && k?.k === 'wind') { const dx = k.x - (+c.x || 0), dy = k.y - (+c.y || 0), d = Math.hypot(dx, dy); if (d < 7) { k.vx += dx / Math.max(.6, d) * .034 * n; k.vy += dy / Math.max(.6, d) * .034 * n; ev(G, 'puff', o, +c.x, +c.y); } return ''; }
  if (c.k === 'o' && G.gd?.k === 'balloon' && !G.gd.hit[o]) { G.gd.hit[o] = 1; const v = Math.round(Math.max(30, p.inc * 1.3)); p.cash += v; p.st.earn += v; ev(G, 'gondola', o, v); return ''; }
  if (c.k === 'e' && G.gd?.k === 'fete') { const g = G.gd; if (g.oa === o) g.ta = 1; if (g.ob === o) g.tb = 1; return ''; } return 'non';
}

// ---------- sauvegarde et réseau ----------
const bA = b => { const a = [b.id, b.k, b.x, b.y, b.w, b.o, b.l, b.v, b.g, Math.round(b.f * 10) / 10, b.br, Math.round(b.val), b.t, b.off | 0, b.ft | 0]; if (b.sh) a.push([b.fu, b.sh, b.vw || 0, b.by]); return a; };
const bO = (a, o = {}) => { [o.id, o.k, o.x, o.y, o.w, o.o, o.l, o.v, o.g, o.f, o.br, o.val, o.t, o.off, o.ft] = a; if (a[15]) [o.fu, o.sh, o.vw, o.by] = a[15]; o.inc ??= 0; o.q ??= 0; o.on ??= 1; o.mit ??= 0; o.mx ??= 1; return o; };
const enc = A => { let s = ''; for (let i = 0; i < A.length; i++) s += String.fromCharCode(48 + A[i]); return s; }, dec = s => Uint8Array.from(s, c => c.charCodeAt(0) - 48);
const SC = ['t', 'lv', 'lim', 'goal', 'tl', 'sat', 'D', 'pop', 'jc', 'ji', 'term', 'cr', 'gd', 'won', 'pause', 'spd', 'short', 'wins', 'lead'], HID = ['seed', 'rs', 'name', 'cx', 'cy', 'nid', 'plan', 'lastR', 'lastC', 'pop0', 'b0', 'lostT', 'hist', 'log', 'res'];
const pS = p => { const { m, by, mitn, ...q } = p; return { ...q, cash: Math.round(p.cash * 10) / 10, worth: Math.round(p.worth) }; };
export function pack(G) { const o = { h: enc(G.h), r: enc(G.r), B: [...G.B.values()].map(bA), P: G.P.map(pS) }; for (const k of [...SC, ...HID]) if (G[k] !== undefined) o[k] = G[k]; return JSON.stringify(o); }
export function unpack(s) {
  const o = typeof s === 'string' ? JSON.parse(s) : s, G = { ...o, h: dec(o.h), r: dec(o.r), b: new Int16Array(NN), B: new Map(), ev: [], F: null, dirty: true, dem: { R: 0, C: 0, I: 0 } }; net(G); for (const a of o.B) { const b = bO(a); G.B.set(b.id, b); lay(G, b, b.id); } G.P.forEach(p => { p.m = mods(p); }); derive(G); return G;
}
const lay = (G, b, v) => { for (let j = 0; j < b.w; j++) for (let i = 0; i < b.w; i++) G.b[at(b.x + i, b.y + j)] = v; };
export function flush(G) { // ce qui a changé depuis le dernier envoi
  const d = { t: G.t, g: {}, p: G.P.map(p => [Math.round(p.cash), p.on, Math.round(p.help * 100) / 100]) }; for (const k of SC) d.g[k] = G[k] ?? null; if (G.db.size) d.b = [...G.db].map(i => G.B.get(i)).filter(Boolean).map(bA); if (G.dx.length) d.x = G.dx; if (G.dc.size) d.c = [...G.dc].map(i => [i, G.r[i], G.h[i]]); if (G.dp.size) d.q = [...G.dp].filter(i => G.P[i]).map(i => [i, pS(G.P[i])]); if (G.ev.length) d.e = G.ev; net(G); G.ev = []; return d;
}
export function apply(G, d) { // chez l'invité
  for (const k in d.g) G[k] = d.g[k] ?? undefined; let ch = false; if (d.x) for (const i of d.x) { const b = G.B.get(i); if (b) { lay(G, b, 0); G.B.delete(i); ch = true; } } if (d.c) for (const [i, r, h] of d.c) { G.r[i] = r; if (G.h[i] !== h) { G.h[i] = h; if (G.F) G.F.eau = null; } ch = true; } if (d.b) for (const a of d.b) { const b = bO(a, G.B.get(a[0])); G.B.set(b.id, b); lay(G, b, b.id); ch = true; } if (d.q) for (const [i, q] of d.q) { G.P[i] = Object.assign(G.P[i] || {}, q); G.P[i].m = mods(G.P[i]); ch = true; } d.p.forEach((a, i) => { const p = G.P[i]; if (p) { p.cash = a[0]; p.on = a[1]; if (p.help !== a[2]) { p.help = a[2]; ch = true; } } }); if (ch) G.dirty = true; return ch;
}
