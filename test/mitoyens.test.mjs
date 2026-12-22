// Mitoyens : node test/mitoyens.test.mjs
// Des robots bâtissent des villes entières : aucune ne reste coincée, chacun n'est payé que par ses propres bâtiments,
// l'état envoyé aux invités est complet, et un ordre farfelu ne casse rien.
import assert from 'node:assert/strict';
import * as S from '../mitoyens/sim.js';
import { think, clumsy, newMind } from '../mitoyens/bot.js';
import { Z, KD, N, NN, TERM, YEAR } from '../mitoyens/data.js';

const city = (seed, n) => { const G = S.newCity(seed); for (let i = 0; i < n; i++) S.addPlayer(G, { id: 'p' + i, n: 'J' + (i + 1), j: (seed + i) % 6 }); return G; };
const sane = G => { for (const p of G.P) assert(Number.isFinite(p.cash + p.inc + p.help) && p.cash >= -1, `caisse de ${p.n} : ${p.cash}`); assert(Number.isFinite(G.pop + G.sat + G.goal + G.D + G.cap + G.use), 'ville invalide'); };
function play(G, levels, min, each) {
  const M = levels.map(s => newMind(s)); for (let k = 0; k < min * YEAR; k++) { levels.forEach((s, i) => { for (const c of (s ? think : clumsy)(G, i, M[i], .125)) S.order(G, i, c); }); S.step(G); each?.(G, k); G.ev = []; S.flush(G); } sane(G); return G;
}

// 1. le relief laisse toujours passer une route : jamais plus d'une marche d'un coup, sauf vers l'eau
for (let s = 0; s < 60; s++) { const G = S.newCity(s * 977 + 5); for (let y = 0; y < N; y++) for (let x = 0; x < N - 1; x++) for (const [a, b] of [[S.at(x, y), S.at(x + 1, y)], [S.at(y, x), S.at(y, x + 1)]]) if (G.h[a] && G.h[b]) assert(Math.abs(G.h[a] - G.h[b]) <= 1, `falaise infranchissable, carte ${s}`); }

// 2. aucune ville ne reste coincée, même sur une carte difficile
for (let s = 0; s < 14; s++) { const G = play(city(s * 7919 + 11, 2), [.55, .85], 16); assert(G.lv >= 5, `ville ${s} coincée au rang ${G.lv}, ${G.pop} habitants`); }

// 3. l'argent : le loyer d'un joueur est exactement celui de ses bâtiments ; détruire la ville du voisin ne change rien au total des siens, hors effets de voisinage
{ const G = play(city(4, 2), [.7, .7], 9); S.derive(G); const own = [0, 0]; for (const b of G.B.values()) { if (b.o >= 0) own[b.o] += b.inc; else for (const [i, v] of (b.sh || []).entries()) own[i] += b.fu > 0 ? 0 : (b.vw || 0) * v; } G.P.forEach((p, i) => assert(Math.abs(p.inc - own[i]) < Math.max(2, p.inc * .02), `${p.n} touche ${p.inc}, ses bâtiments ${own[i]}`));
  const H = city(9, 2), M = newMind(.8); for (let k = 0; k < 5 * YEAR; k++) { for (const c of think(H, 0, M, .125)) S.order(H, 0, c); S.step(H); H.ev = []; S.flush(H); } assert(H.P[0].inc > 50); assert.equal(Math.round(H.P[1].inc), 0, 'sans rien bâtir, on ne touche rien'); }

// 4. un invité qui reçoit les changements au fil de l'eau voit exactement la même ville
{ const G = city(21, 3), M = [.8, .4, .6].map(newMind), key = G => { S.derive(G); return JSON.stringify([G.pop, G.lv, G.goal, G.cap, G.use, G.P.map(p => [p.n, p.cards, p.pick.length, p.bub.length]), [...G.B.values()].map(b => [b.id, b.k, b.x, b.y, b.w, b.o, b.l, b.g, b.q]).sort((a, b) => a[0] - b[0]), [...G.r].join(''), [...G.h].join('')]); };
  let I = S.unpack(S.pack(G)); S.flush(G); for (let k = 1; k <= 12 * YEAR; k++) { M.forEach((m, i) => { for (const c of think(G, i, m, .125)) S.order(G, i, c); }); S.step(G); if (k % 2 === 0) S.apply(I, JSON.parse(JSON.stringify(S.flush(G)))); if (k % 720 === 0) { assert(key(I) === key(G), `l'invité diverge à ${(k / YEAR).toFixed(1)} min`); G.P.forEach((p, i) => assert(Math.abs(p.inc - I.P[i].inc) <= 1 + p.inc * .01, `loyers de ${p.n} : ${p.inc} chez l'hôte, ${I.P[i].inc} chez l'invité`)); assert(key(S.unpack(S.pack(G))) === key(G), 'la sauvegarde perd quelque chose'); } } }

