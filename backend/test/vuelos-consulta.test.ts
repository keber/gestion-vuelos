import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { test, type TestContext } from "node:test";

import Fastify, { type FastifyInstance } from "fastify";

import { crearApp } from "../src/app.ts";
import { abrirBase } from "../src/db/base.ts";
import { prepararConsulta } from "../src/vuelos/consulta.ts";
import { rangoDelDia, type FiltrosVuelos } from "../src/vuelos/filtros.ts";
import { registrarRutasConsulta } from "../src/vuelos/rutas-consulta.ts";

const SIN_SESION = { code: "unauthenticated", message: "Inicia sesión para continuar" };
const ID_INVALIDO = {
  code: "validation_error",
  message: "Hay campos con errores",
  errors: [
    {
      field: "operation_id",
      message: "Debe tener tres letras, guion y tres dígitos, como AND-104",
    },
  ],
};
const SEMILLA = ["AND-101", "PSU-204", "CEX-308", "ACW-412", "AND-109", "PSU-215", "CEX-319"];
const LISTA_ESTADOS = "Debe ser Programado, En Horario, Retrasado, Cancelado o Aterrizado";

interface Contexto {
  app: FastifyInstance;
  db: DatabaseSync;
}

/** Levanta las rutas con los datos semilla y un control de sesión simulado. */
function preparar(t: TestContext): Contexto {
  const carpeta = fs.mkdtempSync(path.join(os.tmpdir(), "gv-consulta-"));
  const db = abrirBase(path.join(carpeta, "base.sqlite"));
  const app = Fastify();
  registrarRutasConsulta(app, db, async (peticion, respuesta) => {
    if (peticion.headers.authorization !== "Bearer prueba") {
      return respuesta.code(401).send(SIN_SESION);
    }
  });
  t.after(async () => {
    await app.close();
    // En Windows no se puede borrar la carpeta con la base abierta (EBUSY).
    db.close();
    fs.rmSync(carpeta, { recursive: true, force: true });
  });
  return { app, db };
}

const pedir = (app: FastifyInstance, url: string) =>
  app.inject({ url, headers: { authorization: "Bearer prueba" } });

const consultar = (app: FastifyInstance, filtros: Record<string, string> = {}) =>
  pedir(app, `/api/vuelos?${new URLSearchParams(filtros)}`);

async function identificadores(app: FastifyInstance, filtros?: Record<string, string>) {
  const respuesta = await consultar(app, filtros);
  assert.equal(respuesta.statusCode, 200, respuesta.body);
  return respuesta.json().items.map((v: { operation_id: string }) => v.operation_id);
}

/** Agrega un vuelo Programado de SCLC a SCTB, de 25 minutos salvo que se indique otra ruta. */
function agregarVuelo(db: DatabaseSync, id: string, salida: string, origen = 2, destino = 1) {
  const llegada = new Date(Date.parse(salida) + 25 * 60_000).toISOString().slice(0, 19) + "Z";
  db.prepare(
    `INSERT INTO flights (operation_id, airline_id, origin_id, destination_id, departure_utc,
                          arrival_utc, created_by, updated_by)
     VALUES (?, (SELECT id FROM airlines WHERE code = ?), ?, ?, ?, ?, 1, 1)`,
  ).run(id, id.slice(0, 3), origen, destino, salida, llegada);
}

test("sin filtros devuelve todos los vuelos en orden, con la forma del contrato", async (t) => {
  const { app } = preparar(t);
  const respuesta = await consultar(app);
  assert.equal(respuesta.statusCode, 200);
  assert.equal(respuesta.headers["cache-control"], "no-store");

  const cuerpo = respuesta.json();
  assert.deepEqual(Object.keys(cuerpo), ["total", "count_by_status", "message", "items"]);
  assert.equal(cuerpo.message, null);
  assert.deepEqual(
    cuerpo.items.map((v: { operation_id: string }) => v.operation_id),
    SEMILLA,
  );
  assert.deepEqual(cuerpo.items[0], {
    operation_id: "AND-101",
    airline: { code: "AND", name: "Andes Air" },
    origin: { code: "SCLC", name: "Municipal de Vitacura", timezone: "America/Santiago" },
    destination: { code: "SCTB", name: "Eulogio Sánchez (Tobalaba)", timezone: "America/Santiago" },
    aircraft_type: { id: 1, model: "Cessna 208B" },
    departure_utc: "2026-11-26T12:00:00Z",
    arrival_utc: "2026-11-26T12:25:00Z",
    status: "Aterrizado",
    revision: 3,
    updated_at_utc: "2026-11-26T12:25:00Z",
  });
});

