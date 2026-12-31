---
name: qa-test-cases
description: >
  Diseña casos de prueba CP-XXX según el riesgo, desde la especificación de una
  épica. Usar para crear, completar, revisar o reducir casos de prueba.
---

# Diseño de casos según riesgo

**Entrada:** especificación de la épica en `qa/01-specifications/`
**Resultado:** archivos `qa/03-test-cases/CP-XXX.md`
**Sigue:** `qa-automation`, `qa-api-postman` o ejecución manual

Lee primero `qa/00-standards/casos-de-prueba.md`: contiene la regla de cobertura, los campos y la plantilla.

## Proceso

1. **Ordena por riesgo.** En `docs/qa/matriz-riesgos.md`, toma los riesgos de la épica, del más alto al más bajo.
2. **Elige la técnica** según la regla:
   - campos y fechas: particiones y valores límite;
   - permisos: tabla de decisión por rol;
   - estados: matriz de transiciones;
   - filtros: combinaciones que cambien el resultado, no todas las posibles.
3. **Lista las condiciones** antes de escribir casos. Une las que fallarían por la misma causa.
4. **Busca casos existentes** en `qa/03-test-cases/`, para no repetir. Toma el siguiente número libre.
5. **Escribe cada caso** con la plantilla.
6. **Elige dónde probarlo.** Prefiere la API para reglas, códigos y permisos. Usa E2E para flujos completos y lo que solo se ve en la interfaz. Deja manual lo exploratorio o de criterio visual.
7. **Revisa la cobertura.** Compara con el piso de la épica y con lo que exige el nivel de riesgo. Si el riesgo pide más que el piso, agrega los casos.

8. **Valida** con `node qa/scripts/validar-casos.mjs`.

Antes de diseñar, revisa los adjuntos y comentarios de la historia en Jira: puede haber casos ya escritos. Consérvalos con su número y actualízalos.

## Señales de que sobra un caso

- Cambia solo un dato que recorre la misma regla.
- No se puede decir qué requisito o riesgo quedaría sin cubrir al quitarlo.
- Comprueba lo mismo que otro en la misma capa.

Tener la misma regla en API y E2E se justifica solo si la interfaz agrega su propio comportamiento.

## Al terminar, informa

- casos nuevos por riesgo y tipo;
- requisitos o riesgos que siguen sin cubrir, y por qué;
- casos en `PENDING-CODE` y de qué tarea dependen.
