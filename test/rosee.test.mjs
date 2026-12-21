// Rosée : parties complètes jouées par des pilotes automatiques, avec invariants.
import assert from 'node:assert/strict';
import { Game, FOES, DT, R, ROCKS, BUDS, LAIR, SLOTS, speedOf, sizeOf } from '../rosee/sim.js';

function pilot(g, p, i) {
  let x = 0, y = 0;
  const lead = g.humans()[0], down = g.ps.find((q) => q.down === 1 && q !== p && Math.hypot(q.x - p.x, q.y - p.y) < 700);
  const near = () => { let b = 700; for (const f of [...g.food, ...g.foes.filter((e) => p.size >= FOES[e.k].eat)]) { const d = Math.hypot(f.x - p.x, f.y - p.y); if (d < b) { b = d; x = f.x - p.x; y = f.y - p.y; } } };
  if (down) { x = down.x - p.x; y = down.y - p.y; } else if (p !== lead) {
    const a = g.t * 0.5 + i * 2; x = lead.x + Math.cos(a) * 170 - p.x; y = lead.y + Math.sin(a) * 170 - p.y;
  } else {
    const b = g.buds.findIndex((o) => !o.open), ready = g.given > 2 + 2 * (b < 0 ? 4 : b);
    if (b >= 0 && ready) { const a = g.t * 0.8, o = BUDS[b], d = Math.hypot(o.x - p.x, o.y - p.y), k = d < 400 ? 110 : 0; x = o.x + Math.cos(a) * k - p.x; y = o.y + Math.sin(a) * k - p.y; } else if (b < 0 && ready) {
      const e = g.boss, a = Math.atan2(p.y - e.y, p.x - e.x) + 0.5; x = e.x + Math.cos(a) * 230 - p.x; y = e.y + Math.sin(a) * 230 - p.y;
    } else near();
  }
  const l = Math.hypot(x, y) || 1; x /= l; y /= l;
  for (const e of g.foes) {
    if (p.size >= FOES[e.k].eat) continue;
    const dx = p.x - e.x, dy = p.y - e.y, d = Math.hypot(dx, dy) || 1, m = FOES[e.k].r + 110;
    if (d < m) { x += (dx / d) * 2.5 * (1 - d / m) + (-dy / d) * 0.3; y += (dy / d) * 2.5 * (1 - d / m) + (dx / d) * 0.3; if (d < m - 60) { p.inp = { x, y }; g.dash(p.id); } }
  }
  for (const k of ROCKS) { const dx = p.x - k.x, dy = p.y - k.y, d = Math.hypot(dx, dy); if (d < k.r + 60) { x += -dy / d * 0.9; y += dx / d * 0.9; } }
  p.inp = { x, y };
}
for (const n of [1, 2, 4, 8]) {
  let wins = 0, deaths = 0, downs = 0, bytes = 0, eaten = 0; const times = [];
  for (let r = 0; r < 3; r++) {
    const g = new Game();
    for (let i = 0; i < n; i++) g.join('j' + i, 'J' + i);
    let won = false;
    while (g.t < 2400 && !won) {
      g.ps.forEach((p, i) => { if (!p.bot) { pilot(g, p, i); if (p.offer || p.bag.length) g.autoEquip(p); } });
      g.step();
      for (const e of g.ev) { if (e[0] === 'x') deaths++; if (e[0] === 'd') downs++; if (e[0] === 'n') eaten++; if (e[0] === 'w') won = true; }
      g.ev.length = 0;
      for (const p of g.ps) assert(Number.isFinite(p.x + p.y + p.hp) && Math.hypot(p.x, p.y) <= R + 1, 'joueuse hors de la mare');
      assert(g.foes.length < 60 * n + 40 && g.food.length < 120 * n + 60, `population bornée ${g.foes.length} ${g.food.length}`);
      if (Math.floor(g.t) % 20 === 0) bytes = Math.max(bytes, JSON.stringify(g.snap('j0')).length);
    }
    if (!won) console.log('   bloqué :', g.save().buds, 'greffes', g.given, 'boss', Math.round(g.boss.hp), g.humans().map((p) => [p.x | 0, p.y | 0, p.score]).join(' / '));
    if (won) { wins++; times.push(Math.round(g.t / 6) / 10); }
    for (let i = 0; i < 400; i++) g.step();
    if (won) assert(g.cycle === 1 && g.buds.every((b) => !b.open), 'le monde repart après la victoire');
    const h = new Game(JSON.parse(JSON.stringify(g.save()))), p = h.join('j0', 'J0'), o = g.get('j0');
    assert.deepEqual(p.org, o.org); assert(Math.hypot(p.x - o.x, p.y - o.y) < 5);
  }
  console.log(`${n} joueur(s) : ${wins}/3 victoires, minutes ${times}, à terre ${downs}, morts ${deaths}, bouchées ${eaten}, instantané max ${bytes} o`);
}
const solo = () => { const g = new Game(); const p = g.join('a', 'A'); g.join('b', 'B').x = 3000; g.populate = () => {}; g.food = []; p.x = BUDS[0].x; p.y = BUDS[0].y; p.inv = 0; p.a = 0; return [g, p]; };
{ // une petite proie s'avale sans fil, une toupie non, sauf quand on a grandi
  let [g, p] = solo(); let e = g.addFoe('v', p.x + 10, p.y); g.step(); assert(!g.foes.includes(e) && p.score > 0 && p.hp === 55);
  e = g.addFoe('t', p.x + 10, p.y); g.step(); assert(g.foes.includes(e) && p.hp < 55);
  [g, p] = solo(); p.score = 120; p.size = sizeOf(120); e = g.addFoe('t', p.x + 10, p.y); g.step(); assert(!g.foes.includes(e));
}
{ // la position compte
  const hit = (slot, k, dx) => { const [g, p] = solo(); if (slot !== null) p.org[slot] = k; const e = g.addFoe('t', p.x + dx, p.y); g.hurt(p, 20, p.x + dx, p.y, true); return [p.hp, e]; };
  assert.equal(hit(null, 0, 30)[0], 35); assert.equal(hit(0, 'ecaille', 30)[0], 47); assert.equal(hit(4, 'ecaille', 30)[0], 35); assert.equal(hit(4, 'ecaille', -30)[0], 47);
  const v = (s) => { const org = Array(SLOTS).fill(null); org[s] = 'voile'; return speedOf({ org }); };
  assert(v(4) > v(3) && v(3) > v(2) && v(2) > 240 && v(0) < 240);
  const [g, p] = solo(); p.org[0] = 'dard'; p.dt[0] = 0; g.addFoe('c', p.x - 250, p.y); g.step(); assert.equal(g.shots.length, 0); g.addFoe('c', p.x + 250, p.y); p.dt[0] = 0; g.step(); assert.equal(g.shots.length, 1);
}
{ // réserve, déplacement, échange, mort et récupération
  const [g, p] = solo(); p.bag = ['epine', 'voile']; g.put('a', 'b0', 's0'); g.put('a', 'b0', 's4'); assert.deepEqual([p.org[0], p.org[4], p.bag.length], ['epine', 'voile', 0]);
  g.put('a', 's0', 's4'); assert.deepEqual([p.org[0], p.org[4]], ['voile', 'epine']); g.put('a', 's0', 'b0'); assert.deepEqual(p.bag, ['voile']); g.put('a', 's99', 's1'); g.put('a', 'b7', 's1');
  p.x = 1000; p.y = 0; g.hurt(p, 999, 1010, 0); assert.equal(p.down, 1); for (let i = 0; i < 30 * 13; i++) g.step(); assert.equal(p.down, 0); assert(Math.hypot(p.x, p.y) < 100); assert.equal(p.org[4], null); assert.equal(g.items.length, 1);
  p.x = g.items[0].x; p.y = g.items[0].y; g.step(); assert(p.bag.includes('epine'));
}
{ const g = new Game(); g.join('a', 'A'); g.giveAll(); g.giveAll(); assert.equal(g.join('b', 'B').picks, 2); g.leave('b'); g.giveAll(); assert.equal(g.join('b', 'B').picks, 3); }
console.log('OK');
