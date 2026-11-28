#!/usr/bin/env bash
set -euo pipefail

if [ "$(id -u)" -ne 0 ]; then
  exec sudo bash "$0" "$@"
fi

cd "$(dirname "$0")"
DESTINO="${BACKUP_DIR:-/var/backups/loudfeliz}"
DIAS="${BACKUP_DIAS:-14}"
agora="$(date +%Y-%m-%d_%H%M%S)"

mkdir -p "$DESTINO"
chmod 700 "$DESTINO"

banco="$DESTINO/banco-$agora.sql.gz"
docker compose exec -T db sh -c 'exec mysqldump -uroot -p"$MYSQL_ROOT_PASSWORD" --single-transaction --routines --triggers --no-tablespaces adega_tabacaria' \
  | gzip -9 > "$banco.parcial"
gzip -t "$banco.parcial"
zcat "$banco.parcial" | tail -n 1 | grep -q "Dump completed"
mv "$banco.parcial" "$banco"

fotos="$DESTINO/fotos-$agora.tar.gz"
docker compose cp api:/data/uploads - | gzip -9 > "$fotos.parcial"
gzip -t "$fotos.parcial"
mv "$fotos.parcial" "$fotos"

chmod 600 "$banco" "$fotos"
find "$DESTINO" -maxdepth 1 -type f \( -name 'banco-*.sql.gz' -o -name 'fotos-*.tar.gz' \) -mtime +"$DIAS" -delete
find "$DESTINO" -maxdepth 1 -type f -name '*.parcial' -delete

echo "$(date '+%F %T') backup ok: $(basename "$banco") ($(du -h "$banco" | cut -f1)), $(basename "$fotos") ($(du -h "$fotos" | cut -f1))"
