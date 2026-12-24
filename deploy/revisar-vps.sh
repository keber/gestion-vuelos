#!/usr/bin/env bash
# Revisión previa del VPS. Solo lee: no instala, crea ni modifica nada.
# No muestra variables de entorno, claves ni contenido de archivos .env.
titulo() { printf '\n== %s\n' "$1"; }

titulo "Sistema"
( . /etc/os-release; echo "$PRETTY_NAME, $(uname -m), $(nproc) CPU" )
free -h
df -h / /var/lib/docker /opt 2>/dev/null
titulo "Herramientas"
docker --version
docker compose version
ee --version 2>/dev/null | head -1
titulo "Contenedores"
docker ps -a --format 'table {{.Names}}\t{{.Status}}\t{{.Ports}}'
docker stats --no-stream --format 'table {{.Name}}\t{{.MemUsage}}\t{{.CPUPerc}}'
titulo "Sitios y redes"
ee site list 2>/dev/null
docker network ls --format '{{.Name}}\t{{.Driver}}'
titulo "Puertos en escucha"
ss -Hltn | awk '{print $4}' | sort -u
titulo "Restos de gestion-vuelos (lo normal es que no haya)"
ls -ld /opt/gestion-vuelos /usr/local/sbin/gestion-vuelos /etc/sudoers.d/gestion-vuelos 2>/dev/null
getent passwd deploy-gv
exit 0
