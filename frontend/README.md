# Frontend

Interfaz web del simulador de gestión de vuelos. Parte de la maqueta hecha en Lovable, adaptada a una aplicación React con Vite que no depende de esa plataforma.

Por ahora **no hay backend**: los datos son ficticios, viven en memoria y se reinician al recargar la página.

## Uso

Requiere Node.js 22.22.2 o superior de la serie 22, o 24.15 en adelante.

```bash
cd frontend
npm ci
npm run dev
```

Usuarios de demostración: `admin.demo` y `consulta.demo`, ambos con la clave `Demo1234`.

| Comando             | Qué hace                         |
| ------------------- | -------------------------------- |
| `npm test`          | Pruebas de reglas y de pantallas |
| `npm run typecheck` | Revisión de tipos                |
| `npm run lint`      | Revisión con ESLint              |
| `npm run format`    | Formato con Prettier             |
| `npm run build`     | Genera `dist/`                   |

Para agregar o actualizar dependencias use npm 11 (`npx npm@11 install <paquete>`). El npm 10 que trae Node 22 instala bien desde el lockfile, pero falla al resolver Vitest 4.1 desde cero.

## Estructura

| Ruta                      | Contenido                                                           |
| ------------------------- | ------------------------------------------------------------------- |
| `src/features/acceso/`    | Inicio de sesión, bloqueo por intentos y vencimiento de sesión      |
| `src/features/vuelos/`    | Tablero, detalle, formularios, reglas de estado y vuelos de ejemplo |
| `src/features/catalogos/` | Administración, aeródromos, aerolíneas, aeronaves y reglas de ruta  |
| `src/app/`                | Marco de navegación y estado en memoria (`store.tsx`)               |
| `src/routes/`             | Rutas; solo conectan cada dirección con su pantalla                 |
| `src/components/`         | Componentes compartidos                                             |

`src/routeTree.gen.ts` se genera solo: no lo edite a mano.

## Limitaciones conocidas

Vienen de la maqueta y se resuelven con el backend o requieren una definición del equipo:

- El selector de rol permite que `consulta.demo` actúe como Administrador. Los permisos deben validarse en la API.
- Las credenciales de demostración están en el código del navegador.
- Se pueden crear vuelos con fecha pasada o número repetido, y editar vuelos cancelados o aterrizados.
- La exportación de evidencias y el tiempo de consulta son simulados.
- Están pendientes el listado de motivos, la zona horaria y los códigos de los 12 destinos.
