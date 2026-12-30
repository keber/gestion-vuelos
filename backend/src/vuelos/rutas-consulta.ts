import type { DatabaseSync } from "node:sqlite";

import type { FastifyInstance, onRequestAsyncHookHandler } from "fastify";

import { buscarVuelo, consultarVuelos } from "./consulta.ts";
import { validarFiltros } from "./filtros.ts";

/**
 * Registra `GET /vuelos` y `GET /vuelos/{operation_id}`, para ambos roles.
 *
 * `exigirSesion` es obligatorio para no publicar los vuelos sin control de acceso. Falta conectar
 * estas rutas en app.ts con el middleware de GV-26:
 * `registrarRutasConsulta(app, db, exigirAutenticacion(db))`.
 */
export function registrarRutasConsulta(
  app: FastifyInstance,
  db: DatabaseSync,
  exigirSesion: onRequestAsyncHookHandler,
): void {
  // La sesión se revisa en onRequest porque el 401 va antes que cualquier validación.
  const opciones = { onRequest: exigirSesion };

  app.get<{ Querystring: Record<string, unknown> }>(
    "/api/vuelos",
    opciones,
    async (peticion, respuesta) => {
      respuesta.header("cache-control", "no-store");
      const { filtros, errores } = validarFiltros(db, peticion.query);
      if (errores.length > 0) {
        return respuesta.code(400).send({
          code: "validation_error",
          message: "Hay filtros con errores",
          errors: errores,
        });
      }
      return consultarVuelos(db, filtros);
    },
  );

  app.get<{ Params: { operation_id: string } }>(
    "/api/vuelos/:operation_id",
    opciones,
    async (peticion, respuesta) => {
      respuesta.header("cache-control", "no-store");
      const operationId = peticion.params.operation_id.trim().toUpperCase();
      if (!/^[A-Z]{3}-[0-9]{3}$/.test(operationId)) {
        return respuesta.code(400).send({
          code: "validation_error",
          message: "Hay campos con errores",
          errors: [
            {
              field: "operation_id",
              message: "Debe tener tres letras, guion y tres dígitos, como AND-104",
            },
          ],
        });
      }
      const vuelo = buscarVuelo(db, operationId);
      if (!vuelo) {
        return respuesta.code(404).send({ code: "not_found", message: "Recurso no encontrado" });
      }
      return vuelo;
    },
  );
}
