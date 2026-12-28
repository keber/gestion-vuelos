import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test, type TestContext } from "node:test";

import { crearApp } from "../src/app.ts";
import { abrirBase } from "../src/db/base.ts";

const CLAVE_ADMIN = "Clave-De-Prueba-1";

async function prepararEntorno(t: TestContext) {
  const carpeta = fs.mkdtempSync(path.join(os.tmpdir(), "gv-auth-"));

  t.after(() => {
    fs.rmSync(carpeta, {
      recursive: true,
      force: true,
    });
  });

  const db = abrirBase(path.join(carpeta, "base.sqlite"), CLAVE_ADMIN);

  const app = await crearApp(
    {
      entorno: "dev",
      version: "test",
      carpetaWeb: undefined,
    },
    db,
  );

  // Ejecutar el cierre antes de la limpieza de la carpeta.
  return {
    app,
    db,
    async cerrar() {
      try {
        await app.close();
      } finally {
        db.close();
      }
    },
  };
}

test("el administrador puede iniciar sesión", async (t) => {
  const entorno = await prepararEntorno(t);

  try {
    const respuesta = await entorno.app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: {
        username: "admin.qa",
        password: CLAVE_ADMIN,
      },
    });

    assert.equal(respuesta.statusCode, 200);

    const datos = respuesta.json();

    assert.match(datos.token, /^[a-f0-9]{64}$/);
    assert.equal(datos.user.username, "admin.qa");
    assert.equal(datos.user.role, "administrador");
    assert.ok(datos.expires_at_utc);
    assert.equal("password" in datos.user, false);
    assert.equal("password_hash" in datos.user, false);
  } finally {
    await entorno.cerrar();
  }
});

test("el login rechaza campos obligatorios ausentes", async (t) => {
  const entorno = await prepararEntorno(t);

  try {
    const respuesta = await entorno.app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: {},
    });

    assert.equal(respuesta.statusCode, 400);

    const datos = respuesta.json();

    assert.equal(datos.code, "validation_error");
    assert.equal(datos.errors.length, 2);

    assert.ok(datos.errors.some((error: { field: string }) => error.field === "username"));

    assert.ok(datos.errors.some((error: { field: string }) => error.field === "password"));
  } finally {
    await entorno.cerrar();
  }
});

test("el login rechaza una contraseña incorrecta", async (t) => {
  const entorno = await prepararEntorno(t);

  try {
    const respuesta = await entorno.app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: {
        username: "admin.qa",
        password: "Clave-Incorrecta-1",
      },
    });

    assert.equal(respuesta.statusCode, 401);
    assert.equal(respuesta.json().code, "invalid_credentials");
    assert.equal("token" in respuesta.json(), false);
  } finally {
    await entorno.cerrar();
  }
});

test("consultar una sesión sin token devuelve 401", async (t) => {
  const entorno = await prepararEntorno(t);

  try {
    const respuesta = await entorno.app.inject({
      method: "GET",
      url: "/api/auth/sesion",
    });

    assert.equal(respuesta.statusCode, 401);
    assert.equal(respuesta.json().code, "unauthenticated");
  } finally {
    await entorno.cerrar();
  }
});

test("crear un usuario sin sesión devuelve 401", async (t) => {
  const entorno = await prepararEntorno(t);

  try {
    const respuesta = await entorno.app.inject({
      method: "POST",
      url: "/api/usuarios",
      payload: {},
    });

    assert.equal(respuesta.statusCode, 401);
    assert.equal(respuesta.json().code, "unauthenticated");
  } finally {
    await entorno.cerrar();
  }
});

