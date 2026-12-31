#!/bin/sh
# Imprime la versión del release que corresponde a HEAD, o nada si ese código ya se publicó.
# PROXIMA_VERSION (vX.Y.Z) fija el número si es mayor que la última versión.
set -eu

es_version() { printf '%s\n' "$1" | grep -Eqx 'v(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)'; }

proxima="${PROXIMA_VERSION:-}"
# grep valida línea por línea, así que aparte se exige que haya una sola.
if [ -n "$proxima" ] && { ! es_version "$proxima" || [ "$(printf '%s\n' "$proxima" | wc -l)" -ne 1 ]; }; then
  echo "PROXIMA_VERSION debe tener la forma vX.Y.Z y es '$proxima'" >&2
  exit 1
fi

ultima=$(git tag --list | grep -Ex 'v[0-9]+\.[0-9]+\.[0-9]+' | sort -V | tail -n 1 || true)

if [ -n "$ultima" ] && git merge-base --is-ancestor HEAD "$ultima"; then
  exit 0
fi

if [ -n "$proxima" ] && [ "$proxima" != "$ultima" ] &&
  [ "$(printf '%s\n%s\n' "$ultima" "$proxima" | sort -V | tail -n 1)" = "$proxima" ]; then
  version=$proxima
else
  version=$(npx --yes git-cliff@2.14.2 --bumped-version)
fi

if ! es_version "$version" || [ "$version" = "$ultima" ]; then
  echo "No se pudo calcular la versión siguiente a '$ultima': '$version'" >&2
  exit 1
fi
printf '%s\n' "$version"
