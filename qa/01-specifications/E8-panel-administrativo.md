# E8. Panel administrativo

| Campo | Detalle |
| --- | --- |
| Requisitos | RF-AER-07, RF-AER-08, RN-AER-05. También RF-AER-03, RF-AER-04, RF-AER-05, RF-AER-09 y RF-AER-10, que el panel reúne |
| Decisiones | GV-41, GV-47, GV-53 y GV-65 |
| Historias | [GV-65](https://tpruebaqa.atlassian.net/browse/GV-65) (reglas), [GV-67](https://tpruebaqa.atlassian.net/browse/GV-67) (pantalla), [GV-68](https://tpruebaqa.atlassian.net/browse/GV-68) (servicio), [GV-69](https://tpruebaqa.atlassian.net/browse/GV-69) y [GV-70](https://tpruebaqa.atlassian.net/browse/GV-70) (pruebas) |
| Riesgos | R-07 (horarios, 6), R-09 (historial, 6), R-10 (permisos, 6), R-12 (estados, 4) y R-19 (consulta, 4) |
| Contrato | No tiene rutas propias. Usa `GET /vuelos`, con `total` y `count_by_status`, y las rutas de vuelos e historial de [`openapi.yaml`](../../contracts/openapi.yaml) |
| Casos | CP-108 a CP-113 |

El panel reúne funciones de otras épicas. Aquí se prueba solo lo que agrega la pantalla; las reglas de cada operación se prueban en su épica.

## Reglas y condiciones

| Regla | Resultado esperado | Fuente | Casos |
| --- | --- | --- | --- |
| Fecha inicial | Abre con los vuelos que salen hoy, según `America/Santiago`. Se puede cambiar o quitar | GV-65 | CP-108 |
| Indicadores | Total y cantidad por cada uno de los cinco estados. Coinciden con el listado filtrado | GV-65 | CP-108, 109 |
| Actualización | Los indicadores se recalculan al filtrar y al completar una acción | GV-65 | CP-109 |
| Gestión completa | Programar, filtrar, editar, retrasar, cancelar y ver el historial sin salir del panel | GV-67, GV-69 | CP-110 |
| Mensajes | Confirmación al completar una acción y un error claro si se rechaza | GV-53, GV-65 | CP-110, 112 |
| Estado visible | Siempre con texto. Retrasado y Cancelado se destacan, no solo por color | GV-65 | CP-113 |
| Fuera del alcance | Detección automática de retrasos, seguimiento en tiempo real y alertas predictivas | GV-65, P-07 | CP-113 |

## Permisos

| Acción | Administrador | Consulta | Sin sesión |
| --- | --- | --- | --- |
| Abrir el panel | Sí | No, tampoco por URL | Ingreso |
| Usar la consulta general de vuelos | Sí | Sí | Ingreso |

Caso: CP-111. Los permisos de la API se prueban en CP-033 y CP-038.

## Ya cubierto en otras épicas

| Tema | Casos |
| --- | --- |
| Acciones que ofrece cada estado | CP-082 |
| Totales que entrega la API | CP-064 |
| Filtros, orden y mensaje sin resultados | CP-050 a CP-061 |
| Validaciones de los formularios | E3 y E5 |

## Datos

- Vuelos PSU-903 a PSU-906 y el usuario `prueba.panel`. CP-108 y CP-113 usan los de la semilla, sin modificarlos.
- CP-108 fija el reloj del navegador. Se elige una fecha de la semilla, anterior a la real, para que la sesión no parezca vencida.

## Situación al 31 de diciembre de 2026

- **Pantalla (GV-67, "En Prueba"):** en la maqueta no hay un panel propio. La sección Administración solo muestra catálogos, y las acciones están en Llegadas y Salidas. No hay indicadores por estado. Tomás Sánchez adjuntó capturas en GV-67, que son un antecedente y no una ejecución formal.
- **API:** `GET /vuelos` ya existe, con los totales por estado (GV-44). Faltan las rutas de gestión y el historial (GV-38, GV-50 y GV-56). Todos los casos quedan en `PENDING-CODE`.
