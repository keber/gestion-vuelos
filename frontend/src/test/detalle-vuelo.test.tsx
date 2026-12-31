import { fireEvent, screen } from "@testing-library/react";

import { borrarSesion } from "@/lib/sesion-guardada";
import { abrirConSesion, AND_914, json, PSU_204, resultado } from "@/test/apoyo-vuelos";

afterEach(() => {
  vi.unstubAllGlobals();
  borrarSesion();
});

/** Los datos del detalle como pares rótulo y texto. */
const datos = () =>
  screen.getAllByRole("term").map((t) => [t.textContent, t.nextElementSibling?.textContent]);

test("muestra el vuelo de la dirección con sus horarios en UTC y hora local", async () => {
  const { pedidos } = abrirConSesion("/vuelo/PSU-204", { vuelos: () => json(PSU_204) });
  expect(await screen.findByRole("heading", { name: "PSU-204" })).toBeInTheDocument();
  expect(pedidos).toEqual(["/vuelos/PSU-204"]);
  expect(screen.getByText("En Horario")).toBeInTheDocument();
  expect(datos()).toEqual([
    ["Aerolínea", "PSUPacífico SurFICTICIO"],
    ["Origen", "SCTB Eulogio Sánchez (Tobalaba)"],
    ["Destino", "SCSN Santo Domingo"],
    ["Salida", "26/11/2026 14:30 UTC11:30 hora local (SCTB)"],
    ["Llegada", "26/11/2026 15:10 UTC12:10 hora local (SCSN)"],
    ["Modelo", "Beechcraft King Air"],
  ]);
});

test("sin modelo muestra Sin asignar", async () => {
  abrirConSesion("/vuelo/AND-914", { vuelos: () => json(AND_914) });
  await screen.findByRole("heading", { name: "AND-914" });
  expect(datos()).toContainEqual(["Modelo", "Sin asignar"]);
});

test("no muestra el historial simulado, y Consulta no ve acciones", async () => {
  abrirConSesion("/vuelo/AND-914", { vuelos: () => json(AND_914) });
  await screen.findByRole("heading", { name: "AND-914" });
  expect(screen.queryByText(/historial/i)).not.toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: /editar|retrasar|cancelar|marcar/i }),
  ).not.toBeInTheDocument();
});

test.each([
  ["AND-999", 404, { code: "not_found", message: "Recurso no encontrado" }],
  [
    "vuelo-1",
    400,
    {
      code: "validation_error",
      message: "Hay campos con errores",
      errors: [{ field: "operation_id", message: "Debe tener tres letras, guion y tres dígitos" }],
    },
  ],
])("%s: informa que no existe y ofrece volver", async (id, estado, cuerpo) => {
  const { router } = abrirConSesion(`/vuelo/${id}`, {
    vuelos: ({ pathname }) =>
      pathname.endsWith("/vuelos") ? json(resultado([PSU_204])) : json(cuerpo, estado),
  });
  const aviso = await screen.findByRole("alert");
  expect(aviso).toHaveTextContent(`No encontramos el vuelo ${id}`);
  if (estado === 400) expect(aviso).toHaveTextContent("Debe tener tres letras");
  expect(screen.queryByRole("button", { name: "Reintentar" })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("link", { name: "Volver al panel de vuelos" }));
  expect(await screen.findByRole("link", { name: "PSU-204" })).toBeInTheDocument();
  expect(router.state.location.pathname).toBe("/vuelos");
});

test("un identificador con caracteres especiales viaja como un solo segmento", async () => {
  const urls: string[] = [];
  abrirConSesion("/vuelo/a%2Fb%3Fc", {
    vuelos: ({ pathname, search }) => {
      urls.push(pathname + search);
      return json({ code: "not_found", message: "Recurso no encontrado" }, 404);
    },
  });
  await screen.findByRole("alert");
  expect(urls).toEqual(["/api/vuelos/a%2Fb%3Fc"]);
});

test("ante otro error muestra el mensaje y permite reintentar", async () => {
  let intento = 0;
  abrirConSesion("/vuelo/PSU-204", {
    vuelos: () =>
      intento++ === 0
        ? json({ code: "internal_error", message: "Error interno" }, 500)
        : json(PSU_204),
  });
  expect(await screen.findByRole("alert")).toHaveTextContent("Error interno");
  fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
  expect(screen.getByRole("region", { name: "Vuelo PSU-204" })).toHaveFocus();
  expect(await screen.findByRole("heading", { name: "PSU-204" })).toBeInTheDocument();
});
