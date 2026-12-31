// Filtros de la consulta de vuelos. En la dirección usan los mismos nombres que en la API.

export const NOMBRES_FILTRO = {
  date: "Fecha de salida",
  airport: "Aeródromo",
  airline: "Aerolínea",
  status: "Estado",
} as const;
export type NombreFiltro = keyof typeof NOMBRES_FILTRO;

/** Un filtro sin valor no se aplica. */
export type Filtros = { [F in NombreFiltro]?: string | undefined };

/** `id` del mensaje de un filtro rechazado, para enlazarlo con su campo. */
export const idErrorFiltro = (nombre: string) => `error-filtro-${nombre}`;

const NOMBRES = Object.keys(NOMBRES_FILTRO) as NombreFiltro[];

/**
 * Lee los filtros de la dirección sin validarlos: un valor inválido se envía igual, para que la API
 * indique el error. El router convierte textos como `123` o `true`, y agrupa los repetidos.
 */
export function leerFiltros(parametros: Record<string, unknown>): Filtros {
  const filtros: Filtros = {};
  for (const nombre of NOMBRES) {
    const valor = parametros[nombre];
    if (valor !== undefined) filtros[nombre] = String(valor);
  }
  return filtros;
}

/** Limita el aeródromo a destino (`llegada`) u origen (`salida`). La API exige indicar uno. */
export type Direccion = "llegada" | "salida";

/** Arma los parámetros de `GET /vuelos`, con `?`, o vacío si no hay filtros. */
export function armarConsulta(filtros: Filtros, direccion?: Direccion): string {
  const parametros = new URLSearchParams();
  for (const nombre of NOMBRES) {
    const valor = filtros[nombre];
    if (valor !== undefined) parametros.set(nombre, valor);
  }
  if (direccion) parametros.set("direction", direccion);
  const texto = parametros.toString();
  return texto && `?${texto}`;
}
