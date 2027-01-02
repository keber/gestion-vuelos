import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const raiz = fileURLToPath(new URL("../..", import.meta.url));
const script = join(raiz, "scripts/candidato.mjs");

/**
 * Repositorio temporal con las ramas develop, qa y main. Si se indica `final`, esa versión ya está
 * publicada: su tag queda en el merge de main, que no es ancestro de develop.
 */
function proyecto(t, final) {
  const carpeta = mkdtempSync(join(tmpdir(), "gv-candidato-"));
  t.after(() => rmSync(carpeta, { recursive: true, force: true }));
  const git = (...args) =>
    execFileSync(
      "git",
      ["-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false", ...args],
      { cwd: carpeta, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
    ).trim();
  let n = 0;
  /** Commit con un archivo distinto cada vez, para que cambie el tree. */
  const cambio = (mensaje) => {
    writeFileSync(join(carpeta, `archivo-${++n}.txt`), String(n));
    git("add", "-A");
    git("commit", "-q", "-m", mensaje);
  };
  const promover = (origen, destino) => {
    git("checkout", "-q", destino);
    git("merge", "-q", "--no-ff", "-m", `Merge ${origen}`, origen);
  };
  /** Lleva el commit a producción y lo publica. */
  const publicar = (origen, version) => {
    promover(origen, "qa");
    promover("qa", "main");
    git("tag", version);
    git("checkout", "-q", "develop");
  };
  const ejecutar = (args, proxima = "") => {
    git("update-ref", "refs/remotes/origin/develop", "develop");
    return spawnSync(process.execPath, [script, ...args], {
      cwd: carpeta,
      encoding: "utf8",
      env: { ...process.env, PROXIMA_VERSION: proxima },
    });
  };

  git("init", "-q", "-b", "develop");
  copyFileSync(join(raiz, "cliff.toml"), join(carpeta, "cliff.toml"));
  cambio("docs: inicio [GV-1]");
  git("branch", "qa");
  git("branch", "main");
  if (final) {
    cambio("feat: base [GV-1]");
    publicar("develop", final);
  }
  return { git, cambio, promover, publicar, ejecutar };
}

function correcto(r, candidato) {
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout, `candidato=${candidato}\nversion=${candidato.replace(/-rc.*/, "")}\n`);
}

function fallo(r, ...textos) {
  assert.equal(r.status, 1, r.stderr);
  assert.equal(r.stdout, "");
  for (const texto of textos) assert.ok(r.stderr.includes(texto), `falta "${texto}" en: ${r.stderr}`);
}

// asignar

const casos = [
  ["sin versiones finales", null, ["feat: a [GV-1]"], [], "", "v0.1.0-rc.1"],
  ["solo documentación", "v0.2.0", ["docs: a [GV-1]"], [], "", "v0.2.1-rc.1"],
  ["una corrección", "v0.2.0", ["fix: a [GV-1]"], [], "", "v0.2.1-rc.1"],
  ["otra corrección", "v0.2.0", ["fix: a [GV-1]", "fix: b [GV-1]"], ["v0.2.1-rc.1"], "", "v0.2.1-rc.2"],
  ["una funcionalidad tras una corrección", "v0.2.0", ["fix: a [GV-1]", "feat: b [GV-1]"], ["v0.2.1-rc.1"], "", "v0.3.0-rc.1"],
  ["dos dígitos en el candidato", "v0.2.0", ["fix: a [GV-1]", "fix: b [GV-1]"], ["v0.2.1-rc.9", "v0.2.1-rc.10"], "", "v0.2.1-rc.11"],
  ["dos dígitos en la versión", "v0.10.0", ["fix: a [GV-1]"], [], "", "v0.10.1-rc.1"],
  ["un cambio incompatible en 0.x", "v0.2.0", ["feat(api)!: a [GV-1]"], [], "", "v0.3.0-rc.1"],
  ["un cambio incompatible desde 1.x", "v1.2.0", ["feat!: a [GV-1]"], [], "", "v2.0.0-rc.1"],
  ["una versión fijada", "v0.9.0", ["fix: a [GV-1]"], [], "v1.0.0", "v1.0.0-rc.1"],
  ["una versión fijada sin versiones finales", null, ["feat: a [GV-1]"], [], "v1.0.0", "v1.0.0-rc.1"],
];

for (const [nombre, final, commits, tags, proxima, esperado] of casos) {
  test(`asignar con ${nombre}: ${esperado}`, (t) => {
    const p = proyecto(t, final);
    commits.forEach((mensaje, i) => {
      p.cambio(mensaje);
      // Los candidatos previos van en el primer commit.
      if (i === 0) tags.forEach((tag) => p.git("tag", tag));
    });
    correcto(p.ejecutar(["asignar"], proxima), esperado);
  });
}

for (const proxima of ["v1.0.0", "v0.9.0"]) {
  test(`asignar ignora con un aviso PROXIMA_VERSION=${proxima} si ya existe v1.0.0`, (t) => {
    const p = proyecto(t, "v1.0.0");
    p.cambio("fix: a [GV-1]");
    const r = p.ejecutar(["asignar"], proxima);
    correcto(r, "v1.0.1-rc.1");
    assert.match(r.stderr, /PROXIMA_VERSION/);
  });
}

