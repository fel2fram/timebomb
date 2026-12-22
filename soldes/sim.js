// Moteur de « Soldés » : physique, coups, promos, manches. Ni affichage, ni son, ni réseau.
// Tout l'état tient dans un objet simple (G) que l'on peut envoyer tel quel : l'hôte fait foi,
// l'invité recharge l'état reçu puis rejoue ses propres touches par-dessus (voir net.js).
export const DT = 1 / 60;
export const B = { L: 1, R: 2, U: 4, D: 8, J: 16, A: 32, H: 64 };            // touches ; un code d'interface occupe les bits 8 et plus
export const PH = { WARM: 0, INTRO: 1, FIGHT: 2, END: 3, PICK: 4, PODIUM: 5 };
export const ST = { FREE: 0, ATK: 1, CHARGE: 2, SPEC: 3, DASH: 4, LEDGE: 5, CLAW: 6, DUEL: 7 };
export const BX = 13.6, TOP = 12.4, BOT = -7.4;                              // au-delà : éjecté
const GRAV = 37, JUMP = 14.6, AIRJ = 13.8, FALL = -13, FAST = -20, KDEC = 17.5, RAD = Math.PI / 180;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, r3 = v => Math.round(v * 1000) / 1000;

// ----- combattants : que des aliments qui veulent aussi dire « coup de poing » -----
export const CHARS = [
  { name: 'Patate', w: 1.07, run: 7.7, jump: 1, dmg: 1, reach: 1, size: 1, as: 1, grav: 1, sig: 'Patate chaude', txt: 'Lance une patate brûlante qui colle, puis explose.' },
  { name: 'Pain', w: 1, run: 7.9, jump: 1, dmg: 1.01, reach: 1.16, size: 1.04, as: .98, grav: 1, sig: 'Coup de baguette', txt: 'Abat sa baguette : lent, mais ça touche de très loin.' },
  { name: 'Châtaigne', w: .97, run: 9.1, jump: 1.05, dmg: 1.03, reach: 1.1, size: .88, as: 1.14, grav: 1.04, sig: 'Boule de piquants', txt: 'Se roule en boule et fonce dans la direction visée.' },
  { name: 'Beigne', w: 1.11, run: 6.9, jump: .98, dmg: 1.03, reach: 1, size: 1.09, as: .93, grav: 1, sig: 'Double beigne', txt: 'Tourne les bras tendus et balaie tout autour.' },
  { name: 'Tarte', w: 1, run: 7.6, jump: 1.02, dmg: 1, reach: 1, size: 1, as: 1, grav: .88, sig: 'Tarte à la crème', txt: 'Lance une tarte à plat. Qui la prend est englué.' },
  { name: 'Gnon', w: 1, run: 8.3, jump: 1.06, dmg: 1.04, reach: 1.04, size: .95, as: 1.05, grav: .97, sig: 'Rondelle', txt: "Une rondelle d'oignon qui part et qui revient." }
];

// ----- promos : le perdant de chaque manche en choisit une -----
export const CARDS = [
  { k: 'geant', name: 'Format familial', txt: 'Tu deviens énorme.', max: 2 },
  { k: 'saut', name: 'Lot de 3', txt: "Trois sauts en l'air au lieu d'un.", max: 2 },
  { k: 'feu', name: 'Sauce piquante', txt: 'Tes coups mettent le feu.', max: 2 },
  { k: 'poing', name: 'Gros calibre', txt: 'Des poings énormes, qui tapent de loin.', max: 2 },
  { k: 'double', name: '2 pour 1', txt: 'Ton coup spécial part deux fois.', max: 2 },
  { k: 'cafe', name: 'Café serré', txt: 'Tu cours et tu frappes plus vite.', max: 2 },
  { k: 'vol', name: 'Carte de fidélité', txt: 'Chaque coup donné te répare.', max: 2 },
  { k: 'dash', name: 'Livraison express', txt: 'Ton dash percute tout sur son passage.', max: 2 },
  { k: 'crit', name: 'Ticket gagnant', txt: '1 coup sur 6 tape beaucoup plus fort.', max: 2 },
  { k: 'bulle', name: 'Papier bulle', txt: 'Bloque un coup, puis se regonfle.', max: 2 },
  { k: 'seisme', name: 'Chute de palette', txt: 'Ton plongeon fait trembler le sol.', max: 2 },
  { k: 'epine', name: 'Satisfait ou remboursé', txt: 'Qui te frappe déguste aussi.', max: 2 },
  { k: 'mini', name: 'Mini-portion', txt: 'Minuscule, rapide, dur à toucher.', max: 1 },
  { k: 'rage', name: 'Fin de série', txt: 'Plus tu es soldé, plus tu tapes fort.', max: 2 },
  { k: 'glace', name: 'Surgelé', txt: 'Un coup sur trois congèle.', max: 1 },
  { k: 'tete', name: 'Semelles à ressort', txt: 'Saute sur les têtes : rebond et dégâts.', max: 1 },
  // à débloquer, dans cet ordre
  { k: 'pop', name: 'Pop-corn', txt: 'Quand on te frappe, tu éclates en pop-corn.', max: 2 },
  { k: 'drone', name: 'Drone de livraison', txt: 'Un drone tire sur tes ennemis.', max: 2 },
  { k: 'soda', name: 'Soda secoué', txt: "Tes sauts en l'air explosent sous toi.", max: 2 },
  { k: 'chariot', name: 'Chariot fou', txt: 'Un chariot traverse et fauche tes ennemis.', max: 2 },
  { k: 'copie', name: 'Sous-marque', txt: 'Une copie bas de gamme répète tes coups.', max: 1 },
  { k: 'aimant', name: 'Aimant de frigo', txt: 'Charger ton coup attire tout le monde.', max: 1 },
  { k: 'lourd', name: 'Produit lourd', txt: 'Tu es très dur à éjecter.', max: 2 },
  { k: 'perime', name: 'Produit périmé', txt: 'Ton dash laisse un nuage toxique.', max: 2 },
  { k: 'sac', name: 'Sac de caisse', txt: 'Garde Saut appuyé pour planer. +1 dash.', max: 1 },
  // dorées : seulement quand l'adversaire est à une manche de la victoire
  { k: 'sav', name: 'Service après-vente', txt: 'Éjecté ? Tu reviens, une fois par manche.', max: 1, gold: 1 },
  { k: 'monstre', name: 'Soldes monstres', txt: 'Tes coups projettent bien plus loin.', max: 1, gold: 1 },
  { k: 'pluie', name: 'Black Friday', txt: 'Des cartons pleuvent sur tes ennemis.', max: 1, gold: 1 },
  { k: 'vip', name: 'Carte VIP', txt: 'Invincible 6 secondes à chaque manche.', max: 1, gold: 1 },
  { k: 'artifice', name: "Feu d'artifice", txt: 'Chacun de tes coups explose.', max: 1, gold: 1 },
  { k: 'panier', name: 'Panier garni', txt: "Trois promos au hasard d'un seul coup.", max: 9, gold: 1 }
];
export const NC = CARDS.length, BASE = 16, NORMAL = CARDS.filter(c => !c.gold).length;
export const CI = Object.fromEntries(CARDS.map((c, i) => [c.k, i]));

// ----- échantillons gratuits : bonus qui tombent pendant la manche -----
export const ITEMS = ['Turbo', 'Géant', 'Soda', 'Punch', 'Réparation', 'Papier bulle'];

// ----- arènes : s = blocs pleins [x0,x1,haut,bas], p = étagères traversables [x0,x1,y,{mouvement}] -----
export const ARENAS = [
  { n: 'Rayon frais', s: [[-7.6, 7.6, 0, -3.2]], p: [[-5.7, -2.7, 2.75], [2.7, 5.7, 2.75], [-1.6, 1.6, 5.3]] },
  { n: 'Caisse centrale', s: [[-7.6, 7.6, 0, -3.2]], p: [[-2.5, 2.5, 3]], belt: 2.3 },
  { n: 'Surgelés', s: [[-7.2, 7.2, 0, -3.2]], p: [[-6.7, -3.5, 2.9], [3.5, 6.7, 2.9]], ice: 1 },
  { n: 'Réserve', s: [[-8.4, -2.4, 0, -4.4], [2.4, 8.4, 0, -4.4]], p: [[-1.5, 1.5, 1.9, { ay: 2.1, w: .85 }], [-7.2, -4.4, 3.1], [4.4, 7.2, 3.1]] },
  { n: 'Boulangerie', s: [[-5.4, 5.4, 0, -3.2]], p: [[-1.9, 1.9, 3], [-9.6, -6.9, 1.5, { ax: 1.1, w: .7 }], [6.9, 9.6, 1.5, { ax: -1.1, w: .7 }]] },
  { n: 'Parking', s: [[-6.9, 6.9, 0, -2.2]], p: [[-6.6, -3.5, 3], [3.5, 6.6, 3]], bump: 6.5 }
];
export function plats(ar, t) {
  const A = ARENAS[ar], out = [];
  for (const s of A.s) out.push({ x0: s[0], x1: s[1], y: s[2], b: s[3], solid: 1, vx: 0, vy: 0 });
  for (const p of A.p) {
    const o = p[3]; let x = 0, y = 0, vx = 0, vy = 0;
    if (o) { const c = Math.cos(t * o.w), s = Math.sin(t * o.w); if (o.ax) { x = o.ax * s; vx = o.ax * o.w * c; } if (o.ay) { y = o.ay * s; vy = o.ay * o.w * c; } }
    out.push({ x0: p[0] + x, x1: p[1] + x, y: p[2] + y, b: p[2] + y - .3, solid: 0, vx, vy });
  }
  return out;
}
export const beltDir = t => (t % 12) < 6 ? 1 : -1;

