---
name: qa-api-postman
description: >
  Crea y ejecuta pruebas de API con Postman y Newman en
  qa/07-automation/api/. Usar para agregar peticiones, comprobaciones, permisos
  o códigos HTTP a la colección, o para ejecutarla.
---

# Pruebas de API con Postman y Newman

**Entrada:** casos `listo` con automatización `api` o `api+e2e`, y `contracts/openapi.yaml`
**Resultado:** colección en `qa/07-automation/api/`

> Si la colección no existe, el proyecto de API todavía no está configurado. Se crea importando el contrato, según las reglas de abajo.

## Reglas de la colección

- Una carpeta por épica. El flujo de acceso va primero.
- Entornos `mock`, `local`, `dev` y `qa`, sin contraseñas ni tokens. No hay entorno de producción.
- Un token por rol, obtenido al comenzar y guardado solo durante la ejecución. Antes de exportar, comprueba que no quedó en el archivo.
- Las rutas llevan el prefijo `/api`.
- Los datos siguen `qa/00-standards/datos-y-escrituras.md`.

## Cada petición comprueba

1. El código HTTP exacto.
2. El contenido: campos, `code` del error y `field` cuando corresponda.
3. El efecto, si escribe: una consulta posterior confirma el cambio, o que nada cambió si fue rechazada.
4. Que no se devuelvan contraseñas, hashes ni datos sensibles.

Una petición sin comprobaciones no prueba nada y no se integra. El nombre de cada comprobación comienza con el caso:

```js
pm.test("CP-014 | responde 409", () => pm.response.to.have.status(409));
pm.test("CP-014 | informa el identificador duplicado", () => {
  pm.expect(pm.response.json().code).to.eql("duplicate_operation");
});
```

## Permisos

Para cada ruta protegida: sin sesión, 401; con Consulta en una acción de Administrador, 403; con Administrador, el resultado normal. El contrato define el orden de validación: 401, 403, 400, 404 y 409.

## Ejecución

- Prepara contra el mock. **La ejecución válida es contra la API real**, porque el mock no aplica reglas.
- Newman se instala con versión fija dentro de `qa/07-automation/api/`.
- Los reportes van a `reportes/`, que Git ignora. Revisa que no incluyan tokens antes de compartirlos.

## Defecto conocido

Newman no tiene fallos esperados. Mantén la comprobación correcta, registra el `DEF-XXX` y separa la petición en la carpeta "Defectos abiertos", que se ejecuta e informa aparte. No la borres ni cambies lo esperado.

## Antes de terminar

- [ ] Dos ejecuciones seguidas dan el mismo resultado desde una base restaurada.
- [ ] Cambiar un código esperado hace fallar la ejecución.
- [ ] La colección y los entornos no contienen secretos.
- [ ] Las rutas y los campos coinciden con el contrato.
