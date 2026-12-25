// Affichage, commandes, réseau (pair-à-pair PeerJS). L'hôte simule tout.
{
  const { N, FLOOR, NEST, GATE, CLASSES, CRACK, SHOP, price, speedOf, spikes, sawAt, makeSpecies, makeMap, Game, walk, tie, clamp, RULES, R: RU, WEAP, CURSE, AWARD, LAST, tide } = Sim, $ = id => document.getElementById(id);
  const cv = $('c'), g = cv.getContext('2d'), touch = matchMedia('(pointer:coarse)').matches;
  const VER = 7, MAX = 10; let mode = 'menu', G = null, me = 0, cls = [0, 3], view = null, prev = null, cur = null, acc = 0, joinCode = null;
  try { const s = JSON.parse(localStorage.affames || '{}'); if (CLASSES[s.c]) cls[0] = s.c; } catch { }

  // ---------- menu des héros ----------
  let duoPick = 0;
  $('cls').innerHTML = CLASSES.map((c, i) => `<button data-c="${i}"><canvas width="128" height="128"></canvas>${c.name}</button>`).join('');
  document.querySelectorAll('#cls canvas').forEach((c, i) => { const x = c.getContext('2d'); x.translate(64, 116); x.scale(72, 72); Art.hero(x, i, 0, .5, 0, 0); });
  const marks = () => document.querySelectorAll('#cls button').forEach((b, i) => { b.classList.toggle('p0', cls[0] === i); b.setAttribute('aria-pressed', cls[0] === i); });
  document.querySelectorAll('#cls button').forEach((b, i) => b.onclick = () => { cls[0] = i; marks(); try { localStorage.affames = JSON.stringify({ ...JSON.parse(localStorage.affames || '{}'), c: i }); } catch { } audio(); }); marks();
  $('keys').textContent = touch ? 'Pouce gauche pour bouger, ton héros attaque tout seul ce qui est devant lui. Garde « Parade » appuyé pour te protéger : levée juste avant le coup, elle sonne l’attaquant et renvoie les tirs.'
    : 'ZQSD ou flèches pour bouger : ton héros attaque tout seul ce qui est devant lui. Espace pour parer, E pour la potion, P pour la pause. À deux sur ce clavier : flèches, Entrée et Maj droite pour le second. Une parade levée juste avant le coup sonne l’attaquant et renvoie les tirs.';
  if (touch) $('duo').hidden = true;

  // ---------- commandes ----------
  const down = new Set(), stick = { x: 0, y: 0, id: null, ox: 0, oy: 0 }, btn = { a: 0 }, taps = [0, 0];
  const K = [{ l: 'KeyA', r: 'KeyD', u: 'KeyW', d: 'KeyS', a: 'Space', p: 'KeyE' }, { l: 'ArrowLeft', r: 'ArrowRight', u: 'ArrowUp', d: 'ArrowDown', a: 'Enter', p: 'ShiftRight' }];
  const used = new Set(K.flatMap(k => Object.values(k)));
  addEventListener('keydown', e => { if ((e.code === 'KeyP' || e.code === 'Escape') && mode !== 'menu' && !e.repeat && !over) { e.preventDefault(); return pause(); } if (mode !== 'menu' && $('menu').hidden && used.has(e.code)) { e.preventDefault(); if (!e.repeat) { down.add(e.code); K.forEach((k, i) => { if (k.p === e.code) taps[i]++; }); } } audio(); });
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
  let ac = null, sound = 0, lastS = {}; try { sound = +localStorage.affamesSon || 0; } catch { } // 0 tout, 1 sans musique, 2 muet
  function audio() { if (!ac) try { ac = new (window.AudioContext || webkitAudioContext)(); } catch { } if (ac?.state === 'suspended') ac.resume(); }
  const tone = (f, f2, d, type, v, at = 0) => { if (!ac || sound > 1) return; const o = ac.createOscillator(), a = ac.createGain(), t = ac.currentTime + at; o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f2, t + d); a.gain.setValueAtTime(v, t); a.gain.exponentialRampToValueAtTime(.001, t + d); o.connect(a).connect(ac.destination); o.start(t); o.stop(t + d); };
  const sndT = () => $('snd').textContent = ['Son et musique', 'Sans musique', 'Muet'][sound]; sndT();
  $('snd').onclick = () => { sound = (sound + 1) % 3; try { localStorage.affamesSon = sound; } catch { } sndT(); audio(); };
  const SND = { shot: () => tone(520, 240, .07, 'triangle', .06), slash: () => tone(300, 90, .1, 'sawtooth', .07), die: () => tone(180, 50, .16, 'square', .06), ouch: () => tone(130, 70, .14, 'sawtooth', .1), chip: () => tone(900, 400, .04, 'square', .02), boom: () => tone(120, 32, .5, 'sawtooth', .2), bomb: () => { tone(90, 25, .8, 'sawtooth', .28); tone(700, 60, .5, 'triangle', .12); }, get: () => { tone(620, 620, .08, 'triangle', .12); tone(930, 930, .14, 'triangle', .12, .07); }, pare: () => tone(700, 420, .09, 'square', .05), boing: () => tone(140, 420, .22, 'sine', .16), siffle: () => { tone(1500, 2100, .35, 'sine', .05); }, colle: () => tone(260, 120, .16, 'sawtooth', .06), door: () => tone(200, 80, .35, 'square', .09), lvl: () => [523, 659, 784].forEach((f, i) => tone(f, f, .2, 'triangle', .13, i * .08)), dead: () => tone(300, 40, .9, 'sawtooth', .18), hex: () => tone(330, 160, .15, 'sine', .06), btn: () => tone(440, 880, .12, 'square', .08), timer: () => [660, 660, 660].forEach((f, i) => tone(f, f, .06, 'square', .08, i * .13)), buy: () => { tone(740, 740, .07, 'triangle', .14); tone(1110, 1110, .16, 'triangle', .14, .06); }, trap: () => { tone(220, 60, .35, 'sawtooth', .16); tone(160, 45, .4, 'square', .08, .05); }, myst: () => [400, 500, 450, 700].forEach((f, i) => tone(f, f * 1.2, .1, 'triangle', .14, i * .08)), vol: () => tone(900, 200, .25, 'triangle', .14), first: () => [523, 784].forEach((f, i) => tone(f, f, .2, 'triangle', .14, i * .1)), tok: () => tone(240, 200, .05, 'square', .05), crack: () => { tone(160, 40, .4, 'sawtooth', .18); tone(700, 1400, .25, 'triangle', .08, .2); }, miam: () => { tone(300, 200, .07, 'square', .08); tone(260, 180, .07, 'square', .08, .09); }, boum: () => { tone(110, 28, .45, 'sawtooth', .22); tone(60, 24, .5, 'square', .1); }, arme: () => tone(340, 80, .12, 'sawtooth', .1), ting: () => tone(1500, 1200, .25, 'triangle', .16), casse: () => { tone(500, 100, .2, 'square', .1); tone(300, 70, .2, 'square', .08, .06); }, prend: () => [392, 587].forEach((f, i) => tone(f, f, .12, 'triangle', .14, i * .07)), maudit: () => [311, 294, 208].forEach((f, i) => tone(f, f * .97, .28, 'sawtooth', .09, i * .13)), ver: () => { tone(48, 34, .9, 'sawtooth', .24); tone(70, 40, .7, 'square', .1, .15); }, monte: () => tone(300, 420, .1, 'square', .08), wagon: () => [0, .12, .24, .36].forEach(t => tone(180, 120, .07, 'square', .08, t)), pivot: () => tone(90, 60, .35, 'square', .14), porte: () => tone(300, 1200, .22, 'sine', .14), corde: () => tone(700, 250, .08, 'sawtooth', .07), choc: () => tone(200, 90, .12, 'triangle', .2), maree: () => { tone(140, 320, .9, 'sine', .14); tone(220, 90, .9, 'sine', .08, .2); }, tresor: () => [523, 494, 523, 494, 523, 494].forEach((f, i) => tone(f, f, .11, 'square', .1, i * .12)), gagne: () => [392, 523, 659, 784, 1047].forEach((f, i) => tone(f, f, .32, 'triangle', .16, i * .13)), pic: () => tone(900, 160, .1, 'sawtooth', .1), fleche: () => tone(1000, 500, .07, 'triangle', .05), floor: () => [262, 330, 392, 523].forEach((f, i) => tone(f, f, .25, 'triangle', .1, i * .1)) };

  // ---------- musique : écrite note à note par le programme, en ré dorien ; l'humeur suit la partie ----------
  const Musique = (() => {
    const DEG = [0, 2, 3, 5, 7, 9, 10], hz = d => 146.83 * 2 ** ((DEG[(d % 7 + 7) % 7] + 12 * Math.floor(d / 7)) / 12);
    const HUM = { donjon: { q: .3, v: .8, acc: [[0, 0, 3, 4], [0, 6, 5, 4], [0, 2, 3, 6], [0, 3, 6, 4]] }, boutique: { q: .36, v: .6, acc: [[2, 5, 3, 6], [2, 6, 3, 2]] }, gardien: { q: .225, v: 1, acc: [[0, 0, 1, 1], [0, 0, 6, 4]] }, menu: { q: .4, v: .55, acc: [[0, 3, 4, 0], [0, 5, 6, 0]] } };
    const LUTH = [0, 2, 4, 2, 7, 4, 2, 4], AIRS = [[7, , 8, 9, , 8, 7, , 9, , 11, , 9, , , ,], [11, , 9, , 8, 9, 7, , 6, , 7, 8, 7, , , ,], [7, 9, 11, , 12, , 11, 9, 8, , 9, , 7, , , ,], [4, , 6, 7, , , 8, , 9, 8, 7, 6, 7, , , ,]];
    let bus = null, t = 0, n = 0, hum = '', graine = 1, bruit = null;
    const note = (f, at, d, type, v, cible) => { const o = cible.ctx.createOscillator(), a = cible.ctx.createGain(); o.type = type; o.frequency.value = f; a.gain.setValueAtTime(0, at); a.gain.linearRampToValueAtTime(v, at + .012); a.gain.exponentialRampToValueAtTime(.0008, at + d); o.connect(a).connect(cible.out); o.start(at); o.stop(at + d + .02); };
    const peau = (at, v, f, cible) => { if (!bruit || bruit.sampleRate !== cible.ctx.sampleRate) { bruit = cible.ctx.createBuffer(1, cible.ctx.sampleRate * .2 | 0, cible.ctx.sampleRate); const b = bruit.getChannelData(0); let x = 7; for (let i = 0; i < b.length; i++) { x = x * 16807 % 2147483647; b[i] = (x / 1073741823 - 1) * (1 - i / b.length) ** 3; } } const s = cible.ctx.createBufferSource(), a = cible.ctx.createGain(), l = cible.ctx.createBiquadFilter(); s.buffer = bruit; l.type = 'bandpass'; l.frequency.value = f; a.gain.value = v; s.connect(l).connect(a).connect(cible.out); s.start(at); };
    function pas(h, k, at, cible, gr) { // une croche
      const H = HUM[h], mes = Math.floor(k / 8), i = k % 8, phr = Math.floor(mes / 4), A = H.acc[(phr + gr) % H.acc.length][mes % 4], v = H.v * (i % 4 ? .8 : 1);
      if (i === 0 || i === 4 || (h === 'gardien' && i % 2 === 0)) note(hz(A - 7), at, H.q * 2.4, 'triangle', .13 * v, cible); if (h !== 'gardien' || i % 2) note(hz(A + LUTH[(i + (mes % 2) * 2) % 8]), at, .5, 'triangle', .045 * v, cible);
      const air = AIRS[(phr + gr) % AIRS.length], m = air[k % 16]; if (phr % 3 !== 2 && m !== undefined && h !== 'menu') { note(hz(m + (mes % 4 > 1 ? 0 : A > 3 ? -1 : 0)), at, H.q * 1.9, 'square', .017 * v, cible); note(hz(m + (mes % 4 > 1 ? 0 : A > 3 ? -1 : 0)), at, H.q * 1.9, 'sine', .05 * v, cible); }
      if (h === 'donjon' || h === 'gardien') { if (i === 0 || i === 4 || (h === 'gardien' && i === 3)) peau(at, .3 * v, 110, cible); if (i === 2 || i === 6 || i === 7 && mes % 4 === 3) peau(at, .1 * v, 1500, cible); }
    }
    return { HUM, pas, tic(h, gr) { if (!ac || ac.state !== 'running') return; if (!bus) { bus = { ctx: ac, out: ac.createGain() }; bus.out.connect(ac.destination); } bus.out.gain.setTargetAtTime(sound ? 0 : 1.6, ac.currentTime, .15); if (sound) { t = 0; return; }
      if (h !== hum || gr !== graine) { hum = h; graine = gr; n = 0; t = Math.max(t, ac.currentTime + .1); } if (t < ac.currentTime) t = ac.currentTime + .08; while (t < ac.currentTime + .35) { pas(hum, n++, t, bus, graine); t += HUM[hum].q * (n % 2 ? 1.08 : .92); } } };
  })();
  window.Musique = Musique;
  setInterval(() => { if (document.hidden) return; const p = !$('pause').hidden && !$('menu').hidden; if (p) return; Musique.tic(!view ? 'menu' : view.sh || view.w ? 'boutique' : view.b && view.m.some(o => o[1] === 4 && Math.hypot(o[2] - cam.x, o[3] - cam.y) < 12) || view.tz?.[3] ? 'gardien' : 'donjon', view ? view.f : 0); }, 120);

  // ---------- effets ----------
  let parts = [], shake = 0, rings = [], arcs = [], booms = [], msgT = 0;
  const hint = (t, s) => { $('sub').textContent = t; subT = s; };
  const say = (t, s = 2.4) => { $('msg').textContent = t; msgT = s; };
  const spray = (x, y, n, c, v = 3) => { for (let i = 0; i < n && parts.length < 260; i++) { const a = Math.random() * 6.3, s = Math.random() * v; parts.push({ x, y, z: .4, vx: Math.cos(a) * s, vy: Math.sin(a) * s, vz: 1 + Math.random() * 2.5, l: .5 + Math.random() * .3, c }); } };
  let sp = [], shakeAt = (x, y, k) => { if (view && Math.hypot(x - cam.x, y - cam.y) < 11) shake = Math.max(shake, k); };
  const HUE = [['rouge', 'rouge'], ['bleu', 'bleue'], ['vert', 'verte'], ['jaune', 'jaune'], ['violet', 'violette'], ['orange', 'orange'], ['rose', 'rose'], ['turquoise', 'turquoise'], ['blanc', 'blanche'], ['gris', 'grise']];
  const label = (c, i) => CLASSES[c].name + ' ' + HUE[i % 10][c % 2];
  const name = i => { const h = view?.h; return !h?.[i] ? '' : h.length > 2 || (h.length > 1 && h[0][7] === h[1][7]) ? label(h[i][7], i) : CLASSES[h[i][7]].name; }, near = (x, y) => { let b = 0, d = 99; view?.h.forEach((h, i) => { const e = Math.hypot(h[0] - x, h[1] - y); if (e < d) { d = e; b = i; } }); return b; };
  function fx([t, x, y, v]) {
    const now = performance.now(); if (now - (lastS[t] || 0) > 45) { lastS[t] = now; SND[t]?.(); }
    if (t === 'die') spray(x, y, v === 4 ? 60 : 8, sp[v] ? `hsl(${sp[v].hue} 58% 54%)` : '#ccc');
    if (t === 'chip') spray(x, y, 3, '#b8a58c', 2); if (t === 'ouch') { spray(x, y, 5, '#c8372d'); if (view && Math.hypot(x - view.h[me]?.[0], y - view.h[me]?.[1]) < .6) shake = Math.max(shake, .15); }
    if (t === 'boom') { spray(x, y, 26, '#ff9a4a', 5); shake = .25; } if (t === 'bomb') { rings.push({ x, y, l: .5 }); spray(x, y, 40, '#7fe0d0', 9); shake = .45; }
    if (t === 'get') spray(x, y, 7, ['#e08a48', '#ffe08a', '#ffd34d', '#3aa7d8', '#ffe08a', '#dfe7ea', '#c06af0'][v]); if (t === 'slash') arcs.push({ x, y, a: v, l: .14 });
    if (t === 'lvl') { spray(x, y, 20, '#ffe08a', 4); if (view && Math.hypot(x - view.h[me]?.[0], y - view.h[me]?.[1]) < 1) say('Niveau ' + v + ' !', 1.4); }
    if (t === 'dead' && view?.h.length > 1) say(`${name(near(x, y))} est à terre jusqu’à l’étage suivant.`, 3);
    if (t === 'echec') { shake = .4; say(view?.h.length > 1 ? `Tout le monde est tombé. On recommence l’étage ${v}` : `Tu es tombé. On recommence l’étage ${v}`, 3.6); }
    if (t === 'btn') { spray(x, y, 12, Art.BC[1]); say(v ? `Encore ${v} bouton${v > 1 ? 's' : ''} orange` : 'La sortie est ouverte !', 2.2); }
    if (t === 'timer') { spray(x, y, 12, Art.BC[2]); say(`Salle au trésor ouverte ${v} secondes, cours !`, 2.4); }
    if (t === 'pare') { spray(x, y - .3, v > 1 ? 16 : 5, v > 1 ? '#ffe08a' : '#dfe7ea', v > 1 ? 6 : 3); if (v > 1) { booms.push({ x, y: y - .4, r: .9, l: .2 }); shakeAt(x, y, .08); tone(880, 1320, .16, 'triangle', .12); } }
    if (t === 'boing') { spray(x, y, 10, '#f2cf6a', 5); shakeAt(x, y, .1); } if (t === 'siffle') { rings.push({ x, y, l: .5 }); spray(x, y - .6, 10, '#fff', 3); } if (t === 'colle' && (mode === 'duo' || v === me)) say('Pare pour décoller la saucisse !', 2);
    if (t === 'first') say(`${name(Math.floor(v / 1000))} arrive en premier : +${v % 1000} XP`, 2.2);
    if (t === 'crack') { spray(x, y, 34, '#b8a58c', 5); shakeAt(x, y, .2); say('Une salle secrète !', 1.8); } if (t === 'tok') spray(x, y, 2, '#b8a58c', 2); if (t === 'miam') spray(x, y, 26, '#e2ac5d', 5); if (t === 'pic') spray(x, y, 12, '#c8372d', 4); if (t === 'ting') spray(x, y, 8, '#fff', 5);
    if (t === 'boum') { spray(x, y, 30, '#ff9a4a', 7); spray(x, y, 12, '#ffe08a', 5); booms.push({ x, y, r: v, l: .32 }); shakeAt(x, y, .3); } if (t === 'arme') { const k = Math.floor(v / 10), a = v % 10; if (k !== 1 && k !== 2) arcs.push({ x, y, a, l: .16, r: k === 0 ? 1.7 : k === 3 ? .1 : 1.25, w: k === 3 ? 2.6 : 0 }); if (k === 0) shakeAt(x, y, .06); if (k === 2) spray(x, y, 9, '#ffd98a', 6); }
    if (t === 'prend') { const i = v / 10 | 0, W = WEAP[v % 10]; if (mode === 'duo' || i === me) say(`${W.name} !`, 1.4); } if (t === 'casse') { const i = v / 10 | 0; if (mode === 'duo' || i === me) say(`${WEAP[v % 10].name} : c’est cassé`, 1.4); spray(x, y, 12, '#aab4b8', 4); }
    if (t === 'maudit') { const C = CURSE[v % 10]; spray(x, y, 26, '#c06af0', 5); say(`${name(v / 10 | 0)} porte ${['la ', 'les ', 'le ', 'l’'][v % 10]}${C.name} !`, 3.4); hint(`${C.txt[0].toUpperCase() + C.txt.slice(1)}. ${view?.h.length > 1 ? 'Touche quelqu’un pour t’en débarrasser.' : 'Pas moyen de s’en débarrasser seul.'}`, 5); }
    if (t === 'ver') { spray(x, y, 40, '#8a6a4a', 7); shakeAt(x, y, v ? .3 : .5); if (v === 0) say('Le sol gronde…', 1.6); if (v === 2) say('Le ver s’enfuit !', 1.6); } if (t === 'porte') spray(x, y, 16, '#9fe6f0', 5); if (t === 'choc') spray(x, y, 5, '#ffe9a8', 4);
    if (t === 'maree') say(v ? 'Marée haute !' : 'L’eau se retire', 1.8); if (t === 'tresor') { shake = .4; say(v === 99 ? 'Le trésor est par terre !' : `${name(v)} a le trésor ! Tout le monde dehors !`, 3); } if (t === 'gagne') spray(x, y, 80, '#ffd34d', 9);
    if (t === 'myst') { spray(x, y, 30, Art.BC[3], 5); shake = .2; const w = name(v / 10 | 0); say(['Pluie d’or, servez-vous !', `${w} devient géant !`, 'Un festin !'][v % 10], 2.6); }
    if (t === 'trap') { spray(x, y, 18, '#d63a2c', 4); const i = v / 10 | 0, w = name(i); if (i === me) shake = .2; say(v % 10 === 1 ? `Embuscade pour ${w} !` : `${w} est englué !`, 2.2); }
  }

  // ---------- réseau ----------
  let peer = null, conn = null, lastRx = 0, buf = [], offset = null, sendAt = 0, tries = 0, dugL = [], dugK = '', retry = 0, pred = null;
  const PO = window.PEER_OPTS || {}, ID = c => 'affames-fel2fram-' + c, net = t => { if ($('net').textContent !== t) $('net').textContent = t; };
  const FAIL = "Connexion impossible. Un VPN ou un pare-feu d'entreprise peut bloquer le jeu : essaie en 4G ou sur un autre Wi-Fi.";
  // l'hôte tient une fiche par invité ; `uid` permet de retrouver son héros après une coupure, un rechargement ou une fermeture
  const guests = new Map(), FK = v => v.sd + ':' + v.f + ':' + v.tn; let uid = '', link = '', lobN = 0, code = null;
  const hasard = () => Math.random().toString(36).slice(2, 12); try { uid = sessionStorage.affames ||= hasard(); } catch { uid = hasard(); }
  // la dernière partie, gardée par chacun : son code, ma place, et la sauvegarde du début de l'étage. N'importe qui peut la relancer
  const Partie = {
    r: null, lire() { try { const o = JSON.parse(localStorage.affamesPartie || 'null'); this.r = o && o.v === VER && Date.now() - o.d < 864e5 * 3 ? o : null; } catch { this.r = null; } return this.r; },
    ecrire() { try { localStorage.affamesPartie = JSON.stringify(this.r); } catch { } },
    noter(o) { this.r = { v: VER, u: uid, c: code, m: mode, d: Date.now(), t: Date.now(), n: 0, ...(this.r?.c === code && this.r.u === uid && this.r.m === mode ? this.r : {}), ...o, d: Date.now(), t: Date.now() }; this.ecrire(); },
    libre() { if (this.r) { this.r.t = 0; this.ecrire(); } }, oublier() { this.r = null; try { localStorage.removeItem('affamesPartie'); } catch { } },
    qui(c) { const o = this.lire(); if (o && o.c === c && (o.u === uid || Date.now() - o.t > 4500)) uid = o.u; else if (o && o.c === c) uid = hasard(); try { sessionStorage.affames = uid; } catch { } }
  };
  addEventListener('pagehide', () => { if (mode !== 'menu') Partie.libre(); });
  const lag = g => g.tr === 'ably' ? 9000 : 3000, here = g => g.k?.open && performance.now() - g.rx < lag(g) + 1000, present = () => [...guests.values()].filter(here);
  // relais de secours : même principe que PeerJS, mais tout passe par Ably quand la connexion directe est impossible
  const qs = new URLSearchParams(location.search), relay = {}; let goodTr = null; const slow = () => conn?.tr === 'ably', dead = () => slow() ? 9000 : 3000;
  const ably = c => relay[c] ||= (async () => { if (!window.ABLY_KEY || qs.has('p2p')) throw 0; const [{ makeAblyPeer }] = await Promise.all([import('../js/ably-peer.js?v=10'), window.AblyPubSub || new Promise((ok, no) => { const s = document.createElement('script'); s.src = '../vendor/ably-device.min.js?v=10'; s.onload = ok; s.onerror = no; document.head.append(s); })]); return makeAblyPeer({ Ably: window.AblyPubSub, key: window.ABLY_KEY, room: 'affames-' + c, clientId: 'c' + Math.random().toString(36).slice(2, 10) }); })().catch(e => { delete relay[c]; throw e; });
  const direct = () => { if (qs.has('nop2p') || !window.Peer) throw 0; return window.Peer; };
  const closeNet = () => { const p = peer; peer = conn = null; guests.clear(); link = ''; clearTimeout(retry); p?.destroy(); buf = []; offset = null; pred = null; net(''); };
  const panel = id => { document.body.classList.toggle('sh', id === 'shop'); document.body.classList.toggle('pa', id === 'pause' || id === 'lost'); for (const p of ['home', 'wait', 'end', 'shop', 'pause', 'lost']) $(p).hidden = p !== id; $('menu').hidden = !id; if (id) letGo(); };
  function wait(text, link) { panel('wait'); $('wtext').textContent = text; $('link').hidden = $('share').hidden = $('alone').hidden = !link; if (link) $('link').value = link; qr(link); }
  // le lien en QR code, à scanner sur l'écran de l'hôte ; redessiné seulement quand il change
  function qr(url, e = $('qr')) {
    e.hidden = !url || !self.qrcode; if (e.hidden || e.dataset.url === url) return;
    const q = qrcode(0, 'M'); q.addData(url); q.make(); const n = q.getModuleCount(), z = 8, m = 4; e.width = e.height = (n + 2 * m) * z; e.dataset.url = url;
    const k = e.getContext('2d'); k.fillStyle = '#fff'; k.fillRect(0, 0, e.width, e.height); k.fillStyle = '#14100f'; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) k.fillRect((x + m) * z, (y + m) * z, z, z);
  }
  function host(c = Mots.code(), sv = null) { // sv : on relance une partie sauvegardée, avec le même code
    closeNet(); code = c; const tok = peer = { ps: [], destroy() { this.ps.forEach(p => p.destroy()); } }; let opened = 0, fails = 0, pris = 0; wait(sv ? 'On relance la partie…' : 'Ouverture de la partie…');
    const fail = () => { if (++fails > 1 && !opened && tok === peer && mode === 'menu') { if (pris) { tries = 0; join(c); } else { closeNet(); wait(FAIL); } } }, up = (p, tr) => { tok.ps.push(p);
    p.on('open', () => { opened = 1; if (tok === peer && mode === 'menu') { link = location.href.split('#')[0] + '#' + c; sv ? relancer(sv) : lobby(); } });
    p.on('connection', k => { k.tr = tr; k.on('data', d => {
      if (tok !== peer || !d) return; if (d.v !== VER) { k.send({ old: 1 }); return; }
      const u = String(d.u).slice(0, 16), n = v => clamp(+v || 0, -1, 1); let q = guests.get(u); if (k.old) return;
      if (!q) {
        const free = mode !== 'host' ? present().length < MAX - 1 : G.heroes.length < MAX || G.heroes.some(h => h.st === 2);
        if (!free) { k.send({ full: 1 }); setTimeout(() => k.close(), 500); return; } guests.set(u, q = { i: -1, ev: [], at: 0, n: 0, f: '' });
      }
      if (q.k !== k) { if (q.k) { q.k.old = 1; const o = q.k; setTimeout(() => o.close(), 300); } q.k = k; q.tr = tr; }
      q.rx = performance.now(); if (CLASSES[d.c]) q.c = d.c; q.c ??= 3;
      if (mode !== 'host') return void (lobN !== present().length && lobby());
      if (q.i < 0) { let i = G.heroes.length; if (i >= MAX) { i = G.heroes.findIndex(h => h.st === 2); for (const [a, o] of guests) if (o !== q && o.i === i) guests.delete(a); } G.join(q.c, i); q.i = i; svKey = ''; say(`${label(q.c, i)} rejoint la partie`, 1.8); }
      const h = G.heroes[q.i]; if (d.i) h.inp = { x: n(d.i.x), y: n(d.i.y), a: d.i.a ? 1 : 0, p: d.i.p | 0 }; if (d.s) G.ask(h, d.s); if (d.k) { q.f = d.k[0]; q.n = d.k[1] | 0; } q.sn = d.sn | 0; if (d.z !== undefined) { if (q.z !== undefined && d.z > q.z) mettrePause(q.i); q.z = d.z; } if (d.again && G.over) again();
    }); });
    p.on('disconnected', () => setTimeout(() => { if (tok === peer && !p.destroyed) try { p.reconnect(); } catch { } }, 1500));
    p.on('error', e => { console.warn(tr, e.type); if (e.type === 'unavailable-id') { pris = 1; if (tok === peer && mode === 'host') return void setTimeout(() => { if (tok === peer) rouvrir(tr); }, 6000); if (sv && !opened && tok === peer) { tries = 0; return join(c); } } fail(); }); };
    const rouvrir = tr => { if (tr === 'p2p') try { up(new (direct())(ID(c), PO), 'p2p'); } catch { fail(); } else ably(c).then(P => { if (tok === peer) up(new P(ID(c)), 'ably'); }).catch(fail); }; rouvrir('p2p'); rouvrir('ably');
  }
  // salon : l'hôte voit qui est là et lance quand il veut ; on peut encore arriver après
  function lobby() {
    const L = present(); lobN = L.length; const n = lobN + 1; wait(lobN ? `${n} joueurs prêts : ${[cls[0], ...L.map(q => q.c)].map((c, i) => label(c, i) + (i ? '' : ' (toi)')).join(', ')}. ${n < MAX ? `Il reste ${MAX - n} place${MAX - n > 1 ? 's' : ''}.` : 'C’est complet.'}` : `Fais scanner ce code à tes rivaux ou envoie-leur le lien, jusqu’à ${MAX - 1}. Garde cette page ouverte.`, link);
    $('alone').textContent = lobN ? `Commencer à ${n}` : 'Commencer sans attendre';
  }
  setInterval(() => { if (mode !== 'menu' || !link || !peer) return; if (present().length !== lobN) lobby(); for (const q of present()) q.k.send({ lob: lobN + 1, vr: VER }); }, 600);
  async function join(c) {
    closeNet(); clearTimeout(retry); if (mode !== 'guest') { Partie.qui(c); wait('Connexion à la partie…'); } code = c; const tr = (tries < 2 && goodTr) || (tries % 2 ? 'ably' : 'p2p'), tok = peer = { destroy() { } }; let p; try { const P = tr === 'ably' ? await ably(c) : direct(); if (tok !== peer) return; p = peer = tr === 'ably' ? new P() : new P(PO); } catch { if (tok !== peer) return; peer = null; if (++tries < 6 || mode === 'guest') retry = setTimeout(() => join(c), mode === 'guest' ? 1200 : 0); else { stop(); perdu(c, FAIL); } return; }
    const re = why => { if (p !== peer) return; closeNet(); if (++tries < (Partie.r?.c === c && Partie.r.sv ? 2 : 6) || mode === 'guest') { if (mode === 'guest') net('Connexion perdue, nouvel essai…'); retry = setTimeout(() => join(c), 1500); } else { stop(); perdu(c, why); } };
    const to = setTimeout(() => re(FAIL), tr === 'p2p' ? 7000 : 15000);
    p.on('open', () => { const k = conn = p.connect(ID(c), { reliable: false, serialization: 'json' }); k.tr = tr;
      k.on('open', () => { lastRx = performance.now(); k.send({ v: VER, u: uid, c: cls[0], i: mine() }); });
      k.on('data', d => { if (k !== conn || !d) return; lastRx = performance.now(); if (d.full) { closeNet(); stop(); return wait('Cette partie est déjà complète. Crée la tienne depuis le menu.'); } if (d.old || (Array.isArray(d.h) && d.vr !== VER)) { closeNet(); stop(); return wait('Vous n’avez pas la même version du jeu. Rechargez la page tous.'); }
        if (d.lob) { if (mode === 'guest') return; clearTimeout(to); tries = 0; goodTr = tr; k.send({ v: VER, u: uid, c: cls[0] }); const t = `C’est bon, tu es dans la partie. ${d.lob} joueurs, l’hôte lance quand tout le monde est là.`; if ($('wtext').textContent !== t || $('wait').hidden) wait(t); return; }
        if (!Array.isArray(d.h) || !d.h[d.y]) return;
        if (mode !== 'guest') { clearTimeout(to); tries = 0; goodTr = tr; start('guest'); } if (d.sv) Partie.noter({ sv: d.sv[1], n: d.sv[0] }); if (!$('lost').hidden) panel(view?.sh ? 'shop' : null); lostAt = 0; if (d.pz !== undefined) montrePause(d.pz);
        const n = performance.now() / 1000, o = d.t - n; if (buf.length && d.t < buf.at(-1).t - 1) { buf = []; offset = null; } if (buf.length && d.t <= buf.at(-1).t && !d.w) { buf.at(-1).h = d.h; return; }
        offset = offset === null ? o : Math.max(offset - .0005, o); { const k = FK(d); if (k !== dugK) { dugK = k; dugL = []; } if (d.da <= dugL.length) { dugL = dugL.slice(0, d.da).concat(d.dug); } d.dug = dugL; } d.e.forEach(fx); buf.push(d); if (buf.length > 40) buf.shift(); });
      k.on('close', () => { clearTimeout(to); re("L’hôte a quitté la partie."); }); });
    p.on('error', e => { clearTimeout(to); re(e.type === 'peer-unavailable' ? "Cette partie n’est plus ouverte. Demande un nouveau lien, ou crée la tienne." : FAIL); });
  }
  // hôte introuvable : on peut attendre, ou relancer la partie soi-même
  let lostAt = 0; function perdu(c, why) { const o = Partie.lire(); if (o?.c === c && o.sv) { $('lostT').textContent = `L’hôte ne répond plus. Tu peux relancer la partie ici, au début de l’étage ${o.sv.f} : les autres la retrouveront avec le même lien.`; panel('lost'); } else wait(why); }
  $('takeover').onclick = () => { audio(); const o = Partie.lire(); if (o?.sv) { stop(); uid = o.u; host(o.c, o.sv); } };
  const canShare = touch && navigator.share, shareText = canShare ? 'Envoyer le lien' : 'Copier le lien'; $('share').textContent = $('pshare').textContent = shareText;
  const partage = (b, url) => async () => { const u = url(); try { if (canShare) return void await navigator.share({ title: 'Affamés', text: 'Viens nous défier dans le donjon', url: u }); await navigator.clipboard.writeText(u); b.textContent = 'Lien copié'; setTimeout(() => b.textContent = shareText, 1800); } catch { $('link').select(); } };
  $('share').onclick = partage($('share'), () => $('link').value); $('pshare').onclick = partage($('pshare'), () => lien());

  // ---------- pause : n'importe qui la met, n'importe qui l'enlève ----------
  const lien = () => location.href.split('#')[0] + '#' + code; let pz = 0, zs = 0, svKey = '';
  function mettrePause(i) { if (!G || G.over) return; G.pz = G.pz ? 0 : i + 1; last = performance.now(); acc = 0; cur = { ...cur, pz: G.pz }; montrePause(G.pz); }
  function pause() { audio(); if (mode === 'guest') { zs++; sendAt = 0; } else if (mode !== 'menu') mettrePause(me); }
  function montrePause(n) {
    if (n === pz) return; pz = n; if (!n) { offset = null; buf = buf.slice(-1); if (!view?.w) panel(view?.sh ? 'shop' : null); return; }
    const net = mode === 'host' || mode === 'guest'; $('pauseT').textContent = !net ? 'La faim attend. La partie est gardée au début de chaque étage : tu peux fermer et revenir.' : `${n - 1 === me ? 'Tu as' : name(n - 1) + ' a'} mis la partie en pause pour tout le monde. Pour rejoindre, ou revenir après avoir fermé : ce code ou ce lien.`;
    $('pshare').hidden = !net; if (net) qr(lien(), $('pqr')); else $('pqr').hidden = true; panel('pause');
  }
  $('pz').onclick = $('goon').onclick = pause; document.addEventListener('visibilitychange', () => { wake = performance.now(); if (document.hidden && (mode === 'solo' || mode === 'duo') && G && !G.pz && !G.over) mettrePause(0); }); let wake = 0;

  // ---------- déroulé ----------
  function start(m, c, sv) {
    mode = m; me = 0; letGo(); taps[0] = taps[1] = 0; parts = []; rings = []; acc = 0; pred = null; pz = 0; over = false; shopKey = ''; connus = {}; tag = null; tagQ = []; lostAt = 0; zs = 0;
    if (m !== 'guest') { if (m === 'solo' || m === 'duo') code = null; G = sv ? Game.load(sv) : new Game(crypto.getRandomValues(new Uint32Array(1))[0], c); prev = cur = view = G.snapshot(); G.ev = []; svKey = ''; } else { G = null; view = prev = cur = null; }
    panel(null); $('hud').hidden = $('map').hidden = $('pz').hidden = false; document.body.classList.toggle('t', touch); $('pad').hidden = !touch; home0(); mapKey = ''; size(); Partie.noter(sv ? { sv } : { sv: null, n: 0 });
  }
  // relance d'une partie en ligne sauvegardée : chacun retrouve son héros en revenant avec le même lien
  function relancer(sv) {
    start('host', null, sv); me = Math.max(0, sv.u.indexOf(uid)); G.heroes.forEach((h, i) => { if (i === me) return; G.leave(h); if (sv.u[i]) guests.set(sv.u[i], { i, c: h.c, k: null, rx: -1e9, ev: [], at: 0, n: 0, f: '', off: performance.now() }); }); if (G.heroes[me].st === 2) G.heroes[me].st = 0; prev = cur = view = G.snapshot();
  }
  // la sauvegarde change au début d'un étage, dans la boutique et quand quelqu'un arrive
  function sauver() {
    if (!G || G.over) return; const sv = G.save(); if (mode === 'host') { sv.u = G.heroes.map(() => ''); sv.u[me] = uid; for (const [u, q] of guests) if (q.i >= 0) sv.u[q.i] = u; }
    const k = JSON.stringify(sv); if (k === svKey) return void Partie.noter({}); svKey = k; Partie.noter({ sv, n: (Partie.r?.n || 0) + 1 });
  }
  setInterval(() => { if (mode === 'menu' || !view) return; if (view.w) { if (Partie.r) Partie.oublier(); } else if (G) sauver(); else Partie.noter({}); }, 1500);
  function stop() { mode = 'menu'; G = null; view = null; $('hud').hidden = $('map').hidden = $('pad').hidden = $('pz').hidden = true; pz = 0; $('msg').textContent = ''; }
  function toHome() { best(); if (G) sauver(); Partie.libre(); clearTimeout(retry); closeNet(); stop(); joinCode = null; if (location.hash) history.replaceState(null, '', location.pathname + location.search); enter(); }
  function hostStart() { const L = present(); for (const [u, q] of guests) if (!L.includes(q)) guests.delete(u); start('host', [cls[0], ...L.map(q => q.c)]); L.forEach((q, n) => { q.i = n + 1; q.ev = []; q.f = ''; }); }
  const again = () => { if (mode === 'guest') conn?.send({ v: VER, u: uid, again: 1 }); else if (mode === 'host') hostStart(); else start(mode, G.heroes.map(h => h.c)); };
  // record personnel : meilleur score atteint, gardé même si la partie n'est pas finie
  function best() { let b = 0; try { const o = JSON.parse(localStorage.affames || '{}'), s = view?.h[me]?.[17] || 0; b = o.xp || 0; if (mode !== 'duo' && s > b) { o.xp = s; localStorage.affames = JSON.stringify(o); } } catch { } return b; }
  $('quit').onclick = $('lquit').onclick = $('cancel').onclick = $('back').onclick = toHome; $('again').onclick = again;
  $('solo').onclick = () => { audio(); start('solo', [cls[0]]); }; $('duo').onclick = () => { audio(); start('duo', [cls[0], (cls[0] + 3) % 4]); };
  $('online').onclick = () => { audio(); host(); }; $('alone').onclick = hostStart; $('join').onclick = () => { audio(); tries = 0; goodTr = null; join(joinCode); };
  $('resume').onclick = () => { audio(); const o = Partie.lire(); if (!o) return enter(); uid = o.u; if (o.m === 'solo' || o.m === 'duo') return start(o.m, null, o.sv); if (o.m === 'host') return host(o.c, o.sv); tries = 0; goodTr = null; join(joinCode = o.c); };
  function enter() {
    joinCode = Mots.lire(location.hash) || null; const o = Partie.lire(), mien = o && joinCode && o.c === joinCode; $('gojoin').hidden = !joinCode; $('gonew').hidden = !!joinCode; $('join').textContent = mien ? 'Reprendre ma place' : 'Rejoindre la partie';
    $('goback').hidden = !(o && o.sv && !mien || o && mien && o.m === 'host'); if (o?.sv) $('resume').textContent = `Reprendre la partie, étage ${o.sv.f}`; if (mien && o.m === 'host') $('gojoin').hidden = true;
    $('lead').textContent = joinCode ? 'On t’attend dans le donjon. Choisis ton héros et rejoins la partie, même si elle a commencé.' : 'La faim te ronge à chaque seconde, et le garde-manger s’est réveillé. Vivres, or et coffres sont au premier qui les ramasse, l’expérience à celui qui porte le dernier coup. Le plus expérimenté gagne.'; panel('home');
  }
  addEventListener('hashchange', () => { if (mode === 'menu') enter(); });

  // ---------- boucle ----------
  const lerp = (a, b, k) => a + (b - a) * k, lerpA = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
  function mix(p, q, k) {
    if (p === q || FK(p) !== FK(q)) return q; const ix = (A, B, j) => { const M = new Map(A.map(o => [o[0], o])); return B.map(o => { const a = M.get(o[0]); if (!a) return o; const r = o.slice(); if (Math.abs(a[2] - o[2]) + Math.abs(a[3] - o[3]) > 2.5) return o; r[2] = lerp(a[2], o[2], k); r[3] = lerp(a[3], o[3], k); return r; }); };
    const ct = q.ct.map((c, i) => p.ct[i] ? [lerp(p.ct[i][0], c[0], k), lerp(p.ct[i][1], c[1], k), c[2], c[3]] : c), wm = q.wm && p.wm && p.wm[0] === q.wm[0] ? [q.wm[0], lerp(p.wm[1], q.wm[1], k), lerp(p.wm[2], q.wm[2], k), lerpA(p.wm[3], q.wm[3], k), ...q.wm.slice(4)] : q.wm;
    return { ...q, t: lerp(p.t, q.t, k), tt: lerp(p.tt, q.tt, k), ct, wm, h: q.h.map((h, i) => { const a = p.h[i]; if (!a || Math.hypot(a[0] - h[0], a[1] - h[1]) > 2) return h; const r = h.slice(); r[0] = lerp(a[0], h[0], k); r[1] = lerp(a[1], h[1], k); r[2] = lerpA(a[2], h[2], k); return r; }), m: ix(p.m, q.m), p: ix(p.p, q.p) };
  }
  // centre du cadre commun : le milieu de ceux qui jouent, pour que personne n'en sorte
  const middle = v => { const A = v.h.filter(h => h[8] !== 2), L = A.filter(h => !h[8]), P = L.filter(h => !(h[19] & 64)), u = P.length ? P : L.length ? L : A.length ? A : v.h, X = u.map(h => h[0]), Y = u.map(h => h[1]); return [(Math.min(...X) + Math.max(...X)) / 2, (Math.min(...Y) + Math.max(...Y)) / 2]; };
  let last = performance.now(), over = false;
  function sim(now) {
    const dt = clamp((now - last) / 1000, 0, mode === 'host' ? 1.2 : .1); last = now;
    if (mode === 'guest') {
      const i = $('menu').hidden ? mine() : { x: 0, y: 0, a: 0, p: taps[0] + taps[1] }; if (conn?.open && now - sendAt > (slow() ? 110 : 33)) { sendAt = now; conn.send({ v: VER, u: uid, c: cls[0], i, z: zs, sn: Partie.r?.c === code && Partie.r.sv ? Partie.r.n : 0, k: [dugK, dugL.length], s: view?.sh ? { f: view.f, q: req, r: rdy } : undefined }); }
      const mort = now - lastRx; if (mort > dead() + 2500 && now - wake > 3000 && conn?.open) { conn = null; tries++; join(code); } // la liaison a gelé sans se fermer
      if (mort > dead() - 500) { net(conn?.open ? 'En attente de l’hôte…' : 'Connexion perdue, nouvel essai…'); if (mort > dead() + 7000 && !lostAt && Partie.r?.sv && now - wake > 7000) { lostAt = now; const p = peer; perdu(code, ''); } } else net('');
      if (buf.length) { const t = now / 1000 + offset - (buf.at(-1).iv || 48) * .0018; let j = buf.length - 1; while (j > 0 && buf[j].t > t) j--; const a = buf[j], b = buf[j + 1]; view = b ? mix(a, b, clamp((t - a.t) / (b.t - a.t), 0, 1)) : a; me = view.y; syncMap();
        // prédiction locale de son propre déplacement, recalée en douceur sur l'hôte
        const L = buf.at(-1), s = L.h[L.y]; if (s[8] || FK(L) !== FK(view) || L.w || s[19] & 4) pred = null; else { if (!pred || Math.hypot(pred.x - s[0], pred.y - s[1]) > 2) pred = { x: s[0], y: s[1], a: s[2] }; const px = pred.x, py = pred.y; if (i.x || i.y) pred.ld = i; const I = s[19] & 8 && !(i.x || i.y) && pred.ld ? pred.ld : i; if (walk(map.g, pred, I, dt, speedOf(s[7], s[16], s[19]), L.ru.includes(RU.ICE))) pred.a = Math.atan2(I.y, I.x); else pred.a = s[2]; L.h.forEach((o, n) => { if (n !== L.y && !o[8] && !(o[19] & 64)) tie(pred, { x: o[0], y: o[1] }, px, py); }); const e = Math.min(1, dt * (i.x || i.y ? 2.5 : 9)); pred.x += (s[0] - pred.x) * e; pred.y += (s[1] - pred.y) * e;
          view = { ...view, h: view.h.map((h, k) => { if (k !== me) return h; const r = h.slice(); r[0] = pred.x; r[1] = pred.y; r[2] = i.a ? s[2] : pred.a; r[11] = i.x || i.y ? 1 : 0; return r; }) }; } }
    } else if (G) {
      if (mode === 'host') { const away = []; for (const q of guests.values()) { const h = G.heroes[q.i]; if (!h) continue; const ok = q.k?.open && now - q.rx < lag(q); if (!ok && h.st !== 2) { G.leave(h); q.off = now; } else if (ok && h.st === 2) { h.st = h.was || 0; h.inv = 2; if (!h.st) G.place(h, 1); } if (!ok && now - q.off < 15000) away.push(label(h.c, q.i)); } net(away.length ? `${away.join(', ')} : connexion perdue. Retour possible avec le même lien.` : ''); }
      if (G.pz) acc = 0; else acc += dt;
      while (acc >= 1 / 30) { acc -= 1 / 30; G.heroes[me].inp = mode === 'duo' ? kb(0) : mine(); if (mode === 'duo') G.heroes[1].inp = kb(1); G.ev = []; G.step(); const e = G.ev; prev = cur; cur = G.snapshot(e); e.forEach(fx); if (mode === 'host' && e.length) for (const q of guests.values()) { q.ev.push(...e); if (q.ev.length > 40) q.ev = q.ev.slice(-40); } }
      view = mix(prev, cur, acc * 30); syncMap();
      if (mode === 'host') { // tout le monde partage le même cadre : on n'envoie que ce qui l'entoure
        const L = [...guests.values()].filter(q => q.i >= 0 && q.k?.open), far = L.filter(q => q.tr === 'ably').length; let base = null;
        for (const q of L) { const iv = q.tr === 'ably' ? 150 * Math.max(1, far / 3) : cur.sh ? 150 : L.length < 3 ? 48 : L.length < 6 ? 66 : 90; if (now - q.at < iv) continue; q.at = now;
          if (!base) { const [x, y] = middle(cur), near = o => Math.abs(o[2] - x) < 17 && Math.abs(o[3] - y) < 14; base = { ...cur, vr: VER, pz: G.pz || 0, m: cur.m.filter(o => near(o) || o[1] === 4).slice(0, 80), p: cur.p.filter(near).slice(0, 90), l: cur.l.filter(o => near(o) || o[1] === 2) }; }
          const da = q.f === FK(cur) ? Math.min(q.n, cur.dug.length) : 0; q.k.send({ ...base, y: q.i, iv, da, dug: cur.dug.slice(da), e: q.ev, sv: Partie.r?.sv && q.sn !== Partie.r.n ? [Partie.r.n, Partie.r.sv] : undefined }); q.ev = []; }
      }
    }
    if (view && !!view.w !== over) { over = !!view.w; if (over) { endText(); panel('end'); } else if (mode !== 'menu') panel(null); }
    if (view && view.sh && !view.w && !pz) { if (shopKey !== view.sd + ':' + view.f) buildShop(); drawShop(); } else if (shopKey && !view?.sh) { shopKey = ''; if (!view?.w && mode !== 'menu') panel(null); }
    return Math.min(dt, .1);
  }

  // ---------- boutique ----------
  let shopKey = '', req = SHOP.map(() => 0), rdy = 0;
  const own = () => mode === 'duo' ? [0, 1] : [me];
  function buildShop() {
    best(); shopKey = view.sd + ':' + view.f; req = SHOP.map(() => 0); rdy = 0; panel('shop'); $('card').scrollTop = $('menu').scrollTop = 0;
    $('shops').innerHTML = own().map(i => `<section class="s${i}"><h3></h3><div class="goods">${SHOP.map((s, u) => `<button data-i="${i}" data-u="${u}"><b>${s.name}<i></i></b><span>${s.txt}</span><em></em></button>`).join('')}</div><button class="main rd" data-i="${i}">Prêt</button></section>`).join('');
    document.querySelectorAll('#shops .goods button').forEach(b => b.onclick = () => { const i = +b.dataset.i, u = +b.dataset.u; audio(); if (mode === 'guest') { req[u]++; SND.buy(); } else { G.buy(G.heroes[i], u); } });
    document.querySelectorAll('#shops .rd').forEach(b => b.onclick = () => { audio(); if (mode === 'guest') rdy = 1; else G.heroes[+b.dataset.i].rd = 1; });
  }
  function drawShop() {
    const v = view; txt($('shead'), `Étage ${v.f} terminé`); const aw = (v.aw || []).map(([n, i, q, p]) => `<div style="--c:${Art.TEAM[i]}"><b>${AWARD[n].name}</b><i>+${p} XP</i><span>${name(i)} : ${AWARD[n].t(q)}</span></div>`).join(''); if ($('aw').dataset.h !== aw) { $('aw').dataset.h = aw; $('aw').innerHTML = aw; } const O = v.h.filter(h => h[8] !== 2), rd = O.filter(h => h[18]).length;
    txt($('sinfo'), v.h.length > 1 ? `L’or ne sert qu’ici : c’est l’XP qui classe. ${rd} sur ${O.length} prêts. Départ dans ${v.sh} s.` : 'Prends ton temps, la faim attend dehors.');
    own().forEach(i => { const h = v.h[i], S = document.querySelector('#shops .s' + i), r = h[18] || (mode === 'guest' && rdy); txt(S.querySelector('h3'), `${name(i)} : ${h[13]} or à dépenser`);
      S.querySelectorAll('.goods button').forEach((b, u) => { const n = h[16][u], full = n >= SHOP[u].max, p = price(u, n); txt(b.querySelector('i'), n && !SHOP[u].flat ? ' ' + n : ''); txt(b.querySelector('em'), full ? 'Max' : p + ' or'); b.disabled = !!r || full || h[13] < p; });
      const R = S.querySelector('.rd'); R.disabled = !!r; txt(R, r ? 'En attente du départ' : 'Descendre à l’étage ' + (v.f + 1)); });
  }
  function endText() {
    const mineG = view.h[me][17], old = best(), n = view.h.length, c = view.tz[2], solo = `${mineG > old ? 'Nouveau record !' : 'Ton record : ' + old + ' XP.'}${view.fa ? ` Étages recommencés : ${view.fa}.` : ''}`;
    $('eplus').textContent = `${name(c)} a rapporté le trésor du Roi affamé : +120 XP. ` + (view.aw || []).map(([n, i]) => `${AWARD[n].name} : ${name(i)}`).join('. ') + (view.aw?.length ? '. ' : '') + (mode === 'duo' ? '' : solo);
    const top = view.h.map((h, i) => [h, i]).sort((a, b) => b[0][17] - a[0][17] || b[0][14] - a[0][14]), at = top.findIndex(([, i]) => i === me), same = n > 1 && top[0][0][17] === top[1][0][17] && top[0][0][14] === top[1][0][14];
    $('ehead').textContent = n < 2 ? 'Le trésor est à toi !' : same && at < 2 ? 'Sortis vivants ! Égalité parfaite' : mode === 'duo' ? `Sortis vivants ! ${name(top[0][1])} gagne !` : !at ? 'Sortis vivants ! Tu gagnes !' : `Sortis vivants ! Tu finis ${at + 1}e sur ${n}`;
    $('etext').textContent = n < 2 ? `${mineG} XP, niveau ${view.h[0][5]}, ${view.h[0][14]} monstres.` : top.map(([h, i], k) => `${k + 1}. ${name(i)}${i === me && mode !== 'duo' ? ' (toi)' : ''} : ${h[17]} XP, ${h[14]} monstres`).join('\n');
  }
  // ---------- carte ----------
  const THEMES = [{ f: '#4c5a5e', f2: '#55656a', top: '#1d2629', w: '#6f8288', w2: '#4d5d62', n: '#0a1417' }, { f: '#5b5a3c', f2: '#656443', top: '#20241a', w: '#7f8453', w2: '#5a5f3b', n: '#0c1009' }, { f: '#66473a', f2: '#735142', top: '#291815', w: '#96604a', w2: '#6a4133', n: '#140907' }];
  const ICE = { f: '#8fb4c9', f2: '#9cc0d3', top: '#22333f', w: '#c4dbe6', w2: '#7d9db0', n: '#0c161d' }, WOOD = { f: '#8a5f36', f2: '#976a3e', top: '#2b1a0e', w: '#b98a55', w2: '#7a5330', n: '#150c06' }, GOLDT = { f: '#5a4a2c', f2: '#655433', top: '#241b0c', w: '#a98a3f', w2: '#6e5826', n: '#110c04' };
  let deco = new Map(), connus = {}, tag = null, tagQ = [], map = null, mapKey = '', floorCv = null, fctx = null, torches = [], seen = null, TS = 40, known = null, hid = null, nDug = 0, openS = 0, T0 = THEMES[0], crackAt = null;
  const theme = v => v.ru.includes(RU.ICE) ? ICE : v.ru.includes(RU.TINY) ? WOOD : v.ru.includes(RU.HEIST) ? GOLDT : THEMES[(v.f - 1) % 3];
  function syncMap() {
    const k = FK(view) + ':' + view.ru; if (k !== mapKey) {
      mapKey = k; map = makeMap(view.sd, view.f, view.ru); sp = makeSpecies(view.sd, view.f, view.ru); T0 = theme(view); breed(); deco = new Map(map.deco.map(d => [d.y * N + d.x, d])); seen = new Uint8Array(N * N); hid = new Uint8Array(N * N); map.secrets.forEach(q => { for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) hid[(q.y + j) * N + q.x + i] = 1; }); nDug = 0; openS = 0; paint(); camI = false; known = null; pred = null; booms = [];
      const R = view.ru; say(R.length ? `Étage ${view.f} : ${R.map(r => RULES[r].name).join(' et ')}` : `Étage ${view.f}`, 4.2);
      hint((R.length ? R.map(r => RULES[r].txt).join(' ') : 'Tu attaques tout seul, il suffit de regarder ta cible. Les murs fissurés cachent des salles, une potion les ouvre.') + (map.boss && !map.tres ? ` ${sp[4].name[0].toUpperCase() + sp[4].name.slice(1)} garde la sortie.` : '') + (map.gates.some(q => q.k === 1) ? ' Appuyez sur tous les boutons orange.' : ''), 7);
    }
    const s = view.dr + view.n.map(v => v > 0 ? 1 : 0).join('') + view.bl + view.pv + view.dug.length; if (s === known) return; known = s; const set = (x, y, v) => map.g[y * N + x] = v;
    map.blocks.forEach((b, i) => set(b.x, b.y, view.bl[i] === '1' ? CRACK + b.k : FLOOR)); map.nests.forEach((n, i) => set(n.x, n.y, view.n[i] > 0 ? NEST : FLOOR)); map.doors.forEach((d, i) => set(d.x, d.y, view.dr[i] === '1' ? GATE : FLOOR));
    // terre creusée par le ver, salles secrètes ouvertes : on repeint autour
    const again = []; for (; nDug < view.dug.length; nDug++) { const c = view.dug[nDug]; map.g[c] = FLOOR; again.push([c % N, c / N | 0]); } if (nDug > view.dug.length) nDug = view.dug.length;
    map.secrets.forEach((q, i) => { if (openS >> i & 1) return; if (view.bl[q.b] === '1' && !view.dug.some(c => { const x = c % N, y = c / N | 0; return x >= q.x - 1 && x <= q.x + 3 && y >= q.y - 1 && y <= q.y + 3; })) return; openS |= 1 << i; for (let j = 0; j < 3; j++) for (let e = 0; e < 3; e++) { hid[(q.y + j) * N + q.x + e] = 0; again.push([q.x + e, q.y + j]); } const b = map.blocks[q.b]; again.push([b.x, b.y]); });
    if (again.length) { const S2 = new Set(); for (const [x, y] of again) for (let j = -2; j < 3; j++) for (let i = -2; i < 3; i++) S2.add((y + j) * N + x + i); for (const c of [...S2].sort((a, b) => a - b)) cellPaint(c % N, c / N | 0); torches = torches.filter(t => !fl(t.x | 0, t.y | 0)); }
  }
  const fl = (x, y) => { const c = y * N + x, v = map.g[c]; return (v > 0 && v !== CRACK || deco.has(c)) && !hid[c]; }, rnd = (x, y, k = 0) => { let h = (x * 374761393 + y * 668265263 + k * 1274126177 + view.f * 97) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
  function cellPaint(x, y) {
    if (x < 1 || y < 1 || x > N - 2 || y > N - 2) return; const b = fctx, T = T0; b.fillStyle = T.n; b.fillRect(x, y, 1.02, 1.02);
    if (fl(x, y)) {
      const low = map.low && map.low[y * N + x]; b.fillStyle = (x + y) % 2 ? T.f : T.f2; b.fillRect(x, y, 1.02, 1.02); b.fillStyle = '#0003'; b.fillRect(x, y, 1, .04); b.fillRect(x, y, .04, 1); b.fillStyle = '#ffffff0d'; b.fillRect(x + .05, y + .05, .9, .05);
      const r = rnd(x, y); if (T === ICE) { if (r < .3) { b.strokeStyle = '#ffffff70'; b.lineWidth = .03; b.beginPath(); b.moveTo(x + .15, y + .3 + r); b.lineTo(x + .6, y + .05 + r); b.stroke(); } } else if (T === WOOD) { b.fillStyle = '#0002'; b.fillRect(x, y + .3 + r * .2, 1.02, .03); b.fillRect(x, y + .7, 1.02, .025); if (r < .08) { b.fillStyle = '#e2ac5d'; b.beginPath(); b.arc(x + .4, y + .5, .08 + r, 0, 7); b.fill(); } }
      else if (r < .1) { b.strokeStyle = '#0004'; b.lineWidth = .04; b.beginPath(); b.moveTo(x + .2, y + .1); b.lineTo(x + .45, y + .5); b.lineTo(x + .35, y + .9); b.stroke(); } else if (r < .14) { b.fillStyle = '#d8cdb055'; b.fillRect(x + .3, y + .5, .3, .07); b.beginPath(); b.arc(x + .7, y + .6, .09, 0, 7); b.fill(); }
      if (low) { b.fillStyle = '#0e3a4c70'; b.fillRect(x, y, 1.02, 1.02); }
      if (!fl(x, y - 1)) { b.fillStyle = '#0005'; b.fillRect(x, y, 1.02, .3); } if (!fl(x - 1, y)) { b.fillStyle = '#0003'; b.fillRect(x, y, .18, 1.02); }
    } else if (fl(x, y + 1)) { // façade du mur
      b.fillStyle = T.w2; b.fillRect(x, y, 1.02, 1); for (let j = 0; j < 3; j++) for (let i = -1; i < 2; i++) { const px = x + i * .5 + (j % 2 ? .25 : 0) + .03, x0 = Math.max(x, px), x1 = Math.min(x + 1, px + .44); if (x1 > x0) { b.fillStyle = rnd(x + (i > 0 ? 1 : 0), y, j + 3) < .25 ? T.w2 : T.w; b.fillRect(x0, y + .06 + j * .31, x1 - x0, .26); } } b.fillStyle = '#ffffff22'; b.fillRect(x, y, 1.02, .06);
    } else { let near = 0; for (let j = -1; j < 3; j++) for (let i = -1; i < 2; i++) if (y + j < N && y + j >= 0 && fl(x + i, y + j)) near = 1; if (near) { b.fillStyle = T.top; b.fillRect(x, y, 1.02, 1.02); } }
  }
  function paint() {
    const c = floorCv = document.createElement('canvas'); c.width = c.height = N * TS; const b = fctx = c.getContext('2d'); torches = []; b.scale(TS, TS); b.fillStyle = T0.n; b.fillRect(0, 0, N, N);
    for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) { cellPaint(x, y); if (!fl(x, y) && fl(x, y + 1) && x % 6 === 2 && fl(x, y + 2) && map.g[y * N + x] !== CRACK) torches.push({ x: x + .5, y: y + .45, s: rnd(x, y, 9) * 9 }); }
    { const o = map.start; b.fillStyle = '#0002'; b.beginPath(); b.arc(o.x, o.y, 1.1, 0, 7); b.fill(); } for (const L of map.rails) for (let i = 0; i + 1 < L.length; i++) Art.rail(b, L[i], L[i + 1]);
    for (const s of map.saws) { b.strokeStyle = '#120b0a'; b.lineWidth = .2; b.lineCap = 'round'; b.beginPath(); b.moveTo(s.x, s.y); b.lineTo(s.x + s.dx, s.y + s.dy); b.stroke(); b.strokeStyle = '#d63a2c'; b.lineWidth = .05; b.setLineDash([.2, .2]); b.stroke(); b.setLineDash([]); }
  }
  // sprites des créatures de l'étage : 4 poses, version normale et version « touchée »
  const SP = 80; let sprites = [];
  function breed() { sprites = sp.map(q => [0, .25, .5, .75].map(f => [0, 1].map(hurt => { const c = document.createElement('canvas'), z = q.size * SP; c.width = z * 1.7; c.height = z * 1.6; const x = c.getContext('2d'); x.translate(c.width / 2, c.height * .92); x.scale(SP, SP); Art.mob(x, q, f); if (hurt) { x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-atop'; x.fillStyle = q.boss ? '#ffffff55' : '#ffffffcc'; x.fillRect(0, 0, c.width, c.height); } return c; }))); }

  // ---------- dessin ----------
  let W, H, D, S = 48, cam = { x: 0, y: 0 }, camI = false, dark = document.createElement('canvas'), dk = dark.getContext('2d'), wph = Array(MAX).fill(0), sw = Array(MAX).fill(0), lowT = 0, subT = 0;
  function size() { D = Math.min(devicePixelRatio || 1, 2); W = innerWidth; H = innerHeight; cv.width = W * D; cv.height = H * D; S = clamp(Math.sqrt(W * H) / 14, 34, 62); dark.width = Math.ceil(W / 4); dark.height = Math.ceil(H / 4); home0(); }
  addEventListener('resize', size);
  const TITLE = { t: 0 };
  function scene(v, dt, time) {
    const act = v.h.filter(h => h[8] !== 2), m = v.h.length > 1 ? middle(v) : v.h[0];
    const k = camI ? Math.min(1, dt * 9) : 1; camI = true; cam.x += (m[0] - cam.x) * k; cam.y += (m[1] - .3 - cam.y) * k; shake = Math.max(0, shake - dt);
    const s = v.h.length > 1 ? Math.min(S, W / 12.4, (H - 84) / 9.6) : S, ox = W / 2 - cam.x * s + (Math.random() - .5) * shake * 30, oy = H / 2 + (v.h.length > 1 ? 26 : 0) - cam.y * s + (Math.random() - .5) * shake * 30, on = (x, y, p = 2) => x * s + ox > -p * s && x * s + ox < W + p * s && y * s + oy > -p * s && y * s + oy < H + p * s;
    const base = () => g.setTransform(D * s, 0, 0, D * s, D * ox, D * oy), at = (x, y, f) => { g.save(); g.translate(x, y); f(); g.restore(); };
    g.setTransform(D, 0, 0, D, 0, 0); g.fillStyle = T0.n; g.fillRect(0, 0, W, H); base(); g.drawImage(floorCv, 0, 0, N, N);
    for (const h of act) { const R = 8; for (let y = Math.max(0, h[1] - R | 0); y < h[1] + R && y < N; y++) for (let x = Math.max(0, h[0] - R | 0); x < h[0] + R && x < N; x++) if (Math.hypot(x - h[0], y - h[1]) < R) seen[y * N + x] = 1; }
    // sortie
    const e = map.exit; if (on(e.x, e.y, 3)) at(e.x, e.y, () => { const c = (v.tz ? v.tz[2] < 0 : v.b) ? '#8a2b22' : '#7fe0d0'; Art.circ(g, 0, 0, 1.15, '#0008'); for (let i = 0; i < 4; i++) { g.strokeStyle = c; g.globalAlpha = .9 - i * .18; g.lineWidth = .1; g.beginPath(); g.arc(0, 0, 1.05 - i * .26, time * (1.5 + i) + i, time * (1.5 + i) + i + 4.4); g.stroke(); } g.globalAlpha = 1; });
    map.traps.forEach((q, n) => { if (on(q.x, q.y)) at(q.x + .5, q.y + .5, () => Art.trap(g, q.t, q.t === 3 ? 2 : v.tr[n] === '1' && q.t ? 0 : spikes(v.t, q), time)); });
    ground(v, time, on, at);
    map.buttons.forEach((b, n) => { if (on(b.x, b.y)) at(b.x, b.y, () => Art.button(g, b.k, v.bt[n] === '1', time + n * .3)); });
    const loot = (t, x, y, k) => () => at(x, y, () => { if (t === 0 || t === 2) { const c = t ? '#ffd34d' : '#ff9d55'; Art.circ(g, 0, -.05, .55 + Math.sin(time * 4) * .05, c + '30'); g.strokeStyle = c + 'aa'; g.lineWidth = .04; g.beginPath(); g.arc(0, -.05, .55 + Math.sin(time * 4) * .05, 0, 7); g.stroke(); } g.fillStyle = '#0006'; g.beginPath(); g.ellipse(0, .13, .3, .1, 0, 0, 7); g.fill(); if (t !== 4) g.translate(0, Math.sin(time * 3 + x) * .05 - .04); g.scale(1.15, 1.15); if (t === 0 && T0 === WOOD) g.scale(1.6, 1.6); if (t > 4) { const c = t === 5 ? '#dfe7ea' : '#c06af0'; Art.circ(g, 0, -.12, .5 + Math.sin(time * 4) * .05, c + (t === 5 ? '22' : '55')); g.strokeStyle = c; g.lineWidth = .04; g.beginPath(); g.arc(0, -.12, .52, 0, 7); g.stroke(); } Art.items[t](g); if (t === 5) Art.found(g, k); if (t === 6) Art.cursed(g, k); });
    const Q = []; v.l.forEach(l => { if (on(l[2], l[3])) Q.push([l[3], loot(l[1], l[2], l[3], l[4])]); }); map.items.forEach((i, n) => { if (v.it[n] === '1' && on(i.x, i.y) && !hid[(i.y | 0) * N + (i.x | 0)]) Q.push([i.y, loot(i.t, i.x, i.y, i.k)]); });
    standing(v, time, on, at, Q);
    map.doors.forEach((d, n) => { if (v.dr[n] === '1' && on(d.x, d.y)) Q.push([d.y + .8, () => at(d.x + .5, d.y + .5, () => Art.gate(g, d.k))]); }); map.nests.forEach((o, n) => { if (v.n[n] > 0 && on(o.x, o.y)) Q.push([o.y + .9, () => at(o.x + .5, o.y + .5, () => Art.nest(g, sp[o.t].hue, v.n[n], time))]); });
    for (const o of v.m) if (on(o[2], o[3], 3)) Q.push([o[3], () => at(o[2], o[3], () => {
      const q = sp[o[1]], z = [1, .7, .5][o[7]], p = time * (q.boss ? 5 : 7) * q.speed / 3 + o[0]; if (v.ru.includes(RU.WAR) && !q.boss) { g.strokeStyle = o[1] % 2 ? '#b06aff' : '#ff9a3c'; g.lineWidth = .09; g.beginPath(); g.ellipse(0, .02, .42 * q.size, .19 * q.size, 0, 0, 7); g.stroke(); } g.scale(z, z); g.fillStyle = '#0006'; g.beginPath(); g.ellipse(0, 0, .32 * q.size, .13 * q.size, 0, 0, 7); g.fill();
      if (Math.cos(o[4]) < 0) g.scale(-1, 1); if (q.move === 'bond') g.translate(0, -Math.abs(Math.sin(p * .8)) * .28); if (o[5] === 2) { g.translate(Math.sin(time * 70) * .05, 0); Art.circ(g, 0, -.3 * q.size, .5 * q.size, '#ff3c1c55'); }
      const c = sprites[o[1]][(Math.floor(p / 1.57) % 4 + 4) % 4][o[5] === 1 ? 1 : 0], w = c.width / SP, h = c.height / SP; g.drawImage(c, -w / 2, -h * .92, w, h); if (Math.cos(o[4]) < 0) g.scale(-1, 1); const T = -1.05 * q.size;
      if (o[5] === 3) for (let i = 0; i < 3; i++) { const a = time * 5 + i * 2.1; g.save(); g.translate(Math.cos(a) * .28, T + Math.sin(a) * .09); g.fillStyle = '#ffe08a'; g.beginPath(); for (let j = 0; j < 10; j++) { const e = j / 10 * 6.283 - 1.57, l = j % 2 ? .04 : .1; g.lineTo(Math.cos(e) * l, Math.sin(e) * l); } g.fill(); g.restore(); }
      if (o[5] === 4) { g.fillStyle = '#ff6a4a'; for (const x of [-.18, .12]) { g.beginPath(); g.moveTo(x, T); g.lineTo(x + .07, T - .16 - Math.sin(time * 12 + x * 9) * .04); g.lineTo(x + .14, T); g.fill(); } } })]);
    // une créature jamais vue : son nom au-dessus d'elle, et ce qu'elle fait en bas de l'écran
    if (tag && time > tag.t) tag = null; if (!tag && !v.sh) { const h = v.h[me], o = v.m.find(o => !connus[sp[o[1]].k] && Math.hypot(o[2] - h[0], o[3] - h[1]) < 6.5 && on(o[2], o[3], 0) && !(o[1] === 4 && v.ru.includes(RU.HEIST) && !v.tz)); if (o) { const q = sp[o[1]]; connus[q.k] = 1; tag = { id: o[0], t: time + 4.5, q }; } }
    v.h.forEach((h, i) => { if (h[8] === 2) return; wph[i] += dt * (h[11] ? 13 : 0); if (!h[11]) wph[i] = 0; sw[i] = h[9] ? Math.min(1, sw[i] + dt * 8) : 0;
      Q.push([h[1], () => at(h[0], h[1], () => { if (h[8] === 1) { Art.circ(g, 0, .05, .3, '#0006'); g.fillStyle = '#8f9a9e'; g.beginPath(); g.roundRect(-.24, -.6, .48, .66, [.24, .24, .04, .04]); g.fill(); g.fillStyle = Art.TEAM[i]; g.fillRect(-.04, -.45, .08, .34); g.fillRect(-.14, -.36, .28, .08); return; } if (h[10] && Math.sin(time * 60) > 0) g.globalAlpha = .45; const z = (h[15] ? 1.8 : 1.12) * (T0 === WOOD ? .78 : 1); g.save(); if (h[19] & 4) g.translate(0, -.16); g.scale(z, z); Art.hero(g, h[7], i, h[2], wph[i], sw[i], h[20]); if (h[19] & 1) { g.save(); g.translate(0, -.42); g.rotate(h[2]); g.fillStyle = '#ffffff30'; g.beginPath(); g.arc(0, 0, .62, -1.15, 1.15); g.arc(-.12, 0, .52, 1.15, -1.15, true); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = .07; g.beginPath(); g.arc(0, 0, .62, -1.15, 1.15); g.stroke(); g.strokeStyle = Art.TEAM[i]; g.lineWidth = .05; g.beginPath(); g.arc(0, 0, .53, -1, 1); g.stroke(); g.restore(); } g.restore(); const top = -1.5 * z - (h[19] & 4 ? .16 : 0); if (h[22] >= 0) { g.save(); g.translate(0, top - .1 + Math.sin(time * 4) * .05); g.scale(.75, .75); Art.circ(g, 0, -.1, .42, '#c06af055'); Art.cursed(g, h[22]); g.restore(); } if (i === me && v.h.length > 2) { const b = top - .12 + Math.sin(time * 5) * .06; g.fillStyle = '#fff'; g.beginPath(); g.moveTo(-.24, b - .34); g.lineTo(.24, b - .34); g.lineTo(0, b); g.fill(); g.fillStyle = Art.TEAM[i]; g.beginPath(); g.moveTo(-.14, b - .28); g.lineTo(.14, b - .28); g.lineTo(0, b - .09); g.fill(); } if (h[19] & 16) { g.save(); g.translate(0, top - .1); Art.treasure(g, time); g.restore(); } })]); });
    Q.sort((a, b) => a[0] - b[0]).forEach(q => q[1]());
    for (const a of arcs) at(a.x, a.y - .35, () => { g.rotate(a.a); g.strokeStyle = '#fff'; g.globalAlpha = a.l / .14; g.lineWidth = .12; g.beginPath(); if (a.w) { g.moveTo(0, 0); g.lineTo(a.w, 0); } else g.arc(-.5, 0, a.r || 1, -.9, .9); g.stroke(); });
    for (const b of booms) { const k = 1 - b.l / .32; g.globalAlpha = 1 - k; Art.circ(g, b.x, b.y, b.r * (.4 + k * .6), '#ff9a4a90'); Art.circ(g, b.x, b.y, b.r * (.25 + k * .4), '#fff2c0a0'); g.globalAlpha = 1; } booms = booms.filter(b => (b.l -= dt) > 0); arcs = arcs.filter(a => (a.l -= dt) > 0);
    for (const o of v.p) if (on(o[2], o[3])) at(o[2], o[3] - .35, () => { g.rotate([0, 5, 8, 10].includes(o[1]) ? time * 18 : o[4]); g.scale(1.2, 1.2); Art.shot(g, o[1]); });
    for (const t of torches) if (on(t.x, t.y)) at(t.x, t.y, () => { g.fillStyle = '#4b2f1c'; g.fillRect(-.05, 0, .1, .3); const f = Math.sin(time * 11 + t.s) * .04; g.fillStyle = '#ff8b2c'; g.beginPath(); g.ellipse(0, -.1, .12, .2 + f, 0, 0, 7); g.fill(); g.fillStyle = '#ffe08a'; g.beginPath(); g.ellipse(0, -.05, .06, .11 + f, 0, 0, 7); g.fill(); });
    parts = parts.filter(p => (p.l -= dt) > 0); for (const p of parts) { p.x += p.vx * dt; p.y += p.vy * dt; p.vz -= 9 * dt; p.z = Math.max(0, p.z + p.vz * dt); g.globalAlpha = Math.min(1, p.l * 3); g.fillStyle = p.c; g.fillRect(p.x - .05, p.y - p.z - .05, .1, .1); } g.globalAlpha = 1;
    // obscurité trouée par les lumières
    const q = s / 4; dk.setTransform(1, 0, 0, 1, 0, 0); dk.globalCompositeOperation = 'source-over'; dk.clearRect(0, 0, dark.width, dark.height); dk.fillStyle = '#070504e0'; dk.fillRect(0, 0, dark.width, dark.height); dk.globalCompositeOperation = 'destination-out';
    const light = (x, y, r, a) => { const X = x * q + ox / 4, Y = y * q + oy / 4; r *= q; if (X < -r || Y < -r || X > dark.width + r || Y > dark.height + r) return; const G2 = dk.createRadialGradient(X, Y, 0, X, Y, r); G2.addColorStop(0, `rgba(0,0,0,${a})`); G2.addColorStop(.45, `rgba(0,0,0,${a * .75})`); G2.addColorStop(1, 'rgba(0,0,0,0)'); dk.fillStyle = G2; dk.fillRect(X - r, Y - r, r * 2, r * 2); };
    map.items.forEach((i, n) => { if (v.it[n] === '1' && (i.t === 0 || i.t === 2)) light(i.x, i.y, 1.7, .75); }); v.l.forEach(l => light(l[2], l[3], 1.5, .7)); map.traps.forEach(q => light(q.x + .5, q.y + .5, 1.3, .55)); map.buttons.forEach((b, n) => v.bt[n] === '0' && light(b.x, b.y, 1.9, .75));
    act.forEach(h => light(h[0], h[1] - .3, h[8] ? 3 : 8.5, 1)); torches.forEach(t => light(t.x, t.y + .7, 4.2 + Math.sin(time * 9 + t.s) * .15, .85)); light(e.x, e.y, 4, .8); v.p.forEach(o => light(o[2], o[3], o[1] === 2 || o[1] === 4 ? 2.2 : .8, .6)); map.nests.forEach((o, n) => v.n[n] > 0 && light(o.x + .5, o.y + .5, 1.8, .5));
    for (const r of rings) light(r.x, r.y, 11, r.l * 2); booms.forEach(b => light(b.x, b.y, 6, b.l * 3)); map.portals.forEach(p => light(p.x + .5, p.y + .5, 2.6, .85)); map.deco.forEach(d => { if (d.k === 3) light(d.x + .5, d.y + .4, 2.6, .8); }); v.ct.forEach(c => light(c[0], c[1], 2.2, .7)); map.saws.forEach(q => { const [x, y] = sawAt(v.t, q); light(x, y, 1.7, .7); }); if (v.tz) light(v.tz[0], v.tz[1], 4.5, 1); if (v.wm) light(v.wm[1], v.wm[2], 2.6, .7); map.blocks.forEach((b, i) => v.bl[i] === '1' && light(b.x + .5, b.y + .5, 1.4, b.k ? .6 : .45));
    g.setTransform(D, 0, 0, D, 0, 0); g.imageSmoothingEnabled = true; g.drawImage(dark, 0, 0, dark.width * 4, dark.height * 4); base();
    for (const r of rings) { const a = 1 - r.l / .5; g.strokeStyle = '#7fe0d0'; g.globalAlpha = 1 - a; g.lineWidth = .4 * (1 - a) + .05; g.beginPath(); g.arc(r.x, r.y, 6.5 * Math.sqrt(a), 0, 7); g.stroke(); } g.globalAlpha = 1; rings = rings.filter(r => (r.l -= dt) > 0);
    // partenaire hors champ, barre du gardien
    g.setTransform(D, 0, 0, D, 0, 0); if (v.tz) [0].forEach(() => { const T = v.tz[3] && v.tz[2] >= 0 ? [e.x, e.y] : v.tz, x = T[0] * s + ox, y = T[1] * s + oy; if (x > 0 && y > 0 && x < W && y < H) return; const a = Math.atan2(y - H / 2, x - W / 2), px = clamp(x, 26, W - 26), py = clamp(y, 130, H - 26); g.save(); g.translate(px, py); g.rotate(a); g.fillStyle = v.tz[2] >= 0 ? '#7fe0d0' : '#ffd34d'; g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.moveTo(16, 0); g.lineTo(-8, -10); g.lineTo(-8, 10); g.closePath(); g.fill(); g.stroke(); g.restore(); });
    { const y0 = H * .2 + 30; v.gt.forEach((t, gi) => { if (t > 0 && map.gates[gi].k === 2) { g.font = '700 30px "Grenze Gotisch",serif'; g.textAlign = 'center'; g.fillStyle = '#0009'; g.beginPath(); g.roundRect(W / 2 - 34, y0 - 28, 68, 38, 8); g.fill(); g.fillStyle = t < 4 ? '#ff7a66' : Art.BC[2]; g.fillText(t + ' s', W / 2, y0); } });
      if (map.low && msgT <= 0) { const p = v.tt % 26, up = p >= 12.25 && p < 23.25, n = Math.ceil(up ? 23.25 - p : (12.25 - p + 26) % 26), t = up ? `Marée haute ${n} s` : `Marée basse ${n} s`; g.font = '800 16px "Alegreya Sans",sans-serif'; g.textAlign = 'center'; const w = g.measureText(t).width + 24; g.fillStyle = '#0009'; g.beginPath(); g.roundRect(W / 2 - w / 2, y0 - 62, w, 26, 8); g.fill(); g.fillStyle = up ? '#7fd0ff' : '#e8d8a8'; g.fillText(t, W / 2, y0 - 44); } }
    if (tag && msgT < 3.4) { const o = v.m.find(o => o[0] === tag.id); if (!o) tag.t = Math.min(tag.t, time + 1.2); else tag.p = [o[2], o[3] - 1.15 * tag.q.size]; if (tag.p) {
      const F = '"Alegreya Sans",sans-serif'; g.textAlign = 'center'; g.font = '800 17px ' + F; const a = tag.q.name[0].toUpperCase() + tag.q.name.slice(1), b = tag.q.txt, w1 = g.measureText(a).width; g.font = '500 15px ' + F; const w = Math.max(w1, g.measureText(b).width) + 22, x = clamp(tag.p[0] * s + ox, w / 2 + 6, W - w / 2 - 6), y = clamp(tag.p[1] * s + oy - 50, 8, H - 60);
      g.fillStyle = '#1b1412e6'; g.beginPath(); g.roundRect(x - w / 2, y, w, 44, 8); g.fill(); g.fillStyle = '#ffd98a'; g.font = '800 17px ' + F; g.fillText(a, x, y + 19); g.fillStyle = '#f3e6c8'; g.font = '500 15px ' + F; g.fillText(b, x, y + 36); } }
    const boss = v.m.find(o => o[1] === 4); if (boss && on(boss[2], boss[3], 1)) { const w = Math.min(320, W * .7), x = (W - w) / 2, y = H * .2; g.fillStyle = '#000a'; g.fillRect(x - 3, y - 3, w + 6, 14); g.fillStyle = '#c8372d'; g.fillRect(x, y, w * boss[6], 8); }
    { const L = v.h.filter(h => !h[8] && !(h[19] & 64)), inn = L.filter(h => Math.hypot(h[0] - e.x, h[1] - e.y) < 1.3); if (inn.length && msgT <= 0) { if (v.tz ? v.tz[2] < 0 : v.b) say(v.tz ? 'Il faut d’abord voler le trésor' : `Il faut d'abord vaincre ${sp[4].name}`, .3); else if (inn.length < L.length) say(`La sortie attend ${L.length - inn.length > 1 ? `encore ${L.length - inn.length} joueurs` : name(v.h.indexOf(L.find(h => !inn.includes(h))))}${v.xt ? `. Départ dans ${v.xt} s` : ''}`, .3); } }
    lowT -= dt; if (lowT <= 0) v.h.forEach(h => { if (!h[8] && h[3] < 130 && h[3] > 0) { lowT = 12; say(CLASSES[h[7]].name + ' meurt de faim, vite, à manger !', 2.2); } });
  }
  // au ras du sol : eau, portails, leviers, murs couchés, scies, corde
  function ground(v, time, on, at) {
    if (map.low) { const k = tide(v.tt); if (k > 0) { const x0 = Math.max(0, cam.x - 16 | 0), x1 = Math.min(N, cam.x + 17 | 0), y0 = Math.max(0, cam.y - 16 | 0), y1 = Math.min(N, cam.y + 17 | 0); for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (map.low[y * N + x] && on(x, y)) { g.fillStyle = `rgba(38,130,178,${.62 * k})`; g.fillRect(x, y, 1.02, 1.02); const w = Math.sin(time * 2 + x * 1.3 + y * .8); if (w > .4) { g.fillStyle = `rgba(210,240,255,${.35 * k})`; g.fillRect(x + .2 + w * .2, y + .45, .4, .06); } } } }
    map.portals.forEach((p, i) => { if (on(p.x, p.y)) at(p.x + .5, p.y + .5, () => Art.portal(g, i >> 1, time)); });
    for (const [x, y] of v.go) if (on(x, y)) { g.fillStyle = '#4f8f2f'; g.beginPath(); g.ellipse(x, y, .58, .4, 0, 0, 7); g.fill(); g.fillStyle = '#7fd04f'; g.beginPath(); g.ellipse(x - .03, y - .03, .48, .31, 0, 0, 7); g.fill(); g.fillStyle = '#c4f29a'; g.beginPath(); g.arc(x - .16, y - .1 + Math.sin(time * 3 + x) * .03, .06, 0, 7); g.fill(); }
    map.slits.forEach(s => { if (on(s.x, s.y)) at(s.x + .5, s.y + .5, () => Art.slit(g, s.d)); }); map.saws.forEach(s => { const [x, y] = sawAt(v.t, s); if (on(x, y)) at(x, y, () => Art.saw(g, time)); });
    if (v.wm && v.wm[0] === 1) at(v.wm[1], v.wm[2], () => { for (let i = 0; i < 7; i++) { const a = i * .9 + time * 2, r = .5 + (time * 3 + i * .3) % 1 * .7; Art.circ(g, Math.cos(a) * r, Math.sin(a) * r, .13, '#8a6a4a'); } g.strokeStyle = '#d63a2c'; g.lineWidth = .07; g.setLineDash([.2, .15]); g.beginPath(); g.arc(0, 0, 1.1, 0, 7); g.stroke(); g.setLineDash([]); });
  }
  // debout : blocs, murs levés, wagons, ver, trésor posé
  function standing(v, time, on, at, Q) {
    map.blocks.forEach((b, i) => { if (v.bl[i] === '1' && on(b.x, b.y)) Q.push([b.y + (b.k ? .9 : .5), () => at(b.x + .5, b.y + .5, () => Art.block(g, b.k, time + i))]); });
    for (const d of map.deco) if (map.g[d.y * N + d.x] === 0 && on(d.x, d.y)) { const m = (x, y) => { const e = deco.get(y * N + x); return e && e.k === d.k && map.g[y * N + x] === 0; }; Q.push([d.y + .8, () => at(d.x + .5, d.y + .5, () => Art.furn(g, d.k, 0, m(d.x - 1, d.y), m(d.x + 1, d.y), m(d.x, d.y - 1), m(d.x, d.y + 1), rnd(d.x, d.y, 5)))]); }
    v.ct.forEach(c => { if (on(c[0], c[1])) Q.push([c[1] + .01, () => at(c[0], c[1], () => Art.cart(g, c[2], c[3]))]); }); if (v.tz && v.tz[2] < 0 && on(v.tz[0], v.tz[1])) Q.push([v.tz[1], () => at(v.tz[0], v.tz[1], () => { g.scale(1.3, 1.3); Art.treasure(g, time); })]);
    if (v.wm && v.wm[0] === 2) { const [, x, y, a, seg, hurt] = v.wm, k = seg.length ? Math.min(1, Math.hypot(x - seg[0][0], y - seg[0][1]) / .55) : 0; for (let i = seg.length - 1; i >= 0; i--) { const p = seg[i], q = i ? seg[i - 1] : [x, y], X = lerp(p[0], q[0], k), Y = lerp(p[1], q[1], k); Q.push([Y + .2, () => at(X, Y - .15, () => { g.rotate(a); Art.worm(g, .72 - i * .045, 0, hurt, time); })]); } Q.push([y + .3, () => at(x, y - .2, () => { g.rotate(a); Art.worm(g, .85, 1, hurt, time); })]); }
  }
  const txt = (el, t) => { if (el.textContent !== t) el.textContent = t; }, mp = $('map').getContext('2d');
  let mapT = 0, rosT = 0;
  function hud(v, dt) {
    const many = v.h.length > 2, topS = Math.max(...v.h.map(h => h[17])); $('h1').hidden = many; $('ros').hidden = !many; document.body.classList.toggle('many', many);
    [0, 1].forEach(n => { const i = many ? n ? -1 : me : n, h = v.h[i], el = $('h' + n); el.style.visibility = h ? '' : 'hidden'; if (!h) return; el.style.setProperty('--c', Art.TEAM[i]); const [a, b, c, d] = el.children; txt(a, name(i) + (mode !== 'duo' && i === me && v.h.length > 1 ? ' (toi)' : '')); txt(b, h[8] === 1 ? 'Mort' : h[8] === 2 ? 'Absent' : String(h[3])); c.firstChild.style.width = h[3] / h[4] * 100 + '%'; txt(d, `Niv. ${h[5]} · ${h[6]} potion${h[6] > 1 ? 's' : ''}`); txt(el.children[4], h[17] + ' XP'); txt(el.children[5], h[13] + ' or'); txt(el.children[6], [h[20] >= 0 ? `${WEAP[h[20]].name} ${h[21]}` : '', h[22] >= 0 ? CURSE[h[22]].name : ''].filter(Boolean).join(' · ')); el.classList.toggle('lead', v.h.length > 1 && h[17] === topS && v.h.filter(o => o[17] === topS).length === 1); el.classList.toggle('low', h[3] < 150); });
    if (many && (rosT -= dt) < 0) { rosT = .25; $('ros').innerHTML = v.h.map((h, i) => [h, i]).filter(([, i]) => i !== me).sort((a, b) => b[0][17] - a[0][17]).map(([h, i]) => `<div style="--c:${Art.TEAM[i]}" class="${h[8] ? 'no' : h[3] < 150 ? 'low' : ''}"><span>${CLASSES[h[7]].name}${h[8] === 1 ? ' (à terre)' : h[8] ? ' (absent)' : ''}</span><b>${h[17]}</b><i><i style="width:${h[8] ? 0 : h[3] / h[4] * 100}%"></i></i></div>`).join(''); }
    txt($('mid').children[0], `Étage ${v.f}/${LAST}`); txt($('mid').children[1], v.ru.length ? v.ru.map(r => RULES[r].name).join(', ') : 'Échauffement');
    if ((mapT -= dt) < 0) { mapT = .2; mp.clearRect(0, 0, 112, 112); mp.fillStyle = '#0d0a09b0'; mp.fillRect(0, 0, 112, 112); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const c = map.g[y * N + x]; if (c && c !== CRACK && !hid[y * N + x] && seen[y * N + x]) { mp.fillStyle = c === GATE ? '#4cc3e8' : c === NEST ? '#e0563f' : '#9a8f7c'; mp.fillRect(x * 2, y * 2, 2, 2); } } map.items.forEach((i, n) => { if (v.it[n] === '1' && seen[(i.y | 0) * N + (i.x | 0)] && !hid[(i.y | 0) * N + (i.x | 0)] && [0, 2, 5].includes(i.t)) { mp.fillStyle = i.t === 2 ? '#ffe03c' : i.t ? '#dfe7ea' : '#ff9d55'; mp.fillRect(i.x * 2 - 2, i.y * 2 - 2, 4, 4); } }); v.l.forEach(l => { if (l[1] === 2) { mp.fillStyle = '#ffe03c'; mp.fillRect(l[2] * 2 - 2, l[3] * 2 - 2, 4, 4); } }); map.buttons.forEach((b, n) => { if (v.bt[n] === '0' && seen[(b.y | 0) * N + (b.x | 0)]) { mp.fillStyle = Art.BC[b.k]; mp.fillRect(b.x * 2 - 2, b.y * 2 - 2, 4, 4); } }); map.portals.forEach((p, i) => { if (seen[p.y * N + p.x]) { mp.fillStyle = Art.PORT[i >> 1]; mp.fillRect(p.x * 2 - 1, p.y * 2 - 1, 4, 4); } }); if (v.tz) { mp.fillStyle = '#ffd34d'; mp.fillRect(v.tz[0] * 2 - 3, v.tz[1] * 2 - 3, 6, 6); } if (v.tz?.[3] || seen[(map.exit.y | 0) * N + (map.exit.x | 0)]) { mp.fillStyle = '#7fe0d0'; mp.fillRect(map.exit.x * 2 - 3, map.exit.y * 2 - 3, 6, 6); } v.h.forEach((h, i) => { if (h[8] !== 2) { mp.fillStyle = '#fff'; mp.fillRect(h[0] * 2 - 3, h[1] * 2 - 3, 6, 6); mp.fillStyle = Art.TEAM[i]; mp.fillRect(h[0] * 2 - 2, h[1] * 2 - 2, 4, 4); } }); }
  }
  // fond du menu : les quatre héros face aux monstres, à la lueur des torches
  let tsp = null;
  function title(time) {
    g.setTransform(D, 0, 0, D, 0, 0); g.fillStyle = '#2a1a16'; g.fillRect(0, 0, W, H); const s = Math.max(46, Math.min(W / 13, 84)); for (let y = 0; y < H / s * 3 + 1; y++) for (let x = -1; x < W / s * 1.5; x++) { g.fillStyle = (x * 7 + y * 13) % 5 ? '#4a3029' : '#573a30'; g.fillRect((x + (y % 2) * .5) * s * .7, y * s * .34, s * .66, s * .3); }
    if (!tsp) tsp = makeSpecies(Date.now() & 0xfffff, 7); const fy = H * .8; g.fillStyle = '#6e4a3a'; g.fillRect(0, fy, W, H); for (let i = -14; i < 15; i++) { g.strokeStyle = '#0003'; g.lineWidth = 2; g.beginPath(); g.moveTo(W / 2 + i * s, fy); g.lineTo(W / 2 + i * s * 2.4, H); g.stroke(); }
    g.save(); g.translate(0, fy + s * .55); const big = s * 1.5; [0, 1, 2, 3].forEach(i => { g.save(); g.translate(W * (.06 + .1 * i), (i % 2) * s * .5); g.scale(big, big); Art.hero(g, i, i % 2, -.1, time * 2 + i, 0); g.restore(); }); [[.92, 4], [.82, 2], [.73, 0], [.65, 1]].forEach(([x, t], i) => { g.save(); g.translate(W * x, (i % 2) * s * .5); g.scale(-big, big); const q = tsp[t]; if (q.boss) g.scale(.8, .8); Art.mob(g, q, (time * .8 + i * .3) % 1); g.restore(); }); g.restore();
    const L = g.createRadialGradient(W / 2, H * .55, 0, W / 2, H * .55, Math.max(W, H) * .7); L.addColorStop(0, '#ff9a4a30'); L.addColorStop(1, '#070504d0'); g.fillStyle = L; g.fillRect(0, 0, W, H);
  }
  function frame(now) { requestAnimationFrame(frame); const dt = sim(now); if (msgT > 0) msgT -= dt; if (subT > 0) subT -= dt; $('sub').style.opacity = subT > 0 && $('menu').hidden ? 1 : 0; $('msg').style.opacity = msgT > 0 && $('menu').hidden ? 1 : 0; if (view && map) { scene(view, dt, now / 1000); hud(view, dt); } else title(now / 1000); }
  setInterval(() => { if (document.hidden && mode === 'host') sim(performance.now()); }, 250);
  size(); enter(); requestAnimationFrame(frame);
}
