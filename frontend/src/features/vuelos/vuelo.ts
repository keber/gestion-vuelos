// Vuelo según contracts/openapi.yaml y sus reglas de estado. La API es la que valida los cambios.

export const ESTADOS = [
  "Programado",
  "En Horario",
  "Retrasado",
  "Cancelado",
  "Aterrizado",
] as const;
export type Estado = (typeof ESTADOS)[number];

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

/** Origen o destino de un vuelo. */
export interface Extremo {
  code: string;
  name: string;
  timezone: string;
}

export interface Vuelo {
  operation_id: string;
  airline: { code: string; name: string };
  origin: Extremo;
  destination: Extremo;
  aircraft_type: { id: number; model: string } | null;
  departure_utc: string;
  arrival_utc: string;
  status: Estado;
  /** Aumenta con cada operación. Se envía al modificar el vuelo para detectar cambios simultáneos. */
  revision: number;
  updated_at_utc: string;
}

export interface ResultadoVuelos {
  total: number;
  count_by_status: Record<Estado, number>;
  /** «No se encontraron vuelos» si la lista está vacía. */
  message: string | null;
  items: Vuelo[];
}

export const modeloTexto = (v: Vuelo) => v.aircraft_type?.model ?? "Sin asignar";
