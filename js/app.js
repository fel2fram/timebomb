// Interface « revue d'incidents » : rendu de l'état reçu de l'hôte et saisie des actions.
import { Net, rid } from './net.js?v=8';
import { makeAblyPeer } from './ably-peer.js?v=8';
import * as G from './game.js?v=8';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const store = {
  get(k) {
    try { return localStorage.getItem(k); } catch { return null; }
  },
  set(k, v) {
    try { localStorage.setItem(k, v); } catch {}
  },
};

const qs = new URLSearchParams(location.search);
const room = location.hash.slice(1).toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 16) || 'general';

// Identité : propre à ce navigateur. ?id=… permet de simuler plusieurs personnes sur un appareil.
let cid = qs.get('id') ? 'u-' + qs.get('id').replace(/[^a-z0-9]/gi, '').slice(0, 12) : store.get('rinc.cid');
if (!cid) {
  cid = 'u' + rid(12);
  store.set('rinc.cid', cid);
}
const nameKey = qs.get('id') ? `rinc.name.${cid}` : 'rinc.name';
let myName = G.cleanName(store.get(nameKey) || '');
const defaultName = `Invité ${(parseInt(cid.slice(-3), 36) % 90) + 10}`;

// Signalisation : serveur PeerJS public ; ?srv=hote:port pour un serveur local de test.
// Relais TURN publics de PeerJS, aussi en TCP pour les réseaux qui bloquent l'UDP.
let peerOpts = {
  debug: 0,
  config: {
    iceServers: [
      { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] },
      {
        urls: ['turn:eu-0.turn.peerjs.com:3478', 'turn:us-0.turn.peerjs.com:3478', 'turn:eu-0.turn.peerjs.com:3478?transport=tcp', 'turn:us-0.turn.peerjs.com:3478?transport=tcp'],
        username: 'peerjs', credential: 'peerjsp',
      },
    ],
    sdpSemantics: 'unified-plan',
  },
};
const srv = qs.get('srv');
if (srv) {
  const [host, port] = srv.split(':');
  peerOpts = { host, port: Number(port) || 9000, path: '/', secure: false, debug: 0, config: { iceServers: [] } };
  if (qs.has('fast')) Object.assign(G.CFG, { declareMs: 8000, turnMs: 8000, botMin: 300, botMax: 700, revealMs: 1200, sprintMs: 1200 });
}

// ---------- état local de l'interface ----------
let S = null;
let off = 0;
let me = -1;
let sel = null; // ticket sélectionné { t, tk }
let draft = null; // brouillon du stand-up
let roleUntil = 0;
let editing = false;
let lastSeq = 0;
let flash = null;
let flashUntil = 0;
let logAll = false;
let busyUntil = 0;
let busyLabel = '';
let joined = !!myName;
let joinAt = joined ? Date.now() : 0;
let lastNeed = '';
let status = 'connecting';
const emos = new Map();

const ICON_TK = '<svg width="13" height="13" viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 4.5h11v2a1.5 1.5 0 0 0 0 3v2h-11v-2a1.5 1.5 0 0 0 0-3z" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/></svg>';
const ICON_LOCK = '<svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><rect x="3" y="7" width="10" height="7" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>';

// ---------- réseau ----------
// Transport : Ably si une clé est configurée (passe les VPN qui bloquent WebSocket/WebRTC), sinon PeerJS.
function loadScript(src) {
  return new Promise((res) => {
    const s = document.createElement('script');
    s.src = src;
    s.onload = () => res(true);
    s.onerror = () => res(false);
    document.head.append(s);
  });
}

let net = null;
async function makeNet() {
  const opts = { room, cid, name: myName || defaultName, onState, onEmo, onStatus, debug: qs.has('debug') ? (...a) => console.debug(...a) : null };
  if (window.ABLY_KEY && !qs.has('p2p')) {
    if (!window.AblyPubSub && !(await loadScript('vendor/ably-device.min.js?v=8'))) return null;
    const Peer = makeAblyPeer({ Ably: window.AblyPubSub, key: window.ABLY_KEY, room, clientId: cid });
    // battements plus espacés : chaque message compte dans le quota gratuit
    return new Net({ ...opts, Peer, timing: { hb: 4000, chb: 4000, lost: 13000, peerLost: 15000, connTO: 7000, claim: 8000, grace: 16000 } });
  }
  if (!window.Peer) return null;
  return new Net({ ...opts, Peer: window.Peer, peerOpts });
}

