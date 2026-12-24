// Rosée : salle, commandes, affichage. L'hôte simule ; tout le monde dessine à partir des mêmes instantanés.
import { Game, BIOMES, LAIR, ROCKS, R, FOES, ORGANS, SLOTS, SLOT_NAMES, SYM, SEGS, DT, SCALE, GROW, TAU, biomeAt, seeded, move, startDash, links, follow, maxHp, dashCd } from './sim.js?v=2';
import { Room } from './net.js?v=2';

const $ = (id) => document.getElementById(id), qs = new URLSearchParams(location.search);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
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
  const s = buf.at(-1), save = ros && { tier: ros.tier, given: ros.given, cycle: ros.cycle, gauge: s?.g || 0, buds: s ? s.b.map((b) => b === 100) : ros.buds,
    ps: ros.ps.map((p) => { const q = s?.p.find((o) => o[0] === p.id); return q ? { ...p, x: q[1], y: q[2], score: q[15] } : p; }).concat(ros.gone) };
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
  else if (m.k === 'put') game.put(p.id, String(m.f), String(m.t));
  else if (m.k === 'lab') p.want = !!m.o;
  else if (m.k === 'ping') game.ev.push(['p', Math.round(p.x), Math.round(p.y), p.id]);
}
function fromHost(m) {
  if (m.k === 'full') { gen++; room.close(); room = null; quit(); note = 'Cette salle est complète (8 joueurs).'; return; }
  if (m.r) setRoster(m.r);
  if (m.s) receive(m.s, m.ev || [], m.f);
}
function setRoster(r) { ros = r; target = r.target; for (const p of r.ps) p.org ||= []; showLab(); }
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
    if (!pred || Math.hypot(pred.x - mine[1], pred.y - mine[2]) > 260) pred = { x: mine[1], y: mine[2], vx: 0, vy: 0, dash: 0, cd: mine[10], a: mine[11] };
    pred.sx = mine[1]; pred.sy = mine[2]; pred.down = mine[6]; pred.sa = mine[11]; pred.closed = mine[12];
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
  const s = game.snap(me), r = game.roster(); r.host = me;
  if (!ros || ros.v !== r.v) setRoster(r);
  receive(s, ev, game.foodList(me));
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
    const m = { s: game.snap(k.pid), ev: q.splice(0) };
    k.c = (k.c || 0) + 1;
    if (k.full || k.c % 4 === 0) m.f = game.foodList(k.pid);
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
  if (!$('pause').hidden || !$('lab').hidden) return { x, y };
  for (const c of down) if (KEY[c]) { x += KEY[c][0]; y += KEY[c][1]; }
  if (stick.id !== null) { x = stick.x; y = stick.y; } else if (mouse.on) {
    const dx = mouse.x - W / 2, dy = mouse.y - H / 2, l = Math.hypot(dx, dy) || 1, k = clamp((l - 12) / 60, 0, 1); x = (dx / l) * k; y = (dy / l) * k;
  }
  const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
  return { x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100 };
}
const up = (m) => { const k = room && [...room.conns][0]; if (k) room.send(k, m); };
function doDash() {
  if (!playing() || !pred || pred.down || pred.closed || !$('lab').hidden || pred.cd > 0) return;
  dashes++;
  if (role === 'host') { const p = game.ps.find((q) => q.id === me); p.inp = input(); game.dash(me); }
  else { up({ k: 'i', ...input(), d: dashes }); }
  startDash(Object.assign(pred, { org: mine()?.org }), input());
}
function doPing() { if (!playing()) return; if (role === 'host') { const p = game.ps.find((q) => q.id === me); game.ev.push(['p', Math.round(p.x), Math.round(p.y), me]); } else up({ k: 'ping' }); }
const mine = () => ros?.ps.find((p) => p.id === me);
addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT' || !playing()) return;
  if (KEY[e.code]) { down.add(e.code); e.preventDefault(); }
  if (e.repeat) return;
  if (e.code === 'Space' && e.target.tagName !== 'BUTTON') { e.preventDefault(); doDash(); }
  if (e.code === 'KeyE') doPing();
  if (e.code === 'KeyG') lab($('lab').hidden);
  if (e.code === 'KeyM') $('map').classList.toggle('big');
  if (e.code === 'Escape') !$('lab').hidden ? lab(false) : $('pause').hidden ? openPause() : closePause();
});
addEventListener('keyup', (e) => down.delete(e.code));
const letGo = () => { down.clear(); stick.id = null; stick.x = stick.y = 0; mouse.on = false; };
addEventListener('blur', letGo);
const cv = $('c'), g = cv.getContext('2d');
cv.addEventListener('pointerdown', (e) => {
  audio(); if (!playing()) return;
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
$('how').textContent = touch ? 'Glisse le doigt pour nager. Élan : foncer sans être blessé. Reste près d’une alliée à terre pour la ranimer.'
  : 'ZQSD, flèches ou souris maintenue pour nager. Espace : élan. G : atelier. M : carte. E : signaler. Reste près d’une alliée à terre pour la ranimer.';
const hashCode = () => Mots.lire(location.hash) || (/^#([a-z0-9]{4,12})$/.exec(location.hash) || [])[1];
if (hashCode()) $('play').textContent = 'Rejoindre la partie';
$('play').onclick = () => {
  audio(); myName = clean($('name').value) || 'Rosace ' + (10 + (parseInt(me.slice(0, 4), 36) || 0) % 90); store.set(localStorage, 'rosee.nom', clean($('name').value));
  $('menu').hidden = true; $('top').hidden = false; $('map').hidden = $('bLab').hidden = false; $('pad').hidden = !touch; $('play').blur(); reset();
  if (hashCode()) { note = 'Connexion à la salle…'; role = 'wait'; enter(hashCode()); } else hostRoom(Mots.code());
};
$('name').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('play').click(); });
function quit() {
  gen++; room?.close(); room = null; game = null; role = 'off'; note = ''; reset(); letGo(); demo();
  history.replaceState(null, '', location.pathname + location.search); $('play').textContent = 'Jouer';
  $('menu').hidden = false; $('pause').hidden = $('top').hidden = $('pad').hidden = $('lab').hidden = $('map').hidden = $('bLab').hidden = true;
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
$('map').onclick = () => { $('map').classList.toggle('big'); $('map').blur(); };

// ---------- atelier : choisir un organe, puis le poser autour de la rosace ----------
let hold = null, labKey = '';
const act = (m) => { if (role !== 'host') return up(m); if (m.k === 'pick') game.pick(me, m.i); if (m.k === 'put') game.put(me, m.f, m.t); if (m.k === 'lab') { const p = game.get(me); if (p) p.want = m.o; } };
function lab(o) { if (!playing() || (o && !mine())) return; $('lab').hidden = !o; hold = null; labKey = ''; letGo(); act({ k: 'lab', o }); showLab(); if (!o) document.activeElement?.blur?.(); }
$('bLab').onclick = () => lab(true); $('labok').onclick = () => lab(false);
$('lab').addEventListener('pointerdown', (e) => { if (e.target === $('lab')) lab(false); });
const wheel = Array.from({ length: SLOTS }, (_, i) => {
  const b = document.createElement('button'), a = (i / SLOTS) * TAU - Math.PI / 2; b.style.left = 50 + Math.cos(a) * 38 + '%'; b.style.top = 50 + Math.sin(a) * 38 + '%';
  b.onclick = () => {
    const p = mine(); if (!p) return;
    if (hold) { if (hold !== 's' + i) { act({ k: 'put', f: hold, t: 's' + i }); tone(520, 780, 0.18, 'triangle', 0.14); } hold = null; } else if (p.org[i]) hold = 's' + i;
    labKey = ''; showLab();
  };
  $('wheel').append(b); return b;
});
function chip(k, on, click, sub) {
  const b = document.createElement('button'), c = document.createElement('canvas'), t = document.createElement('span'); b.className = 'org' + (on ? ' sel' : ''); c.width = c.height = 80;
  const q = c.getContext('2d'); q.translate(18, 40); q.scale(1.5, 1.5); organ(q, k, col(mine().col), 0); t.textContent = ORGANS[k].n + (sub || ''); b.append(c, t); b.onclick = click; return b;
}
function showLab() {
  const p = mine(); if (!p) return;
  const n = (p.offer ? p.picks : 0) + p.bag.length;
  $('bLab').textContent = n ? `Atelier (${n})` : 'Atelier'; $('bLab').classList.toggle('new', n > 0);
  if ($('lab').hidden) return;
  const k = JSON.stringify([p.org, p.bag, p.offer, p.picks, hold]); if (k === labKey) return; labKey = k;
  if (hold?.[0] === 'b' && !p.bag[+hold.slice(1)]) hold = null;
  const held = hold && (hold[0] === 's' ? p.org : p.bag)[+hold.slice(1)];
  $('offbox').hidden = !p.offer; $('oh').textContent = p.picks > 1 ? `Choisis un organe (encore ${p.picks})` : 'Choisis un organe';
  $('offers').replaceChildren(...(p.offer || []).map((o, i) => { const b = chip(o, false, () => { act({ k: 'pick', i }); hold = 'b' + p.bag.length; if (role !== 'host') { p.bag = [...p.bag, o]; p.offer = null; } labKey = ''; tone(660, 990, 0.25, 'triangle', 0.14); showLab(); }); b.onpointerenter = b.onfocus = () => tell(o); return b; }));
  $('bag').replaceChildren(...p.bag.map((o, i) => chip(o, hold === 'b' + i, () => { hold = hold === 'b' + i ? null : 'b' + i; labKey = ''; showLab(); })));
  if (hold?.[0] === 's') { const b = document.createElement('button'); b.className = 'org'; b.style.paddingLeft = '12px'; b.textContent = 'Ranger ici'; b.onclick = () => { act({ k: 'put', f: hold, t: 'b0' }); hold = null; labKey = ''; showLab(); }; $('bag').append(b); } else if (!p.bag.length) { const e = document.createElement('span'); e.className = 'small'; e.textContent = 'Vide. Récolte du pollen pour gagner des organes.'; $('bag').append(e); }
  $('wheel').classList.toggle('hold', !!held);
  wheel.forEach((b, i) => { b.className = (p.org[i] ? 'full' : '') + (hold === 's' + i ? ' sel' : ''); b.setAttribute('aria-label', SLOT_NAMES[i] + ' : ' + (p.org[i] ? ORGANS[p.org[i]].n : 'libre')); });
  tell(held, held ? ' Touche un emplacement pour le poser.' : '');
}
function tell(k, more = '') {
  $('info').replaceChildren(); if (!k) { $('info').textContent = 'Le haut de la roue est l’avant de ta rosace. Touche un organe pour le déplacer.'; return; }
  const b = document.createElement('b'); b.textContent = ORGANS[k].n + '. '; $('info').append(b, ORGANS[k].d + ' ' + ORGANS[k].w + more);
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
  else if (k === 'd') { say(a === me ? 'À terre ! Une alliée peut encore te ranimer.' : nameOf(a) + ' est à terre'); tone(330, 110, 0.6, 'triangle', 0.16); }
  else if (k === 'r') { ring(x, y, 110, colOf(a)[0], 0.8); tone(440, 880, 0.35, 'triangle', 0.14); }
  else if (k === 'a') { pop(x, y, 7, colOf(a)[1], 90); if (a === me) tone(300, 620, 0.14, 'sine', 0.1); }
  else if (k === 'e') ring(x, y, a, '#ffffff', 0.45);
  else if (k === 'p') { for (let i = 0; i < 3; i++) ring(x, y, 90 + i * 60, colOf(a)[0], 0.9 + i * 0.3); fxs.push({ k: 'm', x, y, id: a, l: 4, m: 4 }); tone(784, 784, 0.12, 'sine', 0.14); tone(1047, 1047, 0.18, 'sine', 0.14, 0.13); }
  else if (k === 'n') { pop(x, y, 12, '#5fae2e', 130); if (near) tone(260, 520, 0.12, 'sine', 0.13); }
  else if (k === 'u') { ring(x, y, 160, colOf(a)[0], 1); if (a === me) { say(['', 'Tu grandis !', 'Tu grandis : les toupies sont à ta taille', 'Taille maximale : cloches et semeurs au menu'][view?.p.find((p) => p[0] === me)?.[14] + 1] || 'Tu grandis !'); [392, 523, 659].forEach((f, i) => tone(f, f, 0.3, 'triangle', 0.13, i * 0.08)); } }
  else if (k === 'x') { pop(x, y, 26, colOf(a)[0], 240); if (a === me) say('Tu es morte. Un organe est resté sur place, va le reprendre !', 4200); else say(nameOf(a) + ' est morte'); tone(260, 60, 0.8, 'triangle', 0.17); }
  else if (k === 'i') { if (a === me) say('Organe récupéré : repose-le dans l’atelier'); tone(523, 784, 0.25, 'triangle', 0.14); }
  else if (k === 'o') { for (let i = 0; i < 4; i++) ring(x, y, 200 + i * 130, '#e8590c', 1 + i * 0.3); say('Un bourgeon s’ouvre : tu renaîtras ici, et chacune gagne un organe', 4200); [523, 659, 784, 1047].forEach((f, i) => tone(f, f, 0.4, 'triangle', 0.12, i * 0.1)); }
  else if (k === 'w1') setTimeout(() => say('Les quatre bourgeons sont ouverts. Le Tardigrade s’éveille au Nid…', 5000), 4300);
  else if (k === 'y') say('Les bourgeons se referment. La mare devient plus dangereuse…', 5000);
  else if (k === 'b') { shake = Math.max(shake, 0.15); tone(90, 60, 0.6, 'sawtooth', 0.09); }
  else if (k === 'g') say('Nouvel organe ! Ouvre l’atelier' + (touch ? '' : ' (G)'), 3000), [523, 659, 784, 1047].forEach((f, i) => tone(f, f, 0.4, 'triangle', 0.12, i * 0.1));
  else if (k === 'w') { say('Le Tardigrade se rendort. La mare est à vous !', 7000); [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, f, 0.6, 'triangle', 0.13, i * 0.14)); for (let i = 0; i < 6; i++) pop(pred?.x || 0, pred?.y || 0, 30, COL[i][0], 420); }
}

// ---------- dessin ----------
let W, H, D, Z, leaf;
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
// Fond de la mare : couleurs des régions fondues entre elles, dessinées une fois en basse définition.
const RGB = BIOMES.map((b) => [1, 3, 5].map((i) => parseInt(b.col.slice(i, i + 2), 16)));
const pond = (() => {
  const n = 256, c = document.createElement('canvas'); c.width = c.height = n; const q = c.getContext('2d'), im = q.createImageData(n, n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = ((i + 0.5) / n * 2 - 1) * R, y = ((j + 0.5) / n * 2 - 1) * R; let s = 0; const o = [0, 0, 0];
    BIOMES.forEach((b, k) => { const d = Math.hypot(x - b.x, y - b.y) * (k ? 1 : 1.9) + 150 * Math.sin(x / 330 + k) * Math.cos(y / 290), w = 1 / Math.max(120, d) ** 7; s += w; for (let m = 0; m < 3; m++) o[m] += RGB[k][m] * w; });
    const e = Math.hypot(x, y) / R, f = e > 0.9 ? 1 - (e - 0.9) * 3.2 : 1; for (let m = 0; m < 3; m++) im.data[(j * n + i) * 4 + m] = o[m] / s * f; im.data[(j * n + i) * 4 + 3] = 255;
  }
  q.putImageData(im, 0, 0); return c;
})();
const DECOR = (() => { const r = seeded(5), out = []; for (let i = 0; i < 1500; i++) { const a = r() * TAU, d = Math.sqrt(r()) * (R - 80), x = Math.cos(a) * d, y = Math.sin(a) * d; out.push({ x, y, b: biomeAt(x, y), s: 0.6 + r() * 0.9, a: r() * TAU, v: r() }); } return out; })();
const dot = (x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); };
function decor(o, now) {
  g.save(); g.translate(o.x, o.y); g.rotate(o.a); g.scale(o.s, o.s); g.lineCap = 'round';
  if (o.b === 0) { g.strokeStyle = '#dccf8f66'; g.lineWidth = 5; g.beginPath(); g.arc(0, 0, 60, 0, 2.2); g.stroke(); g.beginPath(); g.arc(0, 0, 85, 0.4, 1.9); g.stroke(); } else if (o.b === 1) { g.fillStyle = '#8fb95a66'; for (let i = 0; i < 6; i++) dot(Math.cos(i * 1.05) * 26, Math.sin(i * 1.05) * 26, 13 + (i % 3) * 5); g.fillStyle = '#a9cd7488'; dot(0, 0, 18); } else if (o.b === 2) { g.strokeStyle = '#b9854f55'; g.lineWidth = 20; g.beginPath(); g.moveTo(-150, 0); g.bezierCurveTo(-60, -70, 40, 70, 150, -10); g.stroke(); g.lineWidth = 9; g.beginPath(); g.moveTo(-10, 0); g.quadraticCurveTo(30, 60, 20, 110); g.stroke(); } else if (o.b === 3) { for (let i = 0; i < 4; i++) { g.fillStyle = '#5fa8a455'; dot(i * 34 - 50, (i % 2) * 34, 17); g.fillStyle = '#d6f1ef88'; dot(i * 34 - 50, (i % 2) * 34, 8); } } else if (o.b === 4) { g.strokeStyle = '#7f73b84d'; g.lineWidth = 4; const t = (now / 2600 + o.v) % 1; for (const k of [t, (t + 0.5) % 1]) { g.globalAlpha = 1 - k; g.beginPath(); g.arc(0, 0, 14 + k * 80, 0, TAU); g.stroke(); } } else { g.strokeStyle = '#a95f6a55'; g.lineWidth = 6; for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(-45, i * 22 - 22); g.lineTo(45, i * 22 - 30); g.stroke(); } }
  g.restore();
}
function rock(k) {
  g.save(); g.translate(k.x, k.y); g.rotate(k.s * 6);
  const p = (r) => { g.beginPath(); for (let i = 0; i < 9; i++) { const t = (i / 9) * TAU, u = r * (0.97 + 0.07 * Math.sin(i * 2.4 + k.s * 9)), m = t + TAU / 18; i ? 0 : g.moveTo(Math.cos(t) * u, Math.sin(t) * u); g.quadraticCurveTo(Math.cos(m) * u * 1.08, Math.sin(m) * u * 1.08, Math.cos(t + TAU / 9) * r * (0.97 + 0.07 * Math.sin(((i + 1) % 9) * 2.4 + k.s * 9)), Math.sin(t + TAU / 9) * r * (0.97 + 0.07 * Math.sin(((i + 1) % 9) * 2.4 + k.s * 9))); } g.closePath(); g.fill(); };
  g.fillStyle = '#4a5a5299'; g.translate(6, 9); p(k.r + 3); g.translate(-6, -9); g.fillStyle = '#87968c'; p(k.r); g.fillStyle = '#a3b0a5'; g.translate(-k.r * 0.08, -k.r * 0.08); p(k.r * 0.78); g.strokeStyle = '#87968c'; g.lineWidth = 4; g.beginPath(); g.arc(0, 0, k.r * 0.45, 0.3, 2.4); g.stroke(); g.restore();
}
function bud(b, pr, now) {
  const open = pr === 100, k = open ? 1 : 0.25 + pr / 250; g.save(); g.translate(b.x, b.y);
  if (!open) { g.strokeStyle = '#2b1f3d55'; g.lineWidth = 4; g.setLineDash([16, 14]); g.beginPath(); g.arc(0, 0, 230, 0, TAU); g.stroke(); g.setLineDash([]); if (pr) { g.strokeStyle = '#e8590c'; g.lineWidth = 12; g.beginPath(); g.arc(0, 0, 230, -Math.PI / 2, -Math.PI / 2 + TAU * pr / 100); g.stroke(); } }
  g.strokeStyle = '#7a2e0e'; g.lineWidth = 3; g.rotate(Math.sin(now / 1400) * 0.05);
  for (let l = 0; l < 2; l++) for (let i = 0; i < 8; i++) { g.save(); g.rotate((i + l / 2) / 8 * TAU); g.fillStyle = l ? '#ffa94d' : '#e8590c'; g.beginPath(); const L = (l ? 80 : 125) * (0.45 + 0.55 * k), w = 34 * k + 6; g.moveTo(0, 0); g.bezierCurveTo(L * 0.4, -w, L * 0.85, -w, L, 0); g.bezierCurveTo(L * 0.85, w, L * 0.4, w, 0, 0); g.fill(); g.stroke(); g.restore(); }
  g.fillStyle = '#ffe066'; g.beginPath(); g.arc(0, 0, 14 + 12 * k, 0, TAU); g.fill(); g.stroke(); g.restore();
}
// Corps de verre : la symétrie et la teinte viennent du joueur. L'avant (vers +x) porte un pétale clair.
function rosace(p) {
  const key = p.col; let s = sprites.get(key); if (s) return s;
  const n = SYM[p.col % SYM.length], [a, b] = col(p.col), S = 4, M = 34; s = document.createElement('canvas'); s.width = s.height = M * 2 * S;
  const q = s.getContext('2d'); q.scale(S, S); q.translate(M, M); q.lineJoin = q.lineCap = 'round';
  const pt = (r, t) => [Math.cos(t) * r, Math.sin(t) * r], poly = (r1, r2) => { q.beginPath(); for (let i = 0; i < n; i++) { const t = (i / n) * TAU, u = t + TAU / n, m = t + TAU / n / 2; if (!i) q.moveTo(...pt(r1, t)); q.quadraticCurveTo(...pt(r2, m), ...pt(r1, u)); } q.closePath(); };
  poly(27, 17); q.fillStyle = b; q.fill();
  for (let i = 0; i < n; i++) { const t = (i / n) * TAU; q.beginPath(); q.moveTo(0, 0); q.lineTo(...pt(17.5, t - TAU / n / 2)); q.lineTo(...pt(24, t)); q.closePath(); q.fillStyle = a; q.globalAlpha = 0.62; q.fill(); } q.globalAlpha = 1;
  q.strokeStyle = '#2b1f3d'; q.lineWidth = 1.2; for (let i = 0; i < n * 2; i++) { q.beginPath(); q.moveTo(0, 0); q.lineTo(...pt(i % 2 ? 19 : 25, (i / n / 2) * TAU)); q.stroke(); }
  poly(27, 17); q.lineWidth = 2.6; q.stroke();
  q.fillStyle = '#fffbe9'; q.lineWidth = 1.8; q.beginPath(); q.moveTo(9, 0); q.quadraticCurveTo(17, -7, 24, 0); q.quadraticCurveTo(17, 7, 9, 0); q.fill(); q.stroke();
  q.beginPath(); q.arc(0, 0, 6, 0, TAU); q.fill(); q.lineWidth = 2; q.stroke();
  s.M = M; sprites.set(key, s); return s;
}
// Un organe, racine à l'origine, tourné vers +x.
function organ(q, k, c, now) {
  q.save(); q.lineJoin = q.lineCap = 'round'; q.strokeStyle = '#2b1f3d'; q.lineWidth = 2; const P = (f, fill) => { q.beginPath(); f(); if (fill) { q.fillStyle = fill; q.fill(); } q.stroke(); };
  if (k === 'epine') { P(() => { q.moveTo(-3, -7); q.lineTo(26, 0); q.lineTo(-3, 7); q.closePath(); }, '#2b1f3d'); q.strokeStyle = '#ff7a59'; q.lineWidth = 3; q.beginPath(); q.moveTo(17, 0); q.lineTo(25, 0); q.stroke(); }
  if (k === 'voile') { const w = Math.sin(now / 130) * 0.22; q.rotate(w); P(() => { q.moveTo(-3, 0); q.quadraticCurveTo(12, -17, 27, -14); q.quadraticCurveTo(21, 0, 27, 14); q.quadraticCurveTo(12, 17, -3, 0); }, c[1]); q.lineWidth = 1.3; q.strokeStyle = c[0]; for (const y of [-9, 0, 9]) { q.beginPath(); q.moveTo(1, 0); q.lineTo(22, y); q.stroke(); } }
  if (k === 'ecaille') { q.lineWidth = 11; q.beginPath(); q.arc(-24, 0, 36, -0.42, 0.42); q.stroke(); q.lineWidth = 7; q.strokeStyle = '#f4f7ff'; q.stroke(); q.lineWidth = 2; q.strokeStyle = '#9fb4d8'; q.beginPath(); q.arc(-24, 0, 36, -0.36, 0.36); q.stroke(); }
  if (k === 'dard') { P(() => { q.rect(-4, -5, 17, 10); }, '#59407f'); P(() => { q.moveTo(13, -7); q.lineTo(19, -4); q.lineTo(19, 4); q.lineTo(13, 7); q.closePath(); }, '#ff7a59'); }
  if (k === 'trompe') { P(() => { q.moveTo(-4, -4); q.quadraticCurveTo(12, -4, 22, -13); q.quadraticCurveTo(26, 0, 22, 13); q.quadraticCurveTo(12, 4, -4, 4); q.closePath(); }, '#f2a516'); P(() => { q.ellipse(22, 0, 4, 13, 0, 0, TAU); }, '#7a3e00'); }
  if (k === 'bobine') { P(() => { q.arc(8, 0, 11, 0, TAU); }, '#fffbe9'); q.strokeStyle = '#c2255c'; q.lineWidth = 2; for (const r of [8, 5, 2]) { q.beginPath(); q.arc(8, 0, r, now / 300, now / 300 + 5); q.stroke(); } }
  if (k === 'glande') { P(() => { q.moveTo(-4, -5); q.bezierCurveTo(6, -16, 22, -10, 21, 0); q.bezierCurveTo(22, 10, 6, 16, -4, 5); q.closePath(); }, '#94b81a'); q.fillStyle = '#e3f59a'; for (const [x, y, r] of [[7, -4, 3], [14, 3, 2.4], [6, 5, 2]]) { q.beginPath(); q.arc(x, y, r, 0, TAU); q.fill(); } }
  if (k === 'bulbe') { const f = q.createRadialGradient(10, 0, 2, 10, 0, 20); f.addColorStop(0, '#fff6a8'); f.addColorStop(1, '#8ce99a00'); q.fillStyle = f; q.fillRect(-10, -20, 40, 40); P(() => { q.moveTo(-3, 0); q.lineTo(5, 0); }); P(() => { q.arc(12, 0, 8, 0, TAU); }, '#69db7c'); q.fillStyle = '#f4ffe0'; q.beginPath(); q.arc(14, -3, 2.6, 0, TAU); q.fill(); }
  q.restore();
}
function body(q, I, now, wheel) { I.org?.forEach((o, i) => { if (!o) return; q.save(); q.rotate((i / SLOTS) * TAU); q.translate(wheel ? 30 : 21, 0); organ(q, o, col(I.col), now + i * 90); q.restore(); }); const s = rosace(I); q.drawImage(s, -s.M, -s.M, s.M * 2, s.M * 2); }
const EMB = '#ff7a59'; let INK = '#33234d', INK2 = '#59407f';
function foe(e, now, mySize) {
  // vert : à ta taille, tu peux l'avaler ; sombre : danger
  const eat = mySize >= FOES[e[1]].eat; INK = eat ? '#3f7d20' : '#33234d'; INK2 = eat ? '#8bc34a' : '#59407f';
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
  if (k === 'o') { if (st === 1) g.translate(Math.sin(now / 16) * 4, 0); g.rotate(a); g.beginPath(); g.moveTo(r * 1.35, 0); g.quadraticCurveTo(r * 0.3, -r * 1.05, -r, -r * 0.75); g.lineTo(-r * 0.55, 0); g.lineTo(-r, r * 0.75); g.quadraticCurveTo(r * 0.3, r * 1.05, r * 1.35, 0); g.fill(); g.strokeStyle = INK2; g.lineWidth = 5; for (const u of [0.15, -0.25]) { g.beginPath(); g.moveTo(r * u, -r * 0.5); g.lineTo(r * (u + 0.35), 0); g.lineTo(r * u, r * 0.5); g.stroke(); } g.fillStyle = st ? EMB : '#160d26'; g.beginPath(); g.moveTo(r * 1.3, 0); g.lineTo(r * 0.75, -r * 0.26); g.lineTo(r * 0.75, r * 0.26); g.fill(); }
  if (k === 'b') {
    if (st === 1) g.translate(Math.sin(now / 18) * 5, 0);
    g.rotate(a); const w = Math.sin(now / 240);
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const lx = 74 - i * 52, sw = Math.sin(now / 200 + i * 1.6 + s) * 10; g.strokeStyle = INK; g.lineWidth = 36; g.beginPath(); g.moveTo(lx, s * 52); g.lineTo(lx + sw, s * 102); g.stroke(); g.strokeStyle = '#f5e3c0'; g.lineWidth = 4; for (let c = -1; c < 2; c++) { g.beginPath(); g.moveTo(lx + sw + c * 9, s * 116); g.lineTo(lx + sw + c * 11 + 5, s * 130); g.stroke(); } }
    g.fillStyle = cut ? '#7d4a78' : INK2; for (let i = 0; i < 5; i++) { g.beginPath(); g.ellipse(-92 + i * 44, w * 3 * (i % 2 ? 1 : -1), 48, 60 + (i === 2 ? 12 : i % 4 ? 8 : 0), 0, 0, TAU); g.fill(); g.strokeStyle = INK; g.lineWidth = 4; g.stroke(); }
    g.fillStyle = INK; g.beginPath(); g.ellipse(116, 0, 36, 42, 0, 0, TAU); g.fill(); g.fillStyle = st ? EMB : '#160d26'; g.beginPath(); g.arc(144, 0, 13 + (st === 2 ? 6 : 0), 0, TAU); g.fill(); g.strokeStyle = '#f5e3c0'; g.lineWidth = 3; g.stroke();
    if (st === 3) { g.rotate(-a); g.fillStyle = '#2b1f3d'; g.font = '700 34px "Young Serif", Georgia, serif'; for (let i = 0; i < 3; i++) { const t = (now / 2400 + i / 3) % 1; g.globalAlpha = 1 - t; g.fillText('z', 60 + t * 60, -110 - t * 90); } }
  }
  g.restore(); INK = '#33234d'; INK2 = '#59407f';
  if (hp < 100 && k !== 'v' && k !== 'b') { g.fillStyle = '#2b1f3d44'; g.fillRect(x - 24, y - r - 20, 48, 5); g.fillStyle = EMB; g.fillRect(x - 24, y - r - 20, 0.48 * hp, 5); }
}
const lerp = (a, b, k) => a + (b - a) * k, lerpA = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
function interp() {
  if (!buf.length) return null;
  const t = (performance.now() + off - delay) / 1000; let j = buf.length - 1; while (j > 0 && buf[j].t > t) j--;
  const p = buf[j], q = buf[j + 1]; if (!q) return p; // en retard : on garde le dernier état connu
  const k = clamp((t - p.t) / (q.t - p.t), 0, 1), P = new Map(p.p.map((v) => [v[0], v])), E = new Map(p.e.map((v) => [v[0], v])), S = new Map(p.s.map((v) => [v[0], v]));
  const near = (a, b, i) => Math.hypot(a[i] - b[i], a[i + 1] - b[i + 1]) < 300;
  return { ...q, p: q.p.map((v) => { const o = P.get(v[0]); if (!o || !near(o, v, 1)) return v; const c = [...v]; c[1] = lerp(o[1], v[1], k); c[2] = lerp(o[2], v[2], k); c[11] = lerpA(o[11], v[11], k); return c; }),
    e: q.e.map((v) => { const o = E.get(v[0]); if (!o) return v; const c = [...v]; c[2] = lerp(o[2], v[2], k); c[3] = lerp(o[3], v[3], k); c[4] = lerpA(o[4], v[4], k); return c; }),
    s: q.s.map((v) => { const o = S.get(v[0]); return o ? [v[0], lerp(o[1], v[1], k), lerp(o[2], v[2], k), v[3]] : v; }) };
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
  if (pred && view) {
    pred.org = mine()?.org; pred.cd = Math.max(0, pred.cd - dt);
    if (!pred.down && !pred.closed) move(pred, input(), dt);
    if (role === 'host' && pred.sa !== undefined) pred.a = lerpA(pred.a, pred.sa, Math.min(1, dt * 14));
    const pull = Math.min(1, dt * (role === 'host' ? 14 : delay > 200 ? 2.5 : 4)) * (pred.dash > 0 && role !== 'host' ? 0.2 : 1);
    pred.x += (pred.sx - pred.x) * pull; pred.y += (pred.sy - pred.y) * pull;
  }
  draw(now, dt);
}
function draw(now, dt) {
  g.setTransform(D, 0, 0, D, 0, 0);
  if (pred) { cam.x += (pred.x - cam.x) * Math.min(1, dt * 9); cam.y += (pred.y - cam.y) * Math.min(1, dt * 9); if (Math.hypot(cam.x - pred.x, cam.y - pred.y) > 500) { cam.x = pred.x; cam.y = pred.y; } }
  shake = Math.max(0, shake - dt); const sx = shake ? (Math.random() - 0.5) * shake * 30 : 0, sy = shake ? (Math.random() - 0.5) * shake * 30 : 0;
  g.fillStyle = '#1f4a34'; g.fillRect(0, 0, W, H);
  g.translate(W / 2 + sx, H / 2 + sy); g.scale(Z, Z); g.translate(-cam.x, -cam.y);
  const vw = W / Z / 2 + 40, vh = H / Z / 2 + 40, on = (x, y, r = 0) => Math.abs(x - cam.x) < vw + r && Math.abs(y - cam.y) < vh + r;
  const edge = Math.hypot(Math.abs(cam.x) + vw, Math.abs(cam.y) + vh) > R;
  if (edge) { const s = 700; for (let x = Math.floor((cam.x - vw) / s) * s; x < cam.x + vw; x += s) for (let y = Math.floor((cam.y - vh) / s) * s; y < cam.y + vh; y += s) g.drawImage(leaf, x, y, s + 1, s + 1); g.save(); g.beginPath(); g.arc(0, 0, R, 0, TAU); g.clip(); }
  g.drawImage(pond, -R, -R, R * 2, R * 2);
  for (const o of DECOR) if (on(o.x, o.y, 200)) decor(o, now);
  if (edge) { g.restore(); g.strokeStyle = '#ffffffb0'; g.lineWidth = 10; g.beginPath(); g.arc(0, 0, R - 5, 0, TAU); g.stroke(); }
  if (on(0, 0, 640)) { g.strokeStyle = '#fffbe9'; g.lineWidth = 5; g.setLineDash([4, 18]); g.lineCap = 'round'; g.beginPath(); g.arc(0, 0, 560, 0, TAU); g.stroke(); g.setLineDash([]); }
  const ps = view?.p || [], info = new Map((ros?.ps || []).map((p) => [p.id, p])), my = ps.find((p) => p[0] === me), mySize = my?.[14] || 0;
  for (let i = 0; i < 4; i++) if (on(BIOMES[i + 1].x, BIOMES[i + 1].y, 260)) bud(BIOMES[i + 1], view?.b[i] || 0, now);
  if (my && pred) { my[1] = pred.x; my[2] = pred.y; my[11] = pred.a; }
  for (const c of view?.c || []) { g.globalAlpha = clamp(c[2] / 2.6, 0, 1) * 0.5; g.fillStyle = '#94b81a'; dot(c[0] + Math.sin(now / 300 + c[0]) * 4, c[1], 34); g.fillStyle = '#d3ec6a'; dot(c[0], c[1] + Math.cos(now / 260 + c[1]) * 5, 17); } g.globalAlpha = 1;
  for (const f of food.values()) {
    f.x += (f.tx - f.x) * Math.min(1, dt * 10); f.y += (f.ty - f.y) * Math.min(1, dt * 10);
    if (!on(f.x, f.y)) continue;
    const r = (f.v > 1 ? 8.5 : 6) * clamp((now - f.b) / 250, 0, 1); g.fillStyle = '#a85f05'; dot(f.x, f.y, r + 1.6); g.fillStyle = f.v > 1 ? '#ffcf4d' : '#f2a516'; dot(f.x, f.y, r); g.fillStyle = '#fff3c4'; dot(f.x - r * 0.3, f.y - r * 0.3, r * 0.35);
  }
  // fils
  const objs = ps.map((p) => ({ id: p[0], x: p[1], y: p[2], down: p[6], org: info.get(p[0])?.org || [], c: col(info.get(p[0])?.col || 0) })), spools = (p) => p.org.filter((o) => o === 'bobine').length;
  g.lineCap = 'round';
  for (const [a, b] of links(objs)) {
    const w = 3.5 + (spools(a) + spools(b)) * 1.1, dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1, o = Math.sin(now / 230) * 7;
    const path = () => { g.beginPath(); g.moveTo(a.x, a.y); g.quadraticCurveTo(a.x + dx / 2 - (dy / l) * o, a.y + dy / 2 + (dx / l) * o, b.x, b.y); g.stroke(); };
    const q = g.createLinearGradient(a.x, a.y, b.x, b.y); q.addColorStop(0, a.c[0]); q.addColorStop(1, b.c[0]);
    g.strokeStyle = q; g.lineWidth = w + 3; path(); g.strokeStyle = '#fffbe9'; g.lineWidth = w * 0.45; path();
  }
  for (const k of ROCKS) if (on(k.x, k.y, k.r + 20)) rock(k);
  for (const e of view?.e || []) if (on(e[2], e[3], 260)) {
    if (e[7] === 1) { g.strokeStyle = '#ff7a5966'; g.lineWidth = e[1] === 'b' ? 150 : 60; g.beginPath(); g.moveTo(e[2], e[3]); g.lineTo(e[2] + Math.cos(e[4]) * 460, e[3] + Math.sin(e[4]) * 460); g.stroke(); }
    foe(e, now, mySize);
  }
  if (view && bodies.size > 12) { const ids = new Set(view.e.map((e) => e[0])); for (const id of bodies.keys()) if (!ids.has(id)) bodies.delete(id); }
  for (const s of view?.s || []) { g.fillStyle = s[3] ? '#fffbe9' : INK; dot(s[1], s[2], s[3] ? 7 : 9); g.fillStyle = s[3] ? '#c2255c' : EMB; dot(s[1], s[2], 4.5); }
  for (const o of view?.i || []) if (on(o[1], o[2])) { const y = o[2] + Math.sin(now / 300) * 5; g.strokeStyle = colOf(o[4])[0]; g.lineWidth = 4; g.fillStyle = '#fffbe9cc'; g.beginPath(); g.arc(o[1], y, 26, 0, TAU); g.fill(); g.stroke(); g.save(); g.translate(o[1] - 11, y); organ(g, o[3], colOf(o[4]), now); g.restore(); }
  // rosaces
  for (const p of ps) {
    const I = info.get(p[0]) || { col: 0, org: [], name: '' }, [, x, y, , , hp, dn, rev, , inv, , a, cl, bl, sz] = p, c = col(I.col), S = SCALE[sz], RR = 56 * S;
    if (dn === 2 || !on(x, y, 60)) continue;
    g.save(); g.translate(x, y);
    if (dn) g.globalAlpha = 0.45; else if (inv && Math.floor(now / 90) % 2) g.globalAlpha = 0.6;
    g.scale(S, S); g.rotate(a); body(g, I, now); g.restore();
    const arc = (r, f, k, w) => { g.strokeStyle = k; g.lineWidth = w; g.beginPath(); g.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + TAU * clamp(f, 0, 1)); g.stroke(); };
    if (cl) { g.fillStyle = c[1] + '99'; dot(x, y, RR); arc(RR, 1, '#fffbe9', 5); }
    if (dn) { g.setLineDash([6, 8]); arc(85, 1, c[0], 3); g.setLineDash([]); arc(44, rev / 100, c[0], 7); g.fillStyle = '#e03131'; g.font = '700 30px Figtree, system-ui, sans-serif'; g.textAlign = 'center'; g.fillText(bl, x, y - 54); } else { const f = hp / maxHp(sz); arc(RR, 1, '#2b1f3d1c', 4); arc(RR, f, f < 0.4 ? '#e03131' : c[0], 4); }
    if (p[0] === me && !dn && pred?.cd > 0) arc(RR + 7, 1 - pred.cd / dashCd(I), '#2b1f3d88', 3);
    if (p[0] !== me) { const fs = Math.max(16, 13 / Z); g.fillStyle = '#2b1f3d'; g.font = `700 ${fs}px Figtree, system-ui, sans-serif`; g.textAlign = 'center'; g.fillText(I.name, x, y + RR + 6 + fs); }
  }
  fxs = fxs.filter((f) => (f.l -= dt) > 0);
  for (const f of fxs) { const k = f.l / f.m; if (f.k === 'p') { f.x += f.vx * dt; f.y += f.vy * dt; f.vx *= 0.96; f.vy *= 0.96; g.globalAlpha = k; g.fillStyle = f.c; dot(f.x, f.y, f.r * k); } else if (f.k === 'o') { g.globalAlpha = clamp(k, 0, 1); g.strokeStyle = f.c; g.lineWidth = 6 * k + 1; g.beginPath(); g.arc(f.x, f.y, f.r * (1 - k * k), 0, TAU); g.stroke(); } } g.globalAlpha = 1;
  // repères vers ce qui est hors champ
  g.setTransform(D, 0, 0, D, 0, 0);
  const mark = (x, y, c, t) => { const dx = (x - cam.x) * Z, dy = (y - cam.y) * Z, mx = W / 2 - 34, my = H / 2 - 100; if (Math.abs(dx) < W / 2 && Math.abs(dy) < H / 2) return; const k = Math.min(mx / Math.abs(dx || 1), my / Math.abs(dy || 1)), px = W / 2 + dx * k, py = H / 2 + dy * k; g.save(); g.translate(px, py); g.rotate(Math.atan2(dy, dx)); g.fillStyle = c; g.strokeStyle = '#fbf6e6'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(17, 0); g.lineTo(-9, 11); g.lineTo(-9, -11); g.closePath(); g.stroke(); g.fill(); g.restore(); if (t) { g.font = '700 13px Figtree, system-ui, sans-serif'; g.textAlign = 'center'; g.lineWidth = 4; g.strokeStyle = '#fbf6e6'; const tx = clamp(px, 40, W - 40); g.strokeText(t, tx, py - 17); g.fillStyle = '#2b1f3d'; g.fillText(t, tx, py - 17); } };
  if (role !== 'off' && view) {
    for (const p of ps) if (p[0] !== me && p[6] !== 2) { const I = info.get(p[0]); mark(p[1], p[2], p[6] ? '#e03131' : col(I?.col || 0)[0], p[6] ? 'à terre' : ''); }
    for (const o of view.i) if (o[4] === me) mark(o[1], o[2], '#c2255c', 'ton organe');
    for (const f of fxs) if (f.k === 'm') mark(f.x, f.y, colOf(f.id)[0], 'ici !');
    const nb = goalSpot(); if (nb) mark(nb.x, nb.y, '#e8590c', nb.t);
  }
  if (stick.id !== null) { g.fillStyle = '#2b1f3d22'; g.beginPath(); g.arc(stick.ox, stick.oy, 56, 0, TAU); g.fill(); g.fillStyle = '#2b1f3d88'; g.beginPath(); g.arc(stick.ox + stick.x * 56, stick.oy + stick.y * 56, 24, 0, TAU); g.fill(); }
  hud(now); if (role !== 'off') { minimap(ps, info); if (!$('lab').hidden) wheelDraw(now); }
}
// Prochain but : le bourgeon fermé le plus proche, puis le Nid.
function goalSpot() {
  if (!view || !pred || view.w) return null;
  const c = BIOMES.slice(1, 5).filter((b, i) => view.b[i] < 100).sort((a, b) => Math.hypot(a.x - pred.x, a.y - pred.y) - Math.hypot(b.x - pred.x, b.y - pred.y))[0];
  return c ? { x: c.x, y: c.y, t: 'bourgeon' } : { x: LAIR.x, y: LAIR.y, t: 'le Nid' };
}
let mapAt = 0;
function minimap(ps, info) {
  const now = performance.now(); if (now - mapAt < 120) return; mapAt = now;
  const q = $('mc').getContext('2d'), n = 440, big = $('map').classList.contains('big'), k = big ? 1 : 2.2, P = (x, y) => [n / 2 + (x / R) * (n / 2 - 6), n / 2 + (y / R) * (n / 2 - 6)];
  q.fillStyle = '#1f4a34'; q.fillRect(0, 0, n, n); q.save(); q.beginPath(); q.arc(n / 2, n / 2, n / 2 - 6, 0, TAU); q.clip(); q.drawImage(pond, 0, 0, n, n); q.restore();
  const d = (x, y, r, c) => { q.fillStyle = c; q.strokeStyle = '#2b1f3d'; q.lineWidth = 2 * k; q.beginPath(); q.arc(...P(x, y), r * k, 0, TAU); q.fill(); q.stroke(); };
  if (big) for (const o of ROCKS) { q.fillStyle = '#87968c'; q.beginPath(); q.arc(...P(o.x, o.y), Math.max(2, o.r / R * n / 2), 0, TAU); q.fill(); }
  BIOMES.slice(1, 5).forEach((b, i) => d(b.x, b.y, 8, view?.b[i] === 100 ? '#e8590c' : '#fffbe9')); d(LAIR.x, LAIR.y, 9, '#33234d');
  if (big) { q.fillStyle = '#2b1f3d'; q.font = '700 17px Figtree, system-ui, sans-serif'; q.textAlign = 'center'; for (const b of BIOMES) { const [x, y] = P(b.x, b.y); q.fillText(b.name, x, y + (b.x || b.y ? 28 : -18)); } }
  for (const o of view?.i || []) if (o[4] === me) d(o[1], o[2], 5, '#c2255c');
  for (const p of ps) if (p[6] !== 2) d(p[1], p[2], p[0] === me ? 9 : 6, col(info.get(p[0])?.col || 0)[0]);
}
function wheelDraw(now) {
  const p = mine(), q = $('wc').getContext('2d'); if (!p) return;
  q.setTransform(1, 0, 0, 1, 0, 0); q.clearRect(0, 0, 600, 600); q.translate(300, 300); q.fillStyle = '#2b1f3d'; q.font = '700 26px Figtree, system-ui, sans-serif'; q.textAlign = 'center'; if (!p.org[0]) q.fillText('avant', 0, -219);
  q.rotate(-Math.PI / 2); q.scale(5.2, 5.2); body(q, p, now, true);
  txt($('safe'), pred?.closed ? 'Repliée en bouton : rien ne peut te blesser.' : pred?.down ? 'Tu es à terre.' : 'Attention, tu es encore exposée !');
  $('safe').style.color = pred?.closed ? '#2b7a2b' : '#c2255c';
}
function hud(now) {
  if ($('net').dataset.t !== note) { $('net').dataset.t = note; $('net').replaceChildren(); if (note) { const s = document.createElement('span'); s.textContent = note; $('net').append(s); } }
  if (role === 'off' || !view || !ros || !pred) { txt($('msg'), ''); return; }
  const b = view.e.find((e) => e[1] === 'b' && e[7] !== 3), my = view.p.find((p) => p[0] === me), open = view.b.filter((v) => v === 100).length;
  txt($('ln'), b ? 'Le Tardigrade' : BIOMES[biomeAt(pred.x, pred.y)].name + (ros.cycle ? ` (marée ${ros.cycle + 1})` : ''));
  txt($('num'), b ? b[5] + ' %' : `${Math.min(view.g, target)} / ${target}`);
  $('fill').style.width = (b ? b[5] : Math.min(100, (view.g / target) * 100)) + '%'; $('fill').style.background = b ? 'var(--rose)' : '';
  const sz = my?.[14] || 0; txt($('goal'), `${open < 4 ? `Bourgeons ${open}/4` : 'Le Nid est ouvert'} · Taille ${sz + 1}${sz < 3 ? ` (${my?.[15] || 0}/${GROW[sz + 1]})` : ''}`);
  $('bDash').classList.toggle('off', !!(pred.cd > 0));
  let m = now < flashTill ? flashMsg : '';
  if (my?.[6] === 2) m = m || `Tu renais dans ${my[13]}…`;
  else if (!m && view.t < 9) m = 'Vert : avale-les. Sombre : fuis, ou coupe-les avec le fil';
  else if (!m) { const i = BIOMES.slice(1, 5).findIndex((o, j) => view.b[j] < 100 && Math.hypot(o.x - pred.x, o.y - pred.y) < 230); if (i >= 0) m = 'Tiens le cercle !'; }
  if (!$('lab').hidden) m = '';
  txt($('msg'), m);
}
// Décor animé derrière le menu.
function demo() { const d = new Game(); d.populate(1); ['a', 'b', 'c'].forEach((i) => d.join(i, '')); d.populate(1); d.ps.forEach((p, i) => { p.x = Math.cos(i * 2.1 + 0.5) * 230; p.y = Math.sin(i * 2.1 + 0.5) * 230; p.a = i * 2.1 + 2.2; p.inv = 0; p.org = [['epine', 'dard', null, 'voile', 'voile', 'voile', null, 'dard'], ['trompe', null, 'bobine', null, 'glande', null, 'bobine', null], ['ecaille', 'ecaille', 'bulbe', null, 'voile', null, 'bulbe', 'ecaille']][i]; }); d.nid = 1e6; ros = d.roster(); view = d.snap('a'); buf = []; food = new Map(d.foodList('a').map(([id, x, y, v]) => [id, { x, y, tx: x, ty: y, v, b: 0 }])); cam.x = cam.y = 0; pred = null; }
demo(); requestAnimationFrame(frame);
if (qs.has('debug')) window.__r = { get game() { return game; }, get role() { return role; }, get view() { return view; }, get ros() { return ros; }, get room() { return room; }, get note() { return note; }, get food() { return food; }, get pred() { return pred; } };
