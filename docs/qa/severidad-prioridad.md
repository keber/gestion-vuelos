# Severidad y prioridad de defectos

## Severidad (impacto técnico y de negocio)

| Nivel | Nombre | Criterio | Ejemplo en este proyecto |
|---|---|---|---|
| S1 | Crítica | Bloquea un flujo crítico, o corrompe o pierde datos | Cancelar un vuelo borra su historial (RN-AER-07) |
| S2 | Alta | Rompe una regla de negocio sin bloquear todo el flujo | Se acepta un identificador de operación duplicado (RN-AER-03) |
| S3 | Media | Funciona con desvío o con solución alternativa | Un filtro por estado distingue mayúsculas de forma inconsistente |
| S4 | Baja | Cosmético o de texto, sin efecto funcional | Mensaje de validación con redacción poco clara |

## Prioridad (urgencia de corrección)

| Nivel | Criterio |
|---|---|
| P1 | Corregir de inmediato; bloquea la continuidad del sprint |
| P2 | Corregir dentro del sprint actual |
| P3 | Planificar para el próximo sprint |
| P4 | Registrar en el backlog; sin fecha |

## Reglas
- La severidad la propone QA; la prioridad se acuerda con el PO.
- Un defecto S1 o S2 abierto impide cerrar la historia (Definition of Done).
- Todo defecto referencia su RF o RN y la historia afectada.
