# Plan para incorporar qa-framework

| Campo | Detalle |
| --- | --- |
| Estado | Aprobado por el PO el 28 de diciembre de 2026, con la fase 5 en el Sprint 3 |
| Fecha | 28 de diciembre de 2026 |
| Tarea | [GV-22](https://tpruebaqa.atlassian.net/browse/GV-22) |
| Base | `@keber/qa-framework` 1.14.0 |
| Relacionado | [Plan de pruebas](plan-de-pruebas.md) y [matriz de riesgos](matriz-riesgos.md) |

**Objetivo:** usar qa-framework en este proyecto con sus convenciones, Jira y Xray, GitHub Actions, Postman/Newman, JMeter y k6, a partir de los requisitos.

## 1. Decisiones del PO

| N.º | Tema | Decisión |
| --- | --- | --- |
| 1 | Adaptaciones | Solo en este repositorio. No se usa `qa-framework upgrade` |
| 2 | Cantidad de casos | Cobertura según riesgo. Los 32 casos del plan son el piso, no el tope |
| 3 | Casos y Xray | Git tiene la versión oficial; Xray la refleja |
| 4 | API | Postman y Newman. Playwright queda para E2E |
| 5 | Performance | JMeter da la medición formal; k6 hace un control corto en CI |
| 6 | Quality gate | Como en `unicornt-store-backend`: SonarCloud, cobertura, arquitectura y reportes en GitHub Pages |
| 7 | Carpetas | `qa/` para el trabajo de QA. `docs/qa/` y `tests/db/` no se mueven |

También se mantienen `CP-XXX`, `DEF-XXX`, severidad S1 a S4 y prioridad P1 a P4. Las reglas para Claude se limitan a QA, y el punto de partida son los requisitos, no la interfaz.

## 2. Cómo queda organizado

```text
docs/qa/                    Plan, matriz de riesgos, plantilla de defecto y severidad (sin cambios de lugar)
qa/
  README.md                 Índice, comandos y versión de origen del framework
  qa-framework.config.json
  00-standards/             Reglas de casos, datos y escrituras
  01-specifications/        Un archivo por épica: E1 a E6 y E8
  03-test-cases/            CP-001.md, CP-002.md, ...
  04-test-data/             Usuarios, vuelos y generador de 1.000 vuelos
  05-test-execution/        Resúmenes de ejecuciones formales
  06-defects/               Evidencia de defectos DEF-XXX
  07-automation/
    e2e/                    Playwright
    api/                    Colección Postman, entornos y Newman
    load/jmeter/            Medición formal
    load/k6/                Control corto
  scripts/                  Validación de casos, resultados y envío a Xray
.github/skills/qa-*/        Skills adaptados
.claude/commands/qa-*.md    Comandos de QA
.claude/rules/qa-framework.md   Reglas, solo para archivos de QA
```

**No se incorporan:** la integración con Azure DevOps, las *lanes*, el proyecto de API con Playwright, `AGENT-NEXT-STEPS.md`, `02-test-plans/` ni las plantillas que repiten las de `docs/qa/`.

### Qué cambia del framework

| Original | En este proyecto |
| --- | --- |
| Interfaz como fuente de verdad | Bases Técnicas, decisiones P-XX, historias GV y `contracts/openapi.yaml`, en ese orden. La interfaz se usa para verificar. Una contradicción se consulta al PO |
| Seis archivos por submódulo | Un archivo por épica, con enlaces al contrato. Solo describe lo que otro documento no diga |
| Crea reglas `RN-{MODULO}-NNN` | Usa las RF-AER y RN-AER existentes; no crea nuevas |
| Origen `UI-OBSERVED` | `REQUISITO`, `CONTRATO` u `OBSERVADO`. `PENDING-CODE` indica que falta implementarlo |
| 50 a 85 casos por submódulo | Regla de la sección 3 |
| `TC-…`, P0 a P3 | `CP-XXX`; prioridad Alta, Media o Baja según el riesgo |
| `DEF-{PREFIX}-NNN` | `DEF-XXX`, con S1 a S4 y P1 a P4 |
| Prohíbe rayas, comillas tipográficas y puntos suspensivos | No se aplica: el repositorio ya los usa. Sí se exige ortografía correcta |

Se conserva una regla central: **la prueba verifica lo que pide el requisito, no lo que hace hoy la aplicación**. Un defecto conocido se marca como fallo esperado y se vincula a su `DEF-XXX`.

## 3. Regla de cobertura según riesgo

Este es el texto que reemplaza la meta de 50 a 85 casos:

> No hay una cantidad objetivo de casos por módulo. El nivel del riesgo define qué se cubre:
>
> - **Alto (6 a 9):** caso positivo, negativos de cada regla, valores límite y permisos por rol. El flujo crítico se automatiza.
> - **Medio (3 a 4):** caso positivo y negativo principal. Se automatiza si se repite en cada regresión.
> - **Bajo (1 a 2):** un caso o una sesión exploratoria con objetivo.
>
> Un caso se agrega si cubre un requisito, una regla, un riesgo o una condición que otro caso no cubre. Si dos casos fallarían por la misma causa, se dejan como uno, con varios datos si hace falta.
>
> Los mínimos del plan de pruebas son un piso por épica: E1 7, E2 3, E3 7, E4 5, E5 5, E6 3 y E8 2, en total 32. El riesgo puede exigir más y no hay un máximo.

`qa/scripts/validar-casos.mjs` comprobará en CI lo que se puede medir:

- identificadores únicos y campos completos;
- cada RF y RN con al menos un caso;
- mínimos por épica;
- cada riesgo alto de producto con un caso positivo y uno negativo.

Hasta completar los 32 casos, los faltantes de cobertura se informan sin bloquear. Los errores de formato bloquean desde el inicio. Si un caso aporta algo distinto lo decide la revisión del PR.

### Formato de un caso

```markdown
---
id: CP-014
titulo: Rechazar un identificador repetido aunque cambie la fecha
epica: E3
requisitos: [RF-AER-06, RN-AER-03]
riesgos: [R-06]
jira: GV-39
prioridad: Alta
tipo: negativo
origen: REQUISITO
automatizacion: api
xray:
---

**Precondiciones:** …
**Datos:** …

| Paso | Acción | Resultado esperado |
| --- | --- | --- |
```

`xray` se completa con la clave de Jira al sincronizar.

## 4. Fases

Cada fase es un PR a `develop`, salvo donde se indica. Las fechas siguen los sprints del plan de pruebas.

| Fase | Contenido | Tarea | Cuándo | Depende de |
| --- | --- | --- | --- | --- |
| 0 | Acuerdos previos | GV-22 | 28 y 29/12 | PO |
| 1 | Base adaptada | GV-22 | Sprint 2 | Fase 0 |
| 2 | E2E de humo y checks obligatorios | GV-22 | Sprint 2 | Fase 1 |
| 3 | Especificaciones y casos | GV-27, 33, 39, 45, 51 y 57 | Sprint 2 y 3 | Fase 1 |
| 4 | API con Postman y Newman | GV-63, GV-64 | Sprint 2 | Fase 1; ejecución real con GV-26, GV-38 y GV-62 |
| 5 | Cobertura, arquitectura, SonarCloud y Pages | Tarea nueva | Sprint 3 | Fase 2 |
| 6 | Jira y Xray | Tarea nueva | Desde el 8/01 | Fases 3 y 4 |
| 7 | JMeter y k6 | GV-46, GV-76 | Sprint 3 y 4 | Consulta de vuelos (GV-44) |

**Si falta tiempo**, se protegen las fases 1 a 4 y JMeter. Se puede recortar, en este orden: k6 en CI, el envío automático a Xray y el bloqueo de SonarCloud.

### Fase 0. Acuerdos previos

- [x] Integrar el plan de pruebas, la matriz de riesgos y el mock de GV-20.
- [x] Aprobar este plan.
- [ ] Acordar el plan con Marta Navarro, asignada a GV-22, para no duplicar trabajo.
- [ ] Crear en Jira las tareas de las fases 5 y 6.

### Fase 1. Base adaptada

- [x] Generar los archivos con la versión 1.14.0 en una carpeta temporal y copiar solo lo que se usará. Registrar versión y origen en `qa/README.md`.
- [x] Configurar `qa-framework.config.json`: `CP-{NUM}`, `DEF-{NUM}`, español, roles, `https://qa.gestion-vuelos.keber.dev` y sin Azure ni meta de casos.
- [x] Adaptar los skills de análisis, especificación, casos, automatización, estabilización, mantenimiento y performance según la sección 2. La configuración no alcanza: los identificadores y prioridades están escritos en los skills.
- [x] Reemplazar el skill de API por uno de Postman/Newman, y el de Azure por uno de Jira y Xray.
- [x] Reducir `.claude/rules/qa-framework.md` de 21 KB a menos de 6 KB. Quitar *lanes*, Azure, PowerShell y la regla que obliga a leer pendientes al iniciar. Limitarlo así:

```yaml
---
paths:
  - "qa/**"
  - "docs/qa/**"
  - ".github/skills/qa-*/**"
---
```

- [x] Eliminar el archivo de instrucciones para Copilot, o limitarlo a `qa/**` si alguien del equipo lo usa.
- [x] Agregar a `.gitignore`: `qa/**/.auth/`, `qa/**/test-results/`, `qa/**/playwright-report/` y `qa/**/reportes/`.
- [x] Actualizar `README.md`, `docs/convenciones.md` y el plan de pruebas: los casos pasan de `tests/casos/` a `qa/03-test-cases/`, y se retira `tests/e2e`, que está vacía. Los datos de `tests/api/datos/` ([PR 22](https://github.com/keber/gestion-vuelos/pull/22)) pasan a `qa/04-test-data/` cuando ese PR esté integrado.
- [x] Documentar el choque entre la carpeta y la rama `qa`: usar `git switch qa` y `origin/qa`.

**Se acepta si:** no quedan `TC-`, `UI-OBSERVED`, metas de 50 a 85 ni referencias a Azure en los archivos incorporados; en una sesión nueva de Claude las reglas no aparecen al trabajar en `backend/` y sí en `qa/`; y CI sigue en verde.

### Fase 2. E2E de humo y checks obligatorios

- [x] Playwright con Chromium, Page Objects y dos perfiles: Administrador y Consulta. Sin *lanes*.
- [x] Humo: `/api/health` responde `ok` y la pantalla de ingreso muestra usuario y contraseña.
- [x] Nuevo job `QA smoke` en `ci.yml`: construye la imagen Docker, la levanta con una base limpia, ejecuta el humo y sube los reportes HTML y JUnit.
- [ ] Hacer obligatorios en Terraform `Frontend validation`, `Backend validation` y `QA smoke`. Hoy solo lo son `Terraform validation` y el origen de las promociones.

El check nuevo se hace obligatorio **después** de verlo correr en GitHub: exigir un nombre que no existe bloquea la rama. Va en un segundo PR y el PO aplica Terraform.

**Login:** los selectores son `#usuario` y `#clave`, en la ruta `/`. Hoy el frontend simula el acceso y no guarda la sesión, por lo que Playwright no puede reutilizarla entre pruebas. Cuando se conecte a la API se decidirá cómo iniciar sesión una vez por perfil, respetando los 30 minutos de inactividad.

**Se acepta si:** el humo pasa en local y en CI, y un PR de prueba con un test fallido no se puede integrar.

### Fase 3. Especificaciones y casos

- [ ] Redactar una especificación por épica desde los requisitos.
- [ ] Diseñar los casos con la regla de la sección 3, empezando por E1, E3 y E4. Meta del Sprint 2: al menos 20, entre positivos y negativos. Los 32 mínimos y los que exija el riesgo se completan en el Sprint 3.
- [ ] Crear `validar-casos.mjs`, con pruebas propias, y agregarlo a CI.
- [ ] Generar la matriz RF/RN → caso → resultado desde los archivos, para no mantenerla a mano.

Una persona revisa cada caso propuesto con IA y lo indica en el PR.

**Se acepta si:** la validación pasa y QA Manual puede ejecutar un caso sin preguntar datos que falten.

### Fase 4. API con Postman y Newman

- [ ] Importar `contracts/openapi.yaml` como punto de partida y ordenar la colección por épica.
- [ ] Entornos `mock`, `local`, `dev` y `qa`, sin contraseñas ni tokens.
- [ ] Obtener un token por rol al comenzar. Así se prueban el 403 de Consulta y el 401 sin sesión.
- [ ] Usar identificadores reservados `AND-9XX` y no modificar los vuelos de la semilla.
- [ ] Exigir código HTTP y contenido en cada petición. Una petición sin comprobaciones hace fallar la revisión.
- [ ] Nombrar cada comprobación con su caso: `CP-014 | responde 409`.
- [ ] Job `API tests`: levanta la API con SQLite restaurada, ejecuta Newman y entrega JUnit y HTML.
- [ ] Instalar Newman con versión fija en `qa/07-automation/api/`, aparte del producto y sin secretos de despliegue. La revisión con `npm audit` mostró 12 alertas altas y 1 crítica en sus dependencias.

El mock sirve para preparar la colección. **Un resultado contra el mock no cuenta como ejecución aprobada**, igual que en el plan de pruebas.

**Se acepta si:** cambiar un código esperado hace fallar CI, y dos ejecuciones seguidas dan el mismo resultado.

### Fase 5. Cobertura, arquitectura, SonarCloud y Pages

| Control | Implementación | Bloquea |
| --- | --- | --- |
| Cobertura del backend | `node --test` con lcov y JUnit | Sí, en cada PR |
| Cobertura del frontend | Vitest con V8 y lcov | Sí, en cada PR |
| Arquitectura | dependency-cruiser sobre el backend | Sí, en cada PR |
| SonarCloud en PR | Check del análisis | Informativo al comienzo |
| SonarCloud en `main` | Script que consulta el gate antes de publicar | Sí: detiene el despliegue a producción |
| Reportes | Artifacts en cada ejecución; GitHub Pages desde `main` | No |

- [ ] **Umbrales, tomados de `unicornt-store-backend`** (líneas/ramas): dominio 100/100, aplicación 100/95 y backend global 85/75. Dominio y aplicación se activan cuando existan esas capas. En el frontend se mide primero y se fija el valor real como piso.
- [ ] Incluir en la cobertura los archivos que ninguna prueba importa. Hoy `node --test` los omite: informa 98,9 % sin contar `server.ts` ni `restaurar.ts`.
- [ ] **Reglas de arquitectura:** el dominio no importa Fastify, SQLite ni otras capas; la aplicación no importa infraestructura; HTTP no accede a la base; sin ciclos. Se activan con las primeras capas de GV-26 y GV-62.
- [ ] Un solo proyecto de SonarCloud para frontend y backend, con el análisis automático desactivado.
- [ ] Publicar en Pages cobertura, API, E2E y arquitectura, sin tokens ni datos de sesión.

En `unicornt-store-backend`, el plan gratuito respondió 403 al consultar el gate fuera de `main`. Por eso, en `develop` y `qa` bloquean los controles propios. El primer análisis de `main` se revisa antes de activar el bloqueo, para no detener producción por deuda anterior.

No se copian Codecov ni las insignias con gist: agregan tres secretos y no suman un control.

**Se acepta si:** bajar la cobertura del umbral o importar una capa prohibida hace fallar el PR, y los reportes de `main` abren en Pages.

### Fase 6. Jira y Xray

La prueba gratuita de una app de Marketplace dura 30 días y es una por sitio. Conviene **activarla el 8 de enero**: cubre hasta el 7 de febrero, después del cierre del Sprint 4 (5 de febrero). Una suscripción mensual puede empezar a cobrarse al terminar, así que hay que cancelarla antes si no se continuará.

- [ ] Activar Xray, habilitar sus tipos de incidencia en GV y crear la clave de API.
- [ ] Vincular cada Test a su historia GV. RF y RN van como etiquetas, porque no existen como incidencias en Jira.
- [ ] Probar primero con tres casos: uno manual, uno de API y uno E2E.
- [ ] `sincronizar-xray.mjs`: crea o actualiza los Tests desde `qa/03-test-cases/` y guarda la clave en el archivo mediante un PR. Sin parámetros, solo muestra los cambios.
- [ ] `consolidar-resultados.mjs`: une los JUnit de Playwright y Newman por `CP-XXX`. Es necesario porque Newman informa cada comprobación por separado y Xray podría crear un Test por cada una.
- [ ] Enviar los resultados desde GitHub Actions a una Test Execution, con entorno y versión. Solo desde `develop` y `qa`, no desde PR.
- [ ] Exportar ejecuciones y evidencias antes del 5 de febrero.

**MCP:** el de Atlassian, ya conectado, sirve para historias, defectos y enlaces. No encontré un MCP oficial de Xray; los disponibles son de la comunidad y piden una clave con permisos de escritura. Para pasos y resultados propongo la API oficial de Xray mediante los dos scripts. Un MCP de la comunidad se puede evaluar durante la prueba, después de revisar su código.

**Defectos:** el estado se lleva en Jira, con `DEF-XXX` en el título. `qa/06-defects/` guarda solo la evidencia que deba quedar en el repositorio.

**Se acepta si:** un resultado de CI aparece en el Test correcto, repetir la sincronización no crea duplicados y todo sigue disponible en Git sin Xray.

### Fase 7. JMeter y k6

| | JMeter | k6 |
| --- | --- | --- |
| Papel | Medición formal | Control corto |
| Escenario | P-01: 20 usuarios, 15 s de subida y 2 min | 5 usuarios durante 30 s |
| Datos | 1.000 vuelos en 30 días | Los mismos |
| Dónde | Local, con la imagen Docker | GitHub Actions, en promociones a `qa` y a pedido |
| Criterio | Todas las respuestas válidas en 3 s o menos y errores bajo 1 %. Informa el p95 | p95 bajo 3 s y errores bajo 1 % |
| Resultado | Informe HTML, `.jtl` y resumen | Resumen en la ejecución |

- [ ] Crear un generador de 1.000 vuelos, con resultado repetible.
- [ ] Crear `consulta-vuelos.jmx` con filtros combinados, parámetros externos y ejecución sin interfaz.
- [ ] Ajustar el ejecutor de k6 para aceptar `127.0.0.1`. Hoy solo admite el host de QA y rechaza la prueba local. Producción sigue prohibida.
- [ ] Agregar k6 al plan de pruebas como control corto en CI. JMeter ya figura como herramienta de performance.
- [ ] Ejecutar JMeter en el Sprint 3 y repetir en el cierre.

El control de k6 no reemplaza la medición formal: los equipos de GitHub Actions varían entre ejecuciones.

**Se acepta si:** el informe indica versión, equipo, datos y escenario, y otra persona puede repetir la medición con un comando.

## 5. Lo que necesita al PO

| Cuándo | Acción |
| --- | --- |
| Fase 0 | Crear las dos tareas |
| Fase 2 | Aplicar Terraform con los checks obligatorios |
| Fase 5 | Crear el proyecto en SonarCloud, cargar `SONAR_TOKEN` y habilitar GitHub Pages |
| Fase 6 | Activar Xray, cargar `XRAY_CLIENT_ID` y `XRAY_CLIENT_SECRET`, y decidir si se cancela |

Los secretos se cargan directamente en GitHub, nunca en el repositorio ni por chat.

## 6. Riesgos del plan

| Riesgo | Respuesta |
| --- | --- |
| La API se retrasa y las pruebas quedan sin ejecutar | Diseñar casos y colección con el contrato y el mock; no contarlos como aprobados |
| Configurar herramientas quita tiempo a los casos | Fase 3 en paralelo desde la fase 1 y orden de recorte definido |
| La prueba de Xray vence antes de la defensa | Activarla el 8 de enero y exportar antes del 5 de febrero. Confirmar la fecha de la defensa |
| El equipo no conoce el framework | Guía breve en `qa/README.md` y un caso completo como ejemplo |
| Las adaptaciones no reciben mejoras del framework | Aceptado en la decisión 1. Un cambio puntual se copia a mano |

## 7. Verificado y por confirmar

**Probado:** la instalación de la versión 1.14.0 en una copia no modifica archivos existentes; el choque de `git checkout qa`; el rechazo de k6 a `127.0.0.1`; los checks obligatorios actuales en GitHub; y la importación del contrato en Postman.

**Por confirmar:** la carga de las reglas con `paths:` en una sesión real, la importación de resultados a Xray, las condiciones de su plan al terminar la prueba y los límites actuales de SonarCloud.

Fuentes: [pruebas de apps de Marketplace](https://www.atlassian.com/licensing/purchase-licensing.jsp), [planes de SonarQube Cloud](https://docs.sonarsource.com/sonarqube-cloud/administering-sonarcloud/managing-subscription/subscription-plans) y [`unicornt-store-backend`](https://github.com/keber/unicornt-store-backend).
