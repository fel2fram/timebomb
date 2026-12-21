// Réseau pair-à-pair (PeerJS / WebRTC), sans serveur de jeu.
//
// Un des navigateurs est l'hôte : il détient l'état complet, fait jouer les bots et
// diffuse à chacun sa vue (sans les cartes ni les rôles des autres). Les nouveaux
// arrivants le trouvent grâce à une « balise » : un identifiant fixe par salle.
//
// Robustesse :
//   - l'hôte envoie aussi l'état complet à son successeur désigné (le plus ancien
//     joueur dont la page est visible) ;
//   - si l'hôte se tait, chacun suit le même ordre de succession : on retente l'hôte,
//     puis les successeurs, et celui dont c'est le tour reprend la partie ;
//   - si la page de l'hôte passe en arrière-plan, il passe la main tout de suite ;
//   - si deux hôtes coexistent (coupure, course), celui qui ne tient pas la balise
//     la sonde et le groupe le plus petit rejoint l'autre.
import * as G from './game.js?v=10';

export const PREFIX = 'f2f-rinc-';
const ALPH = 'abcdefghijkmnopqrstuvwxyz23456789';

export function rid(n = 8) {
  const b = new Uint8Array(n);
  crypto.getRandomValues(b);
  let s = '';
  for (const x of b) s += ALPH[x % ALPH.length];
  return s;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const clone = (o) => JSON.parse(JSON.stringify(o));

export class Net {
  // o : { room, cid, name, Peer, peerOpts, onState(view, off), onEmo(msg), onStatus(s), timing }
  constructor(o) {
    this.o = o;
    this.T = Object.assign(
      { tick: 200, hb: 1500, lost: 7000, connTO: 4000, claim: 5000, chb: 2500, peerLost: 9000, grace: 12000 },
      o.timing || {},
    );
    this.role = 'boot'; // 'boot' | 'client' | 'host'
    this.S = null; // hôte : état complet ; client : dernière vue reçue (complète si successeur)
    this.off = 0; // horloge de l'hôte - horloge locale
    this.rcv = 0;
    this.self = null;
    this.beacon = null;
    this.conns = new Map(); // hôte : connexion -> { pid, cid, last }
    this.host = null; // client : connexion vers l'hôte
    this.pending = new Set(); // connexions reçues pendant qu'on cherche l'hôte
    this.vis = true;
    this.busy = false;
    this.queued = null;
    this.dirty = false;
    this.lastB = 0;
    this.lastHb = 0;
    this.lastClaim = 0;
    this.claiming = false;
    this.hops = [];
    this.emoAt = new Map();
    this.stopped = false;
    this.st = null;
  }

  get bid() {
    return `${PREFIX}${this.o.room}-host`;
  }

  get pid() {
    return this.self ? this.self.id : null;
  }

  dbg(...a) {
    if (this.o.debug) this.o.debug(`[${this.o.name}|${this.role}]`, ...a);
  }

  status(s) {
    if (s !== this.st) {
      this.st = s;
      this.o.onStatus?.(s);
    }
  }

  start() {
    this.timer = setInterval(() => {
      try {
        this.loop();
      } catch (e) {
        console.error(e);
      }
    }, this.T.tick);
    this.connect();
  }

  stop() {
    this.stopped = true;
    clearInterval(this.timer);
    for (const c of this.conns.keys()) try { c.close(); } catch {}
    try { this.host?.close(); } catch {}
    try { this.beacon?.destroy(); } catch {}
    try { this.self?.destroy(); } catch {}
  }

  // ---------- pairs PeerJS ----------

  openPeer(id) {
    return new Promise((res) => {
      let p;
      try {
        p = new this.o.Peer(id, this.o.peerOpts || {});
      } catch {
        return res({ p: null, err: 'ctor' });
      }
      let done = false;
      const fin = (ok, err) => {
        if (done) return;
        done = true;
        clearTimeout(to);
        p.off('open', onOpen);
        p.off('error', onErr);
        if (!ok) try { p.destroy(); } catch {}
        res({ p: ok ? p : null, err });
      };
      const onOpen = () => fin(true);
      const onErr = (e) => fin(false, e && e.type);
      const to = setTimeout(() => fin(false, 'timeout'), this.T.connTO * 2);
      p.on('open', onOpen);
      p.on('error', onErr);
    });
  }

  waitOpen(p) {
    return new Promise((res) => {
      const f = () => {
        clearTimeout(to);
        res(true);
      };
      const to = setTimeout(() => {
        p.off('open', f);
        res(false);
      }, this.T.connTO);
      p.on('open', f);
    });
  }

  async ensureSelf() {
    for (let k = 0; !this.stopped; k++) {
      const p = this.self;
      if (p && !p.destroyed && !p.disconnected) return true;
      if (p && !p.destroyed && p.disconnected) {
        try { p.reconnect(); } catch {}
        if (await this.waitOpen(p)) return true;
      }
      try { p?.destroy(); } catch {}
      this.self = null;
      const r = await this.openPeer(`${PREFIX}${this.o.room}-${rid(8)}`);
      if (r.p) {
        this.self = r.p;
        this.wireSelf(r.p);
        return true;
      }
      this.status('offline');
      await sleep(Math.min(8000, 800 * (k + 1)));
    }
    return false;
  }

  wireSelf(p) {
    p.on('connection', (c) => this.attach(c));
    p.on('error', () => {});
    p.on('disconnected', () =>
      setTimeout(() => {
        if (this.self === p && !p.destroyed && p.disconnected) try { p.reconnect(); } catch {}
      }, 1500),
    );
  }

  async tryConnect(id) {
    if (!(await this.ensureSelf())) return null;
    const self = this.self;
    return new Promise((res) => {
      let c = null;
      let done = false;
      const fin = (ok) => {
        if (done) return;
        done = true;
        clearTimeout(to);
        self.off('error', onErr);
        if (!ok && c) try { c.close(); } catch {}
        res(ok ? c : null);
      };
      const onErr = (e) => {
        if (e && e.type === 'peer-unavailable' && String(e.message || '').endsWith(id)) fin(false);
      };
      const to = setTimeout(() => fin(false), this.T.connTO);
      self.on('error', onErr);
      try {
        c = self.connect(id, { reliable: true, serialization: 'json' });
      } catch {
        c = null;
      }
      if (!c) return fin(false);
      c.on('open', () => fin(true));
      c.on('error', () => fin(false));
      c.on('close', () => fin(false));
    });
  }

  attach(c) {
    if (c._w) return;
    c._w = true;
    c.on('data', (m) => {
      try {
        this.onData(c, m);
      } catch (e) {
        console.error(e);
      }
    });
    c.on('close', () => this.onClose(c));
    c.on('error', () => this.onClose(c));
  }

  // ---------- messages ----------

  onData(c, m) {
    if (!m || typeof m !== 'object' || this.stopped) return;
    switch (m.t) {
      case 'hello':
        return this.onHello(c, m);
      case 'probe':
        return this.onProbe(c, m);
      case 'state':
        if (c === this.host) this.recv(m.s);
        return;
      case 'emo':
        if (this.role === 'host') return this.hostEmo(c, m);
        if (c === this.host) this.o.onEmo?.(m);
        return;
      case 'migrate':
        if (c === this.host && typeof m.to === 'string') this.connect(m.to);
        return;
      case 'handoff':
        if (c === this.host) this.onHandoff(m);
        return;
      case 'dup':
        if (c === this.host) {
          this.status('dup');
          this.stop();
        }
        return;
      case 'bye':
        if (this.role === 'host') this.onBye(c);
        return;
      default:
        if (this.role === 'host') this.hostMsg(c, m);
    }
  }

  onHello(c, m) {
    if (typeof m.cid !== 'string' || !m.cid || typeof m.pid !== 'string') return;
    if (this.role === 'host') {
      if (m.cid === this.o.cid) {
        try { c.send({ t: 'dup' }); } catch {}
        return;
      }
      for (const [oc, info] of this.conns) {
        if (oc === c || info.cid !== m.cid) continue;
        this.conns.delete(oc);
        oc._closed = true;
        if (info.pid !== m.pid) try { oc.send({ t: 'dup' }); } catch {}
        setTimeout(() => { try { oc.close(); } catch {} }, 500);
      }
      this.conns.set(c, { pid: m.pid, cid: m.cid, last: Date.now() });
      G.peerJoin(this.S, { pid: m.pid, cid: m.cid, name: m.name, vis: m.vis }, Date.now());
      this.dirty = true;
      return;
    }
    // Client : renvoyer vers l'hôte, sauf si c'est notre propre hôte qui nous passe la main.
    if (this.role === 'client' && this.S && this.S.hostPid && this.S.hostPid !== m.pid) {
      try { c.send({ t: 'migrate', to: this.S.hostPid }); } catch {}
      setTimeout(() => { try { c.close(); } catch {} }, 1500);
      return;
    }
    c._hello = m;
    this.pending.add(c);
  }

  onClose(c) {
    if (c._closed) return;
    c._closed = true;
    this.pending.delete(c);
    if (this.conns.has(c)) {
      const info = this.conns.get(c);
      this.conns.delete(c);
      if (this.role === 'host') this.dropPeer(info);
      return;
    }
    if (c === this.host) {
      this.host = null;
      if (this.role === 'client') this.connect();
    }
  }

  // Un joueur ferme son onglet : son poste passe tout de suite en réponse automatique.
  onBye(c) {
    const info = this.conns.get(c);
    const p = this.S.peers.find((x) => x.pid === (info ? info.pid : c.peer));
    if (!p || p.cid === this.o.cid) return;
    for (const [oc, x] of this.conns) {
      if (x.cid === p.cid) {
        this.conns.delete(oc);
        oc._closed = true;
      }
    }
    if (G.peerLeave(this.S, p.cid, Date.now())) this.dirty = true;
  }

  dropPeer(info) {
    for (const x of this.conns.values()) if (x.cid === info.cid) return;
    if (info.cid === this.o.cid) return;
    if (G.peerLeave(this.S, info.cid, Date.now())) this.dirty = true;
  }

  hostMsg(c, m) {
    const info = this.conns.get(c);
    if (!info) return;
    info.last = Date.now();
    if (m.t === 'vis') {
      G.peerVis(this.S, info.cid, m.v);
      this.dirty = true;
    } else if (m.t === 'act') {
      if (G.act(this.S, info.cid, m, Date.now())) {
        this.dirty = true;
        this.bcast();
      }
    }
  }

  hostEmo(c, m) {
    const info = c ? this.conns.get(c) : null;
    if (info) info.last = Date.now();
    const cid = c ? info && info.cid : this.o.cid;
    if (!cid || !G.EMOJIS.includes(m.e)) return;
    const now = Date.now();
    if (now - (this.emoAt.get(cid) || 0) < 1000) return;
    this.emoAt.set(cid, now);
    const msg = { t: 'emo', cid, e: m.e };
    for (const cc of this.conns.keys()) if (cc.open) try { cc.send(msg); } catch {}
    this.o.onEmo?.(msg);
  }

  recv(s) {
    if (!s || s.v !== 1) return;
    if (this.S && this.S.hostPid === s.hostPid && s.stamp < this.S.stamp) return;
    const now = Date.now();
    this.rcv = now;
    this.off = s.now - now;
    this.S = s;
    if (this.pending.size) {
      for (const c of this.pending) try { c.send({ t: 'migrate', to: s.hostPid }); } catch {}
      this.pending.clear();
    }
    this.status('online');
    this.o.onState?.(s.full ? G.viewFor(s, this.o.cid) : s, this.off);
  }

  // ---------- rôles ----------

  // Trouve un hôte, ou le devient. Une seule recherche à la fois.
  async connect(prefer) {
    try {
      await this.connect_(prefer);
    } catch (e) {
      console.error(e);
      this.busy = false;
    }
  }

  async connect_(prefer) {
    if (this.stopped) return;
    this.lastConn = Date.now();
    if (this.busy) {
      this.queued = prefer || this.queued || 'any';
      return;
    }
    // garde-fou contre les redirections en boucle
    const t0 = Date.now();
    this.hops = this.hops.filter((t) => t0 - t < 15000);
    this.hops.push(t0);
    if (this.hops.length > 8) prefer = null;
    this.busy = true;
    try {
      for (let loop = 0; !this.stopped; loop++) {
        if (this.role === 'host') return;
        this.role = 'boot';
        this.status('connecting');
        try { this.host?.close(); } catch {}
        this.host = null;
        if (!(await this.ensureSelf())) return;
        const prev = this.S;
        const me = this.pid;
        const cands = [];
        if (typeof prefer === 'string') cands.push(prefer);
        if (prev && prev.hostPid) cands.push(prev.hostPid);
        let mine = false;
        if (prev) {
          for (const p of G.succession(prev)) {
            cands.push(p);
            if (p === me) {
              mine = true;
              break;
            }
          }
        }
        if (!mine) cands.push(this.bid);
        const seen = new Set();
        for (const id of cands) {
          if (!id || seen.has(id)) continue;
          seen.add(id);
          if (this.role === 'host' || this.stopped) return;
          if (id === me) {
            this.becomeHost(prev, prev && prev.hostPid !== me ? prev.hostPid : null);
            return;
          }
          const c = await this.tryConnect(id);
          if (c) {
            if (this.role === 'host' || this.stopped) {
              try { c.close(); } catch {}
              return;
            }
            this.asClient(c);
            return;
          }
        }
        // Personne de joignable : prendre la balise et héberger.
        const r = await this.claimBeacon();
        this.dbg('nobody reachable, beacon', r, 'tried', [...seen].join(','));
        if (r === 'ok') {
          const keep = prev && prev.full && prev.peers.some((p) => p.cid === this.o.cid);
          this.becomeHost(keep ? prev : null, keep ? prev.hostPid : null);
          return;
        }
        prefer = null;
        await sleep(600 + Math.random() * 1200);
      }
    } finally {
      this.busy = false;
      const q = this.queued;
      this.queued = null;
      if (q && !this.stopped && this.role !== 'host') {
        const target = q === 'any' ? null : q;
        const settled = this.role === 'client' && this.host && (!target || (this.S && this.S.hostPid === target));
        if (!settled) setTimeout(() => this.connect(target), 0);
      }
    }
  }

  asClient(c) {
    this.dbg('client of', c.peer);
    this.attach(c);
    this.host = c;
    this.role = 'client';
    this.rcv = Date.now();
    this.lastHb = Date.now();
    try {
      c.send({ t: 'hello', pid: this.pid, cid: this.o.cid, name: this.o.name, vis: this.vis });
    } catch {}
  }

  becomeHost(prev, drop) {
    const now = Date.now();
    this.dbg('becomeHost', prev ? `prev game ${prev.gameNo} full=${!!prev.full}` : 'fresh', 'drop', drop);
    try { this.host?.close(); } catch {}
    this.host = null;
    this.role = 'host';
    let S;
    if (prev && prev.v === 1) {
      S = clone(prev);
      const wasFull = !!S.full;
      G.rebase(S, this.off);
      const dropped = S.peers.find((p) => p.pid === drop && p.cid !== this.o.cid);
      for (const p of S.peers) if (p.cid !== this.o.cid) p.pend = now;
      if (dropped) G.peerLeave(S, dropped.cid, now);
      if (!wasFull && G.inGame(S)) G.restart(S, now);
    } else {
      S = G.lobby(this.o.room, now);
    }
    S.full = true;
    S.hostPid = this.pid;
    this.S = S;
    this.off = 0;
    G.peerJoin(S, { pid: this.pid, cid: this.o.cid, name: this.o.name, vis: this.vis }, now);
    for (const c of this.pending) if (c._hello && c.open) this.onHello(c, c._hello);
    this.pending.clear();
    this.dirty = true;
    this.lastClaim = 0;
    this.status('online');
  }

  onHandoff(m) {
    if (!m.s || m.s.v !== 1) return;
    this.dbg('handoff received to', m.to, 'game', m.s.gameNo);
    if (m.to === this.pid) {
      this.off = m.s.now - Date.now();
      this.becomeHost(m.s, m.leaving ? m.s.hostPid : null);
    } else if (typeof m.to === 'string') {
      this.connect(m.to);
    }
  }

  // Page de l'hôte masquée : passer la main au plus ancien joueur visible.
  maybeHandoff(leaving = false) {
    if (this.role !== 'host' || this.vis) return;
    const live = new Set([...this.conns.values()].map((x) => x.pid));
    const succ = this.S.peers.find((p) => p.cid !== this.o.cid && p.vis && !p.pend && live.has(p.pid));
    if (!succ) return;
    this.dbg('handoff ->', succ.name, succ.pid);
    this.S.now = Date.now();
    this.S.stamp++;
    const full = clone(this.S);
    for (const [c, info] of this.conns) {
      try { c.send(info.pid === succ.pid ? { t: 'handoff', s: full, to: succ.pid, leaving } : { t: 'migrate', to: succ.pid }); } catch {}
    }
    this.releaseBeacon();
    const old = [...this.conns.keys()];
    this.oldConns = old;
    this.conns.clear();
    for (const c of old) c._closed = true;
    this.role = 'boot';
    // l'hôte désigné est désormais le successeur : si on revient tard, on le cherche lui d'abord
    this.S.hostPid = succ.pid;
    setTimeout(() => { for (const c of old) try { c.close(); } catch {} }, 1500);
    this.connect(succ.pid);
  }

  // ---------- balise et fusion ----------

  claimBeacon() {
    return this.openPeer(this.bid).then(({ p, err }) => {
      if (!p) return err === 'unavailable-id' ? 'taken' : 'error';
      if (this.stopped || this.role === 'client') {
        try { p.destroy(); } catch {}
        return 'error';
      }
      this.beacon = p;
      p.on('connection', (c) => this.attach(c));
      p.on('error', () => {});
      const lost = () => {
        if (this.beacon === p) {
          this.beacon = null;
          try { p.destroy(); } catch {}
        }
      };
      p.on('disconnected', lost);
      p.on('close', lost);
      return 'ok';
    });
  }

  releaseBeacon() {
    const b = this.beacon;
    this.beacon = null;
    try { b?.destroy(); } catch {}
  }

  async claimLoop() {
    this.claiming = true;
    this.lastClaim = Date.now();
    try {
      const r = await this.claimBeacon();
      if (r === 'ok' && this.role !== 'host') this.releaseBeacon();
      if (r === 'taken' && this.role === 'host') await this.probe();
    } finally {
      this.claiming = false;
      this.lastClaim = Date.now();
    }
  }

  // Le groupe qui a le plus de joueurs connectés l'emporte ; à égalité, celui qui a une partie en cours.
  score() {
    const S = this.S;
    if (!S) return 0;
    return S.peers.filter((p) => !p.pend).length * 10 + (G.inGame(S) ? 5 : 0);
  }

  async probe() {
    const c = await this.tryConnect(this.bid);
    if (!c) return;
    const res = await new Promise((r) => {
      const to = setTimeout(() => r(null), this.T.connTO);
      c.on('data', (m) => {
        if (m && m.t === 'probe-res') {
          clearTimeout(to);
          r(m);
        }
      });
      try { c.send({ t: 'probe', pid: this.pid, score: this.score() }); } catch { r(null); }
    });
    setTimeout(() => { try { c.close(); } catch {} }, 300);
    if (!res || this.role !== 'host') return;
    if (res.keep === 'me' && typeof res.pid === 'string' && res.pid !== this.pid) this.migrateAll(res.pid);
  }

  onProbe(c, m) {
    this.dbg('probe from', m.pid, 'score', m.score, 'mine', this.score());
    if (this.role !== 'host') {
      try { c.send({ t: 'probe-res', keep: 'you' }); } catch {}
      this.releaseBeacon();
      return;
    }
    const mine = this.score();
    const theirs = Number(m.score) || 0;
    const iWin = mine > theirs || (mine === theirs && String(this.pid) < String(m.pid));
    try { c.send({ t: 'probe-res', keep: iWin ? 'me' : 'you', pid: this.pid }); } catch {}
    if (!iWin && typeof m.pid === 'string') setTimeout(() => this.migrateAll(m.pid), 300);
  }

  // Notre groupe rejoint un autre hôte (on abandonne notre état).
  migrateAll(to) {
    if (this.role !== 'host') return;
    this.dbg('migrateAll ->', to);
    for (const c of this.conns.keys()) try { c.send({ t: 'migrate', to }); } catch {}
    this.releaseBeacon();
    const old = [...this.conns.keys()];
    this.conns.clear();
    for (const c of old) c._closed = true;
    this.role = 'boot';
    this.S = null;
    setTimeout(() => { for (const c of old) try { c.close(); } catch {} }, 1000);
    this.connect(to);
  }

  // ---------- boucle ----------

  loop() {
    if (this.stopped) return;
    const now = Date.now();
    if (this.role === 'host') {
      const S = this.S;
      for (const [c, info] of this.conns) {
        if (now - info.last > this.T.peerLost) {
          this.conns.delete(c);
          c._closed = true;
          try { c.close(); } catch {}
          this.dropPeer(info);
        }
      }
      if (G.expirePend(S, now, this.T.grace)) this.dirty = true;
      if (G.tick(S, now)) this.dirty = true;
      if (this.dirty || now - this.lastB >= this.T.hb) this.bcast();
      if (!this.beacon && !this.claiming && now - this.lastClaim >= this.T.claim) this.claimLoop();
      if (!this.vis) this.maybeHandoff();
    } else if (this.role === 'client') {
      if (now - this.lastHb >= this.T.chb) {
        this.lastHb = now;
        try { if (this.host && this.host.open) this.host.send({ t: 'hb' }); } catch {}
      }
      if (now - this.rcv > this.T.lost) this.connect();
    } else if (!this.busy && now - (this.lastConn || 0) > 3000) {
      this.connect(); // filet de sécurité : jamais bloqué hors ligne
    }
  }

  bcast() {
    const S = this.S;
    const now = Date.now();
    S.now = now;
    S.stamp++;
    S.hostPid = this.pid;
    S.full = true;
    const backup = G.succession(S)[0];
    const views = new Map();
    let fullMsg = null;
    for (const [c, info] of this.conns) {
      if (!c.open) continue;
      let msg;
      if (info.pid === backup) msg = fullMsg || (fullMsg = { t: 'state', s: S });
      else {
        msg = views.get(info.cid);
        if (!msg) {
          msg = { t: 'state', s: G.viewFor(S, info.cid) };
          views.set(info.cid, msg);
        }
      }
      try { c.send(msg); } catch {}
    }
    this.lastB = now;
    this.dirty = false;
    this.o.onState?.(G.viewFor(S, this.o.cid), 0);
  }

  // ---------- API pour l'interface ----------

  act(a) {
    if (this.role === 'host') {
      if (G.act(this.S, this.o.cid, a, Date.now())) {
        this.dirty = true;
        this.bcast();
      }
      return true;
    }
    if (this.role === 'client' && this.host && this.host.open) {
      try {
        this.host.send(Object.assign({}, a, { t: 'act' }));
        return true;
      } catch {}
    }
    return false;
  }

  emo(e) {
    if (!G.EMOJIS.includes(e)) return;
    if (this.role === 'host') this.hostEmo(null, { e });
    else if (this.host && this.host.open) try { this.host.send({ t: 'emo', e }); } catch {}
  }

  setName(n) {
    this.o.name = n;
    this.act({ a: 'name', name: n });
  }

  // Fermeture de la page : passer la main si on héberge, et prévenir qu'on part.
  leave() {
    if (this.stopped) return;
    this.vis = false;
    if (this.role === 'host') {
      G.peerVis(this.S, this.o.cid, false);
      this.maybeHandoff(true);
    }
    const targets = new Set([this.host, ...(this.oldConns || []), ...this.conns.keys()]);
    for (const c of targets) if (c && c.open) try { c.send({ t: 'bye' }); } catch {}
  }

  setVisible(v) {
    this.vis = !!v;
    if (this.role === 'host') {
      G.peerVis(this.S, this.o.cid, this.vis);
      this.dirty = true;
      if (!this.vis) this.maybeHandoff();
    } else if (this.role === 'client' && this.host && this.host.open) {
      try { this.host.send({ t: 'vis', v: this.vis }); } catch {}
    }
    if (this.vis && this.role === 'client' && Date.now() - this.rcv > this.T.lost) this.connect();
  }
}
