import path from "node:path";
import type { DatabaseSync } from "node:sqlite";

import limiteSolicitudes from "@fastify/rate-limit";
import fastifyStatic from "@fastify/static";
import Fastify, { type FastifyInstance, type FastifyReply } from "fastify";

import type { Config } from "./config.ts";
import { versionEsquema } from "./db/base.ts";
import { exigirAutenticacion } from "./auth/middleware.ts";
import { registrarRutasAuth } from "./auth/rutas.ts";
import { registrarRutasCatalogos } from "./catalogos/rutas-consulta.ts";
import { registrarRutasConsulta } from "./vuelos/rutas-consulta.ts";
import { registrarRutasCreacion } from "./vuelos/rutas-creacion.ts";

export async function crearApp(
  config: Pick<Config, "entorno" | "version" | "candidato" | "commit" | "carpetaWeb">,
  db: DatabaseSync,
  { logger = false } = {},
): Promise<FastifyInstance> {
  const app = Fastify({
    logger,
    // La IP de la persona llega en X-Forwarded-For. Solo se cree a los proxies de la red privada
    // (nginx): sin esto, todas las solicitudes parecerían venir de la misma IP.
    trustProxy: ["loopback", "linklocal", "uniquelocal"],
    // Un identificador largo llega a su ruta, que revisa la sesión y luego el formato.
    // Sin esto, Fastify responde 414 desde los 101 caracteres; Node ya limita el largo total.
    routerOptions: { maxParamLength: 16_384 },
    // Direcciones mal codificadas, como /api/%ZZ: Fastify las rechaza antes de buscar la ruta.
    frameworkErrors: (_error, _peticion, respuesta) => {
      // El tipo genérico de Fastify para esta opción no admite enviar un cuerpo.
      (respuesta as FastifyReply)
        .code(400)
        .header("cache-control", "no-store")
        .send({ code: "validation_error", message: "La solicitud no es válida." });
    },
  });

  // Registrar las rutas de autenticación y creación de usuarios.
  await app.register(limiteSolicitudes, { global: false });
  registrarRutasAuth(app, db, config.entorno);

  // Consultar vuelos: ambos roles, con sesión.
  registrarRutasConsulta(app, db, exigirAutenticacion(db));

  // Crear vuelos: solo administradores, con sesión.
  registrarRutasCreacion(app, db);

  // Consultar catálogos: ambos roles, con sesión.
  registrarRutasCatalogos(app, db, exigirAutenticacion(db));

  app.get("/api/health", (_peticion, respuesta) => {
    // Cada despliegue comprueba aquí qué versión quedó publicada.
    respuesta.header("cache-control", "no-store");
    return {
      estado: "ok",
      entorno: config.entorno,
      version: config.version,
      candidato: config.candidato,
      commit: config.commit,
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
