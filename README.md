# Gestión Vuelo

Simulador de gestión de vuelos del bootcamp Testing en Chile. Este esqueleto define dónde vive cada parte del proyecto mientras el equipo acuerda el stack.

## Estructura del repositorio

| Ruta | Responsabilidad |
| --- | --- |
| `frontend/` | Código de la interfaz web. Las pantallas consumen la API según el contrato compartido. |
| `backend/` | API con Fastify y TypeScript, con persistencia en SQLite. Ver [su README](backend/README.md). |
| `contracts/` | Contrato OpenAPI con rutas, datos de entrada y salida, errores y ejemplos que usan frontend, backend y QA. |
| `mocks/` | Configuración del servidor mock, datos ficticios y reinicio del entorno de prueba. |
| `tests/api/` | Colecciones y casos que ejercitan la API HTTP. Pueden apuntar al mock o a la API según el entorno. |
| `tests/e2e/` | Pruebas de flujos desde la interfaz, con sus datos de prueba y componentes de automatización. |
| `deploy/` | Archivos que se instalan en el servidor. Ver [Despliegue](docs/despliegue.md). |
| `infra/github/` | Terraform para administrar ramas, rulesets y entornos de GitHub. |
| `.github/workflows/` | GitHub Actions para CI, verificación del origen de las promociones y despliegue. |

Los archivos `.gitkeep` permiten versionar carpetas vacías. Pueden retirarse cuando se agregue el primer archivo de cada carpeta.

## Capas del backend

Cuando se implemente **programar un vuelo**, se propone agrupar el código por funcionalidad y separar estas responsabilidades dentro del módulo de vuelos:

- **HTTP** recibe y valida la forma de la petición y convierte el resultado en una respuesta de la API.
- **Aplicación** coordina el caso de uso, las consultas necesarias y el guardado.
- **Dominio** contiene las reglas del simulador, como la validez de la ruta y el orden de los horarios.
- **Infraestructura** implementa el acceso a los datos y otras dependencias técnicas.

El mock vive en `mocks/` y simula el contrato HTTP para que frontend y QA puedan avanzar en paralelo.

## Contribuir al proyecto

Para conocer las reglas de colaboración y la convención de commits, consulta nuestra [Guía de contribución](CONTRIBUTING.md).

## Decisiones pendientes

- Motor de mocks. [GV-20](https://tpruebaqa.atlassian.net/browse/GV-20) contempla JSON Server o Mockoon.
- Uso de Lovable. Si el equipo quiere evaluarlo, puede usar el flujo de programación de vuelos como prueba y comprobar si la interfaz consume el contrato acordado y si el código se puede integrar y revisar mediante PR en este repositorio. [Opciones de alojamiento y Git sync de Lovable](https://docs.lovable.dev/features/hosting-options)

[GV-20](https://tpruebaqa.atlassian.net/browse/GV-20) también requiere levantar y reiniciar el mock con datos ficticios. Los comandos de ejecución y reinicio se documentarán aquí cuando el equipo incorpore ese entorno.

## Convenciones y QA

- [Convenciones del repositorio](docs/convenciones.md): ramas, commits, pull requests y trazabilidad.
- [Plan de pruebas](docs/qa/plan-de-pruebas.md) y [matriz de riesgos](docs/qa/matriz-riesgos.md).
- [Plantilla de defecto](docs/qa/plantilla-defecto.md) y [criterios de severidad y prioridad](docs/qa/severidad-prioridad.md).

El hook local de mensajes de commit es opcional. Desde la raíz del repositorio, comprueba primero si ya tienes un `core.hooksPath` configurado:

```sh
git config --get core.hooksPath
git config --local core.hooksPath .githooks
```

Si tienes un hook propio, consérvalo o integra manualmente el validador. Si no tenías una configuración previa y quieres desactivar este hook, ejecuta `git config --local --unset core.hooksPath`.

El hook y el job informativo de CI para PR a `develop` avisan si un mensaje nuevo no cumple la [Guía de contribución](CONTRIBUTING.md): `tipo(alcance): descripción [GV-XX]` (alcance opcional); no bloquean el commit ni la integración.
