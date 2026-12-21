// Rosée : salle, commandes, affichage. L'hôte simule ; tout le monde dessine à partir des mêmes instantanés.
import { Game, LEVELS, FOES, GRAFTS, SYM, SEGS, DT, move, startDash, links, follow, maxHp, dashCd } from './sim.js';
import { Room } from './net.js';

const $ = (id) => document.getElementById(id), qs = new URLSearchParams(location.search);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), TAU = Math.PI * 2;
const touch = matchMedia('(pointer:coarse)').matches;
const COL = [['#d6336c', '#ffb3cb'], ['#1971c2', '#a8d4ff'], ['#d9680b', '#ffd09a'], ['#6741d9', '#cdbcff'], ['#0c8577', '#9debdd'], ['#a4161a', '#ffb0a8'], ['#5c7c0a', '#dbee9b'], ['#8a4b1f', '#efcfae']];
const col = (i) => COL[i % COL.length];
const store = { get: (s, k) => { try { return s.getItem(k); } catch { return null; } }, set: (s, k, v) => { try { s.setItem(k, v); } catch { } } };
const rid = (n) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (v) => 'abcdefghjkmnpqrstuvwxyz23456789'[v % 31]).join('');

// ---------- identité ----------
let me = qs.get('id') || store.get(sessionStorage, 'rosee.id');
if (!me) { me = rid(10); store.set(sessionStorage, 'rosee.id', me); }
let cid = store.get(localStorage, 'rinc.cid'); // même identifiant d'appareil que l'autre jeu, pour ne pas compter double chez Ably
if (!cid || qs.get('id')) cid = 'u' + (qs.get('id') || rid(12));
if (!qs.get('id')) store.set(localStorage, 'rinc.cid', cid);
$('name').value = store.get(localStorage, 'rosee.nom') || '';
const clean = (s) => String(s || '').replace(/[^\p{L}\p{N} '\-_.]/gu, '').trim().slice(0, 14);
let myName = '';

// ---------- état ----------
let game = null, room = null, code = '', role = 'off', gen = 0;
let ros = null, target = 1, buf = [], off = null, food = new Map(), bodies = new Map(), pred = null, view = null, delay = 60;
let fxs = [], shake = 0, note = '', flashMsg = '', flashTill = 0, lastSnap = 0;
const seen = new Map(); // conn -> file d'événements en attente

function reset() { ros = null; buf = []; off = null; food = new Map(); bodies = new Map(); pred = null; view = null; fxs = []; }

// ---------- salle ----------
const MUTE = 'Connexion à la salle impossible. Le réseau bloque peut-être le jeu : essaie en 4G ou sur un autre Wi-Fi.';
function enter(c, save, delayMs = 0) {
  code = c; const g = ++gen; room?.close(); room = null; seen.clear(); role = 'wait';
  history.replaceState(null, '', location.pathname + location.search + '#' + c);
  (async () => {
    if (delayMs) await new Promise((r) => setTimeout(r, delayMs));
    for (let i = 0; i < 14 && g === gen; i++) {
      const r = new Room(c, cid, callbacks(g)); room = r;
      const j = await r.join();
      if (g !== gen) return r.close();
      if (j === 'ok') { game = null; role = 'guest'; note = ''; delay = [...r.conns][0]?.tr === 'ably' ? 240 : 110; buf = []; off = null; r.send([...r.conns][0], { k: 'hi', id: me, name: myName }); return; }
      r.close();
      if (j === 'none') return hostRoom(c, save, g);
      note = save ? 'Reprise de la partie…' : i > 1 ? MUTE : 'Connexion à la salle…';
      await new Promise((x) => setTimeout(x, 1500 + Math.random() * 1500));
    }
    if (g === gen) { hostGame(save); note = MUTE + ' En attendant, tu joues en solo.'; }
  })();
}
function hostGame(save) {
  reset(); game = new Game(save); game.join(me, myName); role = 'host'; delay = 45; note = '';
}
async function hostRoom(c, save, g = ++gen) {
  code = c; hostGame(save); history.replaceState(null, '', location.pathname + location.search + '#' + c);
  const r = new Room(c, cid, callbacks(g)); room = r; r.ready = false;
  const o = await r.open();
  if (g !== gen) return r.close();
  if (o === 'taken') { note = 'Connexion à la salle…'; return enter(c, null, 500); }
  r.ready = o === 'ok';
  if (o === 'net') note = 'Hors ligne : personne ne peut te rejoindre sur ce réseau.';
}
const callbacks = (g) => ({
  join(k) { if (g === gen) seen.set(k, []); },
  left(k) { if (g !== gen) return; seen.delete(k); if (k.pid && game && ![...room.conns].some((o) => o.pid === k.pid)) game.leave(k.pid); },
  lost() { if (g === gen) hostGone(); },
  data(k, m) {
    if (g !== gen || !m || typeof m !== 'object') return;
    if (role === 'host') fromGuest(k, m); else fromHost(m);
  },
});
// L'hôte est parti : la première personne de la liste reprend, les autres la rejoignent.
function hostGone() {
  const save = ros && { lv: ros.lv, given: ros.given, half: ros.half, gauge: buf.at(-1)?.g || 0, ps: ros.ps.concat(ros.gone).map((p) => ({ ...p, given: ros.given })) };
  const line = (ros?.ps || []).filter((p) => !p.bot && p.id !== ros.host).map((p) => p.id);
  note = 'L’hôte est parti, reprise de la partie…';
  enter(code, save, Math.max(0, line.indexOf(me)) * 3500 + 300);
}
function fromGuest(k, m) {
  if (m.k === 'hi' && typeof m.id === 'string') {
    const id = m.id.slice(0, 16);
    if (id === me || id === 'bot') return;
    if (game.humans().length >= 8 && !game.ps.some((p) => p.id === id)) { room.send(k, { k: 'full' }); return setTimeout(() => room.end(k), 600); }
    for (const o of [...room.conns]) if (o !== k && o.pid === id) { o.pid = null; room.end(o); }
    k.pid = id; game.join(id, clean(m.name) || 'Invitée'); k.full = true; k.rv = 0;
    return;
  }
  const p = game.ps.find((q) => q.id === k.pid);
  if (!p) return;
  if (m.k === 'i') {
    const x = +m.x || 0, y = +m.y || 0, l = Math.max(1, Math.hypot(x, y));
    p.inp = { x: x / l, y: y / l };
    if (m.d !== undefined && m.d !== k.d) { if (k.d !== undefined || m.d > 0) game.dash(p.id); k.d = m.d; }
  } else if (m.k === 'pick') game.pick(p.id, m.i | 0);
  else if (m.k === 'ping') game.ev.push(['p', Math.round(p.x), Math.round(p.y), p.id]);
  else if (m.k === 'again' && game.ph === 'win') game.restart();
}
function fromHost(m) {
  if (m.k === 'full') { gen++; room.close(); room = null; quit(); note = 'Cette salle est complète (8 joueurs).'; return; }
  if (m.r) setRoster(m.r);
  if (m.s) receive(m.s, m.ev || [], m.f);
}
function setRoster(r) {
  if (ros && r.lv !== ros.lv) { food.clear(); bodies.clear(); buf = []; }
  ros = r; target = r.target; for (const p of r.ps) p.g ||= {};
  showPick();
}
function receive(s, ev, f) {
  const now = performance.now(); lastSnap = now;
  if (buf.length && s.t < buf.at(-1).t - 0.5) { buf = []; off = null; }
  const o = s.t * 1000 - now; off = off === null ? o : Math.max(off - 0.4, o);
  if (!buf.length || s.t > buf.at(-1).t) buf.push(s);
  if (buf.length > 60) buf.shift();
  if (f) { const old = food; food = new Map(); for (const [id, x, y, v] of f) { const q = old.get(id); food.set(id, q ? Object.assign(q, { tx: x, ty: y }) : { x, y, tx: x, ty: y, v, b: now }); } }
  for (const e of ev) effect(e);
  const mine = s.p.find((p) => p[0] === me);
  if (mine) {
    if (!pred || Math.hypot(pred.x - mine[1], pred.y - mine[2]) > 260) pred = { x: mine[1], y: mine[2], vx: 0, vy: 0, dash: 0, cd: mine[10] };
    pred.sx = mine[1]; pred.sy = mine[2]; pred.down = mine[6];
    if (role === 'host' || Math.abs(pred.cd - mine[10]) > 0.6) pred.cd = mine[10];
  }
}

// ---------- horloge de l'hôte (dans un worker : continue en arrière-plan) ----------
let last = performance.now(), acc = 0, tick = 0;
function hostTick() {
  const now = performance.now(), dt = (now - last) / 1000; last = now;
  if (role !== 'host' || !game) return;
  // page gelée longtemps (téléphone verrouillé) : quelqu'un a sûrement repris la salle
  if (dt > 7 && game.humans().length > 1) { note = 'Retour dans la salle…'; const s = game.save(); game = null; role = 'off'; return enter(code, s, 300); }
  acc = Math.min(acc + dt, 0.5);
  if (acc < DT) return;
  const mine = game.ps.find((p) => p.id === me);
  if (mine) mine.inp = input();
  while (acc >= DT) { acc -= DT; game.step(); }
  tick++;
  const ev = game.ev; game.ev = [];
  const s = game.snap(), r = game.roster(); r.host = me;
  if (!ros || ros.v !== r.v) setRoster(r);
  receive(s, ev, game.foodList());
  if (!room) return;
  room.sweep(6000);
  const nA = [...room.conns].filter((k) => k.tr === 'ably').length;
  for (const k of room.conns) {
    const q = seen.get(k);
    if (!q || !k.pid) continue;
    q.push(...ev);
    // Ably compte chaque message : cadence réduite, partagée entre les invités
    const every = k.tr === 'ably' ? Math.max(4, nA) : 2;
    if (tick % every) continue;
    if (k.dataChannel?.bufferedAmount > 60000) continue;
    const m = { s, ev: q.splice(0) };
    k.c = (k.c || 0) + 1;
    if (k.full || k.c % 4 === 0) m.f = game.foodList();
    if (k.full || k.rv !== r.v) { m.r = r; k.rv = r.v; }
    k.full = false; room.send(k, m);
  }
}
try {
  const w = new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),33)'], { type: 'text/javascript' })));
  w.onmessage = hostTick; w.onerror = () => setInterval(hostTick, 33);
} catch { setInterval(hostTick, 33); }

