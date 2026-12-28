export interface ErrorCampo {
  field: string;
  message: string;
}

export interface DatosLogin {
  username: string;
  password: string;
}

export interface NuevoUsuario extends DatosLogin {
  full_name: string;
  email: string;
  role: "consulta" | "administrador";
}

function obtenerCampos(datos: unknown): Record<string, unknown> {
  if (datos !== null && typeof datos === "object" && !Array.isArray(datos)) {
    return datos as Record<string, unknown>;
  }

  return {};
}

export function validarLogin(datos: unknown): ErrorCampo[] {
  const campos = obtenerCampos(datos);
  const errores: ErrorCampo[] = [];

  if (typeof campos.username !== "string" || !campos.username.trim()) {
    errores.push({
      field: "username",
      message: "El nombre de usuario es obligatorio.",
    });
  } else if (Array.from(campos.username).length > 64) {
    errores.push({
      field: "username",
      message: "El nombre de usuario no puede superar los 64 caracteres.",
    });
  }

  if (typeof campos.password !== "string" || campos.password.length === 0) {
    errores.push({
      field: "password",
      message: "La contraseña es obligatoria.",
    });
  } else if (Array.from(campos.password).length > 64) {
    errores.push({
      field: "password",
      message: "La contraseña no puede superar los 64 caracteres.",
    });
  }

  for (const campo of Object.keys(campos)) {
    if (!["username", "password"].includes(campo)) {
      errores.push({
        field: campo,
        message: "Campo no permitido.",
      });
    }
  }

  return errores;
}

export function validarNuevoUsuario(datos: unknown): ErrorCampo[] {
  const campos = obtenerCampos(datos);
  const errores: ErrorCampo[] = [];

  const nombre = typeof campos.full_name === "string" ? campos.full_name.trim() : "";

  const usuario = typeof campos.username === "string" ? campos.username : "";

  const correo = typeof campos.email === "string" ? campos.email : "";

  const clave = typeof campos.password === "string" ? campos.password : "";

  const rol = campos.role;

  if (nombre.length < 2 || nombre.length > 100) {
    errores.push({
      field: "full_name",
      message: "El nombre debe tener entre 2 y 100 caracteres.",
    });
  }

  if (!/^[A-Za-z0-9._-]{3,30}$/.test(usuario)) {
    errores.push({
      field: "username",
      message: "El usuario debe tener entre 3 y 30 caracteres válidos.",
    });
  }

  if (correo.length < 6 || correo.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) {
    errores.push({
      field: "email",
      message: "El correo electrónico no es válido.",
    });
  }

  if (
    clave.length < 10 ||
    clave.length > 64 ||
    !/[A-Z]/.test(clave) ||
    !/[a-z]/.test(clave) ||
    !/[0-9]/.test(clave) ||
    (usuario.length > 0 && clave.toLowerCase().includes(usuario.toLowerCase()))
  ) {
    errores.push({
      field: "password",
      message:
        "La contraseña debe tener entre 10 y 64 caracteres, incluir mayúsculas, minúsculas y dígitos, y no contener el usuario.",
    });
  }

  if (rol !== "consulta" && rol !== "administrador") {
    errores.push({
      field: "role",
      message: "El rol debe ser consulta o administrador.",
    });
  }

  for (const campo of Object.keys(campos)) {
    if (!["full_name", "username", "email", "password", "role"].includes(campo)) {
      errores.push({
        field: campo,
        message: "Campo no permitido.",
      });
    }
  }

  return errores;
}
