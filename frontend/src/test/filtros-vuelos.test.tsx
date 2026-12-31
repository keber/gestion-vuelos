import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";

import { borrarSesion } from "@/lib/sesion-guardada";
import { abrirConSesion, AND_914, json, PSU_204, resultado } from "@/test/apoyo-vuelos";

beforeAll(() => {
  // jsdom no trae lo que Radix Select usa para abrir su lista.
  Element.prototype.scrollIntoView = () => {};
  Element.prototype.hasPointerCapture = () => false;
});
afterEach(() => {
  vi.unstubAllGlobals();
  borrarSesion();
});

const conVuelos = () => json(resultado([PSU_204]));
const listo = () => screen.findByRole("link", { name: "PSU-204" });
const filtro = (nombre: string) => screen.getByRole("combobox", { name: nombre });
const fecha = () => screen.getByLabelText<HTMLInputElement>("Fecha de salida");
const abrirLista = async (nombre: string) => {
  fireEvent.keyDown(filtro(nombre), { key: "Enter" });
  return within(await screen.findByRole("listbox"));
};
const elegir = async (nombre: string, opcion: string | RegExp) =>
  fireEvent.click((await abrirLista(nombre)).getByRole("option", { name: opcion }));

test("abre sin filtros, tampoco de fecha", async () => {
  const { pedidos } = abrirConSesion("/vuelos", { vuelos: conVuelos });
  await listo();
  expect(pedidos).toEqual(["/vuelos"]);
  expect(fecha()).toHaveValue("");
  for (const nombre of ["Aeródromo", "Aerolínea", "Estado"])
    expect(filtro(nombre)).toHaveTextContent(/^Tod[oa]s$/);
});

test("los catálogos incluyen los registros inactivos", async () => {
  abrirConSesion("/vuelos", { vuelos: conVuelos });
  await listo();
  const opciones = (await abrirLista("Aeródromo")).getAllByRole("option");
  expect(opciones.map((o) => o.textContent)).toEqual([
    "Todos",
    "SCF9 · Aeródromo sintético inactivo (inactivo)",
    "SCLC · Municipal de Vitacura",
    "SCSN · Santo Domingo",
    "SCTB · Eulogio Sánchez (Tobalaba)",
  ]);
});

test("combina los filtros en la API y en la dirección", async () => {
  const { pedidos, router } = abrirConSesion("/vuelos", { vuelos: conVuelos });
  await listo();
  fireEvent.change(fecha(), { target: { value: "2026-11-26" } });
  await elegir("Aeródromo", /^SCSN/);
  await elegir("Aerolínea", /^PSU/);
  await elegir("Estado", "En Horario");
  await waitFor(() =>
    expect(pedidos.at(-1)).toBe(
      "/vuelos?date=2026-11-26&airport=SCSN&airline=PSU&status=En Horario",
    ),
  );
  expect(router.state.location.search).toEqual({
    date: "2026-11-26",
    airport: "SCSN",
    airline: "PSU",
    status: "En Horario",
  });
});

test("dos cambios seguidos no se pisan", async () => {
  const { pedidos } = abrirConSesion("/vuelos?status=Cancelado", { vuelos: conVuelos });
  await listo();
  act(() => {
    fireEvent.change(fecha(), { target: { value: "2026-11-26" } });
    fireEvent.click(screen.getByRole("button", { name: "Quitar la fecha" }));
    fireEvent.change(fecha(), { target: { value: "2026-11-27" } });
  });
  await waitFor(() => expect(pedidos.at(-1)).toBe("/vuelos?date=2026-11-27&status=Cancelado"));
});

test("se puede vaciar cada filtro y todos a la vez", async () => {
  const { pedidos } = abrirConSesion(
    "/vuelos?date=2026-11-26&airport=SCSN&airline=PSU&status=Cancelado",
    { vuelos: conVuelos },
  );
  await listo();
  expect(fecha()).toHaveValue("2026-11-26");
  await waitFor(() => expect(filtro("Aeródromo")).toHaveTextContent("SCSN · Santo Domingo"));
  fireEvent.click(screen.getByRole("button", { name: "Quitar la fecha" }));
  await waitFor(() =>
    expect(pedidos.at(-1)).toBe("/vuelos?airport=SCSN&airline=PSU&status=Cancelado"),
  );
  expect(fecha()).toHaveValue("");
  await elegir("Aerolínea", "Todas");
  await waitFor(() => expect(pedidos.at(-1)).toBe("/vuelos?airport=SCSN&status=Cancelado"));

  fireEvent.click(screen.getByRole("button", { name: "Limpiar filtros" }));
  await waitFor(() => expect(pedidos.at(-1)).toBe("/vuelos"));
  expect(filtro("Aeródromo")).toHaveTextContent("Todos");
});

