// Valida los casos de qa/03-test-cases y muestra su cobertura.
// Los errores de formato terminan con código 1; la cobertura pendiente solo se informa.
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const RF = numerados("RF-AER-", 10);
const RN = numerados("RN-AER-", 7);
const DECISIONES = numerados("P-", 12);
const EPICAS = ["E1", "E2", "E3", "E4", "E5", "E6", "E8"];
const NIVEL_A_PRIORIDAD = { Alto: "Alta", Medio: "Media", Bajo: "Baja" };
const ORDEN = ["Baja", "Media", "Alta"];

const VALORES = {
  epica: EPICAS,
  prioridad: ORDEN,
  tipo: ["positivo", "negativo", "limite", "permisos", "exploratorio"],
  origen: ["REQUISITO", "CONTRATO", "OBSERVADO"],
  automatizacion: ["api", "e2e", "api+e2e", "performance", "manual"],
  estado: ["borrador", "listo", "PENDING-CODE", "obsoleto"],
};
const CAMPOS = ["id", "titulo", "requisitos", "riesgos", "jira", "xray", ...Object.keys(VALORES)];
const LISTAS = ["requisitos", "riesgos"];

function numerados(prefijo, hasta) {
  return Array.from({ length: hasta }, (_, i) => prefijo + String(i + 1).padStart(2, "0"));
}

/** Lee el encabezado: líneas `clave: valor`, con listas entre corchetes. */
export function leerEncabezado(texto) {
  const bloque = /^---\r?\n([\s\S]*?)\r?\n---\r?\n/.exec(texto);
  if (!bloque) return null;
  const datos = {};
  for (const linea of bloque[1].split(/\r?\n/)) {
    const par = /^(\w+):\s*(.*)$/.exec(linea);
    if (!par) continue;
    const [, clave, valor] = par;
    datos[clave] = LISTAS.includes(clave)
      ? valor.replace(/^\[|\]$/g, "").split(",").map((v) => v.trim()).filter(Boolean)
      : valor.trim();
  }
  return datos;
}

/** Riesgos abiertos de la matriz: { "R-06": { tipo, prioridad } }. */
export function leerRiesgos(matriz) {
  const riesgos = {};
  for (const [, id, tipo, nivel] of matriz.matchAll(
    /^\| (R-\d+) \| (\S+) \|.*\| \**\d (Alto|Medio|Bajo)\** \|$/gm,
  )) {
    riesgos[id] = { tipo, prioridad: NIVEL_A_PRIORIDAD[nivel] };
  }
  return riesgos;
}

/** Casos mínimos por épica del plan de pruebas: { E1: 7, … }. */
export function leerMinimos(plan) {
  return Object.fromEntries(
    [...plan.matchAll(/^\| (E\d) \|.*\| (\d+) \|$/gm)].map(([, epica, n]) => [epica, Number(n)]),
  );
}

export function validarCaso(archivo, texto, riesgos) {
  const caso = leerEncabezado(texto);
  if (!caso) return { errores: ["falta el encabezado entre líneas ---"] };
  const errores = [];

  for (const campo of CAMPOS) if (!(campo in caso)) errores.push(`falta el campo "${campo}"`);
  for (const [campo, validos] of Object.entries(VALORES)) {
    if (campo in caso && !validos.includes(caso[campo])) {
      errores.push(`${campo}: "${caso[campo]}" no es válido. Usa ${validos.join(", ")}`);
    }
  }
  if (!/^CP-\d{3,}$/.test(caso.id ?? "")) errores.push(`id: "${caso.id}" no tiene el formato CP-XXX`);
  if (archivo !== `${caso.id}.md`) errores.push(`el archivo debe llamarse ${caso.id}.md`);
  if (!caso.titulo) errores.push("el título está vacío");
  if (!/^GV-[1-9]\d*$/.test(caso.jira ?? "")) errores.push(`jira: "${caso.jira}" no es una clave GV-XX`);
  if (caso.xray && !/^GV-[1-9]\d*$/.test(caso.xray)) errores.push(`xray: "${caso.xray}" no es una clave GV-XX`);

  const requisitos = caso.requisitos ?? [];
  for (const r of requisitos) {
    if (![...RF, ...RN, ...DECISIONES].includes(r)) errores.push(`requisitos: ${r} no existe`);
  }
  if (!requisitos.some((r) => /^R[FN]-/.test(r))) errores.push("requisitos: falta al menos un RF o RN");

  const conocidos = (caso.riesgos ?? []).filter((r) => {
    if (!riesgos[r]) errores.push(`riesgos: ${r} no está abierto en la matriz`);
    return riesgos[r];
  });
  if (conocidos.length > 0) {
    const mayor = conocidos.map((r) => riesgos[r].prioridad).sort((a, b) => ORDEN.indexOf(b) - ORDEN.indexOf(a))[0];
    if (caso.prioridad !== mayor) errores.push(`prioridad: debe ser ${mayor}, según ${conocidos.join(", ")}`);
  }
  if (!/^\| Paso \| Acción \| Resultado esperado \|$/m.test(texto) || !/^\| 1 \| \S/m.test(texto)) {
    errores.push("falta la tabla de pasos con al menos un paso");
  }
  return { caso, errores };
}

