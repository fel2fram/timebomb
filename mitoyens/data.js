// Mitoyens : tout ce qui se règle ou se lit. Bâtiments, permis, métiers, niveaux, textes.
export const N = 56, NN = N * N, TICK = .125, BEAT = 5, MONTH = 40, YEAR = 480, TERM = 1920, NIGHT = 360; // durées en pas de 1/8 s : un mois = 5 s, un an = 1 min, un mandat = 4 min

// zones, par niveau (0 : terrain encore vide). 4 et 5 occupent 2 × 2 cases, nées de la fusion de quatre niveaux 3
export const Z = {
  R: { pop: [0, 4, 10, 24, 160, 400], job: [0, 0, 0, 0, 0, 0], pay: [0, 2, 4, 8, 44, 112], use: [0, 1, 2, 4, 16, 34], pol: [0, 0, 0, 0, 0, 0] },
  C: { pop: [0, 0, 0, 0, 0, 0], job: [0, 3, 7, 16, 100, 240], pay: [0, 3, 6, 12, 66, 165], use: [0, 1, 3, 6, 26, 54], pol: [0, 0, 0, 0, 0, 0] },
  I: { pop: [0, 0, 0, 0, 0, 0], job: [0, 5, 11, 22, 130, 260], pay: [0, 4, 7, 12, 64, 150], use: [0, 2, 4, 8, 32, 62], pol: [0, 5, 7, 9, 15, 4] },
};
export const NEED = [0, 0, 28, 46, 60, 76], CITY = [0, 1, 1, 3, 4, 6]; // attrait et niveau de ville requis pour atteindre chaque niveau

