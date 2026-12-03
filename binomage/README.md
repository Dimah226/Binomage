# Binomage (version 100 % locale)

Jeu de cartes à retourner qui attribue un parrain/une marraine. Plus de Firebase :
ton PC sert le site **et** la base de données (SQLite, fichier `data/binomage.db`).

## Lancer

```bash
./lancer.sh        # ou double-clic sur Binomage.desktop
```

Le script installe, construit le site et crée des parrains de test au premier lancement,
puis ouvre `http://localhost:3001`. Les autres appareils du même Wi-Fi/réseau jouent via
`http://<ip-du-pc>:3001` (l'adresse est affichée au lancement).

## Admin

Page `/auth`. Par défaut : `admin@binomage.local` / `admin`.
Pour changer : `ADMIN_EMAIL=... ADMIN_PASSWORD=... ./lancer.sh`.

## Parrains

La table `parrains` contient `Id` (numéro 1..N, consécutifs), `codeI` (classe d'icône boxicons),
`Nom_Prenoms`, `Contact`, `Chambre`, `sexe` (H/F), `classe` (Eco/Math). Photos : `public/images/<Id>.jpg`
(sinon `image.jpg`). Pour mettre les vrais parrains, édite `server/seed.js`, supprime `data/` et relance
`npm run seed`.

## Organisation du code

- `server/` : API Express, base SQLite (`db.js`), données de test (`seed.js`)
- `src/api.js` : appels à l'API ; `src/utils/` : session, mélange, répartition des parrains
- `src/component/` : une page par composant (Role, PlayerName, Choose, Game, Auth, Admin)

## Développement

```bash
npm run dev     # serveur API (3001) + React avec rechargement à chaud (3000)
npm run local   # build + serveur de production
npm test        # tests unitaires (répartition des parrains)
```
Prérequis : Node 22.5+ (utilise `node:sqlite`).