for (const proxima of ["1.0", "v1.0.0\nx", "v1.0.0-rc.1", "v01.0.0"]) {
  test(`asignar rechaza PROXIMA_VERSION=${JSON.stringify(proxima)}`, (t) => {
    const p = proyecto(t, "v0.2.0");
    p.cambio("fix: a [GV-1]");
    fallo(p.ejecutar(["asignar"], proxima), "PROXIMA_VERSION");
  });
}

test("asignar reutiliza el candidato vigente del commit", (t) => {
  const p = proyecto(t, "v0.2.0");
  p.cambio("feat: a [GV-1]");
  p.git("tag", "v0.3.0-rc.1");
  correcto(p.ejecutar(["asignar"]), "v0.3.0-rc.1");
});

test("asignar reutiliza el candidato del que salió la última versión", (t) => {
  const p = proyecto(t, "v0.2.0");
  p.cambio("feat: a [GV-1]");
  p.git("tag", "v0.3.0-rc.1");
  p.publicar("develop", "v0.3.0");
  correcto(p.ejecutar(["asignar"]), "v0.3.0-rc.1");
});

/** v0.3.0 salió de rc.1 mientras develop ya tenía rc.2, que venció. */
function vencido(t) {
  const p = proyecto(t, "v0.2.0");
  p.cambio("feat: a [GV-1]");
  p.git("tag", "v0.3.0-rc.1");
  p.cambio("feat: b [GV-1]");
  p.git("tag", "v0.3.0-rc.2");
  p.publicar("v0.3.0-rc.1", "v0.3.0");
  return p;
}

test("asignar renumera un commit cuyo candidato venció", (t) => {
  correcto(vencido(t).ejecutar(["asignar"]), "v0.4.0-rc.1");
});

test("asignar sin cambios nuevos usa el candidato publicado", (t) => {
  const p = proyecto(t, "v0.2.0");
  p.cambio("feat: a [GV-1]");
  p.git("tag", "v0.3.0-rc.1");
  p.publicar("develop", "v0.3.0");
  p.git("merge", "-q", "--ff-only", "main");
  correcto(p.ejecutar(["asignar"]), "v0.3.0-rc.1");
});

// elegir

test("qa y main eligen el candidato que reciben", (t) => {
  const p = proyecto(t, "v0.2.0");
  p.cambio("feat: a [GV-1]");
  p.git("tag", "v0.3.0-rc.1");
  p.promover("develop", "qa");
  correcto(p.ejecutar(["elegir"]), "v0.3.0-rc.1");
  p.promover("qa", "main");
  correcto(p.ejecutar(["elegir"]), "v0.3.0-rc.1");
});

test("elegir toma el candidato vigente de un commit renumerado", (t) => {
  const p = vencido(t);
  p.git("tag", "v0.4.0-rc.1");
  p.promover("develop", "qa");
  correcto(p.ejecutar(["elegir"]), "v0.4.0-rc.1");
});

test("elegir ordena los candidatos por número", (t) => {
  const p = proyecto(t, "v0.2.0");
  p.cambio("feat: a [GV-1]");
  p.git("tag", "v0.3.0-rc.9");
  p.git("tag", "v0.3.0-rc.10");
  p.promover("develop", "qa");
  correcto(p.ejecutar(["elegir"]), "v0.3.0-rc.10");
});

test("elegir conserva el candidato de qa aunque develop avance", (t) => {
  const p = proyecto(t, "v0.2.0");
  p.cambio("feat: a [GV-1]");
  p.git("tag", "v0.3.0-rc.1");
  p.promover("develop", "qa");
  p.git("checkout", "-q", "develop");
  p.cambio("feat: b [GV-1]");
  p.git("tag", "v0.3.0-rc.2");
  p.promover("qa", "main");
  correcto(p.ejecutar(["elegir"]), "v0.3.0-rc.1");
});

test("elegir en main ya publicado devuelve el mismo candidato", (t) => {
  const p = proyecto(t, "v0.2.0");
  p.cambio("feat: a [GV-1]");
  p.git("tag", "v0.3.0-rc.1");
  p.publicar("develop", "v0.3.0");
  p.git("checkout", "-q", "main");
  correcto(p.ejecutar(["elegir"]), "v0.3.0-rc.1");
});

test("elegir rechaza un candidato vencido", (t) => {
  const p = vencido(t);
  p.promover("develop", "qa");
  fallo(p.ejecutar(["elegir"]), "v0.3.0-rc.2", "venció", "Deploy de develop");
});