// 5. des ordres absurdes (un invité bricolé, une page trop vieille) ne cassent rien et ne volent personne
{ const G = play(city(33, 2), [.7, .7], 6), R = Math.random, bad = [undefined, null, NaN, -1, 1e9, -1e9, 'x', {}, [], 3.7, Infinity, true], keys = ['x', 'y', 'x0', 'y0', 'x1', 'y1', 'i', 'n', 'to', 'k', 'l', 'm', 'r'], acts = 'zrnubdtcvsgwmxyqp?'.split(''), ks = [...Object.keys(KD), 'R', 'C', 'I', 'road', 'zz', '__proto__', 'f', 'g', 'p', 'w', 'o', 'e'];
  for (let i = 0; i < 40000; i++) { const c = { a: acts[R() * acts.length | 0] }; for (const k of keys) if (R() < .7) c[k] = R() < .4 ? bad[R() * bad.length | 0] : k === 'k' ? ks[R() * ks.length | 0] : R() * 60 | 0; const o = R() * 2 | 0, a = G.P[o].cash, b = G.P[1 - o].cash; S.order(G, o, c); if (c.a !== 'x' && c.a !== 'c') assert(G.P[1 - o].cash >= b - .01, `l'ordre ${JSON.stringify(c)} prend de l'argent au voisin`); if (c.a === 'g') assert(G.P[o].cash <= a + .01, 'un don enrichit celui qui donne'); if (i % 50 === 0) { G.pause = 0; S.step(G); G.ev = []; S.flush(G); sane(G); } }
  for (const c of [null, undefined, 5, 'z', [], {}]) S.order(G, 0, c); S.unpack(S.pack(G)); }

// 6. toutes les crises et toutes les bonnes surprises finissent, avec des dégâts limités
for (const k of ['fire', 'trash', 'wind', 'bird']) for (const p of [.1, .8, 1.5]) { const G = play(city(50, 2), [.7, .7], 9); G.cr = G.gd = null; for (const b of G.B.values()) b.f = 0; const full = () => G.b.reduce((s, v) => s + (v ? 1 : 0), 0), n = full(); G.plan = []; S.crisis(G, k, p); let t = 0, lost = 0; while (G.cr && t++ < YEAR * 2) { S.step(G); for (const e of G.ev) if (e[0] === 'calm') lost = e[2]; G.ev = []; S.flush(G); } assert(!G.cr, `${k} ne finit jamais`); assert(k === 'trash' || lost <= 16, `${k} (${p}) touche ${lost} bâtiments`); assert.equal(full(), n, `${k} supprime un terrain`); }
for (const k of ['boom', 'sales', 'film', 'balloon', 'fete']) { const G = play(city(51, 2), [.7, .7], 7); G.cr = G.gd = null; G.plan = []; S.treat(G, k); let t = 0; while (G.gd && t++ < YEAR * 2) { S.step(G); G.ev = []; S.flush(G); } assert(!G.gd, `${k} ne finit jamais`); }

// 7. la difficulté suit la forme de l'équipe : elle monte quand on gagne, baisse quand on perd, et le but recule pour une ville en panne
{ const G = city(60, 1), D = [], M = newMind(.6); for (let k = 0; k < TERM * 4; k++) { for (const c of think(G, 0, M, .125)) S.order(G, 0, c); const d = G.D; S.step(G); for (const e of G.ev) if (e[0] === 'vote') { D.push(e[1].ok); assert(e[1].ok ? G.D >= d : G.D <= d, 'la difficulté va dans le mauvais sens'); } G.ev = []; S.flush(G); } assert(D.length >= 3);
  const H = play(city(61, 1), [.5], 6), g = H.goal; let low = 0; for (let k = 0; k < YEAR * 12; k++) { S.step(H); if (H.goal < g) low = 1; H.ev = []; S.flush(H); } assert(low, 'le but ne recule pas pour une ville à l’arrêt'); }

// 8. on peut bâtir un équipement par-dessus ses propres maisons, jamais sur celles du voisin
{ const G = city(70, 2); G.lv = 5; for (const p of G.P) p.cash = 1e6; const put = (o, k, x, y, r) => S.order(G, o, { a: 'b', k, x, y, r }); let sp = null; for (let y = G.cy + 2; y < G.cy + 6 && !sp; y++) for (let x = G.cx - 5; x < G.cx + 4 && !sp; x++) if (!S.can(G, 0, 'fire', x, y)) sp = [x, y]; assert(sp); const [x, y] = sp, w = KD.fire.w; S.order(G, 0, { a: 'z', k: 'R', x0: x, y0: y, x1: x + w - 1, y1: y + w - 1 }); assert(put(1, 'fire', x, y, 1), 'on rase le voisin'); assert(put(0, 'fire', x, y), 'sans accord, la place est prise'); assert.equal(put(0, 'fire', x, y, 1), ''); assert.equal(G.B.get(G.b[S.at(x, y)]).k, 'fire'); for (const b of G.B.values()) for (let j = 0; j < b.w; j++) for (let i = 0; i < b.w; i++) assert.equal(G.b[S.at(b.x + i, b.y + j)], b.id); }