function onState(v, o) {
  S = v;
  off = o || 0;
  me = S.seats.findIndex((s) => s.cid === cid);
  if (S.last && S.last.seq !== lastSeq) {
    lastSeq = S.last.seq;
    flash = { ...S.last };
    flashUntil = Date.now() + 3200;
    setTimeout(renderTeam, 3300);
  }
  if (sel && !validSel()) sel = null;
  render();
}

function onEmo(m) {
  emos.set(m.cid, { e: m.e, until: Date.now() + 4000 });
  renderTeam();
  setTimeout(renderTeam, 4100);
}

function onStatus(s) {
  status = s;
  renderConn();
  if (s === 'dup') overlay('Revue ouverte dans un autre onglet', 'Cette session a été reprise depuis un autre onglet ou un autre appareil.');
}

// ---------- utilitaires d'affichage ----------
const name = (i) => (S && S.seats[i] ? G.seatName(S, S.seats[i]) : '');
const plural = (n, w) => `${n} ${w}${n > 1 ? 's' : ''}`;
const hhmm = (t) => new Date(t).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });

function avatar(nm, bot) {
  const ini = String(nm).split(/[\s.\-]+/).filter(Boolean).map((w) => w[0]).join('').slice(0, 2).toUpperCase() || '?';
  let h = 0;
  for (const ch of String(nm)) h = (h * 31 + ch.codePointAt(0)) % 360;
  return `<span class="av${bot ? ' bot' : ''}" style="--h:${h}" aria-hidden="true">${esc(ini)}</span>`;
}

function validSel() {
  if (!sel || !S || S.phase !== 'cut' || S.pliers !== me) return false;
  const t = S.seats[sel.t];
  return !!t && sel.t !== me && t.hand.some((x) => x.i === sel.tk);
}

function needsMe() {
  if (!S || me < 0) return false;
  const s = S.seats[me];
  return (S.phase === 'declare' && !s.decl) || (S.phase === 'cut' && S.pliers === me);
}

function toast(text) {
  const t = $('toast');
  t.textContent = text;
  t.hidden = false;
  clearTimeout(toast.h);
  toast.h = setTimeout(() => { t.hidden = true; }, 2600);
}

function overlay(title, text) {
  $('ovT').textContent = title;
  $('ovP').textContent = text;
  $('overlay').hidden = false;
}

// ---------- rendu ----------
function render() {
  renderConn();
  if (!S) return;
  renderHead();
  renderKpis();
  renderNow();
  renderMine();
  renderTeam();
  renderJournal();
  renderBar();
  renderFoot();
  notify();
}

function renderConn() {
  const map = { connecting: ['', 'Connexion…'], online: ['ok', 'En ligne'], offline: ['bad', 'Hors ligne'], dup: ['bad', 'Session reprise ailleurs'] };
  const [cls, txt] = map[status] || map.connecting;
  const el = $('conn');
  el.className = 'conn ' + cls;
  el.lastElementChild.textContent = txt;
}

function phasePill() {
  switch (S.phase) {
    case 'lobby': return ['', 'En attente des intervenants'];
    case 'declare': return ['blue', 'Stand-up en cours'];
    case 'cut':
    case 'reveal': return ['amber', 'Revue en cours'];
    case 'sprint': return ['', 'Changement de sprint'];
    default: return S.winner === 'blue' ? ['green', 'Résolu'] : ['red', 'Escaladé'];
  }
}

function renderHead() {
  $('crumb').textContent = `INC-${S.inc}`;
  $('title').textContent = S.title || 'Revue d’incidents — en attente de démarrage';
  const [c, label] = phasePill();
  const online = S.peers.filter((p) => !p.pend).length;
  const parts = [`<span class="pill ${c}">${esc(label)}</span>`];
  if (S.round) parts.push(`<span>Sprint ${S.round} sur ${G.CFG.rounds}</span>`);
  if (S.seats.length && S.phase !== 'lobby') parts.push(`<span>${plural(S.seats.length, 'intervenant')}</span>`);
  parts.push(`<span>${online} en ligne</span>`);
  $('meta').innerHTML = parts.join('');
  const ps = S.peers.filter((p) => !p.pend);
  $('presence').innerHTML = ps.slice(0, 5).map((p) => avatar(p.name)).join('') + (ps.length > 5 ? `<span class="av" style="--h:215">+${ps.length - 5}</span>` : '');
}

