# Guía de contribución

Este documento establece las convenciones que deben seguir los colaboradores del proyecto Gestión Vuelo.

## 1. Convención de commits

El proyecto utiliza la convención **Conventional Commits** para mantener un historial de cambios claro, ordenado y comprensible.

### 1.1. Formato

Todos los mensajes de commit deben seguir esta estructura:

`tipo(alcance): descripción`

- **tipo:** indica la naturaleza del cambio realizado.
- **alcance:** identifica el módulo o área afectada. Es opcional.
- **descripción:** explica brevemente qué se modificó.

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

### 1.3. Reglas de escritura

- Utilizar los tipos en inglés.
- Escribir la descripción en español.
- Utilizar minúsculas.
- Redactar descripciones breves y claras.
- Evitar el punto final.
- Comenzar la descripción con un verbo en infinitivo.

### 1.4. Ejemplos

```text
feat(vuelos): agregar creación de vuelos
fix(acceso): corregir validación de credenciales
docs: documentar convención de commits
test(catalogos): agregar pruebas de aeropuertos
refactor(vuelos): simplificar validación de horarios
chore(mocks): configurar servidor json
