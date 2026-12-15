# Sécurité — Casa Demo (commande à table)

## Mesures en place
| Risque | Solution |
|---|---|
| Fausses commandes à distance | Code de table (4 chiffres) **+ confirmation par un serveur** pour tout client inconnu à la table ; limites de débit |
| Vol de session du personnel | Cookie `HttpOnly` + `SameSite=Strict` + `Secure` (jamais lisible par le JavaScript de la page), en-tête anti-CSRF, session de 12 h révocable |
| Compte compromis | Double authentification (application d'authentification) activable par chacun ; verrouillage après 5 échecs ; mot de passe de 10 caractères minimum |
| Abus / force brute | Limites de débit **stockées en base**, partagées entre serveurs, conservées après redémarrage |
| Accès aux commandes d'un autre client | Clé secrète par commande (liens non devinables) ; téléphone jamais renvoyé |
| Perte de données | Sauvegarde quotidienne automatique, chiffrée si `BACKUP_PASSPHRASE`, **restauration vérifiée à chaque sauvegarde** |
| Panne ou bug non vus | `/api/health` (à brancher sur UptimeRobot), journal des erreurs, alerte par webhook |
| Failles de dépendances | `npm audit` en intégration continue chaque semaine, Dependabot |
| Traçabilité | Journal des actions du personnel (180 jours) |

## Contrôle externe (à faire une fois le site en ligne)
1. Lancez `node scripts/security-check.mjs https://votre-domaine` : contrôles automatiques (en-têtes, accès refusés, blocage des abus).
2. Faites un scan gratuit **OWASP ZAP « baseline »** sur le site de test, ou le test en ligne Mozilla Observatory / SSL Labs pour le HTTPS.
3. Pour une validation officielle : un test d'intrusion par un prestataire indépendant (à demander avant le lancement public).

## Signaler une faille
Écrivez au responsable du site (adresse à renseigner) avec les étapes pour reproduire. Ne testez pas sur les données réelles des clients.