// ----- coups : su prépare, ac touche, rc récupère (secondes) ; d dégâts, b recul fixe, g recul selon les dégâts reçus -----
export const MV = [
  { su: .055, ac: .07, rc: .1, d: 3, b: 4.6, g: 2, an: 22, hx: .98, hy: .82, r: .47, lu: 9, sn: .25 },      // 0 direct
  { su: .055, ac: .07, rc: .11, d: 3, b: 5, g: 2, an: 26, hx: 1.02, hy: .85, r: .48, lu: 9, sn: .27 },      // 1 direct de l'autre main
  { su: .09, ac: .08, rc: .25, d: 7, b: 8.2, g: 17, an: 40, hx: 1.2, hy: .92, r: .62, lu: 10 },             // 2 finition
  { su: .06, ac: .13, rc: .19, d: 7, b: 9.8, g: 13, an: 86, hx: .28, hy: 1.75, r: .68, lu: 4 },             // 3 coup vers le haut
  { su: .06, ac: .1, rc: .17, d: 6, b: 9, g: 8.5, an: 72, hx: 1, hy: .26, r: .54, lu: 9 },                  // 4 balayette
  { su: .05, ac: .16, rc: .11, d: 7, b: 7.4, g: 15, an: 38, hx: .82, hy: .7, r: .6, lu: 5 },                // 5 coup en l'air
  { su: .05, ac: .14, rc: .15, d: 7, b: 8.4, g: 13, an: 86, hx: .12, hy: 1.75, r: .68, lu: 2 },             // 6 en l'air, vers le haut
  { su: .09, ac: 9, rc: .1, d: 9, b: 8, g: 13, an: -80, hx: 0, hy: .12, r: .62, lu: 0 },                    // 7 plongeon
  { su: .02, ac: .19, rc: .18, d: 8, b: 8.6, g: 15, an: 44, hx: .75, hy: .75, r: .68, lu: 0 }               // 8 coup lancé (pendant un dash)
];

