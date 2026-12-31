# Gestión Vuelo

Simulador de gestión de vuelos del bootcamp Testing en Chile. Usa React en el frontend, Fastify con SQLite en la API y JSON Server como mock.

## Estructura del repositorio

| Ruta                 | Responsabilidad                                                                                            |
| -------------------- | ---------------------------------------------------------------------------------------------------------- |
| `frontend/`          | Código de la interfaz web. Las pantallas consumen la API según el contrato compartido.                     |
| `backend/`           | API con Fastify y TypeScript, con persistencia en SQLite. Ver [su README](backend/README.md).              |
| `contracts/`         | Contrato OpenAPI con rutas, datos de entrada y salida, errores y ejemplos que usan frontend, backend y QA. |
| `mocks/`             | Mock de la API con JSON Server, datos ficticios y reinicio. Ver [su README](mocks/README.md).              |
| `qa/`                | Especificaciones, casos, datos, automatización y resultados de QA. Ver [su README](qa/README.md).          |
| `tests/db/`          | Verificación de las restricciones de la base de datos.                                                     |
| `deploy/`            | Archivos que se instalan en el servidor. Ver [Despliegue](docs/despliegue.md).                             |
| `infra/github/`      | Terraform para administrar ramas, rulesets y entornos de GitHub.                                           |
| `.github/workflows/` | GitHub Actions para CI, verificación del origen de las promociones y despliegue.                           |

Los archivos `.gitkeep` permiten versionar carpetas vacías. Pueden retirarse cuando se agregue el primer archivo de cada carpeta.

## Datos del simulador

Los datos son simulados. Usan aeródromos y modelos de aeronave reales como referencia, pero **no representan operaciones reales**. Ver [qué significa "datos ficticios"](docs/datos-simulados.md).

## Mock de la API

Requiere Node.js 22.18 o superior. Desde la raíz del repositorio:

```sh
# Instalar, solo la primera vez
npm --prefix mocks ci

# Levantar en http://127.0.0.1:3001/api
npm --prefix mocks start

# Volver a los datos iniciales
npm --prefix mocks run reset
```

Sirve datos y guarda cambios, pero no valida ni aplica reglas. El [README del mock](mocks/README.md) detalla qué cubre.

## Capas del backend

La funcionalidad de **programar un vuelo** (GV-38) está implementada en el backend mediante el endpoint `POST /api/vuelos`.

El código se agrupa por funcionalidad dentro del módulo
de vuelos, separando las siguientes responsabilidades:

- **HTTP** recibe y valida la forma de la petición y convierte el resultado en una respuesta de la API.
- **Aplicación** coordina el caso de uso, las consultas necesarias y el guardado.
- **Dominio** contiene las reglas del simulador, como la validez de la ruta y el orden de los horarios.
- **Infraestructura** implementa el acceso a los datos y otras dependencias técnicas.

El mock vive en `mocks/` y simula el contrato HTTP para que frontend y QA puedan avanzar en paralelo.

## Autenticación y autorización

El backend incorpora un módulo de autenticación y autorización
ubicado en `backend/src/auth/`, desarrollado con Fastify,
TypeScript y SQLite.

El módulo contempla:

- Inicio y cierre de sesión mediante tokens Bearer.
- Almacenamiento seguro de contraseñas mediante bcrypt.
- Almacenamiento de tokens mediante hash SHA-256.
- Bloqueo temporal por intentos fallidos de autenticación.
- Expiración de sesiones por inactividad y duración máxima.
- Control de acceso mediante los roles Administrador y Consulta.
- Creación de usuarios restringida a administradores.
- Validación de solicitudes y manejo de errores HTTP.
- Recuperación del nombre completo real del usuario.
- Registro de eventos de acceso y creación de usuarios en auditoría.

El módulo utiliza el esquema SQLite versión 5 (GV-62)
y el contrato OpenAPI actualizado (GV-27 y GV-86).

La implementación incorpora las correcciones de GV-83,
GV-84 y GV-85, junto con los mensajes de error aprobados
por el Product Owner.

Consulta el [README del backend](backend/README.md)
para conocer los detalles técnicos y las pruebas automatizadas.

## Creación de vuelos

El backend permite crear vuelos mediante una sesión de
Administrador, validando los datos, los catálogos, las rutas,
los horarios UTC y la unicidad del identificador.

La creación genera el vuelo, su historial inicial, una
confirmación, una notificación simulada y un evento de
auditoría dentro de una única transacción SQLite.

Consulta el [README del backend](backend/README.md)
para conocer las reglas, respuestas HTTP, pruebas
automatizadas y limitaciones de GV-38.

## Contribuir al proyecto

Para conocer las reglas de colaboración y la convención de commits, consulta nuestra [Guía de contribución](CONTRIBUTING.md).

## Decisiones pendientes

- Uso de Lovable. Si el equipo quiere evaluarlo, puede usar el flujo de programación de vuelos como prueba y comprobar si la interfaz consume el contrato acordado y si el código se puede integrar y revisar mediante PR en este repositorio. [Opciones de alojamiento y Git sync de Lovable](https://docs.lovable.dev/features/hosting-options)

## Convenciones y QA

- [Cronograma](docs/cronograma.md): planificado y real, con sus desvíos.
- [Convenciones del repositorio](docs/convenciones.md): ramas, commits, pull requests y trazabilidad.
- [Trabajo de QA](qa/README.md): carpetas, flujo y comandos.
- [Plan de pruebas](docs/qa/plan-de-pruebas.md) y [matriz de riesgos](docs/qa/matriz-riesgos.md).
- [Plantilla de defecto](docs/qa/plantilla-defecto.md) y [criterios de severidad y prioridad](docs/qa/severidad-prioridad.md).

El hook local de mensajes de commit es opcional. Desde la raíz del repositorio, comprueba primero si ya tienes un `core.hooksPath` configurado:

```sh
git config --get core.hooksPath
git config --local core.hooksPath .githooks
```

Si tienes un hook propio, consérvalo o integra manualmente el validador. Si no tenías una configuración previa y quieres desactivar este hook, ejecuta `git config --local --unset core.hooksPath`.

El hook avisa si un mensaje no cumple la [Guía de contribución](CONTRIBUTING.md): `tipo(alcance): descripción [GV-XX]` (alcance opcional); no bloquea el commit. En los PR a `develop`, CI hace la misma comprobación y sí impide integrarlos.
