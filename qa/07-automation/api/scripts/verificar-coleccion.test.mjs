import assert from "node:assert/strict";
import test from "node:test";

import { leerRutas, revisarColeccion, revisarEntorno } from "./verificar-coleccion.mjs";

const rutas = leerRutas("paths:\n  /vuelos:\n    get:\n  /vuelos/{id}:\n    patch:\ncomponents:\n");
const peticion = (cambios = {}) => ({
  name: "CP-050 | por fecha",
  event: [
    {
      listen: "test",
      script: {
        exec: ['pm.test("CP-050 | responde 200", () => pm.response.to.have.status(200));'],
      },
    },
  ],
  request: { method: "GET", url: { host: ["{{baseUrl}}"], path: ["api", "vuelos"] } },
  ...cambios,
});
const revisar = (...item) =>
  revisarColeccion({ item }, { rutas, existeCaso: (c) => c === "CP-050" }).errores.join("\n");

test("acepta una petición correcta", () => assert.equal(revisar(peticion()), ""));
test("rechaza una petición sin comprobaciones", () =>
  assert.match(revisar(peticion({ event: [] })), /no tiene comprobaciones/));
test("rechaza un caso que no existe", () =>
  assert.match(revisar(peticion({ name: "CP-999 | x" })), /no existe el caso CP-999/));
test("rechaza nombres repetidos", () => assert.match(revisar(peticion(), peticion()), /repetido/));
test("rechaza una ruta o un método fuera del contrato", () => {
  const request = {
    method: "DELETE",
    url: { host: ["{{baseUrl}}"], path: ["api", "vuelos", "1"] },
  };
  assert.match(revisar(peticion({ request })), /DELETE \/vuelos\/1 no está en el contrato/);
});
test("rechaza un token escrito", () => {
  const auth = { bearer: [{ key: "token", value: "0123456789abcdef" }] };
  assert.match(revisar(peticion({ request: { ...peticion().request, auth } })), /token escrito/);
});
test("rechaza contraseñas, tokens y producción en un entorno", () => {
  const values = [
    { key: "adminClave", value: "x" },
    { key: "tokenAdmin", value: "y" },
    { key: "baseUrl", value: "https://gestion-vuelos.keber.cl" },
  ];
  assert.equal(revisarEntorno("qa", { values }).length, 3);
});
