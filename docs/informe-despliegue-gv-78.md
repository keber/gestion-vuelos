# Backend base y despliegue automatizado de Gestión de Vuelos

- **Tarea:** [GV-78](https://tpruebaqa.atlassian.net/browse/GV-78), en estado Hecho
- **Repositorio:** [keber/gestion-vuelos](https://github.com/keber/gestion-vuelos)
- **Fecha:** 24 de diciembre de 2026

## Resumen ejecutivo

Gestión de Vuelos está publicado en tres entornos con HTTPS y se actualiza solo: al integrar un cambio en una rama, GitHub Actions lo valida, lo despliega en el VPS y comprueba que la versión nueva responda.

| Entorno | Rama | Sitio | Estado |
| --- | --- | --- | --- |
| Desarrollo | `develop` | `<DOMINIO_DEV>` | Publicado |
| QA | `qa` | `<DOMINIO_QA>` | Publicado |
| Producción | `main` | `<DOMINIO_PROD>` | Publicado; cada despliegue requiere aprobación manual |

- **Qué se gana:** el equipo puede probar cada cambio en un sitio real a los pocos minutos de integrarlo, y nada llega a producción sin pasar por desarrollo y QA.
- **Qué existe hoy:** la web y una base de backend con SQLite. La web todavía usa datos de ejemplo, porque la API solo expone un punto de verificación (`/api/health`).
- **Limitación principal:** un cambio en la estructura de la base obliga a restaurar los datos semilla de cada entorno, porque no hay migraciones automáticas.

## Detalle técnico

### Marcadores

Los datos del servidor se reemplazaron por marcadores. Hay que sustituirlos antes de ejecutar cualquier comando.

| Marcador | Significado |
| --- | --- |
| `<HOST_VPS>`, `<PUERTO_SSH>` | Dirección y puerto SSH del servidor |
| `<USUARIO_DEPLOY>` | Usuario del VPS que ejecuta los despliegues |
| `<DOMINIO_DEV>`, `<DOMINIO_QA>`, `<DOMINIO_PROD>` | Dominio de cada entorno |
| `<CLAVE_PUBLICA_DEV>`, `<CLAVE_PUBLICA_QA>`, `<CLAVE_PUBLICA_PROD>` | Contenido de cada archivo `.pub` |
| `<ORGANIZACION_HCP>`, `<WORKSPACE_HCP>` | Ubicación del estado de Terraform |

### Arquitectura

```text
Navegador ── HTTPS ──> proxy de EasyEngine ──> nginx del sitio ──> contenedor gestion-vuelos-<entorno>
                                                                   ├── /       frontend compilado
                                                                   ├── /api    API Fastify
                                                                   └── /data   SQLite en un volumen propio
```

Cada entorno es un contenedor que sirve la web y la API en el mismo dominio, por lo que no hace falta configurar CORS. El contenedor no publica puertos: nginx lo alcanza por la red Docker del sitio. Tiene un límite de 256 MB de memoria; en la prueba local usó unos 37 MB en reposo.

### Decisiones

Se tomó como referencia el despliegue de unicornt-store: EasyEngine, Docker Compose, claves SSH limitadas a un comando y un entorno por rama. Estas son las decisiones propias de este proyecto:

| Decisión | Motivo |
| --- | --- |
| Fastify con TypeScript | Mismo lenguaje que el frontend y bajo consumo de memoria en un VPS compartido |
| SQLite incluido en Node.js (`node:sqlite`) | Evita una dependencia nativa; la imagen usa Node.js 24 |
| Una sola imagen para web y API | Un dominio y un despliegue por entorno |
| Imágenes en GitHub Container Registry | No requiere credenciales de Docker Hub |
| Huella del servidor guardada como secreto | El despliegue no confía en la que presente el servidor en cada conexión |
| Verificación por commit | El despliegue termina bien solo si el dominio responde con la versión recién publicada |

### Backend

- **`GET /api/health`** consulta la base y devuelve el estado, el entorno, el commit publicado y la versión del esquema.
- **Creación de la base:** se arma con `schema.sql` y `seed.sql` la primera vez y se conserva entre despliegues.
- **Control de versión:** la aplicación no arranca con una base de otra versión de esquema.
- **Contraseña de administrador:** `seed.sql` es público, así que producción no arranca sin una contraseña propia, guardada solo en el servidor. En desarrollo y QA es opcional.

### Flujo de despliegue

1. Se integra un PR en `develop`, `qa` o `main`.
2. Se ejecutan las validaciones de Terraform, frontend y backend.
3. Se construye la imagen y se publica con el commit como etiqueta.
4. En producción, la ejecución espera aprobación manual.
5. GitHub Actions entra por SSH. El servidor descarga la imagen y levanta el contenedor.
6. Se comprueba `/api/health` por HTTPS.

Las promociones respetan el flujo `develop → qa → main`, verificado por el workflow existente. La variable `ENTORNOS_ACTIVOS` define qué entornos se despliegan.

### Seguridad

- Cada entorno tiene su propia clave SSH, que en el servidor solo puede ejecutar su despliegue.
- Los entornos de GitHub aceptan solo su rama, de modo que otra rama no puede leer su clave.
- Los secretos están en GitHub Actions o en el servidor, nunca en el repositorio.
- El contenedor se ejecuta con un usuario sin privilegios.

### Configuración realizada

| Lugar | Configuración |
| --- | --- |
| Cloudflare | Un registro A por dominio, en modo DNS only |
| VPS | Tres sitios de EasyEngine con certificado, carpetas en `/opt/gestion-vuelos/`, script `gestion-vuelos` y usuario `<USUARIO_DEPLOY>` |
| GitHub | Entornos `dev`, `qa` y `prod`; secretos `DEPLOY_HOST`, `DEPLOY_PORT`, `DEPLOY_USER`, `DEPLOY_KNOWN_HOSTS` y `DEPLOY_SSH_KEY` |
| Terraform | Entornos definidos en `infra/github`, con el estado en HCP Terraform |

### Archivos principales

| Ruta | Contenido |
| --- | --- |
| `backend/` | API, acceso a la base y pruebas |
| `Dockerfile` | Imagen con la web y la API |
| `.github/workflows/deploy.yml` | Publicación y despliegue |
| `.github/workflows/ci.yml` | Validaciones, con el nuevo trabajo de backend |
| `deploy/` | Compose, script del servidor, nginx y revisión previa del VPS |
| `docs/despliegue.md` | Guía de preparación y operación |

### Comandos en el equipo local

Son los comandos usados en la puesta en marcha, ordenados por tema. Primero se preparó desarrollo y después QA y producción.

**Claves SSH**, una por entorno:

```sh
for e in dev qa prod; do
  ssh-keygen -t ed25519 -N "" -C gestion-vuelos-$e -f ~/.ssh/gestion-vuelos-$e
done
cat ~/.ssh/gestion-vuelos-*.pub
```

**DNS**, tras crear los registros A en Cloudflare:

```sh
dig +short <DOMINIO_DEV> <DOMINIO_QA> <DOMINIO_PROD>
```

**Entornos de GitHub con Terraform.** El estado se guarda en `<ORGANIZACION_HCP>/<WORKSPACE_HCP>`. El plan esperado era de 6 recursos nuevos, sin cambios ni eliminaciones:

```sh
cd infra/github
terraform init
terraform plan -out=gv78.tfplan
terraform apply gv78.tfplan && rm gv78.tfplan
```

**Secretos y variable de GitHub Actions:**

```sh
R=keber/gestion-vuelos
gh secret set DEPLOY_HOST -R $R --body <HOST_VPS>
gh secret set DEPLOY_PORT -R $R --body <PUERTO_SSH>
gh secret set DEPLOY_USER -R $R --body <USUARIO_DEPLOY>
ssh-keygen -F <HOST_VPS> | grep -v '^#' | gh secret set DEPLOY_KNOWN_HOSTS -R $R
for e in dev qa prod; do
  gh secret set DEPLOY_SSH_KEY -R $R --env $e < ~/.ssh/gestion-vuelos-$e
done

# Primero solo "dev"; al preparar los otros entornos, los tres
gh variable set ENTORNOS_ACTIVOS -R $R --body "dev qa prod"
```

**Comprobaciones.** Antes del primer despliegue, cada sitio debía responder 502 y cada clave, llegar hasta el error de imagen no disponible. `prod` debía mostrar `required_reviewers`:

```sh
for d in <DOMINIO_DEV> <DOMINIO_QA> <DOMINIO_PROD>; do curl -sI https://$d | head -1; done
for e in dev qa prod; do
  ssh -i ~/.ssh/gestion-vuelos-$e -o IdentitiesOnly=yes -p <PUERTO_SSH> <USUARIO_DEPLOY>@<HOST_VPS>
done

gh secret list -R $R && gh secret list -R $R --env dev && gh variable list -R $R
gh api repos/$R/environments \
  --jq '.environments[] | [.name, ([.protection_rules[].type] | join(","))] | @tsv'
```

**Pruebas del proyecto:**

```sh
cd backend
npm ci
npm run format:check
npm run typecheck
npm test
python3 ../tests/db/verificar_modelo.py
```

### Comandos en el VPS

**Revisión previa**, de solo lectura:

```sh
curl -fsSL https://raw.githubusercontent.com/keber/gestion-vuelos/main/deploy/revisar-vps.sh | sudo bash
```

El resto se ejecutó como administrador, con `sudo -i`.

**Sitios con certificado:**

```sh
ee site create <DOMINIO_DEV> --type=html --ssl=le
ee site create <DOMINIO_QA> --type=html --ssl=le
ee site create <DOMINIO_PROD> --type=html --ssl=le
```

**Archivos de cada entorno y script de despliegue:**

```sh
R=https://raw.githubusercontent.com/keber/gestion-vuelos/main/deploy

preparar() {
  curl -fsSL $R/nginx/user.conf | sed "s/ENTORNO/$1/g" > /opt/easyengine/sites/$2/config/nginx/custom/user.conf
  ee site reload $2
  install -d -m 700 /opt/gestion-vuelos /opt/gestion-vuelos/$1
  curl -fsSL $R/compose.yml -o /opt/gestion-vuelos/$1/compose.yml
  curl -fsSL $R/.env.example | sed "s/^ENTORNO=.*/ENTORNO=$1/; s/^IMAGE_TAG=.*/IMAGE_TAG=$1/; s/^SITIO=.*/SITIO=$2/" > /opt/gestion-vuelos/$1/.env
  chmod 600 /opt/gestion-vuelos/$1/.env
}
preparar dev <DOMINIO_DEV>
preparar qa <DOMINIO_QA>
preparar prod <DOMINIO_PROD>

curl -fsSL $R/desplegar.sh -o /usr/local/sbin/gestion-vuelos
chmod 755 /usr/local/sbin/gestion-vuelos
```

**Contraseña de administrador de producción.** La primera línea se ejecuta sola y pide el valor sin mostrarlo:

```sh
read -rs P
```

```sh
[[ $P =~ ^[A-Za-z0-9]{10,64}$ && $P =~ [A-Z] && $P =~ [a-z] && $P =~ [0-9] ]] \
  && sed -i "s/^ADMIN_PASSWORD=.*/ADMIN_PASSWORD=$P/" /opt/gestion-vuelos/prod/.env && echo guardada || echo "no cumple: repite"
unset P
```

**Usuario de despliegue**, con una clave por entorno limitada a un solo comando:

```sh
U=<USUARIO_DEPLOY>
C=/usr/local/sbin/gestion-vuelos

useradd --create-home --shell /bin/sh $U
install -d -m 700 -o $U -g $U /home/$U/.ssh
cat > /home/$U/.ssh/authorized_keys <<EOF
restrict,command="sudo -n $C desplegar dev" <CLAVE_PUBLICA_DEV>
restrict,command="sudo -n $C desplegar qa" <CLAVE_PUBLICA_QA>
restrict,command="sudo -n $C desplegar prod" <CLAVE_PUBLICA_PROD>
EOF
chown $U:$U /home/$U/.ssh/authorized_keys
chmod 600 /home/$U/.ssh/authorized_keys

echo "$U ALL=(root) NOPASSWD: $C desplegar dev, $C desplegar qa, $C desplegar prod" > /etc/sudoers.d/gestion-vuelos
chmod 440 /etc/sudoers.d/gestion-vuelos
visudo -c
```

### Scripts y archivos de configuración

Copias de los archivos del repositorio, con los datos del servidor reemplazados por marcadores.

#### `deploy/desplegar.sh`

Despliega un entorno o restaura su semilla. Se instala como `/usr/local/sbin/gestion-vuelos`.

```bash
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
```

#### `deploy/revisar-vps.sh`

Revisa el servidor antes de instalar. Solo lee.

```bash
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
getent passwd <USUARIO_DEPLOY>
exit 0
```

#### `deploy/compose.yml`

Define el contenedor, su volumen y su red.

```yaml
# Se instala en el servidor como /opt/gestion-vuelos/<entorno>/compose.yml.
# Es igual en los tres entornos: lo que cambia está en el .env de cada carpeta.
name: gestion-vuelos-${ENTORNO:?}

services:
  app:
    image: ghcr.io/keber/gestion-vuelos:${IMAGE_TAG:?}
    container_name: gestion-vuelos-${ENTORNO}
    init: true
    restart: unless-stopped
    environment:
      ENTORNO: ${ENTORNO}
      ADMIN_PASSWORD: ${ADMIN_PASSWORD:-}
    volumes:
      - datos:/data
    # Sin puertos publicados: nginx llega por la red Docker del sitio de EasyEngine.
    networks: [sitio]
    mem_limit: 256m
    security_opt: ["no-new-privileges:true"]
    logging:
      driver: json-file
      options: { max-size: 10m, max-file: "3" }

volumes:
  datos:

networks:
  sitio:
    external: true
    name: ${SITIO:?}
```

#### `deploy/.env.example`

Plantilla de configuración de cada entorno.

```sh
# Copiar como /opt/gestion-vuelos/<entorno>/.env, con permisos 600. El archivo real nunca va al repositorio.

# dev, qa o prod
ENTORNO=dev
# Etiqueta que publica CI para este entorno. Para volver atrás: sha-<commit completo>
IMAGE_TAG=dev
# Dominio del sitio de EasyEngine, que también es el nombre de su red Docker
SITIO=<DOMINIO_DEV>
# Contraseña de admin.qa. Obligatoria en prod. Se aplica al crear o restaurar la base.
# De 10 a 64 letras y números, con mayúscula, minúscula y dígito.
ADMIN_PASSWORD=
```

#### `deploy/nginx/user.conf`

Conecta el sitio de EasyEngine con el contenedor. Incluye, comentada, la franja que indica el ambiente en desarrollo y QA.

```nginx
# Se instala en /opt/easyengine/sites/<dominio>/config/nginx/custom/user.conf
# Reemplaza ENTORNO por dev, qa o prod. Luego: ee site reload <dominio>
#
# "^~" es necesario: EasyEngine define reglas por extensión (.js, .css, .svg) que, sin él,
# buscarían los archivos del frontend en la carpeta vacía del sitio y devolverían 404.
location ^~ / {
    # Con una variable, nginx resuelve el contenedor en cada petición y no al cargar la
    # configuración: así un despliegue no deja el sitio caído.
    resolver 127.0.0.11 valid=10s ipv6=off;
    set $gestion_vuelos http://gestion-vuelos-ENTORNO:3000;
    proxy_pass $gestion_vuelos;

    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    # No usar $scheme: aquí sería el del salto interno desde el proxy de EasyEngine.
    proxy_set_header X-Forwarded-Proto $http_x_forwarded_proto;

    # Banner de ambiente: descomentar solo en dev y qa. En prod no se usa.
    # Sin compresión desde la aplicación, para que sub_filter pueda leer el HTML.
    # proxy_set_header Accept-Encoding "";
    # dev:
    # sub_filter '</body>' '<div style="position:fixed;bottom:0;left:0;right:0;z-index:9999;pointer-events:none;background:#b45309;color:#fff;text-align:center;font:600 13px sans-serif;padding:4px">Ambiente DEV</div></body>';
    # qa:
    # sub_filter '</body>' '<div style="position:fixed;bottom:0;left:0;right:0;z-index:9999;pointer-events:none;background:#0f766e;color:#fff;text-align:center;font:600 13px sans-serif;padding:4px">Ambiente QA</div></body>';
}
```

#### `Dockerfile`

Construye la imagen con la web y la API.

```dockerfile
# Una sola imagen por versión: la API sirve también el frontend compilado.
FROM node:24-slim AS web
WORKDIR /src
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM node:24-slim AS dependencias
WORKDIR /src
COPY backend/package.json backend/package-lock.json ./
RUN npm ci --omit=dev

FROM node:24-slim
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000 DB_PATH=/data/gestion-vuelos.sqlite WEB_DIR=/app/web
RUN install -d -o node -g node /data
COPY --from=dependencias /src/node_modules node_modules
COPY backend/package.json ./
COPY backend/db db
COPY backend/src src
COPY --from=web /src/dist web
USER node
VOLUME /data
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s --start-period=15s \
  CMD ["node", "-e", "fetch('http://127.0.0.1:3000/api/health').then(r => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
# Al final, para que cambiar de versión no invalide las capas anteriores.
ARG VERSION=local
ENV VERSION=$VERSION
CMD ["node", "src/server.ts"]
```

#### `.github/workflows/deploy.yml`

Valida, publica la imagen, despliega y comprueba la versión.

```yaml
# develop -> dev, qa -> qa, main -> prod. Preparación del servidor: docs/despliegue.md
name: Deploy

on:
  push:
    branches: [develop, qa, main]
  workflow_dispatch:

permissions: {}

# Los despliegues de una rama se encolan; nunca se cancela uno a medias.
concurrency:
  group: deploy-${{ github.ref }}

jobs:
  ci:
    name: CI
    uses: ./.github/workflows/ci.yml
    permissions:
      contents: read

  target:
    name: Resolve environment
    runs-on: ubuntu-latest
    timeout-minutes: 2
    outputs:
      entorno: ${{ steps.pick.outputs.entorno }}
      dominio: ${{ steps.pick.outputs.dominio }}
    steps:
      - id: pick
        shell: bash
        run: |
          case "$GITHUB_REF" in
            refs/heads/develop) entorno=dev dominio=<DOMINIO_DEV> ;;
            refs/heads/qa) entorno=qa dominio=<DOMINIO_QA> ;;
            refs/heads/main) entorno=prod dominio=<DOMINIO_PROD> ;;
            *) echo "::error::La rama $GITHUB_REF no tiene entorno"; exit 1 ;;
          esac
          echo "entorno=$entorno" >> "$GITHUB_OUTPUT"
          echo "dominio=$dominio" >> "$GITHUB_OUTPUT"

  image:
    name: Publish image
    needs: [ci, target]
    runs-on: ubuntu-latest
    timeout-minutes: 15
    permissions:
      contents: read
      packages: write
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
        with:
          persist-credentials: false
      - uses: docker/setup-buildx-action@f87e5991a6d7451dcb8d9637bfbc97413f497069 # v4.4.1
      - uses: docker/login-action@8aa5831fb8d48d8f76594c7ddde61ae58019f550 # v4.8.0
        with:
          registry: ghcr.io
          username: ${{ github.actor }}
          password: ${{ secrets.GITHUB_TOKEN }}
      # La etiqueta del entorno se mueve en "deploy", después de la aprobación.
      - uses: docker/build-push-action@c3c9e263c25d99ce0380d002d59b67737d91b0dc # v7.4.0
        with:
          context: .
          push: true
          build-args: VERSION=${{ github.sha }}
          tags: ghcr.io/${{ github.repository }}:sha-${{ github.sha }}
          labels: org.opencontainers.image.source=https://github.com/${{ github.repository }}
          cache-from: type=gha
          cache-to: type=gha,mode=max

  deploy:
    name: Deploy to ${{ needs.target.outputs.entorno }}
    needs: [target, image]
    # Lista de entornos ya preparados en el servidor, por ejemplo "dev qa".
    if: contains(vars.ENTORNOS_ACTIVOS, needs.target.outputs.entorno)
    runs-on: ubuntu-latest
    timeout-minutes: 10
    environment:
      name: ${{ needs.target.outputs.entorno }}
      url: https://${{ needs.target.outputs.dominio }}
    permissions:
      packages: write
    env:
      ENTORNO: ${{ needs.target.outputs.entorno }}
      DOMINIO: ${{ needs.target.outputs.dominio }}
    steps:
      - uses: docker/login-action@8aa5831fb8d48d8f76594c7ddde61ae58019f550 # v4.8.0
        with:
          registry: ghcr.io
          username: ${{ github.actor }}
          password: ${{ secrets.GITHUB_TOKEN }}

      - name: Point the environment tag to this version
        run: |
          docker buildx imagetools create \
            --tag "ghcr.io/$GITHUB_REPOSITORY:$ENTORNO" \
            "ghcr.io/$GITHUB_REPOSITORY:sha-$GITHUB_SHA"

      - name: Deploy over SSH
        env:
          DEPLOY_HOST: ${{ secrets.DEPLOY_HOST }}
          DEPLOY_PORT: ${{ secrets.DEPLOY_PORT }}
          DEPLOY_USER: ${{ secrets.DEPLOY_USER }}
          DEPLOY_KNOWN_HOSTS: ${{ secrets.DEPLOY_KNOWN_HOSTS }}
          DEPLOY_SSH_KEY: ${{ secrets.DEPLOY_SSH_KEY }}
        run: |
          umask 077
          mkdir -p ~/.ssh
          trap 'rm -f ~/.ssh/deploy_key' EXIT
          printf '%s\n' "$DEPLOY_SSH_KEY" > ~/.ssh/deploy_key
          printf '%s\n' "$DEPLOY_KNOWN_HOSTS" > ~/.ssh/known_hosts
          # El servidor ignora este texto: la clave solo puede desplegar su propio entorno.
          ssh -i ~/.ssh/deploy_key -p "$DEPLOY_PORT" \
            -o BatchMode=yes -o IdentitiesOnly=yes -o StrictHostKeyChecking=yes \
            "$DEPLOY_USER@$DEPLOY_HOST" "desplegar $ENTORNO $GITHUB_SHA"

      - name: Check the published version
        run: |
          for intento in $(seq 1 12); do
            salud=$(curl -sS --max-time 10 "https://$DOMINIO/api/health" || true)
            if jq -e --arg v "$GITHUB_SHA" --arg e "$ENTORNO" \
              '.estado == "ok" and .version == $v and .entorno == $e' <<<"$salud" >/dev/null 2>&1; then
              echo "Publicado: $salud"
              exit 0
            fi
            echo "Intento $intento: ${salud:0:200}"
            sleep 5
          done
          echo "::error::https://$DOMINIO/api/health no responde con la versión $GITHUB_SHA"
          exit 1
```

### Verificación

| Entorno | PR | Ejecución | Commit |
| --- | --- | --- | --- |
| Desarrollo | [#12](https://github.com/keber/gestion-vuelos/pull/12) | [Correcta, 2 min 35 s](https://github.com/keber/gestion-vuelos/actions/runs/51495856424) | `2cb6f50` |
| QA | [#13](https://github.com/keber/gestion-vuelos/pull/13) | [Correcta, 3 min 5 s](https://github.com/keber/gestion-vuelos/actions/runs/51610790200) | `09359dd` |
| Producción | [#14](https://github.com/keber/gestion-vuelos/pull/14) | [Correcta, 3 min 5 s](https://github.com/keber/gestion-vuelos/actions/runs/51613484937) | `efd063a` |

- **Pruebas automáticas:** 5 de 5 del backend y 46 de 46 verificaciones del modelo de datos.
- **Sitios:** los tres responden por HTTPS con certificado válido y redirigen desde HTTP. Desarrollo y producción se abrieron además en un navegador, sin errores.
- **Datos:** se comprobó en Docker que se conservan al recrear el contenedor y que un comando restaura la semilla. Esta prueba no se repitió en el servidor.

### Operación

Estos comandos se ejecutan en el VPS:

```sh
# Volver a desplegar la imagen vigente de un entorno
sudo gestion-vuelos desplegar qa

# Restaurar los datos semilla: BORRA los datos actuales del entorno
sudo gestion-vuelos restaurar qa
```

Para volver a una versión anterior, se cambia `IMAGE_TAG` por `sha-<commit completo>` en `/opt/gestion-vuelos/<entorno>/.env` y se despliega de nuevo. Mientras siga fijada, los despliegues nuevos fallarán en la comprobación final.

Los archivos de `deploy/` instalados en el servidor no se actualizan solos: si cambian en el repositorio, hay que copiarlos otra vez.

### Banner de ambiente

En desarrollo y QA, nginx puede agregar al HTML una franja inferior con el texto «Ambiente DEV» o «Ambiente QA». El frontend no cambia y en producción no se usa. Se incorporó después de la puesta en marcha.

Los sitios creados antes de este cambio necesitan primero la versión nueva de `user.conf`. Para instalarla y activar la franja en el VPS, con `sudo -i`:

```sh
R=https://raw.githubusercontent.com/keber/gestion-vuelos/develop/deploy

activar_banner() {
  local f=/opt/easyengine/sites/$2/config/nginx/custom/user.conf
  cp $f /root/user.conf.$1.bak
  curl -fsSL $R/nginx/user.conf | sed "s/ENTORNO/$1/g; s/# proxy_set_header Accept-Encoding/proxy_set_header Accept-Encoding/; /# $1:/{n;s/# sub_filter/sub_filter/}" > $f
  ee site reload $2
}
activar_banner dev <DOMINIO_DEV>
activar_banner qa <DOMINIO_QA>
```

Si un navegador ya tenía la página guardada, puede no mostrar la franja hasta una recarga forzada (Ctrl+F5).

Se probó en Docker con OpenResty: la franja aparece en desarrollo y QA, y no en producción.
