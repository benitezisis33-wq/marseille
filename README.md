# Marseille — La piste

Prototype de jeu d’exploration urbaine en 3D avec Three.js. La ville comprend un réseau de rues, des immeubles et commerces, de la circulation, des passants, plusieurs ambiances lumineuses, une mini-carte et des destinations rapides. Les photos de Marseille fournies pour le projet sont intégrées aux panoramas des quatre quartiers et missions.

## Jouer

Depuis ce dossier, lance `python3 -m http.server 8000`, puis ouvre `http://localhost:8000` dans un navigateur récent. Three.js est chargé depuis jsDelivr : une connexion Internet est nécessaire.

## Commandes

- Z/S ou flèches haut/bas : avancer ou reculer
- Q/D ou flèches gauche/droite : tourner en voiture, se déplacer latéralement à pied
- 1–4 : marche, voiture, vélo, vol libre
- E : monter dans la voiture ou en sortir
- Espace / Maj : monter ou descendre en vol libre ; espace saute à pied
- V : changer la caméra ; glisser la souris pour regarder ; molette pour zoomer
- M : ouvrir la carte ; cliquer sur le plan pour se téléporter
- P / Échap : pause ; H : masquer l’interface

Les marqueurs dorés terminent les missions. Les indices rapportent 25 points et chaque mission accomplie rapporte 100 points.
