# Revue d'incidents

Jeu de déduction à rôles cachés (mécanique « bombe à désamorcer ») déguisé en outil de suivi d'incidents.

- Sans compte, sans serveur de jeu : les navigateurs se connectent en pair-à-pair (PeerJS / WebRTC).
- N'importe quel joueur peut héberger ; si l'hôte part, son successeur désigné reprend la partie.
- Au moins 4 postes : les postes vides sont tenus par des bots ; un arrivant reprend un poste de bot, un partant laisse le sien à un bot.
- SLA d'une minute par action, sinon la réponse automatique joue.

Une salle = le lien avec son `#code` (par défaut `#general`).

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
```

Test local avec un serveur PeerJS : `?srv=127.0.0.1:9000&fast` (et `?id=x` pour simuler plusieurs joueurs).
