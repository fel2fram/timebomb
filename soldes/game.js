// Boucle de jeu, menus, commandes et parties en ligne.
import * as S from './sim.js?v=2'; import { think, newMind } from './bot.js?v=2'; import * as A from './art.js?v=2'; import * as V from './view.js?v=2'; import * as Au from './audio.js?v=2'; import { Host, Guest, VER } from './net.js?v=2';
const $ = id => document.getElementById(id), { PH, ST, B, DT, CHARS, CARDS, NC, BASE, NORMAL } = S, clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, k) => a + (b - a) * k, R = Math.random, pickOf = a => a[R() * a.length | 0], play = Au.play;
const touch = matchMedia('(pointer:coarse)').matches; if (touch) document.body.classList.add('t');

// ----- mémoire de l'appareil -----
let D = { c: -1, n: '', g: 0, lv: .04, nb: 1, xb: 0, snd: 0, top: 0, r: 0 }; try { D = { ...D, ...JSON.parse(localStorage.soldes || '{}') }; } catch { } const save = () => { try { localStorage.soldes = JSON.stringify(D); } catch { } };
if (!(D.c >= 0 && D.c < CHARS.length)) D.c = R() * CHARS.length | 0; let cid; try { cid = sessionStorage.soldesId ||= R().toString(36).slice(2, 10); } catch { cid = R().toString(36).slice(2, 10); }
const poolNow = (g = D.g) => Math.min(NORMAL, BASE + g), level = () => 1 + Math.min(19, Math.floor(D.lv * 20)), seed = () => (R() * 2 ** 31) | 0;

// ----- état local -----
let role = 'home', G = null, me = 0, myId = 0, nextId = 1, minds = new Map(), lvls = new Map(), host = null, guest = null, code = '', acc = 0, last = performance.now(), rate = 1;
let pv = [], pq = new Map(), off = [], hist = [], conf = null, played = new Map(), combo = new Map(), seenPh = -1, seenRd = -1, rec = [], clips = [], pend = [], rp = null, big = { t: 0 }, unlocked = -1, tut = null, clawT = 0, joinT = 0, tries = 0, lastRx = 0, countd = 0;
const EMO = ['Haha !', 'Aïe !', 'Même pas mal', 'Encore !', 'Vas-y, tape !'];

// ----- commandes : beaucoup de touches font la même chose, pour qu'on trouve sans lire -----
const KA = { L: ['KeyA', 'ArrowLeft'], R: ['KeyD', 'ArrowRight'], U: ['KeyW', 'ArrowUp'], D: ['KeyS', 'ArrowDown'], J: ['KeyW', 'ArrowUp', 'Space'], A: ['KeyJ', 'KeyF', 'KeyX', 'Enter', 'Numpad1'], H: ['KeyK', 'KeyL', 'KeyG', 'KeyC', 'ShiftLeft', 'ShiftRight', 'Numpad2'] };
const K1 = { L: ['KeyA'], R: ['KeyD'], U: ['KeyW'], D: ['KeyS'], J: ['KeyW', 'Space'], A: ['KeyF'], H: ['KeyG'] }, K2 = { L: ['ArrowLeft'], R: ['ArrowRight'], U: ['ArrowUp'], D: ['ArrowDown'], J: ['ArrowUp'], A: ['KeyK', 'Numpad1', 'Enter'], H: ['KeyL', 'Numpad2', 'ShiftRight'] };
const USED = new Set(Object.values(KA).flat()), down = new Set(), tapped = new Set(), pad = { b: 0, tap: 0 }, ui = [{ c: 0, n: 0 }, { c: 0, n: 0 }];
const kb = K => { let b = 0; for (const k in K) if (K[k].some(c => down.has(c) || tapped.has(c))) b |= B[k]; return b; };
function gp(n) { let p; try { p = [...(navigator.getGamepads?.() || [])].filter(Boolean)[n]; } catch { } if (!p) return 0; const q = i => p.buttons[i]?.pressed, [x = 0, y = 0] = p.axes; return (x < -.35 || q(14) ? 1 : 0) | (x > .35 || q(15) ? 2 : 0) | (y < -.5 || q(12) ? 4 : 0) | (y > .5 || q(13) ? 8 : 0) | (q(0) ? 16 : 0) | (q(2) || q(3) ? 32 : 0) | (q(1) || q(4) || q(5) || q(6) || q(7) ? 64 : 0); }
const uiBits = i => { const u = ui[i]; if (u.n <= 0) return 0; u.n--; return u.c << 8; }, sendUi = (c, i = 0) => { ui[i].c = c; ui[i].n = 7; };
const veiled = () => !$('home').hidden || !$('wait').hidden, myBits = () => (veiled() ? 0 : kb(KA) | gp(0) | pad.b | pad.tap) | uiBits(0);
addEventListener('keydown', e => { if (e.target.tagName === 'INPUT') return; if (USED.has(e.code) && !veiled()) { e.preventDefault(); if (!e.repeat) { down.add(e.code); tapped.add(e.code); } } const n = ['Digit1', 'Digit2', 'Digit3', 'Digit4'].indexOf(e.code); if (n >= 0 && role !== 'home' && !veiled() && !e.repeat) sendUi(G?.ph === PH.PICK ? Math.min(n + 1, 3) : 16 + n); Au.unlock(); });
addEventListener('keyup', e => down.delete(e.code)); const letGo = () => { down.clear(); tapped.clear(); pad.b = pad.tap = 0; stick.id = null; document.querySelectorAll('#pad .on').forEach(b => b.classList.remove('on')); }; addEventListener('blur', letGo);
$('c').addEventListener('pointerdown', e => { Au.unlock(); if (e.pointerType === 'mouse' && !veiled()) { const c = e.button === 2 ? 'KeyK' : 'KeyJ'; down.add(c); tapped.add(c); } }); addEventListener('pointerup', e => { if (e.pointerType === 'mouse') { down.delete('KeyJ'); down.delete('KeyK'); } }); document.addEventListener('contextmenu', e => { if (e.target.tagName !== 'INPUT') e.preventDefault(); });
// tactile : manette flottante à gauche, trois boutons à droite
const stick = { id: null, x: 0, y: 0 }, st = $('stick'), rest = () => { const [w, h] = V.size(); st.style.left = '92px'; st.style.top = h - (h < 480 ? 78 : 112) + 'px'; st.firstChild.style.transform = ''; };
$('pad').addEventListener('pointerdown', e => { Au.unlock(); if (e.target.tagName === 'BUTTON' || stick.id !== null || e.clientX > innerWidth * .55) return; stick.id = e.pointerId; try { $('pad').setPointerCapture(e.pointerId); } catch { } stick.x = e.clientX; stick.y = e.clientY; st.style.left = e.clientX + 'px'; st.style.top = e.clientY + 'px'; });
$('pad').addEventListener('pointermove', e => { if (e.pointerId !== stick.id) return; let x = e.clientX - stick.x, y = e.clientY - stick.y; const l = Math.hypot(x, y), m = 50; if (l > m) { stick.x += x * (1 - m / l); stick.y += y * (1 - m / l); st.style.left = stick.x + 'px'; st.style.top = stick.y + 'px'; x *= m / l; y *= m / l; } st.firstChild.style.transform = `translate(${x}px,${y}px)`; pad.b = pad.b & ~15 | (x < -15 ? 1 : 0) | (x > 15 ? 2 : 0) | (y < -25 ? 4 : 0) | (y > 25 ? 8 : 0); });
for (const t of ['pointerup', 'pointercancel']) $('pad').addEventListener(t, e => { if (e.pointerId !== stick.id) return; stick.id = null; pad.b &= ~15; rest(); });
for (const [id, b] of [['pA', 32], ['pJ', 16], ['pH', 64]]) { const el = $(id); el.addEventListener('pointerdown', e => { e.preventDefault(); Au.unlock(); try { el.setPointerCapture(e.pointerId); } catch { } pad.b |= b; pad.tap |= b; el.classList.add('on'); }); for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(t, () => { pad.b &= ~b; el.classList.remove('on'); }); }
const buzz = ms => { try { if (touch && D.snd < 2) navigator.vibrate?.(ms); } catch { } };

