# Plan de pruebas

| Campo | Detalle |
| --- | --- |
| Proyecto | Simulador de Gestión de Vuelos |
| Versión | 1.0, aprobada por el PO |
| Fecha | 28 de diciembre de 2026 |
| Hito | Sprint 1, fase "Estrategia y plan QA" del curso (semanas 3 y 4) |
| Tarea | [GV-21](https://tpruebaqa.atlassian.net/browse/GV-21) |
| Documento base | Bases Técnicas – Proyecto Tráfico Aéreo v1.0 |
| Reemplaza | Versión 0.1, adjunta en GV-21 |

## 1. Propósito y alcance

Define qué se prueba en el simulador, cómo, con qué datos y con qué criterios se empieza y se termina.

**Se prueba:** los 10 requerimientos funcionales (RF-AER-01 a 10), las 7 reglas de negocio (RN-AER-01 a 07) y los requerimientos técnicos: API, códigos HTTP, roles, tiempo de consulta y evidencias.

**No se prueba:** seguimiento en tiempo real, mapas, integraciones con sistemas reales, ventas, tripulaciones, mantenimiento, matrículas de aeronaves ni funciones de IA en el producto (P-07).

**Exclusión declarada por el PO (28/12/2026):** programar un vuelo con salida en el pasado. Ninguna fuente define si debe aceptarse o rechazarse, así que no se prueba y ninguno de los dos comportamientos se registra como defecto. Si se define una regla, se agrega el caso ([GV-39](https://tpruebaqa.atlassian.net/browse/GV-39)).

**Tampoco se prueban**, porque quedan fuera del MVP: el autorregistro, el cambio de contraseña y listar, editar o desactivar usuarios desde la aplicación (GV-23).

Tobalaba (SCTB) es el aeródromo principal y Vitacura (SCLC), el de enlace. Los nombres y códigos de los aeródromos son reales; los vuelos, aerolíneas, usuarios y horarios son ficticios (P-10).

## 2. Objetivos de calidad

- Cada RF y RN tiene al menos un caso vinculado y con resultado.
- Las reglas de integridad se prueban con casos positivos y negativos.
- Los permisos se verifican en la interfaz y en la API.
- La consulta responde en 3 s como máximo con la carga de referencia.
- Los flujos críticos quedan automatizados, con comprobaciones reales del resultado.

## 3. Qué se prueba y con qué prioridad

La prioridad surge de la [matriz de riesgos](matriz-riesgos.md). Los mínimos suman 32 casos; el curso exige al menos 20, entre positivos y negativos.

| Épica | Funcionalidad | Requisitos | Riesgos | Prioridad | Casos mínimos |
| --- | --- | --- | --- | --- | --- |
| E1 | Usuarios, acceso y roles | RF-AER-01, 02; RN-AER-05 | R-10, R-18 | Alta | 7 |
| E2 | Catálogos | RN-AER-01 | R-11 | Media | 3 |
| E3 | Programación de vuelos y duplicados | RF-AER-05, 06; RN-AER-01, 02, 03, 06 | R-06, R-07, R-17 | Alta | 7 |
| E4 | Consulta y filtros | RF-AER-03, 04; RN-AER-06 | R-07, R-16, R-19 | Alta | 5 |
| E5 | Modificación, retraso, cancelación y estados | RF-AER-07, 08; RN-AER-05, 07 | R-12 | Alta | 5 |
| E6 | Confirmaciones, historial y auditoría | RF-AER-09, 10; RN-AER-04, 07 | R-09 | Alta | 3 |
| E8 | Panel administrativo | RF-AER-07, 08; RN-AER-05 | R-10 | Media | 2 |

La épica E7 (API y códigos HTTP) se cubre desde los casos de las demás, contra [`contracts/openapi.yaml`](../../contracts/openapi.yaml).

### Reglas que fijan el resultado esperado

| Tema | Regla | Origen |
| --- | --- | --- |
| Usuarios | Solo los crea un Administrador. Nombre, usuario, correo, contraseña y rol obligatorios. Sin autorregistro | P-04, P-05 |
| Contraseña | De 10 a 64 caracteres y hasta 72 bytes, con mayúscula, minúscula y dígito, sin el nombre de usuario en ninguna combinación de mayúsculas | P-12, GV-88 |
| Acceso | El usuario no distingue mayúsculas ni espacios en los extremos. 5 fallos seguidos bloquean 15 minutos: 423 con `Retry-After`. Los demás fallos responden el mismo 401 | P-12 |
| Sesión | Vence a los 30 minutos sin actividad o a las 8 horas | P-12 |
| Identificador | Aerolínea, guion y tres dígitos (`AND-104`). Sin distinguir mayúsculas; repetido responde 409 | P-06 |
| Rutas | SCTB o SCLC en un extremo. SCSN ↔ SCVM responde 400 | P-08 |
| Aeronave | Opcional; si se indica, el modelo debe estar activo | P-11 |
| Estados | 9 transiciones válidas; las 11 restantes responden 409. Cancelado y Aterrizado no admiten cambios | P-03 |
| Retraso | Exige motivo y nueva salida posterior. Se permite un segundo retraso. Es la única forma de postergar la salida: al editar responde 400 | GV-47, GV-50 |
| Motivo | De 5 a 200 caracteres, sin contar los espacios de los extremos, que se quitan al guardar | GV-50, GV-59 |
| Cambios simultáneos | Si el vuelo cambió desde que se leyó, el segundo cambio responde 409 y no se guarda | GV-50 |
| Cancelación | Exige motivo. Conserva el vuelo y su historial | P-02, GV-50 |
| Consulta | Abre con todos los vuelos. Filtros combinables, orden por salida y luego por identificador. Sin resultados: 200 y lista vacía | GV-41 |
| Horarios | Se escriben y guardan en UTC. Se muestran en UTC y en hora local de cada aeródromo | GV-36 |
| Trazabilidad | Una confirmación por operación. El historial incluye la creación | P-02, GV-53 |
| Auditoría | Operaciones sobre vuelos, creación de usuarios, accesos e intentos sin permiso. No se auditan los rechazos por datos inválidos (400) ni por conflicto (409), ni los cambios en catálogos | GV-53 |
| Validaciones | 400; no se usa 422 | GV-59 |

## 4. Estrategia

| Tipo | Objetivo | Herramienta | Desde |
| --- | --- | --- | --- |
| Integridad de datos | Restricciones y disparadores de la base | `tests/db/verificar_modelo.py` | Ya disponible |
| Unitarias y componentes | Reglas y pantallas del frontend, y base del backend | Pruebas de cada proyecto, en CI | Ya disponible |
| Humo | El sitio carga y la API responde | Playwright | Sprint 2 |
| Funcional | Criterios de aceptación de cada historia | Manual y Playwright | Sprint 2 |
| API | Datos válidos, inválidos, errores y contrato | Postman y Newman | Sprint 2 |
| Seguridad básica | 401, 403, bloqueo, sesión y datos sensibles ausentes en las respuestas | Postman y Playwright | Sprint 2 |
| Exploratoria y UX | Filtros, estados y claridad de los mensajes | Manual, en sesiones con objetivo | Sprint 2 |
| Regresión | Flujos críticos en cada PR | Playwright y Newman en CI | Sprint 3 |
| Performance | Consulta en 3 s o menos | JMeter | Sprint 3; primera medición antes si existe el endpoint |

**Técnicas:** partición de equivalencias y valores límite para campos y fechas, tabla de decisión para permisos y matriz de transiciones para estados.

**Flujo crítico a automatizar:** crear usuario → acceso → programar → filtrar → retrasar → cancelar → revisar historial. Cada paso comprueba el código HTTP o el texto esperado, no solo que la pantalla abra.

**Navegadores:** Chromium en cada PR. Firefox se agrega solo en la regresión final.

**Uso de IA:** se puede usar para proponer casos, datos y scripts. Una persona los revisa antes de integrarlos y lo indica en el PR.

### Primer incremento

| Criterio | Prueba |
| --- | --- |
| CA-01 | Administrador registra `AND-104` de SCLC a SCTB: 201 y queda guardado. Repetirlo: 409 |
| CA-02 | Consulta filtra Llegadas SCTB por fecha, aerolínea o estado: resultados en 3 s o menos, con hora UTC y hora local del aeródromo, sin botón de edición |
| CA-03 | Administrador retrasa `AND-104` con motivo: confirmación visual e historial con autor, fecha UTC, estado previo y nuevo |

### Performance

Escenario aprobado en P-01: 20 usuarios virtuales concurrentes, 15 s de subida y 2 minutos sostenidos de `GET /vuelos` con filtros combinados, sobre 1.000 vuelos ficticios distribuidos en 30 días.

Se aprueba si **todas las consultas válidas responden en 3 s o menos** y los errores HTTP son menos del 1 %. También se registra el p95. La prueba se ejecuta en local con la imagen Docker, para no cargar el servidor compartido.

## 5. Entornos

| Entorno | Uso en QA |
| --- | --- |
| Local | Desarrollo de pruebas, performance y casos que alteran muchos datos |
| [dev](https://dev.gestion-vuelos.keber.dev) | Humo e integración temprana |
| [qa](https://qa.gestion-vuelos.keber.dev) | Ejecución formal, con la versión registrada desde `/api/health` |
| [Producción](https://gestion-vuelos.keber.cl) | Solo humo, sin crear datos |

El mock oficial usa **JSON Server** y vive en [`mocks/`](../../mocks) ([GV-20](https://tpruebaqa.atlassian.net/browse/GV-20)). Sigue las rutas y los campos del [contrato](../../contracts/openapi.yaml), guarda los cambios y se reinicia con un comando.

| Se prueba con | Qué |
| --- | --- |
| Mock | Preparar la colección de API y los scripts, y revisar pantallas, filtros y formato de las respuestas |
| API real | Acceso y permisos (GV-26), duplicados y validaciones (GV-38), persistencia (GV-62), transiciones de estado y performance |

El mock no valida ni aplica reglas. Por eso, **un resultado contra el mock no cuenta como ejecución aprobada** de un caso. Prism puede usarse como ayuda opcional para comparar respuestas con el contrato.

**Situación al 27 de diciembre:** la API solo implementa `/api/health` y el frontend usa datos de ejemplo.

## 6. Datos de prueba

El set debe seguir el catálogo aprobado (P-08, P-09 y P-11):

| Dato | Contenido |
| --- | --- |
| Usuarios | 1 Administrador y 2 Consulta, con correos del dominio ficticio `simulador.test` |
| Aeródromos | SCTB, SCLC, SCSN y SCVM activos; SCF9 inactivo |
| Aerolíneas | AND, PSU, CEX y ACW |
| Aeronaves | Seis modelos activos y Antonov An-2 inactivo |
| Vuelos | Los cinco estados y los cuatro aeródromos activos |

**Casos negativos obligatorios:** aeródromo inexistente, aeródromo inactivo (SCF9), ruta no permitida (SCSN ↔ SCVM), origen igual a destino, identificador duplicado, identificador con otro prefijo, campo obligatorio vacío, llegada anterior a la salida, horario sin UTC, modelo inactivo y usuario Consulta que intenta modificar. Las peticiones y los errores esperados están en [`qa/04-test-data/`](../../qa/04-test-data/README.md).

**Brechas actuales:**

- La semilla de la API ya sigue el catálogo aprobado, pero el frontend todavía usa catálogos de ejemplo. Se corrige al conectarlo con la API.
- El set adjunto en GV-21 cubre los cuatro aeródromos, pero no trae usuarios ni casos negativos, y usa un correo `@dgac.cl`. El mock de GV-20 lo incorpora al repositorio con usuarios y autores ficticios.

**Reinicio:** en local, `npm --prefix mocks run reset` para el mock y `npm --prefix backend run db:restaurar` para la API. En `dev` y `qa` lo ejecuta quien administra el servidor ([guía](../despliegue.md#datos)).

## 7. Criterios de entrada y salida

| Entrada | Salida |
| --- | --- |
| Historia con criterios de aceptación y sin decisiones abiertas del PO | Todos los casos de prioridad alta ejecutados |
| Casos diseñados y vinculados a su RF o RN | Cada RF y RN con cobertura, o con una excepción aprobada por el PO |
| Datos de prueba restaurados y alineados con el catálogo | Sin defectos S1 ni S2 abiertos |
| Versión desplegada identificada | Flujos críticos automatizados y regresión sin fallos |
| Prueba de humo correcta | Performance dentro del criterio de la sección 4 |
| | Evidencias exportadas e informe final entregado |

**Se suspende la ejecución** si falla el humo, si un defecto S1 bloquea el flujo o si los datos no se pueden restaurar. Se retoma con una versión nueva y repitiendo el humo.

## 8. Defectos, evidencias y trazabilidad

- Los defectos usan la [plantilla](plantilla-defecto.md) y la escala de [severidad y prioridad](severidad-prioridad.md). QA propone la severidad y la prioridad se acuerda con el PO.
- Los casos se guardan en `qa/03-test-cases/` como `CP-XXX`, con su RF o RN y su tarea Jira. La cobertura depende del riesgo y los mínimos de la sección 3 son un piso, no un tope ([regla](../../qa/00-standards/casos-de-prueba.md)).
- Cada ejecución registra fecha, entorno, versión, resultado y evidencia.
- La hoja Trazabilidad del backlog enlaza requisito, caso y resultado, y se actualiza al cierre de cada sprint.

## 9. Responsabilidades

| Rol | Responsabilidad |
| --- | --- |
| Product Owner | Aprobar el plan, los riesgos y las excepciones; decidir la aceptación |
| Scrum Master | Seguir los riesgos y despejar bloqueos |
| QA Manual | Casos, datos, ejecución manual, defectos y trazabilidad |
| QA Automatizador | Playwright, Newman, performance y su ejecución en CI |
| Frontend y Backend | Pruebas de su código, corrección de defectos y versión estable para QA |

## 10. Calendario y entregables

El cronograma se lleva en Jira. Los sprints siguen la modalidad de 10 semanas del curso, contadas desde el 30 de noviembre de 2026.

| Sprint | Fechas | Hito del curso | Entregables de QA |
| --- | --- | --- | --- |
| 0 | 30/11 al 11/12 | **Matriz de riesgos** | Matriz de riesgos y alcance acordado |
| 1 | 14/12 al 25/12 | **Plan de pruebas aprobado** | Estrategia, plan y criterios de entrada y salida |
| 2 | 28/12 al 08/01 | **API mock operativa** | Escenarios, al menos 20 casos, set de datos y colección de API |
| 3 | 11/01 al 22/01 | **Suite automatizada** | Regresión, performance, ejecución integral y defectos |
| 4 | 25/01 al 05/02 | **Informe final y defensa** | Informe de hasta 10 páginas, matriz de trazabilidad y presentación de 15 a 20 minutos |

La matriz de riesgos y este plan se entregaron después de lo previsto. El [registro del cronograma](../cronograma.md) compara lo planificado con lo real.

## 11. Riesgos

Los riesgos y su seguimiento están en la [matriz de riesgos](matriz-riesgos.md). Los de nivel 9 son: poco tiempo para probar (R-04) e integración tardía (R-08).

## 12. Decisiones del PO

| Tema | Decisión | Fecha |
| --- | --- | --- |
| Mock | JSON Server, porque es el que nombran el criterio de GV-20 y los documentos del curso | 27/12/2026 |
| Performance | JMeter | 28/12/2026 |
| Navegadores | Chromium en cada PR; Firefox solo en la regresión final | 28/12/2026 |
| Horarios | Escribir en UTC y mostrar al lado la hora local de cada aeródromo | 28/12/2026 |
| Usuarios | Solo un Administrador crea usuarios; se descarta el autorregistro | 28/12/2026 |
| Consulta | La pantalla abre con todos los vuelos; el panel administrativo, con los de hoy | 29/12/2026 |
| Postergar la salida | Solo con Retrasar, para que siempre quede el motivo. Editar permite adelantarla | 30/12/2026 |
| Motivo al cancelar | Obligatorio, exigido por la API. Precisa lo que P-02 pide registrar | 30/12/2026 |
| Espacios en el motivo y en los catálogos | Se quitan los de los extremos, en lugar de rechazarlos | 30/12/2026 |
| Auditoría de rechazos | Los 400 y los 409 no se auditan | 30/12/2026 |
| Nombres de los catálogos | No se repiten en aeródromos, aerolíneas ni modelos; lo exige la API. Un nombre que solo cambia en tildes cuenta como repetido | 31/12/2026 |
| Intentos sin permiso | Se auditan como `access_denied`, salvo en vuelos y usuarios, que llevan la acción de la operación | 31/12/2026 |
| Zona horaria de un aeródromo | `Región/Ciudad` o `UTC` | 31/12/2026 |
| Auditoría de catálogos | Fuera del MVP; queda como oportunidad de mejora en [GV-93](https://tpruebaqa.atlassian.net/browse/GV-93) | 30/12/2026 |
| Vuelos en el pasado | Fuera del alcance de las pruebas (sección 1) | 28/12/2026 |
| Cronograma | Jira en lugar de ClickUp, aceptado por el instructor | 28/12/2026 |

## 13. Cambios respecto de la versión 0.1

- Se incorporan las decisiones P-01 a P-12, que ya están cerradas.
- Los riesgos pasan a un documento propio, con probabilidad, impacto y nivel.
- JSON Server se mantiene como mock, ahora en `mocks/` y con las rutas y los campos del contrato. El comando `mock:reset` pasa a ser el de la sección 6; `seed:validate`, la validación automática de los datos, todavía no existe. Las reglas de negocio ya no se agregan al mock: se prueban en la API con SQLite.
- Se agregan entornos, responsabilidades, criterios de suspensión, casos mínimos y los hitos del curso.
- API, seguridad básica y pruebas funcionales se ajustan a lo que ya está disponible.

## 14. Aprobación

| Rol | Nombre | Fecha | Decisión |
| --- | --- | --- | --- |
| Product Owner | Keber Flores | 28/12/2026 | Aprobado |
