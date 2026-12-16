# Mise en ligne de Casa Demo (commande à table)

## Ce qu'il vous faut
- Un petit serveur (VPS) Linux avec Docker (≈ 5 à 10 €/mois suffisent) — ou un hébergeur d'applications Node.js.
- Un nom de domaine (ex. `commande.casademo.example`) pointé vers l'adresse IP du serveur.

## Étapes
1. Copiez le projet sur le serveur, puis `cp .env.example .env` et remplissez-le :
   - `JWT_SECRET` : générez-le avec `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"`.
   - `SUPERADMIN_EMAIL` / `SUPERADMIN_PASSWORD` : le premier compte (changez le mot de passe ensuite).
   - `PUBLIC_URL` : l'adresse `https://…` finale.
2. Dans `Caddyfile`, remplacez le domaine d'exemple par le vôtre.
3. `docker compose up -d --build` : le site démarre avec HTTPS automatique.
4. Connectez-vous sur `https://votre-domaine/staff`, créez les comptes cuisine / salle / gérant (menu « Comptes »).
5. Dans « QR codes des tables », vérifiez que l'adresse est la bonne, puis imprimez. **Chaque QR contient le code de sa table ; le code est aussi imprimé dessous.**
6. Dans « La carte », remplacez les photos d'illustration par les vraies photos de Casa Demo.
7. Supprimez les commandes de test (voir plus bas) avant l'ouverture.

