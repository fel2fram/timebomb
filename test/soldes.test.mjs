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
console.log('soldes : ok');
