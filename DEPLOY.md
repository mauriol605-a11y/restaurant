# Mise en ligne de Ci Gusta (commande à table)

## Ce qu'il vous faut
- Un petit serveur (VPS) Linux avec Docker (≈ 5 à 10 €/mois suffisent) — ou un hébergeur d'applications Node.js.
- Un nom de domaine (ex. `commande.cigusta.bj`) pointé vers l'adresse IP du serveur.

## Étapes
1. Copiez le projet sur le serveur, puis `cp .env.example .env` et remplissez-le :
   - `JWT_SECRET` : générez-le avec `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"`.
   - `SUPERADMIN_EMAIL` / `SUPERADMIN_PASSWORD` : le premier compte (changez le mot de passe ensuite).
   - `PUBLIC_URL` : l'adresse `https://…` finale.
2. Dans `Caddyfile`, remplacez le domaine d'exemple par le vôtre.
3. `docker compose up -d --build` : le site démarre avec HTTPS automatique.
4. Connectez-vous sur `https://votre-domaine/staff`, créez les comptes cuisine / salle / gérant (menu « Comptes »).
5. Dans « QR codes des tables », vérifiez que l'adresse est la bonne, puis imprimez. **Chaque QR contient le code de sa table ; le code est aussi imprimé dessous.**
6. Dans « La carte », remplacez les photos d'illustration par les vraies photos de Ci Gusta.
7. Supprimez les commandes de test (voir plus bas) avant l'ouverture.

## Sauvegardes (indispensable)
`./scripts/backup.sh` crée une sauvegarde compressée dans `sauvegardes/`. Programmez-la chaque nuit avec `cron` (commande en tête du script) et copiez-la régulièrement hors du serveur. La restauration est décrite dans le script.

## Sécurité — ce qui est déjà en place
- Le serveur **refuse de démarrer** en production sans `JWT_SECRET` solide.
- Code de table obligatoire pour commander ou appeler un serveur ; essais limités.
- Limites de débit sur la connexion, les commandes, les appels et les annulations.
- Téléphones des clients jamais renvoyés au public, effacés après `RETENTION_DAYS` jours.
- En-têtes de sécurité (CSP, HSTS), corps de requête limités.
- Comptes du personnel : verrouillage 15 min après 5 échecs (déblocage par le super admin), mot de passe de 10 caractères minimum, changement de mot de passe par chacun (« Mon mot de passe »).
- Sessions révocables : désactiver un compte, changer son mot de passe ou son rôle coupe aussitôt ses connexions, y compris les écrans en direct.
- Journal des actions (connexions, échecs, annulations, encaissements, carte, comptes), conservé 180 jours, jamais de mot de passe dedans.
- Dépendances vérifiées avec `npm audit` : aucune faille connue au moment de la livraison. Relancez `npm audit` avant chaque mise à jour.

## Sécurité — limites connues
- Les limites de débit sont en mémoire : valables pour un seul serveur.
- La session du personnel est conservée dans le navigateur (12 h). Pour des postes partagés, utilisez « Quitter » en fin de service.
- Pas de double authentification.
- Le code de table reste lisible sur la table : renouvelez-le (page « QR codes ») en cas d'abus.

## Avant l'ouverture : check-list
- [ ] HTTPS actif, adresse publique dans les QR
- [ ] Comptes du personnel créés, mot de passe super admin changé
- [ ] Vraies photos et prix à jour
- [ ] Coordonnées de Ci Gusta confirmées (téléphone, adresse, horaires)
- [ ] Autorisation d'utiliser le logo et la charte graphique
- [ ] Texte « Vos informations » (`/confidentialite`) relu par le restaurant
- [ ] Sauvegarde nocturne programmée et restauration testée une fois
- [ ] Essai réel : un client scanne, commande, la cuisine reçoit, la salle encaisse

## Effacer les commandes de test
```
docker compose exec mongo mongosh cigusta --eval "db.orders.deleteMany({}); db.calls.deleteMany({}); db.counters.updateOne({_id:'order'},{\$set:{seq:0}})"
```

## Paiement en ligne (Mobile Money)
Aujourd'hui le personnel **enregistre** le règlement à la table (espèces, Mobile Money, carte) ; il apparaît dans les rapports. Le paiement directement depuis le téléphone du client demande un compte chez un prestataire (ex. FedaPay, KKiaPay, MTN MoMo) : à ouvrir au nom de Ci Gusta, puis à brancher.
