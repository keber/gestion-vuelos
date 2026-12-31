# Datos de prueba de la API

[`casos-negativos.json`](casos-negativos.json) contiene 14 peticiones que la API debe rechazar. Cubren los 11 tipos de casos negativos del [plan de pruebas](../../docs/qa/plan-de-pruebas.md#6-datos-de-prueba) (tarea [GV-21](https://tpruebaqa.atlassian.net/browse/GV-21)).

Cada petición incumple una sola regla; el resto es válido.

| Campo | Contenido |
| --- | --- |
| `id` | Identificador del dato, `DN-XX`. No reemplaza al `CP-XXX` del caso de prueba que lo use |
| `requisitos` | RF, RN o decisión del PO (P-XX) que se comprueba |
| `usuario` | Usuario con el que se inicia sesión |
| `metodo`, `ruta`, `cuerpo` | Petición, según [`openapi.yaml`](../../contracts/openapi.yaml) |
| `esperado` | Código HTTP, `code` del error y, si corresponde, el `field` que debe aparecer en `errors` |

## Cómo usarlos

- **Datos de partida:** los de [`mocks/db.seed.json`](../../mocks/db.seed.json), con SCF9 y el modelo 7 (Antonov An-2) inactivos, y los vuelos AND-101 y PSU-215 registrados. `AND-104` no debe existir.
- **Después de cada caso:** la cantidad de vuelos y su historial no cambian. En los duplicados, además, AND-101 conserva sus datos.
- **Dónde ejecutarlos:** solo en la API real. El mock no valida ni aplica reglas, así que acepta estas peticiones.

La base de la API ya trae estos datos, con la semilla v0.5 ([GV-62](https://tpruebaqa.atlassian.net/browse/GV-62)). Las rutas todavía no existen y dependen de [GV-26](https://tpruebaqa.atlassian.net/browse/GV-26) (acceso), [GV-38](https://tpruebaqa.atlassian.net/browse/GV-38) (programación) y [GV-50](https://tpruebaqa.atlassian.net/browse/GV-50) (modificación).
