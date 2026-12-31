import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const raiz = fileURLToPath(new URL("../..", import.meta.url));
const script = join(raiz, "scripts/version-siguiente.sh");

/** Repositorio temporal: un commit inicial con `tag` (si hay) y los commits nuevos encima. */
function repositorio(t, tag, commits) {
  const carpeta = mkdtempSync(join(tmpdir(), "gv-release-"));
  t.after(() => rmSync(carpeta, { recursive: true, force: true }));
  const git = (...args) =>
    execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false", ...args], {
      cwd: carpeta,
      encoding: "utf8",
    });
  git("init", "-q");
  const commit = (mensaje) => git("commit", "-q", "--allow-empty", "-m", mensaje);
  if (tag) {
    commit("docs: inicio [GV-1]");
    git("tag", tag);
  }
  commits.forEach(commit);
  copyFileSync(join(raiz, "cliff.toml"), join(carpeta, "cliff.toml"));
  return { carpeta, git, commit };
}

function version(carpeta, proxima = "") {
  return spawnSync("sh", [script], {
    cwd: carpeta,
    encoding: "utf8",
    env: { ...process.env, PROXIMA_VERSION: proxima },
  });
}

function notas(carpeta, tag) {
  return execFileSync(
    "npx",
    ["--yes", "git-cliff@2.14.2", "--unreleased", "--strip", "header", "--tag", tag],
    { cwd: carpeta, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] },
  );
}

const casos = [
  ["el primer release", null, ["feat: a [GV-1]"], "", "v0.1.0"],
  ["solo documentación", "v0.1.0", ["docs: a [GV-1]"], "", "v0.1.1"],
  ["una corrección", "v0.1.0", ["fix: a [GV-1]"], "", "v0.1.1"],
  ["una funcionalidad y una corrección", "v0.1.0", ["feat: a [GV-1]", "fix: b [GV-1]"], "", "v0.2.0"],
  ["un cambio incompatible en 0.x", "v0.1.0", ["feat(api)!: a [GV-1]"], "", "v0.2.0"],
  ["un cambio incompatible desde 1.x", "v1.2.0", ["feat!: a [GV-1]"], "", "v2.0.0"],
  ["un commit fuera de la convención", "v0.1.0", ["cualquier cosa"], "", "v0.1.1"],
  ["dos dígitos en la versión", "v0.10.0", ["fix: a [GV-1]"], "", "v0.10.1"],
  ["nada nuevo", "v0.1.0", [], "", ""],
  ["una versión fijada", "v0.9.0", ["fix: a [GV-1]"], "v1.0.0", "v1.0.0"],
  ["una versión fijada ya publicada", "v1.0.0", ["fix: a [GV-1]"], "v1.0.0", "v1.0.1"],
  ["una versión fijada menor", "v1.0.0", ["fix: a [GV-1]"], "v0.9.0", "v1.0.1"],
  ["una versión fijada sin releases previos", null, ["feat: a [GV-1]"], "v1.0.0", "v1.0.0"],
];

for (const [nombre, tag, commits, proxima, esperada] of casos) {
  test(`versión con ${nombre}: ${esperada || "ninguna"}`, (t) => {
    const { carpeta } = repositorio(t, tag, commits);
    const r = version(carpeta, proxima);
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stdout.trim(), esperada);
  });
}

test("un commit anterior al último release no genera versión", (t) => {
  const { carpeta, git, commit } = repositorio(t, "v0.1.0", ["fix: a [GV-1]"]);
  commit("fix: b [GV-1]");
  git("tag", "v0.1.1");
  git("checkout", "-q", "HEAD~1");
  const r = version(carpeta);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout, "");
});

test("PROXIMA_VERSION mal escrita termina con error", (t) => {
  const { carpeta } = repositorio(t, "v0.1.0", ["fix: a [GV-1]"]);
  const r = version(carpeta, "1.0");
  assert.notEqual(r.status, 0);
  assert.equal(r.stdout, "");
  assert.match(r.stderr, /PROXIMA_VERSION/);
});

test("PROXIMA_VERSION con un salto de línea termina con error", (t) => {
  const { carpeta } = repositorio(t, "v0.1.0", ["fix: a [GV-1]"]);
  assert.notEqual(version(carpeta, "v1.0.0\nx").status, 0);
});

test("las notas destacan un cambio incompatible de cualquier tipo", (t) => {
  const { carpeta } = repositorio(t, "v1.0.0", [
    "feat: b [GV-2]",
    "refactor(api)!: quitar campo [GV-1]",
    "chore: c [GV-3]\n\nBREAKING CHANGE: cambia el puerto",
  ]);
  const texto = notas(carpeta, "v2.0.0");
  const incompatibles = texto.indexOf("### Cambios incompatibles");
  assert.ok(incompatibles >= 0 && incompatibles < texto.indexOf("### Funcionalidades"), texto);
  assert.match(texto, /\*\*api:\*\* quitar campo/);
  assert.match(texto, /- c \[/);
  assert.doesNotMatch(texto, /Sin cambios funcionales/);
});

test("las notas no llevan fecha: git-cliff la cambiaría en los CHANGELOG siguientes", (t) => {
  const { carpeta } = repositorio(t, "v0.1.0", ["fix: a [GV-1]"]);
  assert.match(notas(carpeta, "v0.1.1"), /^## v0\.1\.1$/m);
});

test("las notas sin feat ni fix lo indican", (t) => {
  const { carpeta } = repositorio(t, "v0.1.0", ["docs: guía [GV-1]"]);
  const texto = notas(carpeta, "v0.1.1");
  assert.match(texto, /Sin cambios funcionales\./);
  assert.doesNotMatch(texto, /guía/);
});

test("las notas agrupan, ordenan y enlazan a Jira", (t) => {
  const { carpeta } = repositorio(t, "v0.1.0", ["fix(db): b [GV-2]", "feat(api): a [GV-1]"]);
  const texto = notas(carpeta, "v0.2.0");
  assert.ok(texto.indexOf("### Funcionalidades") >= 0);
  assert.ok(texto.indexOf("### Funcionalidades") < texto.indexOf("### Correcciones"));
  assert.match(texto, /- \*\*api:\*\* a \[\[GV-1\]\(https:\/\/tpruebaqa\.atlassian\.net\/browse\/GV-1\)\]/);
  assert.doesNotMatch(texto, /Sin cambios funcionales/);
});
