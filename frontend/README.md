# Frontend

Interfaz web del simulador de gestión de vuelos. Parte de la maqueta hecha en Lovable, adaptada a una aplicación React con Vite que no depende de esa plataforma.

La conexión con la [API](../backend/README.md) está en curso. El ingreso, la sesión, la creación de usuarios y la consulta de vuelos (panel, Llegadas, Salidas y detalle) ya la usan. Los vuelos todavía no se guardan: sus formularios se abren, pero el botón para guardar está deshabilitado. Administración muestra catálogos de ejemplo, que viven en memoria.

## Uso

Requiere Node.js 22.22.2 o superior de la serie 22, o 24.15 en adelante.

```bash
cd frontend
npm ci
npm run dev
```

La aplicación queda en `http://localhost:5173`. Para ingresar, levanta también la API real como se indica en la sección siguiente. Los usuarios de prueba y sus contraseñas están al comienzo de [`backend/db/seed.sql`](../backend/db/seed.sql).

| Comando             | Qué hace                         |
| ------------------- | -------------------------------- |
| `npm test`          | Pruebas de reglas y de pantallas |
| `npm run typecheck` | Revisión de tipos                |
| `npm run lint`      | Revisión con ESLint              |
| `npm run format`    | Formato con Prettier             |
| `npm run build`     | Genera `dist/`                   |

Para agregar o actualizar dependencias use npm 11 (`npx npm@11 install <paquete>`). El npm 10 que trae Node 22 instala bien desde el lockfile, pero falla al resolver Vitest 4.1 desde cero.

## Conexión con la API

El navegador pide los datos a `/api`. En los entornos desplegados responde la misma API que sirve el frontend. En desarrollo, Vite reenvía esas peticiones a un servidor local, porque la API no tiene CORS.

Levanta el servidor en otra terminal, desde la raíz del repositorio:

```bash
# API real, en http://127.0.0.1:3000
npm --prefix backend ci   # solo la primera vez
npm --prefix backend run dev

# Mock, en http://127.0.0.1:3001
npm --prefix mocks ci     # solo la primera vez
npm --prefix mocks start
```

Por defecto se usa la API real. Para usar el mock, copia `.env.example` como `.env.local`, define `API_PROXY=http://127.0.0.1:3001`. También sirve para una sola ejecución: `API_PROXY=http://127.0.0.1:3001 npm run dev`.

| Variable           | Por defecto             | Para qué sirve                                                             |
| ------------------ | ----------------------- | -------------------------------------------------------------------------- |
| `VITE_API_URL`     | `/api`                  | URL base que usa el navegador. Queda en el código compilado: no es secreta |
| `API_PROXY`        | `http://127.0.0.1:3000` | Solo en desarrollo: destino de `/api`                                      |
| `API_PROXY_ACCESO` | `http://127.0.0.1:3000` | Solo en desarrollo: destino de `/api/auth` y `/api/usuarios`               |

El mock responde 501 en `/api/auth` y `/api/usuarios`. Por eso esas rutas van a la API real aunque el resto use el mock; para probar el acceso hay que levantar los dos servidores.

Deja `VITE_API_URL` sin definir salvo que la API esté en otra dirección. Con una dirección de otro origen no se usa el proxy y ese servidor debe permitir CORS.

Para comprobar la conexión, abre `http://localhost:5173/api/health`: el mock responde `"version":"mock"`; la API real, `"version":"local"`.

### Peticiones y sesión

- Toda petición usa `pedir()` de `src/lib/api.ts`, que agrega el token. ESLint rechaza `fetch` en el resto de `src/`.
- Si la API responde con un error, `pedir()` lanza `ErrorApi` (estado, `code`, `message`, `errors` y segundos de `Retry-After`). Si falla la red o la respuesta no tiene el formato de la API, lanza `ErrorConexion`.
- El token y su vencimiento se guardan en `sessionStorage`, solo desde `src/lib/sesion-guardada.ts`. Si el navegador bloquea ese almacenamiento, quedan en memoria y la sesión se pierde al recargar. El rol no se guarda: lo informa la API.
- Al recargar con un token guardado se consulta `GET /auth/sesion` antes de mostrar cualquier pantalla. Con 401 se borra el token y se vuelve al ingreso.
- Si esa consulta falla por la red o por un error del servidor, el token se conserva y se ofrece reintentar o ir al ingreso. No se muestran datos, porque no se sabe si la sesión sigue vigente.
- Si otra petición responde 401, llama a `reintentar()` de `useSesion()`: vuelve a comprobar la sesión y, si ya no sirve, lleva al ingreso con un aviso.
- `erroresDeFormulario()` de `src/lib/errores.ts` reparte los errores de la API entre los campos de un formulario.
- `useSesion()` entrega el usuario, el rol y `abrirSesion(respuesta)`, que recibe la respuesta de `POST /auth/login`.

### Consulta de vuelos y catálogos

- `useCarga(clave, pedirDatos)` entrega datos, error, estado de carga y reintento. Al cambiar la clave cancela la petición anterior, así que solo se muestra la última respuesta.
- `useAerodromos()`, `useAerolineas()` y `useModelosAeronave()` cargan cada catálogo una vez por sesión, con registros activos e inactivos, y lo comparten entre pantallas. `recargar()` lo actualiza.
- Los filtros quedan en la dirección con los nombres de la API: `date`, `airport`, `airline` y `status`. No se validan en el navegador: un valor inválido se envía igual y se muestra el error que responde la API.

## Estructura

| Ruta                      | Contenido                                                  |
| ------------------------- | ---------------------------------------------------------- |
| `src/features/acceso/`    | Inicio de sesión y sesión (`sesion.tsx`)                   |
| `src/features/usuarios/`  | Creación de usuarios, dentro de Administración             |
| `src/features/vuelos/`    | Tablero, filtros, detalle, formularios y reglas de estado  |
| `src/features/catalogos/` | Catálogos de la API, Administración y sus datos de ejemplo |
| `src/app/`                | Marco de navegación y estado en memoria (`store.tsx`)      |
| `src/routes/`             | Rutas; solo conectan cada dirección con su pantalla        |
| `src/lib/`                | Cliente HTTP, sesión guardada y utilidades                 |
| `src/components/`         | Componentes compartidos                                    |

`src/routeTree.gen.ts` se genera solo: no lo edite a mano.

## Limitaciones conocidas

Vienen de la maqueta y se resuelven con el backend o requieren una definición del equipo:

- Crear, editar y cambiar el estado de un vuelo aún no están disponibles, y el detalle no muestra el historial.
- La exportación de evidencias es simulada.
- Están pendientes el listado de motivos y los códigos de los 12 destinos de Administración.
