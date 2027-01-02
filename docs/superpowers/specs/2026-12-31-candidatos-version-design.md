# Candidatos de versión y versión visible

Tarea: [GV-92](https://tpruebaqa.atlassian.net/browse/GV-92). Continúa el [diseño de releases](2026-12-31-releases-changelog-design.md) (GV-159). Acordado el 31/12/2026.

## Objetivo

Que un mismo código conserve su nombre en dev, qa y producción, y que ese nombre se vea en la aplicación.

`develop` asigna el candidato, qa valida ese candidato y producción publica la versión final que deriva de él.

## Términos

- **Versión final:** tag `vX.Y.Z`, creado con el release de producción sobre el merge en `main`.
- **Candidato:** tag `vX.Y.Z-rc.N` sobre un commit de `develop`. Su **versión objetivo** es `vX.Y.Z`. No tiene release en GitHub.
- **Base:** la versión final más alta del repositorio, sea o no ancestro de la rama.
- **Vigente:** candidato cuya versión objetivo todavía no existe y es mayor que la base, o cuya versión final salió de él. Una versión final salió de un candidato si lo tiene como ancestro y ambos tienen el mismo *tree*.
- **Vencido:** candidato que no está vigente.

## Reglas

1. **Asignación (solo `develop`).** Recibe un candidato cada integración que completa CI y publica su imagen. El número objetivo sale de los commits de `base..HEAD`; `N` es el mayor existente para ese objetivo, más uno. El número se calcula antes de construir la imagen y el tag se crea después de publicarla. Con el tag creado, la imagen recibe en GHCR ese mismo nombre.
2. **Reejecución.** Un commit con un candidato vigente lo reutiliza. Si solo tiene candidatos vencidos, recibe otro y conserva los anteriores. Si el tag no se pudo crear y otro commit tomó ese número, hay que reejecutar el workflow completo: el nombre ya va dentro de la imagen, así que no basta con repetir el job.
3. **Elección (`qa` y `main`).** Entre los candidatos alcanzables desde `HEAD`, se elige el que tiene el mismo *tree* y está vigente; si hay varios, el más alto. Si no hay ninguno, el flujo falla antes de construir la imagen e indica la causa:

   | Causa | Qué pide |
   | --- | --- |
   | Solo hay candidatos vencidos | Reejecutar el `Deploy` de `develop` de ese commit, que el error nombra, y luego este |
   | Hay un candidato con el mismo contenido, pero no en el historial (*squash* o *rebase*) | Promover con *merge commit* |
   | El contenido está en `develop`, pero sin candidato | Esperar a que termine el `Deploy` de ese commit, que el error nombra, o reejecutarlo si falló o se canceló, y luego este |
   | El contenido no está en `develop` | Llevar el cambio por `develop → qa → main` |

4. **Revalidación.** Después de la aprobación y antes de mover la etiqueta del entorno, se comprueba que el candidato siga vigente. Si la versión final ya salió de él, continúa sin crear otro release. Si salió de otro, falla antes de desplegar.
5. **Versión final.** Es el candidato sin `-rc.N`; `main` no calcula números. Las notas incluyen `Candidato aprobado: vX.Y.Z-rc.N`.
6. **`PROXIMA_VERSION`** se aplica solo en `develop`. Mal escrita, es un error. Si no supera la base, se ignora con un aviso, para no bloquear `develop` después de publicarla.
7. **Promociones con *merge commit*.** Con *squash* o *rebase* el candidato no es alcanzable y la regla 3 detiene el despliegue.

## `/api/health`

| Campo | dev y qa | prod | local |
| --- | --- | --- | --- |
| `version` | `v0.3.0-rc.1` | `v0.3.0` | `local` |
| `candidato` | `v0.3.0-rc.1` | `v0.3.0-rc.1` | `null` |
| `commit` | SHA desplegado | SHA desplegado | `local` |

`version` deja de ser el commit, que pasa a `commit`. Es un cambio incompatible del contrato. La imagen lleva solo el candidato y el commit; el backend deriva `version` según `ENTORNO`. Así, la misma imagen puede identificarse en qa y en producción.

## Pantalla

- **Ingreso:** `Versión v0.3.0` al pie, en texto discreto, en todos los entornos.
- **Banner en dev y qa:** `Ambiente QA · v0.3.0-rc.1`, desde el frontend. Reemplaza al de nginx. No aparece en producción ni en local.
- Si `/api/health` falla, no se muestra nada y la aplicación sigue funcionando.

## Límites

- Qa y producción ejecutan el mismo código, pero no la misma imagen: cada rama construye la suya. Promover el mismo digest queda para otra tarea.
- No hay vía rápida para urgencias: la corrección recorre `develop → qa → main` con prioridad.
- GitHub conserva un solo despliegue en espera por rama. Con integraciones muy seguidas, una intermedia puede quedar sin candidato; sus cambios entran en el siguiente.
- Fuera de esta tarea: fecha de despliegue.
