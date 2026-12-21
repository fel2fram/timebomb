// Tests de la couche réseau avec un faux PeerJS : arrivées, départs, gel de l'hôte,
// passation, fusion de deux hôtes, doublon d'onglet, grande table.
import { Net } from '../js/net.js';
import * as G from '../js/game.js?v=10';
import { makeNet, FAKE } from './fake-peer.mjs';
import { makeAblyWorld } from './fake-ably.mjs';
import { makeAblyPeer } from '../js/ably-peer.js';

const ABLY = process.env.TRANSPORT === 'ably';
// Monde de test : faux PeerJS, ou faux Ably + l'adaptateur réel js/ably-peer.js
function world() {
  if (!ABLY) {
    const F = makeNet();
    return {
      peerFor: () => F.Peer,
      freeze: (p) => { p.net.self?._freeze(); p.net.beacon?._freeze(); },
      thaw: (p) => { p.net.self?._thaw(); p.net.beacon?._thaw(); },
    };
  }
  const W = makeAblyWorld();
  return {
    peerFor: (room, cid) => makeAblyPeer({ Ably: W.Ably, key: 'k', room, clientId: cid }),
    freeze: (p) => W.freeze(p.Peer.client),
    thaw: (p) => W.thaw(p.Peer.client),
  };
}
import assert from 'node:assert/strict';

Object.assign(G.CFG, { declareMs: 900, turnMs: 900, botMin: 20, botMax: 60, revealMs: 60, sprintMs: 60, awayFreeMs: 600 });
const T = { tick: 20, hb: 100, lost: 450, connTO: 250, claim: 250, chb: 100, peerLost: 500, grace: 700 };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let invErrors = [];
const TRACE = [];
process.on('exit', (c) => { if (c && process.env.NETDEBUG) console.log(TRACE.slice(-80).join('\n')); });

function player(F, room, name, opts = {}) {
  const p = { name, cid: opts.cid || 'cid-' + name, view: null, emos: [], lazy: !!opts.lazy, F };
  p.Peer = F.peerFor(room, p.cid);
  p.net = new Net({
    room, cid: p.cid, name, Peer: p.Peer, timing: T,
    debug: process.env.NETDEBUG ? (...a) => TRACE.push(`${Date.now() % 100000} ${a.join(' ')}`) : null,
    onState: (v) => {
      p.view = v;
      if (!p.lazy) drive(p);
    },
    onEmo: (m) => p.emos.push(m),
  });
  p.net.start();
  return p;
}

// Joueur humain simulé : annonce sa vraie composition, inspecte au hasard.
function drive(p) {
  const v = p.view;
  if (!v || !G.inGame(v)) return;
  const i = v.seats.findIndex((s) => s.cid === p.cid);
  if (i < 0) return;
  const s = v.seats[i];
  const key = `${v.gameNo}-${v.round}-${v.phase}-${v.cuts}`;
  if (p.lastKey === key) return;
  if (v.phase === 'declare' && !s.decl && s.comp) {
    p.lastKey = key;
    setTimeout(() => p.net.act({ a: 'declare', d: s.comp.fix, p: s.comp.p0 }), 5 + Math.random() * 30);
  } else if (v.phase === 'cut' && v.pliers === i) {
    p.lastKey = key;
    const ts = v.seats.map((x, j) => j).filter((j) => j !== i && v.seats[j].hand.length);
    const t = ts[Math.floor(Math.random() * ts.length)];
    const tk = v.seats[t].hand[Math.floor(Math.random() * v.seats[t].hand.length)].i;
    setTimeout(() => p.net.act({ a: 'cut', target: t, tk }), 5 + Math.random() * 30);
  }
}

const live = (ps) => ps.filter((p) => !p.net.stopped && !p.frozen);
const hosts = (ps) => live(ps).filter((p) => p.net.role === 'host');

function settled(ps) {
  const L = live(ps);
  const h = hosts(ps);
  if (h.length !== 1) return false;
  const H = h[0].net;
  return L.every((p) =>
    p.net.role === 'host' ||
    (p.net.role === 'client' && p.view && p.view.hostPid === H.pid && H.S.peers.some((x) => x.cid === p.cid && !x.pend)));
}

