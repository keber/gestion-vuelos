import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

import type { Usuario } from "@/features/acceso/autenticacion";
import { borrarSesion, guardarSesion, leerSesion } from "@/lib/sesion-guardada";
import { routeTree } from "@/routeTree.gen";
import { AND_914, resultado } from "@/test/apoyo-vuelos";

const ADMIN: Usuario = {
  id: 1,
  full_name: "Administrador QA",
  username: "admin.qa",
  email: "admin.qa@simulador.test",
  role: "administrador",
};
const CONSULTA: Usuario = {
  id: 2,
  full_name: "Consulta Uno",
  username: "consulta.uno",
  email: "consulta.uno@simulador.test",
  role: "consulta",
};

const fetchSimulado = vi.fn<typeof fetch>();
const json = (estado: number, cuerpo: unknown) => Response.json(cuerpo, { status: estado });
const sesionPara = (user: Usuario) =>
  json(200, {
    token: "abc123",
    expires_at_utc: new Date(Date.now() + 8 * 3_600_000).toISOString(),
    user,
  });

const abrir = (ruta = "/") => {
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [ruta] }),
  });
  render(<RouterProvider router={router} />);
  return router;
};

const boton = () => screen.getByRole("button", { name: "Iniciar sesión" });
const panel = () => screen.findByRole("heading", { name: "Panel de vuelos" });

async function ingresar(usuario: string, clave: string) {
  fireEvent.change(await screen.findByLabelText("Usuario"), { target: { value: usuario } });
  fireEvent.change(screen.getByLabelText("Contraseña"), { target: { value: clave } });
  fireEvent.click(boton());
}

beforeEach(() => {
  fetchSimulado.mockReset();
  vi.stubGlobal("fetch", fetchSimulado);
  borrarSesion();
});
afterEach(() => vi.unstubAllGlobals());

