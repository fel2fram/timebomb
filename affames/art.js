// Dessins, tous originaux et vectoriels. Unité : la case. Origine : les pieds du personnage.
(function () {
  const TAU = Math.PI * 2, circ = (g, x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); };
  const poly = (g, c, ...p) => { g.fillStyle = c; g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.closePath(); g.fill(); };
  const rr = (g, c, x, y, w, h, r) => { g.fillStyle = c; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };
  const line = (g, c, w, ...p) => { g.strokeStyle = c; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.stroke(); };
  const TEAM = ['#c8372d', '#3f86b5'], SKIN = '#e9b48b', DARK = '#2a1a18';
  function weapon(g, c) { // vers la droite
    if (c === 0) { line(g, '#7a4a2a', .09, -.1, 0, .5, 0); rr(g, '#aab4b8', .4, -.2, .24, .4, .04); rr(g, '#6f7a80', .4, .08, .24, .12, .03); }
    if (c === 1) { line(g, '#e6edf0', .1, .08, 0, .66, 0); poly(g, '#e6edf0', .62, -.06, .8, 0, .62, .06); line(g, '#f0b43c', .08, .1, -.13, .1, .13); }
    if (c === 2) { line(g, '#7a4a2a', .08, -.25, 0, .55, 0); circ(g, .62, 0, .15, '#7fe0d0'); circ(g, .58, -.04, .06, '#fff'); }
    if (c === 3) { g.strokeStyle = '#8a5a2c'; g.lineWidth = .08; g.beginPath(); g.arc(.05, 0, .42, -1.15, 1.15); g.stroke(); line(g, '#efe3c0', .025, .22, -.38, .22, .38); }
  }
  // héros : c classe, i équipe, a angle, w phase de marche, sw attaque
  function hero(g, c, i, a, w, sw) {
    const T = TEAM[i], back = Math.sin(a) < -.35, s = Math.cos(a) < 0 ? -1 : 1, st = Math.sin(w), b = Math.abs(st) * .04;
    const arm = () => { g.save(); g.translate(s * .12, -.42 - b); g.rotate(a + (sw ? (sw - .5) * 1.7 * s : 0)); g.translate(.12 + (sw ? .1 : 0), 0); if (s < 0) g.scale(1, -1); weapon(g, c); circ(g, .05, 0, .085, SKIN); g.restore(); };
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
  const mons = [
    (g, f) => { // os
      line(g, '#e9e0c8', .08, -.09, -.28, -.12 + f * .06, 0); line(g, '#e9e0c8', .08, .09, -.28, .12 - f * .06, 0); line(g, '#e9e0c8', .09, 0, -.3, 0, -.6);
      for (const y of [-.4, -.5, -.6]) line(g, '#cfc4a6', .05, -.15, y, .15, y); line(g, '#e9e0c8', .07, .14, -.58, .34, -.42 - f * .06); line(g, '#9aa4a6', .07, .3, -.3, .5, -.78);
      circ(g, 0, -.8, .2, '#f3ead2'); rr(g, '#f3ead2', -.12, -.72, .24, .14, .03); circ(g, -.03, -.81, .055, DARK); circ(g, .12, -.81, .055, DARK); line(g, DARK, .02, 0, -.64, .1, -.64); },
    (g, f) => { // spectre
      g.fillStyle = '#9fe6d3'; g.globalAlpha = .82; g.beginPath(); g.arc(0, -.66, .28, Math.PI, 0); g.lineTo(.3, -.14 - f * .05); for (let i = 0; i < 3; i++) g.lineTo(.2 - i * .2, i % 2 ? -.1 : -.24 + f * .06); g.lineTo(-.3, -.12); g.fill(); g.globalAlpha = 1;
      circ(g, .0, -.68, .06, '#123'); circ(g, .16, -.68, .06, '#123'); g.fillStyle = '#123'; g.beginPath(); g.ellipse(.08, -.5, .06, .09 + f * .02, 0, 0, TAU); g.fill(); },
    (g, f) => { // cultiste
      poly(g, '#5c2347', -.14, -.72, .16, -.72, .3, 0, -.28, 0); poly(g, '#3f1732', -.14, -.72, 0, -.72, -.04, 0, -.28, 0); circ(g, .02, -.78, .23, '#5c2347'); circ(g, .07, -.76, .15, '#160b12'); circ(g, .04, -.77, .035, '#ffb03c'); circ(g, .14, -.77, .035, '#ffb03c');
      line(g, '#5c2347', .12, .15, -.52, .34, -.5 - f * .05); circ(g, .4, -.52 - f * .05, .1, '#ff8b3c'); circ(g, .4, -.52 - f * .05, .05, '#ffe9a8'); },
    (g, f) => { // ogre
      rr(g, '#3c3226', -.5, -.45, .4, .47, .1); rr(g, '#3c3226', .1, -.45 + f * .05, .4, .42, .1); rr(g, '#8a7a4a', -.72, -1.55, 1.44, 1.2, .42); g.fillStyle = '#0002'; g.beginPath(); g.roundRect(-.72, -1.55, .5, 1.2, .4); g.fill(); rr(g, '#5b2f22', -.72, -.72, 1.44, .3, .08); circ(g, 0, -.57, .13, '#f0b43c');
      circ(g, -.78, -1.0 + f * .05, .26, '#8a7a4a'); line(g, '#5b3a22', .2, .8, -.8, 1.15, -1.7); circ(g, 1.17, -1.75, .22, '#4b2f1c'); for (const [x, y] of [[1.02, -1.9], [1.36, -1.8], [1.2, -2]]) circ(g, x, y, .06, '#d8d0bc'); circ(g, .8, -.95 - f * .05, .27, '#9a8a55');
      circ(g, .05, -1.72, .4, '#9a8a55'); poly(g, '#efe6cf', -.28, -1.92, -.5, -2.3, -.1, -2.06); poly(g, '#efe6cf', .32, -1.96, .56, -2.3, .16, -2.08); circ(g, -.02, -1.76, .07, '#ffd23c'); circ(g, .24, -1.76, .07, '#ffd23c'); circ(g, 0, -1.75, .03, DARK); circ(g, .26, -1.75, .03, DARK); rr(g, '#3a1a16', -.1, -1.58, .4, .11, .04); poly(g, '#fff', -.06, -1.52, .02, -1.52, -.02, -1.66); poly(g, '#fff', .2, -1.52, .28, -1.52, .24, -1.66); }
  ];
  const items = [
    g => { line(g, '#f3ead2', .08, .12, -.12, .32, -.32); circ(g, .34, -.36, .06, '#f3ead2'); circ(g, .38, -.3, .06, '#f3ead2'); g.fillStyle = '#b5622c'; g.beginPath(); g.ellipse(-.06, -.1, .27, .21, -.6, 0, TAU); g.fill(); g.fillStyle = '#e08a48'; g.beginPath(); g.ellipse(-.1, -.16, .15, .09, -.6, 0, TAU); g.fill(); },
    g => { for (const [x, y] of [[-.14, 0], [.13, .03], [0, -.12]]) { circ(g, x, y + .03, .13, '#a8701c'); circ(g, x, y, .13, '#f0b43c'); circ(g, x - .02, y - .02, .06, '#ffe08a'); } },
    g => { g.strokeStyle = '#ffd34d'; g.lineWidth = .09; g.beginPath(); g.arc(-.17, -.1, .13, 0, TAU); g.stroke(); line(g, '#ffd34d', .09, -.04, -.1, .34, -.1); line(g, '#ffd34d', .08, .22, -.1, .22, .05); line(g, '#ffd34d', .08, .33, -.1, .33, .05); },
    g => { rr(g, '#cfe6ea', -.07, -.42, .14, .2, .03); rr(g, '#8a5a2c', -.08, -.48, .16, .09, .03); circ(g, 0, -.1, .22, '#cfe6ea'); circ(g, 0, -.08, .18, '#3aa7d8'); circ(g, -.06, -.14, .05, '#fff'); },
    g => { rr(g, '#6b3f20', -.36, -.22, .72, .36, .05); rr(g, '#8f5a2e', -.36, -.44, .72, .26, .1); for (const x of [-.26, .18]) rr(g, '#f0b43c', x, -.44, .08, .58, .02); rr(g, '#f0b43c', -.07, -.28, .14, .16, .03); }
  ];
  const NESTC = ['#d8cdb0', '#9fe6d3', '#ff8b3c'];
  function nest(g, t, hp, time) { // origine : centre de la case
    g.fillStyle = '#0007'; g.beginPath(); g.ellipse(0, .4, .56, .2, 0, 0, TAU); g.fill(); poly(g, '#4a3a33', -.52, .42, -.4, -.28, -.14, -.6, .18, -.56, .42, -.22, .52, .42); poly(g, '#6a554a', -.52, .42, -.4, -.28, -.14, -.6, -.06, .42);
    g.fillStyle = '#120b0a'; g.beginPath(); g.ellipse(0, .12, .27, .3, 0, 0, TAU); g.fill(); const p = .5 + .5 * Math.sin(time * 5); g.globalAlpha = .55 + p * .45; circ(g, -.09, .08, .055, NESTC[t]); circ(g, .09, .08, .055, NESTC[t]); g.globalAlpha = 1;
    for (const x of [-.38, .3, .02]) line(g, '#e9e0c8', .07, x, -.3, x + .1, -.56); if (hp < .67) line(g, '#120b0a', .05, -.3, .3, -.2, -.1, -.34, -.3); if (hp < .34) line(g, '#120b0a', .06, .34, .3, .2, -.1, .3, -.3, .1, -.5);
    if (hp < 1) { g.fillStyle = '#000a'; g.fillRect(-.4, -.82, .8, .09); g.fillStyle = '#c8372d'; g.fillRect(-.4, -.82, .8 * hp, .09); }
  }
  function door(g) { rr(g, '#3a2417', -.5, -.75, 1, 1.25, .04); for (let i = 0; i < 4; i++) rr(g, i % 2 ? '#7a4a2a' : '#8b5733', -.46 + i * .235, -.7, .215, 1.16, .03); for (const y of [-.55, .22]) rr(g, '#5e666b', -.5, y, 1, .1, .02); circ(g, 0, -.08, .13, '#f0b43c'); rr(g, DARK, -.025, -.12, .05, .13, .01); }
  function shot(g, k) { // vers la droite
    if (k === 0) { rr(g, '#aab4b8', .02, -.14, .16, .28, .03); line(g, '#7a4a2a', .06, -.2, 0, .05, 0); }
    if (k === 1) { line(g, '#eef4f6', .09, -.25, 0, .2, 0); poly(g, '#eef4f6', .16, -.08, .34, 0, .16, .08); }
    if (k === 2) { circ(g, 0, 0, .2, '#7fe0d055'); circ(g, 0, 0, .13, '#7fe0d0'); circ(g, .02, 0, .06, '#fff'); }
    if (k === 3) { line(g, '#c79a5b', .045, -.3, 0, .2, 0); poly(g, '#eef4f6', .16, -.06, .32, 0, .16, .06); }
    if (k === 4) { circ(g, 0, 0, .2, '#ff8b3c55'); circ(g, 0, 0, .13, '#ff7a2c'); circ(g, 0, 0, .06, '#ffe9a8'); }
  }
  window.Art = { hero, mons, items, nest, door, shot, circ, TEAM, TAU };
})();