test("la cuenta se bloquea después de cinco intentos fallidos", async (t) => {
  const entorno = await prepararEntorno(t);

  try {
    for (let intento = 1; intento <= 5; intento++) {
      const respuesta = await entorno.app.inject({
        method: "POST",
        url: "/api/auth/login",
        payload: {
          username: "admin.qa",
          password: "Clave-Incorrecta-1",
        },
      });

      if (intento < 5) {
        assert.equal(respuesta.statusCode, 401);
        assert.equal(respuesta.json().code, "invalid_credentials");
      } else {
        assert.equal(respuesta.statusCode, 423);
        assert.equal(respuesta.json().code, "account_locked");

        const espera = Number(respuesta.headers["retry-after"]);

        assert.ok(espera >= 1 && espera <= 900);
      }

      assert.equal("token" in respuesta.json(), false);
    }

    const bloqueado = entorno.db
      .prepare(
        `
      SELECT failed_attempts, locked_until_utc
      FROM users
      WHERE username = 'admin.qa'
    `,
      )
      .get();

    assert.equal(bloqueado?.failed_attempts, 5);
    assert.ok(bloqueado?.locked_until_utc);

    const respuesta = await entorno.app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: {
        username: "admin.qa",
        password: CLAVE_ADMIN,
      },
    });

    assert.equal(respuesta.statusCode, 423);
    assert.equal("token" in respuesta.json(), false);

    const estadoPosterior = entorno.db
      .prepare(
        `
      SELECT locked_until_utc
      FROM users
      WHERE username = 'admin.qa'
    `,
      )
      .get();

    assert.equal(estadoPosterior?.locked_until_utc, bloqueado?.locked_until_utc);
  } finally {
    await entorno.cerrar();
  }
});

test("un login correcto reinicia los intentos fallidos", async (t) => {
  const entorno = await prepararEntorno(t);

  try {
    for (let intento = 1; intento <= 4; intento++) {
      const respuesta = await entorno.app.inject({
        method: "POST",
        url: "/api/auth/login",
        payload: {
          username: "admin.qa",
          password: "Clave-Incorrecta-1",
        },
      });

      assert.equal(respuesta.statusCode, 401);
    }

    const login = await entorno.app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: {
        username: "admin.qa",
        password: CLAVE_ADMIN,
      },
    });

    assert.equal(login.statusCode, 200);

    const usuario = entorno.db
      .prepare(
        `
      SELECT failed_attempts, locked_until_utc
      FROM users
      WHERE username = 'admin.qa'
    `,
      )
      .get();

    assert.equal(usuario?.failed_attempts, 0);
    assert.equal(usuario?.locked_until_utc, null);

    for (let intento = 1; intento <= 4; intento++) {
      const respuesta = await entorno.app.inject({
        method: "POST",
        url: "/api/auth/login",
        payload: {
          username: "admin.qa",
          password: "Clave-Incorrecta-1",
        },
      });

      assert.equal(respuesta.statusCode, 401);
    }
  } finally {
    await entorno.cerrar();
  }
});

test("una cuenta puede iniciar sesión después de vencer el bloqueo", async (t) => {
  const entorno = await prepararEntorno(t);

  try {
    const fechaVencida = new Date(Date.now() - 1000).toISOString().replace(/\.\d{3}Z$/, "Z");

    entorno.db
      .prepare(
        `
      UPDATE users
      SET failed_attempts = 5,
          locked_until_utc = ?
      WHERE username = 'admin.qa'
    `,
      )
      .run(fechaVencida);

    const respuesta = await entorno.app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: {
        username: "admin.qa",
        password: CLAVE_ADMIN,
      },
    });

    assert.equal(respuesta.statusCode, 200);

    const usuario = entorno.db
      .prepare(
        `
      SELECT failed_attempts, locked_until_utc
      FROM users
      WHERE username = 'admin.qa'
    `,
      )
      .get();

    assert.equal(usuario?.failed_attempts, 0);
    assert.equal(usuario?.locked_until_utc, null);

    const intentoFallido = await entorno.app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: {
        username: "admin.qa",
        password: "Clave-Incorrecta-1",
      },
    });

    assert.equal(intentoFallido.statusCode, 401);

    const estadoPosterior = entorno.db
      .prepare(
        `
      SELECT failed_attempts
      FROM users
      WHERE username = 'admin.qa'
    `,
      )
      .get();

    assert.equal(estadoPosterior?.failed_attempts, 1);
  } finally {
    await entorno.cerrar();
  }
});

async function obtenerTokenAdmin(
  entorno: Awaited<ReturnType<typeof prepararEntorno>>,
): Promise<string> {
  const respuesta = await entorno.app.inject({
    method: "POST",
    url: "/api/auth/login",
    payload: {
      username: "admin.qa",
      password: CLAVE_ADMIN,
    },
  });

  assert.equal(respuesta.statusCode, 200);

  return respuesta.json().token;
}

