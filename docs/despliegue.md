# Despliegue

Tarea: [GV-78](https://tpruebaqa.atlassian.net/browse/GV-78).

| Rama | Entorno | Dominio |
| --- | --- | --- |
| `develop` | `dev` | <https://dev.gestion-vuelos.keber.dev> |
| `qa` | `qa` | <https://qa.gestion-vuelos.keber.dev> |
| `main` | `prod`, con aprobación manual | <https://gestion-vuelos.keber.cl> |

Al integrar un PR, [`deploy.yml`](../.github/workflows/deploy.yml) ejecuta las validaciones de CI y publica una imagen en `ghcr.io/keber/gestion-vuelos`. Luego entra por SSH al servidor, que descarga la imagen y la levanta. El despliegue termina bien solo si `/api/health` responde por HTTPS con el commit recién publicado.

Cada entorno es un contenedor que sirve el frontend y la API (`/api`) en el mismo dominio, con su propia base SQLite en un volumen de Docker. El HTTPS y el proxy están a cargo de EasyEngine.

## Datos

La base se crea con `schema.sql` y `seed.sql` la primera vez y se conserva entre reinicios y despliegues. Para volver a la semilla, **borrando los datos del entorno**, en el servidor:

```sh
sudo gestion-vuelos restaurar dev
```

Un cambio de `schema.sql` debe aumentar `PRAGMA user_version` y `VERSION_ESQUEMA` en `backend/src/db/base.ts`. No hay migraciones automáticas: la aplicación no arranca con una base de otra versión, y hay que restaurarla después de desplegar.

Las contraseñas de `seed.sql` son públicas. Producción exige `ADMIN_PASSWORD` para reemplazar la de `admin.qa`; los usuarios de consulta conservan la suya. En dev y qa es opcional.

## Releases

Cuando producción responde con el commit nuevo, `deploy.yml` crea en GitHub el tag y el release de ese commit. Las notas listan los cambios incompatibles, las funcionalidades y las correcciones de la versión, y el archivo adjunto `CHANGELOG.md` reúne las de todas las versiones. Si el despliegue falla, no hay release; repetir uno ya publicado no crea otro.

El número sale de los tipos de los commits incluidos desde el release anterior. El primero es `v0.1.0`.

| Cambios | Sube | Ejemplo |
| --- | --- | --- |
| Incompatibles (`feat!:`) | Mayor; menor mientras sea `0.x` | `v1.4.2` → `v2.0.0` |
| Al menos un `feat` | Menor | `v0.1.0` → `v0.2.0` |
| Cualquier otro | Parche | `v0.2.0` → `v0.2.1` |

- **Fijar el número**, por ejemplo para pasar a `v1.0.0`: antes de desplegar, crea la variable de repositorio `PROXIMA_VERSION` con ese valor. Se ignora si no es mayor que la última versión, así que no hace falta borrarla después.
- **Integra las promociones con *merge commit*.** Con *squash* se pierden los commits que determinan la versión y las notas.
- **Si falla solo el job `Publish release`**, producción ya quedó actualizada. Si la causa es pasajera o de configuración, usa **Re-run failed jobs**. Si hay que cambiar archivos del repositorio, la corrección llega con la siguiente promoción, cuyo release incluirá también estos cambios.

## Volver a una versión anterior

En `/opt/gestion-vuelos/<entorno>/.env`, cambia `IMAGE_TAG` por `sha-<commit completo>` y ejecuta `sudo gestion-vuelos desplegar <entorno>`. Mientras siga fijada, los despliegues nuevos fallarán en la comprobación final; para reanudarlos, vuelve a poner el nombre del entorno.

Esto no crea ni borra releases: el último release puede no ser la versión que está corriendo. La versión activa es la que informa `/api/health`.

## Preparación inicial

Conviene completar un entorno, empezando por `dev`, antes de seguir con el siguiente. Los ejemplos usan `dev`.

### 1. Revisar el servidor

[`deploy/revisar-vps.sh`](../deploy/revisar-vps.sh) solo lee. Comprueba que haya memoria libre (cada entorno puede usar hasta 256 MB) y que no exista nada llamado `gestion-vuelos`.

### 2. DNS

En Cloudflare, un registro `A` por dominio hacia la IP del VPS, en modo **DNS only**. Con el proxy activado, el certificado gratuito de Cloudflare no cubre `dev.gestion-vuelos.keber.dev`, que tiene dos niveles.

### 3. Sitio y proxy

Cuando el dominio ya resuelva:

```sh
sudo ee site create dev.gestion-vuelos.keber.dev --type=html --ssl=le
```

Copia [`deploy/nginx/user.conf`](../deploy/nginx/user.conf) a `/opt/easyengine/sites/dev.gestion-vuelos.keber.dev/config/nginx/custom/user.conf`, reemplaza `ENTORNO` por `dev` y ejecuta `sudo ee site reload dev.gestion-vuelos.keber.dev`. Hasta el primer despliegue es normal que responda 502.

En dev y qa, nginx agrega al HTML una franja que indica el ambiente; el frontend no cambia. Para activarla, descomenta en el `user.conf` del servidor la línea `Accept-Encoding` y la línea `sub_filter` de ese ambiente, y recarga el sitio. En producción se dejan comentadas.

### 4. Archivos del servidor

```sh
sudo install -m 755 deploy/desplegar.sh /usr/local/sbin/gestion-vuelos
sudo install -d -m 700 /opt/gestion-vuelos /opt/gestion-vuelos/dev
sudo install -m 600 deploy/compose.yml /opt/gestion-vuelos/dev/compose.yml
sudo install -m 600 deploy/.env.example /opt/gestion-vuelos/dev/.env
```

Edita el `.env` de cada entorno. Estos archivos no se actualizan solos: si cambian en el repositorio, hay que copiarlos de nuevo.

### 5. Usuario de despliegue

Un usuario para los tres entornos y una clave SSH por entorno, que solo puede ejecutar el despliegue del suyo:

```sh
sudo useradd --create-home --shell /bin/sh deploy-gv
sudo install -d -m 700 -o deploy-gv -g deploy-gv /home/deploy-gv/.ssh
```

`/etc/sudoers.d/gestion-vuelos`, editado con `sudo visudo -f`:

```text
deploy-gv ALL=(root) NOPASSWD: /usr/local/sbin/gestion-vuelos desplegar dev, /usr/local/sbin/gestion-vuelos desplegar qa, /usr/local/sbin/gestion-vuelos desplegar prod
```

En tu equipo, `ssh-keygen -t ed25519 -N "" -C gestion-vuelos-dev -f gestion-vuelos-dev`. La clave **pública** va en `/home/deploy-gv/.ssh/authorized_keys` (dueño `deploy-gv`, permisos 600), en una línea por entorno:

```text
restrict,command="sudo -n /usr/local/sbin/gestion-vuelos desplegar dev" ssh-ed25519 AAAA... gestion-vuelos-dev
```

### 6. GitHub

1. Crear los entornos con Terraform en `infra/github`, revisando el plan antes de aplicar. Debe hacerse antes de activar `prod`: si el entorno no existe, GitHub lo crea sin aprobación manual.
2. Cargar los secretos:

   | Secreto | Dónde | Contenido |
   | --- | --- | --- |
   | `DEPLOY_HOST`, `DEPLOY_PORT`, `DEPLOY_USER` | Repositorio | Servidor, puerto SSH y `deploy-gv` |
   | `DEPLOY_KNOWN_HOSTS` | Repositorio | Salida de `ssh-keyscan -p <puerto> <servidor>`, comparada con la huella real del servidor |
   | `DEPLOY_SSH_KEY` | Cada entorno | Clave **privada** de ese entorno |

3. Crear la variable de repositorio `ENTORNOS_ACTIVOS` con los entornos listos, por ejemplo `dev`, y luego `dev qa prod`. Mientras un entorno no figure ahí, su imagen se publica pero no se despliega.
4. Integrar el PR en la rama del entorno. El primer despliegue de todos falla con `denied`, porque GitHub crea el paquete como privado. Hazlo público en la configuración del paquete `gestion-vuelos` y usa **Re-run failed jobs** en esa ejecución.

El botón **Run workflow** de Actions aparece cuando `deploy.yml` llega a la rama por defecto del repositorio.
