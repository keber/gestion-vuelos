# Backend

API con [Fastify](https://fastify.dev) y TypeScript sobre SQLite.
Incluye el endpoint de salud, el módulo de autenticación y
autorización (GV-26), la creación de vuelos (GV-38), la consulta
de vuelos (GV-44) y la consulta de catálogos (GV-124).

Requiere Node.js 22.18 o superior; la imagen usa la 24.
Node ejecuta TypeScript directamente, sin compilar, y trae
SQLite incluido (`node:sqlite`).

## Instalación y ejecución

Desde la carpeta `backend/`:

```sh
npm ci
npm run dev          # http://127.0.0.1:3000/api/health
npm test
npm run typecheck
npm run db:restaurar # borra los datos locales y vuelve a la semilla; con el servidor detenido
```

La base local se crea sola en `backend/data/`.
Variables opcionales: `PORT`, `DB_PATH` y `ADMIN_PASSWORD`.
Con `WEB_DIR=../frontend/dist` sirve también el frontend
compilado, como en los entornos desplegados.

El módulo utiliza el esquema SQLite versión 5 (GV-62).

Consulta [Despliegue](../docs/despliegue.md).

## Módulo de autenticación y autorización (GV-26)

### Estructura

| Archivo                     | Responsabilidad                                 |
| --------------------------- | ----------------------------------------------- |
| `src/auth/rutas.ts`         | Endpoints y respuestas HTTP.                    |
| `src/auth/servicio.ts`      | Autenticación, sesiones y creación de usuarios. |
| `src/auth/seguridad.ts`     | Hash de contraseñas y generación de tokens.     |
| `src/auth/middleware.ts`    | Validación de sesiones y autorización por rol.  |
| `src/auth/validaciones.ts`  | Validación de los datos de entrada.             |
| `src/auditoria/registro.ts` | Registro de eventos de auditoría.               |
| `test/auth.test.ts`         | Pruebas automatizadas del módulo.               |

### Endpoints

| Método | Ruta               | Acceso        | Respuesta exitosa |
| ------ | ------------------ | ------------- | ----------------- |
| GET    | `/api/health`      | Público       | 200               |
| POST   | `/api/auth/login`  | Público       | 200               |
| GET    | `/api/auth/sesion` | Autenticado   | 200               |
| POST   | `/api/auth/logout` | Autenticado   | 200               |
| POST   | `/api/usuarios`    | Administrador | 201               |

### Autenticación

El inicio de sesión recibe un objeto JSON con los campos
`username` y `password`.

Ejemplo de solicitud:

```json
{
  "username": "admin.qa",
  "password": "<contraseña configurada>"
}
```

Una autenticación exitosa devuelve un token, su fecha de
expiración y los datos públicos del usuario.

Los datos públicos incluyen `id`, `full_name`, `username`,
`email` y `role`.

El nombre completo se obtiene de la columna `full_name`
de la tabla `users`, tanto en el inicio de sesión como en
la consulta de sesión activa (GV-83).

Las solicitudes protegidas deben incluir el encabezado:

```http
Authorization: Bearer <token>
```

El nombre de usuario se compara sin distinguir mayúsculas
y minúsculas, y admite espacios exteriores durante el ingreso.
La contraseña se verifica exactamente como fue ingresada.

### Reglas de seguridad

- Las contraseñas se almacenan mediante bcrypt con factor
  de coste 12.
- Los tokens se generan con 32 bytes aleatorios
  criptográficamente seguros.
- Los tokens se almacenan mediante hash SHA-256.
- Las contraseñas y sus hashes no se incluyen en las
  respuestas de la API.
- Los usuarios inexistentes, las cuentas inactivas y las
  contraseñas incorrectas reciben una respuesta genérica 401.
- Se realiza una verificación ficticia con bcrypt para
  reducir diferencias temporales en la autenticación.
- Cinco intentos fallidos consecutivos bloquean la cuenta
  durante 15 minutos.
- El quinto intento fallido devuelve HTTP 423.
- Los intentos durante el bloqueo no extienden su duración.
- Cada dirección IP puede hacer 20 intentos de ingreso por minuto
  en producción y 100 en los demás entornos. Al superarlos, la API
  responde 429 sin revisar las credenciales ni registrar el intento.
- La IP se obtiene de `X-Forwarded-For` solo si la conexión viene de
  un proxy de la red privada.
- Una autenticación exitosa reinicia el contador de intentos.
- Las sesiones vencen después de 30 minutos de inactividad
  o al alcanzar una duración máxima de 8 horas.
- El cierre de sesión invalida el token utilizado.
- Los intentos de autenticación procesados por el servicio
  se registran en la tabla `login_attempts`.
- Los eventos de acceso se registran en `audit_log`.
- Las respuestas del módulo incluyen `Cache-Control: no-store`.

### Autorización por rol

| Permiso                 | Administrador | Consulta |
| ----------------------- | ------------- | -------- |
| Iniciar sesión          | Sí            | Sí       |
| Consultar sesión propia | Sí            | Sí       |
| Cerrar sesión propia    | Sí            | Sí       |
| Crear usuarios          | Sí            | No       |
| Crear vuelos            | Sí            | No       |
| Consultar vuelos        | Sí            | Sí       |
| Consultar catálogos     | Sí            | Sí       |

El middleware permite exigir una sesión válida y restringir
operaciones al rol Administrador.

En la creación de usuarios se comprueba la autenticación
y el rol antes de procesar y validar el cuerpo de la solicitud.

Las consultas de vuelos y de catálogos exigen sesión.
La creación de vuelos exige una sesión válida de Administrador
y comprueba los permisos antes de procesar el cuerpo de la
solicitud. Los endpoints que falten deberán incorporar su
protección al implementarse.

### Creación de usuarios

El endpoint `POST /api/usuarios` requiere una sesión válida
de Administrador.

Campos requeridos:

| Campo       | Validación                                                                                     |
| ----------- | ---------------------------------------------------------------------------------------------- |
| `full_name` | Entre 2 y 100 caracteres, después de quitar espacios exteriores.                               |
| `username`  | Entre 3 y 30 caracteres, letras ASCII, números, puntos, guiones y guiones bajos. Sin espacios. |
| `email`     | Entre 6 y 254 caracteres, con formato de correo electrónico válido.                            |
| `password`  | Entre 10 y 64 caracteres y un máximo de 72 bytes UTF-8, con mayúsculas, minúsculas y dígitos.  |
| `role`      | `administrador` o `consulta`.                                                                  |

El nombre de usuario y el correo electrónico deben ser únicos,
sin distinguir mayúsculas y minúsculas.

El correo electrónico se almacena en minúsculas.

La contraseña no puede contener el nombre de usuario,
sin distinguir mayúsculas y minúsculas.

El límite de 72 bytes UTF-8 evita el truncamiento de
contraseñas por bcrypt.

Las longitudes se comprueban contando puntos de código Unicode.

No se permiten campos adicionales ni caracteres nulos en
el nombre completo, nombre de usuario o correo electrónico.

No se permite el registro público de usuarios.

La creación exitosa devuelve HTTP 201 y los datos públicos
del usuario, sin incluir su contraseña ni su hash.

### Auditoría (GV-84)

El módulo registra los siguientes eventos en `audit_log`:

| Evento           | Resultado | Descripción                                  |
| ---------------- | --------- | -------------------------------------------- |
| `login_ok`       | `exito`   | Inicio de sesión correcto.                   |
| `login_fail`     | `rechazo` | Intento de autenticación fallido.            |
| `account_locked` | `rechazo` | Bloqueo de cuenta por intentos fallidos.     |
| `logout`         | `exito`   | Cierre de sesión correcto.                   |
| `user_create`    | `exito`   | Creación de usuario por un administrador.    |
| `user_create`    | `rechazo` | Intento de creación por un usuario Consulta. |

Los eventos incluyen el usuario responsable cuando es
identificable, la entidad, su identificador cuando corresponde,
el resultado y la fecha UTC.

Los eventos de rechazo incluyen el motivo correspondiente.

En los eventos de creación exitosa se registra al administrador
como autor y el identificador del usuario creado como entidad.

No se registran contraseñas, hashes ni tokens en estos eventos.

Las operaciones de autenticación, cierre de sesión y creación
de usuarios incorporan sus registros de auditoría dentro de
las transacciones correspondientes.

Si falla el registro de auditoría durante la creación de un
usuario, la operación se revierte para evitar registros parciales.

La función `registrarAuditoria()` está disponible en
`src/auditoria/registro.ts` para su reutilización por otros
módulos.

El servicio que la invoca es responsable de administrar la
transacción y evitar el envío de información sensible.

### Correcciones de errores (GV-85)

Se incorporaron las siguientes correcciones:

- La dirección local IPv6 `::1` se normaliza a `127.0.0.1`
  para cumplir la restricción de `login_attempts.source_ip`.
- Las direcciones IP cuya longitud no cumple la restricción
  de la base de datos se registran como nulas.
- Los nombres de usuario con caracteres nulos se rechazan
  mediante HTTP 400.
- Los nombres completos se validan contando puntos de código
  Unicode, evitando aceptar un único emoji como dos caracteres.
- Los caracteres nulos en los campos de creación de usuarios
  que se almacenan como texto se rechazan mediante HTTP 400.

### Respuestas HTTP

| Estado | Código                   | Descripción                         |
| ------ | ------------------------ | ----------------------------------- |
| 200    | —                        | Operación exitosa.                  |
| 201    | —                        | Usuario creado.                     |
| 400    | `validation_error`       | Datos o solicitud inválidos.        |
| 401    | `invalid_credentials`    | Credenciales incorrectas.           |
| 401    | `unauthenticated`        | Sesión ausente, inválida o vencida. |
| 403    | `forbidden`              | Permisos insuficientes.             |
| 409    | `duplicate_value`        | Usuario o correo duplicado.         |
| 413    | `payload_too_large`      | Solicitud demasiado grande.         |
| 415    | `unsupported_media_type` | Tipo de contenido no admitido.      |
| 423    | `account_locked`         | Cuenta bloqueada temporalmente.     |
| 429    | `too_many_requests`      | Demasiados intentos de ingreso.     |
| 500    | `internal_error`         | Error interno inesperado.           |

Los códigos `payload_too_large` y `unsupported_media_type`
están incorporados en el contrato OpenAPI actualizado (GV-86).

Las respuestas de error incluyen `code` y `message`.
Los errores de validación pueden incluir un arreglo `errors`
con los campos afectados y sus mensajes correspondientes.

Ejemplo:

```json
{
  "code": "invalid_credentials",
  "message": "Usuario o contraseña incorrectos."
}
```

Las respuestas 423 y 429 incluyen
el encabezado `Retry-After`, expresado en segundos.

#### Mensajes aprobados por el Product Owner

Según la decisión del 30 de diciembre de 2026 (GV-36):

| Código            | Mensaje                                               |
| ----------------- | ----------------------------------------------------- |
| `unauthenticated` | Inicia sesión para continuar                          |
| `forbidden`       | No tienes permiso para esta operación                 |
| `internal_error`  | No se pudo completar la operación. Inténtalo de nuevo |

El mensaje de `invalid_credentials` se mantiene sin cambios.

Los errores internos no exponen detalles de SQLite ni
información interna del servidor.

## Creación de vuelos (GV-38)

El módulo permite programar vuelos mediante una sesión válida
de Administrador, aplicando las reglas del simulador y
persistiendo los datos en SQLite.

### Estructura

| Archivo                            | Responsabilidad                               |
| ---------------------------------- | --------------------------------------------- |
| `src/vuelos/rutas-creacion.ts`     | Endpoint, autorización y respuestas HTTP.     |
| `src/vuelos/validaciones.ts`       | Validación y normalización de datos.          |
| `src/vuelos/servicio.ts`           | Catálogos, duplicados y persistencia atómica. |
| `src/vuelos/consulta.ts`           | Consulta y representación de los vuelos.      |
| `src/auditoria/registro.ts`        | Registro de eventos de auditoría.             |
| `test/vuelos-validaciones.test.ts` | Pruebas de validación de datos.               |
| `test/vuelos-servicio.test.ts`     | Pruebas del servicio y la persistencia.       |
| `test/vuelos-creacion.test.ts`     | Pruebas de integración del endpoint.          |

### Endpoint

| Método | Ruta          | Acceso        | Respuesta exitosa |
| ------ | ------------- | ------------- | ----------------- |
| POST   | `/api/vuelos` | Administrador | 201               |

La solicitud requiere los encabezados:

```http
Authorization: Bearer <token>
Content-Type: application/json
```

Ejemplo de solicitud con datos ficticios:

```json
{
  "operation_id": "AND-901",
  "airline_code": "AND",
  "origin_code": "SCTB",
  "destination_code": "SCSN",
  "departure_utc": "2027-03-15T13:00:00Z",
  "arrival_utc": "2027-03-15T13:40:00Z",
  "aircraft_type_id": 1
}
```

El campo `aircraft_type_id` es opcional y admite `null`.

La respuesta exitosa devuelve HTTP 201 y un objeto con
las propiedades `flight` y `confirmation`, según el
[contrato OpenAPI](../contracts/openapi.yaml).

El vuelo se crea con estado `Programado` y revisión inicial `1`,
asignados exclusivamente por el backend.

### Reglas de validación

- El identificador de operación se normaliza a mayúsculas
  y se eliminan sus espacios exteriores.
- El identificador debe contener tres letras, un guion y
  tres dígitos.
- El prefijo debe coincidir con el código de la aerolínea.
- La aerolínea y los aeródromos deben existir y estar activos.
- El modelo de aeronave, cuando se indica, debe existir
  y estar activo.
- El origen y el destino deben ser distintos.
- La ruta debe incluir SCTB o SCLC.
- Los horarios deben corresponder a fechas reales en formato
  UTC `AAAA-MM-DDThh:mm:ssZ`.
- La llegada debe ser estrictamente posterior a la salida.
- No se admiten campos adicionales, incluidos `status`
  y `revision`.

Los horarios se almacenan en UTC y la respuesta conserva
la zona horaria correspondiente a cada aeródromo.

### Persistencia y atomicidad (GV-80)

La creación exitosa incorpora dentro de una única transacción:

1. El vuelo con estado inicial `Programado` y revisión `1`.
2. El historial inicial de creación, generado por SQLite.
3. Una confirmación vinculada al historial.
4. Una notificación simulada.
5. Un evento de auditoría `flight_create` con resultado `exito`.

Si falla cualquiera de estas operaciones, la transacción
se revierte completamente mediante `ROLLBACK`.

Las notificaciones son simuladas; no se envían correos reales.

### Identificadores duplicados (GV-81)

El identificador de operación es único, independientemente
de la fecha, ruta o estado del vuelo existente.

Los identificadores de vuelos cancelados tampoco pueden
reutilizarse.

La comprobación de duplicidad utiliza el identificador
normalizado y se complementa con la restricción `UNIQUE`
de SQLite.

Los duplicados devuelven HTTP 409:

```json
{
  "code": "duplicate_operation",
  "message": "Ya existe una operación con el identificador AND-101",
  "errors": [
    {
      "field": "operation_id",
      "message": "Ya está registrado"
    }
  ]
}
```

### Autorización y respuestas HTTP (GV-82)

La autenticación y la autorización se comprueban antes
de procesar el cuerpo de la solicitud.

| Estado | Código                   | Descripción                    |
| ------ | ------------------------ | ------------------------------ |
| 201    | —                        | Vuelo creado correctamente.    |
| 400    | `validation_error`       | Datos o solicitud inválidos.   |
| 401    | `unauthenticated`        | Sesión ausente o inválida.     |
| 403    | `forbidden`              | Permisos insuficientes.        |
| 409    | `duplicate_operation`    | Identificador duplicado.       |
| 413    | `payload_too_large`      | Solicitud demasiado grande.    |
| 415    | `unsupported_media_type` | Tipo de contenido no admitido. |
| 500    | `internal_error`         | Error interno inesperado.      |

La comprobación de duplicados se realiza después de validar
los datos de entrada y antes de comprobar los catálogos.

Los errores internos no exponen detalles de SQLite.

Los intentos de creación por usuarios Consulta generan
un evento de auditoría `flight_create` con resultado `rechazo`.

Los rechazos por validación o duplicidad no generan registros
operacionales ni eventos adicionales de auditoría.

### Pruebas automatizadas

Desde la raíz del repositorio:

```sh
npm --prefix backend run typecheck
npm --prefix backend test
node --test backend/test/vuelos-creacion.test.ts
```

Las pruebas utilizan bases SQLite temporales e independientes
de la base local de desarrollo.

Se incluyen comprobaciones de:

- Creación con y sin modelo de aeronave.
- Campos obligatorios, formatos y mensajes aprobados por el PO.
- Catálogos existentes, inexistentes, activos e inactivos.
- Las diez rutas autorizadas entre los aeródromos de la semilla.
- Horarios UTC, cambios de fecha y zonas horarias diferentes.
- Autenticación, autorización y auditoría de rechazos.
- Identificadores duplicados y normalización.
- Cinco solicitudes HTTP concurrentes con el mismo identificador.
- Reversión completa ante fallos internos.
- Manejo de errores del protocolo HTTP.

### Resultado de verificación de GV-38

Última ejecución registrada: 31 de diciembre de 2026,
después de integrar los cambios de GV-160 y GV-161.

| Grupo                          | Aprobadas | Fallidas |
| ------------------------------ | --------: | -------: |
| Autenticación y usuarios       |        44 |        0 |
| Backend general                |         5 |        0 |
| Consulta de catálogos          |         4 |        0 |
| Limitación de ingreso (GV-161) |         7 |        0 |
| Consulta de vuelos             |        14 |        0 |
| Servicio de vuelos             |        36 |        0 |
| Validaciones de vuelos         |        27 |        0 |
| Endpoint de creación de vuelos |        34 |        0 |
| Total                          |       171 |        0 |

La comprobación de TypeScript finalizó sin errores.

La suite completa finalizó sin pruebas fallidas,
canceladas, omitidas ni pendientes.

Tiempo de ejecución: aproximadamente 59,73 segundos.

Se incorporaron comprobaciones automatizadas de backend
para los 23 casos de E3 con componente API.

### Dependencias y limitaciones de GV-38

- GV-126: sincronización y mensajes aprobados por el PO.
- GV-80: persistencia, historial, confirmación, notificación
  y auditoría dentro de una transacción.
- GV-81: detección y rechazo de identificadores duplicados.
- GV-82: implementación y pruebas del endpoint.
- GV-62: esquema SQLite versión 5.
- GV-26: autenticación y autorización.
- GV-50: incorporación de la revisión inicial del vuelo
  conforme al contrato actualizado.

La prueba de concurrencia utiliza cinco peticiones HTTP
contra una misma instancia del backend. No verifica
concurrencia entre procesos independientes.

Las pruebas de catálogos que requieren registros adicionales
utilizan datos ficticios insertados en bases temporales.

La definición definitiva de determinados campos de auditoría
queda sujeta a GV-91.

Las pruebas de interfaz CP-023 y CP-024, la integración con
el frontend y la ejecución formal de QA quedan pendientes.

Estos resultados corresponden a la versión de desarrollo
evaluada y no sustituyen las verificaciones formales de QA.

## Consulta de vuelos (GV-44)

| Método | Ruta                         | Acceso      | Respuesta exitosa |
| ------ | ---------------------------- | ----------- | ----------------- |
| GET    | `/api/vuelos`                | Autenticado | 200               |
| GET    | `/api/vuelos/{operation_id}` | Autenticado | 200               |

Los filtros, la respuesta y los errores están en el
[contrato OpenAPI](../contracts/openapi.yaml). Además:

- `date` es el día de salida en `America/Santiago`. Sus límites en UTC
  se calculan con la zona horaria, así que cubren los días de 23 y 25 horas.
- Un filtro vacío, repetido o desconocido responde 400. La respuesta
  informa todos los filtros con errores.
- Las consultas usan los índices de `flights`; `test/vuelos-consulta.test.ts`
  lo comprueba con 1.000 vuelos.

| Archivo                        | Responsabilidad                          |
| ------------------------------ | ---------------------------------------- |
| `src/vuelos/rutas-consulta.ts` | Endpoints y respuestas HTTP.             |
| `src/vuelos/filtros.ts`        | Validación de filtros y límites del día. |
| `src/vuelos/consulta.ts`       | Consulta SQL y formato de los vuelos.    |

## Consulta de catálogos (GV-124)

| Método | Ruta                    | Acceso      | Respuesta exitosa |
| ------ | ----------------------- | ----------- | ----------------- |
| GET    | `/api/aerodromos`       | Autenticado | 200               |
| GET    | `/api/aerolineas`       | Autenticado | 200               |
| GET    | `/api/modelos-aeronave` | Autenticado | 200               |

La respuesta es `{ "items": [...] }`, con los campos del
[contrato OpenAPI](../contracts/openapi.yaml). Además:

- Aeródromos y aerolíneas se ordenan por código, y modelos, por nombre.
- `active=true` devuelve solo los activos y `active=false`, solo los
  inactivos. Sin el filtro se devuelven todos.
- Otro valor, o un filtro repetido o desconocido, responde 400.
- Crear, editar y desactivar todavía no están disponibles (GV-32).

| Archivo                           | Responsabilidad                    |
| --------------------------------- | ---------------------------------- |
| `src/catalogos/rutas-consulta.ts` | Endpoints y respuestas HTTP.       |
| `src/catalogos/filtros.ts`        | Validación del filtro `active`.    |
| `src/catalogos/consulta.ts`       | Consulta SQL de los tres listados. |

## Pruebas automatizadas

Desde la raíz del repositorio:

```sh
npm --prefix backend run typecheck
npm --prefix backend test
```

Las pruebas utilizan bases SQLite temporales e independientes
de la base local de desarrollo.

Cobertura funcional del módulo:

- Inicio de sesión y validación de credenciales.
- Campos obligatorios, longitudes y campos adicionales.
- Bloqueo temporal y reinicio de intentos fallidos.
- Expiración de sesiones.
- Cierre de sesión e invalidación de tokens.
- Restricciones de acceso según el rol.
- Almacenamiento de tokens mediante hash.
- Respuestas genéricas ante credenciales incorrectas.
- Manejo de JSON malformado, contenido no admitido
  y solicitudes demasiado grandes.
- Creación de usuarios de ambos roles por administradores.
- Duplicidad de nombres de usuario y correos electrónicos.
- Validación de contraseñas y valores límite.
- Recuperación del nombre completo real.
- Auditoría de accesos y creación de usuarios.
- Auditoría de intentos de creación por usuarios Consulta.
- Reversión de la creación ante fallos de auditoría.
- Regresión de los errores identificados en GV-85.
- Mensajes de error aprobados por el Product Owner.

### Resultado de verificación de GV-26

Última ejecución registrada: 30 de diciembre de 2026.

| Grupo                                | Aprobadas | Fallidas |
| ------------------------------------ | --------: | -------: |
| Backend original                     |         5 |        0 |
| Autenticación y autorización inicial |        21 |        0 |
| Manejo de errores HTTP               |         3 |        0 |
| Creación de usuarios y auditoría     |        10 |        0 |
| Valores límite de CP-042 y CP-043    |         4 |        0 |
| Regresión de GV-85                   |         4 |        0 |
| Mensajes de error aprobados          |         2 |        0 |
| Total                                |        49 |        0 |

La comprobación de TypeScript también finalizó sin errores.

Estos resultados corresponden a la versión de desarrollo
evaluada y no sustituyen las pruebas formales de QA.

## Dependencias y limitaciones de GV-26

### Dependencias integradas

- GV-27: contrato OpenAPI actualizado para autenticación
  y creación de usuarios por administradores.
- GV-62: esquema SQLite versión 5, con la columna
  `full_name` y las estructuras de auditoría.
- GV-86: incorporación de los códigos HTTP 413 y 415
  al contrato.

### Observaciones del PR #32 atendidas

- GV-83: recuperación del nombre completo real.
- GV-84: registro de eventos de acceso y creación de usuarios.
- GV-85: corrección de los tres escenarios que devolvían 500.
- GV-86: alineación de los códigos de error con el contrato.
- Actualización de los mensajes aprobados por el Product Owner.

### Limitaciones y trabajo posterior

- Coordinar el uso del middleware con los demás módulos.
- Coordinar el manejo global de errores con los futuros
  servicios del backend.
- Incorporar la auditoría de las operaciones administrativas
  de los demás módulos durante su implementación.
- La mitigación de diferencias temporales no cuenta todavía
  con pruebas específicas de tiempos de respuesta.
- La auditoría de creaciones rechazadas por validaciones o
  duplicidad queda sujeta a definición funcional.
- Las pruebas de interfaz y la consulta de auditoría mediante
  su endpoint correspondiente requieren la integración de
  los módulos respectivos.
- La integración definitiva de GV-26 queda sujeta a la
  revisión del PR y a las verificaciones formales de QA.

Consulta el [contrato OpenAPI](../contracts/openapi.yaml)
y la [documentación de QA](../qa/README.md).
