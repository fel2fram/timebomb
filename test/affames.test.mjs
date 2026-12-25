// Affamés : node test/affames.test.mjs
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const S = createRequire(import.meta.url)('../affames/sim.js'), { N, Game, R, spikes, BOX } = S, at = (x, y) => (y | 0) * N + (x | 0), tick = (G, s) => { for (let i = 0; i < s * 30; i++) { G.step(); G.ev = []; } };
const floor = (rules, f = 4, ok = () => 1, n = 2) => { for (let s = 1; s < 400; s++) { const G = new Game(s * 7919, n > 1 ? [0, 3] : [0]); G.plan = Array(9).fill(rules); G.floor = f - 1; G.next(); if (ok(G)) { G.mons = []; G.nests.forEach(q => q.hp = 0); return G; } } throw Error('aucune carte pour ' + rules); };

// 1. le programme d'une partie : neuf étages, les huit règles y passent, une seule aux étages 2 à 4, deux ensuite, le casse à la fin
for (let s = 0; s < 500; s++) { const p = S.plan(s * 31); assert.equal(p.length, 9); assert.deepEqual(p.map(q => q.length), [0, 1, 1, 1, 2, 2, 2, 2, 1]); assert.equal(new Set(p.slice(1, 8).flat()).size, 8); for (const q of p.slice(4, 8)) assert(S.fits(...q)); assert.deepEqual([...p[8]], [R.HEIST]); }

// 2. cartes : identiques pour l'hôte et l'invité, clés et sortie atteignables, pièges sur toute la largeur du couloir
for (let s = 0; s < 60; s++) S.plan(s * 977).forEach((r, i) => { const a = S.makeMap(s * 977, i + 1, r), b = S.makeMap(s * 977, i + 1, JSON.parse(JSON.stringify(r))), k = m => JSON.stringify([[...m.g], m.items, m.traps, m.saws, m.slits, m.portals, m.rails, m.deco, m.blocks]); assert.equal(k(a), k(b)); assert(a.secrets.length >= 1); assert(a.gates.every(g => g.k) && a.items.every(i => i.t !== 2) && a.traps.every(t => [0, 1, 3].includes(t.t))); for (const d of a.deco) assert.equal(a.g[at(d.x, d.y)], 0); });

// 3. un couloir de pics laisse toujours une fenêtre pour passer, dans les deux sens, à la vitesse du héros le plus lent
{ let n = 0; for (let s = 0; s < 40; s++) for (const f of [1, 5, 9]) { const m = S.makeMap(s * 131, f, []), ids = new Map(); m.traps.forEach(t => { if (t.t === 0) ids.set(t.id, [...(ids.get(t.id) || []), t]); }); for (const L of ids.values()) { const hz = new Set(L.map(t => t.y)).size < 3 && new Set(L.map(t => t.x)).size > 2, u = t => hz ? t.x : t.y, v = t => hz ? t.y : t.x, lo = Math.min(...L.map(u)), hi = Math.max(...L.map(u)), vs = [...new Set(L.map(v))]; if (vs.length !== 2) continue; const cell = new Map(L.map(t => [u(t) + ',' + v(t), t])), dt = 1 / 4.3;
  for (const dir of [1, -1]) { let set = new Map(); let ok = false; const from = dir > 0 ? lo - 1 : hi + 1, to = dir > 0 ? hi + 1 : lo - 1; let cur = new Set(vs.map(w => from + ',' + w)); for (let k = 0; k < 120 && !ok; k++) { const t = k * dt, next = new Set(); for (const c of cur) { const [x, w] = c.split(',').map(Number); for (const [X, W] of [[x, w], [x + dir, w], [x - dir, w], [x, vs[0] + vs[1] - w]]) { if ((X - from) * dir < 0) continue; const q = cell.get(X + ',' + W); if (q && (spikes(t + dt, q) === 2 || spikes(t + dt * .5, q) === 2 || spikes(t + dt * 1.3, q) === 2)) continue; if (X === to) ok = true; next.add(X + ',' + W); } } cur = next; } assert(ok, `couloir infranchissable, étage ${f}`); n++; } } } assert(n > 100); }

