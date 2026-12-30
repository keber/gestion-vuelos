import type { DatabaseSync } from "node:sqlite";
import { registrarAuditoria } from "../auditoria/registro.ts";
import {
  generarToken,
  generarHashToken,
  verificarContrasena,
  generarHashContrasena,
  realizarVerificacionFicticia,
} from "./seguridad.ts";

import type { DatosLogin, NuevoUsuario, ErrorCampo } from "./validaciones.ts";

const MAX_INTENTOS = 5;
const BLOQUEO_MS = 15 * 60 * 1000;
const INACTIVIDAD_MS = 30 * 60 * 1000;
const DURACION_SESION_MS = 8 * 60 * 60 * 1000;

export interface UsuarioPublico {
  id: number;
  full_name: string;
  username: string;
  email: string;
  role: "consulta" | "administrador";
}

export interface ResultadoLogin {
  token: string;
  expires_at_utc: string;
  user: UsuarioPublico;
}

export class ErrorAutenticacion extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly retryAfter: number | undefined;

  constructor(statusCode: number, code: string, message: string, retryAfter?: number) {
    super(message);
    this.name = "ErrorAutenticacion";
    this.statusCode = statusCode;
    this.code = code;
    this.retryAfter = retryAfter;
  }
}

function fechaUtc(fecha: number): string {
  return new Date(fecha).toISOString().replace(/\.\d{3}Z$/, "Z");
}

interface UsuarioInterno {
  id: number;
  full_name: string;
  username: string;
  email: string;
  password_hash: string;
  role: "consulta" | "administrador";
  active: number;
  failed_attempts: number;
  locked_until_utc: string | null;
}

type MotivoIntento = "ok" | "credenciales" | "desconocido" | "inactivo" | "bloqueado";

function buscarUsuario(db: DatabaseSync, username: string): UsuarioInterno | undefined {
  return db
    .prepare(
      `
      SELECT
        id,
        full_name,
        username,
        email,
        password_hash,
        role,
        active,
        failed_attempts,
        locked_until_utc
      FROM users
      WHERE username = ? COLLATE NOCASE
    `,
    )
    .get(username.trim()) as UsuarioInterno | undefined;
}

function registrarIntento(
  db: DatabaseSync,
  username: string,
  usuarioId: number | null,
  exito: boolean,
  motivo: MotivoIntento,
  ip: string | null,
  ahora: number,
): void {
  db.prepare(
    `
    INSERT INTO login_attempts (
      username_attempted,
      user_id,
      success,
      reason,
      source_ip,
      attempted_at_utc
    )
    VALUES (?, ?, ?, ?, ?, ?)
  `,
  ).run(
    Array.from(username.trim()).slice(0, 64).join(""),
    usuarioId,
    exito ? 1 : 0,
    motivo,
    ip === "::1" ? "127.0.0.1" : ip !== null && ip.length >= 7 && ip.length <= 45 ? ip : null,
    fechaUtc(ahora),
  );
}

function auditarAcceso(
  db: DatabaseSync,
  usuarioId: number | null,
  accion: "login_ok" | "login_fail" | "account_locked",
  motivo: string | null,
  ahora: number,
): void {
  registrarAuditoria(db, {
    user_id: usuarioId,
    action: accion,
    entity: "users",
    entity_id: usuarioId === null ? null : String(usuarioId),
    result: accion === "login_ok" ? "exito" : "rechazo",
    reason: motivo,
    created_at_utc: fechaUtc(ahora),
  });
}

