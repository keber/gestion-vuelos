# QA

Trabajo de QA del simulador: especificaciones, casos, datos, automatización y resultados. La estrategia está en el [plan de pruebas](../docs/qa/plan-de-pruebas.md) y las prioridades, en la [matriz de riesgos](../docs/qa/matriz-riesgos.md).

## Carpetas

| Ruta | Contenido |
| --- | --- |
| [`00-standards/`](00-standards) | Reglas para [casos](00-standards/casos-de-prueba.md) y para [datos y escrituras](00-standards/datos-y-escrituras.md) |
| [`01-specifications/`](01-specifications) | Una especificación por épica: E1 a E6 y E8 |
| [`03-test-cases/`](03-test-cases) | Un archivo por caso: `CP-001.md`, `CP-002.md`, … |
| [`04-test-data/`](04-test-data) | Datos ficticios y generadores |
| [`05-test-execution/`](05-test-execution) | Resúmenes de las ejecuciones formales |
| `06-defects/` | Evidencia de defectos `DEF-XXX`. Su estado se lleva en Jira |
| `07-automation/` | Playwright (`e2e/`), Postman y Newman (`api/`), JMeter y k6 (`load/`) |
| `scripts/` | Validación de casos |

La numeración es la del framework. Falta `02` porque el plan de pruebas vive en `docs/qa/`.

## Flujo de trabajo

| Paso | Comando en Claude Code | Resultado |
| --- | --- | --- |
| 1. Especificar desde los requisitos | `/qa-spec-generation` | `01-specifications/` |
| 2. Diseñar casos según riesgo | `/qa-test-cases` | `03-test-cases/` |
| 3. Automatizar la interfaz | `/qa-automation` | `07-automation/e2e/` |
| 3. Automatizar la API | `/qa-api-postman` | `07-automation/api/` |
| 4. Corregir pruebas que fallan | `/qa-test-stabilization` | Prueba corregida o defecto registrado |
| 5. Actualizar tras un cambio | `/qa-maintenance` | Especificación, casos y pruebas al día |
| Medir performance | `/qa-performance` | `05-test-execution/performance/` |
| Sincronizar con Jira y Xray | `/qa-jira-xray` | Tests y ejecuciones en Jira |

Los comandos leen las instrucciones de [`.github/skills/`](../.github/skills), que también se pueden seguir a mano.

## Estado

| Elemento | Estado |
| --- | --- |
| Estructura, estándares e instrucciones | Listo |
| [Playwright](07-automation/e2e/README.md) y su ejecución en CI | Prueba de humo lista |
| Casos `CP-XXX` | Todas las épicas diseñadas: 113 casos, a la espera de la API |
| Validación de casos en CI | Lista |
| [Postman y Newman](07-automation/api/README.md) y su ejecución en CI | Acceso y consulta de vuelos listos. Se agregan las demás rutas cuando existan |
| Xray | Pendiente |
| JMeter y k6 | Pendiente |

## La carpeta y la rama se llaman `qa`

Git puede confundirlas, sobre todo si no tienes la rama en tu equipo:

```sh
# Cambiar a la rama
git switch qa

# Ver el historial de la rama
git log origin/qa
```

Evita `git checkout qa`, `git log qa` y `git diff qa`: pueden fallar o mostrar la carpeta en lugar de la rama.

## Origen

Adaptado de [`@keber/qa-framework`](https://github.com/keber/qa-framework) 1.14.0 (MIT). Las adaptaciones viven en este repositorio: **no ejecutes `qa-framework init` ni `qa-framework upgrade`**, porque agregarían o sobrescribirían archivos. Una mejora del framework que interese se copia a mano, mediante un PR.