// ----- noms -----
const nameOf = (i, g = G) => { const f = g?.P[i]; if (!f) return ''; if (f.nm) return f.nm; return CHARS[f.c].name + (g.P.filter(o => !o.nm && o.c === f.c).length > 1 ? ' ' + A.TEAMN[i] : ''); }, mine = i => role === 'duo' ? !G.P[i].bot : role !== 'home' && i === me;
const clean = s => String(s || '').replace(/[^\p{L}\p{N} '\-.!?]/gu, '').trim().slice(0, 12);

// ----- lancer une partie -----
const add = (c, nm, bot) => { const f = S.newFighter(nextId++, c, nm, bot); f.m = S.mods(f); G.P.push(f); return f; };
const others = (n, not) => { const L = CHARS.map((c, i) => i).filter(i => !not.includes(i)); return Array.from({ length: n }, () => L.splice(R() * L.length | 0, 1)[0]); };
function reset() { V.clear(); pv = []; pq = new Map(); off = []; hist = []; conf = null; played.clear(); combo.clear(); seenPh = seenRd = -1; rec = []; clips = []; pend = []; rp = null; acc = 0; rate = 1; unlocked = -1; minds.clear(); lvls.clear(); countd = 0; letGo(); }
function demo() { // l'écran-titre montre une vraie bagarre entre robots chargés de promos
  reset(); role = 'home'; G = S.newGame(seed(), { pool: NORMAL }); others(4, []).forEach(c => add(c, '', 1)); S.startMatch(G); G.ar = G.nar = R() * S.ARENAS.length | 0; G.pl = S.plats(G.ar, 0); G.P.forEach((f, i) => { for (let k = 0; k < 2 + (i & 1); k++) f.k[R() * NC - 1 | 0] = 1; f.p = 20; }); S.replace(G); G.P.forEach(f => lvls.set(f.id, .75)); $('hud').hidden = true;
}
function solo() { reset(); role = 'solo'; me = 0; G = S.newGame(seed(), { pool: poolNow(), solo: 1 }); add(D.c, D.n, 0); others(D.nb, [D.c]).forEach((c, i) => { const f = add(c, '', 1); lvls.set(f.id, clamp(D.lv + (i ? (R() - .6) * .2 : 0), 0, 1)); }); S.startMatch(G); tut = D.g < 1 ? 0 : null; enter(); }
function duo() { reset(); role = 'duo'; me = 0; G = S.newGame(seed(), { pool: poolNow() }); add(D.c, '', 0); add(others(1, [D.c])[0], '', 0); S.startMatch(G); tut = null; enter(); }
function enter() { $('home').hidden = $('wait').hidden = $('end').hidden = $('shop').hidden = true; $('hud').hidden = false; $('quit').hidden = $('mnu').hidden = false; $('emos').hidden = role === 'solo'; drop(false); $('pad').hidden = !touch; document.body.classList.add('play'); buildHud(); rest(); last = performance.now(); }
function home() { paT = 0; $('pa').style.opacity = 0; host?.close(); guest?.close(); host = guest = null; clearTimeout(joinT); Au.hush(); if (location.hash) history.replaceState(null, '', location.pathname + location.search); for (const x of ['wait', 'shop', 'end', 'pad', 'quit', 'mnu', 'emos', 'tip', 'lab', 'hud']) $(x).hidden = true; document.body.classList.remove('play'); say(''); note(''); $('home').hidden = false; demo(); drawHome(); }

// ----- textes à l'écran -----
function say(t, sub = '', l = 1.2) { const e = $('big'); if (!t) { e.textContent = ''; big.t = 0; return; } e.textContent = t; if (sub) { const s = document.createElement('small'); s.textContent = sub; e.append(s); } e.classList.remove('pop'); void e.offsetWidth; e.classList.add('pop'); big.t = l; }
const note = t => { const e = $('net'); if (e.dataset.t === t) return; e.dataset.t = t; e.textContent = ''; if (t) { const s = document.createElement('span'); s.textContent = t; e.append(s); } };
let paT = 0; function pa(t, chime = true) { if (role === 'home') return; const e = $('pa'); e.textContent = t; e.style.opacity = $('tip').hidden && $('shop').hidden && G.ph !== PH.PODIUM ? 1 : 0; paT = 3.4; Au.say(t, chime); }

// ----- effets déclenchés par le moteur -----
const SMALL = ['PIF', 'PAF', 'TAC', 'BIM'], MED = ['VLAN !', 'PAN !', 'BIM !', 'TCHAC !'], LARGE = ['BOUM !', 'SPLATCH !', 'BADABOUM !', 'VLAAAN !'];
const quiet = () => role === 'home' || rp;
function fx([t, , i, x, y, v, o], g = G) {
  const f = g.P[i], id = f?.id, q = quiet(), snd = q ? null : play;
  switch (t) {
    case 'hit': {
      const last = v >= 2000, doom = v >= 1000, d = v % 1000, k = Math.min(1, d / 18), key = i + '/' + o, c = combo.get(key), n = c && V.cam.t - c.t < 1.1 ? c.n + 1 : 0; combo.set(key, { n, t: V.cam.t }); snd?.hit(d, n);
      V.star(x, y, .55 + .75 * k, doom ? '#ff5a3c' : '#ffe100', .11 + .08 * k); V.sparks(x, y, 4 + 12 * k | 0, '#fff', 11 + 12 * k); V.crumbs(x, y, 3 + 11 * k | 0, f.c, f.kx * .3, f.ky * .3, 5 + 7 * k); if (d > 5) V.ring(x, y, 1 + 1.7 * k, '#fff', .16 + .2 * k); V.shake(.12 + .5 * k + (doom ? .3 : 0)); V.squash(id, .3);
      if (d > 5.5 || n === 3) V.word(x + (R() - .5) * 1.6, y + 1.35, d > 13 ? pickOf(LARGE) : d > 6.4 ? pickOf(MED) : pickOf(SMALL), .5 + .5 * k, doom ? '#ff5a3c' : '#ffe100'); if (n > 0 && n >= 4 && n % 2 === 0) V.word(x, y + 2, n + 1 + ' COUPS !', .7, '#fff', .8);
      if (last && !q) { V.cam.fin = { i, l: .95 }; V.cam.flash = .7; snd.fin(); buzz(90); } else if (doom) { snd?.doom(); if (!q) V.cam.flash = .25; } if (!q && (mine(i) || mine(o)) && d > 5) buzz(d > 10 ? 35 : 14); break;
    }
    case 'swing': snd?.swing(v); if (v === 7) V.squash(id, -.2); break;
    case 'jump': snd?.jump(0); V.squash(id, -.3); V.puff(x, y, 4, 3); break; case 'jump2': snd?.jump(1); V.squash(id, -.3); V.ring(x, y, .8, '#fff', .16); V.puff(x, y, 3, 3); break;
    case 'land': snd?.land(v); V.squash(id, clamp(v / 34, .1, .42)); if (v > 9) V.puff(x, y, 5, 5); break; case 'thud': snd?.thud(); V.puff(x, y, 7, 6); V.shake(.25); V.crumbs(x, y, 4, f.c); V.squash(id, .4); break;
    case 'dash': snd?.dash(); V.puff(x, y - .5, 4, 3); break; case 'spec': snd?.spec(o, v); if (v > .95) V.ring(x, y, 1.6, '#ffe100', .25); break;
    case 'perf': snd?.perf(); V.ring(x, y, 2.4, '#7fe3ff', .35, .4); V.star(x, y, 1.3, '#7fe3ff', .2); V.word(x, y + 1.6, 'ESQUIVE !', .85, '#7fe3ff', .8); break;
    case 'crit': V.word(x, y + 2.7, 'JACKPOT !', 1.05, '#ffe100', .9); V.coupons(x, y, 10, 0, 1, '#ffe100'); snd?.get(); break; case 'super': V.word(x, y + 2.6, 'SUPER !', .95, '#fff', .7); break;
    case 'bub': snd?.bub(); V.ring(x, y, 1.6, '#bfeeff', .3); V.word(x, y + 1.4, 'POP !', .8, '#bfeeff'); break; case 'ice': snd?.ice(); V.sparks(x, y, 14, '#dff5ff', 12); break; case 'thaw': snd?.ice(); for (let k = 0; k < 9; k++) V.sparks(x, y, 1, '#9fe0fb', 13); break;
    case 'boom': if (o === 3) { V.puff(x, y, 9, 8, .32); V.ring(x, y, v, '#fffdf6', .22); V.shake(.2 + v * .06); if (v > 2) snd?.boom(.7); else snd?.thud(); } else { const k = v / 2; V.star(x, y, v * 1.05, '#ff8a1c', .2); V.ring(x, y, v * 1.2, '#fff', .35, .32); V.puff(x, y, 9, 9, .38, '#ffd9a0'); V.sparks(x, y, 14, '#ffe100', 18 * k); V.shake(.3 + .25 * k); snd?.boom(o === 0 ? 1 : .6); if (o === 0) V.word(x, y + .6, 'BOUM !', 1.15, '#ff8a1c'); } break;
    case 'slam': V.squash(id, .45); break; case 'clash': snd?.clash(); V.star(x, y, 1, '#fff', .16); V.sparks(x, y, 18, '#ffe100', 20); V.word(x, y + 1, 'CLANG !', .9, '#fff'); V.shake(.35); break;
    case 'duel': snd?.duel(); V.star(x, y, 1.4, '#ffe100', .2); break; case 'duelw': if (!q) pa(`${nameOf(i)} remporte le duel.`, false); break;
    case 'get': snd?.get(); V.ring(x, y, 1.4, A.ITEMC[v], .3); V.sparks(x, y, 12, '#fff', 11); V.word(x, y + 1.3, ['TURBO !', 'GÉANT !', 'SODA !', 'SUPER PUNCH !', 'RÉPARÉ !', 'PROTÉGÉ !'][v], .82, '#fff', .95); break;
    case 'thorn': V.sparks(x, y, 9, '#9ccb3f', 13); break; case 'stomp': V.star(x, y, .9, '#fff'); snd?.jump(1); V.word(x, y + .8, 'BOING !', .85, '#fff'); break;
    case 'stick': snd?.tick(); V.word(x, y + .8, 'COLLÉE !', .75, '#ff8a1c', .7); break; case 'pass': snd?.tick(); V.word(x, y + .6, 'À TOI !', .8, '#fff'); break; case 'tick': snd?.tick(); break; case 'fuse': break; case 'catch': snd?.tick(); break;
    case 'splat': snd?.splat(); for (let k = 0; k < 12; k++) V.crumbs(x, y, 1, 4, 0, 3, 9); V.ring(x, y, 1, '#fff4e4', .35); if (v === 0 && o >= 0) V.word(x, y + 1.2, 'SPLATCH !', .95, '#fff'); break;
    case 'pew': snd?.pew(); break; case 'cart': snd?.cart(); break; case 'copy': V.puff(x, y, 3, 2); { const M = S.MV[v]; V.star(x + o * M.hx, y - .8 + M.hy, .55, '#ffffffaa', .1); } break;
    case 'ledge': V.puff(x, y + 1, 3, 2); break; case 'claw': snd?.claw(); if (role !== 'home' && !clawT && D.g < 3) { clawT = 1; tutT = -3.4; $('tip').hidden = true; hint(null); pa(`Sous ${S.TUNE.safe} %, la pince rattrape ceux qui tombent.`); } V.word(clamp(x, -9, 9), Math.max(y + 2, -3), 'REPÊCHÉ !', .95, '#fff', 1); break; case 'back': snd?.back(); V.ring(x, y, 3, '#ffe100', .4, .5); V.word(x, y + 1.5, 'RETOUR SAV !', 1, '#ffe100', 1.2); break;
    case 'bumpy': snd?.bump(); V.shake(.5); break; case 'charge': break; case 'pick': snd?.pick(); break;
  }
}
const KOT = ['LIQUIDÉ !', 'SOLDÉ !', 'PÉRIMÉ !', 'DÉSTOCKÉ !', 'À LA BENNE !'], KOP = [n => `${n}, liquidé.`, n => `${n} est en rupture de stock.`, n => `Fin de série pour ${n}.`, n => `${n}, retour fournisseur.`, () => 'On demande une serpillière, allée centrale.', n => `${n} a dépassé sa date limite.`, n => `Moins cent pour cent sur ${n}.`];
function ko(i, x, y, side, by, final) {
  const f = G.P[i], q = role === 'home'; V.ray(x, y, side, A.TEAM[i]); V.shake(q ? .3 : .95); V.coupons(x, y, q ? 14 : 38, -[0, 1, 0, -1][side], [1, 0, -1, 0][side], A.TEAM[i]); V.crumbs(clamp(x, -12, 12), clamp(y, -5, 10), 14, f.c, 0, 0, 13); if (q) return;
  play.ko(); V.cam.flash = Math.max(V.cam.flash, .3); buzz(mine(i) ? 160 : 50); say(by >= 0 ? pickOf(KOT) : 'OUPS !', by >= 0 ? `${nameOf(by)} éjecte ${nameOf(i)}` : `${nameOf(i)} est tombé tout seul`, 1.25); if (!final || R() < .55) setTimeout(() => { if (role !== 'home' && G?.ph !== PH.PODIUM) pa(by >= 0 ? pickOf(KOP)(nameOf(i)) : `${nameOf(i)} s'est mis en solde tout seul.`); }, 650);
  const sc = (by >= 0 ? 60 : 5) + (final ? 35 : 0) + Math.min(60, f.p * .3) + R() * 12; pend.push({ n: 34, sc, txt: by >= 0 ? `${nameOf(by)} éjecte ${nameOf(i)}` : `${nameOf(i)}, tout seul` });
}

// ----- changements de phase -----
function phase(g) { // g : état confirmé
  const p = g.ph; if (p === seenPh && g.rd === seenRd) return; const was = seenPh; seenPh = p; seenRd = g.rd; if (role === 'home') return;
  if (p === PH.INTRO) {
    $('shop').hidden = $('end').hidden = $('lab').hidden = true; $('hud').hidden = false; rp = null; V.clear(); rec = []; if (g.rd === 1) { clips = []; unlocked = -1; } buildHud(); const pt = g.P.map((f, i) => i).filter(i => g.P[i].w === g.tg - 1), hs = g.P.map((f, i) => [i, S.headStart(g, f)]).filter(a => a[1] > 0).sort((a, b) => b[1] - a[1])[0];
    say(pt.length ? 'DERNIÈRE DÉMARQUE' : 'MANCHE ' + g.rd, hs ? `${nameOf(hs[0], g)} mène : départ à -${hs[1]} %` : S.ARENAS[g.ar].n, 1.45); play.count(); if (g.rd === 1) pa(g.mn > 1 ? 'Le magasin rouvre ses portes.' : 'Chers clients, tout doit disparaître.'); else if (pt.length === 1) pa('Attention, dernière démarque.');
  }
  if (p === PH.FIGHT && was === PH.INTRO) { say('TAPEZ !', '', .7); play.go(); }
  if (p === PH.END) { $('tip').hidden = true; const w = g.win; if (role === 'solo') adapt(g); if (g.mw < 0) setTimeout(() => { if (seenPh === PH.END && role !== 'home') { say(w < 0 ? 'ÉGALITÉ !' : mine(w) && role !== 'duo' ? 'MANCHE GAGNÉE !' : nameOf(w).toUpperCase() + ' GAGNE', w < 0 ? 'Tout le monde se sert' : `${g.P[w].w} manche${g.P[w].w > 1 ? 's' : ''} sur ${g.tg}`, 1.1); } }, 1000); else setTimeout(() => play.win(), 700); }
  $('pad').hidden = !touch || p === PH.PICK || p === PH.PODIUM;
  if (p === PH.PICK) { say(''); $('pa').style.opacity = 0; handKey = ''; $('shop').hidden = false; setTimeout(() => V.back(g.nar), 60); letGo(); play.pick(); if (g.P.some((f, i) => f.h0 >= 0 && CARDS[f.h0].gold)) pa('Offre exceptionnelle : tout au rayon or.'); }
  if (p === PH.PODIUM) { say(''); podium(g); }
}
// contre l'ordinateur, le niveau suit le joueur : il vise des manches serrées
// robots : ils montent d'autant plus qu'on a gagné facilement, et à grands pas dans les premières manches pour trouver vite le bon niveau
let beat = 1; function adapt(g) { beat = level(); const w = g.win === 0, f = g.P[0], n = g.P.length - 1; D.lv = clamp(D.lv + (w ? .02 + .085 * clamp(1 - f.p / 90, 0, 1) + .015 * (n - 1) : [0, -.065, -.054, -.046][n]) * (1 + 3 * Math.exp(-D.r / 4)), 0, 1); D.r++; g.P.forEach(o => { if (o.bot) lvls.set(o.id, clamp(lerp(lvls.get(o.id) ?? D.lv, D.lv, .8), 0, 1)); }); save(); }

// ----- bandeau des joueurs -----
let tags = [];
function buildHud() {
  const h = $('hud'); h.textContent = ''; h.className = 'n' + G.P.length; tags = G.P.map((f, i) => { const w = document.createElement('div'); w.className = 'wrap'; w.innerHTML = '<div class="tag"><canvas width="104" height="104"></canvas><div class="inf"><b></b><span class="num pct"></span><div class="row"></div></div></div><div class="cards"></div>'; h.append(w); const [tag, cards] = w.children, cv = tag.children[0], inf = tag.children[1]; cv.style.background = A.TEAM[i]; return { w, tag, cv, nm: inf.children[0], pct: inf.children[1], row: inf.children[2], cards, k: '', p: -1, face: '', c: -1, bump: 0 }; });
}
function hud(dt) {
  if (tags.length !== G.P.length) buildHud();
  G.P.forEach((f, i) => { const t = tags[i], p = Math.round(f.p); const n = nameOf(i) + (role !== 'duo' && mine(i) && G.P.length < 4 ? ' (toi)' : ''); if (t.nm.textContent !== n) t.nm.textContent = n;
    if (p !== t.p) { if (p > t.p) t.bump = Math.min(1, t.bump + (p - t.p) * .09); t.p = p; t.pct.innerHTML = p ? `-${p}<small>%</small>` : '0<small>%</small>'; t.pct.style.color = p < S.TUNE.safe ? '#2a1712' : p < 95 ? '#b85c00' : p < 130 ? '#d9122b' : '#8b0012'; } if (t.bump > 0) { t.bump = Math.max(0, t.bump - dt * 3.2); t.pct.style.transform = `scale(${1 + t.bump * .55}) rotate(${(R() - .5) * t.bump * 14}deg)`; }
    const face = f.c + (!f.al ? 'x' : f.sn > 0 ? 'h' : f.p > 100 ? 'g' : 'n'); if (face !== t.face) { t.face = face; A.portrait(t.cv, f.c, i, { eye: !f.al || f.sn > 0 ? 'x' : 'n', m: !f.al ? 'o' : f.sn > 0 ? 'o' : f.p > 100 ? 'g' : 's' }); } t.tag.classList.toggle('dead', !f.al && G.ph !== PH.PICK && G.ph !== PH.PODIUM);
    const k = f.w + '/' + G.tg + f.k.join(''); if (k !== t.k) { t.k = k; t.row.innerHTML = Array.from({ length: G.tg }, (_, z) => `<span class="pip${z < f.w ? ' on' : ''}"></span>`).join(''); t.cards.textContent = ''; f.k.forEach((n, c) => { for (let z = 0; z < n; z++) t.cards.append(iconCv(c, 50)); }); } });
}
function iconCv(c, s) { const cv = document.createElement('canvas'); cv.width = cv.height = s; const g = cv.getContext('2d'); if (s < 60) { g.fillStyle = CARDS[c].gold ? '#b3780a' : '#0f7a5c'; g.fillRect(0, 0, s, s); } g.translate(s / 2, s / 2); g.scale(s * .42, s * .42); A.icon(g, c); return cv; }

// ----- la boutique du perdant -----
let handKey = '';
function shop() {
  if ($('shop').hidden) return; const L = G.P.map((f, i) => i).filter(i => G.P[i].h0 >= 0 && !G.P[i].left), my = L.filter(mine), key = G.P.map(f => [f.h0, f.h1, f.h2, f.np].join()).join('|') + my.length;
  const show = my.length ? my : L.slice(0, 1);
  if (key !== handKey) {
    handKey = key; const f = G.P[my[0] ?? L[0]], gold = f && CARDS[f.h0]?.gold, two = my.length === 1 && f.np > 1;
    $('shead').textContent = !my.length ? L.length > 1 ? 'Les perdants se servent' : `${nameOf(L[0])} se sert` : gold ? 'Dernière chance !' : my.length > 1 ? 'Servez-vous' : 'Sers-toi, c’est offert';
    const lead = G.P.map((o, i) => [i, S.TUNE.lead * Math.max(0, o.w - Math.min(...G.P.map(q => q.w))) + o.hd]).filter(a => a[1] > 0).sort((a, b) => b[1] - a[1])[0];
    $('sinfo').textContent = (my.length ? two ? 'Tu es loin derrière : choisis deux promos. ' : my.length === 1 && S.picks(G, my[0]) > 1 ? 'Et une deuxième ! ' : 'Une promo, valable jusqu’à la fin du match. ' : 'La promo choisie restera jusqu’à la fin du match. ') + (lead ? `${nameOf(lead[0])} démarrera à -${lead[1]} %.` : '');
    $('hands').textContent = ''; for (const i of show) { const f = G.P[i], w = document.createElement('div'); if (show.length > 1) { const h = document.createElement('h3'); h.textContent = nameOf(i); h.style.cssText = `font-size:19px;margin-bottom:8px;color:${A.TEAMD[i]}`; w.append(h); } const d = document.createElement('div'); d.className = 'hand' + (mine(i) ? '' : ' see'); d.dataset.i = i; [f.h0, f.h1, f.h2].forEach((c, n) => { if (c < 0) return; const b = document.createElement('button'); b.className = 'promo' + (CARDS[c].gold ? ' gold' : ''); const t = document.createElement('b'), s = document.createElement('span'); t.textContent = CARDS[c].name + (f.k[c] ? ' ×2' : ''); s.textContent = CARDS[c].txt; b.append(iconCv(c, 200), t, s); if (mine(i)) b.onclick = () => { Au.unlock(); sendUi(n + 1, role === 'duo' ? i : 0); }; d.append(b); }); w.append(d); $('hands').append(w); }
  }
  document.querySelectorAll('#hands .hand').forEach(d => { const f = G.P[+d.dataset.i]; [...d.children].forEach((b, n) => { b.classList.toggle('cur', f.pk < 0 && f.cu === n && (!touch || !mine(+d.dataset.i))); b.classList.toggle('took', f.pk === n); }); });
  $('clock').firstChild.style.width = clamp(100 * (1 - G.pt / S.PICKT), 0, 100) + '%';
}

// ----- podium -----
function podium(g) {
  letGo(); D.g++; const rec = role === 'solo' && g.mw === 0 && beat > D.top; if (rec) D.top = beat; if (BASE + D.g <= NORMAL) unlocked = BASE + D.g - 1; save(); if (role !== 'guest') G.pool = Math.max(G.pool, poolNow());
  const w = g.mw, f = g.P[w], wn = nameOf(w, g); $('ehead').textContent = mine(w) && role !== 'duo' ? 'Produit du jour\u00a0: toi\u00a0!' : `Produit du jour\u00a0: ${wn}`; $('hud').hidden = true; pa(`${wn} remporte la tête de gondole.`);
  const hu = g.P.map((q, i) => i).filter(i => !g.P[i].bot), info = []; if (hu.length > 1) info.push('Série : ' + hu.map(i => `${nameOf(i, g)} ${g.P[i].sw}`).join(' – ') + '.'); const hs = g.P.map((q, i) => [i, q.hd]).filter(a => a[1] > 0).sort((a, b) => b[1] - a[1])[0]; if (hs) info.push(`Pour équilibrer, ${nameOf(hs[0], g)} démarrera à -${hs[1]} %.`); if (role === 'solo') info.push(rec ? `Nouveau record : tu bats des robots de niveau ${D.top} sur 20.` : `Robots : niveau ${level()} sur 20.` + (D.top ? ` Ton record : ${D.top}.` : '')); $('einfo').textContent = info.join(' ');
  // chacun repart avec un titre
  const T = [['sm', 'Plus grosse claque', v => `-${v | 0} % d'un seul coup`], ['sf', 'Vol long-courrier', v => `${(v * 1.4) | 0} mètres de vol plané`], ['sp', 'Anguille', v => `${v} esquive${v > 1 ? 's' : ''} parfaite${v > 1 ? 's' : ''}`], ['sk', 'Chef de rayon', v => `${v} éjection${v > 1 ? 's' : ''}`], ['so', 'Main leste', v => `${v} coups placés`], ['ss', 'Increvable', v => `${v | 0} % encaissés`], ['sd', 'Meilleure vente', v => `${v | 0} % distribués`], ['sc', 'Abonné à la pince', v => `repêché ${v} fois`]], mx = T.map(([k]) => Math.max(1, ...g.P.map(q => q[k]))), used = new Set();
  const order = g.P.map((q, i) => i).sort((a, b) => (a === w) - (b === w)); const aw = []; for (const i of order) { let b = -1, bs = -1; T.forEach(([k], n) => { if (used.has(n) || !g.P[i][k] || (k === 'sc' && g.P[i][k] < 2)) return; const s = g.P[i][k] / mx[n] + (g.P[i][k] === mx[n] ? 1 : 0) + R() * .3; if (s > bs) { bs = s; b = n; } }); if (b >= 0) { used.add(b); aw.push([i, T[b][1], T[b][2](g.P[i][T[b][0]])]); } }
  $('aw').textContent = ''; for (const [i, t, v] of aw.sort((a, b) => a[0] - b[0])) { const d = document.createElement('div'), cv = document.createElement('canvas'), p = document.createElement('span'), b = document.createElement('b'); cv.width = cv.height = 92; cv.style.background = A.TEAM[i]; A.portrait(cv, g.P[i].c, i, { eye: i === w ? 'j' : 'n', m: i === w ? 'o' : 's' }); b.textContent = `${nameOf(i, g)}, ${t.toLowerCase()}`; p.append(b, document.createElement('br'), v); d.append(cv, p); $('aw').append(d); }
  const n = $('new'); n.hidden = unlocked < 0; if (unlocked >= 0) { n.textContent = ''; const c = CARDS[unlocked], s = document.createElement('span'), b = document.createElement('b'); b.textContent = `Nouveau en rayon : ${c.name}`; s.append(b, document.createElement('br'), c.txt); n.append(iconCv(unlocked, 116), s); }
  $('ecls').hidden = true; $('chg').hidden = false; $('again').style.gridColumn = ''; $('again').disabled = false; $('end').hidden = false; drop(false); startReplay();
}
function podiumTick() { if ($('end').hidden) return; const hu = G.P.filter(f => !f.bot), n = hu.filter(f => f.rdy).length, i = G.P.findIndex((f, k) => mine(k)), r = G.P[i]?.rdy; const t = r && hu.length > n ? `On attend ${hu.length - n > 1 ? 'les autres' : 'l’autre joueur'}` : hu.length > 1 && n ? `Revanche (${n}/${hu.length})` : 'Revanche'; if ($('again').textContent !== t) $('again').textContent = t; }
$('again').onclick = () => { Au.unlock(); play.ui(); sendUi(1, 0); if (role === 'duo') sendUi(1, 1); };
$('chg').onclick = () => { play.ui(); const e = $('ecls'); e.hidden = false; $('chg').hidden = true; $('again').style.gridColumn = '1/-1'; e.textContent = ''; (role === 'duo' ? [0, 1] : [me]).forEach(i => { const d = document.createElement('div'); d.className = 'pickc'; d.style.cssText = 'display:grid;grid-template-columns:repeat(6,1fr);gap:6px;margin-top:6px'; CHARS.forEach((c, n) => { const b = document.createElement('button'), cv = document.createElement('canvas'); b.style.cssText = 'padding:2px;min-height:0'; b.setAttribute('aria-label', c.name); cv.width = cv.height = 100; cv.style.cssText = 'width:100%;aspect-ratio:1;display:block;border-radius:8px'; A.portrait(cv, n, i); b.append(cv); b.onclick = () => { play.ui(); sendUi(8 + n, role === 'duo' ? i : 0); if (i === me) { D.c = n; save(); } d.querySelectorAll('button').forEach((q, z) => q.style.background = z === n ? '#ffe100' : ''); }; if (G.P[i].nc === n) b.style.background = '#ffe100'; d.append(b); }); e.append(d); }); const k = $('end').querySelector('.card'); k.scrollTop = k.scrollHeight; };

// ----- l'action du match : on garde les dernières secondes avant chaque éjection -----
const snap = () => ({ P: G.P.map(f => ({ ...f })), Q: G.Q.map(s => ({ ...s })), I: G.I.map(s => ({ ...s })), pl: G.pl, ar: G.ar, t: G.t, ph: G.ph, win: G.win, slow: 0, dt: G.dt, ev: [] });
function record(evs) { if (G.ph !== PH.FIGHT && G.ph !== PH.END) return; const s = snap(); s.ev = evs; rec.push(s); if (rec.length > 210) rec.shift(); for (const p of pend) if (--p.n <= 0) { clips.push({ sc: p.sc, txt: p.txt, F: rec.slice(-200) }); clips.sort((a, b) => b.sc - a.sc); clips.length = Math.min(2, clips.length); } pend = pend.filter(p => p.n > 0); }
function startReplay() { for (const p of pend) clips.push({ sc: p.sc, txt: p.txt, F: rec.slice(-200) }); pend = []; clips.sort((a, b) => b.sc - a.sc); const c = clips[0]; if (!c || c.F.length < 30) return; V.clear(); rp = { F: c.F, n: 0, snap: 1 }; $('lab').textContent = `L'action du match : ${c.txt}`; $('lab').hidden = false; }

// ----- avancer d'une image -----
const mindOf = f => { let m = minds.get(f.id); if (!m) minds.set(f.id, m = newMind()); return m; };
// tout premier combat : les robots attendent qu'on ait trouvé comment courir et cogner
const idle = i => i === 1 && (G.f % 300 < 3 || (G.rt > .5 && G.rt < .55)) ? 20 << 8 : (G.f + i * 37) % 130 < 4 ? B.J : 0;
function inputs() {
  return G.P.map((f, i) => {
    if (f.bot) return role === 'solo' && tut !== null && tut < 2 && G.rd === 1 && G.rt < 11 && G.ph === PH.FIGHT ? idle(i) : think(G, i, lvls.get(f.id) ?? .35, mindOf(f)); if (role === 'duo') return i === 0 ? (kb(K1) | gp(0)) | uiBits(0) : (kb(K2) | gp(1)) | uiBits(1);
    if (role === 'solo') return i ? 0 : myBits(); if (f.id === myId) return myBits(); if (host) for (const q of host.g.values()) if (q.s === f.id) return q.away ? think(G, i, .35, mindOf(f)) : host.take(q, G.f + 1); return think(G, i, .35, mindOf(f));
  });
}
const mark = () => { pv = G.P.map(f => [f.x, f.y]); pq = new Map(G.Q.concat(G.I).map(s => [s.i, [s.x, s.y]])); };
function tick() {
  mark(); const inp = inputs(); tapped.clear(); pad.tap = 0; const alive = G.P.filter(f => f.al).length; S.step(G, inp); const E = G.ev; for (const e of E) { if (e[0] === 'ko') ko(e[2], e[3], e[4], e[5], e[6], G.P.filter(f => f.al).length <= 1 && alive > 1); else fx(e); }
  phase(G); record(E); if (host) { host.push(() => S.pack(G), id => G.P.findIndex(f => f.id === id)); if (G.ph === PH.INTRO && G.pt === 0) roster(); } if (role === 'home' && (G.ph === PH.PICK || G.ph === PH.PODIUM || (G.ph === PH.END && G.pt > 1.4))) demo();
}
// ----- invité : on joue tout de suite chez soi, l'hôte corrige -----
function tickGuest() {
  if (!G) return; if (conf && G.f - conf.f > 75) { tapped.clear(); pad.tap = 0; return; } // trop d'avance : on attend
  mark(); const n = G.f + 1, b = myBits(); tapped.clear(); pad.tap = 0; hist[n & 255] = { f: n, b }; const every = guest?.slow ? 5 : 1; if (n % every === 0) { const L = []; for (let k = guest?.slow ? 15 : 7; k >= 0; k--) { const h = hist[(n - k) & 255]; L.push(h && h.f === n - k ? h.b : b); } guest?.send({ k: 'i', f: n, b: L }); }
  S.step(G, G.P.map((f, i) => i === me ? b : f.pb)); events(G.ev); record(G.ev);
}
function events(E) { for (const e of E) { if (e[0] === 'ko' || e[0] === 'pick') continue; const k = e[0] + '|' + e[2] + '|' + (e[0] === 'hit' ? e[6] : ''), l = played.get(k); if (l !== undefined && Math.abs(e[1] - l) < (e[0] === 'hit' ? 6 : 11)) continue; played.set(k, e[1]); fx(e); } }
function onState(m) {
  const s = m.s, F = s[0][0]; lastRx = performance.now(); if (conf && F <= conf.f && conf.f - F < 1200) return; const C = S.unpack(s), old = G, before = old ? old.P.map((f, i) => view(i)) : []; me = m.y; if (me < 0) return;
  if (!old) { G = C; begin(); } let L = old ? old.f : F + 5; if (L < F || L - F > 110) L = F + 5;
  const c0 = conf; conf = { f: F, al: C.P.map(f => f.al), k: C.P.map(f => f.k.join('')), rd: C.rd, ph: C.ph }; const names = C.P.map((f, i) => f.id).join();
  const E = []; G = C; phase(C); if (c0 && c0.al.length === C.P.length && c0.rd === C.rd) C.P.forEach((f, i) => { if (c0.al[i] && !f.al) { const x = clamp(f.x, -S.BX, S.BX), y = clamp(f.y, S.BOT, S.TOP), side = Math.abs(f.x) >= S.BX - .2 ? (f.x > 0 ? 1 : 3) : f.y > 6 ? 2 : 0; ko(i, x, y, side, f.lb >= 0 && f.lt < 7 ? f.lb : -1, C.P.filter(o => o.al).length <= 1); } if (c0.k[i] !== conf.k[i] && C.ph === PH.PICK) play.pick(); });
  for (let n = F + 1; n <= L; n++) { if (n === L) mark(); const h = hist[n & 255], own = h && h.f === n ? h.b : C.P[me]?.pb || 0; S.step(C, C.P.map((f, i) => i === me ? own : f.pb)); if (n > F) E.push(...C.ev); } if (L === F) mark(); events(E);
  if (old && old.P.map(f => f.id).join() === names) { off = off.length === C.P.length ? off : C.P.map(() => [0, 0]); const o2 = off; off = C.P.map(() => [0, 0]); C.P.forEach((f, i) => { const a = view(i), dx = before[i][0] - a[0], dy = before[i][1] - a[1]; off[i] = Math.hypot(dx, dy) < 2.6 && old.P[i].al ? [dx, dy] : [0, 0]; }); if (window.__err) window.__err(off, o2); } else off = C.P.map(() => [0, 0]);
  // on règle son horloge pour que les touches arrivent chez l'hôte juste à temps
  if (m.m !== 99) { const want = guest?.slow ? 9 : 3; rate = clamp(1 + (want - m.m) * .012, .9, 1.12); if (m.m < -25) { G.f = G.f; } }
}
const view = i => { const f = G.P[i], p = pv[i] || [f.x, f.y], k = clamp(acc / DT, 0, 1), far = Math.abs(p[0] - f.x) + Math.abs(p[1] - f.y) > 3, o = off[i] || [0, 0]; return far ? [f.x + o[0], f.y + o[1]] : [lerp(p[0], f.x, k) + o[0], lerp(p[1], f.y, k) + o[1]]; };

// ----- cadre utile : ce que ni les menus ni les pouces ne cachent -----
function rect() {
  const [W, H] = V.size(), wide = W > H * 1.1, c = !$('home').hidden ? $('home').querySelector('.card') : !$('wait').hidden ? $('wait').querySelector('.card') : !$('end').hidden ? $('end').querySelector('.card') : null;
  if (c) { const b = c.getBoundingClientRect(), lo = $('home').hidden ? 40 : $('home').querySelector('.logo').getBoundingClientRect().bottom - 8; if (!$('home').hidden) return wide ? { l: 0, t: lo, w: Math.max(200, b.left), h: Math.max(150, H - lo) } : { l: 0, t: lo, w: W, h: Math.max(120, b.top - lo) }; if (wide) { const left = b.left > W - b.right; return left ? { l: 0, t: 40, w: Math.max(200, b.left), h: H - 50 } : { l: b.right, t: 40, w: Math.max(200, W - b.right), h: H - 50 }; } return { l: 0, t: 60, w: W, h: Math.max(170, b.top - 70) }; }
  const top = $('hud').hidden ? 10 : $('hud').getBoundingClientRect().height + 14; return wide ? { l: 0, t: top * .55, w: W, h: H - top * .55 - 6 } : { l: 0, t: top + 26, w: W, h: H - top - 26 - (touch ? 236 : 20) };
}
let rk = null, rkT = 0;
let held = false;
function loop(now) {
  requestAnimationFrame(loop); if (held) return; paint(now);
}
function paint(now) {
  const dt = Math.min(.25, (now - last) / 1000); last = now; if (!held) V.tune(dt); advance(dt); if (!G) return; rkT -= dt; if (!rk || rkT < 0) { rk = rect(); rkT = .25; }
  if (rp) return replay(dt); const pos = G.P.map((f, i) => view(i)), qk = clamp(acc / DT, 0, 1), qp = new Map(G.Q.concat(G.I).map(s => { const p = pq.get(s.i); return [s.i, p ? [lerp(p[0], s.x, qk), lerp(p[1], s.y, qk)] : [s.x, s.y]]; })); for (const o of off) { const k = Math.exp(-dt * 15); o[0] *= k; o[1] *= k; }
  V.frame(G, pos, rk, dt, {}); V.draw(G, pos, qp, dt, { marks: role === 'home' ? [] : G.P.map((f, i) => role === 'duo' ? (f.bot ? '' : 'J' + (i + 1)) : mine(i) ? 'TOI' : f.nm && !f.bot ? f.nm : ''), emotes: EMO }); G.P.forEach((f, i) => { const on = f.st === ST.CHARGE && f.al && role !== 'home', a = V.anim(f.id); Au.charging(i, on, Math.min(1, f.ch / .8)); if (on && f.ch >= .8 && !a.full) { a.full = 1; play.full(); V.ring(f.x, f.y + .8, 1.7, '#fff', .3); } if (!on) a.full = 0; });
  if (role !== 'home') { hud(dt); if (G.ph === PH.PICK) shop(); if (G.ph === PH.PODIUM) podiumTick(); tips(dt); const hot = Math.max(...G.P.map(f => f.al ? f.p : 0)); Au.mood(G.ph === PH.FIGHT || G.ph === PH.END || G.ph === PH.INTRO ? 1 : 0, clamp((hot - 60) / 80, 0, 1)); } else Au.mood(0, 0);
  if (big.t > 0 && (big.t -= dt) <= 0) say(''); if (paT > 0 && (paT -= dt) <= 0) $('pa').style.opacity = 0;
}
function advance(dt) {
  if (!G && role !== 'guest') return; acc += dt * rate; let n = 0;
  while (acc >= DT && n < 15) { acc -= DT; n++; role === 'guest' ? tickGuest() : tick(); } if (n >= 15) acc = 0;
  if (host) { host.sweep(); hostNote(); } if (role === 'guest' && G) note(performance.now() - lastRx > 1500 ? "En attente de l'hôte…" : ''), performance.now() - lastRx > 7000 && guest && rejoin();
}
function replay(dt) { const r = rp; advance0(dt); const a = r.F, k = r.n | 0, f = a[Math.min(k, a.length - 1)], old = G; const pos = f.P.map(p => [p.x, p.y]); if (k !== r.k) { for (let z = (r.k ?? k - 1) + 1; z <= k && z < a.length; z++) for (const e of a[z].ev) if (e[0] !== 'ko') fx(e, a[z]); else { V.ray(e[3], e[4], e[5], A.TEAM[e[2]]); V.shake(.6); V.coupons(e[3], e[4], 26, -[0, 1, 0, -1][e[5]], [1, 0, -1, 0][e[5]], A.TEAM[e[2]]); } r.k = k; } V.frame(f, pos, rk, dt, { snap: r.snap }); r.snap = 0; V.draw(f, pos, null, dt, { marks: [], emotes: EMO }); if (r.n >= a.length + 50) { r.n = 0; r.k = undefined; r.snap = 1; V.clear(); } hud(dt); podiumTick(); if (paT > 0 && (paT -= dt) <= 0) $('pa').style.opacity = 0; }
const advance0 = dt => { const near = rp.F.length - 1 - rp.n, slow = near > 30 && near < 62 ? .42 : .9; rp.n += dt * 60 * slow; };
// onglet de l'hôte caché : on continue de faire vivre la partie, au ralenti s'il le faut
setInterval(() => { if (document.hidden && host) { const n = performance.now(); advance(Math.min(1.1, (n - last) / 1000)); last = n; } }, 200);

// ----- les bases, apprises en jouant pendant la toute première partie -----
const TUT = [[touch ? 'Glisse ton pouce à gauche pour courir' : 'Cours avec Q et D, ou les flèches', null, f => Math.abs(f.vx) > 4], [touch ? 'Touche Frappe pour cogner' : 'Cogne avec J ou un clic', 'pA', f => f.so >= 2], [touch ? 'Touche Saut deux fois pour aller plus haut' : 'Saute avec Espace, deux fois pour aller plus haut', 'pJ', f => f.jl < f.m.jumps], [touch ? 'Garde Frappe appuyé, puis relâche : ' : 'Garde J appuyé, puis relâche : ', 'pA', f => f.st === ST.SPEC], [touch ? 'Esquive : tu traverses les coups' : 'K : esquive, tu traverses les coups', 'pH', f => f.st === ST.DASH]];
let tutT = 0; function tips(dt) { const e = $('tip'); if (tut === null || tut >= TUT.length || G.ph !== PH.FIGHT || G.rt < 1.1) { if (!e.hidden) { e.hidden = true; hint(null); } return; } if (tutT < 0) { tutT += dt; return; } const [t, b, ok] = TUT[tut], f = G.P[me]; if (e.hidden) { e.hidden = false; $('pa').style.opacity = 0; e.textContent = t + (tut === 3 ? CHARS[f.c].sig.toLowerCase() : ''); hint(b); tutT = 0; } tutT += dt; if (tutT > .9 && f?.al && ok(f)) { play.get(); tut++; e.hidden = true; hint(null); } }
const hint = b => ['pA', 'pJ', 'pH'].forEach(x => $(x).classList.toggle('hint', x === b));

// ----- parties en ligne -----
const hiMsg = () => ({ k: 'hi', v: VER, cid, n: clean(D.n), c: D.c, g: D.g }); let ghosts = new Map(), wait0 = 0;
async function openRoom(c) {
  reset(); role = 'host'; code = c || Array.from(crypto.getRandomValues(new Uint8Array(6)), v => 'abcdefghjkmnpqrstuvwxyz23456789'[v % 31]).join(''); ghosts = new Map(); G = S.newGame(seed(), { pool: poolNow() }); const f = add(D.c, clean(D.n), 0); myId = f.id; me = 0; add(others(1, [D.c])[0], '', 1); lvls.set(G.P[1].id, .1); S.warm(G); enter(); $('hud').hidden = true; $('wait').hidden = false; $('wt').textContent = 'Ouverture du magasin…'; $('wtext').textContent = ''; for (const x of ['link', 'share', 'wopt', 'nick']) $(x).hidden = true;
  host = new Host(code, { hi, gone: id => { const f = G.P.find(q => q.id === id); if (f) { f.bot = 2; f.goneAt = performance.now(); pa(`${nameOf(G.P.indexOf(f))} a quitté le rayon.`); if (G.ph === PH.WARM || G.ph === PH.PODIUM) roster(true); } }, back: id => { const f = G.P.find(q => q.id === id); if (f) f.bot = 0; } }); const h = host, r = await h.open(); if (h !== host) return;
  if (r === 'taken' && !c) return openRoom(); if (r !== 'ok') { host = null; $('wt').textContent = 'Connexion impossible'; $('wtext').textContent = "Un VPN ou un pare-feu d'entreprise bloque peut-être le jeu. Essaie en 4G ou sur un autre Wi-Fi."; return; } waiting();
}
function waiting() { $('wait').hidden = false; $('wt').textContent = 'Envoie ce lien à ton rival'; $('wtext').textContent = 'Le match démarre dès qu’il entre. Garde cette page ouverte. Jusqu’à 4 joueurs avec le même lien.'; for (const x of ['link', 'share', 'wopt', 'nick']) $(x).hidden = false; $('link').value = location.href.split('#')[0] + '#' + code; $('nick').value = D.n; seg('xb', D.xb); }
function hi(k, m) { // un joueur entre, ou revient
  const id = ghosts.get(m.cid), was = id !== undefined && G.P.find(q => q.id === id); if (was) { was.bot = 0; if (was.wait) return id; pa(`${nameOf(G.P.indexOf(was))} est de retour.`); return id; } if (G.P.filter(f => f.bot !== 1).length + newbies.length >= 4) return null;
  const c = CHARS[m.c] ? m.c : 0, nid = nextId++; ghosts.set(m.cid, nid); newbies.push({ id: nid, c, n: clean(m.n) }); G.pool = Math.max(G.pool, poolNow(m.g | 0)); play.chime(); if (G.ph === PH.WARM || G.ph === PH.PODIUM) roster(true); else pa('Un nouveau client arrive : il jouera à la prochaine manche.'); return nid;
}
let newbies = [];
// met à jour la liste des joueurs entre deux manches
function roster(start) {
  const n0 = G.P.length, warm = G.ph === PH.WARM; let ch = false;
  if (warm && newbies.length) { G.P = G.P.filter(f => f.id === myId); ch = true; } for (const f of [...G.P]) if (f.bot === 2 && performance.now() - (f.goneAt || 0) > (start ? 0 : 12000)) { G.P.splice(G.P.indexOf(f), 1); ch = true; }
  const lo = Math.min(...G.P.map(f => f.w)); for (const b of newbies) { if (G.P.length >= 4) { const z = G.P.findIndex(f => f.bot === 1); if (z >= 0) G.P.splice(z, 1); } const f = add(b.c, b.n, 0); f.id = b.id; f.w = isFinite(lo) ? lo : 0; ch = true; } newbies = [];
  if (!ch) return; const hu = G.P.filter(f => f.bot !== 1); if (hu.length < 2) { G.P = G.P.filter(f => f.id === myId); add(others(1, [D.c])[0], '', 1); lvls.set(G.P[1].id, .1); S.warm(G); V.clear(); seenPh = PH.WARM; for (const x of ['shop', 'end', 'lab']) $(x).hidden = true; rp = null; $('hud').hidden = true; if ($('wait').hidden) { waiting(); $('wt').textContent = 'Ton rival est parti'; $('wtext').textContent = 'Le même lien marche toujours : il peut revenir, ou quelqu’un d’autre.'; } return; }
  if (warm) { others(D.xb, G.P.map(f => f.c)).slice(0, 4 - G.P.length).forEach(c => { const f = add(c, '', 1); lvls.set(f.id, .3); }); $('wait').hidden = true; tut = D.g < 1 ? 0 : null; enter(); reset2(); S.startMatch(G); pa(`${nameOf(1)} entre dans le magasin.`); } else { if (G.rd === 1) G.tg = G.P.length > 2 ? 3 : 4; S.replace(G); buildHud(); }
}
const reset2 = () => { V.clear(); seenPh = seenRd = -1; rec = []; clips = []; pend = []; };
const hostNote = () => { const away = G.P.filter(f => f.bot === 2); if (role === 'host' && $('wait').hidden) note(away.length ? `${nameOf(G.P.indexOf(away[0]))} est déconnecté : un robot le remplace` : ''); };
async function join(c) {
  code = c; Au.unlock(); $('home').hidden = true; $('wait').hidden = false; $('wt').textContent = 'Connexion…'; $('wtext').textContent = 'On pousse la porte du magasin.'; for (const x of ['link', 'share', 'wopt', 'nick']) $(x).hidden = true; if (role !== 'guest') { reset(); role = 'guest'; G = null; } guest?.close(); const gu = guest = new Guest(c, { data: m => { if (gu !== guest) return; if (m.k === 's') return onState(m); if (m.k === 'full') fail('Ce magasin est déjà plein (4 joueurs). Ouvre le tien depuis le menu.'); if (m.k === 'old') fail('Vous n’avez pas la même version du jeu. Rechargez la page tous les deux.'); if (m.k === 'bye') fail("L'hôte a fermé le magasin."); }, lost: () => { if (gu === guest) rejoin(); } });
  const r = await gu.join(); if (gu !== guest) return; if (r === 'ok') { tries = 0; lastRx = performance.now(); const go = () => { if (gu !== guest || conf) return; gu.send(hiMsg()); joinT = setTimeout(go, 500); }; conf = null; go(); }
  else if (++tries < 5 && (G || r === 'net')) { note('Nouvel essai…'); joinT = setTimeout(() => join(c), 1200); } else fail(r === 'none' ? "Ce magasin n'existe plus. Demande un nouveau lien, ou ouvre le tien." : "Connexion impossible. Un VPN ou un pare-feu d'entreprise peut bloquer le jeu : essaie en 4G ou sur un autre Wi-Fi.");
}
function begin() { $('wait').hidden = true; tut = D.g < 1 ? 0 : null; enter(); $('home').hidden = true; } // premier état reçu
function rejoin() { if (role !== 'guest') return; clearTimeout(joinT); note('Connexion perdue, nouvel essai…'); lastRx = performance.now() + 4000; conf = null; const g0 = guest; guest = null; g0?.close(); if (++tries > 5) return fail("L'hôte ne répond plus."); joinT = setTimeout(() => join(code), 900); }
function fail(t) { guest?.close(); guest = null; clearTimeout(joinT); tries = 0; role = 'home'; for (const x of ['shop', 'end', 'pad', 'hud', 'quit', 'mnu', 'emos', 'tip', 'lab', 'home']) $(x).hidden = true; document.body.classList.remove('play'); say(''); note(''); demo(); $('wait').hidden = false; $('wt').textContent = 'Oups'; $('wtext').textContent = t; for (const x of ['link', 'share', 'wopt', 'nick']) $(x).hidden = true; }

// ----- accueil -----
const cards = []; CHARS.forEach((c, i) => { const b = document.createElement('button'), cv = document.createElement('canvas'); cv.width = 148; cv.height = 180; b.append(cv, c.name); b.onclick = () => { Au.unlock(); play.ui(); D.c = i; save(); drawHome(); }; $('cls').append(b); cards.push([b, cv]); });
function drawHome() { cards.forEach(([b, cv], i) => { b.classList.toggle('on', D.c === i); b.setAttribute('aria-pressed', D.c === i); A.mannequin(cv, i, 0, 0); }); const c = CHARS[D.c], s = $('sig'); s.textContent = ''; const b = document.createElement('b'); b.textContent = c.sig + '. '; s.append(b, c.txt); $('lvl').textContent = D.g ? `Robots (niveau ${level()})` : 'Robots'; seg('nb', D.nb); $('snd').textContent = ['Son', 'Sans musique', 'Muet'][D.snd]; }
const seg = (id, v) => $(id).querySelectorAll('button').forEach(b => { b.classList.toggle('on', +b.dataset.n === v); b.setAttribute('aria-pressed', +b.dataset.n === v); });
$('nb').onclick = e => { const n = +e.target.dataset.n; if (n) { D.nb = n; save(); seg('nb', n); play.ui(); } }; $('xb').onclick = e => { if (e.target.dataset.n) { D.xb = +e.target.dataset.n; save(); seg('xb', D.xb); play.ui(); } };
$('solo').onclick = () => { Au.unlock(); solo(); }; $('duo').onclick = () => { Au.unlock(); duo(); }; $('online').onclick = () => { Au.unlock(); openRoom(); }; $('cancel').onclick = $('quit').onclick = () => { play.ui(); home(); }; $('join').onclick = () => { Au.unlock(); tries = 0; join(location.hash.slice(1)); };
$('nick').oninput = () => { D.n = clean($('nick').value); save(); const f = G?.P.find(q => q.id === myId); if (f) f.nm = D.n; };
$('snd').onclick = () => { D.snd = (D.snd + 1) % 3; save(); Au.unlock(); Au.setMode(D.snd); $('snd').textContent = ['Son', 'Sans musique', 'Muet'][D.snd]; }; Au.setMode(D.snd);
EMO.slice(0, 4).forEach((t, i) => { const b = document.createElement('button'); b.textContent = t; b.onclick = () => { sendUi(16 + i); drop(false); }; $('emos').append(b); }); const drop = o => { $('drop').classList.toggle('open', o); $('mnu').setAttribute('aria-expanded', o); }; $('mnu').onclick = () => { play.ui(); drop(!$('drop').classList.contains('open')); };
const canShare = touch && !!navigator.share, shareT = canShare ? 'Envoyer le lien' : 'Copier le lien'; $('share').textContent = shareT; $('share').onclick = async () => { Au.unlock(); const url = $('link').value; try { if (canShare) return void await navigator.share({ title: 'Soldés', text: 'Viens te faire solder', url }); await navigator.clipboard.writeText(url); $('share').textContent = 'Lien copié'; setTimeout(() => $('share').textContent = shareT, 1800); } catch { $('link').select(); } };
$('keys').textContent = touch ? 'Plus confortable avec le téléphone à l’horizontale.' : 'ZQSD ou flèches, Espace pour sauter, J ou clic pour frapper, K pour esquiver. À deux ici : ZQSD, F et G contre flèches, K et L. Les manettes marchent aussi.'; if (touch) { $('duo').hidden = true; }
function route() { const h = location.hash.slice(1), j = /^[a-z0-9]{6}$/.test(h); $('gojoin').hidden = !j; $('go').hidden = $('optb').hidden = $('keys').hidden = j; $('hello').textContent = j ? 'Un rival t’attend dans le magasin. Choisis ton combattant et entre.' : 'Plus tes rivaux sont soldés, plus ils s’envolent. Le perdant de chaque manche choisit une promo.'; }
addEventListener('hashchange', () => { if (role === 'home') route(); });
addEventListener('resize', () => { V.resize(); rk = null; rest(); }); V.resize(); rest(); route(); demo(); drawHome(); requestAnimationFrame(t => { last = t; loop(t); });
Promise.all(['20px "Bowlby One"', '800 20px Rubik'].map(f => document.fonts.load(f))).then(() => { V.forget(); drawHome(); }).catch(() => { });
if (new URLSearchParams(location.search).has('test')) window.T = { get G() { return G; }, get role() { return role; }, get me() { return me; }, get D() { return D; }, get rate() { return rate; }, get conf() { return conf; }, S, V, set lvl(v) { G.P.forEach(f => lvls.set(f.id, v)); }, bots(v) { G.P.forEach(f => f.bot = v); }, hold(v) { held = v; last = performance.now(); }, one(ms = 1000 / 60) { paint(last + ms); }, run(n, until) { for (let k = 0; k < n; k++) { tick(); if (until && until(G)) return k; } return n; }, solo, duo, home };