function registrarRechazoLogin(
  db: DatabaseSync,
  username: string,
  usuarioId: number | null,
  motivo: MotivoIntento,
  ip: string | null,
  ahora: number,
): void {
  db.exec("BEGIN IMMEDIATE");
  try {
    registrarIntento(db, username, usuarioId, false, motivo, ip, ahora);
    auditarAcceso(db, usuarioId, "login_fail", motivo, ahora);
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

function credencialesInvalidas(): ErrorAutenticacion {
  return new ErrorAutenticacion(401, "invalid_credentials", "Usuario o contraseña incorrectos.");
}

function cuentaBloqueada(hasta: number, ahora: number): ErrorAutenticacion {
  return new ErrorAutenticacion(
    423,
    "account_locked",
    "La cuenta está bloqueada temporalmente.",
    Math.max(1, Math.ceil((hasta - ahora) / 1000)),
  );
}

export async function iniciarSesion(
  db: DatabaseSync,
  datos: DatosLogin,
  ip: string | null = null,
): Promise<ResultadoLogin> {
  const usuario = buscarUsuario(db, datos.username);
  const ahora = Date.now();

  if (!usuario) {
    await realizarVerificacionFicticia(datos.password);
    registrarRechazoLogin(db, datos.username, null, "desconocido", ip, ahora);

    throw credencialesInvalidas();
  }

  if (usuario.active !== 1) {
    await realizarVerificacionFicticia(datos.password);
    registrarRechazoLogin(db, datos.username, usuario.id, "inactivo", ip, ahora);

    throw credencialesInvalidas();
  }

  const bloqueadoHasta = usuario.locked_until_utc ? Date.parse(usuario.locked_until_utc) : 0;

  if (bloqueadoHasta > ahora) {
    registrarRechazoLogin(db, datos.username, usuario.id, "bloqueado", ip, ahora);

    throw cuentaBloqueada(bloqueadoHasta, ahora);
  }

  const claveCorrecta = await verificarContrasena(datos.password, usuario.password_hash);

  // Volver a consultar el estado después de verificar la contraseña.
  const actual = buscarUsuario(db, datos.username);
  const momento = Date.now();

  if (
    !actual ||
    actual.id !== usuario.id ||
    actual.active !== 1 ||
    actual.password_hash !== usuario.password_hash
  ) {
    registrarRechazoLogin(db, datos.username, actual?.id ?? null, "credenciales", ip, momento);
    throw credencialesInvalidas();
  }

  const bloqueoActual = actual.locked_until_utc ? Date.parse(actual.locked_until_utc) : 0;

  if (bloqueoActual > momento) {
    registrarRechazoLogin(db, datos.username, actual.id, "bloqueado", ip, momento);

    throw cuentaBloqueada(bloqueoActual, momento);
  }

  if (!claveCorrecta) {
    const intentosPrevios = actual.locked_until_utc ? 0 : actual.failed_attempts;

    const intentos = intentosPrevios + 1;
    const bloquear = intentos >= MAX_INTENTOS;
    const hasta = momento + BLOQUEO_MS;

    db.exec("BEGIN IMMEDIATE");

    try {
      db.prepare(
        `
        UPDATE users
        SET failed_attempts = ?, locked_until_utc = ?
        WHERE id = ?
      `,
      ).run(Math.min(intentos, MAX_INTENTOS), bloquear ? fechaUtc(hasta) : null, actual.id);

      registrarIntento(db, datos.username, actual.id, false, "credenciales", ip, momento);
      auditarAcceso(db, actual.id, "login_fail", "credenciales", momento);
      if (bloquear) auditarAcceso(db, actual.id, "account_locked", "bloqueado", momento);

      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }

    if (bloquear) {
      throw cuentaBloqueada(hasta, momento);
    }

    throw credencialesInvalidas();
  }

  const token = generarToken();
  const vencimiento = fechaUtc(momento + DURACION_SESION_MS);
  const fecha = fechaUtc(momento);

  db.exec("BEGIN IMMEDIATE");

  try {
    db.prepare(
      `
      UPDATE users
      SET failed_attempts = 0,
          locked_until_utc = NULL,
          last_login_utc = ?
      WHERE id = ?
    `,
    ).run(fecha, actual.id);

    db.prepare(
      `
      INSERT INTO sessions (
        user_id,
        token_hash,
        created_at_utc,
        last_seen_utc,
        expires_at_utc
      )
      VALUES (?, ?, ?, ?, ?)
    `,
    ).run(actual.id, generarHashToken(token), fecha, fecha, vencimiento);

    registrarIntento(db, datos.username, actual.id, true, "ok", ip, momento);
    auditarAcceso(db, actual.id, "login_ok", null, momento);

    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }

  return {
    token,
    expires_at_utc: vencimiento,
    user: {
      id: actual.id,
      full_name: actual.full_name,
      username: actual.username,
      email: actual.email,
      role: actual.role,
    },
  };
}

interface SesionInterna {
  id: number;
  user_id: number;
  created_at_utc: string;
  last_seen_utc: string;
  expires_at_utc: string;
  revoked_at_utc: string | null;
  full_name: string;
  username: string;
  email: string;
  role: "consulta" | "administrador";
  active: number;
}

function sesionInvalida(): ErrorAutenticacion {
  return new ErrorAutenticacion(401, "unauthenticated", "Inicia sesión para continuar");
}

export function validarSesion(db: DatabaseSync, token: string): UsuarioPublico {
  if (!/^[a-f0-9]{64}$/.test(token)) {
    throw sesionInvalida();
  }

  const hashToken = generarHashToken(token);

  const sesion = db
    .prepare(
      `
    SELECT
      s.id,
      s.user_id,
      s.created_at_utc,
      s.last_seen_utc,
      s.expires_at_utc,
      s.revoked_at_utc,
      u.full_name,
      u.username,
      u.email,
      u.role,
      u.active
    FROM sessions s
    INNER JOIN users u ON u.id = s.user_id
    WHERE s.token_hash = ?
  `,
    )
    .get(hashToken) as SesionInterna | undefined;

  if (!sesion || sesion.revoked_at_utc || sesion.active !== 1) {
    throw sesionInvalida();
  }

  const ahora = Date.now();
  const ultimaActividad = Date.parse(sesion.last_seen_utc);
  const inicio = Date.parse(sesion.created_at_utc);
  const vencimiento = Date.parse(sesion.expires_at_utc);

  if (
    !Number.isFinite(ultimaActividad) ||
    !Number.isFinite(inicio) ||
    !Number.isFinite(vencimiento) ||
    ahora >= vencimiento ||
    ahora - inicio >= DURACION_SESION_MS ||
    ahora - ultimaActividad >= INACTIVIDAD_MS
  ) {
    throw sesionInvalida();
  }

  db.prepare(
    `
    UPDATE sessions
    SET last_seen_utc = ?
    WHERE id = ?
  `,
  ).run(fechaUtc(ahora), sesion.id);

  return {
    id: sesion.user_id,
    full_name: sesion.full_name,
    username: sesion.username,
    email: sesion.email,
    role: sesion.role,
  };
}

export function cerrarSesion(db: DatabaseSync, token: string): void {
  db.exec("BEGIN IMMEDIATE");
  try {
    const usuario = validarSesion(db, token);
    const fecha = fechaUtc(Date.now());
    db.prepare("UPDATE sessions SET revoked_at_utc = ? WHERE token_hash = ?").run(
      fecha,
      generarHashToken(token),
    );
    registrarAuditoria(db, {
      user_id: usuario.id,
      action: "logout",
      entity: "users",
      entity_id: String(usuario.id),
      result: "exito",
      created_at_utc: fecha,
    });
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

export class ErrorCreacionUsuario extends ErrorAutenticacion {
  public readonly errors: ErrorCampo[];

  constructor(statusCode: number, code: string, message: string, errors: ErrorCampo[]) {
    super(statusCode, code, message);
    this.name = "ErrorCreacionUsuario";
    this.errors = errors;
  }
}

export async function crearUsuario(
  db: DatabaseSync,
  datos: NuevoUsuario,
  autorId: number,
): Promise<UsuarioPublico> {
  const nombre = datos.full_name.trim();
  const username = datos.username.trim();
  const email = datos.email.trim().toLowerCase();

  if (Buffer.byteLength(datos.password, "utf8") > 72) {
    throw new ErrorCreacionUsuario(
      400,
      "validation_error",
      "Los datos ingresados no son válidos.",
      [
        {
          field: "password",
          message: "La contraseña no puede superar los 72 bytes.",
        },
      ],
    );
  }

  const passwordHash = await generarHashContrasena(datos.password);

  db.exec("BEGIN IMMEDIATE");

  try {
    const errores: ErrorCampo[] = [];

    const usuarioExistente = db
      .prepare(
        `
      SELECT id FROM users
      WHERE username = ? COLLATE NOCASE
    `,
      )
      .get(username);

    if (usuarioExistente) {
      errores.push({
        field: "username",
        message: "El nombre de usuario ya está registrado.",
      });
    }

    const correoExistente = db
      .prepare(
        `
      SELECT id FROM users
      WHERE email = ? COLLATE NOCASE
    `,
      )
      .get(email);

    if (correoExistente) {
      errores.push({
        field: "email",
        message: "El correo electrónico ya está registrado.",
      });
    }

    if (errores.length > 0) {
      throw new ErrorCreacionUsuario(
        409,
        "duplicate_value",
        "Existen datos que ya están registrados.",
        errores,
      );
    }

    const resultado = db
      .prepare(
        `
      INSERT INTO users (
        full_name,
        username,
        email,
        password_hash,
        role
      )
      VALUES (?, ?, ?, ?, ?)
    `,
      )
      .run(nombre, username, email, passwordHash, datos.role);

    const usuario: UsuarioPublico = {
      id: Number(resultado.lastInsertRowid),
      full_name: nombre,
      username,
      email,
      role: datos.role,
    };

    registrarAuditoria(db, {
      user_id: autorId,
      action: "user_create",
      entity: "users",
      entity_id: String(usuario.id),
      result: "exito",
    });
    db.exec("COMMIT");

    return usuario;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}
