import type { DatabaseSync } from "node:sqlite";
import type { FastifyInstance } from "fastify";
import { registrarAuditoria } from "../auditoria/registro.ts";
import { exigirAutenticacion, exigirAdministrador } from "../auth/middleware.ts";
import { ErrorAutenticacion } from "../auth/servicio.ts";
import { validarNuevoVuelo } from "./validaciones.ts";
import {
  validarCatalogos,
  existeOperacion,
  crearVuelo,
  ErrorOperacionDuplicada,
} from "./servicio.ts";

export function registrarRutasCreacion(app: FastifyInstance, db: DatabaseSync): void {
  app.post(
    "/api/vuelos",
    {
      onRequest: [
        exigirAutenticacion(db),
        async (peticion, respuesta) => {
          if (peticion.usuario && peticion.usuario.role !== "administrador") {
            registrarAuditoria(db, {
              user_id: peticion.usuario.id,
              action: "flight_create",
              entity: "flights",
              entity_id: null,
              result: "rechazo",
              reason: "Permisos insuficientes.",
            });
          }

          await exigirAdministrador(peticion, respuesta);
        },
      ],
    },
    async (peticion, respuesta) => {
      respuesta.header("Cache-Control", "no-store");

      const autor = peticion.usuario;

      if (!autor) {
        throw new ErrorAutenticacion(401, "unauthenticated", "Inicia sesión para continuar");
      }

      const validacion = validarNuevoVuelo(peticion.body);

      if (!validacion.valido) {
        return respuesta.code(400).send({
          code: "validation_error",
          message: "Hay campos con errores",
          errors: validacion.errores,
        });
      }

      const datos = validacion.datos;

      try {
        // Comprobar duplicados antes de validar los catálogos.
        if (existeOperacion(db, datos.operation_id)) {
          throw new ErrorOperacionDuplicada(datos.operation_id);
        }

        const catalogos = validarCatalogos(db, datos);

        if (!catalogos.valido) {
          return respuesta.code(400).send({
            code: "validation_error",
            message: "Hay campos con errores",
            errors: catalogos.errores,
          });
        }

        const resultado = crearVuelo(db, datos, catalogos.catalogos, autor.id);

        return respuesta.code(201).send(resultado);
      } catch (error) {
        if (error instanceof ErrorOperacionDuplicada) {
          return respuesta.code(error.statusCode).send({
            code: error.code,
            message: error.message,
            errors: error.errors,
          });
        }

        throw error;
      }
    },
  );
}
