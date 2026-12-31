# Pruebas de API

Colección de Postman que se ejecuta con Newman contra la API real. Requiere Node.js 22.18 o superior.

## Ejecutar

Desde `qa/07-automation/api`, la primera vez:

```sh
npm ci
npm --prefix ../../../backend ci
```

Después:

```sh
# Levanta la API con una base nueva, ejecuta todo y borra la base
npm test

# Solo una carpeta de la colección
npm test -- "E4. Consulta de vuelos"

# Revisa la colección sin ejecutarla
npm run verificar
```

Tarda unos 20 segundos. Los reportes quedan en `reportes/`, que Git ignora: `resumen.html`, `resumen.json` y `junit.xml`.

### Contra una API ya levantada

```sh
QA_ADMIN_CLAVE=... npm run test:entorno -- dev
```

| Variable           | Uso                                            |
| ------------------ | ---------------------------------------------- |
| `QA_ADMIN_CLAVE`   | Contraseña del Administrador. Es obligatoria   |
| `QA_ADMIN_USUARIO` | Otro Administrador. Por defecto, `admin.qa`    |
| `BASE_URL`         | Otra dirección para el entorno, si corresponde |

- **Producción está bloqueada:** la ejecución se detiene si la API informa otro entorno.
- **En `dev` y `qa` deja usuarios:** cada ejecución crea 14, con un sufijo al azar, y no se pueden borrar desde la aplicación. Úsala allí solo en ejecuciones formales.
- La carpeta E4 espera los siete vuelos de la semilla, así que necesita una base restaurada.

## Usarla en Postman

1. Importa `gestion-vuelos.postman_collection.json` y el entorno que quieras de `entornos/`.
2. Escribe la contraseña en `adminClave`, solo como **valor actual**. No la guardes como valor inicial ni la exportes.
3. Ejecuta primero la carpeta `0. Preparación`, que obtiene un token por rol.

El entorno `mock` sirve para probar peticiones sueltas de E4. El mock no tiene acceso ni aplica reglas, así que ahí no se ejecuta la colección completa.

## Qué cubre

| Carpeta                | Casos                                                             |
| ---------------------- | ----------------------------------------------------------------- |
| E1. Acceso y roles     | CP-026 a CP-031, CP-033, CP-034, CP-037, CP-039 a CP-046 y CP-048 |
| E4. Consulta de vuelos | CP-050 a CP-059, CP-062, CP-064 y la consulta de CP-071           |

Son los casos cuya función ya existe en la API. **Algunos se cubren solo en parte:**

| Caso           | Falta                                               | Por qué                                                |
| -------------- | --------------------------------------------------- | ------------------------------------------------------ |
| CP-030         | Cuenta inactiva                                     | Requiere cambiar la base                               |
| CP-032         | Todo                                                | Requiere cambiar fechas en la base                     |
| CP-033         | Las demás rutas                                     | Todavía no existen                                     |
| CP-045         | Fin del bloqueo                                     | Requiere esperar 15 minutos                            |
| CP-046         | Auditoría, registros del servidor y hash en la base | `GET /auditoria` no existe y lo demás no se ve por API |
| CP-071         | Modificar y cambiar de estado                       | Esas rutas todavía no existen                          |
| CP-059         | Vuelo sin aeronave                                  | Requiere `POST /vuelos`                                |
| CP-060, CP-061 | Todo                                                | Requieren `POST /vuelos`                               |

En lugar de `consulta.uno` se usa una cuenta creada en cada ejecución, para no depender de otra contraseña ni bloquear las de la semilla.

## Cuándo falla

Además de las comprobaciones incorrectas, la ejecución falla si:

- una petición o una comprobación de la colección no se ejecutó, por ejemplo porque otra cortó el recorrido;
- una comprobación se omitió con `pm.test.skip`;
- un script dio un error, también con un `pm.expect` fuera de `pm.test`.

## Agregar peticiones

- Nombra la petición y cada comprobación con su caso: `CP-014 | responde 409`.
- Comprueba el código HTTP y el contenido. `npm run verificar` rechaza una petición sin comprobaciones, con un caso que no existe, fuera del contrato o con un token escrito.
- La colección ya revisa en todas las respuestas que sean JSON, que un error siga el formato del contrato, que no se expongan contraseñas ni hashes y que no tarden más de 3 segundos.
- Al exportar desde Postman, usa el formato 2.1 y revisa los cambios antes de subirlos.

## En CI

El job `API tests` ejecuta lo mismo que `npm test` en cada PR. Los reportes quedan en el artifact `api-tests` durante 30 días, con las contraseñas y los tokens ocultos.

Newman tiene alertas conocidas en sus dependencias. Se usa solo con esta colección y contra una API propia, aparte del producto y sin secretos de despliegue. No se usa su reporte HTML, que depende del paquete con la alerta más grave.