function renderKpis() {
  const n = S.seats.length;
  const playing = S.phase !== 'lobby' && n;
  $('kFix').innerHTML = playing ? `${S.fixes}<small> / ${n}</small>` : '–';
  $('kFixB').style.width = playing ? `${(100 * S.fixes) / n}%` : '0%';
  $('kSprint').innerHTML = playing ? `${S.round}<small> / ${G.CFG.rounds}</small>` : '–';
  [...$('kSteps').children].forEach((x, k) => x.classList.toggle('on', playing && k < S.round));
  const left = playing && S.phase !== 'end' ? Math.max(0, n - S.cuts) : null;
  $('kCuts').innerHTML = left == null ? '–' : `${left}<small> / ${n}</small>`;
  $('kCutsB').style.width = left == null ? '0%' : `${(100 * (n - left)) / n}%`;
  updateSla();
}

function updateSla() {
  const L = $('kSlaL');
  const V = $('kSla');
  const B = $('kSlaB');
  const BAR = $('kSlaBar');
  BAR.className = 'bar sla';
  if (!S || !(S.phase === 'declare' || S.phase === 'cut')) {
    L.textContent = 'SLA';
    V.textContent = '–';
    B.style.width = '0%';
    return;
  }
  const now = Date.now() + off;
  let label;
  if (S.phase === 'declare') {
    label = 'SLA · stand-up';
  } else {
    const s = S.seats[S.pliers];
    if (G.isAuto(s)) {
      L.textContent = `Revue · ${G.seatName(S, s)}`;
      V.textContent = 'Auto';
      B.style.width = '100%';
      return;
    }
    label = S.pliers === me ? 'SLA · votre revue' : `SLA · revue de ${G.seatName(S, s)}`;
  }
  const rem = Math.max(0, S.deadline - now);
  const sec = Math.ceil(rem / 1000);
  L.textContent = label;
  V.textContent = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
  B.style.width = `${Math.min(100, (100 * rem) / (S.span || 60000))}%`;
  if (rem < 5000) BAR.classList.add('hot');
  else if (rem < 15000) BAR.classList.add('warn');
}

function renderJoin() {
  $('mine').innerHTML = `<div class="mine-h"><div class="who">${avatar('?')}<div><b>Rejoindre la revue</b><div class="sub">Salle #${esc(room)}</div></div></div></div><div class="mine-b"><p class="note">Indiquez le nom affiché aux autres intervenants.</p><form class="namef" data-form="join"><input id="joinIn" maxlength="24" autocomplete="nickname" placeholder="Votre nom" aria-label="Votre nom"><button class="btn primary" type="submit">Rejoindre</button></form></div>`;
  $('team').innerHTML = '';
  $('journal').innerHTML = '<div class="card-h"><h2>Journal d’activité</h2></div><ol class="log"><li><time></time><span class="d"></span><span class="muted">Disponible après connexion.</span></li></ol>';
  $('meta').innerHTML = '<span class="pill">Identification</span>';
}

