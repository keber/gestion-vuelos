import type { ErrorFiltro } from "../vuelos/filtros.ts";

/** Revisa los filtros de un catálogo, que solo admite `active`. */
export function validarFiltroActivo(consulta: Record<string, unknown>): {
  activo: boolean | undefined;
  errores: ErrorFiltro[];
} {
  const errores: ErrorFiltro[] = [];
  const valor = consulta["active"];
  if (valor !== undefined && valor !== "true" && valor !== "false") {
    const message =
      typeof valor === "string" ? "Debe ser true o false" : "Debe indicarse una sola vez";
    errores.push({ field: "active", message });
  }
  for (const field of Object.keys(consulta)) {
    if (field !== "active") errores.push({ field, message: "Filtro no reconocido" });
  }
  return { activo: valor === undefined ? undefined : valor === "true", errores };
}
