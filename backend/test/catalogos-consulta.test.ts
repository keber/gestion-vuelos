import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test, type TestContext } from "node:test";

import type { FastifyInstance } from "fastify";

import { crearApp } from "../src/app.ts";
import { abrirBase } from "../src/db/base.ts";

const RUTAS = ["/api/aerodromos", "/api/aerolineas", "/api/modelos-aeronave"];
const SIN_SESION = { code: "unauthenticated", message: "Inicia sesión para continuar" };
// Cuentas de la semilla.
const CUENTAS = [
  { username: "admin.qa", password: "Adm1n-Simulador-26" },
  { username: "consulta.uno", password: "Consulta-Uno-26x" },
];

/** Levanta la aplicación completa, con la semilla y el control de sesión real. */
async function preparar(t: TestContext) {
  const carpeta = fs.mkdtempSync(path.join(os.tmpdir(), "gv-catalogos-"));
  const db = abrirBase(path.join(carpeta, "base.sqlite"));
  const app = await crearApp(
    { entorno: "local", version: "test", candidato: null, commit: "test", carpetaWeb: undefined },
    db,
  );
  t.after(async () => {
    await app.close();
    // En Windows no se puede borrar la carpeta con la base abierta (EBUSY).
    db.close();
    fs.rmSync(carpeta, { recursive: true, force: true });
  });
  return { app, db };
}

async function iniciarSesion(app: FastifyInstance, cuenta = CUENTAS[0]!) {
  const respuesta = await app.inject({ method: "POST", url: "/api/auth/login", payload: cuenta });
  assert.equal(respuesta.statusCode, 200, respuesta.body);
  return { authorization: `Bearer ${respuesta.json().token}` };
}

/** Códigos o, en los modelos, nombres de la lista devuelta. */
async function claves(app: FastifyInstance, url: string, headers: { authorization: string }) {
  const respuesta = await app.inject({ url, headers });
  assert.equal(respuesta.statusCode, 200, respuesta.body);
  return respuesta.json().items.map((i: { code?: string; model?: string }) => i.code ?? i.model);
}

test("ambos roles reciben los catálogos completos, en orden (CP-097, CP-038)", async (t) => {
  const { app } = await preparar(t);
  const recibido = [];
  for (const cuenta of CUENTAS) {
    const headers = await iniciarSesion(app, cuenta);
    const cuerpos = [];
    for (const url of RUTAS) {
      const respuesta = await app.inject({ url, headers });
      assert.equal(respuesta.statusCode, 200, respuesta.body);
      assert.equal(respuesta.headers["cache-control"], "no-store");
      cuerpos.push(respuesta.json());
    }
    recibido.push(cuerpos);
  }

  assert.deepEqual(recibido[1], recibido[0]);
  const aerodromo = (code: string, name: string, city: string, active = true) => ({
    code,
    name,
    city,
    timezone: "America/Santiago",
    active,
  });
  assert.deepEqual(recibido[0], [
    {
      items: [
        aerodromo("SCF9", "Aeródromo sintético inactivo", "Prueba QA", false),
        aerodromo("SCLC", "Municipal de Vitacura", "Santiago"),
        aerodromo("SCSN", "Santo Domingo", "Santo Domingo"),
        aerodromo("SCTB", "Eulogio Sánchez (Tobalaba)", "Santiago"),
        aerodromo("SCVM", "Viña del Mar (Rodelillo)", "Viña del Mar"),
      ],
    },
    {
      items: [
        { code: "ACW", name: "Aconcagua Wings", active: true },
        { code: "AND", name: "Andes Air", active: true },
        { code: "CEX", name: "Cordillera Express", active: true },
        { code: "PSU", name: "Pacífico Sur", active: true },
      ],
    },
    {
      items: [
        { id: 7, model: "Antonov An-2", active: false },
        { id: 2, model: "Beechcraft King Air", active: true },
        { id: 5, model: "Cessna 172S", active: true },
        { id: 1, model: "Cessna 208B", active: true },
        { id: 6, model: "Cirrus SR22", active: true },
        { id: 3, model: "Pilatus PC-12", active: true },
        { id: 4, model: "Piper PA-34", active: true },
      ],
    },
  ]);
});

test("el filtro active separa activos e inactivos (CP-097)", async (t) => {
  const { app } = await preparar(t);
  const headers = await iniciarSesion(app);
  const casos: [string, string[]][] = [
    ["/api/aerodromos?active=true", ["SCLC", "SCSN", "SCTB", "SCVM"]],
    ["/api/aerodromos?active=false", ["SCF9"]],
    ["/api/aerolineas?active=true", ["ACW", "AND", "CEX", "PSU"]],
    ["/api/aerolineas?active=false", []],
    [
      "/api/modelos-aeronave?active=true",
      [
        "Beechcraft King Air",
        "Cessna 172S",
        "Cessna 208B",
        "Cirrus SR22",
        "Pilatus PC-12",
        "Piper PA-34",
      ],
    ],
    ["/api/modelos-aeronave?active=false", ["Antonov An-2"]],
  ];
  for (const [url, esperados] of casos) {
    assert.deepEqual(await claves(app, url, headers), esperados, url);
  }
});

test("un filtro inválido, repetido o desconocido responde 400", async (t) => {
  const { app } = await preparar(t);
  const headers = await iniciarSesion(app);
  const valor = "Debe ser true o false";
  const casos: [string, { field: string; message: string }[]][] = [
    ["active=quizas", [{ field: "active", message: valor }]],
    ["active=", [{ field: "active", message: valor }]],
    ["active=TRUE", [{ field: "active", message: valor }]],
    ["active=1", [{ field: "active", message: valor }]],
    ["active=true&active=false", [{ field: "active", message: "Debe indicarse una sola vez" }]],
    ["activo=true", [{ field: "activo", message: "Filtro no reconocido" }]],
    [
      "active=quizas&code=AND",
      [
        { field: "active", message: valor },
        { field: "code", message: "Filtro no reconocido" },
      ],
    ],
  ];
  for (const ruta of RUTAS) {
    for (const [consulta, errors] of casos) {
      const respuesta = await app.inject({ url: `${ruta}?${consulta}`, headers });
      assert.equal(respuesta.statusCode, 400, `${ruta}?${consulta}`);
      assert.deepEqual(respuesta.json(), {
        code: "validation_error",
        message: "Hay filtros con errores",
        errors,
      });
    }
  }
});

test("sin una sesión válida responde 401, antes de revisar los filtros (CP-033)", async (t) => {
  const { app } = await preparar(t);
  const encabezados = [
    {},
    { authorization: `Bearer ${"0".repeat(64)}` },
    { authorization: "Bearer mal-formado" },
  ];
  for (const ruta of RUTAS) {
    for (const headers of encabezados) {
      for (const url of [ruta, `${ruta}?active=quizas`]) {
        const respuesta = await app.inject({ url, headers });
        assert.equal(respuesta.statusCode, 401, url);
        assert.deepEqual(respuesta.json(), SIN_SESION);
      }
    }
  }
});