test("sin coincidencias lo informa y conserva los filtros", async () => {
  abrirConSesion("/vuelos?date=2026-11-27&airline=AND", { vuelos: () => json(resultado([])) });
  expect(await screen.findByText("No se encontraron vuelos")).toBeInTheDocument();
  expect(fecha()).toHaveValue("2026-11-27");
  await waitFor(() => expect(filtro("Aerolínea")).toHaveTextContent("AND · Andes Air"));
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

test("ante un 400 indica qué filtro falla, conserva los demás y no muestra vuelos", async () => {
  const mensaje = "El aeródromo SCXX no existe";
  const { pedidos } = abrirConSesion("/vuelos?date=2026-11-26&airport=SCXX", {
    vuelos: ({ searchParams }) =>
      searchParams.has("airport")
        ? json(
            {
              code: "validation_error",
              message: "Hay filtros con errores",
              errors: [{ field: "airport", message: mensaje }],
            },
            400,
          )
        : conVuelos(),
  });
  const aviso = await screen.findByRole("alert");
  expect(aviso).toHaveTextContent("Hay filtros con errores");
  expect(aviso).toHaveTextContent(`Aeródromo «SCXX»: ${mensaje}`);
  expect(aviso).not.toHaveTextContent("Fecha");
  expect(pedidos).toEqual(["/vuelos?date=2026-11-26&airport=SCXX"]);
  expect(screen.queryByRole("table")).not.toBeInTheDocument();
  expect(fecha()).toHaveValue("2026-11-26");
  expect(filtro("Aeródromo")).toHaveTextContent("SCXX");
  expect(filtro("Aeródromo")).toBeInvalid();
  expect(filtro("Aeródromo")).toHaveAccessibleDescription(`Aeródromo «SCXX»: ${mensaje}`);
  expect(filtro("Estado")).not.toHaveAttribute("aria-describedby");
  expect(filtro("Estado")).toBeValid();

  await elegir("Aeródromo", "Todos");
  await listo();
  expect(pedidos.at(-1)).toBe("/vuelos?date=2026-11-26");
});

test.each([
  ["date=ayer", "/vuelos?date=ayer"],
  ["date=2027-02-30", "/vuelos?date=2027-02-30"],
  ["airport=123", "/vuelos?airport=123"],
  ["status=true", "/vuelos?status=true"],
  ["airline=", "/vuelos?airline="],
  ["airport=Todos", "/vuelos?airport=Todos"],
  ["airport=SCTB&airport=SCLC", "/vuelos?airport=SCTB,SCLC"],
  ["status=%3Cscript%3Ealert(1)%3C%2Fscript%3E", "/vuelos?status=<script>alert(1)</script>"],
])("un valor inválido en la dirección se envía igual: %s", async (parametros, pedido) => {
  const { pedidos } = abrirConSesion(`/vuelos?${parametros}`, {
    vuelos: () =>
      json(
        {
          code: "validation_error",
          message: "Hay filtros con errores",
          errors: [{ field: parametros.split("=")[0], message: "No sirve" }],
        },
        400,
      ),
  });
  expect(await screen.findByRole("alert")).toHaveTextContent("No sirve");
  expect(pedidos).toEqual([pedido]);
});

test("una fecha inválida de la dirección se puede quitar", async () => {
  const { pedidos } = abrirConSesion("/vuelos?date=ayer&status=Cancelado", { vuelos: conVuelos });
  await listo();
  fireEvent.click(screen.getByRole("button", { name: "Quitar la fecha" }));
  await waitFor(() => expect(pedidos.at(-1)).toBe("/vuelos?status=Cancelado"));
});

test("con cambios seguidos muestra solo la última respuesta", async () => {
  const responder: Record<string, (r: Response) => void> = {};
  abrirConSesion("/vuelos", {
    vuelos: ({ searchParams }) => {
      const dia = searchParams.get("date");
      return dia ? new Promise((r) => (responder[dia] = r)) : conVuelos();
    },
  });
  await listo();
  fireEvent.change(fecha(), { target: { value: "2026-11-26" } });
  await waitFor(() => expect(responder["2026-11-26"]).toBeDefined());
  expect(screen.queryByRole("link", { name: "PSU-204" })).not.toBeInTheDocument();
  fireEvent.change(fecha(), { target: { value: "2027-03-15" } });
  await waitFor(() => expect(responder["2027-03-15"]).toBeDefined());

  await act(async () => responder["2027-03-15"]!(json(resultado([AND_914]))));
  await act(async () => responder["2026-11-26"]!(conVuelos()));
  expect(screen.getByRole("link", { name: "AND-914" })).toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "PSU-204" })).not.toBeInTheDocument();
});

