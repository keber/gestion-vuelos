export interface ErrorCampo {
  field: string;
  message: string;
}

export interface NuevoVuelo {
  operation_id: string;
  airline_code: string;
  origin_code: string;
  destination_code: string;
  departure_utc: string;
  arrival_utc: string;
  aircraft_type_id: number | null;
}

export type ResultadoValidacionVuelo =
  { valido: true; datos: NuevoVuelo } | { valido: false; errores: ErrorCampo[] };

const CAMPOS_PERMITIDOS = new Set([
  "operation_id",
  "airline_code",
  "origin_code",
  "destination_code",
  "departure_utc",
  "arrival_utc",
  "aircraft_type_id",
]);

const FORMATO_OPERACION = /^[A-Z]{3}-[0-9]{3}$/;
const FORMATO_AEROLINEA = /^[A-Z]{3}$/;
const FORMATO_AERODROMO = /^[A-Z]{3}[A-Z0-9]$/;

const FORMATO_UTC = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/;

const NODOS_PERMITIDOS = new Set(["SCTB", "SCLC"]);

export function esFechaUtcValida(valor: string): boolean {
  if (!FORMATO_UTC.test(valor)) {
    return false;
  }

  const fecha = new Date(valor);

  if (!Number.isFinite(fecha.getTime())) {
    return false;
  }

  return fecha.toISOString() === valor.replace("Z", ".000Z");
}

export function esRutaPermitida(origen: string, destino: string): boolean {
  return origen !== destino && (NODOS_PERMITIDOS.has(origen) || NODOS_PERMITIDOS.has(destino));
}

export function validarNuevoVuelo(entrada: unknown): ResultadoValidacionVuelo {
  const errores: ErrorCampo[] = [];

  if (typeof entrada !== "object" || entrada === null || Array.isArray(entrada)) {
    return {
      valido: false,
      errores: [
        {
          field: "body",
          message: "Se requiere un objeto con los datos del vuelo.",
        },
      ],
    };
  }

  const campos = entrada as Record<string, unknown>;

  function obtenerTexto(campo: string): string {
    const valor = campos[campo];

    if (typeof valor !== "string" || valor.trim() === "") {
      errores.push({
        field: campo,
        message: "El campo es obligatorio y debe ser texto.",
      });

      return "";
    }

    return valor;
  }

  // 1. Campos obligatorios y normalización.
  const operation_id = obtenerTexto("operation_id").trim().toUpperCase();

  const airline_code = obtenerTexto("airline_code");
  const origin_code = obtenerTexto("origin_code");
  const destination_code = obtenerTexto("destination_code");
  const departure_utc = obtenerTexto("departure_utc");
  const arrival_utc = obtenerTexto("arrival_utc");

  // 2. Identificador de operación.
  const operacionValida = FORMATO_OPERACION.test(operation_id);

  if (operation_id && !operacionValida) {
    errores.push({
      field: "operation_id",
      message: "El identificador debe tener el formato AND-104.",
    });
  }

  // 3. Formatos de catálogos.
  const aerolineaValida = FORMATO_AEROLINEA.test(airline_code);
  const origenValido = FORMATO_AERODROMO.test(origin_code);
  const destinoValido = FORMATO_AERODROMO.test(destination_code);

  if (airline_code && !aerolineaValida) {
    errores.push({
      field: "airline_code",
      message: "El código debe contener tres letras mayúsculas.",
    });
  }

  if (origin_code && !origenValido) {
    errores.push({
      field: "origin_code",
      message: "El código de origen no tiene un formato OACI válido.",
    });
  }

  if (destination_code && !destinoValido) {
    errores.push({
      field: "destination_code",
      message: "El código de destino no tiene un formato OACI válido.",
    });
  }

  // 4. Coincidencia del prefijo con la aerolínea (P-06).
  if (operacionValida && aerolineaValida && operation_id.slice(0, 3) !== airline_code) {
    errores.push({
      field: "operation_id",
      message: "El prefijo debe coincidir con el código de la aerolínea.",
    });
  }

  // 5. Validación de la ruta (RN-AER-02 y P-08).
  if (origenValido && destinoValido) {
    if (origin_code === destination_code) {
      errores.push({
        field: "destination_code",
        message: "El destino debe ser distinto del origen.",
      });
    } else if (!esRutaPermitida(origin_code, destination_code)) {
      errores.push({
        field: "destination_code",
        message: "La ruta debe incluir SCTB o SCLC en uno de sus extremos.",
      });
    }
  }

  // 6. Validación de horarios UTC (RN-AER-06).
  const salidaValida = esFechaUtcValida(departure_utc);
  const llegadaValida = esFechaUtcValida(arrival_utc);

  if (departure_utc && !salidaValida) {
    errores.push({
      field: "departure_utc",
      message: "La salida debe ser una fecha UTC válida con formato AAAA-MM-DDThh:mm:ssZ.",
    });
  }

  if (arrival_utc && !llegadaValida) {
    errores.push({
      field: "arrival_utc",
      message: "La llegada debe ser una fecha UTC válida con formato AAAA-MM-DDThh:mm:ssZ.",
    });
  }

  if (salidaValida && llegadaValida && Date.parse(arrival_utc) <= Date.parse(departure_utc)) {
    errores.push({
      field: "arrival_utc",
      message: "La llegada debe ser posterior a la salida.",
    });
  }

  // 7. Aeronave opcional (P-11).
  let aircraft_type_id: number | null = null;
  const aeronave = campos.aircraft_type_id;

  if (aeronave !== undefined && aeronave !== null) {
    if (typeof aeronave !== "number" || !Number.isSafeInteger(aeronave) || aeronave <= 0) {
      errores.push({
        field: "aircraft_type_id",
        message: "Debe ser un entero positivo o nulo.",
      });
    } else {
      aircraft_type_id = aeronave;
    }
  }

  // 8. Rechazar campos no permitidos.
  for (const campo of Object.keys(campos)) {
    if (!CAMPOS_PERMITIDOS.has(campo)) {
      errores.push({
        field: campo,
        message: "El campo no está permitido.",
      });
    }
  }

  // 9. Resultado de la validación.
  if (errores.length > 0) {
    return {
      valido: false,
      errores,
    };
  }

  return {
    valido: true,
    datos: {
      operation_id,
      airline_code,
      origin_code,
      destination_code,
      departure_utc,
      arrival_utc,
      aircraft_type_id,
    },
  };
}
