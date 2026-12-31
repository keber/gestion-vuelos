import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { test, type TestContext } from "node:test";
import type { Vuelo } from "../src/vuelos/consulta.ts";

import type { FastifyInstance } from "fastify";

import { crearApp } from "../src/app.ts";
import { abrirBase } from "../src/db/base.ts";

// 1. Configuración y datos de prueba.

const CLAVE_ADMIN = "Clave-De-Prueba-1";

const VUELO_BASE = {
  operation_id: "AND-904",
  airline_code: "AND",
  origin_code: "SCLC",
  destination_code: "SCTB",
  departure_utc: "2027-03-15T13:00:00Z",
  arrival_utc: "2027-03-15T14:00:00Z",
};

const SIN_SESION = {
  code: "unauthenticated",
  message: "Inicia sesión para continuar",
};

const SIN_PERMISOS = {
  code: "forbidden",
  message: "No tienes permiso para esta operación",
};

// 2. Preparación de un entorno aislado.

async function prepararEntorno(t: TestContext) {
  const carpeta = fs.mkdtempSync(path.join(os.tmpdir(), "gv-creacion-"));

  const db = abrirBase(path.join(carpeta, "base.sqlite"), CLAVE_ADMIN);

  const app = await crearApp(
    {
      entorno: "dev",
      version: "test",
      candidato: null,
      commit: "test",
      carpetaWeb: undefined,
    },
    db,
  );

  t.after(async () => {
    try {
      await app.close();
    } finally {
      db.close();

      fs.rmSync(carpeta, {
        recursive: true,
        force: true,
      });
    }
  });

  return { app, db };
}

// 3. Funciones auxiliares de autenticación.

async function iniciarSesionPrueba(
  app: FastifyInstance,
  username = "admin.qa",
  password = CLAVE_ADMIN,
): Promise<string> {
  const respuesta = await app.inject({
    method: "POST",
    url: "/api/auth/login",
    payload: { username, password },
  });

  assert.equal(respuesta.statusCode, 200, respuesta.body);

  const datos = respuesta.json();

  assert.match(datos.token, /^[a-f0-9]{64}$/);

  return datos.token;
}

async function prepararAdministrador(t: TestContext) {
  const entorno = await prepararEntorno(t);

  const token = await iniciarSesionPrueba(entorno.app);

  return { ...entorno, token };
}

// 4. Funciones auxiliares para peticiones HTTP.

function enviarVuelo(app: FastifyInstance, token: string, datos: Record<string, unknown>) {
  return app.inject({
    method: "POST",
    url: "/api/vuelos",
    headers: {
      authorization: `Bearer ${token}`,
    },
    payload: datos,
  });
}

function consultarVuelo(app: FastifyInstance, token: string, identificador: string) {
  return app.inject({
    method: "GET",
    url: `/api/vuelos/${identificador}`,
    headers: {
      authorization: `Bearer ${token}`,
    },
  });
}

// 5. Captura de persistencia para comprobar rechazos.

function capturarPersistencia(db: DatabaseSync) {
  return {
    vuelos: db.prepare("SELECT * FROM flights ORDER BY id").all(),

    historial: db.prepare("SELECT * FROM flight_history ORDER BY id").all(),

    confirmaciones: db.prepare("SELECT * FROM confirmations ORDER BY id").all(),

    notificaciones: db.prepare("SELECT * FROM notifications ORDER BY id").all(),

    auditoria: db.prepare("SELECT * FROM audit_log ORDER BY id").all(),
  };
}

function contarVuelos(db: DatabaseSync, identificador: string): number {
  const resultado = db
    .prepare(
      `
      SELECT COUNT(*) AS total
      FROM flights
      WHERE operation_id = ?
    `,
    )
    .get(identificador);

  return Number(resultado?.total);
}

// 6. Creación exitosa de vuelos.

// CP-001: Programar un vuelo con aeronave.

test("CP-001: crea y consulta un vuelo con aeronave", async (t) => {
  const { app, db, token } = await prepararAdministrador(t);

  const datos = {
    ...VUELO_BASE,
    operation_id: "AND-901",
    origin_code: "SCTB",
    destination_code: "SCSN",
    departure_utc: "2027-03-15T13:00:00Z",
    arrival_utc: "2027-03-15T13:40:00Z",
    aircraft_type_id: 1,
  };

  const respuesta = await enviarVuelo(app, token, datos);

  assert.equal(respuesta.statusCode, 201, respuesta.body);
  assert.equal(respuesta.headers["cache-control"], "no-store");

  const cuerpo = respuesta.json();

  assert.deepEqual(Object.keys(cuerpo).sort(), ["confirmation", "flight"]);

  assert.equal(cuerpo.flight.operation_id, "AND-901");
  assert.equal(cuerpo.flight.airline.code, "AND");
  assert.equal(cuerpo.flight.origin.code, "SCTB");
  assert.equal(cuerpo.flight.destination.code, "SCSN");

  assert.deepEqual(cuerpo.flight.aircraft_type, {
    id: 1,
    model: "Cessna 208B",
  });

  assert.equal(cuerpo.flight.status, "Programado");
  assert.equal(cuerpo.flight.revision, 1);

  assert.equal(cuerpo.flight.departure_utc, datos.departure_utc);

  assert.equal(cuerpo.flight.arrival_utc, datos.arrival_utc);

  assert.equal(cuerpo.flight.origin.timezone, "America/Santiago");

  assert.equal(cuerpo.flight.destination.timezone, "America/Santiago");

  assert.match(cuerpo.flight.updated_at_utc, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/);

  assert.match(cuerpo.confirmation.code, /^C-\d{4,6}$/);

  assert.equal(cuerpo.confirmation.operation_id, "AND-901");

  assert.equal(cuerpo.confirmation.action, "creacion");

  assert.equal(cuerpo.confirmation.created_at_utc, cuerpo.flight.updated_at_utc);

  const consulta = await consultarVuelo(app, token, "AND-901");

  assert.equal(consulta.statusCode, 200, consulta.body);

  assert.deepEqual(consulta.json(), cuerpo.flight);

  assert.equal(contarVuelos(db, "AND-901"), 1);
});

