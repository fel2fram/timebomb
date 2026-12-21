// Moteur du jeu : génération des étages, monstres, combat. Sans affichage ni réseau.
// L'hôte simule ; l'invité regénère la même carte depuis la graine et reçoit des instantanés.
(function (root) {
  const N = 56;                                   // côté de la grille
  const WALL = 0, FLOOR = 1, DOOR = 2, NEST = 3;  // NEST : nid à monstres, solide tant qu'il vit
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), r2 = n => Math.round(n * 100) / 100;
  const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

  // ----- réglages -----
  const CLASSES = [
    { name: 'Forgeron', hp: 700, speed: 4.3, shot: 11, rate: .34, shotV: 11, melee: 26, armor: .75, kind: 0 },
    { name: 'Gardienne', hp: 650, speed: 4.7, shot: 10, rate: .30, shotV: 12, melee: 20, armor: .65, kind: 1 },
    { name: 'Mage', hp: 500, speed: 4.6, shot: 15, rate: .36, shotV: 13, melee: 10, armor: 1, kind: 2, bomb: 1.6 },
    { name: 'Archère', hp: 520, speed: 5.4, shot: 9, rate: .21, shotV: 16, melee: 11, armor: 1, kind: 3 }
  ];
  const MON = [
    { name: 'os', hp: 20, speed: 2.5, dmg: 9, r: .32, xp: 1 },
    { name: 'spectre', hp: 12, speed: 3.5, dmg: 24, r: .3, xp: 1 },        // explose au contact
    { name: 'cultiste', hp: 18, speed: 2.1, dmg: 13, r: .32, xp: 2 },      // tire de loin
    { name: 'ogre', hp: 650, speed: 2.2, dmg: 34, r: .85, xp: 25 }         // gardien, tous les 3 étages
  ];
  const FOOD = 0, GOLD = 1, KEY = 2, POTION = 3, CHEST = 4;

  // ----- génération -----
  function tryMap(seed, floor) {
    const R = rng(seed), ri = (a, b) => a + Math.floor(R() * (b - a + 1)), pick = a => a[Math.floor(R() * a.length)];
    const g = new Uint8Array(N * N), at = (x, y) => y * N + x, rooms = [], want = Math.min(14, 7 + floor);
    for (let k = 0; k < 400 && rooms.length < want; k++) {
      const w = ri(6, 11), h = ri(5, 9), x = ri(2, N - w - 3), y = ri(3, N - h - 3);
      if (rooms.some(o => x < o.x + o.w + 3 && o.x < x + w + 3 && y < o.y + o.h + 3 && o.y < y + h + 3)) continue;
      rooms.push({ x, y, w, h, cx: x + (w >> 1), cy: y + (h >> 1), i: rooms.length });
    }
    if (rooms.length < 6) return null;
    for (const o of rooms) for (let y = o.y; y < o.y + o.h; y++) for (let x = o.x; x < o.x + o.w; x++) g[at(x, y)] = FLOOR;
    // arbre couvrant minimal entre les salles, plus une ou deux boucles
    const d = (a, b) => Math.abs(a.cx - b.cx) + Math.abs(a.cy - b.cy), inn = [rooms[0]], out = rooms.slice(1), links = [];
    while (out.length) { let b = null; for (const a of inn) for (const o of out) if (!b || d(a, o) < b.d) b = { a, o, d: d(a, o) }; links.push([b.a, b.o]); inn.push(b.o); out.splice(out.indexOf(b.o), 1); }
    for (let k = 0; k < 2; k++) { const a = pick(rooms), b = pick(rooms); if (a !== b && d(a, b) < 28) links.push([a, b]); }
    const dig = (x, y) => { for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) if (x + i > 1 && y + j > 1 && x + i < N - 2 && y + j < N - 2) g[at(x + i, y + j)] = FLOOR; };
    for (const [a, b] of links) { let x = a.cx, y = a.cy; const hz = R() < .5; const gx = () => { while (x !== b.cx) dig(x += Math.sign(b.cx - x), y); }, gy = () => { while (y !== b.cy) dig(x, y += Math.sign(b.cy - y)); }; dig(x, y); hz ? (gx(), gy()) : (gy(), gx()); }
    const bfs = (sx, sy, block) => { const D = new Int16Array(N * N).fill(-1), q = [at(sx, sy)]; D[q[0]] = 0; for (let h = 0; h < q.length; h++) for (const e of [1, -1, N, -N]) { const c = q[h] + e; if (D[c] < 0 && g[c] && !block?.has(c)) { D[c] = D[q[h]] + 1; q.push(c); } } return D; };
    // départ, puis sortie dans la salle la plus lointaine
    const start = pick(rooms), D0 = bfs(start.cx, start.cy), exit = rooms.reduce((a, b) => D0[at(b.cx, b.cy)] > D0[at(a.cx, a.cy)] ? b : a);
    if (exit === start) return null;
    // portes : la sortie si possible, et un coffre-fort ; une clé par groupe, toujours accessible
    const doors = [], groups = [], blocked = new Set(), items = [];
    const rim = o => { const c = []; for (let x = o.x - 1; x <= o.x + o.w; x++) for (const y of [o.y - 1, o.y + o.h]) if (g[at(x, y)]) c.push(at(x, y)); for (let y = o.y; y < o.y + o.h; y++) for (const x of [o.x - 1, o.x + o.w]) if (g[at(x, y)]) c.push(at(x, y)); return c; };
    const vaults = [];
    for (const o of [exit, ...rooms.filter(o => o !== start && o !== exit).sort(() => R() - .5)]) {
      if (groups.length >= (floor > 1 ? 2 : 1) || (o === exit && R() < .35)) continue;
      const c = rim(o); if (!c.length || c.length > 5 || c.some(k => blocked.has(k))) continue;
      const nb = new Set([...blocked, ...c]), D = bfs(start.cx, start.cy, nb);
      if (rooms.some(p => p !== o && !vaults.includes(p) && D[at(p.cx, p.cy)] < 0)) continue; // couperait une autre salle
      c.forEach(k => blocked.add(k)); groups.push(c); vaults.push(o);
    }
    groups.forEach((c, gi) => c.forEach(k => { g[k] = DOOR; doors.push({ x: k % N, y: k / N | 0, g: gi }); }));
    const used = new Set(), D = bfs(start.cx, start.cy, blocked);
    const cell = o => { for (let k = 0; k < 60; k++) { const x = ri(o.x, o.x + o.w - 1), y = ri(o.y, o.y + o.h - 1), c = at(x, y); if (!used.has(c) && Math.hypot(x - o.cx, y - o.cy) > 1.3) { used.add(c); return { x: x + .5, y: y + .5 }; } } return null; };
    const put = (t, o) => { const c = cell(o); if (c) items.push({ t, ...c }); return !!c; };
    const open = rooms.filter(o => o !== start && !vaults.includes(o) && D[at(o.cx, o.cy)] >= 0), far = [...open].sort((a, b) => D[at(b.cx, b.cy)] - D[at(a.cx, a.cy)]);
    if (!open.length) return null;
    for (let i = 0; i < groups.length; i++) if (!put(KEY, far[Math.min(i * 2 + ri(0, 1), far.length - 1)])) return null;
    vaults.forEach(o => { if (o !== exit) { for (let i = 0; i < 4; i++) put(CHEST, o); put(FOOD, o); put(POTION, o); } });
    // nids, nourriture, or
    const nests = [], mobs = [];
    for (const o of rooms) {
      if (o === start) { put(FOOD, o); continue; }
      const n = vaults.includes(o) && o !== exit ? 0 : 1 + (R() < Math.min(.75, .15 + floor * .1) ? 1 : 0);
      for (let i = 0; i < n; i++) {
        const c = { x: ri(o.x + 1, o.x + o.w - 2), y: ri(o.y + 1, o.y + o.h - 2) }, k = at(c.x, c.y);
        if (used.has(k) || Math.hypot(c.x - o.cx, c.y - o.cy) < 2 || nests.some(q => Math.hypot(q.x - c.x, q.y - c.y) < 2.5)) continue;
        used.add(k); g[k] = NEST; const z = R(); nests.push({ ...c, t: floor > 1 && z < .3 ? 1 : floor > 2 && z < .5 ? 2 : 0 });
      }
      for (let i = ri(2, 3 + Math.min(4, floor)); i--;) { const c = cell(o); if (c) mobs.push({ ...c, t: floor > 1 && R() < .2 ? 1 : floor > 2 && R() < .2 ? 2 : 0 }); }
      if (R() < .55) put(FOOD, o); for (let i = ri(1, 3); i--;) put(GOLD, o); if (R() < .18) put(POTION, o);
    }
    // vérification : tout reste atteignable une fois les portes ouvertes, nids compris comme obstacles
    const bl = new Set(nests.map(q => at(q.x, q.y))), DD = bfs(start.cx, start.cy, bl), DK = bfs(start.cx, start.cy, new Set([...bl, ...blocked]));
    if (DD[at(exit.cx, exit.cy)] < 0 || items.some(i => DD[at(i.x | 0, i.y | 0)] < 0 || i.t === KEY && DK[at(i.x | 0, i.y | 0)] < 0)) return null;
    return { g, rooms, start: { x: start.cx + .5, y: start.cy + .5 }, exit: { x: exit.cx + .5, y: exit.cy + .5 }, doors, items, nests, mobs, boss: floor % 3 === 0, seed, floor };
  }
  function makeMap(seed, floor) { for (let k = 0; ; k++) { const m = tryMap((seed + floor * 7919 + k * 104729) | 0, floor); if (m) return m; } }

  // déplacement d'un carré de demi-côté r dans la grille
  const solid = (g, x, y) => g[(y | 0) * N + (x | 0)] !== FLOOR;
  const hit = (g, x, y, r) => solid(g, x - r, y - r) || solid(g, x + r, y - r) || solid(g, x - r, y + r) || solid(g, x + r, y + r);
  function slide(g, o, dx, dy, r) {
    if (!hit(g, o.x + dx, o.y, r)) o.x += dx; else if (!dy && dx) for (const s of [1, -1]) if (!hit(g, o.x + dx, o.y + s * .4, r)) { if (!hit(g, o.x, o.y + s * .06, r)) o.y += s * .06; break; }
    if (!hit(g, o.x, o.y + dy, r)) o.y += dy; else if (!dx && dy) for (const s of [1, -1]) if (!hit(g, o.x + s * .4, o.y + dy, r)) { if (!hit(g, o.x + s * .06, o.y, r)) o.x += s * .06; break; }
  }
  function walk(g, h, i, dt, speed) { const l = Math.hypot(i.x, i.y); if (l < .15) return false; const k = Math.min(1, l) / l * speed * dt; slide(g, h, i.x * k, i.y * k, .3); return true; }
  function sight(g, a, b) { const d = Math.hypot(b.x - a.x, b.y - a.y), n = Math.ceil(d * 4); for (let i = 1; i < n; i++) if (solid(g, a.x + (b.x - a.x) * i / n, a.y + (b.y - a.y) * i / n)) return false; return true; }

  class Game {
    constructor(seed, classes, opt = {}) {
      this.seed = seed | 0; this.floor = 0; this.t = 0; this.tether = opt.tether || 0; this.gold = 0; this.kills = 0; this.keys = 0; this.ev = []; this.over = false; this.id = 1;
      this.heroes = classes.map(c => this.hero(c)); this.next();
    }
    hero(c) { const C = CLASSES[c]; return { c, x: 0, y: 0, a: Math.PI / 2, hp: C.hp, max: C.hp, lvl: 1, xp: 0, pots: 1, st: 0, cd: 0, swing: 0, hurt: 0, mv: 0, pc: -1, inp: { x: 0, y: 0, a: 0, p: -1 } }; }
    join(c) { const h = this.hero(c); this.heroes.push(h); this.place(h, 1); return h; }
    place(h, i) { const o = this.heroes.find(q => q !== h && q.st === 0), m = this.map.start; h.x = (o ? o.x : m.x) + (o ? 0 : i * .8 - .4); h.y = o ? o.y : m.y; }
    fx(t, x, y, v) { if (this.ev.length < 60) this.ev.push(v === undefined ? [t, r2(x), r2(y)] : [t, r2(x), r2(y), v]); }
    next() {
      this.floor++; const m = this.map = makeMap(this.seed, this.floor); this.keys = 0; this.mons = []; this.shots = []; this.ft = 0; this.flow = null;
      this.items = m.items.map(i => ({ ...i, on: 1 })); this.doors = m.doors.map(d => ({ ...d, on: 1 }));
      this.scale = 1 + .22 * (this.floor - 1);
      this.nests = m.nests.map(n => ({ ...n, hp: Math.round(55 * this.scale), max: Math.round(55 * this.scale), cd: 1 + Math.random() * 2 }));
      m.mobs.forEach(q => this.spawn(q.t, q.x, q.y)); if (m.boss) this.spawn(3, m.exit.x, m.exit.y);
      this.heroes.forEach((h, i) => { if (h.st === 1) { h.st = 0; h.hp = Math.round(h.max * .5); } h.x = m.start.x + i * .8 - .4; h.y = m.start.y; h.inv = 1.5; });
      this.fx('floor', m.start.x, m.start.y);
    }
    spawn(t, x, y) { const M = MON[t], hp = M.hp * this.scale; this.mons.push({ id: this.id++, t, x, y, a: 0, hp, max: hp, cd: Math.random(), hurt: 0, awake: 0, kx: 0, ky: 0 }); }
    get live() { return this.heroes.filter(h => h.st === 0); }
    bossUp() { return this.mons.some(m => m.t === 3); }
    distances() { const D = new Int16Array(N * N).fill(-1), g = this.map.g, q = []; for (const h of this.live) { const c = (h.y | 0) * N + (h.x | 0); if (D[c] < 0) { D[c] = 0; q.push(c); } } for (let h = 0; h < q.length; h++) { if (D[q[h]] > 26) break; for (const e of [1, -1, N, -N]) { const c = q[h] + e; if (D[c] < 0 && g[c] === FLOOR) { D[c] = D[q[h]] + 1; q.push(c); } } } this.flow = D; }
    hurtHero(h, d) { if (h.st || h.inv > 0) return; h.hp -= d * CLASSES[h.c].armor * (1 + .13 * (this.floor - 1)); h.hurt = .18; this.fx('ouch', h.x, h.y); }
    hurtMon(m, d, by, dx = 0, dy = 0) {
      m.hp -= d; m.hurt = .12; m.awake = 1; if (m.t !== 3) { m.kx += dx; m.ky += dy; }
      if (m.hp <= 0 && !m.dead) { m.dead = 1; this.kills++; this.fx('die', m.x, m.y, m.t); if (m.t === 3) this.gold += 200;
        for (const h of this.live) { h.xp += MON[m.t].xp * (h === by ? 1 : .6); const need = 14 + h.lvl * 10; if (h.xp >= need) { h.xp -= need; h.lvl++; h.max += 40; h.hp = Math.min(h.max, h.hp + 90); this.fx('lvl', h.x, h.y, h.lvl); } } }
    }
    hurtNest(n, d) { if (n.hp <= 0) return; n.hp -= d; this.fx('chip', n.x + .5, n.y + .5); if (n.hp <= 0) { n.hp = 0; this.map.g[n.y * N + n.x] = FLOOR; this.fx('boom', n.x + .5, n.y + .5); this.gold += 15; } }
    aim(h) { // aide à la visée : l'ennemi le mieux placé devant soi
      let best = null, bs = 99; const g = this.map.g;
      const see = (x, y, extra) => { const dx = x - h.x, dy = y - h.y, d = Math.hypot(dx, dy); if (d > 8.5) return; const da = Math.abs(Math.atan2(Math.sin(Math.atan2(dy, dx) - h.a), Math.cos(Math.atan2(dy, dx) - h.a))), s = d * .3 + da * 3 + extra; if ((da < .65 || d < 1.8) && s < bs && (extra || sight(g, h, { x, y }))) { bs = s; best = Math.atan2(dy, dx); } };
      for (const m of this.mons) see(m.x, m.y, 0); for (const n of this.nests) if (n.hp > 0) { const k = { x: n.x + .5, y: n.y + .5 }, d = Math.hypot(k.x - h.x, k.y - h.y), f = Math.max(0, d - .85) / d; if (sight(g, h, { x: h.x + (k.x - h.x) * f, y: h.y + (k.y - h.y) * f })) see(k.x, k.y, .8); }
      return best === null ? h.a : best;
    }
    stepHero(h, dt) {
      const C = CLASSES[h.c], I = h.inp, g = this.map.g;
      h.cd -= dt; h.swing = Math.max(0, h.swing - dt); h.hurt = Math.max(0, h.hurt - dt); h.inv = Math.max(0, (h.inv || 0) - dt);
      h.hp -= dt; // la faim
      const ox = h.x, oy = h.y; h.mv = walk(g, h, I, dt, C.speed) ? 1 : 0; if (h.mv) h.a = Math.atan2(I.y, I.x);
      if (this.tether) for (const o of this.live) if (o !== h && (Math.abs(h.x - o.x) > Math.max(this.tether, Math.abs(ox - o.x)) || Math.abs(h.y - o.y) > Math.max(this.tether * .6, Math.abs(oy - o.y)))) { h.x = ox; h.y = oy; }
      if (I.a && h.cd <= 0) {
        const a = this.aim(h), cx = Math.cos(a), cy = Math.sin(a), pow = 1 + .16 * (h.lvl - 1); h.a = a; h.cd = C.rate; h.swing = .16;
        const near = this.mons.filter(m => { const dx = m.x - h.x, dy = m.y - h.y, d = Math.hypot(dx, dy); return d < 1.15 + MON[m.t].r && (dx * cx + dy * cy) / (d || 1) > .2; });
        if (near.length) { near.forEach(m => this.hurtMon(m, C.melee * pow, h, cx * 5, cy * 5)); this.fx('slash', h.x + cx * .7, h.y + cy * .7, r2(a)); }
        else { this.shots.push({ id: this.id++, k: C.kind, x: h.x + cx * .3, y: h.y + cy * .3, vx: cx * C.shotV, vy: cy * C.shotV, l: .85, d: C.shot * pow, by: h }); this.fx('shot', h.x, h.y, C.kind); }
      }
      if (I.p !== h.pc) { const go = h.pc >= 0 && I.p > h.pc; h.pc = I.p; if (go && h.pots > 0) { // compteur d'appuis : un appui bref n'est jamais perdu
        h.pots--; const R = 6.5; this.fx('bomb', h.x, h.y); for (const m of this.mons) if (Math.hypot(m.x - h.x, m.y - h.y) < R) this.hurtMon(m, 60 * (C.bomb || 1) * this.scale, h); for (const n of this.nests) if (Math.hypot(n.x + .5 - h.x, n.y + .5 - h.y) < R) this.hurtNest(n, 40 * (C.bomb || 1) * this.scale); } }
      for (const i of this.items) if (i.on && Math.abs(i.x - h.x) < .65 && Math.abs(i.y - h.y) < .65) {
        if (i.t === FOOD && h.hp > h.max - 30) continue; i.on = 0; this.fx('get', i.x, i.y, i.t);
        if (i.t === FOOD) h.hp = Math.min(h.max, h.hp + 130); if (i.t === GOLD) this.gold += 10; if (i.t === CHEST) this.gold += 50; if (i.t === KEY) this.keys++; if (i.t === POTION) h.pots++;
      }
      if (this.keys) for (const d of this.doors) if (d.on && Math.abs(d.x + .5 - h.x) < 1.05 && Math.abs(d.y + .5 - h.y) < 1.05) { this.keys--; for (const e of this.doors) if (e.g === d.g) { e.on = 0; g[e.y * N + e.x] = FLOOR; } this.fx('door', d.x + .5, d.y + .5); break; }
      if (h.hp <= 0) { h.hp = 0; h.st = 1; this.fx('dead', h.x, h.y); }
    }
    stepMon(m, dt) {
      const M = MON[m.t], g = this.map.g; m.cd -= dt; m.hurt = Math.max(0, m.hurt - dt);
      let T = null, d = 99; for (const h of this.live) { const e = Math.hypot(h.x - m.x, h.y - m.y); if (e < d) { d = e; T = h; } }
      if (!T) return; const f = this.flow, c = (m.y | 0) * N + (m.x | 0), fd = f[c]; if (!m.awake) { if (d < 9 && fd >= 0 && fd < 14) m.awake = 1; else return; }
      let dx = 0, dy = 0; const los = d < 9 && sight(g, m, T);
      if (los) { dx = (T.x - m.x) / d; dy = (T.y - m.y) / d; if (m.t === 2 && d < 5.5) { const s = d < 3.5 ? -1 : 0; dx *= s; dy *= s; } }
      else if (fd > 0) { let b = fd; for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const e = f[c + j * N + i]; if (e >= 0 && e < b) { b = e; dx = (m.x | 0) + i + .5 - m.x; dy = (m.y | 0) + j + .5 - m.y; } } const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l; }
      const sp = M.speed * (1 + Math.min(.35, this.floor * .03)), reach = M.r + .42; m.mv = dx || dy ? 1 : 0; if (d < 9) m.a = Math.atan2(T.y - m.y, T.x - m.x); else if (m.mv) m.a = Math.atan2(dy, dx);
      if (d > reach || m.t === 2) slide(g, m, dx * sp * dt, dy * sp * dt, Math.min(.42, M.r)); if (m.kx || m.ky) { slide(g, m, m.kx * dt, m.ky * dt, .3); m.kx *= .8; m.ky *= .8; if (Math.abs(m.kx) + Math.abs(m.ky) < .1) m.kx = m.ky = 0; }
      if (d < reach + .12 && m.cd <= 0) { if (m.t === 1) { this.hurtHero(T, M.dmg); m.dead = 1; this.fx('die', m.x, m.y, 1); } else if (m.t !== 2) { this.hurtHero(T, M.dmg); m.cd = m.t === 3 ? 1 : .8; m.bite = 1; } }
      if ((m.t === 2 || m.t === 3) && los && m.cd <= 0) { const n = m.t === 3 ? 7 : 1; for (let i = 0; i < n; i++) { const a = m.a + (i - (n - 1) / 2) * .28; this.shots.push({ id: this.id++, k: 4, x: m.x, y: m.y, vx: Math.cos(a) * 5.2, vy: Math.sin(a) * 5.2, l: 2, d: m.t === 3 ? 18 : M.dmg, foe: 1 }); } m.cd = m.t === 3 ? 2.2 : 1.9; this.fx('hex', m.x, m.y); }
    }
    step(dt = 1 / 30) {
      if (this.over) return; this.t += dt; const g = this.map.g;
      this.heroes.forEach(h => { if (!h.st) this.stepHero(h, dt); });
      if (!this.live.length) { if (!this.heroes.some(h => h.st === 1)) return; this.over = true; return; }
      if ((this.ft -= dt) <= 0) { this.ft = .25; this.distances(); }
      for (const n of this.nests) if (n.hp > 0) { const D = this.flow, c = n.y * N + n.x, near = [1, -1, N, -N].filter(e => g[c + e] === FLOOR && D[c + e] >= 0 && D[c + e] < 13); if (!near.length) continue; n.cd -= dt; if (n.cd <= 0) { n.cd = Math.max(1.3, 3 - this.floor * .12) * (this.live.length > 1 ? .75 : 1); if (this.mons.length < 60) { const e = near[Math.random() * near.length | 0]; this.spawn(n.t, (c + e) % N + .5, ((c + e) / N | 0) + .5); this.mons.at(-1).awake = 1; } } }
      this.mons.forEach(m => this.stepMon(m, dt));
      // les monstres s'écartent les uns des autres
      const M = this.mons; for (let i = 0; i < M.length; i++) for (let j = i + 1; j < M.length; j++) { const a = M[i], b = M[j], dx = b.x - a.x, dy = b.y - a.y, r = MON[a.t].r + MON[b.t].r, q = dx * dx + dy * dy; if (q < r * r && q > 1e-6) { const l = Math.sqrt(q), k = (r - l) / l * .3; if (a.t !== 3) slide(g, a, -dx * k, -dy * k, .3); if (b.t !== 3) slide(g, b, dx * k, dy * k, .3); } }
      for (const s of this.shots) for (let k = 0; k < 2 && s.l > 0; k++) {
        s.x += s.vx * dt / 2; s.y += s.vy * dt / 2; s.l -= dt / 2;
        const c = (s.y | 0) * N + (s.x | 0); if (g[c] !== FLOOR) { if (g[c] === NEST && !s.foe) this.hurtNest(this.nests.find(n => n.y * N + n.x === c), s.d); else this.fx('chip', s.x, s.y); s.l = 0; break; }
        if (s.foe) { for (const h of this.live) if (Math.hypot(h.x - s.x, h.y - s.y) < .42) { this.hurtHero(h, s.d); s.l = 0; break; } }
        else for (const m of M) if (!m.dead && Math.hypot(m.x - s.x, m.y - s.y) < MON[m.t].r + .16) { this.hurtMon(m, s.d, s.by, s.vx * .25, s.vy * .25); s.l = 0; break; }
      }
      this.shots = this.shots.filter(s => s.l > 0); this.mons = M.filter(m => !m.dead);
      const e = this.map.exit, L = this.live; if (L.length && !this.bossUp() && L.every(h => Math.hypot(h.x - e.x, h.y - e.y) < 1.3)) { this.gold += 25 * this.floor; this.next(); }
    }
    snapshot(ev = this.ev) {
      const bits = a => a.map(o => o.on).join('');
      return { t: r2(this.t), sd: this.seed, f: this.floor, h: this.heroes.map(h => [r2(h.x), r2(h.y), r2(h.a), Math.ceil(h.hp), h.max, h.lvl, h.pots, h.c, h.st, h.swing > 0 ? 1 : 0, h.hurt > 0 ? 1 : 0, h.mv]),
        m: this.mons.map(m => [m.id, m.t, r2(m.x), r2(m.y), r2(m.a), m.hurt > 0 ? 1 : 0, m.t === 3 ? r2(m.hp / m.max) : 1]), p: this.shots.map(s => [s.id, s.k, r2(s.x), r2(s.y), r2(Math.atan2(s.vy, s.vx))]),
        it: bits(this.items), dr: bits(this.doors), n: this.nests.map(n => r2(n.hp / n.max)), k: this.keys, o: this.gold, ks: this.kills, b: this.bossUp() ? 1 : 0, w: this.over ? 1 : 0, e: ev };
    }
  }
  root.Sim = { N, WALL, FLOOR, DOOR, NEST, CLASSES, MON, makeMap, Game, walk, clamp, rng };
  if (typeof module !== 'undefined') module.exports = root.Sim;
})(typeof window !== 'undefined' ? window : globalThis);
