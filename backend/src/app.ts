import path from "node:path";
import type { DatabaseSync } from "node:sqlite";

import fastifyStatic from "@fastify/static";
import Fastify, { type FastifyInstance } from "fastify";

import type { Config } from "./config.ts";
import { versionEsquema } from "./db/base.ts";
import { exigirAutenticacion } from "./auth/middleware.ts";
import { registrarRutasAuth } from "./auth/rutas.ts";
import { registrarRutasConsulta } from "./vuelos/rutas-consulta.ts";

export async function crearApp(
  config: Pick<Config, "entorno" | "version" | "carpetaWeb">,
  db: DatabaseSync,
  { logger = false } = {},
): Promise<FastifyInstance> {
  const app = Fastify({ logger });

  // Registrar las rutas de autenticación y creación de usuarios.
  registrarRutasAuth(app, db);

  // Consultar vuelos: ambos roles, con sesión.
  registrarRutasConsulta(app, db, exigirAutenticacion(db));

  app.get("/api/health", (_peticion, respuesta) => {
    // Cada despliegue comprueba aquí qué versión quedó publicada.
    respuesta.header("cache-control", "no-store");
    return {
      estado: "ok",
      entorno: config.entorno,
      version: config.version,
      esquema: versionEsquema(db),
    };
  });

  if (config.carpetaWeb) {
    await app.register(fastifyStatic, {
      root: config.carpetaWeb,
      cacheControl: false,
      setHeaders(respuesta, archivo) {
        // Vite pone un hash en los nombres de assets/, así que solo esos pueden guardarse.
        const conHash = path.relative(config.carpetaWeb!, archivo).startsWith("assets" + path.sep);
        respuesta.header(
          "cache-control",
          conHash ? "public, max-age=31536000, immutable" : "no-cache",
        );
      },
    });
  }

  app.setNotFoundHandler((peticion, respuesta) => {
    const ruta = peticion.url.split("?", 1)[0]!;
    const esPantalla =
      config.carpetaWeb &&
      (peticion.method === "GET" || peticion.method === "HEAD") &&
      ruta !== "/api" &&
      !ruta.startsWith("/api/") &&
      !path.extname(ruta);
    // Las rutas de pantallas las resuelve el router del frontend.
    if (esPantalla) return respuesta.sendFile("index.html");
    return respuesta.code(404).send({ code: "not_found", message: "Recurso no encontrado" });
  });

  return app;
}
