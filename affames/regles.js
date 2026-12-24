// Règles d'étage, armes, murs fissurés, objet maudit, remise des prix. Chargé après sim.js, sans affichage ni réseau.
(function (root) {
  const S = root.Sim, { N, WALL, FLOOR, DOOR, NEST, GATE, CRACK, CRUMB, BARREL, rng, clamp, Game } = S, LAST = 9;
  const at = (x, y) => (y | 0) * N + (x | 0), hyp = Math.hypot, r2 = n => Math.round(n * 100) / 100, P = Game.prototype;

  // ----- les règles : une par étage de 2 à 6, deux déjà vues aux étages 7 et 8, le casse au dernier -----
  const RULES = [
    { name: 'Portails', txt: 'Deux portails de même couleur sont reliés. Tout y passe, et l’autre joueur est aspiré avec toi.' },
    { name: 'Guerre des espèces', txt: 'Les oranges et les violets se détestent. Attire les uns chez les autres.' },
    { name: 'Ver foreur', txt: 'Il creuse les murs pour te trouver. Il tourne mal : esquive-le, ou frappe-le pour le chasser.' },
    { name: 'Patinoire', txt: 'Tout glisse, et tu peux pousser l’autre.' },
    { name: 'Enchaînés', txt: 'Une corde vous relie. Tendue, elle fauche les monstres.' },
    { name: 'Marée', txt: 'Les salles basses se noient à marée haute. Certaines grilles ne s’ouvrent qu’à ce moment-là.' },
    { name: 'Wagonnets', txt: 'Monte dans un wagon à l’arrêt : il écrase tout, et embarque l’autre s’il traîne trop loin.' },
    { name: 'Murs qui pivotent', txt: 'Marche sur un levier : les murs rouges et bleus s’inversent. Ils écrasent les monstres.' },
    { name: 'Rapetissés', txt: 'Tu es minuscule. Casse les miettes géantes pour manger, et méfie-toi des souris.' },
    { name: 'Réaction en chaîne', txt: 'Des tonneaux et des troupeaux explosifs. Une étincelle suffit.' },
    { name: 'Le casse', txt: 'Vole le trésor du Roi affamé au fond du donjon, puis ressors par où tu es entré.' }
  ];
  const [PORT, WAR, WORM, ICE, ROPE, TIDE, RAIL, PIVOT, TINY, CHAIN, HEIST] = RULES.map((_, i) => i);
  // mélanges impossibles ou illisibles
  const CLASH = [[PORT, ROPE], [RAIL, ROPE], [WORM, PIVOT], [WORM, PORT], [ICE, TIDE], [RAIL, PIVOT], [PIVOT, ROPE], [WORM, TIDE]].map(p => p.join());
  const fits = (a, b) => a !== b && !CLASH.includes(a + ',' + b) && !CLASH.includes(b + ',' + a);
  function plan(seed, solo) { // rend la liste des règles de chaque étage, dans l'ordre
    const R = rng(seed ^ 0x3c6ef372), pool = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].filter(r => !(solo && r === ROPE)), out = [[]];
    for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
    const five = pool.slice(0, 5); five.forEach(r => out.push([r])); const pairs = []; for (const a of five) for (const b of five) if (a < b && fits(a, b)) pairs.push([a, b]);
    const a = pairs[Math.floor(R() * pairs.length)], rest = pairs.filter(q => q !== a), free = rest.filter(q => !q.some(r => a.includes(r))), b = (free.length ? free : rest)[Math.floor(R() * (free.length || rest.length))]; out.push(a, b || a, [HEIST]); return out;
  }

  // ----- armes trouvées par terre : elles remplacent l'attaque du héros, puis cassent -----
  const WEAP = [
    { name: 'Marteau', uses: 24, rate: .62, dmg: 62, reach: 1.75, cone: -.1, push: 11, v: 11, far: .75 }, { name: 'Boomerang', uses: 32, rate: .5, dmg: 26 }, { name: 'Tromblon', uses: 20, rate: .72, dmg: 23 },
    { name: 'Lance', uses: 38, rate: .34, dmg: 46, reach: 2.9, cone: .72, push: 3, v: 17, far: .85 }, { name: 'Poêle à frire', uses: 42, rate: .4, dmg: 30, reach: 1.45, cone: .1, push: 8, v: 13, far: .85 }
  ];
  // ----- l'objet maudit : une force énorme, un défaut énorme, et il colle à qui touche son porteur -----
  const CURSE = [
    { name: 'Couronne du glouton', txt: 'dégâts doublés, faim triplée' }, { name: 'Bottes folles', txt: 'course folle, impossible de s’arrêter' },
    { name: 'Collier aimanté', txt: 'il attire tout l’or, et tous les monstres' }, { name: 'Anneau de verre', txt: 'frappe deux fois plus vite, souffre deux fois plus' }
  ];
  const WEAPON = 5, CURSED = 6;

  // ----- marée : 0 basse, 1 haute -----
  const tide = t => { const p = t % 26; return p < 11 ? 0 : p < 13.5 ? (p - 11) / 2.5 : p < 22 ? 1 : p < 24.5 ? 1 - (p - 22) / 2.5 : 0; };

  // ----- décor : appelé à la fin de la génération, rend faux si la carte ne convient pas -----
  S.decorate = function (m, rules, bfs, blocked) {
    const R = rng(m.seed ^ 0x1f123bb5), ri = (a, b) => a + Math.floor(R() * (b - a + 1)), pick = a => a[Math.floor(R() * a.length)], g = m.g, F = m.floor, has = r => rules.includes(r), start = m.sr, exit = m.er;
    const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    const used = new Set([...m.items, ...m.buttons].map(i => at(i.x, i.y))); m.traps.concat(m.nests).forEach(t => used.add(at(t.x, t.y)));
    const door = (x, y, d = 5) => m.doors.some(q => (q.x - x) ** 2 + (q.y - y) ** 2 < d), D = bfs(start.cx, start.cy, blocked), open = m.rooms.filter(o => D[at(o.cx, o.cy)] >= 0), inner = open.filter(o => o !== start && o !== exit);
    const cell = (o, pad = 0, dist = 2) => { for (let k = 0; k < 70; k++) { const x = ri(o.x + pad, o.x + o.w - 1 - pad), y = ri(o.y + pad, o.y + o.h - 1 - pad), c = at(x, y); if (g[c] === FLOOR && !used.has(c) && (x - o.cx) ** 2 + (y - o.cy) ** 2 > dist && !door(x, y)) { used.add(c); return { x, y }; } } return null; };
    Object.assign(m, { rules, blocks: [], secrets: [], portals: [], rails: [], pivots: [], levers: [], low: null, tres: null });
    const block = (k, x, y, hp) => { m.blocks.push({ k, x, y, hp }); g[at(x, y)] = [CRACK, CRUMB, BARREL][k]; };
    const item = (t, x, y, k) => { m.items.push(k === undefined ? { t, x: x + .5, y: y + .5 } : { t, x: x + .5, y: y + .5, k }); used.add(at(x, y)); };

    // salles secrètes de trois cases sur trois, derrière un mur fissuré
    const want = F === 1 ? 1 : F < 5 ? 2 : 3, wall = (x0, y0, x1, y1) => { if (x0 < 1 || y0 < 2 || x1 > N - 2 || y1 > N - 2) return false; for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (g[at(x, y)]) return false; return true; };
    for (let k = 0; k < 500 && m.secrets.length < want; k++) {
      const o = pick(m.rooms), s = ri(0, 3); let cx, cy, x, y, fx, fy;
      if (s < 2) { cy = ri(o.y + 1, o.y + o.h - 2); cx = s ? o.x + o.w : o.x - 1; x = s ? cx + 1 : cx - 3; y = cy - 1; fx = s ? cx - 1 : cx + 1; fy = cy; } else { cx = ri(o.x + 1, o.x + o.w - 2); cy = s === 3 ? o.y + o.h : o.y - 1; y = s === 3 ? cy + 1 : cy - 3; x = cx - 1; fx = cx; fy = s === 3 ? cy - 1 : cy + 1; }
      if (g[at(fx, fy)] !== FLOOR || g[at(cx, cy)] || (s < 2 ? g[at(cx, cy - 1)] || g[at(cx, cy + 1)] : g[at(cx - 1, cy)] || g[at(cx + 1, cy)])) continue;
      if (!(s === 0 ? wall(x - 1, y - 1, x + 3 - 1, y + 3) : s === 1 ? wall(x, y - 1, x + 3, y + 3) : s === 2 ? wall(x - 1, y - 1, x + 3, y + 2) : wall(x - 1, y, x + 3, y + 3))) continue;
      m.secrets.push({ x, y, b: m.blocks.length }); block(0, cx, cy, 1); for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) g[at(x + i, y + j)] = FLOOR;
      const n = m.secrets.length, cursed = F === m.cf && n === 1; item(4, x, y + 1); item(4, x + 2, y + 1); item(1, x, y); item(1, x + 2, y); if (cursed) item(CURSED, x + 1, y + 1, m.ck); else item(n % 2 ? WEAPON : 3, x + 1, y + 1, n % 2 ? ri(0, WEAP.length - 1) : undefined);
    }
    if (!m.secrets.length) return false;
    // armes : une près du départ au premier étage, puis au fil des salles
    { const L = F === 1 ? [start, ...shuffle(inner).slice(0, 2)] : shuffle(inner).slice(0, 2); for (const o of L) { const c = cell(o); if (c) item(WEAPON, c.x, c.y, ri(0, WEAP.length - 1)); } }

    if (has(PORT)) { const L = shuffle(open); for (let n = 0; n < 2; n++) { let b = null; for (const p of L) for (const q of L) if (p !== q && !p.po && !q.po) { const d = Math.abs(p.cx - q.cx) + Math.abs(p.cy - q.cy); if (d > 16 && (!b || d > b.d)) b = { p, q, d }; } if (!b) { if (!n) return false; break; } for (const o of [b.p, b.q]) { const c = cell(o, 1); if (!c) return false; o.po = 1; m.portals.push(c); } } }
    if (has(TIDE)) {
      const L = shuffle(inner).slice(0, Math.max(3, inner.length * .55 | 0)); if (L.length < 2) return false; m.low = new Uint8Array(N * N); for (const o of L) for (let y = o.y; y < o.y + o.h; y++) for (let x = o.x; x < o.x + o.w; x++) m.low[at(x, y)] = 1;
      m.gates.forEach((q, i) => { if (q.o === exit || m.gates.some(z => z.k === 3)) return; if (q.k === 2) { const n = m.buttons.findIndex(b => b.g === i); m.buttons.splice(n, 1); } q.k = 3; m.doors.forEach(d => { if (d.g === i) { d.k = 3; g[at(d.x, d.y)] = GATE; } }); });
    }
    if (has(RAIL)) {
      const bl = new Set([...blocked, ...m.nests.map(q => at(q.x, q.y)), ...m.blocks.map(q => at(q.x, q.y))]), taken = new Set(), pairs = []; for (const p of open) for (const q of open) if (p.i < q.i) pairs.push([p, q]);
      for (const [p, q] of shuffle(pairs)) {
        if (m.rails.length > 1) break; const a = { x: p.cx, y: p.cy }, b = { x: q.cx, y: q.cy }; if ([p, q].includes(start) && F < 3) continue; const Q = bfs(b.x, b.y, bl), d = Q[at(a.x, a.y)]; if (d < 16 || d > 60) continue;
        const L = [a]; let c = at(a.x, a.y), dir = 1; while (Q[c] > 0) { const e = [dir, 1, -1, N, -N].find(e => Q[c + e] === Q[c] - 1); dir = e; c += e; L.push({ x: c % N, y: c / N | 0 }); }
        if (L.filter(c => taken.has(at(c.x, c.y))).length > 3) continue; L.forEach(c => taken.add(at(c.x, c.y))); m.rails.push(L);
      }
      if (!m.rails.length) return false; m.traps = m.traps.filter(t => !taken.has(at(t.x, t.y)));
    }
    if (has(PIVOT)) {
      for (const o of shuffle(inner.concat(exit === start || D[at(exit.cx, exit.cy)] < 0 ? [] : [exit]))) { if (m.pivots.length > 6) break;
        const c = []; for (let x = o.x; x < o.x + o.w; x++) for (const y of [o.y - 1, o.y + o.h]) if (g[at(x, y)]) c.push(at(x, y)); for (let y = o.y; y < o.y + o.h; y++) for (const x of [o.x - 1, o.x + o.w]) if (g[at(x, y)]) c.push(at(x, y));
        while (c.length) { const G = [c.pop()]; for (let i = 0; i < G.length; i++) for (let j = c.length; j--;) if ([1, -1, N, -N].includes(c[j] - G[i])) G.push(c.splice(j, 1)[0]); if (G.length < 4 && G.every(k => g[k] === FLOOR && !used.has(k) && !door(k % N, k / N | 0)) && !m.pivots.some(p => p.cells.some(k => Math.abs(k % N - G[0] % N) + Math.abs((k / N | 0) - (G[0] / N | 0)) < 5))) m.pivots.push({ k: m.pivots.length % 2, cells: G.sort((a, b) => a - b) }); } }
      if (m.pivots.length < 3) return false; for (const o of [start, ...shuffle(inner).slice(0, 4)]) { const c = cell(o, 1); if (c) m.levers.push(c); }
    }
    if (has(TINY)) { m.mobs = m.mobs.filter((_, i) => i % 5 < 3); for (const o of shuffle(open)) for (let i = 0; i < 1 + (R() < .5 ? 1 : 0); i++) { const c = cell(o, 1); if (c) block(1, c.x, c.y, 60); } m.items = m.items.filter((t, i) => t.t !== 0 || i % 2); }
    if (has(CHAIN)) for (const o of shuffle(open)) { const c = o === start ? null : cell(o, 1); if (!c) continue; let x = c.x, y = c.y; block(2, x, y, 1); for (let i = ri(1, 3); i--;) { const [dx, dy] = pick([[1, 0], [-1, 0], [0, 1], [0, -1]]), X = x + dx, Y = y + dy; if (X > o.x && Y > o.y && X < o.x + o.w - 1 && Y < o.y + o.h - 1 && (X !== o.cx || Y !== o.cy) && g[at(X, Y)] === FLOOR && !used.has(at(X, Y))) { used.add(at(X, Y)); block(2, X, Y, 1); x = X; y = Y; } } }
    if (has(CHAIN)) m.mobs.forEach((q, i) => { if (i % 2) q.t = 1; });
    if (has(HEIST)) { m.tres = { ...m.exit }; m.exit = { ...m.start }; }
    const off = new Set(m.blocks.map(b => at(b.x, b.y))); m.mobs = m.mobs.filter(q => !off.has(at(q.x, q.y)));
    // rien d'essentiel ne doit être derrière un tonneau ou une miette
    const E = bfs(start.cx, start.cy, new Set([...m.nests.map(q => at(q.x, q.y)), ...off])), ok = p => E[at(p.x, p.y)] >= 0; return ok(m.exit) && (!m.tres || ok(m.tres)) && m.buttons.every(ok) && m.items.every(i => i.t !== 2 || ok(i)) && m.levers.every(ok);
  };

  // ----- espèces retouchées par la règle -----
  S.tweak = function (sp, floor, rules) {
    if (rules.includes(TINY)) sp.forEach((q, i) => { const k = q.boss ? 1.15 : 1.5; if (!i) { q.body = 'souris'; q.name = 'Souris énorme'; q.hue = 30; q.horns = 0; q.eyes = 2; q.spikes = false; q.antenna = false; q.tail = true; } q.size *= k; q.r *= k; q.hp *= q.boss ? 1.1 : 1.55; q.dmg *= 1.15; });
    if (rules.includes(CHAIN)) Object.assign(sp[1], { role: 'boum', move: 'marche', hp: 11, dmg: 30, speed: 3.4, name: sp[1].name.split(' ')[0] + ' explosif' });
    if (rules.includes(HEIST)) Object.assign(sp[4], { name: 'le Roi affamé', body: 'blob', hue: 44, size: 3.3, r: 1.1, hp: 1100, dmg: 36, speed: 2.9, role: 'anneau', move: 'charge', eyes: 2, teeth: 5, spots: false });
    return sp;
  };

  // ----- mise en place d'un étage -----
  P.setRules = function () {
    const m = this.map, h = r => m.rules.includes(r); this.rl = m.rules; this.dug = []; this.blk = m.blocks.map(b => b.hp); this.fuse = []; this.t0 = this.t; this.lv = m.levers.map(() => 0); this.pvS = 0; this.pvT = 20; this.pvc = m.pivots.map(() => 0); this.tr = m.tres ? { x: m.tres.x, y: m.tres.y, by: -1, on: 0 } : null;
    this.carts = m.rails.map((_, r) => ({ r, s: 0, d: 0, w: 4 + r * 3, x: 0, y: 0, a: 0 })); this.worm = h(WORM) ? { st: 0, t: 12, x: 0, y: 0, a: 0, seg: [], hp: 0, max: 130 * this.scale * (1 + .25 * Math.max(0, this.crew - 2)) } : null; this.aw = null;
    this.heroes.forEach((q, i) => q.i = i); for (const q of this.heroes) { q.s = { eat: 0, trap: 0, kill: 0, ouch: 0, run: 0, brk: 0, lost: 0, gold: 0, curse: 0, wet: 0, pot: 0 }; q.ride = -1; q.rl = 0; q.pt = -1; q.vx = q.vy = 0; } this.placeCarts(); this.stepPivots(0);
  };
  const bitsOf = (G, h) => (h.dk > 0 ? 1 : 0) + (h.slow > 0 ? 2 : 0) + (h.ride >= 0 ? 4 : 0) + (h.cu === 1 ? 8 : 0) + (G.tr && G.tr.by === G.heroes.indexOf(h) ? 16 : 0) + (G.wet(h) ? 32 : 0) + (h.id > 5 ? 64 : 0);
  P.bits = function (h) { return bitsOf(this, h); };
  P.level = function () { return this.map.low ? tide(this.t - this.t0) : 0; };
  P.wet = function (o) { return !!this.map.low && this.map.low[at(o.x, o.y)] === 1 && this.level() > .5; };

  // ----- blocs : murs fissurés, miettes, tonneaux -----
  P.hitBlock = function (c, d, by, strong) {
    const n = this.map.blocks.findIndex((b, i) => this.blk[i] > 0 && at(b.x, b.y) === c); if (n < 0) return; const b = this.map.blocks[n], x = b.x + .5, y = b.y + .5; if (b.k === 0 && !strong) { this.fx('tok', x, y); return; }
    this.blk[n] -= b.k ? d : 9; if (this.blk[n] > 0) { this.fx('chip', x, y); return; } this.blk[n] = 0; this.map.g[c] = FLOOR; if (by) by.s.brk++;
    if (b.k === 0) this.fx('crack', x, y); if (b.k === 1) { this.fx('miam', x, y); for (const [i, j] of [[-.3, 0], [.3, .1]]) this.drop(0, x + i, y + j); } if (b.k === 2) this.fuse.push({ t: .1, x, y, r: 2.5, d: 70 * this.scale, hd: 34, by });
  };
  P.blast = function (q) {
    const { x, y, r, d, hd, by } = q; this.fx('boum', x, y, r); for (const m of this.mons) { const e = hyp(m.x - x, m.y - y); if (!m.dead && e < r + m.r) this.hurtMon(m, d * (m.t === 4 ? .5 : 1), by, (m.x - x) / (e || 1) * 9, (m.y - y) / (e || 1) * 9); }
    for (const h of this.live) { const e = hyp(h.x - x, h.y - y); if (hd && e < r * .8 && h.ride < 0) { this.hurtHero(h, hd); this.shove(h, (h.x - x) / (e || 1) * 7, (h.y - y) / (e || 1) * 7); } }
    for (const n of this.nests) if (n.hp > 0 && hyp(n.x + .5 - x, n.y + .5 - y) < r + .4) this.hurtNest(n, d, by); this.crush(x, y, r, by); if (this.worm?.st === 2 && hyp(this.worm.x - x, this.worm.y - y) < r + .6) this.hurtWorm(d, by);
  };
  P.crush = function (x, y, r, by) { this.map.blocks.forEach((b, i) => { if (this.blk[i] > 0 && hyp(b.x + .5 - x, b.y + .5 - y) < r + .3) this.hitBlock(at(b.x, b.y), 1e4, by, 1); }); };
  P.shove = function (h, x, y) { h.px = (h.px || 0) + x; h.py = (h.py || 0) + y; };

  // ----- armes -----
  P.strike = function (h, a, pow) { // rend faux si le héros se bat à sa façon
    if (h.w < 0) return false; const W = WEAP[h.w], cx = Math.cos(a), cy = Math.sin(a), d = W.dmg * pow; h.cd = W.rate * Math.pow(.91, h.up[3]) * (h.cu === 3 ? .5 : 1);
    if (h.w === 1) this.shots.push({ id: this.id++, k: 5, x: h.x + cx * .3, y: h.y + cy * .3, vx: cx * 12, vy: cy * 12, l: 4, d, by: h, bk: 0, t: 0, hit: [] });
    else if (h.w === 2) { for (let i = 0; i < 7; i++) { const e = a + (i - 3) * .11; this.shots.push({ id: this.id++, k: 6, x: h.x + cx * .3, y: h.y + cy * .3, vx: Math.cos(e) * 15, vy: Math.sin(e) * 15, l: .5, d, by: h }); } this.shove(h, -cx * 5, -cy * 5); }
    else if (!this.mons.some(m => hyp(m.x - h.x, m.y - h.y) < Math.min(W.reach, 1.9) + m.r) && !this.nests.some(n => n.hp > 0 && hyp(n.x + .5 - h.x, n.y + .5 - h.y) < W.reach + .5) && this.map.g[at(h.x + cx * .9, h.y + cy * .9)] <= S.GATE && !(h.w === 4 && this.shots.some(s => s.foe && hyp(s.x - h.x, s.y - h.y) < 1.9)))
      this.shots.push({ id: this.id++, k: [8, 0, 0, 9, 10][h.w], x: h.x + cx * .3, y: h.y + cy * .3, vx: cx * W.v, vy: cy * W.v, l: .85, d: d * W.far, by: h, hit: [], bn: 2 }); // personne à portée : l'arme se lance et traverse les monstres
    else {
      for (const m of this.mons) { const dx = m.x - h.x, dy = m.y - h.y, e = hyp(dx, dy) || 1; if (e < W.reach + m.r && (dx * cx + dy * cy) / e > (e < .9 ? 0 : W.cone)) { this.hurtMon(m, d, h, cx * W.push, cy * W.push); if (h.w === 4 && m.dead && !m.mini && Math.random() < .16) this.drop(0, m.x, m.y); } }
      for (const n of this.nests) { const dx = n.x + .5 - h.x, dy = n.y + .5 - h.y, e = hyp(dx, dy); if (n.hp > 0 && e < W.reach + .5 && (dx * cx + dy * cy) / e > .3) this.hurtNest(n, d, h); }
      for (let e = .5; e <= (h.w === 3 ? W.reach : 1.3); e += .4) this.hitBlock(at(h.x + cx * e, h.y + cy * e), d, h, h.w === 0); if (h.w === 0) this.crush(h.x + cx * .8, h.y + cy * .8, .75, h);
      if (h.w === 4) for (const s of this.shots) if (s.foe && hyp(s.x - h.x, s.y - h.y) < 1.9) { s.foe = 0; s.by = h; s.vx *= -1.7; s.vy *= -1.7; s.d *= 3; s.l = 1.5; this.fx('ting', s.x, s.y); }
      if (this.worm?.st === 2 && this.worm.seg.some(q => hyp(q[0] - h.x, q[1] - h.y) < W.reach + .5)) this.hurtWorm(d, h);
    }
    this.fx('arme', h.x + cx * .6, h.y + cy * .6, h.w * 10 + r2(((a % 6.2832) + 6.2832) % 6.2832)); if (--h.wn <= 0) { this.fx('casse', h.x, h.y, this.heroes.indexOf(h) * 10 + h.w); h.w = -1; } return true;
  };
  P.stepBoomerang = function (s, dt) { // aller, puis retour à travers les murs en ramassant ce qui traîne
    s.t += dt; const h = s.by; if (h.st) { s.l = 0; return; } if (!s.bk && s.t > .42) { s.bk = 1; s.hit = []; } if (s.bk) { const dx = h.x - s.x, dy = h.y - s.y, d = hyp(dx, dy); if (d < .6) { s.l = 0; return; } s.vx = dx / d * 14; s.vy = dy / d * 14; }
    for (const i of this.items) if (i.on && i.t !== WEAPON && i.t !== CURSED && hyp(i.x - s.x, i.y - s.y) < .75) this.takeItem(h, i); for (const l of this.loot) if (!l.off && l.t !== WEAPON && l.t !== CURSED && l.age > .3 && hyp(l.x - s.x, l.y - s.y) < .75) this.takeLoot(h, l);
  };
  P.grabWeapon = function (h, k, n) { const i = this.heroes.indexOf(h); if (h.w >= 0) { this.drop(WEAPON, h.x, h.y, h.wn); const l = this.loot.at(-1); l.k = h.w; l.no = i; } h.w = k; h.wn = n || WEAP[k].uses; this.fx('prend', h.x, h.y, i * 10 + k); };
  P.grabCurse = function (h, k) { h.cu = k; h.ct = 3; this.fx('maudit', h.x, h.y, this.heroes.indexOf(h) * 10 + k); };

  // ----- le ver : sous terre, il gronde ; en surface, il creuse vers un héros -----
  P.hurtWorm = function (d, by) { const w = this.worm; if (!w || w.st !== 2) return; w.hp -= d; w.hurt = .12; if (w.hp > 0) return; w.st = 0; w.t = 30; this.fx('ver', w.x, w.y, 2); for (const p of this.free(w.x, w.y, 2, 8)) this.drop(1, p.x, p.y, 10); if (by) by.kills++; };
  P.dig = function (x, y) {
    const c = at(x, y), g = this.map.g, v = g[c]; if (x < 2 || y < 2 || x >= N - 2 || y >= N - 2 || v === FLOOR) return;
    if (v === WALL) { this.dug.push(c); g[c] = FLOOR; } else if (v === DOOR || v === GATE) { const d = this.doors.find(d => at(d.x, d.y) === c); if (d) { d.on = 0; g[c] = FLOOR; } } else if (v === NEST) { const n = this.nests.find(n => at(n.x, n.y) === c); if (n) this.hurtNest(n, 1e6); } else this.hitBlock(c, 1e4, null, 1);
  };
  P.stepWorm = function (dt) {
    const w = this.worm, L = this.live; if (!w || !L.length) return; w.t -= dt; w.hurt = Math.max(0, (w.hurt || 0) - dt);
    if (w.st === 0) { if (w.t > 0) return; const T = L[Math.random() * L.length | 0]; let a = 0, x = 0, y = 0; for (let k = 0; k < 40; k++) { a = Math.random() * 6.283; x = T.x + Math.cos(a) * 8; y = T.y + Math.sin(a) * 8; if (x > 4 && y > 4 && x < N - 4 && y < N - 4) break; } Object.assign(w, { st: 1, t: 2, x: clamp(x, 4, N - 4), y: clamp(y, 4, N - 4), tg: T, hp: w.max, seg: [] }); w.a = Math.atan2(T.y - w.y, T.x - w.x); this.fx('ver', w.x, w.y, 0); return; }
    if (w.st === 1) { if (w.t <= 0) { w.st = 2; w.t = 7; this.fx('ver', w.x, w.y, 1); } return; }
    if (w.t <= 0) { w.st = 0; w.t = 13 + Math.random() * 5; this.fx('ver', w.x, w.y, 1); return; }
    if (w.tg.st) w.tg = L[0]; const T = w.tg, e = Math.atan2(T.y - w.y, T.x - w.x) - w.a, v = 3.3; w.a += clamp(Math.atan2(Math.sin(e), Math.cos(e)), -1.6 * dt, 1.6 * dt); w.x = clamp(w.x + Math.cos(w.a) * v * dt, 3, N - 3); w.y = clamp(w.y + Math.sin(w.a) * v * dt, 3, N - 3);
    const q = w.seg[0]; if (!q || hyp(q[0] - w.x, q[1] - w.y) > .55) { w.seg.unshift([r2(w.x), r2(w.y)]); if (w.seg.length > 9) w.seg.pop(); }
    for (const [i, j] of [[0, 0], [.62, 0], [-.62, 0], [0, .62], [0, -.62], [.45, .45], [-.45, .45], [.45, -.45], [-.45, -.45]]) this.dig(w.x + i | 0, w.y + j | 0);
    for (const m of this.mons) if (!m.dead && w.seg.some(s => hyp(s[0] - m.x, s[1] - m.y) < .7 + m.r)) this.hurtMon(m, m.t === 4 ? 90 * dt : 1e5, null);
    for (const h of L) if (w.seg.some((s, i) => hyp(s[0] - h.x, s[1] - h.y) < (i ? .5 : .85)) && !(h.inv > 0)) { this.hurtHero(h, 24); h.inv = 1.3; const d = hyp(h.x - w.x, h.y - w.y) || 1; this.shove(h, (h.x - w.x) / d * 9, (h.y - w.y) / d * 9); }
  };

  // ----- wagonnets -----
  P.far = (a, b) => Math.abs(a.x - b.x) > S.BOX[0] || Math.abs(a.y - b.y) > S.BOX[1]; // hors de l'écran commun
  P.placeCarts = function () { for (const c of this.carts) { const L = this.map.rails[c.r], i = Math.min(L.length - 1, Math.floor(c.s)), j = Math.min(L.length - 1, i + 1), f = c.s - i; c.x = L[i].x + (L[j].x - L[i].x) * f + .5; c.y = L[i].y + (L[j].y - L[i].y) * f + .5; if (i !== j) c.a = Math.atan2(L[j].y - L[i].y, L[j].x - L[i].x); } };
  P.stepCarts = function (dt) {
    for (const c of this.carts) {
      const n = this.carts.indexOf(c), end = this.map.rails[c.r].length - 1, on = this.live.filter(h => h.ride === n);
      if (!c.d) { c.w -= dt; for (const h of this.live) if (h.ride < 0 && h.rl <= 0 && hyp(h.x - c.x, h.y - c.y) < .8) { h.ride = n; c.w = Math.min(c.w, .7); this.fx('monte', c.x, c.y); } if (c.w <= 0) { c.d = c.s < 1 ? 1 : -1; c.v = 2; this.fx('wagon', c.x, c.y); } }
      else { c.v = Math.min(9, c.v + dt * 9); c.s = clamp(c.s + c.d * c.v * dt, 0, end); if (c.s <= 0 || c.s >= end) { c.d = 0; c.w = 8; for (const h of on) { h.ride = -1; h.rl = 2.5; } } }
      this.placeCarts(); for (const h of this.live) if (on.length && h.ride < 0 && this.far(h, c)) { h.ride = n; on.push(h); } on.forEach((h, i) => { if (h.ride === n) { h.x = c.x + (on.length > 1 ? (i - (on.length - 1) / 2) * .45 : 0); h.y = c.y; } }); if (!c.d) continue;
      for (const m of this.mons) if (!m.dead && hyp(m.x - c.x, m.y - c.y) < .6 + m.r) this.hurtMon(m, m.t === 4 ? 40 : 1e5, on[0], c.d * Math.cos(c.a) * 6, c.d * Math.sin(c.a) * 6);
      for (const h of this.live) if (h.ride < 0 && !(h.inv > 0) && hyp(h.x - c.x, h.y - c.y) < .7) { this.hurtHero(h, 34); h.inv = .9; const s = (h.x - c.x) * -Math.sin(c.a) + (h.y - c.y) * Math.cos(c.a) < 0 ? -1 : 1; this.shove(h, -Math.sin(c.a) * 9 * s, Math.cos(c.a) * 9 * s); }
    }
  };

  // ----- murs qui pivotent : rouges ou bleus, et tout seuls au bout de vingt secondes -----
  P.flip = function () { this.pvS = 1 - this.pvS; this.pvT = 20; };
  P.stepPivots = function (dt) {
    const M = this.map; if (!M.pivots.length) return; if ((this.pvT -= dt) <= 0) { this.flip(); this.fx('pivot', this.live[0]?.x ?? 0, this.live[0]?.y ?? 0, 0); }
    M.levers.forEach((l, i) => { const n = this.live.find(h => hyp(h.x - l.x - .5, h.y - l.y - .5) < .6); if (n && !this.lv[i]) { this.lv[i] = 1; this.flip(); this.fx('pivot', l.x + .5, l.y + .5, 1); } else if (!this.live.some(h => hyp(h.x - l.x - .5, h.y - l.y - .5) < 1.1)) this.lv[i] = 0; });
    M.pivots.forEach((p, i) => { const shut = p.k !== this.pvS ? 1 : 0; if (shut === this.pvc[i]) return; const over = (o, r) => p.cells.some(c => Math.abs(o.x - c % N - .5) < .5 + r && Math.abs(o.y - (c / N | 0) - .5) < .5 + r);
      if (shut) { if (this.live.some(h => over(h, .32))) return; for (const m of this.mons) if (over(m, Math.min(.3, m.r)) && m.t !== 4) { this.hurtMon(m, 1e6, null); this.fx('chip', m.x, m.y); } } this.pvc[i] = shut; for (const c of p.cells) M.g[c] = shut ? GATE : FLOOR; });
  };

  // ----- corde, marée, glace, explosions, malédiction, trésor -----
  P.stepRules = function (dt) {
    const g = this.map.g, L = this.live, h = r => this.rl.includes(r);
    for (const q of this.fuse) q.t -= dt; const now = this.fuse.filter(q => q.t <= 0); this.fuse = this.fuse.filter(q => q.t > 0); now.forEach(q => this.blast(q));
    this.stepWorm(dt); this.stepCarts(dt); this.stepPivots(dt);
    if (h(PORT)) { const T = this.map.portals, go = o => { if (o.pt >= 0) { const p = T[o.pt]; if (hyp(p.x + .5 - o.x, p.y + .5 - o.y) > .95) o.pt = -1; return false; } const n = T.findIndex(p => hyp(p.x + .5 - o.x, p.y + .5 - o.y) < .5); if (n < 0) return false; const p = T[n ^ 1]; this.fx('porte', o.x, o.y); o.x = p.x + .5; o.y = p.y + .5; o.pt = n ^ 1; this.fx('porte', o.x, o.y); return true; }; for (const q of L) if (go(q)) for (const o of L) if (o !== q && this.far(o, q)) { o.x = q.x; o.y = q.y; o.pt = q.pt; } this.mons.forEach(m => { if (m.t !== 4) go(m); }); this.shots.forEach(s => { if (!s.bk) go(s); }); }
    if (h(ROPE)) for (let n = 0; n + 1 < L.length; n++) { // les héros sont attachés en file
      const a = L[n], b = L[n + 1], dx = b.x - a.x, dy = b.y - a.y, d = hyp(dx, dy) || 1, MAX = 4.6; if (d > MAX) { const k = Math.min(.5, (d - MAX) / 2) / d; S.slide(g, a, dx * k, dy * k, .3); S.slide(g, b, -dx * k, -dy * k, .3); }
      if (d > 2.2) for (const m of this.mons) { const t = clamp(((m.x - a.x) * dx + (m.y - a.y) * dy) / (d * d), 0, 1), e = hyp(m.x - a.x - dx * t, m.y - a.y - dy * t); if (!m.dead && e < .2 + m.r && (m.rp || 0) <= this.t) { m.rp = this.t + .3; const v = Math.random() < .5 ? 5 : -5; this.hurtMon(m, 24 * this.scale, v > 0 ? a : b, -dy / d * v, dx / d * v); this.fx('corde', m.x, m.y); } }
    }
    if (h(ICE)) for (const a of L) for (const b of L) if (a.i < b.i) { const dx = b.x - a.x, dy = b.y - a.y, d = hyp(dx, dy); if (d < .62 && d > .01 && !(a.bp > this.t)) { a.bp = this.t + .4; const v = ((a.vx - b.vx) * dx + (a.vy - b.vy) * dy) / d; if (v > 1) { a.vx -= dx / d * v * 1.3; a.vy -= dy / d * v * 1.3; b.vx += dx / d * v * 1.6; b.vy += dy / d * v * 1.6; this.fx('choc', (a.x + b.x) / 2, (a.y + b.y) / 2); } } }
    if (h(TIDE)) {
      const up = this.level() > .5; if (up !== this.wasUp) { this.wasUp = up; this.fx('maree', L[0]?.x ?? 0, L[0]?.y ?? 0, up ? 1 : 0); }
      this.map.gates.forEach((q, gi) => { if (q.k !== 3) return; const shut = this.doors.some(d => d.g === gi && d.on); if (up && shut) this.openGate(gi); else if (!up && !shut && !this.wormed) { const busy = L.some(h => this.doors.some(d => d.g === gi && Math.abs(d.x + .5 - h.x) < .85 && Math.abs(d.y + .5 - h.y) < .85)); if (!busy) for (const d of this.doors) if (d.g === gi) { d.on = 1; g[at(d.x, d.y)] = GATE; } } });
      for (const m of this.mons) if (m.t !== 4 && this.wet(m)) { m.hp -= m.max * .11 * dt; if (m.hp <= 0) this.hurtMon(m, 1, null); } for (const q of L) if (this.wet(q) && q.ride < 0) { q.hp -= 9 * dt; q.s.wet += dt; }
    }
    for (const q of this.heroes) { q.rl = Math.max(0, (q.rl || 0) - dt); if (q.px || q.py) { if (!q.st) S.slide(g, q, q.px * dt, q.py * dt, .3); q.px *= .82; q.py *= .82; if (Math.abs(q.px) + Math.abs(q.py) < .2) q.px = q.py = 0; } }
    for (const q of L) if (q.cu >= 0) { // refiler l'objet maudit : il suffit de se toucher
      q.ct = Math.max(0, q.ct - dt); q.s.curse += dt; if (q.cu === 2) { for (const i of this.items) if (i.on && i.t === 1 && hyp(i.x - q.x, i.y - q.y) < 4.5) this.takeItem(q, i); for (const l of this.loot) if (!l.off && l.t === 1 && l.age > .3 && hyp(l.x - q.x, l.y - q.y) < 4.5) this.takeLoot(q, l); }
      const o = L.find(o => o !== q && o.cu < 0 && hyp(o.x - q.x, o.y - q.y) < .75); if (o && q.ct <= 0) { const k = q.cu; q.cu = -1; this.grabCurse(o, k); break; }
    }
    const T = this.tr; if (T) {
      const c = this.heroes[T.by]; if (c && c.st) { T.by = -1; T.x = c.x; T.y = c.y; this.fx('tresor', T.x, T.y, 99); } else if (c) { T.x = c.x; T.y = c.y; }
      if (T.by < 0) { const q = L.find(h => hyp(h.x - T.x, h.y - T.y) < .85); if (q) { T.by = this.heroes.indexOf(q); this.fx('tresor', T.x, T.y, T.by); if (!T.on) { T.on = 1; for (const m of this.mons) { m.awake = 1; if (m.t === 4) m.rage = 1; } for (const n of this.nests) n.cd = Math.min(n.cd, .5); } } }
    }
  };

  // ----- remise des prix -----
  const AWARD = [
    { k: 'eat', name: 'Plus gros mangeur', min: 1, t: v => v > 1 ? `${v} repas` : 'un repas' }, { k: 'trap', bad: 1, name: 'Aimant à pièges', min: 1, t: v => v > 1 ? `${v} pièges` : 'un piège' }, { k: 'kill', name: 'Boucher de l’étage', min: 5, t: v => `${v} monstres` },
    { k: 'ouch', bad: 1, name: 'Punching-ball', min: 60, t: v => `${v} points de vie perdus` }, { k: 'run', name: 'Marathonien', min: 60, t: v => `${v} cases parcourues` }, { k: 'brk', name: 'Démolisseur', min: 2, t: v => `${v} murs, nids et tonneaux` },
    { k: 'lost', bad: 1, name: 'Panier percé', min: 5, t: v => `${v} or perdus` }, { k: 'gold', name: 'Radin de l’étage', min: 30, t: v => `${v} or ramassés` }, { k: 'curse', bad: 1, name: 'Porte-malheur', min: 15, t: v => `${v} s avec l’objet maudit` }, { k: 'wet', bad: 1, name: 'Éponge', min: 4, t: v => `${v} s sous l’eau` }, { k: 'pot', name: 'Artificier', min: 2, t: v => `${v} potions lancées` }
  ];
  P.awards = function () { // trois titres ; à deux, chacun repart avec au moins un s'il l'a mérité
    const H = this.heroes.map((h, i) => [h, i]).filter(([h]) => h.st !== 2), L = []; AWARD.forEach((A, n) => { const v = H.map(([h, i]) => [Math.round(h.s[A.k]), i]).sort((a, b) => b[0] - a[0]); if (v[0][0] < A.min || (v[1] && v[0][0] === v[1][0])) return; L.push({ n, i: v[0][1], v: v[0][0], w: (v[1] ? v[0][0] / (v[1][0] + A.min) : v[0][0] / A.min / 8) + Math.random() * .4 }); });
    L.sort((a, b) => b.w - a.w); const out = [], good = L.filter(q => !AWARD[q.n].bad), max = H.length > 3 ? 4 : 3, add = q => { if (q && out.length < max && !out.includes(q)) out.push(q); }; for (const q of good) if (out.length < max - 1 && !out.some(o => o.i === q.i)) add(q); add(L.find(q => AWARD[q.n].bad)); good.forEach(add); // un titre honteux au plus, et il ne rapporte rien
    const prime = 10 + 5 * this.floor; this.aw = out.map(q => { const p = AWARD[q.n].bad ? 0 : prime; if (p) this.earn(this.heroes[q.i], p); return [q.n, q.i, q.v, p]; });
  };
  P.rulesView = function (o) {
    o.ru = this.rl; o.tt = r2(this.t - this.t0); o.bl = this.blk.map(b => b > 0 ? 1 : 0).join(''); o.dug = this.dug; o.pv = this.pvc.join(''); o.ct = this.carts.map(c => [r2(c.x), r2(c.y), r2(c.a), c.d ? 1 : 0]); o.lv = this.lv.join('');
    if (this.worm && this.worm.st) { const w = this.worm; o.wm = [w.st, r2(w.x), r2(w.y), r2(w.a), w.seg, w.hurt > 0 ? 1 : 0, r2(Math.max(0, w.hp / w.max))]; } if (this.tr) o.tz = [r2(this.tr.x), r2(this.tr.y), this.tr.by, this.tr.on]; if (this.aw) o.aw = this.aw; if (this.won) o.win = 1; return o;
  };
  Object.assign(S, { RULES, R: { PORT, WAR, WORM, ICE, ROPE, TIDE, RAIL, PIVOT, TINY, CHAIN, HEIST }, WEAP, CURSE, AWARD, LAST, plan, fits, tide, WEAPON, CURSED });
})(typeof window !== 'undefined' ? window : globalThis);
