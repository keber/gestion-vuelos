// Reglas de inicio de sesión y sesión. Usuarios ficticios: la autenticación real corresponde al backend.

export type Rol = "Administrador" | "Consulta";

export const USUARIOS: Record<string, { clave: string; rol: Rol }> = {
  "admin.demo": { clave: "Demo1234", rol: "Administrador" },
  "consulta.demo": { clave: "Demo1234", rol: "Consulta" },
};

export const MAX_INTENTOS = 5;
export const BLOQUEO_MIN = 15;
export const INACTIVIDAD_MIN = 30;
export const SESION_MAX_HORAS = 8;

export interface Acceso {
  fallos: number;
  bloqueadoHasta: number | null;
}

export const ACCESO_INICIAL: Acceso = { fallos: 0, bloqueadoHasta: null };

export const estaBloqueada = (a: Acceso, ahora: number) =>
  a.bloqueadoHasta !== null && ahora < a.bloqueadoHasta;

/** Registra un intento fallido; al quinto bloquea la cuenta 15 minutos. */
export function registrarFallo(a: Acceso, ahora: number): Acceso {
  const base = a.bloqueadoHasta !== null && ahora >= a.bloqueadoHasta ? ACCESO_INICIAL : a;
  const fallos = base.fallos + 1;
  return fallos >= MAX_INTENTOS
    ? { fallos, bloqueadoHasta: ahora + BLOQUEO_MIN * 60_000 }
    : { fallos, bloqueadoHasta: null };
}

/** La sesión vence tras 30 minutos sin actividad o a las 8 horas de iniciada. */
export function sesionVencida(inicio: number, ultimaActividad: number, ahora: number): boolean {
  return (
    ahora - ultimaActividad >= INACTIVIDAD_MIN * 60_000 ||
    ahora - inicio >= SESION_MAX_HORAS * 3_600_000
  );
}
