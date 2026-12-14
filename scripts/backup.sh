#!/bin/sh
# Sauvegarde quotidienne de la base (à lancer par cron sur le serveur) :
#   0 3 * * * cd /chemin/du/projet && ./scripts/backup.sh
# Restauration : docker compose exec -T mongo mongorestore --archive --gzip --drop < sauvegardes/cigusta-AAAA-MM-JJ.gz
set -e
mkdir -p sauvegardes
docker compose exec -T mongo mongodump --db cigusta --archive --gzip > "sauvegardes/cigusta-$(date +%F).gz"
find sauvegardes -name 'cigusta-*.gz' -mtime +30 -delete
echo "Sauvegarde faite : sauvegardes/cigusta-$(date +%F).gz"