test("una sesión válida permite consultar al usuario autenticado", async (t) => {
  const entorno = await prepararEntorno(t);

  try {
    const token = await obtenerTokenAdmin(entorno);

    const respuesta = await entorno.app.inject({
      method: "GET",
      url: "/api/auth/sesion",
      headers: {
        authorization: `Bearer ${token}`,
      },
    });

    assert.equal(respuesta.statusCode, 200);
    assert.equal(respuesta.json().username, "admin.qa");
    assert.equal(respuesta.json().role, "administrador");
    assert.equal("password_hash" in respuesta.json(), false);
    assert.equal("token" in respuesta.json(), false);
  } finally {
    await entorno.cerrar();
  }
});

test("una sesión vence después de treinta minutos de inactividad", async (t) => {
  const entorno = await prepararEntorno(t);

  try {
    const token = await obtenerTokenAdmin(entorno);

    const hace29Minutos = new Date(Date.now() - 29 * 60 * 1000)
      .toISOString()
      .replace(/\.\d{3}Z$/, "Z");

    entorno.db
      .prepare(
        `
      UPDATE sessions
      SET last_seen_utc = ?
    `,
      )
      .run(hace29Minutos);

    const vigente = await entorno.app.inject({
      method: "GET",
      url: "/api/auth/sesion",
      headers: {
        authorization: `Bearer ${token}`,
      },
    });

    assert.equal(vigente.statusCode, 200);

    const hace30Minutos = new Date(Date.now() - 30 * 60 * 1000)
      .toISOString()
      .replace(/\.\d{3}Z$/, "Z");

    entorno.db
      .prepare(
        `
      UPDATE sessions
      SET last_seen_utc = ?
    `,
      )
      .run(hace30Minutos);

    const vencida = await entorno.app.inject({
      method: "GET",
      url: "/api/auth/sesion",
      headers: {
        authorization: `Bearer ${token}`,
      },
    });

    assert.equal(vencida.statusCode, 401);
    assert.equal(vencida.json().code, "unauthenticated");
  } finally {
    await entorno.cerrar();
  }
});

test("una sesión vence después de ocho horas aunque exista actividad", async (t) => {
  const entorno = await prepararEntorno(t);

  try {
    const token = await obtenerTokenAdmin(entorno);
    const ahora = Date.now();

    const fechaUtc = (fecha: number) => new Date(fecha).toISOString().replace(/\.\d{3}Z$/, "Z");

    entorno.db
      .prepare(
        `
      UPDATE sessions
      SET created_at_utc = ?,
          last_seen_utc = ?,
          expires_at_utc = ?
    `,
      )
      .run(
        fechaUtc(ahora - (7 * 60 + 59) * 60 * 1000),
        fechaUtc(ahora),
        fechaUtc(ahora + 60 * 1000),
      );

    const vigente = await entorno.app.inject({
      method: "GET",
      url: "/api/auth/sesion",
      headers: {
        authorization: `Bearer ${token}`,
      },
    });

    assert.equal(vigente.statusCode, 200);

    entorno.db
      .prepare(
        `
      UPDATE sessions
      SET created_at_utc = ?,
          last_seen_utc = ?,
          expires_at_utc = ?
    `,
      )
      .run(fechaUtc(ahora - 8 * 60 * 60 * 1000), fechaUtc(ahora), fechaUtc(ahora));

    const vencida = await entorno.app.inject({
      method: "GET",
      url: "/api/auth/sesion",
      headers: {
        authorization: `Bearer ${token}`,
      },
    });

    assert.equal(vencida.statusCode, 401);
    assert.equal(vencida.json().code, "unauthenticated");
  } finally {
    await entorno.cerrar();
  }
});

test("cerrar sesión invalida el token utilizado", async (t) => {
  const entorno = await prepararEntorno(t);

  try {
    const token = await obtenerTokenAdmin(entorno);

    const logout = await entorno.app.inject({
      method: "POST",
      url: "/api/auth/logout",
      headers: {
        authorization: `Bearer ${token}`,
      },
    });

    assert.equal(logout.statusCode, 200);

    const respuesta = await entorno.app.inject({
      method: "GET",
      url: "/api/auth/sesion",
      headers: {
        authorization: `Bearer ${token}`,
      },
    });

    assert.equal(respuesta.statusCode, 401);
    assert.equal(respuesta.json().code, "unauthenticated");
  } finally {
    await entorno.cerrar();
  }
});

