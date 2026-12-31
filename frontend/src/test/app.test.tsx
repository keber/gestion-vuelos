import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { act, fireEvent, render, screen } from "@testing-library/react";

import type { Usuario } from "@/features/acceso/autenticacion";
import { borrarSesion, leerSesion } from "@/lib/sesion-guardada";
import { routeTree } from "@/routeTree.gen";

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
    fireEvent.submit(boton().closest("form")!);
    expect(fetchSimulado).toHaveBeenCalledTimes(1);
    await act(async () => responder(sesionPara(ADMIN)));
    expect(await panel()).toBeInTheDocument();
  });

  test("no ofrece usuarios de demostración ni registrarse", async () => {
    abrir();
    await screen.findByLabelText("Usuario");
    expect(screen.getAllByRole("button")).toEqual([boton()]);
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });
});