test("el error de un candidato vencido nombra su commit aunque develop haya avanzado", (t) => {
  const p = vencido(t);
  const commit = p.git("rev-parse", "develop");
  p.promover("develop", "qa");
  p.git("checkout", "-q", "develop");
  p.cambio("feat: c [GV-1]");
  p.git("tag", "v0.3.0-rc.3");
  p.git("checkout", "-q", "qa");
  fallo(p.ejecutar(["elegir"]), "v0.3.0-rc.2", commit.slice(0, 7), "Re-run all jobs");

  // Lo que pide el error resuelve la promoción.
  p.git("checkout", "-q", commit);
  correcto(p.ejecutar(["asignar"]), "v0.4.0-rc.1");
  p.git("tag", "v0.4.0-rc.1");
  p.git("checkout", "-q", "qa");
  correcto(p.ejecutar(["elegir"]), "v0.4.0-rc.1");
});

test("elegir rechaza un candidato menor que la última versión", (t) => {
  const p = proyecto(t, "v0.2.0");
  p.cambio("fix: a [GV-1]");
  p.git("tag", "v0.2.1-rc.1");
  p.promover("develop", "qa");
  p.git("checkout", "-q", "develop");
  p.cambio("feat: b [GV-1]");
  p.git("checkout", "-q", "main");
  p.git("merge", "-q", "--no-ff", "-m", "Merge", "develop");
  p.git("tag", "v0.3.0");
  p.git("checkout", "-q", "qa");
  fallo(p.ejecutar(["elegir"]), "v0.2.1-rc.1", "venció");
});

test("elegir rechaza un cambio directo en qa", (t) => {
  const p = proyecto(t, "v0.2.0");
  p.cambio("feat: a [GV-1]");
  p.git("tag", "v0.3.0-rc.1");
  p.promover("develop", "qa");
  p.cambio("fix: urgente [GV-1]");
  fallo(p.ejecutar(["elegir"]), "no está en develop", "develop → qa → main");
});

test("elegir rechaza una promoción con squash", (t) => {
  const p = proyecto(t, "v0.2.0");
  p.cambio("feat: a [GV-1]");
  p.git("tag", "v0.3.0-rc.1");
  p.git("checkout", "-q", "qa");
  p.git("merge", "-q", "--squash", "develop");
  p.git("commit", "-q", "-m", "feat: todo [GV-1]");
  fallo(p.ejecutar(["elegir"]), "v0.3.0-rc.1", "merge commit");
});

test("elegir pide esperar si develop aún no publicó el candidato", (t) => {
  const p = proyecto(t, "v0.2.0");
  p.cambio("feat: a [GV-1]");
  const commit = p.git("rev-parse", "--short", "develop");
  p.promover("develop", "qa");
  p.git("checkout", "-q", "develop");
  p.cambio("feat: b [GV-1]");
  p.git("checkout", "-q", "qa");
  fallo(p.ejecutar(["elegir"]), "todavía no tiene candidato", commit, "se canceló", "Re-run all jobs");
});

// comprobar

test("comprobar acepta el candidato elegido, también si su versión ya se publicó", (t) => {
  const p = proyecto(t, "v0.2.0");
  p.cambio("feat: a [GV-1]");
  p.git("tag", "v0.3.0-rc.1");
  p.promover("develop", "qa");
  p.promover("qa", "main");
  correcto(p.ejecutar(["comprobar", "v0.3.0-rc.1"]), "v0.3.0-rc.1");
  p.git("tag", "v0.3.0");
  correcto(p.ejecutar(["comprobar", "v0.3.0-rc.1"]), "v0.3.0-rc.1");
});

test("comprobar rechaza el candidato si otro publicó esa versión", (t) => {
  const p = proyecto(t, "v0.2.0");
  p.cambio("feat: a [GV-1]");
  p.git("tag", "v0.3.0-rc.1");
  p.cambio("feat: b [GV-1]");
  p.git("tag", "v0.3.0-rc.2");
  p.promover("develop", "qa");
  p.promover("qa", "main");
  correcto(p.ejecutar(["comprobar", "v0.3.0-rc.2"]), "v0.3.0-rc.2");
  p.git("tag", "v0.3.0", "v0.3.0-rc.1");
  fallo(p.ejecutar(["comprobar", "v0.3.0-rc.2"]), "v0.3.0-rc.2", "venció");
});

test("comprobar rechaza un candidato con otro contenido o de otra rama", (t) => {
  const p = proyecto(t, "v0.2.0");
  p.cambio("feat: a [GV-1]");
  p.git("tag", "v0.3.0-rc.1");
  p.cambio("feat: b [GV-1]");
  fallo(p.ejecutar(["comprobar", "v0.3.0-rc.1"]), "v0.3.0-rc.1");
  p.git("tag", "v0.3.0-rc.2");
  p.git("checkout", "-q", "qa");
  fallo(p.ejecutar(["comprobar", "v0.3.0-rc.2"]), "v0.3.0-rc.2");
});

for (const [args, texto] of [
  [["comprobar", "v9.9.9-rc.1"], "No existe el candidato v9.9.9-rc.1"],
  [["comprobar", "v0.2.0"], "Uso:"],
  [["comprobar"], "Uso:"],
  [["otro"], "Uso:"],
  [[], "Uso:"],
]) {
  test(`termina con error: ${args.join(" ") || "sin comando"}`, (t) => {
    fallo(proyecto(t, "v0.2.0").ejecutar(args), texto);
  });
}