// 4. écran unique : l'un ne sème jamais l'autre, même par un portail ou en wagon
{ const far = G => { const [a, b] = G.heroes; return Math.max(Math.abs(a.x - b.x) - BOX[0], Math.abs(a.y - b.y) - BOX[1]); };
  { const G = floor([]); for (const [x, y] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) for (let i = 0; i < 200; i++) { G.heroes.forEach(h => h.hp = h.max); G.heroes[0].inp = { x, y, a: 0, p: 0 }; G.heroes[1].inp = { x: -x, y: -y, a: 0, p: 0 }; G.step(); assert(far(G) < .3); } }
  { const G = floor([R.PORT]), [a, b] = G.heroes, p = G.map.portals[0], q = G.map.portals[1]; a.x = p.x + .5; a.y = p.y + .5; b.x = a.x + 1; b.y = a.y; a.inv = b.inv = 9; G.step(); assert(Math.hypot(a.x - q.x - .5, a.y - q.y - .5) < 1 && far(G) <= 0, 'l’autre reste derrière le portail'); }
  { const G = floor([R.RAIL]), [a, b] = G.heroes, c = G.carts[0]; a.x = b.x = c.x; a.y = c.y; b.y = c.y + 1.2; a.inv = b.inv = 99; for (let i = 0; i < 30 * 12; i++) { G.heroes.forEach(h => h.hp = h.max); G.step(); assert(far(G) < 1); } } }

// 5. pics : un seul puni, celui qui est dessus au mauvais moment
{ const G = floor([], 4, G => G.map.traps.some(t => !t.t)), [a, b] = G.heroes, t = G.map.traps.find(t => !t.t); G.map.saws = []; G.map.slits = []; const p = []; for (let y = -5; y < 6; y++) for (let x = -7; x < 8; x++) { const c = (t.y + y) * S.N + t.x + x; if (G.map.g[c] === S.FLOOR && G.map.ti[c] < 0) p.push([t.x + x + .5, t.y + y + .5]); } [b.x, b.y] = p[0]; a.x = t.x + .5; a.y = t.y + .5; a.inv = b.inv = 0; const h0 = [a.hp, b.hp]; for (let i = 0; i < 150; i++) { a.x = t.x + .5; a.y = t.y + .5; G.step(); } assert(a.hp < h0[0] - 45 && b.hp > h0[1] - 20); assert(a.s.trap >= 1 && !b.s.trap); }

// 6. murs fissurés : une potion les ouvre, un coup normal non, un coup de marteau oui
for (const how of ['coup', 'potion', 'marteau']) { const G = floor([]), h = G.heroes[0], s = G.map.secrets[0], k = G.map.blocks[s.b], [i, j] = [[1, 0], [-1, 0], [0, 1], [0, -1]].find(([i, j]) => G.map.g[at(k.x + i, k.y + j)] === 1 && !(k.x + i >= s.x && k.x + i < s.x + 3 && k.y + j >= s.y && k.y + j < s.y + 3)); h.x = k.x + .5 + i; h.y = k.y + .5 + j; h.a = Math.atan2(-j, -i); h.ld = [-i, -j]; if (how === 'marteau') { h.w = 0; h.wn = 5; } h.inp = { x: 0, y: 0, a: 0, p: 0 }; h.pc = 0; if (how === 'potion') h.inp.p = 1; for (let n = 0; n < 20; n++) { h.inv = 9; G.step(); } assert.equal(G.map.g[at(k.x, k.y)] === 1, how !== 'coup', how); }

// 7. objet maudit : il colle, puis passe à l'autre au contact ; une arme s'use et casse
{ const G = floor([]), [a, b] = G.heroes; G.grabCurse(a, 0); b.x = a.x + 4; tick(G, .1); assert.equal(a.cu, 0); b.x = a.x; b.y = a.y; a.ct = 0; tick(G, .1); assert(a.cu === -1 && b.cu === 0); G.grabWeapon(a, 3); a.wn = 2; const m = G.spawn(0, a.x + 1.2, a.y); m.hp = 1e5; a.a = 0; a.inv = 9; tick(G, 2); assert.equal(a.w, -1); }

