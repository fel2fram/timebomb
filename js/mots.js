// Codes de partie faciles à dicter : deux mots français sans accent, par exemple « renard-citron ».
// Mots.code() en tire un ; Mots.lire(texte) comprend majuscules, espaces, accents, mots collés et une petite faute.
(root => {
  const L = `abricot agneau ananas armoire artichaut avion avocat baguette balcon baleine ballon banane bateau bison bonbon bonnet bouchon bougie boussole bouton brioche brouette cabane cactus camion canard caramel carnaval carotte cartable casquette castor cerise chapeau chaton chaussette cheval chocolat cigogne citron citrouille clavier cochon colibri confiture coquelicot cornichon coussin crapaud cravate crayon crevette crocodile cuisine dauphin dentiste dindon domino dragon drapeau escargot fanfare fantôme farine faucon fenouil flamant flocon fourchette fourmi framboise fromage galette gaufre girafe girouette glacier gorille goudron grenouille griffon guitare hamster haricot hibou homard horloge igloo jambon jardin jongleur jument kangourou kiwi koala lampion lapin lavande licorne limace lion loutre lucarne lundi lune lutin machine magicien maison mammouth mandarine manteau marmite marmotte marron melon menthe meringue miroir moineau montagne moulin mouton moustache moutarde muguet navet noisette nougat nuage olive orage orange oreiller otarie ourson palmier panda pantalon papaye papillon parapluie parasol pastèque patate patin pelican pendule perroquet phoque piano pigeon pingouin pirate piscine pistache planche poireau poisson poivron pommier poulpe prune puma pyjama quiche radeau radis raisin renard requin rideau robinet robot roulotte ruban sablier salade sandale sanglier sapin sardine saumon savon serpent sirop soleil sorbet souris tabouret tambour tapis tartine taupe taureau tigre toboggan tomate torchon tortue toucan toupie tournesol tracteur trampoline trompette tulipe turban vache valise vanille velours violon volcan wagon yaourt zigzag`.split(' ').filter(m => /^[a-z]+$/.test(m));
  const K = new Set(L), pick = () => L[crypto.getRandomValues(new Uint32Array(1))[0] % L.length];
  const code = () => { const a = pick(); let b = a; while (b === a) b = pick(); return a + '-' + b; };
  const proche = (a, b) => { // au plus une lettre en trop, en moins, changée, ou deux lettres inversées
    if (Math.abs(a.length - b.length) > 1) return false; let i = 0, j = 0; while (i < a.length && a[i] === b[i]) i++; while (j < a.length - i && j < b.length - i && a.at(-1 - j) === b.at(-1 - j)) j++;
    const x = a.slice(i, a.length - j), y = b.slice(i, b.length - j); return x.length <= 1 && y.length <= 1 || x.length === 2 && x === y[1] + y[0];
  };
  const mot = m => { if (K.has(m)) return m; const P = m.length > 3 ? L.filter(w => proche(m, w)) : []; return P.length === 1 ? P[0] : ''; };
  const lire = t => {
    try { t = decodeURIComponent(t); } catch { }
    const M = t.replace(/^#/, '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
    if (M.length === 2) { const a = mot(M[0]), b = mot(M[1]); return a && b ? a + '-' + b : ''; }
    if (M.length !== 1) return ''; const s = M[0]; for (let i = 3; i < s.length - 2; i++) if (K.has(s.slice(0, i)) && K.has(s.slice(i))) return s.slice(0, i) + '-' + s.slice(i);
    return /^[a-z0-9]{6}$/.test(s) ? s : ''; // anciens liens à six signes
  };
  root.Mots = { code, lire, L };
})(typeof window !== 'undefined' ? window : globalThis);
