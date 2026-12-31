# E6. Confirmaciones, historial y auditoría

| Campo | Detalle |
| --- | --- |
| Requisitos | RF-AER-09, RF-AER-10, RN-AER-04, RN-AER-07. También RN-AER-05, para el acceso a la auditoría |
| Decisiones | P-02, GV-47, GV-53 y GV-59 |
| Historias | [GV-53](https://tpruebaqa.atlassian.net/browse/GV-53) (reglas), [GV-55](https://tpruebaqa.atlassian.net/browse/GV-55) (pantallas), [GV-56](https://tpruebaqa.atlassian.net/browse/GV-56) (servicio), [GV-57](https://tpruebaqa.atlassian.net/browse/GV-57) y [GV-58](https://tpruebaqa.atlassian.net/browse/GV-58) (pruebas) |
| Riesgos | R-09 (historial, 6), R-10 (permisos, 6), R-18 (accesos, 6) y R-07 (horarios, 6) |
| Contrato | `GET /vuelos/{operation_id}/historial`, `GET /notificaciones`, `GET /auditoria` y el objeto `confirmation`, en [`openapi.yaml`](../../contracts/openapi.yaml) |
| Casos | CP-085 a CP-096 |

## Los cuatro registros

| Registro | Para qué | Quién lo ve | Orden |
| --- | --- | --- | --- |
| Confirmación | Avisar que la operación tuvo éxito | Quien la hizo | |
| Notificación simulada | Dejar constancia del aviso, sin enviar correo | Administrador | Más reciente primero |
| Historial del vuelo | Reconstruir los cambios | Ambos roles | Más antiguo primero |
| Auditoría | Registrar acciones críticas y de seguridad | Administrador | Más reciente primero |

## Reglas y condiciones

| Regla | Resultado esperado | Fuente | Casos |
| --- | --- | --- | --- |
| Una confirmación por operación | Código único, identificador, tipo y fecha, aunque cambien varios datos | RF-AER-09, GV-53 | CP-085 |
| Una notificación por confirmación | Mismo código, con autor, estado previo y nuevo, motivo y destinatario ficticio | P-02 | CP-086 |
| Un evento de historial por operación | Autor, fecha UTC, motivo si corresponde, y valor previo y nuevo de cada dato. Empieza por la creación | RN-AER-04, GV-53 | CP-087, 090 |
| Historial permanente | No se modifica ni se borra, tampoco al cancelar | RN-AER-07 | CP-087, 089 |
| Operación rechazada | Sin confirmación, notificación ni historial | GV-53 | CP-088 |
| Todo o nada | Si falla un registro, no queda ningún cambio | GV-59 | CP-096 |
| Auditoría de vuelos | Un evento por operación, con autor, vuelo, resultado y el nombre de acción del contrato | GV-53; PO, 30/12/2026 | CP-091 |
| Auditoría de accesos | Ingresos, fallos, bloqueos y cierres de sesión | GV-53, modelo de datos (AUT-06) | CP-092 |
| Auditoría de permisos | Todo intento administrativo de Consulta queda como rechazo, con su motivo. En vuelos y usuarios lleva la acción de la operación; en lo demás, `access_denied` | GV-53; PO, 31/12/2026 | CP-049, 093 |
| Rechazos que no se auditan | Datos inválidos (400) y conflictos (409), también al crear usuarios | PO, 30/12/2026 | CP-049, 088 |
| Auditoría de la restauración | Queda un evento `seed_restore`, con quién la hizo en `entity_id` | PO, 30/12/2026 (GV-53, GV-59) | CP-106 (E2) |
| Cambios en catálogos | No se auditan en el MVP | PO, 30/12/2026 ([GV-93](https://tpruebaqa.atlassian.net/browse/GV-93)) | |
| Auditoría de usuarios | Cada creación queda como `user_create` | GV-53 | CP-049 |
| Datos sensibles | Nunca incluye contraseñas, hashes ni tokens | GV-53 | CP-046 |
| Cantidad de registros | `limit` de 1 a 500; 100 si no se envía. Otro valor responde 400 | Contrato | CP-095 |

## Permisos

| Acción | Administrador | Consulta | Sin sesión |
| --- | --- | --- | --- |
| Ver el historial de un vuelo | 200 | 200 | 401 |
| Ver la auditoría | 200 | 403 | 401 |
| Ver las notificaciones | 200 | 403 | 401 |

Casos: CP-033 y CP-038 en la API, CP-090 y CP-094.

## Ya cubierto en otras épicas

- Confirmación e historial de cada tipo de cambio: CP-066, CP-074, CP-075 y CP-079. La confirmación de En Horario y Aterrizado, en CP-072.
- Que un rechazo no cambie el historial: casos negativos de E3 y E5.
- Una sola confirmación con cambios simultáneos: CP-081.

## Datos

- Vuelos AND-989 a AND-998. CP-090 usa CEX-308, de la semilla, y no lo modifica.
- CP-088 y CP-093 intentan cambiar PSU-215, de la semilla. Si la API funciona bien, no cambia.
- CP-096 se ejecuta solo en local, porque agrega disparadores a la base.
- Los cambios de vuelos envían la `revision` vigente (GV-50).

## Situación al 30 de diciembre de 2026

- **API:** no existen las rutas para consultar historial, notificaciones ni auditoría (GV-56). Todos los casos quedan en `PENDING-CODE`.
- **Base de datos:** crea el historial con disparadores e impide modificarlo o borrarlo. No protege así las confirmaciones, las notificaciones ni la auditoría. Las confirmaciones, las notificaciones y la auditoría las debe escribir la API.
- **Acceso:** desde el [PR 32](https://github.com/keber/gestion-vuelos/pull/32), la API ya escribe en `audit_log` los ingresos, fallos, bloqueos, cierres y la creación de usuarios. CP-092 se podrá ejecutar cuando exista `GET /auditoria`. El formato de esos eventos (`entity`, `entity_id` y `reason`) no coincide con el ejemplo del contrato y se define en [GV-91](https://tpruebaqa.atlassian.net/browse/GV-91).
- **Pantallas (GV-55):** no hay vistas de auditoría ni de notificaciones. El aviso tras cada operación no muestra código ni fecha. El historial muestra solo estados, sin valor anterior ni cambios de horario o modelo, y va del más reciente al más antiguo.
