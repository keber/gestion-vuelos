import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { act, fireEvent, render, screen } from "@testing-library/react";

import { type DatosUsuario, validarNuevoUsuario } from "@/features/usuarios/usuarios";
import { borrarSesion, guardarSesion, leerSesion } from "@/lib/sesion-guardada";
import { routeTree } from "@/routeTree.gen";

const NOMBRE = "El nombre debe tener entre 2 y 100 caracteres.";
const USUARIO = "El usuario debe tener entre 3 y 30 caracteres válidos, sin espacios.";
const CORREO = "El correo electrónico no es válido.";
const CLAVE =
  "La contraseña debe tener entre 10 y 64 caracteres, incluir mayúsculas, minúsculas y dígitos, y no contener el usuario.";
const BYTES = "La contraseña no puede superar los 72 bytes en UTF-8.";
const ROL = "El rol debe ser consulta o administrador.";

const VALIDO: DatosUsuario = {
  full_name: "Gerardo Núñez-Peña",
  username: "prueba.clave",
  email: "Prueba.Clave@simulador.test",
  password: "Abcdefg123",
  role: "consulta",
};
const ADMIN = {
  id: 1,
  full_name: "Administrador QA",
  username: "admin.qa",
  email: "admin.qa@simulador.test",
  role: "administrador",
};

describe("validarNuevoUsuario", () => {
  test("acepta datos válidos", () => {
    expect(validarNuevoUsuario(VALIDO)).toEqual({});
  });

  test("con todo vacío hay un error por campo", () => {
    expect(
      validarNuevoUsuario({ full_name: "", username: "", email: "", password: "", role: null }),
    ).toEqual({ full_name: NOMBRE, username: USUARIO, email: CORREO, password: CLAVE, role: ROL });
  });

  // CP-042
  test.each([
    ["9 caracteres", "Abcdefg12", CLAVE],
    ["10 caracteres", "Abcdefg123", undefined],
    ["64 caracteres", `Aa1${"x".repeat(61)}`, undefined],
    ["65 caracteres", `Aa1${"x".repeat(62)}`, CLAVE],
    ["72 bytes", `Aa1${"ñ".repeat(34)}x`, undefined],
    ["77 bytes", `Aa1${"ñ".repeat(37)}`, BYTES],
    ["sin mayúscula", "abcdefg123", CLAVE],
    ["sin minúscula", "ABCDEFG123", CLAVE],
    ["sin dígito", "Abcdefghij", CLAVE],
    ["contiene el usuario", "Xprueba.clave26", CLAVE],
    ["contiene el usuario con otras mayúsculas", "XPRUEBA.Clave26", CLAVE],
  ])("contraseña: %s", (_caso, password, error) => {
    expect(validarNuevoUsuario({ ...VALIDO, password }).password).toBe(error);
  });

  test.each<[keyof DatosUsuario, string, string | undefined]>([
    ["full_name", "A", NOMBRE],
    ["full_name", "  A  ", NOMBRE],
    ["full_name", "Al", undefined],
    ["full_name", "a".repeat(100), undefined],
    ["full_name", "a".repeat(101), NOMBRE],
    ["username", "ab", USUARIO],
    ["username", "a.b", undefined],
    ["username", "a_b-C.9", undefined],
    ["username", "a".repeat(30), undefined],
    ["username", "a".repeat(31), USUARIO],
    ["username", " consulta.uno ", USUARIO],
    ["username", "ñandú", USUARIO],
    ["email", "a@b.c", CORREO],
    ["email", "a@b.cl", undefined],
    ["email", "sin-arroba.test", CORREO],
    ["email", "a b@simulador.test", CORREO],
    ["email", `${"a".repeat(240)}@simulador.test`, CORREO],
  ])("%s: %j", (campo, valor, error) => {
    expect(validarNuevoUsuario({ ...VALIDO, [campo]: valor })[campo]).toBe(error);
  });
});