test("aplica cada filtro y sus combinaciones", async (t) => {
  const { app } = preparar(t);
  const casos: [Record<string, string>, string[]][] = [
    // CP-050
    [{ date: "2026-11-26" }, ["AND-101", "PSU-204", "CEX-308", "ACW-412", "AND-109"]],
    [{ date: "2026-11-27" }, ["PSU-215", "CEX-319"]],
    // CP-051 a CP-053
    [{ airport: "SCTB" }, SEMILLA],
    [{ airport: "SCLC" }, ["AND-101", "ACW-412", "CEX-319"]],
    [{ airport: "SCSN" }, ["PSU-204", "AND-109"]],
    [{ airport: "SCVM" }, ["CEX-308", "PSU-215"]],
    [{ airline: "AND" }, ["AND-101", "AND-109"]],
    [{ airline: "PSU" }, ["PSU-204", "PSU-215"]],
    [{ airline: "CEX" }, ["CEX-308", "CEX-319"]],
    [{ airline: "ACW" }, ["ACW-412"]],
    [{ status: "Programado" }, ["ACW-412", "PSU-215", "CEX-319"]],
    [{ status: "En Horario" }, ["PSU-204"]],
    [{ status: "Retrasado" }, ["CEX-308"]],
    [{ status: "Cancelado" }, ["AND-109"]],
    [{ status: "Aterrizado" }, ["AND-101"]],
    // CP-054
    [{ date: "2026-11-26", airport: "SCSN" }, ["PSU-204", "AND-109"]],
    [{ airport: "SCLC", airline: "CEX" }, ["CEX-319"]],
    [{ date: "2026-11-26", status: "Cancelado" }, ["AND-109"]],
    [{ date: "2026-11-26", airport: "SCVM", airline: "CEX", status: "Retrasado" }, ["CEX-308"]],
    [{ date: "2026-11-26", airport: "SCVM", airline: "CEX", status: "Programado" }, []],
    // CP-062
    [{ airport: "SCTB", direction: "llegada" }, ["AND-101", "CEX-308", "AND-109", "CEX-319"]],
    [{ airport: "SCTB", direction: "salida" }, ["PSU-204", "ACW-412", "PSU-215"]],
    [{ airport: "SCLC", direction: "llegada" }, ["ACW-412"]],
    [{ airport: "SCLC", direction: "salida" }, ["AND-101", "CEX-319"]],
  ];
  for (const [filtros, esperados] of casos) {
    assert.deepEqual(await identificadores(app, filtros), esperados, JSON.stringify(filtros));
  }
});

test("sin coincidencias responde 200 con el mensaje acordado (CP-056)", async (t) => {
  const { app } = preparar(t);
  const casos: Record<string, string>[] = [
    { date: "2026-11-25" },
    { date: "2026-11-27", airline: "ACW" },
    { airport: "SCF9" }, // inactivo, pero consultable
  ];
  for (const filtros of casos) {
    const respuesta = await consultar(app, filtros);
    assert.equal(respuesta.statusCode, 200);
    assert.deepEqual(respuesta.json(), {
      total: 0,
      count_by_status: {
        Programado: 0,
        "En Horario": 0,
        Retrasado: 0,
        Cancelado: 0,
        Aterrizado: 0,
      },
      message: "No se encontraron vuelos",
      items: [],
    });
  }
});

test("los vuelos de una aerolínea inactiva se pueden consultar", async (t) => {
  const { app, db } = preparar(t);
  db.exec("INSERT INTO airlines (code, name) VALUES ('XAA', 'Aerolínea de prueba')");
  agregarVuelo(db, "XAA-100", "2027-01-10T12:00:00Z");
  // Solo se puede desactivar si no tiene vuelos vigentes.
  db.exec(`UPDATE flights SET status = 'Cancelado', status_reason = 'Prueba de consulta',
             revision = revision + 1 WHERE operation_id = 'XAA-100';
           UPDATE airlines SET active = 0 WHERE code = 'XAA'`);
  assert.deepEqual(await identificadores(app, { airline: "XAA" }), ["XAA-100"]);
  assert.deepEqual(await identificadores(app), [...SEMILLA, "XAA-100"]);
});

