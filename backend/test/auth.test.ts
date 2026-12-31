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
      candidato: null,
      commit: "test",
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

// Creación de usuarios — CP-039

const USUARIO_NUEVO = {
  full_name: "Gerardo Núñez-Peña",
  username: "prueba.consulta",
  email: "Prueba.Consulta@simulador.test",
  password: "Clave-Segura-123",
  role: "consulta",
} as const;

type EntornoAuth = Awaited<ReturnType<typeof prepararEntorno>>;

async function solicitarCreacion(
  entorno: EntornoAuth,
  token: string,
  datos: Record<string, unknown>,
) {
  return entorno.app.inject({
    method: "POST",
    url: "/api/usuarios",
    headers: {
      authorization: `Bearer ${token}`,
    },
    payload: datos,
  });
}

test("CP-039: el administrador crea usuarios de ambos roles", async (t) => {
  const entorno = await prepararEntorno(t);

  try {
    const token = await obtenerTokenAdmin(entorno);

    const usuarios = [
      USUARIO_NUEVO,
      {
        ...USUARIO_NUEVO,
        full_name: "Prueba Administrador",
        username: "prueba.admin",
        email: "prueba.admin@simulador.test",
        role: "administrador",
      },
    ];

    for (const usuario of usuarios) {
      const respuesta = await solicitarCreacion(entorno, token, usuario);

      assert.equal(respuesta.statusCode, 201, respuesta.body);

      const creado = respuesta.json();

      assert.ok(Number.isInteger(creado.id));
      assert.equal(creado.full_name, usuario.full_name);
      assert.equal(creado.username, usuario.username);
      assert.equal(creado.email, usuario.email.toLowerCase());
      assert.equal(creado.role, usuario.role);
      assert.equal("password" in creado, false);
      assert.equal("password_hash" in creado, false);

      const almacenado = entorno.db.prepare("SELECT * FROM users WHERE id = ?").get(creado.id);

      assert.ok(almacenado);
      assert.equal(almacenado.full_name, usuario.full_name);
      assert.equal(almacenado.role, usuario.role);
      assert.notEqual(almacenado.password_hash, usuario.password);
      assert.match(String(almacenado.password_hash), /^\$2[aby]\$12\$/);

      const login = await entorno.app.inject({
        method: "POST",
        url: "/api/auth/login",
        payload: {
          username: usuario.username,
          password: usuario.password,
        },
      });

      assert.equal(login.statusCode, 200, login.body);
      assert.equal(login.json().user.role, usuario.role);
      assert.equal(login.json().user.full_name, usuario.full_name);

      const sesion = await entorno.app.inject({
        method: "GET",
        url: "/api/auth/sesion",
        headers: {
          authorization: `Bearer ${login.json().token}`,
        },
      });

      assert.equal(sesion.statusCode, 200);
      assert.equal(sesion.json().full_name, usuario.full_name);
      assert.equal(sesion.json().role, usuario.role);
    }

    const sesionAdmin = await entorno.app.inject({
      method: "GET",
      url: "/api/auth/sesion",
      headers: {
        authorization: `Bearer ${token}`,
      },
    });

    assert.equal(sesionAdmin.statusCode, 200);
    assert.equal(sesionAdmin.json().username, "admin.qa");
    assert.equal(sesionAdmin.json().role, "administrador");
  } finally {
    await entorno.cerrar();
  }
});

test("CP-040: crear usuario exige los cinco campos obligatorios", async (t) => {
  const entorno = await prepararEntorno(t);

  try {
    const token = await obtenerTokenAdmin(entorno);
    const respuesta = await solicitarCreacion(entorno, token, {});

    assert.equal(respuesta.statusCode, 400);

    const datos = respuesta.json();

    assert.equal(datos.code, "validation_error");

    const campos = datos.errors.map((error: { field: string }) => error.field).sort();

    assert.deepEqual(campos, ["full_name", "username", "email", "password", "role"].sort());
  } finally {
    await entorno.cerrar();
  }
});

