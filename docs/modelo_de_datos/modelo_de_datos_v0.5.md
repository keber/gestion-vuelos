# Modelo de Datos v0.5

Simulador de Gestión de Vuelos – Plataforma QA \| SQLite

| **Campo**               | **Detalle**                                                                                                                                                                             |
|-------------------------|-----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| **Versión** | 0.5: alinea la v0.4 con el [contrato de la API](../../contracts/openapi.yaml) y con las decisiones del PO. Revisada por Mariela Hurtado (PR [#30](https://github.com/keber/gestion-vuelos/pull/30)) |
| **Fecha** | 28 de diciembre de 2026 |
| **Documento base**      | Bases Técnicas – Proyecto Tráfico Aéreo v1.0 (sección 4: persistencia en JSON, CSV o SQLite)                                                                                            |
| **Archivos del modelo** | [`backend/db/schema.sql`](../../backend/db/schema.sql), [`backend/db/seed.sql`](../../backend/db/seed.sql) y [`tests/db/verificar_modelo.py`](../../tests/db/verificar_modelo.py) |
| **Diagramas BPMN** | Imágenes en la sección 7. Del alta de vuelo también está el [archivo editable](modelo_de_datos_assets/bpmn-alta-vuelo.bpmn) |

## Cambios respecto de la v0.4

| **Ajuste** | **Qué cambia** | **Origen** |
|---|---|---|
| **Identificador** | Se elimina `flight_number`. `operation_id` exige el formato `AND-104`, su prefijo debe coincidir con la aerolínea y no cambia | P-06, GV-35 |
| **Rutas** | La base rechaza una ruta sin SCTB ni SCLC, y no permite cambiar la ruta de un vuelo ya programado | P-08, GV-29, GV-49 |
| **Historial** | Cada operación tiene un número de revisión que agrupa sus cambios. En la creación, el valor previo es nulo y no hay motivo | GV-53 |
| **Retrasos** | Un segundo retraso exige su propio motivo y lo guarda. Ya no se puede reutilizar un motivo antiguo | GV-47 |
| **Estados terminales** | También bloquean el cambio de aeronave, aerolínea y ruta | GV-47 |
| **Confirmaciones** | Una por operación. Se agrega el tipo `cambio_estado`, para En Horario y Aterrizado | GV-47, GV-53 |
| **Usuarios** | Se agrega `full_name`. Solo un administrador crea usuarios | GV-23 |
| **Acceso** | Sin lista de contraseñas comunes ni desbloqueo manual. La contraseña no supera 72 bytes ni contiene el nombre de usuario, sin distinguir mayúsculas | GV-79, GV-88 |
| **Auditoría** | Se agregan resultado y motivo del rechazo. La creación de usuarios se registra como `user_create` | GV-53 |
| **Catálogos** | No se desactiva un modelo de aeronave con vuelos vigentes. El tipo de nodo `ficticio` pasa a `destino` | RN-AER-01, GV-29 |
| **Validaciones** | 400 en lugar de 422 | GV-59 |
| **Semilla** | Catálogo aprobado y los mismos vuelos, usuarios e historial del mock | GV-21, GV-29 |

## Cambios de la v0.4 respecto de la v0.3

| **Ajuste**                  | **Qué cambia**                                                                                                                                                                | **Sección** |
|-----------------------------|-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|-------------|
| **Diccionario de datos**    | Todas las tablas con tipo, formato, longitud, obligatoriedad y unicidad. Se agregan login_attempts y sessions.                                                                | 3           |
| **Autenticación y bloqueo** | Política nueva: contraseña, bloqueo tras 5 intentos fallidos, sesión, roles y auditoría. La semilla deja SHA-256 sin sal.                                                     | 4           |
| **Estados de vuelo**        | Pasan de 3 a 5 estados (Programado, En Horario, Retrasado, Cancelado, Aterrizado) y de 3 a 9 transiciones válidas. Cancelado y Aterrizado son terminales. P-03 queda cerrado. | 5           |
| **Diagramas técnicos**      | Diagrama ER actualizado y tres diagramas BPMN de flujo de datos: inicio de sesión, alta de vuelo y cambio de estado.                                                          | 2 y 7       |

*Las etiquetas [Nuevo] y [Modificado] indican la última versión en que cambió cada fila.*

## 1. Propósito y decisiones

Este documento describe el modelo de datos del simulador sobre SQLite: entidades, relaciones, restricciones y la forma en que cada regla de negocio queda protegida en la base. El documento base admite JSON, CSV o SQLite para la persistencia; se elige SQLite porque permite hacer cumplir las reglas con restricciones y disparadores, sin servidor aparte, y facilita reiniciar el estado entre pruebas.

- **Transición:** en el Sprint 0 el mock sigue en JSON Server. SQLite se incorpora con la historia de la API de vuelos del Sprint 1.

- **Criterio de diseño:** la integridad no depende solo del código de la aplicación: la base rechaza datos que violan las reglas. Así las pruebas de API y de base se verifican de forma independiente.

- **Alcance:** el modelo sirve al simulador de pruebas; no busca ser un modelo operacional de aviación.

- **Aeronave:** cada vuelo puede indicar el modelo de aeronave (catálogo de aviación general, sin matrículas). Es opcional (P-11).

- **Datos reales y ficticios:** los datos son simulados, con algunas referencias reales: los aeródromos SCTB, SCLC, SCSN y SCVM (P-10) y los modelos de aeronave (P-11). SCF9, las aerolíneas, los vuelos, los horarios y los usuarios son inventados y no representan operaciones reales. La aclaración completa está en `docs/datos-simulados.md` (GV-20).

- **Estados de vuelo:** el ciclo de vida sigue la matriz de transiciones de la sección 5. Los estados terminales bloquean cualquier modificación.

- **Acceso:** la autenticación y el bloqueo de cuentas se definen en la sección 4 y se guardan en la base (contadores, intentos y sesiones).

## 2. Diagrama entidad-relación

Generado desde `schema.sql` v0.5. PK = clave primaria, FK = clave foránea, UK = único.

```mermaid
erDiagram
  users ||--o{ login_attempts : "user_id"
  users ||--o{ sessions : "user_id"
  flight_statuses ||--o{ flight_status_transitions : "from_status, to_status"
  users ||--o{ flights : "created_by, updated_by"
  flight_statuses ||--o{ flights : "status"
  aircraft_types ||--o{ flights : "aircraft_type_id"
  airports ||--o{ flights : "destination_id, origin_id"
  airlines ||--o{ flights : "airline_id"
  users ||--o{ flight_history : "author_id"
  flights ||--o{ flight_history : "flight_id"
  users ||--o{ confirmations : "created_by"
  flight_history ||--o| confirmations : "history_id"
  flights ||--o{ confirmations : "flight_id"
  confirmations ||--o{ notifications : "confirmation_id"
  users ||--o{ audit_log : "user_id"
  users {
    INTEGER id PK
    TEXT full_name
    TEXT username UK
    TEXT email UK
    TEXT password_hash
    TEXT role
    INTEGER active
    INTEGER failed_attempts
    TEXT locked_until_utc "opcional"
    TEXT last_login_utc "opcional"
    TEXT password_changed_utc
    TEXT created_at_utc
  }
  login_attempts {
    INTEGER id PK
    TEXT username_attempted
    INTEGER user_id FK "opcional"
    INTEGER success
    TEXT reason
    TEXT source_ip "opcional"
    TEXT attempted_at_utc
  }
  sessions {
    INTEGER id PK
    INTEGER user_id FK
    TEXT token_hash UK
    TEXT created_at_utc
    TEXT last_seen_utc
    TEXT expires_at_utc
    TEXT revoked_at_utc "opcional"
  }
  airports {
    INTEGER id PK
    TEXT code UK
    TEXT name
    TEXT city
    TEXT timezone
    TEXT node_type
    INTEGER active
  }
  airlines {
    INTEGER id PK
    TEXT code UK
    TEXT name
    INTEGER active
  }
  aircraft_types {
    INTEGER id PK
    TEXT model UK
    INTEGER active
  }
  flight_statuses {
    TEXT code PK
    INTEGER is_terminal
  }
  flight_status_transitions {
    TEXT from_status PK, FK
    TEXT to_status PK, FK
    INTEGER requires_reason
  }
  flights {
    INTEGER id PK
    TEXT operation_id UK
    INTEGER airline_id FK
    INTEGER origin_id FK
    INTEGER destination_id FK
    INTEGER aircraft_type_id FK "opcional"
    TEXT departure_utc
    TEXT arrival_utc
    TEXT status FK
    TEXT status_reason "opcional"
    INTEGER revision
    INTEGER created_by FK
    INTEGER updated_by FK
    TEXT created_at_utc
    TEXT updated_at_utc
  }
  flight_history {
    INTEGER id PK
    INTEGER flight_id FK
    INTEGER revision
    TEXT field
    TEXT previous_value "opcional"
    TEXT new_value "opcional"
    TEXT reason "opcional"
    INTEGER author_id FK
    TEXT changed_at_utc
  }
  confirmations {
    INTEGER id PK
    TEXT code UK
    INTEGER flight_id FK
    INTEGER history_id FK, UK
    TEXT change_type
    INTEGER created_by FK
    TEXT created_at_utc
  }
  notifications {
    INTEGER id PK
    INTEGER confirmation_id FK
    TEXT channel
    TEXT recipient
    TEXT status
    TEXT created_at_utc
  }
  audit_log {
    INTEGER id PK
    INTEGER user_id FK "opcional"
    TEXT action
    TEXT entity
    TEXT entity_id "opcional"
    TEXT result
    TEXT reason "opcional"
    TEXT detail "opcional"
    TEXT created_at_utc
  }
```

## 3. Diccionario de datos

Cada columna indica su tipo SQLite, el formato esperado, la longitud en caracteres, si es obligatoria y si es única. Las restricciones se aplican con NOT NULL, UNIQUE, CHECK, claves foráneas y disparadores, de modo que la base rechaza el dato aunque la API no lo valide.

- **Tipos:** SQLite guarda fechas y listas como TEXT; las listas cerradas se validan con CHECK o con una tabla de catálogo.

- **Fechas:** todas en UTC con formato AAAA-MM-DDThh:mm:ssZ (20 caracteres), validadas con CHECK ... GLOB.

- **Longitudes y formatos:** la v0.3 solo exigía "no vacío". Las longitudes mínima y máxima y las expresiones de formato de esta sección se implementan con CHECK y coinciden con las del contrato.

- **Obligatoriedad:** "Sí" = NOT NULL; "No" = admite nulo; "Condicional" = se exige según una regla de negocio (sección 5).

- **Unicidad:** "Sí" = UNIQUE; "Parcial" = índice único parcial; "Parte de la PK" = única solo en combinación con otra columna.

### users

Usuarios del simulador, su rol y el estado de bloqueo de la cuenta.

| **Columna**              | **Tipo** | **Formato**                                                       | **Long.** | **Oblig.** | **Único** | **Reglas y requisito**                                                                |
|--------------------------|----------|-------------------------------------------------------------------|-----------|------------|-----------|---------------------------------------------------------------------------------------|
| **id**                   | INTEGER  | Entero positivo autoincremental                                   | —         | Sí         | Sí        | Clave primaria.                                                                       |
| **full_name** [Nuevo v0.5] | TEXT | Texto libre sin espacios en los extremos | 2–100 | Sí | No | Nombre visible de la persona. GV-23. |
| **username** [Modificado v0.4] | TEXT     | Letras, dígitos, punto, guion y guion bajo: ^\[A-Za-z0-9.\_-\]+\$ | 3–30      | Sí         | Sí        | Único sin distinguir mayúsculas (COLLATE NOCASE). RF-AER-01.                          |
| **email** [Modificado v0.4] | TEXT     | Correo con una @ y dominio con punto; se guarda en minúsculas     | 6–254     | Sí         | Sí        | Único sin distinguir mayúsculas. RF-AER-01.                                           |
| **password_hash** [Modificado v0.4] | TEXT     | Hash bcrypt con prefijo \$2b\$ y costo 12                         | 60        | Sí         | No        | Nunca la contraseña en claro. La semilla pasa de SHA-256 sin sal a bcrypt. RF-AER-02. |
| **role** [Modificado v0.4] | TEXT     | Lista cerrada: consulta, administrador                            | 8–13      | Sí         | No        | CHECK de lista. RN-AER-05.                                                            |
| **active** [Modificado v0.4] | INTEGER  | 0 o 1                                                             | 1         | Sí         | No        | Por defecto 1. Con 0 no se puede iniciar sesión.                                      |
| **failed_attempts** [Nuevo v0.4] | INTEGER  | Entero de 0 a 5                                                   | 1         | Sí         | No        | Por defecto 0. Se reinicia en cada acceso exitoso. AUT-02.                            |
| **locked_until_utc** [Nuevo v0.4] | TEXT     | AAAA-MM-DDThh:mm:ssZ                                              | 20        | No         | No        | Nulo = sin bloqueo. Con valor futuro la cuenta está bloqueada. AUT-02.                |
| **last_login_utc** [Nuevo v0.4] | TEXT     | AAAA-MM-DDThh:mm:ssZ                                              | 20        | No         | No        | Último acceso exitoso. AUT-02.                                                        |
| **password_changed_utc** [Nuevo v0.4] | TEXT     | AAAA-MM-DDThh:mm:ssZ                                              | 20        | Sí         | No        | Se fija al crear o cambiar la contraseña. AUT-01.                                     |
| **created_at_utc** [Modificado v0.4] | TEXT     | AAAA-MM-DDThh:mm:ssZ                                              | 20        | Sí         | No        | Por defecto la fecha actual en UTC.                                                   |

### login_attempts (tabla nueva)

Registro de cada intento de acceso (exitoso o no). Base del bloqueo y de la auditoría de acceso.

| **Columna**            | **Tipo** | **Formato**                                               | **Long.** | **Oblig.** | **Único** | **Reglas y requisito**                            |
|------------------------|----------|-----------------------------------------------------------|-----------|------------|-----------|---------------------------------------------------|
| **id** [Nuevo v0.4] | INTEGER  | Entero positivo autoincremental                           | —         | Sí         | Sí        | Clave primaria.                                   |
| **username_attempted** [Nuevo v0.4] | TEXT     | Texto tal como llegó, truncado a 64                       | 1–64      | Sí         | No        | Se guarda aunque el usuario no exista.            |
| **user_id** [Nuevo v0.4] | INTEGER  | Referencia a users.id                                     | —         | No         | No        | Nulo si el usuario no existe. ON DELETE RESTRICT. |
| **success** [Nuevo v0.4] | INTEGER  | 0 o 1                                                     | 1         | Sí         | No        |                                                   |
| **reason** [Nuevo v0.4] | TEXT     | Lista: ok, credenciales, desconocido, inactivo, bloqueado | 2–12      | Sí         | No        | CHECK de lista.                                   |
| **source_ip** [Nuevo v0.4] | TEXT     | IPv4 o IPv6 en texto                                      | 7–45      | No         | No        | Opcional en el simulador.                         |
| **attempted_at_utc** [Nuevo v0.4] | TEXT     | AAAA-MM-DDThh:mm:ssZ                                      | 20        | Sí         | No        | Por defecto la fecha actual en UTC.               |

### sessions (tabla nueva)

Sesiones activas. Solo se guarda el hash del token.

| **Columna**        | **Tipo** | **Formato**                                                   | **Long.** | **Oblig.** | **Único** | **Reglas y requisito**                                                      |
|--------------------|----------|---------------------------------------------------------------|-----------|------------|-----------|-----------------------------------------------------------------------------|
| **id** [Nuevo v0.4] | INTEGER  | Entero positivo autoincremental                               | —         | Sí         | Sí        | Clave primaria.                                                             |
| **user_id** [Nuevo v0.4] | INTEGER  | Referencia a users.id                                         | —         | Sí         | No        |                                                                             |
| **token_hash** [Nuevo v0.4] | TEXT     | SHA-256 del token en hexadecimal minúscula: ^\[0-9a-f\]{64}\$ | 64        | Sí         | Sí        | El token en claro (256 bits aleatorios) solo se entrega al cliente. AUT-03. |
| **created_at_utc** [Nuevo v0.4] | TEXT     | AAAA-MM-DDThh:mm:ssZ                                          | 20        | Sí         | No        |                                                                             |
| **last_seen_utc** [Nuevo v0.4] | TEXT     | AAAA-MM-DDThh:mm:ssZ                                          | 20        | Sí         | No        | Base del vencimiento por inactividad (30 min).                              |
| **expires_at_utc** [Nuevo v0.4] | TEXT     | AAAA-MM-DDThh:mm:ssZ                                          | 20        | Sí         | No        | Vencimiento absoluto (8 h desde la creación).                               |
| **revoked_at_utc** [Nuevo v0.4] | TEXT     | AAAA-MM-DDThh:mm:ssZ                                          | 20        | No         | No        | Se completa al cerrar sesión o revocarla.                                   |

### airports

Catálogo de aeródromos. Incluye la zona horaria para mostrar el horario local.

| **Columna**   | **Tipo** | **Formato**                                                                        | **Long.** | **Oblig.** | **Único** | **Reglas y requisito**                                                 |
|---------------|----------|------------------------------------------------------------------------------------|-----------|------------|-----------|------------------------------------------------------------------------|
| **id**        | INTEGER  | Entero positivo autoincremental                                                    | —         | Sí         | Sí        | Clave primaria.                                                        |
| **code** [Modificado v0.4] | TEXT     | Código OACI: ^\[A-Z\]{3}\[A-Z0-9\]\$ (los ficticios llevan un dígito, p. ej. SCF9) | 4         | Sí         | Sí        | RN-AER-01.                                                             |
| **name** [Modificado v0.4] | TEXT     | Texto libre sin espacios en los extremos                                           | 3–80      | Sí         | No        | No vacío. La API exige que no se repita; la base no lo controla. RN-AER-01.                                                   |
| **city** [Modificado v0.4] | TEXT     | Texto libre sin espacios en los extremos                                           | 2–60      | Sí         | No        | No vacío. RN-AER-01.                                                   |
| **timezone** [Modificado v0.4] | TEXT     | Nombre IANA, p. ej. America/Santiago                                               | 3–40      | Sí         | No        | RN-AER-06.                                                             |
| **node_type** [Modificado v0.5] | TEXT | Lista: referencia, enlace, destino | 6–10 | Sí | Parcial | SCTB = referencia y SCLC = enlace, uno solo de cada tipo. Por defecto, destino. Con este dato se valida la ruta (P-08). |
| **active**    | INTEGER  | 0 o 1                                                                              | 1         | Sí         | No        | Por defecto 1. No se desactiva con vuelos vigentes.         |

### airlines

Catálogo ficticio de aerolíneas.

| **Columna** | **Tipo** | **Formato**                              | **Long.** | **Oblig.** | **Único** | **Reglas y requisito**                                         |
|-------------|----------|------------------------------------------|-----------|------------|-----------|----------------------------------------------------------------|
| **id**      | INTEGER  | Entero positivo autoincremental          | —         | Sí         | Sí        | Clave primaria.                                                |
| **code** [Modificado v0.4] | TEXT     | Tres letras mayúsculas: ^\[A-Z\]{3}\$    | 3         | Sí         | Sí        | RN-AER-01.                                                     |
| **name** [Modificado v0.4] | TEXT     | Texto libre sin espacios en los extremos | 3–60      | Sí         | No        | No vacío. La API exige que no se repita; la base no lo controla.                                                      |
| **active**  | INTEGER  | 0 o 1                                    | 1         | Sí         | No        | Por defecto 1. No se desactiva con vuelos vigentes. |

### aircraft_types

Catálogo de modelos de aeronave (sin matrículas).

| **Columna** | **Tipo** | **Formato**                     | **Long.** | **Oblig.** | **Único** | **Reglas y requisito**           |
|-------------|----------|---------------------------------|-----------|------------|-----------|----------------------------------|
| **id**      | INTEGER  | Entero positivo autoincremental | —         | Sí         | Sí        | Clave primaria.                  |
| **model** [Modificado v0.4] | TEXT     | Texto libre, p. ej. Cessna 208B | 3–40      | Sí         | Sí        | Único sin distinguir mayúsculas. |
| **active** [Modificado v0.5] | INTEGER | 0 o 1 | 1 | Sí | No | Por defecto 1. No se desactiva con vuelos vigentes. |

### flight_statuses

Catálogo de estados de vuelo (ver sección 5).

| **Columna**     | **Tipo** | **Formato**                                                     | **Long.** | **Oblig.** | **Único** | **Reglas y requisito**                           |
|-----------------|----------|-----------------------------------------------------------------|-----------|------------|-----------|--------------------------------------------------|
| **code** [Modificado v0.4] | TEXT     | Lista: Programado, En Horario, Retrasado, Cancelado, Aterrizado | 3–20      | Sí         | Sí        | Clave primaria. RF-AER-08.                       |
| **is_terminal** [Nuevo v0.4] | INTEGER  | 0 o 1                                                           | 1         | Sí         | No        | Por defecto 0. Vale 1 en Cancelado y Aterrizado. |

### flight_status_transitions

Matriz de transiciones válidas (9 filas).

| **Columna**         | **Tipo** | **Formato**                       | **Long.** | **Oblig.** | **Único**      | **Reglas y requisito**                      |
|---------------------|----------|-----------------------------------|-----------|------------|----------------|---------------------------------------------|
| **from_status** [Modificado v0.4] | TEXT     | Referencia a flight_statuses.code | 3–20      | Sí         | Parte de la PK | Clave primaria compuesta con to_status.     |
| **to_status** [Modificado v0.4] | TEXT     | Referencia a flight_statuses.code | 3–20      | Sí         | Parte de la PK | Debe ser distinto de from_status.           |
| **requires_reason** [Nuevo v0.4] | INTEGER  | 0 o 1                             | 1         | Sí         | No             | Por defecto 0. Vale 1 al pasar a Retrasado. |

### flights

Vuelo simulado. Horarios en UTC como texto ISO 8601.

| **Columna**          | **Tipo** | **Formato**                                                          | **Long.** | **Oblig.**  | **Único** | **Reglas y requisito**                                                 |
|----------------------|----------|----------------------------------------------------------------------|-----------|-------------|-----------|------------------------------------------------------------------------|
| **id**               | INTEGER  | Entero positivo autoincremental                                      | —         | Sí          | Sí        | Clave primaria.                                                        |
| **operation_id** [Modificado v0.5] | TEXT | Código de la aerolínea, guion y tres dígitos: ^\[A-Z\]{3}-\[0-9\]{3}\$ | 7 | Sí | Sí | La API quita espacios y pasa a mayúsculas. El prefijo coincide con la aerolínea y no cambia. P-06, RN-AER-03, RF-AER-06. |
| **airline_id**       | INTEGER  | Referencia a airlines.id                                             | —         | Sí          | No        | RN-AER-01. No admite aerolíneas inactivas.                             |
| **origin_id**        | INTEGER  | Referencia a airports.id                                             | —         | Sí          | No        | Distinto de destination_id. RN-AER-01, RN-AER-02.                      |
| **destination_id**   | INTEGER  | Referencia a airports.id                                             | —         | Sí          | No        | RN-AER-01, RN-AER-02.                                                  |
| **aircraft_type_id** | INTEGER  | Referencia a aircraft_types.id                                       | —         | No          | No        | Opcional (P-11). No admite modelos inactivos.                          |
| **departure_utc** [Modificado v0.4] | TEXT     | AAAA-MM-DDThh:mm:ssZ                                                 | 20        | Sí          | No        | RN-AER-06.                                                             |
| **arrival_utc** [Modificado v0.4] | TEXT     | AAAA-MM-DDThh:mm:ssZ                                                 | 20        | Sí          | No        | Posterior a departure_utc. RN-AER-06.                       |
| **status** [Modificado v0.4] | TEXT     | Referencia a flight_statuses.code                                    | 3–20      | Sí          | No        | Por defecto Programado. Solo cambia por la matriz. RF-AER-08.          |
| **status_reason** [Modificado v0.5] | TEXT | Texto libre sin espacios en los extremos | 5–200 | Condicional | No | Motivo de la operación en curso. Obligatorio en cada retraso y al cancelar; opcional en otro cambio de estado. La base solo lo exige al pasar a Retrasado: en un segundo retraso y al cancelar lo exige la API (GV-50). El disparador lo copia al historial y lo deja en nulo. |
| **revision** [Nuevo v0.5] | INTEGER | Entero desde 1 | — | Sí | No | Número de la última operación. Cada cambio lo aumenta en 1. RN-AER-04, GV-53. |
| **created_by**       | INTEGER  | Referencia a users.id                                                | —         | Sí          | No        | RN-AER-04.                                                             |
| **updated_by**       | INTEGER  | Referencia a users.id                                                | —         | Sí          | No        | Se informa en cada UPDATE. RN-AER-04.                                  |
| **created_at_utc** [Modificado v0.4] | TEXT     | AAAA-MM-DDThh:mm:ssZ                                                 | 20        | Sí          | No        | RN-AER-04.                                                             |
| **updated_at_utc** [Modificado v0.4] | TEXT     | AAAA-MM-DDThh:mm:ssZ                                                 | 20        | Sí          | No        | Se informa en cada UPDATE. RN-AER-04.                                  |

### flight_history

Historial inmutable de cambios de estado, horarios y aeronave.

| **Columna**        | **Tipo** | **Formato**                                              | **Long.** | **Oblig.**  | **Único** | **Reglas y requisito**                                 |
|--------------------|----------|----------------------------------------------------------|-----------|-------------|-----------|--------------------------------------------------------|
| **id**             | INTEGER  | Entero positivo autoincremental                          | —         | Sí          | Sí        | Clave primaria. RF-AER-10.                             |
| **flight_id**      | INTEGER  | Referencia a flights.id                                  | —         | Sí          | No        | ON DELETE RESTRICT. RN-AER-07.                         |
| **revision** [Nuevo v0.5] | INTEGER | Entero desde 1 | — | Sí | Junto con flight_id y field | Operación que hizo el cambio. Las filas con la misma revisión forman un solo evento. GV-53. |
| **field** [Modificado v0.4] | TEXT     | Lista: status, departure_utc, arrival_utc, aircraft_type | 6–13      | Sí          | No        | RF-AER-10.                                             |
| **previous_value** [Modificado v0.5] | TEXT | Valor anterior como texto | 1–40 | Condicional | No | Nulo en la creación o si el vuelo no tenía modelo. RN-AER-04. |
| **new_value** [Modificado v0.5] | TEXT | Valor nuevo como texto | 1–40 | Condicional | No | Nulo solo si se quitó el modelo. RN-AER-04. |
| **reason** [Modificado v0.5] | TEXT | Texto libre sin espacios en los extremos | 5–200 | Condicional | No | Obligatorio en cada retraso y al cancelar. Se repite en todas las filas de la operación. |
| **author_id**      | INTEGER  | Referencia a users.id                                    | —         | Sí          | No        | RN-AER-04.                                             |
| **changed_at_utc** [Modificado v0.4] | TEXT     | AAAA-MM-DDThh:mm:ssZ                                     | 20        | Sí          | No        | RN-AER-04.                                             |

### confirmations

Confirmación auditable de cada cambio.

| **Columna**        | **Tipo** | **Formato**                                               | **Long.** | **Oblig.** | **Único** | **Reglas y requisito**                        |
|--------------------|----------|-----------------------------------------------------------|-----------|------------|-----------|-----------------------------------------------|
| **id**             | INTEGER  | Entero positivo autoincremental                           | —         | Sí         | Sí        | Clave primaria.                               |
| **code** [Modificado v0.4] | TEXT     | C- y al menos 4 dígitos: ^C-\[0-9\]{4,6}\$, p. ej. C-0001 | 6–8       | Sí         | Sí        | RF-AER-09.                                    |
| **flight_id**      | INTEGER  | Referencia a flights.id                                   | —         | Sí         | No        | RF-AER-09.                                    |
| **history_id** [Modificado v0.5] | INTEGER | Referencia a flight_history.id | — | Sí | Sí | Primer cambio de la operación, del mismo vuelo. No hay confirmación sin historial ni dos por operación. RF-AER-09, GV-53. |
| **change_type** [Modificado v0.5] | TEXT | Lista: creacion, modificacion, retraso, cancelacion, cambio_estado | 7–13 | Sí | No | `cambio_estado` corresponde a En Horario o Aterrizado. RF-AER-09. |
| **created_by**     | INTEGER  | Referencia a users.id                                     | —         | Sí         | No        |                                               |
| **created_at_utc** [Modificado v0.4] | TEXT     | AAAA-MM-DDThh:mm:ssZ                                      | 20        | Sí         | No        |                                               |

### notifications

Notificaciones simuladas asociadas a una confirmación.

| **Columna**         | **Tipo** | **Formato**                                        | **Long.** | **Oblig.** | **Único** | **Reglas y requisito**            |
|---------------------|----------|----------------------------------------------------|-----------|------------|-----------|-----------------------------------|
| **id**              | INTEGER  | Entero positivo autoincremental                    | —         | Sí         | Sí        | Clave primaria.                   |
| **confirmation_id** | INTEGER  | Referencia a confirmations.id                      | —         | Sí         | No        | RF-AER-09.                        |
| **channel** [Modificado v0.5] | TEXT | Texto en minúsculas; hoy, bitacora | 3–20 | Sí | No | Notificación simulada, sin envío real (P-02). |
| **recipient** [Modificado v0.4] | TEXT     | Correo ficticio del destinatario                   | 5–254     | Sí         | No        | Destinatario simulado. RF-AER-09. |
| **status** [Modificado v0.4] | TEXT     | Lista: simulada, fallida                           | 7–8       | Sí         | No        |                                   |
| **created_at_utc** [Modificado v0.4] | TEXT     | AAAA-MM-DDThh:mm:ssZ                               | 20        | Sí         | No        |                                   |

### audit_log

Registro de auditoría de acciones críticas, incluidas las de acceso.

| **Columna**        | **Tipo** | **Formato**                                                            | **Long.** | **Oblig.** | **Único** | **Reglas y requisito**                                                                     |
|--------------------|----------|------------------------------------------------------------------------|-----------|------------|-----------|--------------------------------------------------------------------------------------------|
| **id**             | INTEGER  | Entero positivo autoincremental                                        | —         | Sí         | Sí        | Clave primaria. Sec. 7.                                                                    |
| **user_id**        | INTEGER  | Referencia a users.id                                                  | —         | No         | No        | Nulo en acciones sin sesión (p. ej. intento con usuario inexistente).                      |
| **action** [Modificado v0.5] | TEXT     | Minúsculas con guion bajo, p. ej. login_ok, login_fail, account_locked | 3–40      | Sí         | No        | Acciones de acceso: login_ok, login_fail, account_locked y logout. Creación de usuarios: user_create. Las de vuelos y la restauración están en el [contrato](../../contracts/openapi.yaml), en `EventoAuditoria`. GV-53. |
| **entity** [Modificado v0.4] | TEXT     | Nombre de tabla o recurso                                              | 3–40      | Sí         | No        |                                                                                            |
| **entity_id** [Modificado v0.4] | TEXT     | Id del registro afectado, como texto                                   | 1–40      | No         | No        |                                                                                            |
| **result** [Nuevo v0.5] | TEXT | Lista: exito, rechazo | 5–7 | Sí | No | GV-53. |
| **reason** [Nuevo v0.5] | TEXT | Texto libre | 3–200 | No | No | Motivo del rechazo. Nulo si la acción tuvo éxito. GV-53. |
| **detail** [Modificado v0.4] | TEXT     | Texto libre                                                            | 0–500     | No         | No        | No debe incluir contraseñas, hashes ni tokens.                                             |
| **created_at_utc** | TEXT     | AAAA-MM-DDThh:mm:ssZ                                                   | 20        | Sí         | No        | Por defecto la fecha actual en UTC.                                                        |

## 4. Política de autenticación y bloqueo

Hasta la v0.3 el modelo solo tenía password_hash (con SHA-256 sin sal, "solo para pruebas") y el rol. No definía cuántos intentos fallidos se toleran, qué pasa con una cuenta bloqueada ni cuánto dura una sesión. Esta sección lo define, con los valores aprobados en P-12.

### 4.1 Parámetros

| **Tema**                | **Regla**                                                                                                                                                                                                                                                                                                                         | **Dónde se aplica**                                                |
|-------------------------|------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|--------------------------------------------------------------------|
| **AUT-01 Contraseña**   | Longitud de 10 a 64 caracteres y hasta 72 bytes en UTF-8 (límite de bcrypt), con al menos una mayúscula, una minúscula y un dígito. No puede contener el nombre de usuario, sin distinguir mayúsculas de minúsculas. Se guarda con bcrypt (costo 12); la sal va incluida en el hash. La contraseña y el hash nunca se devuelven ni se escriben en logs.               | API (validación) y base (longitud del hash); la semilla usa bcrypt |
| **AUT-02 Bloqueo**      | 5 intentos fallidos consecutivos bloquean la cuenta por 15 minutos. El contador (failed_attempts) se reinicia con un acceso exitoso. Con la cuenta bloqueada se rechaza el acceso aunque la contraseña sea correcta, y ese intento no extiende el bloqueo. El bloqueo vence solo (locked_until_utc); no hay desbloqueo manual en el MVP. | users.failed_attempts, users.locked_until_utc, login_attempts      |
| **AUT-03 Sesión**       | Token aleatorio de 256 bits. En la base solo se guarda su SHA-256. Vence a los 30 minutos sin actividad y, en todo caso, a las 8 horas de creado. Cerrar sesión, desactivar al usuario o cambiar su contraseña revoca las sesiones.                                                                                                | sessions                                                           |
| **AUT-04 Autorización** | Rol consulta: solo lectura. Rol administrador: crea y modifica vuelos (RN-AER-05). Sin sesión válida responde 401; con sesión pero sin permiso, 403.                                                                                                                                                                               | API; el rol se restringe con CHECK en users                        |
| **AUT-05 Mensajes**     | Usuario inexistente, usuario inactivo y contraseña errónea devuelven el mismo 401 "Credenciales inválidas". Una cuenta bloqueada devuelve 423 con Retry-After. Los usuarios inexistentes no tienen contador, pero sí quedan registrados en login_attempts.                                                                         | API                                                                |
| **AUT-06 Auditoría**    | Se registran en audit_log: login_ok, login_fail, account_locked, logout y user_create. El intento de crear un usuario con rol consulta también se registra, con resultado rechazo. El detalle no incluye contraseñas, hashes ni tokens.                                                                                                                                                                                   | audit_log, login_attempts                                          |

*Riesgo aceptado: el 423 revela que la cuenta existe. En un simulador de pruebas es útil para verificar el bloqueo; en un sistema real se evaluaría otra respuesta.*

### 4.2 Códigos de respuesta

| **Código** | **Significado**    | **Casos de este modelo**                                                                          |
|------------|--------------------|---------------------------------------------------------------------------------------------------|
| **400** | Solicitud inválida | Formato, longitud o campo obligatorio; retraso sin motivo o sin nueva salida posterior; llegada anterior a la salida; ruta, prefijo o catálogo no válidos |
| **401**    | No autenticado     | Credenciales inválidas, token ausente, expirado o revocado                                        |
| **403**    | Sin permiso        | Rol consulta intenta crear o modificar un vuelo (RN-AER-05)                                       |
| **409**    | Conflicto          | Identificador de operación duplicado; transición de estado no permitida; vuelo en estado terminal; vuelo que cambió desde que se leyó; usuario, correo o registro de catálogo repetido; desactivar un catálogo con vuelos vigentes |
| **423**    | Cuenta bloqueada   | Acceso durante el bloqueo temporal (incluye Retry-After)                                          |

*Los códigos siguen el [contrato de la API](../../contracts/openapi.yaml).*

### 4.3 Casos de prueba propuestos

| **ID**    | **Caso**                                                        | **Resultado esperado**                                                  |
|-----------|-----------------------------------------------------------------|-------------------------------------------------------------------------|
| **AU-01** | Acceso con usuario y contraseña válidos                         | 200, sesión creada, failed_attempts en 0                                |
| **AU-02** | Contraseña errónea                                              | 401; failed_attempts aumenta en 1; intento en login_attempts            |
| **AU-03** | Usuario inexistente                                             | 401 con el mismo mensaje que AU-02; intento registrado con user_id nulo |
| **AU-04** | Cinco contraseñas erróneas seguidas                             | 423 desde el 5.º intento; locked_until_utc = ahora + 15 min             |
| **AU-05** | Contraseña correcta con la cuenta bloqueada                     | 423; no se crea sesión; no se extiende el bloqueo                       |
| **AU-06** | Acceso válido después de vencer el bloqueo                      | 200; contador en 0                                                      |
| **AU-07** | Acceso válido tras 4 fallos                                     | 200; contador reiniciado en 0                                           |
| **AU-08** | Usuario inactivo (active = 0)                                   | 401                                                                     |
| **AU-09** | Token usado tras 30 minutos sin actividad                       | 401                                                                     |
| **AU-10** | Token usado después de cerrar sesión                            | 401                                                                     |
| **AU-11** | Rol consulta intenta crear un vuelo                             | 403                                                                     |
| **AU-12** | Contraseña que no cumple la política al crear o cambiar usuario | 400; no se guarda                                                    |
| **AU-13** | Hash almacenado en la semilla                                   | Empieza con \$2b\$, 60 caracteres; no es SHA-256                        |
| **AU-15** | Respuestas y registros tras un acceso                           | No contienen contraseña, hash ni token                                  |

*Estos casos son propuestas: aún no se ejecutan. AU-14 (desbloqueo manual) quedó fuera del MVP (GV-79).*

## 5. Estados y transiciones de vuelo

Esta sección incorpora la matriz de transiciones válidas e inválidas entregada como referencia para Dev y QA. Reemplaza los tres estados provisionales de la v0.3 y **cierra el pendiente P-03**.

### 5.1 Matriz de transiciones

| **Estado actual \\ Nuevo estado** | **Programado** | **En Horario** | **Retrasado**       | **Cancelado**  | **Aterrizado** |
|-----------------------------------|----------------|----------------|---------------------|----------------|----------------|
| **Programado (inicial)**          | —              | Válida         | Válida (con motivo) | Válida         | Inválida (409) |
| **En Horario**                    | Inválida (409) | —              | Válida (con motivo) | Válida         | Válida         |
| **Retrasado**                     | Inválida (409) | Válida         | —                   | Válida         | Válida         |
| **Cancelado (terminal)**          | Inválida (409) | Inválida (409) | Inválida (409)      | —              | Inválida (409) |
| **Aterrizado (terminal)**         | Inválida (409) | Inválida (409) | Inválida (409)      | Inválida (409) | —              |

*De las 20 combinaciones de estado distinto, 9 son válidas y 11 inválidas (409 Conflict). Pasar al mismo estado no es una transición.*

![Diagrama de estados de vuelo](modelo_de_datos_assets/estados.png)

<details>
<summary>Diagrama de estados en Mermaid (las mismas 9 transiciones de la matriz)</summary>

```mermaid
stateDiagram-v2
    state "En Horario" as EnHorario
    [*] --> Programado
    Programado --> EnHorario
    Programado --> Retrasado: con motivo
    Programado --> Cancelado
    EnHorario --> Retrasado: con motivo
    EnHorario --> Cancelado
    EnHorario --> Aterrizado
    Retrasado --> EnHorario
    Retrasado --> Cancelado
    Retrasado --> Aterrizado
    Cancelado --> [*]
    Aterrizado --> [*]
```

</details>

### 5.2 Reglas operacionales

- **Estado inicial:** todo vuelo recién programado (POST /vuelos) nace en estado Programado. Se aplica como valor por defecto en la base y el alta registra el evento inicial Programado en el historial (P-02); la base y la API rechazan un alta con otro estado.

- **Estados terminales:** Cancelado y Aterrizado cierran el ciclo operativo. En SQLite y en la API mock bloquean todo cambio de estado, horario, aeronave, aerolínea o ruta, y responden 409 Conflict (GV-47).

- **Retrasado (CA-03 y RN-AER-07):** pasar a Retrasado exige indicar un motivo y un nuevo horario válido. Se interpreta como: motivo de 5 a 200 caracteres, formato UTC, llegada posterior a salida y salida posterior a la vigente. Un vuelo ya Retrasado admite otro retraso, con un motivo y un horario nuevos (GV-47).

- **Cancelado (RN-AER-07):** conserva el registro y toda su traza histórica en auditoría; no se borra nada.

### 5.3 Cómo lo hace cumplir la base

| **Elemento**                       | **Mecanismo**                                                                                                                         |
|------------------------------------|---------------------------------------------------------------------------------------------------------------------------------------|
| **flight_statuses.is_terminal**    | Marca Cancelado y Aterrizado como terminales.                                                                                         |
| **flight_status_transitions**      | Las 9 transiciones válidas. La columna requires_reason vale 1 en Programado→Retrasado y En Horario→Retrasado.                         |
| **Disparador de bloqueo terminal** | Rechaza el cambio de estado, horario, aeronave, aerolínea o ruta si el estado actual es terminal (la API lo traduce a 409). |
| **Disparador de transición**       | Rechaza un cambio de estado que no figure en flight_status_transitions (409).                                                         |
| **Disparadores de retraso** | Rechazan el paso a Retrasado sin motivo o sin una salida posterior a la vigente (400). Un segundo retraso sin motivo se guarda como una modificación: debe rechazarlo la API. |
| **flights.revision** | Cada operación la aumenta en 1. Un disparador rechaza el cambio si no se informa. La API la compara con la que envió el cliente y, si no coincide, responde 409 (GV-50). |
| **flight_history.reason** | El disparador de historial copia `status_reason` en cada fila de la operación y luego lo deja en nulo. |

SQLite no devuelve códigos HTTP: los disparadores abortan con un mensaje y la capa de API lo traduce a 400 o 409. El detalle está en schema.sql.

La API aplica cada operación en una transacción. El cambio va en un solo `UPDATE`; la confirmación, la notificación y la auditoría se agregan después:

```sql
UPDATE flights
   SET status = 'Retrasado', status_reason = 'Visibilidad reducida en el origen',
       departure_utc = '2026-12-28T13:30:00Z', arrival_utc = '2026-12-28T14:30:00Z',
       revision = 3, updated_by = 1, updated_at_utc = '2026-12-28T12:00:00Z'
 WHERE operation_id = 'AND-104' AND revision = 2;
```

El 2 es la revisión que envió el cliente. Si la sentencia no cambia ninguna fila, la API vuelve a leer el vuelo en la misma transacción: si no existe, responde 404; si está Cancelado o Aterrizado, 409 `terminal_status`; si no, 409 `flight_changed`. Sin la condición `AND revision = 2`, el cambio sobrescribiría el de otra persona.

Un segundo retraso usa la misma sentencia. Una modificación simple no envía `status_reason`. La base no exige que `updated_at_utc` sea distinta de la anterior, porque dos operaciones pueden ocurrir en el mismo segundo; las separa la revisión.

*Las 20 combinaciones de estado dan el resultado de la matriz: 9 aceptadas y 11 rechazadas (sección 9.2).*

## 6. Reglas de negocio y cómo se hacen cumplir

| **Regla**            | **Descripción**                                                             | **Mecanismo en la base**                                                                       | **Verificaciones**         |
|----------------------|-----------------------------------------------------------------------------|------------------------------------------------------------------------------------------------|----------------------------|
| **RN-AER-01** | Vuelo vinculado a aerolínea, origen y destino registrados y activos | Claves foráneas no nulas; disparadores que rechazan catálogos inactivos y desactivar uno con vuelos vigentes | DB-03, 04, 08, 09, 18, 55, 63, 64 |
| **RN-AER-02**        | Origen distinto de destino                                                  | CHECK (origin_id \<\> destination_id)                                                          | DB-01                      |
| **RN-AER-03, P-06** | Identificador de operación único, con formato y prefijo válidos | UNIQUE y CHECK en operation_id; disparadores de prefijo y de cambio | DB-02, 42, 43, 44, 61 |
| **P-08** | Un extremo de la ruta es SCTB o SCLC | Disparador sobre airports.node_type | DB-45, 46 |
| **GV-49** | La ruta de un vuelo no cambia: se cancela y se programa otro | Disparador sobre origin_id y destination_id | DB-62, 65 |
| **RN-AER-04** | Cada cambio registra autor, fecha, valor previo y nuevo | Disparadores generan el historial; otro exige avanzar la revisión; el historial no se modifica | DB-P2, DB-11, 13, 40, 53, 54 |
| **GV-53** | Una confirmación por operación | UNIQUE en history_id y disparador que exige el primer cambio de la operación | DB-19, 56, 57 |
| **RN-AER-05**        | Solo el administrador crea o modifica vuelos                                | Rol restringido por CHECK; el permiso se aplica en la API (SQLite no tiene roles)              | DB-15, AU-11               |
| **RN-AER-06**        | Horarios en UTC con zona identificada                                       | CHECK de formato UTC; zona horaria en airports                                                 | DB-07                      |
| **RN-AER-07**        | La cancelación conserva registro e historial                                | Disparadores impiden borrar vuelos e historial; ON DELETE RESTRICT                             | DB-P3, DB-12, DB-14, DB-34 |
| **RF-AER-08**        | Solo transiciones de estado válidas (matriz de la sección 5)                | Tabla de transiciones, estados terminales y disparadores                                       | DB-10, DB-27 a DB-33, DB-47 a DB-51       |
| **AUT-01 a AUT-06**  | Contraseña, bloqueo, sesión, autorización, mensajes y auditoría (sección 4) | Columnas de bloqueo en users, login_attempts, sessions y audit_log; hash bcrypt                | AU-01 a AU-15              |
| **Aeronave**         | El vuelo puede indicar el modelo de aeronave, tomado de un catálogo         | Clave foránea opcional; el disparador rechaza modelos inactivos; el cambio genera historial    | DB-24, 25, 26, P5, P6      |
| **Alcance de nodos** | Un aeródromo de referencia (SCTB), uno de enlace (SCLC) y destinos | Formato OACI por CHECK; índice único parcial por tipo de nodo | DB-21, 22, 23 |

## 7. Diagramas técnicos y flujo de datos (BPMN)

Los tres diagramas siguen BPMN 2.0: un pool con dos carriles (el cliente y la API del simulador), compuertas exclusivas para cada decisión y eventos de fin con la respuesta HTTP. Los cilindros son las tablas de SQLite; la línea punteada con flecha indica el sentido del dato (de la tabla hacia el paso = lectura; del paso hacia la tabla = escritura). Del alta de vuelo está el archivo [.bpmn](modelo_de_datos_assets/bpmn-alta-vuelo.bpmn), que se edita en bpmn.io o Camunda Modeler; faltan los de los otros dos.

### 7.1 Inicio de sesión, bloqueo y creación de sesión

![BPMN: inicio de sesión, bloqueo y creación de sesión](modelo_de_datos_assets/bpmn-autenticacion.png)

| **Paso**                                                   | **Lee** | **Escribe**                                                                                                               |
|------------------------------------------------------------|---------|---------------------------------------------------------------------------------------------------------------------------|
| **Buscar usuario y su estado de cuenta**                   | users   | —                                                                                                                         |
| **Registrar intento fallido (5.º seguido bloquea 15 min)** | users   | login_attempts, users (failed_attempts, locked_until_utc), audit_log (login_fail, account_locked)                         |
| **Reiniciar contador, registrar acceso y crear sesión**    | —       | sessions, audit_log (login_ok); también users (failed_attempts en 0 y last_login_utc), que el diagrama omite por claridad |

### 7.2 Alta de vuelo con estado inicial Programado

![BPMN: alta de vuelo](modelo_de_datos_assets/bpmn-alta-vuelo.png)

| **Paso**                                 | **Lee**                                                                                  | **Escribe**                             |
|------------------------------------------|------------------------------------------------------------------------------------------|-----------------------------------------|
| **Validar token y rol administrador**    | sessions, users (rol)                                                                    | —                                       |
| **Insertar vuelo con estado Programado** | airports, airlines, aircraft_types (claves foráneas y disparadores de catálogos activos) | flights (estado por defecto Programado); flight_history (evento inicial, por disparador) |
| **Crear confirmación y notificación, registrar auditoría y responder** | —                                                                                        | confirmations (tipo creacion), notifications, audit_log |

*El historial incluye el evento inicial (P-02): el disparador registra el valor previo nulo y el nuevo Programado, con el autor y la fecha del alta. La API crea la confirmación del alta. El 409 corresponde a operation_id duplicado; las demás restricciones violadas devuelven 400.*

### 7.3 Cambio de estado de un vuelo según la matriz de transiciones

![BPMN: cambio de estado de vuelo](modelo_de_datos_assets/bpmn-cambio-estado.png)

| **Paso**                                                               | **Lee**                            | **Escribe**                             |
|------------------------------------------------------------------------|------------------------------------|-----------------------------------------|
| **Leer vuelo, estado actual y transición pedida**                      | flights, flight_status_transitions | —                                       |
| **Actualizar vuelo (disparadores)**                                    | flights (estado actual)            | flights; flight_history (con motivo)    |
| **Crear confirmación y notificación, registrar auditoría y responder** | flight_history                     | confirmations, notifications, audit_log |

*Los 409 de la compuerta "terminal o fuera de la matriz" y del rechazo de la base son el mismo resultado visto desde dos capas: la API lo detecta primero y los disparadores lo garantizan aunque la API falle. Las transiciones a En Horario y Aterrizado también generan confirmación y notificación, con el tipo `cambio_estado` (GV-47).*

## 8. Decisiones de diseño

- **Horarios en UTC:** texto ISO 8601 con Z; permite comparar y ordenar con texto y se valida por formato.

- **Historial automático:** el historial se genera con disparadores al crear el vuelo (evento inicial Programado, P-02) y al cambiar estado, salida, llegada o aeronave; las confirmaciones y notificaciones las crea la API. La aplicación informa la revisión, el autor, la fecha y, si corresponde, el motivo en el mismo UPDATE.

- **Claves foráneas:** en SQLite las claves foráneas se activan por conexión. La aplicación debe ejecutar PRAGMA foreign_keys = ON al abrir la base, y una prueba de API debe comprobarlo.

- **Estados como catálogo:** los estados y las transiciones viven en tablas, no en el código. Ampliar el ciclo de vida de 3 a 5 estados es un cambio de datos más un disparador de bloqueo terminal.

- **Sin borrado físico:** ningún vuelo ni historial se elimina; cancelar cambia el estado.

- **Credenciales:** la base guarda solo hashes bcrypt y hashes de token; el bloqueo se calcula con columnas de users y se audita en login_attempts.

- **Consulta:** índices por fecha, estado, aerolínea y aeropuertos para la consulta del RF-AER-03 y su umbral de 3 s. La medición real queda para la prueba de performance (P-01).

## 9. Verificación

### 9.1 Verificaciones ejecutadas sobre la v0.3

Se ejecutó db/verificar_modelo.py sobre SQLite 3.45 con la semilla de la v0.3 cargada: 32 de 32 verificaciones correctas. Los casos DB-P son positivos y los DB-01 a DB-26 comprueban que la base rechaza datos inválidos. La v0.4 vuelve a ejecutarlas junto con los casos nuevos (sección 9.2). DB-10 sigue vigente: Cancelado a Programado continúa inválida.

| **ID**    | **Verificación**                                                 | **Requisito**                   | **Resultado** |
|-----------|------------------------------------------------------------------|---------------------------------|---------------|
| **DB-P1** | Se registra un vuelo válido                                      | RF-AER-05                       | Correcto      |
| **DB-P2** | El retraso genera historial automático con autor y fecha         | RF-AER-08, RF-AER-10, RN-AER-04 | Correcto      |
| **DB-P3** | La cancelación conserva el registro y su historial               | RN-AER-07                       | Correcto      |
| **DB-P4** | Se desactiva un aeropuerto sin vuelos vigentes                   | Supuesto catálogos              | Correcto      |
| **DB-P5** | El cambio de aeronave genera historial con el nombre del modelo  | RF-AER-07, RF-AER-10            | Correcto      |
| **DB-P6** | Se acepta un vuelo sin aeronave (campo opcional)                 | Aeronave (P-11)                 | Correcto      |
| **DB-01** | Origen igual a destino                                           | RN-AER-02                       | Correcto      |
| **DB-02** | Identificador de operación duplicado                             | RN-AER-03 / RF-AER-06           | Correcto      |
| **DB-03** | Aerolínea inexistente                                            | RN-AER-01                       | Correcto      |
| **DB-04** | Destino inexistente                                              | RN-AER-01                       | Correcto      |
| **DB-05** | Origen vacío (campo obligatorio)                                 | RF-AER-05                       | Correcto      |
| **DB-06** | Llegada anterior a la salida                                     | Supuesto programación           | Correcto      |
| **DB-07** | Horario que no está en UTC                                       | RN-AER-06                       | Correcto      |
| **DB-08** | Aeropuerto inactivo como destino                                 | RN-AER-01 (supuesto)            | Correcto      |
| **DB-09** | Aerolínea inactiva                                               | RN-AER-01 (supuesto)            | Correcto      |
| **DB-10** | Transición no permitida: Cancelado a Programado                  | RF-AER-08                       | Correcto      |
| **DB-11** | Cambio de estado sin nuevo autor y fecha                         | RN-AER-04                       | Correcto      |
| **DB-12** | Eliminar un vuelo                                                | RN-AER-07                       | Correcto      |
| **DB-13** | Modificar un registro de historial                               | RN-AER-04                       | Correcto      |
| **DB-14** | Eliminar un registro de historial                                | RN-AER-07                       | Correcto      |
| **DB-15** | Usuario con rol inválido                                         | RN-AER-05                       | Correcto      |
| **DB-16** | Usuario con nombre vacío                                         | RF-AER-01                       | Correcto      |
| **DB-17** | Usuario duplicado                                                | RF-AER-01                       | Correcto      |
| **DB-18** | Desactivar aeropuerto con vuelos vigentes                        | Supuesto catálogos              | Correcto      |
| **DB-19** | Confirmación sin historial asociado                              | RF-AER-09                       | Correcto      |
| **DB-20** | La consulta por estado y fecha usa índice                        | RF-AER-03 / umbral 3 s          | Correcto      |
| **DB-21** | Código de aeródromo que no cumple el formato OACI (5 caracteres) | Alcance de nodos                | Correcto      |
| **DB-22** | Segundo aeródromo principal de referencia                        | Alcance de nodos                | Correcto      |
| **DB-23** | Tipo de nodo inválido                                            | Alcance de nodos                | Correcto      |
| **DB-24** | Modelo de aeronave inexistente                                   | Aeronave                        | Correcto      |
| **DB-25** | Modelo de aeronave inactivo                                      | Aeronave                        | Correcto      |
| **DB-26** | Modelo de aeronave duplicado                                     | Aeronave                        | Correcto      |

*Estas verificaciones prueban el modelo, no la aplicación. No reemplazan las pruebas funcionales ni de API, que siguen el plan de pruebas.*

### 9.2 Verificaciones de la v0.4 y la v0.5

`python tests/db/verificar_modelo.py` ejecuta DB-P1 a DB-P6 y DB-01 a DB-65 sobre el esquema y la semilla v0.5: **81 de 81 correctas**. También corre en CI. Los casos de la v0.4 conservan su número y su intención, con datos del catálogo aprobado. DB-11 ahora comprueba la revisión en lugar de la fecha.

| **ID**    | **Verificación**                                                                                       | **Requisito**                   |
|-----------|--------------------------------------------------------------------------------------------------------|---------------------------------|
| **DB-27** | Cada una de las 9 transiciones válidas se acepta                                                       | RF-AER-08                       |
| **DB-28** | Cada una de las 11 transiciones inválidas se rechaza (409)                                             | RF-AER-08                       |
| **DB-29** | Pasar a Retrasado sin motivo se rechaza                                                                | CA-03                           |
| **DB-30** | Pasar a Retrasado con salida igual o anterior a la vigente se rechaza                                  | CA-03                           |
| **DB-31** | Cambiar el horario de un vuelo Cancelado se rechaza (409)                                              | RN-AER-07, reglas operacionales |
| **DB-32** | Cambiar el horario de un vuelo Aterrizado se rechaza (409)                                             | Reglas operacionales            |
| **DB-33** | Un retraso válido guarda el motivo en flight_history.reason                                            | RF-AER-10                       |
| **DB-34** | Un vuelo Cancelado conserva su registro y su historial                                                 | RN-AER-07                       |
| **DB-35** | Un alta sin indicar estado queda en Programado                                                         | Estado inicial                  |
| **DB-36** | Valores fuera de longitud o formato (código OACI de 5 caracteres, usuario de 2 caracteres) se rechazan | Diccionario de datos            |
| **DB-37** | failed_attempts fuera del rango 0 a 5 se rechaza                                                       | AUT-02                          |
| **DB-38** | token_hash duplicado se rechaza                                                                        | AUT-03                          |
| **DB-39** | Un hash de contraseña que no es bcrypt (SHA-256) se rechaza                                            | AUT-01                          |
| **DB-40** | El alta registra el evento inicial Programado, con valor previo nulo y autor y fecha del alta | P-02, GV-53, RF-AER-10 |
| **DB-41** | La semilla coincide con mocks/db.seed.json | P-08, P-09, P-11, R-11 |
| **DB-42a a DB-42f** | Identificador en minúsculas, corto, largo, sin guion, con otro prefijo o con espacios se rechaza | P-06, GV-35 |
| **DB-43** | El prefijo no coincide con la aerolínea | P-06, GV-35 |
| **DB-44** | Cambiar el identificador de un vuelo | P-06 |
| **DB-45** | Ruta SCSN a SCVM, sin SCTB ni SCLC | P-08, GV-29 |
| **DB-46** | Las 10 rutas aprobadas se aceptan | P-08, GV-29 |
| **DB-47** | Un segundo retraso guarda su motivo y sus horarios | GV-47 |
| **DB-48** | Segundo retraso con salida anterior a la vigente | GV-47 |
| **DB-49** | Volver a Retrasado sin un motivo nuevo | CA-03, GV-47 |
| **DB-50** | El motivo de una cancelación queda en el historial | GV-53 |
| **DB-51** | Cambiar la aeronave de un vuelo Cancelado | GV-47 |
| **DB-52** | Motivo en una modificación que no es retraso ni cambio de estado | GV-53 |
| **DB-53** | Dos operaciones en el mismo segundo son eventos distintos | GV-53 |
| **DB-54** | Avanzar la revisión sin cambiar nada | GV-53 |
| **DB-55** | Desactivar un modelo con vuelos vigentes | RN-AER-01 |
| **DB-56** | Cada operación admite su confirmación, también En Horario y Aterrizado | GV-53, P-13 |
| **DB-57a** | Dos confirmaciones de una misma operación | GV-53 |
| **DB-57b** | Una confirmación por campo en lugar de una por operación | GV-53 |
| **DB-57c** | Confirmación con el historial de otro vuelo | GV-53 |
| **DB-58a** | La auditoría guarda resultado y motivo del rechazo | GV-53 |
| **DB-58b** | Auditoría sin resultado | GV-53 |
| **DB-58c** | Auditoría de éxito con motivo de rechazo | GV-53 |
| **DB-59** | Usuario sin nombre completo | GV-23 |
| **DB-60** | Alta con un estado distinto de Programado | Estado inicial |
| **DB-61** | Cambiar la aerolínea sin que coincida el prefijo | P-06 |
| **DB-62** | Cambiar el destino por otro permitido, de SCTB-SCVM a SCTB-SCSN | GV-49 |
| **DB-63** | Cambiar a un modelo de aeronave inactivo | RN-AER-01 |
| **DB-64** | Desactivar una aerolínea con vuelos vigentes | RN-AER-01 |
| **DB-65** | Cambiar el origen por otro permitido, de SCTB-SCVM a SCLC-SCVM | GV-49 |

*DB-38 se acompaña de DB-38a (creación de una sesión válida). Los casos de autenticación AU-01 a AU-15 dependen de la API y siguen pendientes (sección 4.3).*

## 10. Decisiones y pendientes

### Cerrado por el PO

| **Tema** | **Decisión** | **Origen** |
|---|---|---|
| **P-02** | Confirmación visual y bitácora en SQLite. Notificación simulada, sin correo real. El historial incluye la creación | GV-53 |
| **P-03** | 5 estados y 9 transiciones válidas | GV-47 |
| **P-04** | Solo un administrador crea usuarios; no hay autorregistro (28/12/2026) | GV-23 |
| **P-06** | Identificador `AND-104`, único aunque cambien la fecha o la ruta | GV-35 |
| **P-08** | Toda ruta incluye SCTB o SCLC | GV-29 |
| **P-09** | SCTB, SCLC, SCSN y SCVM activos; SCF9 inactivo. Todos en `America/Santiago` | GV-29 |
| **P-11** | Modelo de aeronave opcional, sin matrículas | GV-29 |
| **P-12** | Contraseña, bloqueo y sesión de la sección 4 | GV-79 |
| **P-13** | Se admite un segundo retraso. Los estados terminales bloquean también la aeronave. En Horario y Aterrizado generan confirmación. Todos los cambios de estado son manuales, del administrador | GV-47 |

### Pendiente

- **Revisión de Mariela Hurtado** de los cambios de la v0.5, en especial la columna `revision` y el tipo de nodo `destino`.
- **Diagramas editables** de inicio de sesión y de cambio de estado (`.bpmn`), que no están en el repositorio.
- **API:** implementar acceso, bloqueo, sesión y vuelos sobre este modelo, y ejecutar los casos AU-01 a AU-15.

### Al cambiar el esquema

No hay migraciones. Un cambio de `schema.sql` aumenta `PRAGMA user_version` y obliga a restaurar cada base, lo que borra sus datos. Ver la [guía de despliegue](../despliegue.md).
