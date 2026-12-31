# E5. Modificación y gestión de estados

| Campo | Detalle |
| --- | --- |
| Requisitos | RF-AER-07, RF-AER-08, RN-AER-05, RN-AER-07. También RN-AER-04 y RN-AER-06, para el historial y los horarios |
| Decisiones | P-02, P-03, P-08, P-11, GV-47, GV-53, GV-59 y GV-65 |
| Historias | [GV-47](https://tpruebaqa.atlassian.net/browse/GV-47) (reglas), [GV-48](https://tpruebaqa.atlassian.net/browse/GV-48) (revisión), [GV-49](https://tpruebaqa.atlassian.net/browse/GV-49) (pantallas), [GV-50](https://tpruebaqa.atlassian.net/browse/GV-50) (servicio), [GV-51](https://tpruebaqa.atlassian.net/browse/GV-51) y [GV-52](https://tpruebaqa.atlassian.net/browse/GV-52) (pruebas) |
| Riesgos | R-07 (horarios, 6), R-09 (historial, 6), R-10 (permisos, 6), R-17 (catálogos y rutas, 6) y R-12 (estados, 4) |
| Contrato | `PATCH /vuelos/{operation_id}` y `PATCH /vuelos/{operation_id}/estado`, en [`openapi.yaml`](../../contracts/openapi.yaml) |
| Casos | CP-066 a CP-084 y CP-107 |

## Modificar un vuelo

| Regla | Se acepta | Se rechaza | Respuesta | Fuente | Casos |
| --- | --- | --- | --- | --- | --- |
| Datos editables | Salida, llegada y modelo de aeronave, juntos o por separado | Identificador, aerolínea, origen, destino, estado o cualquier otro campo | 400 | RF-AER-07, contrato | CP-066, 067, 068 |
| Algo debe cambiar | Al menos un valor distinto del actual | Cuerpo vacío o los mismos valores | 400 | Contrato | CP-068 |
| Orden de horarios | Llegada posterior a la salida, combinando lo enviado con lo vigente | Igual o anterior | 400 | GV-59 | CP-069 |
| Postergar la salida | Editar puede adelantarla o cambiar solo la llegada | Salida posterior a la vigente en un vuelo Programado, En Horario o Retrasado: se usa Retrasar. En uno terminado responde 409 | 400 | GV-50 | CP-080, 084 |
| Formato de horarios | `AAAA-MM-DDThh:mm:ssZ` | Sin zona o fecha inexistente | 400 | RN-AER-06 | CP-069 |
| Modelo | Uno activo, o `null` para quitarlo | Inexistente o inactivo | 400 | P-11 | CP-066, 067, 070 |
| Estado del vuelo | Programado, En Horario o Retrasado | Cancelado o Aterrizado | 409 `terminal_status` | GV-47 | CP-067, 080 |
| Vuelo | Existe | No existe | 404 | GV-59 | CP-071 |

## Cambiar el estado

Las transiciones están en el [contrato](../../contracts/openapi.yaml): 9 válidas y 11 prohibidas (P-03). Todas las hace un Administrador a mano; no hay cambios automáticos (GV-47).

| Regla | Se acepta | Se rechaza | Respuesta | Fuente | Casos |
| --- | --- | --- | --- | --- | --- |
| Transición | Las 9 válidas | Prohibida o repetir el estado, desde un vuelo vigente | 409 `invalid_transition` | P-03 | CP-072, 073 |
| Estado final | | Cualquier cambio desde Cancelado o Aterrizado | 409 `terminal_status` | GV-47 | CP-073 |
| Motivo del retraso | De 5 a 200 caracteres | Ausente, fuera de ese largo o solo espacios | 400 | GV-47, GV-59 | CP-074, 076 |
| Horarios del retraso | Salida posterior a la vigente y llegada posterior a la nueva salida | Ausentes, iguales o anteriores | 400 | GV-47 | CP-076, 077 |
| Segundo retraso | Con motivo propio y salida posterior a la ya retrasada | Sin motivo nuevo | 400 | GV-47 | CP-075, 077 |
| Motivo de la cancelación | De 5 a 200 caracteres | Ausente, fuera de ese largo o solo espacios | 400 | P-02; PO, 30/12/2026 | CP-078, 079 |
| En Horario y Aterrizado | Motivo opcional | Motivo fuera de largo | 400 | Contrato | CP-072, 078 |
| Horarios sin retraso | | Enviarlos al pasar a otro estado | 400 | Contrato | CP-078 |
| Cancelación | Conserva el vuelo, sus horarios y su historial. Sigue apareciendo en las consultas | | 200 | RN-AER-07 | CP-079 |

**El motivo** se guarda sin espacios en los extremos y su largo se cuenta después de quitarlos (PO, 30/12/2026). Casos: CP-076 y CP-079.

**Toda operación aceptada** genera una confirmación y un solo evento de historial con todos sus cambios (GV-53). **Todo rechazo** deja el vuelo y su historial como estaban (GV-59).

Las notificaciones, la auditoría y el detalle del historial se prueban en E6.

## Cambios simultáneos

Cada modificación o cambio de estado envía la `revision` que se leyó. El PO decidió el 31/12/2026 que un vuelo que cambió responda 409 y no se guarde (GV-50); enviar `revision` es la forma que define el contrato.

| Situación | Respuesta | Casos |
| --- | --- | --- |
| `revision` vigente | 200, y el vuelo vuelve con la revisión siguiente | CP-107 |
| El vuelo cambió y sigue Programado, En Horario o Retrasado | 409 `flight_changed`, aunque la transición tampoco sea válida | CP-081, 107 |
| El vuelo cambió y quedó Cancelado o Aterrizado | 409 `terminal_status` | CP-081 |
| Falta `revision` o no es un entero desde 1 | 400 en `revision` | CP-107 |

## Permisos

| Acción | Administrador | Consulta | Sin sesión |
| --- | --- | --- | --- |
| Modificar o cambiar el estado | 200 | 403 | 401 |

Ya están cubiertos en E1: CP-033 (sin sesión), CP-035 (acciones ocultas a Consulta) y CP-038 (403 en la API).

## Pantalla

Acciones por estado (GV-65). Caso: CP-082.

| Estado | Acciones |
| --- | --- |
| Programado | Editar, marcar En Horario, retrasar, cancelar |
| En Horario | Editar, retrasar, aterrizar, cancelar |
| Retrasado | Editar, volver a retrasar, marcar En Horario, aterrizar, cancelar |
| Cancelado o Aterrizado | Solo detalle e historial |

- Los horarios se escriben en UTC y se muestra al lado la hora local (GV-36).
- Reprogramar un vuelo para más tarde siempre lo deja Retrasado, aunque falten días para la salida. Es consecuencia de la decisión del PO del 30/12/2026.
- La cancelación pide el motivo y confirmar antes de aplicarse (P-02, GV-49).

## Datos

- Cada caso crea sus vuelos, de AND-941 a AND-988, y los lleva al estado que necesita. No usa los de la semilla. CP-107 usa AND-906 y AND-907.
- Cada cambio lleva la `revision` vigente del vuelo, salvo que el caso pruebe otra. Si falta, la API responde 400 por eso y no por lo que se quiere probar.
- El mock no aplica transiciones ni validaciones: estos casos solo se ejecutan contra la API.

## Prioridad

Los casos que solo cubren R-12 (nivel 4) quedan en prioridad Media, incluida la matriz de transiciones. Aun así, CP-072 y CP-073 se automatizan, porque lo pide GV-52.

## Situación al 30 de diciembre de 2026

- **API:** ninguna de las dos rutas existe (GV-50). Todos los casos quedan en `PENDING-CODE`.
- **Base de datos:** ya rechaza las transiciones prohibidas, los cambios en estados finales, los modelos inactivos y las rutas modificadas. No detecta un segundo retraso sin motivo, una cancelación sin motivo, una salida postergada al editar ni una fecha inexistente: los cuatro dependen de la API. Además, usa el mismo mensaje para una transición prohibida y para un cambio desde un estado final: la API debe revisar el estado para responder `invalid_transition` o `terminal_status`.
- **Pantallas (GV-49, "En Prueba"):** son las de la maqueta y todavía no cumplen estas reglas:
  - Retrasar no pide nuevos horarios, y el motivo se elige de una lista con un único texto provisorio.
  - No ofrecen volver a retrasar un vuelo Retrasado.
  - Permiten editar vuelos cancelados o aterrizados.
  - Permiten cambiar identificador, aerolínea y ruta, y no dejan quitar el modelo.
  - No muestran la llegada ni la hora UTC.
