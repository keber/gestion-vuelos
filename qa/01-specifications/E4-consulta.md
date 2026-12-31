# E4. Consulta y filtros

| Campo | Detalle |
| --- | --- |
| Requisitos | RF-AER-03, RF-AER-04 y RN-AER-06. También RN-AER-05, porque Consulta solo lee |
| Decisiones | P-01 (carga), P-11 (aeronave), [GV-41](https://tpruebaqa.atlassian.net/browse/GV-41) (búsqueda y orden) y [GV-36](https://tpruebaqa.atlassian.net/browse/GV-36) (horarios) |
| Historias | [GV-43](https://tpruebaqa.atlassian.net/browse/GV-43) (pantalla), [GV-44](https://tpruebaqa.atlassian.net/browse/GV-44) (servicio), [GV-45](https://tpruebaqa.atlassian.net/browse/GV-45) y [GV-46](https://tpruebaqa.atlassian.net/browse/GV-46) (pruebas) |
| Riesgos | R-07 (horarios, 6), R-10 (permisos, 6), R-19 (resultados incorrectos, 4) y R-16 (tiempo de respuesta, 3) |
| Contrato | `GET /vuelos`, en [`openapi.yaml`](../../contracts/openapi.yaml) |
| Casos | CP-050 a CP-065 |

## Filtros

Todos son opcionales y se suman: un vuelo aparece si cumple cada uno.

| Filtro | Regla | Casos |
| --- | --- | --- |
| Fecha (`date`) | Día de **salida** en `America/Santiago`, aunque el aeródromo tenga otra zona | CP-050, 060 |
| Aeródromo (`airport`) | Origen **o** destino | CP-051 |
| Sentido (`direction`) | `llegada` limita a destino y `salida`, a origen. Exige `airport` | CP-062 |
| Aerolínea (`airline`) | Código exacto | CP-052 |
| Estado (`status`) | Uno de los cinco | CP-053 |
| Combinados | Deben cumplirse todos | CP-054 |
| Sin filtros | Todos los vuelos, incluidos los cancelados | CP-055 |
| Al abrir la pantalla | Sin filtros: se ven todos los vuelos (PO, 29/12/2026). El panel administrativo es distinto: abre con los de hoy (GV-65) y se prueba en E8 | CP-055 |
| Valor inválido o que no está en el catálogo | 400, con el filtro que falla. Los demás se conservan | CP-057, 058 |
| Código inactivo | Se puede consultar | CP-056 |

## Resultados

| Regla | Detalle | Casos |
| --- | --- | --- |
| Sin coincidencias | 200, lista vacía y "No se encontraron vuelos" | CP-056 |
| Orden | Salida ascendente y, si empatan, identificador ascendente | CP-061 |
| Columnas | Identificador, aerolínea, origen, destino, salida, llegada, estado y modelo de aeronave, o "Sin asignar" | CP-059 |
| Horarios | En UTC y en hora local de cada aeródromo | CP-059, 063 |
| Totales | `total` y cantidad por cada uno de los cinco estados | CP-064 |
| Permisos | Ambos roles consultan. Consulta no ve acciones | CP-063. Sin sesión: CP-033 (E1) |
| Tiempo | 3 segundos **como máximo** con la carga de P-01, y menos del 1 % de errores | CP-065 |

## Límites del día

El día de Chile no siempre empieza a la misma hora UTC ni dura 24 horas:

| Fecha local | Comienza en UTC | Termina antes de | Duración |
| --- | --- | --- | --- |
| 15/03/2027 (verano) | 15/03 03:00 | 16/03 03:00 | 24 h |
| 03/04/2027 (termina el horario de verano) | 03/04 03:00 | 04/04 04:00 | 25 h |
| 12/07/2027 (invierno) | 12/07 04:00 | 13/07 04:00 | 24 h |

## Datos

Los resultados esperados parten de los siete vuelos de la semilla:

| Vuelo | Ruta | Salida (UTC) | Estado |
| --- | --- | --- | --- |
| AND-101 | SCLC a SCTB | 26/11/2026 12:00 | Aterrizado |
| PSU-204 | SCTB a SCSN | 26/11/2026 14:30 | En Horario |
| CEX-308 | SCVM a SCTB | 26/11/2026 16:00 | Retrasado |
| ACW-412 | SCTB a SCLC | 26/11/2026 18:15 | Programado |
| AND-109 | SCSN a SCTB | 26/11/2026 19:45 | Cancelado |
| PSU-215 | SCTB a SCVM | 27/11/2026 13:00 | Programado |
| CEX-319 | SCLC a SCTB | 27/11/2026 15:20 | Programado |

Son los mismos en el mock y en la semilla v0.5 ([GV-62](https://tpruebaqa.atlassian.net/browse/GV-62)). Si cambian, hay que revisar estos casos. Consultar vuelos pasados es válido: lo excluido es programarlos.

## Origen de los casos

Parten de la matriz de Mariela Hurtado adjunta en GV-45, con 16 casos. Se unieron los que fallarían por la misma causa:

| Matriz | Caso |
| --- | --- |
| CP-BF-01 a 04 | CP-050 a CP-053 |
| CP-BF-05 y 06 | CP-054 |
| CP-BF-07 | CP-055 |
| CP-BF-08 y 09 | CP-056 |
| CP-BF-10 y 11 | CP-057 |
| CP-BF-12 | CP-058 |
| CP-BF-13, 14 y 16 | CP-059. La conversión de horarios también está en CP-013 a CP-015 (E3) |
| CP-BF-15 | CP-060 |

CP-061 a CP-065 son nuevos: orden, llegadas y salidas, criterio CA-02, totales y carga.

Su duda sobre el filtro de aeródromo está resuelta en GV-41: busca en origen y destino.

## Situación al 31 de diciembre de 2026

- **API:** `GET /vuelos` y el detalle ya existen (GV-44). Todavía no se pueden crear vuelos por API (GV-38), así que las pruebas los agregan en una base local.
- **Casos:** CP-064 está en `listo` y aprobado en local. Otros 13 tienen su parte de API comprobada, pero siguen en `PENDING-CODE`: falta ejecutarlos completos con la pantalla nueva y registrar el resultado. Ver la [ejecución del 31/12/2026](../05-test-execution/2026-12-31-api-local.md).
- **Pantalla (GV-43):** el panel, Llegadas, Salidas y el detalle leen la API y muestran las columnas acordadas. El panel abre sin filtros; Llegadas y Salidas, con SCTB. Se filtra por fecha, aeródromo, aerolínea y estado, y cada filtro se puede vaciar. Los filtros quedan en la dirección y, si uno es inválido, se muestra el error de la API sin resultados.
