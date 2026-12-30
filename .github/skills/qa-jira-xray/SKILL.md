---
name: qa-jira-xray
description: >
  Consulta historias y registra defectos en Jira (proyecto GV), y sincroniza
  casos y resultados con Xray. Usar para enlazar casos con historias, crear
  defectos o enviar ejecuciones.
---

# Jira y Xray

- **Sitio y proyecto:** `tpruebaqa.atlassian.net`, proyecto `GV`.
- **Jira:** se usa el conector de Atlassian (MCP) para leer historias, crear defectos y enlazar.
- **Xray:** todavía no está instalado. Hasta entonces, los resultados quedan en `qa/05-test-execution/`.

## Reglas

1. **Git tiene la versión oficial de los casos.** Un cambio se hace en `qa/03-test-cases/` mediante un PR y después se refleja en Xray.
2. Antes de crear, editar, enlazar o mover algo en Jira o Xray, muestra qué cambiará y espera confirmación.
3. Las claves se leen de variables de entorno o secretos. Nunca van en archivos ni mensajes.
4. No se envían a Xray resultados del mock ni de ramas de trabajo.

## Leer una historia

Lee la descripción, los criterios de aceptación, **todos los comentarios**, los adjuntos y las incidencias enlazadas. Las decisiones del PO suelen estar en los comentarios. Si no pudiste leer algo, dilo.

## Registrar un defecto

1. Busca duplicados por síntoma, también entre los cerrados.
2. Usa los campos de `docs/qa/plantilla-defecto.md`.
3. El título comienza con `DEF-XXX`. El siguiente número se obtiene revisando Jira y `qa/06-defects/`.
4. Enlaza la historia afectada e indica el caso `CP-XXX`.

El estado se actualiza en Jira. `qa/06-defects/` guarda solo la evidencia que deba quedar versionada.

## Cuando Xray esté instalado

- Cada `CP-XXX` tiene un solo Test, enlazado a su historia. Su clave se guarda en el campo `xray` del caso.
- RF, RN y riesgos van como etiquetas.
- Los resultados se agrupan por `CP-XXX` antes de enviarse. Newman informa cada comprobación por separado, y un caso se aprueba solo si pasan todas.
- La ejecución indica entorno y versión.