// Une phrase : qui doit agir maintenant. Puis la dernière inspection, décomposée.
function renderNow() {
  const el = $('now');
  if (!S || S.phase === 'lobby') { el.hidden = true; return; }
  el.hidden = false;
  const n = S.seats.length;
  let who = null;
  let t;
  let sub = '';
  let mine = false;
  if (S.phase === 'declare') {
    const wait = S.seats.filter((s) => !s.decl);
    mine = me >= 0 && !S.seats[me].decl;
    t = mine ? 'À vous : publiez votre stand-up' : 'Stand-up : chacun annonce ses tickets';
    sub = `En attente de ${wait.map((s) => G.seatName(S, s)).join(', ') || 'personne'}. Ensuite, ${G.seatName(S, S.seats[S.pliers])} ouvrira la revue.`;
  } else if (S.phase === 'cut' || S.phase === 'reveal') {
    const r = S.seats[S.pliers];
    who = G.seatName(S, r);
    mine = S.phase === 'cut' && S.pliers === me;
    if (S.phase === 'reveal') t = `${who} devient relecteur`;
    else t = mine ? 'À vous : choisissez un ticket chez un collègue' : `${who} choisit un ticket à inspecter${G.isAuto(r) ? ' (réponse auto)' : ''}`;
    sub = `Revue ${Math.min(n, S.cuts + (S.phase === 'cut' ? 1 : 0))} sur ${n} du sprint ${S.round} · ${S.fixes}/${n} correctifs validés`;
  } else if (S.phase === 'sprint') {
    t = `Fin du sprint ${S.round} : redistribution des tickets`;
    sub = `${n - S.fixes} correctif${n - S.fixes > 1 ? 's' : ''} encore à trouver, ${G.CFG.rounds - S.round} sprint${G.CFG.rounds - S.round > 1 ? 's' : ''} restant${G.CFG.rounds - S.round > 1 ? 's' : ''}.`;
  } else {
    t = S.winner === 'blue' ? 'Victoire de l’équipe Fiabilité' : 'Victoire de l’équipe Chaos';
    sub = S.why === 'p0' ? 'Le P0 a été inspecté.' : S.why === 'fixes' ? 'Tous les correctifs ont été validés.' : 'Le sprint 4 s’est terminé avant.';
  }
  el.className = 'now' + (mine ? ' me' : '');
  let h = `<div class="now-main">${who ? avatar(who, G.isAuto(S.seats[S.pliers])) : ''}<div><div class="now-t">${esc(t)}</div><div class="now-s">${esc(sub)}</div></div></div>`;
  const L = S.last;
  if (L) {
    h += `<div class="now-last"><span class="lbl">Dernière inspection</span><b>${esc(name(L.by))}</b><span class="arrow">a inspecté le ticket #${esc(L.i)} de</span><b>${esc(name(L.from))}</b><span class="arrow">→</span><span class="res ${L.card}">${esc(G.CARD[L.card])}</span></div>`;
  }
  el.innerHTML = h;
}

function renderMine() {
  const el = $('mine');
  if (!S) return;
  if (document.activeElement && document.activeElement.id === 'nameIn') return; // ne pas effacer la saisie
  const seat = me >= 0 ? S.seats[me] : null;
  const nm = myName || defaultName;
  const sub = seat ? 'Votre poste' : G.inGame(S) ? 'Observateur' : 'Participant';
  let h = `<div class="mine-h"><div class="who">${avatar(nm)}<div><div><b>${esc(nm)}</b> <button class="link" data-act="rename" type="button">Modifier</button></div><div class="sub">${sub}</div></div></div>${seat && seat.role ? roleBtn(seat) : ''}</div><div class="mine-b">`;
  if (editing) {
    h += `<form class="namef" data-form="name"><input id="nameIn" maxlength="24" autocomplete="nickname" placeholder="Votre nom" value="${esc(myName)}" aria-label="Votre nom"><button class="btn" type="submit">Enregistrer</button></form>`;
  }
  if (S.phase === 'lobby') h += lobbyBody();
  else if (S.phase === 'end') h += endBody(seat);
  else if (!seat) h += '<p class="note">Vous suivez cet incident en observateur. Un poste vous sera attribué dès qu’un poste automatique se libère, sinon au prochain incident.</p>';
  else h += gameBody(seat);
  h += '</div>';
  el.innerHTML = h;
}

function roleBtn(seat) {
  if (Date.now() < roleUntil || S.phase === 'end') {
    return `<button class="role ${seat.role}" data-act="role" type="button">Équipe ${seat.role === 'blue' ? 'Fiabilité' : 'Chaos'}</button>`;
  }
  return `<button class="role" data-act="role" type="button">${ICON_LOCK} Affectation · Afficher</button>`;
}

function lobbyBody() {
  const k = S.peers.length;
  const seats = Math.max(G.CFG.minSeats, k);
  const auto = seats - k;
  return `<p class="note">${plural(k, 'participant')} connecté${k > 1 ? 's' : ''}. La revue démarre avec ${seats} postes${auto ? `, dont ${auto} tenu${auto > 1 ? 's' : ''} par la réponse automatique` : ''}.</p><p class="hint">Partagez le lien avec « Inviter ». Une personne qui arrive en cours de partie reprend un poste automatique.</p>`;
}

