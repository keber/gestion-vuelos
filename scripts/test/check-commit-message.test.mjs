import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("../check-commit-message.sh", import.meta.url));
const cumple = (mensaje) => spawnSync("sh", [script], { input: `${mensaje}\n` }).status === 0;

for (const mensaje of [
  "feat: a [GV-1]",
  "feat(api): a [GV-1]",
  "feat!: a [GV-1]",
  "feat(api)!: a [GV-1]",
]) {
  test(`acepta "${mensaje}"`, () => assert.equal(cumple(mensaje), true));
}

for (const mensaje of ["feat : a [GV-1]", "feat!!: a [GV-1]", "feat!(api): a [GV-1]", "feat: a", "otro: a [GV-1]"]) {
  test(`rechaza "${mensaje}"`, () => assert.equal(cumple(mensaje), false));
}
