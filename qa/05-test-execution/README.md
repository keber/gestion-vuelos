# Ejecuciones

Aquí se guardan los resúmenes de las ejecuciones formales. Los reportes completos quedan como artifacts de GitHub Actions, y los generados en local no se versionan.

Nombre del archivo: `AAAA-MM-DD-<alcance>.md`, por ejemplo `2027-01-08-regresion.md`. Performance usa la subcarpeta `performance/`.

## Plantilla

```markdown
# Ejecución: <alcance>

| Campo | Detalle |
| --- | --- |
| Fecha y hora (UTC) | |
| Entorno | |
| Versión | `version` y `commit` informados por `/api/health` |
| Ejecutó | |
| Tipo | Manual, automática o mixta |

| Total | Aprobados | Fallidos | Bloqueados | Sin ejecutar |
| --- | --- | --- | --- | --- |
| | | | | |

| Caso | Resultado | Evidencia | Defecto |
| --- | --- | --- | --- |
| CP-XXX | | | |

**Conclusión:** se cumplen o no los criterios de salida, y por qué.
```

- Un resultado contra el mock no se registra como ejecución aprobada.
- Un caso `PENDING-CODE` cuenta como sin ejecutar.
- Una prueba automática que falla por un defecto conocido cuenta como fallida, aunque CI quede en verde.
