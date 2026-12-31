// Ejecuta la colección contra una API ya levantada y deja los reportes en reportes/.
// Uso: QA_ADMIN_CLAVE=... npm run test:entorno -- [local|dev|qa] [carpeta ...]
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

import newman from "newman";

const RAIZ = path.resolve(import.meta.dirname, "..");
const REPORTES = path.join(RAIZ, "reportes");
const leerJson = (archivo) => JSON.parse(readFileSync(path.join(RAIZ, archivo), "utf8"));
// Los reportes se publican como artifact: no deben llevar contraseñas, hashes ni tokens.
const ocultar = (texto, clave) =>
  texto
    .replaceAll(clave, "[oculto]")
    .replace(/\b[a-f0-9]{64}\b|Aa1[a-f0-9]{20}|\$2[aby]\$[./A-Za-z0-9$]+/gi, "[oculto]");
const escapar = (t) => String(t).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

/** Agrupa las comprobaciones por caso. El nombre comienza con CP-XXX. */
function porCaso(ejecuciones) {
  const casos = new Map();
  for (const { item, assertions = [] } of ejecuciones) {
    for (const { assertion, error } of assertions) {
      const caso = assertion.split(" | ")[0];
      if (!casos.has(caso)) casos.set(caso, { correctas: 0, fallos: [] });
      if (error)
        casos.get(caso).fallos.push({ peticion: item.name, assertion, error: error.message });
      else casos.get(caso).correctas++;
    }
  }
  return [...casos].sort(([a], [b]) => a.localeCompare(b));
}

function reporteHtml(resumen) {
  const filas = resumen.casos
    .map(
      (c) =>
        `<tr><td>${escapar(c.caso)}</td><td>${c.correctas}</td><td>${c.fallos.length}</td></tr>`,
    )
    .join("");
  const fallos = resumen.casos
    .flatMap((c) => c.fallos)
    .map(
      (f) =>
        `<li><b>${escapar(f.assertion)}</b><br>${escapar(f.peticion)}: ${escapar(f.error)}</li>`,
    )
    .join("");
  return `<!doctype html><html lang="es"><meta charset="utf-8"><title>Pruebas de API</title>
<style>body{font:16px system-ui;margin:2rem;max-width:60rem}td,th{padding:.3rem 1rem;border-bottom:1px solid #ccc;text-align:left}</style>
<h1>Pruebas de API</h1>
<p>${escapar(resumen.fecha)} · entorno ${escapar(resumen.entorno)} · versión ${escapar(resumen.version)}</p>
<p>${resumen.peticiones} peticiones, ${resumen.comprobaciones} comprobaciones, <b>${resumen.fallos} fallos</b>.</p>
<table><tr><th>Caso</th><th>Correctas</th><th>Fallos</th></tr>${filas}</table>
${fallos ? `<h2>Fallos</h2><ul>${fallos}</ul>` : ""}</html>\n`;
}

/** Devuelve true si todo pasó. `baseUrl` y `clave` reemplazan los valores del entorno. */
export async function ejecutar({ entorno = "local", carpetas = [], baseUrl, clave }) {
  if (!["local", "dev", "qa"].includes(entorno)) {
    throw new Error(
      "El entorno debe ser local, dev o qa. No se ejecuta en producción ni en el mock",
    );
  }
  if (!clave) throw new Error("Falta QA_ADMIN_CLAVE, la contraseña del Administrador");

  const variables = leerJson(`entornos/${entorno}.postman_environment.json`);
  const asignar = (key, value) => (variables.values.find((v) => v.key === key).value = value);
  asignar("adminClave", clave);
  if (baseUrl) asignar("baseUrl", baseUrl);
  if (process.env.QA_ADMIN_USUARIO) asignar("adminUsuario", process.env.QA_ADMIN_USUARIO);

  const raizApi = variables.values.find((v) => v.key === "baseUrl").value;
  const salud = await (await fetch(`${raizApi}/api/health`)).json();
  if (salud.entorno !== entorno) {
    throw new Error(`La API informa el entorno "${salud.entorno}" y se esperaba "${entorno}"`);
  }

  rmSync(REPORTES, { recursive: true, force: true });
  mkdirSync(REPORTES, { recursive: true });
  const junit = path.join(REPORTES, "junit.xml");
  const { run } = await new Promise((resolver, rechazar) =>
    newman.run(
      {
        collection: leerJson("gestion-vuelos.postman_collection.json"),
        environment: variables,
        // La carpeta 0 obtiene los tokens que usan las demás.
        folder: carpetas.length > 0 ? ["0. Preparación", ...carpetas, "9. Cierre"] : undefined,
        reporters: ["junit"],
        reporter: { junit: { export: junit } },
        timeoutRequest: 10_000,
      },
      (error, resultado) => (error ? rechazar(error) : resolver(resultado)),
    ),
  );

  const casos = porCaso(run.executions).map(([caso, datos]) => ({ caso, ...datos }));
  // Un error en un script o una petición sin respuesta también es un fallo.
  const otros = run.failures.filter((f) => f.error.name !== "AssertionError");
  if (otros.length > 0) {
    casos.push({
      caso: "Ejecución",
      correctas: 0,
      fallos: otros.map((f) => ({
        peticion: f.source?.name ?? "",
        assertion: f.error.name,
        error: f.error.message,
      })),
    });
  }
  const resumen = {
    fecha: new Date().toISOString(),
    entorno,
    version: salud.version,
    peticiones: run.stats.requests.total,
    comprobaciones: run.stats.assertions.total,
    fallos: casos.reduce((n, c) => n + c.fallos.length, 0),
    casos,
  };
  const guardar = (nombre, texto) =>
    writeFileSync(path.join(REPORTES, nombre), ocultar(texto, clave));
  guardar("resumen.json", JSON.stringify(resumen, null, 2) + "\n");
  guardar("resumen.html", reporteHtml(resumen));
  guardar("junit.xml", readFileSync(junit, "utf8"));

  for (const f of casos.flatMap((c) => c.fallos)) {
    console.log(ocultar(`FALLA  ${f.assertion}\n       ${f.peticion}: ${f.error}`, clave));
  }
  console.log(
    `${resumen.peticiones} peticiones, ${resumen.comprobaciones} comprobaciones, ${resumen.fallos} fallos. Versión ${salud.version}`,
  );

  return resumen.fallos === 0 && resumen.comprobaciones > 0;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [entorno, ...carpetas] = process.argv.slice(2);
  const correcto = await ejecutar({
    entorno,
    carpetas,
    baseUrl: process.env.BASE_URL,
    clave: process.env.QA_ADMIN_CLAVE,
  });
  process.exitCode = correcto ? 0 : 1;
}
