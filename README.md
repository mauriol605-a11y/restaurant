# tablo · Commande à table par QR code (démo : Casa Demo, Cotonou)

- **Front-end** : React (Vite) dans `client/`
- **Back-end** : Node.js + Express + Socket.io dans `server/`
- **Base de données** : MongoDB (Mongoose) · prix en FCFA

## Démarrer

```
npm install
npm run dev
```

Ouvrez http://localhost:5173

## Parcours

- **Client** : il scanne le QR avec l'appareil photo de son téléphone, ce qui ouvre le site sur la page `/` : il y saisit son numéro de table, son nom et son téléphone, puis arrive sur la carte → panier → envoi → **Mon espace** (suivi en direct, appel serveur, addition). Un QR par table (`/t/N`, table déjà remplie) ou un QR unique (accueil) fonctionnent.
- **Personnel** : lien séparé `/staff` (non affiché côté client). Un seul formulaire e-mail + mot de passe : le poste n'est pas choisi, il découle du compte.
  - **Super admin** → `/staff/admin` : crée, désactive, supprime les comptes (cuisine, salle, gérant) et réinitialise les mots de passe.
  - **Gérant** : tableau de bord + accès à la cuisine, à la salle, à la carte et aux QR codes.
  - **Cuisine** et **Salle** : leur poste uniquement.

## Compte super admin

Au premier démarrage, le compte `superadmin@tablo.bj` est créé et son mot de passe est affiché **une seule fois** dans les logs du serveur (`SUPER ADMIN CRÉÉ`). Pour en générer un nouveau :

```
npm run superadmin:reset
```

Variables possibles : `SUPERADMIN_EMAIL`, `SUPERADMIN_PASSWORD`.

## QR codes

Dans l'espace gérant (`/staff/gerant/qr`), saisissez l'adresse publique du site : les 28 QR codes sont générés et imprimables. En ligne de commande : `npm run qr -- https://votre-domaine.bj`.

## MongoDB

- `MONGODB_URI` (local ou Atlas) si défini ; sinon MongoDB local sur 27017 ; sinon base embarquée dans `server/data/db`.

## Variables (`server/.env`, facultatif)

`MONGODB_URI`, `JWT_SECRET` (à changer en production), `PORT` (4000), `PUBLIC_URL`, `TABLE_COUNT` (28), `SUPERADMIN_EMAIL`, `SUPERADMIN_PASSWORD`.

## Tests et production

```
npm test
npm run build
npm start
```
