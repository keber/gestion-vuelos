import type { DatabaseSync } from "node:sqlite";
import type { FastifyInstance } from "fastify";

import { registrarAuditoria } from "../auditoria/registro.ts";
import type { Entorno } from "../config.ts";

import {
  iniciarSesion,
  cerrarSesion,
  crearUsuario,
  ErrorAutenticacion,
  ErrorCreacionUsuario,
} from "./servicio.ts";

import {
  validarLogin,
  validarNuevoUsuario,
  type DatosLogin,
  type NuevoUsuario,
} from "./validaciones.ts";

import { extraerToken, exigirAutenticacion, exigirAdministrador } from "./middleware.ts";

/**
 * Intentos de ingreso por minuto desde una IP. Cada uno calcula un hash que ocupa el procesador.
 * Fuera de producción es mayor: la colección de API hace 39 ingresos seguidos.
 */
const INGRESOS_POR_MINUTO = { prod: 20, otros: 100 };

const ERRORES_HTTP: Record<number, { code: string; message: string }> = {
  400: {
    code: "validation_error",
    message: "La solicitud no es válida.",
  },
  401: {
    code: "unauthenticated",
    message: "Inicia sesión para continuar",
  },
  403: {
    code: "forbidden",
    message: "No tienes permiso para esta operación",
  },
  404: {
    code: "not_found",
    message: "El recurso solicitado no existe.",
  },
  409: {
    code: "conflict",
    message: "La solicitud presenta un conflicto.",
  },
  413: {
    code: "payload_too_large",
    message: "El tamaño de la solicitud supera el límite permitido.",
  },
  415: {
    code: "unsupported_media_type",
    message: "El tipo de contenido no está admitido.",
  },
  423: {
    code: "account_locked",
    message: "La cuenta está bloqueada temporalmente.",
  },
  429: {
    code: "too_many_requests",
    message: "Demasiados intentos de ingreso. Espera un minuto e inténtalo de nuevo.",
  },
};

export function registrarRutasAuth(app: FastifyInstance, db: DatabaseSync, entorno: Entorno): void {
  // Manejo de errores
  app.setErrorHandler((error, _peticion, respuesta) => {
    respuesta.header("Cache-Control", "no-store");

    if (error instanceof ErrorCreacionUsuario) {
      return respuesta.code(error.statusCode).send({
        code: error.code,
        message: error.message,
        errors: error.errors,
      });
    }

    if (error instanceof ErrorAutenticacion) {
      if (error.retryAfter !== undefined) {
        respuesta.header("Retry-After", String(error.retryAfter));
      }

      return respuesta.code(error.statusCode).send({
        code: error.code,
        message: error.message,
      });
    }

    if (
      typeof error === "object" &&
      error !== null &&
      "statusCode" in error &&
      typeof error.statusCode === "number" &&
      Number.isInteger(error.statusCode) &&
      error.statusCode >= 400 &&
      error.statusCode <= 599
    ) {
      const estado = error.statusCode;

      const detalle = ERRORES_HTTP[estado] ?? {
        code: estado >= 500 ? "internal_error" : "request_error",
        message:
          estado >= 500
            ? "No se pudo completar la operación. Inténtalo de nuevo"
            : "No fue posible procesar la solicitud.",
      };

      return respuesta.code(estado).send(detalle);
    }

    return respuesta.code(500).send({
      code: "internal_error",
      message: "No se pudo completar la operación. Inténtalo de nuevo",
    });
  });

  // Inicio de sesión
  const max = entorno === "prod" ? INGRESOS_POR_MINUTO.prod : INGRESOS_POR_MINUTO.otros;
  const config = { rateLimit: { max, timeWindow: 60_000 } };
  app.post("/api/auth/login", { config }, async (peticion, respuesta) => {
    respuesta.header("Cache-Control", "no-store");

    const errores = validarLogin(peticion.body);

    if (errores.length > 0) {
      return respuesta.code(400).send({
        code: "validation_error",
        message: "Los datos ingresados no son válidos.",
        errors: errores,
      });
    }

    const resultado = await iniciarSesion(db, peticion.body as DatosLogin, peticion.ip);

    return respuesta.code(200).send(resultado);
  });

  // Consultar sesión activa
  app.get(
    "/api/auth/sesion",
    {
      preHandler: exigirAutenticacion(db),
    },
    async (peticion, respuesta) => {
      respuesta.header("Cache-Control", "no-store");

      return respuesta.code(200).send(peticion.usuario);
    },
  );

  // Cierre de sesión
  app.post("/api/auth/logout", async (peticion, respuesta) => {
    respuesta.header("Cache-Control", "no-store");

    const token = extraerToken(peticion);

    cerrarSesion(db, token);

    return respuesta.code(200).send({
      message: "Sesión cerrada correctamente.",
    });
  });

  // Creación de usuarios: solo administradores
  app.post(
    "/api/usuarios",
    {
      onRequest: [
        exigirAutenticacion(db),

        async (peticion, respuesta) => {
          if (peticion.usuario && peticion.usuario.role !== "administrador") {
            registrarAuditoria(db, {
              user_id: peticion.usuario.id,
              action: "user_create",
              entity: "users",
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

      const errores = validarNuevoUsuario(peticion.body);

      if (errores.length > 0) {
        return respuesta.code(400).send({
          code: "validation_error",
          message: "Los datos ingresados no son válidos.",
          errors: errores,
        });
      }

      const usuario = await crearUsuario(db, peticion.body as NuevoUsuario, autor.id);

      return respuesta.code(201).send(usuario);
    },
  );
}
