// Candidatos de versión (vX.Y.Z-rc.N) del commit actual. Ver docs/despliegue.md#versiones
//   asignar               develop: el candidato del commit, nuevo o ya existente
//   elegir                qa y main: el candidato que corresponde al contenido recibido
//   comprobar <candidato> justo antes de desplegar: falla si dejó de estar vigente
// Solo lee el repositorio. Necesita todo el historial y los tags.
import { execFileSync, spawnSync } from "node:child_process";

const FINAL = /^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const CANDIDATO = /^(v(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*))-rc\.([1-9]\d*)$/;

class Rechazo extends Error {}

const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();
const lineas = (texto) => texto.split("\n").filter(Boolean);
const objetivo = (candidato) => CANDIDATO.exec(candidato)[1];
const contenido = (ref) => git("rev-parse", `${ref}^{tree}`);
const esAncestro = (ref, de) => spawnSync("git", ["merge-base", "--is-ancestor", ref, de]).status === 0;

/** Orden numérico: rc.10 es mayor que rc.9. */
function comparar(a, b) {
  const [x, y] = [a, b].map((v) => v.match(/\d+/g).map(Number));
  const i = x.findIndex((n, k) => n !== y[k]);
  return i < 0 ? 0 : x[i] - y[i];
}
const mayor = (versiones) => [...versiones].sort(comparar).at(-1);

const candidatosDe = (...filtro) =>
  lineas(git("tag", "--list", ...filtro)).filter((tag) => CANDIDATO.test(tag));

const finales = new Set(lineas(git("tag", "--list")).filter((tag) => FINAL.test(tag)));
/** La versión final más alta, sea o no ancestro de esta rama. */
const base = mayor(finales);

/** Su versión aún puede publicarse, o ya se publicó a partir de él. */
function estaVigente(candidato) {
  const version = objetivo(candidato);
  if (finales.has(version)) {
    return esAncestro(candidato, version) && contenido(candidato) === contenido(version);
  }
  return !base || comparar(version, base) > 0;
}

const corto = (ref) => git("rev-parse", "--short", `${ref}^{commit}`);

const vencio = (candidato) =>
  `El candidato ${candidato} venció: su versión ya se publicó con otro contenido o hay una posterior. ` +
  `Para asignarle otro, usa "Re-run all jobs" en el Deploy de develop del commit ${corto(candidato)}, ` +
  "y luego en este.";

function elegir() {
  const actual = contenido("HEAD");
  const iguales = (candidatos) => candidatos.filter((c) => contenido(c) === actual);

  const alcanzables = iguales(candidatosDe("--merged", "HEAD"));
  const vigente = mayor(alcanzables.filter(estaVigente));
  if (vigente) return vigente;
  if (alcanzables.length > 0) throw new Rechazo(vencio(mayor(alcanzables)));

  const fuera = mayor(iguales(candidatosDe()));
  if (fuera) {
    throw new Rechazo(
      `Este contenido es el del candidato ${fuera}, pero su commit no está en el historial. ` +
        "Las promociones deben integrarse con merge commit, no con squash ni rebase.",
    );
  }
  const enDevelop = lineas(git("log", "--format=%h %T", "refs/remotes/origin/develop"))
    .map((linea) => linea.split(" "))
    .find(([, tree]) => tree === actual);
  if (enDevelop) {
    throw new Rechazo(
      `Este contenido está en develop (commit ${enDevelop[0]}), pero todavía no tiene candidato. ` +
        'Espera a que termine el Deploy de ese commit o, si falló o se canceló, usa "Re-run all jobs" en él. ' +
        "Luego, reejecuta este.",
    );
  }
  throw new Rechazo(
    "Este contenido no está en develop, así que no tiene candidato. " +
      "Lleva el cambio por develop → qa → main.",
  );
}

function siguienteVersion() {
  const proxima = process.env.PROXIMA_VERSION;
  if (proxima) {
    if (!base || comparar(proxima, base) > 0) return proxima;
    console.error(`PROXIMA_VERSION (${proxima}) se ignora: no supera la última versión, ${base}.`);
  }
  // Con el rango explícito, git-cliff no necesita que la base sea ancestro de develop.
  const rango = base ? [`${base}..HEAD`] : [];
  const version = execFileSync("npx", ["--yes", "git-cliff@2.14.2", "--bumped-version", ...rango], {
    encoding: "utf8",
  }).trim();
  if (!FINAL.test(version) || (base && comparar(version, base) <= 0)) {
    throw new Rechazo(`No se pudo calcular la versión siguiente a ${base}: "${version}"`);
  }
  return version;
}

function asignar() {
  const proxima = process.env.PROXIMA_VERSION;
  if (proxima && !FINAL.test(proxima)) {
    throw new Rechazo(`PROXIMA_VERSION debe tener la forma vX.Y.Z y es "${proxima}"`);
  }
  const propio = mayor(candidatosDe("--points-at", "HEAD").filter(estaVigente));
  if (propio) return propio;
  if (base && git("rev-list", "--count", `${base}..HEAD`) === "0") return elegir();

  const version = siguienteVersion();
  const ultimo = mayor(candidatosDe().filter((c) => objetivo(c) === version));
  return `${version}-rc.${ultimo ? Number(CANDIDATO.exec(ultimo)[2]) + 1 : 1}`;
}

function comprobar(candidato) {
  if (!candidatosDe().includes(candidato)) throw new Rechazo(`No existe el candidato ${candidato}`);
  if (!esAncestro(candidato, "HEAD") || contenido(candidato) !== contenido("HEAD")) {
    throw new Rechazo(`El candidato ${candidato} no corresponde a este commit.`);
  }
  if (!estaVigente(candidato)) throw new Rechazo(vencio(candidato));
  return candidato;
}

try {
  const [comando, argumento] = process.argv.slice(2);
  let candidato;
  if (comando === "asignar") candidato = asignar();
  else if (comando === "elegir") candidato = elegir();
  else if (comando === "comprobar" && CANDIDATO.test(argumento)) candidato = comprobar(argumento);
  else throw new Rechazo("Uso: node scripts/candidato.mjs asignar | elegir | comprobar vX.Y.Z-rc.N");
  console.log(`candidato=${candidato}\nversion=${objetivo(candidato)}`);
} catch (error) {
  console.error(error instanceof Rechazo ? error.message : error);
  process.exitCode = 1;
}
