import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test, type TestContext } from "node:test";

import { abrirBase } from "../src/db/base.ts";

import {
  validarCatalogos,
  existeOperacion,
  crearVuelo,
  ErrorOperacionDuplicada,
} from "../src/vuelos/servicio.ts";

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

// 8. Mensajes de catálogos aprobados por el PO (GV-36).

test("GV-36: devuelve los mensajes de catálogos sin punto final", (t) => {
  const db = prepararBase(t);

  const casos: {
    cambios: Partial<NuevoVuelo>;
    campo: string;
    mensaje: string;
  }[] = [
    {
      cambios: { airline_code: "ZZZ" },
      campo: "airline_code",
      mensaje: "La aerolínea ZZZ no existe",
    },
    {
      cambios: { airline_code: "TSI" },
      campo: "airline_code",
      mensaje: "La aerolínea TSI está inactiva",
    },
    {
      cambios: { origin_code: "ZZZZ" },
      campo: "origin_code",
      mensaje: "El aeródromo ZZZZ no existe",
    },
    {
      cambios: {
        origin_code: "TST2",
        destination_code: "SCTB",
      },
      campo: "origin_code",
      mensaje: "El aeródromo TST2 está inactivo",
    },
    {
      cambios: { destination_code: "ZZZZ" },
      campo: "destination_code",
      mensaje: "El aeródromo ZZZZ no existe",
    },
    {
      cambios: { destination_code: "TST2" },
      campo: "destination_code",
      mensaje: "El aeródromo TST2 está inactivo",
    },
    {
      cambios: { aircraft_type_id: 99999 },
      campo: "aircraft_type_id",
      mensaje: "El modelo de aeronave no existe",
    },
    {
      cambios: { aircraft_type_id: 9002 },
      campo: "aircraft_type_id",
      mensaje: "El modelo de aeronave está inactivo",
    },
  ];

  for (const { cambios, campo, mensaje } of casos) {
    const resultado = validarCatalogos(db, {
      ...VUELO_VALIDO,
      ...cambios,
    });

    assert.equal(resultado.valido, false);

    if (!resultado.valido) {
      assert.deepEqual(resultado.errores, [
        {
          field: campo,
          message: mensaje,
        },
      ]);
    }
  }
});

// 9. Persistencia transaccional de vuelos (GV-80).

const VUELO_CREACION_QA: NuevoVuelo = {
  operation_id: "AND-901",
  airline_code: "AND",
  origin_code: "SCTB",
  destination_code: "SCSN",
  departure_utc: "2027-03-15T13:00:00Z",
  arrival_utc: "2027-03-15T13:40:00Z",
  aircraft_type_id: 1,
};

// Recuperar al administrador de la semilla.
function obtenerAutorVuelo(db: BaseDatos): number {
  const usuario = db
    .prepare(
      `
      SELECT id
      FROM users
      WHERE username = 'admin.qa'
        AND role = 'administrador'
        AND active = 1
      `,
    )
    .get();

  assert.ok(usuario);

  return Number(usuario.id);
}

// Crear un vuelo utilizando catálogos previamente validados.
function crearVueloPrueba(db: BaseDatos, cambios: Partial<NuevoVuelo> = {}) {
  const datos: NuevoVuelo = {
    ...VUELO_CREACION_QA,
    ...cambios,
  };

  const validacion = validarCatalogos(db, datos);

  assert.ok(validacion.valido, JSON.stringify(validacion));

  return crearVuelo(db, datos, validacion.catalogos, obtenerAutorVuelo(db));
}

// Recuperar el vuelo directamente desde SQLite.
function obtenerVueloGuardado(db: BaseDatos, identificador: string) {
  const vuelo = db
    .prepare(
      `
      SELECT *
      FROM flights
      WHERE operation_id = ?
      `,
    )
    .get(identificador);

  assert.ok(vuelo);

  return vuelo;
}

// Capturar los registros de las cinco tablas involucradas.
// Permite verificar que un rollback no modifica datos existentes.
function capturarPersistencia(db: BaseDatos) {
  return {
    vuelos: db.prepare("SELECT * FROM flights ORDER BY id").all(),
    historial: db.prepare("SELECT * FROM flight_history ORDER BY id").all(),
    confirmaciones: db.prepare("SELECT * FROM confirmations ORDER BY id").all(),
    notificaciones: db.prepare("SELECT * FROM notifications ORDER BY id").all(),
    auditoria: db.prepare("SELECT * FROM audit_log ORDER BY id").all(),
  };
}

