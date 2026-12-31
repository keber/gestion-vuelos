// Cliente HTTP de la API. Es el único archivo que usa `fetch`.

import { leerSesion } from "@/lib/sesion-guardada";
import { URL_BASE } from "@/lib/url-base";

export interface ErrorCampo {
  field: string;
  message: string;
}

/** La API respondió con un error en el formato del contrato. */
export class ErrorApi extends Error {
  override readonly name = "ErrorApi";
  constructor(
    readonly estado: number,
    readonly code: string,
    message: string,
    readonly errors: ErrorCampo[] = [],
    /** Segundos de `Retry-After`, si vino. */
    readonly retryAfter: number | null = null,
  ) {
    super(message);
  }
}

/** No se obtuvo una respuesta de la API: falló la red o contestó otra cosa, como el HTML de un proxy. */
export class ErrorConexion extends Error {
  override readonly name = "ErrorConexion";
  constructor(
    readonly motivo: "red" | "respuesta",
    /** Estado HTTP recibido; `null` si no hubo respuesta. */
    readonly estado: number | null = null,
    causa?: unknown,
  ) {
    super(
      motivo === "red"
        ? "No se pudo conectar con la API"
        : "La respuesta no tiene el formato de la API",
      { cause: causa },
    );
  }
}

export interface OpcionesPeticion {
  metodo?: "GET" | "POST" | "PUT" | "PATCH";
  cuerpo?: unknown;
  /** Por defecto, el de la sesión guardada. `null` envía la petición sin token. */
  token?: string | null;
  senal?: AbortSignal;
  /** Completa el envío aunque se cierre la pestaña. */
  keepalive?: boolean;
}

/**
 * Hace una petición a la API y entrega el JSON de la respuesta.
 * Falla con `ErrorApi` o `ErrorConexion`; si se cancela con `senal`, con el error de cancelación.
 */
export async function pedir<T>(ruta: `/${string}`, opciones: OpcionesPeticion = {}): Promise<T> {
  const {
    metodo = "GET",
    cuerpo,
    token = leerSesion()?.token ?? null,
    senal,
    keepalive = false,
  } = opciones;
  const headers: Record<string, string> = { Accept: "application/json" };
  if (cuerpo !== undefined) headers["Content-Type"] = "application/json";
  if (token) headers["Authorization"] = `Bearer ${token}`;

  let respuesta: Response;
  let texto: string;
  try {
    respuesta = await fetch(URL_BASE + ruta, {
      method: metodo,
      headers,
      keepalive,
      ...(cuerpo !== undefined && { body: JSON.stringify(cuerpo) }),
      ...(senal && { signal: senal }),
    });
    texto = await respuesta.text();
  } catch (causa) {
    if (senal?.aborted) throw causa;
    throw new ErrorConexion("red", null, causa);
  }

  let datos: unknown;
  try {
    datos = JSON.parse(texto);
  } catch (causa) {
    throw new ErrorConexion("respuesta", respuesta.status, causa);
  }
  if (respuesta.ok) return datos as T;

  if (!esErrorDelContrato(datos)) throw new ErrorConexion("respuesta", respuesta.status);
  const espera = Number.parseInt(respuesta.headers.get("Retry-After") ?? "", 10);
  throw new ErrorApi(
    respuesta.status,
    datos.code,
    datos.message,
    datos.errors,
    Number.isNaN(espera) ? null : espera,
  );
}

function esErrorDelContrato(
  datos: unknown,
): datos is { code: string; message: string; errors?: ErrorCampo[] } {
  if (typeof datos !== "object" || datos === null) return false;
  const { code, message } = datos as Record<string, unknown>;
  return typeof code === "string" && typeof message === "string";
}
