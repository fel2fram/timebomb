// Transport de secours via Ably, compatible avec l'API PeerJS utilisée par net.js.
// Tout passe par HTTPS (WebSocket si possible, sinon requêtes HTTP longues) :
// fonctionne derrière les VPN qui bloquent WebSocket et WebRTC.
//
// - registre des identifiants : présence sur le canal  rinc:reg-<salle>
// - boîte aux lettres de chaque pair : canal            rinc:<id>
// - une « connexion » = un identifiant partagé par les deux bouts, ouverte par
//   un échange o (ouverture) / a (accusé), fermée par x.

class Em {
  constructor() {
    this._h = {};
  }
  on(e, f) {
    (this._h[e] ||= []).push(f);
    return this;
  }
  off(e, f) {
    const a = this._h[e];
    if (a) {
      const k = a.indexOf(f);
      if (k >= 0) a.splice(k, 1);
    }
    return this;
  }
  emit(e, ...x) {
    for (const f of [...(this._h[e] || [])]) {
      try {
        f(...x);
      } catch (err) {
        console.error(err);
      }
    }
  }
}

const rnd = () => Math.random().toString(36).slice(2, 12);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function makeAblyPeer({ Ably, key, room, clientOpts = {} }) {
  const client = new Ably.Realtime({ key, echoMessages: false, ...clientOpts });
  if (typeof window !== 'undefined') {
    client.connection.on((s) => {
      if (s.reason) window.__rincErr = `Ably ${s.current} : ${s.reason.code || ''} ${s.reason.message || ''}`;
    });
  }
  const reg = client.channels.get(`rinc:reg-${room}`);
  const out = new Map(); // canaux des destinataires, en publication seule
  const peers = new Set();

  const send = (to, data) => {
    let ch = out.get(to);
    if (!ch) {
      ch = client.channels.get(`rinc:${to}`, { modes: ['PUBLISH'] });
      out.set(to, ch);
    }
    return ch.publish('m', data).catch(() => {});
  };

  const connected = () =>
    client.connection.state === 'connected'
      ? Promise.resolve(true)
      : new Promise((res) => {
        const t = setTimeout(() => res(false), 15000);
        client.connection.once('connected', () => {
          clearTimeout(t);
          res(true);
        });
      });

  // un pair parti : fermer côté local toutes les connexions vers lui
  reg.presence.subscribe('leave', (m) => {
    for (const p of peers) for (const c of [...p.conns.values()]) if (c.peer === m.clientId) c._end(false);
  });

  // Connexion Ably perdue durablement : prévenir comme PeerJS ('disconnected').
  client.connection.on((s) => {
    if (s.current === 'suspended' || s.current === 'failed') for (const p of peers) p._lost();
  });

  class Conn extends Em {
    constructor(owner, peer, id) {
      super();
      this.owner = owner;
      this.peer = peer;
      this.cid = id;
      this.open = false;
      this.dead = false;
      owner.conns.set(id, this);
    }
    send(m) {
      if (!this.open) throw new Error('connection not open');
      send(this.peer, { k: 'd', f: this.owner.id, c: this.cid, m });
    }
    close() {
      if (this.dead) return;
      if (this.open || this._opening) send(this.peer, { k: 'x', f: this.owner.id, c: this.cid });
      this._end(false);
    }
    _end() {
      if (this.dead) return;
      this.dead = true;
      this.open = false;
      this.owner.conns.delete(this.cid);
      setTimeout(() => this.emit('close'), 0);
    }
  }

  class AblyPeer extends Em {
    constructor(id) {
      super();
      this.id = id || 'p' + rnd();
      this.open = false;
      this.destroyed = false;
      this.disconnected = false;
      this.conns = new Map();
      this.inbox = client.channels.get(`rinc:${this.id}`);
      this._onMsg = (msg) => this._recv(msg.data);
      peers.add(this);
      this._init();
    }

    async _init() {
      try {
        if (!(await connected())) return this._fail('network');
        const before = await reg.presence.get();
        if (before.some((m) => m.clientId === this.id)) return this._fail('unavailable-id');
        await this.inbox.subscribe(this._onMsg);
        const at = Date.now();
        await reg.presence.enterClient(this.id, { at });
        await sleep(400);
        // deux pages ont pu réclamer le même identifiant au même moment : la plus ancienne garde
        const same = (await reg.presence.get()).filter((m) => m.clientId === this.id);
        if (same.length > 1) {
          same.sort((a, b) => (a.data?.at || 0) - (b.data?.at || 0) || String(a.connectionId).localeCompare(String(b.connectionId)));
          if (same[0].connectionId !== client.connection.id) {
            await reg.presence.leaveClient(this.id).catch(() => {});
            return this._fail('unavailable-id');
          }
        }
        if (this.destroyed) return;
        this.open = true;
        this.emit('open', this.id);
      } catch (e) {
        window.__rincErr = `Ably : ${e && (e.code || '')} ${e && e.message ? e.message : e}`;
        this._fail('server-error');
      }
    }

    _fail(type) {
      if (this.destroyed) return;
      this.destroyed = true;
      peers.delete(this);
      try { this.inbox.unsubscribe(this._onMsg); } catch {}
      this.emit('error', { type, message: type === 'unavailable-id' ? `ID "${this.id}" is taken` : type });
    }

    _lost() {
      if (this.destroyed || this.disconnected) return;
      this.disconnected = true;
      this.open = false;
      this.emit('disconnected', this.id);
    }

    reconnect() {
      if (this.destroyed) throw new Error('destroyed');
      connected().then((ok) => {
        if (!ok || this.destroyed) return;
        this.disconnected = false;
        this.open = true;
        reg.presence.enterClient(this.id, { at: Date.now() }).catch(() => {});
        this.emit('open', this.id);
      });
    }

    connect(id) {
      if (this.destroyed || this.disconnected) {
        this.emit('error', { type: 'disconnected', message: 'Cannot connect to new Peer after disconnecting from server.' });
        return undefined;
      }
      const c = new Conn(this, id, rnd());
      c._opening = true;
      reg.presence.get().then((ms) => {
        if (c.dead) return;
        if (!ms.some((m) => m.clientId === id)) {
          c._end();
          this.emit('error', { type: 'peer-unavailable', message: `Could not connect to peer ${id}` });
          return;
        }
        send(id, { k: 'o', f: this.id, c: c.cid });
      }, () => c._end());
      return c;
    }

    _recv(d) {
      if (!d || this.destroyed || typeof d !== 'object') return;
      if (d.k === 'o') {
        const c = new Conn(this, d.f, d.c);
        this.emit('connection', c);
        send(d.f, { k: 'a', f: this.id, c: d.c });
        setTimeout(() => {
          if (c.dead) return;
          c.open = true;
          c.emit('open');
        }, 0);
        return;
      }
      const c = this.conns.get(d.c);
      if (!c || c.peer !== d.f) return;
      if (d.k === 'a' && !c.open && !c.dead) {
        c._opening = false;
        c.open = true;
        c.emit('open');
      } else if (d.k === 'd' && c.open) {
        c.emit('data', d.m);
      } else if (d.k === 'x') {
        c._end();
      }
    }

    destroy() {
      if (this.destroyed) return;
      this.destroyed = true;
      this.open = false;
      peers.delete(this);
      for (const c of [...this.conns.values()]) c.close();
      try { this.inbox.unsubscribe(this._onMsg); } catch {}
      reg.presence.leaveClient(this.id).catch(() => {});
      this.emit('close');
    }
  }

  AblyPeer.client = client;
  return AblyPeer;
}
