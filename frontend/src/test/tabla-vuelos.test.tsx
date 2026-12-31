import { act, fireEvent, screen, within } from "@testing-library/react";

import { borrarSesion } from "@/lib/sesion-guardada";
import { abrirConSesion, AND_914, json, PSU_204, resultado } from "@/test/apoyo-vuelos";

afterEach(() => {
  vi.unstubAllGlobals();
  borrarSesion();
});

const fila = async (id: string) =>
  within((await screen.findByRole("link", { name: id })).closest("tr")!);

test("muestra las ocho columnas acordadas, sin Tipo ni Aeródromo", async () => {
  abrirConSesion("/vuelos", { vuelos: () => json(resultado([PSU_204])) });
  await fila("PSU-204");
  expect(screen.getByRole("table", { name: "Panel de vuelos" })).toBeInTheDocument();
  expect(screen.getAllByRole("columnheader").map((c) => c.textContent)).toEqual([
    "Identificador",
    "Aerolínea",
    "Origen",
    "Destino",
    "Salida",
    "Llegada",
    "Estado",
    "Modelo",
  ]);
});

test("muestra los datos de cada vuelo, con sus horarios en UTC y en hora local", async () => {
  abrirConSesion("/vuelos", { vuelos: () => json(resultado([PSU_204, AND_914])) });
  const psu = await fila("PSU-204");
  expect(psu.getAllByRole("cell").map((c) => c.textContent)).toEqual([
    "PSU-204",
    "Pacífico Sur",
    "SCTBEulogio Sánchez (Tobalaba)",
    "SCSNSanto Domingo",
    "26/11/2026 14:30 UTC11:30 hora local (SCTB)",
    "26/11/2026 15:10 UTC12:10 hora local (SCSN)",
    "En Horario",
    "Beechcraft King Air",
  ]);
  const and = await fila("AND-914");
  expect(and.getByText("15/03/2027 22:30 hora local (SCLC)")).toBeInTheDocument();
  expect(and.getByText("Sin asignar")).toBeInTheDocument();
});

test("conserva el orden de la API", async () => {
  abrirConSesion("/vuelos", { vuelos: () => json(resultado([AND_914, PSU_204])) });
  await fila("AND-914");
  const ids = screen.getAllByRole("link", { name: /^[A-Z]{3}-\d{3}$/ });
  expect(ids.map((a) => a.textContent)).toEqual(["AND-914", "PSU-204"]);
});

test("con una zona que el navegador no conoce muestra solo UTC", async () => {
  const raro = { ...PSU_204, origin: { ...PSU_204.origin, timezone: "Luna/Tranquilidad" } };
  abrirConSesion("/vuelos", { vuelos: () => json(resultado([raro])) });
  const celdas = (await fila("PSU-204")).getAllByRole("cell");
  expect(celdas[4]).toHaveTextContent(/^26\/11\/2026 14:30 UTC$/);
  expect(celdas[5]).toHaveTextContent("12:10 hora local (SCSN)");
});

test("mientras espera indica que está cargando", async () => {
  let responder!: (r: Response) => void;
  abrirConSesion("/vuelos", { vuelos: () => new Promise((r) => (responder = r)) });
  expect(await screen.findByText("Cargando vuelos…")).toBeInTheDocument();
  await act(async () => responder(json(resultado([PSU_204]))));
  await fila("PSU-204");
  expect(screen.queryByText("Cargando vuelos…")).not.toBeInTheDocument();
});

test.each([
  [
    "un 500",
    () => json({ code: "internal_error", message: "Error interno" }, 500),
    "Error interno",
  ],
  [
    "un 401",
    () => json({ code: "unauthenticated", message: "Inicia sesión" }, 401),
    "Inicia sesión",
  ],
  [
    "una falla de red",
    () => Promise.reject(new TypeError("x")),
    "No pudimos conectar con el servidor",
  ],
])("ante %s muestra el mensaje y permite reintentar", async (_, falla, mensaje) => {
  let intento = 0;
  abrirConSesion("/vuelos", {
    vuelos: () => (intento++ === 0 ? falla() : json(resultado([PSU_204]))),
  });
  expect(await screen.findByRole("alert")).toHaveTextContent(mensaje);
  expect(screen.queryByText("No se encontraron vuelos")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
  // El botón desaparece: sin moverlo, el foco volvería al comienzo de la página.
  expect(screen.getByRole("status")).toHaveFocus();
  await fila("PSU-204");
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

describe("formularios sin guardado", () => {
  const abrirAdmin = (ruta: string) =>
    abrirConSesion(ruta, {
      rol: "Administrador",
      vuelos: ({ pathname }) => json(pathname.endsWith("/vuelos") ? resultado([AND_914]) : AND_914),
    });

  test("Nuevo vuelo abre el formulario, pero no permite crear", async () => {
    abrirAdmin("/vuelos");
    fireEvent.click(await screen.findByRole("button", { name: "Nuevo vuelo" }));
    const dialogo = within(await screen.findByRole("dialog"));
    expect(dialogo.getByRole("button", { name: "Crear vuelo" })).toBeDisabled();
    expect(dialogo.getByText(/aún no está disponible/)).toBeInTheDocument();
  });

  test.each(["Retrasar", "Cancelar"])("%s abre el motivo, pero no confirma", async (accion) => {
    abrirAdmin("/salidas");
    fireEvent.click(await screen.findByRole("button", { name: `${accion} AND-914` }));
    const dialogo = within(await screen.findByRole("dialog"));
    expect(dialogo.getByRole("button", { name: "Confirmar" })).toBeDisabled();
    expect(dialogo.getByText(/aún no está disponible/)).toBeInTheDocument();
  });

  test("Editar abre con los datos del vuelo, pero no permite guardar", async () => {
    abrirAdmin("/vuelo/AND-914");
    fireEvent.click(await screen.findByRole("button", { name: "Editar vuelo" }));
    const dialogo = within(await screen.findByRole("dialog"));
    expect(dialogo.getByLabelText("Identificador")).toHaveValue("AND-914");
    expect(dialogo.getByLabelText("Salida (UTC)")).toHaveValue("2027-03-16T01:30");
    expect(dialogo.getByRole("button", { name: "Guardar cambios" })).toBeDisabled();
  });

  test("los cambios de estado sin formulario también están deshabilitados", async () => {
    abrirAdmin("/vuelo/AND-914");
    expect(await screen.findByRole("button", { name: "Marcar En Horario" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Retrasar" })).toBeEnabled();
  });
});

test("Evidencias no cuenta vuelos inventados", async () => {
  abrirConSesion("/admin", { rol: "Administrador", vuelos: () => json(resultado([])) });
  const pestania = await screen.findByRole("tab", { name: "Evidencias" });
  fireEvent.mouseDown(pestania);
  expect(await screen.findByText("Exportación de evidencias")).toBeInTheDocument();
  expect(screen.queryByText(/registrados en esta sesión/)).not.toBeInTheDocument();
});
