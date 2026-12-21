// Tests de la logique de jeu : parties entièrement jouées par la réponse automatique.
import * as G from '../js/game.js?v=10';
import assert from 'node:assert/strict';

function seeded(seed) {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
}

function play(nHumans, seed, opts = {}) {
  const rnd = seeded(seed);
  let now = 1_000_000;
  const S = G.lobby('test', now);
  for (let k = 0; k < nHumans; k++) G.peerJoin(S, { pid: 'p' + k, cid: 'c' + k, name: 'H' + k, vis: true }, now);
  G.startGame(S, now, rnd);
  const n = S.seats.length;
  assert.equal(n, Math.max(4, nHumans));
  const { blue, red } = G.rolesFor(n);
  assert.ok(blue + red === n || blue + red === n + 1);
  assert.equal(G.checkInv(S), null);
  let guard = 0;
  let roundsSeen = new Set();
  while (S.phase !== 'end' && guard++ < 100000) {
    now += opts.step || 250;
    // les humains ne jouent jamais : leurs SLA expirent et la réponse auto joue
    if (opts.leaveAt && S.round === 2 && S.peers.length) G.peerLeave(S, S.peers[0].cid, now);
    G.tick(S, now, rnd);
    const err = G.checkInv(S);
    if (err) throw new Error(err);
    roundsSeen.add(S.round);
    if (S.phase === 'declare') {
      const k = 6 - S.round;
      for (const s of S.seats) assert.equal(s.hand.length + 0, s.decl ? s.hand.length : k);
    }
  }
  assert.equal(S.phase, 'end');
  assert.ok(S.winner === 'blue' || S.winner === 'red');
  if (S.why === 'fixes') assert.equal(S.fixes, n);
  if (S.why === 'time') assert.equal(S.round, 4);
  return S;
}

// 1. Parties complètes, toutes tailles de table, invariants vérifiés à chaque pas
const stats = {};
for (let n = 1; n <= 14; n++) {
  let blueWins = 0;
  const games = n <= 8 ? 400 : 120;
  for (let g = 0; g < games; g++) {
    const S = play(n, n * 1000 + g, { step: 700 });
    if (S.winner === 'blue') blueWins++;
  }
  stats[Math.max(4, n)] = Math.round((100 * blueWins) / games);
}
console.log('Victoires Fiabilité (%) par taille de table :', stats);

// 2. Répartition des rôles
for (const [n, b, r] of [[4, 3, 2], [5, 3, 2], [6, 4, 2], [7, 5, 3], [8, 5, 3], [10, 7, 4]]) {
  assert.deepEqual(G.rolesFor(n), { blue: b, red: r });
}

// 3. Vue masquée : personne ne voit les cartes ni le rôle des autres
{
  let now = 0;
  const S = G.lobby('x', now);
  G.peerJoin(S, { pid: 'a', cid: 'A', name: 'Alice', vis: true }, now);
  G.peerJoin(S, { pid: 'b', cid: 'B', name: 'Bob', vis: true }, now);
  G.startGame(S, now, seeded(7));
  const v = G.viewFor(S, 'A');
  const mine = v.seats.find((s) => s.cid === 'A');
  assert.ok(mine.role && mine.comp && mine.comp.fix + mine.comp.none + (mine.comp.p0 ? 1 : 0) === 5);
  for (const s of v.seats) {
    for (const x of s.hand) assert.equal(x.c, undefined);
    if (s.cid !== 'A') assert.equal(s.role, null);
  }
  assert.equal(v.full, false);
}

