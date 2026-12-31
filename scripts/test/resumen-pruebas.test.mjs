import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("../resumen-pruebas.mjs", import.meta.url));

const junit = (casos) => `<?xml version="1.0"?><testsuites><testsuite name="s">${casos}</testsuite></testsuites>`;
const BIEN = '<testcase name="bien" time="0.1"/>';
const falla = (nombre) => `<testcase name="${nombre}"><failure message="x">detalle interno</failure></testcase>`;
const api = (casos) => JSON.stringify({ casos });

/** Reportes de las cuatro suites, todas correctas. Cada prueba reemplaza lo que le interesa. */
const CORRECTOS = {
  "frontend-tests/junit.xml": junit(BIEN),
  "backend-tests/junit.xml": junit(BIEN),
  "api-tests/resumen.json": api([{ caso: "CP-026", correctas: 4, fallos: [] }]),
  "qa-smoke/junit.xml": junit(BIEN),
};

function resumen(t, archivos, env = {}) {
  const carpeta = mkdtempSync(join(tmpdir(), "gv-resumen-"));
  t.after(() => rmSync(carpeta, { recursive: true, force: true }));
  for (const [nombre, texto] of Object.entries({ ...CORRECTOS, ...archivos })) {
    if (texto === null) continue;
    mkdirSync(dirname(join(carpeta, nombre)), { recursive: true });
    writeFileSync(join(carpeta, nombre), texto);
  }
  const { status, stdout, stderr } = spawnSync(process.execPath, [script, carpeta], {
    encoding: "utf8",
    env: { ...process.env, RESULTADO_CI: "success", COMMIT: "", URL_EJECUCION: "", ...env },
  });
  assert.equal(status, 0, stderr);
  return stdout;
}

/** Texto que vería una persona: deshace las entidades numéricas. */
const visible = (texto) => texto.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)));

test("cuenta las pruebas correctas, fallidas y omitidas", (t) => {
  const texto = resumen(t, {
    "backend-tests/junit.xml": junit(
      `${BIEN}${BIEN}${falla("a")}<testcase name="b"><skipped type="skipped"/></testcase><testcase name="c"><error/></testcase>`,
    ),
  });
  assert.match(texto, /\| ❌ Backend \| 2 \| 2 \| 1 \|/);
  assert.match(texto, /\| ✅ Frontend \| 1 \| 0 \| 0 \|/);
});

test("cuenta las comprobaciones de API desde resumen.json", (t) => {
  const fallos = [{ peticion: "p", assertion: "CP-014 | responde 409", error: "detalle interno" }];
  const texto = resumen(t, {
    "api-tests/resumen.json": api([
      { caso: "CP-014", correctas: 3, fallos },
      { caso: "CP-026", correctas: 4, fallos: [] },
    ]),
  });
  assert.match(texto, /\| ❌ API \(comprobaciones\) \| 7 \| 1 \| 0 \|/);
  assert.match(visible(texto), /CP-014 \| responde 409/);
});

test("nombra las pruebas que fallaron, sin su mensaje de error", (t) => {
  const texto = resumen(t, { "frontend-tests/junit.xml": junit(falla("filtro &gt; vacío")) });
  assert.match(visible(texto), /<code>filtro > vacío<\/code>/);
  assert.doesNotMatch(texto, /detalle interno/);
});

test("lee nombres con > sin escapar y con el doble escape de node --test", (t) => {
  const texto = resumen(t, { "backend-tests/junit.xml": junit(falla("a > &amp;quot;b&amp;quot;")) });
  assert.match(visible(texto), /<code>a > "b"<\/code>/);
});

test("no toma como pruebas el texto dentro de CDATA", (t) => {
  const texto = resumen(t, {
    "qa-smoke/junit.xml": junit(
      `<testcase name="a"><system-out><![CDATA[</testcase><testcase name="x"><failure/></testcase>]]></system-out></testcase>`,
    ),
  });
  assert.match(texto, /\| ✅ E2E \(humo\) \| 1 \| 0 \| 0 \|/);
});

for (const [motivo, archivo] of [
  ["falta", null],
  ["está vacío", ""],
  ["no tiene pruebas", junit("")],
]) {
  test(`indica "sin reporte" cuando el archivo ${motivo}`, (t) => {
    const texto = resumen(t, { "backend-tests/junit.xml": archivo });
    assert.match(texto, /\| ⚠️ Backend \| sin reporte \| – \| – \|/);
    assert.doesNotMatch(texto, /Todas las pruebas pasaron/);
  });
}

test('indica "sin reporte" cuando el JSON de API no es válido', (t) => {
  for (const malo of ["{", "null", '{"casos":5}', '{"casos":[null]}', api([{ correctas: "<b>", fallos: [] }])]) {
    assert.match(resumen(t, { "api-tests/resumen.json": malo }), /⚠️ API \(comprobaciones\) \| sin reporte/);
  }
});

test("un nombre malicioso no agrega formato, enlaces, menciones ni líneas", (t) => {
  const nombre = "&lt;/code&gt;&lt;img src=x&gt; [a](http://x) @equipo **b** `c` | &#10;# título";
  const texto = resumen(t, { "backend-tests/junit.xml": junit(falla(nombre)) });
  const linea = texto.split("\n").find((l) => l.includes("img"));
  const contenido = /^- <code>(.*)<\/code>$/.exec(linea)[1];
  assert.doesNotMatch(contenido.replace(/&#\d+;/g, ""), /[^\p{L}\p{N} ]/u);
  assert.doesNotMatch(texto, /^# título/m);
});

test("limita la cantidad y el largo de los nombres para caber en un comentario", (t) => {
  const muchas = junit(falla("|".repeat(5000)).repeat(500));
  const texto = resumen(t, {
    "frontend-tests/junit.xml": muchas,
    "backend-tests/junit.xml": muchas,
    "qa-smoke/junit.xml": muchas,
  });
  assert.ok(texto.length < 60_000, `${texto.length} caracteres`);
  assert.match(texto, /y 490 más/);
});

test("avisa si CI falló aunque las pruebas pasaron", (t) => {
  assert.match(resumen(t, {}, { RESULTADO_CI: "failure" }), /CI falló fuera de estas pruebas/);
  const correcto = resumen(t, {});
  assert.match(correcto, /Todas las pruebas pasaron/);
  assert.doesNotMatch(correcto, /CI falló/);
});

test("enlaza la ejecución e indica el commit", (t) => {
  const texto = resumen(t, {}, { COMMIT: "5e770339613249d7581512a0c054a2164ea81aef", URL_EJECUCION: "https://e.test/1" });
  assert.match(texto, /`5e77033`/);
  assert.match(texto, /\[.*\]\(https:\/\/e\.test\/1\)/);
});