function endBody(seat) {
  const blue = S.winner === 'blue';
  const why = S.why === 'p0' && S.last
    ? `Le P0 a été inspecté par ${name(S.last.by)} chez ${name(S.last.from)}.`
    : S.why === 'fixes' ? 'Tous les correctifs ont été validés.' : 'Le sprint 4 s’est terminé avant la validation de tous les correctifs.';
  const mine = seat ? ` Vous étiez dans l’équipe ${seat.role === 'blue' ? 'Fiabilité' : 'Chaos'} : ${seat.role === S.winner ? 'objectif atteint' : 'objectif manqué'}.` : '';
  return `<div class="result ${blue ? 'blue' : 'red'}">${blue ? 'Incident résolu — victoire de l’équipe Fiabilité' : 'Incident escaladé — victoire de l’équipe Chaos'}<p>${esc(why + mine)}</p></div>`;
}

function gameBody(seat) {
  const c = seat.comp || { fix: 0, none: 0, p0: false };
  const n = S.seats.length;
  let h = '';
  if (Date.now() < roleUntil) {
    h += `<p class="goal">${seat.role === 'blue'
      ? `Objectif : faire valider les ${n} correctifs avant la fin du sprint 4, sans faire inspecter le P0.`
      : 'Objectif : faire inspecter le P0, ou empêcher la validation de tous les correctifs d’ici la fin du sprint 4.'}</p>`;
  }
  h += `<div class="comp"><span class="lbl">Mes tickets (${seat.hand.length})</span>${c.fix ? `<span class="chip fix">${plural(c.fix, 'correctif')}</span>` : ''}${c.none ? `<span class="chip none">${c.none} sans impact</span>` : ''}${c.p0 ? '<span class="chip p0">P0</span>' : ''}${!seat.hand.length ? '<span class="muted">aucun</span>' : ''}</div>`;
  if (S.phase === 'declare' && !seat.decl) h += standup(seat);
  else if (S.phase === 'declare') h += `<p class="note">Stand-up publié : <b>${esc(G.declText(seat.decl))}</b>. En attente des autres intervenants.</p>`;
  else if (seat.decl) h += `<p class="note">Votre stand-up : ${esc(G.declText(seat.decl))}.</p>`;
  if (S.phase === 'cut' && S.pliers === me) {
    h += '<div class="box"><h3>Vous êtes relecteur</h3><p class="note">Sélectionnez un ticket chez un collègue dans la liste des intervenants, puis validez l’inspection en bas de l’écran.</p></div>';
  }
  if (S.phase === 'sprint') h += '<p class="note">Fin du sprint : redistribution des tickets restants…</p>';
  return h;
}

// Brouillon du stand-up, pré-rempli avec la vraie composition à chaque nouveau sprint.
function getDraft(seat) {
  const key = `${S.gameNo}-${S.round}`;
  const c = seat.comp || { fix: 0, p0: false };
  if (!draft || draft.key !== key) draft = { key, d: c.fix, p: c.p0 };
  const max = seat.hand.length - (draft.p ? 1 : 0);
  if (draft.d > max) draft.d = Math.max(0, max);
  return draft;
}

function standup(seat) {
  const h = seat.hand.length;
  getDraft(seat);
  const max = h - (draft.p ? 1 : 0);
  let seg = '';
  for (let k = 0; k <= h; k++) {
    seg += `<button type="button" data-act="d" data-v="${k}" class="${draft.d === k ? 'on' : ''}" ${k > max ? 'disabled' : ''} aria-pressed="${draft.d === k}">${k}</button>`;
  }
  return `<div class="box"><h3>Stand-up du sprint ${S.round}</h3><div><p class="hint" style="margin-bottom:6px">Correctifs annoncés</p><div class="seg" role="group" aria-label="Correctifs annoncés">${seg}</div></div><label class="sw"><input type="checkbox" id="suP" ${draft.p ? 'checked' : ''}> Je signale le P0</label><p class="hint">Pré-rempli avec votre composition réelle : vous pouvez annoncer autre chose.</p></div>`;
}