// 8. guerre : les deux camps se battent sans les héros ; réaction en chaîne : un tonneau en fait sauter d'autres ; ver : il creuse
{ const G = floor([R.WAR]), o = G.map.rooms.find(o => o.w > 6 && o !== G.map.sr), a = G.spawn(0, o.cx - 1, o.cy + .5), b = G.spawn(1, o.cx + 1, o.cy + .5); G.heroes.forEach(h => { h.x = o.x + .5; h.y = o.y + .5; h.inv = 99; }); a.awake = b.awake = 1; tick(G, 5); assert(a.hp < a.max || b.hp < b.max || a.dead || b.dead); }
{ const G = floor([R.CHAIN], 4, G => G.map.blocks.some((b, i) => b.k === 2 && G.map.blocks.some((c, j) => j !== i && c.k === 2 && Math.hypot(b.x - c.x, b.y - c.y) < 1.5))), B = G.map.blocks, i = B.findIndex((b, i) => b.k === 2 && B.some((c, j) => j !== i && c.k === 2 && Math.hypot(b.x - c.x, b.y - c.y) < 1.5)); const n = G.blk.filter(x => x > 0).length; G.hitBlock(at(B[i].x, B[i].y), 99, G.heroes[0]); tick(G, 2); assert(G.blk.filter(x => x > 0).length <= n - 2); }
{ const G = floor([R.WORM]); for (let i = 0; i < 30 * 40; i++) { G.heroes.forEach(h => h.hp = h.max); G.step(); G.ev = []; } assert(G.dug.length > 5); for (const c of G.dug) assert(c % N > 1 && c % N < N - 2 && c > N * 2 && c < N * (N - 2)); }

// 9. le casse : la sortie ne compte qu'avec le trésor, et la partie se termine
{ const G = floor([R.HEIST], 9), [a, b] = G.heroes; tick(G, .3); assert(!G.over); a.x = b.x = G.tr.x; a.y = b.y = G.tr.y; a.inv = b.inv = 99; tick(G, .1); assert.equal(G.tr.by, 0); a.x = b.x = G.map.exit.x; a.y = b.y = G.map.exit.y; tick(G, .1); assert(G.won && G.over && a.tot >= 120); assert(G.snapshot().win); }

// 10. remise des prix : jamais plus de trois titres, la prime va au bon
{ const G = floor([]); const [a, b] = G.heroes; a.s.eat = 3; b.s.kill = 20; b.s.trap = 2; const g = [a.tot, b.tot]; G.openShop(); assert(G.aw.length <= 3 && G.aw.some(q => q[1] === 0) && G.aw.some(q => q[1] === 1)); assert.equal(a.tot + b.tot - g[0] - g[1], G.aw.reduce((s, q) => s + q[3], 0)); }
// 11. toute arme touche de loin
for (const w of [0, 1, 2, 3, 4]) { const G = floor([]), [h, b] = G.heroes, o = G.map.rooms.find(o => o.w > 8 && ![...G.map.traps, ...G.map.blocks].some(t => t.y === o.cy)) || G.map.sr; G.items.forEach(i => i.on = 0); G.map.saws = []; h.x = o.x + .7; h.y = b.y = o.cy + .5; b.x = h.x; h.inv = b.inv = 99; h.ld = [1, 0]; h.a = 0; G.grabWeapon(h, w); const m = G.spawn(0, h.x + 4, h.y); m.hp = m.max = 1e4; const x = m.x; h.inp = { x: 0, y: 0, a: 0, p: 0 }; for (let i = 0; i < 24; i++) { m.x = x; m.y = h.y; h.a = 0; G.step(); } assert(m.hp < 1e4, 'arme sans portée : ' + S.WEAP[w].name); }
// 11 bis. une grille ne se referme jamais sur quelqu'un, debout ou à terre, mais se referme une fois la salle vide
for (const [rules, k] of [[[], 2], [[R.TIDE], 3]]) for (const st of [0, 1]) { const at2 = G => G.map.gates.findIndex(q => q.k === k && q.o !== G.map.er), G = floor(rules, 4, G => at2(G) >= 0), gi = at2(G), q = G.map.gates[gi], [a, b] = G.heroes, shut = () => G.doors.some(d => d.g === gi && d.on);
  G.map.saws = []; G.map.slits = []; const n = G.map.buttons.findIndex(z => z.g === gi); if (k === 2) G.press(G.map.buttons[n], n, a); else G.openGate(gi);
  const put = dedans => { for (const h of [a, b]) { h.hp = h.max; h.inv = 9; h.x = dedans ? q.x + q.w / 2 : G.map.start.x; h.y = dedans ? q.y + q.h / 2 : G.map.start.y; } b.st = dedans ? st : 0; };
  for (let i = 0; i < 1800; i++) { put(true); G.step(); G.ev = []; assert(!shut(), 'enfermé'); } let ferme = 0; for (let i = 0; i < 1800; i++) { put(false); G.step(); G.ev = []; ferme ||= shut(); } assert(ferme, 'la grille doit se refermer une fois vide'); }