test("si fallan los catálogos lo avisa y permite reintentar", async () => {
  abrirConSesion("/vuelos", { vuelos: conVuelos, catalogosFallidos: 2 });
  await listo();
  const aviso = await screen.findByRole("alert");
  expect(aviso).toHaveTextContent(/No pudimos cargar las opciones.*: Error interno$/);
  fireEvent.click(screen.getByRole("button", { name: "Volver a cargar opciones" }));
  expect(screen.getByRole("group", { name: "Filtros" })).toHaveFocus();
  await waitFor(() =>
    expect(screen.queryByText(/No pudimos cargar las opciones/)).not.toBeInTheDocument(),
  );
  expect((await abrirLista("Aerolínea")).getAllByRole("option")).toHaveLength(4);
});

describe("campo de fecha", () => {
  const escribir = (value: string) => fireEvent.change(fecha(), { target: { value } });

  test("no consulta mientras se escribe el año", async () => {
    const { pedidos } = abrirConSesion("/vuelos", { vuelos: conVuelos });
    await listo();
    fecha().focus();
    for (const anio of ["0002", "0020", "0202", "2026"])
      await act(async () => escribir(`${anio}-11-26`));
    await waitFor(() => expect(pedidos).toEqual(["/vuelos", "/vuelos?date=2026-11-26"]));
    expect(fecha()).toHaveValue("2026-11-26");
  });

  test("un año a medias se aplica al salir del campo, así lo que se ve es lo que se filtra", async () => {
    const { pedidos } = abrirConSesion("/vuelos", { vuelos: conVuelos });
    await listo();
    fecha().focus();
    await act(async () => escribir("0202-11-26"));
    expect(pedidos).toEqual(["/vuelos"]);
    act(() => fecha().blur());
    await waitFor(() => expect(pedidos.at(-1)).toBe("/vuelos?date=0202-11-26"));
  });

  test("pasar por el campo no quita una fecha inválida de la dirección", async () => {
    const { pedidos } = abrirConSesion("/vuelos?date=ayer", { vuelos: conVuelos });
    await listo();
    fecha().focus();
    act(() => fecha().blur());
    await act(async () => {});
    expect(pedidos).toEqual(["/vuelos?date=ayer"]);
  });

  test("tras Atrás y Adelante muestra la fecha aplicada, aunque tenga el foco", async () => {
    const { router, pedidos } = abrirConSesion("/vuelos?date=2026-11-26", { vuelos: conVuelos });
    await listo();
    await act(async () => router.navigate({ to: "/vuelos", search: { date: "2026-11-27" } }));
    await listo();
    fecha().focus();
    escribir("2027-03-15");
    await waitFor(() => expect(pedidos.at(-1)).toBe("/vuelos?date=2027-03-15"));
    act(() => router.history.back());
    await waitFor(() => expect(fecha()).toHaveValue("2026-11-26"));
    act(() => router.history.forward());
    await waitFor(() => expect(fecha()).toHaveValue("2027-03-15"));
  });
});

test("al volver a un filtro ya cargado no muestra los datos anteriores como definitivos", async () => {
  const responder: ((r: Response) => void)[] = [];
  const { router } = abrirConSesion("/vuelos", {
    vuelos: () => new Promise((r) => responder.push(r)),
  });
  await waitFor(() => expect(responder).toHaveLength(1));
  await act(async () => responder[0]!(conVuelos()));
  await listo();
  const ir = (search: object) => act(async () => router.navigate({ to: "/vuelos", search }));
  await ir({ status: "Cancelado" });
  await waitFor(() => expect(responder).toHaveLength(2));
  await ir({});
  await waitFor(() => expect(responder).toHaveLength(3));
  expect(screen.queryByRole("link", { name: "PSU-204" })).not.toBeInTheDocument();
  expect(screen.getByRole("status")).toHaveTextContent("Cargando vuelos…");
  await act(async () => responder[2]!(json(resultado([AND_914]))));
  expect(screen.getByRole("link", { name: "AND-914" })).toBeInTheDocument();
});