async function until(cond, ms, label) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    if (cond()) return Date.now() - t0;
    await sleep(15);
  }
  throw new Error('délai dépassé : ' + label);
}

function watchInvariants(ps) {
  return setInterval(() => {
    for (const p of hosts(ps)) {
      const e = G.checkInv(p.net.S);
      if (e) invErrors.push(`${p.name}: ${e}`);
    }
  }, 10);
}

function freeze(p) {
  p.frozen = true;
  clearInterval(p.net.timer);
  p.F.freeze(p);
}

function thaw(p) {
  p.frozen = false;
  p.F.thaw(p);
  p.net.timer = setInterval(() => p.net.loop(), T.tick);
}

const hostOf = (ps) => hosts(ps)[0];
const seatOf = (S, cid) => S.seats.find((s) => s.cid === cid);

// ---------------- Scénario A : une soirée mouvementée ----------------
{
  const F = world();
  const room = 'a' + Date.now().toString(36);
  const ps = [];
  const w = watchInvariants(ps);

  const alice = player(F, room, 'Alice');
  ps.push(alice);
  await until(() => alice.net.role === 'host', 3000, 'Alice hôte');
  const bob = player(F, room, 'Bob');
  ps.push(bob);
  await sleep(30);
  const carol = player(F, room, 'Carol');
  ps.push(carol);
  let t = await until(() => settled(ps), 4000, 'A1 stabilisé');
  console.log(`A1 3 joueurs connectés (${t} ms)`);

  alice.net.act({ a: 'start' });
  await until(() => ps.every((p) => p.view && G.inGame(p.view)), 2000, 'partie lancée');
  assert.equal(hostOf(ps).net.S.seats.length, 4);
  // attendre une partie en cours au sprint 2 (relancer si elle s'est finie trop tôt)
  await until(() => {
    const S = alice.net.S;
    if (S.phase === 'end') alice.net.act({ a: 'start' });
    return G.inGame(S) && S.round >= 2;
  }, 20000, 'sprint 2');
  const game = hostOf(ps).net.S.gameNo;

  // 1) l'hôte ferme son onglet
  alice.net.stop();
  t = await until(() => settled(ps), 4000, 'reprise après départ');
  assert.equal(hostOf(ps), bob, 'Bob, le plus ancien, reprend');
  let S = bob.net.S;
  assert.equal(S.gameNo, game, 'même partie, pas de ré-ouverture');
  assert.ok(G.isAuto(seatOf(S, alice.cid)), 'le poste d’Alice passe en réponse auto');
  console.log(`A2 départ de l’hôte : Bob reprend la partie en cours (${t} ms)`);

  // 2) un nouvel arrivant reprend un poste auto
  const dave = player(F, room, 'Dave');
  ps.push(dave);
  await until(() => settled(ps), 4000, 'Dave connecté');
  S = hostOf(ps).net.S;
  if (G.inGame(S)) assert.ok(seatOf(S, dave.cid), 'Dave a un poste');
  console.log('A3 Dave arrive et reprend un poste auto');

  // 3) l'hôte gèle (téléphone verrouillé, réseau coupé)
  await sleep(150);
  const gameNow = hostOf(ps).net.S.gameNo;
  freeze(bob);
  await sleep(50);
  const eve = player(F, room, 'Eve'); // arrive pendant que la balise est encore réservée
  ps.push(eve);
  t = await until(() => settled(ps), 8000, 'reprise après gel');
  S = hostOf(ps).net.S;
  assert.equal(hostOf(ps), carol, 'Carol, successeur désigné, reprend');
  assert.equal(S.gameNo, gameNow, 'la partie continue');
  console.log(`A4 gel de l’hôte : Carol reprend, Eve arrive pendant la panne (${t} ms)`);

  // 4) Bob se réveille avec un état périmé : il doit rejoindre Carol, pas faire sécession
  thaw(bob);
  t = await until(() => settled(ps) && bob.net.role === 'client', 8000, 'Bob réintègre');
  assert.equal(hostOf(ps), carol);
  console.log(`A5 l’ancien hôte se réveille et se range derrière Carol (${t} ms)`);

  // 5) l'onglet de l'hôte passe en arrière-plan : passation immédiate
  carol.net.setVisible(false);
  t = await until(() => settled(ps) && hostOf(ps) !== carol, 3000, 'passation');
  const h2 = hostOf(ps);
  console.log(`A6 onglet de l’hôte masqué : passation à ${h2.name} (${t} ms)`);
  assert.equal(h2.net.S.gameNo, gameNow, 'passation sans perte de partie');

  // 6) réactions emoji relayées à tous
  dave.net.emo('👀');
  await until(() => live(ps).every((p) => p.emos.some((m) => m.e === '👀' && m.cid === dave.cid)), 2000, 'emoji');
  dave.net.emo('🔥'); // limité à une réaction par seconde
  await sleep(150);
  assert.ok(!live(ps).some((p) => p.emos.some((m) => m.e === '🔥')), 'anti-spam emoji');
  dave.net.emo('💣'); // hors liste
  console.log('A7 réactions relayées, anti-spam actif');

  // 7) la partie va au bout et tout le monde voit le même résultat
  await until(() => live(ps).every((p) => p.view && p.view.phase === 'end'), 20000, 'fin de partie');
  const w1 = live(ps).map((p) => p.view.winner);
  assert.ok(w1.every((x) => x === w1[0]));
  for (const p of live(ps)) for (const s of p.view.seats) assert.ok(s.role, 'rôles révélés en fin de partie');
  console.log(`A8 fin de partie cohérente chez tous : victoire ${w1[0] === 'blue' ? 'Fiabilité' : 'Chaos'}`);

  // 8) nouvelle partie : un poste par humain présent
  h2.net.act({ a: 'start' });
  await until(() => live(ps).every((p) => p.view && G.inGame(p.view) && p.view.gameNo === h2.net.S.gameNo), 3000, 'relance');
  assert.equal(h2.net.S.seats.length, Math.max(4, live(ps).length));
  assert.ok(live(ps).every((p) => seatOf(h2.net.S, p.cid)));
  console.log(`A9 nouvelle partie : ${h2.net.S.seats.length} postes pour ${live(ps).length} humains`);

  // 9) personne ne voit les cartes des autres
  for (const p of live(ps)) {
    if (p.net.S.full) continue; // le successeur désigné reçoit l'état complet
    for (const s of p.view.seats) {
      for (const x of s.hand) assert.equal(x.c, undefined);
      if (s.cid !== p.cid) assert.equal(s.role, null);
    }
  }
  clearInterval(w);
  for (const p of ps) p.net.stop();
  await sleep(100);
}