## Un seul site pour tout le monde
Les clients et le personnel utilisent **la même adresse** et la même application (pas deux sites à relier) :
- clients : `https://votre-domaine/t/12?c=1234` (c'est ce que contient le QR de la table 12) ;
- personnel et gérant : `https://votre-domaine/staff` ; borne de pointage : `https://votre-domaine/pointage`.
Une commande envoyée par le client arrive en temps réel à l'écran de cuisine et à la salle : même serveur, même base.

## Contre la fraude au QR code
- Le QR fixe la table : le client ne peut pas la changer, il saisit seulement prénom, nom et téléphone.
- Le code à 4 chiffres est dans le QR ; un code photographié ne suffit pas seul (un client inconnu est confirmé par un serveur).
- **Contrôle de position** : dans « Présence du personnel », définissez le lieu du restaurant puis cochez « Anti-fraude clients ». Une commande passée depuis le restaurant part directement en cuisine ; position refusée ou imprécise → un serveur confirme ; à plus de 1,5 km → refusée. Cela demande le HTTPS (la localisation est bloquée sinon).
- Renouvelez les codes des tables régulièrement (« QR codes des tables ») et imprimez les QR sur des supports fixés aux tables.
- Une adresse GPS peut être falsifiée par un utilisateur averti : la confirmation par un serveur reste la vraie barrière.

## Sauvegardes (automatiques)
- Une sauvegarde **quotidienne** est faite par le site lui-même dans `sauvegardes/` (volume Docker `backups`), 30 jours conservés. À chaque sauvegarde, elle est **restaurée dans une base temporaire et comparée** : si quelque chose ne va pas, une alerte part (voir `ALERT_WEBHOOK_URL`).
- Mettez `BACKUP_PASSPHRASE` dans `.env` : les fichiers sont alors chiffrés (ils contiennent des données clients). **Gardez cette phrase ailleurs aussi : sans elle, aucune restauration.**
- Copiez régulièrement le dossier hors du serveur (ex. `docker compose cp app:/app/sauvegardes ./copie` puis vers un autre disque ou un stockage en ligne).
- Commandes manuelles : `docker compose exec app node server/src/backup.js backup`, `… verify <fichier>`, `… restore <fichier> --replace`.

## Surveillance
- Créez un moniteur gratuit (UptimeRobot, Better Stack…) sur `https://votre-domaine/api/health` : il répond 200 si le site et la base fonctionnent, 503 sinon.
- `ALERT_WEBHOOK_URL` : une adresse Slack/Discord/Mattermost reçoit un message à chaque erreur serveur ou échec de sauvegarde.
- Le super admin voit les erreurs (serveur et navigateurs) dans « Journal des actions » → « Erreurs du site ».
- Contrôle de sécurité : `node scripts/security-check.mjs https://votre-domaine` (voir SECURITY.md).

## Sécurité — ce qui est déjà en place
- Le serveur **refuse de démarrer** en production sans `JWT_SECRET` solide.
- Code de table obligatoire pour commander ou appeler un serveur ; essais limités. **Un client inconnu à la table doit être confirmé par un serveur** (écran Salle) avant que sa commande parte en cuisine.
- Limites de débit sur la connexion, les commandes, les appels et les annulations, **stockées en base** (partagées entre serveurs, conservées après redémarrage).
- Session du personnel en cookie HttpOnly/SameSite/Secure + double authentification (TOTP) activable dans « Mon compte ».
- Chaque commande a une clé secrète : un lien de suivi ne peut pas être deviné.
- Téléphones des clients jamais renvoyés au public, effacés après `RETENTION_DAYS` jours.
- En-têtes de sécurité (CSP, HSTS), corps de requête limités.
- Comptes du personnel : verrouillage 15 min après 5 échecs (déblocage par le super admin), mot de passe de 10 caractères minimum, changement de mot de passe par chacun (« Mon mot de passe »).
- Sessions révocables : désactiver un compte, changer son mot de passe ou son rôle coupe aussitôt ses connexions, y compris les écrans en direct.
- Journal des actions (connexions, échecs, annulations, encaissements, carte, comptes), conservé 180 jours, jamais de mot de passe dedans.
- Dépendances vérifiées avec `npm audit` : aucune faille connue au moment de la livraison. Relancez `npm audit` avant chaque mise à jour.

## Sécurité — limites connues
- La double authentification est **facultative** : activez-la au moins pour le gérant et le super admin.
- Le site doit être servi en HTTPS depuis un seul domaine (le cookie de session est « Secure » et « SameSite=Strict »).
- Aucun test d'intrusion externe n'a encore été fait : voir SECURITY.md.

## Avant l'ouverture : check-list
- [ ] HTTPS actif, adresse publique dans les QR
- [ ] Comptes du personnel créés, mot de passe super admin changé
- [ ] Vraies photos et prix à jour
- [ ] Coordonnées de Casa Demo confirmées (téléphone, adresse, horaires)
- [ ] Autorisation d'utiliser le logo et la charte graphique
- [ ] Texte « Vos informations » (`/confidentialite`) relu par le restaurant
- [ ] `BACKUP_PASSPHRASE` défini et conservé hors du serveur ; première sauvegarde vérifiée (message « Sauvegarde vérifiée » dans les journaux)
- [ ] Moniteur de disponibilité sur `/api/health` et `ALERT_WEBHOOK_URL` renseigné
- [ ] Double authentification activée pour le gérant et le super admin
- [ ] `node scripts/security-check.mjs https://votre-domaine` : tous les contrôles passent
- [ ] Essai réel : un client scanne, commande, la cuisine reçoit, la salle encaisse

## Effacer les commandes de test
```
docker compose exec mongo mongosh casademo --eval "db.orders.deleteMany({}); db.calls.deleteMany({}); db.counters.updateOne({_id:'order'},{\$set:{seq:0}})"
```

## Paiement en ligne (Mobile Money)
Aujourd'hui le personnel **enregistre** le règlement à la table (espèces, Mobile Money, carte) ; il apparaît dans les rapports. Le paiement directement depuis le téléphone du client demande un compte chez un prestataire (ex. FedaPay, KKiaPay, MTN MoMo) : à ouvrir au nom de Casa Demo, puis à brancher.

## Un restaurant, une installation
Cette version gère **un seul restaurant par installation** (une base, un domaine, une carte). Pour un second établissement, lancez une seconde installation (autre dossier ou serveur, autre base, autre nom de domaine) : les données des deux restaurants restent ainsi totalement séparées. Une gestion de plusieurs restaurants dans une même installation (comptes, cartes et rapports par établissement) est un chantier à part.

## Plan de salle
Gérant → « Plan de salle » : tables numérotées de 1 à 999, nom affiché, zone (Salle, Terrasse, Glacier…), places. Sans réglage, 28 tables (`TABLE_COUNT`). Après un ajout, imprimez les QR codes des nouvelles tables.

## Tests
- `npm test` : 32 tests serveur (API, droits, stock, sauvegarde…).
- `npm run test:e2e` : parcours complet dans un vrai navigateur + audit d'accessibilité automatique (WCAG AA) de toutes les pages. Localement, utilise Microsoft Edge ou Chrome installés (`PW_CHANNEL=chrome` pour Chrome).
- `node scripts/load-test.mjs` : test de charge sur un serveur de test (jamais sur le site en service).
