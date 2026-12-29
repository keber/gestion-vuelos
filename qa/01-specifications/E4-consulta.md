# E4. Consulta y filtros

| Campo | Detalle |
| --- | --- |
| Requisitos | RF-AER-03, RF-AER-04 y RN-AER-06. También RN-AER-05, porque Consulta solo lee |
| Decisiones | P-01 (carga), P-11 (aeronave), [GV-41](https://tpruebaqa.atlassian.net/browse/GV-41) (búsqueda y orden) y [GV-36](https://tpruebaqa.atlassian.net/browse/GV-36) (horarios) |
| Historias | [GV-43](https://tpruebaqa.atlassian.net/browse/GV-43) (pantalla), [GV-44](https://tpruebaqa.atlassian.net/browse/GV-44) (servicio), [GV-45](https://tpruebaqa.atlassian.net/browse/GV-45) y [GV-46](https://tpruebaqa.atlassian.net/browse/GV-46) (pruebas) |
| Riesgos | R-07 (horarios, 6), R-10 (permisos, 6) y R-16 (tiempo de respuesta, 3) |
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

## Situación al 29 de diciembre de 2026

- **API:** `GET /vuelos` no está implementado. Todos los casos quedan en `PENDING-CODE`. El mock sí responde a los filtros y sirve para preparar las pruebas.
- **Pantalla (GV-43, "En Prueba"):** no tiene filtro por aerolínea, no permite quitar la fecha y solo ofrece SCTB y SCLC como aeródromos. Tampoco muestra la llegada, usa otro texto cuando no hay resultados e ignora sin avisar un filtro inválido en la dirección.

## Pendientes para el PO

1. **¿Qué muestra la pantalla al abrirla?** GV-41 dice que sin filtros aparecen todos los vuelos. GV-65 pide partir con los de hoy, pero solo para el panel administrativo. La maqueta usa "hoy" para todos. Con los datos iniciales, que son de noviembre de 2026, la pantalla se abriría vacía. CP-055 solo comprueba qué pasa al quitar los filtros.
2. **Falta un riesgo en la matriz** para una consulta que omite vuelos o muestra otros. 10 de los 16 casos quedaron sin riesgo asociado y usan la prioridad de la épica, Alta.
