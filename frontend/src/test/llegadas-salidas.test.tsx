import { fireEvent, screen, waitFor, within } from "@testing-library/react";

import { borrarSesion } from "@/lib/sesion-guardada";
import { abrirConSesion, json, PSU_204, resultado } from "@/test/apoyo-vuelos";

beforeAll(() => {
  // jsdom no trae lo que Radix Select usa para abrir su lista.
  Element.prototype.scrollIntoView = () => {};
  Element.prototype.hasPointerCapture = () => false;
});
afterEach(() => {
  vi.unstubAllGlobals();
  borrarSesion();
});

const vuelos = () => json(resultado([PSU_204]));
const aerodromo = () => screen.getByRole("combobox", { name: "Aeródromo" });
const listo = () => screen.findByRole("link", { name: "PSU-204" });

describe.each([
  ["/llegadas", "Llegadas", "llegada"],
  ["/salidas", "Salidas", "salida"],
])("%s", (ruta, titulo, direccion) => {
  test("abre con SCTB, su sentido y sin otros filtros", async () => {
    const { pedidos } = abrirConSesion(ruta, { vuelos });
    await listo();
    expect(screen.getByRole("heading", { name: titulo })).toBeInTheDocument();
    expect(pedidos).toEqual([`/vuelos?airport=SCTB&direction=${direccion}`]);
    await waitFor(() => expect(aerodromo()).toHaveTextContent(/^SCTB · /));
    expect(screen.getByLabelText("Fecha de salida")).toHaveValue("");
  });

  test("no ofrece Todos en aeródromo y combina los demás filtros", async () => {
    const { pedidos } = abrirConSesion(`${ruta}?airline=PSU`, { vuelos });
    await listo();
    fireEvent.keyDown(aerodromo(), { key: "Enter" });
    const lista = within(await screen.findByRole("listbox"));
    expect(lista.queryByRole("option", { name: "Todos" })).not.toBeInTheDocument();
    fireEvent.click(lista.getByRole("option", { name: /^SCLC/ }));
    await waitFor(() =>
      expect(pedidos.at(-1)).toBe(`/vuelos?airport=SCLC&airline=PSU&direction=${direccion}`),
    );

    fireEvent.click(screen.getByRole("button", { name: "Limpiar filtros" }));
    await waitFor(() => expect(pedidos.at(-1)).toBe(`/vuelos?airport=SCTB&direction=${direccion}`));
    expect(aerodromo()).toHaveTextContent(/^SCTB · /);
  });

  test("Consulta no ve acciones de edición; Administrador, sí", async () => {
    const consulta = abrirConSesion(ruta, { vuelos });
    await listo();
    const acciones = /nuevo|editar|retrasar|cancelar/i;
    expect(screen.queryByRole("button", { name: acciones })).not.toBeInTheDocument();
    expect(screen.queryByRole("columnheader", { name: "Acciones" })).not.toBeInTheDocument();
    consulta.cerrar();

    abrirConSesion(ruta, { rol: "Administrador", vuelos });
    await listo();
    expect(screen.getAllByRole("button", { name: acciones })).toHaveLength(3);
  });
});

test("un aeródromo inválido en la dirección no se reemplaza por SCTB", async () => {
  const { pedidos } = abrirConSesion("/llegadas?airport=SCXX", { vuelos });
  await listo();
  expect(pedidos).toEqual(["/vuelos?airport=SCXX&direction=llegada"]);
});

test("el sentido lo define la pantalla, no la dirección", async () => {
  const { pedidos } = abrirConSesion("/llegadas?direction=salida", { vuelos });
  await listo();
  expect(pedidos).toEqual(["/vuelos?airport=SCTB&direction=llegada"]);
});
