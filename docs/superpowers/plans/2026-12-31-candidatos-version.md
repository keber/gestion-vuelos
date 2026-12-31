# Candidatos de versión y versión visible: plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dar a cada código desplegable un candidato que se conserva de dev a producción, y mostrar la versión en la aplicación.

**Architecture:** `scripts/candidato.mjs` concentra las reglas (asignar, elegir y comprobar) y `deploy.yml` lo llama. La imagen lleva `CANDIDATO` y `COMMIT`; el backend deriva la versión según el entorno. El frontend lee `/api/health` una vez, fuera del router.

**Tech Stack:** GitHub Actions, Node 22 sin dependencias, git-cliff, Fastify, React, `node --test`, Vitest, Playwright.

**Spec:** [Diseño](../specs/2026-12-31-candidatos-version-design.md)

## Global Constraints

- `git-cliff@2.14.2`, siempre con versión fija.
- Versión final `vX.Y.Z`; candidato `vX.Y.Z-rc.N`, con `N` desde 1. Orden numérico: `rc.10` es mayor que `rc.9`.
- Solo los jobs `candidate` y `release` reciben `contents: write`, y en ellos el token no queda al alcance de `npx`.
- Commits: `tipo(alcance): descripción [GV-92]`. Textos y nombres en español, como el resto del repositorio.
- Las tareas 1 a 3 van en un mismo PR: `deploy.yml` comprueba campos que cambia la tarea 2. La tarea 4 va en otro PR.

## Review Focus

1. `develop` avanza mientras qa valida, y su candidato vence al publicarse el anterior: se renumera, no se reutiliza (tarea 1).
2. Un commit tiene un candidato vencido y otro vigente: qa elige el vigente (tarea 1).
3. Alguien promueve con *squash*, antes de tiempo, o cambia `qa` directamente: falla antes de construir la imagen y el error dice qué hacer en cada caso (tarea 1).
4. Se reejecuta un despliegue de `main` ya publicado: vuelve a desplegar y no crea otro release (tareas 1 y 3).
5. `/api/health` falla o responde sin `version`: el ingreso funciona y no muestra textos vacíos (tarea 4).

---

### Task 1: Reglas de los candidatos

**Files:**
- Create: `scripts/candidato.mjs`
- Test: `scripts/test/candidato.test.mjs`, `scripts/test/notas-release.test.mjs`
- Delete: `scripts/version-siguiente.sh`, `scripts/test/version-siguiente.test.mjs` (en la tarea 3, cuando `deploy.yml` deje de usarlo)

**Interfaces:**
- Produces: tres comandos sobre `HEAD`, que solo leen el repositorio y necesitan todo el historial y los tags.
  - `node scripts/candidato.mjs asignar`: lee `PROXIMA_VERSION`.
  - `node scripts/candidato.mjs elegir`
  - `node scripts/candidato.mjs comprobar <candidato>`: falla si no es ancestro de `HEAD`, no tiene su mismo *tree* o está vencido.
- En stdout, solo dos líneas aptas para `$GITHUB_OUTPUT`: `candidato=v0.3.0-rc.1` y `version=v0.3.0`. Avisos y errores van a stderr; un error termina con código 1 y stdout vacío.

- [ ] **Step 1: Escribir las pruebas de `asignar`.** Repositorios temporales como en `version-siguiente.test.mjs`. El tag `v0.2.0` va sobre un merge en `main` que **no** es ancestro de `develop`.