// CP-002: Programar un vuelo sin aeronave.

test("CP-002: permite crear un vuelo con aeronave nula", async (t) => {
  const { app, db, token } = await prepararAdministrador(t);

  const datos = {
    ...VUELO_BASE,
    operation_id: "AND-902",
    origin_code: "SCTB",
    destination_code: "SCSN",
    departure_utc: "2027-03-15T14:00:00Z",
    arrival_utc: "2027-03-15T14:40:00Z",
    aircraft_type_id: null,
  };

  const respuesta = await enviarVuelo(app, token, datos);

  assert.equal(respuesta.statusCode, 201, respuesta.body);
  assert.equal(respuesta.json().flight.aircraft_type, null);

  const consulta = await consultarVuelo(app, token, "AND-902");

  assert.equal(consulta.statusCode, 200, consulta.body);
  assert.equal(consulta.json().aircraft_type, null);

  assert.equal(contarVuelos(db, "AND-902"), 1);
});

test("CP-002: permite omitir el modelo de aeronave", async (t) => {
  const { app, db, token } = await prepararAdministrador(t);

  const datos = {
    ...VUELO_BASE,
    operation_id: "AND-902",
    origin_code: "SCTB",
    destination_code: "SCSN",
    departure_utc: "2027-03-15T14:00:00Z",
    arrival_utc: "2027-03-15T14:40:00Z",
  };

  const respuesta = await enviarVuelo(app, token, datos);

  assert.equal(respuesta.statusCode, 201, respuesta.body);
  assert.equal(respuesta.json().flight.aircraft_type, null);

  const consulta = await consultarVuelo(app, token, "AND-902");

  assert.equal(consulta.statusCode, 200, consulta.body);
  assert.equal(consulta.json().aircraft_type, null);

  assert.equal(contarVuelos(db, "AND-902"), 1);
});

// CP-003: Normalizar el identificador.

test("CP-003: normaliza el identificador y permite consultarlo", async (t) => {
  const { app, db, token } = await prepararAdministrador(t);

  const datos = {
    ...VUELO_BASE,
    operation_id: " and-903 ",
  };

  const respuesta = await enviarVuelo(app, token, datos);

  assert.equal(respuesta.statusCode, 201, respuesta.body);

  assert.equal(respuesta.json().flight.operation_id, "AND-903");

  const consulta = await consultarVuelo(app, token, "AND-903");

  assert.equal(consulta.statusCode, 200, consulta.body);

  assert.equal(consulta.json().operation_id, "AND-903");

  const listado = await app.inject({
    method: "GET",
    url: "/api/vuelos",
    headers: {
      authorization: `Bearer ${token}`,
    },
  });

  assert.equal(listado.statusCode, 200, listado.body);

  const coincidencias = listado
    .json()
    .items.filter((vuelo: { operation_id: string }) => vuelo.operation_id === "AND-903");

  assert.equal(coincidencias.length, 1);
  assert.equal(contarVuelos(db, "AND-903"), 1);
});

// 7. Función auxiliar para comprobar rechazos de validación.

async function comprobarErrorValidacion(
  app: FastifyInstance,
  db: DatabaseSync,
  token: string,
  datos: Record<string, unknown>,
  campo: string,
  mensaje: string,
): Promise<void> {
  const antes = capturarPersistencia(db);

  const respuesta = await enviarVuelo(app, token, datos);

  assert.equal(respuesta.statusCode, 400, respuesta.body);

  assert.equal(respuesta.headers["cache-control"], "no-store");

  assert.deepEqual(respuesta.json(), {
    code: "validation_error",
    message: "Hay campos con errores",
    errors: [
      {
        field: campo,
        message: mensaje,
      },
    ],
  });

  assert.deepEqual(
    capturarPersistencia(db),
    antes,
    "Una petición inválida no debe modificar la persistencia",
  );
}

// 8. Validaciones negativas y catálogos.

// CP-004: Campos obligatorios ausentes o vacíos.

