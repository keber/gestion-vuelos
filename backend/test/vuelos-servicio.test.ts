import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test, type TestContext } from "node:test";

import { abrirBase } from "../src/db/base.ts";

import { validarCatalogos, existeOperacion } from "../src/vuelos/servicio.ts";

import type { NuevoVuelo } from "../src/vuelos/validaciones.ts";

type BaseDatos = ReturnType<typeof abrirBase>;

const VUELO_VALIDO: NuevoVuelo = {
  operation_id: "TST-999",
  airline_code: "TST",
  origin_code: "SCTB",
  destination_code: "TST1",
  departure_utc: "2026-12-29T12:00:00Z",
  arrival_utc: "2026-12-29T13:00:00Z",
  aircraft_type_id: 9001,
};

// Preparar una base aislada con datos controlados.
function prepararBase(t: TestContext): BaseDatos {
  const carpeta = fs.mkdtempSync(path.join(os.tmpdir(), "gv-vuelos-"));

  let db: BaseDatos;

  try {
    db = abrirBase(path.join(carpeta, "base.sqlite"));
  } catch (error) {
    fs.rmSync(carpeta, {
      recursive: true,
      force: true,
    });

    throw error;
  }

  t.after(() => {
    try {
      db.close();
    } finally {
      fs.rmSync(carpeta, {
        recursive: true,
        force: true,
      });
    }
  });

  const version = Number(db.prepare("PRAGMA user_version").get()?.["user_version"]);

  // Aerolíneas exclusivas de las pruebas.
  db.exec(`
    INSERT INTO airlines (code, name, active)
    VALUES
      ('TST', 'Aerolinea QA activa', 1),
      ('TSI', 'Aerolinea QA inactiva', 0);
  `);

  // Compatibilidad temporal entre los esquemas 4 y 5.
  const tipoNodo = version === 4 ? "ficticio" : "destino";

  const insertarAerodromo = db.prepare(`
    INSERT INTO airports
      (code, name, city, timezone, node_type, active)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  insertarAerodromo.run("TST1", "Aerodromo QA activo", "Ciudad QA", "America/Lima", tipoNodo, 1);

  insertarAerodromo.run(
    "TST2",
    "Aerodromo QA inactivo",
    "Ciudad QA",
    "America/Santiago",
    tipoNodo,
    0,
  );

  // Modelos de aeronave exclusivos de las pruebas.
  db.exec(`
    INSERT INTO aircraft_types (id, model, active)
    VALUES
      (9001, 'Modelo QA activo', 1),
      (9002, 'Modelo QA inactivo', 0);
  `);

  return db;
}

// Comprobar errores asociados a un campo.
function comprobarErrorCatalogo(
  db: BaseDatos,
  cambios: Partial<NuevoVuelo>,
  campo: string,
  mensaje: string,
): void {
  const resultado = validarCatalogos(db, {
    ...VUELO_VALIDO,
    ...cambios,
  });

  assert.equal(resultado.valido, false, JSON.stringify(resultado));

  if (!resultado.valido) {
    assert.ok(
      resultado.errores.some((error) => error.field === campo && error.message.includes(mensaje)),
      JSON.stringify(resultado.errores),
    );
  }
}

// 1. Catálogos válidos.

test("Acepta todos los catalogos existentes y activos", (t) => {
  const db = prepararBase(t);

  const resultado = validarCatalogos(db, VUELO_VALIDO);

  assert.equal(resultado.valido, true, JSON.stringify(resultado));

  if (resultado.valido) {
    assert.equal(resultado.catalogos.aerolinea.code, "TST");
    assert.equal(resultado.catalogos.origen.code, "SCTB");
    assert.equal(resultado.catalogos.destino.code, "TST1");
    assert.equal(resultado.catalogos.aeronave?.id, 9001);

    assert.equal(resultado.catalogos.aerolinea.active, 1);
    assert.equal(resultado.catalogos.origen.active, 1);
    assert.equal(resultado.catalogos.destino.active, 1);
    assert.equal(resultado.catalogos.aeronave?.active, 1);
  }
});

test("Recupera zonas horarias diferentes en ambos aerodromos", (t) => {
  const db = prepararBase(t);

  const resultado = validarCatalogos(db, VUELO_VALIDO);

  assert.equal(resultado.valido, true, JSON.stringify(resultado));

  if (resultado.valido) {
    assert.equal(resultado.catalogos.origen.timezone, "America/Santiago");

    assert.equal(resultado.catalogos.destino.timezone, "America/Lima");
  }
});

test("Acepta un vuelo sin modelo de aeronave", (t) => {
  const db = prepararBase(t);

  const resultado = validarCatalogos(db, {
    ...VUELO_VALIDO,
    aircraft_type_id: null,
  });

  assert.equal(resultado.valido, true, JSON.stringify(resultado));

  if (resultado.valido) {
    assert.equal(resultado.catalogos.aeronave, null);
  }
});

// 2. Aerolíneas.

test("Rechaza una aerolinea inexistente", (t) => {
  const db = prepararBase(t);

  comprobarErrorCatalogo(db, { airline_code: "ZZZ" }, "airline_code", "no existe");
});

test("Rechaza una aerolinea inactiva", (t) => {
  const db = prepararBase(t);

  comprobarErrorCatalogo(db, { airline_code: "TSI" }, "airline_code", "inactiva");
});

// 3. Aeródromos.

test("Rechaza un aerodromo de origen inexistente", (t) => {
  const db = prepararBase(t);

  comprobarErrorCatalogo(db, { origin_code: "ZZZZ" }, "origin_code", "no existe");
});

test("Rechaza un aerodromo de destino inexistente", (t) => {
  const db = prepararBase(t);

  comprobarErrorCatalogo(db, { destination_code: "ZZZZ" }, "destination_code", "no existe");
});

test("Rechaza un aerodromo de origen inactivo", (t) => {
  const db = prepararBase(t);

  comprobarErrorCatalogo(
    db,
    {
      origin_code: "TST2",
      destination_code: "SCTB",
    },
    "origin_code",
    "inactivo",
  );
});

test("Rechaza un aerodromo de destino inactivo", (t) => {
  const db = prepararBase(t);

  comprobarErrorCatalogo(db, { destination_code: "TST2" }, "destination_code", "inactivo");
});

// 4. Aeronaves.

test("Rechaza un modelo de aeronave inexistente", (t) => {
  const db = prepararBase(t);

  comprobarErrorCatalogo(db, { aircraft_type_id: 99999 }, "aircraft_type_id", "no existe");
});

test("Rechaza un modelo de aeronave inactivo", (t) => {
  const db = prepararBase(t);

  comprobarErrorCatalogo(db, { aircraft_type_id: 9002 }, "aircraft_type_id", "inactivo");
});

// 5. Múltiples errores.

test("Identifica varios errores de catalogo simultaneamente", (t) => {
  const db = prepararBase(t);

  const resultado = validarCatalogos(db, {
    ...VUELO_VALIDO,
    airline_code: "ZZZ",
    origin_code: "ZZZZ",
    destination_code: "TST2",
    aircraft_type_id: 99999,
  });

  assert.equal(resultado.valido, false);

  if (!resultado.valido) {
    assert.equal(resultado.errores.length, 4);

    assert.deepEqual(
      resultado.errores.map((error) => error.field).sort(),
      ["airline_code", "origin_code", "destination_code", "aircraft_type_id"].sort(),
    );
  }
});

// 6. Identificadores de operación.

test("Detecta un identificador de operacion existente", (t) => {
  const db = prepararBase(t);

  const vuelo = db
    .prepare(
      `
    SELECT operation_id
    FROM flights
    LIMIT 1
  `,
    )
    .get();

  assert.ok(vuelo);

  assert.equal(existeOperacion(db, String(vuelo.operation_id)), true);
});

test("Acepta como disponible un identificador inexistente", (t) => {
  const db = prepararBase(t);

  assert.equal(existeOperacion(db, "TST-999"), false);
});

test("Detecta identificadores de vuelos cancelados", (t) => {
  const db = prepararBase(t);

  const vuelo = db
    .prepare(
      `
    SELECT operation_id
    FROM flights
    WHERE status = 'Cancelado'
    LIMIT 1
  `,
    )
    .get();

  assert.ok(vuelo);

  assert.equal(existeOperacion(db, String(vuelo.operation_id)), true);
});

test("Detecta operaciones existentes independientemente de su estado", (t) => {
  const db = prepararBase(t);

  const vuelos = db
    .prepare(
      `
    SELECT operation_id, status
    FROM flights
  `,
    )
    .all();

  assert.ok(vuelos.length > 0);

  for (const vuelo of vuelos) {
    assert.equal(
      existeOperacion(db, String(vuelo.operation_id)),
      true,
      `Operacion: ${vuelo.operation_id}, estado: ${vuelo.status}`,
    );
  }
});

// 7. Integridad.

test("La validacion de catalogos no crea vuelos", (t) => {
  const db = prepararBase(t);

  const contarVuelos = () =>
    Number(db.prepare("SELECT COUNT(*) AS total FROM flights").get()?.["total"]);

  const cantidadInicial = contarVuelos();

  validarCatalogos(db, VUELO_VALIDO);

  validarCatalogos(db, {
    ...VUELO_VALIDO,
    airline_code: "ZZZ",
  });

  existeOperacion(db, "TST-999");

  assert.equal(contarVuelos(), cantidadInicial);
});

test("La conexion tiene activadas las claves foraneas", (t) => {
  const db = prepararBase(t);

  const resultado = db.prepare("PRAGMA foreign_keys").get();

  assert.equal(resultado?.["foreign_keys"], 1);
});
