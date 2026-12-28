# Contrato de la API

[`openapi.yaml`](openapi.yaml) define rutas, datos, errores y ejemplos para frontend, backend y QA. Se puede importar en Postman o abrir en [Swagger Editor](https://editor.swagger.io). Salvo `/health`, los endpoints todavía no están implementados.

Desde la raíz del repositorio:

```sh
# Validar el contrato y sus ejemplos
npx @redocly/cli@latest lint contracts/openapi.yaml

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
| Consulta | Filtros, orden y mensaje sin resultados | GV-41 |
| Estados | 9 transiciones, segundo retraso permitido, estados finales bloqueados | P-03, GV-47 |
| Trazabilidad | Una confirmación por operación; el historial incluye la creación | GV-53, GV-59 |

## Supuestos por confirmar

1. **Restaurar la semilla:** `POST /restauracion`, solo Administrador y deshabilitado en producción. El dashboard del curso pide un botón o endpoint; GV-59 solo menciona un comando.
2. **Edición:** solo horarios y modelo de aeronave, según GV-49. Para cambiar la ruta o la aerolínea se cancela el vuelo y se programa otro.
3. **Motivo al cancelar:** opcional. La maqueta actual lo exige.
4. **Notificaciones:** solo Administrador; la matriz de permisos de GV-23 no las menciona.
5. **Llegadas y salidas:** filtro `direction`, para las vistas de SCTB que pide el dashboard.
6. **Nombres de campos:** en inglés, como el modelo de datos y GV-23.

## Diferencias con el esquema v0.4

El modelo de datos se alineará con el contrato en un solo cambio, con GV-62:

- `users` no tiene `full_name`.
- `flights.flight_number` se elimina: el identificador único es `operation_id` (P-06).
- `flights.operation_id` acepta formatos distintos de `AND-104`.
- `flight_history` no admite un valor previo nulo ni registra la creación, no agrupa los cambios de una operación y no guarda el motivo de un segundo retraso.
- `confirmations.change_type` no contempla la creación ni el paso a En Horario o Aterrizado.
- Un vuelo en estado final todavía permite cambiar el modelo de aeronave.
- Un modelo de aeronave se puede desactivar aunque tenga vuelos vigentes.
- `audit_log` no tiene resultado ni motivo del rechazo.
- La semilla usa aerolíneas QAA a QAD, aeródromos SCF1 a SCF6 y operaciones `OP-0001`, y ninguna coincide con el catálogo aprobado en GV-29. Tampoco incluye Antonov An-2.
- Las respuestas 404 actuales del servidor no usan el formato de error del contrato.