test("cuenta el total y los vuelos por estado (CP-064)", async (t) => {
  const { app } = preparar(t);
  const casos: [Record<string, string>, number[]][] = [
    [{}, [7, 3, 1, 1, 1, 1]],
    [{ date: "2026-11-26" }, [5, 1, 1, 1, 1, 1]],
    [{ status: "Cancelado" }, [1, 0, 0, 0, 1, 0]],
  ];
  for (const [filtros, esperados] of casos) {
    const { total, count_by_status: n, items } = (await consultar(app, filtros)).json();
    assert.equal(total, items.length);
    assert.deepEqual(
      [total, n.Programado, n["En Horario"], n.Retrasado, n.Cancelado, n.Aterrizado],
      esperados,
    );
  }
});

test("los filtros inválidos responden 400 e indican cuál falla", async (t) => {
  const { app } = preparar(t);
  const casos: [string, string, string][] = [
    // CP-057
    ["date=2027-02-30", "date", "La fecha 2027-02-30 no existe"],
    ["date=2027-13-01", "date", "La fecha 2027-13-01 no existe"],
    ["date=26/11/2026", "date", "Debe tener el formato AAAA-MM-DD"],
    ["date=ayer", "date", "Debe tener el formato AAAA-MM-DD"],
    ["airport=SCXX", "airport", "El aeródromo SCXX no existe"],
    ["airport=SCXX&date=2026-11-26", "airport", "El aeródromo SCXX no existe"],
    ["airport=sctb", "airport", "Debe tener cuatro caracteres en mayúsculas, como SCTB"],
    ["airline=ZZZ", "airline", "La aerolínea ZZZ no existe"],
    ["airline=and", "airline", "Debe tener tres letras mayúsculas, como AND"],
    ["status=Volando", "status", LISTA_ESTADOS],
    // CP-062
    ["direction=llegada", "direction", "Requiere indicar un aeródromo"],
    ["airport=SCTB&direction=arribo", "direction", "Debe ser llegada o salida"],
    // Vacíos, repetidos y desconocidos
    ["date=", "date", "Debe tener el formato AAAA-MM-DD"],
    ["status=", "status", LISTA_ESTADOS],
    ["airline=AND&airline=PSU", "airline", "Debe indicarse una sola vez"],
    ["fecha=2026-11-26", "fecha", "Filtro no reconocido"],
  ];
  for (const [parametros, field, message] of casos) {
    const respuesta = await pedir(app, `/api/vuelos?${parametros}`);
    assert.equal(respuesta.statusCode, 400, parametros);
    assert.deepEqual(
      respuesta.json(),
      {
        code: "validation_error",
        message: "Hay filtros con errores",
        errors: [{ field, message }],
      },
      parametros,
    );
  }

  const varios = await pedir(app, "/api/vuelos?date=ayer&airport=SCXX&status=Volando");
  assert.deepEqual(
    varios.json().errors.map((e: { field: string }) => e.field),
    ["date", "airport", "status"],
  );
});

test("trata como texto los caracteres especiales (CP-058)", async (t) => {
  const { app } = preparar(t);
  const valores = [
    "' OR 1=1 --",
    "SCTB'; DROP TABLE flights; --",
    "<script>alert(1)</script>",
    "SCTB\0",
    "SCTB\n",
  ];
  for (const valor of valores) {
    for (const filtro of ["airport", "airline", "status", "date"]) {
      const respuesta = await consultar(app, { [filtro]: valor });
      assert.equal(respuesta.statusCode, 400, `${filtro}=${valor}`);
      assert.equal(respuesta.json().errors[0].field, filtro);
      assert.doesNotMatch(respuesta.body, /sqlite/i);
    }
  }
  assert.deepEqual(await identificadores(app), SEMILLA);
});

