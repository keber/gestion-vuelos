# E1. Usuarios, acceso y roles

| Campo | Detalle |
| --- | --- |
| Requisitos | RF-AER-01, RF-AER-02 y RN-AER-05 |
| Decisiones | P-04 (quién crea usuarios), P-05 (campos), P-12 (contraseña, bloqueo y sesión) y GV-59 (códigos HTTP) |
| Historias | [GV-23](https://tpruebaqa.atlassian.net/browse/GV-23) (reglas y permisos), [GV-79](https://tpruebaqa.atlassian.net/browse/GV-79) (P-12), [GV-25](https://tpruebaqa.atlassian.net/browse/GV-25) (pantallas), [GV-26](https://tpruebaqa.atlassian.net/browse/GV-26) (servicios), [GV-27](https://tpruebaqa.atlassian.net/browse/GV-27) y [GV-28](https://tpruebaqa.atlassian.net/browse/GV-28) (pruebas) |
| Riesgos | R-10 (permisos, 6) y R-18 (credenciales y sesiones, 6) |
| Contrato | `POST /usuarios`, `POST /auth/login`, `POST /auth/logout` y `GET /auth/sesion`, en [`openapi.yaml`](../../contracts/openapi.yaml) |
| Casos | CP-026 a CP-049 |

## Creación de usuarios

**Solo un Administrador crea usuarios.** Decisión del PO del 28/12/2026, acordada con Mariela Hurtado y registrada en [GV-23](https://tpruebaqa.atlassian.net/browse/GV-23). Reemplaza el autorregistro que definía P-04 y sigue lo habitual en aplicaciones corporativas.

| Regla | Se acepta | Se rechaza | Respuesta | Fuente | Casos |
| --- | --- | --- | --- | --- | --- |
| Quién crea | Administrador | Sin sesión o Consulta | 401 o 403 | P-04, RN-AER-05 | CP-039, 044 |
| Rol | Consulta o Administrador. Lo elige quien crea | Ausente u otro valor | 400 | P-04 | CP-039, 040, 043 |
| Obligatorios | Nombre, usuario, correo, contraseña y rol | Falta uno o llega vacío | 400, un error por campo | P-05 | CP-040 |
| Unicidad | Usuario y correo nuevos | Repetidos, aunque cambien las mayúsculas. Con espacios en los extremos, el usuario se rechaza por formato | 409, o 400 por formato | GV-23 | CP-041 |
| Formatos | Nombre de 2 a 100. Usuario de 3 a 30: letras, dígitos, punto, guion y guion bajo. Correo válido | Otra longitud o formato | 400 | GV-23, P-12 | CP-043 |
| Contraseña | De 10 a 64 caracteres y hasta 72 bytes, con mayúscula, minúscula y dígito. Los símbolos son opcionales | No cumple o contiene el nombre de usuario, sin distinguir mayúsculas | 400 | P-12, PO 29/12/2026, GV-88 | CP-042 |
| Auditoría | Cada creación queda como `user_create`, con autor, cuenta creada, fecha y resultado. También los intentos de Consulta, como rechazo | | | GV-53, PO 29/12/2026 | CP-049 |

El primer administrador viene en los datos iniciales. Quien crea la cuenta define la contraseña y la entrega por fuera del sistema.

La auditoría de ingresos, fallos, bloqueos y cierres de sesión (`login_ok`, `login_fail`, `account_locked` y `logout`) se prueba en E6.

## Acceso y sesión

| Regla | Resultado esperado | Fuente | Casos |
| --- | --- | --- | --- |
| Credenciales válidas | 200 con token, vencimiento y usuario con su rol. Ambos roles llegan al panel de vuelos | RF-AER-02, PO 28/12/2026 | CP-026, 027 |
| Usuario con otras mayúsculas o espacios en los extremos | Se acepta. La contraseña se compara tal como se escribe | PO 28/12/2026 | CP-048 |
| Campo vacío o ausente | 400 | Contrato | CP-028 |
| Contraseña errónea, usuario inexistente o cuenta inactiva | El mismo 401, sin revelar la causa | P-12 | CP-029, 030 |
| Quinto fallo seguido | 423 con `Retry-After`. Bloquea 15 minutos | P-12 | CP-031 |
| Durante el bloqueo | 423 incluso con la contraseña correcta. No se extiende | P-12 | CP-031 |
| Acceso correcto | Reinicia el contador de fallos | P-12 | CP-045 |
| Inactividad de 30 minutos u 8 horas desde el inicio | La sesión vence: 401 | P-12 | CP-032 |
| Cerrar sesión | Revoca el token | Contrato | CP-034 |
| Recargar la página | Conserva el usuario y su rol | Contrato | CP-047 |
| Datos sensibles | Contraseña y hash nunca se devuelven. La contraseña se guarda como hash | GV-23 | CP-046 |

## Permisos

Matriz de GV-23, con la creación de usuarios, las notificaciones y la restauración agregadas:

| Acción | Sin sesión | Consulta | Administrador |
| --- | --- | --- | --- |
| Iniciar sesión | Sí | Sí | Sí |
| Crear usuarios | 401 | 403 | Sí |
| Consultar vuelos, historial y catálogos | 401 | Sí | Sí |
| Crear, modificar, retrasar o cancelar vuelos | 401 | 403 | Sí |
| Crear, editar o desactivar catálogos | 401 | 403 | Sí |
| Entrar al panel administrativo | Ingreso | No | Sí |
| Consultar la auditoría | 401 | 403 | Sí |
| Consultar las notificaciones | 401 | 403 | Sí |
| Restaurar la semilla (en producción, 404) | 401 | 403 | Sí |

La API lo comprueba aunque la interfaz oculte los botones. Casos: CP-033 y CP-035 a CP-038. El permiso para programar vuelos está en CP-020 (E3).

## Fuera del alcance

No forman parte del MVP: el autorregistro, el cambio o la recuperación de contraseña, la verificación de correo y listar, editar o desactivar usuarios desde la aplicación. Tampoco el desbloqueo manual (GV-79).

## Cómo probar los plazos

Los plazos de 15 minutos, 30 minutos y 8 horas no se esperan en tiempo real:

- **API:** se cambian las fechas en una base local de prueba propia:

  | Plazo | Qué se cambia |
  | --- | --- |
  | Bloqueo de 15 minutos | `users.locked_until_utc`, a una fecha pasada |
  | Inactividad de 30 minutos | `sessions.last_seen_utc`, 29 o 30 minutos atrás |
  | Duración máxima de 8 horas | `sessions.created_at_utc`, 7 h 59 min u 8 h atrás, y `sessions.expires_at_utc`, 8 horas después de esa fecha. `last_seen_utc` queda reciente |

  La base rechaza una sesión cuyo vencimiento no sea posterior a su inicio.
- **Interfaz:** Playwright permite adelantar el reloj del navegador.

Al menos una vez, en la ejecución formal, se comprueba el bloqueo con su espera real de 15 minutos.

## Datos

- Usuarios de la semilla: `admin.qa`, `consulta.uno` y `consulta.dos`. Sus contraseñas se leen de variables de entorno.
- Las pruebas que fallan a propósito crean su propio usuario, para no bloquear los demás.
- Usuarios nuevos: `prueba.` más un sufijo, con correo `@simulador.test`.
- La semilla no tiene cuentas inactivas. CP-030 necesita una, que se prepara en la base de prueba.

## Origen de los casos

CP-026 a CP-041 parten de la matriz de Mariela Hurtado adjunta en GV-27 (`CA-01` a `CA-16`), en el mismo orden. Cambió el prefijo porque `CA-01` a `CA-03` ya identifican los criterios de aceptación del curso. CP-042 a CP-049 son nuevos.

La duda que bloqueaba CA-14 a CA-16 está resuelta. Se adaptaron a la creación por un Administrador.

## Situación al 31 de diciembre de 2026

- **API:** existen el acceso, la sesión y la creación de usuarios (GV-26). En `develop` también están las consultas de vuelos (GV-44) y de catálogos (GV-124), que exigen sesión. Faltan las escrituras de vuelos y de catálogos, el historial, las notificaciones, la auditoría y la restauración.
- **Casos:** CP-043 y CP-045 están en `listo` y aprobados en `qa`. Los demás siguen en `PENDING-CODE`; 16 tienen su parte de API comprobada. Ver la [ejecución del 30/12/2026](../05-test-execution/2026-12-30-acceso-api.md).
- **Frontend:** con GV-25, el ingreso, la sesión y el rol son los de la API. La sesión se conserva al recargar y ya no hay usuarios de demostración ni selector de rol. El Administrador crea usuarios en la pestaña "Usuarios" de Administración. Los vuelos y los filtros se leen de la API (GV-43); los catálogos de Administración todavía son de ejemplo.
