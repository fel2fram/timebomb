// Interface « revue d'incidents » : rendu de l'état reçu de l'hôte et saisie des actions.
import { Net, rid } from './net.js?v=10';
import { makeAblyPeer } from './ably-peer.js?v=10';
import * as G from './game.js?v=10';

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
const room = window.Mots?.lire(location.hash) || location.hash.slice(1).toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 16) || 'general';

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
let sel = null; // collègue sélectionné (index de siège)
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
    if (!window.AblyPubSub && !(await loadScript('vendor/ably-device.min.js?v=10'))) return null;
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

const canPick = () => S && S.phase === 'cut' && me >= 0 && S.pliers === me;
function validSel() {
  return canPick() && sel != null && sel !== me && !!S.seats[sel] && S.seats[sel].hand.length > 0;
}

function needsMe() {
  if (!S || me < 0) return false;
  const s = S.seats[me];
  return (S.phase === 'declare' && !s.decl) || canPick();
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
  renderNow();
  renderMine();
  renderTeam();
  renderJournal();
  renderBar();
  notify();
}

function renderConn() {
  const map = { connecting: ['', 'Connexion…'], online: ['ok', 'En ligne'], offline: ['bad', 'Hors ligne'], dup: ['bad', 'Session reprise ailleurs'] };
  const [cls, txt] = map[status] || map.connecting;
  const el = $('conn');
  el.className = 'conn ' + cls;
  el.lastElementChild.textContent = txt;
}

function renderHead() {
  $('crumb').textContent = `INC-${S.inc}`;
  $('title').textContent = S.title || 'Revue d’incidents';
  const online = S.peers.filter((p) => !p.pend).length;
  $('meta').textContent = `Plateforme · Équipe Run · ${online} en ligne · salle #${room}`;
  const ps = S.peers.filter((p) => !p.pend);
  $('presence').innerHTML = ps.slice(0, 5).map((p) => avatar(p.name)).join('') + (ps.length > 5 ? `<span class="av" style="--h:215">+${ps.length - 5}</span>` : '');
}

// Bandeau : une phrase pour qui doit agir, l'état de la partie, le chrono, la dernière inspection.
function renderNow() {
  const el = $('now');
  const n = S.seats.length;
  let who = null;
  let t;
  let sub = '';
  let cls = 'now';
  if (S.phase === 'lobby') {
    const k = S.peers.length;
    t = 'En attente du démarrage';
    sub = `${plural(k, 'participant')} connecté${k > 1 ? 's' : ''} · ${Math.max(G.CFG.minSeats, k)} postes, les places vides sont tenues par la réponse automatique`;
  } else if (S.phase === 'declare') {
    const wait = S.seats.filter((s) => !s.decl);
    const mine = me >= 0 && !S.seats[me].decl;
    if (mine) cls += ' me';
    t = mine ? 'À vous : annoncez vos tickets (stand-up)' : 'Stand-up : chacun annonce ses tickets';
    sub = `Sprint ${S.round}/${G.CFG.rounds} · correctifs ${S.fixes}/${n} · en attente : ${wait.map((s) => G.seatName(S, s)).join(', ')}`;
  } else if (S.phase === 'cut' || S.phase === 'reveal') {
    const r = S.seats[S.pliers];
    who = G.seatName(S, r);
    const mine = S.phase === 'cut' && S.pliers === me;
    if (mine) cls += ' me';
    if (S.phase === 'reveal') t = `${who} devient relecteur`;
    else t = mine ? 'À vous : touchez la carte d’un collègue pour inspecter un de ses tickets' : `${who} choisit chez qui inspecter${G.isAuto(r) ? ' (auto)' : ''}`;
    sub = `Sprint ${S.round}/${G.CFG.rounds} · revue ${Math.min(n, S.cuts + (S.phase === 'cut' ? 1 : 0))}/${n} · correctifs ${S.fixes}/${n}`;
  } else if (S.phase === 'sprint') {
    t = `Fin du sprint ${S.round} : redistribution des tickets`;
    sub = `Correctifs ${S.fixes}/${n} · ${G.CFG.rounds - S.round} sprint${G.CFG.rounds - S.round > 1 ? 's' : ''} restant${G.CFG.rounds - S.round > 1 ? 's' : ''}`;
  } else {
    cls += S.winner === 'blue' ? ' end-blue' : ' end-red';
    t = S.winner === 'blue' ? 'Incident résolu : victoire de l’équipe Fiabilité' : 'Incident escaladé : victoire de l’équipe Chaos';
    sub = S.why === 'p0' ? 'Le P0 a été inspecté.' : S.why === 'fixes' ? 'Tous les correctifs ont été validés.' : 'Le sprint 4 s’est terminé avant tous les correctifs.';
    const seat = me >= 0 ? S.seats[me] : null;
    if (seat) sub += ` Vous étiez ${seat.role === 'blue' ? 'Fiabilité' : 'Chaos'} : ${seat.role === S.winner ? 'gagné' : 'perdu'}.`;
  }
  el.className = cls;
  let h = `<div class="now-main">${who ? avatar(who, G.isAuto(S.seats[S.pliers])) : ''}<div class="now-txt"><div class="now-t">${esc(t)}</div><div class="now-s">${esc(sub)}</div></div><div class="sla" id="sla"></div></div>`;
  const L = S.last;
  if (L && S.phase !== 'lobby') {
    h += `<div class="now-last">Dernière inspection : <b>${esc(name(L.by))}</b> → ticket de <b>${esc(name(L.from))}</b> <span class="res ${L.card}">${esc(G.CARD[L.card])}</span></div>`;
  }
  el.innerHTML = h;
  updateSla();
}

