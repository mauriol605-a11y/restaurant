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

## Pointage par reconnaissance faciale (données biométriques)

- Le navigateur calcule un **gabarit de 128 nombres** à partir de la caméra ; la photo n'est pas utilisée pour comparer et le flux vidéo n'est jamais envoyé.
- L'enregistrement du visage se fait **uniquement par le gérant, devant l'employé**, avec une case de **consentement** obligatoire. Un même visage ne peut pas être enregistré sous deux comptes.
- Le pointage demande un contrôle de présence réelle (2 clignements ou un mouvement de tête) : il dissuade la photo ou l'écran, mais n'arrête pas une vidéo rejouée. La borne doit rester à un endroit surveillé.
- Une petite vignette (112 px) est gardée comme preuve pendant `FACE_PHOTO_DAYS` jours (30 par défaut) puis effacée automatiquement ; les heures restent.
- Effacement à tout moment : bouton « Effacer » sur la page Présence (aussi supprimé avec le compte). Les refus de pointage sont inscrits au journal.
- Réglages : `FACE_THRESHOLD`, `FACE_MARGIN`, `FACE_STRICT`, `FACE_REQUIRED`, `FACE_PHOTO_DAYS` (voir `.env.example`).
- La caméra exige **HTTPS** (sauf `localhost`). À déclarer à l'autorité de protection des données avant la mise en service réelle.
