// Adversaires gérés par l'ordinateur. L : niveau de 0 (très maladroit) à 1 (redoutable).
// Ils jouent avec les mêmes touches que nous ; seul l'hôte les fait réfléchir.
import { PH, ST, B, CARDS, MV, DT } from './sim.js?v=2';
const lerp = (a, b, k) => a + (b - a) * k, R = Math.random;
export const newMind = () => ({ w: 0, mv: 0, q: [], n: 0, hold: 0, jump: 0, pick: 0, last: 0, rec: 0 });

export function think(G, i, L, M) {
  const f = G.P[i];
  if (G.ph === PH.PICK) { if (f.h0 < 0 || f.pk >= 0) { M.pick = 0; return 0; } if (!M.pick) M.pick = 1 + R() * 1.4; if ((M.pick -= DT) > .05) return 0; M.pick = .06; return ((G.f >> 3) % 2 ? 1 + (R() * 3 | 0) : 0) << 8; }
  if (G.ph === PH.PODIUM || !f.al) return 0;
  if (G.ph === PH.END) { if (!M.n) M.n = R() < .5 ? 1 : 2; const say = G.win === i && M.n === 2 && G.pt > .9 && G.pt < 1 ? 16 + 2 * (G.rd & 1) << 8 : 0; return say | (M.n === 1 && G.f % 34 < 4 ? B.J : 0); } M.n = 0; // sautille ou nargue
  // file d'actions déjà décidées : [touches, durée]
  let act = 0; if (M.q.length) { act = M.q[0][0]; if ((M.q[0][1] -= DT) <= 0) M.q.shift(); }
  if (f.st === ST.DUEL) return G.f % Math.round(lerp(15, 7, L) + R() * 3) < 2 ? B.A : 0;
  if (f.fz > 0) return G.f % Math.round(lerp(16, 6, L)) < 2 ? B.J : 0;
  // ----- retour au bercail -----
  const S = G.pl.filter(p => p.solid), over = S.some(p => f.x > p.x0 - .1 && f.x < p.x1 + .1), edge = S.reduce((b, p) => { const e = f.x < p.x0 ? p.x0 + .4 : f.x > p.x1 ? p.x1 - .4 : f.x; return Math.abs(e - f.x) < Math.abs(b - f.x) ? e : b; }, 99);
  if (f.sn > 0) { M.q.length = 0; return (f.x > 0 ? B.L : B.R) | (L > .6 ? B.U : 0) | (R() < L * .3 && G.f % 2 ? B.J : 0); }
  if (f.gr < 0 && !over && f.st !== ST.LEDGE && f.st !== ST.CLAW) {
    M.q.length = 0; const go = edge > f.x ? B.R : B.L, far = Math.abs(edge - f.x); let b = go; M.rec -= DT; if (M.rec > 0) return b;
    const low = f.y < lerp(-1.6, .4, R()) || (far > 3 && f.y < 3.5);
    if (f.vy < 1 && low) {
      if (f.jl > 0) { M.rec = lerp(.34, .16, L); return b | (R() < lerp(.55, .97, L) ? B.J : 0); }
      if (f.dl > 0 && f.dcd <= 0) { M.rec = lerp(.36, .2, L); if (R() < lerp(.4, .97, L)) return b | B.U | B.H; }
      if (f.c === 2 && f.sg === 0 && f.dl <= 0) return f.st === ST.CHARGE && f.ch > .25 ? b | B.U : b | B.U | B.A;
    }
    return b;
  }
  if (f.st === ST.CHARGE) { // relâche au bon moment
    const T = tgt(G, i, 99); if (T) { const dx = T.x - f.x, dy = T.y - f.y; act = (dx > 0 ? B.R : B.L) | (dy > 2.2 && f.c !== 1 && f.c !== 3 ? B.U : 0); const rng = [6, 2.9, 5.5, 1.9, 7, 6][f.c] * (f.c === 1 || f.c === 3 ? f.m.reach * f.m.size : 1); M.hold -= DT; if (M.hold <= 0 || (Math.abs(dx) < rng * .85 && Math.abs(dy) < 1.8 && f.ch > lerp(.5, .25, L))) return act; return act | B.A; } return 0;
  }
  M.w -= DT; if (M.w > 0 || act) return act | (act & (B.L | B.R) ? 0 : M.mv);
  // ----- décision -----
  const soft = Math.max(0, 1 - L / .2); // tout en bas de l'échelle : lent, hésitant, et il laisse souffler
  M.w = lerp(.3, .06, L) * (.6 + R() * .8) * (1 + soft * .9); M.mv = 0;
  const T = tgt(G, i, L), item = G.I.find(s => s.g || s.y < 4), room = S.find(p => f.x >= p.x0 - .1 && f.x <= p.x1 + .1), safe = d => !room || (d < 0 ? f.x - room.x0 : room.x1 - f.x) > 1.1;
  if (item && R() < .5 && Math.abs(item.x - f.x) < 7 && Math.abs(item.y - f.y) < 3 && (!T || Math.abs(T.x - f.x) > 1.8)) { M.mv = item.x > f.x ? B.R : B.L; if (item.y > f.y + 1.4 && f.gr >= 0) M.q.push([M.mv | B.J, .16]); return M.mv; }
  if (!T) { M.mv = f.x > 0 ? B.L : B.R; return 0; }
  const err = (1 - L) * 1.1 * (R() - .5), dx = T.x + T.vx * L * .08 - f.x + err, dy = T.y - f.y, ax = Math.abs(dx), to = dx > 0 ? B.R : B.L, away = dx > 0 ? B.L : B.R, reach = 1.45 * f.m.reach * f.m.size;
  if (soft && T.sn > 0 && R() < soft) { M.w = .5 + R() * .7; M.mv = safe(-Math.sign(dx)) && R() < .7 ? away : 0; return M.mv; }
  if (R() < lerp(.3, .01, L) + soft * .2) { M.w = .1 + R() * .3; M.mv = R() < .5 ? 0 : R() < .5 ? B.L : B.R; if (M.mv && !safe(M.mv === B.R ? 1 : -1)) M.mv = 0; return M.mv; } // hésite, surtout s'il est faible
  // esquive
  const threat = (T.st === ST.ATK && T.mt < MV[T.mv].su + MV[T.mv].ac && ax < 2.3 && Math.abs(dy) < 2) || (T.st === ST.SPEC && ax < 3.4 && Math.abs(dy) < 2.4), shot = G.Q.some(s => s.o !== i && s.k < 7 && s.s < 0 && Math.abs(s.x - f.x) < 3 && Math.abs(s.y - f.y - .8) < 1.4 && (s.vx * (f.x - s.x) > 0 || s.k === 6)), hot = G.Q.find(s => s.k === 0 && s.s === i);
  if (hot && R() < L) { M.mv = to; M.w = .1; return M.mv; }
  if ((threat || shot) && f.dcd <= 0 && R() < L * .62) { M.q.push([(safe(-Math.sign(dx)) && R() < .45 ? away : to) | B.H, .05], [0, .05]); if (threat && R() < L) M.q.push([to, .1], [to | B.A, .06]); return M.q[0][0]; }
  const tap = (b, w = .05) => M.q.push([b | B.A, .05], [b & ~B.J, w]);
  // cible à portée : on tape
  if (ax < reach + .25 && dy > -1.2 && dy < 1.1) { if (R() < lerp(.5, .97, L) * (1 - soft * .4)) { if (R() < soft * .75) tap(to, .3); else if (f.gr >= 0 && R() < .14) tap(B.D); else if (T.p > 70 && R() < .3 * L) tap(B.U); else { tap(to); tap(to, .07); tap(to, .1); } } return M.q[0]?.[0] || 0; }
  if (ax < 1.2 * f.m.size + .3 && dy >= 1 && dy < 2.6) { if (R() < lerp(.45, .95, L)) tap(B.U, .12); return M.q[0]?.[0] || 0; }
  if (f.gr < 0 && ax < .9 && dy < -1 && over && R() < lerp(.25, .8, L)) { tap(B.D, .2); return M.q[0][0]; }
  // coup spécial de loin, ou sur une cible sonnée
  const ranged = f.c === 0 || f.c === 4 || f.c === 5 || f.c === 2, want = ranged ? ax > 2.6 && ax < 9 && Math.abs(dy) < 3 : ax < 3.6 && Math.abs(dy) < 1.4;
  if (want && f.sg === 0 && R() < (T.sn > .4 || T.fz > 0 ? .6 : .24) * lerp(.7, 1.1, L) * (1 - soft * .6)) { M.hold = .3 + R() * .5; M.q.push([to | B.A, .26]); return M.q[0][0]; }
  // sinon on s'approche
  const off = !S.some(p => T.x > p.x0 - .5 && T.x < p.x1 + .5);
  if (off && T.al) { const e = room ? (T.x > 0 ? room.x1 - 1.2 : room.x0 + 1.2) : 0; M.mv = Math.abs(e - f.x) < .4 ? 0 : e > f.x ? B.R : B.L; if (L > .55 && ax < 3 && dy < .5 && R() < .25 * L) M.q.push([to | B.J, .12], [to, .12], [to | B.A, .06]); return M.mv; }
  M.mv = safe(Math.sign(dx)) || (S.length > 1 && f.gr >= 0) ? to : 0; if (S.length > 1 && f.gr >= 0 && !safe(Math.sign(dx))) M.q.push([to | B.J, .18]);
  if (dy > 1.7 && f.gr >= 0 && ax < 4) M.q.push([M.mv | B.J, .2]); else if (dy > 1.5 && f.gr < 0 && f.vy < 2 && f.jl > 0 && ax < 3 && R() < .5) M.q.push([M.mv | B.J, .1]);
  else if (dy < -1.6 && f.gr >= S.length) M.q.push([B.D, .06], [0, .1]); else if (ax > 3 && f.dcd <= 0 && R() < .08 + L * .14 && safe(Math.sign(dx) * 2)) { M.q.push([to | B.H, .05]); if (R() < L) M.q.push([to, .08], [to | B.A, .05]); } else if (f.gr >= 0 && ax < 3.4 && R() < .1 + .12 * L) M.q.push([M.mv | B.J, .12], [M.mv, .1], [to | B.A, .06]);
  return M.mv;
}
function tgt(G, i, L) { // le plus proche ; les bons achèvent les plus amochés
  const f = G.P[i]; let b = null, d = 1e9; for (const o of G.P) { if (o === f || !o.al || o.st === ST.CLAW) continue; const s = Math.hypot(o.x - f.x, (o.y - f.y) * 1.3) - (L > .5 && L < 2 ? Math.min(3, o.p * .02) : 0) + (o.inv > .3 ? 2 : 0); if (s < d) { d = s; b = o; } } return b;
}