// 1. Creación y almacenamiento del vuelo.
test("GV-80 CP-001: guarda un vuelo con aeronave", (t) => {
  const db = prepararBase(t);

  const resultado = crearVueloPrueba(db);

  const vuelo = obtenerVueloGuardado(db, "AND-901");

  const autorId = obtenerAutorVuelo(db);

  assert.equal(vuelo.operation_id, "AND-901");
  assert.equal(vuelo.status, "Programado");
  assert.equal(vuelo.revision, 1);
  assert.equal(vuelo.status_reason, null);
  assert.equal(vuelo.aircraft_type_id, 1);
  assert.equal(vuelo.created_by, autorId);
  assert.equal(vuelo.updated_by, autorId);

  assert.equal(vuelo.departure_utc, VUELO_CREACION_QA.departure_utc);

  assert.equal(vuelo.arrival_utc, VUELO_CREACION_QA.arrival_utc);

  assert.equal(vuelo.created_at_utc, vuelo.updated_at_utc);

  assert.equal(resultado.flight.operation_id, "AND-901");
  assert.equal(resultado.flight.status, "Programado");
  assert.equal(resultado.flight.revision, 1);
  assert.equal(resultado.flight.revision, vuelo.revision);
  assert.equal(resultado.flight.airline.code, "AND");
  assert.equal(resultado.flight.origin.code, "SCTB");
  assert.equal(resultado.flight.destination.code, "SCSN");

  assert.deepEqual(resultado.flight.aircraft_type, {
    id: 1,
    model: "Cessna 208B",
  });

  assert.equal(resultado.flight.updated_at_utc, vuelo.updated_at_utc);

  assert.equal(existeOperacion(db, "AND-901"), true);
});

// 2. Creación sin modelo de aeronave.
test("GV-80 CP-002: guarda un vuelo sin aeronave", (t) => {
  const db = prepararBase(t);

  const resultado = crearVueloPrueba(db, {
    operation_id: "AND-902",
    departure_utc: "2027-03-15T14:00:00Z",
    arrival_utc: "2027-03-15T14:40:00Z",
    aircraft_type_id: null,
  });

  const vuelo = obtenerVueloGuardado(db, "AND-902");

  assert.equal(vuelo.aircraft_type_id, null);
  assert.equal(resultado.flight.aircraft_type, null);
  assert.equal(vuelo.status, "Programado");
});

// 3. Conservación de UTC y zonas horarias.
test("GV-80 CP-025: conserva UTC y las zonas de ambos aeródromos", (t) => {
  const db = prepararBase(t);

  db.prepare(
    `
    INSERT INTO airports (
      code,
      name,
      city,
      timezone,
      node_type,
      active
    )
    VALUES (?, ?, ?, ?, ?, ?)
    `,
  ).run("SCF8", "Aeródromo ficticio QA", "Ciudad QA", "Pacific/Easter", "destino", 1);

  const casos: {
    datos: Partial<NuevoVuelo>;
    zonaOrigen: string;
    zonaDestino: string;
  }[] = [
    {
      datos: {
        operation_id: "AND-932",
        origin_code: "SCTB",
        destination_code: "SCF8",
        departure_utc: "2027-03-15T15:00:00Z",
        arrival_utc: "2027-03-15T20:30:00Z",
      },
      zonaOrigen: "America/Santiago",
      zonaDestino: "Pacific/Easter",
    },
    {
      datos: {
        operation_id: "AND-933",
        origin_code: "SCF8",
        destination_code: "SCTB",
        departure_utc: "2027-07-12T18:00:00Z",
        arrival_utc: "2027-07-12T23:00:00Z",
      },
      zonaOrigen: "Pacific/Easter",
      zonaDestino: "America/Santiago",
    },
  ];

  for (const caso of casos) {
    const resultado = crearVueloPrueba(db, caso.datos);

    const vuelo = obtenerVueloGuardado(db, resultado.flight.operation_id);

    assert.equal(vuelo.departure_utc, caso.datos.departure_utc);

    assert.equal(vuelo.arrival_utc, caso.datos.arrival_utc);

    assert.equal(resultado.flight.departure_utc, caso.datos.departure_utc);

    assert.equal(resultado.flight.arrival_utc, caso.datos.arrival_utc);

    assert.equal(resultado.flight.origin.timezone, caso.zonaOrigen);

    assert.equal(resultado.flight.destination.timezone, caso.zonaDestino);
  }
});

