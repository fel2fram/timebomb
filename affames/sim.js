// Moteur du jeu : génération des étages, monstres, combat. Sans affichage ni réseau.
// L'hôte simule ; l'invité regénère la même carte depuis la graine et reçoit des instantanés.
(function (root) {
  const N = 56;                                   // côté de la grille
  const WALL = 0, FLOOR = 1, DOOR = 2, NEST = 3, GATE = 4;  // NEST : nid à monstres ; GATE : herse à bouton
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), r2 = n => Math.round(n * 100) / 100;
  const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

  // ----- réglages -----
  const CLASSES = [
    { name: 'Forgeron', hp: 700, speed: 4.3, shot: 11, rate: .34, shotV: 11, melee: 26, armor: .75, kind: 0 },
    { name: 'Gardienne', hp: 650, speed: 4.7, shot: 10, rate: .30, shotV: 12, melee: 20, armor: .65, kind: 1 },
    { name: 'Mage', hp: 500, speed: 4.6, shot: 15, rate: .36, shotV: 13, melee: 10, armor: 1, kind: 2, bomb: 1.6 },
    { name: 'Archère', hp: 520, speed: 5.4, shot: 9, rate: .21, shotV: 16, melee: 11, armor: 1, kind: 3 }
  ];
  // ----- espèces procédurales : 4 par étage + un gardien (indice 4) -----
  const PRE = ['Grou', 'Zib', 'Krap', 'Blor', 'Mouf', 'Skri', 'Vrou', 'Glap', 'Trog', 'Pif', 'Bzou', 'Chaf', 'Gno', 'Spla', 'Ronf', 'Tchou'], SUF = ['flard', 'dax', 'gnard', 'zouk', 'pion', 'rax', 'moche', 'blob', 'tif', 'nok', 'quet', 'baffe', 'mol', 'chu'];
  const BODIES = ['blob', 'pattes', 'araignee', 'volant', 'ver', 'champi'], MOVES = ['marche', 'zigzag', 'charge', 'bond'];
  const ADJ = { boum: 'explosif', tir: 'cracheur', tir3: 'mitrailleur', voleur: 'voleur', double: 'dédoubleur', charge: 'chargeur', bond: 'bondissant', zigzag: 'zigzagueur', gros: 'géant' };
  function makeSpecies(seed, floor) {
    const R = rng((seed ^ 0x5bd1e995) + floor * 6151 | 0), pick = a => a[Math.floor(R() * a.length)], f = (a, b) => a + R() * (b - a), out = [], bodies = BODIES.slice(), hue = Math.floor(R() * 360);
    // chaque étage pioche des rôles différents, de plus en plus tordus
    const roles = floor === 1 ? ['bete', 'voleur'] : floor === 2 ? ['bete', 'boum', 'voleur'] : ['bete', 'boum', 'tir', 'voleur', 'double', 'tir3'];
    for (let i = 0; i < 5; i++) {
      const boss = i === 4, role = i === 0 ? 'bete' : boss ? pick(['tir3', 'anneau', 'spirale']) : roles.splice(Math.floor(R() * roles.length), 1)[0] || 'bete';
      const move = floor === 1 && i === 0 ? 'marche' : role === 'tir' || role === 'tir3' ? 'marche' : pick(MOVES), size = boss ? 2.5 : f(.78, 1.32), k = size * size;
      const body = bodies.length ? bodies.splice(Math.floor(R() * bodies.length), 1)[0] : pick(BODIES);
      const sp = { i, body, role, move, size, boss, hue: (hue + i * 137) % 360, eyes: pick([1, 1, 2, 2, 3, 5]), horns: Math.floor(f(0, 3)), spikes: R() < .4, spots: R() < .5, teeth: Math.floor(f(1, 5)), tail: R() < .5, antenna: R() < .35 };
      sp.r = boss ? .85 : Math.round(29 * size) / 100; sp.hp = boss ? 800 : (role === 'boum' ? 12 : role === 'voleur' ? 26 : 22) * k * f(.9, 1.15); sp.dmg = boss ? 34 : role === 'boum' ? 38 : role === 'tir' ? 16 : role === 'tir3' ? 12 : 13 * size * f(.9, 1.2);
      sp.speed = boss ? f(2.1, 2.7) : (role === 'boum' ? 3.7 : role === 'voleur' ? 4 : role[0] === 't' ? 2.4 : 3.1) / Math.sqrt(size) * f(.92, 1.1); sp.xp = boss ? 30 : role === 'bete' ? 1 : 2;
      const w = ADJ[role] || (move !== 'marche' && ADJ[move]) || (size > 1.2 ? ADJ.gros : ''); sp.name = pick(PRE) + pick(SUF) + (boss ? '' : w ? ' ' + w : ''); out.push(sp);
    }
    return out;
  }
  const count = floor => Math.min(4, 1 + floor);   // nombre d'espèces ordinaires à l'étage
  // ----- boutique entre deux étages (le prix monte à chaque achat ; max : nombre d'achats possibles) -----
  const SHOP = [
    { name: 'Force', txt: '+15 % de dégâts', cost: 40, max: 12 }, { name: 'Vitalité', txt: '+70 de vie max', cost: 35, max: 12 },
    { name: 'Armure', txt: '-10 % de dégâts subis', cost: 40, max: 7 }, { name: 'Cadence', txt: 'Frappe 9 % plus vite', cost: 45, max: 7 },
    { name: 'Vitesse', txt: 'Cours 6 % plus vite', cost: 35, max: 5 }, { name: 'Estomac', txt: 'Faim 12 % plus lente', cost: 35, max: 6 },
    { name: 'Repas', txt: '+200 de vie', cost: 20, max: 99, flat: 1 }, { name: 'Potion', txt: '+1 potion', cost: 30, max: 99, flat: 1 }, { name: 'Clé', txt: '+1 clé, à garder', cost: 25, max: 99, flat: 1 }
  ];
  const price = (u, n) => Math.round(SHOP[u].cost * (SHOP[u].flat ? 1 : 1 + .55 * n) / 5) * 5;
  const speedOf = (c, up, slow) => CLASSES[c].speed * (1 + .06 * up[4]) * (slow ? .4 : 1);
  // ----- pièges : 0 pics, 1 embuscade, 2 noir, 3 colle, 4 bourse percée ; seul celui qui marche dessus est puni -----
  const spikes = (t, x, y) => { const p = (t + (x * 7 + y * 3) % 5 * .5) % 2.6; return p < 1.5 ? 0 : p < 1.9 ? 1 : 2; }; // rentrés, avertissement, sortis
  const FOOD = 0, GOLD = 1, KEY = 2, POTION = 3, CHEST = 4;

  // ----- génération -----
  function tryMap(seed, floor) {
    const R = rng(seed), ri = (a, b) => a + Math.floor(R() * (b - a + 1)), pick = a => a[Math.floor(R() * a.length)];
    // mélange de Fisher-Yates : même résultat sur tous les navigateurs (un tri aléatoire, non)
    const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    const q2 = (x, y) => x * x + y * y;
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
    const doors = [], groups = [], gates = [], buttons = [], wantBtn = floor > 1 && (floor % 2 === 0 || R() < .4), blocked = new Set(), items = [];
    const rim = o => { const c = []; for (let x = o.x - 1; x <= o.x + o.w; x++) for (const y of [o.y - 1, o.y + o.h]) if (g[at(x, y)]) c.push(at(x, y)); for (let y = o.y; y < o.y + o.h; y++) for (const x of [o.x - 1, o.x + o.w]) if (g[at(x, y)]) c.push(at(x, y)); return c; };
    const vaults = [];
    for (const o of [exit, ...shuffle(rooms.filter(o => o !== start && o !== exit))]) {
      if (groups.length >= (floor > 3 ? 3 : floor > 1 ? 2 : 1) || (o === exit && !wantBtn && R() < .35)) continue;
      const c = rim(o); if (!c.length || c.length > 5 || c.some(k => blocked.has(k))) continue;
      const nb = new Set([...blocked, ...c]), D = bfs(start.cx, start.cy, nb);
      if (rooms.some(p => p !== o && !vaults.includes(p) && D[at(p.cx, p.cy)] < 0)) continue; // couperait une autre salle
      const all = [...groups, c], vs = [...vaults, o]; if (vs.some((p, i) => bfs(start.cx, start.cy, new Set(all.flatMap((q, j) => j === i ? [] : q)))[at(p.cx, p.cy)] < 0)) continue; // ni une autre salle fermée
      c.forEach(k => blocked.add(k)); groups.push(c); vaults.push(o); gates.push({ k: o === exit ? (wantBtn ? 1 : 0) : floor > 1 && (gates.some(q => q.k === 0) || R() < .6) ? 2 : 0, x: o.x, y: o.y, w: o.w, h: o.h, secs: 0 }); // 0 clé, 1 tous les boutons, 2 minuterie
    }
    groups.forEach((c, gi) => c.forEach(k => { g[k] = gates[gi].k ? GATE : DOOR; doors.push({ x: k % N, y: k / N | 0, g: gi, k: gates[gi].k }); }));
    const used = new Set(), D = bfs(start.cx, start.cy, blocked);
    const cell = o => { for (let k = 0; k < 60; k++) { const x = ri(o.x, o.x + o.w - 1), y = ri(o.y, o.y + o.h - 1), c = at(x, y); if (!used.has(c) && q2(x - o.cx, y - o.cy) > 2) { used.add(c); return { x: x + .5, y: y + .5 }; } } return null; };
    const put = (t, o) => { const c = cell(o); if (c) items.push({ t, ...c }); return !!c; };
    const open = rooms.filter(o => o !== start && !vaults.includes(o) && D[at(o.cx, o.cy)] >= 0), far = [...open].sort((a, b) => D[at(b.cx, b.cy)] - D[at(a.cx, a.cy)]);
    if (!open.length) return null;
    const button = (k, gi, o) => { const c = cell(o); if (c) buttons.push({ ...c, k, g: gi }); return !!c; };
    for (let i = 0; i < groups.length; i++) {
      const G = gates[i], v = vaults[i];
      if (G.k === 0) { if (!put(KEY, far[Math.min(i * 2 + ri(0, 1), far.length - 1)])) return null; put(KEY, pick(open)); } // deux clés par porte
      else if (G.k === 1) { const n = Math.min(open.length, 2 + (floor >> 1), 5), S = shuffle(open.slice()); for (let j = 0; j < n; j++) if (!button(1, i, S[j])) return null; }
      else { const o = pick(open); if (!button(2, i, o)) return null; const b = buttons[buttons.length - 1], P = bfs(b.x | 0, b.y | 0, new Set(groups.flatMap((c, j) => j === i ? [] : c))), d = P[at(v.cx, v.cy)]; if (d < 0) return null; G.secs = Math.ceil(d / 4.2 * 1.12 + 2); }
    }
    for (let j = floor > 2 ? 2 : 1; j--;) button(3, -1, pick(open));
    vaults.forEach(o => { if (o !== exit) { for (let i = 0; i < 4; i++) put(CHEST, o); put(FOOD, o); put(POTION, o); } });
    // nids, nourriture, or
    const nests = [], mobs = [];
    for (const o of rooms) {
      if (o === start) { put(FOOD, o); continue; }
      const n = vaults.includes(o) && o !== exit ? 0 : 1 + (R() < Math.min(.9, .3 + floor * .12) ? 1 : 0), kinds = count(floor);
      for (let i = 0; i < n; i++) {
        const c = { x: ri(o.x + 1, o.x + o.w - 2), y: ri(o.y + 1, o.y + o.h - 2) }, k = at(c.x, c.y);
        if (used.has(k) || q2(c.x - o.cx, c.y - o.cy) < 4 || nests.some(q => q2(q.x - c.x, q.y - c.y) < 7)) continue;
        used.add(k); g[k] = NEST; nests.push({ ...c, t: Math.floor(R() * kinds) });
      }
      for (let i = ri(3, 5 + Math.min(5, floor)); i--;) { const c = cell(o); if (c) mobs.push({ ...c, t: Math.floor(R() * kinds) }); }
      if (R() < .4) put(FOOD, o); for (let i = ri(1, 3); i--;) put(GOLD, o); if (R() < .18) put(POTION, o);
    }
    // pièges : surtout dans les couloirs, toujours contournables, jamais collés à une porte ou au départ
    const traps = [], inRoom = (x, y) => rooms.some(o => x >= o.x && x < o.x + o.w && y >= o.y && y < o.y + o.h), kindsT = floor === 1 ? [0, 0, 3] : floor === 2 ? [0, 0, 1, 3, 4] : [0, 0, 1, 2, 3, 4];
    for (let k = 0, n = Math.min(18, 4 + floor * 2); k < 900 && traps.length < n; k++) {
      const x = ri(2, N - 3), y = ri(2, N - 3), c = at(x, y); if (g[c] !== FLOOR || used.has(c) || (k < 600 && inRoom(x, y)) || q2(x - start.cx, y - start.cy) < 30 || q2(x - exit.cx, y - exit.cy) < 6) continue;
      if (doors.some(d => q2(d.x - x, d.y - y) < 5) || traps.some(t => q2(t.x - x, t.y - y) < 12) || nests.some(t => q2(t.x - x, t.y - y) < 3)) continue; used.add(c); traps.push({ x, y, t: pick(kindsT) });
    }
    // vérification : tout reste atteignable une fois les portes ouvertes, nids compris comme obstacles
    const bl = new Set(nests.map(q => at(q.x, q.y))), DD = bfs(start.cx, start.cy, bl), DK = bfs(start.cx, start.cy, new Set([...bl, ...blocked]));
    if (DD[at(exit.cx, exit.cy)] < 0 || buttons.some(b => DK[at(b.x | 0, b.y | 0)] < 0) || items.some(i => DD[at(i.x | 0, i.y | 0)] < 0 || i.t === KEY && DK[at(i.x | 0, i.y | 0)] < 0)) return null;
    return { g, rooms, start: { x: start.cx + .5, y: start.cy + .5 }, exit: { x: exit.cx + .5, y: exit.cy + .5 }, doors, gates, buttons, traps, items, nests, mobs, boss: floor % 3 === 0, seed, floor };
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
      this.seed = seed | 0; this.floor = 0; this.t = 0; this.tether = opt.tether || 0; this.ev = []; this.over = false; this.id = 1;
      this.heroes = classes.map(c => this.hero(c)); this.next();
    }
    hero(c) { const C = CLASSES[c]; return { c, x: 0, y: 0, a: Math.PI / 2, hp: C.hp, max: C.hp, lvl: 1, xp: 0, pots: 1, st: 0, cd: 0, swing: 0, hurt: 0, mv: 0, keys: 0, gold: 0, tot: 0, kills: 0, big: 0, dk: 0, slow: 0, up: SHOP.map(() => 0), bq: null, rd: 0, pc: -1, inp: { x: 0, y: 0, a: 0, p: -1 } }; }
    join(c) { const h = this.hero(c); this.heroes.push(h); this.place(h, 1); return h; }
    place(h, i) { const o = this.heroes.find(q => q !== h && q.st === 0), m = this.map.start; h.x = (o ? o.x : m.x) + (o ? 0 : i * .8 - .4); h.y = o ? o.y : m.y; }
    fx(t, x, y, v) { if (this.ev.length < 60) this.ev.push(v === undefined ? [t, r2(x), r2(y)] : [t, r2(x), r2(y), v]); }
    next() {
      this.floor++; const m = this.map = makeMap(this.seed, this.floor); this.sp = makeSpecies(this.seed, this.floor); this.mons = []; this.shots = []; this.loot = []; this.first = null; this.shop = null; this.trapCd = m.traps.map(() => 0); this.btn = m.buttons.map(() => 0); this.gt = m.gates.map(() => 0); this.ft = 0; this.flow = null;
      this.items = m.items.map(i => ({ ...i, on: 1 })); this.doors = m.doors.map(d => ({ ...d, on: 1 }));
      this.scale = 1 + .27 * (this.floor - 1);
      this.nests = m.nests.map(n => ({ ...n, hp: Math.round(75 * this.scale), max: Math.round(75 * this.scale), cd: .5 + Math.random() * 1.5 }));
      m.mobs.forEach(q => this.spawn(q.t, q.x, q.y)); if (m.boss) this.spawn(4, m.exit.x, m.exit.y);
      this.heroes.forEach((h, i) => { if (h.st === 1) { h.st = 0; h.hp = Math.round(h.max * .5); } h.x = m.start.x + i * .8 - .4; h.y = m.start.y; h.inv = 1.5; h.big = h.dk = h.slow = 0; });
      this.fx('floor', m.start.x, m.start.y);
    }
    spawn(t, x, y, mini = 0) { const M = this.sp[t], hp = M.hp * this.scale * (mini ? .4 : 1), m = { id: this.id++, t, x, y, a: 0, hp, max: hp, cd: Math.random(), hurt: 0, awake: 0, kx: 0, ky: 0, mini, r: mini ? M.r * .7 : M.r, ph: Math.random() * 6, dc: 1 + Math.random() * 2, wind: 0, dash: 0, loot: 0, flee: 0, sum: 6 }; this.mons.push(m); return m; }
    drop(t, x, y, n = 1) { if (this.loot.length < 60) this.loot.push({ id: this.id++, t, x, y, n, age: 0 }); }
    earn(h, n) { h.gold += n; h.tot += n; } // gold : la bourse à dépenser ; tot : le score
    openShop() { this.shop = { t: this.heroes.length > 1 ? 45 : 1e6 }; this.shots = []; for (const h of this.heroes) { h.bq = SHOP.map(() => 0); h.rd = 0; } }
    buy(h, u) {
      const S = SHOP[u]; if (!this.shop || !S || h.rd || h.up[u] >= S.max) return false; const p = price(u, h.up[u]); if (h.gold < p) return false;
      h.gold -= p; h.up[u]++; if (u === 1) { h.max += 70; if (!h.st) h.hp += 70; } if (u === 6) h.st ? h.meal = 1 : h.hp = Math.min(h.max, h.hp + 200); if (u === 7) h.pots++; if (u === 8) h.keys++; this.fx('buy', h.x, h.y); return true;
    }
    // demandes de l'invité : compteurs cumulés, donc un paquet perdu ou répété est sans effet
    ask(h, d) { if (!this.shop || d.f !== this.floor || !Array.isArray(d.q)) return; d.q.slice(0, SHOP.length).forEach((n, u) => { while (h.bq[u] < Math.min(99, n | 0)) { h.bq[u]++; this.buy(h, u); } }); if (d.r) h.rd = 1; }
    trap(h, n) {
      const T = this.map.traps[n], i = this.heroes.indexOf(h);
      if (T.t === 0) { if (spikes(this.t, T.x, T.y) === 2) { this.hurtHero(h, 45); this.trapCd[n] = .7; } return; }
      if (T.t === 3) { h.slow = 1.6; if (this.trapCd[n] <= 0) { this.trapCd[n] = 3; this.fx('trap', h.x, h.y, i * 10 + 3); } return; }
      this.trapCd[n] = 10; this.fx('trap', h.x, h.y, i * 10 + T.t);
      if (T.t === 1) for (const p of this.free(h.x, h.y, 2.2, 4 + Math.min(4, this.floor >> 1))) { const m = this.spawn(Math.random() * count(this.floor) | 0, p.x, p.y); m.awake = 1; m.tg = h; }
      if (T.t === 2) h.dk = 9;
      if (T.t === 4) { let k = Math.ceil(h.gold * .25); h.gold -= k; h.tot -= k; const P = this.free(h.x, h.y, 2.6, 6); P.forEach((p, j) => { const n = Math.ceil(k / (P.length - j)); k -= n; if (n > 0) this.drop(GOLD, p.x, p.y, n); }); }
    }
    // un héros tombé ou parti laisse ses clés sur place : l'étage reste toujours finissable
    dropKeys(h) { while (h.keys > 0) { h.keys--; this.drop(KEY, h.x, h.y); } }
    leave(h) { h.was = h.st; h.st = 2; this.dropKeys(h); }
    free(x, y, R, n) { const o = []; for (let k = 0; k < 80 && o.length < n; k++) { const a = Math.random() * 6.3, d = 1.2 + Math.random() * R, p = { x: x + Math.cos(a) * d, y: y + Math.sin(a) * d }; if (!hit(this.map.g, p.x, p.y, .35) && sight(this.map.g, { x, y }, p)) o.push(p); } return o; }
    get live() { return this.heroes.filter(h => h.st === 0); }
    bossUp() { return this.mons.some(m => m.t === 4); }
    distances() { const D = new Int16Array(N * N).fill(-1), g = this.map.g, q = []; for (const h of this.live) { const c = (h.y | 0) * N + (h.x | 0); if (D[c] < 0) { D[c] = 0; q.push(c); } } for (let h = 0; h < q.length; h++) { if (D[q[h]] > 26) break; for (const e of [1, -1, N, -N]) { const c = q[h] + e; if (D[c] < 0 && g[c] === FLOOR) { D[c] = D[q[h]] + 1; q.push(c); } } } this.flow = D; }
    hurtHero(h, d) { if (h.st || h.inv > 0) return; h.hp -= d * CLASSES[h.c].armor * Math.pow(.9, h.up[2]) * (1 + .17 * (this.floor - 1)); h.hurt = .18; this.fx('ouch', h.x, h.y); }
    hurtMon(m, d, by, dx = 0, dy = 0) {
      m.hp -= d; m.hurt = .12; m.awake = 1; if (m.t !== 4) { m.kx += dx; m.ky += dy; }
      if (m.hp <= 0 && !m.dead) {
        const M = this.sp[m.t]; m.dead = 1; this.fx('die', m.x, m.y, m.t);
        if (M.boss) for (const p of this.free(m.x, m.y, 2.5, 12)) this.drop(GOLD, p.x, p.y, 20);
        if (m.loot) this.drop(GOLD, m.x, m.y, m.loot);
        if (M.role === 'double' && !m.mini) for (const e of [-.25, .25]) { const q = this.spawn(m.t, m.x, m.y, 1); q.awake = 1; q.kx = e * 14; }
        if (by) { by.kills++; if (!m.mini) by.xp += M.xp; const need = 16 + by.lvl * 12; if (by.xp >= need) { by.xp -= need; by.lvl++; by.max += 35; by.hp = Math.min(by.max, by.hp + 70); this.fx('lvl', by.x, by.y, by.lvl); } }
      }
    }
    hurtNest(n, d, by) { if (n.hp <= 0) return; n.hp -= d; this.fx('chip', n.x + .5, n.y + .5); if (n.hp <= 0) { n.hp = 0; this.map.g[n.y * N + n.x] = FLOOR; this.fx('boom', n.x + .5, n.y + .5); if (by) this.earn(by, 15); } }
    aim(h) { // aide à la visée : l'ennemi le mieux placé devant soi
      let best = null, bs = 99; const g = this.map.g;
      const see = (x, y, extra) => { const dx = x - h.x, dy = y - h.y, d = Math.hypot(dx, dy); if (d > 8.5) return; const da = Math.abs(Math.atan2(Math.sin(Math.atan2(dy, dx) - h.a), Math.cos(Math.atan2(dy, dx) - h.a))), s = d * .3 + da * 3 + extra; if ((da < .65 || d < 1.8) && s < bs && (extra || sight(g, h, { x, y }))) { bs = s; best = Math.atan2(dy, dx); } };
      for (const m of this.mons) see(m.x, m.y, 0); for (const n of this.nests) if (n.hp > 0) { const k = { x: n.x + .5, y: n.y + .5 }, d = Math.hypot(k.x - h.x, k.y - h.y), f = Math.max(0, d - .85) / d; if (sight(g, h, { x: h.x + (k.x - h.x) * f, y: h.y + (k.y - h.y) * f })) see(k.x, k.y, .8); }
      return best === null ? h.a : best;
    }
    stepHero(h, dt) {
      const C = CLASSES[h.c], I = h.inp, g = this.map.g;
      h.cd -= dt; h.swing = Math.max(0, h.swing - dt); h.hurt = Math.max(0, h.hurt - dt); h.inv = Math.max(0, (h.inv || 0) - dt);
      h.dk = Math.max(0, h.dk - dt); h.slow = Math.max(0, h.slow - dt); h.hp -= dt * (1.3 + .15 * this.floor) * Math.pow(.88, h.up[5]); h.big = Math.max(0, h.big - dt); // la faim creuse avec la profondeur
      const ox = h.x, oy = h.y; h.mv = walk(g, h, I, dt, speedOf(h.c, h.up, h.slow > 0)) ? 1 : 0; if (h.mv) h.a = Math.atan2(I.y, I.x);
      if (this.tether) for (const o of this.live) if (o !== h && (Math.abs(h.x - o.x) > Math.max(this.tether, Math.abs(ox - o.x)) || Math.abs(h.y - o.y) > Math.max(this.tether * .6, Math.abs(oy - o.y)))) { h.x = ox; h.y = oy; }
      if (I.a && h.cd <= 0) {
        const a = this.aim(h), cx = Math.cos(a), cy = Math.sin(a), pow = (1 + .12 * (h.lvl - 1) + .15 * h.up[0]) * (h.big > 0 ? 2.5 : 1); h.a = a; h.cd = C.rate * Math.pow(.91, h.up[3]); h.swing = .16;
        const near = this.mons.filter(m => { const dx = m.x - h.x, dy = m.y - h.y, d = Math.hypot(dx, dy); return d < 1.15 + (h.big > 0 ? .6 : 0) + m.r && (dx * cx + dy * cy) / (d || 1) > .2; });
        if (near.length) { near.forEach(m => this.hurtMon(m, C.melee * pow, h, cx * 5, cy * 5)); this.fx('slash', h.x + cx * .7, h.y + cy * .7, r2(a)); }
        else { this.shots.push({ id: this.id++, k: C.kind, x: h.x + cx * .3, y: h.y + cy * .3, vx: cx * C.shotV, vy: cy * C.shotV, l: .85, d: C.shot * pow, by: h }); this.fx('shot', h.x, h.y, C.kind); }
      }
      if (I.p !== h.pc) { const go = h.pc >= 0 && I.p > h.pc; h.pc = I.p; if (go && h.pots > 0) { // compteur d'appuis : un appui bref n'est jamais perdu
        h.pots--; const R = 6.5; this.fx('bomb', h.x, h.y); for (const m of this.mons) if (Math.hypot(m.x - h.x, m.y - h.y) < R) this.hurtMon(m, 60 * (C.bomb || 1) * this.scale, h); for (const n of this.nests) if (Math.hypot(n.x + .5 - h.x, n.y + .5 - h.y) < R) this.hurtNest(n, 40 * (C.bomb || 1) * this.scale, h); } }
      for (const i of this.items) if (i.on && Math.abs(i.x - h.x) < .65 && Math.abs(i.y - h.y) < .65) {
        if (i.t === FOOD && h.hp > h.max - 30) continue; i.on = 0; this.fx('get', i.x, i.y, i.t);
        if (i.t === FOOD) h.hp = Math.min(h.max, h.hp + 110); if (i.t === GOLD) this.earn(h, 10); if (i.t === CHEST) this.earn(h, 50); if (i.t === KEY) h.keys++; if (i.t === POTION) h.pots++;
      }
      for (const l of this.loot) if (!l.off && l.age > .5 && Math.abs(l.x - h.x) < .65 && Math.abs(l.y - h.y) < .65) { if (l.t === FOOD && h.hp > h.max - 30) continue; l.off = 1; this.fx('get', l.x, l.y, l.t); if (l.t === GOLD) this.earn(h, l.n); if (l.t === KEY) h.keys++; if (l.t === FOOD) h.hp = Math.min(h.max, h.hp + 110); }
      this.map.traps.forEach((q, n) => { if ((this.trapCd[n] <= 0 || q.t === 3) && Math.abs(q.x + .5 - h.x) < .52 && Math.abs(q.y + .5 - h.y) < .52) this.trap(h, n); });
      this.map.buttons.forEach((b, n) => { if (!this.btn[n] && Math.abs(b.x - h.x) < .55 && Math.abs(b.y - h.y) < .55) this.press(b, n, h); });
      if (h.keys) for (const d of this.doors) if (d.on && !d.k && Math.abs(d.x + .5 - h.x) < 1.05 && Math.abs(d.y + .5 - h.y) < 1.05) { h.keys--; this.openGate(d.g); this.fx('door', d.x + .5, d.y + .5); break; }
      if (h.hp <= 0) { h.hp = 0; h.st = 1; this.dropKeys(h); this.fx('dead', h.x, h.y); }
    }
    openGate(gi) { for (const e of this.doors) if (e.g === gi) { e.on = 0; this.map.g[e.y * N + e.x] = FLOOR; } }
    press(b, n, h) {
      this.btn[n] = 1; const M = this.map, i = this.heroes.indexOf(h);
      if (b.k === 1) { this.earn(h, 15); const left = M.buttons.filter((q, j) => q.k === 1 && !this.btn[j]).length; this.fx('btn', b.x, b.y, left); if (!left) this.openGate(b.g); }
      if (b.k === 2) { this.gt[b.g] = M.gates[b.g].secs; this.openGate(b.g); this.fx('timer', b.x, b.y, this.gt[b.g]); }
      if (b.k === 3) { // bouton cadeau : que du bon
        const ev = ['or', 'geant', 'festin'], e = ev[Math.random() * ev.length | 0];
        if (e === 'or') for (const p of this.free(b.x, b.y, 3.5, 14)) this.drop(GOLD, p.x, p.y, 10);
        if (e === 'festin') for (const p of this.free(b.x, b.y, 2, 2)) this.drop(FOOD, p.x, p.y);
        if (e === 'geant') h.big = 12;
        this.fx('myst', b.x, b.y, i * 10 + ev.indexOf(e));
      }
    }
    stepGates(dt) {
      this.gt.forEach((t, gi) => { if (t <= 0) return; this.gt[gi] = t - dt; if (t - dt > 0) return; const G = this.map.gates[gi];
        if (this.live.some(h => h.x > G.x - 1.5 && h.x < G.x + G.w + 1.5 && h.y > G.y - 1.5 && h.y < G.y + G.h + 1.5)) { this.gt[gi] = .01; return; } // jamais refermée sur un héros
        for (const d of this.doors) if (d.g === gi) { d.on = 1; this.map.g[d.y * N + d.x] = GATE; for (const m of this.mons) if (Math.abs(m.x - d.x - .5) < .5 + m.r && Math.abs(m.y - d.y - .5) < .5 + m.r) this.hurtMon(m, 1e6); }
        this.map.buttons.forEach((b, n) => { if (b.g === gi) this.btn[n] = 0; }); this.fx('door', G.x + G.w / 2, G.y + G.h / 2); });
    }
    fire(m, a, v, d) { if (this.shots.length < 120) this.shots.push({ id: this.id++, k: 4, x: m.x, y: m.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, l: 2, d, foe: 1 }); }
    stepMon(m, dt) {
      const M = this.sp[m.t], g = this.map.g, D = M.dmg * (m.mini ? .6 : 1); m.cd -= dt; m.hurt = Math.max(0, m.hurt - dt); m.ph += dt;
      let T = null, d = 99; for (const h of this.live) { const e = Math.hypot(h.x - m.x, h.y - m.y); if (e < d) { d = e; T = h; } }
      if (m.tg && m.tg.st === 0) { T = m.tg; d = Math.hypot(T.x - m.x, T.y - m.y); } // embuscade : ne vise que celui qui l'a déclenchée
      if (!T) return; const f = this.flow, c = (m.y | 0) * N + (m.x | 0), fd = f[c]; if (!m.awake) { if (d < 9 && fd >= 0 && fd < 14) m.awake = 1; else return; }
      let dx = 0, dy = 0; const los = d < 9 && sight(g, m, T), shooter = M.role === 'tir' || (M.role === 'tir3' && !M.boss); m.flee = Math.max(0, m.flee - dt);
      if (m.flee > 0 && fd >= 0) { let b = -1; for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const e = f[c + j * N + i]; if (e > b) { b = e; dx = (m.x | 0) + i + .5 - m.x; dy = (m.y | 0) + j + .5 - m.y; } } }
      else if (los) { dx = (T.x - m.x) / d; dy = (T.y - m.y) / d; if (shooter && d < 6) { const s = d < 3.8 ? -1 : 0; dx *= s; dy *= s; } }
      else if (fd > 0) { let b = fd; for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const e = f[c + j * N + i]; if (e >= 0 && e < b) { b = e; dx = (m.x | 0) + i + .5 - m.x; dy = (m.y | 0) + j + .5 - m.y; } } }
      const l = Math.hypot(dx, dy) || 1; if (l > 1 || !los) { dx /= l; dy /= l; }
      let sp = M.speed * (1 + Math.min(.4, this.floor * .035)) * (m.mini ? 1.2 : 1); const reach = m.r + .42;
      if (los && !m.flee) {
        if (M.move === 'zigzag' && d > 1.3) { const z = Math.sin(m.ph * 6) * .95, ox = dx; dx -= dy * z; dy += ox * z; }
        if (M.move === 'bond') sp *= Math.max(.1, Math.sin(m.ph * 6)) * 1.9;
        if (M.move === 'charge') { m.dc -= dt; if (m.dash > 0) { m.dash -= dt; dx = m.dx; dy = m.dy; sp = 9.5; } else if (m.wind > 0) { m.wind -= dt; sp = 0; if (m.wind <= 0) { m.dash = .42; m.dx = (T.x - m.x) / d; m.dy = (T.y - m.y) / d; } } else if (m.dc <= 0 && d < 6 && d > 1.4) { m.wind = .5; m.dc = 2.6 + Math.random(); } }
      } else m.wind = m.dash = 0;
      m.mv = dx || dy ? 1 : 0; if (m.flee) m.a = Math.atan2(dy, dx); else if (d < 9) m.a = Math.atan2(T.y - m.y, T.x - m.x); else if (m.mv) m.a = Math.atan2(dy, dx);
      if (d > reach || shooter || m.flee) slide(g, m, dx * sp * dt, dy * sp * dt, Math.min(.42, m.r)); if (m.kx || m.ky) { slide(g, m, m.kx * dt, m.ky * dt, .3); m.kx *= .8; m.ky *= .8; if (Math.abs(m.kx) + Math.abs(m.ky) < .1) m.kx = m.ky = 0; }
      if (d < reach + .12 && m.cd <= 0 && !m.flee && !shooter) {
        this.hurtHero(T, D * (m.dash > 0 ? 1.5 : 1)); m.cd = M.boss ? .9 : .7;
        if (M.role === 'boum') { m.dead = 1; this.fx('boom', m.x, m.y); }
        if (M.role === 'voleur' && !T.inv) { const n = Math.min(T.gold, 5 + this.floor * 3); if (n) { T.gold -= n; T.tot -= n; m.loot += n; m.flee = 7; this.fx('vol', T.x, T.y, n); } }
      }
      if (shooter && los && m.cd <= 0) { const n = M.role === 'tir3' ? 3 : 1; for (let i = 0; i < n; i++) this.fire(m, m.a + (i - (n - 1) / 2) * .26, 5.8, D); m.cd = n > 1 ? 2 : 1.6; this.fx('hex', m.x, m.y); }
      if (M.boss && los) {
        m.bc = (m.bc ?? 1.5) - dt; m.sum -= dt;
        if (m.bc <= 0) { if (M.role === 'spirale') { m.sa = (m.sa || 0) + .55; for (const e of [0, 2.1, 4.2]) this.fire(m, m.sa + e, 4.6, 16); m.bc = .28; } else { const n = M.role === 'anneau' ? 16 : 7; for (let i = 0; i < n; i++) this.fire(m, m.a + (M.role === 'anneau' ? i / n * 6.283 : (i - 3) * .24), 5.2, 18); m.bc = M.role === 'anneau' ? 2.1 : 1.7; } this.fx('hex', m.x, m.y); }
        if (m.sum <= 0) { m.sum = 7; for (const p of this.free(m.x, m.y, 2.2, 3)) if (this.mons.length < 70) this.spawn(0, p.x, p.y).awake = 1; }
      }
    }
    step(dt = 1 / 30) {
      if (this.over) return; this.t += dt; if (this.shop) { this.shop.t -= dt; if (this.shop.t <= 0 || this.heroes.every(h => h.st === 2 || h.rd)) { this.next(); for (const h of this.heroes) if (h.meal) { h.meal = 0; h.hp = Math.min(h.max, h.hp + 200); } } return; }
    const g = this.map.g;
      this.heroes.forEach(h => { if (!h.st) this.stepHero(h, dt); });
      if (!this.live.length) { if (!this.heroes.some(h => h.st === 1)) return; this.over = true; return; }
      this.stepGates(dt); this.trapCd = this.trapCd.map(c => Math.max(0, c - dt)); for (const l of this.loot) l.age += dt; this.loot = this.loot.filter(l => !l.off);
      if ((this.ft -= dt) <= 0) { this.ft = .25; this.distances(); }
      for (const n of this.nests) if (n.hp > 0) { const D = this.flow, c = n.y * N + n.x, near = [1, -1, N, -N].filter(e => g[c + e] === FLOOR && D[c + e] >= 0 && D[c + e] < 13); if (!near.length) continue; n.cd -= dt; if (n.cd <= 0) { n.cd = Math.max(.9, 2.5 - this.floor * .14) * (this.live.length > 1 ? .7 : 1); if (this.mons.length < 70) { const e = near[Math.random() * near.length | 0]; this.spawn(n.t, (c + e) % N + .5, ((c + e) / N | 0) + .5); this.mons.at(-1).awake = 1; } } }
      this.mons.forEach(m => this.stepMon(m, dt));
      // les monstres s'écartent les uns des autres
      const M = this.mons; for (let i = 0; i < M.length; i++) for (let j = i + 1; j < M.length; j++) { const a = M[i], b = M[j], dx = b.x - a.x, dy = b.y - a.y, r = a.r + b.r, q = dx * dx + dy * dy; if (q < r * r && q > 1e-6) { const l = Math.sqrt(q), k = (r - l) / l * .3; if (a.t !== 4) slide(g, a, -dx * k, -dy * k, .3); if (b.t !== 4) slide(g, b, dx * k, dy * k, .3); } }
      for (const s of this.shots) for (let k = 0; k < 2 && s.l > 0; k++) {
        s.x += s.vx * dt / 2; s.y += s.vy * dt / 2; s.l -= dt / 2;
        const c = (s.y | 0) * N + (s.x | 0); if (g[c] !== FLOOR) { if (g[c] === NEST && !s.foe) this.hurtNest(this.nests.find(n => n.y * N + n.x === c), s.d, s.by); else this.fx('chip', s.x, s.y); s.l = 0; break; }
        if (s.foe) { for (const h of this.live) if (Math.hypot(h.x - s.x, h.y - s.y) < .42) { this.hurtHero(h, s.d); s.l = 0; break; } }
        else for (const m of M) if (!m.dead && Math.hypot(m.x - s.x, m.y - s.y) < m.r + .18) { this.hurtMon(m, s.d, s.by, s.vx * .25, s.vy * .25); s.l = 0; break; }
      }
      this.shots = this.shots.filter(s => s.l > 0); this.mons = M.filter(m => !m.dead);
      const e = this.map.exit, L = this.live, up = this.bossUp(), on = h => Math.hypot(h.x - e.x, h.y - e.y) < 1.3;
      if (!up && !this.first) { const h = L.find(on); if (h) { this.first = h; const b = 20 + 10 * this.floor; this.earn(h, b); if (this.heroes.length > 1) this.fx('first', h.x, h.y, this.heroes.indexOf(h) * 1000 + b); } }
      if (L.length && !up && L.every(on)) this.openShop();
    }
    snapshot(ev = this.ev) {
      const bits = a => a.map(o => o.on).join('');
      return { t: r2(this.t), sd: this.seed, f: this.floor, h: this.heroes.map(h => [r2(h.x), r2(h.y), r2(h.a), Math.ceil(h.hp), h.max, h.lvl, h.pots, h.c, h.st, h.swing > 0 ? 1 : 0, h.hurt > 0 ? 1 : 0, h.mv, h.keys, h.gold, h.kills, h.big > 0 ? 1 : 0, h.up, h.tot, h.rd, (h.dk > 0 ? 1 : 0) + (h.slow > 0 ? 2 : 0)]),
        m: this.mons.map(m => [m.id, m.t, r2(m.x), r2(m.y), r2(m.a), m.hurt > 0 ? 1 : m.wind > 0 ? 2 : 0, m.t === 4 ? r2(m.hp / m.max) : 1, m.mini]), p: this.shots.map(s => [s.id, s.k, r2(s.x), r2(s.y), r2(Math.atan2(s.vy, s.vx))]),
        it: bits(this.items), dr: bits(this.doors), n: this.nests.map(n => r2(n.hp / n.max)), l: this.loot.map(l => [l.id, l.t, r2(l.x), r2(l.y)]), bt: this.btn.join(''), gt: this.gt.map(t => Math.ceil(t)), tr: this.trapCd.map(c => c > 0 ? 1 : 0).join(''), sh: this.shop ? Math.max(1, Math.ceil(this.shop.t)) : 0, b: this.bossUp() ? 1 : 0, w: this.over ? 1 : 0, e: ev };
    }
  }
  root.Sim = { N, WALL, FLOOR, DOOR, NEST, GATE, CLASSES, SHOP, price, speedOf, spikes, makeSpecies, count, makeMap, Game, walk, clamp, rng };
  if (typeof module !== 'undefined') module.exports = root.Sim;
})(typeof window !== 'undefined' ? window : globalThis);
