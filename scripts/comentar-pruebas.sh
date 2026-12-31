#!/bin/sh
# Crea o actualiza el comentario con los resultados de las pruebas. Lo usa test-report.yml.
# Uso: GH_REPO=... COMMIT=... DUENO=... RAMA=... sh scripts/comentar-pruebas.sh <resumen.md>
set -eu
marca='<!-- resultados-pruebas -->'
cuerpo=$(mktemp)
trap 'rm -f "$cuerpo"' EXIT
{ printf '%s\n' "$marca"; cat "$1"; } > "$cuerpo"

# El evento no trae el PR cuando viene de un fork, así que se busca por su rama.
# Si el PR ya tiene otro commit, su propia ejecución de CI comentará.
prs=$(gh api --method=GET "repos/$GH_REPO/pulls" -f state=open -f "head=$DUENO:$RAMA" \
  --jq '.[] | select(.head.sha == env.COMMIT) | .number')
[ -n "$prs" ] || echo "No hay un PR abierto en el commit $COMMIT."

for pr in $prs; do
  # Solo cuenta el comentario del bot: cualquiera puede copiar la marca.
  anterior=$(gh api --paginate "repos/$GH_REPO/issues/$pr/comments?per_page=100" \
    --jq '.[] | select(.user.login == "github-actions[bot]" and (.body | startswith("<!-- resultados-pruebas -->"))) | .id' |
    head -n 1)
  if [ -n "$anterior" ]; then
    gh api --method PATCH "repos/$GH_REPO/issues/comments/$anterior" -F "body=@$cuerpo" --silent
  else
    gh api --method POST "repos/$GH_REPO/issues/$pr/comments" -F "body=@$cuerpo" --silent
  fi
done
