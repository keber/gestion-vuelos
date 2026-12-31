// Escribe en Markdown los resultados de las pruebas de CI. Ver docs/convenciones.md#resultados-de-las-pruebas
// Uso: node scripts/resumen-pruebas.mjs <carpeta con los artifacts>
// Los reportes vienen del código del PR: son datos no confiables y nunca se ejecutan.
import { readFileSync } from "node:fs";
import path from "node:path";

const MAX_FALLOS = 10;
const MAX_LARGO = 150;

const SUITES = [
  { nombre: "Frontend", archivo: "frontend-tests/junit.xml", leer: leerJunit },
  { nombre: "Backend", archivo: "backend-tests/junit.xml", leer: leerJunit },
  // El JUnit de Newman no incluye lo que quedó sin ejecutar; resumen.json lo cuenta como fallo.
  { nombre: "API (comprobaciones)", archivo: "api-tests/resumen.json", leer: leerApi },
  { nombre: "E2E (humo)", archivo: "qa-smoke/junit.xml", leer: leerJunit },
];

const ENTIDADES = { lt: "<", gt: ">", quot: '"', apos: "'" };

/** `&amp;` va primero a propósito: node --test escapa dos veces las comillas de los nombres. */
function decodificar(texto) {
  return texto
    .replaceAll("&amp;", "&")
    .replace(/&(lt|gt|quot|apos);/g, (_, e) => ENTIDADES[e])
    .replace(/&#(x[\da-f]{1,6}|\d{1,7});/gi, (_, n) => {
      const codigo = Number(/^x/i.test(n) ? `0${n}` : n);
      return codigo <= 0x10ffff ? String.fromCodePoint(codigo) : "";
    });
}

function leerJunit(texto) {
  const xml = texto.replace(/<!\[CDATA\[[\s\S]*?\]\]>|<!--[\s\S]*?-->/g, "");
  const casos = [];
  // Un atributo puede traer ">" sin escapar, así que se leen completos.
  const etiquetas = /<(testcase|failure|error|skipped)\b((?:\s+[\w:.-]+="[^"]*")*)/g;
  for (const [, etiqueta, atributos] of xml.matchAll(etiquetas)) {
    if (etiqueta === "testcase") {
      const nombre = /\sname="([^"]*)"/.exec(atributos)?.[1] ?? "";
      casos.push({ nombre: decodificar(nombre), estado: "correcta" });
    } else if (casos.length > 0 && casos.at(-1).estado !== "fallo") {
      casos.at(-1).estado = etiqueta === "skipped" ? "omitida" : "fallo";
    }
  }
  return {
    correctas: casos.filter((c) => c.estado === "correcta").length,
    omitidas: casos.filter((c) => c.estado === "omitida").length,
    fallos: casos.filter((c) => c.estado === "fallo").map((c) => c.nombre),
  };
}

function leerApi(texto) {
  const { casos } = JSON.parse(texto);
  if (!casos.every((c) => Number.isSafeInteger(c.correctas))) throw new Error("Formato inesperado");
  return {
    correctas: casos.reduce((n, c) => n + c.correctas, 0),
    // La colección no admite omisiones: las informa como fallos.
    omitidas: 0,
    fallos: casos.flatMap((c) => c.fallos.map((f) => String(f.assertion))),
  };
}

/** Devuelve null si no hay un reporte utilizable, para no mostrarlo como correcto. */
function leerSuite(carpeta, { archivo, leer }) {
  try {
    const r = leer(readFileSync(path.join(carpeta, archivo), "utf8"));
    return r.correctas + r.omitidas + r.fallos.length > 0 ? r : null;
  } catch {
    return null;
  }
}

/** Solo deja letras, números y espacios; el resto va como entidad, que Markdown muestra sin interpretar. */
function escapar(texto) {
  const limpio = [...texto.replace(/[\p{C}\p{Z}]+/gu, " ").trim()];
  const corto = limpio.length > MAX_LARGO ? [...limpio.slice(0, MAX_LARGO), "…"] : limpio;
  return corto.map((c) => (/[\p{L}\p{N} ]/u.test(c) ? c : `&#${c.codePointAt(0)};`)).join("");
}

function redactar(suites, { resultadoCi, commit, url }) {
  const lineas = ["### Resultados de las pruebas", ""];
  const conFallos = suites.filter((s) => s.resultado?.fallos.length > 0);
  const sinReporte = suites.some((s) => !s.resultado);

  if (conFallos.length > 0) lineas.push("❌ **Hay pruebas que fallaron.**");
  else if (sinReporte) lineas.push("⚠️ **Falta el reporte de una o más suites.**");
  else lineas.push("✅ **Todas las pruebas pasaron.**");
  if (resultadoCi !== "success" && conFallos.length === 0) {
    lineas.push("", "❌ CI falló fuera de estas pruebas. Revisa los checks.");
  }

  lineas.push("", "| Suite | Pasaron | Fallaron | Omitidas |", "|---|---:|---:|---:|");
  for (const { nombre, resultado: r } of suites) {
    lineas.push(
      r
        ? `| ${r.fallos.length > 0 ? "❌" : "✅"} ${nombre} | ${r.correctas} | ${r.fallos.length} | ${r.omitidas} |`
        : `| ⚠️ ${nombre} | sin reporte | – | – |`,
    );
  }

  for (const { nombre, resultado } of conFallos) {
    lineas.push("", `**${nombre}: pruebas que fallaron**`, "");
    lineas.push(...resultado.fallos.slice(0, MAX_FALLOS).map((f) => `- <code>${escapar(f)}</code>`));
    const resto = resultado.fallos.length - MAX_FALLOS;
    if (resto > 0) lineas.push(`- y ${resto} más`);
  }

  const pie = [];
  if (commit) pie.push(`Commit \`${commit.slice(0, 7)}\``);
  if (url) pie.push(`[Ver la ejecución y descargar los reportes](${url})`);
  if (pie.length > 0) lineas.push("", pie.join(" · "));
  return `${lineas.join("\n")}\n`;
}

const carpeta = process.argv[2];
if (!carpeta) throw new Error("Uso: node scripts/resumen-pruebas.mjs <carpeta>");
process.stdout.write(
  redactar(
    SUITES.map((s) => ({ nombre: s.nombre, resultado: leerSuite(carpeta, s) })),
    {
      resultadoCi: process.env.RESULTADO_CI,
      commit: process.env.COMMIT,
      url: process.env.URL_EJECUCION,
    },
  ),
);
