# E3. Programación de vuelos

| Campo | Detalle |
| --- | --- |
| Requisitos | RF-AER-05, RF-AER-06, RN-AER-01, RN-AER-02, RN-AER-03, RN-AER-06. También RN-AER-05, para el permiso de crear |
| Decisiones | P-05, P-06, P-08, P-09, P-11 y GV-59 |
| Historias | [GV-35](https://tpruebaqa.atlassian.net/browse/GV-35) (reglas), [GV-37](https://tpruebaqa.atlassian.net/browse/GV-37) (formulario), [GV-38](https://tpruebaqa.atlassian.net/browse/GV-38) (servicio), [GV-39](https://tpruebaqa.atlassian.net/browse/GV-39) y [GV-40](https://tpruebaqa.atlassian.net/browse/GV-40) (pruebas) |
| Riesgos | R-06 (duplicados, 9), R-07 (horarios, 6), R-10 (permisos, 6), R-17 (catálogos y rutas, 6) y R-12 (estados, 4) |
| Contrato | `POST /vuelos`, en [`openapi.yaml`](../../contracts/openapi.yaml) |
| Casos | CP-001 a CP-023 |

## Reglas y condiciones

| Regla | Se acepta | Se rechaza | Respuesta | Fuente | Casos |
| --- | --- | --- | --- | --- | --- |
| Campos obligatorios | Identificador, aerolínea, origen, destino, salida y llegada | Falta uno o llega vacío | 400, un error por campo | RF-AER-05, P-05 | CP-004 |
| Modelo de aeronave | Sin modelo, o con uno activo | Modelo inexistente o inactivo | 400 | P-11 | CP-001, 002, 006, 007 |
| Formato del identificador | Tres letras, guion y tres dígitos. Se quitan espacios de los extremos y se pasa a mayúsculas | Cualquier otro formato | 400 | P-06 | CP-003, 009 |
| Prefijo | Igual al código de la aerolínea | Distinto | 400 | P-06 | CP-010 |
| Identificador único | No existe en el sistema | Ya existe, aunque cambien fecha, ruta, mayúsculas o estado del vuelo | 409. No crea ni modifica nada | RN-AER-03, P-06 | CP-011, 012, 018, 022 |
| Catálogos | Aerolínea y aeródromos existentes y activos | Inexistentes o inactivos | 400 | RN-AER-01, P-09 | CP-006, 007 |
| Extremos distintos | Origen distinto de destino | Iguales | 400 | RN-AER-02 | CP-005 |
| Rutas | SCTB o SCLC en un extremo: 10 combinaciones | SCSN ↔ SCVM | 400 | P-08 | CP-008, 016 |
| Orden de horarios | Llegada posterior a la salida | Llegada igual o anterior | 400 | GV-38 | CP-017 |
| Formato de horarios | `AAAA-MM-DDThh:mm:ssZ` | Sin zona, con otra zona, incompleto o fecha inexistente | 400 | RN-AER-06 | CP-019 |
| Zona horaria | Se guarda en UTC y se muestra con la zona identificada | | | RN-AER-06 | CP-013, 014, 015 |
| Estado inicial | Programado | El cliente envía `status` | 400 | GV-59 | CP-001, 021 |

**Todo rechazo** deja los vuelos, su historial y las confirmaciones como estaban (GV-59).

## Permisos

| Acción | Administrador | Consulta | Sin sesión |
| --- | --- | --- | --- |
| Programar un vuelo | 201 | 403 | 401 |

El permiso se revisa antes que los datos: 401, 403, 400, 404 y 409 (contrato). Casos: CP-020.

## Horarios de referencia

Chile usa UTC-3 en verano y UTC-4 en invierno.

| Caso | UTC | `America/Santiago` |
| --- | --- | --- |
| Verano | 2026-12-28 18:00 | 28/12/2026 15:00 |
| Cambio de día | 2026-12-29 01:30 | 28/12/2026 22:30 |
| Invierno | 2027-07-12 19:00 | 12/07/2027 15:00 |

## Datos

- Semilla de [`mocks/db.seed.json`](../../mocks/db.seed.json). La API la tendrá cuando se cierre GV-62.
- Rechazos: [`casos-negativos.json`](../04-test-data/casos-negativos.json), citados como `DN-XX`.
- Los vuelos nuevos usan los números 900 a 999.

## Origen de los casos

CP-001 a CP-015 parten de la matriz de Mariela Hurtado adjunta en GV-39 (`CP-01` a `CP-15`) y conservan su número. Se actualizaron los datos al catálogo aprobado y los requisitos vinculados. CP-016 a CP-023 son nuevos.

## Situación al 28 de diciembre de 2026

- **API:** `POST /vuelos` no existe. Todos los casos quedan en `PENDING-CODE`.
- **Formulario:** es el de la maqueta y todavía no cumple estas reglas. No pide la llegada, exige aeronave, no valida formato ni prefijo del identificador, acepta duplicados y usa catálogos distintos de los aprobados. Mariela Hurtado ya lo informó en [GV-39](https://tpruebaqa.atlassian.net/browse/GV-39), con ejecución y capturas.

Esa ejecución fue sobre la maqueta sin backend, así que sirve como antecedente y no como ejecución formal.

## Pendientes para el PO

1. **¿En qué zona se escriben los horarios en el formulario, UTC u hora de Chile?** GV-37 pide "soporte horario UTC" y la aprobación de esta regla sigue abierta en GV-36. Por eso, CP-013 a CP-015 crean el vuelo por API y comprueban cómo se muestra. Falta un caso para la conversión al escribir.
2. **¿Cuáles son los textos exactos de los errores?** Hay una propuesta en [GV-36](https://tpruebaqa.atlassian.net/browse/GV-36), pendiente de acordar con el equipo. Mientras tanto, los casos comprueban código HTTP, `code` y campo, no el texto.

## Fuera del alcance

**Programar un vuelo con salida en el pasado.** Excluido por decisión del PO del 28/12/2026. Ninguna fuente define si debe aceptarse o rechazarse, así que no hay caso y ninguno de los dos comportamientos es un defecto. Los datos de prueba usan fechas futuras o las de la semilla.

El registro de la creación en el historial, la confirmación y la auditoría se prueban en E6.
