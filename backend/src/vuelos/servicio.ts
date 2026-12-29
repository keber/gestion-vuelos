import type { DatabaseSync } from "node:sqlite";

import type { ErrorCampo, NuevoVuelo } from "./validaciones.ts";

interface Aerolinea {
  id: number;
  code: string;
  name: string;
  active: number;
}

interface Aerodromo {
  id: number;
  code: string;
  name: string;
  timezone: string;
  active: number;
}

interface Aeronave {
  id: number;
  model: string;
  active: number;
}

export interface CatalogosVuelo {
  aerolinea: Aerolinea;
  origen: Aerodromo;
  destino: Aerodromo;
  aeronave: Aeronave | null;
}

export type ResultadoCatalogos =
  { valido: true; catalogos: CatalogosVuelo } | { valido: false; errores: ErrorCampo[] };

// Buscar una aerolínea por su código.
function buscarAerolinea(db: DatabaseSync, codigo: string): Aerolinea | undefined {
  return db
    .prepare(
      `
      SELECT id, code, name, active
      FROM airlines
      WHERE code = ?
    `,
    )
    .get(codigo) as Aerolinea | undefined;
}

// Buscar un aeródromo por su código.
function buscarAerodromo(db: DatabaseSync, codigo: string): Aerodromo | undefined {
  return db
    .prepare(
      `
      SELECT id, code, name, timezone, active
      FROM airports
      WHERE code = ?
    `,
    )
    .get(codigo) as Aerodromo | undefined;
}

// Buscar un modelo de aeronave por su identificador.
function buscarAeronave(db: DatabaseSync, id: number): Aeronave | undefined {
  return db
    .prepare(
      `
      SELECT id, model, active
      FROM aircraft_types
      WHERE id = ?
    `,
    )
    .get(id) as Aeronave | undefined;
}

// Validar existencia y estado activo de los catálogos.
export function validarCatalogos(db: DatabaseSync, datos: NuevoVuelo): ResultadoCatalogos {
  const errores: ErrorCampo[] = [];

  const aerolinea = buscarAerolinea(db, datos.airline_code);

  const origen = buscarAerodromo(db, datos.origin_code);

  const destino = buscarAerodromo(db, datos.destination_code);

  let aeronave: Aeronave | null = null;

  // 1. Validar aerolínea.
  if (!aerolinea) {
    errores.push({
      field: "airline_code",
      message: `La aerolínea ${datos.airline_code} no existe.`,
    });
  } else if (aerolinea.active !== 1) {
    errores.push({
      field: "airline_code",
      message: `La aerolínea ${datos.airline_code} está inactiva.`,
    });
  }

  // 2. Validar aeródromo de origen.
  if (!origen) {
    errores.push({
      field: "origin_code",
      message: `El aeródromo ${datos.origin_code} no existe.`,
    });
  } else if (origen.active !== 1) {
    errores.push({
      field: "origin_code",
      message: `El aeródromo ${datos.origin_code} está inactivo.`,
    });
  }

  // 3. Validar aeródromo de destino.
  if (!destino) {
    errores.push({
      field: "destination_code",
      message: `El aeródromo ${datos.destination_code} no existe.`,
    });
  } else if (destino.active !== 1) {
    errores.push({
      field: "destination_code",
      message: `El aeródromo ${datos.destination_code} está inactivo.`,
    });
  }

  // 4. Validar aeronave opcional.
  if (datos.aircraft_type_id !== null) {
    const modelo = buscarAeronave(db, datos.aircraft_type_id);

    if (!modelo) {
      errores.push({
        field: "aircraft_type_id",
        message: "El modelo de aeronave no existe.",
      });
    } else if (modelo.active !== 1) {
      errores.push({
        field: "aircraft_type_id",
        message: "El modelo de aeronave está inactivo.",
      });
    } else {
      aeronave = modelo;
    }
  }

  // 5. Devolver los errores encontrados.
  if (errores.length > 0 || !aerolinea || !origen || !destino) {
    return {
      valido: false,
      errores,
    };
  }

  // 6. Devolver los catálogos validados.
  return {
    valido: true,
    catalogos: {
      aerolinea,
      origen,
      destino,
      aeronave,
    },
  };
}

// Comprobar si el identificador de operación ya está registrado.
export function existeOperacion(db: DatabaseSync, identificador: string): boolean {
  const resultado = db
    .prepare(
      `
      SELECT 1
      FROM flights
      WHERE operation_id = ?
      LIMIT 1
    `,
    )
    .get(identificador);

  return resultado !== undefined;
}