test("CP-041: rechaza usuarios y correos duplicados sin distinguir mayúsculas", async (t) => {
  const entorno = await prepararEntorno(t);

  try {
    const token = await obtenerTokenAdmin(entorno);

    const primera = await solicitarCreacion(entorno, token, USUARIO_NUEVO);

    assert.equal(primera.statusCode, 201, primera.body);

    const antes = entorno.db.prepare("SELECT count(*) AS total FROM users").get()?.total;

    const casos = [
      {
        datos: {
          ...USUARIO_NUEVO,
          username: USUARIO_NUEVO.username.toUpperCase(),
          email: "otro.correo@simulador.test",
        },
        campo: "username",
      },
      {
        datos: {
          ...USUARIO_NUEVO,
          username: "prueba.otro",
          email: USUARIO_NUEVO.email.toUpperCase(),
        },
        campo: "email",
      },
    ];

    for (const caso of casos) {
      const respuesta = await solicitarCreacion(entorno, token, caso.datos);

      assert.equal(respuesta.statusCode, 409, respuesta.body);
      assert.equal(respuesta.json().code, "duplicate_value");

      assert.ok(
        respuesta.json().errors.some((error: { field: string }) => error.field === caso.campo),
      );
    }

    const despues = entorno.db.prepare("SELECT count(*) AS total FROM users").get()?.total;

    assert.equal(despues, antes);
  } finally {
    await entorno.cerrar();
  }
});

test("CP-042: rechaza contraseñas que incumplen las reglas", async (t) => {
  const entorno = await prepararEntorno(t);

  try {
    const token = await obtenerTokenAdmin(entorno);

    const contrasenas = [
      "Abc123",
      "Aa1" + "x".repeat(62),
      "clave-segura-123",
      "CLAVE-SEGURA-123",
      "Clave-Sin-Digitos",
      "Prueba.Consulta-123",
      "Aa1" + "ñ".repeat(35),
    ];

    for (const password of contrasenas) {
      const respuesta = await solicitarCreacion(entorno, token, {
        ...USUARIO_NUEVO,
        password,
      });

      assert.equal(respuesta.statusCode, 400, respuesta.body);
      assert.equal(respuesta.json().code, "validation_error");

      assert.ok(
        respuesta.json().errors.some((error: { field: string }) => error.field === "password"),
      );
    }
  } finally {
    await entorno.cerrar();
  }
});

test("CP-043: rechaza campos de usuario inválidos", async (t) => {
  const entorno = await prepararEntorno(t);

  try {
    const token = await obtenerTokenAdmin(entorno);

    const casos = [
      { campo: "full_name", valor: "A" },
      { campo: "full_name", valor: "A".repeat(101) },
      { campo: "username", valor: "ab" },
      { campo: "username", valor: "a".repeat(31) },
      { campo: "username", valor: " usuario.valido" },
      { campo: "username", valor: "usuario.valido " },
      { campo: "username", valor: "usuario invalido" },
      { campo: "username", valor: "usuarioñ" },
      { campo: "email", valor: "correo-invalido" },
      { campo: "role", valor: "superadmin" },
      { campo: "active", valor: 1 },
    ];

    for (const caso of casos) {
      const respuesta = await solicitarCreacion(entorno, token, {
        ...USUARIO_NUEVO,
        [caso.campo]: caso.valor,
      });

      assert.equal(respuesta.statusCode, 400, respuesta.body);
      assert.equal(respuesta.json().code, "validation_error");

      assert.ok(
        respuesta.json().errors.some((error: { field: string }) => error.field === caso.campo),
      );
    }
  } finally {
    await entorno.cerrar();
  }
});

// Auditoría de autenticación y creación de usuarios — CP-049

