/** URL base de la API a partir de `VITE_API_URL`. Por defecto `/api`: la API sirve el frontend. */
export function urlBase(valor: string | undefined): string {
  return valor?.trim().replace(/\/+$/, "") || "/api";
}

export const URL_BASE = urlBase(import.meta.env["VITE_API_URL"] as string | undefined);
