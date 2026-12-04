<h1 align="center">Binomage</h1>

<p align="center"><strong>Le jeu de la soirée de parrainage ISE-Prépas</strong></p>

<p align="center">
  Un téléphone pour jouer, un écran pour animer et une finale pour découvrir les binômes.
</p>

<p align="center">
  <a href="#lancer-binomage">Lancer la partie</a> ·
  <a href="#préparer-la-soirée">Préparer la soirée</a> ·
  <a href="#jouer">Jouer</a> ·
  <a href="#développement">Développement</a>
</p>

![Accueil Binomage avec l’affiche Double Jeu et les cartes Jouer et Animer](docs/images/accueil.png)

## Lancer Binomage

Installe **Node.js 22.13 ou plus** avec npm. Ouvre le terminal dans le dossier qui contient `package.json`. [Télécharger Node.js](https://nodejs.org/en/download)

| Pour jouer | Commande | Adresse des joueurs |
| --- | --- | --- |
| **En ligne, avec une adresse fixe** | Double-clique sur `lancer-en-ligne.bat` sous Windows | Le lien zrok réservé, ou un lien Cloudflare temporaire si zrok échoue |
| **En ligne, avec une adresse temporaire** | `.\lancer-en-ligne.bat -Cloudflare` sous Windows | Le lien `trycloudflare.com` affiché au lancement |
| **Sur le même réseau Wi-Fi** | `npm ci`, puis `npm run local` | `http://ADRESSE-IP-DU-PC:3001` |

### Jouer depuis Internet

**Sur un nouveau PC Windows**, ouvre le dossier `binomage` et double-clique sur `lancer-en-ligne.bat`. Le lanceur démarre avec zrok par défaut. Il réutilise `zrok2.exe` s’il est déjà disponible. Sinon, il télécharge la [version officielle de zrok pour Windows x64](https://github.com/openziti/zrok/releases/tag/v2.0.11), vérifie son empreinte et installe l’exécutable dans `tools/`.

Au premier lancement sur ce PC, connecte-toi à la [console zrok](https://myzrok.io/). Dans l’assistant, copie le jeton d’activation ou la commande `zrok2 enable …` entière. Reviens au terminal et appuie sur **Entrée**. Le lanceur lit le presse-papiers sans afficher le jeton. Le même compte permet de reprendre le nom réservé `binomage-ise`. Utilise `-ZrokName ton-nom` pour choisir un autre nom. Selon le compte, les joueurs peuvent voir **Visit Share** avant d’arriver sur Binomage.

Saisis **C** puis **Entrée** pour passer à Cloudflare. Le lanceur tente aussi Cloudflare automatiquement si zrok échoue, après trois essais possibles pour le jeton. Partage alors le lien temporaire `trycloudflare.com` affiché par le lanceur. Tu peux lancer Cloudflare directement avec `.\lancer-en-ligne.bat -Cloudflare` dans PowerShell.

Si `binomage-ise` est déjà utilisé par un partage actif, le lanceur ferme cet ancien partage, attend que zrok libère le nom, puis relance avec le même lien fixe. Il ne coupe pas le serveur local associé à une ancienne fenêtre de lancement : ferme cette fenêtre avec `Ctrl+C` si elle tourne encore.

Le mode Cloudflare télécharge automatiquement `cloudflared` s’il manque. C’est pratique pour un essai. Garde la régie sur l’adresse locale affichée par le lanceur pour recevoir les mises à jour en direct. [Limites de Cloudflare Quick Tunnels](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/)

Le lanceur demande un mot de passe administrateur d’au moins huit caractères. L’adresse de connexion par défaut est `admin@binomage.local`. Partage le **lien joueurs** ou le QR code et laisse le PC allumé avec la fenêtre du lanceur ouverte. **Ctrl+C** arrête le serveur et le tunnel.

### Jouer sur le réseau local

```sh
npm ci
npm run local
```

Ouvre [l’accueil sur ce PC](http://localhost:3001), puis **Animer** pour accéder à la régie. Les téléphones ouvrent l’adresse IP du PC sur le même réseau. Sur Linux, tu peux aussi utiliser `bash lancer.sh`, qui installe et compile au besoin.

Pour un essai local, utilise `admin@binomage.local` avec le mot de passe `admin`. Les variables `ADMIN_EMAIL`, `ADMIN_PASSWORD` et `PORT` permettent de personnaliser le lancement. Les lanceurs ajoutent des parrains fictifs au premier démarrage si la base est absente. Avec `npm run local`, utilise `npm run seed` sur une base de démonstration si tu veux ces exemples.

## Préparer la soirée

1. Ouvre **Animer → Parrains & photos**.
2. Importe un CSV ou colle les lignes d’un tableur. Le nom, le sexe (`H` ou `F`) et la classe (`Eco` ou `Math`) sont requis. Le contact et la chambre sont facultatifs.
3. Ajoute les portraits individuellement ou en lot, puis vérifie à qui chaque photo est associée.
4. Retourne à la régie, sélectionne le jeu de la soirée et ouvre la salle ou les inscriptions.

```csv
Nom;Contact;Chambre;Sexe;Classe
Camille Exemple;;;F;Eco
Sacha Exemple;;;H;Math
```

> Fais l’import avant la soirée. **Remplacer toute la liste** efface aussi les photos, les résultats et les salles Double Jeu existantes.

## Jouer

### Double Jeu · Un téléphone par joueur

| La salle à projeter | Le plateau sur téléphone |
| :---: | :---: |
| <img src="docs/images/salle.png" alt="Salle d’attente avec QR code, code de salle et joueurs inscrits" width="620"> | <img src="docs/images/partie-mobile.png" alt="Plateau Double Jeu sur téléphone avec douze cartes et le compte à rebours du vote" width="210"> |

Les captures montrent une salle de démonstration.

1. Dans **Animer → Ouvrir les salles Double Jeu**, choisis **Nouvelle salle** et projette le QR code.
2. Les filleuls entrent leur prénom, choisissent leur classe et leur avatar. Lance la partie à partir de deux inscrits, avec au moins un parrain disponible dans chaque classe représentée.
3. L’application compose les tables automatiquement, par classe. À chaque coup, cherchez la jumelle de la carte révélée en votant sur vos téléphones. Les paires et les pouvoirs permettent de gagner un bonus, de geler un adversaire ou de mélanger le plateau.
4. Quand les tables ont terminé, clique **Lancer la révélation**. Les binômes s’ouvrent un à un et la régie permet d’exporter la liste en CSV.

### Jeu classique · Un téléphone par groupe

Chaque groupe inscrit **4 à 6 joueurs** de la même classe, puis attend le départ donné par la régie. Les joueurs retournent les cartes ensemble sur le même téléphone pour révéler leurs binômes.

<p align="center">
  <img src="docs/images/jeu-classique.png" alt="Plateau du Jeu classique sur téléphone, avec une carte retournée et l’ordre de passage des quatre joueurs" width="280">
</p>

## Données et dépannage

| Situation | Où regarder |
| --- | --- |
| Les téléphones restent sur l’accueil | Vérifie le jeu sélectionné dans **Animer**. En Double Jeu, partage le QR code d’une salle ouverte. |
| Le lien ne répond plus | Garde le PC et le lanceur allumés. En Wi-Fi, vérifie le réseau et l’autorisation du pare-feu pour Node.js. |
| Le lanceur affiche une erreur | Ouvre le dossier de journaux indiqué dans `data/lanceur/`. |
| Tu veux sauvegarder ou déplacer une soirée | Arrête Binomage, puis copie le dossier `data/` complet. Il contient la base SQLite et les photos. Si `DATA_DIR` est défini, copie le dossier qu’il désigne. |

## Développement

```sh
npm ci
npm test
npm run dev
```

`npm test` exécute les tests des deux moteurs de jeu. `npm run dev` lance React sur le port 3000 et l’API sur le port 3001. Pour vérifier la version compilée, utilise `npm run build`, puis `npm run server`.

| Dossier | Contenu |
| --- | --- |
| `src/` | Interface React, plateau et régie |
| `server/` | API Express, moteurs de jeu et stockage SQLite |
| `public/` | Ressources statiques du navigateur |
| `docs/images/` | Captures d’écran du README |
| `data/` et `tools/` | Données et outils locaux, ignorés par Git |
