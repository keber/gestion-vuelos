import assert from "node:assert/strict";
import test from "node:test";

import { evaluar, ocultar } from "./ejecutar.mjs";

const NOMBRE = "CP-050 | responde 200";
const peticion = {
  name: "CP-050 | por fecha",
  event: [{ listen: "test", script: { exec: [`pm.test("${NOMBRE}", () => {});`] } }],
};
const ejecucion = (assertions) => ({ item: { name: peticion.name }, assertions });
const fallos = (run) =>
  evaluar([peticion], { executions: [], failures: [], ...run }).flatMap((c) => c.fallos);

test("acepta una ejecución completa", () =>
  assert.deepEqual(fallos({ executions: [ejecucion([{ assertion: NOMBRE }])] }), []));
test("informa una comprobación que falla, una sola vez", () => {
  const error = { name: "AssertionError", message: "x" };
  const run = {
    executions: [ejecucion([{ assertion: NOMBRE, error }])],
    failures: [{ error, at: "assertion:0 in test-script", source: peticion }],
  };
  assert.equal(fallos(run).length, 1);
});
test("informa un error fuera de una comprobación", () => {
  const error = { name: "AssertionError", message: "x" };
  const run = {
    executions: [ejecucion([{ assertion: NOMBRE }])],
    failures: [{ error, at: "test-script", source: peticion }],
  };
  assert.equal(fallos(run).length, 1);
});
test("informa una comprobación omitida", () =>
  assert.match(
    fallos({ executions: [ejecucion([{ assertion: NOMBRE, skipped: true }])] })[0].error,
    /omitió/,
  ));
test("informa una petición que no se ejecutó", () =>
  assert.match(fallos({})[0].error, /no se ejecutó/));
test("informa una comprobación que no se evaluó", () =>
  assert.match(fallos({ executions: [ejecucion([])] })[0].error, /no se evaluó/));

test("oculta secretos completos, recortados y con prefijo", () => {
  const token = "0123456789abcdef".repeat(4);
  const texto = `a ${token} b '${token.slice(0, 20)}…' c tok_${token} d Clave-Secreta-26 e`;
  assert.equal(
    ocultar(texto, new Set([token, "Clave-Secreta-26"])),
    "a [oculto] b '[oculto]…' c tok_[oculto] d [oculto] e",
  );
});
