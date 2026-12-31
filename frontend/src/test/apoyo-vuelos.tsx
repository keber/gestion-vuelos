// Apoyo para probar las pantallas de vuelos con respuestas simuladas de la API.

import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { render } from "@testing-library/react";

import type { Rol } from "@/features/acceso/acceso";
import { ESTADOS, type ResultadoVuelos, type Vuelo } from "@/features/vuelos/vuelo";
import { guardarSesion } from "@/lib/sesion-guardada";
import { routeTree } from "@/routeTree.gen";

const aerodromo = (code: string, name: string, active = true) => ({
  code,
  name,
  city: "Santiago",
  timezone: "America/Santiago",
  active,
});
export const AERODROMOS = [
  aerodromo("SCF9", "Aeródromo sintético inactivo", false),
  aerodromo("SCLC", "Municipal de Vitacura"),
  aerodromo("SCSN", "Santo Domingo"),
  aerodromo("SCTB", "Eulogio Sánchez (Tobalaba)"),
];
export const AEROLINEAS = [
  { code: "AND", name: "Andes Air", active: true },
  { code: "PSU", name: "Pacífico Sur", active: true },
  { code: "ZZA", name: "Aerolínea retirada", active: false },
];

const extremo = (codigo: string) => {
  const { code, name, timezone } = AERODROMOS.find((a) => a.code === codigo)!;
  return { code, name, timezone };
};

export const PSU_204: Vuelo = {
  operation_id: "PSU-204",
  airline: { code: "PSU", name: "Pacífico Sur" },
  origin: extremo("SCTB"),
  destination: extremo("SCSN"),
  aircraft_type: { id: 2, model: "Beechcraft King Air" },
  departure_utc: "2026-11-26T14:30:00Z",
  arrival_utc: "2026-11-26T15:10:00Z",
  status: "En Horario",
  revision: 2,
  updated_at_utc: "2026-11-26T13:45:00Z",
};
/** Sin aeronave y con cambio de día entre UTC y la hora local. */
export const AND_914: Vuelo = {
  operation_id: "AND-914",
  airline: { code: "AND", name: "Andes Air" },
  origin: extremo("SCLC"),
  destination: extremo("SCTB"),
  aircraft_type: null,
  departure_utc: "2027-03-16T01:30:00Z",
  arrival_utc: "2027-03-16T01:55:00Z",
  status: "Programado",
  revision: 1,
  updated_at_utc: "2027-03-01T12:00:00Z",
};

export const resultado = (items: Vuelo[]): ResultadoVuelos => ({
  total: items.length,
  count_by_status: Object.fromEntries(
    ESTADOS.map((e) => [e, items.filter((v) => v.status === e).length]),
  ) as ResultadoVuelos["count_by_status"],
  message: items.length ? null : "No se encontraron vuelos",
  items,
});

export const json = (cuerpo: unknown, estado = 200) => Response.json(cuerpo, { status: estado });

type Responder = (url: URL) => Response | Promise<Response>;

/** Abre una ruta con sesión iniciada. `vuelos` responde todas las peticiones de `/vuelos`. */
export function abrirConSesion(
  ruta: string,
  {
    rol = "Consulta",
    vuelos,
    catalogosFallidos = 0,
  }: {
    rol?: Rol;
    vuelos: Responder;
    /** Cantidad de peticiones de catálogos que fallan antes de responder bien. */
    catalogosFallidos?: number;
  },
) {
  const pedidos: string[] = [];
  let porFallar = catalogosFallidos;
  vi.stubGlobal("fetch", async (entrada: string) => {
    const url = new URL(entrada, "http://prueba");
    const camino = url.pathname.replace("/api", "");
    if (camino === "/auth/sesion")
      return json({
        id: 1,
        full_name: "Persona QA",
        username: "persona.qa",
        email: "persona.qa@simulador.test",
        role: rol === "Administrador" ? "administrador" : "consulta",
      });
    if (!camino.startsWith("/vuelos") && porFallar-- > 0)
      return json({ code: "internal_error", message: "Error interno" }, 500);
    if (camino === "/aerodromos") return json({ items: AERODROMOS });
    if (camino === "/aerolineas") return json({ items: AEROLINEAS });
    if (camino === "/modelos-aeronave")
      return json({ items: [{ id: 2, model: "Beechcraft King Air", active: true }] });
    pedidos.push(decodeURIComponent((camino + url.search).replaceAll("+", " ")));
    return vuelos(url);
  });
  guardarSesion({ token: "abc123", expires_at_utc: "2099-01-01T00:00:00Z" });
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [ruta] }),
  });
  const { unmount: cerrar } = render(<RouterProvider router={router} />);
  return { router, pedidos, cerrar };
}
