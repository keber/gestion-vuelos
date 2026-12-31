# Mock de la API

Mock oficial del proyecto, con [JSON Server](https://github.com/typicode/json-server/tree/v0.17.4) 0.17.4. Usa las rutas y los campos de [`contracts/openapi.yaml`](../contracts/openapi.yaml) para que frontend y QA avancen mientras se construye la API.

Requiere Node.js 22.18 o superior. Desde la raíz del repositorio:

```sh
# Instalar, solo la primera vez
npm --prefix mocks ci

# Levantar en http://127.0.0.1:3001/api
npm --prefix mocks start

# Volver a los datos iniciales, también con el mock levantado
npm --prefix mocks run reset

# Probar
npm --prefix mocks test
```

Para usar otro puerto: `PORT=3005 npm --prefix mocks start`.

## Datos

[`db.seed.json`](db.seed.json) contiene los datos iniciales. Al levantar el mock se copia a `db.json`, donde se guardan los cambios y que no se versiona.

| Datos | Contenido |
| --- | --- |
| Aeródromos | SCTB, SCLC, SCSN y SCVM activos; SCF9 inactivo |
| Aerolíneas | AND, PSU, CEX y ACW |
| Modelos de aeronave | Seis activos y Antonov An-2 inactivo |
| Vuelos | Los 7 del set adjunto en [GV-21](https://tpruebaqa.atlassian.net/browse/GV-21), del 26 y 27 de noviembre de 2026, con los cinco estados |
| Usuarios | 1 administrador y 2 de consulta, sin contraseñas |

Los aeródromos activos y los modelos de aeronave son referencias reales; los vuelos, aerolíneas, usuarios y registros son inventados. Ver [qué significa "datos ficticios"](../docs/datos-simulados.md). El set original no trae historial completo: se agregaron las creaciones y los cambios de estado que faltaban, y se reemplazó el autor `@dgac.cl` por `admin.qa`.

## Qué cubre

| Rutas | En el mock |
| --- | --- |
| `/vuelos` y sus filtros, detalle, modificación, `/estado` e `/historial` | Sí |
| `/aerodromos`, `/aerolineas`, `/modelos-aeronave` | Sí |
| `/notificaciones`, `/health`, `/restauracion` | Sí |
| `/auth/*`, `POST /usuarios`, `/auditoria` | No: responden 501 |

`GET /usuarios` existe solo en el mock, para revisar los usuarios de prueba. No está en el contrato, así que el frontend no debe usarlo.

**El mock no valida ni aplica reglas.** Acepta duplicados, rutas no permitidas, transiciones inválidas, cambios con una `revision` antigua o ausente y peticiones sin sesión. Eso corresponde a la API real: acceso y permisos en [GV-26](https://tpruebaqa.atlassian.net/browse/GV-26), programación de vuelos en [GV-38](https://tpruebaqa.atlassian.net/browse/GV-38) y persistencia en [GV-62](https://tpruebaqa.atlassian.net/browse/GV-62). Por eso, una prueba de esas reglas contra el mock no es válida.

## Comparar el mock con el contrato (opcional)

Con el mock levantado, [Prism](https://github.com/stoplightio/prism) puede revisar que las respuestas sigan el contrato:

```sh
npx @stoplight/prism-cli@5 proxy contracts/openapi.yaml http://127.0.0.1:3001/api
```

Las peticiones se hacen a `http://127.0.0.1:4010`, sin `/api` y con cualquier token (`Authorization: Bearer x`). Si algo no coincide, la respuesta trae la cabecera `sl-violations`.
