// Vuelos de ejemplo, relativos al día en que se abre la aplicación.

import {
  AEROLINEAS,
  AERONAVES,
  type CodigoAerodromo,
  contraparte,
  DESTINOS,
} from "@/features/catalogos/catalogos";
import {
  type Cambio,
  type Estado,
  MOTIVO_PENDIENTE,
  requiereMotivo,
  type Tipo,
  type Vuelo,
} from "@/features/vuelos/vuelo";

// `otro`: 0 es el otro aeródromo del simulador; 1 a 12 es un destino de DESTINOS.
type Semilla = [
  dia: number,
  h: number,
  m: number,
  tipo: Tipo,
  ad: CodigoAerodromo,
  al: number,
  an: number,
  pasos: Estado[],
  otro: number,
];

const SEMILLAS: Semilla[] = [
  [-1, 9, 15, "Salida", "SCTB", 0, 2, ["En Horario", "Aterrizado"], 1],
  [-1, 11, 40, "Llegada", "SCTB", 1, 8, ["Retrasado", "Aterrizado"], 0],
  [-1, 16, 5, "Salida", "SCLC", 2, 7, ["Cancelado"], 5],
  [0, 7, 30, "Salida", "SCTB", 2, 0, ["En Horario", "Aterrizado"], 3],
  [0, 8, 10, "Llegada", "SCTB", 0, 3, ["En Horario", "Aterrizado"], 7],
  [0, 9, 45, "Salida", "SCLC", 1, 9, ["Retrasado"], 0],
  [0, 10, 20, "Llegada", "SCLC", 2, 5, ["En Horario"], 11],
  [0, 11, 0, "Salida", "SCTB", 0, 10, ["Cancelado"], 2],
  [0, 12, 35, "Llegada", "SCTB", 1, 11, ["En Horario"], 4],
  [0, 14, 15, "Salida", "SCTB", 2, 1, ["Retrasado"], 9],
  [0, 15, 50, "Llegada", "SCLC", 0, 6, [], 0],
  [0, 17, 25, "Salida", "SCTB", 1, 4, [], 12],
  [0, 18, 40, "Llegada", "SCTB", 2, 2, [], 6],
  [1, 8, 0, "Salida", "SCTB", 0, 8, [], 10],
  [1, 9, 30, "Llegada", "SCLC", 1, 3, [], 8],
  [1, 13, 10, "Llegada", "SCTB", 2, 7, [], 1],
];

function en<T>(lista: T[], i: number): T {
  const x = lista[i];
  if (x === undefined) throw new Error("Índice fuera del catálogo");
  return x;
}

export function generarVuelos(base: Date): Vuelo[] {
  return SEMILLAS.map(([dia, h, m, tipo, aerodromo, al, an, pasos, o], i) => {
    const cuando = new Date(base.getFullYear(), base.getMonth(), base.getDate() + dia, h, m);
    const creado = new Date(cuando.getTime() - 20 * 3_600_000);
    const historial: Cambio[] = [
      { estado: "Programado", fechaHora: creado.toISOString(), usuario: "admin.demo" },
    ];
    pasos.forEach((estado, n) => {
      const t = new Date(cuando.getTime() - (pasos.length - n) * 40 * 60_000);
      historial.push({
        estado,
        fechaHora: t.toISOString(),
        usuario: "admin.demo",
        ...(requiereMotivo(estado) ? { motivo: MOTIVO_PENDIENTE } : {}),
      });
    });
    const linea = en(AEROLINEAS, al);
    return {
      id: `v${i + 1}`,
      numero: `${linea.codigo} ${101 + i * 7}`,
      tipo,
      aerodromo,
      otro: o === 0 ? contraparte(aerodromo) : en(DESTINOS, o - 1).nombre,
      aerolinea: linea.codigo,
      aeronave: en(AERONAVES, an).modelo,
      fechaHora: cuando.toISOString(),
      estado: pasos.at(-1) ?? "Programado",
      historial,
    };
  });
}
