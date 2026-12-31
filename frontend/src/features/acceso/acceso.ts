// Reglas de acceso y sesión (P-12). Las aplica la API; aquí se usan para informar y cerrar la sesión a tiempo.

export type Rol = "Administrador" | "Consulta";

export const MAX_INTENTOS = 5;
export const BLOQUEO_MIN = 15;
export const INACTIVIDAD_MIN = 30;
export const SESION_MAX_HORAS = 8;

/** La sesión vence tras 30 minutos sin actividad o a las 8 horas de iniciada. */
export function sesionVencida(inicio: number, ultimaActividad: number, ahora: number): boolean {
  return (
    ahora - ultimaActividad >= INACTIVIDAD_MIN * 60_000 ||
    ahora - inicio >= SESION_MAX_HORAS * 3_600_000
  );
}
