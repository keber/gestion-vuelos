// Reglas de estado de un vuelo. Se trasladarán al backend cuando exista la API.

import type { CodigoAerodromo } from "@/features/catalogos/catalogos";

export type Estado = "Programado" | "En Horario" | "Retrasado" | "Cancelado" | "Aterrizado";

export type Tipo = "Llegada" | "Salida";

export const ESTADOS: Estado[] = [
  "Programado",
  "En Horario",
  "Retrasado",
  "Cancelado",
  "Aterrizado",
];

// Cambios válidos desde cada estado. Cancelado y Aterrizado son finales.
export const TRANSICIONES: Record<Estado, Estado[]> = {
  Programado: ["En Horario", "Retrasado", "Cancelado"],
  "En Horario": ["Retrasado", "Aterrizado", "Cancelado"],
  Retrasado: ["En Horario", "Aterrizado", "Cancelado"],
  Cancelado: [],
  Aterrizado: [],
};

export const esFinal = (e: Estado) => TRANSICIONES[e].length === 0;
export const requiereMotivo = (e: Estado) => e === "Retrasado" || e === "Cancelado";

export const MOTIVO_PENDIENTE = "[Listado de motivos: pendiente de definir]";

export interface Cambio {
  estado: Estado;
  fechaHora: string;
  usuario: string;
  motivo?: string;
}

export interface Vuelo {
  id: string;
  numero: string;
  tipo: Tipo;
  /** Aeródromo del simulador donde opera el vuelo: siempre SCTB o SCLC. */
  aerodromo: CodigoAerodromo;
  /** El otro extremo: destino de una salida u origen de una llegada (código base o nombre de un destino). */
  otro: string;
  aerolinea: string;
  aeronave: string;
  fechaHora: string;
  estado: Estado;
  historial: Cambio[];
}

/** Aplica un cambio de estado; rechaza los no válidos y los que piden motivo sin traerlo. */
export function cambiarEstado(
  v: Vuelo,
  nuevo: Estado,
  usuario: string,
  ahora: Date,
  motivo?: string,
): Vuelo {
  if (!TRANSICIONES[v.estado].includes(nuevo)) {
    throw new Error(`Cambio no válido: ${v.estado} → ${nuevo}`);
  }
  if (requiereMotivo(nuevo) && !motivo) throw new Error("Falta el motivo");
  return {
    ...v,
    estado: nuevo,
    historial: [
      ...v.historial,
      { estado: nuevo, fechaHora: ahora.toISOString(), usuario, ...(motivo ? { motivo } : {}) },
    ],
  };
}
