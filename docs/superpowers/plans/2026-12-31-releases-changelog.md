# Releases y CHANGELOG automáticos: plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Crear un release de GitHub con CHANGELOG tras cada despliegue exitoso de código nuevo a producción.

**Architecture:** `cliff.toml` define cómo se calcula la versión y se escriben las notas. `scripts/version-siguiente.sh` decide si corresponde un release y con qué número. Un job nuevo de `deploy.yml`, posterior a `deploy`, lo publica con `gh`.

**Tech Stack:** GitHub Actions, git-cliff, sh, `node --test`.

**Spec:** [Diseño](../specs/2026-12-31-releases-changelog-design.md)

## Global Constraints

- `git-cliff@2.14.2`, siempre con versión fija.
- Tags `vX.Y.Z`; primero `v0.1.0`.
- Solo el job de release recibe `contents: write`.
- Commits: `tipo(alcance): descripción [GV-159]`.

## Review Focus

1. Promoción solo con `docs`: sube el parche y dice "Sin cambios funcionales" (tarea 1).
2. Repetir el despliegue de un commit publicado o anterior al último release: no crea nada (tarea 1).
3. `PROXIMA_VERSION` olvidada, igual o menor que la última versión: se ignora (tarea 1).
4. `PROXIMA_VERSION` mal escrita (`1.0`): error claro, sin release (tarea 1).
5. `feat!:` y `feat(api)!:` pasan la revisión de commits (tarea 2).

---

### Task 1: Cálculo de la versión y notas

**Files:**
- Create: `cliff.toml`, `scripts/version-siguiente.sh`
- Test: `scripts/test/version-siguiente.test.mjs`
- Modify: `.github/workflows/ci.yml` (ejecutar la prueba en `qa-smoke`)

**Interfaces:**
- Produces: `sh scripts/version-siguiente.sh [commit]` (por defecto `HEAD`). Lee `PROXIMA_VERSION`. Imprime `vX.Y.Z` si corresponde un release, nada si no, y termina con error si la variable es inválida o el tag calculado ya existe.

- [ ] **Step 1: Escribir las pruebas.** Cada una crea un repositorio temporal con commits vacíos:

| Último tag | Commits nuevos | `PROXIMA_VERSION` | Salida |
| --- | --- | --- | --- |
| ninguno | `feat: a [GV-1]` | | `v0.1.0` |
| `v0.1.0` | `docs: a [GV-1]` | | `v0.1.1` |
| `v0.1.0` | `fix: a [GV-1]` | | `v0.1.1` |
| `v0.1.0` | `fix` y `feat` | | `v0.2.0` |
| `v0.1.0` | `feat(api)!: a [GV-1]` | | `v0.2.0` |
| `v1.2.0` | `feat!: a [GV-1]` | | `v2.0.0` |
| `v0.1.0` | ninguno | | vacía |
| `v0.1.0` | commit anterior al tag | | vacía |
| `v0.9.0` | `fix: a [GV-1]` | `v1.0.0` | `v1.0.0` |
| `v1.0.0` | `fix: a [GV-1]` | `v1.0.0` | `v1.0.1` |
| `v0.1.0` | `fix: a [GV-1]` | `1.0` | error |

Dos pruebas más sobre las notas (`git-cliff --unreleased --tag v0.1.1`): solo `docs` contiene `Sin cambios funcionales.`; con `feat` y `fix`, `### Funcionalidades` aparece antes que `### Correcciones` y `[GV-1]` enlaza a `https://tpruebaqa.atlassian.net/browse/GV-1`.

- [ ] **Step 2:** `node --test "scripts/test/*.test.mjs"` → falla porque no existen los archivos.
- [ ] **Step 3: Crear `cliff.toml`.** Grupos `Funcionalidades` (`feat`), `Correcciones` (`fix`) y `Otros` (resto). `Otros` cuenta para la versión pero no se muestra: si se omite con `skip`, los `docs` no suben el parche. En `[bump]`: `initial_tag = "v0.1.0"`, `features_always_bump_minor = true`, `breaking_always_bump_major = false`.
- [ ] **Step 4: Crear `version-siguiente.sh`.** Salida vacía si el commit es el último tag o un antecesor suyo; comparar versiones con `sort -V`.
- [ ] **Step 5:** Repetir el paso 2 → todas pasan. Agregar el mismo comando a `qa-smoke`.
- [ ] **Step 6:** `git commit -m "feat(release): calcular la versión desde los commits [GV-159]"`

### Task 2: Convención de commits obligatoria

**Files:**
- Modify: `scripts/check-commit-message.sh`, `.github/workflows/ci.yml`, `.githooks/commit-msg`, `CONTRIBUTING.md`, `docs/convenciones.md`
- Test: `scripts/test/check-commit-message.test.mjs`

- [ ] **Step 1: Escribir las pruebas.** Válidos: `feat: a [GV-1]`, `feat(api): a [GV-1]`, `feat!: a [GV-1]`, `feat(api)!: a [GV-1]`. Inválidos: `feat : a [GV-1]`, `feat!!: a [GV-1]`, `feat: a`, `otro: a [GV-1]`.
- [ ] **Step 2:** `node --test "scripts/test/*.test.mjs"` → fallan solo los dos casos con `!`.
- [ ] **Step 3:** Admitir `!` opcional antes de `:` en la expresión regular. Repetir → pasan.
- [ ] **Step 4:** En `ci.yml`, quitar el job `commit-conventions` y pasar su comprobación a un paso de `qa-smoke`, antes de instalar dependencias, con `if: github.event_name == 'pull_request' && github.base_ref == 'develop'` y `fetch-depth: 0`. Debe listar todos los commits inválidos con `::error::` y terminar con error.
- [ ] **Step 5:** Actualizar la documentación: la revisión es obligatoria en los PR a `develop`, el hook local sigue siendo un aviso, y `!` marca un cambio incompatible.
- [ ] **Step 6:** `git commit -m "chore(ci): exigir la convención de commits en los PR [GV-159]"`

### Task 3: Publicar el release

**Files:**
- Modify: `.github/workflows/deploy.yml`, `docs/despliegue.md`

**Interfaces:**
- Consumes: `scripts/version-siguiente.sh` y `cliff.toml` de la tarea 1.

- [ ] **Step 1:** Agregar el job `release` con `needs: deploy`, `if: github.ref == 'refs/heads/main'`, `permissions: contents: write`, `fetch-depth: 0` y `PROXIMA_VERSION: ${{ vars.PROXIMA_VERSION }}`. Si la versión no está vacía:
  1. generar las notas (`--unreleased --strip header`) y `CHANGELOG.md` completo, ambos con `--tag "$version"`;
  2. `gh release create "$version" --target "$GITHUB_SHA" --title "$version" --notes-file notas.md CHANGELOG.md`.
- [ ] **Step 2:** Validar con `actionlint` → sin errores. Ejecutar los comandos del job, salvo `gh release create`, en un clon del repositorio → `v0.1.0` y notas con contenido.
- [ ] **Step 3:** Documentar en `docs/despliegue.md`: cómo se numera, `PROXIMA_VERSION`, promociones con *merge commit* y qué ocurre al volver a una versión anterior.
- [ ] **Step 4:** `git commit -m "feat(release): publicar el release al desplegar en producción [GV-159]"`

## Comprobación final

Solo puede verse completa en la primera promoción a `main`: el release `v0.1.0` debe apuntar al commit que informa `/api/health` en producción. Al repetir ese despliegue no debe aparecer otro.