// ---------------- Scénario B : deux hôtes simultanés → fusion ----------------
{
  const F = world();
  const room = 'b' + Date.now().toString(36);
  const ps = [];
  const alice = player(F, room, 'Alice', { lazy: true });
  ps.push(alice);
  await until(() => alice.net.role === 'host', 3000, 'B Alice hôte');
  const bob = player(F, room, 'Bob', { lazy: true });
  ps.push(bob);
  await until(() => settled(ps), 3000, 'B stabilisé');
  // Zed se croit seul (course au démarrage) : il héberge sans balise
  const zed = player(F, room, 'Zed', { lazy: true });
  ps.push(zed);
  await sleep(5);
  zed.net.busy = true;
  await until(() => zed.net.self && !zed.net.self.disconnected && zed.net.self.open, 2000, 'Zed pair ouvert');
  zed.net.busy = false;
  zed.net.becomeHost(null, null);
  assert.equal(hosts(ps).length, 2);
  const t = await until(() => settled(ps), 5000, 'fusion');
  assert.equal(hostOf(ps), alice);
  console.log(`B1 deux hôtes : Zed (seul) rejoint le groupe d’Alice (${t} ms)`);
  for (const p of ps) p.net.stop();
  await sleep(100);
}

// ---------------- Scénario C : même personne dans deux onglets ----------------
{
  const F = world();
  const room = 'c' + Date.now().toString(36);
  const ps = [];
  const h = player(F, room, 'Hôte', { lazy: true });
  ps.push(h);
  await until(() => h.net.role === 'host', 3000, 'C hôte');
  const a1 = player(F, room, 'Ana', { lazy: true, cid: 'same' });
  ps.push(a1);
  await until(() => settled(ps), 3000, 'C1');
  const a2 = player(F, room, 'Ana2', { lazy: true, cid: 'same' });
  ps.push(a2);
  await until(() => a1.net.stopped && settled(ps), 3000, 'doublon');
  assert.equal(h.net.S.peers.filter((p) => p.cid === 'same').length, 1);
  console.log('C1 second onglet de la même personne : l’ancien se met en veille');
  for (const p of ps) p.net.stop();
  await sleep(100);
}

