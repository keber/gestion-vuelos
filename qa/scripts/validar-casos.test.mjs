import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";

import {
  leerMinimos,
  leerRiesgos,
  revisarCobertura,
  validarCarpeta,
  validarCaso,
} from "./validar-casos.mjs";

const RIESGOS = {
  "R-06": { tipo: "Producto", prioridad: "Alta" },
  "R-12": { tipo: "Producto", prioridad: "Media" },
};

const caso = (cambios = {}) => {
  const datos = {
    id: "CP-001",
    titulo: "Rechazar un duplicado",
    epica: "E3",
    requisitos: "[RF-AER-06, P-06]",
    riesgos: "[R-06, R-12]",
    jira: "GV-39",
    prioridad: "Alta",
    tipo: "negativo",
    origen: "REQUISITO",
    automatizacion: "api",
    estado: "listo",
    xray: "",
    ...cambios,
  };
  const lineas = Object.entries(datos)
    .filter(([, v]) => v !== undefined)
    .map(([k, v]) => `${k}: ${v}`);
  return `---\n${lineas.join("\n")}\n---\n\n| Paso | Acción | Resultado esperado |\n| --- | --- | --- |\n| 1 | Enviar | 409 |\n`;
};
const errores = (cambios, archivo = "CP-001.md") => validarCaso(archivo, caso(cambios), RIESGOS).errores;

test("acepta un caso completo", () => assert.deepEqual(errores(), []));

for (const [nombre, cambios, esperado] of [
  ["un campo ausente", { epica: undefined }, /falta el campo "epica"/],
  ["un valor desconocido", { estado: "aprobado" }, /estado: "aprobado"/],
  ["un requisito inexistente", { requisitos: "[RF-AER-11]" }, /RF-AER-11 no existe/],
  ["un caso sin RF ni RN", { requisitos: "[P-06]" }, /al menos un RF o RN/],
  ["un riesgo que no está abierto", { riesgos: "[R-02]" }, /R-02 no está abierto/],
  ["una prioridad menor que su riesgo", { prioridad: "Media" }, /debe ser Alta/],
  ["una clave de Jira inválida", { jira: "T-23" }, /T-23/],
]) {
  test(`rechaza ${nombre}`, () => assert.match(errores(cambios).join("\n"), esperado));
}

test("rechaza un archivo con otro nombre", () => {
  assert.match(errores({}, "CP-002.md").join("\n"), /debe llamarse CP-001\.md/);
});

test("rechaza un caso sin encabezado o sin pasos", () => {
  assert.equal(validarCaso("CP-001.md", "# Hola", RIESGOS).errores.length, 1);
  const sinPasos = caso().replace("| 1 | Enviar | 409 |\n", "");
  assert.match(validarCaso("CP-001.md", sinPasos, RIESGOS).errores.join(), /tabla de pasos/);
});

test("lee los riesgos y los mínimos desde sus tablas", () => {
  const matriz = "| R-06 | Producto | Texto | Señal | 3 | 3 | **9 Alto** |\n| R-12 | Producto | Texto | Señal | 2 | 2 | 4 Medio |\n";
  assert.deepEqual(leerRiesgos(matriz), RIESGOS);
  assert.deepEqual(leerMinimos("| E3 | Programación | RF | R-06 | Alta | 7 |\n"), { E3: 7 });
});

test("informa la cobertura pendiente y no cuenta casos obsoletos", () => {
  const base = { epica: "E3", requisitos: ["RF-AER-06"], riesgos: ["R-06"], tipo: "negativo" };
  const faltantes = revisarCobertura(
    [{ ...base, estado: "listo" }, { ...base, estado: "obsoleto", tipo: "positivo" }],
    RIESGOS,
    { E3: 2 },
  );
  assert.ok(faltantes.includes("E3: 1 de 2 casos mínimos"));
  assert.ok(faltantes.includes("R-06: riesgo alto sin caso positivo"));
  assert.ok(!faltantes.some((f) => f.startsWith("RF-AER-06:") || f.startsWith("R-12")));
});

test("los casos del repositorio son válidos", () => {
  const { errores } = validarCarpeta(path.resolve(import.meta.dirname, "../.."));
  assert.deepEqual(errores, []);
});