// g : famille (E énergie, S service, P parc, X permis spécial, W grand projet) ; w : côté ; c : prix plancher, u : prix en nombre de terrains ; lv : niveau de ville ; r : portée
export const KD = {
  R: { n: 'Logements', z: 1, w: 1, c: 12, lv: 1, d: 'Les gens s’y installent. Ils aiment les parcs, l’eau et les services, et fuient la fumée.' },
  C: { n: 'Commerces', z: 1, w: 1, c: 20, lv: 1, d: 'Vivent des habitants d’à côté, à qui qu’ils soient.' },
  I: { n: 'Usines', z: 1, w: 1, c: 20, lv: 1, d: 'Beaucoup d’emplois, et de la fumée. Plus fortes en groupe.' },
  wind: { n: 'Éolienne', g: 'E', w: 1, c: 60, u: 2.6, lv: 1, pow: 14, d: 'Produit plus en hauteur. Zéro fumée.' },
  coal: { n: 'Centrale à charbon', g: 'E', w: 2, c: 260, u: 6, lv: 2, pow: 130, pol: 14, pr: 6, d: 'Beaucoup de courant, beaucoup de fumée.' },
  sun: { n: 'Champ solaire', g: 'E', w: 2, c: 900, u: 8, lv: 4, pow: 170, d: 'Propre, mais il prend de la place.' },
  nuke: { n: 'Centrale nucléaire', g: 'E', w: 3, c: 9000, u: 26, lv: 6, pow: 1500, d: 'De quoi éclairer une métropole.' },
  sq: { n: 'Square', g: 'P', w: 1, c: 20, u: 1.1, lv: 1, park: 10, r: 2, d: 'Rend les alentours plus agréables.' },
  gard: { n: 'Grand jardin', g: 'P', w: 2, c: 140, u: 4, lv: 3, park: 17, r: 4, d: 'Un vrai parc, qui profite à tout un quartier.' },
  fire: { n: 'Caserne', g: 'S', w: 1, c: 110, u: 3.5, lv: 2, srv: 'fire', r: 7, d: 'Éteint les feux du quartier toute seule.' },
  school: { n: 'École', g: 'S', w: 2, c: 300, u: 5.5, lv: 3, srv: 'school', r: 7, d: 'Indispensable pour attirer des familles aisées.' },
  police: { n: 'Commissariat', g: 'S', w: 1, c: 600, u: 6.5, lv: 4, srv: 'police', r: 8, d: 'Un quartier sûr vaut plus cher.' },
  bus: { n: 'Station de métro', g: 'S', w: 1, c: 1200, u: 7, lv: 5, srv: 'bus', r: 6, d: 'Amène du monde, surtout aux commerces.' },
  hosp: { n: 'Hôpital', g: 'S', w: 2, c: 3000, u: 11, lv: 6, srv: 'hosp', r: 10, d: 'Les tours d’habitation en réclament un.' },
  market: { n: 'Marché couvert', g: 'X', w: 1, d: 'Les commerces qui le touchent rapportent le double.' },
  fair: { n: 'Fête foraine', g: 'X', w: 2, r: 6, d: 'Gagne sa vie avec les habitants autour. Bruyante de tout près.' },
  scrub: { n: 'Purificateur', g: 'X', w: 1, r: 4, d: 'Avale la fumée autour de lui, et facture chaque usine.' },
  kiosk: { n: 'Kiosque à musique', g: 'X', w: 1, park: 15, r: 3, d: 'Un petit parc qui vaut un grand.' },
  light: { n: 'Phare', g: 'X', w: 1, park: 12, r: 5, shore: 1, d: 'Au bord de l’eau. Tout le monde veut le voir de sa fenêtre.' },
  casino: { n: 'Casino', g: 'X', w: 2, r: 4, d: 'Rapporte gros, mais les voisins font la tête.' },
  marina: { n: 'Port de plaisance', g: 'X', w: 2, park: 15, r: 5, shore: 1, d: 'Au bord de l’eau. Attire habitants et clients.' },
  museum: { n: 'Musée', g: 'X', w: 2, r: 5, d: 'Tes commerces alentour rapportent +40 %.' },
  glass: { n: 'Serre tropicale', g: 'X', w: 2, park: 26, r: 5, use: 14, d: 'Un parc géant sous verre. Consomme du courant.' },
  gare: { n: 'Gare', g: 'X', w: 2, srv: 'bus', r: 9, d: 'Un métro longue portée. Tes usines alentour : +40 %.' },
  castle: { n: 'Château', g: 'X', w: 2, park: 20, r: 6, d: 'Tes logements alentour rapportent +40 %.' },
  tv: { n: 'Tour télé', g: 'X', w: 1, d: 'Tous tes commerces rapportent +25 %, où qu’ils soient.' },
  stade: { n: 'Grand stade', g: 'W', w: 3, lv: 5, mo: 14, d: 'Tous les commerces de la ville : +15 %.' },
  aero: { n: 'Aéroport', g: 'W', w: 3, lv: 6, mo: 18, d: 'Toutes les usines de la ville : +20 %, et bien plus d’emplois.' },
  tour: { n: 'Grande Tour', g: 'W', w: 2, lv: 7, mo: 22, d: 'Tous les logements de la ville : +15 %, et la fierté.' },
  rocket: { n: 'Fusée municipale', g: 'W', w: 3, lv: 8, mo: 30, d: 'Le rêve fou du conseil municipal. Lancez-la et la ville entre dans l’Histoire.' },
  hall: { n: 'Mairie', g: 'M', w: 2, d: 'Tout ce qui est relié à elle par la route est en ville.' },
};
export const SRV = ['fire', 'school', 'police', 'bus', 'hosp'], WON = ['stade', 'aero', 'tour', 'rocket'];
export const LVN = ['', 'Hameau', 'Village', 'Bourg', 'Petite ville', 'Ville', 'Grande ville', 'Métropole', 'Mégapole'];
export const GOAL = [0, 0, 90, 300, 850, 1900, 3700, 6800, 11500, 32000], LIM = [9, 9, 11, 14, 17, 20, 23, 26, 28], INF = [1, 1, 1.2, 1.55, 2.1, 3, 4.4, 6.4, 9, 9];
export const SEA = [{ n: 'Printemps', d: 'tout pousse plus vite' }, { n: 'Été', d: 'les commerces font le plein, les feux aussi' }, { n: 'Automne', d: 'les usines tournent à fond, gare aux tempêtes' }, { n: 'Hiver', d: 'le chauffage tire sur le courant' }];

export const JOBS = [
  { k: 'prom', n: 'Promoteur', d: 'Tes logements rapportent +25 %.' }, { k: 'com', n: 'Commerçant', d: 'Tes commerces rapportent +25 %.' }, { k: 'ind', n: 'Industriel', d: 'Tes usines rapportent +30 %.' },
  { k: 'elec', n: 'Électricien', d: 'Tes centrales coûtent 30 % de moins et produisent 30 % de plus.' }, { k: 'pays', n: 'Paysagiste', d: 'Tes parcs coûtent moitié prix et rapportent le triple.' }, { k: 'adj', n: 'Adjoint au maire', d: 'Tes services coûtent 35 % de moins et rapportent +60 %.' },
];

