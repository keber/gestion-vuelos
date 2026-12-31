import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("../comentar-pruebas.sh", import.meta.url));

/** `gh` de reemplazo: responde los datos indicados aplicando el filtro --jq real y anota las escrituras. */
const GH = `#!/bin/sh
case "$*" in
  *"--method "*)
    metodo=; ruta=; cuerpo=
    while [ $# -gt 0 ]; do
      case "$1" in
        --method) metodo=$2; shift ;;
        -F) cuerpo=$(cat "\${2#body=@}"); shift ;;
        repos/*) ruta=$1 ;;
      esac
      shift
    done
    printf '%s %s\\n%s\\n' "$metodo" "$ruta" "$cuerpo" >> "$CARPETA/escrituras"
    exit 0 ;;
esac
archivo=pulls.json
case "$*" in *"/comments"*) archivo=comments.json ;; esac
while [ $# -gt 0 ]; do
  [ "$1" = --jq ] && filtro=$2
  shift
done
jq -r "$filtro" "$CARPETA/$archivo"
`;

const BOT = { login: "github-actions[bot]" };
const MARCA = "<!-- resultados-pruebas -->";

function comentar(t, { pulls, comments = [] }) {
  const carpeta = mkdtempSync(join(tmpdir(), "gv-comentario-"));
  t.after(() => rmSync(carpeta, { recursive: true, force: true }));
  writeFileSync(join(carpeta, "gh"), GH);
  chmodSync(join(carpeta, "gh"), 0o755);
  writeFileSync(join(carpeta, "pulls.json"), JSON.stringify(pulls));
  writeFileSync(join(carpeta, "comments.json"), JSON.stringify(comments));
  writeFileSync(join(carpeta, "resumen.md"), "resumen nuevo\n");
  writeFileSync(join(carpeta, "escrituras"), "");
  const { status, stderr } = spawnSync("sh", [script, join(carpeta, "resumen.md")], {
    encoding: "utf8",
    env: {
      ...process.env,
      PATH: `${carpeta}:${process.env.PATH}`,
      CARPETA: carpeta,
      GH_REPO: "o/r",
      COMMIT: "abc",
      DUENO: "o",
      RAMA: "feature/x",
    },
  });
  assert.equal(status, 0, stderr);
  return readFileSync(join(carpeta, "escrituras"), "utf8");
}

const PR = { number: 7, head: { sha: "abc" } };

test("crea el comentario si el PR no tiene uno", (t) => {
  assert.equal(
    comentar(t, { pulls: [PR] }),
    `POST repos/o/r/issues/7/comments\n${MARCA}\nresumen nuevo\n`,
  );
});

test("actualiza el comentario anterior", (t) => {
  const comments = [
    { id: 1, user: BOT, body: "otro" },
    { id: 2, user: BOT, body: `${MARCA}\nviejo` },
  ];
  assert.equal(
    comentar(t, { pulls: [PR], comments }),
    `PATCH repos/o/r/issues/comments/2\n${MARCA}\nresumen nuevo\n`,
  );
});

test("no toca el comentario de otra persona que copie la marca", (t) => {
  const comments = [{ id: 3, user: { login: "alguien" }, body: `${MARCA}\nfalso` }];
  assert.match(comentar(t, { pulls: [PR], comments }), /^POST /);
});

test("no comenta si el PR ya tiene un commit más nuevo", (t) => {
  assert.equal(comentar(t, { pulls: [{ number: 7, head: { sha: "def" } }] }), "");
});

test("no comenta si no hay un PR abierto", (t) => {
  assert.equal(comentar(t, { pulls: [] }), "");
});
