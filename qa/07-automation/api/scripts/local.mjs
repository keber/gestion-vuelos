// Levanta la API con una base nueva, ejecuta la colección y borra la base.
// Uso: npm test -- [carpeta ...]
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";

import { ejecutar } from "./ejecutar.mjs";

const BACKEND = path.resolve(import.meta.dirname, "../../../../backend");

const puerto = await new Promise((resolver) => {
  const servidor = createServer().listen(0, "127.0.0.1", () => {
    const { port } = servidor.address();
    servidor.close(() => resolver(port));
  });
});
const carpeta = mkdtempSync(path.join(tmpdir(), "vuelos-api-"));
const clave = `Aa1${randomBytes(12).toString("hex")}`;
const api = spawn(process.execPath, ["src/server.ts"], {
  cwd: BACKEND,
  stdio: ["ignore", "ignore", "pipe"],
  env: {
    ...process.env,
    ENTORNO: "local",
    PORT: String(puerto),
    DB_PATH: path.join(carpeta, "vuelos.sqlite"),
    ADMIN_PASSWORD: clave,
    VERSION: process.env.VERSION || "local",
  },
});
let errores = "";
api.stderr.on("data", (texto) => (errores += texto));

try {
  const baseUrl = `http://127.0.0.1:${puerto}`;
  for (let intento = 0; ; intento++) {
    if (api.exitCode !== null || intento === 100) {
      throw new Error(`La API no respondió. ¿Ejecutaste npm ci en backend/?\n${errores}`);
    }
    try {
      await fetch(`${baseUrl}/api/health`);
      break;
    } catch {
      await new Promise((resolver) => setTimeout(resolver, 100));
    }
  }
  const correcto = await ejecutar({ carpetas: process.argv.slice(2), baseUrl, clave });
  process.exitCode = correcto ? 0 : 1;
} finally {
  if (api.exitCode === null) {
    const cierre = new Promise((resolver) => api.once("exit", resolver));
    api.kill();
    await cierre;
  }
  rmSync(carpeta, { recursive: true, force: true });
}
