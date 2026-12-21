// Rosée : règles du jeu. Aucun accès au navigateur, testable dans Node.
// Des rosaces de verre dérivent dans une goutte. Deux alliées proches sont reliées par un fil
// de soie : il récolte le pollen et entaille ce qui le traverse.
export const DT = 1 / 30;
export const SYM = [5, 3, 6, 4, 8, 7, 9, 10];
export const LEVELS = [
  { name: 'Goutte de l’aube', R: 850, goal: 34, food: 70, foes: { v: 7, t: 2 } },
  { name: 'Goutte de mousse', R: 1050, goal: 60, food: 85, foes: { v: 9, t: 3, c: 3 } },
  { name: 'Goutte de fougère', R: 1250, goal: 85, food: 100, foes: { v: 10, t: 4, c: 3, r: 2 } },
  { name: 'Goutte de l’orage', R: 1400, goal: 115, food: 110, foes: { v: 12, t: 5, c: 4, r: 3, s: 3 } },
  { name: 'Le Tardigrade', R: 1000, goal: 100, food: 60, foes: { v: 4 }, boss: true },
];
// v virgule, t toupie, c cloche, r ruban, s semeur, b tardigrade
export const FOES = {
  v: { hp: 12, r: 13, dmg: 7, sp: 120, val: 1 },
  t: { hp: 42, r: 32, dmg: 14, sp: 170, val: 4 },
  c: { hp: 60, r: 38, dmg: 13, sp: 0, val: 5 },
  r: { hp: 100, r: 21, dmg: 16, sp: 165, val: 8 },
  s: { hp: 60, r: 30, dmg: 10, sp: 55, val: 6 },
  b: { hp: 1250, r: 115, dmg: 22, sp: 75, val: 0 },
};
export const SEGS = 9, SEG = 25; // ruban : nombre et écart des anneaux
export const GRAFTS = {
  cils: { n: 'Cils longs', d: 'Tu nages 14 % plus vite.' },
  aretes: { n: 'Arêtes', d: 'Ton élan fait 60 % de dégâts en plus.' },
  soie: { n: 'Soie coupante', d: 'Tes fils entaillent 50 % plus fort.' },
  fil: { n: 'Long fil', d: 'Tes fils tiennent 25 % plus loin.' },
  nacre: { n: 'Nacre', d: '30 points de vie en plus.' },
  appetit: { n: 'Appétit', d: 'Tu attires le pollen de plus loin.' },
  ressort: { n: 'Ressort', d: 'Ton élan revient 22 % plus vite.' },
  seve: { n: 'Sève', d: 'Les alliées reliées à toi se soignent.' },
  echo: { n: 'Écho', d: 'Ton élan lâche une onde qui repousse et blesse.' },
  lueur: { n: 'Lueur', d: 'Tu ranimes deux fois plus vite.' },
};
export const MAXG = 3;
const G = (p, k) => p.g[k] || 0;
const rnd = (a = 1, b = 0) => b + Math.random() * (a - b);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const speedOf = (p) => 245 * (1 + 0.14 * G(p, 'cils'));
export const maxHp = (p) => 100 + 30 * G(p, 'nacre');
export const dashCd = (p) => 2.2 * 0.78 ** G(p, 'ressort');
const reach = (p) => 270 * (1 + 0.25 * G(p, 'fil'));