| Situación en `develop` | `PROXIMA_VERSION` | Candidato |
| --- | --- | --- |
| Sin versiones finales, un `feat` | | `v0.1.0-rc.1` |
| `docs` tras `v0.2.0` | | `v0.2.1-rc.1` |
| `fix` tras `v0.2.0` | | `v0.2.1-rc.1` |
| Otro `fix`, ya existe `v0.2.1-rc.1` | | `v0.2.1-rc.2` |
| `feat` después de `v0.2.1-rc.1` | | `v0.3.0-rc.1` |
| Nuevo `fix`, ya existen `rc.9` y `rc.10` de `v0.2.1` | | `v0.2.1-rc.11` |
| `feat!` tras `v1.2.0` | | `v2.0.0-rc.1` |
| Reejecutar un commit con `v0.3.0-rc.1` vigente | | `v0.3.0-rc.1` |
| Reejecutar el commit del que salió `v0.3.0` | | `v0.3.0-rc.1` |
| `HEAD` es `v0.3.0-rc.2` (con un `feat` más) y `v0.3.0` salió de `rc.1` | | `v0.4.0-rc.1` |
| `develop` avanzó hasta el commit de `main` con `v0.3.0`, sin cambios nuevos | | `v0.3.0-rc.1` |
| `fix` tras `v0.9.0` | `v1.0.0` | `v1.0.0-rc.1` |
| `fix` tras `v1.0.0` | `v1.0.0` | `v1.0.1-rc.1`, con aviso en stderr |
| `fix` tras `v0.2.0` | `1.0` o `v1.0.0\nx` | error que nombra `PROXIMA_VERSION` |

- [ ] **Step 2: Escribir las pruebas de `elegir` y `comprobar`.** Las promociones usan `git merge --no-ff`.

| Situación | Resultado |
| --- | --- |
| Qa recibe `v0.3.0-rc.1` | `candidato=v0.3.0-rc.1`, `version=v0.3.0` |
| `main` recibe qa | lo mismo |
| El commit tiene `v0.3.0-rc.2` vencido y `v0.4.0-rc.1` | `v0.4.0-rc.1` |
| Coinciden `rc.9` y `rc.10` | `rc.10` |
| Solo coincide `v0.3.0-rc.2`, vencido | error: contiene `v0.3.0-rc.2`, `venció`, su commit y `Deploy de develop` |
| Coincide `v0.2.1-rc.1`, nunca publicado, y la base es `v0.3.0` | error: `venció` |
| Un commit directo en qa cambia un archivo | error: `no está en develop` y `develop → qa → main` |
| Promoción con `git merge --squash` | error: `merge commit` |
| Qa recibió un commit de `develop` todavía sin tag | error: `todavía no tiene candidato` y su commit |
| Qa tiene `v0.3.0-rc.1` y `develop` ya avanzó a `v0.3.0-rc.2` | `v0.3.0-rc.1` |
| `main` ya tiene `v0.3.0`, que salió de ese candidato | el mismo candidato, código 0 |
| `comprobar v0.3.0-rc.1` si `v0.3.0` apareció después y salió de otro candidato | error: `venció` |
| `comprobar` con un nombre inexistente o mal formado | error |

Los commits de estas pruebas deben cambiar archivos: con commits vacíos todos los *tree* coinciden. `elegir` busca el contenido de `develop` en `refs/remotes/origin/develop`, que `actions/checkout` trae con `fetch-depth: 0`; las pruebas crean esa referencia con `git update-ref`.

- [ ] **Step 3:** `node --test "scripts/test/*.test.mjs"` → fallan las nuevas porque no existe `candidato.mjs`.
- [ ] **Step 4: Implementar `candidato.mjs`.** Una sola función `estaVigente(candidato)` para los tres comandos. Si `elegir` no encuentra uno vigente, busca la causa en el orden de la tabla de la regla 3 del diseño. Orden de `asignar`:
  1. validar `PROXIMA_VERSION`;
  2. si `HEAD` tiene candidatos vigentes, devolver el más alto;
  3. si `base..HEAD` está vacío, hacer lo mismo que `elegir`;
  4. objetivo = `PROXIMA_VERSION` si supera la base; si no, `npx --yes git-cliff@2.14.2 --bumped-version <base>..HEAD` (sin base, sin rango). Está comprobado que funciona aunque la base no sea ancestro;
  5. `N` = mayor entre **todos** los tags de ese objetivo, más uno.

  Usar `execFileSync` con argumentos en lista, sin shell.
- [ ] **Step 5:** Mover a `notas-release.test.mjs` las cuatro pruebas de notas de `version-siguiente.test.mjs`, y agregar una: con un tag `v0.2.0-rc.1` en medio, las notas de `v0.2.0` incluyen los cambios anteriores y posteriores a él.
- [ ] **Step 6:** Repetir el paso 3 → todas pasan.
- [ ] **Step 7:** `git commit -m "feat(release): asignar y elegir candidatos de versión [GV-92]"`

### Task 2: Identidad en la imagen y en `/api/health`

