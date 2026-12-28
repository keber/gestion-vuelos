---
name: qa-performance
description: >
  Prepara, ejecuta e informa pruebas de performance con JMeter (medición formal)
  y k6 (control corto en CI), en qa/07-automation/load/. Usar para medir tiempos
  de respuesta o carga de la consulta de vuelos.
---

# Performance con JMeter y k6

| | JMeter | k6 |
| --- | --- | --- |
| Papel | Medición formal | Control corto en CI |
| Carpeta | `qa/07-automation/load/jmeter/` | `qa/07-automation/load/k6/` |
| Escenario | P-01: 20 usuarios, 15 s de subida y 2 min sostenidos | 5 usuarios durante 30 s |
| Criterio | Todas las respuestas válidas en 3 s o menos y errores bajo 1 %. Se informa el p95 | p95 bajo 3 s y errores bajo 1 % |

Ambos consultan `GET /vuelos` con filtros combinados sobre 1.000 vuelos ficticios repartidos en 30 días. El escenario formal es una decisión del PO: no se ajusta para que el resultado cumpla.

> Si las carpetas no existen, los scripts todavía no están creados. Avísalo antes de medir con otra herramienta.

## Proceso

1. **Define antes de ejecutar:** pregunta, escenario, datos y criterio.
2. **Levanta una instancia propia** en local, con la imagen Docker. No cargues `dev`, `qa` ni producción.
3. **Carga los 1.000 vuelos** y comprueba la cantidad.
4. **Haz una pasada corta** con un usuario para confirmar que las respuestas son válidas.
5. **Ejecuta sin interfaz** y observa CPU y memoria de la instancia.
6. **Guarda el resumen** en `qa/05-test-execution/performance/`.

## Informe

- versión probada, equipo, memoria, fecha y comando;
- usuarios, duración y cantidad de datos;
- total de peticiones, peticiones por segundo y porcentaje de errores;
- promedio, p95, p99 y máximo;
- resultado frente al criterio y limitaciones.

El promedio solo no basta, porque oculta las respuestas lentas. Si hubo errores, revísalos antes de interpretar los tiempos: una respuesta 401 rápida no demuestra buen rendimiento.

El resultado de k6 en CI sirve para detectar cambios bruscos. No reemplaza la medición formal, porque los equipos de GitHub Actions varían entre ejecuciones.

Si el criterio no se cumple, registra un defecto con el informe adjunto.
