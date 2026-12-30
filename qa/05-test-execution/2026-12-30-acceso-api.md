# Ejecución: acceso y usuarios (E1), parte de API

| Campo | Detalle |
| --- | --- |
| Fecha y hora (UTC) | 30/12/2026, de 18:32 a 18:47 |
| Entorno | [qa](https://qa.gestion-vuelos.keber.dev), recién restaurado |
| Versión | `47452877ed0b08256d4f25d86ac7dc3a5eec0c6f`, esquema 5. Es la misma al empezar y al terminar |
| Ejecutó | Claude Code, a pedido de Keber Flores. Falta la revisión de una persona del equipo |
| Tipo | Automática, con un guion que envía peticiones a la API |
| Tarea | [GV-27](https://tpruebaqa.atlassian.net/browse/GV-27) |

| Total | Aprobados | Fallidos | Bloqueados | Sin ejecutar |
| --- | --- | --- | --- | --- |
| 24 | 2 | 0 | 0 | 22 |

Se hicieron 100 comprobaciones y todas dieron el resultado esperado. De los 22 casos sin ejecutar, 16 tienen pasos de API correctos, pero les faltan otros: siguen en `PENDING-CODE` y no cuentan como aprobados.

## Casos completos

| Caso | Resultado | Evidencia | Defecto |
| --- | --- | --- | --- |
| CP-043 | Aprobado | 8 valores válidos con 201 y 11 inválidos con 400 y error en su campo | |
| CP-045 | Aprobado | Bloqueo a las 18:32:33 con `Retry-After: 900`. A las 18:47:04 seguía en 423, con 29 segundos restantes. A las 18:47:37 ingresó con 200 y el fallo siguiente dio 401. El plazo se esperó en tiempo real | |

## Casos con una parte correcta

| Caso | Comprobado por API | Falta |
| --- | --- | --- |
| CP-026, CP-027 | Paso 1: 200, vencimiento y rol correcto | Interfaz |
| CP-028 | Pasos 1 y 3: 400 con un error por campo en los seis intentos | Interfaz |
| CP-029 | Paso 1: 401 `invalid_credentials`, sin token | Interfaz |
| CP-030 | Intentos A y B: 401 idénticos, sin `Retry-After` | Cuenta inactiva, que requiere acceso a la base, e interfaz |
| CP-031 | Pasos 1 a 5: 423 al quinto fallo, y los intentos no extienden el bloqueo | Interfaz |
| CP-033 | `GET /auth/sesion` y `POST /auth/logout`: 401 con los tres tipos de token | Vuelos, catálogos, notificaciones, auditoría, restauración e interfaz |
| CP-034 | El token revocado da 401 en `GET /auth/sesion` | `GET /vuelos` e interfaz |
| CP-037 | Paso 3: la API informa `consulta` | Interfaz |
| CP-039 | Pasos 1 y 2: 201 e ingreso con cada rol | Interfaz |
| CP-040 | Pasos 1, 2 y 4: un error por cada campo vacío o ausente | Interfaz |
| CP-041 | Pasos 1 a 3: 409 en los cuatro repetidos y 400 con espacios | Interfaz |
| CP-042 | Pasos 1 y 2: 8 contraseñas rechazadas y 3 aceptadas | Interfaz |
| CP-044 | Pasos 1 a 3: 401 sin sesión, 403 a Consulta y ninguna cuenta creada | Interfaz |
| CP-046 | Ni la contraseña ni el hash aparecen en las respuestas, y el token solo en el acceso | `GET /auditoria`, registros del servidor y hash en la base |
| CP-048 | Pasos 1, 2 y 4: acepta mayúsculas y espacios en el usuario, no en la contraseña | Interfaz |

## Casos sin iniciar en qa

| Caso | Motivo |
| --- | --- |
| CP-032 | Hay que cambiar fechas en la base. Se ejecuta en local |
| CP-035, CP-036, CP-047 | Son de interfaz y el frontend aún usa un acceso simulado (GV-25) |
| CP-038 | Sus endpoints todavía no existen |
| CP-049 | No existe `GET /auditoria` |

Las ocho lecturas de vuelos, catálogos, notificaciones y auditoría de CP-033 respondieron 404, porque sus rutas no existen. No es un defecto: están pendientes de desarrollo. `POST /restauracion` no se llamó, para no arriesgar los datos de `qa`.

## Observaciones

- **Contraseñas de la semilla:** `admin.qa` entra en `qa` con la contraseña pública de `seed.sql`. Cualquiera que lea el repositorio puede crear administradores. Se corrige con `ADMIN_PASSWORD` y una [restauración](../../docs/despliegue.md#datos).
- **Datos creados:** 18 usuarios: 17 con el sufijo `ae88` y uno llamado `ae8`, el de tres caracteres. Dos son administradores: `prueba.admin.ae88` y `prueba.ae88.49`. No se pueden borrar desde la aplicación. No se modificó la cuenta de ningún usuario de la semilla.

**Conclusión:** no se cumplen los criterios de salida. No hay defectos en lo ejecutado, pero 22 de los 24 casos de prioridad alta siguen incompletos. GV-27 continúa en curso.
