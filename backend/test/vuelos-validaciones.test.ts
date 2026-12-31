import { test } from "node:test";
import assert from "node:assert/strict";

import {
  validarNuevoVuelo,
  esFechaUtcValida,
  esRutaPermitida,
} from "../src/vuelos/validaciones.ts";

// Datos base de un vuelo válido.
const VUELO_VALIDO = {
  operation_id: "AND-999",
  airline_code: "AND",
  origin_code: "SCTB",
  destination_code: "SCSN",
  departure_utc: "2026-12-29T12:00:00Z",
  arrival_utc: "2026-12-29T13:00:00Z",
  aircraft_type_id: 1,
};

// Función auxiliar para comprobar errores de validación.
function comprobarError(cambios: Record<string, unknown>, campo: string): void {
  const resultado = validarNuevoVuelo({
    ...VUELO_VALIDO,
    ...cambios,
  });

  assert.equal(resultado.valido, false);

  if (!resultado.valido) {
    assert.ok(
      resultado.errores.some((error) => error.field === campo),
      `Se esperaba un error en ${campo}`,
    );
  }
}

// 1. Creación válida e identificador de operación.

test("Acepta los datos de un vuelo válido", () => {
  const resultado = validarNuevoVuelo(VUELO_VALIDO);

  assert.equal(resultado.valido, true);

  if (resultado.valido) {
    assert.deepEqual(resultado.datos, VUELO_VALIDO);
  }
});

test("Normaliza el identificador a mayúsculas y elimina espacios", () => {
  const resultado = validarNuevoVuelo({
    ...VUELO_VALIDO,
    operation_id: " and-999 ",
  });

  assert.equal(resultado.valido, true);

  if (resultado.valido) {
    assert.equal(resultado.datos.operation_id, "AND-999");
  }
});

test("Rechaza identificadores con formato incorrecto", () => {
  for (const identificador of [
    "AND999",
    "AND-99",
    "AND-9999",
    "AN-999",
    "AND-ABC",
    "AND_999",
    "AND -999",
  ]) {
    comprobarError({ operation_id: identificador }, "operation_id");
  }
});

test("Rechaza un prefijo distinto de la aerolínea", () => {
  comprobarError({ operation_id: "PSU-999" }, "operation_id");
});

// 2. Campos obligatorios y formatos.

test("Rechaza individualmente los campos obligatorios ausentes", () => {
  const obligatorios = [
    "operation_id",
    "airline_code",
    "origin_code",
    "destination_code",
    "departure_utc",
    "arrival_utc",
  ];

  for (const campo of obligatorios) {
    const entrada: Record<string, unknown> = {
      ...VUELO_VALIDO,
    };

    delete entrada[campo];

    const resultado = validarNuevoVuelo(entrada);

    assert.equal(resultado.valido, false);

    if (!resultado.valido) {
      assert.ok(resultado.errores.some((error) => error.field === campo));
    }
  }
});

test("Identifica todos los campos obligatorios en un objeto vacío", () => {
  const resultado = validarNuevoVuelo({});

  assert.equal(resultado.valido, false);

  if (!resultado.valido) {
    assert.equal(resultado.errores.length, 6);
  }
});

test("Rechaza campos obligatorios vacíos", () => {
  for (const campo of [
    "operation_id",
    "airline_code",
    "origin_code",
    "destination_code",
    "departure_utc",
    "arrival_utc",
  ]) {
    comprobarError({ [campo]: "" }, campo);
    comprobarError({ [campo]: "   " }, campo);
  }
});

test("Rechaza tipos incorrectos en campos de texto", () => {
  comprobarError({ operation_id: 999 }, "operation_id");
  comprobarError({ airline_code: null }, "airline_code");
  comprobarError({ origin_code: true }, "origin_code");
  comprobarError({ destination_code: [] }, "destination_code");
  comprobarError({ departure_utc: {} }, "departure_utc");
  comprobarError({ arrival_utc: 123 }, "arrival_utc");
});