// ---------- commandes ----------
const down = new Set(), stick = { id: null, x: 0, y: 0, ox: 0, oy: 0, mouse: false }, mouse = { x: 0, y: 0, on: false };
const KEY = { KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };
let dashes = 0, sent = '', sentAt = 0;
const playing = () => role !== 'off' && $('menu').hidden;
function input() {
  let x = 0, y = 0;
  if (!$('pause').hidden) return { x, y };
  for (const c of down) if (KEY[c]) { x += KEY[c][0]; y += KEY[c][1]; }
  if (stick.id !== null) { x = stick.x; y = stick.y; } else if (mouse.on) {
    const dx = mouse.x - W / 2, dy = mouse.y - H / 2, l = Math.hypot(dx, dy) || 1, k = clamp((l - 12) / 60, 0, 1); x = (dx / l) * k; y = (dy / l) * k;
  }
  const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
  return { x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100 };
}
const up = (m) => { const k = room && [...room.conns][0]; if (k) room.send(k, m); };
function doDash() {
  if (!playing() || view?.ph !== 'play' || !pred || pred.down || pred.cd > 0) return;
  dashes++;
  if (role === 'host') { const p = game.ps.find((q) => q.id === me); p.inp = input(); game.dash(me); }
  else { up({ k: 'i', ...input(), d: dashes }); }
  startDash(Object.assign(pred, { g: myG() }), input());
}
function doPing() { if (!playing()) return; if (role === 'host') { const p = game.ps.find((q) => q.id === me); game.ev.push(['p', Math.round(p.x), Math.round(p.y), me]); } else up({ k: 'ping' }); }
const myG = () => ros?.ps.find((p) => p.id === me)?.g || {};
function choose(i) { const p = ros?.ps.find((q) => q.id === me); if (!p?.offer?.[i]) return; if (role === 'host') game.pick(me, i); else up({ k: 'pick', i }); p.offer = null; showPick(); tone(660, 990, 0.25, 'triangle', 0.15); }
addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT' || !playing()) return;
  if (KEY[e.code]) { down.add(e.code); e.preventDefault(); }
  if (e.repeat) return;
  if (e.code === 'Space' && e.target.tagName !== 'BUTTON') { e.preventDefault(); doDash(); }
  if (e.code === 'KeyE') doPing();
  if (e.code === 'Escape') $('pause').hidden ? openPause() : closePause();
  const n = /^(?:Digit|Numpad)([123])$/.exec(e.code); if (n) choose(n[1] - 1);
});
addEventListener('keyup', (e) => down.delete(e.code));
const letGo = () => { down.clear(); stick.id = null; stick.x = stick.y = 0; mouse.on = false; };
addEventListener('blur', letGo);
const cv = $('c'), g = cv.getContext('2d');
cv.addEventListener('pointerdown', (e) => {
  audio(); if (!playing()) return;
  if (view?.ph === 'win' && view.pt > 2) { role === 'host' ? game.restart() : up({ k: 'again' }); return; }
  cv.setPointerCapture(e.pointerId);
  if (e.pointerType === 'mouse') { mouse.on = true; mouse.x = e.clientX; mouse.y = e.clientY; } else if (stick.id === null) Object.assign(stick, { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: 0, y: 0 });
});
cv.addEventListener('pointermove', (e) => {
  if (e.pointerType === 'mouse') { mouse.x = e.clientX; mouse.y = e.clientY; return; }
  if (e.pointerId !== stick.id) return;
  let dx = e.clientX - stick.ox, dy = e.clientY - stick.oy; const l = Math.hypot(dx, dy);
  if (l > 56) { stick.ox += dx * (1 - 56 / l); stick.oy += dy * (1 - 56 / l); dx *= 56 / l; dy *= 56 / l; }
  stick.x = l < 6 ? 0 : dx / 56; stick.y = l < 6 ? 0 : dy / 56;
});
for (const t of ['pointerup', 'pointercancel']) cv.addEventListener(t, (e) => { if (e.pointerType === 'mouse') mouse.on = false; else if (e.pointerId === stick.id) { stick.id = null; stick.x = stick.y = 0; } });
$('bDash').addEventListener('pointerdown', (e) => { e.preventDefault(); audio(); doDash(); });
$('bPing').addEventListener('pointerdown', (e) => { e.preventDefault(); doPing(); });
addEventListener('contextmenu', (e) => { if (e.target.tagName !== 'INPUT') e.preventDefault(); });

