import type { DatabaseSync } from "node:sqlite";

import type { FastifyInstance, onRequestAsyncHookHandler } from "fastify";

import { consultarCatalogo, NOMBRES_CATALOGOS } from "./consulta.ts";
import { validarFiltroActivo } from "./filtros.ts";

/**
 * Registra `GET /aerodromos`, `GET /aerolineas` y `GET /modelos-aeronave`, para ambos roles.
 *
 * `exigirSesion` es obligatorio para no publicar los catálogos sin control de acceso.
 */
export function registrarRutasCatalogos(
  app: FastifyInstance,
  db: DatabaseSync,
  exigirSesion: onRequestAsyncHookHandler,
): void {
  // La sesión se revisa en onRequest porque el 401 va antes que cualquier validación.
  const opciones = { onRequest: exigirSesion };

  for (const catalogo of NOMBRES_CATALOGOS) {
    app.get<{ Querystring: Record<string, unknown> }>(
      `/api/${catalogo}`,
      opciones,
      async (peticion, respuesta) => {
        respuesta.header("cache-control", "no-store");
        const { activo, errores } = validarFiltroActivo(peticion.query);
        if (errores.length > 0) {
          return respuesta.code(400).send({
            code: "validation_error",
            message: "Hay filtros con errores",
            errors: errores,
          });
        }
        return { items: consultarCatalogo(db, catalogo, activo) };
      },
    );
  }
}