// 11 ter. combat : on attaque seul ce qui est devant soi, jamais dans le dos ; la parade bloque de face et arrête l'attaque
const arene = (t, opt = {}) => { const G = floor([], opt.f || 4, G => G.sp.some(q => q.k === t), 1), h = G.heroes[0], o = G.map.rooms.find(o => o !== G.map.sr && o !== G.map.er && o.w > 8); for (let y = o.y; y < o.y + o.h; y++) for (let x = o.x; x < o.x + o.w; x++) G.map.g[at(x, y)] = 1; G.blk = G.blk.map(() => 0); G.map.ti.fill(-1); G.items = []; G.map.buttons = []; G.map.saws = []; G.map.slits = []; h.x = o.cx + .5; h.y = o.cy + .5; h.a = 0; h.hp = h.max = 1e5; h.inv = 0; h.inp = { x: 0, y: 0, a: 0, p: -1 }; return { G, h, m: (x, y) => { const m = G.spawn(G.sp.findIndex(q => q.k === t), h.x + x, h.y + y); m.awake = 1; return m; } }; };
{ const { G, h, m } = arene('mollet', { f: 1 }), a = m(1.3, 0); a.hp = 1e4; tick(G, .5); assert(a.hp < 1e4, 'attaque automatique'); a.hp = 1e4; h.inp.a = 1; tick(G, .8); assert.equal(a.hp, 1e4, 'la parade arrête l’attaque'); }
{ const { G, h, m } = arene('olive', { f: 2 }), a = m(-3, 0); a.stun = 9; a.hp = 1e4; tick(G, 1); assert.equal(a.hp, 1e4, 'rien dans le dos'); h.a = Math.PI; tick(G, 1); assert(a.hp < 1e4); }
{ const d = []; for (const how of ['rien', 'garde', 'dos']) { const { G, h, m } = arene('mollet', { f: 1 }), a = m(.7, 0); a.hp = 1e9; if (how !== 'rien') { h.gd = 5; h.inp.a = 1; if (how === 'dos') h.a = Math.PI; } a.cd = 0; const x = h.hp; G.step(); d.push(x - h.hp); } assert(d[1] < d[0] * .4 && d[2] > d[0] * .8, 'parade de face seulement ' + d); }
{ const { G, h, m } = arene('mollet', { f: 1 }), a = m(.7, 0); a.hp = 1e9; a.cd = .05; h.inp.a = 1; tick(G, .15); assert(a.stun > 1, 'parade parfaite : l’attaquant est sonné'); }
{ const { G, h } = arene('mollet', { f: 1 }); h.inp.a = 1; h.gd = .05; h.gp = 1; G.shots.push({ id: 1, k: 4, x: h.x + .8, y: h.y, vx: -5.8, vy: 0, l: 2, d: 16, foe: 1, clan: -1 }); tick(G, .1); assert(G.shots.length === 1 && !G.shots[0].foe && G.shots[0].vx > 0, 'tir renvoyé'); }
{ const { G, h, m } = arene('assiette', { f: 5 }), a = m(3, 0); a.a = Math.PI; const v = a.hp; G.hurtMon(a, 5, h, 5, 0); assert.equal(a.hp, v, 'assiette de face'); a.a = 0; G.hurtMon(a, 5, h, 5, 0); assert(a.hp < v, 'assiette de dos'); }
{ const { G, h, m } = arene('saucisse', { f: 6 }), a = m(.7, 0); a.hp = 1e9; h.cd = 99; tick(G, 1); assert.equal(a.on, 0, 'accrochée'); h.inp.a = 1; tick(G, .1); assert(a.on === undefined && a.stun > 1, 'décollée'); }
{ const { G, h, m } = arene('oignon', { f: 3 }), a = m(3, 0); G.hurtMon(a, 1e6, h); G.step(); assert.equal(G.mons.filter(q => q.mini === 1).length, 2); }
// 11 quater. l'expérience classe ; l'or, non
{ const G = floor([]), [a] = G.heroes, t = a.tot; G.earn(a, 500); assert.equal(a.tot, t); G.gain(a, 500); assert(a.tot === t + 500 && a.lvl > 3); }
// 11 quinquies. sauvegarde : on repart au début de l'étage, ou dans la boutique, avec les mêmes héros
{ const G = new Game(4242, [0, 3, 2]); G.heroes[1].gold = 77; G.heroes[2].tot = 55; G.floor = 4; G.next(); const o = JSON.parse(JSON.stringify(G.save())); tick(G, 3); const L = Game.load(o); assert(L.floor === 5 && L.map.g.join('') === S.makeMap(4242, 5, G.plan[4]).g.join('') && L.heroes[1].gold === 77 && L.heroes[2].tot === 55 && L.heroes.map(h => h.c).join('') === '032' && L.heroes.every((h, i) => h.i === i)); tick(L, 5);
  G.openShop(); const p = JSON.parse(JSON.stringify(G.save())), B = Game.load(p); assert(B.shop && B.floor === 5 && B.heroes[0].tot === G.heroes[0].tot); B.heroes.forEach(h => h.rd = 1); B.step(); assert(B.floor === 6 && !B.shop); assert(B.snapshot().h.length === 3); }