/** Lo que falta para cumplir la regla de cobertura. */
export function revisarCobertura(casos, riesgos, minimos) {
  const vigentes = casos.filter((c) => c.estado !== "obsoleto");
  const faltantes = [];
  for (const [epica, minimo] of Object.entries(minimos)) {
    const n = vigentes.filter((c) => c.epica === epica).length;
    if (n < minimo) faltantes.push(`${epica}: ${n} de ${minimo} casos mínimos`);
  }
  for (const r of [...RF, ...RN]) {
    if (!vigentes.some((c) => c.requisitos.includes(r))) faltantes.push(`${r}: sin casos`);
  }
  for (const [id, { tipo, prioridad }] of Object.entries(riesgos)) {
    if (tipo !== "Producto" || prioridad !== "Alta") continue;
    const tipos = vigentes.filter((c) => c.riesgos.includes(id)).map((c) => c.tipo);
    if (!tipos.includes("positivo") && !tipos.includes("permisos")) {
      faltantes.push(`${id}: riesgo alto sin caso positivo`);
    }
    if (!tipos.some((t) => ["negativo", "limite", "permisos"].includes(t))) {
      faltantes.push(`${id}: riesgo alto sin caso negativo`);
    }
  }
  return faltantes;
}

export function validarCarpeta(raiz) {
  const leer = (ruta) => readFileSync(path.join(raiz, ruta), "utf8");
  const riesgos = leerRiesgos(leer("docs/qa/matriz-riesgos.md"));
  const minimos = leerMinimos(leer("docs/qa/plan-de-pruebas.md"));
  const errores = [];
  // Si cambia el formato de esas tablas, es mejor fallar que validar contra nada.
  if (Object.keys(riesgos).length === 0) errores.push("docs/qa/matriz-riesgos.md: no se reconocen los riesgos");
  if (Object.keys(minimos).length !== EPICAS.length) {
    errores.push("docs/qa/plan-de-pruebas.md: no se reconocen los mínimos por épica");
  }

  const carpeta = "qa/03-test-cases";
  const casos = [];
  for (const archivo of readdirSync(path.join(raiz, carpeta)).sort()) {
    if (archivo === "README.md" || archivo.startsWith(".")) continue;
    const { caso, errores: propios } = validarCaso(archivo, leer(`${carpeta}/${archivo}`), riesgos);
    errores.push(...propios.map((e) => `${carpeta}/${archivo}: ${e}`));
    if (caso && propios.length === 0) casos.push(caso);
  }
  return { casos, errores, faltantes: revisarCobertura(casos, riesgos, minimos) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { casos, errores, faltantes } = validarCarpeta(path.resolve(import.meta.dirname, "../.."));
  const contar = (campo) =>
    Object.entries(Object.groupBy(casos, (c) => c[campo])).map(([k, v]) => `${k} ${v.length}`).join(", ");
  console.log(`${casos.length} casos válidos`);
  for (const campo of ["epica", "prioridad", "tipo", "estado"]) console.log(`  ${campo}: ${contar(campo)}`);
  if (faltantes.length > 0) console.log(`\nCobertura pendiente (no bloquea):\n  ${faltantes.join("\n  ")}`);
  if (errores.length > 0) {
    console.error(`\nErrores:\n  ${errores.join("\n  ")}`);
    process.exitCode = 1;
  }
}