test("CP-004: rechaza cada campo obligatorio ausente o vacío", async (t) => {
  const { app, db, token } = await prepararAdministrador(t);

  const campos = [
    "operation_id",
    "airline_code",
    "origin_code",
    "destination_code",
    "departure_utc",
    "arrival_utc",
  ];

  for (const campo of campos) {
    const ausente: Record<string, unknown> = {
      ...VUELO_BASE,
    };

    delete ausente[campo];

    await comprobarErrorValidacion(app, db, token, ausente, campo, "Es obligatorio");

    await comprobarErrorValidacion(
      app,
      db,
      token,
      {
        ...VUELO_BASE,
        [campo]: "",
      },
      campo,
      "Es obligatorio",
    );
  }
});

test("CP-004: rechaza un objeto vacío con los seis campos obligatorios", async (t) => {
  const { app, db, token } = await prepararAdministrador(t);

  const antes = capturarPersistencia(db);

  const respuesta = await enviarVuelo(app, token, {});

  assert.equal(respuesta.statusCode, 400, respuesta.body);

  const cuerpo = respuesta.json();

  assert.equal(cuerpo.code, "validation_error");
  assert.equal(cuerpo.message, "Hay campos con errores");
  assert.equal(cuerpo.errors.length, 6);

  const campos = [
    "operation_id",
    "airline_code",
    "origin_code",
    "destination_code",
    "departure_utc",
    "arrival_utc",
  ];

  for (const campo of campos) {
    assert.ok(
      cuerpo.errors.some(
        (error: { field: string; message: string }) =>
          error.field === campo && error.message === "Es obligatorio",
      ),
      `Falta el error obligatorio de ${campo}`,
    );
  }

  assert.deepEqual(capturarPersistencia(db), antes);
});

// CP-005: Origen igual al destino.

test("CP-005: rechaza origen y destino iguales", async (t) => {
  const { app, db, token } = await prepararAdministrador(t);

  for (const codigo of ["SCTB", "SCLC"]) {
    await comprobarErrorValidacion(
      app,
      db,
      token,
      {
        ...VUELO_BASE,
        origin_code: codigo,
        destination_code: codigo,
      },
      "destination_code",
      "Debe ser distinto del origen",
    );
  }
});

// CP-006: Catálogos inexistentes.

test("CP-006: rechaza registros inexistentes en los catálogos", async (t) => {
  const { app, db, token } = await prepararAdministrador(t);

  await comprobarErrorValidacion(
    app,
    db,
    token,
    {
      ...VUELO_BASE,
      origin_code: "SCTB",
      destination_code: "SCXX",
    },
    "destination_code",
    "El aeródromo SCXX no existe",
  );

  await comprobarErrorValidacion(
    app,
    db,
    token,
    {
      ...VUELO_BASE,
      origin_code: "SCXX",
    },
    "origin_code",
    "El aeródromo SCXX no existe",
  );

  await comprobarErrorValidacion(
    app,
    db,
    token,
    {
      ...VUELO_BASE,
      operation_id: "ZZZ-904",
      airline_code: "ZZZ",
    },
    "airline_code",
    "La aerolínea ZZZ no existe",
  );

  await comprobarErrorValidacion(
    app,
    db,
    token,
    {
      ...VUELO_BASE,
      aircraft_type_id: 999,
    },
    "aircraft_type_id",
    "El modelo de aeronave no existe",
  );
});

// CP-007: Catálogos inactivos.

test("CP-007: rechaza registros inactivos de los catálogos", async (t) => {
  const { app, db, token } = await prepararAdministrador(t);

  // Aerolínea ficticia exclusiva de esta base temporal.
  db.exec(`
    INSERT INTO airlines (code, name, active)
    VALUES ('QAX', 'Aerolínea ficticia QA', 0)
  `);

  await comprobarErrorValidacion(
    app,
    db,
    token,
    {
      ...VUELO_BASE,
      origin_code: "SCTB",
      destination_code: "SCF9",
    },
    "destination_code",
    "El aeródromo SCF9 está inactivo",
  );

  await comprobarErrorValidacion(
    app,
    db,
    token,
    {
      ...VUELO_BASE,
      origin_code: "SCF9",
      destination_code: "SCTB",
    },
    "origin_code",
    "El aeródromo SCF9 está inactivo",
  );

  const aeronave = db
    .prepare(
      `
      SELECT id
      FROM aircraft_types
      WHERE model = ? AND active = 0
    `,
    )
    .get("Antonov An-2");

  assert.ok(aeronave);

  await comprobarErrorValidacion(
    app,
    db,
    token,
    {
      ...VUELO_BASE,
      aircraft_type_id: Number(aeronave.id),
    },
    "aircraft_type_id",
    "El modelo de aeronave está inactivo",
  );

  await comprobarErrorValidacion(
    app,
    db,
    token,
    {
      ...VUELO_BASE,
      operation_id: "QAX-904",
      airline_code: "QAX",
    },
    "airline_code",
    "La aerolínea QAX está inactiva",
  );
});

// CP-008: Rutas no permitidas.

test("CP-008: rechaza rutas sin SCTB ni SCLC", async (t) => {
  const { app, db, token } = await prepararAdministrador(t);

  const rutas = [
    ["SCSN", "SCVM"],
    ["SCVM", "SCSN"],
  ];

  for (const [origen, destino] of rutas) {
    await comprobarErrorValidacion(
      app,
      db,
      token,
      {
        ...VUELO_BASE,
        origin_code: origen,
        destination_code: destino,
      },
      "destination_code",
      "La ruta debe incluir SCTB o SCLC",
    );
  }
});

