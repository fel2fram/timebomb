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
    constructor() {
      const conn = new Connection();
      this.connection = conn;
      this.channels = {
        get: (name) => {
          const ch = C(name);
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
              get: () => new Promise((r) => later(() => r([...ch.pres.values()].map((m) => ({ ...m }))))),
              enterClient: (clientId, data) => {
                if (conn.frozen) return new Promise(() => {});
                return new Promise((r) => later(() => {
                  const m = { clientId, connectionId: conn.id, data };
                  ch.pres.set(clientId + '|' + conn.id, m);
                  for (const s of ch.presSubs) if (s.conn !== conn) later(() => s.fn({ ...m, action: 'enter' }));
                  r();
                }));
              },
              leaveClient: (clientId) => new Promise((r) => later(() => {
                leave(name, clientId + '|' + conn.id);
                r();
              })),
              subscribe: (action, fn) => {
                ch.presSubs.add({ conn, fn: (m) => { if (m.action === action) fn(m); } });
              },
            },
          };
        },
      };
    }
  }

  return {
    Ably: { Realtime },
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
