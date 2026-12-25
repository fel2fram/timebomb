# Revue d'incidents

Jeu de déduction à rôles cachés (mécanique « bombe à désamorcer ») déguisé en outil de suivi d'incidents.

- Sans compte, sans serveur de jeu : les navigateurs se connectent en pair-à-pair (PeerJS / WebRTC).
- N'importe quel joueur peut héberger ; si l'hôte part, son successeur désigné reprend la partie.
- Au moins 4 postes : les postes vides sont tenus par des bots ; un arrivant reprend un poste de bot, un partant laisse le sien à un bot.
- SLA d'une minute par action, sinon la réponse automatique joue.

Une salle = le lien avec son `#code` (par défaut `#general`).

## Réseaux d'entreprise (VPN)

Par défaut le jeu passe par PeerJS (WebSocket + WebRTC). Si un réseau bloque ces deux-là, créez un fichier `config.js` à la racine :

```js
window.ABLY_KEY = 'xxxx.yyyy:zzzz';
```

Le jeu passe alors par Ably (HTTPS, avec repli automatique en requêtes HTTP si les WebSocket sont bloqués). Clé conseillée : capacités Publish, Subscribe, Presence sur `rinc:*`. Tout le monde utilise la même page, donc le même transport. `?p2p` force PeerJS.

## Lexique

| Jeu | Interface |
|---|---|
| Sherlock / Moriarty | Équipe Fiabilité / Équipe Chaos |
| Câble de désamorçage | Correctif |
| Câble neutre | Sans impact |
| Bombe | P0 |
| Pince | Relecteur |
| Manche | Sprint |
| Annonce | Stand-up |

## Tests

```
node test/game.test.mjs   # règles, bots, invariants
node test/net.test.mjs    # réseau simulé : départs, gel de l'hôte, passation, fusion
TRANSPORT=ably node test/net.test.mjs   # mêmes scénarios via l'adaptateur Ably
```

Test local avec un serveur PeerJS : `?srv=127.0.0.1:9000&fast` (et `?id=x` pour simuler plusieurs joueurs).

## Rosée (`rosee/`)

Jeu coopératif en temps réel, de 1 à 8 : https://fel2fram.github.io/timebomb/rosee/

- Monde ouvert : une mare de cinq régions, quatre bourgeons à réveiller, puis le Tardigrade du Nid. Après la victoire, la mare repart en plus difficile.
- Huit organes à poser sur huit emplacements autour de la rosace : la position change l'effet.
- En vert, les proies à ta taille, à avaler directement. En sombre, le danger. Le fil entre deux alliées récolte et entaille.
- `sim.js` : règles ; `net.js` : salle (PeerJS, puis Ably si le réseau bloque le P2P) ; `game.js` : commandes et affichage.
- L'hôte simule. S'il part, une autre personne reprend la partie en cours avec les organes de chacun.
- Tests : `node test/rosee.test.mjs`. En local : `?p2p&srv=127.0.0.1:9000&debug` (et `&id=x` pour simuler plusieurs joueurs).

## Mitoyens (`mitoyens/`)

Ville à bâtir à plusieurs, de 1 à 4 : https://fel2fram.github.io/timebomb/mitoyens/

- Une seule ville, chacun ses loyers : un bâtiment ne paie que celui qui l'a créé. Deux propriétaires dont les murs se touchent gagnent plus tous les deux.
- Toutes les quatre minutes, un vote juge la promesse choisie ensemble. L'opposition se durcit quand tout va bien et se calme quand la ville peine.
- `data.js` : contenus et réglages ; `sim.js` : moteur, huit pas par seconde ; `bot.js` : associés robots ; `art.js` : tous les dessins, faits par le code ; `view.js` : affichage WebGL ; `net.js` : salle (PeerJS, puis Ably si le réseau bloque le P2P) ; `audio.js` : bruitages et musique ; `game.js` : commandes et fenêtres.
- L'hôte simule et envoie les changements. S'il part, un invité peut continuer la ville. Chacun en garde une copie dans son navigateur.
- Tests : `node test/mitoyens.test.mjs` (environ une minute). En local : `?test` expose `window.T`, `?p2p` et `?nop2p` forcent le transport.

## Affamés (`affames/`)

Donjon en compétition, de 1 à 10 joueurs, neuf étages jusqu'au trésor du Roi affamé : https://fel2fram.github.io/timebomb/affames/

- Tous les héros partagent le même cadre. Chacun garde ce qu'il ramasse. Un héros laissé sans commande 5 s suit le groupe et ne bloque plus personne.
- Si tout le monde tombe, on recommence l'étage en cours, avec l'or et les bonus du début de l'étage. Chaque essai est un peu plus clément.
- L'hôte lance la partie depuis le salon ; on peut arriver ou revenir en route avec le même lien.
- Étage 1 sans règle, étages 2 à 4 avec une règle, étages 5 à 8 avec deux, étage 9 : le casse. Les huit règles passent dans chaque partie.
- `sim.js` : cartes, monstres, pièges, combat ; `regles.js` : règles d'étage, armes, murs fissurés, objet maudit, remise des prix ; `art.js` : dessins ; `game.js` : affichage, commandes, réseau.
- `bestiaire.js` : dessins des créatures (les aliments du garde-manger) et du mobilier. Leurs réglages sont dans `BEASTS` et les plans de salles dans `PLANS`, en haut de `sim.js`.
- Sauvegarde : chaque joueur garde le début de l'étage dans son navigateur ; n'importe lequel peut relancer la partie avec le même code.
- Tests : `node test/affames.test.mjs`.

## Codes de partie

Les liens finissent par deux mots français faciles à dicter, par exemple `#renard-citron` (`js/mots.js`). Majuscules, espace à la place du tiret, mots collés et petite faute de frappe sont acceptés ; les anciens liens à six signes marchent toujours.
