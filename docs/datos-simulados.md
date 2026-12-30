# Qué significa "datos ficticios" en este proyecto

> **Los datos del simulador son simulados, con algunas referencias reales.** Usamos nombres de aeródromos y modelos de aeronave que existen para que el simulador se reconozca como parte de la industria. Los vuelos, horarios, estados, usuarios y registros son inventados: no describen operaciones reales ni se obtuvieron de sistemas o registros operacionales.

Cuando un requisito, una tarea o un documento del proyecto dice "datos ficticios" o "100 % ficticios", se refiere a esto. **La exigencia es que nada represente una operación real, no que cada nombre sea inventado.**

Aclaración del Product Owner del 28/12/2026, a partir de la revisión de [GV-20](https://tpruebaqa.atlassian.net/browse/GV-20). Complementa las decisiones P-10 (aeródromos) y P-11 (modelos de aeronave).

## Qué es real y qué es inventado

| Dato | Origen |
| --- | --- |
| Nombre, código OACI, ciudad y zona horaria de SCTB, SCLC, SCSN y SCVM | **Referencia real** |
| Modelos de aeronave, como Cessna 208B o Pilatus PC-12 | **Referencia real** |
| Aeródromo SCF9 | Inventado, para probar un aeródromo inactivo |
| Aerolíneas AND, PSU, CEX y ACW | Inventadas |
| Vuelos: identificador, ruta asignada, horarios y estado | Inventados |
| Historial, motivos, confirmaciones y notificaciones | Inventados |
| Usuarios y correos | Inventados, con el dominio reservado `simulador.test` |

Un ejemplo: Tobalaba y el Cessna 208B existen, pero el vuelo AND-101, que los usa, no ocurrió.

El uso de estos nombres no implica relación con los aeródromos, los fabricantes ni la autoridad aeronáutica. Si una aerolínea o un vuelo inventado coincide con uno real, es casualidad.

## Al agregar datos

- Se pueden usar referencias públicas y generales, como el nombre de un aeródromo o de un modelo.
- No se copian itinerarios, matrículas, registros de vuelo ni datos de personas u organizaciones reales.
- Los correos usan `simulador.test`, nunca el dominio de una organización real.
