# E1. Registro, acceso y roles

| Campo | Detalle |
| --- | --- |
| Requisitos | RF-AER-01, RF-AER-02 y RN-AER-05 |
| Decisiones | P-04 (registro), P-05 (campos), P-12 (contraseña, bloqueo y sesión) y GV-59 (códigos HTTP) |
| Historias | [GV-23](https://tpruebaqa.atlassian.net/browse/GV-23) (reglas y permisos), [GV-79](https://tpruebaqa.atlassian.net/browse/GV-79) (P-12), [GV-25](https://tpruebaqa.atlassian.net/browse/GV-25) (pantallas), [GV-26](https://tpruebaqa.atlassian.net/browse/GV-26) (servicios), [GV-27](https://tpruebaqa.atlassian.net/browse/GV-27) y [GV-28](https://tpruebaqa.atlassian.net/browse/GV-28) (pruebas) |
| Riesgos | R-10 (permisos, 6) |
| Contrato | `POST /usuarios`, `POST /auth/login`, `POST /auth/logout` y `GET /auth/sesion`, en [`openapi.yaml`](../../contracts/openapi.yaml) |
| Casos | CP-026 a CP-047 |

## Registro

| Regla | Se acepta | Se rechaza | Respuesta | Fuente | Casos |
| --- | --- | --- | --- | --- | --- |
| Quién registra | Cualquier persona, sin sesión | | 201. No inicia sesión | P-04 | CP-039 |
| Rol | Siempre Consulta. Los administradores vienen en la semilla | El cliente envía `role` | 400 | P-04 | CP-039, 044 |
| Obligatorios | Nombre, usuario, correo y contraseña | Falta uno o llega vacío | 400, un error por campo | P-05 | CP-040 |
| Unicidad | Usuario y correo nuevos | Repetidos, aunque cambien las mayúsculas | 409 | GV-23 | CP-041 |
| Formatos | Nombre de 2 a 100. Usuario de 3 a 30: letras, dígitos, punto, guion y guion bajo. Correo válido | Otra longitud o formato | 400 | GV-23, P-12 | CP-043 |
| Contraseña | De 10 a 64 caracteres, con mayúscula, minúscula y dígito. Los símbolos son opcionales | No cumple o contiene el nombre de usuario | 400 | P-12 | CP-042 |

## Acceso y sesión

| Regla | Resultado esperado | Fuente | Casos |
| --- | --- | --- | --- |
| Credenciales válidas | 200 con token, vencimiento y usuario con su rol | RF-AER-02 | CP-026, 027 |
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

Matriz aprobada en GV-23:

| Acción | Sin sesión | Consulta | Administrador |
| --- | --- | --- | --- |
| Registrarse e iniciar sesión | Sí | Sí | Sí |
| Consultar vuelos, historial y catálogos | 401 | Sí | Sí |
| Crear, modificar, retrasar o cancelar vuelos | 401 | 403 | Sí |
| Crear, editar o desactivar catálogos | 401 | 403 | Sí |
| Entrar al panel administrativo | Ingreso | No | Sí |
| Consultar la auditoría | 401 | 403 | Sí |

La API lo comprueba aunque la interfaz oculte los botones. Casos: CP-033 y CP-035 a CP-038. El permiso para programar vuelos está en CP-020 (E3).

## Cómo probar los plazos

Los plazos de 15 minutos, 30 minutos y 8 horas no se esperan en tiempo real:

- **API:** en una base local, se adelanta la fecha de vencimiento en las tablas `users` y `sessions`. Solo se modifica una base de prueba propia.
- **Interfaz:** Playwright permite adelantar el reloj del navegador.

Al menos una vez, en la ejecución formal, se comprueba el bloqueo con su espera real de 15 minutos.

## Datos

- Usuarios de la semilla: `admin.qa`, `consulta.uno` y `consulta.dos`. Sus contraseñas se leen de variables de entorno.
- Las pruebas que fallan a propósito registran su propio usuario, para no bloquear los demás.
- Usuarios nuevos: `prueba.` más un sufijo, con correo `@simulador.test`.
- La semilla no tiene cuentas inactivas. CP-030 necesita una, que se prepara en la base de prueba.

## Origen de los casos

CP-026 a CP-041 parten de la matriz de Mariela Hurtado adjunta en GV-27 (`CA-01` a `CA-16`), en el mismo orden. Cambió el prefijo porque `CA-01` a `CA-03` ya identifican los criterios de aceptación del curso. CP-042 a CP-047 son nuevos.

La duda que bloqueaba CA-14 a CA-16 está resuelta: el registro es propio y el rol es siempre Consulta (P-04, GV-23).

## Situación al 28 de diciembre de 2026

- **API:** no existen el registro, el acceso ni los permisos. Todos los casos quedan en `PENDING-CODE`.
- **Frontend:** el acceso es simulado, con usuarios de demostración. No hay pantalla de registro. El selector del encabezado permite que un usuario Consulta pase a Administrador, y al recargar se pierde la sesión.

## Pendientes para el PO

1. **¿Se puede iniciar sesión escribiendo el usuario con otras mayúsculas o con espacios en los extremos?** GV-23 define que es único sin distinguir mayúsculas, pero no cómo se compara al ingresar. La maqueta lo acepta. Falta un caso.
2. **¿A qué pantalla llega cada rol después de ingresar?** GV-25 dice "redirige según rol" sin indicar el destino. La maqueta lleva a ambos al panel de vuelos, y así lo comprueban CP-026 y CP-027.
3. **La matriz de riesgos no incluye** la exposición de contraseñas o el uso indebido de cuentas y sesiones. Los casos sin riesgo asociado usan la prioridad de la épica, Alta.
