---
name: qa-test-stabilization
description: >
  Diagnostica pruebas automatizadas que fallan o son inestables, en Playwright o
  Newman. Usar cuando una prueba falla en local o en CI, o da resultados
  distintos entre ejecuciones.
---

# Estabilización de pruebas

**Entrada:** una prueba que falla o es inestable
**Resultado:** prueba corregida, defecto registrado o causa informada

No se modifica el código de la aplicación desde este skill.

## Proceso

1. **Reproduce** con el ejecutor oficial, desde una base restaurada. Un script suelto ayuda a investigar, pero no decide si hay un defecto.
2. **Clasifica** la causa:

| Causa | Cómo se reconoce | Acción |
| --- | --- | --- |
| Datos | Falla según lo que haya en la base | Dar datos propios a la prueba |
| Selector | El elemento existe con otro nombre o estructura | Corregir el selector |
| Flujo | Los pasos no siguen el caso | Corregir los pasos |
| Espera | Falla a veces, según la velocidad | Esperar una condición concreta |
| Sesión | 401 inesperado o cuenta bloqueada (423) | Corregir el acceso o usar otro usuario |
| Entorno | Servicio caído, versión o variable incorrecta | Corregir el entorno y repetir |
| Comprobación | No coincide con el requisito | Corregirla **según el requisito** |
| Caso | El requisito es ambiguo o cambió | Actualizar el caso con `qa-maintenance` |
| Defecto | La prueba es correcta y la aplicación incumple | Registrar el defecto |

3. **Corrige lo mínimo** y vuelve a ejecutar la prueba sola, y después la suite.
4. **Confirma** tres resultados iguales seguidos. Comprueba que la prueba falle si el valor esperado es otro.

Subir un tiempo de espera, agregar reintentos o saltar la prueba no corrige la causa.

## Registrar un defecto

1. Confirma qué RF, RN o P-XX se incumple. Si no hay ninguno, es una recomendación.
2. Busca en Jira por el síntoma, no solo por el número de caso. Si ya existe abierto, enlázalo. Si estaba cerrado, indica que reapareció.
3. Usa `docs/qa/plantilla-defecto.md` y la escala de `docs/qa/severidad-prioridad.md`. QA propone la severidad; la prioridad se acuerda con el PO.
4. Marca la prueba según `qa-automation` o `qa-api-postman`.

Antes de crear o modificar algo en Jira, muestra el contenido y espera confirmación.

## Informa

Prueba, causa, evidencia, cambio realizado y resultado de las repeticiones. Di qué queda sin explicar.
