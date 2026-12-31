import type { DatabaseSync } from "node:sqlite";

/** Columnas y orden de cada catálogo. Las columnas son las del esquema del contrato. */
const CATALOGOS = {
  aerodromos: { columnas: "code, name, city, timezone", tabla: "airports", orden: "code" },
  aerolineas: { columnas: "code, name", tabla: "airlines", orden: "code" },
  "modelos-aeronave": { columnas: "id, model", tabla: "aircraft_types", orden: "model" },
} as const;

export type Catalogo = keyof typeof CATALOGOS;
export const NOMBRES_CATALOGOS = Object.keys(CATALOGOS) as Catalogo[];

/** Lista un catálogo. Sin `activo`, incluye activos e inactivos. */
export function consultarCatalogo(db: DatabaseSync, catalogo: Catalogo, activo?: boolean) {
  const { columnas, tabla, orden } = CATALOGOS[catalogo];
  const donde = activo === undefined ? "" : " WHERE active = ?";
  const parametros = activo === undefined ? [] : [Number(activo)];
  return db
    .prepare(`SELECT ${columnas}, active FROM ${tabla}${donde} ORDER BY ${orden}`)
    .all(...parametros)
    .map((fila) => ({ ...fila, active: fila["active"] === 1 }));
}
