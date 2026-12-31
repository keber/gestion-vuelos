import type { DatabaseSync } from "node:sqlite";

export const ESTADOS = [
  "Programado",
  "En Horario",
  "Retrasado",
  "Cancelado",
  "Aterrizado",
] as const;
export type Estado = (typeof ESTADOS)[number];

/** Filtros de `GET /vuelos`, ya validados. */
export interface FiltrosVuelos {
  date?: string;
  airport?: string;
  direction?: "llegada" | "salida";
  airline?: string;
  status?: Estado;
}

export interface ErrorFiltro {
  field: string;
  message: string;
}

const NOMBRES = ["date", "airport", "direction", "airline", "status"] as const;

/** Revisa todos los filtros recibidos e informa un error por cada uno que falle. */
export function validarFiltros(
  db: DatabaseSync,
  consulta: Record<string, unknown>,
): { filtros: FiltrosVuelos; errores: ErrorFiltro[] } {
  const errores: ErrorFiltro[] = [];

  /** Devuelve el valor si se recibió y es correcto. `revisar` devuelve el mensaje de error, si hay. */
  function leer(
    field: (typeof NOMBRES)[number],
    revisar: (valor: string) => string | undefined,
  ): string | undefined {
    const valor = consulta[field];
    if (valor === undefined) return undefined;
    const message = typeof valor === "string" ? revisar(valor) : "Debe indicarse una sola vez";
    if (message === undefined) return valor as string;
    errores.push({ field, message });
    return undefined;
  }

  const filtros = {
    date: leer("date", revisarFecha),
    airport: leer("airport", (codigo) => {
      if (!/^[A-Z]{3}[A-Z0-9]$/.test(codigo)) {
        return "Debe tener cuatro caracteres en mayúsculas, como SCTB";
      }
      // Los códigos inactivos también se pueden consultar.
      const existe = db.prepare("SELECT 1 FROM airports WHERE code = ?").get(codigo);
      return existe ? undefined : `El aeródromo ${codigo} no existe`;
    }),
    direction: leer("direction", (valor) => {
      if (valor !== "llegada" && valor !== "salida") return "Debe ser llegada o salida";
      return consulta["airport"] === undefined ? "Requiere indicar un aeródromo" : undefined;
    }),
    airline: leer("airline", (codigo) => {
      if (!/^[A-Z]{3}$/.test(codigo)) return "Debe tener tres letras mayúsculas, como AND";
      const existe = db.prepare("SELECT 1 FROM airlines WHERE code = ?").get(codigo);
      return existe ? undefined : `La aerolínea ${codigo} no existe`;
    }),
    status: leer("status", (valor) =>
      (ESTADOS as readonly string[]).includes(valor)
        ? undefined
        : "Debe ser Programado, En Horario, Retrasado, Cancelado o Aterrizado",
    ),
  } as FiltrosVuelos;

  for (const field of Object.keys(consulta)) {
    if (!(NOMBRES as readonly string[]).includes(field)) {
      errores.push({ field, message: "Filtro no reconocido" });
    }
  }
  return { filtros, errores };
}

function revisarFecha(valor: string): string | undefined {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(valor)) return "Debe tener el formato AAAA-MM-DD";
  const fecha = new Date(`${valor}T00:00:00Z`);
  // Date convierte el 30 de febrero en marzo, así que se compara con el valor original.
  const existe = !Number.isNaN(fecha.getTime()) && fecha.toISOString().startsWith(valor);
  return existe ? undefined : `La fecha ${valor} no existe`;
}

const HORA_MS = 3_600_000;
const DIA_CHILE = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Santiago",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const FIN_9999 = Date.UTC(10_000, 0, 1);

/** Las fechas se comparan como texto, así que el año 10000 se expresa como el final de 9999. */
const aTextoUtc = (ms: number) =>
  ms < FIN_9999 ? new Date(ms).toISOString().slice(0, 19) + "Z" : "9999-12-31T24:00:00Z";

/**
 * Intervalo UTC [desde, hasta) de un día de `America/Santiago`. Se calcula cada extremo por
 * separado porque, con los cambios de hora, un día puede durar 23 o 25 horas.
 */
export function rangoDelDia(fecha: string): { desde: string; hasta: string } {
  const medianocheUtc = Date.parse(`${fecha}T00:00:00Z`);
  return {
    desde: aTextoUtc(inicioDelDia(medianocheUtc)),
    hasta: aTextoUtc(inicioDelDia(medianocheUtc + 24 * HORA_MS)),
  };
}

/**
 * Primer instante, al segundo, en que Chile ya está en el día de `medianocheUtc`. Se busca en vez
 * de convertir las 00:00 locales porque, al empezar el horario de verano, esa hora no existe.
 */
function inicioDelDia(medianocheUtc: number): number {
  const dia = new Date(medianocheUtc).toISOString().slice(0, 10);
  // Chile está al oeste de UTC: su día empieza algunas horas después de la medianoche UTC.
  let antes = medianocheUtc;
  let desde = medianocheUtc + 12 * HORA_MS;
  while (desde - antes > 1000) {
    const medio = antes + Math.floor((desde - antes) / 2000) * 1000;
    if (DIA_CHILE.format(medio) >= dia) desde = medio;
    else antes = medio;
  }
  return desde;
}