function renderTeam() {
  const el = $('team');
  if (!S) return;
  const n = S.seats.length;
  let h;
  if (S.phase === 'lobby') {
    h = `<div class="card-h"><h2>Intervenants</h2><span class="muted">${Math.max(G.CFG.minSeats, S.peers.length)} postes prévus</span></div>`;
    const rows = S.peers.map((p) => `<div class="row${p.cid === cid ? ' me' : ''}">${avatar(p.name)}<div><div class="r-top"><b>${esc(p.name)}</b>${p.cid === cid ? '<span class="tag you">vous</span>' : ''}${emoTag(p.cid)}</div><div class="r-sub">${p.pend ? 'Reconnexion…' : 'En ligne'}</div></div></div>`);
    for (let k = S.peers.length; k < G.CFG.minSeats; k++) {
      rows.push(`<div class="row">${avatar('Auto', true)}<div><div class="r-top"><b>Poste automatique</b><span class="tag">auto</span></div><div class="r-sub">Tenu par la réponse automatique si personne ne le prend</div></div></div>`);
    }
    el.innerHTML = h + `<div class="rows">${rows.join('')}</div>`;
    return;
  }
  const autos = S.seats.filter(G.isAuto).length;
  const wait = S.phase === 'declare' ? S.seats.filter((s) => !s.decl).length : 0;
  const right = wait ? `${wait} stand-up${wait > 1 ? 's' : ''} en attente` : `${plural(n, 'poste')}${autos ? ` · ${autos} en auto` : ''}`;
  h = `<div class="card-h"><h2>Intervenants</h2><span class="muted">${right}</span></div>`;
  if (S.phase === 'cut' && S.pliers === me) {
    h += '<div class="flash info">Choisissez un ticket à inspecter chez un collègue.</div>';
  }
  h += `<div class="rows${S.phase === 'cut' && S.pliers === me ? ' pick' : ''}">${S.seats.map(seatRow).join('')}</div>`;
  const obs = S.peers.filter((p) => !S.seats.some((s) => s.cid === p.cid));
  if (obs.length) h += `<div class="obs">Observateurs : ${obs.map((p) => `<span>${esc(p.name)}${emoTag(p.cid)}</span>`).join('')}</div>`;
  el.innerHTML = h;
}

function emoTag(c) {
  const em = c && emos.get(c);
  return em && em.until > Date.now() ? ` <span class="emo">${esc(em.e)}</span>` : '';
}

function seatRow(s, i) {
  const nm = G.seatName(S, s);
  const isMe = i === me;
  const open = S.phase === 'end';
  const tags = [];
  if (isMe) tags.push('<span class="tag you">vous</span>');
  if (!s.cid) tags.push('<span class="tag">auto</span>');
  else if (s.away != null) tags.push('<span class="tag">absent · auto</span>');
  if (S.pliers === i && !open) tags.push('<span class="tag rel">Relecteur</span>');
  if (open && s.role) tags.push(`<span class="tag ${s.role}">${s.role === 'blue' ? 'Fiabilité' : 'Chaos'}</span>`);
  let sub = s.decl ? `<span class="lab">Annonce</span> ${esc(G.declText(s.decl))}` : S.phase === 'declare' ? '<span class="lab">Annonce</span> en attente…' : '<span class="lab">Annonce</span> aucune';
  if (S.phase === 'cut' && S.pliers === i) sub = '<span class="doing">Choisit un ticket…</span> · ' + sub;
  const gaps = G.gapRounds(S, i);
  if (gaps.includes(S.round)) sub += ' <span class="tag warn">Écart</span>';
  else if (gaps.length) sub += ` <span class="tag warn">Écart au sprint ${gaps.join(', ')}</span>`;
  const canPick = S.phase === 'cut' && S.pliers === me && me >= 0 && i !== me;
  const tix = s.hand.map((x) => {
    if (open) return `<span class="tk ${x.c}">#${esc(x.i)}</span>`;
    const on = sel && sel.t === i && sel.tk === x.i;
    return `<button class="tk${on ? ' on' : ''}" type="button" data-t="${i}" data-tk="${esc(x.i)}" ${canPick ? '' : 'disabled'} aria-label="Ticket ${esc(x.i)} de ${esc(nm)}">${ICON_TK}#${esc(x.i)}</button>`;
  }).join('');
  const recent = Date.now() < flashUntil && S.last;
  const rev = s.rev.map((x) => {
    const isNew = recent && S.last.from === i && S.last.i === x.i;
    const txt = x.c === 'fix' ? '✓' : x.c === 'p0' ? 'P0' : '–';
    return `<span class="rv ${x.c}${isNew ? ' new' : ''}" title="${esc(G.CARD[x.c])} · sprint ${x.r}">${txt}</span>`;
  }).join('');
  const tixLab = tix ? '<span class="lab">Cachés</span>' : '';
  const revLab = rev ? '<span class="lab">Inspectés</span>' : '';
  const cls = `row${isMe ? ' me' : ''}${S.pliers === i && S.phase === 'cut' ? ' active' : ''}${recent && S.last.from === i ? ' target' : ''}`;
  return `<div class="${cls}">${avatar(nm, G.isAuto(s))}<div><div class="r-top"><b>${esc(nm)}</b>${tags.join('')}${emoTag(s.cid)}</div><div class="r-sub">${sub}</div><div class="r-tix">${tixLab}${tix}${rev ? `${tix ? '<span class="sep"></span>' : ''}${revLab}${rev}` : ''}</div></div></div>`;
}