test("CP-049: la creación de usuarios registra autor y resultado", async (t) => {
  const entorno = await prepararEntorno(t);

  try {
    const token = await obtenerTokenAdmin(entorno);

    const datos = {
      ...USUARIO_NUEVO,
      full_name: "Prueba Auditoría",
      username: "prueba.auditoria",
      email: "prueba.auditoria@simulador.test",
      role: "administrador",
    };

    const respuesta = await solicitarCreacion(entorno, token, datos);

    assert.equal(respuesta.statusCode, 201, respuesta.body);

    const creado = respuesta.json();

    const eventos = entorno.db
      .prepare(
        `
      SELECT a.*, u.username
      FROM audit_log a
      LEFT JOIN users u ON u.id = a.user_id
      WHERE a.action = 'user_create'
    `,
      )
      .all();

    assert.equal(eventos.length, 1);

    const evento = eventos[0]!;

    assert.equal(evento.username, "admin.qa");
    assert.equal(evento.entity, "users");
    assert.equal(evento.entity_id, String(creado.id));
    assert.equal(evento.result, "exito");
    assert.equal(evento.reason, null);

    assert.match(String(evento.created_at_utc), /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/);

    const almacenado = entorno.db
      .prepare("SELECT password_hash FROM users WHERE id = ?")
      .get(creado.id);

    assert.ok(almacenado);

    const registro = JSON.stringify(evento);

    assert.equal(registro.includes(datos.password), false);
    assert.equal(registro.includes(String(almacenado.password_hash)), false);
    assert.equal(registro.includes(token), false);
  } finally {
    await entorno.cerrar();
  }
});

test("CP-049: se audita el intento de creación por un usuario Consulta", async (t) => {
  const entorno = await prepararEntorno(t);

  try {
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

    const token = login.json().token;

    const antes = entorno.db.prepare("SELECT count(*) AS total FROM users").get()?.total;

    const respuesta = await solicitarCreacion(entorno, token, USUARIO_NUEVO);

    assert.equal(respuesta.statusCode, 403);
    assert.equal(respuesta.json().code, "forbidden");

    const eventos = entorno.db
      .prepare(
        `
      SELECT a.*, u.username
      FROM audit_log a
      LEFT JOIN users u ON u.id = a.user_id
      WHERE a.action = 'user_create'
    `,
      )
      .all();

    assert.equal(eventos.length, 1);

    const evento = eventos[0]!;

    assert.equal(evento.username, "consulta.uno");
    assert.equal(evento.entity, "users");
    assert.equal(evento.entity_id, null);
    assert.equal(evento.result, "rechazo");
    assert.ok(evento.reason);

    const registro = JSON.stringify(evento);

    assert.equal(registro.includes(USUARIO_NUEVO.password), false);
    assert.equal(registro.includes(token), false);

    const despues = entorno.db.prepare("SELECT count(*) AS total FROM users").get()?.total;

    assert.equal(despues, antes);
  } finally {
    await entorno.cerrar();
  }
});

test("se auditan los accesos exitosos, fallidos y el cierre de sesión", async (t) => {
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

    assert.equal(incorrecta.statusCode, 401);

    const token = await obtenerTokenAdmin(entorno);

    const logout = await entorno.app.inject({
      method: "POST",
      url: "/api/auth/logout",
      headers: {
        authorization: `Bearer ${token}`,
      },
    });

    assert.equal(logout.statusCode, 200);

    const eventos = entorno.db
      .prepare(
        `
      SELECT a.*, u.username
      FROM audit_log a
      LEFT JOIN users u ON u.id = a.user_id
      ORDER BY a.id
    `,
      )
      .all();

    assert.deepEqual(
      eventos.map((evento) => evento.action),
      ["login_fail", "login_ok", "logout"],
    );

    assert.deepEqual(
      eventos.map((evento) => evento.result),
      ["rechazo", "exito", "exito"],
    );

    for (const evento of eventos) {
      assert.equal(evento.username, "admin.qa");

      const registro = JSON.stringify(evento);

      assert.equal(registro.includes(CLAVE_ADMIN), false);
      assert.equal(registro.includes("Clave-Incorrecta-1"), false);
      assert.equal(registro.includes(token), false);
    }
  } finally {
    await entorno.cerrar();
  }
});

