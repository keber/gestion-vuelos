# Releases y CHANGELOG automáticos

Tarea: [GV-159](https://tpruebaqa.atlassian.net/browse/GV-159), subtarea de GV-92. Diseño aprobado el 31/12/2026.

## Objetivo

Que cada código nuevo publicado en producción tenga su release en GitHub, para saber qué se entregó y cuándo sin pasos manuales.

## Comportamiento

1. Tras desplegar `main` y comprobar `/api/health`, se calcula la versión y se crean el tag y el release sobre ese commit. Si el despliegue falla, no hay release.
2. La versión sale de los commits desde el último release:

   | Cambios | Sube |
   | --- | --- |
   | Incompatibles (`feat!:`) | Mayor; menor mientras sea `0.x` |
   | Al menos un `feat` | Menor |
   | Cualquier otro | Parche |

3. El primer release es `v0.1.0`. La variable de GitHub `PROXIMA_VERSION` (por ejemplo `v1.0.0`) fija el siguiente número si es mayor que la última versión; después se ignora.
4. Repetir el despliegue de un commit ya publicado, o de uno anterior al último release, no crea nada.
5. Las notas listan cambios incompatibles, funcionalidades y correcciones con enlace a Jira, o "Sin cambios funcionales". El release adjunta `CHANGELOG.md` con todas las versiones.
6. La convención de commits es obligatoria en los PR a `develop` y admite `!`.

## Alternativas

- **Archivo `VERSION`** editado a mano: coincide con la versión planificada en Jira, pero exige un paso manual.
- **El release dispara el despliegue:** puede quedar un release cuyo despliegue falló.
- **Versión desde los commits (elegida):** sin pasos manuales. Un tipo de commit equivocado da un número equivocado.
- **`CHANGELOG.md` en el repositorio** (descartada): `main` solo acepta PR desde `qa`, así que cada release necesitaría un PR adicional.

## Límites

- Las promociones se integran con *merge commit*; con *squash* se pierden los commits que determinan la versión.
- Volver a una versión anterior no borra ni crea releases.
- Fuera de esta tarea: mostrar la versión en la aplicación, release candidates en dev y qa (GV-92) y publicar versiones en Jira.

## Decisiones de implementación

- `git-cliff` 2.14.2, con versión fija, calcula el número y genera las notas.
- La revisión de commits va dentro de `QA smoke`, que ya es obligatorio, como se hizo con el contrato. Así no hay que aplicar Terraform.