// ---------- menus ----------
$('how').textContent = touch ? 'Glisse le doigt pour nager. Le bouton Élan traverse et blesse. Reste près d’une alliée à terre pour la ranimer.'
  : 'ZQSD, flèches ou souris maintenue pour nager. Espace : élan. E : signaler. Reste près d’une alliée à terre pour la ranimer.';
const hashCode = () => (/^#([a-z0-9]{4,12})$/.exec(location.hash) || [])[1];
if (hashCode()) $('play').textContent = 'Rejoindre la partie';
$('play').onclick = () => {
  audio(); myName = clean($('name').value) || 'Rosace ' + (10 + (parseInt(me.slice(0, 4), 36) || 0) % 90); store.set(localStorage, 'rosee.nom', clean($('name').value));
  $('menu').hidden = true; $('top').hidden = false; $('pad').hidden = !touch; $('play').blur(); reset();
  if (hashCode()) { note = 'Connexion à la salle…'; role = 'wait'; enter(hashCode()); } else hostRoom(rid(6));
};
$('name').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('play').click(); });
function quit() {
  gen++; room?.close(); room = null; game = null; role = 'off'; note = ''; reset(); letGo(); demo();
  history.replaceState(null, '', location.pathname + location.search); $('play').textContent = 'Jouer';
  $('menu').hidden = false; $('pause').hidden = $('top').hidden = $('pad').hidden = $('pick').hidden = true;
}
function openPause() {
  $('link').value = location.href; const n = ros?.ps.filter((p) => !p.bot).length || 1;
  $('ptx').textContent = `Envoie ce lien : on te rejoint en cours de partie, jusqu’à 8. ${n > 1 ? 'Vous êtes ' + n + '.' : 'Tu es seul pour l’instant.'} Le jeu continue pendant ce temps.`;
  $('pause').hidden = false; $('copy').focus({ preventScroll: true });
}
function closePause() { $('pause').hidden = true; document.activeElement?.blur?.(); }
$('bMenu').onclick = $('bInv').onclick = openPause; $('back').onclick = closePause; $('quit').onclick = quit;
const shareText = touch && navigator.share ? 'Envoyer le lien' : 'Copier le lien'; $('copy').textContent = shareText;
$('copy').onclick = async () => {
  const url = $('link').value;
  try { if (touch && navigator.share) return void await navigator.share({ title: 'Rosée', text: 'Rejoins ma goutte', url }); await navigator.clipboard.writeText(url); $('copy').textContent = 'Lien copié'; setTimeout(() => { $('copy').textContent = shareText; }, 1800); }
  catch { $('link').focus(); $('link').select(); }
};
addEventListener('hashchange', () => { if (hashCode() && hashCode() !== code) { if (role === 'off') $('play').textContent = 'Rejoindre la partie'; else { reset(); game = null; role = 'wait'; note = 'Connexion à la salle…'; enter(hashCode()); } } });
let offerKey = '';
function showPick() {
  const p = ros?.ps.find((q) => q.id === me), o = role !== 'off' && p?.offer;
  $('pick').hidden = !o; if (!o) { offerKey = ''; return; }
  const k = o.join() + p.picks; if (k === offerKey) return; offerKey = k;
  $('ph').textContent = p.picks > 1 ? `Choisis une greffe (encore ${p.picks})` : 'Choisis une greffe';
  $('cards').replaceChildren(...o.map((id, i) => {
    const b = document.createElement('button'), n = document.createElement('b'), d = document.createElement('span'), l = document.createElement('i');
    n.textContent = GRAFTS[id].n; d.textContent = GRAFTS[id].d; l.textContent = `Niveau ${(p.g[id] || 0) + 1} sur 3`;
    b.append(n, d, l); b.onclick = () => choose(i); return b;
  }));
}

