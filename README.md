# Chez Marcel · Commande à table par QR code

- **Front-end** : React (Vite) dans `client/`
- **Back-end** : Node.js + Express + Socket.io dans `server/`
- **Base de données** : MongoDB (Mongoose)

## Démarrer

```
npm install
npm run dev
```

Puis ouvrez http://localhost:5173

- Client : http://localhost:5173/t/12 (comme si vous scanniez le QR de la table 12)
- Personnel : http://localhost:5173/staff

Comptes de démo (mot de passe `motdepasse`) : `cuisine@chezmarcel.fr`, `salle@chezmarcel.fr`, `gerant@chezmarcel.fr`.

## MongoDB

- Avec `MONGODB_URI` (ex. `mongodb://127.0.0.1:27017/restaurant` ou Atlas), l'application utilise cette base.
- Sans variable, elle essaie un MongoDB local sur le port 27017.
- Sinon, elle démarre une base MongoDB embarquée dont les données restent dans `server/data/db`.

## Variables d'environnement (`server/.env`, facultatif)

`MONGODB_URI`, `JWT_SECRET` (à changer en production), `PORT` (4000), `PUBLIC_URL` (adresse publique encodée dans les QR codes), `TABLE_COUNT` (28).

## Tests et production

```
npm test           # tests de l'API (base temporaire)
npm run build      # compile l'interface
npm start          # le serveur sert aussi l'interface compilée sur http://localhost:4000
```