// CP-009: Formato inválido del identificador.

test("CP-009: rechaza identificadores con formato inválido", async (t) => {
  const { app, db, token } = await prepararAdministrador(t);

  const identificadores = [
    "AND-90",
    "AND-9040",
    "AN-904",
    "ANDE-904",
    "AND904",
    "AND 904",
    "AND-9A4",
  ];

  for (const identificador of identificadores) {
    await comprobarErrorValidacion(
      app,
      db,
      token,
      {
        ...VUELO_BASE,
        operation_id: identificador,
      },
      "operation_id",
      "Debe tener tres letras, guion y tres dígitos, como AND-104",
    );
  }
});

// CP-010: Prefijo distinto de la aerolínea.

test("CP-010: rechaza un prefijo distinto de la aerolínea", async (t) => {
  const { app, db, token } = await prepararAdministrador(t);

  await comprobarErrorValidacion(
    app,
    db,
    token,
    {
      ...VUELO_BASE,
      operation_id: "PSU-104",
      airline_code: "AND",
    },
    "operation_id",
    "Debe comenzar con el código de la aerolínea: AND",
  );
});

// 9. Conservación de horarios UTC y rutas permitidas.

// CP-013, CP-014 y CP-015: Conservación de horarios UTC.

test("CP-013: conserva los horarios UTC de verano", async (t) => {
  const { app, token } = await prepararAdministrador(t);

  const datos = {
    ...VUELO_BASE,
    operation_id: "AND-913",
    departure_utc: "2027-03-15T18:00:00Z",
    arrival_utc: "2027-03-15T18:25:00Z",
  };

  const respuesta = await enviarVuelo(app, token, datos);

  assert.equal(respuesta.statusCode, 201, respuesta.body);
  assert.equal(respuesta.json().flight.departure_utc, datos.departure_utc);
  assert.equal(respuesta.json().flight.arrival_utc, datos.arrival_utc);

  const consulta = await consultarVuelo(app, token, "AND-913");

  assert.equal(consulta.statusCode, 200, consulta.body);
  assert.equal(consulta.json().departure_utc, datos.departure_utc);
  assert.equal(consulta.json().arrival_utc, datos.arrival_utc);
});

test("CP-014: conserva la fecha UTC aunque corresponda al día local anterior", async (t) => {
  const { app, token } = await prepararAdministrador(t);

  const datos = {
    ...VUELO_BASE,
    operation_id: "AND-914",
    departure_utc: "2027-03-16T01:30:00Z",
    arrival_utc: "2027-03-16T01:55:00Z",
  };

  const respuesta = await enviarVuelo(app, token, datos);

  assert.equal(respuesta.statusCode, 201, respuesta.body);
  assert.equal(respuesta.json().flight.departure_utc, datos.departure_utc);
  assert.equal(respuesta.json().flight.arrival_utc, datos.arrival_utc);

  const consulta = await consultarVuelo(app, token, "AND-914");

  assert.equal(consulta.statusCode, 200, consulta.body);
  assert.equal(consulta.json().departure_utc, datos.departure_utc);
  assert.equal(consulta.json().arrival_utc, datos.arrival_utc);
});

test("CP-015: conserva los horarios UTC de invierno", async (t) => {
  const { app, token } = await prepararAdministrador(t);

  const datos = {
    ...VUELO_BASE,
    operation_id: "AND-915",
    departure_utc: "2027-07-12T19:00:00Z",
    arrival_utc: "2027-07-12T19:25:00Z",
  };

  const respuesta = await enviarVuelo(app, token, datos);

  assert.equal(respuesta.statusCode, 201, respuesta.body);
  assert.equal(respuesta.json().flight.departure_utc, datos.departure_utc);
  assert.equal(respuesta.json().flight.arrival_utc, datos.arrival_utc);

  const consulta = await consultarVuelo(app, token, "AND-915");

  assert.equal(consulta.statusCode, 200, consulta.body);
  assert.equal(consulta.json().departure_utc, datos.departure_utc);
  assert.equal(consulta.json().arrival_utc, datos.arrival_utc);
});

// CP-016: Las diez rutas permitidas.

test("CP-016: permite crear vuelos en las diez rutas autorizadas", async (t) => {
  const { app, db, token } = await prepararAdministrador(t);

  const rutas = [
    ["SCTB", "SCLC"],
    ["SCLC", "SCTB"],
    ["SCTB", "SCSN"],
    ["SCSN", "SCTB"],
    ["SCTB", "SCVM"],
    ["SCVM", "SCTB"],
    ["SCLC", "SCSN"],
    ["SCSN", "SCLC"],
    ["SCLC", "SCVM"],
    ["SCVM", "SCLC"],
  ] as const;

  const antes = capturarPersistencia(db);

  for (const [indice, ruta] of rutas.entries()) {
    const [origen, destino] = ruta;

    const identificador = `AND-${916 + indice}`;

    const respuesta = await enviarVuelo(app, token, {
      ...VUELO_BASE,
      operation_id: identificador,
      origin_code: origen,
      destination_code: destino,
    });

    assert.equal(respuesta.statusCode, 201, respuesta.body);

    const vuelo = respuesta.json().flight;

    assert.equal(vuelo.operation_id, identificador);
    assert.equal(vuelo.origin.code, origen);
    assert.equal(vuelo.destination.code, destino);
    assert.equal(vuelo.status, "Programado");
    assert.equal(vuelo.revision, 1);

    assert.equal(contarVuelos(db, identificador), 1);
  }

  const despues = capturarPersistencia(db);

  assert.equal(despues.vuelos.length, antes.vuelos.length + 10);
  assert.equal(despues.historial.length, antes.historial.length + 10);
  assert.equal(despues.confirmaciones.length, antes.confirmaciones.length + 10);
  assert.equal(despues.notificaciones.length, antes.notificaciones.length + 10);
  assert.equal(despues.auditoria.length, antes.auditoria.length + 10);
});