describe("ingreso", () => {
  test.each([
    ["Administrador", ADMIN],
    ["Consulta", CONSULTA],
  ])("%s llega al panel y ve su usuario", async (_rol, usuario) => {
    fetchSimulado.mockResolvedValueOnce(sesionPara(usuario));
    const router = abrir();
    await ingresar(usuario.username, "Una-Clave-26");
    expect(await panel()).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/vuelos");
    expect(screen.getByText(usuario.username)).toBeInTheDocument();
    expect(leerSesion()?.token).toBe("abc123");
  });

  test("envía el usuario y la contraseña tal como se escriben", async () => {
    fetchSimulado.mockResolvedValueOnce(sesionPara(CONSULTA));
    abrir();
    await ingresar(" Consulta.UNO ", " Con espacios 26 ");
    await panel();
    const [url, opciones] = fetchSimulado.mock.calls[0]!;
    expect(url).toBe("/api/auth/login");
    expect(JSON.parse(String(opciones?.body))).toEqual({
      username: " Consulta.UNO ",
      password: " Con espacios 26 ",
    });
  });

  test.each([
    ["ambos campos vacíos", "", "", true, true],
    ["solo espacios en el usuario", "   ", "clave", true, false],
    ["falta la contraseña", "consulta.uno", "", false, true],
  ])("%s: no envía e indica cuál falta", async (_caso, usuario, clave, sinUsuario, sinClave) => {
    abrir();
    await ingresar(usuario, clave);
    const campos = [
      ["Usuario", "El nombre de usuario es obligatorio.", sinUsuario],
      ["Contraseña", "La contraseña es obligatoria.", sinClave],
    ] as const;
    for (const [rotulo, mensaje, falta] of campos) {
      const campo = screen.getByLabelText(rotulo);
      if (falta) expect(campo).toHaveAccessibleDescription(mensaje);
      else expect(campo).not.toHaveAttribute("aria-invalid");
    }
    expect(fetchSimulado).not.toHaveBeenCalled();
  });

  test("con 401 muestra el mensaje de la API, sin contar intentos, y no abre la sesión", async () => {
    fetchSimulado.mockImplementation(async () =>
      json(401, { code: "invalid_credentials", message: "Mensaje de la API." }),
    );
    abrir();
    for (let i = 0; i < 2; i++) {
      await ingresar("consulta.uno", "incorrecta");
      const aviso = await screen.findByRole("alert");
      expect(aviso.textContent).toBe("Mensaje de la API.");
    }
    expect(leerSesion()).toBeNull();
  });

  test("con 423 informa el bloqueo de 15 minutos y permite entrar con otra cuenta", async () => {
    fetchSimulado.mockResolvedValueOnce(
      json(423, { code: "account_locked", message: "La cuenta está bloqueada temporalmente." }),
    );
    abrir();
    await ingresar("consulta.uno", "incorrecta");
    const aviso = await screen.findByRole("alert");
    expect(aviso).toHaveTextContent("Cuenta bloqueada");
    expect(aviso).toHaveTextContent("15 minutos");

    fetchSimulado.mockResolvedValueOnce(sesionPara(ADMIN));
    await ingresar("admin.qa", "Una-Clave-26");
    expect(await panel()).toBeInTheDocument();
  });

  test("con 429 muestra el mensaje de la API y no informa una cuenta bloqueada", async () => {
    fetchSimulado.mockResolvedValueOnce(
      json(429, { code: "too_many_requests", message: "Espera un minuto." }),
    );
    abrir();
    await ingresar("consulta.uno", "Una-Clave-26");
    expect((await screen.findByRole("alert")).textContent).toBe("Espera un minuto.");
    expect(boton()).toBeEnabled();
  });

  test("con 400 muestra cada error en su campo", async () => {
    fetchSimulado.mockResolvedValueOnce(
      json(400, {
        code: "validation_error",
        message: "Los datos ingresados no son válidos.",
        errors: [{ field: "username", message: "Muy largo." }],
      }),
    );
    abrir();
    await ingresar("u".repeat(65), "clave");
    expect(await screen.findByText("Muy largo.")).toBeInTheDocument();
    expect(screen.getByLabelText("Usuario")).toHaveAccessibleDescription("Muy largo.");
  });

  test.each([
    [
      "falla la red",
      () => Promise.reject(new TypeError("Failed to fetch")),
      /No pudimos conectar con el servidor/,
    ],
    [
      "la respuesta no es de la API",
      async () => new Response("<html>", { status: 502 }),
      /El servidor no respondió como se esperaba/,
    ],
    [
      "la sesión recibida no es válida",
      async () => json(200, { token: "", expires_at_utc: "", user: ADMIN }),
      /El servidor no respondió como se esperaba/,
    ],
  ])("si %s lo explica y permite reintentar", async (_caso, respuesta, mensaje) => {
    fetchSimulado.mockImplementationOnce(respuesta);
    abrir();
    await ingresar("admin.qa", "Una-Clave-26");
    expect(await screen.findByRole("alert")).toHaveTextContent(mensaje);
    expect(leerSesion()).toBeNull();
    expect(boton()).toBeEnabled();
  });

  test("bloquea el botón mientras la API responde", async () => {
    let responder!: (r: Response) => void;
    fetchSimulado.mockReturnValueOnce(new Promise((r) => (responder = r)));
    abrir();
    await ingresar("admin.qa", "Una-Clave-26");
    expect(boton()).toBeDisabled();
    expect(screen.getByLabelText("Usuario")).toBeDisabled();
    expect(screen.getByLabelText("Contraseña")).toBeDisabled();
    fireEvent.submit(boton().closest("form")!);
    expect(fetchSimulado).toHaveBeenCalledTimes(1);
    await act(async () => responder(sesionPara(ADMIN)));
    expect(await panel()).toBeInTheDocument();
  });

  test("tras un error, el foco va al campo inválido o vuelve al botón", async () => {
    abrir();
    await ingresar("consulta.uno", "");
    expect(screen.getByLabelText("Contraseña")).toHaveFocus();

    for (const [estado, code] of [
      [401, "invalid_credentials"],
      [423, "account_locked"],
    ] as const) {
      fetchSimulado.mockResolvedValueOnce(json(estado, { code, message: "Mensaje" }));
      await ingresar("consulta.uno", "incorrecta");
      await waitFor(() => expect(boton()).toHaveFocus());
      screen.getByLabelText("Usuario").focus();
    }
  });

  test("no ofrece usuarios de demostración ni registrarse", async () => {
    abrir();
    await screen.findByLabelText("Usuario");
    expect(screen.getAllByRole("button")).toEqual([boton()]);
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });
});

