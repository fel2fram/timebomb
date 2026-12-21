// Revue d'incidents — règles et bots.
// Logique pure : aucune dépendance au DOM ni au réseau, testable sous Node.
//
// Mécanique : jeu de déduction à rôles cachés (« bombe à désamorcer »).
//   équipe Fiabilité (bleue)  = doit faire valider tous les correctifs ;
//   équipe Chaos (rouge)      = veut faire inspecter le P0 ou tenir 4 sprints.
//   correctif = câble de désamorçage, sans impact = câble neutre, P0 = la bombe,
//   relecteur = la pince, sprint = manche, stand-up = annonce de début de manche.
//
// Les sièges sont fixés au lancement (au moins 4). Un siège est tenu par un humain
// ou par la « réponse automatique » (bot). Un départ laisse le siège au bot, une
// arrivée reprend un siège tenu par un bot : la donne n'est jamais cassée.

export const CFG = {
  minSeats: 4,
  rounds: 4,
  declareMs: 60000, // SLA du stand-up
  turnMs: 60000, // SLA du relecteur
  botMin: 1200,
  botMax: 3000,
  revealMs: 2600,
  sprintMs: 3500,
  awayFreeMs: 20000, // délai avant qu'un nouvel arrivant puisse reprendre le siège d'un absent
  logMax: 80,
};

// Réglages des bots (équilibrés par simulation : Fiabilité gagne ~35-55 % entre bots).
export const BOT = { redShot: 0, trust: 0.9, p0Fear: 2.4, susW: 0.5, noise: 0.02, redInflate: 0, redClaimP0: 0.35, zW: 0.25 };

export const EMOJIS = ['👍', '👎', '👀', '🤔', '😬', '😂', '🙏', '🔥'];

// Étiquettes qu'un intervenant pose sur un collègue (une par auteur et par cible).
export const LABELS = { ok: 'Fiable', check: 'À vérifier', sus: 'Suspect' };

export const CARD = { fix: 'Correctif validé', none: 'Sans impact', p0: 'P0 déclenché' };

const BOTS = [
  'C. Martin', 'L. Bernard', 'S. Petit', 'J. Durand', 'M. Leroy', 'A. Moreau',
  'N. Simon', 'T. Laurent', 'É. Michel', 'R. Garcia', 'P. Roux', 'I. Fournier',
  'V. Girard', 'D. Bonnet', 'H. Dupont', 'K. Lambert', 'O. Fontaine', 'B. Chevalier',
];

const TITLES = [
  'Latence élevée sur l’API de facturation',
  'Erreurs 502 intermittentes sur le portail client',
  'Dérive de synchronisation des stocks',
  'Échecs de connexion SSO sur l’intranet',
  'Saturation de la file de messages des commandes',
  'Exports comptables incomplets',
  'Temps de réponse dégradé du moteur de recherche',
  'Certificats expirés sur l’environnement de recette',
  'Doublons dans le référentiel clients',
  'Rejets de paiements par la passerelle bancaire',
];

// ---------- utilitaires ----------

export function shuffle(a, rnd = Math.random) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function between(rnd, a, b) {
  return a + Math.floor(rnd() * (b - a + 1));
}

