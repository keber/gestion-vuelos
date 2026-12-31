# Datos de prueba y escrituras

## Datos

- Solo datos simulados. Los aeródromos y los modelos de aeronave son referencias reales; todo lo operacional es inventado. Ver [qué significa "datos ficticios"](../../docs/datos-simulados.md).
- Se usa el catálogo aprobado: aerolíneas AND, PSU, CEX y ACW; aeródromos SCTB, SCLC, SCSN y SCVM activos, y SCF9 inactivo.
- Los correos usan el dominio `simulador.test`.
- Contraseñas y tokens se leen de variables de entorno. Nunca se escriben en casos, colecciones, reportes ni capturas.

## Vuelos creados por las pruebas

- Los números 900 a 999 quedan reservados para pruebas: `AND-9XX`, `PSU-9XX`, `CEX-9XX` y `ACW-9XX`, y los de las aerolíneas creadas para los casos de catálogos.
- Las fechas son futuras respecto de la presentación del proyecto, en febrero de 2027: marzo de 2027 para el horario de verano y julio de 2027 para el de invierno. No uses abril, porque el día 4 cambia la hora; la excepción es CP-060, que prueba justamente ese cambio.
- Cada prueba crea los vuelos que necesita y no modifica los de la semilla.
- Toda modificación, retraso, cancelación o cambio de estado de un vuelo envía su `revision` vigente, también al preparar los datos (GV-50). Si falta, un Administrador recibe 400; sin sesión responde 401 y con el rol Consulta, 403. Solo se omite o se envía otra cuando el caso prueba eso o el vuelo no existe.
- No existe un endpoint para borrar vuelos. En local y en CI se parte de una base restaurada en cada ejecución.
- Una prueba no depende de los datos que dejó otra.

## Dónde se puede escribir

| Entorno | Escrituras |
| --- | --- |
| Mock | Sí, solo para preparar pruebas. Su resultado no cuenta como ejecución aprobada |
| Local y CI | Sí |
| dev | Sí, con identificadores reservados |
| qa | Sí, en ejecuciones formales y con identificadores reservados |
| Producción | **No.** Solo humo de lectura |

`POST /restauracion` borra todo el entorno, incluidos usuarios, historial y auditoría. En `dev` y `qa` se usa solo si el equipo está avisado y las evidencias ya se guardaron.

## Bloqueo de cuentas

Cinco intentos fallidos bloquean una cuenta por 15 minutos (P-12). Las pruebas de acceso fallido usan un usuario propio, para no bloquear los que necesitan las demás.

## Performance

La carga se ejecuta en local o en CI, contra una instancia propia. No se dirige a `dev`, `qa` ni producción, porque comparten servidor.
