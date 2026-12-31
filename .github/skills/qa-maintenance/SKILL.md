---
name: qa-maintenance
description: >
  Actualiza especificaciones, casos y pruebas automatizadas después de un cambio
  de requisito, contrato o aplicación, o al corregir un defecto.
---

# Mantenimiento de QA

**Entrada:** un cambio aprobado o un defecto corregido
**Resultado:** especificación, casos y pruebas al día, en el mismo PR cuando sea posible

> Un requisito no se cambia para que coincida con la aplicación. Si la aplicación cambió sin una decisión que lo respalde, es un posible defecto.

## Proceso

1. **Confirma el origen:** historia GV-XX, decisión P-XX o cambio en `contracts/openapi.yaml`.
2. **Busca lo afectado** por requisito, ruta, campo y texto visible: `qa/01-specifications/`, `qa/03-test-cases/`, `qa/07-automation/` y la matriz de riesgos.
3. **Actualiza en orden:** especificación, casos y automatización.
4. **Revisa el riesgo.** Si cambia el nivel, revisa la cobertura y la prioridad.
5. **Ejecuta** las pruebas afectadas y la regresión.

| Situación | Acción |
| --- | --- |
| Cambia una regla | Actualizar el resultado esperado y citar la decisión |
| Aparece un campo o una regla | Agregar condiciones y solo los casos que hagan falta |
| Se elimina una función | Casos en `estado: obsoleto`, con el motivo. Quitar su automatización |
| Cambia un texto o una pantalla | Actualizar pasos y selectores |
| Se corrige un defecto | Verificar, quitar la marca de fallo esperado y ejecutar la regresión |

No renumeres casos ni cambies partes que no tengan relación. Git conserva el historial; no hace falta llevar versiones dentro del archivo.