test("la fecha es el día de Chile, también en los cambios de hora (CP-060)", async (t) => {
  const { app, db } = preparar(t);
  const casos: [string, string, string][] = [
    ["AND-934", "2027-03-16T02:59:59Z", "2027-03-15"],
    ["AND-935", "2027-03-16T03:00:00Z", "2027-03-16"],
    ["AND-936", "2027-07-13T03:59:59Z", "2027-07-12"],
    ["AND-937", "2027-07-13T04:00:00Z", "2027-07-13"],
    ["AND-939", "2027-04-04T03:30:00Z", "2027-04-03"],
  ];
  for (const [id, salida] of casos) agregarVuelo(db, id, salida);
  for (const [id, , date] of casos) assert.deepEqual(await identificadores(app, { date }), [id]);

  const rangos: [string, string, string][] = [
    ["2027-04-03", "2027-04-03T03:00:00Z", "2027-04-04T04:00:00Z"], // 25 horas
    ["2027-04-04", "2027-04-04T04:00:00Z", "2027-04-05T04:00:00Z"],
    // Empieza el horario de verano: el día parte a la 01:00 y dura 23 horas.
    ["2027-09-05", "2027-09-05T04:00:00Z", "2027-09-06T03:00:00Z"],
    ["2026-12-31", "2026-12-31T03:00:00Z", "2027-01-01T03:00:00Z"],
  ];
  for (const [fecha, desde, hasta] of rangos) {
    assert.deepEqual(rangoDelDia(fecha), { desde, hasta }, fecha);
  }

  for (const date of ["0000-01-01", "0001-01-01", "9999-12-31"]) {
    assert.deepEqual(await identificadores(app, { date }), [], date);
  }
  // El límite final del último día cae en el año 10000, que no cabe en el formato de la base.
  agregarVuelo(db, "AND-999", "9999-12-31T23:30:00Z");
  assert.deepEqual(await identificadores(app, { date: "9999-12-31" }), ["AND-999"]);
});

test("a igual salida ordena por identificador (CP-061)", async (t) => {
  const { app, db } = preparar(t);
  for (const id of ["PSU-940", "AND-940", "CEX-940"]) agregarVuelo(db, id, "2027-03-15T13:00:00Z");
  assert.deepEqual(await identificadores(app), [...SEMILLA, "AND-940", "CEX-940", "PSU-940"]);
  assert.deepEqual(await identificadores(app, { airline: "CEX" }), [
    "CEX-308",
    "CEX-319",
    "CEX-940",
  ]);
});

test("devuelve un vuelo por su identificador normalizado", async (t) => {
  const { app, db } = preparar(t);
  const lista = (await consultar(app)).json().items;
  for (const id of ["PSU-204", "psu-204", "%20psu-204%20"]) {
    const respuesta = await pedir(app, `/api/vuelos/${id}`);
    assert.equal(respuesta.statusCode, 200, id);
    assert.equal(respuesta.headers["cache-control"], "no-store");
    assert.deepEqual(respuesta.json(), lista[1]);
  }

  agregarVuelo(db, "AND-500", "2027-01-10T12:00:00Z");
  assert.equal((await pedir(app, "/api/vuelos/AND-500")).json().aircraft_type, null);

  const falta = await pedir(app, "/api/vuelos/AND-999");
  assert.equal(falta.statusCode, 404);
  assert.deepEqual(falta.json(), { code: "not_found", message: "Recurso no encontrado" });

  // "ſ" se convierte en "S" al pasar a mayúsculas, pero el contrato solo admite letras de la A a la Z.
  for (const id of ["AND104", "p%C5%BFu-204"]) {
    const invalido = await pedir(app, `/api/vuelos/${id}`);
    assert.equal(invalido.statusCode, 400, id);
    assert.deepEqual(invalido.json(), ID_INVALIDO);
  }
});

test("sin sesión responde 401, antes de validar los datos", async (t) => {
  const { app } = preparar(t);
  for (const url of [
    "/api/vuelos",
    "/api/vuelos?date=ayer",
    "/api/vuelos/AND-101",
    "/api/vuelos/x",
  ]) {
    const respuesta = await app.inject(url);
    assert.equal(respuesta.statusCode, 401, url);
    assert.deepEqual(respuesta.json(), SIN_SESION);
  }
});

test("la aplicación exige una sesión real y admite ambos roles", async (t) => {
  const { db } = preparar(t);
  const app = await crearApp(
    { entorno: "local", version: "abc", candidato: null, commit: "abc", carpetaWeb: undefined },
    db,
  );
  // La base la cierra preparar(); esta aplicación no la usa al cerrarse.
  t.after(() => app.close());

  const idLargo = `/api/vuelos/${"A".repeat(5000)}`;
  for (const url of ["/api/vuelos", "/api/vuelos?date=ayer", "/api/vuelos/AND-101", idLargo]) {
    for (const headers of [{}, { authorization: `Bearer ${"a".repeat(64)}` }]) {
      const respuesta = await app.inject({ url, headers });
      assert.equal(respuesta.statusCode, 401, url);
      assert.deepEqual(respuesta.json(), SIN_SESION);
    }
  }

  for (const [username, password] of [
    ["consulta.uno", "Consulta-Uno-26x"],
    ["admin.qa", "Adm1n-Simulador-26"],
  ]) {
    const ingreso = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { username, password },
    });
    const headers = { authorization: `Bearer ${ingreso.json().token}` };
    const lista = await app.inject({ url: "/api/vuelos", headers });
    assert.equal(lista.statusCode, 200, username);
    assert.equal(lista.json().total, SEMILLA.length);
    const detalle = await app.inject({ url: "/api/vuelos/AND-101", headers });
    assert.equal(detalle.json().operation_id, "AND-101");
    const largo = await app.inject({ url: idLargo, headers });
    assert.equal(largo.statusCode, 400);
    assert.deepEqual(largo.json(), ID_INVALIDO);
  }
});