// 4. Historial inicial automático.
test("GV-80: genera un único historial inicial", (t) => {
  const db = prepararBase(t);

  crearVueloPrueba(db);

  const vuelo = obtenerVueloGuardado(db, "AND-901");

  const historial = db
    .prepare(
      `
      SELECT *
      FROM flight_history
      WHERE flight_id = ?
      `,
    )
    .all(Number(vuelo.id));

  assert.equal(historial.length, 1);

  const registro = historial[0];
  assert.ok(registro);

  assert.equal(registro.revision, 1);
  assert.equal(registro.field, "status");
  assert.equal(registro.previous_value, null);
  assert.equal(registro.new_value, "Programado");
  assert.equal(registro.reason, null);
  assert.equal(registro.author_id, obtenerAutorVuelo(db));

  assert.equal(registro.changed_at_utc, vuelo.created_at_utc);
});

// 5. Confirmación vinculada al historial.
test("GV-80: vincula la confirmación al historial de creación", (t) => {
  const db = prepararBase(t);

  const resultado = crearVueloPrueba(db);

  const vuelo = obtenerVueloGuardado(db, "AND-901");

  const confirmaciones = db
    .prepare(
      `
      SELECT
        c.*,
        h.flight_id AS historial_vuelo_id,
        h.revision AS historial_revision,
        h.field AS historial_campo
      FROM confirmations c
      JOIN flight_history h ON h.id = c.history_id
      WHERE c.flight_id = ?
      `,
    )
    .all(Number(vuelo.id));

  assert.equal(confirmaciones.length, 1);

  const confirmacion = confirmaciones[0];
  assert.ok(confirmacion);

  assert.equal(confirmacion.change_type, "creacion");
  assert.equal(confirmacion.historial_vuelo_id, vuelo.id);
  assert.equal(confirmacion.historial_revision, 1);
  assert.equal(confirmacion.historial_campo, "status");
  assert.equal(confirmacion.created_by, obtenerAutorVuelo(db));
  assert.equal(confirmacion.created_at_utc, vuelo.created_at_utc);

  assert.deepEqual(resultado.confirmation, {
    code: confirmacion.code,
    operation_id: "AND-901",
    action: "creacion",
    created_at_utc: confirmacion.created_at_utc,
  });
});

// 6. Códigos de confirmación únicos.
test("GV-80: genera códigos de confirmación únicos y correlativos", (t) => {
  const db = prepararBase(t);

  const ultimo = Number(
    db
      .prepare(
        `
        SELECT MAX(CAST(substr(code, 3) AS INTEGER)) AS ultimo
        FROM confirmations
        `,
      )
      .get()?.ultimo ?? 0,
  );

  const primero = crearVueloPrueba(db);

  const segundo = crearVueloPrueba(db, {
    operation_id: "AND-902",
  });

  assert.match(primero.confirmation.code, /^C-\d{4,6}$/);

  assert.match(segundo.confirmation.code, /^C-\d{4,6}$/);

  assert.notEqual(primero.confirmation.code, segundo.confirmation.code);

  assert.equal(Number(primero.confirmation.code.slice(2)), ultimo + 1);

  assert.equal(Number(segundo.confirmation.code.slice(2)), ultimo + 2);
});

// 7. Notificación simulada.
test("GV-80: registra una notificación simulada por confirmación", (t) => {
  const db = prepararBase(t);

  const resultado = crearVueloPrueba(db);

  const notificaciones = db
    .prepare(
      `
      SELECT n.*
      FROM notifications n
      JOIN confirmations c ON c.id = n.confirmation_id
      WHERE c.code = ?
      `,
    )
    .all(resultado.confirmation.code);

  assert.equal(notificaciones.length, 1);

  const notificacion = notificaciones[0];
  assert.ok(notificacion);

  assert.equal(notificacion.channel, "bitacora");

  assert.equal(notificacion.recipient, "operaciones@simulador.test");

  assert.equal(notificacion.status, "simulada");

  assert.equal(notificacion.created_at_utc, resultado.confirmation.created_at_utc);
});