test("el bloqueo de cuenta genera un solo evento de auditoría", async (t) => {
  const entorno = await prepararEntorno(t);

  try {
    for (let intento = 1; intento <= 6; intento++) {
      const respuesta = await entorno.app.inject({
        method: "POST",
        url: "/api/auth/login",
        payload: {
          username: "admin.qa",
          password: "Clave-Incorrecta-1",
        },
      });

      assert.equal(respuesta.statusCode, intento < 5 ? 401 : 423);
    }

    const eventos = entorno.db
      .prepare(
        `
      SELECT a.*, u.username
      FROM audit_log a
      LEFT JOIN users u ON u.id = a.user_id
      WHERE a.action = 'account_locked'
    `,
      )
      .all();

    assert.equal(eventos.length, 1);
    assert.equal(eventos[0]?.username, "admin.qa");

    const fallos = entorno.db
      .prepare(
        `
      SELECT count(*) AS total
      FROM audit_log
      WHERE action = 'login_fail'
    `,
      )
      .get();

    assert.equal(fallos?.total, 6);
  } finally {
    await entorno.cerrar();
  }
});

test("la creación de usuario se revierte si falla su auditoría", async (t) => {
  const entorno = await prepararEntorno(t);

  try {
    const token = await obtenerTokenAdmin(entorno);

    // Simular un fallo de auditoría únicamente en la base temporal.
    entorno.db.exec(`
      CREATE TRIGGER prueba_fallo_auditoria
      BEFORE INSERT ON audit_log
      WHEN NEW.action = 'user_create'
      BEGIN
        SELECT RAISE(ABORT, 'Fallo simulado de auditoría');
      END;
    `);

    const antes = entorno.db.prepare("SELECT count(*) AS total FROM users").get()?.total;

    const respuesta = await solicitarCreacion(entorno, token, USUARIO_NUEVO);

    assert.equal(respuesta.statusCode, 500);

    assert.deepEqual(respuesta.json(), {
      code: "internal_error",
      message: "No se pudo completar la operación. Inténtalo de nuevo",
    });

    assert.equal(respuesta.body.includes("Fallo simulado de auditoría"), false);

    const usuario = entorno.db
      .prepare("SELECT id FROM users WHERE username = ?")
      .get(USUARIO_NUEVO.username);

    assert.equal(usuario, undefined);

    const despues = entorno.db.prepare("SELECT count(*) AS total FROM users").get()?.total;

    assert.equal(despues, antes);

    const auditoria = entorno.db
      .prepare(
        `
      SELECT count(*) AS total
      FROM audit_log
      WHERE action = 'user_create'
    `,
      )
      .get();

    assert.equal(auditoria?.total, 0);
  } finally {
    await entorno.cerrar();
  }
});

// Pruebas complementarias de valores límite — CP-042

test("CP-042: acepta contraseñas en los límites permitidos", async (t) => {
  const entorno = await prepararEntorno(t);

  try {
    const token = await obtenerTokenAdmin(entorno);

    const casos = [
      {
        password: "Abcdefg123",
        caracteres: 10,
        bytes: 10,
      },
      {
        password: "Aa1" + "x".repeat(61),
        caracteres: 64,
        bytes: 64,
      },
      {
        password: "Aa1" + "ñ".repeat(34) + "x",
        caracteres: 38,
        bytes: 72,
      },
    ];

    for (const [indice, caso] of casos.entries()) {
      assert.equal(Array.from(caso.password).length, caso.caracteres);

      assert.equal(Buffer.byteLength(caso.password, "utf8"), caso.bytes);

      const datos = {
        ...USUARIO_NUEVO,
        username: `prueba.clave${indice}`,
        email: `prueba.clave${indice}@simulador.test`,
        password: caso.password,
      };

      const respuesta = await solicitarCreacion(entorno, token, datos);

      assert.equal(respuesta.statusCode, 201, respuesta.body);

      const login = await entorno.app.inject({
        method: "POST",
        url: "/api/auth/login",
        payload: {
          username: datos.username,
          password: datos.password,
        },
      });

      assert.equal(login.statusCode, 200, login.body);
      assert.equal(login.json().user.username, datos.username);
    }
  } finally {
    await entorno.cerrar();
  }
});