function updateSla() {
  const el = $('sla');
  if (!el) return;
  if (!S || !(S.phase === 'declare' || S.phase === 'cut')) { el.innerHTML = ''; return; }
  if (S.phase === 'cut' && G.isAuto(S.seats[S.pliers])) { el.innerHTML = '<small>auto</small>'; return; }
  const rem = Math.max(0, S.deadline - (Date.now() + off));
  const sec = Math.ceil(rem / 1000);
  el.className = 'sla' + (rem < 5000 ? ' hot' : rem < 15000 ? ' warn' : '');
  el.innerHTML = `<b>${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}</b><small>SLA</small>`;
}

// Mon poste : nom, affectation, composition ; stand-up en ligne quand il faut annoncer.
function renderMine() {
  const el = $('mine');
  if (document.activeElement && document.activeElement.id === 'nameIn') return;
  const seat = me >= 0 ? S.seats[me] : null;
  const nm = myName || defaultName;
  let h = `<div class="me-who">${avatar(nm)}<b>${esc(nm)}</b><button class="link" data-act="rename" type="button">Modifier</button></div>`;
  if (editing) h += `<form class="namef" data-form="name"><input id="nameIn" maxlength="24" autocomplete="nickname" placeholder="Votre nom" value="${esc(myName)}" aria-label="Votre nom"><button class="btn" type="submit">OK</button></form>`;
  if (seat && seat.role && S.phase !== 'lobby') {
    const show = Date.now() < roleUntil || S.phase === 'end';
    h += show
      ? `<button class="role ${seat.role}" data-act="role" type="button">Équipe ${seat.role === 'blue' ? 'Fiabilité' : 'Chaos'}</button>`
      : `<button class="role" data-act="role" type="button">${ICON_LOCK} Mon équipe</button>`;
  }
  if (seat && G.inGame(S)) {
    const c = seat.comp || { fix: 0, none: 0, p0: false };
    h += `<div class="comp">Mes ${seat.hand.length} tickets :${c.fix ? `<span class="chip fix">${plural(c.fix, 'correctif')}</span>` : ''}${c.none ? `<span class="chip none">${c.none} sans impact</span>` : ''}${c.p0 ? '<span class="chip p0">P0</span>' : ''}</div>`;
    if (S.phase === 'declare' && !seat.decl) h += standup(seat);
  } else if (!seat && G.inGame(S)) {
    h += '<span class="note">Observateur : un poste vous sera attribué dès qu’un poste auto se libère.</span>';
  }
  el.innerHTML = h;
}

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
  for (let k = 0; k <= h; k++) seg += `<button type="button" data-act="d" data-v="${k}" class="${draft.d === k ? 'on' : ''}" ${k > max ? 'disabled' : ''} aria-pressed="${draft.d === k}">${k}</button>`;
  return `<div class="su"><span class="su-l">Correctifs annoncés</span><div class="seg" role="group" aria-label="Correctifs annoncés">${seg}</div><label class="sw"><input type="checkbox" id="suP" ${draft.p ? 'checked' : ''}> P0</label></div>`;
}

// Intervenants : une carte par poste, en grille qui tient dans l'écran.
function renderTeam() {
  const el = $('team');
  if (!S) return;
  if (S.phase === 'lobby') {
    const cards = S.peers.map((p) => `<div class="seat${p.cid === cid ? ' me' : ''}"><div class="s-top">${avatar(p.name)}<span class="s-name">${esc(p.name)}</span>${p.cid === cid ? '<span class="tag you">vous</span>' : ''}${emoTag(p.cid)}</div><div class="s-ann">${p.pend ? 'Reconnexion…' : 'En ligne'}</div></div>`);
    for (let k = S.peers.length; k < G.CFG.minSeats; k++) cards.push(`<div class="seat"><div class="s-top">${avatar('Auto', true)}<span class="s-name">Poste automatique</span><span class="tag">auto</span></div><div class="s-ann">Tenu par un bot si personne ne le prend</div></div>`);
    setCols(el, cards.length);
    el.innerHTML = cards.join('');
    return;
  }
  const cards = S.seats.map(seatCard);
  const obs = S.peers.filter((p) => !S.seats.some((s) => s.cid === p.cid));
  setCols(el, cards.length);
  el.innerHTML = cards.join('') + (obs.length ? `<div class="obs">Observateurs : ${obs.map((p) => `${esc(p.name)}${emoTag(p.cid)}`).join(', ')}</div>` : '');
}