**Files:**
- Modify: `backend/src/config.ts`, `backend/src/app.ts`, `Dockerfile`, `contracts/openapi.yaml`, `contracts/README.md`, `mocks/server.js`
- Modify: `.github/workflows/ci.yml`, `qa/07-automation/e2e/pruebas/humo.spec.ts`, `qa/07-automation/e2e/README.md`, `qa/07-automation/api/scripts/local.mjs`, `qa/07-automation/api/scripts/ejecutar.mjs`, `qa/05-test-execution/README.md`
- Test: `backend/test/backend.test.ts`; ajustar las demás pruebas que llaman a `crearApp`

**Interfaces:**
- Produces:
  - `Config` tiene `version: string`, `candidato: string | null` y `commit: string`.
  - Variables y `build-args` de la imagen: `CANDIDATO` (vacío por defecto) y `COMMIT` (`local` por defecto). Desaparece `VERSION`.
  - `GET /api/health` → `{ estado, entorno, version, candidato, commit, esquema }`.

- [ ] **Step 1: Escribir las pruebas de `leerConfig`.** Con `COMMIT=abc`:

| `ENTORNO` | `CANDIDATO` | `version` | `candidato` |
| --- | --- | --- | --- |
| `qa` | `v0.3.0-rc.1` | `v0.3.0-rc.1` | `v0.3.0-rc.1` |
| `prod` | `v0.3.0-rc.12` | `v0.3.0` | `v0.3.0-rc.12` |
| `local` | vacío | `local` | `null` |
| `dev` | vacío | `local` | `null` |
| `qa` | `v0.3.0` | error que nombra `CANDIDATO` | |

  La prueba existente de `/api/health` pasa a esperar los seis campos exactos.
- [ ] **Step 2:** `npm test` en `backend/` → fallan por los campos nuevos.
- [ ] **Step 3:** Implementar en `config.ts` y `app.ts`. En el `Dockerfile`, `ARG`/`ENV` de `CANDIDATO` y `COMMIT` siguen al final para conservar la caché.
- [ ] **Step 4:** `npm test && npm run typecheck && npm run format:check` en `backend/` → pasan.
- [ ] **Step 5: Contrato y mock.** En `Salud`, los seis campos son obligatorios y `candidato` admite `null`. El mock responde `version: "mock"`, `candidato: null`, `commit: "mock"`. En `contracts/README.md`, registrar el cambio incompatible.
- [ ] **Step 6: Consumidores de CI y QA.** En `ci.yml`, `VERSION` pasa a `COMMIT` en el `docker build` y en `api-tests`. `VERSION_ESPERADA` pasa a `COMMIT_ESPERADO` y se compara con `salud.commit`. El reporte de API muestra `versión (commit)`. La plantilla de ejecución pide `version` y `commit`.
- [ ] **Step 7:** Comprobar:
  - `npx --yes @redocly/cli@2.99.0 lint contracts/openapi.yaml` → válido;
  - `npm test` en `qa/07-automation/api` → 0 fallos;
  - `git grep -nE "VERSION_ESPERADA|build-arg \"VERSION" -- ':!docs/superpowers' ':!docs/informe-despliegue-gv-78.md'` → sin resultados.
- [ ] **Step 8:** `git commit -m "feat(api)!: informar versión, candidato y commit en health [GV-92]"`

### Task 3: Flujo de despliegue

**Files:**
- Modify: `.github/workflows/deploy.yml`, `docs/despliegue.md`, `CONTRIBUTING.md`
- Delete: los dos archivos indicados en la tarea 1

**Interfaces:**
- Consumes: los comandos de la tarea 1 y los `build-args` y campos de la tarea 2.
- Produces: job `version` con salidas `candidato` y `version`.

Orden: `target` y `ci` → `version` → `image` → `candidate` → `deploy` → `release`.

