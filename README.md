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
