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
import { esFinal, ESTADOS, requiereMotivo, TRANSICIONES } from "@/features/vuelos/vuelo";

test("Cancelado y Aterrizado son finales", () => {
  expect(ESTADOS.filter(esFinal)).toEqual(["Cancelado", "Aterrizado"]);
});

test("un vuelo Programado no puede pasar directo a Aterrizado", () => {
  expect(TRANSICIONES.Programado).toEqual(["En Horario", "Retrasado", "Cancelado"]);
});

test("Retrasado y Cancelado exigen motivo", () => {
  expect(ESTADOS.filter(requiereMotivo)).toEqual(["Retrasado", "Cancelado"]);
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
  expect(rutaValida("SCTB", "Chacalluta")).toBe(true);
  expect(rutaValida("SCLC", "SCTB")).toBe(true);
  expect(rutaValida("SCTB", "SCTB")).toBe(false);
  expect(rutaValida("Chacalluta", "Mataveri")).toBe(false);
  expect(rutaValida("SCTB", "Aeródromo inventado")).toBe(false);
});

test("SCTB y SCLC se muestran con el nombre del recinto y su código, sin '(ficticio)'", () => {
  expect(aerodromoTexto("SCTB")).toBe("Tobalaba (SCTB)");
  expect(aerodromoTexto("SCLC")).toBe("Vitacura (SCLC)");
  expect(extremoTexto("SCLC")).toBe("Vitacura (SCLC)");
});