// ---------- son ----------
let ac = null, sound = store.get(localStorage, 'rosee.son') !== 'non', comb = 0, combT = 0;
function audio() { if (!ac) try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch { } if (ac?.state === 'suspended') ac.resume(); }
function tone(f, f2, d, type = 'sine', v = 0.15, at = 0) {
  if (!ac || !sound || role === 'off') return;
  const o = ac.createOscillator(), a = ac.createGain(), t = ac.currentTime + at;
  o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f2, t + d);
  a.gain.setValueAtTime(0.0001, t); a.gain.linearRampToValueAtTime(v, t + 0.01); a.gain.exponentialRampToValueAtTime(0.0005, t + d);
  o.connect(a).connect(ac.destination); o.start(t); o.stop(t + d);
}
const sndTxt = () => { $('snd').textContent = 'Son : ' + (sound ? 'oui' : 'non'); }; sndTxt();
$('snd').onclick = () => { sound = !sound; store.set(localStorage, 'rosee.son', sound ? 'oui' : 'non'); sndTxt(); };

// ---------- effets ----------
const say = (t, ms = 2600) => { flashMsg = t; flashTill = performance.now() + ms; };
const pop = (x, y, n, c, v = 160) => { for (let i = 0; i < n && fxs.length < 400; i++) { const a = Math.random() * TAU, s = v * (0.3 + Math.random()); fxs.push({ k: 'p', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, l: 0.6, m: 0.6, c, r: 2 + Math.random() * 4 }); } };
const ring = (x, y, r, c, m = 0.5) => fxs.push({ k: 'o', x, y, r, c, l: m, m });
const nameOf = (id) => ros?.ps.find((p) => p.id === id)?.name || '';
const colOf = (id) => col(ros?.ps.find((p) => p.id === id)?.col || 0);
function effect([k, x, y, a]) {
  const near = pred ? Math.hypot(pred.x - x, pred.y - y) < 700 : true;
  if (k === 'c') { food.delete(a); if (near) { pop(x, y, 3, '#f2a516', 70); const n = performance.now(); if (n - combT > 60) { comb = n - combT < 900 ? Math.min(comb + 1, 14) : 0; combT = n; const f = 392 * 2 ** ([0, 2, 4, 7, 9][comb % 5] / 12 + Math.floor(comb / 5)); tone(f, f, 0.14, 'sine', 0.07); } } }
  else if (k === 'k') { pop(x, y, 18, '#3a2a55'); ring(x, y, 60, '#3a2a55'); if (near) tone(240, 90, 0.2, 'triangle', 0.16); }
  else if (k === 'h') { pop(x, y, 10, colOf(a)[0]); if (a === me) { shake = 0.3; tone(170, 60, 0.25, 'square', 0.07); } }
  else if (k === 'd') { say(a === me ? 'Tu es à terre. Une alliée peut te ranimer.' : nameOf(a) + ' est à terre'); tone(330, 110, 0.6, 'triangle', 0.16); }
  else if (k === 'r') { ring(x, y, 110, colOf(a)[0], 0.8); tone(440, 880, 0.35, 'triangle', 0.14); }
  else if (k === 'a') { pop(x, y, 7, colOf(a)[1], 90); if (a === me) tone(300, 620, 0.14, 'sine', 0.1); }
  else if (k === 'e') ring(x, y, a, '#ffffff', 0.45);
  else if (k === 'p') { for (let i = 0; i < 3; i++) ring(x, y, 90 + i * 60, colOf(a)[0], 0.9 + i * 0.3); fxs.push({ k: 'm', x, y, id: a, l: 4, m: 4 }); tone(784, 784, 0.12, 'sine', 0.14); tone(1047, 1047, 0.18, 'sine', 0.14, 0.13); }
  else if (k === 'b') { shake = Math.max(shake, 0.15); tone(90, 60, 0.6, 'sawtooth', 0.09); }
  else if (k === 'g') [523, 659, 784, 1047].forEach((f, i) => tone(f, f, 0.4, 'triangle', 0.12, i * 0.1));
  else if (k === 'l') say(LEVELS[ros?.lv || 0].name, 3200);
  else if (k === 'f') { say('La rosée s’évapore… on recommence cette goutte', 3400); tone(300, 80, 1, 'triangle', 0.16); }
  else if (k === 'w') { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, f, 0.6, 'triangle', 0.13, i * 0.14)); for (let i = 0; i < 6; i++) pop(pred?.x || 0, pred?.y || 0, 30, COL[i][0], 420); }
}

