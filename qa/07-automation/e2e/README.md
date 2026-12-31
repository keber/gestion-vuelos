# Pruebas E2E

Playwright con Chromium. Requiere Node.js 22.18 o superior.

## Ejecutar

Desde la raíz del repositorio, levanta la aplicación con una base limpia:

```sh
docker build -t gestion-vuelos:qa .
docker run --rm -p 3000:3000 gestion-vuelos:qa
```

En otra terminal, desde `qa/07-automation/e2e`. Las contraseñas de los usuarios de la semilla están al comienzo de [`seed.sql`](../../../backend/db/seed.sql):

```sh
export QA_ADMIN_CLAVE='<contraseña de admin.qa>'
export QA_CONSULTA_CLAVE='<contraseña de consulta.uno>'

# Solo la primera vez
npm ci
npx playwright install chromium

# Prueba de humo
npm run test:humo

# Todas las pruebas
npm test

# Ver el último reporte
npx playwright show-report reportes/html
```

## Variables

Solo son obligatorias las contraseñas de los perfiles que usa la prueba.

| Variable              | Uso                                     | Por defecto               |
| --------------------- | --------------------------------------- | ------------------------- |
| `BASE_URL`            | Sitio que se prueba                     | `http://127.0.0.1:3000`   |
| `VERSION_ESPERADA`    | Versión que debe informar `/api/health` | No se comprueba           |
| `QA_ADMIN_USUARIO`    | Usuario Administrador                   | `admin.qa`                |
| `QA_ADMIN_CLAVE`      | Su contraseña                           | Sin valor: es obligatoria |
| `QA_CONSULTA_USUARIO` | Usuario Consulta                        | `consulta.uno`            |
| `QA_CONSULTA_CLAVE`   | Su contraseña                           | Sin valor: es obligatoria |
| `CHROMIUM_PATH`       | Chromium ya instalado en el equipo      | El de Playwright          |

## Organización

| Carpeta     | Contenido                                                              |
| ----------- | ---------------------------------------------------------------------- |
| `pruebas/`  | Pruebas, con el nombre `CP-XXX \| qué comprueba`                       |
| `paginas/`  | Page Objects                                                           |
| `fixtures/` | Preparación compartida. `iniciarComo("Consulta")` entra con ese perfil |

Las pruebas de humo llevan `@humo` y no usan `CP-XXX`, porque comprueban que el sitio esté disponible y no un requisito.

Las pruebas por perfil ingresan con la API real, pero solo confirman lo que muestra la pantalla: los permisos se comprueban con pruebas de API. Cada prueba inicia su propia sesión porque el token se guarda en `sessionStorage`, que Playwright no conserva entre pruebas.

## En CI

El job `QA smoke` construye la imagen, la levanta con una base nueva y ejecuta el humo con los usuarios y las contraseñas públicas de la semilla. Los reportes HTML y JUnit quedan en el artifact `qa-smoke` durante 30 días.

Las trazas y los videos están desactivados porque guardarían la contraseña, y los artifacts de un repositorio público los puede descargar cualquiera con cuenta de GitHub. Para investigar en local: `npm test -- --trace on`.

Por el mismo motivo, `PaginaIngreso` no escribe la contraseña con `fill()` y la borra apenas envía el formulario. Al actualizar Playwright, comprueba que siga sin filtrarse:

```sh
QA_CONSULTA_USUARIO=nadie QA_CONSULTA_CLAVE=Secreta9XYZ npm test -- --grep "Consulta no ve"
grep -r Secreta9XYZ reportes test-results
```

La primera orden debe fallar y la segunda no debe encontrar nada.