function renderJournal() {
  const el = $('journal');
  if (!S) return;
  const items = S.log.slice().reverse();
  const shown = logAll ? items : items.slice(0, 8);
  const li = shown.map((l) => `<li class="k-${esc(l.k)}"><time>${hhmm(l.at - off)}</time><span class="d"></span><span>${esc(l.text)}</span></li>`).join('')
    || '<li><time></time><span class="d"></span><span class="muted">Aucune activité pour le moment.</span></li>';
  const more = items.length > 8 ? `<button class="more" data-act="log" type="button">${logAll ? 'Réduire' : `Afficher tout (${items.length})`}</button>` : '';
  el.innerHTML = `<div class="card-h"><h2>Journal d’activité</h2><span class="muted">INC-${S.inc}</span></div><ol class="log">${li}</ol>${more}`;
}

function renderFoot() {
  $('foot').innerHTML = `<span>Salle #${esc(room)}</span><button class="link" data-act="newroom" type="button">Créer une salle privée</button>`;
}

function cta() {
  if (!S) return null;
  const seat = me >= 0 ? S.seats[me] : null;
  if (S.phase === 'lobby') return { label: `Démarrer la revue · ${Math.max(G.CFG.minSeats, S.peers.length)} postes`, run: () => net.act({ a: 'start' }) };
  if (S.phase === 'end') return { label: 'Ouvrir un nouvel incident', run: () => net.act({ a: 'start' }) };
  if (!seat) return null;
  if (S.phase === 'declare' && !seat.decl) {
    const d = getDraft(seat);
    return { label: `Publier le stand-up : ${plural(d.d, 'correctif')}${d.p ? ' + P0' : ''}`, run: () => net.act({ a: 'declare', d: d.d, p: d.p }) };
  }
  if (S.phase === 'cut' && S.pliers === me) {
    if (validSel()) {
      const t = sel.t;
      const tk = sel.tk;
      return { label: `Inspecter #${tk} · ${name(t)}`, run: () => { net.act({ a: 'cut', target: t, tk }); sel = null; } };
    }
    return { label: 'Sélectionnez un ticket chez un collègue', disabled: true };
  }
  return null;
}

function renderBar() {
  const b = $('cta');
  const c = cta();
  if (!c) {
    b.hidden = true;
    return;
  }
  b.hidden = false;
  b.textContent = c.label;
  b.disabled = !!c.disabled || (Date.now() < busyUntil && c.label === busyLabel);
  b._run = c.run;
}

function notify() {
  const need = needsMe();
  document.title = `${need ? '(1) ' : ''}Revue d’incidents — Plateforme Run`;
  const key = need ? `${S.gameNo}-${S.round}-${S.phase}-${S.cuts}` : '';
  if (need && key !== lastNeed && navigator.userActivation?.hasBeenActive) {
    try { navigator.vibrate?.(40); } catch {}
  }
  lastNeed = key;
}

// ---------- interactions ----------
const reacts = $('reacts');
reacts.innerHTML = G.EMOJIS.map((e) => `<button class="re" type="button" data-emo="${e}" aria-label="Réagir ${e}">${e}</button>`).join('');
let emoAt = 0;
reacts.addEventListener('click', (e) => {
  const b = e.target.closest('[data-emo]');
  if (!b || !net) return;
  if (Date.now() - emoAt < 1100) return;
  emoAt = Date.now();
  net.emo(b.dataset.emo);
});

$('cta').addEventListener('click', () => {
  const b = $('cta');
  if (b.disabled || !b._run || !net) return;
  busyUntil = Date.now() + 1200;
  busyLabel = b.textContent;
  b._run();
  renderBar();
  setTimeout(renderBar, 1250);
});

