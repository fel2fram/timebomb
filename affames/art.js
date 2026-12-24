// Dessins, tous originaux et vectoriels. Unité : la case. Origine : les pieds du personnage.
(function () {
  const TAU = Math.PI * 2, circ = (g, x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); };
  const poly = (g, c, ...p) => { g.fillStyle = c; g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.closePath(); g.fill(); };
  const rr = (g, c, x, y, w, h, r) => { g.fillStyle = c; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };
  const line = (g, c, w, ...p) => { g.strokeStyle = c; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.stroke(); };
  const TEAM = ['#c8372d', '#3f86b5', '#4f9a45', '#e3b72e', '#8b53b8', '#e07a26', '#e27fae', '#2fb3a6', '#efe9dc', '#6d7480'], SKIN = '#e9b48b', DARK = '#2a1a18';
  function weapon(g, c) { // vers la droite
    if (c === 0) { line(g, '#7a4a2a', .09, -.1, 0, .5, 0); rr(g, '#aab4b8', .4, -.2, .24, .4, .04); rr(g, '#6f7a80', .4, .08, .24, .12, .03); }
    if (c === 1) { line(g, '#e6edf0', .1, .08, 0, .66, 0); poly(g, '#e6edf0', .62, -.06, .8, 0, .62, .06); line(g, '#f0b43c', .08, .1, -.13, .1, .13); }
    if (c === 2) { line(g, '#7a4a2a', .08, -.25, 0, .55, 0); circ(g, .62, 0, .15, '#7fe0d0'); circ(g, .58, -.04, .06, '#fff'); }
    if (c === 3) { g.strokeStyle = '#8a5a2c'; g.lineWidth = .08; g.beginPath(); g.arc(.05, 0, .42, -1.15, 1.15); g.stroke(); line(g, '#efe3c0', .025, .22, -.38, .22, .38); }
  }
  // héros : c classe, i équipe, a angle, w phase de marche, sw attaque
  // armes trouvées par terre, vers la droite : marteau, boomerang, tromblon, lance, poêle
  function found(g, k) {
    if (k === 0) { line(g, '#7a4a2a', .1, -.2, 0, .62, 0); rr(g, '#59636a', .48, -.32, .34, .64, .06); rr(g, '#9fb0b8', .48, -.32, .13, .64, .05); }
    if (k === 1) { g.strokeStyle = '#8a4a1c'; g.lineWidth = .17; g.lineCap = g.lineJoin = 'round'; g.beginPath(); g.moveTo(.1, -.3); g.lineTo(.42, 0); g.lineTo(.1, .3); g.stroke(); g.strokeStyle = '#f0b43c'; g.lineWidth = .07; g.beginPath(); g.moveTo(.16, -.22); g.lineTo(.38, 0); g.lineTo(.16, .22); g.stroke(); }
    if (k === 2) { rr(g, '#7a4a2a', -.25, -.07, .4, .18, .05); rr(g, '#8b979d', .05, -.08, .45, .14, .03); poly(g, '#c79a3b', .46, -.08, .74, -.2, .74, .2, .46, .07); }
    if (k === 3) { line(g, '#7a4a2a', .07, -.45, 0, .85, 0); poly(g, '#e6edf0', .8, -.12, 1.15, 0, .8, .12); poly(g, '#c8372d', .74, -.09, .82, 0, .74, .09); }
    if (k === 4) { line(g, '#3a2417', .1, -.1, 0, .35, 0); circ(g, .56, 0, .27, '#2f363a'); circ(g, .56, 0, .2, '#4d575d'); circ(g, .5, -.07, .05, '#8b979d'); }
  }
  function cursed(g, k) { // l'objet maudit : couronne, bottes, collier, anneau, toujours nimbé de violet
    if (k === 0) { poly(g, '#f0b43c', -.26, .1, -.3, -.24, -.12, -.06, 0, -.32, .12, -.06, .3, -.24, .26, .1); circ(g, 0, 0, .06, '#a23ae0'); }
    if (k === 1) for (const x of [-.24, .06]) { rr(g, '#a23ae0', x, -.32, .16, .34, .04); rr(g, '#7a24b0', x, -.06, .26, .15, .05); poly(g, '#fff', x, -.24, x - .16, -.34, x, -.12); }
    if (k === 2) { g.strokeStyle = '#f0b43c'; g.lineWidth = .06; g.beginPath(); g.arc(0, -.16, .2, 0, TAU); g.stroke(); g.strokeStyle = '#c8372d'; g.lineWidth = .1; g.beginPath(); g.arc(0, .08, .12, 0, Math.PI); g.stroke(); for (const x of [-.12, .12]) rr(g, '#dfe7ea', x - .05, -.02, .1, .1, .01); }
    if (k === 3) { g.strokeStyle = '#9fe6f0'; g.lineWidth = .08; g.beginPath(); g.arc(0, 0, .19, 0, TAU); g.stroke(); poly(g, '#e6fbff', -.12, -.24, 0, -.42, .12, -.24, 0, -.12); }
  }
  function hero(g, c, i, a, w, sw, wk = -1) {
    const T = TEAM[i], back = Math.sin(a) < -.35, s = Math.cos(a) < 0 ? -1 : 1, st = Math.sin(w), b = Math.abs(st) * .04;
    const arm = () => { g.save(); g.translate(s * .12, -.42 - b); g.rotate(a + (sw ? (sw - .5) * 1.7 * s : 0)); g.translate(.12 + (sw ? (wk === 3 ? .45 : .1) : 0), 0); if (s < 0) g.scale(1, -1); wk < 0 ? weapon(g, c) : found(g, wk); circ(g, .05, 0, .085, SKIN); g.restore(); };
    g.fillStyle = '#0007'; g.beginPath(); g.ellipse(0, 0, .36, .15, 0, 0, TAU); g.fill();
    g.strokeStyle = T; g.lineWidth = .05; g.beginPath(); g.ellipse(0, 0, .42, .19, 0, 0, TAU); g.stroke();
    if (back) arm();
    rr(g, DARK, -.2, -.24 - Math.max(0, st) * .1, .16, .26, .05); rr(g, DARK, .04, -.24 - Math.max(0, -st) * .1, .16, .26, .05);
    g.save(); g.translate(0, -b); g.scale(s, 1);
    if (c === 2) poly(g, T, -.17, -.66, .17, -.66, .33, -.08, -.33, -.08); else rr(g, T, -.27, -.67, .54, .52, .13);
    g.fillStyle = '#0003'; g.fillRect(-.27, -.64, .16, .48);
    if (c === 0) { rr(g, '#8b5a33', -.17, -.56, .36, .42, .06); circ(g, -.28, -.56, .13, T); circ(g, .28, -.56, .13, SKIN); }
    if (c === 1) { rr(g, '#c9d3d8', -.24, -.65, .48, .3, .1); circ(g, -.3, -.42, .2, '#f0b43c'); circ(g, -.3, -.42, .13, T); }
    if (c === 2) line(g, '#f0b43c', .05, -.25, -.33, .25, -.33);
    if (c === 3) { line(g, '#6b4526', .06, -.24, -.62, .22, -.2); rr(g, '#6b4526', -.36, -.72, .13, .42, .04); line(g, '#efe3c0', .03, -.32, -.86, -.3, -.7); }
    circ(g, 0, -.86, .235, SKIN);
    if (c === 0) { g.fillStyle = '#b4532a'; g.beginPath(); g.arc(0, -.8, .24, back ? Math.PI : 0, back ? TAU : Math.PI); g.fill(); g.beginPath(); g.arc(0, -.9, .24, Math.PI, TAU); g.fill(); rr(g, '#5d4030', -.25, -.98, .5, .08, .03); }
    if (c === 1) { g.fillStyle = '#c9d3d8'; g.beginPath(); g.arc(0, -.9, .26, Math.PI, TAU); g.fill(); poly(g, '#fff', -.24, -.92, -.46, -1.16, -.14, -1.06); poly(g, '#fff', .2, -.96, .3, -1.2, .06, -1.1); if (back) rr(g, '#c9d3d8', -.25, -.92, .5, .2, .08); }
    if (c === 2) { poly(g, T, -.42, -.95, .42, -.95, .1, -1.12, -.08, -1.52, -.2, -1.12); line(g, '#f0b43c', .05, -.22, -1.02, .2, -1.02); if (!back) poly(g, '#efe9da', -.14, -.78, .22, -.78, .08, -.44); }
    if (c === 3) { g.fillStyle = T; g.beginPath(); g.arc(0, -.88, .27, back ? 0 : 2.3, back ? TAU : TAU + .5); g.fill(); poly(g, T, -.2, -1.05, -.42, -.98, -.2, -.72); if (!back) circ(g, .05, -.83, .17, SKIN); }
    if (!back) { circ(g, .06, -.86, .032, DARK); circ(g, .18, -.86, .032, DARK); }
    g.restore(); if (!back) arm();
  }
  // créature dessinée à partir de ses gènes (voir makeSpecies) ; f : phase d'animation 0..1 ; regarde à droite
  function mob(g, sp, f) {
    const h = sp.hue, C = `hsl(${h} 58% 54%)`, L = `hsl(${h} 66% 70%)`, K = `hsl(${h} 50% 33%)`, H2 = `hsl(${(h + 150) % 360} 70% 62%)`, w = Math.sin(f * TAU), a = Math.abs(w);
    g.save(); g.scale(sp.size, sp.size); let hx = .06, hy = -.42, hr = .24; // tête : centre et rayon, là où vont les yeux
    const ell = (c, x, y, rx, ry, an = 0) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, rx, ry, an, 0, TAU); g.fill(); };
    if (sp.tail && sp.body !== 'ver') { g.strokeStyle = K; g.lineWidth = .1; g.lineCap = 'round'; g.beginPath(); g.moveTo(-.18, -.25); g.quadraticCurveTo(-.5, -.15, -.52, -.45 + w * .08); g.stroke(); circ(g, -.52, -.47 + w * .08, .08, H2); }
    if (sp.body === 'blob') { const q = a * .05; ell(C, 0, -.3 + q, .37 + q, .32 - q); g.fillStyle = C; g.fillRect(-.37 - q, -.3, .74 + q * 2, .22); for (let k = -1; k < 2; k++) circ(g, k * .25, -.08, .13, C); ell(L, -.1, -.48 + q, .13, .07, -.5); hy = -.36 + q; }
    if (sp.body === 'pattes') { line(g, K, .1, -.1, -.25, -.14 + w * .1, 0); line(g, K, .1, .1, -.25, .14 - w * .1, 0); line(g, K, .09, -.2, -.45, -.36, -.28 + w * .06); ell(C, 0, -.42, .27, .3); ell(L, .04, -.34, .16, .18); line(g, K, .09, .2, -.45, .38, -.32 - w * .06); hy = -.55; hr = .2; }
    if (sp.body === 'araignee') { for (const d of [-1, 1]) for (let k = 0; k < 3; k++) { const y = Math.sin(f * TAU + k * 2 + d) * .05; line(g, K, .06, d * .1, -.28, d * (.34 + k * .07), -.46 + k * .1 + y, d * (.42 + k * .06), -.02 - k * .03); } ell(K, -.16, -.32, .24, .2); ell(C, .08, -.3, .24, .22); hx = .13; hy = -.32; hr = .19; }
    if (sp.body === 'volant') { g.translate(0, -.22 + w * .05); for (const d of [-1, 1]) { g.fillStyle = d < 0 ? K : L; g.beginPath(); g.moveTo(d * .12, -.4); g.quadraticCurveTo(d * .5, -.85 + a * .5, d * .68, -.5 + a * .4); g.quadraticCurveTo(d * .42, -.38 + a * .2, d * .12, -.22); g.fill(); } ell(C, 0, -.34, .25, .25); ell(L, .03, -.26, .14, .12); hy = -.38; hr = .2; }
    if (sp.body === 'ver') { for (let k = 4; k > 0; k--) circ(g, -.13 * k + .1, -.17 - Math.abs(Math.sin(f * TAU + k)) * .1, .2 - k * .022, k % 2 ? K : C); line(g, C, .34, .08, -.2, .1, -.46); circ(g, .1, -.5, .22, C); hx = .14; hy = -.52; hr = .19; }
    if (sp.body === 'souris') { for (const d of [-.16, .14]) rr(g, K, d - .05, -.12, .13, .12 + Math.sin(f * TAU + d * 9) * .03, .04); ell(C, -.06, -.3, .36, .24); ell(L, -.1, -.2, .24, .1); circ(g, .14, -.62, .15, C); circ(g, .14, -.62, .09, '#f2a6b4'); ell(C, .26, -.4, .2, .17); circ(g, .47, -.37, .05, '#f2a6b4'); line(g, '#fff9', .015, .4, -.34, .6, -.42); line(g, '#fff9', .015, .4, -.32, .6, -.3); hx = .26; hy = -.42; hr = .15; }
    if (sp.body === 'champi') { rr(g, '#efe3c8', -.17, -.38, .34, .38, .12); rr(g, '#cbbb98', -.17, -.38, .1, .38, .06); g.fillStyle = C; g.beginPath(); g.arc(0, -.4 + a * .03, .42, Math.PI, 0); g.quadraticCurveTo(0, -.24, -.42, -.4 + a * .03); g.fill(); circ(g, -.2, -.6, .07, L); circ(g, .05, -.7, .08, L); circ(g, .24, -.55, .055, L); hx = .04; hy = -.24; hr = .15; }
    const top = sp.body === 'champi' ? -.8 : hy - hr;
    if (sp.spots && sp.body !== 'champi') for (const [x, y] of [[-.2, -.3], [-.13, -.46], [-.05, -.2]]) circ(g, x, y, .045, H2);
    if (sp.spikes) for (let k = -1; k < 2; k++) poly(g, H2, -.16 + k * .11, top + .12 + Math.abs(k) * .04, -.12 + k * .13, top - .08 + Math.abs(k) * .05, -.05 + k * .11, top + .1 + Math.abs(k) * .04);
    if (sp.horns) for (const d of sp.horns > 1 ? [-1, 1] : [.4]) poly(g, '#f1e7cf', hx + d * .1 - .05, top + .1, hx + d * .22, top - .17, hx + d * .1 + .06, top + .08);
    if (sp.antenna) { line(g, K, .035, hx, top + .06, hx + .1, top - .2 + w * .03); circ(g, hx + .1, top - .22 + w * .03, .055, H2); }
    // yeux et bouche
    const n = sp.eyes, er = n === 1 ? .13 : n === 2 ? .085 : .06; for (let k = 0; k < n; k++) { const x = hx + (n === 1 ? .04 : (k - (n - 1) / 2) * (n > 3 ? .085 : .15)) , y = hy - .03 - (n > 2 ? Math.cos((k - (n - 1) / 2) * 1.2) * .06 : 0); circ(g, x, y, er, '#fffbe9'); circ(g, x + er * .32, y, er * .5, DARK); }
    rr(g, DARK, hx - .1, hy + hr * .42, .23, .085, .03); for (let k = 0; k < sp.teeth; k++) { const x = hx - .08 + k * .19 / sp.teeth; poly(g, '#fff', x, hy + hr * .42, x + .05, hy + hr * .42, x + .025, hy + hr * .42 + .055); }
    // signes distinctifs du rôle, lisibles d'un coup d'œil
    if (sp.role === 'boum') { line(g, '#d9c9a0', .04, -.02, top + .05, -.1, top - .12); circ(g, -.1, top - .15, .07 + a * .04, '#ff7a2c'); circ(g, -.1, top - .15, .035, '#ffe9a8'); g.globalAlpha = .25 + a * .25; ell('#ff3c1c', 0, -.32, .34, .3); g.globalAlpha = 1; }
    if (sp.role === 'voleur') { rr(g, '#20191a', hx - .2, hy - .12, .42, .035, .01); rr(g, '#20191a', hx - .2, hy + .035, .42, .04, .01); poly(g, '#20191a', hx - .2, hy - .1, hx - .4, hy - .2, hx - .36, hy + .02); circ(g, -.33, -.24, .16, '#8a6a3c'); circ(g, -.31, -.23, .06, '#f0b43c'); }
    if (sp.role === 'tir' || sp.role === 'tir3') { circ(g, .36, -.34, .1, '#ff7a2c'); circ(g, .36, -.34, .05, '#ffe9a8'); if (sp.role === 'tir3') { circ(g, .32, -.52, .06, '#ff7a2c'); circ(g, .32, -.16, .06, '#ff7a2c'); } }
    if (sp.role === 'double') { g.setLineDash([.05, .05]); line(g, '#fffbe9', .035, -.02, top + .05, -.02, -.04); g.setLineDash([]); }
    if (sp.boss) { poly(g, '#f0b43c', hx - .2, top + .05, hx - .24, top - .2, hx - .1, top - .08, hx, top - .26, hx + .1, top - .08, hx + .24, top - .2, hx + .2, top + .05); circ(g, hx, top - .03, .04, '#c8372d'); }
    g.restore();
  }
  const items = [
    g => { line(g, '#f3ead2', .08, .12, -.12, .32, -.32); circ(g, .34, -.36, .06, '#f3ead2'); circ(g, .38, -.3, .06, '#f3ead2'); g.fillStyle = '#b5622c'; g.beginPath(); g.ellipse(-.06, -.1, .27, .21, -.6, 0, TAU); g.fill(); g.fillStyle = '#e08a48'; g.beginPath(); g.ellipse(-.1, -.16, .15, .09, -.6, 0, TAU); g.fill(); },
    g => { for (const [x, y] of [[-.14, 0], [.13, .03], [0, -.12]]) { circ(g, x, y + .03, .13, '#a8701c'); circ(g, x, y, .13, '#f0b43c'); circ(g, x - .02, y - .02, .06, '#ffe08a'); } },
    g => { g.strokeStyle = '#ffd34d'; g.lineWidth = .09; g.beginPath(); g.arc(-.17, -.1, .13, 0, TAU); g.stroke(); line(g, '#ffd34d', .09, -.04, -.1, .34, -.1); line(g, '#ffd34d', .08, .22, -.1, .22, .05); line(g, '#ffd34d', .08, .33, -.1, .33, .05); },
    g => { rr(g, '#cfe6ea', -.07, -.42, .14, .2, .03); rr(g, '#8a5a2c', -.08, -.48, .16, .09, .03); circ(g, 0, -.1, .22, '#cfe6ea'); circ(g, 0, -.08, .18, '#3aa7d8'); circ(g, -.06, -.14, .05, '#fff'); },
    g => { rr(g, '#6b3f20', -.36, -.22, .72, .36, .05); rr(g, '#8f5a2e', -.36, -.44, .72, .26, .1); for (const x of [-.26, .18]) rr(g, '#f0b43c', x, -.44, .08, .58, .02); rr(g, '#f0b43c', -.07, -.28, .14, .16, .03); }
  ];
  // blocs qui se cassent ; origine au centre de la case
  function block(g, k, time) {
    if (k === 0) { g.strokeStyle = '#0b0706'; g.lineWidth = .07; g.lineCap = 'round'; g.beginPath(); g.moveTo(-.1, -.48); g.lineTo(.06, -.2); g.lineTo(-.14, .02); g.lineTo(.1, .22); g.lineTo(0, .48); g.moveTo(.06, -.2); g.lineTo(.36, -.32); g.moveTo(-.14, .02); g.lineTo(-.42, -.06); g.moveTo(.1, .22); g.lineTo(.38, .3); g.stroke(); g.strokeStyle = '#ffd98a'; g.globalAlpha = .4 + .25 * Math.sin(time * 3); g.lineWidth = .025; g.stroke(); g.globalAlpha = 1; }
    if (k === 1) { g.fillStyle = '#0006'; g.beginPath(); g.ellipse(0, .4, .5, .16, 0, 0, TAU); g.fill(); poly(g, '#b5762f', -.5, .36, -.44, -.14, -.16, -.46, .2, -.4, .48, -.06, .46, .38); poly(g, '#e2ac5d', -.44, .18, -.38, -.12, -.12, -.38, .16, -.32, .4, -.04, .3, .2); for (const [x, y] of [[-.2, -.1], [.1, -.18], [.18, .08], [-.06, .1]]) circ(g, x, y, .055, '#a8682a'); }
    if (k === 2) { g.fillStyle = '#0006'; g.beginPath(); g.ellipse(0, .4, .42, .14, 0, 0, TAU); g.fill(); rr(g, '#8a2b22', -.36, -.5, .72, .92, .14); rr(g, '#b8402f', -.36, -.5, .3, .92, .12); for (const y of [-.36, .22]) rr(g, '#3a2417', -.38, y, .76, .1, .02); poly(g, '#ffd34d', 0, -.24, .2, .1, -.2, .1); rr(g, DARK, -.02, -.12, .045, .12, .01); circ(g, 0, .05, .028, DARK); line(g, '#d9c9a0', .04, .1, -.5, .2, -.66); circ(g, .2, -.68, .05 + Math.sin(time * 14) * .015, '#ff9a3c'); }
  }
  const PORT = ['#ff9a3c', '#5fd0ff'];
  function portal(g, p, time) { const c = PORT[p]; g.fillStyle = '#0b0a18'; g.beginPath(); g.ellipse(0, 0, .62, .5, 0, 0, TAU); g.fill(); g.strokeStyle = c; for (let i = 0; i < 3; i++) { g.lineWidth = .1 - i * .025; g.globalAlpha = 1 - i * .25; const t = time * (2.4 + i) * (p ? -1 : 1) + i * 2; g.beginPath(); g.ellipse(0, 0, .58 - i * .17, .47 - i * .14, 0, t, t + 4.6); g.stroke(); } g.globalAlpha = 1; }
  function rail(g, a, b) { // d'une case à la suivante
    const dx = b.x - a.x, dy = b.y - a.y; g.save(); g.translate(a.x + .5, a.y + .5); g.rotate(Math.atan2(dy, dx)); for (const x of [.12, .5, .88]) rr(g, '#4b2f1c', x - .06, -.34, .13, .68, .02); for (const y of [-.24, .18]) { rr(g, '#2c3236', -.04, y + .02, 1.08, .07, .01); rr(g, '#a9b6bc', -.04, y, 1.08, .045, .01); } g.restore(); }
  function cart(g, a, mv) { g.fillStyle = '#0007'; g.beginPath(); g.ellipse(0, .22, .6, .2, 0, 0, TAU); g.fill(); const hz = Math.abs(Math.cos(a)) > .7; for (const x of hz ? [-.3, .3] : [-.26, .26]) { circ(g, x, .2, .13, '#20262a'); circ(g, x, .2, .05, '#a9b6bc'); } poly(g, '#59636a', -.52, -.36, .52, -.36, .4, .18, -.4, .18); poly(g, '#7b8a92', -.52, -.36, -.12, -.36, -.12, .18, -.4, .18); rr(g, '#c8372d', -.55, -.44, 1.1, .12, .03); if (mv) { g.globalAlpha = .5; for (const y of [-.2, 0]) line(g, '#fff', .03, -Math.cos(a) * .7, y - Math.sin(a) * .7, -Math.cos(a) * 1.3, y - Math.sin(a) * 1.3); g.globalAlpha = 1; } }
  function saw(g, time) { g.save(); circ(g, .04, .1, .52, '#0006'); g.rotate(time * 11); g.fillStyle = '#c3ced3'; g.beginPath(); for (let i = 0; i < 24; i++) { const r = i % 2 ? .4 : .56, t = i / 24 * TAU; g.lineTo(Math.cos(t) * r, Math.sin(t) * r); } g.closePath(); g.fill(); circ(g, 0, 0, .33, '#8b979d'); circ(g, 0, 0, .12, '#d63a2c'); g.restore(); }
  function slit(g, d) { rr(g, '#120b0a', -.32, -.24, .64, .44, .06); rr(g, '#d63a2c', -.32, -.32, .64, .08, .02); poly(g, '#dfe7ea', d * .1, -.14, d * .42, -.02, d * .1, .1); }
  const PIV = ['#d8493c', '#4a92d8'];
  function pivot(g, k, shut) { if (!shut) { g.globalAlpha = .55; rr(g, PIV[k], -.44, -.05, .88, .1, .03); rr(g, PIV[k], -.05, -.44, .1, .88, .03); g.globalAlpha = 1; return; } rr(g, '#0007', -.5, .36, 1, .16, .02); rr(g, '#5b524a', -.5, -.75, 1, 1.22, .05); rr(g, '#7d7268', -.5, -.75, 1, .42, .05); rr(g, PIV[k], -.42, -.22, .84, .5, .05); rr(g, '#ffffff40', -.42, -.22, .84, .1, .04); circ(g, 0, .03, .11, '#2b2320'); }
  function lever(g, s) { rr(g, '#0007', -.42, -.2, .84, .56, .1); rr(g, '#8b8478', -.4, -.26, .8, .54, .1); const d = s ? 1 : -1; line(g, '#3a2417', .1, 0, .02, d * .24, -.38); circ(g, d * .24, -.42, .13, PIV[s]); circ(g, d * .24 - .04, -.46, .04, '#fff9'); circ(g, -.24, .12, .06, PIV[0]); circ(g, .24, .12, .06, PIV[1]); }
  function worm(g, r, head, hurt, time) { const C = hurt ? '#fff' : head ? '#c06a7c' : '#a8566a'; circ(g, .05, .16, r, '#0006'); circ(g, 0, 0, r, C); if (!head) { g.strokeStyle = '#7e3c50'; g.lineWidth = .07; g.beginPath(); g.arc(0, 0, r * .72, -1.2, 1.2); g.stroke(); return; } const o = .34 + Math.sin(time * 12) * .08; circ(g, r * .25, 0, r * .72, '#4a1420'); for (let i = 0; i < 9; i++) { const t = i / 9 * TAU; poly(g, '#fff4dc', r * .25 + Math.cos(t) * r * .72, Math.sin(t) * r * .72, r * .25 + Math.cos(t + .5) * r * .72, Math.sin(t + .5) * r * .72, r * .25 + Math.cos(t + .25) * r * o, Math.sin(t + .25) * r * o); } }
  function treasure(g, time) { rr(g, '#8a5a1c', -.42, -.3, .84, .42, .06); rr(g, '#f0b43c', -.42, -.34, .84, .12, .04); for (const [x, y, c] of [[-.24, -.42, '#ffe08a'], [0, -.52, '#ffd34d'], [.22, -.42, '#ffe08a'], [-.1, -.4, '#7fe0d0'], [.12, -.44, '#e86ac0']]) circ(g, x, y, .12, c); poly(g, '#ffe08a', -.12, -.6, -.14, -.86, -.05, -.74, 0, -.9, .05, -.74, .14, -.86, .12, -.6); g.globalAlpha = .5 + .5 * Math.sin(time * 6); line(g, '#fff', .03, .2, -.7, .34, -.84); line(g, '#fff', .03, .34, -.7, .2, -.84); g.globalAlpha = 1; }
  function nest(g, t, hp, time) { // origine : centre de la case
    g.fillStyle = '#0007'; g.beginPath(); g.ellipse(0, .4, .56, .2, 0, 0, TAU); g.fill(); poly(g, '#4a3a33', -.52, .42, -.4, -.28, -.14, -.6, .18, -.56, .42, -.22, .52, .42); poly(g, '#6a554a', -.52, .42, -.4, -.28, -.14, -.6, -.06, .42);
    g.fillStyle = '#120b0a'; g.beginPath(); g.ellipse(0, .12, .27, .3, 0, 0, TAU); g.fill(); const p = .5 + .5 * Math.sin(time * 5); g.globalAlpha = .55 + p * .45; circ(g, -.09, .08, .055, `hsl(${t} 70% 65%)`); circ(g, .09, .08, .055, `hsl(${t} 70% 65%)`); g.globalAlpha = 1;
    for (const x of [-.38, .3, .02]) line(g, '#e9e0c8', .07, x, -.3, x + .1, -.56); if (hp < .67) line(g, '#120b0a', .05, -.3, .3, -.2, -.1, -.34, -.3); if (hp < .34) line(g, '#120b0a', .06, .34, .3, .2, -.1, .3, -.3, .1, -.5);
    if (hp < 1) { g.fillStyle = '#000a'; g.fillRect(-.4, -.82, .8, .09); g.fillStyle = '#c8372d'; g.fillRect(-.4, -.82, .8 * hp, .09); }
  }
  function door(g) { rr(g, '#3a2417', -.5, -.75, 1, 1.25, .04); for (let i = 0; i < 4; i++) rr(g, i % 2 ? '#7a4a2a' : '#8b5733', -.46 + i * .235, -.7, .215, 1.16, .03); for (const y of [-.55, .22]) rr(g, '#5e666b', -.5, y, 1, .1, .02); circ(g, 0, -.08, .13, '#f0b43c'); rr(g, DARK, -.025, -.12, .05, .13, .01); }
  // boutons (1 sortie, 2 minuterie, 3 mystère) et herses de la même couleur
  const BC = ['', '#ff9a3c', '#4cc3e8', '#e86ac0'];
  function button(g, k, on, time) { rr(g, '#0008', -.44, -.3, .88, .74, .1); rr(g, '#8b8478', -.42, -.36, .84, .72, .1); rr(g, '#6b655b', -.36, -.3, .72, .6, .08); const d = on ? .04 : -.09; g.fillStyle = '#0006'; g.beginPath(); g.ellipse(0, .05, .27, .2, 0, 0, TAU); g.fill();
    g.globalAlpha = on ? .45 : 1; g.fillStyle = '#0005'; g.beginPath(); g.ellipse(0, .04, .25, .18, 0, 0, TAU); g.fill(); g.fillStyle = BC[k]; g.beginPath(); g.ellipse(0, d, .25, .18, 0, 0, TAU); g.fill(); g.fillStyle = '#ffffff66'; g.beginPath(); g.ellipse(-.06, d - .06, .1, .045, 0, 0, TAU); g.fill();
    if (k === 3) { g.fillStyle = DARK; g.font = '800 .3px "Alegreya Sans",sans-serif'; g.textAlign = 'center'; g.fillText('★', 0, d + .1); } if (k === 2) { g.strokeStyle = DARK; g.lineWidth = .035; g.beginPath(); g.arc(0, d, .1, 0, TAU); g.moveTo(0, d - .06); g.lineTo(0, d); g.lineTo(.05, d); g.stroke(); } g.globalAlpha = 1;
    if (!on) { g.strokeStyle = BC[k]; g.globalAlpha = .5 - .5 * (time % 1); g.lineWidth = .05; g.beginPath(); g.ellipse(0, 0, .3 + (time % 1) * .4, .22 + (time % 1) * .3, 0, 0, TAU); g.stroke(); g.globalAlpha = 1; } }
  // pièges : cadre rouge à chevrons et pictogramme propre à chacun ; origine au centre de la case
  function trap(g, t, st, time) {
    const R = '#d63a2c'; if (t !== 3) { rr(g, '#2b1512', -.47, -.47, .94, .94, .07); g.strokeStyle = R; g.lineWidth = .07; g.setLineDash([.15, .09]); g.strokeRect(-.42, -.42, .84, .84); g.setLineDash([]); }
    if (t === 0) for (const y of [-.22, .04, .3]) for (const x of [-.25, 0, .25]) { circ(g, x, y, .055, '#000'); if (st) { const h = st === 2 ? .42 : .12; poly(g, '#dfe7ea', x - .06, y, x, y - h, x + .06, y); poly(g, '#8b979d', x, y, x, y - h, x + .06, y); if (st === 2) poly(g, R, x - .02, y - h + .12, x, y - h, x + .02, y - h + .12); } }
    if (t === 3) { g.fillStyle = '#4f8f1f'; g.beginPath(); g.ellipse(0, .05, .5, .4, 0, 0, TAU); g.fill(); g.fillStyle = '#8fd43a'; g.beginPath(); g.ellipse(-.02, .02, .42, .32, 0, 0, TAU); g.fill(); for (let k = 0; k < 3; k++) { const p = (time * .7 + k * .37) % 1; g.globalAlpha = 1 - p; circ(g, -.2 + k * .2, .05 - (k % 2) * .12, .04 + p * .07, '#d6ff8a'); } g.globalAlpha = 1; g.strokeStyle = R; g.lineWidth = .05; g.setLineDash([.12, .1]); g.beginPath(); g.ellipse(0, .05, .48, .39, 0, 0, TAU); g.stroke(); g.setLineDash([]); return; }
    g.globalAlpha = t ? [.25, .6, 1][st] : 1; if (st === 2 && t) { g.strokeStyle = '#ff6a50'; g.lineWidth = .09; g.strokeRect(-.42, -.42, .84, .84); }
    if (t === 1) { circ(g, 0, -.06, .22, '#f3ead2'); rr(g, '#f3ead2', -.12, .06, .24, .17, .03); circ(g, -.09, -.05, .06, '#2b1512'); circ(g, .09, -.05, .06, '#2b1512'); line(g, '#2b1512', .03, -.04, .13, -.04, .22); line(g, '#2b1512', .03, .04, .13, .04, .22); }
    if (t === 2) { g.fillStyle = '#f3ead2'; g.beginPath(); g.ellipse(0, 0, .28, .17, 0, 0, TAU); g.fill(); circ(g, 0, 0, .1, '#2b1512'); line(g, R, .08, -.25, .22, .25, -.22); }
    if (t === 4) { circ(g, 0, .07, .2, '#a9804a'); poly(g, '#a9804a', -.1, -.08, .1, -.08, .15, -.24, -.15, -.24); line(g, '#5b3a1c', .05, -.1, -.1, .1, -.1); line(g, '#2b1512', .06, .02, .1, .16, .22); circ(g, .25, .28, .07, '#f0b43c'); }
    g.globalAlpha = 1;
  }
  function gate(g, k) { rr(g, '#0007', -.5, .3, 1, .2, .02); for (let i = 0; i < 4; i++) { rr(g, '#59636a', -.44 + i * .25, -.7, .1, 1.14, .02); rr(g, '#9fb0b8', -.44 + i * .25, -.7, .035, 1.14, .01); poly(g, '#59636a', -.46 + i * .25, .42, -.32 + i * .25, .42, -.39 + i * .25, .54); } for (const y of [-.55, 0]) rr(g, '#46505a', -.5, y, 1, .1, .02); circ(g, 0, -.24, .15, '#2a1a18'); circ(g, 0, -.24, .11, BC[k]); }
  function shot(g, k) { // vers la droite
    if (k === 0) { rr(g, '#aab4b8', .02, -.14, .16, .28, .03); line(g, '#7a4a2a', .06, -.2, 0, .05, 0); }
    if (k === 1) { line(g, '#eef4f6', .09, -.25, 0, .2, 0); poly(g, '#eef4f6', .16, -.08, .34, 0, .16, .08); }
    if (k === 2) { circ(g, 0, 0, .2, '#7fe0d055'); circ(g, 0, 0, .13, '#7fe0d0'); circ(g, .02, 0, .06, '#fff'); }
    if (k === 3) { line(g, '#c79a5b', .045, -.3, 0, .2, 0); poly(g, '#eef4f6', .16, -.06, .32, 0, .16, .06); }
    if (k === 5) { g.translate(-.25, 0); found(g, 1); }
    if (k > 7) { g.translate(k === 9 ? -.4 : -.3, 0); found(g, [0, 3, 4][k - 8]); }
    if (k === 6) circ(g, 0, 0, .08, '#ffe08a');
    if (k === 7) { line(g, '#7a4a2a', .06, -.35, 0, .15, 0); poly(g, '#dfe7ea', .12, -.1, .36, 0, .12, .1); poly(g, '#d63a2c', -.38, -.1, -.22, 0, -.38, .1); }
    if (k === 4) { circ(g, 0, 0, .2, '#ff8b3c55'); circ(g, 0, 0, .13, '#ff7a2c'); circ(g, 0, 0, .06, '#ffe9a8'); }
  }
  items.push(g => { g.scale(.8, .8); g.translate(-.25, -.1); g.rotate(-.5); }, () => { });
  window.Art = { found, cursed, block, portal, PORT, rail, cart, saw, slit, pivot, PIV, lever, worm, treasure, hero, mob, button, trap, gate, BC, items, nest, door, shot, circ, TEAM, TAU };
})();