// permis : t = rareté (0 courant, 1 rare, 2 en or) ; b = bâtiment offert, à poser où on veut ; x = nombre d'exemplaires possibles
export const CARDS = [
  { k: 'loyR', t: 0, x: 3, n: 'Digicodes', d: 'Tes logements rapportent +20 %.' }, { k: 'loyC', t: 0, x: 3, n: 'Vitrines neuves', d: 'Tes commerces rapportent +20 %.' }, { k: 'loyI', t: 0, x: 3, n: 'Trois-huit', d: 'Tes usines rapportent +25 %.' },
  { k: 'elec', t: 0, x: 2, n: 'Turbines gonflées', d: 'Tes centrales produisent +35 %.' }, { k: 'lot', t: 0, x: 2, n: 'Ami du notaire', d: 'Tes terrains coûtent 25 % de moins.' }, { k: 'fast', t: 0, x: 2, n: 'Chantiers express', d: 'Tes terrains poussent 60 % plus vite.' },
  { k: 'bub', t: 0, x: 2, n: 'Pourboires', d: 'Tes bulles valent double.' }, { k: 'park', t: 0, x: 2, n: 'Main verte', d: 'Tes parcs portent une case plus loin et coûtent 30 % de moins.' }, { k: 'srv', t: 0, x: 2, n: 'Délégation', d: 'Tes services rapportent le double.' },
  { k: 'ins', t: 0, x: 1, n: 'Tous risques', d: 'Ce qui brûle ou s’écroule chez toi t’est remboursé deux fois son prix.' }, { k: 'mit', t: 0, x: 2, n: 'Bons voisins', d: 'Tes bonus de mitoyenneté sont doublés.' },
  { k: 'b:market', t: 0, x: 3, b: 'market' }, { k: 'b:fair', t: 0, x: 2, b: 'fair' }, { k: 'b:scrub', t: 0, x: 2, b: 'scrub' }, { k: 'b:kiosk', t: 0, x: 3, b: 'kiosk' }, { k: 'b:light', t: 0, x: 1, b: 'light' },
  { k: 'terr', t: 1, x: 1, n: 'Terrasses', d: 'Tes commerces collés à un parc rapportent +60 %.' }, { k: 'filt', t: 1, x: 1, n: 'Filtres', d: 'Tes usines et tes centrales fument moitié moins.' }, { k: 'haus', t: 1, x: 2, n: 'Façades classées', d: 'Tes immeubles de niveau 3 rapportent +45 %.' },
  { k: 'gold', t: 1, x: 2, n: 'Architecte de génie', d: 'Trois fois plus de chances de créer un bâtiment en or.' }, { k: 'int', t: 1, x: 1, n: 'Livret municipal', d: 'Ton argent te rapporte 2 % par mois.' }, { k: 'noct', t: 1, x: 1, n: 'Noctambules', d: 'La nuit, tes commerces rapportent le triple.' },
  { k: 'view', t: 1, x: 1, n: 'Vue sur l’eau', d: 'Tes bâtiments à deux pas de l’eau rapportent +50 %.' }, { k: 'chain', t: 1, x: 1, n: 'Galerie marchande', d: '+12 % par commerce à toi collé à un autre.' }, { k: 'roof', t: 1, x: 1, n: 'Toits verts', d: 'Tes immeubles de niveau 3 et plus embellissent leurs voisins.' },
  { k: 'b:casino', t: 1, x: 2, b: 'casino' }, { k: 'b:marina', t: 1, x: 1, b: 'marina' }, { k: 'b:museum', t: 1, x: 2, b: 'museum' }, { k: 'b:glass', t: 1, x: 2, b: 'glass' }, { k: 'b:gare', t: 1, x: 1, b: 'gare' },
  { k: 'age', t: 2, x: 2, n: 'Âge d’or', d: 'Tout ce que tu possèdes rapporte +35 %.' }, { k: 'sky', t: 2, x: 1, n: 'Ligne d’horizon', d: 'Chacune de tes tours ajoute +3 % à tous tes revenus.' }, { k: 'big', t: 2, x: 1, n: 'Permis de dépasser', d: 'Tes fusions sautent un étage : elles naissent au niveau 5.' },
  { k: 'free', t: 2, x: 9, n: 'Grand lotissement', d: 'Tes 24 prochains terrains sont gratuits.' }, { k: 'mida', t: 2, x: 9, n: 'Doigt d’or', d: 'Tes trois meilleurs bâtiments deviennent des bâtiments en or.' }, { k: 'b:castle', t: 2, x: 1, b: 'castle' }, { k: 'b:tv', t: 2, x: 1, b: 'tv' },
];
export const TIER = ['Permis', 'Permis rare', 'Permis en or'];