function hash(s) {
  let h = 2166136261;
  for (const ch of String(s)) {
    h ^= ch.codePointAt(0);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function count(list, c) {
  let n = 0;
  for (const x of list) if (x.c === c) n++;
  return n;
}

export function cleanName(s) {
  return String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim().slice(0, 24);
}

// Répartition des affectations. Pour n % 3 === 1, une carte de plus est mélangée puis
// écartée (comme à 4 et 7 joueurs dans le jeu d'origine) : le nombre de Chaos reste incertain.
export function rolesFor(n) {
  const red = Math.ceil(n / 3);
  return { blue: n - red + (n % 3 === 1 ? 1 : 0), red };
}

export function inGame(S) {
  return !!S && (S.phase === 'declare' || S.phase === 'cut' || S.phase === 'reveal' || S.phase === 'sprint');
}

function G_inPlay(S) {
  return inGame(S) || S.phase === 'end';
}

export function isAuto(s) {
  return !s.cid || s.away != null;
}

export function seatName(S, s) {
  return s.cid ? S.names[s.cid] || 'Invité' : s.bot;
}

export function declText(dc) {
  return `${dc.d} correctif${dc.d > 1 ? 's' : ''}${dc.p ? ' · P0 signalé' : ''}`;
}

export function comp(hand) {
  return { fix: count(hand, 'fix'), none: count(hand, 'none'), p0: hand.some((x) => x.c === 'p0') };
}

function log(S, now, text, k = 'info') {
  S.log.push({ at: now, k, text });
  if (S.log.length > CFG.logMax) S.log.splice(0, S.log.length - CFG.logMax);
}

function ticketIds(n, rnd) {
  const lo = n <= 600 ? 100 : 1000;
  const span = n <= 600 ? 900 : 9000;
  const set = new Set();
  while (set.size < n) set.add(String(lo + Math.floor(rnd() * span)));
  return [...set];
}

// ---------- salle ----------

export function lobby(room, now) {
  return {
    v: 1, room, stamp: 0, now, hostPid: null, full: true,
    peers: [], names: {},
    phase: 'lobby', gameNo: 0, inc: 4000 + (hash(room) % 5000), title: '',
    seats: [], hist: [], round: 0, cuts: 0, fixes: 0, pliers: -1,
    deadline: 0, phaseEnd: 0, winner: null, why: null, last: null, seq: 0,
    log: [],
  };
}

export function peerJoin(S, p, now) {
  const name = cleanName(p.name);
  let e = S.peers.find((x) => x.cid === p.cid);
  if (e) {
    e.pid = p.pid;
    e.vis = !!p.vis;
    delete e.pend;
  } else {
    e = { pid: p.pid, cid: p.cid, vis: !!p.vis, since: now };
    S.peers.push(e);
  }
  if (name) S.names[p.cid] = name;
  e.name = S.names[p.cid] || 'Invité';
  claimSeat(S, p.cid, now);
}

export function peerLeave(S, cid, now) {
  const n = S.peers.length;
  S.peers = S.peers.filter((x) => x.cid !== cid);
  let ch = S.peers.length !== n;
  const s = S.seats.find((x) => x.cid === cid);
  if (s && s.away == null && inGame(S)) {
    s.away = now;
    s.botAt = null;
    log(S, now, `${seatName(S, s)} est hors ligne — réponse automatique activée`, 'away');
    ch = true;
  }
  return ch;
}

export function peerVis(S, cid, v) {
  const e = S.peers.find((x) => x.cid === cid);
  if (e) e.vis = !!v;
}

// Après une reprise d'hôte, les autres pairs ont un délai de grâce pour se reconnecter.
export function expirePend(S, now, grace) {
  let ch = false;
  for (const p of [...S.peers]) {
    if (p.pend && now - p.pend > grace) {
      peerLeave(S, p.cid, now);
      ch = true;
    }
  }
  return ch;
}

// Ordre de reprise de l'hôte : d'abord les pages visibles, par ancienneté.
export function succession(S) {
  const o = S.peers.filter((p) => p.pid !== S.hostPid);
  const ok = (p) => p.vis && !p.pend;
  return [...o.filter(ok), ...o.filter((p) => !ok(p))].map((p) => p.pid);
}

function claimSeat(S, cid, now) {
  if (!inGame(S)) return false;
  const own = S.seats.find((s) => s.cid === cid);
  if (own) {
    if (own.away != null) {
      own.away = null;
      own.botAt = null;
      log(S, now, `${seatName(S, own)} est de retour`, 'back');
      return true;
    }
    return false;
  }
  let s = S.seats.find((x) => !x.cid);
  if (!s) {
    s = S.seats
      .filter((x) => x.away != null && now - x.away > CFG.awayFreeMs)
      .sort((a, b) => a.away - b.away)[0];
  }
  if (!s) return false;
  const prev = seatName(S, s);
  s.cid = cid;
  s.away = null;
  s.botAt = null;
  log(S, now, `${seatName(S, s)} reprend le poste de ${prev}`, 'join');
  return true;
}

// ---------- partie ----------

export function startGame(S, now, rnd = Math.random) {
  const cids = [...new Set(S.peers.map((p) => p.cid))];
  const n = Math.max(CFG.minSeats, cids.length);
  const { blue, red } = rolesFor(n);
  const roles = shuffle([...Array(blue).fill('blue'), ...Array(red).fill('red')], rnd).slice(0, n);
  const bots = shuffle(BOTS.slice(), rnd);
  S.gameNo++;
  S.inc = 4000 + ((hash(S.room) + S.gameNo * 37) % 5000);
  S.title = TITLES[(hash(S.room) + S.gameNo) % TITLES.length];
  S.seats = roles.map((role, i) => ({
    id: i,
    cid: cids[i] || null,
    bot: bots[i % bots.length] + (i >= bots.length ? ` ${Math.floor(i / bots.length) + 1}` : ''),
    role, hand: [], decl: null, rev: [], dh: [], away: null, botAt: null,
  }));
  S.round = 0;
  S.fixes = 0;
  S.cuts = 0;
  S.hist = [];
  S.labels = [];
  S.winner = null;
  S.why = null;
  S.last = null;
  S.pliers = Math.floor(rnd() * n);
  S.log = [];
  const auto = n - cids.length;
  log(S, now, `Incident INC-${S.inc} ouvert — ${n} intervenants${auto ? `, dont ${auto} en réponse automatique` : ''}`, 'open');
  const deck = [...Array(n).fill('fix'), 'p0', ...Array(4 * n - 1).fill('none')];
  startRound(S, deck, now, rnd);
}

function startRound(S, cards, now, rnd) {
  S.round++;
  const k = 6 - S.round;
  shuffle(cards, rnd);
  const ids = ticketIds(cards.length, rnd);
  let j = 0;
  for (const s of S.seats) {
    s.hand = cards.splice(0, k).map((c) => ({ i: ids[j++], c }));
    s.decl = null;
    s.botAt = null;
  }
  S.cuts = 0;
  S.phase = 'declare';
  S.deadline = now + CFG.declareMs;
  S.span = CFG.declareMs;
  S.last = null;
  log(S, now, `Sprint ${S.round} ouvert — ${k} tickets par intervenant, ${S.seats.length} revues prévues`, 'sprint');
}

export function declare(S, i, d, p, now, auto = false) {
  const s = S.seats[i];
  if (S.phase !== 'declare' || !s || s.decl) return false;
  const h = s.hand.length;
  p = !!p && h > 0;
  d = Math.max(0, Math.min(h - (p ? 1 : 0), Math.floor(Number(d) || 0)));
  s.decl = { d, p };
  s.dh.push({ r: S.round, d, p, h });
  s.botAt = null;
  log(S, now, `${seatName(S, s)} — stand-up : ${declText(s.decl)}${auto ? ' (réponse auto)' : ''}`, 'decl');
  if (S.seats.every((x) => x.decl)) {
    S.phase = 'cut';
    S.deadline = now + CFG.turnMs;
    S.span = CFG.turnMs;
    for (const x of S.seats) x.botAt = null;
    log(S, now, `Revue ouverte — relecteur : ${seatName(S, S.seats[S.pliers])}`, 'cut');
  }
  return true;
}

export function cut(S, i, t, tk, now, auto = false) {
  if (S.phase !== 'cut' || S.pliers !== i) return false;
  t = Number(t);
  if (!Number.isInteger(t) || t === i || !S.seats[t]) return false;
  const T = S.seats[t];
  const k = T.hand.findIndex((x) => x.i === String(tk));
  if (k < 0) return false;
  // indices publics pour la déduction : P0 signalé chez la cible, cible sans correctif annoncé
  const left = (s) => (s.decl ? Math.max(0, s.decl.d - count(s.rev.filter((x) => x.r === S.round), 'fix')) : 0);
  const pc = !!(T.decl && T.decl.p);
  const z = left(T) === 0 && S.seats.some((s, j) => j !== i && j !== t && s.hand.length && left(s) > 0);
  const [card] = T.hand.splice(k, 1);
  T.rev.push({ r: S.round, c: card.c, i: card.i });
  S.hist.push({ r: S.round, by: i, from: t, c: card.c, pc, z });
  S.cuts++;
  if (card.c === 'fix') S.fixes++;
  S.seq++;
  S.last = { by: i, from: t, card: card.c, i: card.i, seq: S.seq };
  S.pliers = t;
  S.phase = 'reveal';
  S.phaseEnd = now + CFG.revealMs;
  const n = S.seats.length;
  const tail = card.c === 'fix' ? ` (${S.fixes}/${n})` : '';
  log(S, now, `${seatName(S, S.seats[i])} a inspecté le ticket #${card.i} de ${seatName(S, T)} : ${CARD[card.c]}${tail}${auto ? ' (réponse auto)' : ''}`, card.c);
  if (card.c === 'p0') {
    S.winner = 'red';
    S.why = 'p0';
  } else if (S.fixes >= n) {
    S.winner = 'blue';
    S.why = 'fixes';
  }
  return true;
}

function afterReveal(S, now) {
  if (S.winner) return finish(S, now);
  const n = S.seats.length;
  if (S.cuts >= n) {
    if (S.round >= CFG.rounds) {
      S.winner = 'red';
      S.why = 'time';
      return finish(S, now);
    }
    const miss = n - S.fixes;
    S.phase = 'sprint';
    S.phaseEnd = now + CFG.sprintMs;
    log(S, now, `Fin du sprint ${S.round} — ${miss} correctif${miss > 1 ? 's' : ''} encore à valider, redistribution des tickets`, 'sprint');
    return;
  }
  S.phase = 'cut';
  S.deadline = now + CFG.turnMs;
  S.span = CFG.turnMs;
  S.seats[S.pliers].botAt = null;
}

function finish(S, now) {
  S.phase = 'end';
  S.phaseEnd = now;
  S.deadline = 0;
  const msg =
    S.why === 'p0' ? 'P0 déclenché — incident escaladé, victoire de l’équipe Chaos'
      : S.why === 'fixes' ? 'Tous les correctifs sont validés — incident résolu, victoire de l’équipe Fiabilité'
        : 'Sprint 4 terminé sans tous les correctifs — SLA dépassé, victoire de l’équipe Chaos';
  log(S, now, msg, S.winner === 'blue' ? 'win' : 'lose');
}

// Avance le temps : bots, SLA dépassés, transitions. Renvoie true si l'état a changé.
export function tick(S, now, rnd = Math.random) {
  if (!inGame(S)) return false;
  let ch = false;
  for (const p of S.peers) {
    if (!p.pend && !S.seats.some((s) => s.cid === p.cid) && claimSeat(S, p.cid, now)) ch = true;
  }
  if (S.phase === 'declare') {
    for (let i = 0; i < S.seats.length && S.phase === 'declare'; i++) {
      const s = S.seats[i];
      if (s.decl) continue;
      const late = now >= S.deadline;
      if (isAuto(s) || late) {
        if (!late && s.botAt == null) {
          s.botAt = now + between(rnd, CFG.botMin, CFG.botMax + 1500);
          ch = true;
        } else if (late || now >= s.botAt) {
          const b = botDeclare(S, i, rnd);
          declare(S, i, b.d, b.p, now, true);
          ch = true;
        }
      } else if (s.botAt != null) {
        s.botAt = null;
        ch = true;
      }
    }
  } else if (S.phase === 'cut') {
    const s = S.seats[S.pliers];
    if (isAuto(s)) {
      if (s.botAt == null) {
        s.botAt = now + between(rnd, CFG.botMin, CFG.botMax);
        ch = true;
      } else if (now >= s.botAt) {
        const b = botCut(S, S.pliers, rnd);
        cut(S, S.pliers, b.t, b.tk, now, true);
        ch = true;
      }
    } else {
      if (s.botAt != null) {
        s.botAt = null;
        ch = true;
      }
      if (now >= S.deadline) {
        const b = botCut(S, S.pliers, rnd);
        cut(S, S.pliers, b.t, b.tk, now, true);
        ch = true;
      }
    }
  } else if (S.phase === 'reveal') {
    if (now >= S.phaseEnd) {
      afterReveal(S, now);
      ch = true;
    }
  } else if (S.phase === 'sprint') {
    if (now >= S.phaseEnd) {
      startRound(S, S.seats.flatMap((s) => s.hand.map((x) => x.c)), now, rnd);
      ch = true;
    }
  }
  return ch;
}

// Action d'un joueur (identifié par son cid). Renvoie true si l'état a changé.
export function act(S, cid, m, now, rnd = Math.random) {
  if (!m || typeof m !== 'object') return false;
  const i = S.seats.findIndex((s) => s.cid === cid);
  switch (m.a) {
    case 'declare':
      return i >= 0 && declare(S, i, m.d, m.p, now);
    case 'cut':
      return i >= 0 && cut(S, i, m.target, m.tk, now);
    case 'start':
      if ((S.phase === 'lobby' || S.phase === 'end') && S.peers.length) {
        startGame(S, now, rnd);
        return true;
      }
      return false;
    case 'label': {
      const t = Number(m.target);
      if (!G_inPlay(S) || !Number.isInteger(t) || !S.seats[t] || i === t) return false;
      if (m.l && !LABELS[m.l]) return false;
      S.labels = (S.labels || []).filter((x) => !(x.by === cid && x.t === t));
      if (m.l) {
        S.labels.push({ by: cid, t, l: m.l });
        log(S, now, `${S.names[cid] || 'Invité'} a étiqueté ${seatName(S, S.seats[t])} : ${LABELS[m.l]}`, 'label');
      }
      return true;
    }
    case 'name': {
      const n = cleanName(m.name);
      if (!n) return false;
      S.names[cid] = n;
      const p = S.peers.find((x) => x.cid === cid);
      if (p) p.name = n;
      return true;
    }
    default:
      return false;
  }
}

// Sprints où ce que la revue a révélé contredit le stand-up du siège i.
export function gapRounds(S, i) {
  const s = S.seats[i];
  const out = [];
  for (const d of s.dh) {
    const rv = s.rev.filter((x) => x.r === d.r);
    if (count(rv, 'fix') > d.d || count(rv, 'none') > d.h - d.d - (d.p ? 1 : 0)) out.push(d.r);
  }
  return out;
}

// ---------- bots ----------

export function botDeclare(S, i, rnd = Math.random) {
  const s = S.seats[i];
  const h = s.hand.length;
  const d = count(s.hand, 'fix');
  const p = s.hand.some((x) => x.c === 'p0');
  if (s.role === 'blue') return { d, p };
  // Chaos : cacher le P0 en attirant les relecteurs, cacher ses correctifs, ou bluffer.
  const r = rnd();
  let D = d;
  let P = p;
  if (p) {
    P = rnd() < BOT.redClaimP0;
    D = Math.min(h, d + (r < BOT.redInflate ? 1 : 0));
  } else if (d > 0) {
    if (r < 0.4) D = 0;
    else if (r < 0.65) {
      P = true;
      D = Math.max(0, d - 1);
    }
  } else if (r < 0.5) {
    D = Math.min(h, 1);
  }
  if (D + (P ? 1 : 0) > h) D = h - (P ? 1 : 0);
  return { d: Math.max(0, D), p: P };
}

// Soupçon public envers le siège j : annonces contredites, ou inspection chez quelqu'un
// qui avait signalé le P0 (ce qu'un membre de Fiabilité ne fait pas).
export function suspicion(S, j) {
  let sus = gapRounds(S, j).length ? 2 : 0;
  for (const h of S.hist || []) {
    if (h.by !== j) continue;
    if (h.pc && !gapRounds(S, h.from).length) sus += 1.5;
    if (h.z) sus += BOT.zW;
  }
  return sus;
}

export function botCut(S, i, rnd = Math.random, tune = BOT) {
  const me = S.seats[i];
  const n = S.seats.length;
  const myFix = count(me.hand, 'fix');
  const myP0 = me.hand.some((x) => x.c === 'p0');
  const left = S.seats.reduce((a, s) => a + s.hand.length, 0);
  const unknown = left - me.hand.length;
  const remFix = Math.max(0, n - S.fixes - myFix);
  const remP0 = myP0 ? 0 : 1;
  const bF = unknown ? remFix / unknown : 0;
  const bP = unknown ? remP0 / unknown : 0;
  // Chaos : tente parfois le P0 signalé, sinon gaspille la revue sans se trahir.
  const shot = me.role === 'red' && rnd() < tune.redShot;
  let best = -1;
  let bestScore = -Infinity;
  S.seats.forEach((s, j) => {
    if (j === i || !s.hand.length) return;
    const h = s.hand.length;
    const sus = suspicion(S, j);
    let f = bF;
    let p = bP;
    if (s.decl && sus < 1.5) {
      const rv = s.rev.filter((x) => x.r === S.round);
      const cf = Math.max(0, s.decl.d - count(rv, 'fix')) / h;
      const cp = s.decl.p ? 1 / h : 0;
      const w = me.role === 'blue' ? tune.trust : 0.5;
      f = w * Math.min(1, cf) + (1 - w) * bF;
      p = w * Math.min(1, cp) + (1 - w) * bP;
    }
    // même un menteur avéré peut dire vrai sur le P0 : Fiabilité garde une prudence
    if (s.decl && s.decl.p && sus >= 1.5) p = Math.max(p, 0.5 / h);
    if (!remP0) p = 0;
    if (!remFix) f = 0;
    let sc;
    if (me.role === 'blue') sc = f - tune.p0Fear * p - tune.susW * Math.min(3, sus);
    else if (shot || (s.decl && s.decl.p && 1 / h >= 0.5)) sc = 1.7 * p - 0.8 * f;
    else sc = -f - (s.decl && s.decl.p ? 1 : 0) + 0.15 * Math.min(3, sus);
    sc += (rnd() - 0.5) * (me.role === 'blue' ? tune.noise : 0.12);
    if (sc > bestScore) {
      bestScore = sc;
      best = j;
    }
  });
  const T = S.seats[best];
  return { t: best, tk: T.hand[Math.floor(rnd() * T.hand.length)].i };
}


// ---------- vues et reprise ----------

// Ce qu'un joueur a le droit de voir : sa composition (pas l'ordre), son affectation,
// et tout ce qui est public. En fin de partie, tout est révélé.
export function viewFor(S, cid) {
  const v = JSON.parse(JSON.stringify(S));
  v.full = false;
  const open = S.phase === 'end';
  for (const s of v.seats) {
    const mine = cid != null && s.cid === cid;
    if (mine) s.comp = comp(s.hand);
    if (!open) {
      s.hand = s.hand.map((x) => ({ i: x.i }));
      if (!mine) s.role = null;
    }
    delete s.botAt;
  }
  return v;
}

// Convertit les heures d'un état reçu (horloge source) vers l'horloge locale.
export function rebase(S, off) {
  const f = (x) => (x ? x - off : x);
  S.deadline = f(S.deadline);
  S.phaseEnd = f(S.phaseEnd);
  for (const s of S.seats) {
    s.away = s.away != null ? s.away - off : null;
    s.botAt = null;
  }
  for (const p of S.peers) {
    p.since = f(p.since);
    if (p.pend) p.pend = f(p.pend);
  }
  for (const l of S.log) l.at = f(l.at);
}

// Reprise sans état complet (la donne secrète est perdue) : on ré-ouvre un incident.
export function restart(S, now, rnd = Math.random) {
  startGame(S, now, rnd);
  log(S, now, 'Reprise après la perte de l’hôte : l’incident a été ré-ouvert', 'info');
}

// Contrôles de cohérence (tests).
export function checkInv(S) {
  if (!inGame(S) && S.phase !== 'end') return null;
  const n = S.seats.length;
  const inHands = S.seats.reduce((a, s) => a + s.hand.length, 0);
  const revealed = S.seats.reduce((a, s) => a + s.rev.length, 0);
  if (inHands + revealed !== 5 * n) return `cartes : ${inHands}+${revealed} != ${5 * n}`;
  const fx = S.seats.reduce((a, s) => a + count(s.rev, 'fix'), 0);
  if (fx !== S.fixes) return `correctifs ${fx} != ${S.fixes}`;
  const all = S.seats.flatMap((s) => [...s.hand, ...s.rev]);
  if (count(all, 'fix') !== n || count(all, 'p0') !== 1) return 'composition du lot';
  if (S.cuts > n) return 'trop de revues';
  if (S.pliers < 0 || S.pliers >= n) return 'relecteur invalide';
  return null;
}