test("Rechaza cuerpos que no sean objetos", () => {
  for (const entrada of [null, undefined, [], "vuelo", 123]) {
    const resultado = validarNuevoVuelo(entrada);

    assert.equal(resultado.valido, false);
  }
});

test("Rechaza campos adicionales no permitidos", () => {
  comprobarError({ status: "Programado" }, "status");
  comprobarError({ status: "Aterrizado" }, "status");
  comprobarError({ flight_number: "AND999" }, "flight_number");
  comprobarError({ created_by: 1 }, "created_by");
  comprobarError({ revision: 2 }, "revision");
});

test("Rechaza códigos de aerolínea inválidos", () => {
  for (const codigo of ["AN", "ANDX", "and", "A1D", " AND "]) {
    comprobarError({ airline_code: codigo }, "airline_code");
  }
});

test("Rechaza códigos de aeródromo inválidos", () => {
  for (const codigo of ["SCT", "SCTBB", "sctb", "1CTB"]) {
    comprobarError({ origin_code: codigo }, "origin_code");
    comprobarError({ destination_code: codigo }, "destination_code");
  }
});

// 3. Rutas permitidas.

test("Acepta las diez rutas entre aeródromos activos permitidas por P-08", () => {
  const rutas: [string, string][] = [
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
  ];

  for (const [origen, destino] of rutas) {
    assert.equal(esRutaPermitida(origen, destino), true);

    const resultado = validarNuevoVuelo({
      ...VUELO_VALIDO,
      origin_code: origen,
      destination_code: destino,
    });

    assert.equal(resultado.valido, true);
  }
});

test("Rechaza origen igual al destino", () => {
  comprobarError({ destination_code: "SCTB" }, "destination_code");

  assert.equal(esRutaPermitida("SCTB", "SCTB"), false);
});

test("Rechaza rutas sin SCTB ni SCLC", () => {
  comprobarError(
    {
      origin_code: "SCSN",
      destination_code: "SCVM",
    },
    "destination_code",
  );

  assert.equal(esRutaPermitida("SCVM", "SCSN"), false);
});

// 4. Horarios UTC.

test("Acepta fechas UTC reales y correctamente formateadas", () => {
  for (const fecha of [
    "2026-12-29T12:00:00Z",
    "2028-02-29T12:00:00Z",
    "2026-01-01T00:00:00Z",
    "2026-12-31T23:59:59Z",
  ]) {
    assert.equal(esFechaUtcValida(fecha), true);
  }
});

test("Rechaza fechas inexistentes", () => {
  for (const fecha of [
    "2026-02-29T12:00:00Z",
    "2026-02-30T12:00:00Z",
    "2026-04-31T12:00:00Z",
    "2026-13-01T12:00:00Z",
    "2026-01-01T24:00:00Z",
    "2026-01-01T12:60:00Z",
    "2026-01-01T12:00:60Z",
  ]) {
    assert.equal(esFechaUtcValida(fecha), false);
  }
});

test("Rechaza fechas con formatos distintos del UTC establecido", () => {
  for (const fecha of [
    "2026-12-29T12:00:00",
    "2026-12-29T12:00:00-03:00",
    "2026-12-29T12:00:00+00:00",
    "2026-12-29T12:00:00.000Z",
    "29/12/2026",
    "2026-12-29",
    "2026-12-29T12:00:00z",
  ]) {
    assert.equal(esFechaUtcValida(fecha), false);
  }
});

test("Identifica errores en los campos de fecha del vuelo", () => {
  comprobarError({ departure_utc: "2026-02-30T12:00:00Z" }, "departure_utc");

  comprobarError({ arrival_utc: "2026-12-29T13:00:00-03:00" }, "arrival_utc");
});

test("Rechaza llegada anterior a la salida", () => {
  comprobarError({ arrival_utc: "2026-12-29T11:00:00Z" }, "arrival_utc");
});

test("Rechaza llegada igual a la salida", () => {
  comprobarError({ arrival_utc: VUELO_VALIDO.departure_utc }, "arrival_utc");
});