// 10. Límites de horarios y zonas horarias.

// CP-017: La llegada debe ser posterior a la salida.

test("CP-017: exige que la llegada sea posterior a la salida", async (t) => {
  const { app, db, token } = await prepararAdministrador(t);

  const datos = {
    ...VUELO_BASE,
    operation_id: "AND-926",
    departure_utc: "2027-03-15T13:00:00Z",
  };

  for (const llegada of ["2027-03-15T12:59:59Z", "2027-03-15T13:00:00Z"]) {
    await comprobarErrorValidacion(
      app,
      db,
      token,
      {
        ...datos,
        arrival_utc: llegada,
      },
      "arrival_utc",
      "Debe ser posterior a la salida",
    );
  }

  assert.equal(contarVuelos(db, "AND-926"), 0);

  const respuesta = await enviarVuelo(app, token, {
    ...datos,
    arrival_utc: "2027-03-15T13:00:01Z",
  });

  assert.equal(respuesta.statusCode, 201, respuesta.body);

  assert.equal(respuesta.json().flight.arrival_utc, "2027-03-15T13:00:01Z");

  assert.equal(contarVuelos(db, "AND-926"), 1);
});

// CP-019: Formatos UTC inválidos.

test("CP-019: rechaza horarios inválidos o que no están en UTC", async (t) => {
  const { app, db, token } = await prepararAdministrador(t);

  const horariosInvalidos = [
    "2027-03-15T13:00:00",
    "2027-03-15T10:00:00-03:00",
    "2027-03-15T13:00Z",
    "15/03/2027 13:00",
    "2027-02-30T13:00:00Z",
  ];

  const mensaje = "Debe estar en UTC, con el formato AAAA-MM-DDThh:mm:ssZ";

  for (const horario of horariosInvalidos) {
    await comprobarErrorValidacion(
      app,
      db,
      token,
      {
        ...VUELO_BASE,
        departure_utc: horario,
      },
      "departure_utc",
      mensaje,
    );
  }

  await comprobarErrorValidacion(
    app,
    db,
    token,
    {
      ...VUELO_BASE,
      arrival_utc: "2027-03-15T13:00:00",
    },
    "arrival_utc",
    mensaje,
  );
});

// CP-025: Zonas horarias diferentes.

