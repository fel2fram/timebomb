// Soldés : node test/soldes.test.mjs
// Des robots jouent des centaines de manches : rien ne casse, tout match se termine, l'état voyage sans perte,
// et le perdant garde une vraie chance.
import assert from 'node:assert/strict';
import * as S from '../soldes/sim.js';
import { think, newMind } from '../soldes/bot.js';

const game = (chars, seed) => { const G = S.newGame(seed, { pool: S.NORMAL }); chars.forEach((c, i) => { const f = S.newFighter(i, c, '', 1); f.m = S.mods(f); G.P.push(f); }); S.startMatch(G); return G; };
function play(chars, levels, seed, each) {
  const G = game(chars, seed), M = chars.map(newMind); let n = 0;
  while (G.ph !== S.PH.PODIUM) { S.step(G, G.P.map((f, i) => think(G, i, levels[i], M[i]))); each?.(G); assert(n++ < 60 * 60 * 15, 'match sans fin'); for (const f of G.P) assert(Number.isFinite(f.x + f.y + f.p + f.vx + f.vy + f.kx + f.ky), 'valeur invalide'); }
  return G;
}

// 1. tous les combattants, de 2 à 4 joueurs, tous niveaux : chaque match a un vainqueur
for (let s = 0; s < 60; s++) { const n = 2 + s % 3, c = Array.from({ length: n }, (_, i) => (s + i * 5) % 6), G = play(c, c.map((_, i) => [.05, .4, .95][(s + i) % 3]), s * 31 + 1); assert.equal(G.P[G.mw].w, G.tg); }

// 2. l'état envoyé aux invités est complet : aller-retour identique
{ let k = 0; play([0, 1, 2, 3], [.7, .7, .7, .7], 9, G => { if (k++ % 40) return; const a = JSON.stringify(S.pack(G)); assert.equal(JSON.stringify(S.pack(S.unpack(JSON.parse(a)))), a); assert(a.length < 6000, 'paquet trop gros'); }); }

// 3. chaque promo peut être portée, seule ou au maximum, sans rien casser
for (let c = 0; c < S.NC; c++) { const G = game([c % 6, (c + 1) % 6], c + 5), M = G.P.map(newMind); G.P[0].k[c] = S.CARDS[c].max > 5 ? 1 : S.CARDS[c].max; S.replace(G); G.P.forEach(f => f.m = S.mods(f)); for (let i = 0; i < 60 * 25; i++) { S.step(G, G.P.map((f, j) => think(G, j, .6, M[j]))); for (const f of G.P) assert(Number.isFinite(f.x + f.y + f.p), S.CARDS[c].name); } }

// 4. équilibre : face à un bien meilleur que lui, le faible gagne des manches
{ let w = 0, m = 0; for (let s = 0; s < 80; s++) { const G = play([s % 6, (s * 7 + 3) % 6], [.3, .7], s * 77 + 3); w += G.P[0].w; m++; } assert(w / m > 1.5, `le faible ne gagne que ${(w / m).toFixed(2)} manches par match`); }
// 5. tant qu'on n'est pas assez soldé, tomber n'élimine pas : on marche dans le vide, la pince nous rattrape jusqu'à 60 %, puis une dernière fois
{ const G = game([0, 1], 4); let claws = 0; while (G.ph !== S.PH.FIGHT) S.step(G, [0, 0]); for (let i = 0; i < 60 * 40 && G.P[0].al; i++) { G.P[1].inv = 9; S.step(G, [S.B.L, 0]); for (const e of G.ev) { if (e[0] === 'claw' && e[2] === 0) claws++; if (e[0] === 'ko' && e[2] === 0) assert(G.P[0].p >= S.TUNE.safe, `éjecté à ${G.P[0].p} %`); } } assert(!G.P[0].al && claws >= 4, `${claws} repêchages`); }

// 6. un vrai débutant (il tape au hasard et ne sait pas revenir sur le plateau) s'amuse dès le premier match
{ const { B, PH } = S, R = Math.random, clumsy = () => { let w = 0, b = 0; return G => { const f = G.P[0], o = G.P[1]; if (G.ph === PH.PICK) return G.f % 40 < 2 && f.h0 >= 0 && f.pk < 0 ? 1 << 8 : 0; if (G.ph !== PH.FIGHT) return 0; if ((w -= 1 / 60) > 0) return b & 3 | (G.f % 14 < 3 ? b & B.A : 0) | (w > .2 ? b & B.J : 0); w = .25 + R() * .5; const r = R(), to = o.x > f.x ? B.R : B.L; b = r < .5 ? to : r < .62 ? to ^ 3 : 0; if (R() < .5) b |= B.A; if (R() < .18) b |= B.J; return b; }; };
  let first = 0, won = 0; const N = 80; for (let s = 0; s < N; s++) { const run = (L, stop) => { const G = game([s % 6, (s * 5 + 2) % 6], s * 91 + 5), me = clumsy(), M = newMind(); while (G.ph !== PH.PODIUM && !(stop && G.ph === PH.END)) S.step(G, [me(G), think(G, 1, L, M)]); return G; }; first += run(.04, true).win === 0; won += run(.7).P[0].w; }
  assert(first / N > .6, `première manche gagnée ${first}/${N}`); assert(won / N > 1.1, `face à un fort, ${(won / N).toFixed(2)} manches par match`); }
console.log('soldes : ok');
