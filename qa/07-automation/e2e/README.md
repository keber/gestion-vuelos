# Pruebas E2E

Playwright con Chromium. Requiere Node.js 22.18 o superior.

## Ejecutar

Desde la raíz del repositorio, levanta la aplicación con una base limpia:

```sh
docker build -t gestion-vuelos:qa .
docker run --rm -p 3000:3000 gestion-vuelos:qa
```

En otra terminal, desde `qa/07-automation/e2e`:

```sh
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

Todas son opcionales.

| Variable                                   | Uso                                     | Por defecto             |
| ------------------------------------------ | --------------------------------------- | ----------------------- |
| `BASE_URL`                                 | Sitio que se prueba                     | `http://127.0.0.1:3000` |
| `VERSION_ESPERADA`                         | Versión que debe informar `/api/health` | No se comprueba         |
| `QA_ADMIN_USUARIO`, `QA_ADMIN_CLAVE`       | Perfil Administrador                    | Usuario de demostración |
| `QA_CONSULTA_USUARIO`, `QA_CONSULTA_CLAVE` | Perfil Consulta                         | Usuario de demostración |
| `CHROMIUM_PATH`                            | Chromium ya instalado en el equipo      | El de Playwright        |

## Organización

| Carpeta     | Contenido                                                              |
| ----------- | ---------------------------------------------------------------------- |
| `pruebas/`  | Pruebas, con el nombre `CP-XXX \| qué comprueba`                       |
| `paginas/`  | Page Objects                                                           |
| `fixtures/` | Preparación compartida. `iniciarComo("Consulta")` entra con ese perfil |

Las pruebas de humo llevan `@humo` y no usan `CP-XXX`, porque comprueban que el sitio esté disponible y no un requisito.

**El acceso del frontend todavía es simulado.** Las pruebas por perfil confirman la navegación, no los permisos de la API. Cada prueba inicia sesión porque la aplicación no la conserva al recargar; se revisará cuando se conecte el acceso real (GV-26).

## En CI

El job `QA smoke` construye la imagen, la levanta con una base nueva y ejecuta el humo. Los reportes HTML y JUnit quedan en el artifact `qa-smoke` durante 30 días.

Las trazas y los videos están desactivados porque guardarían la contraseña, y los artifacts de un repositorio público los puede descargar cualquiera con cuenta de GitHub. Para investigar en local: `npm test -- --trace on`.

Por el mismo motivo, `PaginaIngreso` no escribe la contraseña con `fill()` y la borra apenas envía el formulario. Al actualizar Playwright, comprueba que siga sin filtrarse:

```sh
QA_CONSULTA_USUARIO=nadie QA_CONSULTA_CLAVE=Secreta9XYZ npm test -- --grep "Consulta no ve"
grep -r Secreta9XYZ reportes test-results
```

La primera orden debe fallar y la segunda no debe encontrar nada.