describe("formulario", () => {
  const fetchSimulado = vi.fn<typeof fetch>();
  const json = (estado: number, cuerpo: unknown) => Response.json(cuerpo, { status: estado });

  const campo = (rotulo: string) => screen.getByLabelText<HTMLInputElement>(rotulo);
  const escribir = (rotulo: string, value: string) =>
    fireEvent.change(campo(rotulo), { target: { value } });
  const llenar = () => {
    escribir("Nombre", VALIDO.full_name);
    escribir("Usuario", VALIDO.username);
    escribir("Correo electrónico", VALIDO.email);
    escribir("Contraseña", VALIDO.password);
    fireEvent.click(campo("Consulta"));
  };
  const crear = () => fireEvent.click(screen.getByRole("button", { name: "Crear usuario" }));
  const valores = () =>
    ["Nombre", "Usuario", "Correo electrónico", "Contraseña"].map((r) => campo(r).value);

  beforeEach(async () => {
    fetchSimulado.mockReset();
    vi.stubGlobal("fetch", fetchSimulado);
    guardarSesion({
      token: "abc123",
      expires_at_utc: new Date(Date.now() + 3_600_000).toISOString(),
    });
    fetchSimulado.mockResolvedValueOnce(json(200, ADMIN));
    render(
      <RouterProvider
        router={createRouter({
          routeTree,
          history: createMemoryHistory({ initialEntries: ["/admin"] }),
        })}
      />,
    );
    // Radix cambia de pestaña con mousedown, no con click.
    fireEvent.mouseDown(await screen.findByRole("tab", { name: "Usuarios" }), { button: 0 });
    await screen.findByLabelText("Nombre");
    fetchSimulado.mockClear();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    borrarSesion();
  });

  test("ningún rol viene elegido", () => {
    expect(campo("Consulta")).not.toBeChecked();
    expect(campo("Administrador")).not.toBeChecked();
  });

  test("vacío no se envía y cada campo muestra su mensaje", () => {
    crear();
    expect(campo("Nombre")).toHaveAccessibleDescription(NOMBRE);
    expect(campo("Usuario")).toHaveAccessibleDescription(USUARIO);
    expect(campo("Correo electrónico")).toHaveAccessibleDescription(CORREO);
    expect(campo("Contraseña")).toHaveAccessibleDescription(CLAVE);
    expect(screen.getByRole("radiogroup", { name: "Rol" })).toHaveAccessibleDescription(ROL);
    expect(fetchSimulado).not.toHaveBeenCalled();
  });

  test("una contraseña débil no se envía", () => {
    llenar();
    escribir("Contraseña", "Abcdefg12");
    crear();
    expect(campo("Contraseña")).toHaveAccessibleDescription(CLAVE);
    expect(fetchSimulado).not.toHaveBeenCalled();
  });

  test("al crear envía los datos, confirma y limpia el formulario sin cerrar la sesión", async () => {
    let responder!: (r: Response) => void;
    fetchSimulado.mockReturnValueOnce(new Promise((r) => (responder = r)));
    llenar();
    crear();
    expect(screen.getByRole("button", { name: "Crear usuario" })).toBeDisabled();
    const [url, opciones] = fetchSimulado.mock.calls[0]!;
    expect(url).toBe("/api/usuarios");
    expect(opciones?.method).toBe("POST");
    expect(new Headers(opciones?.headers).get("Authorization")).toBe("Bearer abc123");
    expect(JSON.parse(String(opciones?.body))).toEqual(VALIDO);

    await act(async () =>
      responder(json(201, { ...ADMIN, id: 9, username: VALIDO.username, role: "consulta" })),
    );
    expect(await screen.findByText("Usuario prueba.clave creado con rol Consulta")).toBeVisible();
    expect(valores()).toEqual(["", "", "", ""]);
    expect(campo("Consulta")).not.toBeChecked();
    expect(leerSesion()?.token).toBe("abc123");
    expect(screen.getByText("admin.qa")).toBeInTheDocument();
  });

  test.each([
    [409, "duplicate_value", "El nombre de usuario ya está registrado."],
    [400, "validation_error", "Mensaje de validación de la API."],
  ])("con %i muestra el error en su campo y conserva los datos", async (estado, code, message) => {
    fetchSimulado.mockResolvedValueOnce(
      json(estado, { code, message: "General", errors: [{ field: "username", message }] }),
    );
    llenar();
    crear();
    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(campo("Usuario")).toHaveAccessibleDescription(message);
    expect(screen.queryByText("General")).not.toBeInTheDocument();
    expect(valores()).toEqual([VALIDO.full_name, VALIDO.username, VALIDO.email, VALIDO.password]);
    expect(campo("Consulta")).toBeChecked();
  });

  test("si falla la red lo explica y conserva los datos", async () => {
    fetchSimulado.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    llenar();
    crear();
    expect(await screen.findByRole("alert")).toHaveTextContent(/No pudimos conectar/);
    expect(campo("Usuario")).toHaveValue(VALIDO.username);
  });

  test("si la sesión ya no es válida, lleva al ingreso con un aviso", async () => {
    fetchSimulado.mockImplementation(async () =>
      json(401, { code: "unauthenticated", message: "Inicia sesión para continuar" }),
    );
    llenar();
    crear();
    expect(await screen.findByText(/Tu sesión venció o se cerró/)).toBeInTheDocument();
    expect(leerSesion()).toBeNull();
  });
});
