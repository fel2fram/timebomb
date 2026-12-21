// Faux PeerJS en mémoire pour tester la couche réseau sous Node :
// serveur de signalisation (registre d'identifiants), latence, disparitions brutales.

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
        FAKE.errors.push(err);
        console.error('handler error', err);
      }
    }
  }
}

export const FAKE = { errors: [] };

export function makeNet({ lat = [2, 12], zombieMs = 1500 } = {}) {
  const reg = new Map();
  const L = () => lat[0] + Math.random() * (lat[1] - lat[0]);

  class FakeConn extends Em {
    constructor(owner, peer) {
      super();
      this.owner = owner;
      this.peer = peer;
      this.open = false;
      this.remote = null;
      this.dead = false;
      owner._conns.add(this);
    }
    send(m) {
      if (!this.open) throw new Error('connection not open');
      const r = this.remote;
      if (this.owner._zombie || !r) return;
      const d = JSON.parse(JSON.stringify(m));
      setTimeout(() => {
        if (r.open && !r.owner._zombie && !r.owner.destroyed) r.emit('data', d);
      }, L());
    }
    close() {
      if (this.dead) return;
      this.dead = true;
      this.open = false;
      this.owner._conns.delete(this);
      setTimeout(() => this.emit('close'), 0);
      const r = this.remote;
      if (r && !r.dead && !this.owner._zombie) setTimeout(() => r.close(), L());
    }
  }

  class FakePeer extends Em {
    constructor(id) {
      super();
      this.id = id || 'anon' + Math.random().toString(36).slice(2, 10);
      this.open = false;
      this.destroyed = false;
      this.disconnected = false;
      this._conns = new Set();
      this._zombie = false;
      setTimeout(() => {
        if (this.destroyed) return;
        if (reg.has(this.id)) {
          this.destroyed = true;
          this.emit('error', { type: 'unavailable-id', message: `ID "${this.id}" is taken` });
          return;
        }
        reg.set(this.id, this);
        this.open = true;
        this.emit('open', this.id);
      }, L());
    }
    connect(id) {
      if (this.disconnected || this.destroyed) {
        this.emit('error', { type: 'disconnected', message: 'Cannot connect to new Peer after disconnecting from server.' });
        return undefined;
      }
      const c = new FakeConn(this, id);
      setTimeout(() => {
        if (this.destroyed || this._zombie || c.dead) return;
        const t = reg.get(id);
        if (!t) {
          this.emit('error', { type: 'peer-unavailable', message: `Could not connect to peer ${id}` });
          return;
        }
        if (t._zombie || t.destroyed) return; // reste en attente, comme un pair gelé
        const rc = new FakeConn(t, this.id);
        rc.remote = c;
        c.remote = rc;
        t.emit('connection', rc);
        setTimeout(() => {
          if (c.dead || rc.dead) return;
          c.open = rc.open = true;
          rc.emit('open');
          c.emit('open');
        }, L());
      }, L());
      return c;
    }
    reconnect() {
      if (this.destroyed) throw new Error('destroyed');
      this.disconnected = false;
      setTimeout(() => this.emit('open', this.id), L());
    }
    destroy() {
      if (this.destroyed) return;
      this.destroyed = true;
      this.open = false;
      if (reg.get(this.id) === this) reg.delete(this.id);
      for (const c of [...this._conns]) c.close();
      this.emit('close');
    }
    // Disparition brutale (onglet gelé, réseau coupé) : plus aucun message,
    // l'identifiant reste réservé jusqu'à ce que le serveur s'en aperçoive.
    _freeze() {
      this._zombie = true;
      setTimeout(() => {
        if (reg.get(this.id) === this) reg.delete(this.id);
      }, zombieMs);
    }
    // Réveil après le gel : le serveur a oublié ce pair, ses connexions sont mortes.
    _thaw() {
      this._zombie = false;
      if (reg.get(this.id) === this) reg.delete(this.id);
      this.destroyed = true;
      this.disconnected = true;
      for (const c of [...this._conns]) {
        c.dead = true;
        c.open = false;
        this._conns.delete(c);
        c.emit('close');
      }
      this.emit('disconnected');
      this.emit('close');
    }
  }

  return { Peer: FakePeer, reg };
}
