// Peticiones de acceso de la API. Los tipos siguen contracts/openapi.yaml.

import { pedir } from "@/lib/api";

export interface Usuario {
  id: number;
  full_name: string;
  username: string;
  email: string;
  role: "administrador" | "consulta";
}

export interface RespuestaLogin {
  token: string;
  expires_at_utc: string;
  user: Usuario;
}

export const iniciarSesion = (credenciales: { username: string; password: string }) =>
  pedir<RespuestaLogin>("/auth/login", { metodo: "POST", cuerpo: credenciales, token: null });

export const obtenerSesion = (senal?: AbortSignal) =>
  pedir<Usuario>("/auth/sesion", senal && { senal });

/** Recibe el token porque la sesión guardada se borra sin esperar esta respuesta. */
export const revocarSesion = (token: string) =>
  pedir<{ message: string }>("/auth/logout", { metodo: "POST", token, keepalive: true });