// colonnes : assez pour que toutes les cartes tiennent sans défiler
function setCols(el, k) {
  const w = el.clientWidth || window.innerWidth;
  const maxCols = Math.max(1, Math.min(k, Math.floor(w / 165)));
  const rows = Math.ceil(k / maxCols);
  el.style.setProperty('--cols', Math.ceil(k / rows));
}

function emoTag() {
  return '';
}

// étiquettes posées sur le siège i, regroupées par type
function labelTags(i) {
  const by = {};
  for (const x of S.labels || []) if (x.t === i) (by[x.l] ||= []).push(S.names[x.by] || 'Invité');
  return Object.entries(by).map(([l, who]) => `<span class="lbl l-${l}" title="${esc(G.LABELS[l])} : ${esc(who.join(', '))}">${esc(G.LABELS[l])} · ${esc(who.join(', '))}</span>`).join('');
}

function seatCard(s, i) {
  const nm = G.seatName(S, s);
  const open = S.phase === 'end';
  const recent = Date.now() < flashUntil && S.last;
  const tags = [];
  if (i === me) tags.push('<span class="tag you">vous</span>');
  if (!s.cid) tags.push('<span class="tag">auto</span>');
  else if (s.away != null) tags.push('<span class="tag">absent</span>');
  if (S.pliers === i && !open) tags.push('<span class="tag rel">Relecteur</span>');
  if (open && s.role) tags.push(`<span class="tag ${s.role}">${s.role === 'blue' ? 'Fiabilité' : 'Chaos'}</span>`);
  const gaps = G.gapRounds(S, i);
  let ann = s.decl ? `Annonce : <b>${s.decl.d} ✓</b>${s.decl.p ? ' · <b>P0</b>' : ''}` : S.phase === 'declare' ? 'Annonce en attente…' : 'Pas d’annonce';
  if (gaps.length) ann += ' <span class="tag warn">Écart</span>';
  const hidden = open
    ? s.hand.map((x) => `<span class="rv ${x.c}">${x.c === 'fix' ? '✓' : x.c === 'p0' ? 'P0' : '–'}</span>`).join('')
    : s.hand.map(() => '<span class="hid"></span>').join('');
  const rev = s.rev.map((x) => {
    const isNew = recent && S.last.from === i && S.last.i === x.i;
    return `<span class="rv ${x.c}${isNew ? ' new' : ''}" title="${esc(G.CARD[x.c])}">${x.c === 'fix' ? '✓' : x.c === 'p0' ? 'P0' : '–'}</span>`;
  }).join('');
  const pickable = canPick() && i !== me && s.hand.length > 0;
  let cls = 'seat';
  if (i === me) cls += ' me';
  if (S.pliers === i && S.phase === 'cut') cls += ' active';
  if (recent && S.last.from === i) cls += ' target';
  if (pickable) cls += sel === i ? ' sel' : ' pick';
  const lblBtn = me >= 0 && i !== me ? `<button type="button" class="lbl-btn" data-label="${i}" aria-label="Étiqueter ${esc(nm)}" title="Étiqueter"><svg width="13" height="13" viewBox="0 0 16 16" aria-hidden="true"><path d="M2 2.5h5.5l6.5 6.5-5 5-6.5-6.5z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><circle cx="5.2" cy="5.7" r="1.1" fill="currentColor"/></svg><span class="lbl-txt">Étiqueter</span></button>` : '';
  const labels = labelTags(i);
  const body = `<div class="s-top">${avatar(nm, G.isAuto(s))}<span class="s-name">${esc(nm)}</span>${tags.join('')}${lblBtn}</div><div class="s-ann">${ann}</div><div class="s-tix" title="Tickets cachés, puis tickets inspectés">${hidden}${rev ? `<span class="vsep"></span>${rev}` : ''}</div>${labels ? `<div class="s-lbl">${labels}</div>` : ''}`;
  return pickable
    ? `<div class="${cls}" data-pick="${i}" role="button" tabindex="0" aria-label="Inspecter un ticket de ${esc(nm)}">${body}</div>`
    : `<div class="${cls}">${body}</div>`;
}

