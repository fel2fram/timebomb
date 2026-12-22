// Réseau en étoile : la page qui a ouvert la ville la fait tourner et envoie ce qui change ; les autres envoient leurs ordres.
// PeerJS d'abord (direct), Ably en secours si le réseau bloque le pair-à-pair. Les gros messages sont découpés.
import { makeAblyPeer } from '../js/ably-peer.js?v=10';
export const VER = 1;
const ID = c => 'mitoyens1-fel2fram-' + c, qs = new URLSearchParams(location.search), PO = window.PEER_OPTS || { debug: 0 }, sleep = ms => new Promise(r => setTimeout(r, ms)), clock = () => performance.now(), CUT = 12000;
const script = src => new Promise((ok, ko) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = ko; document.head.append(s); });
let pid = 1; const lag = f => { const L = window.NET_LAG; L ? setTimeout(f, L[0] + Math.random() * L[1]) : f(); }; // pour les essais : window.NET_LAG = [délai, gigue]
const post = (k, m) => { const raw = x => { try { if (k.open) k.send(x); } catch { } }, s = JSON.stringify(m); if (s.length < CUT) { const go = () => raw(m); if (window.NET_LAG) { k.lq = (k.lq || Promise.resolve()).then(() => new Promise(r => lag(() => { go(); r(); }))); } else go(); return; } const n = Math.ceil(s.length / CUT), i = pid++; for (let j = 0; j < n; j++) { const q = { k: 'p', i, j, n, s: s.slice(j * CUT, (j + 1) * CUT) }; if (window.NET_LAG) k.lq = (k.lq || Promise.resolve()).then(() => { raw(q); }); else raw(q); } };
const join = (k, m) => { if (m?.k !== 'p') return m; const B = k.parts ||= {}; if (!(m.n > 0 && m.n < 400)) return null; const b = B[m.i] ||= { n: 0, a: [] }; if (b.a[m.j] === undefined) { b.a[m.j] = String(m.s); b.n++; } if (b.n < m.n) return null; delete B[m.i]; try { return JSON.parse(b.a.join('')); } catch { return null; } };
const APS = {};
async function make(tr, id, code) {
  let P; if (tr === 'p2p') { if (!window.Peer || qs.has('nop2p')) throw 'net'; P = window.Peer; } else { if (!window.ABLY_KEY || qs.has('p2p')) throw 'net'; if (!window.AblyPubSub) await script('../vendor/ably-device.min.js?v=10').catch(() => { throw 'net'; }); P = APS[code] ||= makeAblyPeer({ Ably: window.AblyPubSub, key: window.ABLY_KEY, room: 'mitoyens1-' + code, clientId: 'c' + Math.random().toString(36).slice(2, 10) }); }
  const p = tr === 'p2p' ? (id ? new P(id, PO) : new P(PO)) : new P(id); return new Promise((ok, ko) => { const to = setTimeout(() => { p.destroy(); ko('net'); }, tr === 'p2p' ? 8000 : 16000); p.on('open', () => { clearTimeout(to); ok(p); }); p.on('error', e => { clearTimeout(to); ko(e.type === 'unavailable-id' ? 'taken' : 'net'); }); });
}
export class Host { // cb : hi(conn, message) -> place ou null ; order(place, message) ; gone(place) ; back(place)
  constructor(code, cb) { this.code = code; this.cb = cb; this.g = new Map(); this.peers = []; this.dead = false; this.slow = 0; }
  async open() { const up = tr => make(tr, ID(this.code), this.code).then(p => { if (this.dead) { p.destroy(); return 'net'; } this.peers.push(p); p.on('connection', k => { k.tr = tr; k.on('data', m => this.data(k, m)); k.on('close', () => this.drop(k)); }); p.on('disconnected', async () => { await sleep(1500); if (!this.dead && !p.destroyed) try { p.reconnect(); } catch { } }); return 'ok'; }, e => e); const a = up('ably'), r = await up('p2p'); if (r === 'ok') return 'ok'; if (r === 'taken') { this.close(); return 'taken'; } return await a; }
  data(k, m) { m = join(k, m); if (this.dead || !m) return; let g = this.g.get(k); if (m.k === 'hi') { if (m.v !== VER) return post(k, { k: 'old' }); if (!g) { const s = this.cb.hi(m); if (s === null) return post(k, { k: 'full' }); for (const [q, h] of this.g) if (h.s === s) { this.g.delete(q); try { q.close(); } catch { } } g = { k, s, away: false }; this.g.set(k, g); this.count(); this.cb.sync(g); } } if (!g) return; g.rx = clock(); if (g.away) { g.away = false; this.cb.back(g.s); } if (m.k !== 'hi' && m.k !== 'hb') this.cb.order(g.s, m, g); }
  count() { this.slow = [...this.g.values()].filter(g => g.k.tr === 'ably').length; }
  to(g, m) { post(g.k, m); } all(m, but) { for (const g of this.g.values()) if (g.s !== but) post(g.k, m); }
  sweep() { const t = clock(); for (const g of this.g.values()) if (!g.away && t - g.rx > (g.k.tr === 'ably' ? 12000 : 7000)) { g.away = true; this.cb.gone(g.s); } }
  drop(k) { const g = this.g.get(k); if (!g) return; this.g.delete(k); this.count(); if (!this.dead && !g.away) this.cb.gone(g.s); }
  close() { this.dead = true; for (const g of this.g.values()) post(g.k, { k: 'bye' }); const P = this.peers; setTimeout(() => P.forEach(p => { try { p.destroy(); } catch { } }), 250); }
}
export class Guest { // cb : data(message), lost()
  constructor(code, cb) { this.code = code; this.cb = cb; this.dead = false; this.k = null; this.p = null; }
  async join() { let none = false; for (const tr of ['p2p', 'ably']) { let p; try { p = await make(tr, null, this.code); } catch { continue; } if (this.dead) { p.destroy(); return 'dead'; }
      const r = await new Promise(ok => { const to = setTimeout(() => ok('mute'), 9000), fin = v => { clearTimeout(to); ok(v); }; p.on('error', e => fin(e.type === 'peer-unavailable' ? 'none' : 'mute')); const k = p.connect(ID(this.code), { reliable: true, serialization: 'json' }); if (!k) return fin('mute'); k.on('open', () => { k.tr = tr; this.k = k; fin('ok'); }); k.on('data', m => { m = join(k, m); if (!this.dead && this.k === k && m) this.cb.data(m); }); k.on('close', () => { fin('mute'); if (this.k === k && !this.dead) { this.k = null; this.cb.lost(); } }); });
      if (this.dead) { p.destroy(); return 'dead'; } if (r === 'ok') { this.p = p; return 'ok'; } p.destroy(); if (r === 'none') none = true; } return none ? 'none' : 'net'; }
  get slow() { return this.k?.tr === 'ably'; }
  send(m) { if (this.k) post(this.k, m); }
  close() { this.dead = true; try { this.p?.destroy(); } catch { } this.k = null; }
}