- [ ] **Step 1: Job `version`** (`needs: target`, `contents: read`, `fetch-depth: 0`, Node 22). En `develop` ejecuta `asignar` con `PROXIMA_VERSION: ${{ vars.PROXIMA_VERSION }}`; en `qa` y `main`, `elegir`. Escribe en `$GITHUB_STEP_SUMMARY` el entorno, el candidato, la versión y el commit. No espera a `ci`, para informar pronto una promoción sin candidato.
- [ ] **Step 2: Job `image`.** Necesita `ci`, `target` y `version`. `build-args`: `CANDIDATO` y `COMMIT=${{ github.sha }}`.
- [ ] **Step 3: Job `candidate`** (`needs: [version, image]`, `contents: write` y `packages: write`, sin checkout ni `npx`). Corre en todas las ramas para que `deploy` pueda depender de él, pero sus pasos tienen `if: github.ref == 'refs/heads/develop'`. Con `gh api`, busca `git/ref/tags/<candidato>`: si no existe, lo crea sobre `$GITHUB_SHA`; si apunta a `$GITHUB_SHA`, termina bien; si apunta a otro commit, falla con `Otro commit tomó <candidato>. Usa "Re-run all jobs"`. Caso especial: si `asignar` devolvió un candidato de un ancestro (paso 3 de `asignar`), el tag ya existe en otro commit con el mismo *tree*; comparar el *tree* de ambos commits y aceptar si coincide.

  Después, si el tag apunta a `$GITHUB_SHA`, agregar en GHCR la etiqueta `<candidato>` a la imagen `sha-$GITHUB_SHA` con `docker buildx imagetools create`. Va después del tag de Git para que un nombre sin confirmar no quede en otra imagen. En el caso especial no se mueve, y qa y `main` no la cambian: sus imágenes son otras.
- [ ] **Step 4: Job `deploy`.** Necesita además `version` y `candidate`, y recibe `contents: read`. Antes de `Point the environment tag`, agregar checkout con `fetch-depth: 0` y `node scripts/candidato.mjs comprobar "$CANDIDATO"`. Este job empieza después de la aprobación manual, así que ve los tags de ese momento. La comprobación final exige `estado`, `entorno`, `commit`, `candidato` y `version`.
- [ ] **Step 5: Job `release`.** Usa la versión del job `version` y no calcula nada:
  1. si `gh release view "$VERSION"` existe, termina sin cambios;
  2. genera las notas y el `CHANGELOG.md` como hoy, y agrega a las notas ``Candidato aprobado: `vX.Y.Z-rc.N` ``;
  3. crea el release sobre `$GITHUB_SHA`.

  Mantener separados el paso con `npx` y los pasos con token.
- [ ] **Step 6:** Borrar `version-siguiente.sh` y su prueba. `git grep version-siguiente -- ':!docs/superpowers'` → sin resultados.
- [ ] **Step 7:** Validar con `actionlint` → sin errores. En un clon temporal, simular `develop → qa → main`, publicar `v0.3.0` como tag local y repetir los comandos → mismos resultados que en la tarea 1.
- [ ] **Step 8: Documentar** en `docs/despliegue.md`: el recorrido de un candidato, qué hacer con cada causa de la regla 3 del diseño, cuándo usar **Re-run all jobs** en vez de **Re-run failed jobs**, cómo encontrar en GHCR la imagen de un candidato, `PROXIMA_VERSION` (crearla antes de integrar en `develop`), las urgencias y el uso obligatorio de *merge commit* al promover. En `CONTRIBUTING.md`, una línea que enlace a esa sección.
- [ ] **Step 9:** `git commit -m "feat(release): promover el mismo candidato de dev a producción [GV-92]"`

### Task 4: Versión visible en la aplicación

**Files:**
- Create: `frontend/src/features/version/salud.tsx`, `frontend/src/features/version/BannerAmbiente.tsx`
- Modify: `frontend/src/main.tsx`, `frontend/src/features/acceso/Ingreso.tsx`, `deploy/nginx/user.conf`, `docs/despliegue.md`
- Test: `frontend/src/test/version.test.tsx`

**Interfaces:**
- Consumes: `GET /api/health` de la tarea 2 y `pedir` de `@/lib/api`.
- Produces: `SaludProvider({ children })` y `useSalud(): Salud | null`, donde `Salud = { entorno: "local" | "dev" | "qa" | "prod"; version: string }`. Sin proveedor, `useSalud` devuelve `null`.

`SaludProvider` y `BannerAmbiente` se montan en `main.tsx`, alrededor y al lado de `RouterProvider`, no en `__root.tsx`. Las pruebas actuales montan `routeTree` y cuentan las llamadas a `fetch`: una petición más dentro del router las rompería.

