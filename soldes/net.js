// Réseau en étoile. L'hôte simule et envoie son état ; chaque invité envoie ses touches, datées image par image.
// PeerJS d'abord (direct, rapide) ; Ably en secours si le réseau bloque le pair-à-pair, avec moins de messages.
import { makeAblyPeer } from '../js/ably-peer.js?v=10';
export const VER = 2;
const ID = c => 'soldes1-fel2fram-' + c, qs = new URLSearchParams(location.search), PO = window.PEER_OPTS || { debug: 0 }, sleep = ms => new Promise(r => setTimeout(r, ms)), clock = () => performance.now();
const script = src => new Promise((ok, ko) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = ko; document.head.append(s); });
// pour les essais : window.NET_LAG = [délai ms, gigue ms, pertes %]
const post = (k, m) => { const go = () => { try { if (k.open) k.send(m); } catch { } }, L = window.NET_LAG; if (!L) return go(); if (Math.random() * 100 < L[2]) return; setTimeout(go, L[0] + Math.random() * L[1]); };
let AP = null;
async function make(tr, id, code) {
  let P;
  if (tr === 'p2p') { if (!window.Peer || qs.has('nop2p')) throw 'net'; P = window.Peer; }
  else { if (!window.ABLY_KEY || qs.has('p2p')) throw 'net'; if (!window.AblyPubSub) await script('../vendor/ably-device.min.js?v=10').catch(() => { throw 'net'; }); AP ||= makeAblyPeer({ Ably: window.AblyPubSub, key: window.ABLY_KEY, room: 'soldes1-' + code, clientId: 'c' + Math.random().toString(36).slice(2, 10) }); P = AP; }
  const p = tr === 'p2p' ? (id ? new P(id, PO) : new P(PO)) : new P(id);
  return new Promise((ok, ko) => { const to = setTimeout(() => { p.destroy(); ko('net'); }, tr === 'p2p' ? 8000 : 16000); p.on('open', () => { clearTimeout(to); ok(p); }); p.on('error', e => { clearTimeout(to); ko(e.type === 'unavailable-id' ? 'taken' : 'net'); }); });
}

export class Host {
  // cb : hi(conn, message) -> place ou null, gone(place), back(place)
  constructor(code, cb) { this.code = code; this.cb = cb; this.g = new Map(); this.peers = []; this.dead = false; this.n = 0; }
  async open() {
    const up = tr => make(tr, ID(this.code), this.code).then(p => {
      if (this.dead) { p.destroy(); return 'net'; } this.peers.push(p); p.on('connection', k => { k.tr = tr; k.on('data', m => this.data(k, m)); k.on('close', () => this.drop(k)); });
      p.on('disconnected', async () => { await sleep(1500); if (!this.dead && !p.destroyed) try { p.reconnect(); } catch { } }); return 'ok';
    }, e => e);
    const a = up('ably'), r = await up('p2p'); if (r === 'ok') return 'ok'; if (r === 'taken') return 'taken'; return await a;
  }
  data(k, m) {
    if (this.dead || !m) return; let g = this.g.get(k);
    if (m.k === 'hi') { if (m.v !== VER) return post(k, { k: 'old' }); if (!g) { const s = this.cb.hi(k, m); if (!s) return post(k, { k: 'full' }); g = { k, s, ring: [], last: 0, seen: 0, bits: 0, held: 0, edge: 0, ui: 0, done: 0, miss: 0, away: false }; this.g.set(k, g); } }
    if (!g) return; g.rx = clock(); if (g.away) { g.away = false; this.cb.back(g.s); }
    if (m.k === 'i' && Array.isArray(m.b)) for (let i = 0; i < m.b.length; i++) { // touches des dernières images, répétées pour survivre aux pertes
      const f = (m.f | 0) - m.b.length + 1 + i, b = m.b[i] | 0; if (f <= g.seen) continue; const prev = f === g.seen + 1 ? g.bits : i ? m.b[i - 1] | 0 : g.bits;
      if (f <= g.done) { g.edge |= b & ~prev & 112; } if (b >> 8 && b >> 8 !== prev >> 8) g.ui = b & ~255; g.ring[f & 127] = { f, b: b & 127 }; g.seen = f; g.bits = b; if (f > g.last) g.last = f;
    }
  }
  // touches d'un invité pour l'image f ; si elles manquent, on garde les dernières
  take(g, f) { const e = g.ring[f & 127]; let b; if (e && e.f === f) { b = e.b; g.miss = 0; } else b = ++g.miss > 40 ? 0 : g.held; g.held = b; g.done = f; if (g.edge) { b |= g.edge; g.edge = 0; } if (g.ui) { b |= g.ui; g.uin = (g.uin || 0) + 1; if (g.uin > 3) { g.ui = 0; g.uin = 0; } } return b; }
  push(state, slot) { // un envoi toutes les 2 images (3 à partir de 3 invités, 8 en secours)
    this.n++; const every = this.g.size > 2 ? 3 : 2; let s = null; for (const g of this.g.values()) { if (this.n % (g.k.tr === 'ably' ? 8 : every)) continue; s ||= state(); post(g.k, { k: 's', s, y: slot(g.s), m: g.last ? g.last - s[0][0] : 99 }); }
  }
  sweep() { const t = clock(); for (const g of this.g.values()) if (!g.away && t - g.rx > (g.k.tr === 'ably' ? 7000 : 3500)) { g.away = true; this.cb.gone(g.s); } }
  drop(k) { const g = this.g.get(k); if (!g) return; this.g.delete(k); if (!this.dead && !g.away) this.cb.gone(g.s); }
  close() { this.dead = true; for (const g of this.g.values()) { post(g.k, { k: 'bye' }); } const P = this.peers; setTimeout(() => P.forEach(p => { try { p.destroy(); } catch { } }), 250); }
}

export class Guest {
  // cb : data(message), lost()
  constructor(code, cb) { this.code = code; this.cb = cb; this.dead = false; this.k = null; this.p = null; }
  async join() { // 'ok', 'none' (salle vide) ou 'net'
    let none = false;
    for (const tr of ['p2p', 'ably']) {
      let p; try { p = await make(tr, null, this.code); } catch { continue; } if (this.dead) { p.destroy(); return 'dead'; }
      const r = await new Promise(ok => {
        const to = setTimeout(() => ok('mute'), 9000), fin = v => { clearTimeout(to); ok(v); }; p.on('error', e => fin(e.type === 'peer-unavailable' ? 'none' : 'mute')); const k = p.connect(ID(this.code), { reliable: false, serialization: 'json' }); if (!k) return fin('mute');
        k.on('open', () => { k.tr = tr; this.k = k; fin('ok'); }); k.on('data', m => { if (!this.dead && this.k === k && m) this.cb.data(m); }); k.on('close', () => { fin('mute'); if (this.k === k && !this.dead) { this.k = null; this.cb.lost(); } });
      });
      if (this.dead) { p.destroy(); return 'dead'; } if (r === 'ok') { this.p = p; return 'ok'; } p.destroy(); if (r === 'none') none = true;
    }
    return none ? 'none' : 'net';
  }
  get slow() { return this.k?.tr === 'ably'; }
  send(m) { if (this.k) post(this.k, m); }
  close() { this.dead = true; try { this.p?.destroy(); } catch { } this.k = null; }
}
