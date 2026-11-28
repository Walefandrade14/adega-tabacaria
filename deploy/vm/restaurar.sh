#!/usr/bin/env bash
set -euo pipefail

if [ "$(id -u)" -ne 0 ]; then
  exec sudo bash "$0" "$@"
fi

DESTINO="${BACKUP_DIR:-/var/backups/loudfeliz}"
banco="${1:-$(ls -1t "$DESTINO"/banco-*.sql.gz 2>/dev/null | head -n 1)}"
fotos="${2:-$(ls -1t "$DESTINO"/fotos-*.tar.gz 2>/dev/null | head -n 1)}"
if [ -z "$banco" ] || [ ! -f "$banco" ]; then
  echo "Nenhum backup do banco encontrado. Uso: sudo bash deploy/vm/restaurar.sh <banco-*.sql.gz> [fotos-*.tar.gz]" >&2
  exit 1
fi
banco="$(realpath "$banco")"
if [ -n "$fotos" ]; then
  fotos="$(realpath "$fotos")"
fi
cd "$(dirname "$0")"
gzip -t "$banco"

if [ "${CONFIRMAR:-}" != "sim" ]; then
  read -r -p "Isto substitui o banco atual por $(basename "$banco"). Digite sim para continuar: " resposta
  [ "$resposta" = "sim" ] || { echo "Cancelado."; exit 1; }
fi

echo "==> Restaurando o banco"
zcat "$banco" | docker compose exec -T db sh -c 'exec mysql -uroot -p"$MYSQL_ROOT_PASSWORD" adega_tabacaria'

if [ -n "$fotos" ] && [ -f "$fotos" ]; then
  echo "==> Restaurando as fotos"
  gzip -t "$fotos"
  zcat "$fotos" | docker compose cp - api:/data
  docker compose exec -T -u root api chown -R app:app /data/uploads
fi

docker compose restart api >/dev/null
for _ in $(seq 1 60); do
  if docker compose exec -T web wget -qO- http://api:8080/actuator/health 2>/dev/null | grep -q UP; then
    echo "Restaurado: $(basename "$banco")${fotos:+ e $(basename "$fotos")}"
    exit 0
  fi
  sleep 3
done
echo "A API não voltou depois da restauração. Veja: sudo docker compose -f $(pwd)/docker-compose.yml logs api" >&2
exit 1