function renderJournal() {
  const items = S.log.slice().reverse();
  $('log').innerHTML = items.map((l) => `<li class="k-${esc(l.k)}"><time>${hhmm(l.at - off)}</time><span class="d"></span><span>${esc(l.text)}</span></li>`).join('')
    || '<li><time></time><span class="d"></span><span class="muted">Aucune activité pour le moment.</span></li>';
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
    return { label: `Publier : ${plural(d.d, 'correctif')}${d.p ? ' + P0' : ''}`, run: () => net.act({ a: 'declare', d: d.d, p: d.p }) };
  }
  if (canPick()) {
    if (validSel()) {
      const t = sel;
      return {
        label: `Inspecter un ticket de ${name(t)}`,
        run: () => {
          const h = S.seats[t].hand;
          net.act({ a: 'cut', target: t, tk: h[Math.floor(Math.random() * h.length)].i });
          sel = null;
        },
      };
    }
    return { label: 'Touchez la carte d’un collègue', disabled: true };
  }
  return null;
}

function renderBar() {
  const b = $('cta');
  const c = cta();
  $('ab').hidden = !c;
  if (!c) { b.hidden = true; return; }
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

function renderJoin() {
  $('now').innerHTML = '<div class="now-main"><div class="now-txt"><div class="now-t">Rejoindre la revue</div><div class="now-s">Indiquez le nom affiché aux autres intervenants.</div></div></div>';
  $('mine').innerHTML = '<form class="namef" data-form="join"><input id="joinIn" maxlength="24" autocomplete="nickname" placeholder="Votre nom" aria-label="Votre nom"><button class="btn primary" type="submit">Rejoindre</button></form>';
  $('team').innerHTML = '';
  $('log').innerHTML = '<li><time></time><span class="d"></span><span class="muted">Disponible après connexion.</span></li>';
}

// ---------- interactions ----------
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
  if (e.target.closest('[data-close]')) {
    $('side').classList.remove('open');
    $('rules').hidden = true;
    $('labelSheet').hidden = true;
    return;
  }
  const lb = e.target.closest('[data-label]');
  if (lb) { openLabel(Number(lb.dataset.label)); return; }
  const lo = e.target.closest('[data-l]');
  if (lo) {
    net?.act({ a: 'label', target: labelFor, l: lo.dataset.l });
    $('labelSheet').hidden = true;
    return;
  }
  const pk = e.target.closest('[data-pick]');
  if (pk) {
    const t = Number(pk.dataset.pick);
    sel = sel === t ? null : t;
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
  } else if (a === 'newroom') {
    location.hash = Mots.code();
    location.reload();
  }
});
let labelFor = -1;
function openLabel(i) {
  if (!S || !S.seats[i]) return;
  labelFor = i;
  const mine = (S.labels || []).find((x) => x.by === cid && x.t === i);
  $('labelT').textContent = `Étiqueter ${G.seatName(S, S.seats[i])}`;
  $('labelOpts').innerHTML = Object.entries(G.LABELS).map(([k, v]) => `<button type="button" class="btn lbl-opt l-${k}${mine && mine.l === k ? ' on' : ''}" data-l="${k}">${esc(v)}</button>`).join('')
    + (mine ? '<button type="button" class="btn ghost" data-l="">Retirer mon étiquette</button>' : '');
  $('labelSheet').hidden = false;
}
$('labelSheet').addEventListener('click', (e) => { if (e.target.id === 'labelSheet') $('labelSheet').hidden = true; });
document.addEventListener('keydown', (e) => {
  const pk = e.target.closest && e.target.closest('[data-pick]');
  if (pk && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); pk.click(); }
});

$('openLog').addEventListener('click', () => $('side').classList.add('open'));
$('openRules').addEventListener('click', () => { $('rules').hidden = false; });
$('rules').addEventListener('click', (e) => { if (e.target.id === 'rules') $('rules').hidden = true; });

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
    $('joinIn').blur();
    $('mine').innerHTML = '<span class="skel">Connexion à la salle…</span>';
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
addEventListener('resize', () => { if (S) renderTeam(); });

const vis = () => joined && net?.setVisible(document.visibilityState === 'visible');
document.addEventListener('visibilitychange', vis);
addEventListener('pagehide', (e) => {
  if (!joined || !net) return;
  if (e.persisted) net.setVisible(false);
  else net.leave();
});
addEventListener('pageshow', vis);

setInterval(() => {
  updateSla();
  if (roleUntil && Date.now() > roleUntil) {
    roleUntil = 0;
    renderMine();
  }
  if (joined && !S && joinAt && Date.now() - joinAt > 15000 && !$('stuck')) {
    $('mine').innerHTML = '<span class="note" id="stuck"><b>Connexion impossible pour l’instant.</b> La page réessaie toute seule ; sinon, essayez un autre réseau (4G/5G). <small id="errd"></small></span>';
  }
  if ($('errd') && window.__rincErr) $('errd').textContent = 'Détail : ' + window.__rincErr;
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
