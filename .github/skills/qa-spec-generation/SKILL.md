---
name: qa-spec-generation
description: >
  Analiza los requisitos de una épica y escribe o actualiza su especificación de
  prueba en qa/01-specifications/. Usar para especificar una épica, analizar
  requisitos o reglas de negocio, o preparar el diseño de casos.
---

# Especificación desde requisitos

**Entrada:** una épica, de E1 a E6 o E8
**Resultado:** `qa/01-specifications/<épica>-<nombre>.md`, por ejemplo `E3-programacion.md`
**Sigue:** `qa-test-cases`

Reúne los pasos de análisis y especificación del framework. Se parte de requisitos; no hace falta que la función exista.

## Proceso

1. **Reúne las fuentes.** En `docs/qa/plan-de-pruebas.md`, sección 3, busca los requisitos, riesgos y reglas de la épica. Lee las historias GV-XX con sus criterios y comentarios, y las rutas correspondientes en `contracts/openapi.yaml`.
2. **Descompón cada regla.** Anota qué condición la cumple, cuál la incumple, los límites y quién puede ejecutarla.
3. **Busca contradicciones y vacíos.** Compara las fuentes entre sí. Si el resultado esperado no está definido, regístralo como pendiente y pregunta al PO.
4. **Escribe la especificación** con el formato de abajo. Enlaza el contrato y el plan en lugar de copiarlos.
5. **Comprueba lo que ya existe.** Marca qué condiciones todavía no están implementadas. No cambies la regla para que coincida con la aplicación.

## Formato

```markdown
# E3. Programación de vuelos

| Campo | Detalle |
| --- | --- |
| Requisitos | |
| Historias | |
| Riesgos | |
| Rutas del contrato | |
| Pantallas | |

## Reglas y condiciones

| Regla | Se cumple cuando | Se incumple cuando | Límites | Resultado esperado |
| --- | --- | --- | --- | --- |

## Permisos

| Acción | Administrador | Consulta | Sin sesión |
| --- | --- | --- | --- |

## Flujos
<!-- Principal, alternativos y de error. Usa Mermaid solo si hay estados o bifurcaciones. -->

## Datos necesarios

## Pendientes
<!-- Pregunta, fuentes en conflicto y a quién se consultó. -->
```

Omite las secciones que no aporten.

## Antes de terminar

- [ ] Cada RF, RN y P-XX de la épica aparece en la tabla de reglas.
- [ ] Cada resultado esperado indica su fuente.
- [ ] Los vacíos están en "Pendientes" y no resueltos por suposición.
- [ ] No se repite el contrato.
