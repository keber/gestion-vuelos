import {
  ACCESO_INICIAL,
  estaBloqueada,
  registrarFallo,
  sesionVencida,
} from "@/features/acceso/acceso";
import {
  AERODROMOS,
  aerodromoTexto,
  DESTINOS,
  extremoTexto,
  rutaValida,
} from "@/features/catalogos/catalogos";
import { generarVuelos } from "@/features/vuelos/datos-ejemplo";
import { cambiarEstado, TRANSICIONES, type Vuelo } from "@/features/vuelos/vuelo";
import { fechaHoraCorta } from "@/lib/fechas";

const vuelo = (estado: Vuelo["estado"]): Vuelo => ({
  ...generarVuelos(new Date(2026, 0, 10))[0]!,
  estado,
  historial: [],
});
const ahora = new Date(2026, 0, 10, 12);

test("Cancelado y Aterrizado son finales", () => {
  expect(TRANSICIONES.Cancelado).toEqual([]);
  expect(TRANSICIONES.Aterrizado).toEqual([]);
  expect(() => cambiarEstado(vuelo("Cancelado"), "Programado", "u", ahora)).toThrow();
  expect(() => cambiarEstado(vuelo("Aterrizado"), "En Horario", "u", ahora)).toThrow();
});

test("solo se aplican cambios válidos y quedan en el historial", () => {
  expect(() => cambiarEstado(vuelo("Programado"), "Aterrizado", "u", ahora)).toThrow();
  const v = cambiarEstado(vuelo("Programado"), "En Horario", "admin.demo", ahora);
  expect(v.estado).toBe("En Horario");
  expect(v.historial).toHaveLength(1);
});

test("Retrasado y Cancelado exigen motivo", () => {
  expect(() => cambiarEstado(vuelo("Programado"), "Retrasado", "u", ahora)).toThrow();
  expect(() => cambiarEstado(vuelo("En Horario"), "Cancelado", "u", ahora)).toThrow();
  expect(
    cambiarEstado(vuelo("Programado"), "Retrasado", "u", ahora, "motivo").historial[0]?.motivo,
  ).toBe("motivo");
});

test("la cuenta se bloquea 15 minutos al quinto intento fallido", () => {
  let a = ACCESO_INICIAL;
  for (let i = 0; i < 4; i++) a = registrarFallo(a, 0);
  expect(estaBloqueada(a, 0)).toBe(false);
  a = registrarFallo(a, 0);
  expect(estaBloqueada(a, 14 * 60_000)).toBe(true);
  expect(estaBloqueada(a, 15 * 60_000)).toBe(false);
});

test("la sesión vence a los 30 minutos sin actividad o a las 8 horas", () => {
  expect(sesionVencida(0, 0, 29 * 60_000)).toBe(false);
  expect(sesionVencida(0, 0, 30 * 60_000)).toBe(true);
  const h8 = 8 * 3_600_000;
  expect(sesionVencida(0, h8 - 1000, h8 - 1)).toBe(false);
  expect(sesionVencida(0, h8 - 1000, h8)).toBe(true);
});

test("todo vuelo sale de o llega a SCTB o SCLC, con el otro extremo en el catálogo", () => {
  expect(AERODROMOS.map((a) => a.codigo)).toEqual(["SCTB", "SCLC"]);
  expect(DESTINOS).toHaveLength(12);
  expect(rutaValida("SCLC", "Eulogio Sánchez")).toBe(false);
  for (const v of generarVuelos(new Date(2026, 0, 10)))
    expect(rutaValida(v.aerodromo, v.otro)).toBe(true);
  expect(rutaValida("SCTB", "Chacalluta")).toBe(true);
  expect(rutaValida("SCLC", "SCTB")).toBe(true);
  expect(rutaValida("SCTB", "SCTB")).toBe(false);
  expect(rutaValida("Chacalluta", "Mataveri")).toBe(false);
  expect(rutaValida("SCTB", "Aeródromo inventado")).toBe(false);
});

test("la fecha y hora se muestra como Día/Mes - Hora AM/PM", () => {
  expect(fechaHoraCorta(new Date(2026, 11, 22, 7, 30).toISOString())).toBe("22/12 - 07:30 AM");
  expect(fechaHoraCorta(new Date(2026, 11, 22, 15, 50).toISOString())).toBe("22/12 - 03:50 PM");
  expect(fechaHoraCorta(new Date(2026, 0, 5, 0, 5).toISOString())).toBe("05/01 - 12:05 AM");
  expect(fechaHoraCorta(new Date(2026, 0, 5, 12, 0).toISOString())).toBe("05/01 - 12:00 PM");
});

test("SCTB y SCLC se muestran con el nombre del recinto y su código, sin '(ficticio)'", () => {
  expect(aerodromoTexto("SCTB")).toBe("Tobalaba (SCTB)");
  expect(aerodromoTexto("SCLC")).toBe("Vitacura (SCLC)");
  expect(extremoTexto("SCLC")).toBe("Vitacura (SCLC)");
});
