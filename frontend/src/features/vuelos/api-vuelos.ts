// Peticiones de consulta de vuelos.

import type { ResultadoVuelos, Vuelo } from "@/features/vuelos/vuelo";
import { pedir } from "@/lib/api";

/** `consulta` son los parámetros de la dirección, con `?`, o vacío para todos los vuelos. */
export const listarVuelos = (consulta: string, senal: AbortSignal) =>
  pedir<ResultadoVuelos>(`/vuelos${consulta}`, { senal });

export const obtenerVuelo = (operationId: string, senal: AbortSignal) =>
  pedir<Vuelo>(`/vuelos/${encodeURIComponent(operationId)}`, { senal });
