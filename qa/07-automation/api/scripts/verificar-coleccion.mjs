// Revisa la colección y los entornos sin ejecutarlos. CI lo usa antes de Newman.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const RAIZ = path.resolve(import.meta.dirname, "..");
const CASOS = path.resolve(RAIZ, "../../03-test-cases");
const CONTRATO = path.resolve(RAIZ, "../../../contracts/openapi.yaml");

/** Rutas del contrato: [{ metodo: "GET", patron: /^\/vuelos\/[^/]+$/ }]. */
export function leerRutas(yaml) {
  const rutas = [];
  let ruta;
  for (const linea of yaml.split("\n")) {
    ruta = /^  (\/\S*):$/.exec(linea)?.[1] ?? (/^\S/.test(linea) ? undefined : ruta);
    const metodo = /^    (get|post|put|patch|delete):$/.exec(linea)?.[1];
    if (ruta && metodo) {
      const patron = new RegExp(`^${ruta.replace(/\{[^}]+\}/g, "[^/]+")}$`);
      rutas.push({ metodo: metodo.toUpperCase(), patron });
    }
  }
  return rutas;
}

/** Todas las peticiones, sin las carpetas. */
export const listarPeticiones = (items) =>
  items.flatMap((item) => (item.item ? listarPeticiones(item.item) : [item]));

const codigoDePruebas = (item) =>
  (item.event ?? [])
    .filter((e) => e.listen === "test")
    .flatMap((e) => e.script.exec)
    .join("\n");

/** Nombres de las comprobaciones propias de una petición. */
export const listarComprobaciones = (item) =>
  [...codigoDePruebas(item).matchAll(/pm\.test\(\s*["'`]([^"'`]*)/g)].map((m) => m[1]);

export function revisarColeccion(coleccion, { rutas, existeCaso }) {
  const errores = [];
  const nombres = new Set();
  const recorrer = (items) => {
    for (const item of items) {
      if (item.item) {
        recorrer(item.item);
        continue;
      }
      const error = (texto) => errores.push(`"${item.name}": ${texto}`);
      if (nombres.has(item.name)) error("el nombre está repetido");
      nombres.add(item.name);

      const [caso, resto] = item.name.split(" | ");
      if (!resto) error('el nombre debe ser "CP-XXX | qué comprueba"');
      else if (caso !== "Preparación" && !existeCaso(caso)) error(`no existe el caso ${caso}`);

      const codigo = codigoDePruebas(item);
      const comprobaciones = listarComprobaciones(item);
      if (/pm\.test\.skip/.test(codigo)) error("omite una comprobación");
      if (comprobaciones.length === 0) error("no tiene comprobaciones");
      if (!/to\.have\.status\(\d{3}\)/.test(codigo)) error("no comprueba el código HTTP");
      for (const c of comprobaciones) {
        if (!c.startsWith(`${caso} | `)) error(`la comprobación "${c}" no comienza con ${caso}`);
      }

      const { method, url, auth } = item.request;
      const [prefijo, ...segmentos] = url.path;
      const ruta = `/${segmentos.join("/")}`;
      if (url.host.join(".") !== "{{baseUrl}}" || prefijo !== "api") {
        error("la dirección debe comenzar con {{baseUrl}}/api");
      }
      if (!rutas.some((r) => r.metodo === method && r.patron.test(ruta))) {
        error(`${method} ${ruta} no está en el contrato`);
      }
      const token = auth?.bearer?.find((b) => b.key === "token")?.value;
      if (token && !/^\{\{\w+\}\}$|^f{64}$|^abc$/.test(token)) error("tiene un token escrito");
    }
  };
  recorrer(coleccion.item);
  if (/\$2[aby]\$/.test(JSON.stringify(coleccion))) errores.push("la colección tiene un hash");
  if (coleccion.variable?.length)
    errores.push("las variables van en el entorno, no en la colección");
  return { errores, peticiones: nombres.size };
}

export function revisarEntorno(nombre, entorno) {
  const errores = [];
  for (const { key, value } of entorno.values) {
    if (!["baseUrl", "adminUsuario", "adminClave"].includes(key)) {
      errores.push(`${nombre}: "${key}" se crea al ejecutar y no debe guardarse`);
    }
    if (key === "adminClave" && value !== "") errores.push(`${nombre}: tiene una contraseña`);
    if (key === "baseUrl" && value.includes("//gestion-vuelos.")) {
      errores.push(`${nombre}: apunta a producción`);
    }
  }
  return errores;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const leer = (archivo) => JSON.parse(readFileSync(path.join(RAIZ, archivo), "utf8"));
  const { errores, peticiones } = revisarColeccion(leer("gestion-vuelos.postman_collection.json"), {
    rutas: leerRutas(readFileSync(CONTRATO, "utf8")),
    existeCaso: (caso) => /^CP-\d{3,}$/.test(caso) && existsSync(path.join(CASOS, `${caso}.md`)),
  });
  for (const archivo of readdirSync(path.join(RAIZ, "entornos"))) {
    errores.push(...revisarEntorno(archivo, leer(`entornos/${archivo}`)));
  }
  for (const error of errores) console.error(error);
  console.log(
    errores.length === 0 ? `${peticiones} peticiones correctas` : `${errores.length} errores`,
  );
  process.exitCode = errores.length === 0 ? 0 : 1;
}
