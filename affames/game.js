// Affichage, commandes, réseau (pair-à-pair PeerJS). L'hôte simule tout.
{
  const { N, FLOOR, DOOR, NEST, CLASSES, MON, makeMap, Game, walk, clamp, rng } = Sim, $ = id => document.getElementById(id);
  const cv = $('c'), g = cv.getContext('2d'), touch = matchMedia('(pointer:coarse)').matches;
  let mode = 'menu', G = null, me = 0, cls = [0, 3], view = null, prev = null, cur = null, acc = 0, joinCode = null;
  try { const s = JSON.parse(localStorage.affames || '{}'); if (CLASSES[s.c]) cls[0] = s.c; } catch { }

  // ---------- menu des héros ----------
  let duoPick = 0;
  $('cls').innerHTML = CLASSES.map((c, i) => `<button data-c="${i}"><canvas width="128" height="128"></canvas>${c.name}</button>`).join('');
  document.querySelectorAll('#cls canvas').forEach((c, i) => { const x = c.getContext('2d'); x.translate(64, 116); x.scale(72, 72); Art.hero(x, i, 0, .5, 0, 0); });
  const marks = () => document.querySelectorAll('#cls button').forEach((b, i) => { b.classList.toggle('p0', cls[0] === i); b.setAttribute('aria-pressed', cls[0] === i); });
  document.querySelectorAll('#cls button').forEach((b, i) => b.onclick = () => { cls[0] = i; marks(); try { localStorage.affames = JSON.stringify({ c: i }); } catch { } audio(); }); marks();
  $('keys').textContent = touch ? 'Pouce gauche pour bouger, garde « Attaque » appuyé : la visée est assistée. Une potion fait tout exploser autour de toi.'
    : 'ZQSD ou flèches pour bouger, Espace pour attaquer, E pour la potion. À deux : flèches, Entrée et Maj droite pour le second, qui reçoit un autre héros.';
  if (touch) $('duo').hidden = true;

  // ---------- commandes ----------
  const down = new Set(), stick = { x: 0, y: 0, id: null, ox: 0, oy: 0 }, btn = { a: 0 }, taps = [0, 0];
  const K = [{ l: 'KeyA', r: 'KeyD', u: 'KeyW', d: 'KeyS', a: 'Space', p: 'KeyE' }, { l: 'ArrowLeft', r: 'ArrowRight', u: 'ArrowUp', d: 'ArrowDown', a: 'Enter', p: 'ShiftRight' }];
  const used = new Set(K.flatMap(k => Object.values(k)));
  addEventListener('keydown', e => { if (mode !== 'menu' && $('menu').hidden && used.has(e.code)) { e.preventDefault(); if (!e.repeat) { down.add(e.code); K.forEach((k, i) => { if (k.p === e.code) taps[i]++; }); } } audio(); });
  addEventListener('keyup', e => down.delete(e.code));
  const letGo = () => { down.clear(); stick.x = stick.y = 0; stick.id = null; btn.a = 0; }; addEventListener('blur', letGo);
  const kb = i => { const k = K[i], h = c => down.has(c) ? 1 : 0; return { x: h(k.r) - h(k.l), y: h(k.d) - h(k.u), a: h(k.a), p: taps[i] }; };
  const mine = () => { const a = kb(0), b = kb(1); return { x: +clamp(a.x + b.x + stick.x, -1, 1).toFixed(2), y: +clamp(a.y + b.y + stick.y, -1, 1).toFixed(2), a: a.a | b.a | btn.a, p: a.p + b.p }; };
  const st = $('stick'), home0 = () => { st.style.left = '88px'; st.style.top = innerHeight - 96 + 'px'; st.firstChild.style.transform = ''; };
  $('pad').addEventListener('pointerdown', e => { audio(); if (e.target.tagName === 'BUTTON' || stick.id !== null || e.clientX > innerWidth * .6) return; stick.id = e.pointerId; $('pad').setPointerCapture(e.pointerId); stick.ox = e.clientX; stick.oy = e.clientY; st.style.left = e.clientX + 'px'; st.style.top = e.clientY + 'px'; });
  $('pad').addEventListener('pointermove', e => { if (e.pointerId !== stick.id) return; let x = (e.clientX - stick.ox) / 46, y = (e.clientY - stick.oy) / 46; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } stick.x = l < .2 ? 0 : x; stick.y = l < .2 ? 0 : y; st.firstChild.style.transform = `translate(${x * 40}px,${y * 40}px)`; });
  for (const t of ['pointerup', 'pointercancel']) $('pad').addEventListener(t, e => { if (e.pointerId === stick.id) { stick.id = null; stick.x = stick.y = 0; home0(); } });
  for (const [id, k] of [['atk', 'a'], ['pot', 'p']]) { const b = $(id), set = v => e => { e.preventDefault(); if (k === 'a') btn.a = v; else if (v) taps[0]++; b.classList.toggle('on', !!v); audio(); }; b.addEventListener('pointerdown', e => { b.setPointerCapture(e.pointerId); set(1)(e); }); for (const t of ['pointerup', 'pointercancel']) b.addEventListener(t, set(0)); }
  document.addEventListener('contextmenu', e => { if (e.target.tagName !== 'INPUT') e.preventDefault(); });

  // ---------- son ----------
  let ac = null, sound = true, lastS = {};
  function audio() { if (!ac) try { ac = new (window.AudioContext || webkitAudioContext)(); } catch { } if (ac?.state === 'suspended') ac.resume(); }
  const tone = (f, f2, d, type, v, at = 0) => { if (!ac || !sound) return; const o = ac.createOscillator(), a = ac.createGain(), t = ac.currentTime + at; o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f2, t + d); a.gain.setValueAtTime(v, t); a.gain.exponentialRampToValueAtTime(.001, t + d); o.connect(a).connect(ac.destination); o.start(t); o.stop(t + d); };
  $('snd').onclick = () => { sound = !sound; $('snd').textContent = 'Son : ' + (sound ? 'oui' : 'non'); audio(); };
  const SND = { shot: () => tone(520, 240, .07, 'triangle', .06), slash: () => tone(300, 90, .1, 'sawtooth', .07), die: () => tone(180, 50, .16, 'square', .06), ouch: () => tone(130, 70, .14, 'sawtooth', .1), chip: () => tone(900, 400, .04, 'square', .02), boom: () => tone(120, 32, .5, 'sawtooth', .2), bomb: () => { tone(90, 25, .8, 'sawtooth', .28); tone(700, 60, .5, 'triangle', .12); }, get: () => { tone(620, 620, .08, 'triangle', .12); tone(930, 930, .14, 'triangle', .12, .07); }, door: () => tone(200, 80, .35, 'square', .09), lvl: () => [523, 659, 784].forEach((f, i) => tone(f, f, .2, 'triangle', .13, i * .08)), dead: () => tone(300, 40, .9, 'sawtooth', .18), hex: () => tone(330, 160, .15, 'sine', .06), floor: () => [262, 330, 392, 523].forEach((f, i) => tone(f, f, .25, 'triangle', .1, i * .1)) };

  // ---------- effets ----------
  let parts = [], shake = 0, rings = [], arcs = [], msgT = 0;
  const say = (t, s = 2.4) => { $('msg').textContent = t; msgT = s; };
  const spray = (x, y, n, c, v = 3) => { for (let i = 0; i < n && parts.length < 260; i++) { const a = Math.random() * 6.3, s = Math.random() * v; parts.push({ x, y, z: .4, vx: Math.cos(a) * s, vy: Math.sin(a) * s, vz: 1 + Math.random() * 2.5, l: .5 + Math.random() * .3, c }); } };
  function fx([t, x, y, v]) {
    const now = performance.now(); if (now - (lastS[t] || 0) > 45) { lastS[t] = now; SND[t]?.(); }
    if (t === 'die') spray(x, y, v === 3 ? 60 : 8, ['#e9e0c8', '#9fe6d3', '#5c2347', '#8a7a4a'][v]);
    if (t === 'chip') spray(x, y, 3, '#b8a58c', 2); if (t === 'ouch') { spray(x, y, 5, '#c8372d'); if (view && Math.hypot(x - view.h[me]?.[0], y - view.h[me]?.[1]) < .6) shake = Math.max(shake, .15); }
    if (t === 'boom') { spray(x, y, 26, '#ff9a4a', 5); shake = .25; } if (t === 'bomb') { rings.push({ x, y, l: .5 }); spray(x, y, 40, '#7fe0d0', 9); shake = .45; }
    if (t === 'get') spray(x, y, 7, ['#e08a48', '#ffe08a', '#ffd34d', '#3aa7d8', '#ffe08a'][v]); if (t === 'slash') arcs.push({ x, y, a: v, l: .14 });
    if (t === 'lvl') { spray(x, y, 20, '#ffe08a', 4); say('Niveau ' + v + ' !', 1.4); } if (t === 'get' && v === 2) say('Une clé !', 1.4); if (t === 'dead') say('Un héros est tombé. Atteins la sortie pour le ranimer.', 3);
  }

  // ---------- réseau ----------
  let peer = null, conn = null, lastRx = 0, buf = [], offset = null, evq = [], sendAt = 0, tries = 0, retry = 0, pred = null;
  const PO = window.PEER_OPTS || {}, ID = c => 'affames-fel2fram-' + c, net = t => { if ($('net').textContent !== t) $('net').textContent = t; };
  const FAIL = "Connexion impossible. Un VPN ou un pare-feu d'entreprise peut bloquer le jeu : essaie en 4G ou sur un autre Wi-Fi.";
  const closeNet = () => { const p = peer; peer = conn = null; p?.destroy(); buf = []; offset = null; pred = null; net(''); };
  const panel = id => { for (const p of ['home', 'wait', 'end']) $(p).hidden = p !== id; $('menu').hidden = !id; if (id) letGo(); };
  function wait(text, link) { panel('wait'); $('wtext').textContent = text; $('link').hidden = $('share').hidden = $('alone').hidden = !link; if (link) $('link').value = link; }
  function host() {
    closeNet(); const c = Array.from(crypto.getRandomValues(new Uint8Array(6)), v => 'abcdefghjkmnpqrstuvwxyz23456789'[v % 31]).join(''), p = peer = new Peer(ID(c), PO); wait('Ouverture de la partie…');
    p.on('open', () => { if (p === peer && mode === 'menu') wait("Envoie ce lien à ton partenaire. La partie démarre dès qu'il la rejoint. Garde cette page ouverte.", location.href.split('#')[0] + '#' + c); });
    p.on('connection', k => k.on('data', d => {
      if (p !== peer || !d) return;
      if (k !== conn) { if (conn?.open && performance.now() - lastRx < 4000) { k.send({ full: 1 }); setTimeout(() => k.close(), 500); return; }
        conn = k; const c2 = CLASSES[d.c] ? d.c : 3; if (mode !== 'host') start('host', [cls[0], c2]); else if (!G.heroes[1]) G.join(c2); else if (G.heroes[1].st === 2) { const h = G.heroes[1]; h.st = h.was || 0; h.inv = 2; if (!h.st) G.place(h, 1); } say('Ton partenaire est là', 1.6); }
      lastRx = performance.now(); if (d.i && G.heroes[1]) { const n = v => clamp(+v || 0, -1, 1); G.heroes[1].inp = { x: n(d.i.x), y: n(d.i.y), a: d.i.a ? 1 : 0, p: d.i.p | 0 }; } if (d.again && G.over) again();
    }));
    p.on('disconnected', () => setTimeout(() => { if (p === peer && !p.destroyed) p.reconnect(); }, 1500));
    p.on('error', e => { console.warn(e.type); if (p === peer && mode === 'menu') { closeNet(); wait(FAIL); } });
  }
  function join(c) {
    closeNet(); clearTimeout(retry); if (mode !== 'guest') wait('Connexion à la partie…'); const p = peer = new Peer(PO);
    const re = why => { if (p !== peer) return; closeNet(); if (++tries < 6) { if (mode === 'guest') net('Connexion perdue, nouvel essai…'); retry = setTimeout(() => join(c), 1500); } else { stop(); wait(why); } };
    const to = setTimeout(() => re(FAIL), 12000);
    p.on('open', () => { const k = conn = p.connect(ID(c), { reliable: false, serialization: 'json' });
      k.on('open', () => { k.send({ c: cls[0], i: mine() }); });
      k.on('data', d => { if (k !== conn || !d) return; lastRx = performance.now(); if (d.full) { closeNet(); stop(); return wait('Cette partie est déjà complète. Crée la tienne depuis le menu.'); } if (!Array.isArray(d.h) || !d.h[1]) return;
        if (mode !== 'guest') { clearTimeout(to); tries = 0; start('guest'); }
        const n = performance.now() / 1000, o = d.t - n; if (buf.length && d.t < buf.at(-1).t - 1) { buf = []; offset = null; } if (buf.length && d.t <= buf.at(-1).t && !d.w) return;
        offset = offset === null ? o : Math.max(offset - .0005, o); d.e.forEach(fx); buf.push(d); if (buf.length > 40) buf.shift(); });
      k.on('close', () => { clearTimeout(to); re("L'hôte a quitté la partie."); }); });
    p.on('error', e => { clearTimeout(to); re(e.type === 'peer-unavailable' ? "Cette partie n'existe plus. Demande un nouveau lien, ou crée la tienne." : FAIL); });
  }
  const canShare = touch && navigator.share, shareText = canShare ? 'Envoyer le lien' : 'Copier le lien'; $('share').textContent = shareText;
  $('share').onclick = async () => { const url = $('link').value; try { if (canShare) return void await navigator.share({ title: 'Affamés', text: 'Viens explorer le donjon avec moi', url }); await navigator.clipboard.writeText(url); $('share').textContent = 'Lien copié'; setTimeout(() => $('share').textContent = shareText, 1800); } catch { $('link').select(); } };

  // ---------- déroulé ----------
  function start(m, c) {
    mode = m; me = m === 'guest' ? 1 : 0; letGo(); taps[0] = taps[1] = 0; parts = []; rings = []; evq = []; acc = 0; pred = null;
    if (m !== 'guest') { G = new Game(crypto.getRandomValues(new Uint32Array(1))[0], c, { tether: m === 'duo' ? 11 : 0 }); prev = cur = view = G.snapshot(); G.ev = []; } else { G = null; view = prev = cur = null; }
    panel(null); $('quit').hidden = $('hud').hidden = $('map').hidden = false; document.body.classList.toggle('t', touch); $('pad').hidden = !touch; home0(); mapKey = ''; size();
  }
  function stop() { mode = 'menu'; G = null; view = null; $('quit').hidden = $('hud').hidden = $('map').hidden = $('pad').hidden = true; $('msg').textContent = ''; }
  function toHome() { clearTimeout(retry); closeNet(); stop(); joinCode = null; if (location.hash) history.replaceState(null, '', location.pathname + location.search); enter(); }
  const again = () => { if (mode === 'guest') conn?.send({ again: 1 }); else { const c = G.heroes.map(h => h.c), away = G.heroes[1]?.st === 2; start(mode, c); if (away) { G.heroes[1].st = 2; } } };
  $('quit').onclick = $('cancel').onclick = $('back').onclick = toHome; $('again').onclick = again;
  $('solo').onclick = () => { audio(); start('solo', [cls[0]]); }; $('duo').onclick = () => { audio(); start('duo', [cls[0], (cls[0] + 3) % 4]); };
  $('online').onclick = () => { audio(); host(); }; $('alone').onclick = () => start('host', [cls[0]]); $('join').onclick = () => { audio(); tries = 0; join(joinCode); };
  function enter() { const h = location.hash.slice(1); joinCode = /^[a-z0-9]{6}$/.test(h) ? h : null; $('gojoin').hidden = !joinCode; $('gonew').hidden = !!joinCode; $('lead').textContent = joinCode ? 'Un ami t’attend dans le donjon. Choisis ton héros et rejoins-le.' : 'La faim te ronge à chaque seconde. Casse les nids, ramasse clés et vivres, et descends le plus bas possible.'; panel('home'); }
  addEventListener('hashchange', () => { if (mode === 'menu') enter(); });

  // ---------- boucle ----------
  const lerp = (a, b, k) => a + (b - a) * k, lerpA = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
  function mix(p, q, k) {
    if (p === q || p.f !== q.f || p.sd !== q.sd) return q; const ix = (A, B, j) => { const M = new Map(A.map(o => [o[0], o])); return B.map(o => { const a = M.get(o[0]); if (!a) return o; const r = o.slice(); r[2] = lerp(a[2], o[2], k); r[3] = lerp(a[3], o[3], k); return r; }); };
    return { ...q, h: q.h.map((h, i) => { const a = p.h[i]; if (!a || Math.hypot(a[0] - h[0], a[1] - h[1]) > 2) return h; const r = h.slice(); r[0] = lerp(a[0], h[0], k); r[1] = lerp(a[1], h[1], k); r[2] = lerpA(a[2], h[2], k); return r; }), m: ix(p.m, q.m), p: ix(p.p, q.p) };
  }
  let last = performance.now(), over = false;
  function sim(now) {
    const dt = clamp((now - last) / 1000, 0, mode === 'host' ? 1.2 : .1); last = now;
    if (mode === 'guest') {
      const i = $('menu').hidden ? mine() : { x: 0, y: 0, a: 0, p: taps[0] + taps[1] }; if (conn?.open && now - sendAt > 33) { sendAt = now; conn.send({ c: cls[0], i }); }
      net(now - lastRx > 2500 ? "En attente de l'hôte…" : '');
      if (buf.length) { const t = now / 1000 + offset - .08; let j = buf.length - 1; while (j > 0 && buf[j].t > t) j--; const a = buf[j], b = buf[j + 1]; view = b ? mix(a, b, clamp((t - a.t) / (b.t - a.t), 0, 1)) : a; syncMap();
        // prédiction locale de son propre déplacement, recalée en douceur sur l'hôte
        const L = buf.at(-1), s = L.h[1]; if (s[8] || L.f !== view.f || L.w) pred = null; else { if (!pred || Math.hypot(pred.x - s[0], pred.y - s[1]) > 2) pred = { x: s[0], y: s[1], a: s[2] }; if (walk(map.g, pred, i, dt, CLASSES[s[7]].speed)) pred.a = Math.atan2(i.y, i.x); else pred.a = s[2]; const e = Math.min(1, dt * (i.x || i.y ? 2.5 : 9)); pred.x += (s[0] - pred.x) * e; pred.y += (s[1] - pred.y) * e;
          view = { ...view, h: view.h.map((h, k) => { if (k !== 1) return h; const r = h.slice(); r[0] = pred.x; r[1] = pred.y; r[2] = i.a ? s[2] : pred.a; r[11] = i.x || i.y ? 1 : 0; return r; }) }; } }
    } else if (G) {
      const gone = mode === 'host' && G.heroes[1] && (!conn?.open || now - lastRx > 3000), h1 = G.heroes[1];
      if (mode === 'host') { if (gone && h1.st !== 2) { h1.was = h1.st; h1.st = 2; } else if (!gone && h1?.st === 2 && conn?.open) { h1.st = h1.was || 0; if (!h1.st) G.place(h1, 1); } net(gone ? 'Ton partenaire est déconnecté. Il peut revenir avec le même lien.' : ''); }
      acc += dt;
      while (acc >= 1 / 30) { acc -= 1 / 30; G.heroes[0].inp = mode === 'duo' ? kb(0) : mine(); if (mode === 'duo') G.heroes[1].inp = kb(1); G.ev = []; G.step(); const e = G.ev; prev = cur; cur = G.snapshot(e); e.forEach(fx); if (mode === 'host') evq.push(...e); }
      view = mix(prev, cur, acc * 30); syncMap();
      if (mode === 'host' && conn?.open && now - sendAt > 48) { sendAt = now; const o = G.heroes[1]; let m = cur.m, p = cur.p; if (o) { const near = q => Math.abs(q[2] - o.x) < 17 && Math.abs(q[3] - o.y) < 17; m = m.filter(q => near(q) || q[1] === 3); p = p.filter(near); } conn.send({ ...cur, m, p, e: evq.slice(-40) }); evq = []; }
    }
    if (view && !!view.w !== over) { over = !!view.w; if (over) { let best = 0; try { const s = JSON.parse(localStorage.affames || '{}'); best = s.b || 0; if (view.o > best) { s.b = view.o; localStorage.affames = JSON.stringify(s); } } catch { } $('etext').textContent = `Vous êtes tombés à l'étage ${view.f}, avec ${view.o} pièces d'or et ${view.ks} monstres vaincus. ${view.o > best ? 'Nouveau record !' : 'Record : ' + best + ' pièces.'}`; if (view.h.length < 2) $('etext').textContent = $('etext').textContent.replace('Vous êtes tombés', 'Tu es tombé'); panel('end'); } else if (mode !== 'menu') panel(null); }
    return Math.min(dt, .1);
  }

  // ---------- carte ----------
  const THEMES = [{ f: '#4c5a5e', f2: '#55656a', top: '#1d2629', w: '#6f8288', w2: '#4d5d62', n: '#0a1417' }, { f: '#5b5a3c', f2: '#656443', top: '#20241a', w: '#7f8453', w2: '#5a5f3b', n: '#0c1009' }, { f: '#66473a', f2: '#735142', top: '#291815', w: '#96604a', w2: '#6a4133', n: '#140907' }];
  let map = null, mapKey = '', floorCv = null, torches = [], seen = null, TS = 40, known = null;
  function syncMap() {
    const k = view.sd + ':' + view.f; if (k !== mapKey) { mapKey = k; map = makeMap(view.sd, view.f); seen = new Uint8Array(N * N); paint(); camI = false; known = null; say(map.boss ? `Étage ${view.f} : l'ogre garde la sortie` : view.f === 1 ? "Trouvez la sortie avant d'avoir trop faim".replace('Trouvez', view.h.length > 1 ? 'Trouvez' : 'Trouve') : `Étage ${view.f}`, 2.8); }
    const s = view.dr + view.n.map(v => v > 0 ? 1 : 0).join(''); if (s !== known) { known = s; map.doors.forEach((d, i) => map.g[d.y * N + d.x] = view.dr[i] === '1' ? DOOR : FLOOR); map.nests.forEach((n, i) => map.g[n.y * N + n.x] = view.n[i] > 0 ? NEST : FLOOR); }
  }
  function paint() {
    const T = THEMES[(view.f - 1) % 3], R = rng(view.f * 99 + view.sd), c = floorCv = document.createElement('canvas'); c.width = c.height = N * TS; const b = c.getContext('2d'), fl = (x, y) => map.g[y * N + x] > 0; torches = []; b.scale(TS, TS); b.fillStyle = T.n; b.fillRect(0, 0, N, N);
    for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) {
      if (fl(x, y)) { b.fillStyle = (x + y) % 2 ? T.f : T.f2; b.fillRect(x, y, 1.02, 1.02); b.fillStyle = '#0003'; b.fillRect(x, y, 1, .04); b.fillRect(x, y, .04, 1); b.fillStyle = '#ffffff0d'; b.fillRect(x + .05, y + .05, .9, .05);
        const r = R(); if (r < .1) { b.strokeStyle = '#0004'; b.lineWidth = .04; b.beginPath(); b.moveTo(x + .2, y + .1); b.lineTo(x + .45, y + .5); b.lineTo(x + .35, y + .9); b.stroke(); } else if (r < .14) { b.fillStyle = '#d8cdb055'; b.fillRect(x + .3, y + .5, .3, .07); b.beginPath(); b.arc(x + .7, y + .6, .09, 0, 7); b.fill(); } }
      else if (fl(x, y + 1)) { // façade du mur
        b.fillStyle = T.w2; b.fillRect(x, y, 1.02, 1); for (let j = 0; j < 3; j++) for (let i = -1; i < 2; i++) { const px = x + i * .5 + (j % 2 ? .25 : 0) + .03, x0 = Math.max(x, px), x1 = Math.min(x + 1, px + .44); if (x1 > x0) { b.fillStyle = R() < .25 ? T.w2 : T.w; b.fillRect(x0, y + .06 + j * .31, x1 - x0, .26); } }
        b.fillStyle = '#ffffff22'; b.fillRect(x, y, 1.02, .06); if (x % 6 === 2 && fl(x, y + 2)) torches.push({ x: x + .5, y: y + .45, s: R() * 9 }); }
      else { let near = 0; for (let j = -1; j < 3; j++) for (let i = -1; i < 2; i++) if (y + j < N && fl(x + i, y + j)) near = 1; if (near) { b.fillStyle = T.top; b.fillRect(x, y, 1.02, 1.02); } }
      if (fl(x, y) && !fl(x, y - 1)) { b.fillStyle = '#0005'; b.fillRect(x, y, 1.02, .3); } if (fl(x, y) && !fl(x - 1, y)) { b.fillStyle = '#0003'; b.fillRect(x, y, .18, 1.02); }
    }
    { const o = map.start; b.fillStyle = '#0002'; b.beginPath(); b.arc(o.x, o.y, 1.1, 0, 7); b.fill(); }
  }
  // sprites des monstres, dessinés une fois
  const SP = 96, sprites = MON.map((_, t) => [0, 1].map(f => [0, 1].map(hurt => { const c = document.createElement('canvas'); c.width = SP * (t === 3 ? 3 : 1.4); c.height = SP * (t === 3 ? 2.6 : 1.4); const x = c.getContext('2d'); x.translate(c.width / 2, c.height * .93); x.scale(SP, SP); Art.mons[t](x, f); if (hurt) { x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-atop'; x.fillStyle = t === 3 ? '#ffffff55' : '#ffffffcc'; x.fillRect(0, 0, c.width, c.height); } return c; })));

  // ---------- dessin ----------
  let W, H, D, S = 48, cam = { x: 0, y: 0 }, camI = false, dark = document.createElement('canvas'), dk = dark.getContext('2d'), wph = [0, 0], sw = [0, 0], lowT = 0;
  function size() { D = Math.min(devicePixelRatio || 1, 2); W = innerWidth; H = innerHeight; cv.width = W * D; cv.height = H * D; S = clamp(Math.sqrt(W * H) / 14, 34, 62); dark.width = Math.ceil(W / 4); dark.height = Math.ceil(H / 4); home0(); }
  addEventListener('resize', size);
  const TITLE = { t: 0 };
  function scene(v, dt, time) {
    const act = v.h.filter(h => h[8] !== 2), m = mode === 'duo' ? (() => { const L = act.filter(h => !h[8]), u = L.length ? L : act; return [u.reduce((a, h) => a + h[0], 0) / u.length, u.reduce((a, h) => a + h[1], 0) / u.length]; })() : (v.h[me]?.[8] === 1 && v.h[1 - me]?.[8] === 0 ? v.h[1 - me] : v.h[me]);
    const k = camI ? Math.min(1, dt * 9) : 1; camI = true; cam.x += (m[0] - cam.x) * k; cam.y += (m[1] - .3 - cam.y) * k; shake = Math.max(0, shake - dt);
    const s = mode === 'duo' ? Math.min(S, W / 15, H / 11) : S, ox = W / 2 - cam.x * s + (Math.random() - .5) * shake * 30, oy = H / 2 - cam.y * s + (Math.random() - .5) * shake * 30, on = (x, y, p = 2) => x * s + ox > -p * s && x * s + ox < W + p * s && y * s + oy > -p * s && y * s + oy < H + p * s;
    const base = () => g.setTransform(D * s, 0, 0, D * s, D * ox, D * oy), at = (x, y, f) => { g.save(); g.translate(x, y); f(); g.restore(); };
    g.setTransform(D, 0, 0, D, 0, 0); g.fillStyle = THEMES[(v.f - 1) % 3].n; g.fillRect(0, 0, W, H); base(); g.drawImage(floorCv, 0, 0, N, N);
    for (const h of act) { const R = 8; for (let y = Math.max(0, h[1] - R | 0); y < h[1] + R && y < N; y++) for (let x = Math.max(0, h[0] - R | 0); x < h[0] + R && x < N; x++) if (Math.hypot(x - h[0], y - h[1]) < R) seen[y * N + x] = 1; }
    // sortie
    const e = map.exit; if (on(e.x, e.y, 3)) at(e.x, e.y, () => { const c = v.b ? '#8a2b22' : '#7fe0d0'; Art.circ(g, 0, 0, 1.15, '#0008'); for (let i = 0; i < 4; i++) { g.strokeStyle = c; g.globalAlpha = .9 - i * .18; g.lineWidth = .1; g.beginPath(); g.arc(0, 0, 1.05 - i * .26, time * (1.5 + i) + i, time * (1.5 + i) + i + 4.4); g.stroke(); } g.globalAlpha = 1; });
    const Q = []; map.items.forEach((i, n) => { if (v.it[n] === '1' && on(i.x, i.y)) Q.push([i.y, () => at(i.x, i.y, () => { g.fillStyle = '#0006'; g.beginPath(); g.ellipse(0, .13, .3, .1, 0, 0, 7); g.fill(); if (i.t !== 4) g.translate(0, Math.sin(time * 3 + i.x) * .05 - .04); g.scale(1.15, 1.15); Art.items[i.t](g); })]); });
    map.doors.forEach((d, n) => { if (v.dr[n] === '1' && on(d.x, d.y)) Q.push([d.y + .8, () => at(d.x + .5, d.y + .5, () => Art.door(g))]); }); map.nests.forEach((o, n) => { if (v.n[n] > 0 && on(o.x, o.y)) Q.push([o.y + .9, () => at(o.x + .5, o.y + .5, () => Art.nest(g, o.t, v.n[n], time))]); });
    for (const o of v.m) if (on(o[2], o[3], 3)) Q.push([o[3], () => at(o[2], o[3], () => { const t = o[1], b = t === 3; g.fillStyle = '#0006'; g.beginPath(); g.ellipse(0, 0, MON[t].r, MON[t].r * .4, 0, 0, 7); g.fill(); if (Math.cos(o[4]) < 0) g.scale(-1, 1); const p = time * (b ? 5 : 8) + o[0]; g.translate(0, t === 1 ? Math.sin(p * .5) * .08 - .06 : -Math.abs(Math.sin(p)) * .05); const c = sprites[t][Math.sin(p) > 0 ? 1 : 0][o[5]]; const w = c.width / SP, h = c.height / SP; g.drawImage(c, -w / 2, -h * .93, w, h); })]);
    v.h.forEach((h, i) => { if (h[8] === 2) return; wph[i] += dt * (h[11] ? 13 : 0); if (!h[11]) wph[i] = 0; sw[i] = h[9] ? Math.min(1, sw[i] + dt * 8) : 0;
      Q.push([h[1], () => at(h[0], h[1], () => { if (h[8] === 1) { Art.circ(g, 0, .05, .3, '#0006'); g.fillStyle = '#8f9a9e'; g.beginPath(); g.roundRect(-.24, -.6, .48, .66, [.24, .24, .04, .04]); g.fill(); g.fillStyle = Art.TEAM[i]; g.fillRect(-.04, -.45, .08, .34); g.fillRect(-.14, -.36, .28, .08); return; } if (h[10] && Math.sin(time * 60) > 0) g.globalAlpha = .45; g.scale(1.12, 1.12); Art.hero(g, h[7], i, h[2], wph[i], sw[i]); })]); });
    Q.sort((a, b) => a[0] - b[0]).forEach(q => q[1]());
    for (const a of arcs) at(a.x, a.y - .35, () => { g.rotate(a.a); g.strokeStyle = '#fff'; g.globalAlpha = a.l / .14; g.lineWidth = .12; g.beginPath(); g.arc(-.5, 0, 1, -.9, .9); g.stroke(); }); arcs = arcs.filter(a => (a.l -= dt) > 0);
    for (const o of v.p) if (on(o[2], o[3])) at(o[2], o[3] - .35, () => { g.rotate(o[1] === 0 ? time * 18 : o[4]); g.scale(1.2, 1.2); Art.shot(g, o[1]); });
    for (const t of torches) if (on(t.x, t.y)) at(t.x, t.y, () => { g.fillStyle = '#4b2f1c'; g.fillRect(-.05, 0, .1, .3); const f = Math.sin(time * 11 + t.s) * .04; g.fillStyle = '#ff8b2c'; g.beginPath(); g.ellipse(0, -.1, .12, .2 + f, 0, 0, 7); g.fill(); g.fillStyle = '#ffe08a'; g.beginPath(); g.ellipse(0, -.05, .06, .11 + f, 0, 0, 7); g.fill(); });
    parts = parts.filter(p => (p.l -= dt) > 0); for (const p of parts) { p.x += p.vx * dt; p.y += p.vy * dt; p.vz -= 9 * dt; p.z = Math.max(0, p.z + p.vz * dt); g.globalAlpha = Math.min(1, p.l * 3); g.fillStyle = p.c; g.fillRect(p.x - .05, p.y - p.z - .05, .1, .1); } g.globalAlpha = 1;
    // obscurité trouée par les lumières
    const q = s / 4; dk.setTransform(1, 0, 0, 1, 0, 0); dk.globalCompositeOperation = 'source-over'; dk.clearRect(0, 0, dark.width, dark.height); dk.fillStyle = '#070504e0'; dk.fillRect(0, 0, dark.width, dark.height); dk.globalCompositeOperation = 'destination-out';
    const light = (x, y, r, a) => { const X = x * q + ox / 4, Y = y * q + oy / 4; r *= q; if (X < -r || Y < -r || X > dark.width + r || Y > dark.height + r) return; const G2 = dk.createRadialGradient(X, Y, 0, X, Y, r); G2.addColorStop(0, `rgba(0,0,0,${a})`); G2.addColorStop(.45, `rgba(0,0,0,${a * .75})`); G2.addColorStop(1, 'rgba(0,0,0,0)'); dk.fillStyle = G2; dk.fillRect(X - r, Y - r, r * 2, r * 2); };
    act.forEach(h => light(h[0], h[1] - .3, h[8] ? 3 : 8.5, 1)); torches.forEach(t => light(t.x, t.y + .7, 4.2 + Math.sin(time * 9 + t.s) * .15, .85)); light(e.x, e.y, 4, .8); v.p.forEach(o => light(o[2], o[3], o[1] === 2 || o[1] === 4 ? 2.2 : .8, .6)); map.nests.forEach((o, n) => v.n[n] > 0 && light(o.x + .5, o.y + .5, 1.8, .5));
    for (const r of rings) light(r.x, r.y, 11, r.l * 2);
    g.setTransform(D, 0, 0, D, 0, 0); g.imageSmoothingEnabled = true; g.drawImage(dark, 0, 0, dark.width * 4, dark.height * 4); base();
    for (const r of rings) { const a = 1 - r.l / .5; g.strokeStyle = '#7fe0d0'; g.globalAlpha = 1 - a; g.lineWidth = .4 * (1 - a) + .05; g.beginPath(); g.arc(r.x, r.y, 6.5 * Math.sqrt(a), 0, 7); g.stroke(); } g.globalAlpha = 1; rings = rings.filter(r => (r.l -= dt) > 0);
    // partenaire hors champ, barre du gardien
    g.setTransform(D, 0, 0, D, 0, 0); if (mode !== 'duo') v.h.forEach((h, i) => { if (i === me || h[8] === 2) return; const x = h[0] * s + ox, y = h[1] * s + oy; if (x > 0 && y > 0 && x < W && y < H) return; const a = Math.atan2(y - H / 2, x - W / 2), px = clamp(x, 26, W - 26), py = clamp(y, 130, H - 26); g.save(); g.translate(px, py); g.rotate(a); g.fillStyle = Art.TEAM[i]; g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.moveTo(16, 0); g.lineTo(-8, -10); g.lineTo(-8, 10); g.closePath(); g.fill(); g.stroke(); g.restore(); });
    const boss = v.m.find(o => o[1] === 3); if (boss && on(boss[2], boss[3], 1)) { const w = Math.min(320, W * .7), x = (W - w) / 2, y = H * .2; g.fillStyle = '#000a'; g.fillRect(x - 3, y - 3, w + 6, 14); g.fillStyle = '#c8372d'; g.fillRect(x, y, w * boss[6], 8); }
    if (mode !== 'guest' || v.h[1]) { const L = v.h.filter(h => !h[8]), inn = L.filter(h => Math.hypot(h[0] - e.x, h[1] - e.y) < 1.3); if (inn.length && msgT <= 0) { if (v.b) say("Il faut d'abord vaincre l'ogre", .3); else if (inn.length < L.length) say('La sortie attend ton partenaire', .3); } }
    lowT -= dt; if (lowT <= 0) v.h.forEach(h => { if (!h[8] && h[3] < 130 && h[3] > 0) { lowT = 12; say(CLASSES[h[7]].name + ' meurt de faim, vite, à manger !', 2.2); } });
  }
  const txt = (el, t) => { if (el.textContent !== t) el.textContent = t; }, mp = $('map').getContext('2d');
  let mapT = 0;
  function hud(v, dt) {
    [0, 1].forEach(i => { const h = v.h[i], el = $('h' + i); el.style.visibility = h ? '' : 'hidden'; if (!h) return; const [a, b, c, d] = el.children; txt(a, CLASSES[h[7]].name + (mode !== 'duo' && i === me && v.h.length > 1 ? ' (toi)' : '')); txt(b, h[8] === 1 ? 'Mort' : h[8] === 2 ? 'Absent' : String(h[3])); c.firstChild.style.width = h[3] / h[4] * 100 + '%'; txt(d, `Niv. ${h[5]} · ${h[6]} potion${h[6] > 1 ? 's' : ''}`); el.classList.toggle('low', h[3] < 150); });
    txt($('mid').children[0], 'Étage ' + v.f); txt($('mid').children[1], `${v.o} or · ${v.k} clé${v.k > 1 ? 's' : ''}`);
    if ((mapT -= dt) < 0) { mapT = .2; mp.clearRect(0, 0, 112, 112); mp.fillStyle = '#0d0a09b0'; mp.fillRect(0, 0, 112, 112); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const c = map.g[y * N + x]; if (c && seen[y * N + x]) { mp.fillStyle = c === DOOR ? '#f0b43c' : c === NEST ? '#e0563f' : '#9a8f7c'; mp.fillRect(x * 2, y * 2, 2, 2); } } map.items.forEach((i, n) => { if (v.it[n] === '1' && seen[(i.y | 0) * N + (i.x | 0)] && (i.t === 2 || i.t === 0)) { mp.fillStyle = i.t === 2 ? '#ffe03c' : '#ff9d55'; mp.fillRect(i.x * 2 - 2, i.y * 2 - 2, 4, 4); } }); if (seen[(map.exit.y | 0) * N + (map.exit.x | 0)]) { mp.fillStyle = '#7fe0d0'; mp.fillRect(map.exit.x * 2 - 3, map.exit.y * 2 - 3, 6, 6); } v.h.forEach((h, i) => { if (h[8] !== 2) { mp.fillStyle = '#fff'; mp.fillRect(h[0] * 2 - 3, h[1] * 2 - 3, 6, 6); mp.fillStyle = Art.TEAM[i]; mp.fillRect(h[0] * 2 - 2, h[1] * 2 - 2, 4, 4); } }); }
  }
  // fond du menu : les quatre héros face aux monstres, à la lueur des torches
  function title(time) {
    g.setTransform(D, 0, 0, D, 0, 0); g.fillStyle = '#2a1a16'; g.fillRect(0, 0, W, H); const s = Math.max(46, Math.min(W / 13, 84)); for (let y = 0; y < H / s * 3 + 1; y++) for (let x = -1; x < W / s * 1.5; x++) { g.fillStyle = (x * 7 + y * 13) % 5 ? '#4a3029' : '#573a30'; g.fillRect((x + (y % 2) * .5) * s * .7, y * s * .34, s * .66, s * .3); }
    const fy = H * .8; g.fillStyle = '#6e4a3a'; g.fillRect(0, fy, W, H); for (let i = -14; i < 15; i++) { g.strokeStyle = '#0003'; g.lineWidth = 2; g.beginPath(); g.moveTo(W / 2 + i * s, fy); g.lineTo(W / 2 + i * s * 2.4, H); g.stroke(); }
    g.save(); g.translate(0, fy + s * .55); const big = s * 1.5; [0, 1, 2, 3].forEach(i => { g.save(); g.translate(W * (.06 + .1 * i), (i % 2) * s * .5); g.scale(big, big); Art.hero(g, i, i % 2, -.1, time * 2 + i, 0); g.restore(); }); [[.93, 3], [.82, 2], [.72, 0], [.64, 1]].forEach(([x, t], i) => { g.save(); g.translate(W * x, (i % 2) * s * .5); g.scale(-big, big); Art.mons[t](g, Math.sin(time * 3 + i) * .5 + .5); g.restore(); }); g.restore();
    const L = g.createRadialGradient(W / 2, H * .55, 0, W / 2, H * .55, Math.max(W, H) * .7); L.addColorStop(0, '#ff9a4a30'); L.addColorStop(1, '#070504d0'); g.fillStyle = L; g.fillRect(0, 0, W, H);
  }
  function frame(now) { requestAnimationFrame(frame); const dt = sim(now); if (msgT > 0) msgT -= dt; $('msg').style.opacity = msgT > 0 && $('menu').hidden ? 1 : 0; if (view && map) { scene(view, dt, now / 1000); hud(view, dt); } else title(now / 1000); }
  setInterval(() => { if (document.hidden && mode === 'host') sim(performance.now()); }, 250);
  size(); enter(); requestAnimationFrame(frame);
}
