import type { DatabaseSync } from "node:sqlite";

import { registrarAuditoria } from "../auditoria/registro.ts";
import type { ErrorCampo, NuevoVuelo } from "./validaciones.ts";
import type { Vuelo } from "./consulta.ts";

// Error de negocio para identificadores de operación duplicados.
export class ErrorOperacionDuplicada extends Error {
  readonly statusCode = 409;
  readonly code = "duplicate_operation";
  readonly errors: ErrorCampo[] = [
    {
      field: "operation_id",
      message: "Ya está registrado",
    },
  ];

  constructor(identificador: string) {
    super(`Ya existe una operación con el identificador ${identificador}`);

    this.name = "ErrorOperacionDuplicada";
  }
}

// Identificar específicamente la restricción UNIQUE de operation_id.
function esErrorOperacionDuplicada(error: unknown): boolean {
  return (
    error instanceof Error &&
    "code" in error &&
    error.code === "ERR_SQLITE_ERROR" &&
    "errcode" in error &&
    error.errcode === 2067 &&
    error.message.includes("UNIQUE constraint failed: flights.operation_id")
  );
}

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
      message: `La aerolínea ${datos.airline_code} no existe`,
    });
  } else if (aerolinea.active !== 1) {
    errores.push({
      field: "airline_code",
      message: `La aerolínea ${datos.airline_code} está inactiva`,
    });
  }

  // 2. Validar aeródromo de origen.
  if (!origen) {
    errores.push({
      field: "origin_code",
      message: `El aeródromo ${datos.origin_code} no existe`,
    });
  } else if (origen.active !== 1) {
    errores.push({
      field: "origin_code",
      message: `El aeródromo ${datos.origin_code} está inactivo`,
    });
  }

  // 3. Validar aeródromo de destino.
  if (!destino) {
    errores.push({
      field: "destination_code",
      message: `El aeródromo ${datos.destination_code} no existe`,
    });
  } else if (destino.active !== 1) {
    errores.push({
      field: "destination_code",
      message: `El aeródromo ${datos.destination_code} está inactivo`,
    });
  }

  // 4. Validar aeronave opcional.
  if (datos.aircraft_type_id !== null) {
    const modelo = buscarAeronave(db, datos.aircraft_type_id);

    if (!modelo) {
      errores.push({
        field: "aircraft_type_id",
        message: "El modelo de aeronave no existe",
      });
    } else if (modelo.active !== 1) {
      errores.push({
        field: "aircraft_type_id",
        message: "El modelo de aeronave está inactivo",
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

// Resultado público de una creación de vuelo.
export interface ResultadoCreacionVuelo {
  flight: Vuelo;
  confirmation: {
    code: string;
    operation_id: string;
    action: "creacion";
    created_at_utc: string;
  };
}

// Generar el siguiente código de confirmación.
// Debe ejecutarse dentro de una transacción de escritura.
function generarCodigoConfirmacion(db: DatabaseSync): string {
  const resultado = db
    .prepare(
      `
      SELECT COALESCE(
        MAX(CAST(substr(code, 3) AS INTEGER)),
        0
      ) AS ultimo
      FROM confirmations
      `,
    )
    .get() as { ultimo: number };

  const siguiente = resultado.ultimo + 1;

  if (siguiente > 999999) {
    throw new Error("Se agotaron los códigos de confirmación");
  }

  return `C-${String(siguiente).padStart(4, "0")}`;
}

// Persistir un vuelo previamente validado y sus registros asociados.
export function crearVuelo(
  db: DatabaseSync,
  datos: NuevoVuelo,
  catalogos: CatalogosVuelo,
  autorId: number,
): ResultadoCreacionVuelo {
  db.exec("BEGIN IMMEDIATE");

  try {
    const fecha = new Date().toISOString().replace(/\.\d{3}Z$/, "Z");

    // 1. Insertar el vuelo.
    const insercionVuelo = db
      .prepare(
        `
        INSERT INTO flights (
          operation_id,
          airline_id,
          origin_id,
          destination_id,
          aircraft_type_id,
          departure_utc,
          arrival_utc,
          status,
          revision,
          created_by,
          updated_by,
          created_at_utc,
          updated_at_utc
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, 'Programado', 1, ?, ?, ?, ?)
        `,
      )
      .run(
        datos.operation_id,
        catalogos.aerolinea.id,
        catalogos.origen.id,
        catalogos.destino.id,
        catalogos.aeronave?.id ?? null,
        datos.departure_utc,
        datos.arrival_utc,
        autorId,
        autorId,
        fecha,
        fecha,
      );

    const vueloId = Number(insercionVuelo.lastInsertRowid);

    // 2. Recuperar el historial generado por SQLite.
    const historial = db
      .prepare(
        `
        SELECT id
        FROM flight_history
        WHERE flight_id = ?
          AND revision = 1
          AND field = 'status'
        `,
      )
      .get(vueloId) as { id: number } | undefined;

    if (!historial) {
      throw new Error("No se generó el historial inicial del vuelo");
    }

    // 3. Crear la confirmación.
    const codigo = generarCodigoConfirmacion(db);

    const insercionConfirmacion = db
      .prepare(
        `
        INSERT INTO confirmations (
          code,
          flight_id,
          history_id,
          change_type,
          created_by,
          created_at_utc
        )
        VALUES (?, ?, ?, 'creacion', ?, ?)
        `,
      )
      .run(codigo, vueloId, historial.id, autorId, fecha);

    const confirmacionId = Number(insercionConfirmacion.lastInsertRowid);

    // 4. Registrar la notificación simulada.
    db.prepare(
      `
      INSERT INTO notifications (
        confirmation_id,
        channel,
        recipient,
        status,
        created_at_utc
      )
      VALUES (
        ?,
        'bitacora',
        'operaciones@simulador.test',
        'simulada',
        ?
      )
      `,
    ).run(confirmacionId, fecha);

    // 5. Registrar la auditoría.
    registrarAuditoria(db, {
      user_id: autorId,
      action: "flight_create",
      entity: "flights",
      entity_id: datos.operation_id,
      result: "exito",
      created_at_utc: fecha,
    });

    // 6. Preparar la respuesta según OpenAPI.
    const resultado: ResultadoCreacionVuelo = {
      flight: {
        operation_id: datos.operation_id,
        airline: {
          code: catalogos.aerolinea.code,
          name: catalogos.aerolinea.name,
        },
        origin: {
          code: catalogos.origen.code,
          name: catalogos.origen.name,
          timezone: catalogos.origen.timezone,
        },
        destination: {
          code: catalogos.destino.code,
          name: catalogos.destino.name,
          timezone: catalogos.destino.timezone,
        },
        aircraft_type: catalogos.aeronave
          ? {
              id: catalogos.aeronave.id,
              model: catalogos.aeronave.model,
            }
          : null,
        departure_utc: datos.departure_utc,
        arrival_utc: datos.arrival_utc,
        status: "Programado",
        revision: 1,
        updated_at_utc: fecha,
      },
      confirmation: {
        code: codigo,
        operation_id: datos.operation_id,
        action: "creacion",
        created_at_utc: fecha,
      },
    };

    // 7. Confirmar todas las escrituras.
    db.exec("COMMIT");

    return resultado;
  } catch (error) {
    // 8. Revertir todas las escrituras si algo falla.
    db.exec("ROLLBACK");

    // 9. Convertir un identificador duplicado en un error de negocio.
    if (esErrorOperacionDuplicada(error)) {
      throw new ErrorOperacionDuplicada(datos.operation_id);
    }

    // Conservar los demás errores para su tratamiento correspondiente.
    throw error;
  }
}
