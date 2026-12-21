// Salle en étoile : une page héberge, les autres s'y connectent.
// L'hôte écoute sur PeerJS et sur Ably ; un invité essaie PeerJS, puis Ably si son réseau bloque le P2P.
import { makeAblyPeer } from '../js/ably-peer.js?v=10';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const script = (src) => new Promise((ok, ko) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = ko; document.head.append(s); });
const qs = new URLSearchParams(location.search);
const srv = qs.get('srv');
const OPTS = srv
  ? { host: srv.split(':')[0], port: +srv.split(':')[1] || 9000, path: '/', secure: false, debug: 0, config: { iceServers: [] } }
  : { debug: 0 };
const ID = (code) => 'rosee2-fel2fram-' + code;

export class Room {
  // cb : join(conn), data(conn, msg), left(conn), lost()
  constructor(code, cid, cb) {
    this.code = code; this.cid = cid; this.cb = cb; this.peers = []; this.conns = new Set(); this.dead = false; this.AblyPeer = null;
  }
  async make(tr, id) {
    let P;
    if (tr === 'p2p') {
      if (!window.Peer || qs.has('nop2p')) throw 'network';
      P = window.Peer;
    } else {
      if (!window.ABLY_KEY || qs.has('p2p')) throw 'network';
      if (!window.AblyPubSub) await script('../vendor/ably-device.min.js?v=10').catch(() => { throw 'network'; });
      this.AblyPeer ||= makeAblyPeer({ Ably: window.AblyPubSub, key: window.ABLY_KEY, room: 'rosee2-' + this.code, clientId: this.cid });
      P = this.AblyPeer;
    }
    if (this.dead) throw 'dead';
    const peer = tr === 'p2p' ? (id ? new P(id, OPTS) : new P(OPTS)) : new P(id);
    peer.tr = tr;
    return new Promise((ok, ko) => {
      const to = setTimeout(() => { peer.destroy(); ko('network'); }, tr === 'p2p' ? 7000 : 16000);
      peer.on('open', () => { clearTimeout(to); if (this.dead) { peer.destroy(); ko('dead'); } else ok(peer); });
      peer.on('error', (e) => { clearTimeout(to); ko(e.type === 'unavailable-id' ? 'taken' : 'network'); });
    });
  }
  wire(k, tr) { k.tr = tr; k.rx = performance.now(); this.conns.add(k); }
  end(k) { if (!this.conns.delete(k)) return; try { k.close(); } catch { } if (!this.dead) this.host ? this.cb.left(k) : this.cb.lost(); }
  send(k, m) { try { if (k.open) k.send(m); } catch { } }

  // 'ok', 'none' (salle vide, confirmé) ou 'net' (réseau bloqué ou hôte muet)
  async join() {
    let none = false, mute = false;
    for (const tr of ['p2p', 'ably']) {
      let peer;
      try { peer = await this.make(tr); } catch { continue; }
      const r = await new Promise((ok) => {
        const to = setTimeout(() => ok('mute'), 9000);
        const fin = (v) => { clearTimeout(to); ok(v); };
        peer.on('error', (e) => fin(e.type === 'peer-unavailable' ? 'none' : 'mute'));
        const k = peer.connect(ID(this.code), { reliable: true, serialization: 'json' });
        if (!k) return fin('mute');
        k.on('open', () => { if (this.dead) return; this.wire(k, tr); fin('ok'); });
        k.on('data', (m) => { k.rx = performance.now(); if (!this.dead) this.cb.data(k, m); });
        k.on('close', () => { fin('mute'); this.end(k); });
      });
      if (this.dead) { peer.destroy(); return 'dead'; }
      if (r === 'ok') { this.peers = [peer]; this.host = false; return 'ok'; }
      peer.destroy();
      if (r === 'none') none = true; else mute = true;
    }
    return none && !mute ? 'none' : 'net';
  }
  // 'ok', 'taken' ou 'net'
  async open() {
    this.host = true;
    const up = (tr) => this.make(tr, ID(this.code)).then((peer) => {
      this.peers.push(peer);
      peer.on('connection', (k) => {
        const start = () => { if (this.dead || this.conns.has(k)) return; this.wire(k, tr); this.cb.join(k); };
        k.on('open', start);
        k.on('data', (m) => { k.rx = performance.now(); if (!this.dead) { start(); this.cb.data(k, m); } });
        k.on('close', () => this.end(k));
      });
      peer.on('disconnected', async () => { await wait(1500); if (!this.dead && !peer.destroyed) try { peer.reconnect(); } catch { } });
      return 'ok';
    }, (e) => e);
    const ably = up('ably'), p = await up('p2p');
    if (p === 'taken') { this.close(); return 'taken'; }
    if (p === 'ok') return 'ok';
    const a = await ably;
    return a === 'ok' ? 'ok' : a === 'taken' ? 'taken' : 'net';
  }
  // Coupe les connexions muettes.
  sweep(ms) { const now = performance.now(); for (const k of [...this.conns]) if (now - k.rx > (k.tr === 'ably' ? ms * 1.6 : ms)) this.end(k); }
  close() {
    this.dead = true;
    for (const k of this.conns) try { k.close(); } catch { }
    this.conns.clear();
    for (const p of this.peers) try { p.destroy(); } catch { }
    // laisse partir les derniers messages avant de fermer la connexion Ably
    const c = this.AblyPeer?.client; if (c?.close) setTimeout(() => c.close(), 1500);
  }
}