test("CP-042: rechaza los ejemplos inválidos definidos por QA", async (t) => {
  const entorno = await prepararEntorno(t);

  try {
    const token = await obtenerTokenAdmin(entorno);

    const contrasenas = [
      "Abcdefg12",
      "Aa1" + "x".repeat(62),
      "Aa1" + "ñ".repeat(37),
      "abcdefg123",
      "ABCDEFG123",
      "Abcdefghij",
      "Xprueba.clave26",
      "XPRUEBA.Clave26",
    ];

    for (const password of contrasenas) {
      const respuesta = await solicitarCreacion(entorno, token, {
        ...USUARIO_NUEVO,
        username: "prueba.clave",
        email: "prueba.clave@simulador.test",
        password,
      });

      assert.equal(respuesta.statusCode, 400, respuesta.body);
      assert.equal(respuesta.json().code, "validation_error");

      assert.ok(
        respuesta.json().errors.some((error: { field: string }) => error.field === "password"),
      );
    }
  } finally {
    await entorno.cerrar();
  }
});

// Pruebas complementarias de formato — CP-043

test("CP-043: acepta los valores límite de los campos", async (t) => {
  const entorno = await prepararEntorno(t);

  try {
    const token = await obtenerTokenAdmin(entorno);

    const casos = [
      { full_name: "Li" },
      { full_name: "A".repeat(100) },
      { username: "abc" },
      { username: "a".repeat(30) },
      { username: "prueba_qa-1.a" },
      { email: "prueba.x@simulador.test" },
      { role: "consulta" },
      { role: "administrador" },
    ];

    for (const [indice, caso] of casos.entries()) {
      const datos = {
        ...USUARIO_NUEVO,
        username: `prueba.formato${indice}`,
        email: `prueba.formato${indice}@simulador.test`,
        ...caso,
      };

      const respuesta = await solicitarCreacion(entorno, token, datos);

      assert.equal(respuesta.statusCode, 201, respuesta.body);

      const creado = respuesta.json();

      assert.equal(creado.full_name, datos.full_name);
      assert.equal(creado.username, datos.username);
      assert.equal(creado.email, datos.email.toLowerCase());
      assert.equal(creado.role, datos.role);
    }
  } finally {
    await entorno.cerrar();
  }
});

test("CP-043: rechaza los formatos inválidos definidos por QA", async (t) => {
  const entorno = await prepararEntorno(t);

  try {
    const token = await obtenerTokenAdmin(entorno);

    const casos = [
      { campo: "full_name", valor: "A" },
      { campo: "full_name", valor: "A".repeat(101) },
      { campo: "username", valor: "ab" },
      { campo: "username", valor: "a".repeat(31) },
      { campo: "username", valor: "prueba qa" },
      { campo: "username", valor: "prueba@qa" },
      { campo: "email", valor: "prueba" },
      { campo: "email", valor: "prueba@" },
      { campo: "email", valor: "@simulador.test" },
      { campo: "role", valor: "supervisor" },
      { campo: "role", valor: "Administrador" },
    ];

    for (const [indice, caso] of casos.entries()) {
      const respuesta = await solicitarCreacion(entorno, token, {
        ...USUARIO_NUEVO,
        username: `prueba.invalido${indice}`,
        email: `prueba.invalido${indice}@simulador.test`,
        [caso.campo]: caso.valor,
      });

      assert.equal(respuesta.statusCode, 400, respuesta.body);
      assert.equal(respuesta.json().code, "validation_error");

      assert.ok(
        respuesta.json().errors.some((error: { field: string }) => error.field === caso.campo),
      );
    }
  } finally {
    await entorno.cerrar();
  }
});

// GV-85 — Regresión de errores 500 observados en el PR #32

test("GV-85: permite iniciar sesión desde la dirección IPv6 ::1", async (t) => {
  const entorno = await prepararEntorno(t);

  try {
    const respuesta = await entorno.app.inject({
      method: "POST",
      url: "/api/auth/login",
      remoteAddress: "::1",
      payload: {
        username: "admin.qa",
        password: CLAVE_ADMIN,
      },
    });

    assert.equal(respuesta.statusCode, 200, respuesta.body);

    const intento = entorno.db
      .prepare(
        `SELECT source_ip, success
         FROM login_attempts
         ORDER BY id DESC
         LIMIT 1`,
      )
      .get();

    assert.equal(intento?.source_ip, "127.0.0.1");
    assert.equal(intento?.success, 1);

    const rechazo = await entorno.app.inject({
      method: "POST",
      url: "/api/auth/login",
      remoteAddress: "::1",
      payload: {
        username: "admin.qa",
        password: "Clave-Incorrecta-123",
      },
    });

    assert.equal(rechazo.statusCode, 401);
    assert.equal(rechazo.json().code, "invalid_credentials");

    const intentoFallido = entorno.db
      .prepare(
        `SELECT source_ip, success
         FROM login_attempts
         ORDER BY id DESC
         LIMIT 1`,
      )
      .get();

    assert.equal(intentoFallido?.source_ip, "127.0.0.1");
    assert.equal(intentoFallido?.success, 0);
  } finally {
    await entorno.cerrar();
  }
});