// Déplacement commun à l'hôte et à la prédiction locale.
export function move(p, inp, dt, R) {
  let { x, y } = inp;
  const l = Math.hypot(x, y);
  if (l > 1) { x /= l; y /= l; }
  if (p.dash > 0) {
    p.dash -= dt;
  } else {
    const s = speedOf(p), k = Math.min(1, dt * 5.5);
    p.vx += (x * s - p.vx) * k;
    p.vy += (y * s - p.vy) * k;
  }
  p.x += p.vx * dt; p.y += p.vy * dt;
  keepIn(p, R);
}
function keepIn(p, R) {
  const d = Math.hypot(p.x, p.y), lim = R - 26;
  if (d > lim) { p.x *= lim / d; p.y *= lim / d; }
}
export function startDash(p, inp) {
  let l = Math.hypot(inp.x, inp.y), x = inp.x, y = inp.y;
  if (l < 0.1) { x = p.vx; y = p.vy; l = Math.hypot(x, y); }
  if (l < 0.1) { x = 1; y = 0; l = 1; }
  p.vx = (x / l) * 690; p.vy = (y / l) * 690; p.dash = 0.23; p.cd = dashCd(p);
}
// Chaque rosace se relie à ses deux voisines les plus proches, à portée.
export function links(ps) {
  const out = [], seen = new Set(), up = ps.filter((p) => !p.down);
  for (const a of up) {
    const near = up.filter((b) => b !== a).map((b) => [Math.hypot(a.x - b.x, a.y - b.y), b])
      .filter(([d, b]) => d < Math.max(reach(a), reach(b))).sort((u, v) => u[0] - v[0]).slice(0, 2);
    for (const [, b] of near) {
      const k = a.id < b.id ? a.id + '|' + b.id : b.id + '|' + a.id;
      if (!seen.has(k)) { seen.add(k); out.push([a, b]); }
    }
  }
  return out;
}
const segDist = (px, py, a, b) => {
  const dx = b.x - a.x, dy = b.y - a.y, t = clamp(((px - a.x) * dx + (py - a.y) * dy) / (dx * dx + dy * dy || 1), 0, 1);
  return Math.hypot(px - a.x - dx * t, py - a.y - dy * t);
};
export function follow(body, x, y) {
  let px = x, py = y;
  for (const s of body) {
    const dx = s[0] - px, dy = s[1] - py, d = Math.hypot(dx, dy) || 1;
    s[0] = px + (dx / d) * SEG; s[1] = py + (dy / d) * SEG; px = s[0]; py = s[1];
  }
}