// ---------------- Scénario D : grande table (11 humains), tous passent par le réseau ----------------
{
  const F = world();
  const room = 'd' + Date.now().toString(36);
  const ps = [];
  const w = watchInvariants(ps);
  for (let k = 0; k < 11; k++) {
    ps.push(player(F, room, 'P' + k));
    await sleep(k === 0 ? 80 : 15);
  }
  await until(() => settled(ps), 6000, 'D stabilisé');
  ps[3].net.act({ a: 'start' });
  await until(() => live(ps).every((p) => p.view && G.inGame(p.view)), 3000, 'D lancé');
  const S = hostOf(ps).net.S;
  assert.equal(S.seats.length, 11);
  assert.deepEqual(G.rolesFor(11), { blue: 7, red: 4 });
  // trois joueurs partent en cours de route, dont l'hôte
  await sleep(300);
  ps[0].net.stop();
  ps[5].net.stop();
  await sleep(200);
  freeze(ps[1]);
  await until(() => settled(ps) && live(ps).every((p) => p.view && p.view.phase === 'end'), 30000, 'D fin');
  const H = hostOf(ps).net.S;
  console.log(`D1 table de 11 : 3 départs dont 2 hôtes successifs, partie terminée (${H.why}), hôte final ${hostOf(ps).name}`);
  clearInterval(w);
  for (const p of ps) p.net.stop();
  await sleep(100);
}

// ---------------- Scénario E : fermeture d'onglet (départ explicite) ----------------
{
  const F = world();
  const room = 'e' + Date.now().toString(36);
  const ps = [];
  const a = player(F, room, 'Ana', { lazy: true });
  ps.push(a);
  await until(() => a.net.role === 'host', 3000, 'E hôte');
  const b = player(F, room, 'Ben', { lazy: true });
  const c = player(F, room, 'Cléo', { lazy: true });
  ps.push(b, c);
  await until(() => settled(ps), 3000, 'E stabilisé');
  a.net.act({ a: 'start' });
  await until(() => live(ps).every((p) => p.view && G.inGame(p.view)), 2000, 'E lancé');
  // un client ferme son onglet : poste en auto immédiatement (sans attendre la détection)
  c.net.leave();
  await until(() => G.isAuto(seatOf(a.net.S, c.cid)), 300, 'E départ client immédiat');
  c.net.stop();
  await sleep(150);
  // l'hôte ferme son onglet : passation et poste de l'hôte en auto aussitôt
  a.net.leave();
  a.net.stop();
  const t = await until(() => b.net.role === 'host' && G.isAuto(seatOf(b.net.S, a.cid)), 600, 'E départ hôte immédiat');
  assert.equal(b.net.S.gameNo, 1);
  console.log(`E1 fermeture d’onglet : poste libéré tout de suite, hôte remplacé en ${t} ms`);
  for (const p of ps) p.net.stop();
  await sleep(100);
}

assert.deepEqual(invErrors, [], 'invariants');
assert.deepEqual(FAKE.errors, [], 'erreurs dans les gestionnaires');
console.log('net.test : OK');
process.exit(0);
