// Affichage, commandes, réseau. L'hôte (rouge) simule ; l'invité (jaune) envoie ses touches et reçoit des instantanés.
{
  const { T, Game, Bot } = Sim, $ = id => document.getElementById(id);
  const cv = $('c'), g = cv.getContext('2d'), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const ONLINE_URL = 'https://fel2fram.github.io/timebomb/perches/';
  const canP2P = /github\.io$|^localhost$|^127\./.test(location.hostname);
  const touch = matchMedia('(pointer:coarse)').matches;

  let mode = 'demo', game = new Game(), bots = [new Bot(0, .5), new Bot(1, .5)], me = 0;
  let view = game.snapshot(), prev = view, acc = 0, trail = [], confetti = [], shake = 0;

  // ---------- commandes ----------
  const zero = () => ({ l: 0, r: 0, u: 0, d: 0 }), down = new Set(), pad = zero();
  const MAP = [{ KeyA: 'l', KeyD: 'r', KeyW: 'u', KeyS: 'd' }, { ArrowLeft: 'l', ArrowRight: 'r', ArrowUp: 'u', ArrowDown: 'd' }];
  addEventListener('keydown', e => { if (MAP[0][e.code] || MAP[1][e.code]) { if (mode !== 'demo') e.preventDefault(); down.add(e.code); audio(); } });
  addEventListener('keyup', e => down.delete(e.code));
  const letGo = () => { down.clear(); Object.assign(pad, zero()); document.querySelectorAll('#pad .on').forEach(b => b.classList.remove('on')); };
  addEventListener('blur', letGo);
  const keys = i => { const o = zero(); for (const c in MAP[i]) if (down.has(c)) o[MAP[i][c]] = 1; return o; };
  const mine = () => { const a = keys(0), b = keys(1), o = zero(); for (const k in o) o[k] = a[k] | b[k] | pad[k]; return o; };
  document.querySelectorAll('#pad button').forEach(b => {
    // « Avancer » est vers l'adversaire : à droite pour rouge, à gauche pour jaune
    const k = b.dataset.k, set = v => e => { e.preventDefault(); pad[k] = v; b.classList.toggle('on', !!v); audio(); };
    b.addEventListener('pointerdown', e => { b.setPointerCapture(e.pointerId); set(1)(e); });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, set(0));
    b.addEventListener('contextmenu', e => e.preventDefault());
  });
  const labels = () => { const L = document.querySelector('[data-k=l]'), R = document.querySelector('[data-k=r]');
    L.lastChild.textContent = me ? 'Avancer' : 'Reculer'; R.lastChild.textContent = me ? 'Reculer' : 'Avancer'; 
    for (const k of 'ud') document.querySelector(`[data-k=${k}] svg`).style.transform = me ? 'scaleX(-1)' : ''; };

  // ---------- son ----------
  let ac = null, sound = true;
  function audio() { if (!ac) try { ac = new (window.AudioContext || webkitAudioContext)(); } catch { } if (ac?.state === 'suspended') ac.resume(); }
  const tone = (f, f2, d, type = 'sine', v = .2, at = 0) => {
    if (!ac || !sound || mode === 'demo') return;
    const o = ac.createOscillator(), a = ac.createGain(), t = ac.currentTime + at;
    o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f2, t + d);
    a.gain.setValueAtTime(v, t); a.gain.exponentialRampToValueAtTime(.001, t + d); o.connect(a).connect(ac.destination); o.start(t); o.stop(t + d);
  };
  const fx = e => {
    if (e === 'kick') { tone(190, 70, .18, 'triangle', .35); shake = Math.max(shake, .12); }
    if (e === 'knock') { tone(320, 60, .3, 'square', .08); shake = .25; }
    if (e === 'goal') { [523, 659, 784, 1047].forEach((f, i) => tone(f, f, .3, 'triangle', .16, i * .09)); shake = .3; burst(); }
  };
  $('snd').onclick = () => { sound = !sound; $('snd').textContent = 'Son : ' + (sound ? 'oui' : 'non'); audio(); };

  // ---------- réseau ----------
  let peer = null, conn = null, lastRx = 0, remote = zero(), buf = [], offset = null, evq = [], rematch = false;
  const code = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), v => 'abcdefghjkmnpqrstuvwxyz23456789'[v % 31]).join('');
  const ID = c => 'perches-fel2fram-' + c;
  const net = t => $('net').textContent = t;
  const PO = window.PEER_OPTS || {};
  function closeNet() { const p = peer; peer = conn = null; p?.destroy(); buf = []; offset = null; net(''); }
  function wait(text, link) { $('home').hidden = true; $('wait').hidden = false; $('menu').hidden = false; $('wtext').textContent = text; $('link').hidden = $('share').hidden = !link; if (link) $('link').value = link; }
  const FAIL = "Connexion impossible. Un VPN ou un pare-feu d'entreprise peut bloquer le jeu : essaie en 4G ou sur un autre Wi-Fi.";
  function host() {
    closeNet(); toDemo(); const c = code(), p = peer = new Peer(ID(c), PO);
    wait('Ouverture de la partie…');
    p.on('open', () => { if (p === peer && !conn) wait("Envoie ce lien à ton adversaire. La partie démarre dès qu'il l'ouvre. Garde cette page ouverte.", location.href.split('#')[0] + '#' + c); });
    p.on('connection', k => {
      k.on('open', () => {
        if (p !== peer) return;
        if (conn?.open && conn !== k && performance.now() - lastRx < 4000) { k.send({ full: 1 }); setTimeout(() => k.close(), 500); return; }
        const resume = mode === 'host'; conn = k; lastRx = performance.now(); remote = zero();
        if (!resume) start('host', 0); net('');
      });
      k.on('data', d => { if (k !== conn || !d) return; lastRx = performance.now();
        if (d.i) for (const x of 'lrud') remote[x] = d.i[x] ? 1 : 0;
        if (d.again && game.winner >= 0) start('host', 0); });
    });
    p.on('disconnected', () => { if (p === peer) setTimeout(() => { if (p === peer && !p.destroyed) p.reconnect(); }, 1500); });
    p.on('error', e => { if (p === peer && mode !== 'host') wait(FAIL); console.warn(e.type); });
  }
  let tries = 0, retry = 0;
  function join(c) {
    closeNet(); clearTimeout(retry); if (mode !== 'guest') wait('Connexion à la partie…');
    const p = peer = new Peer(PO);
    const again = why => { if (p !== peer) return; closeNet();
      if (++tries < 6) { if (mode === 'guest') net('Connexion perdue, nouvel essai…'); retry = setTimeout(() => join(c), 1500); }
      else { toDemo(); wait(why); } };
    const to = setTimeout(() => again(FAIL), 12000);
    p.on('open', () => {
      const k = conn = p.connect(ID(c), { reliable: false, serialization: 'json' });
      k.on('open', () => { clearTimeout(to); tries = 0; lastRx = performance.now(); if (mode !== 'guest') start('guest', 1); net(''); });
      k.on('data', d => {
        if (k !== conn || !d) return; lastRx = performance.now();
        if (d.full) { closeNet(); toDemo(); return wait('Cette partie est déjà complète. Crée la tienne depuis le menu.'); }
        if (!Array.isArray(d.a)) return;
        const now = performance.now() / 1000, o = d.t - now;
        if (buf.length && d.t < buf.at(-1).t - 1) { buf = []; offset = null; } // nouvelle manche
        if (buf.length && d.t <= buf.at(-1).t && !d.e.length) return;
        offset = offset === null ? o : Math.max(offset - .0005, o);
        (d.e || []).forEach(fx);
        if (!buf.length || d.t > buf.at(-1).t) buf.push(d); if (buf.length > 40) buf.shift();
      });
      k.on('close', () => { clearTimeout(to); again("L'adversaire est parti."); });
    });
    p.on('error', e => { clearTimeout(to); again(e.type === 'peer-unavailable' ? "Cette partie n'existe plus. Demande un nouveau lien, ou crée la tienne." : FAIL); });
  }
  $('share').onclick = async () => {
    const url = $('link').value;
    try { if (touch && navigator.share) return void await navigator.share({ title: 'Perchés', text: 'Viens te battre à la perche', url }); await navigator.clipboard.writeText(url); $('share').textContent = 'Lien copié'; setTimeout(() => $('share').textContent = shareText, 1800); }
    catch { $('link').focus(); $('link').select(); }
  };
  const shareText = touch && navigator.share ? 'Envoyer le lien' : 'Copier le lien'; $('share').textContent = shareText;

  // ---------- déroulé ----------
  function start(m, who) {
    mode = m; me = who; letGo(); game = new Game(); buf = []; offset = null; acc = 0; confetti = []; trail = []; rematch = false;
    bots = m === 'solo' ? [null, new Bot(1, .55)] : []; view = prev = cur = game.snapshot();
    $('menu').hidden = true; $('quit').hidden = $('score').hidden = false; $('pad').hidden = !touch || m === 'duo'; labels(); size();
  }
  function toDemo() { mode = 'demo'; me = 0; game = new Game(); bots = [new Bot(0, .5), new Bot(1, .5)]; view = prev = game.snapshot(); $('pad').hidden = $('quit').hidden = $('score').hidden = true; $('msg').textContent = ''; size(); }
  function home() { clearTimeout(retry); closeNet(); toDemo(); if (location.hash) history.replaceState(null, '', location.pathname + location.search); $('wait').hidden = true; $('home').hidden = $('menu').hidden = false; }
  $('quit').onclick = $('cancel').onclick = home;
  $('solo').onclick = () => { audio(); start('solo', 0); };
  $('duo').onclick = () => { audio(); start('duo', 0); };
  $('online').onclick = () => { audio(); host(); };
  if (!canP2P) { $('online').hidden = true; $('ext').hidden = false; $('ext').href = ONLINE_URL; }
  if (touch) { $('duo').hidden = true; $('keys').textContent = "Plus confortable avec le téléphone à l'horizontale."; }
  const again = () => { if (mode === 'guest') conn?.send({ again: 1 }); else start(mode, me); };
  addEventListener('pointerdown', e => { if (e.target === cv && mode !== 'demo' && view.w >= 0 && performance.now() > endAt) again(); });
  addEventListener('keydown', e => { if (e.code === 'Space' && mode !== 'demo' && view.w >= 0 && performance.now() > endAt) { e.preventDefault(); again(); } });
  let endAt = 0, lastW = -1;

  // ---------- boucle ----------
  const lerp = (a, b, k) => a + (b - a) * k;
  const lerpA = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
  const mixR = (a, b, k) => Math.abs(a[0] - b[0]) > 3 ? b : a.map((v, i) => i < 2 || i === 8 ? lerp(v, b[i], k) : i < 8 ? lerpA(v, b[i], k) : b[i]);
  const mix = (p, q, k) => ({ ...q, a: mixR(p.a, q.a, k), b: mixR(p.b, q.b, k), k: Math.abs(p.k[0] - q.k[0]) > 2 ? q.k : p.k.map((v, i) => lerp(v, q.k[i], k)) });
  let last = performance.now(), sendAt = 0, inSent = '';
  function sim(now) {
    const dt = clamp((now - last) / 1000, 0, mode === 'host' ? 1.2 : .1); last = now;
    if (mode === 'guest') {
      const i = mine(), s = JSON.stringify(i);
      if (conn?.open && (s !== inSent || now - sendAt > 60)) { conn.send({ i }); inSent = s; sendAt = now; }
      if (now - lastRx > 2500) net("En attente de l'adversaire…"); else if (conn) net('');
      if (buf.length) {
        const t = now / 1000 + offset - .07; let j = buf.length - 1; while (j > 0 && buf[j].t > t) j--;
        const p = buf[j], q = buf[j + 1]; view = q ? mix(p, q, clamp((t - p.t) / (q.t - p.t), 0, 1)) : p;
      }
      return dt;
    }
    const gone = mode === 'host' && (!conn?.open || now - lastRx > 2500);
    if (mode === 'host') net(gone ? "L'adversaire s'est déconnecté. Il peut revenir avec le même lien." : '');
    if (!gone) acc += dt;
    while (acc >= 1 / 60) {
      acc -= 1 / 60;
      const R = game.riders;
      if (mode === 'duo') { R[0].input = keys(0); R[1].input = keys(1); }
      else if (mode !== 'demo') { R[0].input = mine(); if (mode === 'host') R[1].input = { ...remote }; }
      bots.forEach(b => b?.think(game, 1 / 60));
      if (game.winner >= 0) R.forEach(r => r.input = zero());
      game.step(); prev = cur; cur = game.snapshot(); cur.e.forEach(fx); evq.push(...cur.e);
    }
    if (mode === 'demo' && game.winner >= 0) toDemo();
    if (Math.abs(prev.t - cur.t) > .1) prev = cur;
    view = mix(prev, cur, acc * 60);
    if (mode === 'host' && conn?.open && now - sendAt > 30) { sendAt = now; conn.send({ ...cur, e: evq }); evq = []; }
    if (mode !== 'host') evq = [];
    return dt;
  }
  let cur = view;

  // ---------- dessin ----------
  let W, H, D, S, GY, bg, camX = 0, span;
  function size() {
    D = Math.min(devicePixelRatio || 1, 2); W = innerWidth; H = innerHeight; cv.width = W * D; cv.height = H * D;
    const tall = W < H * .95;
    GY = H - (tall ? (touch ? 170 : 90) : Math.max(34, H * .1));
    S = Math.min(W / (tall ? 13.5 : 2 * T.half + 1.4), (GY - (tall ? 90 : 14)) / (T.cable + .9)); span = W / S;
    paintBg();
  }
  const X = x => W / 2 + (x - camX) * S, Y = y => GY - y * S;
  function paintBg() {
    bg = document.createElement('canvas'); bg.width = cv.width; bg.height = cv.height; const b = bg.getContext('2d'); b.scale(D, D);
    let q = b.createLinearGradient(0, 0, 0, GY); q.addColorStop(0, '#0f4a57'); q.addColorStop(.55, '#3f8d86'); q.addColorStop(.85, '#f3b16b'); q.addColorStop(1, '#f58a5b');
    b.fillStyle = q; b.fillRect(0, 0, W, H);
    b.fillStyle = '#fff4dc'; for (let i = 0; i < 60; i++) { b.globalAlpha = .15 + (i * 37 % 60) / 110; b.fillRect((i * 7919) % W, (i * 104729) % (GY * .45), 1.6, 1.6); } b.globalAlpha = 1;
    const u = Math.max(W, 500) / 100;
    b.fillStyle = '#ffd98a'; b.beginPath(); b.arc(W * .7, GY - u * 9, u * 6, 0, 7); b.fill();
    const hill = (c, h, a, f, o) => { b.fillStyle = c; b.beginPath(); b.moveTo(0, H); for (let x = 0; x <= W + 8; x += 8) b.lineTo(x, GY - u * (h + a * Math.sin(x / (u * f) + o))); b.lineTo(W, H); b.fill(); };
    hill('#5b9c88', 9, 3, 17, 1); hill('#2f7a72', 5.5, 2, 11, 3.4);
    // village
    const roofs = [[8, 6, 5], [14, 5, 7], [19.5, 7, 4.5], [27, 5, 6], [80, 6, 5], [86.5, 5, 7], [92, 7, 5]];
    for (const [x, w, h] of roofs) { const px = x * W / 100, pw = w * u, ph = h * u;
      b.fillStyle = '#1c5a5c'; b.fillRect(px, GY - ph, pw, ph); b.fillStyle = '#7d3b3a'; b.beginPath(); b.moveTo(px - u * .7, GY - ph); b.lineTo(px + pw / 2, GY - ph - u * 2.6); b.lineTo(px + pw + u * .7, GY - ph); b.fill();
      b.fillStyle = '#ffd98a'; b.fillRect(px + pw * .2, GY - ph + u * 1.1, u, u * 1.4); b.fillRect(px + pw * .6, GY - ph + u * 1.1, u, u * 1.4); }
    { const px = 22.8 * W / 100, w = 3 * u; b.fillStyle = '#174e52'; b.fillRect(px, GY - 12 * u, w, 12 * u); b.fillStyle = '#7d3b3a'; b.beginPath(); b.moveTo(px - u * .4, GY - 12 * u); b.lineTo(px + w / 2, GY - 19 * u); b.lineTo(px + w + u * .4, GY - 12 * u); b.fill(); }
    // foule
    for (let i = 0; i < 46; i++) { const x = (i + .5 + Math.sin(i * 9) * .3) * W / 46, r = u * (.72 + .16 * Math.sin(i * 5)), h = u * (2.4 + .5 * Math.sin(i * 3)); b.fillStyle = ['#0f4349', '#16545a', '#123c45'][i % 3]; b.beginPath(); b.arc(x, GY - h, r, 0, 7); b.fill(); b.beginPath(); b.roundRect(x - r * 1.35, GY - h + r * .8, r * 2.7, h, r); b.fill(); }
    // piste
    b.fillStyle = '#c65a3a'; b.fillRect(0, GY, W, H - GY); b.fillStyle = '#e8794d'; b.fillRect(0, GY, W, 7); b.fillStyle = '#8f3d30'; b.fillRect(0, GY + Math.max(26, (H - GY) * .55), W, H);
  }
  const line = (pts, w, c) => { g.lineWidth = w; g.strokeStyle = c; g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.stroke(); };
  const COL = [{ m: '#e4473b', d: '#a92c2b' }, { m: '#ffc145', d: '#d08a1f' }];
  function rider(r, i) {
    const s = i ? -1 : 1, C = COL[i], [x, y, a, pa, t0, k0, t1, k1, bend, st] = r;
    const at = (px, py, an, dx, dy) => [px + dx * Math.cos(an) - dy * Math.sin(an), py + dx * Math.sin(an) + dy * Math.cos(an)], P = p => [X(p[0]), Y(p[1])];
    const w = v => v * S;
    g.fillStyle = '#5a241f55'; g.beginPath(); g.ellipse(X(x), GY + 5, w(clamp(.75 - y * .1, .3, .7)), 3.5, 0, 0, 7); g.fill();
    const leg = (t, k, c, sk) => { const kn = at(x, y, t, 0, -.45), f = at(kn[0], kn[1], k, 0, -.45), toe = at(f[0], f[1], k, .2 * s, -.02); line([P([x, y]), P(kn)], w(.24), c); line([P(kn), P(f)], w(.15), sk); line([P(f), P(toe)], w(.17), '#17323a'); };
    leg(t1, k1, '#d8c9ab', '#c98a63'); 
    const hand = at(x, y, a, 0, T.gripY), sh = at(x, y, a, 0, .62);
    // perche, courbée par la charge
    const A = at(hand[0], hand[1], pa, -T.back * s, 0), B = at(hand[0], hand[1], pa, T.front * s, 0), M = at(hand[0], hand[1], pa, T.front * .5 * s, bend * .95 * (s));
    if (s < 0) { const m = at(hand[0], hand[1], pa, T.front * .5 * s, bend * .95); M[0] = m[0]; M[1] = m[1]; }
    const pole = (lw, c) => { g.lineWidth = lw; g.strokeStyle = c; g.beginPath(); g.moveTo(...P(A)); g.lineTo(...P(hand)); g.quadraticCurveTo(...P(M), ...P(B)); g.stroke(); };
    pole(w(.13), '#5b3420'); pole(w(.07), '#f0cf94'); g.fillStyle = C.m; g.beginPath(); g.arc(...P(B), w(.1), 0, 7); g.fill();
    // buste rayé
    g.save(); g.translate(X(x), Y(y)); g.rotate(-a); g.scale(S, -S);
    g.beginPath(); g.roundRect(-.22, -.08, .44, .84, .17); g.fillStyle = '#fff4dc'; g.fill(); g.save(); g.clip(); g.fillStyle = C.m; for (let j = 0; j < 4; j++) g.fillRect(-.3, .06 + j * .2, .6, .1); g.fillStyle = '#17323a'; g.fillRect(-.3, -.1, .6, .14); g.fillStyle = '#17323a2e'; g.fillRect(s > 0 ? -.3 : .1, -.1, .2, 1); g.restore();
    // tête
    g.translate(0, .97); g.scale(s, 1);
    g.fillStyle = '#eeb58a'; g.beginPath(); g.arc(0, 0, .26, 0, 7); g.fill(); g.beginPath(); g.arc(.27, -.02, .07, 0, 7); g.fill();
    g.fillStyle = C.m; g.beginPath(); g.arc(0, .03, .275, .12, Math.PI - .05); g.fill(); g.fillStyle = C.d; g.beginPath(); g.roundRect(.05, .03, .37, .07, .03); g.fill();
    g.strokeStyle = g.fillStyle = '#17323a'; g.lineWidth = .045; g.lineCap = 'round';
    if (st) { g.beginPath(); g.moveTo(.08, .01); g.lineTo(.17, -.08); g.moveTo(.17, .01); g.lineTo(.08, -.08); g.stroke(); } else { g.beginPath(); g.arc(.13, -.03, .035, 0, 7); g.fill(); }
    g.lineWidth = .075; g.beginPath(); g.moveTo(.07, -.13); g.quadraticCurveTo(.17, -.1, .29, -.17); g.stroke();
    g.restore();
    leg(t0, k0, '#fff4dc', '#eeb58a');
    line([P(sh), P(at(x, y, a, .2 * s, .5)), P(hand)], w(.14), C.d); g.fillStyle = '#eeb58a'; g.beginPath(); g.arc(...P(hand), w(.1), 0, 7); g.fill();
    if (st) for (let j = 0; j < 3; j++) { const q = performance.now() / 180 + j * 2.1, h = at(x, y, a, 0, 1.4); g.fillStyle = '#ffe9a8'; g.beginPath(); g.arc(X(h[0] + Math.cos(q) * .4), Y(h[1] + Math.sin(q) * .12), w(.07), 0, 7); g.fill(); }
  }
  function burst() { for (let i = 0; i < 90; i++) confetti.push({ x: view.k[0], y: T.cable - 1, vx: (Math.random() - .5) * 11, vy: Math.random() * 8, c: ['#e4473b', '#ffc145', '#fff4dc', '#3f8d86'][i % 4], l: 2.2, a: i }); }
  function draw(dt) {
    const v = view, m = me ? v.b : v.a;
    let want = 0; const lim = Math.max(0, T.half + .7 - span / 2);
    if (lim) { want = mode === 'demo' ? v.k[0] : Math.abs(m[0] - v.k[1]) < span - 2.5 ? (m[0] + v.k[1]) / 2 : m[0] + Math.sign(v.k[1] - m[0]) * (span / 2 - 1.5); }
    camX += (clamp(want, -lim, lim) - camX) * Math.min(1, dt * 7);
    g.setTransform(D, 0, 0, D, 0, 0); g.globalAlpha = 1; g.drawImage(bg, 0, 0, W, H);
    shake = Math.max(0, shake - dt); if (shake) g.translate((Math.random() - .5) * shake * 26, (Math.random() - .5) * shake * 18);
    g.lineCap = g.lineJoin = 'round';
    // poteaux et câble
    for (const s of [-1, 1]) { const px = X(s * (T.goal + .55)), c = COL[s > 0 ? 1 : 0];
      g.fillStyle = '#4b2c22'; g.fillRect(px - S * .14, Y(T.cable + .3), S * .28, S * (T.cable + .3)); g.fillStyle = '#8b563a'; g.fillRect(px - S * .14, Y(T.cable + .3), S * .1, S * (T.cable + .3));
      g.fillStyle = c.m; for (let y = .2; y < T.cable; y += 1.1) g.fillRect(px - S * .14, Y(y + .5), S * .28, S * .42);
      g.beginPath(); g.moveTo(px, Y(T.cable + .95)); g.lineTo(px - s * S * 1.1, Y(T.cable + .65)); g.lineTo(px, Y(T.cable + .35)); g.fill(); }
    const e = T.goal + .55, [tx, bx, by] = v.k;
    line([[X(-e), Y(T.cable)], [X(tx), Y(T.cable) + 2], [X(e), Y(T.cable)]], Math.max(2, S * .06), '#17323a');
    for (let i = 0; i < 25; i++) { const x = -e + (i + .5) * 2 * e / 25; g.fillStyle = ['#e4473b', '#fff4dc', '#ffc145'][i % 3]; g.beginPath(); g.moveTo(X(x - .24), Y(T.cable)); g.lineTo(X(x + .24), Y(T.cable)); g.lineTo(X(x), Y(T.cable - .42)); g.fill(); }
    // lampion
    line([[X(tx), Y(T.cable)], [X(bx), Y(by)]], Math.max(1.5, S * .04), '#17323a'); g.fillStyle = '#17323a'; g.beginPath(); g.arc(X(tx), Y(T.cable), S * .14, 0, 7); g.fill();
    trail.push([bx, by]); if (trail.length > 10) trail.shift(); trail.forEach((p, i) => { g.globalAlpha = i / 60; g.fillStyle = '#ffe9a8'; g.beginPath(); g.arc(X(p[0]), Y(p[1]), S * T.ballR * (.5 + i / 20), 0, 7); g.fill(); }); g.globalAlpha = 1;
    const R = T.ballR * S; g.save(); g.translate(X(bx), Y(by)); g.rotate(Math.atan2(bx - tx, T.cable - by) * -1);
    g.fillStyle = '#ffe9a82e'; g.beginPath(); g.arc(0, 0, R * 2, 0, 7); g.fill();
    let q = g.createRadialGradient(0, 0, R * .1, 0, 0, R); q.addColorStop(0, '#fff7d6'); q.addColorStop(1, '#ff9a4a'); g.fillStyle = q; g.beginPath(); g.arc(0, 0, R, 0, 7); g.fill();
    g.strokeStyle = '#d9622f'; g.lineWidth = Math.max(1, R * .06); for (const k of [.35, .72]) { g.beginPath(); g.ellipse(0, 0, R * k, R, 0, 0, 7); g.stroke(); }
    g.fillStyle = '#7d3b3a'; g.fillRect(-R * .4, -R * 1.08, R * .8, R * .2); g.fillRect(-R * .4, R * .88, R * .8, R * .2); g.restore();
    rider(v.b, 1); rider(v.a, 0);
    if (mode !== 'demo' && mode !== 'duo') { const h = Y(m[1] + 1.75); g.fillStyle = '#fff4dc'; g.beginPath(); g.moveTo(X(m[0]) - 7, h - 9); g.lineTo(X(m[0]) + 7, h - 9); g.lineTo(X(m[0]), h); g.fill(); }
    if (X(bx) < 0 || X(bx) > W) { const l = X(bx) < 0, px = l ? 14 : W - 14, d = l ? 1 : -1; g.fillStyle = '#ffc145'; g.beginPath(); g.moveTo(px - 4 * d, Y(by)); g.lineTo(px + 12 * d, Y(by) - 12); g.lineTo(px + 12 * d, Y(by) + 12); g.fill(); }
    confetti = confetti.filter(c => (c.l -= dt) > 0); for (const c of confetti) { c.vy -= 9 * dt; c.vx *= .985; c.vy = Math.max(c.vy, -2.4); c.x += c.vx * dt; c.y += c.vy * dt; g.save(); g.translate(X(c.x), Y(c.y)); g.rotate(c.a + c.l * 6); g.fillStyle = c.c; g.fillRect(-4, -2, 8, 4); g.restore(); }
    hud(v);
  }
  const txt = (el, t) => { if (el.textContent !== t) el.textContent = t; };
  function hud(v) {
    if (mode === 'demo') return;
    txt($('s0'), String(v.s[0])); txt($('s1'), String(v.s[1]));
    if (v.w !== lastW) { lastW = v.w; endAt = performance.now() + 1200; }
    const nm = ['Rouge', 'Jaune'];
    txt($('msg'), v.w >= 0 ? ((mode === 'duo' ? nm[v.w] + ' gagne !' : v.w === me ? 'Gagné !' : 'Perdu !') + ' ' + (touch ? 'Touche le décor' : 'Espace') + ' pour rejouer')
      : v.g >= 0 ? 'Point pour ' + nm[v.g] : v.t < 1.2 ? 'À vos perches !' : '');
  }
  function frame(now) { requestAnimationFrame(frame); draw(sim(now)); }
  // l'onglet de l'hôte en arrière-plan : on garde un filet de simulation pour l'invité
  setInterval(() => { if (document.hidden && mode === 'host') sim(performance.now()); }, 250);
  addEventListener('resize', size); size(); requestAnimationFrame(frame);
  const enter = () => { const h = location.hash.slice(1); if (/^[a-z0-9]{6}$/.test(h) && canP2P) { tries = 0; join(h); } };
  addEventListener('hashchange', enter); enter();
}