// 9. une rue peut couper à travers ses propres maisons (quatre au plus), jamais à travers celles du voisin
{ const mk = (o, h) => { const G = city(71, 2); G.lv = 5; G.lim = 20; for (const p of G.P) p.cash = 1e6; for (let y = G.cy + 2; y < G.cy + 2 + h; y++) for (let x = G.cx - 2; x < G.cx + 2; x++) { const i = S.at(x, y); G.h[i] = 1; G.r[i] = 0; } G.F.eau = null; S.derive(G); for (let y = G.cy + 2; y < G.cy + 2 + h; y += 2) { S.order(G, o, { a: 'z', k: 'R', x0: G.cx, y0: y, x1: G.cx, y1: Math.min(y + 1, G.cy + 1 + h) }); S.order(G, 1 - o, { a: 'r', l: S.line(G.cx - 2, y, G.cx - 2, y + 1) }); } return G; };
  const way = (G, h) => S.line(G.cx, G.cy + 1, G.cx, G.cy + 1 + h), road = (G, h) => way(G, h).every(([x, y]) => G.r[S.at(x, y)] === S.ROAD);
  { const G = mk(0, 2), n = G.B.size; assert.equal(n, 3); S.order(G, 0, { a: 'r', l: way(G, 2) }); assert.equal(G.B.size, n, 'sans accord, la rue contourne'); assert.equal(S.order(G, 0, { a: 'r', l: way(G, 2), r: 1 }), ''); assert.equal(G.B.size, 1); assert(road(G, 2)); }
  { const G = mk(1, 2), n = G.B.size; S.order(G, 0, { a: 'r', l: way(G, 2), r: 1 }); assert.equal(G.B.size, n, 'la rue rase le voisin'); }
  { const G = city(72, 1); const L = []; for (let i = 0; i < 6; i++) L.push([G.cx - 3 + i, G.cy + 2]); for (const [x, y] of L) { const c = S.at(x, y); G.h[c] = 1; G.r[c] = 0; } G.F.eau = null; S.derive(G); G.P[0].cash = 1e5; S.order(G, 0, { a: 'z', k: 'R', x0: L[0][0], y0: L[0][1], x1: L[5][0], y1: L[5][1] }); const n = G.B.size; assert.equal(n, 7); S.order(G, 0, { a: 'r', l: L, r: 1 }); assert.equal(G.B.size, n, 'un trait maladroit rase toute une rangée'); } }

// 10. un débutant qui suit les conseils de la mairie avance ; le conseil est toujours faisable
{ let lv = 0; for (let s = 0; s < 6; s++) { const G = city(s * 7919 + 11, 1), M = newMind(.8); for (let k = 0; k < 15 * YEAR; k++) { for (const c of clumsy(G, 0, M, .125)) S.order(G, 0, c); S.step(G); G.ev = []; S.flush(G); if (k % 400 === 0) { const a = S.advice(G, 0); if (a) assert(a.t && (['R', 'C', 'I', 'road', 'up', 'E', 'P', 'S'].includes(a.k)) && (!a.s || KD[a.s].lv <= G.lv), JSON.stringify(a)); } } lv += G.lv; } assert(lv / 6 >= 3.3, `les débutants plafonnent au rang ${(lv / 6).toFixed(1)}`); }

// 11. la fusée : financée à deux, elle part, et la ville continue
{ const G = play(city(80, 2), [.8, .8], 5); G.lv = 8; G.lim = 28; for (const p of G.P) p.cash = 1e8; let ok = 'x'; for (let y = 2; y < N - 6 && ok; y++) for (let x = 2; x < N - 6 && ok; x++) if (!S.can(G, 0, 'rocket', x, y)) ok = S.order(G, 0, { a: 'b', k: 'rocket', x, y }); assert.equal(ok, ''); const b = [...G.B.values()].find(b => b.k === 'rocket'); S.crisis(G, 'fire', .5); S.order(G, 0, { a: 'w', i: b.id, n: b.fu * .25 }); assert(!G.won); const part = b.sh[0] / b.ft; assert(part > .2 && part < .4); G.ev = []; S.order(G, 1, { a: 'w', i: b.id, n: 1e12 }); assert(G.won && G.ev.some(e => e[0] === 'launch') && !G.cr); assert(Math.abs(b.sh[0] - part) < .01 && Math.abs(b.sh[0] + b.sh[1] - 1) < .01, `parts ${b.sh}`); const t = G.t; for (let k = 0; k < 400; k++) { S.step(G); assert(!(G.cr && G.t - t < 160), 'une crise pendant le décollage'); G.ev = []; S.flush(G); } sane(G); }

console.log('mitoyens : ok');
