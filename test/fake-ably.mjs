// Faux Ably en mémoire (sous-ensemble utilisé par js/ably-peer.js) : canaux, présence,
// latence, gel d'une connexion (la présence disparaît après un délai, comme sur Ably).
export function makeAblyWorld({ lat = [3, 15], zombieMs = 1500 } = {}) {
  const L = () => lat[0] + Math.random() * (lat[1] - lat[0]);
  const chans = new Map(); // nom -> { subs: Set<{conn, fn}>, pres: Map<key, member>, presSubs: Set<{conn, fn}> }
  let n = 0;
  const later = (f) => setTimeout(f, L());
  const C = (name) => {
    if (!chans.has(name)) chans.set(name, { subs: new Set(), pres: new Map(), presSubs: new Set() });
    return chans.get(name);
  };

  class Connection {
    constructor() {
      this.id = 'conn' + ++n;
      this.state = 'connected';
      this._on = [];
      this.frozen = false;
    }
    once(ev, f) {
      const g = (s) => {
        if (s.current === ev) {
          this._on = this._on.filter((x) => x !== g);
          f(s);
        }
      };
      this._on.push(g);
    }
    on(f) {
      this._on.push(f);
    }
    _set(state) {
      const prev = this.state;
      this.state = state;
      for (const f of [...this._on]) f({ previous: prev, current: state });
    }
  }

  function leave(name, key) {
    const ch = C(name);
    const m = ch.pres.get(key);
    if (!m) return;
    ch.pres.delete(key);
    for (const s of ch.presSubs) if (!s.conn.frozen) later(() => s.fn({ ...m, action: 'leave' }));
  }

  class Realtime {
    constructor(opts = {}) {
      // comme @ably/pubsub-device : une connexion « device » doit avoir un clientId
      if (!opts.clientId) throw Object.assign(new Error('clientId requis'), { code: 40012 });
      const conn = new Connection();
      const me = opts.clientId;
      this.connection = conn;
      this.channels = {
        get: (name) => {
          const ch = C(name);
          const key = me + '|' + conn.id;
          const emitPres = (m, action) => { for (const s of ch.presSubs) if (!s.conn.frozen) later(() => s.fn({ ...m, action })); };
          return {
            publish: (_, data) => {
              if (conn.frozen) return Promise.resolve();
              const d = JSON.parse(JSON.stringify(data));
              for (const s of ch.subs) if (s.conn !== conn) later(() => { if (!s.conn.frozen && ch.subs.has(s)) s.fn({ data: d }); });
              return new Promise((r) => later(r));
            },
            subscribe: (fn) => {
              ch.subs.add({ conn, fn });
              return new Promise((r) => later(r));
            },
            unsubscribe: (fn) => {
              for (const s of [...ch.subs]) if (s.conn === conn && s.fn === fn) ch.subs.delete(s);
            },
            detach: () => Promise.resolve(),
            presence: {
              get: () => new Promise((r) => later(() => r([...ch.pres.values()].map((m) => JSON.parse(JSON.stringify(m)))))),
              enterClient: () => Promise.reject(Object.assign(new Error('enterClient interdit pour un device'), { code: 40160 })),
              enter: (data) => this._pres(ch, key, me, conn, data, 'enter', emitPres),
              update: (data) => this._pres(ch, key, me, conn, data, 'update', emitPres),
              leave: () => new Promise((r) => later(() => { leave(name, key); r(); })),
              subscribe: (a, b) => {
                const fn = typeof a === 'function' ? a : (m) => { if (m.action === a) b(m); };
                ch.presSubs.add({ conn, fn });
              },
            },
          };
        },
      };
    }
    _pres(ch, key, clientId, conn, data, action, emitPres) {
      if (conn.frozen) return new Promise(() => {});
      return new Promise((r) => later(() => {
        const m = { clientId, connectionId: conn.id, data: JSON.parse(JSON.stringify(data)) };
        ch.pres.set(key, m);
        emitPres(m, action);
        r();
      }));
    }
  }

  return {
    Ably: { createClient: (o) => new Realtime(o) },
    // gel : plus rien ne passe ; le serveur retire sa présence au bout de zombieMs
    freeze(client) {
      const conn = client.connection;
      conn.frozen = true;
      setTimeout(() => {
        for (const [name, ch] of chans) for (const [k, m] of [...ch.pres]) if (m.connectionId === conn.id) leave(name, k);
      }, zombieMs);
    },
    // réveil : la connexion a été suspendue puis rétablie
    thaw(client) {
      const conn = client.connection;
      conn.frozen = false;
      for (const [name, ch] of chans) for (const [k, m] of [...ch.pres]) if (m.connectionId === conn.id) leave(name, k);
      conn._set('suspended');
      setTimeout(() => conn._set('connected'), 20);
    },
  };
}
