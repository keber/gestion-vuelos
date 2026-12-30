# Casos de prueba

## De dónde sale el resultado esperado

El punto de partida son los requisitos, no la interfaz. En orden:

1. Bases Técnicas: RF-AER y RN-AER.
2. Decisiones del PO: P-XX.
3. Criterios de aceptación de la historia GV-XX.
4. [`contracts/openapi.yaml`](../../contracts/openapi.yaml), para rutas, campos y errores.

La interfaz y la API en ejecución sirven para verificar, no para definir qué es correcto. Si dos fuentes se contradicen o falta una regla, se consulta al PO antes de escribir el resultado esperado.

No se crean reglas nuevas: se usan las RF-AER, RN-AER y P-XX existentes.

## Cuántos casos

No hay una cantidad objetivo por módulo. El nivel del riesgo en la [matriz](../../docs/qa/matriz-riesgos.md) define qué se cubre:

| Nivel | Cobertura | Automatización |
| --- | --- | --- |
| **Alto** (6 a 9) | Caso positivo, negativos de cada regla, valores límite y permisos por rol | El flujo crítico, siempre |
| **Medio** (3 a 4) | Caso positivo y negativo principal | Si se repite en cada regresión |
| **Bajo** (1 a 2) | Un caso o una sesión exploratoria con objetivo | No es necesaria |

- **Agrega un caso** si cubre un requisito, una regla, un riesgo o una condición que otro no cubre.
- **Une dos casos** si fallarían por la misma causa. Usa varios datos si hace falta.
- **Los mínimos del plan son un piso, no un tope:** E1 7, E2 3, E3 7, E4 5, E5 5, E6 3 y E8 2, en total 32. Si el riesgo pide más, se agregan.

La prioridad del caso es la del riesgo más alto que cubre: Alta, Media o Baja. Si no hay un riesgo relacionado, usa la de su épica en el plan de pruebas. No es la prioridad P1 a P4, que se usa solo en [defectos](../../docs/qa/severidad-prioridad.md).

## Identificadores

- `CP-XXX` es correlativo para todo el proyecto y tiene al menos tres dígitos. El archivo lleva el mismo nombre: `03-test-cases/CP-014.md`.
- Un número no se reutiliza ni se cambia, porque enlaza pruebas, resultados y Xray.
- Un caso que ya no aplica queda con `estado: obsoleto` y el motivo.

## Campos

| Campo | Valores |
| --- | --- |
| `id`, `titulo` | El título dice qué se comprueba |
| `epica` | `E1` a `E6` o `E8` |
| `requisitos` | Al menos un RF-AER o RN-AER. Se pueden sumar P-XX |
| `riesgos` | Riesgos de producto o de datos de la matriz. Vacío solo si no hay uno relacionado |
| `jira` | Historia GV-XX que se prueba o tarea de diseño del caso |
| `prioridad` | `Alta`, `Media` o `Baja` |
| `tipo` | `positivo`, `negativo`, `limite`, `permisos` o `exploratorio` |
| `origen` | `REQUISITO`, `CONTRATO` u `OBSERVADO` |
| `automatizacion` | `api`, `e2e`, `api+e2e`, `performance` o `manual` |
| `estado` | `borrador`, `listo`, `PENDING-CODE` u `obsoleto` |
| `xray` | Clave del Test en Jira. Vacío hasta sincronizar |

- `OBSERVADO` se usa cuando el caso nació al explorar la aplicación. Igual necesita un requisito que respalde el resultado esperado.
- `PENDING-CODE` indica que el caso está diseñado, pero la función todavía no existe. No se ejecuta ni se cuenta como aprobado.

## Plantilla

Ejemplo, no es un caso registrado:

```markdown
---
id: CP-XXX
titulo: Rechazar un identificador repetido aunque cambie la fecha
epica: E3
requisitos: [RF-AER-06, RN-AER-03, P-06]
riesgos: [R-06]
jira: GV-39
prioridad: Alta
tipo: negativo
origen: REQUISITO
automatizacion: api
estado: PENDING-CODE
xray:
---

**Precondiciones:** sesión de Administrador. Existe el vuelo AND-101.

**Datos:** AND-101, de SCLC a SCTB, con una fecha distinta de la registrada.

| Paso | Acción | Resultado esperado |
| --- | --- | --- |
| 1 | Programar el vuelo con el identificador AND-101 | 409 con `code: duplicate_operation` y error en `operation_id` |
| 2 | Consultar AND-101 | Conserva sus datos y su historial originales |
```

## Validación

```sh
node qa/scripts/validar-casos.mjs
```

Revisa campos, identificadores, requisitos y que la prioridad corresponda al riesgo. También muestra la cobertura pendiente. CI ejecuta lo mismo: un error de formato impide integrar; la cobertura pendiente solo se informa.

## Antes de pedir revisión

- El resultado esperado se puede comprobar: código, texto, estado o dato. "Funciona correctamente" no sirve.
- Los pasos se pueden ejecutar sin preguntar datos que falten.
- El caso no depende de que otro se ejecute antes.
- No hay contraseñas, tokens ni datos reales.
- Una persona revisó lo que se propuso con IA, y el PR lo indica.
