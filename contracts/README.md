# Contrato de la API

[`openapi.yaml`](openapi.yaml) define rutas, datos, errores y ejemplos para frontend, backend y QA. Se puede importar en Postman o abrir en [Swagger Editor](https://editor.swagger.io). El backend implementa por ahora `/health`, `/auth/*`, `POST /usuarios`, `GET /vuelos`, `GET /vuelos/{operation_id}` y los `GET` de catálogos; los demás endpoints todavía no están implementados.

Desde la raíz del repositorio:

```sh
# Validar el contrato y sus ejemplos, igual que en CI
npx @redocly/cli@2.99.0 lint contracts/openapi.yaml

# Opcional: responder con los ejemplos del contrato en http://127.0.0.1:4010
npx @stoplight/prism-cli@5 mock contracts/openapi.yaml
```

El mock oficial del proyecto usa JSON Server y está en [`mocks/`](../mocks/README.md). Prism es una ayuda opcional para revisar el contrato: valida la forma de las peticiones y responde con los ejemplos; no guarda datos ni aplica reglas como duplicados o transiciones. Las rutas no llevan `/api` y, salvo las públicas, piden cualquier token: `Authorization: Bearer x`. Para obtener un error concreto, agrega la cabecera `Prefer: code=409`.

## Decisiones aplicadas

| Tema | Decisión | Origen |
| --- | --- | --- |
| Rutas | En español: `/vuelos`, `/notificaciones` | P-01, P-02 |
| Validaciones | 400; no se usa 422 | GV-59 |
| Errores | `code`, `message` y `errors` por campo | GV-59 |
| Usuarios | Solo los crea un Administrador, que elige el rol y define la contraseña. Sin autorregistro | P-04, GV-23 |
| Contraseña, bloqueo y sesión | Valores en `/usuarios` y `/auth/login`. Cuenta bloqueada: 423 con `Retry-After`; los demás fallos de acceso, 401 | P-12, GV-79 |
| Identificador | `AND-104`, normalizado y único aunque cambie la fecha | P-06, GV-35 |
| Rutas de vuelo | Con SCTB o SCLC en un extremo | P-08 |
| Edición de vuelos | Solo horarios y modelo de aeronave. Para cambiar la ruta o la aerolínea se cancela el vuelo y se programa otro. Confirmado por el PO el 29/12/2026 | GV-49, GV-62 |
| Consulta | Filtros, orden y mensaje sin resultados | GV-41 |
| Estados | 9 transiciones, segundo retraso permitido, estados finales bloqueados | P-03, GV-47 |
| Auditoría de intentos sin permiso | `access_denied`, con el recurso en `entity`. En vuelos y usuarios se usa la acción de la operación. Confirmado por el PO el 31/12/2026 | GV-53 |
| Auditoría de rechazos | Solo accesos fallidos e intentos sin permiso. No se auditan los 400 ni los 409. Confirmado por el PO el 30/12/2026 | GV-53 |
| Nombres de los catálogos | Únicos en cada catálogo, además del código, sin distinguir mayúsculas. En aeródromos y aerolíneas tampoco se distinguen las tildes, y lo exige la API; la base no. Confirmado por el PO el 30 y el 31/12/2026 | GV-32 |
| Zona horaria | `Región/Ciudad`, como `America/Santiago`, o `UTC`. La base v0.5 todavía rechaza `UTC` (GV-97). Confirmado por el PO el 31/12/2026 | GV-32 |
| Textos de los catálogos | La API quita los espacios de los extremos en códigos, nombres, ciudad y modelo. Las minúsculas en un código responden 400. Confirmado por el PO el 30/12/2026 | GV-32 |
| Motivo de un cambio | La API quita los espacios de los extremos y luego cuenta de 5 a 200 caracteres. Confirmado por el PO el 30/12/2026 | GV-50, GV-59 |
| Motivo al cancelar | Obligatorio. Lo exige la API; la base no. Confirmado por el PO el 30/12/2026 | P-02, GV-50 |
| Postergar la salida | Solo como retraso, con su motivo. Editar permite adelantarla. Confirmado por el PO el 30/12/2026 | GV-50 |
| Cambios simultáneos | Cada cambio envía la `revision` que se leyó. Si el vuelo ya cambió, responde 409 `flight_changed` y no guarda nada. El PO decidió el 409 el 31/12/2026 | GV-50 |
| Trazabilidad | Una confirmación por operación; el historial incluye la creación | GV-53, GV-59 |
| Restaurar la semilla | `POST /restauracion`, solo Administrador; en producción responde 404. Borra también usuarios agregados, historial, auditoría y sesiones, como excepción a la inmutabilidad, y deja un evento de auditoría. Confirmado por el PO el 30/12/2026 | Antecedentes del curso, GV-59 |
| Notificaciones | `GET /notificaciones`, solo Administrador; Consulta recibe 403. Confirmado por el PO el 30/12/2026 | P-02, GV-23 |
| Llegadas y salidas | Filtro opcional `direction`, que exige `airport`. Las vistas Llegadas y Salidas usan SCTB por defecto. Confirmado por el PO el 30/12/2026 | Antecedentes del curso (MUST-03), GV-41 |
| Nombres de campos | Campos y parámetros en inglés y `snake_case`; rutas y valores de negocio, en español. `/health` conserva sus nombres, porque el despliegue los consulta. Confirmado por el PO el 30/12/2026 | GV-23, GV-59 |

## Relación con el modelo de datos

El [modelo de datos v0.5](../docs/modelo_de_datos/modelo_de_datos_v0.5.md) sigue este contrato (GV-62). La base hace cumplir el formato y el prefijo del identificador, las rutas y que no cambien, los catálogos activos, las transiciones y los retrasos. La API sigue siendo responsable de responder con los códigos y mensajes de este documento.