test("Acepta vuelos que terminan al día siguiente", () => {
  const resultado = validarNuevoVuelo({
    ...VUELO_VALIDO,
    departure_utc: "2026-12-29T23:30:00Z",
    arrival_utc: "2026-12-30T00:30:00Z",
  });

  assert.equal(resultado.valido, true);
});

// 5. Aeronave opcional.

test("Acepta una aeronave indicada mediante un entero positivo", () => {
  const resultado = validarNuevoVuelo({
    ...VUELO_VALIDO,
    aircraft_type_id: 2,
  });

  assert.equal(resultado.valido, true);

  if (resultado.valido) {
    assert.equal(resultado.datos.aircraft_type_id, 2);
  }
});

test("Acepta una aeronave explícitamente nula", () => {
  const resultado = validarNuevoVuelo({
    ...VUELO_VALIDO,
    aircraft_type_id: null,
  });

  assert.equal(resultado.valido, true);

  if (resultado.valido) {
    assert.equal(resultado.datos.aircraft_type_id, null);
  }
});

test("Acepta omitir el campo de aeronave", () => {
  const entrada: Record<string, unknown> = {
    ...VUELO_VALIDO,
  };

  delete entrada.aircraft_type_id;

  const resultado = validarNuevoVuelo(entrada);

  assert.equal(resultado.valido, true);

  if (resultado.valido) {
    assert.equal(resultado.datos.aircraft_type_id, null);
  }
});

test("Rechaza identificadores de aeronave inválidos", () => {
  for (const valor of [0, -1, 1.5, "1", true, {}, [], NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
    comprobarError({ aircraft_type_id: valor }, "aircraft_type_id");
  }
});

// 6. Mensajes aprobados por el PO (GV-36).

test("GV-36: devuelve los mensajes exactos aprobados por el PO", () => {
  const casos: {
    cambios: Record<string, unknown>;
    campo: string;
    mensaje: string;
  }[] = [
    {
      cambios: { operation_id: undefined },
      campo: "operation_id",
      mensaje: "Es obligatorio",
    },
    {
      cambios: { operation_id: "" },
      campo: "operation_id",
      mensaje: "Es obligatorio",
    },
    {
      cambios: { operation_id: "AND999" },
      campo: "operation_id",
      mensaje: "Debe tener tres letras, guion y tres dígitos, como AND-104",
    },
    {
      cambios: { operation_id: "PSU-999" },
      campo: "operation_id",
      mensaje: "Debe comenzar con el código de la aerolínea: AND",
    },
    {
      cambios: { airline_code: "PSU" },
      campo: "operation_id",
      mensaje: "Debe comenzar con el código de la aerolínea: PSU",
    },
    {
      cambios: { destination_code: "SCTB" },
      campo: "destination_code",
      mensaje: "Debe ser distinto del origen",
    },
    {
      cambios: {
        origin_code: "SCSN",
        destination_code: "SCVM",
      },
      campo: "destination_code",
      mensaje: "La ruta debe incluir SCTB o SCLC",
    },
    {
      cambios: { departure_utc: "2026-02-30T12:00:00Z" },
      campo: "departure_utc",
      mensaje: "Debe estar en UTC, con el formato AAAA-MM-DDThh:mm:ssZ",
    },
    {
      cambios: { arrival_utc: "2026-12-29T13:00:00-03:00" },
      campo: "arrival_utc",
      mensaje: "Debe estar en UTC, con el formato AAAA-MM-DDThh:mm:ssZ",
    },
    {
      cambios: { arrival_utc: "2026-12-29T11:00:00Z" },
      campo: "arrival_utc",
      mensaje: "Debe ser posterior a la salida",
    },
    {
      cambios: { arrival_utc: VUELO_VALIDO.departure_utc },
      campo: "arrival_utc",
      mensaje: "Debe ser posterior a la salida",
    },
  ];

  for (const { cambios, campo, mensaje } of casos) {
    const resultado = validarNuevoVuelo({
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
