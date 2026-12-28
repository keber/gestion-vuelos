import type { DatabaseSync } from "node:sqlite";
import type { FastifyRequest, FastifyReply } from "fastify";

import { validarSesion, ErrorAutenticacion } from "./servicio.ts";

import type { UsuarioPublico } from "./servicio.ts";

declare module "fastify" {
  interface FastifyRequest {
    usuario?: UsuarioPublico;
  }
}

export function extraerToken(peticion: FastifyRequest): string {
  const authorization = peticion.headers.authorization;

  const coincidencia = authorization?.match(/^Bearer ([a-f0-9]{64})$/i);

  if (!coincidencia?.[1]) {
    throw new ErrorAutenticacion(401, "unauthenticated", "Se requiere una sesión válida.");
  }

  return coincidencia[1];
}

export function exigirAutenticacion(db: DatabaseSync) {
  return async function (peticion: FastifyRequest, _respuesta: FastifyReply): Promise<void> {
    const token = extraerToken(peticion);

    peticion.usuario = validarSesion(db, token);
  };
}

export async function exigirAdministrador(
  peticion: FastifyRequest,
  _respuesta: FastifyReply,
): Promise<void> {
  if (!peticion.usuario) {
    throw new ErrorAutenticacion(401, "unauthenticated", "Se requiere una sesión válida.");
  }

  if (peticion.usuario.role !== "administrador") {
    throw new ErrorAutenticacion(
      403,
      "forbidden",
      "No tiene permisos para realizar esta operación.",
    );
  }
}