export class Game {
  constructor(save) {
    this.t = 0; this.nid = 1; this.ps = []; this.gone = {}; this.ev = []; this.rosterV = 1;
    this.lv = save?.lv || 0; this.given = save?.given || 0; this.half = !!save?.half;
    for (const q of save?.ps || []) if (!q.bot) this.gone[q.id] = q;
    this.load(this.lv, save?.gauge || 0);
  }
  load(lv, gauge = 0) {
    this.lv = lv; this.L = LEVELS[lv]; this.R = this.L.R; this.gauge = gauge;
    this.ph = 'play'; this.pt = 0; this.food = []; this.foes = []; this.shots = []; this.spawnT = 0; this.boss = null;
    this.ps.forEach((p, i) => this.place(p, i));
    while (this.food.length < this.L.food) this.addFood();
    if (this.L.boss) this.boss = this.addFoe('b', 0, -this.R * 0.6);
    this.rosterV++;
  }
  place(p, i = 0) {
    const a = i * 2.4, r = i ? 70 : 0;
    Object.assign(p, { x: Math.cos(a) * r, y: Math.sin(a) * r + (this.L.boss ? this.R * 0.45 : 0), vx: 0, vy: 0, dash: 0, cd: 0, inv: 2.5, down: false, rev: 0, hp: maxHp(p) });
  }
  get n() { return Math.max(1, this.ps.length); }
  get target() { return Math.round(this.L.goal * (0.55 + 0.45 * this.n)); }
  humans() { return this.ps.filter((p) => !p.bot); }
  join(id, name, bot = false) {
    let p = this.ps.find((q) => q.id === id);
    if (p) { p.name = name; this.rosterV++; return p; }
    const used = new Set(this.ps.map((q) => q.col)), old = this.gone[id];
    delete this.gone[id];
    let col = old && !used.has(old.col) ? old.col : 0;
    while (used.has(col)) col++;
    p = { id, name, bot, col, g: { ...(old?.g || {}) }, picks: old ? old.picks + this.given - old.given : this.given, offer: null, ot: 0, score: old?.score || 0, inp: { x: 0, y: 0 } };
    const mate = this.ps.find((q) => !q.down);
    this.place(p, this.ps.length);
    if (mate) { p.x = mate.x + 60; p.y = mate.y; keepIn(p, this.R); }
    this.ps.push(p); this.offer(p); this.rosterV++;
    if (bot) this.autoPick(p);
    return p;
  }
  leave(id) {
    const p = this.ps.find((q) => q.id === id);
    if (!p) return;
    this.ps = this.ps.filter((q) => q !== p);
    if (!p.bot) this.gone[id] = this.pack(p);
    this.rosterV++;
  }
  pack(p) { return { id: p.id, name: p.name, bot: p.bot, col: p.col, g: p.g, picks: p.picks, given: this.given, score: p.score, offer: p.offer }; }
  save() { return { lv: this.lv, given: this.given, half: this.half, gauge: this.gauge, ps: this.ps.map((p) => this.pack(p)).concat(Object.values(this.gone)) }; }
  // Une compagne automatique tant qu'il n'y a qu'une personne.
  companion() {
    const h = this.humans().length, b = this.ps.find((p) => p.bot);
    if (h === 1 && !b) this.join('bot', 'Lentille', true);
    else if (h > 1 && b) this.leave(b.id);
  }
  // ---------- greffes ----------
  offer(p) {
    if (p.offer || p.picks <= 0) return;
    const pool = Object.keys(GRAFTS).filter((k) => G(p, k) < MAXG);
    if (!pool.length) { p.picks = 0; return; }
    p.offer = [0, 1, 2].slice(0, pool.length).map(() => pool.splice(Math.floor(Math.random() * pool.length), 1)[0]); p.ot = 25;
  }
  pick(id, i) {
    const p = this.ps.find((q) => q.id === id);
    if (!p?.offer || !p.offer[i]) return;
    const k = p.offer[i], before = maxHp(p);
    p.g[k] = G(p, k) + 1; p.hp += maxHp(p) - before; p.offer = null; p.picks--; p.inv = Math.max(p.inv, 1.5);
    this.offer(p); this.rosterV++;
  }
  autoPick(p) { while (p.offer) this.pick(p.id, Math.floor(Math.random() * p.offer.length)); }
  giveAll() {
    this.given++;
    for (const p of this.ps) { p.picks++; this.offer(p); if (p.bot) this.autoPick(p); }
    this.rosterV++;
  }
  // ---------- population ----------
  spot(far = 0, edge = 60) {
    for (let i = 0; ; i++) {
      const a = rnd(6.283), r = Math.sqrt(Math.random()) * (this.R - edge), x = Math.cos(a) * r, y = Math.sin(a) * r;
      if (i > 25 || this.ps.every((p) => Math.hypot(p.x - x, p.y - y) > far)) return [x, y];
    }
  }
  addFood(x, y, v = 1) {
    if (x === undefined) [x, y] = this.spot();
    this.food.push({ id: this.nid++, x, y, v });
  }
  addFoe(k, x, y) {
    if (x === undefined) [x, y] = this.spot(560, 90);
    const F = FOES[k], a = rnd(6.283), hp = F.hp * (1 + (k === 'b' ? 0.6 : 0.25) * (this.n - 1));
    const e = { id: this.nid++, k, x, y, a, vx: Math.cos(a) * F.sp, vy: Math.sin(a) * F.sp, hp, max: hp, tm: rnd(3, 1), st: 0, cut: 0 };
    if (k === 'r') e.body = Array.from({ length: SEGS }, (_, i) => [x - i * SEG, y]);
    if (k === 'b') { e.wave = 7; e.tm = 4; }
    this.foes.push(e);
    return e;
  }
  hurtFoe(e, d, by) {
    if (e.hp <= 0) return;
    e.hp -= d; e.cut = 0.15;
    if (e.hp > 0) return;
    this.ev.push(['k', Math.round(e.x), Math.round(e.y), e.k]);
    if (by) by.score += FOES[e.k].val;
    for (let i = 0; i < FOES[e.k].val; i++) this.addFood(e.x + rnd(40, -40), e.y + rnd(40, -40), 2);
  }
  hurt(p, d, fx, fy) {
    if (p.inv > 0 || p.down || p.dash > 0) return;
    p.hp -= d; p.inv = 0.8;
    const dx = p.x - fx, dy = p.y - fy, l = Math.hypot(dx, dy) || 1;
    p.vx = (dx / l) * 420; p.vy = (dy / l) * 420;
    this.ev.push(['h', Math.round(p.x), Math.round(p.y), p.id]);
    if (p.hp <= 0) { p.hp = 0; p.down = true; p.rev = 0; p.dash = 0; this.ev.push(['d', Math.round(p.x), Math.round(p.y), p.id]); }
  }
  dash(id) {
    const p = this.ps.find((q) => q.id === id);
    if (!p || p.down || p.cd > 0 || this.ph !== 'play') return;
    startDash(p, p.inp); p.hit = new Set();
    this.ev.push(['a', Math.round(p.x), Math.round(p.y), p.id]);
    if (G(p, 'echo')) {
      const r = 110 + 30 * G(p, 'echo');
      this.ev.push(['e', Math.round(p.x), Math.round(p.y), r]);
      for (const e of [...this.foes]) {
        const dx = e.x - p.x, dy = e.y - p.y, d = Math.hypot(dx, dy) || 1;
        if (d < r + FOES[e.k].r) { this.hurtFoe(e, 14 * G(p, 'echo'), p); if (e.k !== 'b' && e.k !== 'c') { e.x += (dx / d) * 60; e.y += (dy / d) * 60; } }
      }
    }
  }
  // ---------- boucle ----------
  step(dt = DT) {
    this.t += dt; this.pt += dt;
    this.companion();
    for (const p of this.ps) if (p.offer) { p.ot -= dt; if (p.ot <= 0) this.pick(p.id, 0); }
    if (this.ph === 'pick') {
      if (this.pt > 1.2 && this.ps.every((p) => !p.offer)) {
        if (this.next) { this.next = false; this.load(this.lv + 1); this.ev.push(['l']); } else this.ph = 'play';
        this.pt = 0;
      }
      return;
    }
    if (this.ph === 'fail') { if (this.pt > 3.5) this.load(this.lv, 0), this.half = this.given > this.lv * 2; return; }
    if (this.ph === 'win') return;
    for (const p of this.ps) if (p.bot) this.think(p);
    this.players(dt);
    this.enemies(dt);
    this.foes = this.foes.filter((e) => e.hp > 0);
    this.populate(dt);
    if (this.ps.length && this.ps.every((p) => p.down)) { this.ph = 'fail'; this.pt = 0; this.ev.push(['f']); return; }
    if (this.L.boss) {
      if (this.boss.hp <= 0) { this.ph = 'win'; this.pt = 0; this.ev.push(['w']); }
    } else if (this.gauge >= this.target) this.evolve(true);
    else if (!this.half && this.gauge >= this.target / 2) this.evolve(false);
  }
  evolve(next) {
    this.half = !next; this.next = next; this.ph = 'pick'; this.pt = 0;
    for (const p of this.ps) { p.down = false; p.hp = maxHp(p); p.inv = 2.5; }
    this.giveAll(); this.ev.push(['g']);
  }
  restart() { this.given = 0; this.half = false; this.gone = {}; for (const p of this.ps) Object.assign(p, { g: {}, picks: 0, offer: null, score: 0 }); this.load(0); }
  players(dt) {
    const L = links(this.ps);
    for (const p of this.ps) {
      p.cd = Math.max(0, p.cd - dt); p.inv = Math.max(0, p.inv - dt);
      if (p.offer) p.inv = Math.max(p.inv, 0.3);
      if (p.down) {
        p.vx *= 0.94; p.vy *= 0.94; p.x += p.vx * dt; p.y += p.vy * dt; keepIn(p, this.R);
        const m = this.ps.find((q) => !q.down && Math.hypot(q.x - p.x, q.y - p.y) < 85);
        p.rev = clamp(p.rev + (m ? dt * (1 + G(m, 'lueur')) / 2.4 : -dt / 5), 0, 1);
        if (p.rev >= 1) { p.down = false; p.hp = maxHp(p) * 0.6; p.inv = 2; p.rev = 0; this.ev.push(['r', Math.round(p.x), Math.round(p.y), p.id]); }
        continue;
      }
      move(p, p.inp, dt, this.R);
      if (p.dash > 0) for (const e of this.foes) {
        if (p.hit?.has(e.id)) continue;
        if (Math.hypot(e.x - p.x, e.y - p.y) < FOES[e.k].r + 34) { p.hit?.add(e.id); this.hurtFoe(e, 24 * (1 + 0.6 * G(p, 'aretes')), p); }
      }
    }
    for (const [a, b] of L) {
      if (a.down || b.down) continue;
      const dps = 26 * (1 + 0.5 * (G(a, 'soie') + G(b, 'soie')));
      for (const e of this.foes) {
        const r = FOES[e.k].r;
        if (segDist(e.x, e.y, a, b) < r + 3 || e.body?.some((s, i) => i % 2 && segDist(s[0], s[1], a, b) < 17)) { this.hurtFoe(e, dps * dt, a); e.slow = 0.25; }
      }
      for (const [u, v] of [[a, b], [b, a]]) if (G(v, 'seve')) u.hp = Math.min(maxHp(u), u.hp + 2.2 * G(v, 'seve') * dt);
    }
    this.food = this.food.filter((f) => {
      let who = null;
      for (const p of this.ps) {
        if (p.down) continue;
        const dx = p.x - f.x, dy = p.y - f.y, d = Math.hypot(dx, dy), pull = 75 + 45 * G(p, 'appetit');
        if (d < 32) { who = p; break; }
        if (d < pull) { f.x += (dx / d) * 260 * dt; f.y += (dy / d) * 260 * dt; }
      }
      if (!who) { const l = L.find(([a, b]) => segDist(f.x, f.y, a, b) < 13); if (l) who = l[0]; }
      if (!who) return true;
      this.gauge += f.v; who.score += f.v; who.hp = Math.min(maxHp(who), who.hp + 0.8 * f.v);
      this.ev.push(['c', Math.round(f.x), Math.round(f.y), f.id]);
      return false;
    });
  }
  enemies(dt) {
    const up = this.ps.filter((p) => !p.down);
    const near = (e) => up.reduce((m, p) => { const d = Math.hypot(p.x - e.x, p.y - e.y); return d < m[0] ? [d, p] : m; }, [1e9, null]);
    for (const e of [...this.foes]) {
      if (e.hp <= 0) continue;
      const F = FOES[e.k], [d, q] = near(e), sl = e.slow > 0 ? 0.55 : 1;
      e.slow = (e.slow || 0) - dt; e.cut -= dt; e.tm -= dt;
      const steer = (tx, ty, sp, k) => { const l = Math.hypot(tx, ty) || 1; e.vx += ((tx / l) * sp - e.vx) * k * dt; e.vy += ((ty / l) * sp - e.vy) * k * dt; };
      if (e.k === 'v' || e.k === 'r') {
        const see = e.k === 'v' ? 300 : 430;
        if (q && d < see) steer(q.x - e.x, q.y - e.y, F.sp, e.k === 'v' ? 2.2 : 1.5);
        else { e.a += rnd(3, -3) * dt; if (e.tm < 0) { e.a += rnd(1.5, -1.5); e.tm = 2; } steer(Math.cos(e.a), Math.sin(e.a), F.sp * 0.5, 2); }
      } else if (e.k === 'c' && q && d < 300 && !q.dash) {
        // le courant de la cloche aspire
        const f = (1 - d / 300) * 175 * dt; q.x += ((e.x - q.x) / d) * f; q.y += ((e.y - q.y) / d) * f;
      } else if (e.k === 's') {
        if (q && d < 520) {
          steer(e.x - q.x, e.y - q.y, d < 300 ? F.sp : -F.sp * 0.4, 2);
          if (e.tm < 0) { e.tm = 2.6; const a = Math.atan2(q.y - e.y, q.x - e.x); for (const o of [-0.25, 0, 0.25]) this.shoot(e, a + o, 270); }
        } else steer(Math.cos(e.a), Math.sin(e.a), F.sp * 0.6, 1);
      } else if (e.k === 'b') this.bossMind(e, q, d, dt, steer);
      e.x += e.vx * dt * sl; e.y += e.vy * dt * sl;
      const l = Math.hypot(e.x, e.y), lim = this.R - F.r;
      if (l > lim) {
        const nx = e.x / l, ny = e.y / l, v = e.vx * nx + e.vy * ny;
        e.x = nx * lim; e.y = ny * lim;
        if (v > 0) { e.vx -= 2 * v * nx; e.vy -= 2 * v * ny; }
        e.a = Math.atan2(-ny, -nx);
      }
      if (e.k === 't') { const v = Math.hypot(e.vx, e.vy) || 1; e.vx *= F.sp / v; e.vy *= F.sp / v; }
      if (e.body) follow(e.body, e.x, e.y);
      for (const p of up) if (Math.hypot(p.x - e.x, p.y - e.y) < F.r + 19 || e.body?.some((s) => Math.hypot(p.x - s[0], p.y - s[1]) < 30)) this.hurt(p, F.dmg, e.x, e.y);
    }
    this.shots = this.shots.filter((s) => {
      s.x += s.vx * dt; s.y += s.vy * dt; s.l -= dt;
      const p = up.find((o) => !o.down && Math.hypot(o.x - s.x, o.y - s.y) < 26);
      if (p) this.hurt(p, 9, s.x, s.y);
      return !p && s.l > 0 && Math.hypot(s.x, s.y) < this.R;
    });
  }
  shoot(e, a, v) { this.shots.push({ id: this.nid++, x: e.x, y: e.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, l: 3 }); }
  // st : 0 marche, 1 se ramasse, 2 charge
  bossMind(e, q, d, dt, steer) {
    const angry = e.hp < e.max / 2;
    if (!q) return;
    if (e.st === 0) {
      steer(q.x - e.x, q.y - e.y, angry ? 105 : 75, 1.5);
      if (e.tm < 0) { e.st = 1; e.tm = angry ? 0.8 : 1.1; e.a = Math.atan2(q.y - e.y, q.x - e.x); this.ev.push(['b', Math.round(e.x), Math.round(e.y)]); }
    } else if (e.st === 1) {
      e.vx *= 0.88; e.vy *= 0.88;
      if (e.tm < 0) { e.st = 2; e.tm = 1; e.vx = Math.cos(e.a) * 540; e.vy = Math.sin(e.a) * 540; }
    } else if (e.tm < 0) { e.st = 0; e.tm = angry ? 2.8 : 4.2; }
    e.wave -= dt;
    if (e.wave < 0) {
      e.wave = angry ? 6 : 9;
      const o = rnd(6.28);
      for (let i = 0; i < 14; i++) this.shoot(e, o + (i * 6.283) / 14, 210);
    }
  }
  populate(dt) {
    this.spawnT -= dt;
    if (this.spawnT > 0) return;
    this.spawnT = 0.5;
    if (this.food.length < this.L.food) for (let i = 0; i < 3; i++) this.addFood();
    if (this.pt < 2) return;
    for (const k in this.L.foes) {
      const want = Math.round(this.L.foes[k] * (0.85 + 0.15 * this.n));
      if (this.foes.filter((e) => e.k === k).length < want && Math.random() < 0.55) this.addFoe(k);
    }
  }
  // ---------- compagne automatique ----------
  think(b) {
    const boss = this.humans()[0];
    if (!boss) return;
    let x = 0, y = 0;
    const fallen = this.ps.find((p) => p.down);
    if (fallen) { x = fallen.x - b.x; y = fallen.y - b.y; if (Math.hypot(x, y) < 45) x = y = 0; } else {
      const a = Math.atan2(boss.vy, boss.vx) + 1.35, tx = boss.x + Math.cos(a) * 165, ty = boss.y + Math.sin(a) * 165;
      const dx = tx - b.x, dy = ty - b.y, d = Math.hypot(dx, dy), s = Math.min(1, d / 70);
      x = (dx / (d || 1)) * s; y = (dy / (d || 1)) * s;
    }
    const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
    for (const e of this.foes) {
      const dx = b.x - e.x, dy = b.y - e.y, d = Math.hypot(dx, dy) || 1, m = FOES[e.k].r + 95;
      if (d < m) { const f = 2.4 * (1 - d / m); x += (dx / d) * f; y += (dy / d) * f; if (d < m - 55 && b.cd <= 0) { b.inp = { x, y }; this.dash(b.id); } }
    }
    b.inp = { x, y };
  }
  // ---------- état réseau ----------
  snap() {
    const r = Math.round;
    return {
      t: r(this.t * 1000) / 1000, ph: this.ph, pt: r(this.pt * 10) / 10, g: r(this.gauge), lv: this.lv,
      p: this.ps.map((p) => [p.id, r(p.x), r(p.y), r(p.vx), r(p.vy), r(p.hp), p.down ? 1 : 0, r(p.rev * 100), p.dash > 0 ? 1 : 0, p.inv > 0 ? 1 : 0, r(p.cd * 100) / 100]),
      e: this.foes.map((e) => [e.id, e.k, r(e.x), r(e.y), r(Math.atan2(e.vy, e.vx) * 100) / 100, r((e.hp / e.max) * 100), e.cut > 0 ? 1 : 0, e.st]),
      s: this.shots.map((s) => [s.id, r(s.x), r(s.y)]),
    };
  }
  foodList() { return this.food.map((f) => [f.id, Math.round(f.x), Math.round(f.y), f.v]); }
  roster() { return { v: this.rosterV, lv: this.lv, target: this.target, given: this.given, half: this.half, ps: this.ps.map((p) => ({ ...this.pack(p), ot: Math.ceil(p.ot) })), gone: Object.values(this.gone) }; }
}
