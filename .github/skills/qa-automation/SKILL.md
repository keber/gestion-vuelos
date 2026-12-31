---
name: qa-automation
description: >
  Automatiza casos CP-XXX en la interfaz con Playwright, en
  qa/07-automation/e2e/. Usar para crear o modificar pruebas E2E, Page Objects
  o fixtures. Para la API, usar qa-api-postman.
---

# Automatización E2E con Playwright

**Entrada:** casos en estado `listo` con automatización `e2e` o `api+e2e`
**Resultado:** pruebas en `qa/07-automation/e2e/`
**Si fallan:** `qa-test-stabilization`

> Si `qa/07-automation/e2e/playwright.config.ts` no existe, el proyecto todavía no está configurado. Avísalo y no improvises otra configuración.

## Proceso

1. **Revisa el caso.** Debe tener un resultado esperado comprobable y la función debe existir.
2. **Mira la pantalla real** antes de escribir selectores: etiquetas, mensajes, estados y peticiones. Si algo contradice el requisito, es un posible defecto.
3. **Escribe la prueba.** El nombre empieza con el caso y termina con la prioridad:

   ```ts
   test("CP-014 | rechaza un identificador repetido @alta", async ({ page }) => {
   ```

4. **Agrupa con `test.step`** según los pasos del caso.
5. **Ejecuta** la prueba sola y después la suite. Comprueba que falle si cambias el valor esperado; luego restáuralo.

## Reglas

- Localiza por rol, etiqueta o texto visible. Usa `data-testid` solo si no hay alternativa.
- No uses `waitForTimeout`. Espera el elemento, la respuesta o el estado.
- Usa un Page Object cuando dos pruebas compartan la pantalla o el formulario tenga cinco campos o más. No pongas reglas de negocio en él.
- Tras una escritura, comprueba que el dato persista: recarga o consulta la API. Un mensaje de éxito no basta.
- No pongas comprobaciones dentro de `if` ni valores alternativos que oculten un fallo.
- Los datos siguen `qa/00-standards/datos-y-escrituras.md`.
- Hay un perfil por rol: `iniciarComo("Administrador")` e `iniciarComo("Consulta")`. Las contraseñas vienen de variables de entorno.
- Las trazas y los videos están desactivados porque guardarían la contraseña. No uses `fill()` para contraseñas: queda en el reporte. Usa `iniciarComo` o `PaginaIngreso.ingresar`.

## Defecto conocido

La comprobación correcta se mantiene y la prueba se marca como fallo esperado:

```ts
test.fail(true, "DEF-007: el historial no registra la creación");
```

- Antes de marcarla, confirma que falla por el defecto y no por la sesión, los datos o un selector.
- Pon la marca justo antes de las comprobaciones, cuando las acciones ya terminaron.
- Cuando el defecto se corrija, la prueba pasará y Playwright avisará. Verifica, cierra el defecto y quita la marca.

## Antes de terminar

- [ ] Compila sin errores de TypeScript.
- [ ] Pasa dos veces seguidas desde una base restaurada.
- [ ] Cada `test.fail` cita un `DEF-XXX` y cada `test.skip`, su motivo y tarea.
- [ ] Los casos automatizados coinciden con el campo `automatizacion`.
