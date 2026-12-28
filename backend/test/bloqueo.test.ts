import assert from "node:assert/strict";
import { test } from "node:test";

test("fallo intencional para comprobar que el PR queda bloqueado", () => {
  assert.equal(1, 2);
});