// 8. Auditoría de la creación.
test("GV-80: registra la auditoría con autor, operación y fecha", (t) => {
  const db = prepararBase(t);

  const resultado = crearVueloPrueba(db);

  const eventos = db
    .prepare(
      `
      SELECT *
      FROM audit_log
      WHERE action = 'flight_create'
        AND entity = 'flights'
        AND entity_id = ?
      `,
    )
    .all("AND-901");

  assert.equal(eventos.length, 1);

  const evento = eventos[0];
  assert.ok(evento);

  assert.equal(evento.user_id, obtenerAutorVuelo(db));
  assert.equal(evento.result, "exito");
  assert.equal(evento.reason, null);

  assert.equal(evento.created_at_utc, resultado.confirmation.created_at_utc);

  assert.match(String(evento.created_at_utc), /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/);
});

// 9. Rollback ante un fallo de notificación.
test("GV-80: revierte toda la creación si falla la notificación", (t) => {
  const db = prepararBase(t);

  const antes = capturarPersistencia(db);

  db.exec(`
    CREATE TRIGGER prueba_fallo_notificacion
    BEFORE INSERT ON notifications
    BEGIN
      SELECT RAISE(ABORT, 'Fallo simulado de notificación');
    END;
  `);

  assert.throws(() => crearVueloPrueba(db), /Fallo simulado de notificación/);

  assert.deepEqual(capturarPersistencia(db), antes);

  assert.equal(existeOperacion(db, "AND-901"), false);

  // Verificar que la conexión sigue siendo utilizable.
  db.exec("DROP TRIGGER prueba_fallo_notificacion");

  const resultado = crearVueloPrueba(db);

  assert.equal(resultado.flight.operation_id, "AND-901");
  assert.equal(existeOperacion(db, "AND-901"), true);
});

// 10. Rollback ante un fallo de auditoría.
test("GV-80: revierte toda la creación si falla la auditoría", (t) => {
  const db = prepararBase(t);

  const antes = capturarPersistencia(db);

  db.exec(`
    CREATE TRIGGER prueba_fallo_auditoria_vuelo
    BEFORE INSERT ON audit_log
    WHEN NEW.action = 'flight_create'
    BEGIN
      SELECT RAISE(ABORT, 'Fallo simulado de auditoría');
    END;
  `);

  assert.throws(() => crearVueloPrueba(db), /Fallo simulado de auditoría/);

  assert.deepEqual(capturarPersistencia(db), antes);

  assert.equal(existeOperacion(db, "AND-901"), false);

  // Verificar que la operación puede repetirse correctamente.
  db.exec("DROP TRIGGER prueba_fallo_auditoria_vuelo");

  const resultado = crearVueloPrueba(db);

  assert.equal(resultado.flight.operation_id, "AND-901");
  assert.equal(existeOperacion(db, "AND-901"), true);
});

// 11. Rollback ante un fallo de confirmación.
test("GV-80: revierte toda la creación si falla la confirmación", (t) => {
  const db = prepararBase(t);

  const antes = capturarPersistencia(db);

  db.exec(`
    CREATE TRIGGER prueba_fallo_confirmacion
    BEFORE INSERT ON confirmations
    BEGIN
      SELECT RAISE(ABORT, 'Fallo simulado de confirmación');
    END;
  `);

  assert.throws(() => crearVueloPrueba(db), /Fallo simulado de confirmación/);

  assert.deepEqual(capturarPersistencia(db), antes);

  assert.equal(existeOperacion(db, "AND-901"), false);

  // Verificar que la operación puede repetirse correctamente.
  db.exec("DROP TRIGGER prueba_fallo_confirmacion");

  const resultado = crearVueloPrueba(db);

  assert.equal(resultado.flight.operation_id, "AND-901");
  assert.equal(resultado.flight.revision, 1);
  assert.equal(existeOperacion(db, "AND-901"), true);
});

// 10. Identificadores de operación duplicados (GV-81).

