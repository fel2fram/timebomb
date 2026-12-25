// Moteur du jeu : génération des étages, monstres, combat. Sans affichage ni réseau.
// L'hôte simule ; l'invité regénère la même carte depuis la graine et reçoit des instantanés.
(function (root) {
  const N = 56;                                   // côté de la grille
  const WALL = 0, FLOOR = 1, DOOR = 2, NEST = 3, GATE = 4, CRACK = 5, CRUMB = 6, BARREL = 7;  // NEST : nid à monstres ; GATE : herse ; les trois derniers se cassent
  const BOX = [9.5, 7];                           // écran unique : écart maximal entre les deux héros
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), r2 = n => Math.round(n * 100) / 100;
  const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

  // ----- réglages -----
  const CLASSES = [
    { name: 'Forgeron', hp: 700, speed: 4.3, shot: 11, rate: .34, shotV: 11, melee: 26, armor: .75, kind: 0 },
    { name: 'Gardienne', hp: 650, speed: 4.7, shot: 10, rate: .30, shotV: 12, melee: 20, armor: .65, kind: 1 },
    { name: 'Mage', hp: 500, speed: 4.6, shot: 15, rate: .36, shotV: 13, melee: 10, armor: 1, kind: 2 },
    { name: 'Archère', hp: 520, speed: 5.4, shot: 9, rate: .21, shotV: 16, melee: 11, armor: 1, kind: 3 }
  ];
  // ----- le garde-manger s'est réveillé, et il a faim : douze créatures toujours identiques, trois gardiens -----
  // role : ce qu'elle fait ; move : comment elle avance ; txt : ce qu'on lit la première fois qu'on la croise
  const BEASTS = [
    { k: 'mollet', name: 'Croque-mollet', txt: 'il court et il mord', role: 'bete', move: 'marche', hp: 22, dmg: 13, speed: 3.1, size: 1, xp: 1, hue: 32 },
    { k: 'piment', name: 'Piment pressé', txt: 'il zigzague, impossible de le semer', role: 'bete', move: 'zigzag', hp: 13, dmg: 9, speed: 4.5, size: .85, xp: 1, hue: 4 },
    { k: 'tomate', name: 'Tomate à mèche', txt: 'elle explose, recule', role: 'boum', move: 'marche', hp: 12, dmg: 38, speed: 3.6, size: .95, xp: 2, hue: 8 },
    { k: 'olive', name: 'Crache-noyau', txt: 'elle tire de loin', role: 'tir', move: 'marche', hp: 20, dmg: 16, speed: 2.4, size: .95, xp: 2, hue: 78 },
    { k: 'oignon', name: 'Oignon à tiroirs', txt: 'il en cache d’autres', role: 'double', move: 'marche', hp: 30, dmg: 13, speed: 2.8, size: 1.25, xp: 3, hue: 310 },
    { k: 'homard', name: 'Homard bélier', txt: 'il recule, puis il fonce', role: 'bete', move: 'charge', hp: 34, dmg: 17, speed: 2.7, size: 1.15, xp: 2, hue: 14 },
    { k: 'flan', name: 'Flan tamponneur', txt: 'il t’envoie valser, gare aux pics', role: 'flan', move: 'bond', hp: 32, dmg: 7, speed: 3.3, size: 1.15, xp: 2, hue: 44 },
    { k: 'soupiere', name: 'Soupière baveuse', txt: 'elle laisse de la soupe collante', role: 'bave', move: 'marche', hp: 38, dmg: 13, speed: 2.6, size: 1.15, xp: 2, hue: 200 },
    { k: 'assiette', name: 'Bernard-l’assiette', txt: 'frappe-le dans le dos', role: 'plat', move: 'marche', hp: 30, dmg: 15, speed: 2.7, size: 1.15, xp: 3, hue: 215 },
    { k: 'theiere', name: 'Théière siffleuse', txt: 'elle excite les autres, vise-la d’abord', role: 'siffle', move: 'marche', hp: 24, dmg: 8, speed: 2.5, size: 1, xp: 3, hue: 170 },
    { k: 'saucisse', name: 'Saucisse sangsue', txt: 'elle s’accroche, pare pour la décoller', role: 'colle', move: 'marche', hp: 16, dmg: 6, speed: 4, size: .95, xp: 2, hue: 350 },
    { k: 'poivrier', name: 'Poivrier à trois coups', txt: 'il éternue en éventail', role: 'tir3', move: 'marche', hp: 28, dmg: 12, speed: 2.3, size: 1.05, xp: 3, hue: 24 }
  ];
  const BOSSES = [
    { k: 'cocotte', name: 'la Cocotte-Minute', txt: 'elle crache sa vapeur en spirale', role: 'spirale', move: 'marche', hue: 205 },
    { k: 'gigot', name: 'le Gigot vengeur', txt: 'ses os partent en éventail', role: 'tir3', move: 'charge', hue: 18 }
  ];
  // deux nouvelles créatures à chacun des six premiers étages, puis un tirage parmi toutes : on apprend à les connaître
  function makeSpecies(seed, floor, rules = []) {
    const R = rng((seed ^ 0x5bd1e995) + floor * 6151 | 0), pick = a => a.splice(Math.floor(R() * a.length), 1)[0], known = BEASTS.slice(0, Math.min(12, floor * 2)).map((_, i) => i);
    const base = pick([0, 1]), L = [base], fresh = floor > 1 && floor < 7 ? [floor * 2 - 2, floor * 2 - 1] : [], rest = known.filter(i => i > 1 && !fresh.includes(i));
    while (fresh.length) L.push(pick(fresh)); if (floor === 1) L.push(1 - base); while (L.length < 4) L.push(rest.length ? pick(rest) : 1 - base);
    const out = L.map((b, i) => ({ ...BEASTS[b], id: b, i, boss: false, r: Math.round(29 * BEASTS[b].size) / 100 }));
    out.push({ ...BOSSES[floor % 6 ? 0 : 1], id: 12 + (floor % 6 ? 0 : 1), i: 4, boss: true, size: 2.4, r: .85, hp: 800, dmg: 34, speed: floor % 6 ? 2.1 : 2.5, xp: 40 });
    return S.tweak(out, floor, rules);
  }
  const count = floor => Math.min(4, 1 + floor);   // nombre d'espèces ordinaires à l'étage
  // ----- boutique entre deux étages (le prix monte à chaque achat ; max : nombre d'achats possibles) -----
  const SHOP = [
    { name: 'Force', txt: '+15 % de dégâts', cost: 40, max: 12 }, { name: 'Vitalité', txt: '+70 de vie max', cost: 35, max: 12 },
    { name: 'Armure', txt: '-10 % de dégâts subis', cost: 40, max: 7 }, { name: 'Cadence', txt: 'Frappe 9 % plus vite', cost: 45, max: 7 },
    { name: 'Vitesse', txt: 'Cours 6 % plus vite', cost: 35, max: 5 }, { name: 'Estomac', txt: 'Faim 12 % plus lente', cost: 35, max: 6 },
    { name: 'Repas', txt: '+200 de vie', cost: 20, max: 99, flat: 1 }, { name: 'Potion', txt: '+1 potion', cost: 30, max: 99, flat: 1 }
  ];
  const price = (u, n) => Math.round(SHOP[u].cost * (SHOP[u].flat ? 1 : 1 + .55 * n) / 5) * 5;
  const speedOf = (c, up, b) => CLASSES[c].speed * (1 + .06 * up[4]) * (b & 2 ? .4 : 1) * (b & 8 ? 1.45 : 1) * (b & 16 ? .84 : 1) * (b & 32 ? .62 : 1) * (b & 1 ? .55 : 1); // b : parade, colle, bottes folles, trésor, eau
  // ----- pièges : 0 pics, 1 embuscade (couloirs, sur toute la largeur), 3 colle. Chacun a son rythme (période, avance) ; seul celui qui marche dessus est puni -----
  const spikes = (t, q) => { const p = (((t + q.o) % q.per) + q.per) % q.per; return q.t ? (q.t === 3 || p > q.per * .45 ? 2 : p > q.per * .3 ? 1 : 0) : p >= q.per - q.up ? 2 : p >= q.per - q.up - .85 ? 1 : 0; }; // 0 sans danger, 1 avertissement, 2 actif
  const sawAt = (t, s) => { const p = Math.abs(((t / s.per + s.o) % 1) * 2 - 1); return [s.x + s.dx * p, s.y + s.dy * p]; };
  const FOOD = 0, GOLD = 1, KEY = 2 /* n'existe plus ; le numéro reste réservé */, POTION = 3, CHEST = 4;

  // ----- plans des salles : . sol, P pilier, T table, C tonneaux et étagères, F fourneau, B bloc de boucher ; n nid, m monstre, o or, f repas -----
  const PLANS = [
    ['..m...m..', '.TTTTTTT.', 'o.......o', '....f....', 'o.......o', '.TTTTTTT.', '..m...m..'],            // le banquet
    ['CC.....CC', 'C.m...m.C', '.........', '...n.....', '.........', 'C.m...o.C', 'CC..f..CC'],            // le cellier
    ['.........', '.P.m.m.P.', '.........', 'm...n...m', '.........', '.P.m.o.P.', '....f....'],            // les quatre piliers
    ['FFF...FFF', 'm.......m', '.........', '..B...B..', '.........', 'o.......m', '...f.n...'],            // les fourneaux
    ['..........', '.CC.CC.CC.', '.m..o...m.', '..........', '.o..n..m..', '.CC.CC.CC.', '....f.....'],    // le garde-manger
    ['o..P...P..o', '.m.P...P.m.', '...P...P...', '...........', '...P...P...', '.m.P.n.P.m.', 'f..P...P..o'], // les alcôves
    ['.....m.....', '.BB.....BB.', '.B.......B.', 'm....n....o', '.B.......B.', '.BB.....BB.', '.....f.....'], // la boucherie
    ['PP.....PP', 'P...m...P', '..m...o..', '.........', '..o...m..', 'P...n...P', 'PP..f..PP'],            // la rotonde
    ['.........', '.TT.m.TT.', '.TT...TT.', '.........', 'm..n....m', '.TT...TT.', '.TT.o.TT.', '....f....'], // l'auberge
    ['m...C....', '....C..o.', '.n.......', '.........', '.......n.', '.o..C....', '....C..fm'],            // la réserve coupée
    ['...m...', '.F...F.', '.......', 'o..n..o', '.......', '.F...F.', '...f...'],                           // la petite cuisine
    ['.C..m..C..', '..........', '..C.....C.', 'm...n....o', '.C.....C..', '..........', '..C..f..C.'],    // les tonneaux en quinconce
    ['........', '.mPooPm.', '..P..P..', '........', '...n....', '.m....m.', '...f....'],                    // la chapelle
    ['......', '.B..m.', '.B....', '......', '.n....', '....B.', '.m..B.', '..f...'],                         // le couloir du boucher
    ['.P.P.P.P.P.', '...m...m...', '...........', 'o....n....o', '...........', '...m...m...', '.P.P.f.P.P.'], // la galerie
    ['T.......T', '..m...m..', '...T.T...', '.........', '...T.T...', '..n...o..', 'T...f...T']             // les guéridons
  ];

  // ----- génération -----
  function tryMap(seed, floor, rules) {
    const R = rng(seed), ri = (a, b) => a + Math.floor(R() * (b - a + 1)), pick = a => a[Math.floor(R() * a.length)];
    // mélange de Fisher-Yates : même résultat sur tous les navigateurs (un tri aléatoire, non)
    const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    const q2 = (x, y) => x * x + y * y;
    const g = new Uint8Array(N * N), at = (x, y) => y * N + x, rooms = [], want = Math.min(14, 7 + floor);
    // salles dessinées à la main (voir PLANS), posées au hasard, parfois en miroir ; le même dessin ne revient pas avant que les autres soient passés
    let deck = []; const deal = () => { if (!deck.length) deck = shuffle(PLANS.map((_, i) => i)); return deck.pop(); };
    for (let k = 0, n = deal(); k < 700 && rooms.length < want; k++) {
      if (k % 45 === 44) n = deal(); const P = PLANS[n], fx = R() < .5, fy = R() < .5, h = P.length, w = P[0].length, x = ri(2, N - w - 3), y = ri(3, N - h - 3);
      if (rooms.some(o => x < o.x + o.w + 3 && o.x < x + w + 3 && y < o.y + o.h + 3 && o.y < y + h + 3)) continue;
      rooms.push({ x, y, w, h, cx: x + (w >> 1), cy: y + (h >> 1), i: rooms.length, n, at: (i, j) => P[fy ? h - 1 - j : j][fx ? w - 1 - i : i] }); n = deal();
    }
    if (rooms.length < 6) return null;
    for (const o of rooms) for (let y = o.y; y < o.y + o.h; y++) for (let x = o.x; x < o.x + o.w; x++) g[at(x, y)] = FLOOR;
    // arbre couvrant minimal entre les salles, plus une ou deux boucles
    const d = (a, b) => Math.abs(a.cx - b.cx) + Math.abs(a.cy - b.cy), inn = [rooms[0]], out = rooms.slice(1), links = [];
    while (out.length) { let b = null; for (const a of inn) for (const o of out) if (!b || d(a, o) < b.d) b = { a, o, d: d(a, o) }; links.push([b.a, b.o]); inn.push(b.o); out.splice(out.indexOf(b.o), 1); }
    for (let k = 0; k < 2; k++) { const a = pick(rooms), b = pick(rooms); if (a !== b && d(a, b) < 28) links.push([a, b]); }
    const way = new Set(), dig = (x, y) => { for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) if (x + i > 1 && y + j > 1 && x + i < N - 2 && y + j < N - 2) { g[at(x + i, y + j)] = FLOOR; way.add(at(x + i, y + j)); } };
    for (const [a, b] of links) { let x = a.cx, y = a.cy; const hz = R() < .5; const gx = () => { while (x !== b.cx) dig(x += Math.sign(b.cx - x), y); }, gy = () => { while (y !== b.cy) dig(x, y += Math.sign(b.cy - y)); }; dig(x, y); hz ? (gx(), gy()) : (gy(), gx()); }
    // le mobilier : jamais sur un passage ; il bloque le pas et les tirs comme un mur
    const deco = [], marks = []; for (const o of rooms) for (let j = 0; j < o.h; j++) for (let i = 0; i < o.w; i++) { const c = o.at(i, j), x = o.x + i, y = o.y + j, k = 'PTCFB'.indexOf(c); if (k >= 0 && !way.has(at(x, y)) && (Math.abs(x - o.cx) > 1 || Math.abs(y - o.cy) > 1)) { g[at(x, y)] = WALL; deco.push({ k, x, y }); } else if ('nmof'.includes(c)) marks.push({ c, o, x: x + .5, y: y + .5 }); }
    const bfs = (sx, sy, block) => { const D = new Int16Array(N * N).fill(-1), q = [at(sx, sy)]; D[q[0]] = 0; for (let h = 0; h < q.length; h++) for (const e of [1, -1, N, -N]) { const c = q[h] + e; if (D[c] < 0 && g[c] && !block?.has(c)) { D[c] = D[q[h]] + 1; q.push(c); } } return D; };
    // départ, puis sortie dans la salle la plus lointaine
    const start = pick(rooms), D0 = bfs(start.cx, start.cy), exit = rooms.reduce((a, b) => D0[at(b.cx, b.cy)] > D0[at(a.cx, a.cy)] ? b : a);
    if (exit === start) return null;
    // grilles : la sortie s'ouvre avec tous les boutons orange, les salles au trésor avec un bouton à minuterie
    const doors = [], groups = [], gates = [], buttons = [], wantBtn = floor > 1 && (floor % 2 === 0 || R() < .4), blocked = new Set(), items = [];
    const rim = o => { const c = []; for (let x = o.x - 1; x <= o.x + o.w; x++) for (const y of [o.y - 1, o.y + o.h]) if (g[at(x, y)]) c.push(at(x, y)); for (let y = o.y; y < o.y + o.h; y++) for (const x of [o.x - 1, o.x + o.w]) if (g[at(x, y)]) c.push(at(x, y)); return c; };
    const vaults = [];
    for (const o of [exit, ...shuffle(rooms.filter(o => o !== start && o !== exit))]) {
      if (groups.length >= (floor > 3 ? 3 : floor > 1 ? 2 : 1) || (o === exit && !wantBtn)) continue;
      const c = rim(o); if (!c.length || c.length > 5 || c.some(k => blocked.has(k))) continue;
      const nb = new Set([...blocked, ...c]), D = bfs(start.cx, start.cy, nb);
      if (rooms.some(p => p !== o && !vaults.includes(p) && D[at(p.cx, p.cy)] < 0)) continue; // couperait une autre salle
      const all = [...groups, c], vs = [...vaults, o]; if (vs.some((p, i) => bfs(start.cx, start.cy, new Set(all.flatMap((q, j) => j === i ? [] : q)))[at(p.cx, p.cy)] < 0)) continue; // ni une autre salle fermée
      c.forEach(k => blocked.add(k)); groups.push(c); vaults.push(o); gates.push({ o, k: o === exit ? 1 : 2, x: o.x, y: o.y, w: o.w, h: o.h, secs: 0 }); // 1 tous les boutons, 2 minuterie, 3 marée (voir regles.js)
    }
    groups.forEach((c, gi) => c.forEach(k => { g[k] = GATE; doors.push({ x: k % N, y: k / N | 0, g: gi, k: gates[gi].k }); }));
    const used = new Set(), D = bfs(start.cx, start.cy, blocked);
    const cell = o => { for (let k = 0; k < 60; k++) { const x = ri(o.x, o.x + o.w - 1), y = ri(o.y, o.y + o.h - 1), c = at(x, y); if (g[c] === FLOOR && !used.has(c) && q2(x - o.cx, y - o.cy) > 2) { used.add(c); return { x: x + .5, y: y + .5 }; } } return null; };
    const put = (t, o) => { const c = cell(o); if (c) items.push({ t, ...c }); return !!c; };
    const open = rooms.filter(o => o !== start && !vaults.includes(o) && D[at(o.cx, o.cy)] >= 0);
    if (!open.length) return null;
    const button = (k, gi, o) => { const c = cell(o); if (c) buttons.push({ ...c, k, g: gi }); return !!c; };
    for (let i = 0; i < groups.length; i++) {
      const G = gates[i], v = vaults[i];
      if (G.k === 1) { const n = Math.min(open.length, 2 + (floor >> 1), 5), S = shuffle(open.slice()); for (let j = 0; j < n; j++) if (!button(1, i, S[j])) return null; }
      else { const o = pick(open); if (!button(2, i, o)) return null; const b = buttons[buttons.length - 1], P = bfs(b.x | 0, b.y | 0, new Set(groups.flatMap((c, j) => j === i ? [] : c))), d = P[at(v.cx, v.cy)]; if (d < 0) return null; G.secs = Math.ceil(d / 4.2 * 1.12 + 2); }
    }
    for (let j = floor > 2 ? 2 : 1; j--;) button(3, -1, pick(open));
    vaults.forEach(o => { if (o !== exit) { for (let i = 0; i < 4; i++) put(CHEST, o); put(FOOD, o); put(POTION, o); } });
    // nids, nourriture, or
    const nests = [], mobs = [], mark = (o, c) => shuffle(marks.filter(q => q.o === o && q.c === c && g[at(q.x, q.y)] === FLOOR && !used.has(at(q.x, q.y)))), claim = q => (used.add(at(q.x, q.y)), { x: q.x, y: q.y });
    for (const o of rooms) {
      if (o === start) { put(FOOD, o); continue; }
      const n = vaults.includes(o) && o !== exit ? 0 : 1 + (R() < Math.min(.9, .3 + floor * .12) ? 1 : 0), kinds = count(floor);
      const NM = mark(o, 'n'); for (let i = 0; i < n; i++) {
        const c = NM[i] ? { x: NM[i].x | 0, y: NM[i].y | 0 } : { x: ri(o.x + 1, o.x + o.w - 2), y: ri(o.y + 1, o.y + o.h - 2) }, k = at(c.x, c.y);
        if (g[k] !== FLOOR || used.has(k) || q2(c.x - o.cx, c.y - o.cy) < 4 || nests.some(q => q2(q.x - c.x, q.y - c.y) < 7)) continue;
        used.add(k); g[k] = NEST; nests.push({ ...c, t: Math.floor(R() * kinds) });
      }
      const MM = mark(o, 'm'); for (let i = ri(3, 5 + Math.min(5, floor)); i--;) { const c = MM.length ? claim(MM.pop()) : cell(o); if (c) mobs.push({ ...c, t: Math.floor(R() * kinds) }); }
      const FM = mark(o, 'f')[0], OM = mark(o, 'o'); if (R() < .5) FM ? items.push({ t: FOOD, ...claim(FM) }) : put(FOOD, o); for (let i = ri(1, 3); i--;) OM.length ? items.push({ t: GOLD, ...claim(OM.pop()) }) : put(GOLD, o); if (R() < .18) put(POTION, o);
    }
    // pièges : les couloirs droits de deux cases de large, d'un bout à l'autre
    const traps = [], inRoom = (x, y) => rooms.some(o => x >= o.x && x < o.x + o.w && y >= o.y && y < o.y + o.h), runs = [];
    for (const hz of [1, 0]) for (let v = 2; v < N - 3; v++) for (let u = 2, n = 0; u < N - 1; u++) { const cc = w => hz ? at(u, v + w) : at(v + w, u), X = hz ? u : v, Y = hz ? v : u, ok = g[cc(0)] === FLOOR && g[cc(1)] === FLOOR && !g[cc(-1)] && !g[cc(2)] && !inRoom(X, Y) && !doors.some(d => q2(d.x - X, d.y - Y) < 5) && q2(X - start.cx, Y - start.cy) > 12; if (ok) n++; else { if (n > 3) runs.push({ hz, v, a: u - n, n }); n = 0; } }
    const fast = 1 - Math.min(.14, floor * .016), kindsT = floor === 1 ? [0] : [0, 0, 0, 1], lay = (r, i, w, q) => { const x = r.hz ? r.a + i : r.v + w, y = r.hz ? r.v + w : r.a + i, c = at(x, y); if (g[c] !== FLOOR || used.has(c)) return; used.add(c); traps.push({ x, y, ...q }); };
    for (const r of shuffle(runs).slice(0, Math.max(1, 1 + (floor >> 2) - (rules.includes(S.R.WORM) ? 1 : 0)))) {
      const t = pick(kindsT), o = R() * 4, n = r.n - 1, id = traps.length; // la première et la dernière case restent sûres
      if (t) { const c = 1 + ri(0, Math.max(0, n - 3)); for (let i = c; i < c + 2; i++) for (const w of [0, 1]) lay(r, i, w, { t, per: 3.4, o, up: 0, id }); continue; }
      const p = n < 7 ? ri(0, 2) : ri(1, 2); // 0 tout le couloir d'un coup, 1 vague avec des refuges, 2 une file sur deux
      for (let i = 1; i < n; i++) for (const w of [0, 1]) if (p === 0) lay(r, i, w, { t: 0, per: 3.9 * fast, up: 1 * fast, o, id }); else if (p === 1) { if (i % 4) lay(r, i, w, { t: 0, per: 3.7 * fast, up: .95 * fast, o: o - i * .24, id }); } else lay(r, i, w, { t: 0, per: 3 * fast, up: .8 * fast, o: o + w * 1.5 * fast, id });
    }
    // colle devant certaines entrées, scies qui balaient les salles, meurtrières dans les murs
    const saws = [], slits = [], big = shuffle(rooms.filter(o => o !== start && !vaults.includes(o)));
    if (floor > 1) for (const o of big) { if (saws.length) break; const T = []; for (let y = o.y; y < o.y + o.h; y++) if (Array.from({ length: o.w }, (_, i) => g[at(o.x + i, y)]).every(c => c === FLOOR)) T.push([1, y]); for (let x = o.x; x < o.x + o.w; x++) if (Array.from({ length: o.h }, (_, i) => g[at(x, o.y + i)]).every(c => c === FLOOR)) T.push([0, x]); if (!T.length) continue; const [hz, v] = pick(T), L = (hz ? o.w : o.h) - 1; saws.push({ x: hz ? o.x + .5 : v + .5, y: hz ? v + .5 : o.y + .5, dx: hz ? L : 0, dy: hz ? 0 : L, per: L / (3.4 + floor * .15) * 2, o: R() }); }
    if (floor > 2) for (const o of big.slice(-1)) { const s = ri(0, 1), y = o.y + ri(1, o.h - 2), x = s ? o.x + o.w : o.x - 1; if (!g[at(x, y)]) slits.push({ x, y, d: s ? -1 : 1, per: 1.9 * fast, o: R() * 2 }); }
    if (floor > 1) for (let i = 0; i < 1; i++) { const o = pick(open), c = cell(o); if (c) for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const x = (c.x | 0) + a, y = (c.y | 0) + b; if (g[at(x, y)] === FLOOR && inRoom(x, y) && (!used.has(at(x, y)) || !a && !b)) { used.add(at(x, y)); traps.push({ x, y, t: 3, per: 1, o: 0, up: 0, id: -1 }); } } }
    // vérification : tout reste atteignable une fois les portes ouvertes, nids compris comme obstacles
    const bl = new Set(nests.map(q => at(q.x, q.y))), DD = bfs(start.cx, start.cy, bl), DK = bfs(start.cx, start.cy, new Set([...bl, ...blocked]));
    if (DD[at(exit.cx, exit.cy)] < 0 || buttons.some(b => DK[at(b.x | 0, b.y | 0)] < 0) || items.some(i => DD[at(i.x | 0, i.y | 0)] < 0) || mobs.some(q => DD[at(q.x | 0, q.y | 0)] < 0)) return null;
    const m = { g, rooms, sr: start, er: exit, start: { x: start.cx + .5, y: start.cy + .5 }, exit: { x: exit.cx + .5, y: exit.cy + .5 }, doors, gates, buttons, deco, traps, saws, slits, items, nests, mobs, boss: floor % 3 === 0, seed, floor, cf: 2 + (Math.abs(rules.sd) % 3), ck: (Math.abs(rules.sd) >> 3) % 4 };
    if (!S.decorate(m, rules, bfs, blocked)) return null; m.ti = new Int16Array(N * N).fill(-1); m.traps.forEach((q, i) => m.ti[at(q.x, q.y)] = i); return m;
  }
  function makeMap(seed, floor, rules = []) { rules = [...rules]; rules.sd = seed; for (let k = 0; ; k++) { const m = tryMap((seed + floor * 7919 + k * 104729) | 0, floor, rules); if (m) return m; } }

  // déplacement d'un carré de demi-côté r dans la grille
  const solid = (g, x, y) => g[(y | 0) * N + (x | 0)] !== FLOOR;
  const hit = (g, x, y, r) => solid(g, x - r, y - r) || solid(g, x + r, y - r) || solid(g, x - r, y + r) || solid(g, x + r, y + r);
  function slide(g, o, dx, dy, r) {
    if (!hit(g, o.x + dx, o.y, r)) o.x += dx; else if (!dy && dx) for (const s of [1, -1]) if (!hit(g, o.x + dx, o.y + s * .4, r)) { if (!hit(g, o.x, o.y + s * .06, r)) o.y += s * .06; break; }
    if (!hit(g, o.x, o.y + dy, r)) o.y += dy; else if (!dx && dy) for (const s of [1, -1]) if (!hit(g, o.x + s * .4, o.y + dy, r)) { if (!hit(g, o.x + s * .06, o.y, r)) o.x += s * .06; break; }
  }
  function walk(g, h, i, dt, speed, ice) {
    const l = Math.hypot(i.x, i.y), go = l >= .15;
    if (ice) { const k = go ? Math.min(1, l) / l * speed * 1.18 : 0, e = Math.min(1, dt * (go ? 2.6 : .9)); h.vx = (h.vx || 0) + (i.x * k - (h.vx || 0)) * e; h.vy = (h.vy || 0) + (i.y * k - (h.vy || 0)) * e; const x = h.x, y = h.y; slide(g, h, h.vx * dt, 0, .3); if (h.x === x) h.vx *= -.45; slide(g, h, 0, h.vy * dt, .3); if (h.y === y) h.vy *= -.45; return go; }
    if (!go) return false; const k = Math.min(1, l) / l * speed * dt; slide(g, h, i.x * k, i.y * k, .3); return true;
  }
  // écran unique : un héros ne peut pas s'éloigner de l'autre au-delà du cadre
  const IDLE = 5; // secondes sans rien toucher : le héros ne retient plus les autres
  function tie(h, o, x, y) { if (Math.abs(h.x - o.x) > Math.max(BOX[0], Math.abs(x - o.x))) { h.x = x; h.vx = 0; } if (Math.abs(h.y - o.y) > Math.max(BOX[1], Math.abs(y - o.y))) { h.y = y; h.vy = 0; } }
  function sight(g, a, b) { const d = Math.hypot(b.x - a.x, b.y - a.y), n = Math.ceil(d * 4); for (let i = 1; i < n; i++) if (solid(g, a.x + (b.x - a.x) * i / n, a.y + (b.y - a.y) * i / n)) return false; return true; }

  class Game {
    constructor(seed, classes, opt = {}) {
      this.seed = seed | 0; this.floor = 0; this.t = 0; this.plan = S.plan(this.seed); this.ev = []; this.over = false; this.id = 1; this.tn = 0; this.falls = 0; this.down = 0; this.xt = 0;
      this.heroes = classes.map(c => this.hero(c)); this.next();
    }
    hero(c) { const C = CLASSES[c]; return { c, x: 0, y: 0, a: Math.PI / 2, hp: C.hp, max: C.hp, lvl: 1, xp: 0, pots: 1, st: 0, cd: 0, swing: 0, hurt: 0, mv: 0, gd: 0, gc: 0, gold: 0, tot: 0, kills: 0, big: 0, slow: 0, up: SHOP.map(() => 0), w: -1, wn: 0, cu: -1, ct: 0, ride: -1, pt: -1, vx: 0, vy: 0, px: 0, py: 0, ld: [0, 1], bq: null, rd: 0, pc: -1, id: 0, inp: { x: 0, y: 0, a: 0, p: -1 } }; }
    // arrivée en cours de route : une place neuve (ou celle d'un absent), avec un niveau et une bourse qui permettent de suivre
    join(c, i = this.heroes.length) { const h = this.hero(c), O = this.heroes.filter((o, j) => j !== i); if (O.length) { h.lvl = Math.min(...O.map(o => o.lvl)); h.max += 35 * (h.lvl - 1); h.hp = h.max; h.gold = Math.round(Math.max(0, this.floor - 1) * 90); } h.s = { eat: 0, trap: 0, kill: 0, ouch: 0, run: 0, brk: 0, gold: 0, curse: 0, wet: 0, pot: 0, pare: 0 }; this.heroes[i] = h; h.i = i; this.place(h, 1); this.crew = this.heroes.filter(o => o.st !== 2).length; h.inv = 2; this.keep(h); return h; }
    place(h, i) { const o = this.heroes.find(q => q !== h && q.st === 0), m = this.map.start; h.x = (o ? o.x : m.x) + (o ? 0 : i * .8 - .4); h.y = o ? o.y : m.y; h.id = 0; }
    // places de départ : les plus proches du point d'arrivée, sans mur
    spot(n) { const s = this.map.start, o = []; for (let y = -3; y < 4; y++) for (let x = -4; x < 5; x++) { const p = { x: s.x + x * .75, y: s.y + y * .75, d: Math.hypot(x, y) }; if (!hit(this.map.g, p.x, p.y, .35) && sight(this.map.g, s, p)) o.push(p); } o.sort((a, b) => a.d - b.d); return o[n % o.length] || s; }
    // état des héros au début de l'étage, rendu si tout le monde tombe
    keep(h) { const { inp, base, i, pc, ...o } = h; h.base = JSON.stringify(o); }
    // sauvegarde : le début de l'étage (ou la boutique), assez pour repartir sur n'importe quel appareil
    save() { return { sd: this.seed, f: this.floor, fa: this.falls, tn: this.tn, sh: this.shop ? 1 : 0, aw: this.shop ? this.aw : null, h: this.heroes.map(h => h.base) }; }
    static load(o) {
      const G = new Game(o.sd, o.h.map(b => JSON.parse(b).c)); G.floor = o.f - 1; G.falls = o.fa | 0; G.tn = o.tn | 0; G.heroes.forEach((h, i) => { Object.assign(h, JSON.parse(o.h[i])); h.st = h.st === 1 && !o.sh ? 0 : h.st; h.base = o.h[i]; });
      G.next(true); G.ev = []; if (o.sh) { G.aw = o.aw; G.openShop(true); } return G;
    }
    replay() {
      const k = Math.min(1, .6 + .1 * ++this.tn); for (const h of this.heroes) { const st = h.st; Object.assign(h, JSON.parse(h.base)); h.st = st === 2 ? 2 : 0; h.was = 0; h.hp = Math.max(h.hp, Math.round(h.max * k)); }
      this.floor--; this.next(true);
    }
    get ease() { return Math.max(.5, 1 - .1 * this.tn); } // chaque nouvel essai du même étage est un peu plus clément
    get active() { return this.live.filter(h => h.id <= IDLE); }
    // tous ceux qui jouent doivent être à la sortie ; à trois et plus, une moitié présente lance un compte à rebours
    leaving(L, on, dt) {
      const A = L.filter(h => h.id <= IDLE), n = L.filter(on).length; if (!n) { this.xt = 0; return false; } if ((A.length ? A : L).every(on)) return true;
      if (L.length > 2 && n * 2 >= L.length) return (this.xt += dt) >= 12; this.xt = 0; return false;
    }
    fx(t, x, y, v) { if (this.ev.length < 60) this.ev.push(v === undefined ? [t, r2(x), r2(y)] : [t, r2(x), r2(y), v]); }
    next(re) {
      this.floor++; if (!re) this.tn = 0; this.down = this.xt = 0; this.crew = this.heroes.filter(h => h.st !== 2).length; const more = Math.max(0, this.crew - 2); const rules = this.plan[Math.min(this.floor, S.LAST) - 1], m = this.map = makeMap(this.seed, this.floor, rules); this.sp = makeSpecies(this.seed, this.floor, rules); this.mons = []; this.shots = []; this.loot = []; this.first = null; this.shop = null; this.trapCd = m.traps.map(() => 0); this.btn = m.buttons.map(() => 0); this.gt = m.gates.map(() => 0); this.ft = 0; this.flow = null; this.goo = [];
      this.items = m.items.map(i => ({ ...i, on: 1 })); this.doors = m.doors.map(d => ({ ...d, on: 1 }));
      this.scale = 1 + .32 * (this.floor - 1);
      this.nests = m.nests.map(n => ({ ...n, hp: Math.round(75 * this.scale * (1 + .15 * more)), max: Math.round(75 * this.scale * (1 + .15 * more)), cd: .5 + Math.random() * 1.5 }));
      m.mobs.forEach(q => this.spawn(q.t, q.x, q.y)); { const b = m.tres || m.exit; if (m.boss) this.spawn(4, b.x + (m.tres ? .9 : 0), b.y); }
      if (more) for (const i of m.items) if (i.t === FOOD && !m.secrets.some(q => i.x > q.x - 1 && i.x < q.x + 4 && i.y > q.y - 1 && i.y < q.y + 4)) for (let j = 0, n = Math.floor(more / 2 + Math.random()); j < n; j++) this.loot.push({ id: this.id++, t: FOOD, x: i.x + (j % 2 ? .6 : -.6), y: i.y + (j >> 1) * .6 * (j % 4 > 1 ? 1 : -1), n: 1, age: 0 }); // plus de bouches, plus de vivres
      this.heroes.forEach((h, i) => { if (re) ; else if (h.st === 1) { h.st = 0; h.hp = Math.round(h.max * .5); } else if (this.floor > 1) h.hp = Math.min(h.max, h.hp + h.max * .15); const p = this.spot(i); h.x = p.x; h.y = p.y; h.inv = 1.5; h.big = h.slow = h.id = h.gd = 0; h.was = 0; if (h.meal) { h.meal = 0; h.hp = Math.min(h.max, h.hp + 200); } }); this.setRules(); if (!re) this.heroes.forEach(h => this.keep(h));
      this.fx('floor', m.start.x, m.start.y);
    }
    spawn(t, x, y, mini = 0) { const M = this.sp[t], hp = M.hp * this.scale * [1, .45, .2][mini] * (1 + (t === 4 ? .35 : .08) * Math.max(0, this.crew - 2)), m = { id: this.id++, t, x, y, a: 0, hp, max: hp, cd: Math.random(), hurt: 0, awake: 0, kx: 0, ky: 0, mini, r: M.r * [1, .72, .52][mini], ph: Math.random() * 6, dc: 1 + Math.random() * 2, wind: 0, dash: 0, stun: 0, open: 0, wt: 0, sum: 6 }; this.mons.push(m); return m; }
    drop(t, x, y, n = 1) { if (this.loot.length < 60) this.loot.push({ id: this.id++, t, x, y, n, age: 0 }); }
    earn(h, n) { h.gold += n; h.s && (h.s.gold += n); } // l'or ne sert qu'à la boutique
    static need(l) { return 28 + l * 24; }
    gain(h, n) { // l'expérience fait les niveaux et le classement
      n = Math.round(n); h.tot += n; h.xp += n; for (let q; h.xp >= (q = Game.need(h.lvl));) { h.xp -= q; h.lvl++; h.max += 35; if (!h.st) h.hp = Math.min(h.max, h.hp + 70); this.fx('lvl', h.x, h.y, h.lvl); }
    }
    openShop(back) { if (!back) this.awards(); this.shop = { t: this.heroes.length > 1 ? 45 : 1e6 }; this.shots = []; for (const h of this.heroes) { h.bq = SHOP.map(() => 0); h.rd = 0; h.gd = 0; this.keep(h); } }
    buy(h, u) {
      const S = SHOP[u]; if (!this.shop || !S || h.rd || h.up[u] >= S.max) return false; const p = price(u, h.up[u]); if (h.gold < p) return false;
      h.gold -= p; h.up[u]++; if (u === 1) { h.max += 70; if (!h.st) h.hp += 70; } if (u === 6) h.st ? h.meal = 1 : h.hp = Math.min(h.max, h.hp + 200); if (u === 7) h.pots++; this.keep(h); this.fx('buy', h.x, h.y); return true;
    }
    // demandes de l'invité : compteurs cumulés, donc un paquet perdu ou répété est sans effet
    ask(h, d) { if (!this.shop || d.f !== this.floor || !Array.isArray(d.q)) return; d.q.slice(0, SHOP.length).forEach((n, u) => { while (h.bq[u] < Math.min(99, n | 0)) { h.bq[u]++; this.buy(h, u); } }); if (d.r) h.rd = 1; }
    trap(h, n) {
      const T = this.map.traps[n], i = this.heroes.indexOf(h);
      if (spikes(this.t, T) < 2) return; if (T.t === 0) { if (h.spk > this.t || h.inv > 0) return; h.spk = this.t + .55; h.s.trap++; this.hurtHero(h, 34); this.fx('pic', h.x, h.y); return; }
      if (T.t === 3) { h.slow = .5; if (this.trapCd[n] <= 0) { this.trapCd[n] = 3; this.fx('trap', h.x, h.y, i * 10 + 3); } return; }
      if (h.inv > 0) return; this.map.traps.forEach((q, j) => { if (q.id === T.id && q.t) this.trapCd[j] = 10; }); h.s.trap++; this.fx('trap', h.x, h.y, i * 10 + T.t);
      if (T.t === 1) for (const p of this.free(h.x, h.y, 2.2, 4 + Math.min(4, this.floor >> 1))) { const m = this.spawn(Math.random() * count(this.floor) | 0, p.x, p.y); m.awake = 1; m.tg = h; }
    }
    // un héros tombé ou parti laisse son objet maudit sur place
    dropAll(h) { h.ride = -1; h.gd = 0; if (h.cu >= 0) { this.drop(S.CURSED, h.x, h.y); this.loot.at(-1).k = h.cu; h.cu = -1; } }
    leave(h) { h.was = h.st; h.st = 2; this.dropAll(h); }
    free(x, y, R, n) { const o = []; for (let k = 0; k < 80 && o.length < n; k++) { const a = Math.random() * 6.3, d = 1.2 + Math.random() * R, p = { x: x + Math.cos(a) * d, y: y + Math.sin(a) * d }; if (!hit(this.map.g, p.x, p.y, .35) && sight(this.map.g, { x, y }, p)) o.push(p); } return o; }
    get live() { return this.heroes.filter(h => h.st === 0); }
    bossUp() { return this.mons.some(m => m.t === 4); }
    distances() { const D = new Int16Array(N * N).fill(-1), g = this.map.g, q = []; for (const h of this.live) { const c = (h.y | 0) * N + (h.x | 0); if (D[c] < 0) { D[c] = 0; q.push(c); } } for (let h = 0; h < q.length; h++) { if (D[q[h]] > 26) break; for (const e of [1, -1, N, -N]) { const c = q[h] + e; if (D[c] < 0 && g[c] === FLOOR) { D[c] = D[q[h]] + 1; q.push(c); } } } this.flow = D; }
    // parade : 0 rien, 1 bloqué, 2 parfait (levée juste avant le coup) ; seulement ce qui arrive de face
    guard(h, x, y) { if (!(h.gd > 0) || x === undefined) return 0; const a = Math.atan2(y - h.y, x - h.x) - h.a; return Math.cos(a) > .3 || Math.hypot(x - h.x, y - h.y) < .3 ? h.gd < .3 && h.gp ? 2 : 1 : 0; }
    hurtHero(h, d, x, y) { // rend la valeur de la parade
      if (h.st || h.inv > 0) return 0; const p = this.guard(h, x, y); if (p) { h.s.pare++; this.fx('pare', h.x, h.y, p); if (p === 2) return 2; d *= .2; }
      d *= this.ease * CLASSES[h.c].armor * Math.pow(.9, h.up[2]) * (1 + .19 * (this.floor - 1)) * (h.cu === 3 ? 2 : 1); h.hp -= d; h.s.ouch += d; h.hurt = .18; if (!p) this.fx('ouch', h.x, h.y); return p;
    }
    hurtMon(m, d, by, dx = 0, dy = 0, pierce) {
      m.awake = 1; const M = this.sp[m.t];
      if (M.role === 'plat' && !pierce && !(m.stun > 0) && !(m.open > 0) && (dx || dy) && (dx * Math.cos(m.a) + dy * Math.sin(m.a)) / Math.hypot(dx, dy) < -.25) { this.fx('ting', m.x, m.y); m.kx += dx * .3; m.ky += dy * .3; return; } // l'assiette arrête tout ce qui vient de face
      m.hp -= d; m.hurt = .12; if (m.t !== 4) { m.kx += dx; m.ky += dy; }
      if (m.hp <= 0 && !m.dead) {
        m.dead = 1; this.fx('die', m.x, m.y, m.t);
        if (M.boss) { for (const p of this.free(m.x, m.y, 2.5, 12)) this.drop(GOLD, p.x, p.y, 20); this.drop(S.WEAPON, m.x, m.y, 0); this.loot.at(-1).k = this.floor % 5; } if (M.role === 'boum') this.fuse.push({ t: .13, x: m.x, y: m.y, r: 1.75, d: 40 * this.scale, hd: M.dmg * .55, by });
        if (M.role === 'double' && m.mini < 2) for (const e of m.mini ? [.2] : [-.25, .25]) { const q = this.spawn(m.t, m.x, m.y, m.mini + 1); q.awake = 1; q.kx = e * 14; }
        if (by) { by.kills++; by.s.kill++; if (!m.mini) this.gain(by, M.xp); }
      }
    }
    hurtNest(n, d, by) { if (n.hp <= 0) return; n.hp -= d; this.fx('chip', n.x + .5, n.y + .5); if (n.hp <= 0) { n.hp = 0; this.map.g[n.y * N + n.x] = FLOOR; this.fx('boom', n.x + .5, n.y + .5); if (by) { this.earn(by, 15); this.gain(by, 6); by.s.brk++; } } }
    aim(h) { // l'attaque part toute seule : la meilleure cible à portée, devant soi ; rend null s'il n'y en a pas
      let best = null, bs = 99; const g = this.map.g; h.ab = 0;
      const see = (x, y, extra, blk, R = 7.5) => { const dx = x - h.x, dy = y - h.y, d = Math.hypot(dx, dy); if (d > R) return; const da = Math.abs(Math.atan2(Math.sin(Math.atan2(dy, dx) - h.a), Math.cos(Math.atan2(dy, dx) - h.a))), s = d * .3 + da * 1.6 + extra; if (da < (d < 1.7 ? 1.75 : .95) && s < bs && (blk || extra || sight(g, h, { x, y }))) { bs = s; best = Math.atan2(dy, dx); h.ab = blk || 0; } };
      for (const m of this.mons) if (m.on === undefined || m.on !== h.i) see(m.x, m.y, 0); for (const n of this.nests) if (n.hp > 0) { const k = { x: n.x + .5, y: n.y + .5 }, d = Math.hypot(k.x - h.x, k.y - h.y), f = Math.max(0, d - .85) / d; if (sight(g, h, { x: h.x + (k.x - h.x) * f, y: h.y + (k.y - h.y) * f })) see(k.x, k.y, .8); }
      // miettes de près ; tonneaux seulement s'ils servent à quelque chose, et d'assez loin ; murs fissurés au marteau
      this.map.blocks.forEach((b, i) => { if (!(this.blk[i] > 0)) return; const x = b.x + .5, y = b.y + .5, d = Math.hypot(x - h.x, y - h.y); if (d > 7) return; if (b.k === 1 || b.k === 0 && h.w === 0) see(x, y, 1.5, 1, 1.7); else if (b.k === 2 && d > 2.7 && this.mons.some(m => Math.hypot(m.x - x, m.y - y) < 2.2)) { const f = (d - .85) / d; if (sight(g, h, { x: h.x + (x - h.x) * f, y: h.y + (y - h.y) * f })) see(x, y, .3, 2); } });
      if (this.worm?.st === 2) for (const q of this.worm.seg.slice(0, 4)) see(q[0], q[1], .5); if (h.w === 4) for (const s of this.shots) if (s.foe) see(s.x, s.y, .1, 0, 1.9);
      return best;
    }
    stepHero(h, dt) {
      const C = CLASSES[h.c], I = h.inp, g = this.map.g;
      h.cd -= dt; h.swing = Math.max(0, h.swing - dt); h.hurt = Math.max(0, h.hurt - dt); h.inv = Math.max(0, (h.inv || 0) - dt);
      h.slow = Math.max(0, h.slow - dt); h.hp -= dt * this.ease * (1.3 + .15 * this.floor) * Math.pow(.88, h.up[5]) * (h.cu === 0 ? 3 : 1); h.big = Math.max(0, h.big - dt); // la faim creuse avec la profondeur
      const ox = h.x, oy = h.y; let D = I; if (Math.hypot(I.x, I.y) >= .15) h.ld = [I.x, I.y]; else if (h.cu === 1) D = { x: h.ld[0], y: h.ld[1] };
      if (h.ride < 0) { h.mv = walk(g, h, D, dt, speedOf(h.c, h.up, this.bits(h)), this.rl.includes(S.R.ICE)) ? 1 : 0; h.s.run += Math.hypot(h.x - ox, h.y - oy); } else h.mv = 0; if (h.mv) h.a = Math.atan2(D.y, D.x);
      h.id = I.x || I.y || I.a || I.p !== h.pc ? 0 : h.id + dt; if (h.ride < 0) for (const o of this.active) if (o !== h) tie(h, o, ox, oy);
      // parade : on lève sa garde, on ralentit et on n'attaque plus. La parade parfaite demande d'avoir baissé sa garde un instant
      if (I.a && h.ride < 0) { if (!h.gd) h.gp = h.gc <= 0; h.gd += dt; h.gc = .4; } else { h.gd = 0; h.gc = Math.max(0, h.gc - dt); }
      const a = !h.gd && h.cd <= 0 ? this.aim(h) : null; if (a !== null) {
        const cx = Math.cos(a), cy = Math.sin(a), pow = (1 + .12 * (h.lvl - 1) + .15 * h.up[0]) * (h.big > 0 ? 2.5 : 1) * (h.cu === 0 ? 2 : 1); h.a = a; h.cd = C.rate * Math.pow(.91, h.up[3]) * (h.cu === 3 ? .5 : 1); h.swing = .16;
        const near = this.mons.filter(m => { if (m.on === h.i && m.on !== undefined) return false; const dx = m.x - h.x, dy = m.y - h.y, d = Math.hypot(dx, dy); return d < 1.15 + (h.big > 0 ? .6 : 0) + m.r && (dx * cx + dy * cy) / (d || 1) > .2; });
        const armed = this.strike(h, a, pow), hot = !armed && h.ab === 1 && g[(h.y + cy * .8 | 0) * N + (h.x + cx * .8 | 0)];
        if (armed) ; else if (hot > CRACK) this.hitBlock((h.y + cy * .8 | 0) * N + (h.x + cx * .8 | 0), C.melee * pow, h);
        else if (near.length) { near.forEach(m => this.hurtMon(m, C.melee * pow, h, cx * 5, cy * 5)); this.fx('slash', h.x + cx * .7, h.y + cy * .7, r2(a)); }
        else { this.shots.push({ id: this.id++, k: C.kind, x: h.x + cx * .3, y: h.y + cy * .3, vx: cx * C.shotV, vy: cy * C.shotV, l: .85, d: C.shot * pow, by: h }); this.fx('shot', h.x, h.y, C.kind); }
      }
      if (I.p !== h.pc) { const go = h.pc >= 0 && I.p > h.pc; h.pc = I.p; if (go && h.pots > 0) { // compteur d'appuis : un appui bref n'est jamais perdu
        h.pots--; h.s.pot++; const R = 6.5; this.crush(h.x, h.y, 5, h); if (this.worm && Math.hypot(this.worm.x - h.x, this.worm.y - h.y) < R) this.hurtWorm(60 * this.scale, h); this.fx('bomb', h.x, h.y); for (const m of this.mons) if (Math.hypot(m.x - h.x, m.y - h.y) < R) this.hurtMon(m, 60 * this.scale, h, 0, 0, 1); for (const n of this.nests) if (Math.hypot(n.x + .5 - h.x, n.y + .5 - h.y) < R) this.hurtNest(n, 40 * this.scale, h); } }
      for (const i of this.items) if (i.on && Math.abs(i.x - h.x) < .65 && Math.abs(i.y - h.y) < .65) this.takeItem(h, i);
      for (const l of this.loot) if (!l.off && l.age > .5 && Math.abs(l.x - h.x) < .65 && Math.abs(l.y - h.y) < .65) this.takeLoot(h, l);
      if (h.ride < 0) { const n = this.map.ti[(h.y | 0) * N + (h.x | 0)]; if (n >= 0 && (this.trapCd[n] <= 0 || this.map.traps[n].t === 3)) this.trap(h, n); }
      this.map.buttons.forEach((b, n) => { if (!this.btn[n] && Math.abs(b.x - h.x) < .55 && Math.abs(b.y - h.y) < .55) this.press(b, n, h); });
      if (h.hp <= 0) { h.hp = 0; h.st = 1; this.dropAll(h); this.fx('dead', h.x, h.y); }
    }
    takeItem(h, i) {
      if (i.t === FOOD && h.hp > h.max - 30 || i.t === S.CURSED && h.cu >= 0) return; i.on = 0; this.fx('get', i.x, i.y, i.t);
      if (i.t === FOOD) this.eat(h); const k = Math.max(1, this.crew / 2); if (i.t === GOLD) this.earn(h, Math.round(10 * k)); if (i.t === CHEST) { this.earn(h, Math.round(50 * k)); this.gain(h, 6); } if (i.t === POTION) h.pots++; if (i.t === S.WEAPON) this.grabWeapon(h, i.k); if (i.t === S.CURSED) this.grabCurse(h, i.k);
    }
    takeLoot(h, l) {
      const i = this.heroes.indexOf(h); if (l.t === FOOD && h.hp > h.max - 30 || l.t === S.CURSED && h.cu >= 0 || l.no === i) return; l.off = 1; this.fx('get', l.x, l.y, l.t);
      if (l.t === FOOD) this.eat(h); if (l.t === GOLD) this.earn(h, l.n); if (l.t === S.WEAPON) this.grabWeapon(h, l.k, l.n); if (l.t === S.CURSED) this.grabCurse(h, l.k);
    }
    eat(h) { h.hp = Math.min(h.max, h.hp + 110); h.s.eat++; }
    openGate(gi) { for (const e of this.doors) if (e.g === gi) { e.on = 0; this.map.g[e.y * N + e.x] = FLOOR; } }
    press(b, n, h) {
      this.btn[n] = 1; const M = this.map, i = this.heroes.indexOf(h);
      if (b.k === 1) { this.earn(h, 15); this.gain(h, 5); const left = M.buttons.filter((q, j) => q.k === 1 && !this.btn[j]).length; this.fx('btn', b.x, b.y, left); if (!left) this.openGate(b.g); }
      if (b.k === 2) { this.gt[b.g] = M.gates[b.g].secs; this.openGate(b.g); this.fx('timer', b.x, b.y, this.gt[b.g]); }
      if (b.k === 3) { // bouton cadeau : que du bon
        const ev = ['or', 'geant', 'festin'], e = ev[Math.random() * ev.length | 0];
        if (e === 'or') for (const p of this.free(b.x, b.y, 3.5, 14)) this.drop(GOLD, p.x, p.y, 10);
        if (e === 'festin') for (const p of this.free(b.x, b.y, 2, 2)) this.drop(FOOD, p.x, p.y);
        if (e === 'geant') h.big = 12;
        this.fx('myst', b.x, b.y, i * 10 + ev.indexOf(e));
      }
    }
    // quelqu'un, même à terre, dans la salle fermée par cette grille (e = marge pour compter aussi le seuil)
    inside(gi, e = 1.5) { const G = this.map.gates[gi]; return this.heroes.some(h => h.st !== 2 && h.x > G.x - e && h.x < G.x + G.w + e && h.y > G.y - e && h.y < G.y + G.h + e); }
    stepGates(dt) {
      // filet de sécurité : une grille ou une porte fermée avec quelqu'un derrière s'ouvre, quelle que soit la façon dont il est entré
      this.map.gates.forEach((q, gi) => { if (this.doors.some(d => d.g === gi && d.on) && this.inside(gi, 0)) { this.openGate(gi); if (q.k === 2) this.gt[gi] = .01; } });
      this.gt.forEach((t, gi) => { if (t <= 0) return; this.gt[gi] = t - dt; if (t - dt > 0) return; const G = this.map.gates[gi];
        if (this.inside(gi)) { this.gt[gi] = .01; return; } // jamais refermée sur un héros
        for (const d of this.doors) if (d.g === gi) { d.on = 1; this.map.g[d.y * N + d.x] = GATE; for (const m of this.mons) if (Math.abs(m.x - d.x - .5) < .5 + m.r && Math.abs(m.y - d.y - .5) < .5 + m.r) this.hurtMon(m, 1e6); }
        this.map.buttons.forEach((b, n) => { if (b.g === gi) this.btn[n] = 0; }); this.fx('door', G.x + G.w / 2, G.y + G.h / 2); });
    }
    fire(m, a, v, d, clan = -1) { if (this.shots.length < 120) this.shots.push({ id: this.id++, k: 4, x: m.x, y: m.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, l: 2, d, foe: 1, clan }); }
    stepMon(m, dt) {
      const M = this.sp[m.t], g = this.map.g, D = M.dmg * (m.mini ? .6 : 1); m.cd -= dt; m.hurt = Math.max(0, m.hurt - dt); m.ph += dt; m.open = Math.max(0, m.open - dt);
      const pushed = () => { if (m.kx || m.ky) { slide(g, m, m.kx * dt, m.ky * dt, .3); m.kx *= .8; m.ky *= .8; if (Math.abs(m.kx) + Math.abs(m.ky) < .1) m.kx = m.ky = 0; } };
      if (m.on !== undefined) { // la saucisse accrochée : elle boit la vie de son porteur, qu'une parade fait lâcher
        const h = this.heroes[m.on]; m.ont -= dt; if (h.st || m.ont <= 0 || h.gd > 0 && h.gd < .2) { delete m.on; m.stun = h.gd > 0 ? 1.6 : .5; if (h.gd > 0) { this.fx('pare', h.x, h.y, 2); m.kx = Math.cos(h.a) * 13; m.ky = Math.sin(h.a) * 13; } } else { m.x = h.x; m.y = h.y; h.hp -= 8 * dt * this.ease * (1 + .19 * (this.floor - 1)); } return;
      }
      if (m.stun > 0) { m.stun -= dt; m.dash = m.wind = m.wt = 0; pushed(); return; }
      let T = null, d = 99; for (const h of this.live) { const e = Math.hypot(h.x - m.x, h.y - m.y) * (h.cu === 2 ? .35 : 1); if (e < d) { d = e; T = h; } } if (T) d = Math.hypot(T.x - m.x, T.y - m.y);
      let foe = null; if (this.rl.includes(S.R.WAR) && !M.boss) for (const q of this.mons) if (q.t !== 4 && !q.dead && q.t % 2 !== m.t % 2) { const e = Math.hypot(q.x - m.x, q.y - m.y); if (e < 7 && e < d * 1.25 && sight(g, m, q)) { d = e; T = foe = q; } }
      if (m.tg && m.tg.st === 0) { foe = null; T = m.tg; d = Math.hypot(T.x - m.x, T.y - m.y); } // embuscade : ne vise que celui qui l'a déclenchée
      if (!T) return; const f = this.flow, c = (m.y | 0) * N + (m.x | 0), fd = f[c]; if (!m.awake) { if (foe || d < 9 && fd >= 0 && fd < 14) m.awake = 1; else return; }
      let dx = 0, dy = 0; const los = d < 9 && sight(g, m, T), shooter = M.role === 'tir' || M.role === 'siffle' || (M.role === 'tir3' && !M.boss);
      if (los) { dx = (T.x - m.x) / d; dy = (T.y - m.y) / d; if (shooter && d < 6) { const s = d < 3.8 ? -1 : 0; dx *= s; dy *= s; } }
      else if (fd > 0) { let b = fd; for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const e = f[c + j * N + i]; if (e >= 0 && e < b) { b = e; dx = (m.x | 0) + i + .5 - m.x; dy = (m.y | 0) + j + .5 - m.y; } } }
      const l = Math.hypot(dx, dy) || 1; if (l > 1 || !los) { dx /= l; dy /= l; }
      let sp = M.speed * (1 + Math.min(.4, this.floor * .035)) * (m.mini ? 1.2 : 1) * (m.rage ? 1.3 : 1) * (m.hot > this.t ? 1.4 : 1) * (this.wet(m) ? .45 : 1); const reach = m.r + (foe ? foe.r : .42);
      if (los) {
        if (M.move === 'zigzag' && d > 1.3) { const z = Math.sin(m.ph * 6) * .95, ox = dx; dx -= dy * z; dy += ox * z; }
        if (M.move === 'bond') sp *= Math.max(.1, Math.sin(m.ph * 6)) * 1.9;
        if (M.move === 'charge') { m.dc -= dt; if (m.dash > 0) { m.dash -= dt; dx = m.dx; dy = m.dy; sp = 9.5; } else if (m.wind > 0) { m.wind -= dt; sp = 0; if (m.wind <= 0) { m.dash = .42; m.dx = (T.x - m.x) / d; m.dy = (T.y - m.y) / d; } } else if (m.dc <= 0 && d < 6 && d > 1.4) { m.wind = .5; m.dc = 2.6 + Math.random(); } }
      } else m.wind = m.dash = 0;
      m.mv = dx || dy ? 1 : 0; if (d < 9) { const A = Math.atan2(T.y - m.y, T.x - m.x); if (M.role === 'plat') { const e = Math.atan2(Math.sin(A - m.a), Math.cos(A - m.a)); m.a += clamp(e, -2 * dt, 2 * dt); } else m.a = A; } else if (m.mv) m.a = Math.atan2(dy, dx);
      if (this.rl.includes(S.R.ICE)) { const e = Math.min(1, dt * 2.2), go = d > reach || shooter ? 1.1 : 0; m.vx = (m.vx || 0) + (dx * sp * go - (m.vx || 0)) * e; m.vy = (m.vy || 0) + (dy * sp * go - (m.vy || 0)) * e; const x = m.x, y = m.y; slide(g, m, m.vx * dt, m.vy * dt, Math.min(.42, m.r)); if (m.x === x) m.vx *= -.4; if (m.y === y) m.vy *= -.4; }
      else if (d > reach || shooter) slide(g, m, dx * sp * dt, dy * sp * dt, Math.min(.42, m.r));
      { const n = this.map.ti[(m.y | 0) * N + (m.x | 0)], q = this.map.traps[n]; if (q && !q.t && !M.boss && !(m.spk > this.t) && spikes(this.t, q) === 2) { m.spk = this.t + .7; this.hurtMon(m, 26 * this.scale, null); if (m.dead) return; } } pushed();
      if (M.role === 'bave' && m.mv && (m.gt = (m.gt ?? 1) - dt) <= 0) { m.gt = 1.3; if (this.goo.length < 30) this.goo.push({ x: r2(m.x), y: r2(m.y), l: 6 }); }
      if (d < reach + .12 && m.cd <= 0 && !shooter && (M.role !== 'plat' || Math.cos(Math.atan2(T.y - m.y, T.x - m.x) - m.a) > .4)) {
        m.cd = M.boss ? .9 : .7; if (M.role === 'boum') { m.dead = 1; this.fuse.push({ t: 0, x: m.x, y: m.y, r: 1.75, d: 40 * this.scale, hd: D }); return; }
        if (foe) { this.hurtMon(foe, D * 1.1 * this.scale, null, dx * 4, dy * 4); if (foe.dead && Math.random() < .5) this.drop(Math.random() < .12 ? FOOD : GOLD, foe.x, foe.y, 6); return; }
        const p = this.hurtHero(T, D * (m.dash > 0 ? 1.5 : 1), m.x, m.y); m.open = 1;
        if (p && !M.boss) { m.stun = p > 1 ? 1.5 : .25; m.kx = -dx * (p > 1 ? 12 : 6); m.ky = -dy * (p > 1 ? 12 : 6); }
        else if (!p && !(T.inv > 0)) { if (M.role === 'flan') { this.shove(T, dx * 13, dy * 13); this.fx('boing', T.x, T.y); } if (M.role === 'colle') { m.on = T.i; m.ont = 7; this.fx('colle', T.x, T.y, T.i); } }
      }
      if (M.role === 'siffle') { if (m.wt > 0) { if ((m.wt -= dt) <= 0) { for (const q of this.mons) if (q !== m && Math.hypot(q.x - m.x, q.y - m.y) < 9) { q.awake = 1; q.hot = this.t + 4; } this.fx('siffle', m.x, m.y); } } else if (los && m.cd <= 0) { m.wt = .9; m.cd = 6; } }
      else if (shooter && los && m.cd <= 0) { const n = M.role === 'tir3' ? 3 : 1; for (let i = 0; i < n; i++) this.fire(m, m.a + (i - (n - 1) / 2) * .26, 5.8, D, m.t); m.cd = n > 1 ? 2 : 1.6; this.fx('hex', m.x, m.y); }
      if (M.boss && los) {
        m.bc = (m.bc ?? 1.5) - dt; m.sum -= dt;
        if (m.bc <= 0) { if (M.role === 'spirale') { m.sa = (m.sa || 0) + .55; for (const e of [0, 2.1, 4.2]) this.fire(m, m.sa + e, 4.6, 16); m.bc = .28; } else { const n = M.role === 'anneau' ? 16 : 7; for (let i = 0; i < n; i++) this.fire(m, m.a + (M.role === 'anneau' ? i / n * 6.283 : (i - 3) * .24), 5.2, 18); m.bc = M.role === 'anneau' ? 2.1 : 1.7; } this.fx('hex', m.x, m.y); }
        if (m.sum <= 0) { m.sum = 7; for (const p of this.free(m.x, m.y, 2.2, 3)) if (this.mons.length < 70) this.spawn(0, p.x, p.y).awake = 1; }
      }
    }
    step(dt = 1 / 30) {
      if (this.over) return; this.t += dt; if (this.shop) { this.shop.t -= dt; if (this.shop.t <= 0 || this.heroes.every(h => h.st === 2 || h.rd)) this.next(); return; }
    const g = this.map.g;
      this.heroes.forEach(h => { if (!h.st) this.stepHero(h, dt); });
      if (!this.live.length) { if (!this.heroes.some(h => h.st === 1)) return; if (!this.down) { this.down = 3.4; this.falls++; const h = this.heroes.find(h => h.st === 1); this.fx('echec', h.x, h.y, this.floor); } if ((this.down -= dt) <= 0) this.replay(); return; }
      for (const h of this.live) if (h.id > IDLE && h.ride < 0) { const o = this.active.find(q => this.far(h, q)); if (o) { h.x = o.x; h.y = o.y; h.pt = o.pt; h.inv = 1; } } // qui ne touche plus à rien suit le groupe
      this.stepRules(dt); { // deux wagons, une poussée : si le groupe se retrouve quand même séparé, l'égaré rejoint le plus grand nombre
        const A = this.active, off = (a, b) => Math.abs(a.x - b.x) > BOX[0] + .8 || Math.abs(a.y - b.y) > BOX[1] + .8, n = A.map(a => A.filter(b => off(a, b)).length); if (n.some(k => k)) { const q = A[n.indexOf(Math.min(...n))]; for (const o of A) if (o !== q && off(o, q)) { o.x = q.x; o.y = q.y; o.pt = q.pt; o.ride = q.ride; o.vx = o.vy = 0; o.inv = Math.max(o.inv, 1); this.fx('porte', o.x, o.y); } } } this.stepHazards(dt); this.stepGates(dt); this.trapCd = this.trapCd.map(c => Math.max(0, c - dt)); for (const l of this.loot) l.age += dt; this.loot = this.loot.filter(l => !l.off);
      if ((this.ft -= dt) <= 0) { this.ft = .25; this.distances(); }
      for (const l of this.loot) if (l.no !== undefined && Math.hypot(l.x - this.heroes[l.no].x, l.y - this.heroes[l.no].y) > 1.4) delete l.no;
      for (const n of this.nests) if (n.hp > 0 && !this.wet({ x: n.x, y: n.y })) { const D = this.flow, c = n.y * N + n.x, near = [1, -1, N, -N].filter(e => g[c + e] === FLOOR && D[c + e] >= 0 && D[c + e] < 13); if (!near.length) continue; n.cd -= dt; if (n.cd <= 0) { n.cd = Math.max(.9, 2.5 - this.floor * .14) * Math.pow(.7, Math.log2(Math.max(1, this.live.length))) * (this.tr?.on ? .7 : 1); if (this.mons.length < 70) { const e = near[Math.random() * near.length | 0]; this.spawn(n.t, (c + e) % N + .5, ((c + e) / N | 0) + .5); this.mons.at(-1).awake = 1; } } }
      this.mons.forEach(m => this.stepMon(m, dt));
      // les monstres s'écartent les uns des autres
      const M = this.mons; for (let i = 0; i < M.length; i++) for (let j = i + 1; j < M.length; j++) { const a = M[i], b = M[j], dx = b.x - a.x, dy = b.y - a.y, r = a.r + b.r, q = dx * dx + dy * dy; if (q < r * r && q > 1e-6) { const l = Math.sqrt(q), k = (r - l) / l * .3; if (a.on !== undefined || b.on !== undefined) continue; if (a.t !== 4) slide(g, a, -dx * k, -dy * k, .3); if (b.t !== 4) slide(g, b, dx * k, dy * k, .3); } }
      for (const s of this.shots) for (let k = 0; k < 2 && s.l > 0; k++) {
        if (s.k === 5) { this.stepBoomerang(s, dt / 2); if (s.l <= 0) break; }
        s.x += s.vx * dt / 2; s.y += s.vy * dt / 2; s.l -= dt / 2;
        const c = (s.y | 0) * N + (s.x | 0); if (g[c] !== FLOOR && !s.bk) { if (s.k === 10 && s.bn-- > 0) { s.x -= s.vx * dt / 2; s.y -= s.vy * dt / 2; const X = g[(s.y | 0) * N + (s.x + s.vx * dt / 2 | 0)] !== FLOOR, Y = g[(s.y + s.vy * dt / 2 | 0) * N + (s.x | 0)] !== FLOOR; if (X || !Y) s.vx *= -1; if (Y || !X) s.vy *= -1; s.hit = []; s.l = Math.max(s.l, .5); if (g[c] === NEST) this.hurtNest(this.nests.find(n => n.y * N + n.x === c), s.d, s.by); else if (g[c] > GATE) this.hitBlock(c, s.d, s.by); this.fx('ting', s.x, s.y); break; }
        if (g[c] > GATE) { this.hitBlock(c, s.d, s.by, s.k === 8); if (s.k === 5) { s.bk = 1; s.hit = []; } else s.l = 0; break; } if (s.k === 5) { if (g[c] === NEST) this.hurtNest(this.nests.find(n => n.y * N + n.x === c), s.d, s.by); s.bk = 1; s.hit = []; break; } if (g[c] === NEST && !s.foe) this.hurtNest(this.nests.find(n => n.y * N + n.x === c), s.d, s.by); else this.fx('chip', s.x, s.y); s.l = 0; break; }
        if (s.foe) { for (const h of this.live) if (Math.hypot(h.x - s.x, h.y - s.y) < (h.gd > 0 ? .55 : .42)) { if (this.hurtHero(h, s.d, s.x - s.vx * .06, s.y - s.vy * .06) === 2) { s.foe = 0; s.by = h; s.vx *= -1.7; s.vy *= -1.7; s.d *= 3; s.l = 1.5; } else s.l = 0; break; } if (s.clan >= 0 && s.l > 0 && this.rl.includes(S.R.WAR)) for (const m of M) if (!m.dead && m.t !== 4 && m.t % 2 !== s.clan % 2 && Math.hypot(m.x - s.x, m.y - s.y) < m.r + .18) { this.hurtMon(m, s.d * this.scale, null); s.l = 0; break; } }
        else if (this.worm?.st === 2 && s.k !== 5 && !s.hit && this.worm.seg.some(q => Math.hypot(q[0] - s.x, q[1] - s.y) < .7)) { this.hurtWorm(s.d, s.by); s.l = 0; }
        else if (s.hit) { for (const m of M) if (!m.dead && !s.hit.includes(m.id) && Math.hypot(m.x - s.x, m.y - s.y) < m.r + .4) { s.hit.push(m.id); this.hurtMon(m, s.d, s.by, s.vx * .2, s.vy * .2); } if (this.worm?.st === 2 && !s.hit.includes(0) && this.worm.seg.some(q => Math.hypot(q[0] - s.x, q[1] - s.y) < .8)) { s.hit.push(0); this.hurtWorm(s.d, s.by); } }
        else for (const m of M) if (!m.dead && Math.hypot(m.x - s.x, m.y - s.y) < m.r + .18) { this.hurtMon(m, s.d, s.by, s.vx * .25, s.vy * .25); s.l = 0; break; }
      }
      this.shots = this.shots.filter(s => s.l > 0); this.mons = M.filter(m => !m.dead);
      if (this.tr) { // le casse : il faut ressortir à tous avec le trésor
        const e = this.map.exit, L = this.live, c = this.heroes[this.tr.by]; const on = h => Math.hypot(h.x - e.x, h.y - e.y) < 1.4; if (L.length && c && !c.st && on(c) && this.leaving(L, on, dt)) { this.gain(c, 120); this.awards(); this.won = this.over = true; this.fx('gagne', c.x, c.y, this.tr.by); } return; }
      const e = this.map.exit, L = this.live, up = this.bossUp(), on = h => Math.hypot(h.x - e.x, h.y - e.y) < 1.3;
      if (!up && !this.first) { const h = L.find(on); if (h) { this.first = h; const b = 12 + 3 * this.floor; this.earn(h, 20 + 10 * this.floor); this.gain(h, b); if (this.heroes.length > 1) this.fx('first', h.x, h.y, this.heroes.indexOf(h) * 1000 + b); } }
      if (L.length && !up && this.leaving(L, on, dt)) this.openShop();
    }
    stepHazards(dt) { // scies, meurtrières et flaques de soupe
      for (const q of this.goo) q.l -= dt; this.goo = this.goo.filter(q => q.l > 0); for (const h of this.live) if (h.ride < 0 && this.goo.some(q => Math.hypot(q.x - h.x, q.y - h.y) < .6)) h.slow = Math.max(h.slow, .2);
      const M = this.map; for (const s of M.saws) { const [x, y] = sawAt(this.t, s); for (const h of this.live) if (h.ride < 0 && !(h.inv > 0) && Math.hypot(h.x - x, h.y - y) < .72) { this.hurtHero(h, 44); h.inv = .7; h.s.trap++; const d = Math.hypot(h.x - x, h.y - y) || 1; this.shove(h, (h.x - x) / d * 7, (h.y - y) / d * 7); } for (const m of this.mons) if (m.t !== 4 && !(m.spk > this.t) && Math.hypot(m.x - x, m.y - y) < .5 + m.r) { m.spk = this.t + .7; this.hurtMon(m, 40 * this.scale, null); } }
      for (const s of M.slits) { const p = (this.t + s.o) % s.per; if (p < dt && this.live.some(h => Math.abs(h.x - s.x) < 13 && Math.abs(h.y - s.y) < 8)) { this.shots.push({ id: this.id++, k: 7, x: s.x + .5 + s.d * .7, y: s.y + .5, vx: s.d * 8.5, vy: 0, l: 2, d: 26, foe: 1, clan: -1 }); this.fx('fleche', s.x + .5, s.y + .5); } }
    }
    snapshot(ev = this.ev) {
      const bits = a => a.map(o => o.on).join('');
      return this.rulesView({ t: r2(this.t), sd: this.seed, f: this.floor, tn: this.tn, fa: this.falls, dn: this.down > 0 ? 1 : 0, xt: this.xt > 0 ? Math.ceil(12 - this.xt) : 0, h: this.heroes.map(h => [r2(h.x), r2(h.y), r2(h.a), Math.ceil(h.hp), h.max, h.lvl, h.pots, h.c, h.st, h.swing > 0 ? 1 : 0, h.hurt > 0 ? 1 : 0, h.mv, r2(h.xp / Game.need(h.lvl)), h.gold, h.kills, h.big > 0 ? 1 : 0, h.up, h.tot, h.rd, this.bits(h), h.w, h.wn, h.cu]),
        m: this.mons.map(m => [m.id, m.t, r2(m.x), r2(m.y), r2(m.a), m.hurt > 0 ? 1 : m.stun > 0 ? 3 : m.wind > 0 || m.wt > 0 ? 2 : m.hot > this.t ? 4 : 0, m.t === 4 ? r2(m.hp / m.max) : 1, m.mini]), p: this.shots.map(s => [s.id, s.k, r2(s.x), r2(s.y), r2(Math.atan2(s.vy, s.vx))]),
        it: bits(this.items), dr: bits(this.doors), n: this.nests.map(n => r2(n.hp / n.max)), l: this.loot.map(l => [l.id, l.t, r2(l.x), r2(l.y), l.k ?? 0]), bt: this.btn.join(''), gt: this.gt.map(t => Math.ceil(t)), tr: this.trapCd.map(c => c > 0 ? 1 : 0).join(''), go: this.goo.map(q => [q.x, q.y]), sh: this.shop ? Math.max(1, Math.ceil(this.shop.t)) : 0, b: this.bossUp() ? 1 : 0, w: this.over ? 1 : 0, e: ev });
    }
  }
  const S = root.Sim = { N, WALL, FLOOR, DOOR, NEST, GATE, CRACK, CRUMB, BARREL, BOX, CLASSES, SHOP, price, speedOf, spikes, makeSpecies, count, makeMap, Game, walk, slide, tie, sawAt, clamp, rng, BEASTS, BOSSES, PLANS };
  if (typeof module !== 'undefined') module.exports = root.Sim;
})(typeof window !== 'undefined' ? window : globalThis);
if (typeof module !== 'undefined') require('./regles.js');
