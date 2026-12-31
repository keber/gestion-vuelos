# Convenciones del repositorio

Estas convenciones se aplican a las contribuciones nuevas; no se reescribe el historial por incumplimientos anteriores.

## Ramas

- `main`: estable; recibe cambios mediante pull request (PR) desde `qa`.
- `qa`: validación de calidad; recibe promociones mediante PR desde `develop`.
- `develop`: integración del sprint; recibe los PR de trabajo.
- `feature/GV-XX-descripcion-corta`: una rama por tarea Jira.
- `fix/GV-XX-descripcion-corta`: corrección de un defecto vinculado a una tarea Jira.

La rama `qa` comparte nombre con la carpeta `qa/`. Usa `git switch qa` y `origin/qa` para referirte a la rama.

Flujo de promoción: `develop → qa → main`, siempre con *merge commit* ([por qué](despliegue.md#versiones)). GV-XX es la clave real de [Jira](https://tpruebaqa.atlassian.net/browse/GV-20). DEF-XXX es un identificador opcional del registro QA y no reemplaza la clave Jira al final del mensaje de commit; el alcance identifica el módulo o área.

### Borrado de ramas

Al integrar un PR, GitHub borra automáticamente su rama de origen. `main`, `qa` y `develop` se conservan porque un ruleset impide borrarlas.

| Configuración | Dónde se administra |
|---|---|
| Protección contra el borrado (`deletion = true`) | Terraform, en `infra/github/main.tf` |
| *Automatically delete head branches* | A mano, en *Settings → General → Pull Requests* de GitHub |

No quites la protección mientras el borrado automático esté activado: al promover `develop → qa` o `qa → main`, GitHub también borraría `develop` o `qa`.

Si una rama se borró antes de tiempo, se recupera con *Restore branch* en su PR. En tu copia local, `git fetch --prune` quita las referencias a ramas remotas ya borradas.

## Commits

La [Guía de contribución](../CONTRIBUTING.md) es la fuente de verdad de la convención de commits: tipos permitidos, alcance opcional, descripción y una clave Jira al final del título.

Las claves GV adicionales, el identificador de la tarea del backlog (`T-XX`) y los identificadores RF/RN o DEF pueden indicarse en el cuerpo cuando aporten trazabilidad.

El hook local opt-in y CI, en el job `QA smoke`, comprueban la estructura del título según la Guía de contribución (incluida una clave Jira `GV-N` positiva al final). No comprueban el idioma ni el infinitivo; esos criterios requieren revisión humana. El hook solo avisa; en los PR a `develop`, un commit que no cumple impide integrarlos.

Los tipos determinan la [versión que se publica](despliegue.md#versiones), así que importa elegir el correcto. Para corregir el mensaje del último commit de tu rama, usa `git commit --amend` y `git push --force-with-lease`; para uno anterior, `git rebase -i`.

## Pull requests

Los cambios se integran con PR, enlazando Jira y proporcionando evidencia de las pruebas. Las promociones de ramas respetan el flujo definido arriba. La revisión entre pares sigue siendo recomendable aunque temporalmente no se exija un número mínimo de aprobaciones en GitHub.

Checklist mínimo (refleja la Definition of Done):

- [ ] Cumple los criterios de aceptación de la historia.
- [ ] Casos de prueba diseñados y vinculados a su RF/RN.
- [ ] Sin defectos críticos ni altos abiertos de la historia.
- [ ] Flujo crítico automatizado, si corresponde.
- [ ] Evidencias guardadas.

Utiliza la [plantilla de PR](../.github/pull_request_template.md).

### Resultados de las pruebas

En cada PR, CI muestra cuántas pruebas pasaron, fallaron y se omitieron, y el nombre de las que fallaron:

- **En la ejecución de CI:** en el resumen del job `Test report`.
- **En el PR:** en un comentario que se actualiza con cada push. Lo publica `test-report.yml` cuando termina CI.

"Sin reporte" indica que la suite no llegó a ejecutarse, por ejemplo porque antes falló el lint. Los reportes completos se descargan desde la ejecución durante 30 días.

El comentario usa la versión de `test-report.yml` y de `scripts/` que está en `main`, así que un cambio en ellos se ve en los comentarios solo después de promoverlo. Ese workflow puede escribir en los PR: no debe descargar ni ejecutar código del PR. El repositorio es público, por lo que el nombre de una prueba no debe incluir datos sensibles.

## Versionamiento de escenarios y casos

- Casos en `qa/03-test-cases/`, un archivo por caso, con identificador `CP-XXX`.
- Cada caso indica su RF/RN, su riesgo y su tarea Jira (`GV-XX`) en el encabezado. Ver [cómo se escriben](../qa/00-standards/casos-de-prueba.md).
- Los cambios en casos pasan por pull request, igual que el código.

Consulta la [plantilla de reporte de defecto](qa/plantilla-defecto.md) y los [criterios de severidad y prioridad](qa/severidad-prioridad.md).

## Control de cambios de alcance

Toda funcionalidad nueva debe vincularse a un RF o RN del documento. Si no se puede, se registra como solicitud de cambio y decide el PO.