test("GV-85: rechaza nombres de usuario con caracteres nulos", async (t) => {
  const entorno = await prepararEntorno(t);

  try {
    const usuarios = ["\u0000abc", "admin.qa\u0000", "admin\u0000.qa"];

    for (const username of usuarios) {
      const respuesta = await entorno.app.inject({
        method: "POST",
        url: "/api/auth/login",
        payload: {
          username,
          password: CLAVE_ADMIN,
        },
      });

      assert.equal(respuesta.statusCode, 400, respuesta.body);
      assert.equal(respuesta.json().code, "validation_error");

      assert.ok(
        respuesta.json().errors.some((error: { field: string }) => error.field === "username"),
      );
    }
  } finally {
    await entorno.cerrar();
  }
});

test("GV-85: rechaza un nombre completo de un solo emoji", async (t) => {
  const entorno = await prepararEntorno(t);

  try {
    const token = await obtenerTokenAdmin(entorno);

    const respuesta = await solicitarCreacion(entorno, token, {
      ...USUARIO_NUEVO,
      full_name: "😀",
    });

    assert.equal(respuesta.statusCode, 400, respuesta.body);
    assert.equal(respuesta.json().code, "validation_error");

    assert.ok(
      respuesta.json().errors.some((error: { field: string }) => error.field === "full_name"),
    );
  } finally {
    await entorno.cerrar();
  }
});

test("GV-85: rechaza caracteres nulos en los datos de creación", async (t) => {
  const entorno = await prepararEntorno(t);

  try {
    const token = await obtenerTokenAdmin(entorno);

    const casos = [
      { campo: "full_name", valor: "\u0000Gerardo" },
      { campo: "username", valor: "prueba\u0000usuario" },
      { campo: "email", valor: "prueba\u0000@simulador.test" },
    ];

    for (const caso of casos) {
      const respuesta = await solicitarCreacion(entorno, token, {
        ...USUARIO_NUEVO,
        [caso.campo]: caso.valor,
      });

      assert.equal(respuesta.statusCode, 400, respuesta.body);
      assert.equal(respuesta.json().code, "validation_error");

      assert.ok(
        respuesta.json().errors.some((error: { field: string }) => error.field === caso.campo),
      );
    }
  } finally {
    await entorno.cerrar();
  }
});

// PR #32 — Mensajes de error aprobados por el PO

test("PR-32: devuelve el mensaje aprobado para sesiones inválidas", async (t) => {
  const entorno = await prepararEntorno(t);

  try {
    const respuestas = [
      await entorno.app.inject({
        method: "GET",
        url: "/api/auth/sesion",
      }),

      await entorno.app.inject({
        method: "GET",
        url: "/api/auth/sesion",
        headers: {
          authorization: `Bearer ${"0".repeat(64)}`,
        },
      }),
    ];

    for (const respuesta of respuestas) {
      assert.equal(respuesta.statusCode, 401);

      assert.deepEqual(respuesta.json(), {
        code: "unauthenticated",
        message: "Inicia sesión para continuar",
      });
    }
  } finally {
    await entorno.cerrar();
  }
});

test("PR-32: devuelve el mensaje aprobado para permisos insuficientes", async (t) => {
  const entorno = await prepararEntorno(t);

  try {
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

    assert.equal(login.statusCode, 200, login.body);

    const respuesta = await solicitarCreacion(entorno, login.json().token, { ...USUARIO_NUEVO });

    assert.equal(respuesta.statusCode, 403);

    assert.deepEqual(respuesta.json(), {
      code: "forbidden",
      message: "No tienes permiso para esta operación",
    });
  } finally {
    await entorno.cerrar();
  }
});