const pickn = (a, n) => a[((n % a.length) + a.length) % a.length];
export const CITIES = ['Sainte-Façade', 'Bourg-Mitoyen', 'Villeneuve-la-Cloison', 'Pierre-sur-Taille', 'Parpaing-sur-Mer', 'Mur-en-Commun', 'Saint-Palier', 'Montcharge', 'Gravats-les-Bains', 'Les Trois-Paliers', 'Vieux-Carrelage', 'Saint-Digicode', 'Balcon-sur-Cour', 'La Chape', 'Tuile-la-Romaine', 'Grenier-Haut', 'Porte-à-Faux', 'Crépi-le-Neuf', 'Sainte-Gouttière', 'Mansarde-en-Brie'];
const NM = {
  R: ['Villa Mon Repos', 'Résidence Les Tilleuls', 'Villa Ça Me Suffit', 'Résidence Le Vis-à-Vis', 'Les Terrasses du Parking', 'Villa Sam Plaît', 'Le Clos des Voisins', 'Résidence Belle Prise', 'Le Domaine du Local à Vélos', 'Les Balcons du Rond-Point', 'Résidence Les Géraniums', 'Le Hameau de la Sonnette'],
  C: ['Coiffure Diminu’tif', 'Boulangerie Croûte que Croûte', 'Fleuriste Le Pot Commun', 'Quincaillerie Le Clou du Spectacle', 'Coiffure Imagin’hair', 'Poissonnerie La Dernière Arête', 'Fromagerie Affinités', 'Librairie La Page Cornée', 'Café du Coin de la Rue', 'Pressing Un Pli Pour Tous', 'Opticien Vu d’Ici', 'Chausseur À Côté de ses Pompes'],
  I: ['Établissements Boulon et fils', 'Fonderie Trempette', 'Conserverie du Plateau', 'Usine de demi-ronds', 'Manufacture de bouchons', 'Ateliers Grincheux', 'Fabrique de tiroirs', 'Compagnie du Trou de Gruyère', 'Usine à gaz', 'Filature du Cheveu', 'Tôlerie Tôle ondulée', 'Fabrique de poignées'],
};
export const nameOf = b => NM[b.k] ? pickn(NM[b.k], b.id * 7 + b.x * 3 + b.y) : KD[b.k].n;
export const NEWS = [
  'Un habitant retrouve ses clés dans sa poche', 'Le conseil municipal vote à l’unanimité la fin du conseil municipal', 'Trottinette aperçue sur un trottoir : la mairie dément', 'Le rond-point fêtera ses dix ans de tours', 'Sondage : 8 voisins sur 10 entendent le neuvième',
  'La fontaine municipale coule encore', 'Un pigeon élu employé du mois', 'Travaux de la rue Haute : fin prévue après le début', 'Le concours du plus beau balcon vire au drame', 'Météo : du temps, par endroits', 'Un banc public devient privé pendant une heure', 'Perdu chat roux, très content de l’être',
  'La boulangerie augmente la baguette de deux centimètres', 'Le maire inaugure des ciseaux', 'Les platanes réclament de l’ombre', 'Un ascenseur en panne redescend dans l’estime générale', 'La fanfare répète, les habitants déménagent', 'Record battu : trois jours sans record', 'Une place de parking trouvée du premier coup', 'La piscine municipale prend l’eau',
];
export const PRO = { pop: ['Accueillir', 'nouveaux habitants'], job: ['Créer', 'emplois'], sat: ['Finir avec', '% de satisfaits'], big: ['Faire pousser', 'immeubles de niveau 3 ou plus'], inc: ['Ajouter', '€ de revenus par mois à la ville'], mit: ['Créer', 'murs mitoyens entre joueurs'] };
