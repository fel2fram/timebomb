// Rosée : règles du jeu. Aucun accès au navigateur, testable dans Node.
// Monde ouvert : une grande mare, cinq régions, quatre bourgeons à réveiller, un tardigrade endormi.
export const DT = 1 / 30, TAU = Math.PI * 2;
export const SYM = [5, 3, 6, 4, 8, 7, 9, 10];
export const R = 4200;
const at = (deg, d) => ({ x: Math.round(Math.cos(deg * Math.PI / 180) * d), y: Math.round(Math.sin(deg * Math.PI / 180) * d) });
export const BIOMES = [
  { name: 'La Clairière', x: 0, y: 0, col: '#f7f0cd', foes: { v: 6 } },
  { name: 'La Mousse', ...at(-160, 1700), col: '#c9e09a', foes: { v: 8, t: 4, c: 1 } },
  { name: 'Les Racines', ...at(125, 2200), col: '#edcda3', foes: { v: 7, t: 3, r: 2, c: 2 } },
  { name: 'Les Roseaux', ...at(45, 2700), col: '#a9dcd9', foes: { v: 7, t: 3, s: 3, o: 1 } },
  { name: 'L’Orage', ...at(-30, 3100), col: '#c0b8e2', foes: { v: 6, t: 3, s: 3, r: 2, o: 2 } },
  { name: 'Le Nid', ...at(-95, 3100), col: '#ecb8b4', foes: { v: 6, t: 2, o: 1 } },
];
export const BUDS = BIOMES.slice(1, 5), LAIR = BIOMES[5], SAFE = 620;
export function biomeAt(x, y) {
  if (Math.hypot(x, y) < 800) return 0;
  let m = 1e9, b = 0;
  for (let i = 1; i < 6; i++) { const d = Math.hypot(x - BIOMES[i].x, y - BIOMES[i].y); if (d < m) { m = d; b = i; } }
  return b;
}
export function seeded(a) { return () => { a |= 0; a = a + 0x6d2b79f5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
// Galets : mêmes positions pour tout le monde, on les contourne.
export const ROCKS = (() => {
  const r = seeded(77), out = [];
  for (let i = 0; i < 2000 && out.length < 150; i++) {
    const a = r() * TAU, d = Math.sqrt(r()) * (R - 200), k = { x: Math.cos(a) * d, y: Math.sin(a) * d, r: 45 + r() * r() * 110, s: r() };
    if (d < 420 || BIOMES.some((b, j) => j && Math.hypot(b.x - k.x, b.y - k.y) < (j === 5 ? 750 : 360)) || out.some((o) => Math.hypot(o.x - k.x, o.y - k.y) < o.r + k.r + 90)) continue;
    out.push(k);
  }
  return out;
})();

// v virgule, t toupie, c cloche, r ruban, s semeur, o ogive, b tardigrade.
// eat : taille à partir de laquelle on l'avale d'une bouchée.
export const FOES = {
  v: { hp: 10, r: 13, dmg: 0, sp: 115, val: 2, eat: 0 },
  t: { hp: 45, r: 32, dmg: 21, sp: 185, val: 4, eat: 2 },
  c: { hp: 65, r: 38, dmg: 20, sp: 0, val: 6, eat: 3 },
  r: { hp: 110, r: 21, dmg: 25, sp: 180, val: 9, eat: 9 },
  s: { hp: 60, r: 30, dmg: 16, sp: 55, val: 6, eat: 3 },
  o: { hp: 170, r: 44, dmg: 40, sp: 70, val: 13, eat: 9 },
  b: { hp: 750, r: 115, dmg: 38, sp: 80, val: 0, eat: 9 },
};
export const SEGS = 9, SEG = 25;

// ---------- organes ----------
export const SLOTS = 8;
export const SLOT_NAMES = ['avant', 'avant droit', 'flanc droit', 'arrière droit', 'arrière', 'arrière gauche', 'flanc gauche', 'avant gauche'];
export const ORGANS = {
  epine: { n: 'Épine', d: 'Blesse ce qui te touche de ce côté et amortit le choc.', w: 'Devant pour foncer, derrière contre les poursuivants.' },
  voile: { n: 'Voile', d: 'À l’arrière : +18 % de vitesse. Sur un flanc : +5 % et élan plus fréquent.', w: 'Tout devant, elle te freine.' },
  ecaille: { n: 'Écaille', d: 'Divise par deux et demi les dégâts venus de ce côté.', w: 'Les autres côtés restent nus.' },
  dard: { n: 'Dard', d: 'Tire tout seul sur l’ennemi qui passe devant lui.', w: 'Il ne vise que dans sa direction.' },
  trompe: { n: 'Trompe', d: 'Aspire de loin le pollen et les petites proies de ce côté.', w: 'Devant, tu manges en nageant.' },
  bobine: { n: 'Bobine', d: 'Fil plus long, et bien plus coupant vers une alliée de ce côté.', w: 'Place-la du côté où nagent tes alliées.' },
  glande: { n: 'Glande', d: 'Ton élan lâche un nuage acide à cet endroit.', w: 'Derrière, il couvre ta fuite.' },
  bulbe: { n: 'Bulbe', d: 'Soigne les alliées proches de ce côté, et toi un peu.', w: 'Tourne-le vers celles que tu protèges.' },
};
export const OKEYS = Object.keys(ORGANS);
const PREF = { epine: [0, 1, 7, 4], voile: [4, 3, 5, 2, 6], ecaille: [7, 1, 3, 5], dard: [1, 7, 0, 2], trompe: [0, 1, 7], bobine: [2, 6], glande: [4, 3, 5], bulbe: [6, 2] };
const slotA = (i) => (i * TAU) / SLOTS;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const count = (p, k) => (p.org || []).reduce((n, o) => n + (o === k), 0);
// combien d'organes k regardent la direction absolue dir, à tol radians près
const facing = (p, k, dir, tol) => p.org.reduce((n, o, i) => n + (o === k && Math.abs(wrap(dir - p.a - slotA(i))) < tol ? 1 : 0), 0);

const rnd = (a = 1, b = 0) => b + Math.random() * (a - b);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const hyp = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const GROW = [0, 35, 110, 260], SCALE = [1, 1.2, 1.42, 1.68];
export const sizeOf = (score) => { let s = 0; while (s < 3 && score >= GROW[s + 1]) s++; return s; };
export const maxHp = (size) => 55 + 9 * size;
export function speedOf(p) {
  let k = 1;
  (p.org || []).forEach((o, i) => { if (o === 'voile') { const c = -Math.cos(slotA(i)); k += c > 0.1 ? 0.18 * c : c > -0.1 ? 0.05 : -0.05; } });
  return 240 * k;
}
export const dashCd = (p) => 2.3 * 0.85 ** (p.org || []).reduce((n, o, i) => n + (o === 'voile' && (i === 2 || i === 6)), 0);
const reach = (p) => 270 * (1 + 0.15 * count(p, 'bobine'));

function solid(p, r) {
  for (const k of ROCKS) { const dx = p.x - k.x, dy = p.y - k.y, m = k.r + r; if (Math.abs(dx) < m && Math.abs(dy) < m) { const d = Math.hypot(dx, dy) || 1; if (d < m) { p.x = k.x + (dx / d) * m; p.y = k.y + (dy / d) * m; } } }
  const d = Math.hypot(p.x, p.y), lim = R - r;
  if (d > lim) { p.x *= lim / d; p.y *= lim / d; }
}
// Déplacement commun à l'hôte et à la prédiction locale.
export function move(p, inp, dt) {
  let { x, y } = inp;
  const l = Math.hypot(x, y);
  if (l > 1) { x /= l; y /= l; }
  if (p.dash > 0) p.dash -= dt;
  else { const s = speedOf(p), k = Math.min(1, dt * 5.5); p.vx += (x * s - p.vx) * k; p.vy += (y * s - p.vy) * k; }
  if (l > 0.1) p.a = wrap(p.a + clamp(wrap(Math.atan2(y, x) - p.a), -9 * dt, 9 * dt));
  p.x += p.vx * dt; p.y += p.vy * dt;
  solid(p, 24);
}
export function startDash(p, inp) {
  let l = Math.hypot(inp.x, inp.y), x = inp.x, y = inp.y;
  if (l < 0.1) { x = Math.cos(p.a); y = Math.sin(p.a); l = 1; }
  p.vx = (x / l) * 680; p.vy = (y / l) * 680; p.a = Math.atan2(y, x); p.dash = 0.23; p.cd = dashCd(p);
}
// Chaque rosace se relie à ses deux voisines les plus proches, à portée.
export function links(ps) {
  const out = [], seen = new Set(), up = ps.filter((p) => !p.down);
  for (const a of up) {
    const near = up.filter((b) => b !== a).map((b) => [hyp(a, b), b]).filter(([d, b]) => d < Math.max(reach(a), reach(b))).sort((u, v) => u[0] - v[0]).slice(0, 2);
    for (const [, b] of near) { const k = a.id < b.id ? a.id + '|' + b.id : b.id + '|' + a.id; if (!seen.has(k)) { seen.add(k); out.push([a, b]); } }
  }
  return out;
}
const segDist = (px, py, a, b) => {
  const dx = b.x - a.x, dy = b.y - a.y, t = clamp(((px - a.x) * dx + (py - a.y) * dy) / (dx * dx + dy * dy || 1), 0, 1);
  return Math.hypot(px - a.x - dx * t, py - a.y - dy * t);
};
export function follow(body, x, y) {
  let px = x, py = y;
  for (const s of body) { const dx = s[0] - px, dy = s[1] - py, d = Math.hypot(dx, dy) || 1; s[0] = px + (dx / d) * SEG; s[1] = py + (dy / d) * SEG; px = s[0]; py = s[1]; }
}
const VIEW = 1350, r0 = Math.round;

export class Game {
  constructor(save) {
    this.t = 0; this.nid = 1; this.ps = []; this.gone = {}; this.ev = []; this.rosterV = 1;
    this.food = []; this.foes = []; this.shots = []; this.clouds = []; this.items = []; this.spawnT = 0; this.wonT = 0;
    this.gauge = save?.gauge || 0; this.tier = save?.tier || 0; this.given = save?.given || 0; this.cycle = save?.cycle || 0;
    this.buds = BUDS.map((b, i) => ({ x: b.x, y: b.y, pr: 0, open: !!save?.buds?.[i], wt: 0 }));
    for (const q of save?.ps || []) if (!q.bot) this.gone[q.id] = q;
    this.newBoss();
  }
  newBoss() { this.boss = this.addFoe('b', LAIR.x, LAIR.y); this.boss.st = 3; this.boss.vx = this.boss.vy = 0; }
  get n() { return Math.max(1, this.ps.length); }
  get target() { return r0((22 + 9 * this.tier) * (0.55 + 0.45 * this.n)); }
  get awake() { return this.buds.every((b) => b.open); }
  humans() { return this.ps.filter((p) => !p.bot); }
  get(id) { return this.ps.find((q) => q.id === id); }

  join(id, name, bot = false) {
    let p = this.get(id);
    if (p) { p.name = name; this.rosterV++; return p; }
    const used = new Set(this.ps.map((q) => q.col)), old = this.gone[id];
    delete this.gone[id];
    let col = old && !used.has(old.col) ? old.col : 0;
    while (used.has(col)) col++;
    p = { id, name, bot, col, org: old?.org ? [...old.org] : Array(SLOTS).fill(null), bag: [...(old?.bag || [])], offer: old?.offer || null,
      picks: old ? old.picks + this.given - old.given : this.given, score: old?.score || 0, inp: { x: 0, y: 0 }, want: false, x: 0, y: 0, a: -Math.PI / 2 };
    const mate = this.ps.find((q) => !q.down);
    this.revive(p, old?.x !== undefined ? old : mate ? { x: mate.x + 60, y: mate.y } : { x: 0, y: 0 });
    this.ps.push(p); this.offer(p); this.rosterV++;
    if (bot) this.autoEquip(p);
    return p;
  }
  revive(p, o) {
    p.size = sizeOf(p.score);
    Object.assign(p, { x: o.x, y: o.y, vx: 0, vy: 0, dash: 0, cd: 0, inv: 2.5, down: 0, rev: 0, bl: 0, calm: 9, closed: false, hp: maxHp(p.size), dt: p.dt || [] });
    solid(p, 24);
  }
  leave(id) {
    const p = this.get(id);
    if (!p) return;
    this.ps = this.ps.filter((q) => q !== p);
    if (!p.bot) this.gone[id] = this.pack(p);
    this.rosterV++;
  }
  pack(p) { return { id: p.id, name: p.name, bot: p.bot, col: p.col, org: p.org, bag: p.bag, picks: p.picks, offer: p.offer, given: this.given, score: p.score, x: r0(p.x), y: r0(p.y) }; }
  save() { return { gauge: this.gauge, tier: this.tier, given: this.given, cycle: this.cycle, buds: this.buds.map((b) => b.open), ps: this.ps.map((p) => this.pack(p)).concat(Object.values(this.gone)) }; }
  // Une compagne automatique tant qu'il n'y a qu'une personne.
  companion() {
    const h = this.humans().length, b = this.ps.find((p) => p.bot);
    if (h === 1 && !b) this.join('bot', 'Lentille', true);
    else if (h > 1 && b) this.leave(b.id);
  }

  // ---------- organes : choix puis placement ----------
  offer(p) {
    if (p.offer || p.picks <= 0) return;
    const pool = [...OKEYS];
    p.offer = [0, 1, 2].map(() => pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
  }
  pick(id, i) {
    const p = this.get(id), k = p?.offer?.[i];
    if (!k || p.bag.length >= 12) return;
    p.bag.push(k); p.offer = null; p.picks--; this.offer(p); this.rosterV++;
  }
  // from et to : 's3' (emplacement) ou 'b0' (réserve) ; échange si la place est prise
  put(id, from, to) {
    const p = this.get(id), F = /^([sb])(\d+)$/.exec(from), T = /^([sb])(\d+)$/.exec(to);
    if (!p || !F || !T || p.down) return;
    const i = +F[2], j = +T[2], src = F[1] === 's' ? p.org : p.bag, k = src[i];
    if (!k || (F[1] === 's' && i >= SLOTS) || (T[1] === 's' && j >= SLOTS)) return;
    if (T[1] === 's') {
      const old = p.org[j]; p.org[j] = k;
      if (F[1] === 's') { if (i !== j) p.org[i] = old; } else if (old) p.bag[i] = old; else p.bag.splice(i, 1);
    } else if (F[1] === 's') { p.org[i] = null; p.bag.push(k); }
    this.rosterV++;
  }
  autoEquip(p) {
    if (p.down) return;
    while (p.offer && p.bag.length < 12) this.pick(p.id, Math.floor(Math.random() * 3));
    while (p.bag.length) { const s = [...PREF[p.bag[0]], 0, 1, 2, 3, 4, 5, 6, 7].find((i) => !p.org[i]); if (s === undefined) break; this.put(p.id, 'b0', 's' + s); }
  }
  giveAll() { this.given++; for (const p of this.ps) { p.picks++; this.offer(p); if (p.bot) this.autoEquip(p); } this.rosterV++; }

  // ---------- population, seulement autour des joueuses ----------
  addFood(x, y, v = 1) { const f = { id: this.nid++, x, y, v }; solid(f, 12); this.food.push(f); }
  addFoe(k, x, y) {
    const F = FOES[k], a = rnd(TAU), hp = F.hp * (1 + 0.4 * this.cycle);
    const e = { id: this.nid++, k, x, y, a, vx: Math.cos(a) * F.sp, vy: Math.sin(a) * F.sp, hp, max: hp, tm: rnd(3, 1), st: 0, cut: 0, sp: 0 };
    if (k === 'r') e.body = Array.from({ length: SEGS }, (_, i) => [x - i * SEG, y]);
    if (k === 'b') e.wave = 6;
    this.foes.push(e);
    return e;
  }
  spotNear(p, lo, hi) {
    for (let i = 0; i < 12; i++) {
      const a = rnd(TAU), d = rnd(hi, lo), s = { x: p.x + Math.cos(a) * d, y: p.y + Math.sin(a) * d };
      if (Math.hypot(s.x, s.y) > R - 90 || ROCKS.some((k) => hyp(k, s) < k.r + 45) || (lo > 500 && this.ps.some((q) => hyp(q, s) < lo))) continue;
      return s;
    }
    return null;
  }
  calmZone(s) { return Math.hypot(s.x, s.y) < SAFE || this.buds.some((b) => b.open && hyp(b, s) < 380); }
  populate(dt) {
    this.spawnT -= dt;
    if (this.spawnT > 0) return;
    this.spawnT = 0.4;
    const far = (o, d) => this.ps.every((p) => hyp(p, o) > d);
    this.food = this.food.filter((f) => !far(f, 1700));
    this.foes = this.foes.filter((e) => e.k === 'b' || !far(e, 1950));
    for (const p of this.humans()) {
      const nf = this.food.filter((f) => hyp(f, p) < 1150).length;
      for (let i = nf; i < Math.min(48, nf + (this.t < 1 ? 48 : 5)); i++) { const s = this.spotNear(p, this.t < 1 ? 80 : 420, 1150); if (s) this.addFood(s.x, s.y); }
      const s = this.spotNear(p, 760, 1300);
      if (!s) continue;
      const T = BIOMES[biomeAt(s.x, s.y)].foes, pack = 0.6 + 0.2 * this.ps.filter((q) => hyp(q, p) < 900).length, near = this.foes.filter((e) => hyp(e, p) < 1500);
      const lack = Object.keys(T).filter((k) => (k === 'v' || !this.calmZone(s)) && near.filter((e) => e.k === k).length < Math.round(T[k] * pack));
      if (lack.length) { const k = lack[Math.floor(Math.random() * lack.length)]; this.addFoe(k, s.x, s.y); if (k === 'v') for (let i = 0; i < 2; i++) this.addFoe('v', s.x + rnd(60, -60), s.y + rnd(60, -60)); }
    }
  }
  hurtFoe(e, d, by) {
    if (e.hp <= 0 || e.st === 3) return;
    e.hp -= d; e.cut = 0.15;
    if (e.hp > 0) return;
    this.ev.push(['k', r0(e.x), r0(e.y), e.k]);
    for (let i = 0; i < FOES[e.k].val; i += 2) this.addFood(e.x + rnd(40, -40), e.y + rnd(40, -40), 2);
  }
  gain(p, v) {
    this.gauge += v; p.score += v; p.hp = Math.min(maxHp(p.size), p.hp + 0.4 * v);
    const s = sizeOf(p.score);
    if (s > p.size) { p.size = s; p.hp = maxHp(s); this.ev.push(['u', r0(p.x), r0(p.y), p.id]); }
    if (this.gauge >= this.target) { this.gauge -= this.target; this.tier++; this.giveAll(); this.ev.push(['g', r0(p.x), r0(p.y)]); }
  }
  hurt(p, d, fx, fy, touch) {
    if (p.inv > 0 || p.down || p.dash > 0 || p.closed) return;
    const dir = Math.atan2(fy - p.y, fx - p.x);
    d *= 0.4 ** facing(p, 'ecaille', dir, 0.85);
    if (touch && facing(p, 'epine', dir, 0.7)) d *= 0.6;
    p.hp -= d; p.inv = 0.65; p.calm = 0;
    p.vx = -Math.cos(dir) * 400; p.vy = -Math.sin(dir) * 400;
    this.ev.push(['h', r0(p.x), r0(p.y), p.id]);
    if (p.hp <= 0) { p.hp = 0; p.down = 1; p.rev = 0; p.dash = 0; p.bl = 9; this.ev.push(['d', r0(p.x), r0(p.y), p.id]); }
  }
  // Mort : un organe tombe sur place, on renaît à la fleur la plus proche.
  die(p) {
    p.down = 2; p.bl = 3; p.score = Math.floor(p.score * 0.75); p.size = sizeOf(p.score);
    const full = p.org.map((o, i) => (o ? i : -1)).filter((i) => i >= 0);
    if (full.length) { const i = full[Math.floor(Math.random() * full.length)]; this.items.push({ id: this.nid++, x: p.x, y: p.y, k: p.org[i], own: p.id, l: 120 }); p.org[i] = null; this.rosterV++; }
    this.ev.push(['x', r0(p.x), r0(p.y), p.id]);
  }
  home(p) { return [{ x: 0, y: 0 }, ...this.buds.filter((b) => b.open)].sort((a, b) => hyp(a, p) - hyp(b, p))[0]; }
  dash(id) {
    const p = this.get(id);
    if (!p || p.down || p.closed || p.cd > 0) return;
    startDash(p, p.inp); p.hit = new Set(); p.puff = 0;
    this.ev.push(['a', r0(p.x), r0(p.y), p.id]);
  }

  // ---------- boucle ----------
  step(dt = DT) {
    this.t += dt;
    this.companion();
    for (const p of this.ps) if (p.bot) this.think(p);
    this.players(dt);
    this.enemies(dt);
    this.world(dt);
    this.foes = this.foes.filter((e) => e.hp > 0);
    this.populate(dt);
  }
  players(dt) {
    const up = this.ps.filter((p) => !p.down), wiped = !up.length;
    for (const p of this.ps) {
      p.cd = Math.max(0, p.cd - dt); p.inv = Math.max(0, p.inv - dt); p.calm += dt;
      if (p.down === 2) { p.bl -= dt; if (p.bl <= 0) { const h = this.home(p); this.revive(p, { x: h.x + rnd(60, -60), y: h.y + rnd(60, -60) }); this.ev.push(['r', r0(p.x), r0(p.y), p.id]); } continue; }
      if (p.down) {
        p.vx *= 0.94; p.vy *= 0.94; p.x += p.vx * dt; p.y += p.vy * dt; solid(p, 24);
        const m = up.find((q) => !q.closed && hyp(q, p) < 85);
        if (m) p.rev += dt / 3; else { p.rev = Math.max(0, p.rev - dt / 5); p.bl -= dt; }
        if (p.rev >= 1) { p.down = 0; p.hp = maxHp(p.size) * 0.5; p.inv = 1.5; p.rev = 0; this.ev.push(['r', r0(p.x), r0(p.y), p.id]); } else if (p.bl <= 0 || wiped) this.die(p);
        continue;
      }
      // en bouton : repliée pendant qu'on place ses organes, à l'abri si on n'a pas été touchée depuis 2 s
      p.closed = p.want && (p.closed || p.calm > 2);
      if (p.want) p.inp = { x: 0, y: 0 };
      move(p, p.inp, dt);
      if (this.calmZone(p) && p.calm > 1.5) p.hp = Math.min(maxHp(p.size), p.hp + 7 * dt);
      if (p.dash > 0) {
        for (const e of this.foes) if (!p.hit?.has(e.id) && hyp(e, p) < FOES[e.k].r + 34 * SCALE[p.size]) { p.hit?.add(e.id); this.hurtFoe(e, 20 + 4 * p.size, p); }
        p.puff -= dt;
        if (p.puff <= 0) { p.puff = 0.07; p.org.forEach((o, i) => { if (o === 'glande') this.clouds.push({ id: this.nid++, x: p.x + Math.cos(p.a + slotA(i)) * 42, y: p.y + Math.sin(p.a + slotA(i)) * 42, l: 2.6 }); }); }
      }
      p.org.forEach((o, i) => {
        const dir = p.a + slotA(i);
        if (o === 'dard') {
          p.dt[i] = (p.dt[i] ?? rnd(1)) - dt;
          if (p.dt[i] > 0 || p.closed) return;
          const e = this.foes.filter((f) => f.st !== 3 && hyp(f, p) < 400 + FOES[f.k].r && f.k !== 'v' && Math.abs(wrap(Math.atan2(f.y - p.y, f.x - p.x) - dir)) < 0.6).sort((u, v) => hyp(u, p) - hyp(v, p))[0];
          if (!e) { p.dt[i] = 0.15; return; }
          p.dt[i] = 0.9; const a = Math.atan2(e.y - p.y, e.x - p.x);
          this.shots.push({ id: this.nid++, x: p.x + Math.cos(dir) * 34, y: p.y + Math.sin(dir) * 34, vx: Math.cos(a) * 560, vy: Math.sin(a) * 560, l: 0.8, by: p });
        } else if (o === 'bulbe') {
          p.hp = Math.min(maxHp(p.size), p.hp + 0.5 * dt);
          for (const q of up) if (q !== p && !q.down && hyp(q, p) < 280 && Math.abs(wrap(Math.atan2(q.y - p.y, q.x - p.x) - dir)) < 1) q.hp = Math.min(maxHp(q.size), q.hp + 2.6 * dt);
        }
      });
    }
    const L = links(this.ps);
    for (const [a, b] of L) {
      const ab = Math.atan2(b.y - a.y, b.x - a.x), dps = 24 * (1 + 0.65 * (facing(a, 'bobine', ab, 1.15) + facing(b, 'bobine', ab + Math.PI, 1.15)));
      for (const e of this.foes) if (segDist(e.x, e.y, a, b) < FOES[e.k].r + 3 || e.body?.some((s, i) => i % 2 && segDist(s[0], s[1], a, b) < 17)) { this.hurtFoe(e, dps * dt, a); e.slow = 0.25; }
    }
    this.food = this.food.filter((f) => {
      let who = null;
      for (const p of this.ps) {
        if (p.down || p.closed) continue;
        const d = hyp(p, f), S = SCALE[p.size];
        if (d < 30 * S) { who = p; break; }
        if (d < 75 * S || (d < 260 && facing(p, 'trompe', Math.atan2(f.y - p.y, f.x - p.x), 0.65))) { f.x += ((p.x - f.x) / d) * 300 * dt; f.y += ((p.y - f.y) / d) * 300 * dt; }
      }
      if (!who) { const l = L.find(([a, b]) => segDist(f.x, f.y, a, b) < 13); if (l) who = l[0]; }
      if (!who) return true;
      this.gain(who, f.v); this.ev.push(['c', r0(f.x), r0(f.y), f.id]);
      return false;
    });
  }
  enemies(dt) {
    const up = this.ps.filter((p) => !p.down && !p.closed);
    const near = (e) => up.reduce((m, p) => { const d = hyp(p, e); return d < m[0] ? [d, p] : m; }, [1e9, null]);
    for (const e of [...this.foes]) {
      if (e.hp <= 0) continue;
      const F = FOES[e.k], [d, q] = near(e), sl = e.slow > 0 ? 0.55 : 1;
      e.slow = (e.slow || 0) - dt; e.cut -= dt; e.tm -= dt; e.sp -= dt;
      const steer = (tx, ty, sp, k) => { const l = Math.hypot(tx, ty) || 1; e.vx += ((tx / l) * sp - e.vx) * k * dt; e.vy += ((ty / l) * sp - e.vy) * k * dt; };
      const roam = (sp) => { e.a += rnd(3, -3) * dt; if (e.tm < 0) { e.a += rnd(1.5, -1.5); e.tm = 2; } steer(Math.cos(e.a), Math.sin(e.a), sp, 2); };
      const prey = q && q.size >= F.eat;
      if (e.k === 'v') {
        if (q && d < 170) steer(e.x - q.x, e.y - q.y, 165, 3); else roam(F.sp * 0.6);
        if (q && d < 260 && facing(q, 'trompe', Math.atan2(e.y - q.y, e.x - q.x), 0.65)) { e.x += ((q.x - e.x) / d) * 190 * dt; e.y += ((q.y - e.y) / d) * 190 * dt; }
      } else if (e.k === 'r') { if (q && d < 540) steer(q.x - e.x, q.y - e.y, F.sp, 1.6); else roam(F.sp * 0.5); } else if (e.k === 't') { if (prey && d < 240) steer(e.x - q.x, e.y - q.y, 200, 2); } else if (e.k === 'c') {
        // le courant de la cloche aspire
        if (q && d < 320 && !(q.dash > 0)) { const f = (1 - d / 320) * 185 * dt; q.x += ((e.x - q.x) / d) * f; q.y += ((e.y - q.y) / d) * f; }
      } else if (e.k === 's') {
        if (q && d < 560) {
          steer(e.x - q.x, e.y - q.y, d < 300 ? F.sp : -F.sp * 0.4, 2);
          if (e.tm < 0) { e.tm = 2.3; const a = Math.atan2(q.y - e.y, q.x - e.x); for (const o of [-0.25, 0, 0.25]) this.shoot(e, a + o, 285); }
        } else roam(F.sp * 0.6);
      } else if (e.k === 'o') this.charger(e, q, d, dt, steer, roam);
      else this.bossMind(e, q, d, dt, steer);
      if (e.st !== 3) { e.x += e.vx * dt * sl; e.y += e.vy * dt * sl; }
      const bx = e.x, by = e.y;
      if (e.k !== 'b') solid(e, F.r);
      const nx = e.x - bx, ny = e.y - by, l = Math.hypot(nx, ny);
      if (l > 0.01) { const v = (e.vx * nx + e.vy * ny) / l; if (v < 0) { e.vx -= (2 * v * nx) / l; e.vy -= (2 * v * ny) / l; } e.a = Math.atan2(ny, nx); }
      if (e.k === 't' && !(prey && d < 240)) { const v = Math.hypot(e.vx, e.vy) || 1; e.vx *= F.sp / v; e.vy *= F.sp / v; }
      if (e.k !== 'v' && e.k !== 'b' && !e.body) for (const [i, z] of [[0, { x: 0, y: 0, m: SAFE - 60 }], ...this.buds.filter((b) => b.open).map((b, i) => [i + 1, { x: b.x, y: b.y, m: 330 }])]) { const g = hyp(e, z); if (g < z.m) { e.x = z.x + ((e.x - z.x) / (g || 1)) * z.m; e.y = z.y + ((e.y - z.y) / (g || 1)) * z.m; e.vx = Math.abs(e.vx) * Math.sign(e.x - z.x); e.vy = Math.abs(e.vy) * Math.sign(e.y - z.y); } }
      if (e.body) follow(e.body, e.x, e.y);
      if (e.st === 3) continue;
      for (const p of up) {
        if (p.down) continue;
        const S = SCALE[p.size], dd = hyp(p, e), head = dd < F.r + 19 * S, seg = !head && e.body?.find((s) => Math.hypot(p.x - s[0], p.y - s[1]) < 12 + 18 * S);
        if (!head && !seg) continue;
        if (p.size >= F.eat) {
          // assez grande : avalée d'une bouchée, sans fil
          e.hp = 0; this.gain(p, F.val); p.hp = Math.min(maxHp(p.size), p.hp + 1.5); this.ev.push(['n', r0(e.x), r0(e.y), p.id]); break;
        }
        const hx = seg ? seg[0] : e.x, hy = seg ? seg[1] : e.y, th = facing(p, 'epine', Math.atan2(hy - p.y, hx - p.x), 0.7);
        if (th && e.sp <= 0) { e.sp = 0.35; this.hurtFoe(e, 17 * th * (p.dash > 0 ? 2 : 1), p); }
        if (e.hp > 0) this.hurt(p, F.dmg, hx, hy, true);
      }
    }
  }
  // st : 0 rôde, 1 se ramasse, 2 charge
  charger(e, q, d, dt, steer, roam) {
    if (e.st === 0) { if (q && d < 480) { steer(q.x - e.x, q.y - e.y, 70, 2); if (e.tm < 0) { e.st = 1; e.tm = 0.75; e.a = Math.atan2(q.y - e.y, q.x - e.x); } } else roam(F0.sp * 0.7); } else if (e.st === 1) {
      e.vx = Math.cos(e.a) * 8; e.vy = Math.sin(e.a) * 8; if (e.tm < 0) { e.st = 2; e.tm = 0.75; e.vx = Math.cos(e.a) * 620; e.vy = Math.sin(e.a) * 620; }
    } else if (e.tm < 0) { e.st = 0; e.tm = 2.2; e.vx *= 0.2; e.vy *= 0.2; }
  }
  shoot(e, a, v) { this.shots.push({ id: this.nid++, x: e.x, y: e.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, l: 3 }); }
  bossMind(e, q, d, dt, steer) {
    const angry = e.hp < e.max / 2, out = !q || hyp(q, LAIR) > 1250;
    if (e.st === 3) { if (this.awake && q && hyp(q, LAIR) < 800) { e.st = 0; e.tm = 2.5; e.hp = e.max = FOES.b.hp * (1 + 0.4 * this.cycle) * (1 + 0.85 * (this.humans().length - 1)); this.ev.push(['b', r0(e.x), r0(e.y)]); } return; }
    if (out) { e.hp = Math.min(e.max, e.hp + e.max * 0.03 * dt); steer(LAIR.x - e.x, LAIR.y - e.y, 140, 2); if (hyp(e, LAIR) < 60) { e.st = 3; e.hp = e.max; } else e.st = 0; return; }
    if (e.st === 0) {
      steer(q.x - e.x, q.y - e.y, angry ? 115 : 85, 1.5);
      if (e.tm < 0) { e.st = 1; e.tm = angry ? 0.7 : 1; e.a = Math.atan2(q.y - e.y, q.x - e.x); this.ev.push(['b', r0(e.x), r0(e.y)]); }
    } else if (e.st === 1) {
      e.vx = Math.cos(e.a) * 6; e.vy = Math.sin(e.a) * 6;
      if (e.tm < 0) { e.st = 2; e.tm = 1; e.vx = Math.cos(e.a) * 560; e.vy = Math.sin(e.a) * 560; }
    } else if (e.tm < 0) { e.st = 0; e.tm = angry ? 2.6 : 4; }
    e.wave -= dt;
    if (e.wave < 0) { e.wave = angry ? 5 : 8; const o = rnd(TAU); for (let i = 0; i < 14; i++) this.shoot(e, o + (i * TAU) / 14, 215); }
  }
  world(dt) {
    this.shots = this.shots.filter((s) => {
      s.x += s.vx * dt; s.y += s.vy * dt; s.l -= dt;
      if (s.l <= 0 || ROCKS.some((k) => hyp(k, s) < k.r)) return false;
      if (s.by) { const e = this.foes.find((f) => f.k !== 'v' && (hyp(f, s) < FOES[f.k].r + 9 || f.body?.some((b) => Math.hypot(b[0] - s.x, b[1] - s.y) < 24))); if (e) this.hurtFoe(e, 9, s.by); return !e; }
      const p = this.ps.find((o) => !o.down && !o.closed && hyp(o, s) < 8 + 18 * SCALE[o.size]);
      if (p) this.hurt(p, 15, s.x, s.y);
      return !p;
    });
    this.clouds = this.clouds.filter((c) => { c.l -= dt; for (const e of this.foes) if (e.k !== 'v' && hyp(e, c) < FOES[e.k].r + 34) { this.hurtFoe(e, 9 * dt); e.slow = 0.2; } return c.l > 0; });
    this.items = this.items.filter((o) => {
      o.l -= dt;
      const p = this.ps.find((q) => !q.down && !q.bot && hyp(q, o) < 45);
      if (p) { const w = this.get(o.own) || p; w.bag.push(o.k); if (w.bot) this.autoEquip(w); this.rosterV++; this.ev.push(['i', r0(o.x), r0(o.y), w.id]); }
      return !p && o.l > 0;
    });
    // bourgeons : rester dans le cercle pendant que les gardiens arrivent
    this.buds.forEach((b, i) => {
      if (b.open) return;
      const c = this.ps.filter((p) => !p.down && !p.closed && !p.bot && hyp(p, b) < 230);
      if (!c.length) { b.pr = Math.max(0, b.pr - dt / 25); return; }
      b.pr += (dt / 12) * (1 + 0.35 * (c.length - 1)); b.wt -= dt;
      if (b.wt <= 0) {
        b.wt = this.n > 2 ? 3.4 : 4.8; const T = Object.keys(BUDS[i].foes).filter((k) => k !== 'v' && k !== 'c'), a = rnd(TAU);
        const e = this.addFoe(T[Math.floor(Math.random() * T.length)], b.x + Math.cos(a) * 620, b.y + Math.sin(a) * 620); e.vx = -Math.cos(a) * FOES[e.k].sp; e.vy = -Math.sin(a) * FOES[e.k].sp;
      }
      if (b.pr >= 1) { b.pr = 1; b.open = true; this.foes = this.foes.filter((e) => e.k === 'b' || e.k === 'v' || hyp(e, b) > 700); this.giveAll(); this.ev.push(['o', b.x, b.y, i]); if (this.awake) this.ev.push(['w1']); }
    });
    if (this.boss.hp <= 0 && !this.wonT) { this.wonT = 12; this.ev.push(['w']); this.giveAll(); }
    // la mare continue : après la victoire, les bourgeons se referment et tout devient plus coriace
    if (this.wonT) { this.wonT -= dt; if (this.wonT <= 0) { this.wonT = 0; this.cycle++; this.buds.forEach((b) => { b.open = false; b.pr = 0; }); this.newBoss(); this.rosterV++; this.ev.push(['y']); } }
  }

  // ---------- compagne automatique ----------
  think(b) {
    const lead = this.humans()[0];
    if (!lead || b.down) return;
    if (b.offer || b.bag.length) this.autoEquip(b);
    if (hyp(b, lead) > 1100 && !lead.down) { b.x = lead.x - 80; b.y = lead.y; }
    let x = 0, y = 0;
    if (lead.down === 1) { x = lead.x - b.x; y = lead.y - b.y; if (Math.hypot(x, y) < 45) x = y = 0; } else {
      const a = lead.a + 1.35, dx = lead.x + Math.cos(a) * 165 - b.x, dy = lead.y + Math.sin(a) * 165 - b.y, d = Math.hypot(dx, dy), s = Math.min(1, d / 70);
      x = (dx / (d || 1)) * s; y = (dy / (d || 1)) * s;
    }
    const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
    for (const e of this.foes) {
      if (b.size >= FOES[e.k].eat) continue;
      const dx = b.x - e.x, dy = b.y - e.y, d = Math.hypot(dx, dy) || 1, m = FOES[e.k].r + 95;
      if (d < m) { const f = 2.4 * (1 - d / m); x += (dx / d) * f; y += (dy / d) * f; if (d < m - 55 && b.cd <= 0) { b.inp = { x, y }; this.dash(b.id); } }
    }
    b.inp = { x, y };
  }

  // ---------- état réseau : chacun ne reçoit que son voisinage ----------
  snap(id) {
    const me = this.get(id) || this.ps[0] || { x: 0, y: 0 }, close = (o) => Math.abs(o.x - me.x) < VIEW && Math.abs(o.y - me.y) < VIEW;
    return {
      t: r0(this.t * 1000) / 1000, g: r0(this.gauge), w: this.wonT > 0 ? 1 : 0,
      p: this.ps.map((p) => [p.id, r0(p.x), r0(p.y), r0(p.vx), r0(p.vy), r0(p.hp), p.down, r0(p.rev * 100), p.dash > 0 ? 1 : 0, p.inv > 0 ? 1 : 0, r0(p.cd * 100) / 100, r0(p.a * 100) / 100, p.closed ? 1 : 0, Math.ceil(p.bl), p.size, p.score]),
      e: this.foes.filter(close).map((e) => [e.id, e.k, r0(e.x), r0(e.y), r0((e.st === 1 || e.st === 3 ? e.a : Math.atan2(e.vy, e.vx)) * 100) / 100, r0((e.hp / e.max) * 100), e.cut > 0 ? 1 : 0, e.st]),
      s: this.shots.filter(close).map((s) => [s.id, r0(s.x), r0(s.y), s.by ? 1 : 0]),
      c: this.clouds.filter(close).map((c) => [r0(c.x), r0(c.y), r0(c.l * 10) / 10]),
      i: this.items.map((o) => [o.id, r0(o.x), r0(o.y), o.k, o.own]),
      b: this.buds.map((b) => (b.open ? 100 : Math.floor(b.pr * 99))),
    };
  }
  foodList(id) { const me = this.get(id) || { x: 0, y: 0 }; return this.food.filter((f) => Math.abs(f.x - me.x) < VIEW && Math.abs(f.y - me.y) < VIEW).map((f) => [f.id, r0(f.x), r0(f.y), f.v]); }
  roster() { return { v: this.rosterV, target: this.target, tier: this.tier, given: this.given, cycle: this.cycle, buds: this.buds.map((b) => b.open), ps: this.ps.map((p) => this.pack(p)), gone: Object.values(this.gone) }; }
}
const F0 = FOES.o;
