// Rosée : parties complètes jouées par des pilotes automatiques, avec invariants.
import assert from 'node:assert/strict';
import { Game, FOES, DT } from '../rosee/sim.js';

function pilot(g, p, i) {
  let x = 0, y = 0, best = 1e9;
  const lead = g.humans()[0], down = g.ps.find((q) => q.down);
  if (down && down !== p) { x = down.x - p.x; y = down.y - p.y; } else if (p !== lead && lead) {
    const a = g.t * 0.5 + i * 2; x = lead.x + Math.cos(a) * 170 - p.x; y = lead.y + Math.sin(a) * 170 - p.y;
  } else if (g.boss) {
    const e = g.boss, a = Math.atan2(p.y - e.y, p.x - e.x) + 0.5; x = e.x + Math.cos(a) * 210 - p.x; y = e.y + Math.sin(a) * 210 - p.y;
  } else for (const f of g.food) { const d = Math.hypot(f.x - p.x, f.y - p.y); if (d < best) { best = d; x = f.x - p.x; y = f.y - p.y; } }
  const l = Math.hypot(x, y) || 1; x /= l; y /= l;
  for (const e of g.foes) {
    const dx = p.x - e.x, dy = p.y - e.y, d = Math.hypot(dx, dy) || 1, m = FOES[e.k].r + 90;
    if (d < m) { x += (dx / d) * 2.5 * (1 - d / m); y += (dy / d) * 2.5 * (1 - d / m); if (d < m - 50) { p.inp = { x, y }; g.dash(p.id); } }
  }
  p.inp = { x, y };
}
for (const n of [1, 2, 4, 8]) {
  let wins = 0, fails = 0; const times = [], per = {};
  for (let r = 0; r < 4; r++) {
    const g = new Game();
    for (let i = 0; i < n; i++) g.join('j' + i, 'J' + i);
    let ph = '';
    while (g.t < 2400 && g.ph !== 'win') {
      g.ps.forEach((p, i) => { if (!p.bot) { pilot(g, p, i); if (p.offer) g.pick(p.id, 0); } });
      const lv = g.lv; g.step(); g.ev.length = 0; per[lv] = (per[lv] || 0) + DT;
      if (g.ph === 'fail' && ph !== 'fail') fails++;
      ph = g.ph;
      for (const p of g.ps) assert(Number.isFinite(p.x + p.y) && Math.hypot(p.x, p.y) <= g.R + 60, 'joueur hors de la goutte');
      assert(g.foes.length < 80 && g.food.length < 400, 'population bornée');
      assert.equal(g.ps.some((p) => p.bot), n === 1);
    }
    if (g.ph === 'win') { wins++; times.push(Math.round(g.t / 60 * 10) / 10); }
    // départ, retour, sauvegarde et reprise
    const s = JSON.parse(JSON.stringify(g.save())), h = new Game(s), p = h.join('j0', 'J0');
    assert.deepEqual(p.g, g.ps.find((q) => q.id === 'j0').g); assert.equal(h.lv, g.lv);
  }
  console.log(`${n} joueur(s) : ${wins}/4 victoires, ${fails} échecs, minutes ${times}, par goutte (s) ${Object.values(per).map((v) => Math.round(v / 4))}`);
  assert(wins >= 1, 'une partie doit pouvoir se gagner');
}
{ // arrivée en cours de partie : les greffes manquées sont rattrapées
  const g = new Game(); g.join('a', 'A'); g.giveAll(); g.giveAll();
  const b = g.join('b', 'B'); assert.equal(b.picks, 2); g.pick('b', 0); g.pick('b', 0); assert.equal(b.picks, 0);
  g.leave('b'); g.giveAll(); assert.equal(g.join('b', 'B').picks, 1);
}
console.log('OK');
