// Único lugar que sabe dónde se guarda la sesión. Para cambiar sessionStorage, basta con este archivo.
// El rol no se guarda: siempre lo informa la API.

const CLAVE = "gestion-vuelos.sesion";

export interface SesionGuardada {
  token: string;
  expires_at_utc: string;
}

export function leerSesion(): SesionGuardada | null {
  try {
    const { token, expires_at_utc } = JSON.parse(sessionStorage.getItem(CLAVE) ?? "{}");
    const valida = typeof token === "string" && token && !Number.isNaN(Date.parse(expires_at_utc));
    return valida ? { token, expires_at_utc } : null;
  } catch {
    return null;
  }
}

export function guardarSesion({ token, expires_at_utc }: SesionGuardada): void {
  sessionStorage.setItem(CLAVE, JSON.stringify({ token, expires_at_utc }));
}

export function borrarSesion(): void {
  sessionStorage.removeItem(CLAVE);
}
