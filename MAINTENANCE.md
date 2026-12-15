# Maintenance et support — Casa Demo

Ce document décrit **qui fait quoi** après la livraison. Les points entre crochets sont à compléter et à signer entre le restaurant et le prestataire : le code ne peut pas les décider à votre place.

## 1. Qui répond en cas de panne
| Niveau | Exemple | Qui | Délai de prise en charge visé |
|---|---|---|---|
| Critique | Site inaccessible, impossible de commander | [Prestataire : nom, téléphone] | [2 h, 7j/7 aux heures d'ouverture] |
| Important | Une fonction ne marche plus (encaissement, impression…) | [Prestataire] | [1 jour ouvré] |
| Mineur | Texte, couleur, demande d'amélioration | [Prestataire] | [5 jours ouvrés] |

Le restaurant désigne **un responsable** [nom] qui prévient le support et connaît le mot de passe du super admin.

## 2. Détection automatique
- Moniteur sur `/api/health` (UptimeRobot, Better Stack…) : alerte e-mail/SMS à [responsable] dès que le site ou la base ne répond plus.
- `ALERT_WEBHOOK_URL` : un message Slack/Discord à chaque erreur serveur ou échec de sauvegarde.
- Super admin : Journal des actions → « Erreurs du site » (erreurs serveur et navigateurs des 30 derniers jours).

## 3. Sauvegardes
- Automatiques chaque jour, 30 jours conservés, **chiffrées** avec `BACKUP_PASSPHRASE` ; chaque sauvegarde est restaurée dans une base temporaire pour vérification.
- **Copie hors du serveur** au moins chaque semaine ([qui, où]). Restauration d'essai complète **tous les 3 mois** : `node server/src/backup.js verify <fichier>`.
- Restauration réelle : `docker compose stop app`, puis `docker compose run --rm app node server/src/backup.js restore <fichier> --replace`, puis `docker compose start app`.

## 4. Mises à jour des dépendances (procédure)
1. **Automatique** : Dependabot ouvre chaque semaine des demandes de mise à jour ; l'intégration continue (GitHub Actions) lance tests, tests d'interface, build et `npm audit`.
2. **Chaque mois** (ou tout de suite pour une faille « haute/critique ») :
   1. Relire et fusionner les demandes Dependabot dont **tous les tests passent**.
   2. Sur une copie de test (`docker compose -f docker-compose.yml up` avec une autre base) : faire une commande complète (client → salle → cuisine → encaissement).
   3. Sauvegarde manuelle : `docker compose exec app node server/src/backup.js backup`.
   4. Déployer : `git pull && docker compose build && docker compose up -d`.
   5. Vérifier `/api/health`, une commande de test, puis l'annuler.
3. **Retour arrière** : `git checkout <version précédente> && docker compose build && docker compose up -d` ; si les données sont touchées, restaurer la sauvegarde de la veille.
4. **Chaque année** : mise à jour de la version majeure de Node.js, de MongoDB et du système du serveur ; renouvellement des codes de table ; revue des comptes du personnel (supprimer les départs).

## 5. Ce qui est inclus / hors contrat (à confirmer)
- Inclus : [correction des défauts, mises à jour de sécurité, restauration après incident, 2 h de formation par an…].
- Hors contrat : [nouvelles fonctions, changement de carte graphique, matériel (tablettes, imprimantes), abonnement hébergement, domaine…].
- Durée / préavis de résiliation : [..]. Propriété du code et des données : [..]. Accès aux comptes (hébergeur, domaine) : toujours au nom du **restaurant**.

## 6. Formation
Un guide intégré (« Aide et guides », par poste) et une fiche imprimable. Prévoir 1 h pour la salle, 30 min pour la cuisine, 1 h pour le gérant, avec la carte test : voir la liste de contrôle dans DEPLOY.md.
