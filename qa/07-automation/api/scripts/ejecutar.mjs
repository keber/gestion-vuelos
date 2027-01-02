// Ejecuta la colección contra una API ya levantada y deja los reportes en reportes/.
// Uso: QA_ADMIN_CLAVE=... npm run test:entorno -- [local|dev|qa] [carpeta ...]
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

import newman from "newman";

import { listarComprobaciones, listarPeticiones } from "./verificar-coleccion.mjs";

const RAIZ = path.resolve(import.meta.dirname, "..");
const REPORTES = path.join(RAIZ, "reportes");
const leerJson = (archivo) => JSON.parse(readFileSync(path.join(RAIZ, archivo), "utf8"));
/**
 * Oculta contraseñas, hashes y tokens: los reportes se publican como artifact.
 * Un mensaje de error puede traer solo el comienzo del valor, así que basta con sus 8 primeros caracteres.
 */
export function ocultar(texto, secretos) {
  const conocidos = [...secretos]
    .filter((s) => s.length >= 8)
    .map((s) => `${s.slice(0, 8).replace(/[^\w]/g, "\\$&")}[\\w./+=-]*`);
  const patrones = [...conocidos, "[a-f0-9]{32,}", "\\$2[aby]\\$[./\\w$]+"];
  return texto.replace(new RegExp(patrones.join("|"), "g"), "[oculto]");
}

/**
 * Agrupa el resultado por caso. Además de las comprobaciones que fallaron, cuenta como fallo todo
 * lo que dejaría la ejecución en verde sin haber probado: errores fuera de una comprobación,
 * comprobaciones omitidas y peticiones o comprobaciones que no se ejecutaron.
 */
export function evaluar(peticiones, run) {
  const casos = new Map();
  const obtener = (caso) => {
    if (!casos.has(caso)) casos.set(caso, { caso, correctas: 0, fallos: [] });
    return casos.get(caso);
  };
  const fallar = (caso, peticion, assertion, error) =>
    obtener(caso).fallos.push({ peticion, assertion, error });

  const evaluadas = new Map();
  for (const { item, assertions = [] } of run.executions) {
    evaluadas.set(item.name, new Set(assertions.map((a) => a.assertion)));
    for (const { assertion, error, skipped } of assertions) {
      const caso = assertion.split(" | ")[0];
      if (error) fallar(caso, item.name, assertion, error.message);
      else if (skipped) fallar(caso, item.name, assertion, "la comprobación se omitió");
      else obtener(caso).correctas++;
    }
  }
  for (const { error, at = "", source } of run.failures) {
    // Las que fallan dentro de una comprobación ya se contaron arriba.
    if (!at.startsWith("assertion:")) {
      fallar("Ejecución", source?.name ?? "", error.name, error.message);
    }
  }
  for (const peticion of peticiones) {
    const vistas = evaluadas.get(peticion.name);
    if (!vistas) {
      fallar("Ejecución", peticion.name, "se ejecuta la petición", "no se ejecutó");
      continue;
    }
    for (const nombre of listarComprobaciones(peticion)) {
      if (!vistas.has(nombre)) {
        fallar("Ejecución", peticion.name, nombre, "la comprobación no se evaluó");
      }
    }
  }
  return [...casos.values()].sort((a, b) => a.caso.localeCompare(b.caso));
}

const escapar = (t) => String(t).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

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
  const coleccion = leerJson("gestion-vuelos.postman_collection.json");
  // La carpeta 0 obtiene los tokens que usan las demás.
  if (carpetas.length > 0) {
    const elegidas = ["0. Preparación", ...carpetas, "9. Cierre"];
    const falta = elegidas.find((c) => !coleccion.item.some((i) => i.name === c));
    if (falta) throw new Error(`No existe la carpeta "${falta}"`);
    coleccion.item = coleccion.item.filter((i) => elegidas.includes(i.name));
  }

  const secretos = new Set([clave]);
  const { run } = await new Promise((resolver, rechazar) => {
    const ejecucion = newman.run(
      {
        collection: coleccion,
        environment: variables,
        reporters: ["junit"],
        reporter: { junit: { export: junit } },
        timeoutRequest: 10_000,
      },
      (error, resultado) => (error ? rechazar(error) : resolver(resultado)),
    );
    // Los tokens y las contraseñas al azar solo se conocen mientras se ejecuta.
    ejecucion.on("request", (_error, { response }) => {
      const token = /"token":"([^"]+)"/.exec(response?.text() ?? "")?.[1];
      if (token) secretos.add(token);
    });
    ejecucion.on("test", (_error, { executions = [] }) => {
      for (const { result } of executions) {
        for (const [key, value] of Object.entries(result.environment.toObject())) {
          if (/^(clave|token)/.test(key) && value) secretos.add(String(value));
        }
      }
    });
  });

  const casos = evaluar(listarPeticiones(coleccion.item), run);
  const resumen = {
    fecha: new Date().toISOString(),
    entorno,
    version: `${salud.version} (${salud.commit})`,
    peticiones: run.stats.requests.total,
    comprobaciones: run.stats.assertions.total,
    fallos: casos.reduce((n, c) => n + c.fallos.length, 0),
    casos,
  };
  const guardar = (nombre, texto) =>
    writeFileSync(path.join(REPORTES, nombre), ocultar(texto, secretos));
  guardar("resumen.json", JSON.stringify(resumen, null, 2) + "\n");
  guardar("resumen.html", reporteHtml(resumen));
  guardar("junit.xml", readFileSync(junit, "utf8"));

  for (const f of casos.flatMap((c) => c.fallos)) {
    console.log(ocultar(`FALLA  ${f.assertion}\n       ${f.peticion}: ${f.error}`, secretos));
  }
  console.log(
    `${resumen.peticiones} peticiones, ${resumen.comprobaciones} comprobaciones, ${resumen.fallos} fallos. Versión ${resumen.version}`,
  );

  return resumen.fallos === 0 && run.failures.length === 0 && resumen.comprobaciones > 0;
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