// 4. Arrivées et départs en cours de partie
{
  let now = 0;
  const rnd = seeded(3);
  const S = G.lobby('y', now);
  G.peerJoin(S, { pid: 'a', cid: 'A', name: 'Alice', vis: true }, now);
  G.startGame(S, now, rnd);
  assert.equal(S.seats.length, 4);
  assert.equal(S.seats.filter((s) => s.cid).length, 1);
  // Bob arrive : il reprend un poste auto
  G.peerJoin(S, { pid: 'b', cid: 'B', name: 'Bob', vis: true }, now);
  const bob = S.seats.find((s) => s.cid === 'B');
  assert.ok(bob);
  // Bob part : son poste passe en réponse auto, il le retrouve en revenant
  G.peerLeave(S, 'B', now);
  assert.ok(G.isAuto(bob));
  G.peerJoin(S, { pid: 'b2', cid: 'B', name: 'Bob', vis: true }, now + 5000);
  assert.ok(!G.isAuto(bob) && bob.cid === 'B');
  // Carol et Dan arrivent : ils prennent les deux derniers postes auto
  G.peerJoin(S, { pid: 'c', cid: 'C', name: 'Carol', vis: true }, now);
  G.peerJoin(S, { pid: 'd', cid: 'D', name: 'Dan', vis: true }, now);
  assert.equal(S.seats.filter((s) => s.cid).length, 4);
  // Eve arrive : table pleine, elle observe
  G.peerJoin(S, { pid: 'e', cid: 'E', name: 'Eve', vis: true }, now);
  assert.ok(!S.seats.some((s) => s.cid === 'E'));
  // Dan part depuis plus de awayFreeMs : Eve reprend son poste automatiquement
  G.peerLeave(S, 'D', now);
  G.tick(S, now + 1000, rnd);
  assert.ok(!S.seats.some((s) => s.cid === 'E'));
  G.tick(S, now + G.CFG.awayFreeMs + 10, rnd);
  assert.ok(S.seats.some((s) => s.cid === 'E'));
  // Partie suivante : 5 humains connectés → 5 postes
  while (S.phase !== 'end') { now += 500; G.tick(S, now, rnd); }
  G.act(S, 'A', { a: 'start' }, now, rnd);
  assert.equal(S.seats.length, 4 + 0 + (S.peers.length > 4 ? S.peers.length - 4 : 0));
  assert.equal(S.seats.length, S.peers.length >= 4 ? S.peers.length : 4);
}

// 5. Actions humaines validées
{
  let now = 0;
  const rnd = seeded(11);
  const S = G.lobby('z', now);
  for (const c of 'ABCD') G.peerJoin(S, { pid: c, cid: c, name: c, vis: true }, now);
  G.startGame(S, now, rnd);
  for (const s of S.seats) {
    const c = G.comp(s.hand);
    assert.ok(G.act(S, s.cid, { a: 'declare', d: c.fix, p: c.p0 }, now));
    assert.ok(!G.act(S, s.cid, { a: 'declare', d: 0, p: false }, now)); // une seule annonce
  }
  assert.equal(S.phase, 'cut');
  const rel = S.seats[S.pliers];
  // pas d'auto-inspection, ticket inexistant refusé
  assert.ok(!G.act(S, rel.cid, { a: 'cut', target: S.pliers, tk: rel.hand[0].i }, now));
  const t = (S.pliers + 1) % 4;
  assert.ok(!G.act(S, rel.cid, { a: 'cut', target: t, tk: 'nope' }, now));
  const other = S.seats.find((s, j) => j !== S.pliers);
  assert.ok(!G.act(S, other.cid, { a: 'cut', target: S.pliers, tk: rel.hand[0].i }, now)); // pas relecteur
  assert.ok(G.act(S, rel.cid, { a: 'cut', target: t, tk: S.seats[t].hand[0].i }, now));
  assert.equal(S.pliers, t);
  // annonce incohérente détectée (écart)
  assert.equal(G.checkInv(S), null);
}

// 6. Écart : annonce de 0 correctif contredite par la revue
{
  const S = G.lobby('w', 0);
  for (const c of 'ABCD') G.peerJoin(S, { pid: c, cid: c, name: c, vis: true }, 0);
  G.startGame(S, 0, seeded(5));
  const j = S.seats.findIndex((s) => s.hand.some((x) => x.c === 'fix'));
  for (const [k, s] of S.seats.entries()) G.declare(S, k, k === j ? 0 : 0, false, 0);
  S.pliers = (j + 1) % 4;
  const tk = S.seats[j].hand.find((x) => x.c === 'fix').i;
  G.cut(S, S.pliers, j, tk, 0);
  assert.deepEqual(G.gapRounds(S, j), [1]);
}

console.log('game.test : OK');
