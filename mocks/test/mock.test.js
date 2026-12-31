import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, beforeEach, test } from "node:test";

const PORT = "3999";
const carpeta = mkdtempSync(join(tmpdir(), "mock-"));
const env = { ...process.env, PORT, NODE_ENV: "test", MOCK_DB: join(carpeta, "db.json") };
const cwd = join(import.meta.dirname, "..");
const reset = () => execFileSync("node", ["reset.js"], { cwd, env });
let proceso;

async function pedir(ruta, method = "GET", body) {
  const res = await fetch(`http://127.0.0.1:${PORT}/api${ruta}`, {
    method,
    headers: { "content-type": "application/json" },
    body: body && JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() };
}
const ids = async (filtro) =>
  (await pedir(`/vuelos?${filtro}`)).body.items.map((v) => v.operation_id);

before(async () => {
  proceso = spawn("node", ["server.js"], { cwd, env, stdio: ["ignore", "pipe", "inherit"] });
  await new Promise((listo, error) => {
    proceso.stdout.once("data", listo);
    proceso.once("exit", () => error(new Error("El mock no levantó")));
  });
});
beforeEach(reset);
after(() => {
  proceso.kill();
  rmSync(carpeta, { recursive: true });
});

test("carga el catálogo aprobado y los 7 vuelos", async () => {
  const codigos = async (r) => (await pedir(r)).body.items.map((i) => i.code);
  assert.deepEqual(await codigos("/aerodromos"), ["SCF9", "SCLC", "SCSN", "SCTB", "SCVM"]);
  assert.deepEqual(await codigos("/aerodromos?active=false"), ["SCF9"]);
  assert.deepEqual(await codigos("/aerolineas"), ["ACW", "AND", "CEX", "PSU"]);
  assert.equal((await pedir("/modelos-aeronave")).body.items.length, 7);
  assert.equal((await pedir("/usuarios")).body.length, 3);
  assert.equal((await pedir("/vuelos")).body.total, 7);
});

test("combina los filtros del contrato", async () => {
  assert.deepEqual(await ids("airport=SCTB&direction=llegada&airline=CEX&date=2026-11-26"), [
    "CEX-308",
  ]);
  assert.deepEqual(await ids("airport=SCLC&direction=salida"), ["AND-101", "CEX-319"]);
  assert.deepEqual(await ids("status=Cancelado"), ["AND-109"]);
  const vacio = (await pedir("/vuelos?date=2020-01-01")).body;
  assert.deepEqual([vacio.total, vacio.message], [0, "No se encontraron vuelos"]);
});

test("interpreta la fecha del filtro en hora de Chile", async () => {
  await pedir("/vuelos", "POST", {
    operation_id: "AND-900",
    airline_code: "AND",
    origin_code: "SCLC",
    destination_code: "SCTB",
    departure_utc: "2026-12-29T01:00:00Z",
    arrival_utc: "2026-12-29T01:30:00Z",
  });
  assert.deepEqual(await ids("date=2026-12-28"), ["AND-900"]);
  assert.deepEqual(await ids("date=2026-12-29"), []);
});

test("guarda un alta y un retraso en el historial, y el reinicio los borra", async () => {
  const alta = await pedir("/vuelos", "POST", {
    operation_id: " and-104 ",
    airline_code: "AND",
    origin_code: "SCLC",
    destination_code: "SCTB",
    departure_utc: "2026-12-28T13:00:00Z",
    arrival_utc: "2026-12-28T14:00:00Z",
    aircraft_type_id: 1,
  });
  assert.equal(alta.status, 201);
  assert.equal(alta.body.flight.operation_id, "AND-104");
  assert.equal(alta.body.flight.revision, 1);
  const retraso = await pedir("/vuelos/AND-104/estado", "PATCH", {
    revision: 1,
    status: "Retrasado",
    reason: "Visibilidad reducida",
    departure_utc: "2026-12-28T13:30:00Z",
    arrival_utc: "2026-12-28T14:30:00Z",
  });
  assert.equal(retraso.body.flight.revision, 2);
  const { items } = (await pedir("/vuelos/AND-104/historial")).body;
  assert.deepEqual(
    items.map((e) => e.action),
    ["creacion", "retraso"],
  );
  assert.equal(items[1].changes.length, 3);

  reset();
  assert.equal((await pedir("/vuelos/AND-104")).status, 404);
  assert.equal((await pedir("/vuelos")).body.total, 7);
});

test("responde 501 en lo que corresponde a la API real", async () => {
  assert.equal((await pedir("/auth/login", "POST", {})).status, 501);
  assert.equal((await pedir("/usuarios", "POST", {})).status, 501);
});