document.addEventListener('click', (e) => {
  const tk = e.target.closest('[data-tk]');
  if (tk && !tk.disabled) {
    const t = Number(tk.dataset.t);
    const id = tk.dataset.tk;
    sel = sel && sel.t === t && sel.tk === id ? null : { t, tk: id };
    renderTeam();
    renderBar();
    return;
  }
  const b = e.target.closest('[data-act]');
  if (!b) return;
  const a = b.dataset.act;
  if (a === 'rename') {
    editing = !editing;
    renderMine();
    if (editing) $('nameIn')?.focus();
  } else if (a === 'role') {
    roleUntil = Date.now() < roleUntil ? 0 : Date.now() + 5000;
    renderMine();
  } else if (a === 'd' && draft) {
    draft.d = Number(b.dataset.v);
    renderMine();
    renderBar();
  } else if (a === 'log') {
    logAll = !logAll;
    renderJournal();
  } else if (a === 'newroom') {
    location.hash = rid(6);
    location.reload();
  }
});

document.addEventListener('change', (e) => {
  if (e.target.id === 'suP' && draft) {
    draft.p = e.target.checked;
    renderMine();
    renderBar();
  }
});

document.addEventListener('submit', (e) => {
  if (e.target.closest('[data-form="join"]')) {
    e.preventDefault();
    myName = G.cleanName($('joinIn').value) || defaultName;
    store.set(nameKey, myName);
    joined = true;
    joinAt = Date.now();
    editing = false;
    $('joinIn').blur();
    $('mine').innerHTML = '<div class="skel">Connexion à la salle…</div>';
    $('meta').innerHTML = '<span class="pill">Connexion à la salle…</span>';
    boot();
    return;
  }
  const f = e.target.closest('[data-form="name"]');
  if (!f) return;
  e.preventDefault();
  const v = G.cleanName($('nameIn').value);
  if (v) {
    myName = v;
    store.set(nameKey, v);
    net?.setName(v);
  }
  editing = false;
  $('nameIn').blur();
  render();
});

$('invite').addEventListener('click', async () => {
  const url = `${location.origin}${location.pathname}#${room}`;
  try {
    await navigator.clipboard.writeText(url);
    toast('Lien de la salle copié');
  } catch {
    toast(url);
  }
});

$('ovB').addEventListener('click', () => location.reload());
addEventListener('hashchange', () => location.reload());

const vis = () => joined && net?.setVisible(document.visibilityState === 'visible');
document.addEventListener('visibilitychange', vis);
addEventListener('pagehide', (e) => {
  if (!joined || !net) return;
  if (e.persisted) net.setVisible(false);
  else net.leave();
});
addEventListener('pageshow', vis);

// barre d'action fixe : réserver sa hauteur en bas de page
new ResizeObserver(() => { document.body.style.paddingBottom = `${$('ab').offsetHeight + 12}px`; }).observe($('ab'));

// horloge de l'interface : SLA, rôle affiché temporairement
setInterval(() => {
  updateSla();
  if (joined && !S && joinAt && Date.now() - joinAt > 15000 && !$('stuck')) {
    $('mine').innerHTML = '<div class="skel" id="stuck"><b>Connexion impossible pour l’instant.</b><br>La liaison directe entre appareils semble bloquée par ce réseau (Wi-Fi d’entreprise, VPN, navigateur restreint). La page réessaie toute seule ; sinon, passez en 4G/5G ou sur un autre réseau.<br><small id="errd"></small></div>';
  }
  if ($('errd') && window.__rincErr) $('errd').textContent = 'Détail technique : ' + window.__rincErr;
  if (roleUntil && Date.now() > roleUntil) {
    roleUntil = 0;
    renderMine();
  }
}, 250);

async function boot() {
  net = await makeNet();
  if (!net) {
    overlay('Connexion impossible', 'Le module de connexion n’a pas pu être chargé. Vérifiez votre réseau puis rechargez la page.');
    $('ovB').textContent = 'Recharger';
    return;
  }
  net.start();
  net.setVisible(document.visibilityState === 'visible');
}

if (!joined) {
  renderJoin();
  setTimeout(() => $('joinIn')?.focus(), 50);
} else {
  boot();
}
