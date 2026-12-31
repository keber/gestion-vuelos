# Cronograma: planificado y real

| Campo | Detalle |
| --- | --- |
| Corte | 30 de diciembre de 2026 |
| Tarea | [GV-18](https://tpruebaqa.atlassian.net/browse/GV-18) |
| Línea base | Planilla PMO exportada el 16/12/2026 (adjunta en GV-18) y hoja "Sprints" del backlog |

Compara lo que se planificó con lo que ocurrió. **La línea base no se modifica:** si el equipo acuerda un plan nuevo, se agrega como otra versión, con su fecha y motivo.

## Resumen

- El Sprint 0 cerró 18 días después de lo planificado y su hito, la matriz de riesgos, se aprobó con 17 días de atraso.
- El hito del Sprint 1, el plan de pruebas, se aprobó con 3 días de atraso. El sprint sigue abierto, con 11 de 45 puntos completados.
- Del hito del Sprint 2 ya están el mock, los casos y el set de datos. Falta la colección de API.

## Sprints

| Sprint | Planificado | Inicio real | Cierre real | Puntos completados | Situación |
| --- | --- | --- | --- | --- | --- |
| 0 | 30/11 al 11/12 | 15/12 ¹ | 29/12 ² | 10 de 14 | Cerrado. GV-18 y GV-19 pasaron al Sprint 2 |
| 1 | 14/12 al 25/12 | 15/12 ¹ | — | 11 de 45 | Abierto y vencido |
| 2 | 28/12 al 08/01 | — | — | — | Sin iniciar |
| 3 | 11/01 al 22/01 | — | — | — | Planificado |
| 4 | 25/01 al 05/02 | — | — | — | Planificado |

¹ Día en que se cargaron las tareas en Jira. Hubo trabajo anterior fuera de Jira: el primer plan de pruebas tiene fecha 21/11, el backlog se creó el 10/12 y el repositorio, el 11/12.

² Se reabrió y volvió a cerrar el 30/12 para corregir un problema del tablero (ver [Cambios hechos en Jira](#cambios-hechos-en-jira)).

## Hitos del curso

| Sprint | Hito o entregable | Planificado | Real | Desvío |
| --- | --- | --- | --- | --- |
| 0 | Matriz de riesgos aprobada | 11/12 | 28/12 | 17 días de atraso |
| 1 | Plan de pruebas aprobado | 25/12 | 28/12 | 3 días de atraso |
| 2 | Mock de la API operativo | 08/01 | 27/12 | 12 días de adelanto |
| 2 | Set de datos | 08/01 | 28/12 | 11 días de adelanto |
| 2 | Al menos 20 casos de prueba diseñados | 08/01 | 29/12 | 10 días de adelanto. Al corte hay 65 |
| 2 | Colección de API | 08/01 | Pendiente | En plazo ([GV-63](https://tpruebaqa.atlassian.net/browse/GV-63)) |
| 3 | Suite automatizada | 22/01 | Pendiente | En plazo |
| 4 | Informe final y defensa | 05/02 | Pendiente | En plazo |

Los desvíos se cuentan en días corridos. Que los casos estén diseñados no significa que se hayan ejecutado.

## Desvíos

### Sprint 0

- **Qué pasó:** las tareas se cargaron en Jira el 15/12, cuando el sprint ya debía haber terminado.
- **Causa:** el equipo se demoró en configurar Jira y en repartir la carga.
- **Efecto:** los Sprints 0 y 1 se trabajaron al mismo tiempo.
- **Pendiente al cierre:** conectar el frontend con la API (GV-19), y las políticas del tablero, el calendario de ceremonias y el acuerdo de DoR y DoD (GV-18).

### Sprint 1

- **Qué pasó:** venció el 25/12 con 12 de sus 17 tareas sin terminar al corte.
- **Causa:** por confirmar con el equipo. Influyó la superposición con el Sprint 0.
- **Efecto:** el Sprint 2 debía comenzar el 28/12 y no se ha iniciado.
- **Avance al corte:** el acceso y los permisos de la API (GV-26) están en `develop`. La creación y la consulta de vuelos están en desarrollo, y el frontend todavía no se conecta con la API.

## Cambios hechos en Jira

Se registran para que las fechas de Jira se puedan interpretar.

| Fecha | Cambio | Motivo |
| --- | --- | --- |
| Sin registrar | La fecha de término del Sprint 0 pasó del 11/12 al 25/12 | Seguir viendo sus tareas en el tablero. No fue una replanificación formal |
| 29/12 | Se cerró el Sprint 0 y sus seis tareas pasaron al Sprint 2, aunque estaban en Hecho | Hecho no era la última columna del tablero, que es la que Jira considera terminada (causa probable) |
| 30/12 | Con las columnas corregidas, se reabrió y cerró el Sprint 0 | Dejar completadas solo las cuatro tareas terminadas. Jira ahora muestra el 30/12 como fecha de cierre |

## Medidas propuestas

Por acordar con el equipo:

1. Cerrar cada sprint en su fecha, aunque quede trabajo, y enviar lo pendiente al backlog antes de replanificar.
2. Cerrar el Sprint 1 e iniciar el Sprint 2 con lo que alcance hasta el 08/01, dando prioridad a acceder, programar y consultar vuelos.
3. Definir con el instructor si la fecha final, el 05/02, se puede mover. Si es fija, se recorta alcance; si no, se acuerda una nueva línea base.

## Cómo actualizarlo

Al cerrar cada sprint se completan sus fechas, puntos, causa del desvío y medidas, y se cambia la fecha de corte. Los puntos salen de Jira y los hitos, del [plan de pruebas](qa/plan-de-pruebas.md#10-calendario-y-entregables).
