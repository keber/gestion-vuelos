// Creación de usuarios. Las reglas y los textos son los de backend/src/auth/validaciones.ts.

import type { Usuario } from "@/features/acceso/autenticacion";
import { pedir } from "@/lib/api";

/** `NuevoUsuario` del contrato; el rol es `null` hasta que se elige. */
export interface DatosUsuario {
  full_name: string;
  username: string;
  email: string;
  password: string;
  role: Usuario["role"] | null;
}

export type CampoUsuario = keyof DatosUsuario;
export const CAMPOS_USUARIO = ["full_name", "username", "email", "password", "role"] as const;

/** Cuenta caracteres como la API: un emoji es uno. */
const longitud = (texto: string) => Array.from(texto).length;
const entre = (texto: string, minimo: number, maximo: number) =>
  longitud(texto) >= minimo && longitud(texto) <= maximo;

/** Entrega el mensaje de cada campo inválido. */
export function validarNuevoUsuario(d: DatosUsuario): Partial<Record<CampoUsuario, string>> {
  const errores: Partial<Record<CampoUsuario, string>> = {};

  if (!entre(d.full_name.trim(), 2, 100))
    errores.full_name = "El nombre debe tener entre 2 y 100 caracteres.";

  if (!/^[A-Za-z0-9._-]{3,30}$/.test(d.username))
    errores.username = "El usuario debe tener entre 3 y 30 caracteres válidos, sin espacios.";

  if (!entre(d.email, 6, 254) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email))
    errores.email = "El correo electrónico no es válido.";

  if (
    !entre(d.password, 10, 64) ||
    !/[A-Z]/.test(d.password) ||
    !/[a-z]/.test(d.password) ||
    !/[0-9]/.test(d.password) ||
    (d.username !== "" && d.password.toLowerCase().includes(d.username.toLowerCase()))
  )
    errores.password =
      "La contraseña debe tener entre 10 y 64 caracteres, incluir mayúsculas, minúsculas y dígitos, y no contener el usuario.";
  else if (new TextEncoder().encode(d.password).length > 72)
    errores.password = "La contraseña no puede superar los 72 bytes en UTF-8.";

  if (!d.role) errores.role = "El rol debe ser consulta o administrador.";

  return errores;
}

export const crearUsuario = (datos: DatosUsuario) =>
  pedir<Usuario>("/usuarios", { metodo: "POST", cuerpo: datos });