export const rnd = G => { G.r = (G.r + 0x6D2B79F5) | 0; let t = Math.imul(G.r ^ G.r >>> 15, 1 | G.r); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const ev = (G, t, f, x, y, v = 0, o = -1) => { G.ev.push([t, G.f, f, r3(x), r3(y), v, o]); };

// caractéristiques d'un combattant, promos et bonus compris
export function mods(f) {
  const C = CHARS[f.c], n = k => f.k[CI[k]] || 0, big = f.bt > 0 && f.bf === 1, tur = f.bt > 0 && f.bf === 0;
  return {
    size: C.size * Math.pow(1.25, n('geant')) * Math.pow(.7, n('mini')) * (big ? 1.4 : 1),
    w: C.w * Math.pow(1.17, n('geant')) * Math.pow(1.3, n('lourd')) * (big ? 1.4 : 1),
    run: C.run * Math.pow(1.14, n('cafe')) * Math.pow(1.2, n('mini')) * (tur ? 1.4 : 1), jump: C.jump * (big ? 1.08 : 1) * Math.pow(1.05, n('geant') + n('saut')),
    as: C.as * Math.pow(1.18, n('cafe')) * Math.pow(1.15, n('mini')) * (tur ? 1.3 : 1), dmg: C.dmg * Math.pow(1.05, n('geant')) * Math.pow(1.08, n('poing')) * Math.pow(1.1, n('mini')) * (big ? 1.25 : 1), kb: Math.pow(1.45, n('monstre')) * (big ? 1.12 : 1),
    reach: C.reach * Math.pow(1.26, n('poing')) * Math.pow(1.24, n('mini')), hr: Math.pow(1.28, n('poing')) * Math.pow(1.2, n('mini')), grav: C.grav, jumps: 1 + 2 * n('saut') + n('mini'), dashes: 1 + n('sac'),
    burn: n('feu'), ice: n('glace'), dbl: n('double'), ls: .45 * n('vol'), th: .3 * n('epine'), dh: n('dash'), quake: n('seisme'), crit: n('crit') / 6, bub: n('bulle'),
    stomp: n('tete'), rage: n('rage'), pop: n('pop'), drone: n('drone'), cart: n('chariot'), glide: n('sac'), mag: n('aimant'), tox: n('perime'), copy: n('copie'), soda: n('soda'),
    rv: n('sav'), vip: n('vip'), rain: n('pluie'), fw: n('artifice')
  };
}

// ----- état -----
export function newFighter(id, c, nm, bot = 0) {
  return {
    id, c, nc: c, nm, bot, w: 0, k: new Array(NC).fill(0), sw: 0, hd: 0,
    x: 0, y: 0, vx: 0, vy: 0, kx: 0, ky: 0, fa: 1, st: 0, mv: 0, mt: 0, ht: 0, hk: 0, hl: 0, ch: 0, q: 0, dx: 0, dy: 0, xs: 0,
    sn: 0, hs: 0, inv: 0, gr: -1, jl: 1, dl: 1, dcd: 0, co: 0, jb: 0, ab: 0, hb: 0, jc: 0, cn: 0, cw: 0, dp: 0, lcd: 0, lg: 0, sg: 0,
    pb: 0, px: 0, p: 0, al: 1, bu: 0, bd: 0, pc: 0, fz: 0, sl: 0, jg: 0, lb: -1, lt: 99, ct: 0, hr: 0, bf: 0, bt: 0, sh: 0, sr: 0, gc: 0, rv: 0, cl: 1, dn: 0, du: -1,
    t1: 0, t2: 0, t3: 0, em: 0, et: 0, h0: -1, h1: -1, h2: -1, cu: 1, pk: -1, np: 0, rdy: 0, lk: 0,
    sd: 0, ss: 0, so: 0, sk: 0, sp: 0, sc: 0, sf: 0, sm: 0, fx: 0
  };
}
const FKEYS = Object.keys(newFighter(0, 0, '')).filter(k => k !== 'k' && k !== 'nm');
export function newGame(seed, opt = {}) {
  const G = { f: 0, r: seed | 0, t: 0, ph: PH.WARM, pt: 0, rd: 0, ar: 0, nar: 0, tg: 4, slow: 0, win: -1, mw: -1, nx: 1, it: 5, dl: 0, dt: 0, pool: opt.pool || BASE, rt: 0, mn: 0, ev: [], P: [], Q: [], I: [] };
  if (opt.solo) G.solo = 1; G.pl = plats(0, 0); return G; // solo : pas de handicap de série, c'est le niveau des robots qui s'ajuste
}
const GKEYS = ['f', 'r', 't', 'ph', 'pt', 'rd', 'ar', 'nar', 'tg', 'slow', 'win', 'mw', 'nx', 'it', 'dl', 'dt', 'pool', 'rt', 'mn'];
const QKEYS = ['i', 'k', 'o', 'x', 'y', 'vx', 'vy', 't', 'r', 'h', 's', 'q', 'n'], IKEYS = ['i', 'k', 'x', 'y', 'vy', 't', 'g'];
const list = (o, K) => K.map(k => typeof o[k] === 'number' ? r3(o[k]) : o[k]), obj = (a, K) => { const o = {}; K.forEach((k, i) => o[k] = a[i]); return o; };
export const pack = G => [list(G, GKEYS), G.P.map(f => [list(f, FKEYS), f.k.join(''), f.nm]), G.Q.map(q => list(q, QKEYS)), G.I.map(q => list(q, IKEYS))];
export function unpack(a) {
  const G = obj(a[0], GKEYS); G.ev = [];
  G.P = a[1].map(([v, k, nm]) => { const f = obj(v, FKEYS); f.k = Array.from(k, Number); f.nm = String(nm).slice(0, 12); f.m = mods(f); return f; });
  G.Q = a[2].map(q => obj(q, QKEYS)); G.I = a[3].map(q => obj(q, IKEYS)); G.pl = plats(G.ar, G.t); return G;
}

// ----- manches -----
const SPOTS = [[], [0], [-4.5, 4.5], [-5, 5, 0], [-5.4, 5.4, -1.9, 1.9]];
function place(G, f, i, n) {
  Object.assign(f, { vx: 0, vy: 0, kx: 0, ky: 0, st: 0, mv: 0, mt: 0, ht: 0, hk: 0, hl: 0, ch: 0, sn: 0, hs: 0, inv: 0, gr: -1, dcd: 0, co: 0, jb: 0, ab: 0, hb: 0, jc: 0, cn: 0, cw: 0, dp: 0, lcd: 0, lg: 0, sg: 0, p: 0, al: 1, bu: 0, fz: 0, sl: 0, jg: 0, lb: -1, lt: 99, ct: 0, hr: 0, bt: 0, gc: 0, cl: 1, dn: 0, du: -1, t1: 1.2, t2: 3, t3: 1.5, pk: -1, rdy: 0, h0: -1, h1: -1, h2: -1 });
  f.m = mods(f); f.jl = f.m.jumps; f.dl = f.m.dashes; f.sh = f.m.bub ? 1 : 0; f.sr = 0; f.rv = f.m.rv;
  let x = SPOTS[Math.min(4, n)][i % 4]; if (G.ar === 3 && Math.abs(x) < 2.6) x = x < 0 || i % 2 === 0 ? -3.2 : 3.2;
  f.x = x; f.y = 7.5 + i * .4; f.fa = x > 0 ? -1 : 1;
}
// Celui qui mène démarre déjà soldé : tant de dégâts par manche d'avance, plus son handicap de série (hd).
export const TUNE = { lead: 25, serie: 18, cap: 80, two: 2, rage: .15, stale: .06, mercy: 6, safe: 60 };
export const headStart = (G, f) => Math.round(f.hd + TUNE.lead * Math.max(0, f.w - Math.min(...G.P.filter(o => o !== f).map(o => o.w), f.w)));
export function startRound(G) {
  G.rd++; G.ph = PH.INTRO; G.pt = 0; G.t = 0; G.rt = 0; G.slow = 0; G.win = -1; G.Q = []; G.I = []; G.it = 4.5; G.dl = 0; G.dt = 0; G.ar = G.nar; G.pl = plats(G.ar, 0);
  G.P.forEach((f, i) => { place(G, f, i, G.P.length); f.p = headStart(G, f); });
}
// replace tout le monde au départ (après un changement de joueurs)
export function replace(G) { G.P.forEach((f, i) => { place(G, f, i, G.P.length); f.p = headStart(G, f); }); }
export function startMatch(G) {
  G.rd = 0; G.mw = -1; G.mn++; G.tg = G.P.length > 2 ? 3 : 4; G.nar = G.mn < 2 ? 0 : Math.floor(rnd(G) * ARENAS.length);
  for (const f of G.P) { f.w = 0; f.c = f.nc; f.k = new Array(NC).fill(0); f.sd = f.ss = f.so = f.sk = f.sp = f.sc = f.sf = f.sm = 0; }
  startRound(G);
}
// l'échauffement tourne en boucle pendant qu'on attend quelqu'un
export function warm(G) { G.ph = PH.WARM; G.pt = 0; G.t = 0; G.rt = 0; G.ar = 0; G.Q = []; G.I = []; G.it = 6; G.dl = 1; G.win = G.mw = -1; G.pl = plats(0, 0); G.P.forEach((f, i) => { f.k.fill(0); f.w = 0; f.c = f.nc; place(G, f, i, G.P.length); f.y = 3; }); }
export const picks = (G, i) => Math.max(...G.P.map(o => o.w)) - G.P[i].w >= TUNE.two ? 2 : 1;
const isGold = (G, i) => G.P.some((o, j) => j !== i && o.w === G.tg - 1);
function deal(G) {
  G.P.forEach((f, i) => {
    f.pk = -1; f.cu = 1; f.h0 = f.h1 = f.h2 = -1; f.np = 0; if (i === G.win) return; f.np = picks(G, i); hand(G, f, i); });
}
function hand(G, f, i) {
    const gold = isGold(G, i) && f.np === picks(G, i), ok = CARDS.map((c, n) => n).filter(n => f.k[n] < CARDS[n].max && (gold ? CARDS[n].gold : !CARDS[n].gold && n < G.pool));
    for (const s of ['h0', 'h1', 'h2']) { if (!ok.length) break; f[s] = ok.splice(Math.floor(rnd(G) * ok.length), 1)[0]; }
}
function give(G, f, n) {
  if (CARDS[n].k !== 'panier') { f.k[n]++; f.lk = n; return; }
  f.k[n]++; f.lk = n; for (let z = 0; z < 3; z++) { const ok = CARDS.map((c, m) => m).filter(m => !CARDS[m].gold && m < G.pool && f.k[m] < CARDS[m].max); if (ok.length) f.k[ok[Math.floor(rnd(G) * ok.length)]]++; }
}
function nextArena(G) { let a; do a = Math.floor(rnd(G) * ARENAS.length); while (a === G.ar); return a; }

// ----- aides -----
const feetH = f => 1.4 * f.m.size, cy = f => f.y + .78 * f.m.size;
const foes = (G, i) => G.P.filter((o, j) => j !== i && o.al);
function under(G, x) { let y = -99; for (const p of G.pl) if (x > p.x0 - .3 && x < p.x1 + .3 && p.solid) y = Math.max(y, p.y); return y; }
// distance point-segment
function segd(px, py, ax, ay, bx, by) { const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy, t = l ? clamp(((px - ax) * dx + (py - ay) * dy) / l, 0, 1) : 0; return Math.hypot(px - ax - dx * t, py - ay - dy * t); }
const touch = (v, x, y, r) => { const s = v.m.size; return segd(x, y, v.x, v.y + .42 * s, v.x, v.y + (v.c === 1 ? 1.25 : 1) * s) < r + .5 * s; };
function aim(G, i, range) {
  const f = G.P[i]; let best = null, bs = 99;
  for (const o of foes(G, i)) { const dx = o.x - f.x, dy = o.y - f.y, ax = Math.abs(dx), ay = Math.abs(dy); if (ax > range || ay > 2.6 || o.st === ST.CLAW) continue; const s = ax + ay * .6 + (dx * f.fa < -.2 ? 1.1 : 0); if (s < bs) { bs = s; best = o; } }
  return best;
}
// la trajectoire sort-elle de l'écran avant que la victime puisse agir ?
function doomed(G, v) {
  let x = v.x, y = v.y, kx = v.kx, ky = v.ky, vy = 0, t = 0; const h = 1 / 30;
  while (t < v.sn + .1 && t < 2.5) { t += h; const k = Math.hypot(kx, ky), n = Math.max(0, k - KDEC * h); if (k) { kx *= n / k; ky *= n / k; } vy = Math.max(FALL, vy - GRAV * .7 * h); x += kx * h; y += (ky + vy) * h; if (Math.abs(x) > BX || y > TOP) return true; if (y < 0 && under(G, x) > -9) return false; if (y < BOT) return true; }
  return false;
}

// ----- un coup porte -----
// h : { d, b, g, ux, uy (direction), sn?, pj (projectile), k (genre, pour les effets) }
function strike(G, a, v, h) {
  if (!v.al || v.st === ST.CLAW || v.st === ST.DUEL || (G.ph !== PH.FIGHT && G.ph !== PH.WARM)) return 0;
  const ai = a ? G.P.indexOf(a) : -1, vi = G.P.indexOf(v);
  if (v.inv > 0) {
    if (v.st === ST.DASH && v.mt < .14 && v.xs === 0) { v.xs = 1; v.ct = 1.4; v.dcd = 0; v.dl = Math.max(v.dl, 1); v.sp++; G.slow = Math.max(G.slow, .22); ev(G, 'perf', vi, v.x, cy(v), 0, ai); }
    return 0;
  }
  const A = a ? a.m : null;
  if (v.sh > 0) { v.sh = 0; v.sr = v.m.bub ? 8 / v.m.bub : 0; v.inv = .3; ev(G, 'bub', vi, v.x, cy(v), 0, ai); if (a && !h.pj) { a.hs = .1; a.kx = -a.fa * 6; } return 2; }
  let d = h.d, km = 1, big = 0;
  if (a) {
    d *= A.dmg * (a.st === ST.SPEC && A.mag ? 1.3 : 1);
    if (a.hr > 0 && !h.aux) { a.hr = 0; d += 9; km *= 1.5; big = 2; }
    else if (a.ct > 0 && !h.aux) { a.ct = 0; d *= 1.5; km *= 1.22; big = 2; }
    else if (A.crit && !h.aux && rnd(G) < A.crit) { d = d * 1.9 + 3; km *= 1.35; big = 1; }
    if (A.rage) { d *= 1 + .14 * A.rage * Math.min(1.5, a.p / 100); km *= 1 + .3 * A.rage * Math.min(1.5, a.p / 100); }
    if (A.fw && !h.aux) km *= 1.2; km *= A.kb * (1 + TUNE.rage * Math.min(1.5, a.p / 100)); // plus on est abîmé, plus on cogne : léger coup de pouce à qui souffre
  }
  // acharnement : chaque coup d'une même série compte un peu moins, puis la victime est relâchée
  if (v.lt > .75 && v.sn <= 0) v.jg = 0; const jg = v.jg++; d *= Math.max(.5, 1 - TUNE.stale * jg);
  v.p = Math.min(999, v.p + d);
  let kb = (h.b + h.g * v.p / 100) * km * (1 + heat(G)) / Math.pow(v.m.w, .9), ux = h.ux, uy = h.uy, free = jg >= TUNE.mercy;
  if (free) kb = Math.max(kb, 15);
  if (uy < -.2 && v.gr >= 0) { uy = .95; ux *= .3; }
  // la direction tenue au moment de l'impact dévie un peu la trajectoire
  const sx = (v.pb & 2 ? 1 : 0) - (v.pb & 1 ? 1 : 0), sy = (v.pb & 4 ? 1 : 0) - (v.pb & 8 ? 1 : 0), px = -uy, py = ux, di = clamp(sx * px + sy * py, -1, 1) * .2, cs = Math.cos(di), si = Math.sin(di), qx = ux * cs - uy * si, qy = ux * si + uy * cs;
  const l = Math.hypot(qx, qy) || 1; v.kx = qx / l * kb; v.ky = qy / l * kb; v.vx = v.vy = 0; if (v.ky > 1.5) v.gr = -1;
  v.sn = (h.sn && kb < 11 ? h.sn : .1 + kb * .0178) * Math.max(.45, 1 - .07 * jg);
  if (free) v.inv = v.sn + .5;
  const stop = Math.min(.2, .035 + d * .0062) * (big ? 1.5 : 1); v.hs = Math.max(v.hs, stop); if (a && !h.pj) { a.hs = Math.max(a.hs, stop * .9); a.hk = 1; }
  v.st = ST.FREE; v.ch = 0; v.fa = ux > 0 ? -1 : ux < 0 ? 1 : v.fa; v.lt = 0; v.cn = 0; v.jl = Math.max(v.jl, 1); v.dl = Math.max(v.dl, 1); v.sg = 0; v.lg = 0; v.fx = v.x;
  if (a && a !== v) { v.lb = ai; a.sd += d; a.so++; if (d > a.sm) a.sm = d; }
  v.ss += d;
  const doom = G.ph === PH.FIGHT && doomed(G, v), last = doom && G.P.filter(o => o.al).length === 2;
  if (doom) { v.hs += .1; if (a && !h.pj) a.hs += .1; } if (last) G.slow = Math.max(G.slow, .75);
  ev(G, 'hit', vi, h.x ?? v.x, h.y ?? cy(v), r3(d + (last ? 2000 : doom ? 1000 : 0)), ai); if (big) ev(G, big === 1 ? 'crit' : 'super', vi, v.x, cy(v), 0, ai);
  // promos déclenchées par un coup
  if (a && !h.aux) {
    if (A.ls) a.p = Math.max(0, a.p - d * A.ls);
    if (A.burn) { v.bu = 2; v.bd = 3.2 * A.burn; v.lb = ai; }
    if (A.ice && ++a.gc % 3 === 0 && v.fz <= 0) { v.fz = .7 + v.hs; v.kx *= .25; v.ky *= .25; v.sn = 0; ev(G, 'ice', vi, v.x, cy(v)); }
    if (A.fw) { v.p += 4; a.sd += 4; const st = [v.kx, v.ky, v.sn, v.hs]; boom(G, a, v.x, cy(v), 2, 4, 7, 9, { aux: 1, k: 'fw', skip: v }); [v.kx, v.ky, v.sn, v.hs] = st; }
    if (v.m.th && !h.pj) { a.p += d * v.m.th; a.kx = -Math.sign(ux || a.fa) * 5.5; a.ky = 3; a.hs = Math.max(a.hs, .08); a.lb = vi; a.lt = 0; v.sd += d * v.m.th; ev(G, 'thorn', ai, a.x, cy(a), 0, vi); }
  }
  if (v.m.pop && !h.aux && v.pc <= 0) for (let i = 0, n = 3 + v.m.pop; i < n; i++) { const an = (15 + 150 * i / (n - 1)) * RAD, sp = 8 + rnd(G) * 4; shoot(G, 3, vi, v.x, cy(v), Math.cos(an) * sp, Math.sin(an) * sp + 2, .28); }
  return 1;
}
// tout le monde finit par partir : après un moment, les coups projettent de plus en plus fort
export const heat = G => G.ph !== PH.FIGHT ? 0 : Math.max(0, G.rt - (G.P.length > 2 ? 26 : 17)) * .034;

function boom(G, a, x, y, r, d, b, g, o = {}) {
  ev(G, 'boom', a ? G.P.indexOf(a) : -1, x, y, r, o.k === 'fw' ? 1 : o.k === 'soda' ? 2 : o.k === 'quake' ? 3 : 0);
  for (const v of G.P) { if (!v.al || v === o.skip || (v === a && !o.self)) continue; if (o.gnd && v.gr < 0 && v.y - y > .5) continue; if (!touch(v, x, y, r)) continue;
    let ux = v.x - x, uy = cy(v) - y; const l = Math.hypot(ux, uy) || 1; ux /= l; uy = uy / l * .6 + .65; const n = Math.hypot(ux, uy); strike(G, v === a ? null : a, v, { d, b, g, ux: ux / n, uy: uy / n, pj: 1, aux: o.aux }); }
}
function shoot(G, k, o, x, y, vx, vy, r, q = 0) { if (G.Q.length < 60) G.Q.push({ i: G.nx++, k, o, x, y, vx, vy, t: 0, r, h: 1 << o, s: -1, q, n: 0 }); }

// ----- actions -----
function doJump(G, f, i) {
  if (f.jb <= 0) return false; const m = f.m;
  if (f.gr >= 0 || f.co > 0) { f.vy = JUMP * m.jump; f.gr = -1; f.co = 0; ev(G, 'jump', i, f.x, f.y); }
  else if (f.jl > 0 || (f.bt > 0 && f.bf === 2)) { if (!(f.bt > 0 && f.bf === 2)) f.jl--; f.vy = AIRJ * m.jump; ev(G, 'jump2', i, f.x, f.y); if (m.soda) boom(G, f, f.x, f.y - .3, 1.35 + .25 * m.soda, 5.5 + 2 * m.soda, 8.4, 9, { k: 'soda', aux: 1 }); }
  else return false;
  f.jb = 0; f.jc = 1; if (f.ky < 0) f.ky = 0; return true;
}
function doDash(G, f, i) {
  if (f.hb <= 0 || f.dcd > 0 || (f.gr < 0 && f.dl <= 0)) return false;
  let dx = (f.pb & 2 ? 1 : 0) - (f.pb & 1 ? 1 : 0), dy = (f.pb & 4 ? 1 : 0) - (f.pb & 8 ? 1 : 0); if (!dx && !dy) dx = f.fa; if (f.gr >= 0 && dy < 0) { dy = 0; if (!dx) dx = f.fa; }
  const l = Math.hypot(dx, dy); if (f.gr < 0) f.dl--; if (dy > 0) f.gr = -1; f.dx = dx / l; f.dy = dy / l; if (dx) f.fa = dx;
  f.hb = 0; f.st = ST.DASH; f.mt = 0; f.inv = Math.max(f.inv, .2); f.dcd = f.m.glide ? .28 : .46; f.ht = 0; f.xs = 0; f.kx = f.ky = 0; f.ch = 0; ev(G, 'dash', i, f.x, cy(f)); return true;
}
function doAttack(G, f, i) {
  const b = f.pb, gr = f.gr >= 0, dir = (b & 2 ? 1 : 0) - (b & 1 ? 1 : 0); let mv = b & 4 ? (gr ? 3 : 6) : b & 8 ? (gr ? 4 : 7) : gr ? 0 : 5;
  const t = aim(G, i, 3.1 * f.m.reach);
  // sans direction, le coup choisit tout seul la bonne cible
  if (!(b & 15) && t) { const dx = t.x - f.x, dy = t.y - f.y; if (Math.abs(dx) < 1 && dy > 1.15) mv = gr ? 3 : 6; else if (!gr && Math.abs(dx) < .8 && dy < -1.1 && under(G, f.x) > -9) mv = 7; if (Math.abs(dx) > .15) f.fa = dx > 0 ? 1 : -1; }
  if (dir) f.fa = dir; if (mv === 0 && f.cw > 0) mv = f.cn; if (mv < 3) { f.cn = mv < 2 ? mv + 1 : 0; f.cw = .5; } else f.cw = 0;
  const M = MV[mv]; f.st = ST.ATK; f.mv = mv; f.mt = 0; f.ht = 1 << i; f.ab = 0; f.hk = 0; f.hl = 1;
  // petit pas vers la cible pour que le coup arrive
  if (M.lu) { let v = Math.abs(f.vx) > 3 && Math.sign(f.vx) === f.fa ? Math.abs(f.vx) * .7 : 0; if (t && (t.x - f.x) * f.fa > 0) v = clamp((Math.abs(t.x - f.x) - .85 * f.m.reach) / (M.su + M.ac), v * .4, M.lu); f.vx = f.fa * v; if (!gr && t && mv !== 6) f.vy += clamp((t.y - f.y) * 2.2, -3, 4); }
  if (f.m.copy && mv !== 7) shoot(G, 9, i, f.x, f.y, f.fa, mv, .3);
  ev(G, 'swing', i, f.x, cy(f), mv);
}
function steer(G, f, dt, k = 1) {
  const dir = (f.pb & 2 ? 1 : 0) - (f.pb & 1 ? 1 : 0), gr = f.gr >= 0, ice = gr && ARENAS[G.ar].ice, sp = f.m.run * (f.sl > 0 ? .55 : 1) * k, s = Math.sign(f.vx), a = Math.abs(f.vx);
  if (!dir) { const fr = (gr ? ice ? 6 : 72 : 13) * dt; f.vx -= clamp(f.vx, -fr, fr); }
  else if (s === dir && a > sp) f.vx -= s * Math.min(a - sp, (gr ? ice ? 5 : 45 : 9) * dt);
  else { const ac = (gr ? ice ? 17 : 88 : 48) * dt; f.vx += clamp(dir * sp - f.vx, -ac, ac); }
  return dir;
}

// ----- coups spéciaux -----
function release(G, f, i) { f.q = clamp((f.ch - .1) / .7, 0, 1); f.st = ST.SPEC; f.mt = 0; f.ht = 1 << i; f.hk = 0; f.dn = f.m.dbl; f.dx = 0; f.xs = 0; if (f.gr < 0) f.sg++; ev(G, 'spec', i, f.x, cy(f), r3(f.q), f.c); }
function spec(G, f, i, dt) {
  const q = f.q, m = f.m, s = m.size, b = f.pb, gr = f.gr >= 0, was = f.mt, far = 1 / (1 + .5 * Math.max(0, f.sg - 1)); f.mt += dt; const T = f.mt, at = t => was < t && T >= t; let end = false;
  if (f.c === 0) { // patate chaude
    steer(G, f, dt, gr ? .2 : .6);
    if (at(.08)) { const an = (b & 4 ? 72 : b & 8 ? -28 : 30) * RAD, sp = 10 + 5 * q; shoot(G, 0, i, f.x + f.fa * .6 * s, f.y + 1.05 * s, Math.cos(an) * sp * f.fa + f.vx * .3, Math.sin(an) * sp, .34 * m.hr, q); }
    end = T > .3;
  } else if (f.c === 1) { // coup de baguette
    if (gr) f.vx *= Math.pow(.02, dt); else steer(G, f, dt, .5); if (at(.01) && !gr) f.vy = Math.max(f.vy, 5 * far);
    if (T > .085 && T < .205) { const p = (T - .085) / .12, an = (125 - 145 * p) * RAD, R = (2.35 + .35 * q) * s * m.reach; for (let z = 1; z <= 5; z++) { const l = .5 + (R - .5) * z / 5, x = f.x + f.fa * Math.cos(an) * l, y = f.y + .85 * s + Math.sin(an) * l; for (const v of foes(G, i)) meet(G, f, i, v, x, y, .34 * m.hr * s, { d: 11 + 8 * q, b: 9.4 + 3 * q, g: 17 + 7 * q, an: 42 }); } }
    end = T > .43;
  } else if (f.c === 2) { // boule de piquants
    if (at(.001)) { let dx = (b & 2 ? 1 : 0) - (b & 1 ? 1 : 0), dy = (b & 4 ? 1 : 0) - (b & 8 ? 1 : 0); if (!dx && !dy) dx = f.fa; if (gr && dy < 0) { dy = 0; dx = dx || f.fa; } const l = Math.hypot(dx, dy), sp = (15.5 + 5 * q) * far; f.vx = dx / l * sp; f.vy = dy / l * sp; if (dy > 0) f.gr = -1; if (dx) f.fa = dx; }
    f.vx += ((b & 2 ? 1 : 0) - (b & 1 ? 1 : 0)) * 14 * dt; for (const v of foes(G, i)) meet(G, f, i, v, f.x, f.y + .7 * s, .74 * s * Math.sqrt(m.hr), { d: 10 + 7 * q, b: 9.2 + 3 * q, g: 16 + 7 * q, an: 48, dir: Math.sign(v.x - f.x) || f.fa });
    end = T > .32 + .2 * q; if (end) { f.vx *= .45; f.vy *= .4; }
  } else if (f.c === 3) { // double beigne
    const D = .5 + .25 * q; steer(G, f, dt, .92); if (!gr) f.vy = Math.max(f.vy, (T < .4 ? 3.2 : -2) * far); const R = 1.42 * s * Math.sqrt(m.hr * m.reach), n = Math.floor(T / .15), last = T > D - .08;
    if (n !== Math.floor(was / .15) || (last && was <= D - .08)) f.ht = 1 << i;
    for (const v of foes(G, i)) meet(G, f, i, v, f.x, f.y + .8 * s, R - .3, last ? { d: 5 + 3 * q, b: 9 + 2.6 * q, g: 15 + 7 * q, an: 48, dir: Math.sign(v.x - f.x) || f.fa } : { d: 2 + .7 * q, b: 3.4, g: .8, an: 60, dir: Math.sign(f.x - v.x) || 1, sn: .22, lite: 1 });
    end = T > D + .1;
  } else if (f.c === 4) { // tarte à la crème
    steer(G, f, dt, gr ? .2 : .6);
    if (at(.08)) { const an = (b & 4 ? 52 : b & 8 ? -30 : 5) * RAD, sp = 14 + 6 * q; shoot(G, 1, i, f.x + f.fa * .7 * s, f.y + .9 * s, Math.cos(an) * sp * f.fa, Math.sin(an) * sp, (.42 + .12 * q) * m.hr, q); }
    end = T > .3;
  } else { // rondelle
    steer(G, f, dt, gr ? .3 : .7);
    if (at(.07)) { const an = (b & 4 ? 60 : b & 8 ? -35 : 4) * RAD, sp = 15.5 + 4 * q; shoot(G, 2, i, f.x + f.fa * .6 * s, f.y + .85 * s, Math.cos(an) * sp * f.fa, Math.sin(an) * sp, .5 * m.hr, q); }
    end = T > .26;
  }
  if (end) { if (f.dn > 0) { f.dn--; f.mt = 0; f.ht = 1 << i; f.q *= .85; ev(G, 'spec', i, f.x, cy(f), r3(f.q), f.c); } else f.st = ST.FREE; }
}
// coup au corps à corps : une seule touche par victime
function meet(G, a, i, v, x, y, r, h) {
  const vi = G.P.indexOf(v); if (a.ht & 1 << vi || !touch(v, x, y, r)) return; a.ht |= 1 << vi; const dir = h.dir || a.fa, an = h.an * RAD;
  strike(G, a, v, { d: h.d, b: h.b, g: h.g, sn: h.sn, ux: Math.cos(an) * dir, uy: Math.sin(an), x: (x + v.x) / 2, y: (y + cy(v)) / 2, });
}

// ----- un combattant, un pas -----
function tick(G, f, i, b, dt) {
  const e = b & ~f.pb, m = f.m; f.pb = b;
  if (e & 16) f.jb = .13; if (e & 32) f.ab = .19; if (e & 64) f.hb = .15; if (!(b & 32)) f.hl = 0;
  if (f.st === ST.DUEL) { if (e & 112) f.dn++; return; }
  if (f.hs > 0) { f.hs -= dt; return; }
  for (const k of ['jb', 'ab', 'hb', 'inv', 'dcd', 'co', 'cw', 'dp', 'lcd', 'lg', 'sl', 'ct', 'et', 'pc']) if (f[k] > 0) f[k] = Math.max(0, f[k] - dt);
  f.lt += dt;
  if (f.bt > 0 && (f.bt -= dt) <= 0) { f.bt = 0; f.m = mods(f); }
  if (f.bu > 0) { f.bu -= dt; f.p += f.bd * dt; f.ss += f.bd * dt; if (f.lb >= 0) G.P[f.lb].sd += f.bd * dt; }
  if (m.bub && !f.sh && (f.sr -= dt) <= 0) { f.sh = 1; ev(G, 'bub+', i, f.x, cy(f)); }
  extras(G, f, i, dt);
  if (f.fz > 0) { f.fz -= dt; if (e & 112) f.fz -= .07; f.vx *= Math.pow(.05, dt); fall(f, dt, 1); if (f.fz <= 0) { f.inv = Math.max(f.inv, .25); ev(G, 'thaw', i, f.x, cy(f)); } move(G, f, i, dt); return; }
  if (f.sn > 0) { // sonné : marteler aide à se reprendre
    f.sn -= dt; if (e & 112) f.sn -= .035; const dir = (b & 2 ? 1 : 0) - (b & 1 ? 1 : 0); f.vx = clamp(f.vx + dir * 9 * dt, -3, 3); fall(f, dt, .7); move(G, f, i, dt);
    if (f.sn <= 0) { f.sn = 0; f.vx += f.kx * .35; f.kx *= .5; f.ky *= .5; } return;
  }
  const gr = f.gr >= 0;
  if (f.lg > 0) { steer(G, f, dt, 0); fall(f, dt, 1); move(G, f, i, dt); return; }
  switch (f.st) {
    case ST.FREE: {
      const dir = steer(G, f, dt); if (dir) f.fa = dir;
      if (e & 8 && gr && !G.pl[f.gr].solid) { f.dp = .2; f.gr = -1; f.y -= .04; f.vy = -4; }
      doJump(G, f, i); if (f.jc && !(b & 16)) { f.jc = 0; if (f.vy > 0) f.vy *= .58; }
      if (!doDash(G, f, i) && f.ab > 0) doAttack(G, f, i);
      fall(f, dt, 1); break;
    }
    case ST.ATK: {
      const M = MV[f.mv]; f.mt += dt * m.as; const hot = M.su + M.ac, dash = f.mv === 8;
      if (f.mv === 7) { // plongeon
        if (f.mt < M.su) { f.vx *= Math.pow(.01, dt); f.vy = Math.max(f.vy, 2.5); }
        else { f.vy = -26; if (m.quake) f.inv = Math.max(f.inv, .05); f.vx *= Math.pow(.2, dt); if (under(G, f.x) < -9 && f.y < 0) { f.st = ST.FREE; f.vy = -8; } if (f.mt > .9) f.st = ST.FREE; }
        move(G, f, i, dt); if (f.gr >= 0 && f.st === ST.ATK) slam(G, f, i); return;
      }
      if (dash) { f.vx = f.fa * Math.max(0, 15 * (1 - f.mt / (hot + .14))); f.vy = f.gr < 0 ? Math.max(f.vy, -3) : 0; }
      else if (gr) { const fr = (f.mt < hot ? 18 : 60) * dt; f.vx -= clamp(f.vx, -fr, fr); } else steer(G, f, dt, .8);
      if (f.hl && f.mt > Math.max(hot, .19)) { f.st = ST.CHARGE; f.ch = 0; f.mt = 0; ev(G, 'charge', i, f.x, cy(f)); }
      else if (f.mt > hot + .02) { // après la touche : enchaîner, sauter ou dasher
        if (f.hk && f.jb > 0) { f.st = ST.FREE; doJump(G, f, i); } else if (f.hk && doDash(G, f, i)); else if (f.ab > 0 && (f.mv < 2 || (f.hk && f.mv !== 2))) doAttack(G, f, i);
      }
      if (f.st === ST.ATK && f.mv !== 7 && f.mt >= hot + M.rc) f.st = ST.FREE;
      fall(f, dt, dash ? .3 : 1); break;
    }
    case ST.CHARGE: {
      f.ch += dt * (.4 + .6 * m.as); const dir = steer(G, f, dt, gr ? .3 : .6); if (dir) f.fa = dir;
      if (m.mag) for (const o of foes(G, i)) { const dx = f.x - o.x, dy = cy(f) - cy(o), l = Math.hypot(dx, dy); if (l < 6.5 && l > 1 && o.hs <= 0 && o.st !== ST.CLAW) { o.x += dx / l * 4.4 * dt; if (o.gr < 0) o.y += dy / l * 2.5 * dt; } }
      if (doDash(G, f, i)) break; if (!(b & 32) || f.ch > 1.25) release(G, f, i);
      if (f.gr < 0 && f.sg === 0 && f.ch < .9) { f.vy = Math.max(f.vy - 9 * dt, -1.8); } else fall(f, dt, .8); break;
    }
    case ST.SPEC: { spec(G, f, i, dt); if (!(f.c === 2 && f.st === ST.SPEC) && f.st !== ST.DASH) fall(f, dt, f.c === 3 ? .5 : .9); break; }
    case ST.DASH: {
      f.mt += dt; f.vx = f.dx * 21; f.vy = f.dy * 19;
      if (m.dh) for (const v of foes(G, i)) meet(G, f, i, v, f.x + f.dx * .4, cy(f), .7 * m.size, { d: 6 + 2.5 * m.dh, b: 8.4, g: 11, an: 45, dir: Math.sign(f.dx) || f.fa });
      if (m.tox && Math.floor(f.mt / .055) !== Math.floor((f.mt - dt) / .055)) shoot(G, 7, i, f.x, cy(f), 0, .25, .75 + .15 * m.tox);
      if (f.st !== ST.DASH) break;
      if (f.jb > 0 && f.mt > .03 && (gr || f.co > 0 || f.jl > 0)) { f.st = ST.FREE; const vx = f.dx * m.run * 1.4; doJump(G, f, i); f.vx = vx; }
      else if (f.ab > 0 && f.mt > .03) { if (f.dy < -.5 && f.gr < 0) { f.st = ST.FREE; f.pb |= 8; doAttack(G, f, i); f.pb = b; } else if (f.dy > .5 && !f.dx) { f.st = ST.FREE; f.pb |= 4; doAttack(G, f, i); f.pb = b; } else { f.st = ST.ATK; f.mv = 8; f.mt = 0; f.ht = 1 << i; f.ab = 0; f.hk = 0; f.hl = 1; f.cw = 0; const t = aim(G, i, 3.4); if (t) f.vy += clamp((t.y - f.y) * 2, -4, 5); ev(G, 'swing', i, f.x, cy(f), 8); } }
      else if (f.mt >= .15) { f.st = ST.FREE; f.vx = f.dx * m.run * 1.1; f.vy = f.dy * 8; }
      break;
    }
    case ST.LEDGE: { f.mt += dt; const p = Math.min(1, f.mt / .2), k = p * p * (3 - 2 * p); f.x = f.kx + (f.dx - f.kx) * Math.max(0, k * 1.6 - .6); f.y = f.ky + (f.dy - f.ky) * Math.min(1, k * 1.35); f.vx = f.vy = 0; if (p >= 1) { f.st = ST.FREE; f.kx = f.ky = 0; f.x = f.dx; f.y = f.dy; } return; }
    case ST.CLAW: { f.mt += dt; const p = Math.min(1, f.mt / .95), k = p * p * (3 - 2 * p); f.x = f.kx + (f.dx - f.kx) * k; f.y = f.ky + (f.dy - f.ky) * k; f.vx = f.vy = 0; f.inv = 1; if (p >= 1) { f.st = ST.FREE; f.kx = f.ky = 0; f.inv = .9; f.gr = -1; } return; }
  }
  move(G, f, i, dt);
}
function fall(f, dt, k) {
  if (f.gr >= 0) return; const m = f.m; f.vy -= GRAV * m.grav * k * dt; let lim = FALL; if (f.pb & 8 && f.vy < 1 && f.sn <= 0) { f.vy = Math.min(f.vy, FAST * .8); lim = FAST; }
  if (m.glide && f.pb & 16 && f.vy < 0 && f.sn <= 0) lim = -2.4; if (f.vy < lim) f.vy = lim;
}
function slam(G, f, i) {
  const q = f.m.quake; f.st = ST.FREE; f.lg = .14; f.vx = 0; ev(G, 'slam', i, f.x, f.y, q);
  if (q) boom(G, f, f.x, f.y + .2, 2.5 + .9 * q, 6 + 2 * q, 10, 11, { gnd: 1, k: 'quake' }); else boom(G, f, f.x, f.y + .2, 1.15, 4, 7.5, 6, { gnd: 1, k: 'quake' });
}
// drone, chariot, cartons : tout ce qui agit tout seul
function extras(G, f, i, dt) {
  if (G.ph !== PH.FIGHT) return; const m = f.m, F = () => { let b = null, d = 99; for (const o of foes(G, i)) { const l = Math.hypot(o.x - f.x, o.y - f.y); if (l < d) { d = l; b = o; } } return b; };
  if (m.drone && (f.t1 -= dt) <= 0) { f.t1 = 2 / m.drone; const o = F(); if (o) { const x = f.x - f.fa * .9, y = f.y + 2.3, dx = o.x - x, dy = cy(o) - y, l = Math.hypot(dx, dy) || 1; shoot(G, 4, i, x, y, dx / l * 12, dy / l * 12, .22); ev(G, 'pew', i, x, y); } }
  if (m.cart && (f.t2 -= dt) <= 0) { f.t2 = 6.5 / m.cart; const o = F(); if (o) { const s = o.x > 0 ? -1 : 1, y = Math.max(0, under(G, o.x)); shoot(G, 5, i, -s * (BX + 1), y + .75, s * 13.5, 0, .85); ev(G, 'cart', i, -s * 10, y); } }
  if (m.rain && (f.t3 -= dt) <= 0) { f.t3 = 1.25; const L = foes(G, i), o = L[Math.floor(rnd(G) * L.length)]; if (o) shoot(G, 6, i, clamp(o.x + o.vx * .5 + (rnd(G) - .5) * 1.6, -9, 9), 12, 0, -3, .6); }
}

// ----- déplacement et collisions avec le décor -----
function move(G, f, i, dt) {
  const A = ARENAS[G.ar], s = f.m.size, hw = .34 * s, H = 1.4 * s, k = Math.hypot(f.kx, f.ky);
  if (k > 0) { const n = Math.max(0, k - KDEC * (f.gr >= 0 ? 2.2 : 1) * dt); f.kx *= n / k; f.ky *= n / k; }
  if (f.gr >= 0) { const p = G.pl[f.gr]; if (!p) f.gr = -1; else { f.x += p.vx * dt; f.y = p.y; if (A.belt && f.gr === 0) f.x += A.belt * beltDir(G.t) * dt; f.vy = 0; if (f.ky < 0) f.ky = 0; } }
  const oy = f.y, ox = f.x, vy = f.vy + f.ky; f.x += (f.vx + f.kx) * dt; f.y += vy * dt;
  if (f.gr >= 0) { const p = G.pl[f.gr]; if (f.ky > 1.5) f.gr = -1; else if (f.x < p.x0 - hw * .5 || f.x > p.x1 + hw * .5) { f.gr = -1; if (f.st !== ST.DASH) f.co = .1; } else f.y = p.y; }
  if (f.gr < 0) for (let n = 0; n < G.pl.length; n++) {
    const p = G.pl[n];
    if (vy - p.vy <= 0 && oy >= p.y - p.vy * dt - .06 && f.y <= p.y && f.x > p.x0 - hw * .5 && f.x < p.x1 + hw * .5 && (p.solid || (f.dp <= 0))) {
      f.y = p.y;
      if (f.sn > 0 && vy < -8) { f.ky = -vy * .5; f.vy = 0; f.kx *= .8; f.y += .01; ev(G, 'thud', i, f.x, f.y, r3(-vy)); break; } // rebondit s'il est sonné
      if (vy < -7) ev(G, 'land', i, f.x, f.y, r3(-vy)); f.gr = n; f.vy = 0; f.ky = 0; f.jl = f.m.jumps; f.dl = f.m.dashes; f.sg = 0; f.jc = 0; if (f.c === 2 && f.st === ST.SPEC) f.vy = 0; break;
    }
    if (p.solid && f.y < p.y - .06 && f.y + H > p.b && f.x + hw > p.x0 && f.x - hw < p.x1) {
      if (ox + hw <= p.x0 + .35) { f.x = p.x0 - hw; bump(G, f, i, -1); } else if (ox - hw >= p.x1 - .35) { f.x = p.x1 + hw; bump(G, f, i, 1); }
      else if (oy + H <= p.b + .5) { f.y = p.b - H; if (f.vy > 0) f.vy = 0; if (f.ky > 0) f.ky *= -.4; } else f.x = f.x < (p.x0 + p.x1) / 2 ? p.x0 - hw : p.x1 + hw;
    }
  }
  // rattrape le bord tout seul
  if (f.gr < 0 && f.sn <= 0 && f.fz <= 0 && f.lcd <= 0 && vy < 3 && !(f.pb & 8) && (f.st === ST.FREE || f.st === ST.CHARGE || (f.st === ST.ATK && f.mt > .25 && f.mv !== 7))) for (const p of G.pl) {
    if (!p.solid) continue; const l = f.x < p.x0, dx = l ? p.x0 - f.x : f.x - p.x1; if (dx < 0 || dx > .62 + .3 * s || f.y > p.y - .1 || f.y < p.y - 1.75 * s) continue;
    if ((l && f.pb & 1 && !(f.pb & 2)) || (!l && f.pb & 2 && !(f.pb & 1))) continue;
    f.st = ST.LEDGE; f.mt = 0; f.kx = f.x; f.ky = f.y; f.dx = l ? p.x0 + .55 : p.x1 - .55; f.dy = p.y; f.fa = l ? 1 : -1; f.inv = Math.max(f.inv, .34); f.lcd = .55; f.jl = f.m.jumps; f.dl = f.m.dashes; f.sg = 0; f.ch = 0; ev(G, 'ledge', i, f.x, f.y); break;
  }
  if (f.gr >= 0 && f.st === ST.ATK && f.mv === 7) return;
  out(G, f, i);
}
function bump(G, f, i, s) { if (f.sn > 0 && Math.abs(f.kx) > 6) { f.kx = Math.abs(f.kx) * .55 * s; ev(G, 'thud', i, f.x, cy(f), 9); } else if (f.kx * s < 0) f.kx = 0; if (f.vx * s < 0) f.vx = 0; }
function out(G, f, i) {
  if (f.al !== 1) return; if (f.sn > 0) f.sf = Math.max(f.sf, Math.abs(f.x - f.fx));
  const side = Math.abs(f.x) > BX, top = f.y > TOP && (f.sn > 0 || f.ky > 4), bot = f.y < BOT; if (!side && !top && !bot) { if (f.y > TOP) { f.y = TOP; f.vy = Math.min(0, f.vy); } return; }
  if (G.ph === PH.END) { f.x = clamp(f.x, -BX, BX); if (bot) { f.y = 5; f.x = 0; f.vy = 0; f.kx = f.ky = 0; } return; }
  // la pince repêche celui qui tombe : toujours s'il est encore peu soldé, puis une fois par manche. Pour éjecter, il faut solder puis cogner
  const cheap = bot && f.p < TUNE.safe; if (f.sn <= 0 && (cheap || (f.cl && (bot || f.lt > 2)))) {
    if (!cheap) f.cl = 0; f.sc++; f.fz = 0; f.p += 12; f.st = ST.CLAW; f.mt = 0; f.x = clamp(f.x, -BX + 1, BX - 1); f.kx = f.x; f.ky = f.y; f.dx = G.ar === 3 ? (f.x < 0 ? -4.5 : 4.5) : 0; f.dy = 4.6; f.sn = 0; f.ch = 0; f.inv = 1; f.jl = f.m.jumps; f.dl = f.m.dashes; ev(G, 'claw', i, f.x, f.y); return;
  }
  const by = f.lb >= 0 && f.lt < 7 ? f.lb : -1;
  if (f.rv > 0) { f.rv--; Object.assign(f, { x: 0, y: 8, vx: 0, vy: 0, kx: 0, ky: 0, sn: 0, st: 0, inv: 2, p: f.p * .5, bu: 0, fz: 0, lb: -1, lt: 99 }); if (G.ar === 3) f.x = 5; ev(G, 'back', i, f.x, f.y); return; }
  f.al = 0; f.st = 0; f.bu = 0; f.fz = 0; f.sn = 0; f.hs = 0; f.pk = -1; f.lcd = 0; f.t1 = 0; ev(G, 'ko', i, clamp(f.x, -BX, BX), clamp(f.y, BOT, TOP), side ? (f.x > 0 ? 1 : 3) : top ? 2 : 0, by);
  if (by >= 0) G.P[by].sk++; if (G.ph === PH.WARM) f.lt = 0;
}

// ----- coups qui portent, chocs, duels -----
function melee(G) {
  const H = []; // zones de frappe actives
  G.P.forEach((f, i) => {
    if (!f.al || f.st !== ST.ATK || f.hs > 0 || f.sn > 0) return; const M = MV[f.mv]; if (f.mt < M.su || f.mt > M.su + M.ac) return; const s = f.m.size, rc = f.m.reach;
    H.push({ f, i, M, x: f.x + f.fa * M.hx * s * rc, y: f.y + M.hy * s * (f.mv === 3 || f.mv === 6 ? rc : 1), r: M.r * s * f.m.hr });
    if ((f.mv === 3 || f.mv === 6) && f.mt < M.su + M.ac * .6) H.push({ f, i, M, x: f.x + f.fa * .72 * s * rc, y: f.y + .7 * s, r: .5 * s * f.m.hr }); // le coup vers le haut part du ventre
  });
  // deux coups qui se croisent : choc, et parfois un duel
  for (let a = 0; a < H.length; a++) for (let b = a + 1; b < H.length; b++) {
    const p = H[a], q = H[b]; if (p.f.mv === 7 || q.f.mv === 7 || p.f.fa === q.f.fa || p.f.ht & 1 << q.i || q.f.ht & 1 << p.i || Math.hypot(p.x - q.x, p.y - q.y) > (p.r + q.r) * .82) continue;
    p.f.ht |= 1 << q.i; q.f.ht |= 1 << p.i; const x = (p.x + q.x) / 2, y = (p.y + q.y) / 2;
    if (!G.dl && G.ph === PH.FIGHT && G.rt > 5 && p.f.p > 25 && q.f.p > 25 && p.f.gr >= 0 && q.f.gr >= 0) { G.dl = 1; G.dt = 1.7; for (const [u, w] of [[p, q], [q, p]]) { u.f.st = ST.DUEL; u.f.mt = 0; u.f.dn = 0; u.f.du = w.i; u.f.inv = 0; u.f.vx = u.f.vy = u.f.kx = u.f.ky = 0; u.f.dx = x - u.f.fa * 1.05 * (1 + (u.f.m.size - 1) * .5); } ev(G, 'duel', p.i, x, y, 0, q.i); }
    else { for (const u of [p, q]) { u.f.hs = .11; u.f.kx = -u.f.fa * 8; u.f.st = ST.FREE; u.f.lg = .1; } ev(G, 'clash', p.i, x, y, 0, q.i); }
  }
  const L = [];
  for (const h of H) { if (h.f.st !== ST.ATK) continue; for (const v of foes(G, h.i)) { const vi = G.P.indexOf(v); if (!(h.f.ht & 1 << vi) && touch(v, h.x, h.y, h.r)) L.push([h, v, vi]); } }
  for (const [h, v, vi] of L) {
    const f = h.f, M = h.M; if (f.ht & 1 << vi) continue; f.ht |= 1 << vi; let an = M.an, dir = f.fa; if (f.mv === 5 || f.mv === 7) dir = Math.sign(v.x - f.x) || f.fa;
    const r = strike(G, f, v, { d: M.d, b: M.b, g: M.g, sn: M.sn, ux: Math.cos(an * RAD) * dir, uy: Math.sin(an * RAD), x: (h.x + v.x) / 2, y: (h.y + cy(v)) / 2 });
    if (r && f.mv === 7) { f.st = ST.FREE; f.vy = 12.5; f.gr = -1; f.jl = Math.max(f.jl, 1); f.dl = Math.max(f.dl, 1); f.jc = 0; } // rebond après un plongeon réussi
  }
  // semelles à ressort
  G.P.forEach((f, i) => { if (f.al && f.m.stomp && f.vy < -1.5 && f.gr < 0 && f.sn <= 0 && f.hs <= 0) for (const v of foes(G, i)) if (v.inv <= 0 && Math.abs(v.x - f.x) < .62 * (f.m.size + v.m.size) * .75 && f.y > v.y + .8 * v.m.size && f.y < v.y + 1.7 * v.m.size) { strike(G, f, v, { d: 6.5, b: 7.6, g: 10, ux: .1 * f.fa, uy: -1 }); f.vy = 15; f.jl = f.m.jumps; f.dl = f.m.dashes; if (f.st === ST.ATK) f.st = ST.FREE; ev(G, 'stomp', i, v.x, v.y + 1.4 * v.m.size); break; } });
  // les corps se repoussent un peu
  for (let a = 0; a < G.P.length; a++) for (let b = a + 1; b < G.P.length; b++) { const p = G.P[a], q = G.P[b]; if (!p.al || !q.al || p.gr < 0 || q.gr < 0 || p.st === ST.DASH || q.st === ST.DASH || Math.abs(p.y - q.y) > 1) continue; const dx = q.x - p.x, m = .42 * (p.m.size + q.m.size); if (Math.abs(dx) < m) { const s = (dx >= 0 ? 1 : -1) * (m - Math.abs(dx)) * .12; if (p.st !== ST.DUEL) p.x -= s; if (q.st !== ST.DUEL) q.x += s; } }
}
function duel(G, dt) {
  if (G.dt <= 0) return; G.dt -= dt; const D = G.P.filter(f => f.st === ST.DUEL); for (const f of D) { f.x += (f.dx - f.x) * Math.min(1, dt * 14); f.mt += dt; }
  if (D.length < 2) { D.forEach(f => f.st = ST.FREE); G.dt = 0; return; } if (G.dt > 0) return;
  const [a, b] = D, n = a.dn - b.dn; a.st = b.st = ST.FREE; a.hs = b.hs = 0;
  if (Math.abs(n) <= 1) { for (const f of D) { f.kx = -f.fa * 12; f.ky = 6; f.gr = -1; f.sn = .3; f.p += 4; } ev(G, 'clash', G.P.indexOf(a), (a.x + b.x) / 2, cy(a), 1, G.P.indexOf(b)); }
  else { const w = n > 0 ? a : b, l = n > 0 ? b : a; l.inv = 0; w.inv = .3; w.vx = 0; ev(G, 'duelw', G.P.indexOf(w), l.x, cy(l), 0, G.P.indexOf(l)); strike(G, w, l, { d: 14, b: 12, g: 17, ux: Math.cos(.7) * w.fa, uy: Math.sin(.7) }); }
}

// ----- projectiles : 0 patate, 1 tarte, 2 rondelle, 3 pop-corn, 4 colis du drone, 5 chariot, 6 carton, 7 nuage, 9 copie -----
function shots(G, dt) {
  for (const s of G.Q) {
    const o = G.P[s.o]; if (!o) { s.t = 99; continue; } s.t += dt; const q = s.q;
    if (s.k === 9) { // la copie bas de gamme rejoue le coup, un peu plus tard
      if (s.t > .34 && s.s < 0) { s.s = 1; const M = MV[s.vy], z = o.m.size; ev(G, 'copy', s.o, s.x, s.y + .8, s.vy, s.vx); for (const v of foes(G, s.o)) if (touch(v, s.x + s.vx * M.hx * z * o.m.reach, s.y + M.hy * z, M.r * z * o.m.hr)) strike(G, o, v, { d: M.d * .8, b: M.b, g: M.g * .8, sn: M.sn, ux: Math.cos(M.an * RAD) * s.vx, uy: Math.sin(M.an * RAD), pj: 1 }); } if (s.t > .55) s.t = 99; continue;
    }
    if (s.k === 0 && s.s >= 0) { // collée à quelqu'un : se refile par contact
      const v = G.P[s.s]; if (!v || !v.al) { s.s = -1; s.vx = 0; s.vy = 3; continue; } s.x = v.x; s.y = v.y + 1.55 * v.m.size; s.n = Math.max(0, s.n - dt);
      if (s.n <= 0) for (const u of G.P) if (u !== v && u.al && Math.abs(u.x - v.x) < .95 && Math.abs(u.y - v.y) < 1.2) { s.s = G.P.indexOf(u); s.n = .35; ev(G, 'pass', s.s, u.x, u.y + 1.5); break; }
      if (s.t > 1.35) { ev(G, 'fuse', s.s, s.x, s.y); const w = G.P[s.s]; s.t = 99; boom(G, o, s.x, s.y - .6, 1.55 + .5 * q, 11 + 7 * q, 9.6 + 2.6 * q, 17 + 6 * q, { self: w === o }); } continue;
    }
    const g = [24, 10, 0, 22, 0, 0, 30, 0][s.k] || 0; s.vy -= g * dt; const ox = s.x, oy = s.y;
    if (s.k === 2) { // rondelle : part, ralentit, revient dans la main
      if (s.s < 0 && s.t > .3 + .06 * q) { s.s = 1; s.h = 1 << s.o; } if (s.s > 0) { const dx = o.x - s.x, dy = cy(o) - s.y, l = Math.hypot(dx, dy) || 1, sp = 17 + 3 * q, k = Math.min(1, dt * 9); s.vx += (dx / l * sp - s.vx) * k; s.vy += (dy / l * sp - s.vy) * k; if (l < .8 && o.al) { s.t = 99; ev(G, 'catch', s.o, s.x, s.y); continue; } }
    }
    s.x += s.vx * dt; s.y += s.vy * dt;
    if (s.k === 7) { if (s.t > 1.9) s.t = 99; for (const v of foes(G, s.o)) if (v.inv <= 0 && touch(v, s.x, s.y, s.r * .8)) { v.p += 11 * dt; v.ss += 11 * dt; o.sd += 11 * dt; v.sl = Math.max(v.sl, .25); v.lb = s.o; v.lt = Math.min(v.lt, 1); } continue; }
    // décor
    if (s.k !== 2 && s.k !== 4 && s.k !== 5) for (const p of G.pl) if (s.vy < 0 && oy >= p.y - .05 && s.y - s.r < p.y && s.y > p.y - 1.2 && s.x > p.x0 && s.x < p.x1) {
      if (s.k === 0) { s.y = p.y + s.r; s.vy = -s.vy * .52; s.vx *= .74; if (Math.abs(s.vy) > 2) ev(G, 'tick', s.o, s.x, s.y); } else if (s.k === 3) { s.y = p.y + s.r; s.vy = -s.vy * .5; s.n++; if (s.n > 2) s.t = 99; }
      else { if (s.k === 6) boom(G, o, s.x, p.y + .3, 1.2, 5, 8, 7, { gnd: 1, k: 'quake', aux: 1 }); else ev(G, 'splat', s.o, s.x, p.y, 1); s.t = 99; } break;
    }
    if (s.t === 99) continue;
    if (s.k === 0 && s.t > 1.9) { s.t = 99; boom(G, o, s.x, s.y, 1.45 + .5 * q, 11 + 7 * q, 9.6 + 2.6 * q, 17 + 6 * q); continue; }
    for (const v of foes(G, s.o)) { const vi = G.P.indexOf(v); if (s.h & 1 << vi || !touch(v, s.x, s.y, s.r)) continue;
      if (s.k === 0) { if (v.inv > 0) { strike(G, o, v, { d: 0, b: 0, g: 0, ux: 0, uy: 1, pj: 1 }); continue; } s.s = vi; s.n = .35; s.t = Math.max(s.t, .55 - .1 * q); v.p += 2; ev(G, 'stick', vi, v.x, v.y + 1.5, 0, s.o); break; }
      s.h |= 1 << vi; const dir = Math.sign(s.vx) || 1;
      const h = s.k === 1 ? { d: 10 + 7 * q, b: 8 + 2.4 * q, g: 15 + 6 * q, ux: .78 * dir, uy: .62 } : s.k === 2 ? { d: 7.5 + 4 * q, b: 7.8 + 2 * q, g: 14 + 5 * q, ux: .72 * dir, uy: .69 } : s.k === 3 ? { d: 1.6, b: 4.2, g: 3, ux: .6 * dir, uy: .8, aux: 1, sn: .11 } : s.k === 4 ? { d: 3.4, b: 4.4, g: 4, ux: .8 * dir, uy: .6, aux: 1, sn: .16 } : s.k === 5 ? { d: 9, b: 10.5, g: 11, ux: .6 * dir, uy: .8, aux: 1 } : { d: 8, b: 8, g: 9, ux: v.x > s.x ? .5 : -.5, uy: .85, aux: 1 };
      const res = strike(G, o, v, { ...h, pj: 1, x: s.x, y: s.y }); if (!res) { if (s.k !== 2 && s.k !== 5) s.h &= ~(1 << vi); continue; }
      if (s.k === 1) { v.sl = 1.5; ev(G, 'splat', s.o, s.x, s.y, 0, vi); } if (s.k !== 2 && s.k !== 5) { s.t = 99; break; }
    }
    if (Math.abs(s.x) > BX + 2 || s.y < BOT - 1 || s.t > 4) s.t = 99;
  }
  G.Q = G.Q.filter(s => s.t < 99);
}

// ----- échantillons gratuits -----
function samples(G, dt) {
  if (G.ph === PH.FIGHT && (G.it -= dt) <= 0 && G.I.length < 2) { // tombe plutôt près de celui qui souffre le plus
    G.it = 7.5 + rnd(G) * 4; const L = G.P.filter(f => f.al).sort((a, b) => b.p + 25 * (G.tg - b.w) - a.p - 25 * (G.tg - a.w)), f = L[0], near = f && rnd(G) < .62, P = G.pl.filter(p => p.solid), p = P[Math.floor(rnd(G) * P.length)];
    let x = near ? clamp(f.x + (rnd(G) - .5) * 5, -7, 7) : p.x0 + 1 + rnd(G) * (p.x1 - p.x0 - 2); if (under(G, x) < -9) x = (p.x0 + p.x1) / 2; G.I.push({ i: G.nx++, k: Math.floor(rnd(G) * ITEMS.length), x, y: 11.5, vy: -3.4, t: 0, g: 0 });
  }
  for (const s of G.I) {
    s.t += dt; if (!s.g) { const oy = s.y; s.y += s.vy * dt; for (const p of G.pl) if (oy - .4 >= p.y - .1 && s.y - .4 <= p.y && s.x > p.x0 && s.x < p.x1) { s.y = p.y + .4; s.g = 1; } if (s.y < BOT) s.t = 99; } else { const p = G.pl.find(p => s.x > p.x0 && s.x < p.x1 && Math.abs(s.y - .4 - p.y) < .5); if (p) s.y = p.y + .4; }
    if (s.t > 13) s.t = 99;
    G.P.forEach((f, i) => { if (s.t === 99 || !f.al || f.sn > 0 || f.st === ST.CLAW || Math.abs(f.x - s.x) > .85 * f.m.size + .15 || s.y < f.y - .5 || s.y > f.y + 1.9 * f.m.size) return; s.t = 99; ev(G, 'get', i, s.x, s.y, s.k); if (s.k < 3) { f.bf = s.k; f.bt = 7; f.m = mods(f); } else if (s.k === 3) f.hr = 1; else if (s.k === 4) f.p = Math.max(0, f.p - 40); else f.sh = 1; });
  }
  G.I = G.I.filter(s => s.t < 99);
}

// ----- un pas de jeu : inp[i] = touches du combattant i -----
export function step(G, inp) {
  G.f++; G.ev = []; const dt = G.slow > 0 ? DT * .2 : DT; if (G.slow > 0) G.slow -= DT; G.pt += DT;
  // codes d'interface : 1-3 choix de promo, 8-13 changement de combattant, 16-19 émotes
  const X = G.P.map((f, i) => { const b = inp[i] | 0, x = b >> 8, was = f.px; f.px = x; if (!x || x === was) return 0; if (x >= 8 && x < 8 + CHARS.length) { f.nc = x - 8; if (G.ph === PH.WARM) { f.c = f.nc; f.m = mods(f); } } if (x >= 16 && x < 21) { f.em = x - 16; f.et = 2; ev(G, 'emote', i, f.x, f.y, f.em); } return x; });
  if (G.ph === PH.PICK) return picking(G, inp, X); if (G.ph === PH.PODIUM) return podium(G, inp, X);
  G.t += dt; G.pl = plats(G.ar, G.t); if (G.ph === PH.FIGHT) G.rt += dt;
  const A = ARENAS[G.ar]; if (A.bump && G.ph !== PH.INTRO && Math.floor(G.t / A.bump) !== Math.floor((G.t - dt) / A.bump) && G.t > 2) { ev(G, 'bumpy', -1, 0, 0); for (const f of G.P) if (f.al && f.gr >= 0 && f.st !== ST.DUEL) { f.gr = -1; f.vy = 9; } }
  const lock = G.ph === PH.INTRO;
  G.P.forEach((f, i) => { if (f.al) tick(G, f, i, lock ? 0 : (inp[i] | 0) & 127, dt); else { f.pb = (inp[i] | 0) & 127; if (G.ph === PH.WARM && (f.lt += dt) > 1) { const c = f.k; place(G, f, i, G.P.length); f.k = c; f.inv = 1; f.y = 8; } } });
  melee(G); duel(G, dt); shots(G, dt); samples(G, dt);
  if (G.ph === PH.INTRO && G.pt > 1.5) { G.ph = PH.FIGHT; G.pt = 0; for (const f of G.P) if (f.m.vip) f.inv = 6; }
  if (G.ph === PH.FIGHT) {
    const L = G.P.filter(f => f.al); if (L.length <= 1) { G.ph = PH.END; G.pt = 0; G.win = L.length ? G.P.indexOf(L[0]) : -1; if (L[0]) { L[0].w++; if (L[0].w >= G.tg) G.mw = G.win; } G.nar = nextArena(G); }
  }
  if (G.ph === PH.END && G.pt > (G.mw >= 0 ? 2.6 : 2)) { G.pt = 0; G.Q = []; G.I = []; G.slow = 0; if (G.mw >= 0) { G.ph = PH.PODIUM; serie(G); } else { G.ph = PH.PICK; G.dt = 0; deal(G); } }
}
// Après chaque match, le vainqueur prend du handicap et les autres en perdent : au bout de quelques matchs, tout le monde a sa chance.
function serie(G) {
  const h = G.solo ? 0 : TUNE.serie; for (const f of G.P) { f.rdy = 0; if (f === G.P[G.mw]) { f.sw++; f.hd += h; } else f.hd -= h; }
  const m = Math.min(...G.P.map(f => f.hd)); for (const f of G.P) f.hd = clamp(f.hd - m, 0, TUNE.cap);
}
export const PICKT = 15;
function picking(G, inp, X) {
  let all = true;
  G.P.forEach((f, i) => {
    const b = (inp[i] | 0) & 127, e = b & ~f.pb; f.pb = b; if (f.h0 < 0 || f.pk >= 0) return; const n = f.h2 >= 0 ? 3 : f.h1 >= 0 ? 2 : 1;
    if (G.pt > .5) { if (e & 1) f.cu = (f.cu + n - 1) % n; if (e & 2) f.cu = (f.cu + 1) % n; if (X[i] > 0 && X[i] <= n) { f.cu = X[i] - 1; f.pk = f.cu; } else if (e & (16 | 32) && G.pt > .7) f.pk = f.cu; }
    if (G.pt > PICKT) f.pk = f.cu; if (f.pk < 0) { all = false; return; } const c = [f.h0, f.h1, f.h2][f.pk]; give(G, f, c); ev(G, 'pick', i, 0, 0, c); if (--f.np > 0) { f.pk = -1; f.cu = 1; hand(G, f, i); G.pt = Math.min(G.pt, .3); all = false; return; } G.pt = Math.min(G.pt, PICKT - 1);
  });
  if (all && (G.dt += DT) > 1.2) startRound(G); // laisse le temps de voir le choix
}
function podium(G, inp, X) {
  let go = G.pt > 1.2; G.P.forEach((f, i) => { const b = (inp[i] | 0) & 127, e = b & ~f.pb; f.pb = b; if (G.pt > 1.2 && (X[i] === 1 || (e & (16 | 32) && G.pt > 2.2) || f.bot)) f.rdy = 1; if (!f.rdy) go = false; });
  if (go) startMatch(G);
}
