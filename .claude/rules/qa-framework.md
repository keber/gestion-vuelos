---
paths:
  - "qa/**"
  - "docs/qa/**"
  - ".github/skills/qa-*/**"
---

# Reglas de QA

Se aplican al trabajo de QA. Adaptadas de `@keber/qa-framework` 1.14.0; se editan aquí, sin usar `qa-framework upgrade`.

## Fuente de verdad

1. El resultado esperado sale de los requisitos: Bases Técnicas (RF-AER, RN-AER), decisiones P-XX, criterios de la historia GV-XX y `contracts/openapi.yaml`, en ese orden. La interfaz y el código sirven para verificar, no para definir.
2. Si dos fuentes se contradicen o falta una regla, pregunta al PO. No inventes la regla ni crees RF o RN nuevos.
3. **Una prueba comprueba lo que pide el requisito, no lo que hace hoy la aplicación.** Nunca inviertas ni debilites una comprobación para que pase. Si la aplicación incumple, registra un defecto y marca la prueba como fallo esperado con su `DEF-XXX`.
4. Algo mejorable que no incumple un requisito es una recomendación, no un defecto.

## Casos

5. Sigue `qa/00-standards/casos-de-prueba.md`. La cobertura depende del riesgo, sin cantidad objetivo; los mínimos del plan de pruebas son un piso, no un tope.
6. Usa `CP-XXX` para casos y `DEF-XXX` para defectos. No reutilices ni cambies números.
7. Los defectos usan severidad S1 a S4 y prioridad P1 a P4. Los casos usan prioridad Alta, Media o Baja.
8. No automatices un caso en `borrador` o `PENDING-CODE`.

## Ejecución y evidencias

9. Sigue `qa/00-standards/datos-y-escrituras.md`. En producción no se escribe.
10. Un resultado contra el mock no cuenta como ejecución aprobada.
11. No informes un resultado sin haberlo ejecutado. Muestra el comando, los totales y lo que no se pudo comprobar.
12. No escribas contraseñas, tokens ni datos personales reales en ningún archivo, reporte o captura.

## Herramientas

13. Playwright para E2E, Postman y Newman para API, JMeter para la medición formal de performance y k6 para el control corto en CI. No agregues otra sin acuerdo del PO.
14. Git tiene la versión oficial de los casos. Xray la refleja: no se edita un caso solo en Xray.

## Redacción

15. Escribe en español claro, con ortografía correcta. Los nombres de campos, botones y mensajes se copian exactos, con sus tildes.
16. Indica en el PR qué se propuso con IA y quién lo revisó.

Antes de una tarea de QA, lee el skill que corresponde en `.github/skills/qa-*/SKILL.md`. El índice está en `qa/README.md`.
