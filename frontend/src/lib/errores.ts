// Convierte los errores de la API en textos para mostrar en un formulario.

import { ErrorApi, ErrorConexion } from "@/lib/api";

export interface ErroresFormulario<Campo extends string> {
  campos: Partial<Record<Campo, string>>;
  /** Mensaje que no corresponde a un campo en particular. */
  general: string | null;
}

export function mensajeDeError(error: unknown): string {
  if (error instanceof ErrorApi) return error.message;
  if (error instanceof ErrorConexion && error.motivo === "red")
    return "No pudimos conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.";
  return "El servidor no respondió como se esperaba. Inténtalo de nuevo en unos momentos.";
}

/** Reparte los errores de la API entre los campos indicados; lo demás queda como mensaje general. */
export function erroresDeFormulario<Campo extends string>(
  error: unknown,
  nombres: readonly Campo[],
): ErroresFormulario<Campo> {
  const recibidos = error instanceof ErrorApi ? error.errors : [];
  const campos: Partial<Record<Campo, string>> = {};
  let sinCampo = recibidos.length === 0;
  for (const { field, message } of recibidos) {
    const nombre = nombres.find((n) => n === field);
    if (nombre) campos[nombre] ??= message;
    else sinCampo = true;
  }
  return { campos, general: sinCampo ? mensajeDeError(error) : null };
}
