# E2. Catálogos

| Campo | Detalle |
| --- | --- |
| Requisitos | RN-AER-01. También RN-AER-05, para los permisos, y RN-AER-06, para la zona horaria |
| Decisiones | P-08, P-09, P-10, P-11 y GV-29 |
| Historias | [GV-29](https://tpruebaqa.atlassian.net/browse/GV-29) (catálogo aprobado), [GV-31](https://tpruebaqa.atlassian.net/browse/GV-31) (pantallas), [GV-32](https://tpruebaqa.atlassian.net/browse/GV-32) (servicio), [GV-33](https://tpruebaqa.atlassian.net/browse/GV-33) y [GV-34](https://tpruebaqa.atlassian.net/browse/GV-34) (pruebas) |
| Riesgos | R-07 (horarios, 6), R-10 (permisos, 6), R-17 (catálogos y rutas, 6) y R-11 (datos, 4) |
| Contrato | `/aerodromos`, `/aerolineas`, `/modelos-aeronave` y `POST /restauracion`, en [`openapi.yaml`](../../contracts/openapi.yaml) |
| Casos | CP-097 a CP-106 |

## Catálogo aprobado

Son los datos de la semilla (GV-29). SCF9 y Antonov An-2 están inactivos a propósito, para las pruebas negativas.

| Catálogo | Activos | Inactivos |
| --- | --- | --- |
| Aeródromos | SCTB, SCLC, SCSN y SCVM | SCF9 |
| Aerolíneas | AND, PSU, CEX y ACW | |
| Modelos | Cessna 208B, Beechcraft King Air, Pilatus PC-12, Piper PA-34, Cessna 172S y Cirrus SR22 | Antonov An-2 |

## Reglas y condiciones

| Regla | Se acepta | Se rechaza | Respuesta | Fuente | Casos |
| --- | --- | --- | --- | --- | --- |
| Consulta | Ambos roles, con filtro `active` opcional | Filtro inválido | 400 | Contrato | CP-097 |
| Código de aeródromo | Tres letras mayúsculas y una letra o dígito | Otro formato, también en minúsculas | 400 | GV-31, contrato | CP-100 |
| Código de aerolínea | Tres letras mayúsculas | Otro formato, también en minúsculas | 400 | Contrato | CP-100 |
| Nombres, ciudad y modelo | Dentro del largo del contrato | Fuera de ese largo | 400 | Contrato | CP-100 |
| Espacios en los extremos | Se quitan en códigos, nombres, ciudad y modelo antes de validar y guardar | Texto formado solo por espacios | 400 | PO, 30/12/2026 | CP-098, 099, 100 |
| Zona horaria | Nombre IANA que existe, con el formato `Región/Ciudad`, o `UTC` | Cualquier otro valor | 400 | RN-AER-06; PO, 31/12/2026 | CP-101 |
| Sin repetidos | Código y nombre nuevos, o modelo nuevo | Código, nombre o modelo que ya existe en ese catálogo, aunque esté inactivo. No se distinguen mayúsculas ni espacios en los extremos y, en los nombres de aeródromos y aerolíneas, tampoco tildes. También al editar | 409 `duplicate_value` | GV-32; PO, 30 y 31/12/2026 | CP-099 |
| Editar | Todo menos el código | Cambiar el código | 400 | Contrato | CP-102 |
| Registro | Existe | No existe | 404 | GV-59 | CP-102 |
| Desactivar | Sin vuelos vigentes. No importan los Cancelados ni los Aterrizados | Con vuelos Programados, En Horario o Retrasados | 409 `catalog_in_use` | GV-32, contrato | CP-103, 104 |
| Registro inactivo | Se conserva en los vuelos y se puede consultar | Usarlo en un vuelo nuevo | 400 | RN-AER-01 | CP-007, 070, 104 |
| Restaurar los datos | Administrador, fuera de producción | En producción | 404 | PO, 30/12/2026 ([GV-59](https://tpruebaqa.atlassian.net/browse/GV-59)) | CP-106 |

No se borran registros: los que ya no se usan se desactivan.

Si una edición falla a la vez por vuelos vigentes y por un nombre repetido, la API puede responder cualquiera de los dos 409 (PO, 31/12/2026). Ningún caso combina ambos.

Los cambios en catálogos no se auditan en el MVP (PO, 30/12/2026); queda como oportunidad de mejora en [GV-93](https://tpruebaqa.atlassian.net/browse/GV-93). Los intentos de Consulta sí se auditan (CP-093).

## Permisos

| Acción | Administrador | Consulta | Sin sesión |
| --- | --- | --- | --- |
| Consultar | 200 | 200 | 401 |
| Crear o editar | 201 o 200 | 403 | 401 |
| Restaurar los datos | 200 | 403 | 401 |

Casos: CP-033 y CP-038 en la API, y CP-105 en la aplicación.

## Datos

- Los registros de prueba usan los aeródromos SCF1 a SCF8, SCX1 y SCXA a SCXG, las aerolíneas LJ_, QA_ y ZQ_, y los modelos indicados en cada caso. SCXX queda libre, porque CP-006 y CP-057 necesitan que no exista. No se agregan al catálogo aprobado.
- No existe una ruta para borrar un registro. Desaparecen al restaurar los datos; en `qa` conviene usar los menos posibles.
- CP-106 se ejecuta solo en local.

## Situación al 30 de diciembre de 2026

- **API:** ninguna ruta de catálogos existe (GV-32). Todos los casos quedan en `PENDING-CODE`.
- **Base de datos:** ya exige el formato, los valores únicos y que no se desactive un registro con vuelos vigentes. No comprueba que la zona horaria exista ni que el nombre de un aeródromo o de una aerolínea sea único: ambos dependen de la API. Además, rechaza `UTC` como zona: hay que cambiar el esquema para cumplir la decisión del 31/12/2026 ([GV-97](https://tpruebaqa.atlassian.net/browse/GV-97)).
- **Pantalla (GV-31):** es la de la maqueta. Usa otros catálogos, solo activa y desactiva aerolíneas y aeronaves, no permite crear ni editar, y no hay vista para Consulta.
