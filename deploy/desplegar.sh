#!/usr/bin/env bash
# Se instala como /usr/local/sbin/gestion-vuelos.
#   gestion-vuelos desplegar <dev|qa|prod>   descarga la imagen del entorno y la levanta
#   gestion-vuelos restaurar <dev|qa|prod>   BORRA los datos del entorno y vuelve a la semilla
# La clave SSH de cada entorno solo puede ejecutar su "desplegar" (ver docs/despliegue.md).
set -Eeuo pipefail

accion="${1:-}"
entorno="${2:-}"

case "$accion" in desplegar | restaurar) ;; *) echo "Uso: $0 desplegar|restaurar dev|qa|prod" >&2; exit 2 ;; esac
case "$entorno" in dev | qa | prod) ;; *) echo "Entorno inválido: '$entorno'" >&2; exit 2 ;; esac

cd "${GESTION_VUELOS_DIR:-/opt/gestion-vuelos}/$entorno"

# Evita desplegar en una carpeta con el .env de otro entorno.
grep -qx "ENTORNO=$entorno" .env || { echo "El .env de $PWD no es de $entorno" >&2; exit 1; }

exec 9>".bloqueo"
flock -w 120 9 || { echo "Hay otra operación en curso en $entorno" >&2; exit 1; }

if [[ "$accion" == desplegar ]]; then
  docker compose pull --quiet
else
  docker compose stop
  # Si la restauración falla, la base anterior queda intacta y la aplicación vuelve a levantarse.
  trap 'docker compose up -d' ERR
  docker compose run --rm --no-deps app node src/db/restaurar.ts
  trap - ERR
fi

docker compose up -d --wait --wait-timeout 90
docker compose ps