// ---------- dessin ----------
let W, H, D, Z, leaf, drop, dropR = 0;
const sprites = new Map(), cam = { x: 0, y: 0 };
function size() {
  D = Math.min(devicePixelRatio || 1, 2); W = innerWidth; H = innerHeight; cv.width = W * D; cv.height = H * D;
  Z = clamp(Math.sqrt(W * H) / 1020, 0.5, 1.25);
  leaf = document.createElement('canvas'); leaf.width = leaf.height = 512; const q = leaf.getContext('2d');
  q.fillStyle = '#1f4a34'; q.fillRect(0, 0, 512, 512); q.strokeStyle = '#2f6847'; q.lineCap = 'round';
  q.lineWidth = 9; q.beginPath(); q.moveTo(256, -10); q.lineTo(256, 522); q.stroke();
  for (let i = -3; i < 6; i++) for (const s of [-1, 1]) { q.lineWidth = 4; q.beginPath(); q.moveTo(256, i * 128 + 128); q.quadraticCurveTo(256 + s * 130, i * 128 + 90, 256 + s * 270, i * 128 - 40); q.stroke(); }
}
addEventListener('resize', size); size();
function makeDrop(R) {
  dropR = R; const n = 1024; drop = document.createElement('canvas'); drop.width = drop.height = n; const q = drop.getContext('2d'), c = n / 2;
  let f = q.createRadialGradient(c * 0.8, c * 0.7, 20, c, c, c); f.addColorStop(0, '#fffbe9'); f.addColorStop(0.5, '#e9f3d8'); f.addColorStop(0.86, '#bfe0c4'); f.addColorStop(1, '#7fb596');
  q.fillStyle = f; q.beginPath(); q.arc(c, c, c - 3, 0, TAU); q.fill(); q.save(); q.clip();
  // nervures de la feuille vues à travers l'eau, élargies par la réfraction
  q.strokeStyle = '#8fc49b44'; q.lineCap = 'round'; q.lineWidth = 34; q.beginPath(); q.moveTo(c, 0); q.bezierCurveTo(c + 60, n * 0.3, c - 60, n * 0.7, c, n); q.stroke();
  for (let i = 0; i < 7; i++) for (const s of [-1, 1]) { q.lineWidth = 15; q.beginPath(); q.moveTo(c, 130 + i * 135); q.quadraticCurveTo(c + s * 240, 100 + i * 135, c + s * 520, i * 135 - 90); q.stroke(); }
  q.restore();
  q.lineWidth = 7; q.strokeStyle = '#ffffffb0'; q.beginPath(); q.arc(c, c, c - 9, 3.5, 4.9); q.stroke(); q.strokeStyle = '#ffffff55'; q.beginPath(); q.arc(c, c, c - 9, 0.4, 1.5); q.stroke();
}
// Rosace de verre : la symétrie et la teinte viennent du joueur, le relief de ses greffes.
function rosace(p) {
  const G = p.g || {}, key = p.col + '|' + Object.entries(G).map((e) => e.join('')).sort().join();
  let s = sprites.get(key); if (s) return s;
  const n = SYM[p.col % SYM.length], [a, b] = col(p.col), S = 3, M = 60; s = document.createElement('canvas'); s.width = s.height = M * 2 * S;
  const q = s.getContext('2d'); q.scale(S, S); q.translate(M, M); q.lineJoin = q.lineCap = 'round';
  const pt = (r, t) => [Math.cos(t) * r, Math.sin(t) * r], poly = (r1, r2, o = 0) => { q.beginPath(); for (let i = 0; i < n; i++) { const t = o + (i / n) * TAU, u = t + TAU / n, m = t + TAU / n / 2; if (!i) q.moveTo(...pt(r1, t)); q.quadraticCurveTo(...pt(r2, m), ...pt(r1, u)); } q.closePath(); };
  const lv = (k) => G[k] || 0;
  if (lv('lueur')) { const f = q.createRadialGradient(0, 0, 18, 0, 0, 40 + lv('lueur') * 5); f.addColorStop(0, '#fff6c0'); f.addColorStop(1, '#fff6c000'); q.fillStyle = f; q.fillRect(-M, -M, M * 2, M * 2); }
  if (lv('cils')) { q.strokeStyle = a; q.lineWidth = 1.3; for (let i = 0; i < n * 6; i++) { const t = (i / n / 6) * TAU; q.beginPath(); q.moveTo(...pt(22, t)); q.quadraticCurveTo(...pt(29, t + 0.06), ...pt(29 + lv('cils') * 4, t - 0.05)); q.stroke(); } }
  if (lv('aretes')) { q.fillStyle = '#2b1f3d'; for (let i = 0; i < n; i++) { const t = (i / n) * TAU, L = 32 + lv('aretes') * 5; q.beginPath(); q.moveTo(...pt(20, t - 0.16)); q.lineTo(...pt(L, t)); q.lineTo(...pt(20, t + 0.16)); q.fill(); } }
  if (lv('appetit')) { q.fillStyle = '#f2a516'; for (let i = 0; i < n; i++) { const t = ((i + 0.5) / n) * TAU; q.beginPath(); q.arc(...pt(29, t), 1.8 + lv('appetit'), 0, TAU); q.fill(); } }
  poly(27, 17); q.fillStyle = b; q.fill();
  for (let i = 0; i < n; i++) { const t = (i / n) * TAU; q.beginPath(); q.moveTo(0, 0); q.lineTo(...pt(17.5, t - TAU / n / 2)); q.lineTo(...pt(24, t)); q.closePath(); q.fillStyle = a; q.globalAlpha = 0.62; q.fill(); } q.globalAlpha = 1;
  q.strokeStyle = '#2b1f3d'; q.lineWidth = 1.2; for (let i = 0; i < n * 2; i++) { q.beginPath(); q.moveTo(0, 0); q.lineTo(...pt(i % 2 ? 19 : 25, (i / n / 2) * TAU)); q.stroke(); }
  poly(27, 17); q.lineWidth = 2.6; q.stroke();
  if (lv('nacre')) { q.strokeStyle = '#ffffff'; q.lineWidth = 1 + lv('nacre'); poly(23, 14); q.stroke(); }
  if (lv('ressort')) { q.strokeStyle = a; q.lineWidth = 2; q.beginPath(); for (let i = 0; i < 40; i++) { const x = pt(4 + i * 0.32, i * 0.16 * (1 + lv('ressort'))); i ? q.lineTo(...x) : q.moveTo(...x); } q.stroke(); }
  if (lv('echo')) { q.strokeStyle = '#ffffffcc'; q.lineWidth = 1.5; for (let i = 0; i < lv('echo'); i++) { q.setLineDash([5, 5]); q.beginPath(); q.arc(0, 0, 31 + i * 4, 0, TAU); q.stroke(); } q.setLineDash([]); }
  q.fillStyle = lv('seve') ? '#5fae2e' : '#fffbe9'; q.strokeStyle = '#2b1f3d'; q.lineWidth = 2; q.beginPath(); q.arc(0, 0, 6 + lv('seve') * 1.2, 0, TAU); q.fill(); q.stroke();
  s.M = M; sprites.set(key, s); return s;
}
const INK = '#33234d', INK2 = '#59407f', EMB = '#ff7a59';
function foe(e, now) {
  const [id, k, x, y, a, hp, cut, st] = e, F = FOES[k], r = F.r;
  g.save(); g.lineCap = g.lineJoin = 'round';
  if (k === 'r') {
    let b = bodies.get(id); if (!b) bodies.set(id, b = Array.from({ length: SEGS }, (_, i) => [x - Math.cos(a) * i * 25, y - Math.sin(a) * i * 25])); follow(b, x, y);
    g.strokeStyle = cut ? EMB : INK; g.lineWidth = 34; g.beginPath(); g.moveTo(x, y); b.forEach((s) => g.lineTo(s[0], s[1])); g.stroke();
    g.strokeStyle = INK2; g.lineWidth = 24; g.setLineDash([3, 16]); g.stroke(); g.setLineDash([]);
  }
  g.translate(x, y); g.fillStyle = cut ? EMB : INK; g.strokeStyle = INK;
  if (k === 'v') { g.rotate(a); g.lineWidth = 15; g.strokeStyle = cut ? EMB : INK; g.beginPath(); g.arc(-4, 9, 13, -2.7, -0.4); g.stroke(); g.lineWidth = 2; g.beginPath(); g.moveTo(-16, 6); g.quadraticCurveTo(-26, 6 + Math.sin(now / 70 + id) * 9, -36, 6); g.stroke(); }
  if (k === 't') { g.rotate(now / 160 + id); g.beginPath(); for (let i = 0; i < 6; i++) { const t = (i / 6) * TAU; g.lineTo(Math.cos(t) * r * 1.15, Math.sin(t) * r * 1.15); g.lineTo(Math.cos(t + 0.75) * r * 0.62, Math.sin(t + 0.75) * r * 0.62); } g.fill(); g.strokeStyle = EMB; g.lineWidth = 4; g.beginPath(); g.arc(0, 0, r * 0.42, 0, 4.4); g.stroke(); }
  if (k === 'c') {
    g.strokeStyle = '#59407f33'; g.lineWidth = 3; for (let i = 0; i < 3; i++) { const q = 1 - ((now / 1700 + i / 3) % 1); g.globalAlpha = 1 - q * 0.8; g.beginPath(); g.arc(0, 0, r + q * 250, i, i + 4.6); g.stroke(); } g.globalAlpha = 1;
    g.beginPath(); for (let i = 0; i <= 48; i++) { const t = (i / 48) * TAU, q = r * (1 + 0.13 * Math.sin(t * 12 + now / 90)); g.lineTo(Math.cos(t) * q, Math.sin(t) * q); } g.fill(); g.fillStyle = INK2; g.beginPath(); g.arc(0, 0, r * 0.66, 0, TAU); g.fill(); g.fillStyle = '#160d26'; g.beginPath(); g.arc(0, 0, r * 0.4 + Math.sin(now / 200) * 2, 0, TAU); g.fill();
  }
  if (k === 'r') { g.rotate(a); g.beginPath(); g.ellipse(4, 0, r * 1.15, r * 0.95, 0, 0, TAU); g.fill(); g.strokeStyle = EMB; g.lineWidth = 4; g.beginPath(); g.arc(10, 0, 11, -1.1, 1.1); g.stroke(); }
  if (k === 's') { g.rotate(Math.sin(now / 900 + id)); g.strokeStyle = cut ? EMB : INK; g.lineWidth = 4; for (let i = 0; i < 12; i++) { const t = (i / 12) * TAU; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(t) * r * 1.35, Math.sin(t) * r * 1.35); g.stroke(); g.beginPath(); g.arc(Math.cos(t) * r * 1.35, Math.sin(t) * r * 1.35, 4, 0, TAU); g.fill(); } g.beginPath(); g.arc(0, 0, r * 0.8, 0, TAU); g.fill(); g.fillStyle = EMB; g.beginPath(); g.arc(0, 0, r * 0.3, 0, TAU); g.fill(); }
  if (k === 'b') {
    if (st === 1) g.translate(Math.sin(now / 18) * 5, 0);
    g.rotate(a); const w = Math.sin(now / 240);
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const lx = 74 - i * 52, sw = Math.sin(now / 200 + i * 1.6 + s) * 10; g.strokeStyle = INK; g.lineWidth = 36; g.beginPath(); g.moveTo(lx, s * 52); g.lineTo(lx + sw, s * 102); g.stroke(); g.strokeStyle = '#f5e3c0'; g.lineWidth = 4; for (let c = -1; c < 2; c++) { g.beginPath(); g.moveTo(lx + sw + c * 9, s * 116); g.lineTo(lx + sw + c * 11 + 5, s * 130); g.stroke(); } }
    g.fillStyle = cut ? '#7d4a78' : INK2; for (let i = 0; i < 5; i++) { g.beginPath(); g.ellipse(-92 + i * 44, w * 3 * (i % 2 ? 1 : -1), 48, 60 + (i === 2 ? 12 : i % 4 ? 8 : 0), 0, 0, TAU); g.fill(); g.strokeStyle = INK; g.lineWidth = 4; g.stroke(); }
    g.fillStyle = INK; g.beginPath(); g.ellipse(116, 0, 36, 42, 0, 0, TAU); g.fill(); g.fillStyle = st ? EMB : '#160d26'; g.beginPath(); g.arc(144, 0, 13 + (st === 2 ? 6 : 0), 0, TAU); g.fill(); g.strokeStyle = '#f5e3c0'; g.lineWidth = 3; g.stroke();
  }
  g.restore();
  if (hp < 100 && k !== 'v' && k !== 'b') { g.fillStyle = '#2b1f3d44'; g.fillRect(x - 24, y - r - 20, 48, 5); g.fillStyle = EMB; g.fillRect(x - 24, y - r - 20, 0.48 * hp, 5); }
}
const lerp = (a, b, k) => a + (b - a) * k, lerpA = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
function interp() {
  if (!buf.length) return null;
  const t = (performance.now() + off - delay) / 1000; let j = buf.length - 1; while (j > 0 && buf[j].t > t) j--;
  const p = buf[j], q = buf[j + 1]; if (!q) return p; // en retard : on garde le dernier état connu
  const k = clamp((t - p.t) / (q.t - p.t), 0, 1), P = new Map(p.p.map((v) => [v[0], v])), E = new Map(p.e.map((v) => [v[0], v])), S = new Map(p.s.map((v) => [v[0], v]));
  const near = (a, b, i) => Math.hypot(a[i] - b[i], a[i + 1] - b[i + 1]) < 300;
  return { ...q, p: q.p.map((v) => { const o = P.get(v[0]); if (!o || !near(o, v, 1)) return v; const c = [...v]; c[1] = lerp(o[1], v[1], k); c[2] = lerp(o[2], v[2], k); return c; }),
    e: q.e.map((v) => { const o = E.get(v[0]); if (!o) return v; const c = [...v]; c[2] = lerp(o[2], v[2], k); c[3] = lerp(o[3], v[3], k); c[4] = lerpA(o[4], v[4], k); return c; }),
    s: q.s.map((v) => { const o = S.get(v[0]); return o ? [v[0], lerp(o[1], v[1], k), lerp(o[2], v[2], k)] : v; }) };
}
const txt = (el, t) => { if (el.textContent !== t) el.textContent = t; };
let fr = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = clamp((now - fr) / 1000, 0, 0.05); fr = now;
  if (role === 'guest') {
    const i = input(), s = i.x + ',' + i.y, slow = [...room.conns][0]?.tr === 'ably';
    if ((s !== sent && now - sentAt > (slow ? 110 : 45)) || now - sentAt > (slow ? 1500 : 500)) { up({ k: 'i', ...i, d: dashes }); sent = s; sentAt = now; }
    if (now - lastSnap > 1800 && lastSnap) { if (!note) note = 'L’hôte ne répond plus…'; } else if (note.startsWith('L’hôte ne')) note = '';
    if (now - lastSnap > (slow ? 11000 : 3500) && buf.length) { const k = [...room.conns][0]; lastSnap = now; if (k) room.end(k); }
  }
  const nv = interp(); if (nv) view = nv;
  const R = LEVELS[view?.lv ?? 0].R;
  if (pred && view) {
    pred.g = myG(); pred.cd = Math.max(0, pred.cd - dt);
    if (view.ph === 'play' && !pred.down) move(pred, input(), dt, R);
    const pull = Math.min(1, dt * (role === 'host' ? 14 : delay > 200 ? 2.5 : 4)) * (pred.dash > 0 && role !== 'host' ? 0.2 : 1);
    pred.x += (pred.sx - pred.x) * pull; pred.y += (pred.sy - pred.y) * pull;
  }
  draw(now, dt, R);
}
function draw(now, dt, R) {
  g.setTransform(D, 0, 0, D, 0, 0);
  if (pred) { cam.x += (pred.x - cam.x) * Math.min(1, dt * 9); cam.y += (pred.y - cam.y) * Math.min(1, dt * 9); if (Math.hypot(cam.x - pred.x, cam.y - pred.y) > 500) { cam.x = pred.x; cam.y = pred.y; } }
  shake = Math.max(0, shake - dt); const sx = shake ? (Math.random() - 0.5) * shake * 30 : 0, sy = shake ? (Math.random() - 0.5) * shake * 30 : 0;
  g.fillStyle = '#1f4a34'; g.fillRect(0, 0, W, H);
  g.translate(W / 2 + sx, H / 2 + sy); g.scale(Z, Z); g.translate(-cam.x, -cam.y);
  const vw = W / Z / 2 + 60, vh = H / Z / 2 + 60, on = (x, y, r = 0) => Math.abs(x - cam.x) < vw + r && Math.abs(y - cam.y) < vh + r;
  if (Math.abs(cam.x) + vw > R * 0.7 || Math.abs(cam.y) + vh > R * 0.7) { const s = 700; for (let x = Math.floor((cam.x - vw) / s) * s; x < cam.x + vw; x += s) for (let y = Math.floor((cam.y - vh) / s) * s; y < cam.y + vh; y += s) g.drawImage(leaf, x, y, s + 1, s + 1); }
  if (dropR !== R) makeDrop(R);
  g.fillStyle = '#0d2a1c66'; g.beginPath(); g.arc(18, 26, R + 14, 0, TAU); g.fill();
  g.drawImage(drop, -R - 6, -R - 6, R * 2 + 12, R * 2 + 12);
  const ps = view?.p || [], info = new Map((ros?.ps || []).map((p) => [p.id, p]));
  for (const p of ps) if (p[0] === me && pred) { p[1] = pred.x; p[2] = pred.y; }
  for (const f of food.values()) {
    f.x += (f.tx - f.x) * Math.min(1, dt * 10); f.y += (f.ty - f.y) * Math.min(1, dt * 10);
    if (!on(f.x, f.y)) continue;
    const r = (f.v > 1 ? 8.5 : 6) * clamp((now - f.b) / 250, 0, 1); g.fillStyle = '#a85f05'; g.beginPath(); g.arc(f.x, f.y, r + 1.6, 0, TAU); g.fill(); g.fillStyle = f.v > 1 ? '#ffcf4d' : '#f2a516'; g.beginPath(); g.arc(f.x, f.y, r, 0, TAU); g.fill(); g.fillStyle = '#fff3c4'; g.beginPath(); g.arc(f.x - r * 0.3, f.y - r * 0.3, r * 0.35, 0, TAU); g.fill();
  }
  // fils
  const objs = ps.map((p) => ({ id: p[0], x: p[1], y: p[2], down: p[6], g: info.get(p[0])?.g || {}, c: col(info.get(p[0])?.col || 0) }));
  g.lineCap = 'round';
  for (const [a, b] of links(objs)) {
    const w = 3.5 + ((a.g.soie || 0) + (b.g.soie || 0)) * 0.9, dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1, o = Math.sin(now / 230) * 7;
    const path = () => { g.beginPath(); g.moveTo(a.x, a.y); g.quadraticCurveTo(a.x + dx / 2 - (dy / l) * o, a.y + dy / 2 + (dx / l) * o, b.x, b.y); g.stroke(); };
    const q = g.createLinearGradient(a.x, a.y, b.x, b.y); q.addColorStop(0, a.c[0]); q.addColorStop(1, b.c[0]);
    g.strokeStyle = q; g.lineWidth = w + 3; path(); g.strokeStyle = '#fffbe9'; g.lineWidth = w * 0.45; path();
  }
  for (const e of view?.e || []) if (on(e[2], e[3], 260)) {
    if (e[1] === 'b' && e[7] === 1) { g.strokeStyle = '#ff7a5966'; g.lineWidth = 150; const t = ps.filter((p) => !p[6]).sort((a, b) => Math.hypot(a[1] - e[2], a[2] - e[3]) - Math.hypot(b[1] - e[2], b[2] - e[3]))[0]; if (t) { const a = Math.atan2(t[2] - e[3], t[1] - e[2]); g.beginPath(); g.moveTo(e[2], e[3]); g.lineTo(e[2] + Math.cos(a) * 480, e[3] + Math.sin(a) * 480); g.stroke(); } }
    foe(e, now);
  }
  if (view && bodies.size > 12) { const ids = new Set(view.e.map((e) => e[0])); for (const id of bodies.keys()) if (!ids.has(id)) bodies.delete(id); }
  for (const s of view?.s || []) { g.fillStyle = INK; g.beginPath(); g.arc(s[1], s[2], 9, 0, TAU); g.fill(); g.fillStyle = EMB; g.beginPath(); g.arc(s[1], s[2], 4.5, 0, TAU); g.fill(); }
  // rosaces
  for (const p of ps) {
    const I = info.get(p[0]) || { col: 0, g: {}, name: '' }, [, x, y, vx, , hp, dn, rev, da, inv] = p, s = rosace(I), c = col(I.col);
    if (!on(x, y)) continue;
    I.rot = (I.rot || 0) + dt * (0.5 + vx * 0.006 + (da ? 14 : 0));
    g.save(); g.translate(x, y);
    if (dn) g.globalAlpha = 0.4; else if (inv && Math.floor(now / 90) % 2) g.globalAlpha = 0.55;
    g.rotate(I.rot); g.drawImage(s, -s.M, -s.M, s.M * 2, s.M * 2); g.restore();
    const arc = (r, f, k, w) => { g.strokeStyle = k; g.lineWidth = w; g.beginPath(); g.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + TAU * clamp(f, 0, 1)); g.stroke(); };
    if (dn) { g.setLineDash([6, 8]); arc(85, 1, c[0], 3); g.setLineDash([]); arc(40, rev / 100, c[0], 7); }
    else { const f = hp / maxHp(I); arc(44, 1, '#2b1f3d22', 4); arc(44, f, f < 0.35 ? '#e03131' : c[0], 4); }
    if (p[0] === me && !dn && pred?.cd > 0) arc(51, 1 - pred.cd / dashCd(I), '#2b1f3d88', 3);
    if (p[0] !== me) { g.fillStyle = '#2b1f3d'; const fs = Math.max(16, 13 / Z); g.font = `700 ${fs}px Figtree, system-ui, sans-serif`; g.textAlign = 'center'; g.fillText(I.name, x, y + 52 + fs); }
  }
  fxs = fxs.filter((f) => (f.l -= dt) > 0);
  for (const f of fxs) { const k = f.l / f.m; if (f.k === 'p') { f.x += f.vx * dt; f.y += f.vy * dt; f.vx *= 0.96; f.vy *= 0.96; g.globalAlpha = k; g.fillStyle = f.c; g.beginPath(); g.arc(f.x, f.y, f.r * k, 0, TAU); g.fill(); } else if (f.k === 'o') { g.globalAlpha = k; g.strokeStyle = f.c; g.lineWidth = 6 * k + 1; g.beginPath(); g.arc(f.x, f.y, f.r * (1 - k * k), 0, TAU); g.stroke(); } } g.globalAlpha = 1;
  // repères vers ce qui est hors champ
  g.setTransform(D, 0, 0, D, 0, 0);
  const mark = (x, y, c, t) => { const dx = (x - cam.x) * Z, dy = (y - cam.y) * Z, mx = W / 2 - 34, my = H / 2 - 96; if (Math.abs(dx) < W / 2 && Math.abs(dy) < H / 2) return; const k = Math.min(mx / Math.abs(dx || 1), my / Math.abs(dy || 1)), px = W / 2 + dx * k, py = H / 2 + dy * k; g.save(); g.translate(px, py); g.rotate(Math.atan2(dy, dx)); g.fillStyle = c; g.strokeStyle = '#fbf6e6'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(17, 0); g.lineTo(-9, 11); g.lineTo(-9, -11); g.closePath(); g.stroke(); g.fill(); g.restore(); if (t) { g.font = '700 13px Figtree, system-ui, sans-serif'; g.textAlign = 'center'; g.lineWidth = 4; g.strokeText(t, px, py - 17); g.fillStyle = '#2b1f3d'; g.fillText(t, px, py - 17); } };
  if (role !== 'off') {
    for (const p of ps) if (p[0] !== me) { const I = info.get(p[0]); mark(p[1], p[2], p[6] ? '#e03131' : col(I?.col || 0)[0], p[6] ? 'à terre' : ''); }
    for (const f of fxs) if (f.k === 'm') mark(f.x, f.y, colOf(f.id)[0], 'ici !');
    for (const e of view?.e || []) if (e[1] === 'b') mark(e[2], e[3], INK, 'Tardigrade');
  }
  if (stick.id !== null) { g.fillStyle = '#2b1f3d22'; g.beginPath(); g.arc(stick.ox, stick.oy, 56, 0, TAU); g.fill(); g.fillStyle = '#2b1f3d88'; g.beginPath(); g.arc(stick.ox + stick.x * 56, stick.oy + stick.y * 56, 24, 0, TAU); g.fill(); }
  hud(now);
}
function hud(now) {
  if ($('net').dataset.t !== note) { $('net').dataset.t = note; $('net').replaceChildren(); if (note) { const s = document.createElement('span'); s.textContent = note; $('net').append(s); } }
  if (role === 'off') { txt($('msg'), ''); return; }
  if (!view || !ros) { txt($('msg'), ''); return; }
  const L = LEVELS[view.lv], b = view.e.find((e) => e[1] === 'b');
  txt($('ln'), L.boss ? L.name : `${view.lv + 1}. ${L.name}`);
  txt($('num'), L.boss ? (b ? b[5] + ' %' : '') : `${Math.min(view.g, target)} / ${target}`);
  $('fill').style.width = (L.boss ? b?.[5] || 0 : Math.min(100, (view.g / target) * 100)) + '%'; $('fill').style.background = L.boss ? 'var(--rose)' : '';
  $('bDash').classList.toggle('off', !!(pred?.cd > 0));
  let m = now < flashTill ? flashMsg : '';
  if (view.ph === 'win') m = 'Le Tardigrade s’endort. La fleur s’ouvre ! ' + (view.pt > 2 ? (touch ? 'Touche l’eau pour rejouer' : 'Clique dans l’eau pour rejouer') : '');
  else if (view.ph === 'pick' && !ros.ps.find((p) => p.id === me)?.offer) { const w = ros.ps.filter((p) => p.offer).map((p) => p.name); m = w.length ? 'On attend ' + w.join(', ') : 'La goutte change…'; }
  else if (view.lv === 0 && view.g < 6 && !m && view.t < 14) m = 'Tends le fil entre vous et balaie le pollen';
  txt($('msg'), m);
}
// Décor animé derrière le menu.
function demo() { const d = new Game(); d.join('a', ''); d.join('b', ''); d.join('c', ''); d.ps.forEach((p, i) => { p.x = Math.cos(i * 2.1 + 0.5) * 150; p.y = Math.sin(i * 2.1 + 0.5) * 150; p.inv = 0; }); ros = d.roster(); view = d.snap(); buf = []; food = new Map(d.foodList().map(([id, x, y, v]) => [id, { x, y, tx: x, ty: y, v, b: 0 }])); cam.x = cam.y = 0; }
demo(); requestAnimationFrame(frame);
if (qs.has('debug')) window.__r = { get game() { return game; }, get role() { return role; }, get view() { return view; }, get ros() { return ros; }, get room() { return room; }, get note() { return note; }, get food() { return food; }, get pred() { return pred; }, set hold(v) { v ? down.add(v) : down.clear(); } };
