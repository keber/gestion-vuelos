import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test, type TestContext } from "node:test";

import bcrypt from "bcryptjs";

import { crearApp } from "../src/app.ts";
import { leerConfig } from "../src/config.ts";
import { abrirBase, restaurarBase } from "../src/db/base.ts";

const CLAVE = "Clave-De-Prueba-1";

function carpetaTemporal(t: TestContext): string {
  const carpeta = fs.mkdtempSync(path.join(os.tmpdir(), "gv-"));
  t.after(() => fs.rmSync(carpeta, { recursive: true, force: true }));
  return carpeta;
}

const contarAerolineas = (db: ReturnType<typeof abrirBase>) =>
  Number(db.prepare("SELECT count(*) AS n FROM airlines").get()?.["n"]);

test("los datos se conservan al reabrir y la restauración vuelve a la semilla", (t) => {
  const ruta = path.join(carpetaTemporal(t), "datos/base.sqlite");
  let db = abrirBase(ruta);
  const inicial = contarAerolineas(db);
  assert.ok(inicial > 0);
  db.exec("INSERT INTO airlines (code, name) VALUES ('ZZZ', 'Aerolínea de prueba')");
  db.close();

  db = abrirBase(ruta);
  assert.equal(contarAerolineas(db), inicial + 1);
  db.close();

  restaurarBase(ruta);
  db = abrirBase(ruta);
  assert.equal(contarAerolineas(db), inicial);
  assert.equal(db.prepare("PRAGMA foreign_keys").get()?.["foreign_keys"], 1);
  db.close();
});

test("ADMIN_PASSWORD reemplaza la contraseña pública del administrador", (t) => {
  const db = abrirBase(path.join(carpetaTemporal(t), "base.sqlite"), CLAVE);

  try {
    const hash = String(
      db.prepare("SELECT password_hash FROM users WHERE username = 'admin.qa'").get()?.[
        "password_hash"
      ],
    );

    assert.ok(bcrypt.compareSync(CLAVE, hash));
  } finally {
    db.close();
  }
});

test("una base con otra versión de esquema se rechaza", (t) => {
  const ruta = path.join(carpetaTemporal(t), "base.sqlite");
  const db = abrirBase(ruta);
  db.exec("PRAGMA user_version = 3");
  db.close();
  assert.throws(() => abrirBase(ruta), /esquema 3/);
});

test("prod exige una contraseña de administrador válida", () => {
  assert.throws(() => leerConfig({ ENTORNO: "prod" }), /obligatoria/);
  assert.throws(() => leerConfig({ ENTORNO: "prod", ADMIN_PASSWORD: "corta" }), /AUT-01/);
  assert.equal(leerConfig({ ENTORNO: "prod", ADMIN_PASSWORD: CLAVE }).entorno, "prod");
  assert.throws(() => leerConfig({ ENTORNO: "produccion" }), /ENTORNO/);
});

test("la versión sale del candidato: en prod, sin el sufijo", () => {
  const identidad = (ENTORNO: string, CANDIDATO: string) => {
    const config = leerConfig({ ENTORNO, CANDIDATO, COMMIT: "abc", ADMIN_PASSWORD: CLAVE });
    return [config.version, config.candidato, config.commit];
  };
  assert.deepEqual(identidad("dev", "v0.3.0-rc.1"), ["v0.3.0-rc.1", "v0.3.0-rc.1", "abc"]);
  assert.deepEqual(identidad("qa", "v0.3.0-rc.1"), ["v0.3.0-rc.1", "v0.3.0-rc.1", "abc"]);
  assert.deepEqual(identidad("prod", "v0.3.0-rc.12"), ["v0.3.0", "v0.3.0-rc.12", "abc"]);
  assert.deepEqual(identidad("dev", ""), ["local", null, "abc"]);
  assert.equal(leerConfig({}).commit, "local");
  assert.throws(() => identidad("qa", "v0.3.0"), /CANDIDATO/);
});

test("sirve la API y el frontend desde el mismo origen", async (t) => {
  const carpeta = carpetaTemporal(t);
  const web = path.join(carpeta, "web");
  fs.mkdirSync(path.join(web, "assets"), { recursive: true });
  fs.writeFileSync(path.join(web, "index.html"), "<title>Gestión</title>");
  fs.writeFileSync(path.join(web, "assets/app-abc.js"), "1");

  const db = abrirBase(path.join(carpeta, "base.sqlite"));

  try {
    const app = await crearApp(
      {
        entorno: "dev",
        version: "v0.3.0-rc.1",
        candidato: "v0.3.0-rc.1",
        commit: "abc",
        carpetaWeb: web,
      },
      db,
    );

    try {
      const salud = await app.inject("/api/health");
      assert.equal(salud.statusCode, 200);
      assert.deepEqual(salud.json(), {
        estado: "ok",
        entorno: "dev",
        version: "v0.3.0-rc.1",
        candidato: "v0.3.0-rc.1",
        commit: "abc",
        esquema: 5,
      });

      for (const ruta of ["/", "/vuelo/3?x=1"]) {
        const pagina = await app.inject(ruta);
        assert.equal(pagina.statusCode, 200, ruta);
        assert.match(pagina.body, /Gestión/);
        assert.equal(pagina.headers["cache-control"], "no-cache");
      }

      const recurso = await app.inject("/assets/app-abc.js");
      assert.match(String(recurso.headers["cache-control"]), /immutable/);

      for (const ruta of ["/api/no-existe", "/api", "/assets/falta.js"]) {
        const falta = await app.inject(ruta);
        assert.equal(falta.statusCode, 404, ruta);
        assert.deepEqual(falta.json(), { code: "not_found", message: "Recurso no encontrado" });
      }
    } finally {
      await app.close();
    }
  } finally {
    db.close();
  }
});