test("CP-025: conserva la zona horaria de cada aeródromo", async (t) => {
  const { app, db, token } = await prepararAdministrador(t);

  // Aeródromo ficticio exclusivo de esta base temporal.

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

  const casos = [
    {
      datos: {
        ...VUELO_BASE,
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
        ...VUELO_BASE,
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
    const respuesta = await enviarVuelo(app, token, caso.datos);

    assert.equal(respuesta.statusCode, 201, respuesta.body);

    const vuelo = respuesta.json().flight;

    assert.equal(vuelo.origin.timezone, caso.zonaOrigen);
    assert.equal(vuelo.destination.timezone, caso.zonaDestino);

    assert.equal(vuelo.departure_utc, caso.datos.departure_utc);

    assert.equal(vuelo.arrival_utc, caso.datos.arrival_utc);

    const consulta = await consultarVuelo(app, token, caso.datos.operation_id);

    assert.equal(consulta.statusCode, 200, consulta.body);
    assert.deepEqual(consulta.json(), vuelo);

    assert.equal(contarVuelos(db, caso.datos.operation_id), 1);
  }
});

// 11. Autenticación y autorización.

// CP-020: Solo los administradores pueden crear vuelos.

test("CP-020: rechaza la creación de vuelos sin sesión", async (t) => {
  const { app, db } = await prepararEntorno(t);

  const antes = capturarPersistencia(db);

  const respuesta = await app.inject({
    method: "POST",
    url: "/api/vuelos",
    payload: {
      ...VUELO_BASE,
      operation_id: "AND-927",
    },
  });

  assert.equal(respuesta.statusCode, 401, respuesta.body);
  assert.deepEqual(respuesta.json(), SIN_SESION);

  assert.deepEqual(capturarPersistencia(db), antes);
  assert.equal(contarVuelos(db, "AND-927"), 0);
});

test("CP-020: rechaza tokens inválidos antes de validar los datos", async (t) => {
  const { app, db } = await prepararEntorno(t);

  const antes = capturarPersistencia(db);

  for (const token of ["token-invalido", "0".repeat(64)]) {
    const respuesta = await enviarVuelo(app, token, {});

    assert.equal(respuesta.statusCode, 401, respuesta.body);
    assert.deepEqual(respuesta.json(), SIN_SESION);
  }

  assert.deepEqual(capturarPersistencia(db), antes);
});

test("CP-020: rechaza y audita los intentos de creación de un usuario Consulta", async (t) => {
  const { app, db, token } = await prepararAdministrador(t);

  // Configurar una contraseña conocida únicamente
  // para el usuario Consulta de esta base temporal.
  db.exec(`
    UPDATE users
    SET password_hash = (
      SELECT password_hash
      FROM users
      WHERE username = 'admin.qa'
    )
    WHERE username = 'consulta.uno'
  `);

  const tokenConsulta = await iniciarSesionPrueba(app, "consulta.uno", CLAVE_ADMIN);

  const usuarioConsulta = db
    .prepare(
      `
      SELECT id, role
      FROM users
      WHERE username = ?
    `,
    )
    .get("consulta.uno");

  assert.ok(usuarioConsulta);
  assert.equal(usuarioConsulta.role, "consulta");

  const antes = capturarPersistencia(db);

  const intentos = [
    {
      ...VUELO_BASE,
      operation_id: "AND-927",
    },
    {},
  ];

  for (const datos of intentos) {
    const respuesta = await enviarVuelo(app, tokenConsulta, datos);

    assert.equal(respuesta.statusCode, 403, respuesta.body);
    assert.deepEqual(respuesta.json(), SIN_PERMISOS);
  }

  const despues = capturarPersistencia(db);

  // Los intentos no deben crear registros operacionales.
  assert.deepEqual(despues.vuelos, antes.vuelos);
  assert.deepEqual(despues.historial, antes.historial);
  assert.deepEqual(despues.confirmaciones, antes.confirmaciones);
  assert.deepEqual(despues.notificaciones, antes.notificaciones);

  // Debe existir un evento de auditoría por cada rechazo.
  assert.equal(despues.auditoria.length, antes.auditoria.length + 2);

  assert.deepEqual(despues.auditoria.slice(0, antes.auditoria.length), antes.auditoria);

  const eventos = despues.auditoria.slice(antes.auditoria.length);

  for (const evento of eventos) {
    assert.equal(evento.user_id, usuarioConsulta.id);

    assert.equal(evento.action, "flight_create");
    assert.equal(evento.entity, "flights");
    assert.equal(evento.entity_id, null);
    assert.equal(evento.result, "rechazo");
    assert.equal(evento.reason, "Permisos insuficientes.");

    assert.match(String(evento.created_at_utc), /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/);
  }

  const consulta = await consultarVuelo(app, token, "AND-927");

  assert.equal(consulta.statusCode, 404, consulta.body);
  assert.equal(contarVuelos(db, "AND-927"), 0);
});

// 12. Campos no permitidos por el contrato.

// CP-021: El cliente no puede establecer el estado inicial.

test("CP-021: rechaza estados iniciales y campos adicionales", async (t) => {
  const { app, db, token } = await prepararAdministrador(t);

  const casos = [
    {
      datos: {
        ...VUELO_BASE,
        status: "Aterrizado",
      },
      campo: "status",
    },
    {
      datos: {
        ...VUELO_BASE,
        status: "Programado",
      },
      campo: "status",
    },
    {
      datos: {
        ...VUELO_BASE,
        campo_desconocido: "prueba",
      },
      campo: "campo_desconocido",
    },
    {
      datos: {
        ...VUELO_BASE,
        revision: 1,
      },
      campo: "revision",
    },
  ];

  for (const caso of casos) {
    const antes = capturarPersistencia(db);

    const respuesta = await enviarVuelo(app, token, caso.datos);

    assert.equal(respuesta.statusCode, 400, respuesta.body);

    const cuerpo = respuesta.json();

    assert.equal(cuerpo.code, "validation_error");
    assert.equal(cuerpo.message, "Hay campos con errores");
    assert.equal(cuerpo.errors.length, 1);

    assert.ok(cuerpo.errors.some((error: { field: string }) => error.field === caso.campo));

    assert.deepEqual(capturarPersistencia(db), antes);
  }
});

// 13. Identificadores duplicados y normalización.

async function comprobarDuplicado(
  app: FastifyInstance,
  db: DatabaseSync,
  token: string,
  datos: Record<string, unknown>,
  identificador: string,
): Promise<void> {
  const antes = capturarPersistencia(db);

  const respuesta = await enviarVuelo(app, token, datos);

  assert.equal(respuesta.statusCode, 409, respuesta.body);

  assert.equal(respuesta.headers["cache-control"], "no-store");

  assert.deepEqual(respuesta.json(), {
    code: "duplicate_operation",
    message: `Ya existe una operación con el identificador ${identificador}`,
    errors: [
      {
        field: "operation_id",
        message: "Ya está registrado",
      },
    ],
  });

  assert.deepEqual(
    capturarPersistencia(db),
    antes,
    "Un duplicado no debe modificar la persistencia",
  );

  assert.equal(contarVuelos(db, identificador), 1);
}

// CP-011: Crear dos vuelos con el mismo identificador.

test("CP-011: rechaza la segunda creación de un mismo identificador", async (t) => {
  const { app, db, token } = await prepararAdministrador(t);

  const datos = {
    ...VUELO_BASE,
    operation_id: "AND-905",
  };

  const antes = capturarPersistencia(db);

  const primera = await enviarVuelo(app, token, datos);

  assert.equal(primera.statusCode, 201, primera.body);

  await comprobarDuplicado(app, db, token, datos, "AND-905");

  const despues = capturarPersistencia(db);

  assert.equal(despues.vuelos.length, antes.vuelos.length + 1);
  assert.equal(despues.historial.length, antes.historial.length + 1);
  assert.equal(despues.confirmaciones.length, antes.confirmaciones.length + 1);
  assert.equal(despues.notificaciones.length, antes.notificaciones.length + 1);
  assert.equal(despues.auditoria.length, antes.auditoria.length + 1);
});

// CP-012: Identificadores existentes y cancelados.

test("CP-012: impide reutilizar identificadores de vuelos existentes o cancelados", async (t) => {
  const { app, db, token } = await prepararAdministrador(t);

  const casos = [
    {
      ...VUELO_BASE,
      operation_id: "AND-101",
      departure_utc: "2027-03-16T13:00:00Z",
      arrival_utc: "2027-03-16T14:00:00Z",
    },
    {
      ...VUELO_BASE,
      operation_id: "AND-101",
      origin_code: "SCTB",
      destination_code: "SCSN",
    },
    {
      ...VUELO_BASE,
      operation_id: "AND-109",
      departure_utc: "2027-03-16T15:00:00Z",
      arrival_utc: "2027-03-16T16:00:00Z",
    },
  ];

  for (const datos of casos) {
    const original = await consultarVuelo(app, token, datos.operation_id);

    assert.equal(original.statusCode, 200, original.body);

    await comprobarDuplicado(app, db, token, datos, datos.operation_id);

    const posterior = await consultarVuelo(app, token, datos.operation_id);

    assert.equal(posterior.statusCode, 200, posterior.body);
    assert.deepEqual(posterior.json(), original.json());
  }
});

// CP-018: Normalización antes de comprobar duplicados.

test("CP-018: detecta duplicados aunque cambien las mayúsculas o los espacios", async (t) => {
  const { app, db, token } = await prepararAdministrador(t);

  for (const identificador of [" and-101 ", "and-101", "And-101"]) {
    await comprobarDuplicado(
      app,
      db,
      token,
      {
        ...VUELO_BASE,
        operation_id: identificador,
      },
      "AND-101",
    );
  }
});

// Prueba adicional: prioridad de errores.

test("GV-82: prioriza duplicados sobre errores de catálogo", async (t) => {
  const { app, db, token } = await prepararAdministrador(t);

  const datos = {
    ...VUELO_BASE,
    operation_id: "AND-101",
  };

  await comprobarDuplicado(
    app,
    db,
    token,
    {
      ...datos,
      origin_code: "SCXX",
      destination_code: "SCTB",
    },
    "AND-101",
  );

  await comprobarDuplicado(
    app,
    db,
    token,
    {
      ...datos,
      origin_code: "SCF9",
      destination_code: "SCTB",
    },
    "AND-101",
  );

  await comprobarDuplicado(
    app,
    db,
    token,
    {
      ...datos,
      aircraft_type_id: 999,
    },
    "AND-101",
  );

  // Los campos obligatorios siguen teniendo prioridad.
  await comprobarErrorValidacion(
    app,
    db,
    token,
    {
      ...datos,
      departure_utc: "",
    },
    "departure_utc",
    "Es obligatorio",
  );
});

// 14. Creación mediante peticiones simultáneas.

// CP-022: Cinco peticiones HTTP con el mismo identificador.

test("CP-022: permite una sola creación ante cinco peticiones simultáneas", async (t) => {
  const { app, db, token } = await prepararAdministrador(t);

  const datos = {
    ...VUELO_BASE,
    operation_id: "AND-928",
  };

  const antes = capturarPersistencia(db);

  // Levantar un servidor HTTP real en un puerto disponible.
  const direccion = await app.listen({
    host: "127.0.0.1",
    port: 0,
  });

  const respuestas = await Promise.all(
    Array.from({ length: 5 }, async () => {
      const respuesta = await fetch(`${direccion}/api/vuelos`, {
        method: "POST",
        headers: {
          authorization: `Bearer ${token}`,
          "content-type": "application/json",
        },
        body: JSON.stringify(datos),
      });

      return {
        status: respuesta.status,
        cuerpo: await respuesta.json(),
      };
    }),
  );

  const estados = respuestas.map((respuesta) => respuesta.status).sort((a, b) => a - b);

  assert.deepEqual(estados, [201, 409, 409, 409, 409], JSON.stringify(respuestas));

  const exitosa = respuestas.find((respuesta) => respuesta.status === 201);

  assert.ok(exitosa);

  const cuerpoExitoso = exitosa.cuerpo as {
    flight: Vuelo;
  };

  assert.ok(cuerpoExitoso.flight);
  assert.equal(cuerpoExitoso.flight.operation_id, "AND-928");

  for (const respuesta of respuestas) {
    if (respuesta.status === 409) {
      assert.deepEqual(respuesta.cuerpo, {
        code: "duplicate_operation",
        message: "Ya existe una operación con el identificador AND-928",
        errors: [
          {
            field: "operation_id",
            message: "Ya está registrado",
          },
        ],
      });
    }
  }

  assert.equal(contarVuelos(db, "AND-928"), 1);

  const despues = capturarPersistencia(db);

  assert.equal(despues.vuelos.length, antes.vuelos.length + 1);
  assert.equal(despues.historial.length, antes.historial.length + 1);
  assert.equal(despues.confirmaciones.length, antes.confirmaciones.length + 1);
  assert.equal(despues.notificaciones.length, antes.notificaciones.length + 1);
  assert.equal(despues.auditoria.length, antes.auditoria.length + 1);

  const consulta = await consultarVuelo(app, token, "AND-928");

  assert.equal(consulta.statusCode, 200, consulta.body);
  assert.deepEqual(consulta.json(), cuerpoExitoso.flight);
});

// 15. Atomicidad de la creación desde el endpoint.

for (const tabla of ["confirmations", "notifications", "audit_log"] as const) {
  test(`GV-82: revierte la creación si falla ${tabla}`, async (t) => {
    const { app, db, token } = await prepararAdministrador(t);

    const datos = {
      ...VUELO_BASE,
      operation_id: "AND-930",
    };

    const antes = capturarPersistencia(db);

    // Provocar un fallo controlado exclusivamente
    // dentro de la base temporal de esta prueba.
    db.exec(`
      CREATE TEMP TRIGGER fallo_creacion_qa
      BEFORE INSERT ON ${tabla}
      BEGIN
        SELECT RAISE(ABORT, 'Fallo interno simulado QA');
      END;
    `);

    const respuesta = await enviarVuelo(app, token, datos);

    assert.equal(respuesta.statusCode, 500, respuesta.body);

    assert.equal(respuesta.headers["cache-control"], "no-store");

    assert.deepEqual(respuesta.json(), {
      code: "internal_error",
      message: "No se pudo completar la operación. Inténtalo de nuevo",
    });

    // El error interno no debe exponer detalles de SQLite.
    assert.doesNotMatch(respuesta.body, /SQLITE|constraint|Fallo interno simulado QA/i);

    // Ningún registro debe quedar guardado parcialmente.
    assert.deepEqual(capturarPersistencia(db), antes);

    assert.equal(contarVuelos(db, "AND-930"), 0);

    const consulta = await consultarVuelo(app, token, "AND-930");

    assert.equal(consulta.statusCode, 404, consulta.body);

    // Eliminar el fallo simulado.
    db.exec("DROP TRIGGER fallo_creacion_qa");

    // Comprobar que se puede reintentar la creación.
    const reintento = await enviarVuelo(app, token, datos);

    assert.equal(reintento.statusCode, 201, reintento.body);
    assert.equal(contarVuelos(db, "AND-930"), 1);

    const despues = capturarPersistencia(db);

    assert.equal(despues.vuelos.length, antes.vuelos.length + 1);
    assert.equal(despues.historial.length, antes.historial.length + 1);
    assert.equal(despues.confirmaciones.length, antes.confirmaciones.length + 1);
    assert.equal(despues.notificaciones.length, antes.notificaciones.length + 1);
    assert.equal(despues.auditoria.length, antes.auditoria.length + 1);
  });
}

// 16. Errores del protocolo HTTP.

test("GV-82: rechaza JSON malformado sin modificar la persistencia", async (t) => {
  const { app, db, token } = await prepararAdministrador(t);

  const antes = capturarPersistencia(db);

  const respuesta = await app.inject({
    method: "POST",
    url: "/api/vuelos",
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
    },
    payload: '{"operation_id":',
  });

  assert.equal(respuesta.statusCode, 400, respuesta.body);
  assert.equal(respuesta.json().code, "validation_error");

  assert.deepEqual(capturarPersistencia(db), antes);
});

test("GV-82: rechaza tipos de contenido no soportados", async (t) => {
  const { app, db, token } = await prepararAdministrador(t);

  const antes = capturarPersistencia(db);

  const respuesta = await app.inject({
    method: "POST",
    url: "/api/vuelos",
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/xml",
    },
    payload: "<vuelo>AND-930</vuelo>",
  });

  assert.equal(respuesta.statusCode, 415, respuesta.body);
  assert.equal(respuesta.json().code, "unsupported_media_type");

  assert.deepEqual(capturarPersistencia(db), antes);
});

test("GV-82: rechaza cuerpos que superan el límite permitido", async (t) => {
  const { app, db, token } = await prepararAdministrador(t);

  const antes = capturarPersistencia(db);

  const respuesta = await app.inject({
    method: "POST",
    url: "/api/vuelos",
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
    },
    payload: JSON.stringify({
      ...VUELO_BASE,
      operation_id: "AND-930",
      campo_adicional: "x".repeat(2 * 1024 * 1024),
    }),
  });

  assert.equal(respuesta.statusCode, 413, respuesta.body);
  assert.equal(respuesta.json().code, "payload_too_large");

  assert.deepEqual(capturarPersistencia(db), antes);
});