test("una dirección mal codificada responde con el formato de error del contrato", async (t) => {
  const { db } = preparar(t);
  const app = await crearApp(
    { entorno: "local", version: "abc", candidato: null, commit: "abc", carpetaWeb: undefined },
    db,
  );
  t.after(() => app.close());
  for (const url of ["/api/vuelos/%ZZ", "/api/health%ZZ"]) {
    const respuesta = await app.inject(url);
    assert.equal(respuesta.statusCode, 400, url);
    assert.equal(respuesta.headers["cache-control"], "no-store");
    assert.deepEqual(respuesta.json(), {
      code: "validation_error",
      message: "La solicitud no es válida.",
    });
  }
});

test("con 1.000 vuelos usa índices y responde muy por debajo de 3 segundos", async (t) => {
  const { app, db } = preparar(t);
  cargarMilVuelos(db);

  const opciones: FiltrosVuelos[] = [
    { date: "2027-01-10" },
    { airport: "SCTB" },
    { airport: "SCTB", direction: "llegada" },
    { airline: "AND" },
    { status: "Programado" },
  ];
  // Todas las combinaciones, incluida la consulta sin filtros.
  for (let mascara = 0; mascara < 2 ** opciones.length; mascara++) {
    const filtros: FiltrosVuelos = Object.assign(
      {},
      ...opciones.filter((_, i) => mascara & (1 << i)),
    );
    const caso = JSON.stringify(filtros);

    const { sql, parametros } = prepararConsulta(filtros);
    const plan = db
      .prepare(`EXPLAIN QUERY PLAN ${sql}`)
      .all(...parametros)
      .map((paso) => String(paso["detail"]));
    const accesos = plan.filter((paso) => /^(SCAN|SEARCH) /.test(paso));
    assert.ok(accesos.length > 0, caso);
    for (const acceso of accesos) assert.match(acceso, / USING /, `${caso}: ${acceso}`);
    if (mascara > 0) {
      assert.ok(
        accesos.some((paso) => /^SEARCH f USING INDEX/.test(paso)),
        `${caso}: ${plan.join(" | ")}`,
      );
    }

    const inicio = performance.now();
    const respuesta = await consultar(app, { ...filtros });
    const duracion = performance.now() - inicio;
    assert.equal(respuesta.statusCode, 200, caso);
    assert.ok(respuesta.json().total > 0, caso);
    assert.ok(duracion < 1000, `${caso}: ${duracion.toFixed(0)} ms`);
  }
  assert.equal((await consultar(app)).json().total, 1000);
});

/** Completa 1.000 vuelos ficticios en 30 días, con distintas aerolíneas, rutas y estados (P-01). */
function cargarMilVuelos(db: DatabaseSync): void {
  const aerolineas = ["AND", "PSU", "CEX", "ACW"];
  const rutas = [
    [2, 1],
    [1, 2],
    [1, 3],
    [4, 1],
    [3, 2],
  ] as const;
  const cambiar = db.prepare(
    `UPDATE flights SET status = ?, status_reason = ?, revision = revision + 1
     WHERE operation_id = ?`,
  );
  const cantidad = 1000 - SEMILLA.length;
  db.exec("BEGIN");
  for (let i = 0; i < cantidad; i++) {
    // Desde 500 para no repetir los identificadores de la semilla.
    const id = `${aerolineas[i % 4]}-${500 + Math.floor(i / 4)}`;
    const salida = new Date(
      Date.UTC(2027, 0, 1, 3) + Math.floor((i * 30 * 86_400) / cantidad) * 1000,
    );
    const [origen, destino] = rutas[i % 5]!;
    agregarVuelo(db, id, salida.toISOString().slice(0, 19) + "Z", origen, destino);
    if (i % 3 === 1) cambiar.run("En Horario", null, id);
    if (i % 3 === 2) cambiar.run("Cancelado", "Prueba de rendimiento", id);
  }
  db.exec("COMMIT");
}