// 1. Rechazar un identificador existente en la semilla.
test("GV-81: rechaza un identificador existente sin modificar registros", (t) => {
  const db = prepararBase(t);

  const antes = capturarPersistencia(db);

  assert.throws(
    () =>
      crearVueloPrueba(db, {
        operation_id: "AND-101",
      }),
    (error: unknown) => {
      assert.ok(error instanceof ErrorOperacionDuplicada);

      assert.equal(error.statusCode, 409);
      assert.equal(error.code, "duplicate_operation");

      assert.equal(error.message, "Ya existe una operación con el identificador AND-101");

      assert.deepEqual(error.errors, [
        {
          field: "operation_id",
          message: "Ya está registrado",
        },
      ]);

      return true;
    },
  );

  assert.deepEqual(capturarPersistencia(db), antes);
});

// 2. Rechazar un identificador perteneciente a un vuelo cancelado.
test("GV-81: rechaza identificadores de vuelos cancelados", (t) => {
  const db = prepararBase(t);

  const vuelo = obtenerVueloGuardado(db, "AND-109");

  assert.equal(vuelo.status, "Cancelado");

  const antes = capturarPersistencia(db);

  assert.throws(
    () =>
      crearVueloPrueba(db, {
        operation_id: "AND-109",
      }),
    ErrorOperacionDuplicada,
  );

  assert.deepEqual(capturarPersistencia(db), antes);
});

// 3. Rechazar una segunda creación con el mismo identificador.
test("GV-81: no permite crear dos vuelos con el mismo identificador", (t) => {
  const db = prepararBase(t);

  const primero = crearVueloPrueba(db);

  const antes = capturarPersistencia(db);

  assert.throws(() => crearVueloPrueba(db), ErrorOperacionDuplicada);

  assert.deepEqual(capturarPersistencia(db), antes);

  const cantidad = db
    .prepare(
      `
      SELECT COUNT(*) AS total
      FROM flights
      WHERE operation_id = ?
    `,
    )
    .get(primero.flight.operation_id);

  assert.equal(cantidad?.total, 1);
});

// 4. Rechazar duplicados aunque cambien la ruta y los horarios.
test("GV-81: rechaza duplicados con distinta ruta y horarios", (t) => {
  const db = prepararBase(t);

  crearVueloPrueba(db);

  const antes = capturarPersistencia(db);

  assert.throws(
    () =>
      crearVueloPrueba(db, {
        origin_code: "SCLC",
        destination_code: "SCTB",
        departure_utc: "2027-07-12T15:00:00Z",
        arrival_utc: "2027-07-12T16:00:00Z",
      }),
    ErrorOperacionDuplicada,
  );

  assert.deepEqual(capturarPersistencia(db), antes);
});

// 5. Verificar que un rechazo no impide nuevas operaciones.
test("GV-81: permite crear otro vuelo después de rechazar un duplicado", (t) => {
  const db = prepararBase(t);

  crearVueloPrueba(db);

  assert.throws(() => crearVueloPrueba(db), ErrorOperacionDuplicada);

  const segundo = crearVueloPrueba(db, {
    operation_id: "AND-902",
  });

  assert.equal(segundo.flight.operation_id, "AND-902");
  assert.equal(segundo.flight.revision, 1);

  assert.equal(existeOperacion(db, "AND-901"), true);
  assert.equal(existeOperacion(db, "AND-902"), true);
});

// 6. No confundir otros errores de SQLite con un duplicado.
test("GV-81: conserva los errores de SQLite que no son duplicados de vuelos", (t) => {
  const db = prepararBase(t);

  const antes = capturarPersistencia(db);

  db.exec(`
    CREATE TRIGGER prueba_error_no_duplicado
    BEFORE INSERT ON confirmations
    BEGIN
      SELECT RAISE(
        ABORT,
        'UNIQUE constraint failed: flights.operation_id'
      );
    END;
  `);

  assert.throws(
    () => crearVueloPrueba(db),
    (error: unknown) => {
      assert.ok(error instanceof Error);

      assert.equal(error instanceof ErrorOperacionDuplicada, false);

      assert.match(error.message, /UNIQUE constraint failed: flights.operation_id/);

      return true;
    },
  );

  assert.deepEqual(capturarPersistencia(db), antes);

  db.exec("DROP TRIGGER prueba_error_no_duplicado");

  const resultado = crearVueloPrueba(db);

  assert.equal(resultado.flight.operation_id, "AND-901");
});
