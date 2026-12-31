// Único lugar que sabe dónde se guarda la sesión. Para cambiar sessionStorage, basta con este archivo.
// El rol no se guarda: siempre lo informa la API.

const CLAVE = "gestion-vuelos.sesion";

export interface SesionGuardada {
  token: string;
  expires_at_utc: string;
}

/**
 * Se usa solo si el navegador bloquea el almacenamiento: la sesión funciona y las peticiones
 * llevan su token, pero se pierde al recargar.
 */
let enMemoria: SesionGuardada | null = null;

export const esSesionValida = ({ token, expires_at_utc }: Partial<SesionGuardada>) =>
  typeof token === "string" && token !== "" && !Number.isNaN(Date.parse(expires_at_utc ?? ""));

export function leerSesion(): SesionGuardada | null {
  if (enMemoria) return enMemoria;
  try {
    const guardada = JSON.parse(sessionStorage.getItem(CLAVE) ?? "{}");
    return esSesionValida(guardada)
      ? { token: guardada.token, expires_at_utc: guardada.expires_at_utc }
      : null;
  } catch {
    return null;
  }
}

export function guardarSesion({ token, expires_at_utc }: SesionGuardada): void {
  const sesion = { token, expires_at_utc };
  try {
    sessionStorage.setItem(CLAVE, JSON.stringify(sesion));
    enMemoria = null;
  } catch {
    enMemoria = sesion;
  }
}

export function borrarSesion(): void {
  enMemoria = null;
  try {
    sessionStorage.removeItem(CLAVE);
  } catch {
    // Con el almacenamiento bloqueado no hay nada guardado que borrar.
  }
}
