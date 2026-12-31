import type { DatabaseSync } from "node:sqlite";

import { ESTADOS, rangoDelDia, type Estado, type FiltrosVuelos } from "./filtros.ts";

interface Extremo {
  code: string;
  name: string;
  timezone: string;
}

/** Vuelo tal como lo entrega la API (esquema `Vuelo` del contrato). */
export interface Vuelo {
  operation_id: string;
  airline: { code: string; name: string };
  origin: Extremo;
  destination: Extremo;
  aircraft_type: { id: number; model: string } | null;
  departure_utc: string;
  arrival_utc: string;
  status: Estado;
  revision: number;
  updated_at_utc: string;
}

export interface ResultadoVuelos {
  total: number;
  count_by_status: Record<Estado, number>;
  message: string | null;
  items: Vuelo[];
}

type Fila = Record<string, string> & { aircraft_id: number | null; revision: number };

const SELECCION = `
  SELECT f.operation_id, f.departure_utc, f.arrival_utc, f.status, f.revision, f.updated_at_utc,
         l.code AS airline_code, l.name AS airline_name,
         o.code AS origin_code, o.name AS origin_name, o.timezone AS origin_timezone,
         d.code AS destination_code, d.name AS destination_name, d.timezone AS destination_timezone,
         m.id AS aircraft_id, m.model AS aircraft_model
  FROM flights f
  JOIN airlines l ON l.id = f.airline_id
  JOIN airports o ON o.id = f.origin_id
  JOIN airports d ON d.id = f.destination_id
  LEFT JOIN aircraft_types m ON m.id = f.aircraft_type_id`;

/** Arma la consulta con los filtros recibidos. Los valores siempre viajan como parámetros. */
export function prepararConsulta(filtros: FiltrosVuelos): { sql: string; parametros: string[] } {
  const condiciones: string[] = [];
  const parametros: string[] = [];
  const agregar = (condicion: string, ...valores: string[]) => {
    condiciones.push(condicion);
    parametros.push(...valores);
  };

  if (filtros.date !== undefined) {
    const { desde, hasta } = rangoDelDia(filtros.date);
    agregar("f.departure_utc >= ? AND f.departure_utc < ?", desde, hasta);
  }
  if (filtros.airport !== undefined) {
    // Se compara el id, y no el código, para que SQLite use los índices de flights.
    const origen = "f.origin_id = (SELECT id FROM airports WHERE code = ?)";
    const destino = "f.destination_id = (SELECT id FROM airports WHERE code = ?)";
    if (filtros.direction === "salida") agregar(origen, filtros.airport);
    else if (filtros.direction === "llegada") agregar(destino, filtros.airport);
    else agregar(`(${origen} OR ${destino})`, filtros.airport, filtros.airport);
  }
  if (filtros.airline !== undefined) {
    agregar("f.airline_id = (SELECT id FROM airlines WHERE code = ?)", filtros.airline);
  }
  if (filtros.status !== undefined) agregar("f.status = ?", filtros.status);

  const donde = condiciones.length > 0 ? `\n  WHERE ${condiciones.join(" AND ")}` : "";
  return { sql: `${SELECCION}${donde}\n  ORDER BY f.departure_utc, f.operation_id`, parametros };
}

export function consultarVuelos(db: DatabaseSync, filtros: FiltrosVuelos): ResultadoVuelos {
  const { sql, parametros } = prepararConsulta(filtros);
  const items = (db.prepare(sql).all(...parametros) as Fila[]).map(presentar);

  const conteo = Object.fromEntries(ESTADOS.map((e) => [e, 0])) as Record<Estado, number>;
  for (const vuelo of items) conteo[vuelo.status]++;

  return {
    total: items.length,
    count_by_status: conteo,
    message: items.length > 0 ? null : "No se encontraron vuelos",
    items,
  };
}

/** Busca un vuelo por su identificador ya normalizado, como `AND-104`. */
export function buscarVuelo(db: DatabaseSync, operationId: string): Vuelo | undefined {
  const fila = db.prepare(`${SELECCION}\n  WHERE f.operation_id = ?`).get(operationId);
  return fila ? presentar(fila as Fila) : undefined;
}

function presentar(fila: Fila): Vuelo {
  const extremo = (lado: "origin" | "destination"): Extremo => ({
    code: fila[`${lado}_code`]!,
    name: fila[`${lado}_name`]!,
    timezone: fila[`${lado}_timezone`]!,
  });
  return {
    operation_id: fila["operation_id"]!,
    airline: { code: fila["airline_code"]!, name: fila["airline_name"]! },
    origin: extremo("origin"),
    destination: extremo("destination"),
    aircraft_type:
      fila.aircraft_id === null ? null : { id: fila.aircraft_id, model: fila["aircraft_model"]! },
    departure_utc: fila["departure_utc"]!,
    arrival_utc: fila["arrival_utc"]!,
    status: fila["status"] as Estado,
    revision: fila.revision,
    updated_at_utc: fila["updated_at_utc"]!,
  };
}