test("un usuario de consulta no puede crear usuarios", async (t) => {
  const entorno = await prepararEntorno(t);

  try {
    // Configurar una contraseña conocida solo en la base de prueba.
    entorno.db.exec(`
      UPDATE users
      SET password_hash = (
        SELECT password_hash
        FROM users
        WHERE username = 'admin.qa'
      )
      WHERE username = 'consulta.uno'
    `);

    const login = await entorno.app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: {
        username: "consulta.uno",
        password: CLAVE_ADMIN,
      },
    });

    assert.equal(login.statusCode, 200);
    assert.equal(login.json().user.role, "consulta");

    const token = login.json().token;

    const antes = entorno.db
      .prepare(
        `
      SELECT count(*) AS total FROM users
    `,
      )
      .get()?.total;

    const respuesta = await entorno.app.inject({
      method: "POST",
      url: "/api/usuarios",
      headers: {
        authorization: `Bearer ${token}`,
      },
      payload: {
        full_name: "Usuario de prueba",
        username: "prueba.consulta",
        email: "prueba.consulta@simulador.test",
        password: "Clave-Segura-123",
        role: "administrador",
      },
    });

    assert.equal(respuesta.statusCode, 403);
    assert.equal(respuesta.json().code, "forbidden");

    const despues = entorno.db
      .prepare(
        `
      SELECT count(*) AS total FROM users
    `,
      )
      .get()?.total;

    assert.equal(despues, antes);
  } finally {
    await entorno.cerrar();
  }
});

test("el nombre de usuario admite mayúsculas y espacios exteriores", async (t) => {
  const entorno = await prepararEntorno(t);

  try {
    const respuesta = await entorno.app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: {
        username: "  ADMIN.QA  ",
        password: CLAVE_ADMIN,
      },
    });

    assert.equal(respuesta.statusCode, 200);
    assert.equal(respuesta.json().user.username, "admin.qa");
  } finally {
    await entorno.cerrar();
  }
});

test("la contraseña distingue mayúsculas y espacios", async (t) => {
  const entorno = await prepararEntorno(t);

  try {
    const clavesIncorrectas = [CLAVE_ADMIN.toLowerCase(), `${CLAVE_ADMIN} `, ` ${CLAVE_ADMIN}`];

    for (const password of clavesIncorrectas) {
      const respuesta = await entorno.app.inject({
        method: "POST",
        url: "/api/auth/login",
        payload: {
          username: "admin.qa",
          password,
        },
      });

      assert.equal(respuesta.statusCode, 401);
      assert.equal(respuesta.json().code, "invalid_credentials");
    }

    const correcta = await entorno.app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: {
        username: "admin.qa",
        password: CLAVE_ADMIN,
      },
    });

    assert.equal(correcta.statusCode, 200);
  } finally {
    await entorno.cerrar();
  }
});

test("las credenciales incorrectas generan respuestas genéricas", async (t) => {
  const entorno = await prepararEntorno(t);

  try {
    const incorrecta = await entorno.app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: {
        username: "admin.qa",
        password: "Clave-Incorrecta-1",
      },
    });

    const inexistente = await entorno.app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: {
        username: "usuario.inexistente",
        password: CLAVE_ADMIN,
      },
    });

    entorno.db.exec(`
      UPDATE users
      SET active = 0
      WHERE username = 'admin.qa'
    `);

    const inactivo = await entorno.app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: {
        username: "admin.qa",
        password: CLAVE_ADMIN,
      },
    });

    for (const respuesta of [incorrecta, inexistente, inactivo]) {
      assert.equal(respuesta.statusCode, 401);
      assert.equal(respuesta.json().code, "invalid_credentials");
      assert.equal("token" in respuesta.json(), false);
      assert.equal(respuesta.headers["retry-after"], undefined);
    }

    assert.deepEqual(incorrecta.json(), inexistente.json());

    assert.deepEqual(incorrecta.json(), inactivo.json());
  } finally {
    await entorno.cerrar();
  }
});