describe("permisos por rol", () => {
  const abrirComo = (usuario: Usuario, ruta: string) => {
    guardarSesion({
      token: "abc123",
      expires_at_utc: new Date(Date.now() + 8 * 3_600_000).toISOString(),
    });
    fetchSimulado.mockImplementation(async (entrada) => {
      const url = String(entrada);
      if (url === "/api/auth/sesion") return json(200, usuario);
      if (url === "/api/auth/logout") return json(200, { message: "Sesión cerrada" });
      if (url === "/api/vuelos/AND-914") return json(200, AND_914);
      if (url.startsWith("/api/vuelos")) return json(200, resultado([AND_914]));
      return json(200, { items: [] });
    });
    return abrir(ruta);
  };
  const acciones = () =>
    screen
      .queryAllByRole("button")
      .map((b) => b.getAttribute("aria-label") ?? b.textContent ?? "")
      .filter((nombre) => /nuevo|crear|editar|retrasar|cancelar|marcar|programar/i.test(nombre));
  /** Espera el listado y entrega la fila de un vuelo Programado. */
  const filaProgramada = async () =>
    (await screen.findAllByRole("row", { name: /Programado/ }))[0]!;

  test.each([
    ["Administrador", ADMIN, ["Panel de vuelos", "Llegadas", "Salidas", "Administración"]],
    ["Consulta", CONSULTA, ["Panel de vuelos", "Llegadas", "Salidas"]],
  ])("menú de %s", async (_rol, usuario, esperado) => {
    abrirComo(usuario, "/vuelos");
    const menu = await screen.findByRole("navigation", { name: "Principal" });
    const enlaces = within(menu).getAllByRole("link");
    expect(enlaces.map((e) => e.textContent)).toEqual(esperado);
  });

  test("Consulta vuelve al panel si abre /admin", async () => {
    const router = abrirComo(CONSULTA, "/admin");
    expect(await panel()).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/vuelos");
    expect(screen.queryByRole("heading", { name: "Administración" })).not.toBeInTheDocument();
  });

  test("el Administrador puede abrir /admin", async () => {
    abrirComo(ADMIN, "/admin");
    expect(await screen.findByRole("heading", { name: "Administración" })).toBeInTheDocument();
  });

  test.each(["/vuelos", "/llegadas", "/salidas"])(
    "en %s solo actúa el Administrador",
    async (r) => {
      abrirComo(ADMIN, r);
      await filaProgramada();
      expect(acciones()).toContain("Nuevo vuelo");
      if (r !== "/vuelos") expect(acciones().join()).toMatch(/Retrasar .*Cancelar /);
      cleanup();

      abrirComo(CONSULTA, r);
      await filaProgramada();
      expect(acciones()).toEqual([]);
    },
  );

  test("en el detalle solo actúa el Administrador", async () => {
    const abrirDetalle = async (usuario: Usuario) => {
      abrirComo(usuario, "/vuelos");
      fireEvent.click(within(await filaProgramada()).getByRole("link"));
      await screen.findByRole("heading", { name: "AND-914" });
    };
    await abrirDetalle(ADMIN);
    expect(acciones()).toEqual(
      expect.arrayContaining(["Editar vuelo", "Marcar En Horario", "Retrasar", "Cancelar vuelo"]),
    );
    cleanup();

    await abrirDetalle(CONSULTA);
    expect(acciones()).toEqual([]);
  });

  test.each(["/vuelos", "/llegadas", "/salidas", "/admin", "/vuelo/AND-101"])(
    "sin sesión, %s lleva al ingreso",
    async (ruta) => {
      const router = abrir(ruta);
      expect(await screen.findByLabelText("Usuario")).toBeInTheDocument();
      expect(router.state.location.pathname).toBe("/");
    },
  );

  test.each([
    ["/vuelos", "Panel de vuelos"],
    ["/admin", "Administración"],
  ])("tras cerrar sesión en %s, Atrás no muestra datos", async (ruta, titulo) => {
    const router = abrirComo(ADMIN, ruta);
    await screen.findByRole("heading", { name: titulo });
    fireEvent.click(screen.getByRole("button", { name: "Cerrar sesión" }));
    await screen.findByLabelText("Usuario");

    act(() => router.history.back());
    expect(await screen.findByLabelText("Usuario")).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/");
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });
});
