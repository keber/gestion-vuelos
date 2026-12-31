# E3. Programación de vuelos

| Campo | Detalle |
| --- | --- |
| Requisitos | RF-AER-05, RF-AER-06, RN-AER-01, RN-AER-02, RN-AER-03, RN-AER-06. También RN-AER-05, para el permiso de crear |
| Decisiones | P-05, P-06, P-08, P-09, P-11 y GV-59 |
| Historias | [GV-35](https://tpruebaqa.atlassian.net/browse/GV-35) (reglas), [GV-37](https://tpruebaqa.atlassian.net/browse/GV-37) (formulario), [GV-38](https://tpruebaqa.atlassian.net/browse/GV-38) (servicio), [GV-39](https://tpruebaqa.atlassian.net/browse/GV-39) y [GV-40](https://tpruebaqa.atlassian.net/browse/GV-40) (pruebas) |
| Riesgos | R-06 (duplicados, 6), R-07 (horarios, 6), R-10 (permisos, 6), R-17 (catálogos y rutas, 6) y R-12 (estados, 4) |
| Contrato | `POST /vuelos`, en [`openapi.yaml`](../../contracts/openapi.yaml) |
| Casos | CP-001 a CP-025 |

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
| Zona horaria | Se escribe y se guarda en UTC. Se muestra en UTC y en hora local de cada aeródromo | | | RN-AER-06, CA-02, GV-36 | CP-013, 014, 015, 024, 025 |
| Estado inicial | Programado | El cliente envía `status` | 400 | GV-59 | CP-001, 021 |

**Todo rechazo** deja los vuelos, su historial y las confirmaciones como estaban (GV-59).

## Permisos

| Acción | Administrador | Consulta | Sin sesión |
| --- | --- | --- | --- |
| Programar un vuelo | 201 | 403 | 401 |

El permiso se revisa antes que los datos: 401, 403, 400, 404 y 409 (contrato). Casos: CP-020.

## Textos de los errores

Aprobados por el PO el 30/12/2026 en [GV-36](https://tpruebaqa.atlassian.net/browse/GV-36), con trato de "tú". Se comprueban completos, sin punto final.

En un 400, `message` es "Hay campos con errores" y cada elemento de `errors` lleva el texto del campo. La interfaz lo muestra bajo ese campo, sin reescribirlo.

| Situación | Campo | Texto | Casos |
| --- | --- | --- | --- |
| Falta o está vacío | El que corresponda | Es obligatorio | CP-004 |
| Formato del identificador | `operation_id` | Debe tener tres letras, guion y tres dígitos, como AND-104 | CP-009 |
| Prefijo distinto | `operation_id` | Debe comenzar con el código de la aerolínea: AND | CP-010 |
| No existe en el catálogo | Aeródromo, aerolínea o modelo | El aeródromo SCXX no existe. La aerolínea ZZZ no existe. El modelo de aeronave no existe | CP-006 |
| Está inactivo | Aeródromo, aerolínea o modelo | El aeródromo SCF9 está inactivo. La aerolínea QAX está inactiva. El modelo de aeronave está inactivo | CP-007 |
| Origen igual a destino | `destination_code` | Debe ser distinto del origen | CP-005 |
| Ruta no permitida | `destination_code` | La ruta debe incluir SCTB o SCLC | CP-008 |
| Llegada igual o anterior | `arrival_utc` | Debe ser posterior a la salida | CP-017 |
| Horario inválido, en la API | `departure_utc` o `arrival_utc` | Debe estar en UTC, con el formato AAAA-MM-DDThh:mm:ssZ | CP-019 |
| Horario inválido, en el formulario | Salida o llegada | Indica una fecha y hora válidas | CP-019 |

| Código | `message` | En la interfaz | Casos |
| --- | --- | --- | --- |
| 409 `duplicate_operation` | Ya existe una operación con el identificador AND-104 | "Ya está registrado", bajo el identificador. Es también el texto de `operation_id` en `errors` | CP-011, 012, 018, 022, 023 |
| 401 `unauthenticated` | Inicia sesión para continuar | Lleva al ingreso | CP-020 (API). El ingreso, en CP-033 |
| 403 `forbidden` | No tienes permiso para esta operación | Aviso general | CP-020 (API). El aviso en la interfaz no tiene caso: a Consulta no se le ofrece la acción |
| 500 `internal_error` | No se pudo completar la operación. Inténtalo de nuevo | Aviso general, sin detalles técnicos | Sin caso: no hay una forma prevista de provocarlo |

- **Valores que cambian:** en el prefijo va el código de la aerolínea enviada; en los catálogos, el código enviado; en el 409, el identificador normalizado, sin espacios en los extremos y en mayúsculas. En el texto del formato, `AND-104` es fijo.
- **Horario del formulario:** vacío muestra "Es obligatorio"; a medio llenar, por ejemplo con fecha y sin hora, "Indica una fecha y hora válidas" (PO, 31/12/2026).
- GV-36 da el ejemplo de los aeródromos. Los de aerolínea y modelo quedaron aceptados en la aprobación del 30/12/2026, que solo pide quitar el punto final.
- No hay un texto aprobado para un campo no permitido (CP-021).

## Horarios

Decisión del PO del 28/12/2026, registrada en [GV-36](https://tpruebaqa.atlassian.net/browse/GV-36):

- **Se escriben en UTC.** El formulario rotula los campos "Salida (UTC)" y "Llegada (UTC)" y muestra al lado la hora local.
- **Se guardan y se envían en UTC.**
- **Se muestran en UTC y en hora local de cada aeródromo:** la salida con la zona del origen y la llegada con la del destino. Por ejemplo: "15/03/2027 18:00 UTC · 15:00 hora local (SCTB)". La fecha local se agrega solo cuando el día es distinto al de UTC: "16/03/2027 01:30 UTC · 15/03/2027 22:30 hora local (SCLC)". Decisión del PO del 31/12/2026 (GV-104).
- La zona sale del campo `timezone` del aeródromo, nunca del equipo del usuario ni de un desfase fijo.

No se usa "hora de Chile", porque el país tiene más de una:

| Territorio | Invierno / verano | Zona |
| --- | --- | --- |
| Continental, con Juan Fernández | UTC-4 / UTC-3 | `America/Santiago` |
| Magallanes | UTC-3 todo el año | `America/Punta_Arenas` |
| Aysén | UTC-3 todo el año | `America/Coyhaique` |
| Isla de Pascua | UTC-6 / UTC-5 | `Pacific/Easter` |

Fuentes: [DS 98/2026](https://www.diariooficial.interior.gob.cl/publicaciones/2026/07/02/44489-B/01/2833942.pdf), [DS 93/2025](https://www.diariooficial.interior.gob.cl/publicaciones/2025/03/20/44104/01/2624263.pdf), [DS 1.142/1980](https://www.bcn.cl/leychile/navegar?idNorma=17012) y [base de zonas IANA](https://github.com/eggert/tz/blob/main/southamerica).

**Límites declarados**

- Los cuatro aeródromos activos usan `America/Santiago`. No se agregan destinos de otras zonas al catálogo; CP-025 crea uno ficticio solo para la prueba.
- El filtro por fecha usa el día de `America/Santiago` (GV-41), aunque el aeródromo tenga otra zona.

### Valores de referencia para `America/Santiago`

| Caso | UTC | Hora local |
| --- | --- | --- |
| Verano | 2027-03-15 18:00 | 15/03/2027 15:00 |
| Cambio de día | 2027-03-16 01:30 | 15/03/2027 22:30 |
| Invierno | 2027-07-12 19:00 | 12/07/2027 15:00 |

## Datos

- Semilla de [`mocks/db.seed.json`](../../mocks/db.seed.json). La base de la API ya trae los mismos datos (GV-62).
- Rechazos: [`casos-negativos.json`](../04-test-data/casos-negativos.json), citados como `DN-XX`.
- Los vuelos nuevos usan los números 900 a 999.

## Origen de los casos

CP-001 a CP-015 parten de la matriz de Mariela Hurtado adjunta en GV-39 (`CP-01` a `CP-15`) y conservan su número. Se actualizaron los datos al catálogo aprobado y los requisitos vinculados. CP-016 a CP-025 son nuevos.

## Situación al 28 de diciembre de 2026

- **API:** `POST /vuelos` no existe. Todos los casos quedan en `PENDING-CODE`.
- **Formulario:** es el de la maqueta y todavía no cumple estas reglas. No pide la llegada, exige aeronave, no valida formato ni prefijo del identificador, acepta duplicados y usa catálogos distintos de los aprobados. Tampoco cumple la regla de horarios: interpreta lo escrito en la zona del equipo y muestra una sola hora, sin zona. Mariela Hurtado ya lo informó en [GV-39](https://tpruebaqa.atlassian.net/browse/GV-39), con ejecución y capturas.

Esa ejecución fue sobre la maqueta sin backend, así que sirve como antecedente y no como ejecución formal.

## Fuera del alcance

**Programar un vuelo con salida en el pasado.** Excluido por decisión del PO del 28/12/2026. Ninguna fuente define si debe aceptarse o rechazarse, así que no hay caso y ninguno de los dos comportamientos es un defecto. Los datos de prueba usan fechas de marzo y julio de 2027, posteriores a la presentación del proyecto, o las de la semilla.

El registro de la creación en el historial, la confirmación y la auditoría se prueban en E6.
