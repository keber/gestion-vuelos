# Matriz de riesgos

| Campo | Detalle |
| --- | --- |
| Versión | 1.6, aprobada por el PO; puntajes por validar con el equipo |
| Fecha | 29 de diciembre de 2026 |
| Hito | Sprint 0, fase "Negocio y riesgos" del curso (semanas 1 y 2) |
| Tarea | [GV-21](https://tpruebaqa.atlassian.net/browse/GV-21) |
| Relacionado | [Plan de pruebas](plan-de-pruebas.md) |

Reúne los riesgos de producto y de proyecto que orientan qué se prueba primero. Los requisitos (RF-AER, RN-AER) son los de las Bases Técnicas v1.0 y las decisiones (P-XX), las de la hoja "Pendientes PO" del backlog.

## Escala

| Valor | Probabilidad | Impacto |
| --- | --- | --- |
| 1 | Baja: poco esperable con lo que existe hoy | Bajo: molestia o demora menor |
| 2 | Media: puede ocurrir durante el proyecto | Medio: afecta una función o un entregable, con alternativa |
| 3 | Alta: ya hay señales o es lo esperable | Alto: incumple una regla de negocio, un hito o el SLA |

Nivel = probabilidad × impacto: **Bajo** de 1 a 2, **Medio** de 3 a 4 y **Alto** de 6 a 9. Un riesgo alto exige mitigación con responsable y casos de prioridad alta.

**Pendiente:** validar con el equipo los puntajes de probabilidad e impacto, que son una propuesta inicial. Si cambian, se actualiza la prioridad de los casos en el plan.

## Riesgos abiertos

| ID | Tipo | Riesgo | Señal actual | P | I | Nivel |
| --- | --- | --- | --- | --- | --- | --- |
| R-04 | Proyecto | El desarrollo del simulador consume el tiempo de las pruebas | La API solo expone `/api/health` y las tareas de backend del Sprint 1 siguen por hacer | 3 | 3 | **9 Alto** |
| R-08 | Proyecto | Frontend, API y base se integran tarde y aparecen diferencias al final | El acceso y la consulta de vuelos ya usan la API (GV-25 y GV-43). Faltan las escrituras de vuelos y de catálogos, y Administración todavía muestra catálogos en memoria | 3 | 3 | **9 Alto** |
| R-09 | Producto | El historial queda incompleto y no permite reconstruir un cambio (RN-AER-04, RF-AER-10) | El modelo v0.5 registra la creación y agrupa los cambios de cada operación. Falta la API, que debe exigir motivo en un segundo retraso | 2 | 3 | **6 Alto** |
| R-06 | Producto | Se crean operaciones duplicadas (RN-AER-03) | La base ya rechaza `and-104` y los repetidos. Falta que la API normalice el identificador y responda 409 | 2 | 3 | **6 Alto** |
| R-01 | Proyecto | El alcance deriva hacia un sistema de seguimiento tipo AirNav | Registrado en el reporte de brecha de alcance | 2 | 3 | **6 Alto** |
| R-07 | Producto | Los horarios se guardan o muestran mal entre UTC y la hora local del aeródromo (RN-AER-06) | La fecha del filtro se interpreta en `America/Santiago` y se compara en UTC | 2 | 3 | **6 Alto** |
| R-10 | Producto | Un usuario Consulta ejecuta acciones de Administrador (RN-AER-05) | La interfaz usa el rol que informa la API y ya no tiene selector (GV-25). La API exige Administrador para crear usuarios; faltan las escrituras de vuelos y de catálogos | 2 | 3 | **6 Alto** |
| R-17 | Producto | Se programa un vuelo con aerolínea, aeródromo, modelo o ruta que no corresponde (RN-AER-01, RN-AER-02, P-08) | La base ya valida rutas y catálogos activos. Falta que la API responda 400. El formulario ya ofrece los registros activos de la API, pero todavía no guarda (GV-43) | 2 | 3 | **6 Alto** |
| R-18 | Producto | Se exponen contraseñas o tokens, o alguien usa una cuenta o sesión que no le corresponde (P-12) | La API aplica bloqueo, vencimiento y revocación de la sesión (GV-26) y el frontend ya la usa (GV-25). `qa` acepta la contraseña pública de `admin.qa`, riesgo aceptado por el PO (GV-95) | 2 | 3 | **6 Alto** |
| R-05 | Proyecto | Hay requisitos sin casos o casos sin requisito | La hoja Trazabilidad todavía no tiene casos de prueba | 2 | 2 | 4 Medio |
| R-11 | Datos | Las pruebas usan datos distintos del catálogo aprobado | La semilla ya sigue el catálogo y CI comprueba que coincida con el mock. Los vuelos, filtros y formularios usan los catálogos de la API (GV-43); Administración todavía muestra otros de ejemplo | 2 | 2 | 4 Medio |
| R-12 | Producto | Se aceptan transiciones prohibidas o cambios en vuelos terminados (RF-AER-08) | La base ya bloquea las 11 transiciones prohibidas y todo cambio en un estado final. Falta que la API responda 409 | 2 | 2 | 4 Medio |
| R-19 | Producto | La consulta omite vuelos o muestra otros que no corresponden (RF-AER-03, RF-AER-04) | `GET /vuelos` ya funciona (GV-44) y la pantalla envía a la API los cuatro filtros (GV-43). Falta ejecutar los casos de QA completos | 2 | 2 | 4 Medio |
| R-14 | Proyecto | Un cambio de esquema borra los datos o evidencias de un entorno | No hay migraciones: cada cambio obliga a restaurar la semilla | 2 | 2 | 4 Medio |
| R-15 | Proyecto | Se aceptan casos o datos generados con IA sin revisión | El curso anticipa datos incoherentes y casos solo de camino feliz | 2 | 2 | 4 Medio |
| R-16 | Producto | La consulta supera 3 s con la carga de referencia (P-01) | El endpoint ya funciona y usa índices (GV-44); falta medirlo con esa carga (GV-46) | 1 | 3 | 3 Medio |

## Respuesta

| ID | Mitigación | Cómo se comprueba | Responsable |
| --- | --- | --- | --- |
| R-04 | Priorizar el flujo mínimo: acceso, programar y consultar. Mover lo demás si no cabe. Diseñar los casos con el contrato, sin esperar la API | Revisión de carga en cada planificación | Scrum Master |
| R-08 | Usar `contracts/openapi.yaml` como única referencia y conectar frontend y API desde el primer endpoint | Pruebas de API contra el contrato y humo E2E en `dev` | Backend y Frontend |
| R-09 | Registrar cada operación desde la API con autor, fecha y motivo. El esquema quedó alineado con el contrato en GV-62 | Crear, retrasar dos veces y cancelar: revisar autor, fecha UTC, valor previo, valor nuevo y motivo | Backend y QA Manual |
| R-06 | Normalizar el identificador en la API. La base ya exige el formato `AND-104` y su unicidad | Repetir con mayúsculas, minúsculas, espacios, otra fecha y otra ruta: 409 y un solo registro | Backend y QA Automatizador |
| R-01 | Alcance limitado a RF y RN. Lo nuevo pasa por control de cambios | Revisión del backlog en cada planificación | PO |
| R-07 | Guardar siempre en UTC y mostrar la zona | Vuelos cercanos a medianoche en Chile, llegada al día siguiente y horario sin `Z` | Backend, Frontend y QA Manual |
| R-10 | Autorizar en la API aunque la interfaz oculte los botones y quitar el selector de rol al conectar el acceso real | Tabla de decisión por rol: 401 sin sesión y 403 con Consulta, también por URL directa | Backend y QA Automatizador |
| R-17 | Validar catálogo, extremos y ruta en la API, y ofrecer en el formulario solo registros activos del catálogo aprobado | Las 10 rutas permitidas responden 201. Códigos inexistentes o inactivos, extremos iguales y SCSN ↔ SCVM responden 400 | Backend, Frontend y QA Manual |
| R-18 | Aplicar la política P-12 en la API: hash bcrypt, bloqueo, vencimiento y revocación. No registrar contraseñas ni tokens | 423 al quinto fallo, 401 con sesión vencida o cerrada, mismo 401 para toda credencial inválida y búsqueda de datos sensibles en respuestas y registros | Backend y QA Automatizador |
| R-05 | Ningún caso se aprueba sin su RF o RN | Revisión de la hoja Trazabilidad al cierre de cada sprint | QA Manual |
| R-11 | Usar el set de `mocks/db.seed.json` en la semilla y las pruebas, y conectar el frontend con los catálogos de la API | Validación automática de la semilla en CI | QA Manual y Backend |
| R-12 | Aplicar la matriz de P-03 en la API. La base ya la hace cumplir | 9 transiciones válidas y 11 prohibidas; editar un vuelo Cancelado y uno Aterrizado: 409 | Backend y QA Manual |
| R-19 | Aplicar los filtros en la API según GV-41 y mostrar en pantalla solo lo que responde | Cada filtro y sus combinaciones devuelven exactamente los vuelos esperados de la semilla. Un filtro inválido responde 400 | Backend, Frontend y QA Manual |
| R-14 | Avisar antes de restaurar y exportar las evidencias fuera del entorno | Restaurar `dev` y comparar con la semilla | Backend |
| R-15 | Una persona revisa cada caso o dato generado y lo registra en el PR | Revisión de casos negativos y coherencia de rutas | QA Manual |
| R-16 | Medir en cuanto exista la consulta, sin esperar al Sprint 3 | JMeter con el escenario de P-01 | QA Automatizador y Backend |

## Riesgos cerrados

| ID | Riesgo | Motivo del cierre |
| --- | --- | --- |
| R-02 | Estados y transiciones sin definir | P-03 cerrada: 5 estados y 9 transiciones ([GV-47](https://tpruebaqa.atlassian.net/browse/GV-47)) |
| R-03 | Carga de referencia sin definir | P-01 cerrada: 20 usuarios, 1.000 vuelos y 2 minutos ([GV-41](https://tpruebaqa.atlassian.net/browse/GV-41)) |
| R-13 | Se integra código con pruebas fallidas | Desde el 28/12/2026, `develop`, `qa` y `main` exigen las validaciones de frontend, backend, Terraform y humo, sin excepciones por usuario ([PR #26](https://github.com/keber/gestion-vuelos/pull/26)). El [PR #27](https://github.com/keber/gestion-vuelos/pull/27), con una prueba fallida a propósito, quedó bloqueado. Se reabre si se retira una validación o si una suite nueva, como la de API ([GV-64](https://tpruebaqa.atlassian.net/browse/GV-64)), no queda como obligatoria |

Los identificadores R-01 a R-05 se conservan del plan de pruebas v0.1. R-17 se agregó el 28/12/2026, al diseñar los casos de E3 ([GV-39](https://tpruebaqa.atlassian.net/browse/GV-39)), y R-18, al diseñar los de E1 ([GV-27](https://tpruebaqa.atlassian.net/browse/GV-27)). R-19 se agregó el 29/12/2026, al diseñar los de E4 ([GV-45](https://tpruebaqa.atlassian.net/browse/GV-45)). Sus puntajes son una propuesta.

## Seguimiento

**29/12/2026:** con el modelo de datos v0.5 ([PR #30](https://github.com/keber/gestion-vuelos/pull/30)) se actualizaron R-06, R-08, R-09, R-11, R-12 y R-17. R-06 y R-09 bajan de 9 a 6 y R-11, de 6 a 4. Son una propuesta, como los demás puntajes.

La matriz se revisa en cada planificación y revisión de sprint. Un riesgo que se concreta se registra como defecto si afecta al producto, o como bloqueo en Jira si afecta al proyecto.

## Aprobación

| Rol | Nombre | Fecha | Decisión |
| --- | --- | --- | --- |
| Product Owner | Keber Flores | 28/12/2026 | Aprobada, con la validación de puntajes pendiente |
