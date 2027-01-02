# Guía de contribución

Este documento establece las convenciones que deben seguir los colaboradores del proyecto Gestión Vuelo.

## 1. Convención de commits

El proyecto utiliza la convención **Conventional Commits** para mantener un historial de cambios claro, ordenado y comprensible.

### 1.1. Formato

Todos los mensajes de commit deben seguir esta estructura:

`tipo(alcance): descripción [ID_Jira]`

- **tipo:** indica la naturaleza del cambio realizado.
- **alcance:** identifica el módulo o área afectada. Es opcional.
- **descripción:** explica brevemente qué se modificó.
- **ID_Jira:** el ID de la tarea de Jira que da origen y respalda la modificación. 

### 1.2. Tipos de commits permitidos

| Tipo | Descripción |
|---|---|
| `feat` | Incorporar una nueva funcionalidad. |
| `fix` | Corregir un error. |
| `docs` | Crear o modificar documentación. |
| `test` | Agregar o modificar pruebas. |
| `refactor` | Mejorar el código sin cambiar su comportamiento. |
| `chore` | Realizar tareas de configuración o mantenimiento. |
| `style` | Realizar cambios de formato que no afectan la lógica. |

El tipo determina la [versión que recibe cada integración](docs/despliegue.md#versiones).

Un `!` antes de los dos puntos marca un cambio incompatible con lo anterior, por ejemplo quitar un campo de la API: `feat(api)!: quitar el campo revision [GV-50]`.

### 1.3. Reglas de escritura

- Utilizar los tipos en inglés.
- Escribir la descripción en español.
- Utilizar minúsculas.
- Redactar descripciones breves y claras.
- Evitar el punto final.
- Comenzar la descripción con un verbo en infinitivo.

### 1.4. Ejemplos

```text
feat(vuelos): agregar creación de vuelos [GV-38]
fix(acceso): corregir validación de credenciales [GV-26]
docs: documentar convención de commits [GV-20]
test(catalogos): agregar pruebas de aeropuertos [GV-34]
refactor(vuelos): simplificar validación de horarios [GV-38]
chore(mocks): configurar servidor json [GV-20]