- [ ] **Step 1: Escribir las pruebas.**

| Respuesta de `/api/health` | Pie del ingreso | Banner |
| --- | --- | --- |
| `prod`, `v0.3.0` | `Versión v0.3.0` | no |
| `qa`, `v0.3.0-rc.1` | `Versión v0.3.0-rc.1` | `Ambiente QA · v0.3.0-rc.1` |
| `dev`, `v0.3.0-rc.1` | `Versión v0.3.0-rc.1` | `Ambiente DEV · v0.3.0-rc.1` |
| `local`, `local` | `Versión local` | no |
| Falla la red, 500 o falta `version` | sin la palabra `Versión` | no |

  Además: se hace una sola petición, sin token, y los campos del ingreso se pueden usar mientras no hay respuesta.
- [ ] **Step 2:** `npm test` en `frontend/` → fallan solo las nuevas.
- [ ] **Step 3:** Implementar. `pedir("/health", { token: null })`, sin reintentos; `pedir` ya antepone `/api`. El banner conserva el aspecto actual: fijo abajo, `pointer-events: none`, texto blanco, fondo `#b45309` en dev y `#0f766e` en qa.
- [ ] **Step 4:** `npm test && npm run typecheck && npm run lint && npm run format:check` → pasan sin modificar las pruebas existentes.
- [ ] **Step 5:** Construir la imagen con `CANDIDATO=v0.3.0-rc.1`, levantarla con `ENTORNO=qa` y con `ENTORNO=prod` (esta exige `ADMIN_PASSWORD`), y revisar el ingreso a 1280 y 375 px. El banner no debe tapar el texto del pie al llegar al final de la página.
- [ ] **Step 6:** Quitar de `user.conf` las líneas del banner y `Accept-Encoding`. En `docs/despliegue.md`, reemplazar el párrafo del banner por el paso para retirarlo de un servidor ya configurado.
- [ ] **Step 7:** `git commit -m "feat(acceso): mostrar la versión y el ambiente en la aplicación [GV-92]"`

### Task 5: Puesta en marcha

Requiere al responsable: aprobaciones, promociones y acceso al servidor.

- [ ] **Step 1: Integrar el PR de las tareas 1 a 3.** Esperado: tag `v0.3.0-rc.1` en `develop`, la imagen con ese nombre en GHCR y `/api/health` de dev con ese candidato. **Riesgo por comprobar aquí:** GitHub puede rechazar que `GITHUB_TOKEN` cree un tag sobre un commit que cambia archivos de `.github/workflows` respecto de la rama por defecto (`main`), como este. Si ocurre, dev queda en la versión anterior; detenerse y decidir con el responsable cómo autorizarlo.
- [ ] **Step 2: Reejecutar ese despliegue.** Esperado: el mismo candidato y ningún tag nuevo.
- [ ] **Step 3: Integrar el PR de la tarea 4.** Esperado: `v0.3.0-rc.2` y dos banners en dev, el nuevo y el de nginx. Retirar el de nginx en dev y recargar el sitio.
- [ ] **Step 4: Promover a qa.** Esperado: `v0.3.0-rc.2`, sin tags nuevos. Retirar allí el banner de nginx.
- [ ] **Step 5: Avanzar dev mientras qa valida.** Integrar en `develop` el siguiente cambio real del equipo, sin promoverlo. Esperado: dev pasa a `v0.3.0-rc.3` y qa sigue en `v0.3.0-rc.2`.
- [ ] **Step 6: Promover a producción.** Esperado: `version` `v0.3.0`, `candidato` `v0.3.0-rc.2` (no `rc.3`), el release `v0.3.0` con el candidato en sus notas y ningún banner.
- [ ] **Step 7: Reejecutar el despliegue de `main`.** Esperado: termina bien y sigue habiendo un solo release `v0.3.0`.
- [ ] **Step 8: Reejecutar `Deploy` en `develop`.** `v0.3.0-rc.3` ya venció. Esperado: el mismo commit recibe un candidato de la versión siguiente, `v0.3.1-rc.1` o `v0.4.0-rc.1` según el tipo del cambio.

Los números suponen que solo se integra lo indicado.
