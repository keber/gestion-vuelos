import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test, type TestContext } from "node:test";

import { crearApp } from "../src/app.ts";
import type { Entorno } from "../src/config.ts";
import { abrirBase } from "../src/db/base.ts";

const CLAVE = "Clave-De-Prueba-1";
const PROXY = "172.18.0.5";
/** El límite de producción, según el contrato. */
const MAXIMO = 20;

async function preparar(t: TestContext, entorno: Entorno = "prod") {
  const carpeta = fs.mkdtempSync(path.join(os.tmpdir(), "gv-limite-"));
  const db = abrirBase(path.join(carpeta, "base.sqlite"), CLAVE);
  const app = await crearApp(
    { entorno, version: "test", candidato: null, commit: "test", carpetaWeb: undefined },
    db,
  );
  t.after(async () => {
    await app.close();
    db.close();
    fs.rmSync(carpeta, { recursive: true, force: true });
  });

  /** Como llega desde nginx: la conexión es del proxy y la IP real va al final de la cabecera. */
  const ingresar = (reenviada: string, password = CLAVE, remoteAddress = PROXY) =>
    app.inject({
      method: "POST",
      url: "/api/auth/login",
      remoteAddress,
      headers: { "x-forwarded-for": reenviada },
      payload: { username: "admin.qa", password },
    });
  /** Una solicitud sin contraseña cuenta para el límite y no calcula el hash. */
  const agotar = async (reenviada: string, veces = MAXIMO, remoteAddress = PROXY) => {
    for (let i = 0; i < veces; i++) {
      assert.equal((await ingresar(reenviada, "", remoteAddress)).statusCode, 400);
    }
  };
  return { app, db, ingresar, agotar };
}

test("al superar el límite responde 429 sin procesar el ingreso", async (t) => {
  const { db, ingresar, agotar } = await preparar(t);
  await agotar("203.0.113.7");

  const respuesta = await ingresar("203.0.113.7");
  assert.equal(respuesta.statusCode, 429);
  assert.deepEqual(respuesta.json(), {
    code: "too_many_requests",
    message: "Demasiados intentos de ingreso. Espera un minuto e inténtalo de nuevo.",
  });
  const espera = Number(respuesta.headers["retry-after"]);
  assert.ok(espera >= 1 && espera <= 60, `Retry-After: ${espera}`);
  assert.equal(respuesta.headers["cache-control"], "no-store");
  assert.equal(db.prepare("SELECT count(*) AS n FROM login_attempts").get()?.["n"], 0);
});

test("pasado un minuto se puede volver a ingresar", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() });
  const { ingresar, agotar } = await preparar(t);
  await agotar("203.0.113.7");
  assert.equal((await ingresar("203.0.113.7")).statusCode, 429);

  t.mock.timers.tick(60_000);
  assert.equal((await ingresar("203.0.113.7")).statusCode, 200);
});

test("el límite de una IP no afecta a otra", async (t) => {
  const { ingresar, agotar } = await preparar(t);
  await agotar("203.0.113.7");
  assert.equal((await ingresar("203.0.113.8")).statusCode, 200);
});

test("no se evade con una cabecera X-Forwarded-For falsa", async (t) => {
  const { ingresar, agotar } = await preparar(t);
  await agotar("203.0.113.7");
  // nginx agrega la IP real después de lo que envió el cliente, y puede sumar su propio salto.
  assert.equal((await ingresar("198.51.100.1, 203.0.113.7")).statusCode, 429);
  assert.equal((await ingresar("198.51.100.2, 203.0.113.7, 172.18.0.2")).statusCode, 429);
  // Quien se conecta directo desde una IP pública no es un proxy.
  await agotar("198.51.100.3", MAXIMO, "203.0.113.9");
  assert.equal((await ingresar("198.51.100.4", CLAVE, "203.0.113.9")).statusCode, 429);
});

test("el límite solo se aplica al ingreso", async (t) => {
  const { app, agotar } = await preparar(t);
  await agotar("203.0.113.7");
  const salud = await app.inject({
    url: "/api/health",
    remoteAddress: PROXY,
    headers: { "x-forwarded-for": "203.0.113.7" },
  });
  assert.equal(salud.statusCode, 200);
});

test("fuera de producción admite 100 intentos, para las pruebas automatizadas", async (t) => {
  const { ingresar, agotar } = await preparar(t, "qa");
  await agotar("203.0.113.7", 100);
  assert.equal((await ingresar("203.0.113.7")).statusCode, 429);
});

test("la auditoría registra la IP de la persona y no la del proxy", async (t) => {
  const { db, ingresar } = await preparar(t);
  assert.equal((await ingresar("203.0.113.7")).statusCode, 200);
  const columnas = db.prepare("SELECT * FROM login_attempts").all();
  assert.equal(columnas.length, 1);
  assert.ok(Object.values(columnas[0]!).includes("203.0.113.7"), JSON.stringify(columnas));
});