test("los tokens inexistentes o malformados son rechazados", async (t) => {
  const entorno = await prepararEntorno(t);

  try {
    const tokens = ["token-invalido", "a".repeat(64), ""];

    for (const token of tokens) {
      const respuesta = await entorno.app.inject({
        method: "GET",
        url: "/api/auth/sesion",
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      assert.equal(respuesta.statusCode, 401);
      assert.equal(respuesta.json().code, "unauthenticated");
    }
  } finally {
    await entorno.cerrar();
  }
});

test("el token se almacena como hash y no como texto plano", async (t) => {
  const entorno = await prepararEntorno(t);

  try {
    const token = await obtenerTokenAdmin(entorno);

    const { createHash } = await import("node:crypto");

    const hashEsperado = createHash("sha256").update(token).digest("hex");

    const sesion = entorno.db
      .prepare(
        `
      SELECT token_hash
      FROM sessions
    `,
      )
      .get();

    assert.ok(sesion);
    assert.notEqual(sesion.token_hash, token);
    assert.equal(sesion.token_hash, hashEsperado);
  } finally {
    await entorno.cerrar();
  }
});

test("el login rechaza credenciales de más de 64 caracteres", async (t) => {
  const entorno = await prepararEntorno(t);

  try {
    const respuesta = await entorno.app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: {
        username: "a".repeat(65),
        password: "A".repeat(65),
      },
    });

    assert.equal(respuesta.statusCode, 400);

    const datos = respuesta.json();

    assert.equal(datos.code, "validation_error");
    assert.equal(datos.errors.length, 2);

    assert.ok(datos.errors.some((error: { field: string }) => error.field === "username"));

    assert.ok(datos.errors.some((error: { field: string }) => error.field === "password"));
  } finally {
    await entorno.cerrar();
  }
});

test("el login rechaza campos adicionales", async (t) => {
  const entorno = await prepararEntorno(t);

  try {
    const respuesta = await entorno.app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: {
        username: "admin.qa",
        password: CLAVE_ADMIN,
        role: "administrador",
      },
    });

    assert.equal(respuesta.statusCode, 400);

    const datos = respuesta.json();

    assert.equal(datos.code, "validation_error");

    assert.ok(datos.errors.some((error: { field: string }) => error.field === "role"));

    assert.equal("token" in datos, false);
  } finally {
    await entorno.cerrar();
  }
});

test("una solicitud inválida no aumenta los intentos fallidos", async (t) => {
  const entorno = await prepararEntorno(t);

  try {
    const respuesta = await entorno.app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: {
        username: "admin.qa",
        password: "A".repeat(65),
      },
    });

    assert.equal(respuesta.statusCode, 400);

    const usuario = entorno.db
      .prepare(
        `
      SELECT failed_attempts, locked_until_utc
      FROM users
      WHERE username = 'admin.qa'
    `,
      )
      .get();

    assert.equal(usuario?.failed_attempts, 0);
    assert.equal(usuario?.locked_until_utc, null);
  } finally {
    await entorno.cerrar();
  }
});

// Manejo de errores HTTP

test("el login rechaza un JSON malformado con 400", async (t) => {
  const entorno = await prepararEntorno(t);

  try {
    const respuesta = await entorno.app.inject({
      method: "POST",
      url: "/api/auth/login",
      headers: {
        "content-type": "application/json",
      },
      payload: '{"username": "admin.qa",',
    });

    assert.equal(respuesta.statusCode, 400);
    assert.equal(respuesta.json().code, "validation_error");
    assert.equal(respuesta.headers["cache-control"], "no-store");
    assert.equal("token" in respuesta.json(), false);
  } finally {
    await entorno.cerrar();
  }
});

test("el login rechaza un tipo de contenido no admitido con 415", async (t) => {
  const entorno = await prepararEntorno(t);

  try {
    const respuesta = await entorno.app.inject({
      method: "POST",
      url: "/api/auth/login",
      headers: {
        "content-type": "application/xml",
      },
      payload: "<login></login>",
    });

    assert.equal(respuesta.statusCode, 415);
    assert.equal(respuesta.json().code, "unsupported_media_type");
    assert.equal(respuesta.headers["cache-control"], "no-store");
    assert.equal("token" in respuesta.json(), false);
  } finally {
    await entorno.cerrar();
  }
});

test("el login rechaza una solicitud demasiado grande con 413", async (t) => {
  const entorno = await prepararEntorno(t);

  try {
    const respuesta = await entorno.app.inject({
      method: "POST",
      url: "/api/auth/login",
      headers: {
        "content-type": "application/json",
      },
      payload: JSON.stringify({
        username: "admin.qa",
        password: "A".repeat(2 * 1024 * 1024),
      }),
    });

    assert.equal(respuesta.statusCode, 413);
    assert.equal(respuesta.json().code, "payload_too_large");
    assert.equal(respuesta.headers["cache-control"], "no-store");
    assert.equal("token" in respuesta.json(), false);
  } finally {
    await entorno.cerrar();
  }
});