console.log('affamés : ok');
// 12. dix joueurs : départ hors des murs, cadre commun, joueur inactif emmené, sortie à la majorité, onzième place reprise à un absent
{
  const S2 = globalThis.Sim || (await import('node:module')).createRequire(import.meta.url)('../affames/sim.js'), G = new S2.Game(77, [0, 1, 2, 3, 0, 1, 2, 3, 0, 1], { duo: true }), ok = (c, m) => { if (!c) throw new Error(m); };
  ok(new Set(G.heroes.map(h => h.x + ':' + h.y)).size === 10, 'départs distincts'); for (const h of G.heroes) ok(G.map.g[(h.y | 0) * S2.N + (h.x | 0)] === S2.FLOOR, 'départ dans un mur');
  // tout le monde tombe : même étage, or et bonus du début de l'étage
  G.floor = 3; G.next(); for (const h of G.heroes) { h.gold = 40; h.up[0] = 2; G.keep(h); } const g0 = S2.makeMap(G.seed, 4, G.rl).g.join(''); for (const h of G.heroes) { h.gold = 999; h.tot = 999; h.hp = 0; h.inv = 0; }
  for (let i = 0; i < 200 && !G.tn; i++) G.step(); ok(!G.over && G.floor === 4 && G.tn === 1, 'même étage'); ok(G.map.g.join('') === g0, 'même carte'); for (const h of G.heroes) ok(h.st === 0 && h.gold === 40 && h.tot !== 999 && h.up[0] === 2 && h.hp >= h.max * .6, 'état rendu');
  // seul aussi, et autant de fois qu'il faut
  const A = new S2.Game(5, [0]); for (let k = 1; k < 4; k++) { A.heroes[0].hp = 0; A.heroes[0].inv = 0; for (let i = 0; i < 200 && A.tn < k; i++) A.step(); ok(A.tn === k && A.floor === 1 && !A.over, 'reprise seul'); }
  // inactif : il ne retient personne à la sortie et suit le groupe
  G.mons = []; G.nests = []; const e = G.map.exit, p = G.map.start; G.heroes.forEach((h, i) => { h.inv = 1e9; h.hp = h.max; h.x = i ? e.x : p.x; h.y = i ? e.y : p.y; h.id = i ? 0 : 9; }); for (const h of G.heroes.slice(1)) h.inp = { x: 0, y: 0, a: 1, p: -1 };
  G.step(); ok(!G.far(G.heroes[0], G.heroes[1]), 'inactif emmené'); for (let i = 0; i < 5 && !G.shop; i++) G.step(); ok(G.shop || G.bossUp(), 'sortie');
  G.shop = null; const W = new S2.Game(77, [0, 1, 2, 3], { duo: true }); W.mons = []; W.heroes.forEach((h, i) => { h.x += i === 3 ? 25 : 0; }); W.step(); ok(!W.far(W.heroes[3], W.heroes[0]), 'égaré ramené');
  G.leave(G.heroes[4]); const n = G.join(2, 4); ok(G.heroes.length === 10 && G.heroes[4] === n && n.i === 4 && n.lvl >= 1, 'place reprise');
  console.log('affamés, 10 joueurs et reprise : ok');
}
