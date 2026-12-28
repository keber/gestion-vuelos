# Backend

API con [Fastify](https://fastify.dev) y TypeScript sobre SQLite.
Incluye el endpoint de salud y el módulo de autenticación y
autorización desarrollado en GV-26.

Requiere Node.js 22.18 o superior; la imagen usa la 24.
Node ejecuta TypeScript directamente, sin compilar, y trae
SQLite incluido (`node:sqlite`).

## Instalación y ejecución

Desde la carpeta `backend/`:

```sh
npm ci
npm run dev           # http://127.0.0.1:3000/api/health
npm test
npm run typecheck
npm run db:restaurar  # borra los datos locales y vuelve a la semilla; con el servidor detenido
```

La base local se crea sola en `backend/data/`.
Variables opcionales: `PORT`, `DB_PATH` y `ADMIN_PASSWORD`.
Con `WEB_DIR=../frontend/dist` sirve también el frontend
compilado, como en los entornos desplegados.

Consulta [Despliegue](../docs/despliegue.md).

## Módulo de autenticación y autorización (GV-26)

### Estructura

| Archivo                    | Responsabilidad                                 |
| -------------------------- | ----------------------------------------------- |
| `src/auth/rutas.ts`        | Endpoints y respuestas HTTP.                    |
| `src/auth/servicio.ts`     | Autenticación, sesiones y creación de usuarios. |
| `src/auth/seguridad.ts`    | Hash de contraseñas y generación de tokens.     |
| `src/auth/middleware.ts`   | Validación de sesiones y autorización por rol.  |
| `src/auth/validaciones.ts` | Validación de los datos de entrada.             |
| `test/auth.test.ts`        | Pruebas automatizadas del módulo.               |

### Endpoints

| Método | Ruta               | Acceso        | Respuesta exitosa           |
| ------ | ------------------ | ------------- | --------------------------- |
| GET    | `/api/health`      | Público       | 200                         |
| POST   | `/api/auth/login`  | Público       | 200                         |
| GET    | `/api/auth/sesion` | Autenticado   | 200                         |
| POST   | `/api/auth/logout` | Autenticado   | 200                         |
| POST   | `/api/usuarios`    | Administrador | 201 (integración pendiente) |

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

Las solicitudes protegidas deben incluir el encabezado:

```http
Authorization: Bearer <token>
```

El nombre de usuario admite mayúsculas, minúsculas y espacios
exteriores. La contraseña se verifica exactamente como fue
ingresada.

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
- Una autenticación exitosa reinicia el contador de intentos.
- Las sesiones vencen después de 30 minutos de inactividad
  o al alcanzar una duración máxima de 8 horas.
- El cierre de sesión invalida el token utilizado.
- Los intentos de autenticación procesados por el servicio
  se registran en la tabla `login_attempts`.
- Las respuestas del módulo incluyen `Cache-Control: no-store`.

### Autorización por rol

| Permiso                 | Administrador              | Consulta |
| ----------------------- | -------------------------- | -------- |
| Iniciar sesión          | Sí                         | Sí       |
| Consultar sesión propia | Sí                         | Sí       |
| Cerrar sesión propia    | Sí                         | Sí       |
| Crear usuarios          | Sí (integración pendiente) | No       |

El middleware permite exigir una sesión válida y restringir
operaciones al rol Administrador.

La protección de los futuros endpoints de vuelos, catálogos
y otros módulos deberá incorporarse durante su implementación.

### Creación de usuarios

El endpoint `POST /api/usuarios` requiere una sesión válida
de Administrador.

Campos requeridos:

| Campo       | Validación                                                                       |
| ----------- | -------------------------------------------------------------------------------- |
| `full_name` | Entre 2 y 100 caracteres.                                                        |
| `username`  | Entre 3 y 30 caracteres, letras ASCII, números, puntos, guiones y guiones bajos. |
| `email`     | Formato de correo electrónico válido.                                            |
| `password`  | Entre 10 y 64 caracteres, con mayúsculas, minúsculas y dígitos.                  |
| `role`      | `administrador` o `consulta`.                                                    |

El nombre de usuario y el correo electrónico deben ser únicos,
sin distinguir mayúsculas y minúsculas.

La contraseña no puede contener el nombre de usuario.
También se aplica el límite técnico de 72 bytes de bcrypt,
pendiente de revisión con el contrato definitivo.

No se permite el registro público de usuarios.

La creación exitosa de usuarios requiere la integración
del esquema SQLite actualizado en GV-62.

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
| 500    | `internal_error`         | Error interno inesperado.           |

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

Las respuestas de bloqueo generadas por el servicio incluyen
el encabezado `Retry-After`, expresado en segundos.

Los códigos adicionales de infraestructura HTTP y el alcance
del controlador global de errores deberán coordinarse con
el contrato API y los demás módulos del backend.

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

### Resultado de verificación de GV-26

Última ejecución registrada: 28 de diciembre de 2026.

| Grupo                        | Aprobadas | Fallidas |
| ---------------------------- | --------: | -------: |
| Backend original             |         5 |        0 |
| Autenticación y autorización |        21 |        0 |
| Manejo de errores HTTP       |         3 |        0 |
| Total                        |        29 |        0 |

La comprobación de TypeScript también finalizó sin errores.

Estos resultados corresponden a la versión de desarrollo
evaluada y no sustituyen las pruebas formales de QA.

## Dependencias y limitaciones pendientes de GV-26

- GV-27: integración del contrato OpenAPI actualizado para
  autenticación y creación de usuarios por administradores.
- GV-62: integración del esquema SQLite versión 5, que
  incorpora la columna `full_name` en la tabla `users`.
- Sustituir el uso provisional de `username` como `full_name`
  en las respuestas de autenticación y consulta de sesión.
- Ejecutar las pruebas de creación exitosa de usuarios,
  duplicidad y validaciones asociadas al nuevo esquema.
- Revisar la compatibilidad definitiva de las respuestas HTTP.
- Coordinar el uso del middleware con los demás módulos.
- La mitigación de diferencias temporales no cuenta todavía
  con pruebas específicas de tiempos de respuesta.

La implementación no debe considerarse completamente
integrada hasta resolver estas dependencias y ejecutar
las pruebas correspondientes.

Consulta el [contrato OpenAPI](../contracts/openapi.yaml)
y la [documentación de QA](../qa/README.md).
