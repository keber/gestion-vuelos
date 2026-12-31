import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { act, fireEvent, render, screen } from "@testing-library/react";

import { SesionProvider, useSesion } from "@/features/acceso/sesion";
import { ErrorConexion } from "@/lib/api";
import { borrarSesion, guardarSesion, leerSesion } from "@/lib/sesion-guardada";
import { routeTree } from "@/routeTree.gen";

const MINUTO = 60_000;
const USUARIO = {
  id: 1,
  full_name: "Administrador QA",
  username: "admin.qa",
  email: "admin.qa@simulador.test",
  role: "administrador",
};
const NO_AUTENTICADO = { code: "unauthenticated", message: "Inicia sesión para continuar" };

const fetchSimulado = vi.fn<typeof fetch>();
/** Peticiones de acceso: las pantallas también consultan vuelos y catálogos. */
const pedidosDeAcceso = () =>
  fetchSimulado.mock.calls.filter(([url]) => String(url).startsWith("/api/auth/"));
const json = (estado: number, cuerpo: unknown) => Response.json(cuerpo, { status: estado });

const guardar = (minutos = 60) =>
  guardarSesion({
    token: "abc123",
    expires_at_utc: new Date(Date.now() + minutos * MINUTO).toISOString(),
  });

const abrir = (ruta = "/vuelos") => {
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [ruta] }),
  });
  render(<RouterProvider router={router} />);
  return router;
};

const panel = () => screen.findByRole("heading", { name: "Panel de vuelos" });
const avanzar = (minutos: number) => act(() => vi.advanceTimersByTimeAsync(minutos * MINUTO));

beforeEach(() => {
  fetchSimulado.mockReset();
  vi.stubGlobal("fetch", fetchSimulado);
  borrarSesion();
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("al recargar", () => {
  test("con token válido espera a la API y sigue en la misma página", async () => {
    guardar();
    let responder!: (r: Response) => void;
    fetchSimulado.mockReturnValueOnce(new Promise((r) => (responder = r)));
    const router = abrir();

    expect(await screen.findByRole("status")).toHaveTextContent("Comprobando tu sesión");
    expect(router.state.location.pathname).toBe("/vuelos");
    expect(screen.queryByLabelText("Usuario")).not.toBeInTheDocument();

    await act(async () => responder(json(200, USUARIO)));
    expect(await panel()).toBeInTheDocument();
    expect(screen.getByText("admin.qa")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Administración" })).toBeInTheDocument();
    const [url, opciones] = fetchSimulado.mock.calls[0]!;
    expect(url).toBe("/api/auth/sesion");
    expect(new Headers(opciones?.headers).get("Authorization")).toBe("Bearer abc123");
  });

  test("usa el rol que informa la API y no ofrece cambiarlo", async () => {
    guardar();
    fetchSimulado.mockResolvedValueOnce(json(200, { ...USUARIO, role: "consulta" }));
    abrir();
    expect(await panel()).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Administración" })).not.toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Rol" })).not.toBeInTheDocument();
  });

  test("con token vencido lo borra y lleva al ingreso con un aviso", async () => {
    guardar();
    fetchSimulado.mockResolvedValueOnce(json(401, NO_AUTENTICADO));
    const router = abrir();
    expect(await screen.findByLabelText("Usuario")).toBeInTheDocument();
    expect(screen.getByText(/Tu sesión venció o se cerró/)).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/");
    expect(leerSesion()).toBeNull();
  });

  test.each([
    ["falla la red", () => Promise.reject(new TypeError("Failed to fetch"))],
    ["la API responde 500", async () => json(500, { code: "internal_error", message: "Error" })],
  ])("si %s conserva el token y permite reintentar", async (_caso, respuesta) => {
    guardar();
    fetchSimulado.mockImplementationOnce(respuesta);
    const router = abrir();
    const reintentar = await screen.findByRole("button", { name: "Reintentar" });
    expect(leerSesion()?.token).toBe("abc123");
    expect(router.state.location.pathname).toBe("/vuelos");

    fetchSimulado.mockResolvedValueOnce(json(200, USUARIO));
    fireEvent.click(reintentar);
    expect(await panel()).toBeInTheDocument();
  });

  test("si no se pudo comprobar, permite volver al ingreso", async () => {
    guardar();
    fetchSimulado.mockRejectedValue(new TypeError("Failed to fetch"));
    abrir();
    fireEvent.click(await screen.findByRole("button", { name: "Ir al inicio de sesión" }));
    expect(await screen.findByLabelText("Usuario")).toBeInTheDocument();
    expect(leerSesion()).toBeNull();
  });

  test("un 401 no borra un token distinto del que se comprobó", async () => {
    guardar();
    fetchSimulado.mockImplementationOnce(async () => {
      guardarSesion({ token: "otro", expires_at_utc: leerSesion()!.expires_at_utc });
      return json(401, NO_AUTENTICADO);
    });
    fetchSimulado.mockResolvedValueOnce(json(200, USUARIO));
    abrir();
    expect(await panel()).toBeInTheDocument();
    expect(leerSesion()?.token).toBe("otro");
    const opciones = pedidosDeAcceso()[1]![1];
    expect(new Headers(opciones?.headers).get("Authorization")).toBe("Bearer otro");
  });

  test("sin token no consulta a la API", async () => {
    abrir();
    expect(await screen.findByLabelText("Usuario")).toBeInTheDocument();
    expect(fetchSimulado).not.toHaveBeenCalled();
  });
});

describe("cierre de sesión", () => {
  test.each([
    ["la API responde 200", async () => json(200, { message: "Sesión cerrada" })],
    ["la API falla", () => Promise.reject(new TypeError("Failed to fetch"))],
  ])("borra el token si %s", async (_caso, respuesta) => {
    guardar();
    fetchSimulado.mockResolvedValueOnce(json(200, USUARIO));
    abrir();
    await panel();
    fetchSimulado.mockImplementationOnce(respuesta);
    fireEvent.click(screen.getByRole("button", { name: "Cerrar sesión" }));

    expect(await screen.findByLabelText("Usuario")).toBeInTheDocument();
    expect(leerSesion()).toBeNull();
    const [url, opciones] = pedidosDeAcceso()[1]!;
    expect(url).toBe("/api/auth/logout");
    expect(opciones?.method).toBe("POST");
    expect(new Headers(opciones?.headers).get("Authorization")).toBe("Bearer abc123");
    // Sin keepalive, el navegador cancela la petición si se cierra la pestaña.
    expect(opciones?.keepalive).toBe(true);
  });
});

describe("vencimiento", () => {
  const recargar = async (minutosRestantes: number) => {
    vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"] });
    guardar(minutosRestantes);
    fetchSimulado.mockResolvedValueOnce(json(200, USUARIO));
    fetchSimulado.mockResolvedValue(json(200, { message: "Sesión cerrada" }));
    abrir();
    await panel();
  };

  test("se cierra a los 30 minutos sin actividad, con aviso", async () => {
    await recargar(480);
    await avanzar(29);
    expect(screen.queryByLabelText("Usuario")).not.toBeInTheDocument();
    await avanzar(1.5);
    expect(await screen.findByLabelText("Usuario")).toBeInTheDocument();
    expect(screen.getByText(/se cerró por inactividad/)).toBeInTheDocument();
    expect(leerSesion()).toBeNull();
    // Una pestaña duplicada comparte el token: revocarlo aquí cerraría la sesión que está en uso.
    expect(pedidosDeAcceso()).toHaveLength(1);
  });

  test("tras recargar, el máximo de 8 horas se cuenta con expires_at_utc", async () => {
    await recargar(40);
    await avanzar(20);
    fireEvent.pointerDown(screen.getByRole("main"));
    await avanzar(19);
    expect(screen.queryByLabelText("Usuario")).not.toBeInTheDocument();
    await avanzar(1.5);
    expect(await screen.findByLabelText("Usuario")).toBeInTheDocument();
  });
});

describe("abrirSesion", () => {
  const RESPUESTA = {
    token: "nuevo",
    expires_at_utc: "2026-12-28T20:00:00Z",
    user: { ...USUARIO, role: "administrador" as const },
  };

  const montar = () => {
    let sesion!: ReturnType<typeof useSesion>;
    function Prueba() {
      sesion = useSesion();
      return null;
    }
    render(
      <SesionProvider>
        <Prueba />
      </SesionProvider>,
    );
    return () => sesion;
  };

  const bloquearAlmacenamiento = () => {
    for (const metodo of ["getItem", "setItem", "removeItem"] as const) {
      vi.spyOn(Storage.prototype, metodo).mockImplementation(() => {
        throw new DOMException("Bloqueado", "SecurityError");
      });
    }
  };

  test("guarda el token y su vencimiento, pero no el rol", () => {
    const sesion = montar();
    act(() => sesion().abrirSesion(RESPUESTA));
    expect(sesion()).toMatchObject({ fase: "abierta", rol: "Administrador" });
    expect(sesion().usuario?.username).toBe("admin.qa");
    expect(leerSesion()).toEqual({ token: "nuevo", expires_at_utc: "2026-12-28T20:00:00Z" });
    expect(JSON.stringify({ ...sessionStorage })).not.toMatch(/administrador/i);
  });

  test.each([
    ["el vencimiento no es una fecha", { expires_at_utc: "mañana" }],
    ["falta el token", { token: "" }],
  ])("si %s, falla sin abrir la sesión", (_caso, cambio) => {
    const sesion = montar();
    let error: unknown;
    act(() => {
      try {
        sesion().abrirSesion({ ...RESPUESTA, ...cambio });
      } catch (e) {
        error = e;
      }
    });
    expect(error).toBeInstanceOf(ErrorConexion);
    expect(error).toMatchObject({ motivo: "respuesta" });
    expect(sesion().fase).toBe("cerrada");
    expect(leerSesion()).toBeNull();
  });

  test("con el reloj adelantado, no se cierra recién abierta", async () => {
    vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"] });
    const sesion = montar();
    // El servidor da 8 horas, pero este equipo va 9 horas adelantado.
    const expires_at_utc = new Date(Date.now() - 60 * MINUTO).toISOString();
    act(() => sesion().abrirSesion({ ...RESPUESTA, expires_at_utc }));
    await avanzar(1);
    expect(sesion().fase).toBe("abierta");
  });

  test("con el almacenamiento bloqueado, las peticiones llevan el token y se puede cerrar", async () => {
    bloquearAlmacenamiento();
    const sesion = montar();
    act(() => sesion().abrirSesion(RESPUESTA));
    expect(sesion().fase).toBe("abierta");
    expect(leerSesion()?.token).toBe("nuevo");

    fetchSimulado.mockResolvedValueOnce(json(200, { message: "Sesión cerrada" }));
    act(() => sesion().cerrarSesion());
    expect(sesion().fase).toBe("cerrada");
    expect(leerSesion()).toBeNull();
    const opciones = fetchSimulado.mock.calls[0]![1];
    expect(new Headers(opciones?.headers).get("Authorization")).toBe("Bearer nuevo");
  });

  test("con el almacenamiento bloqueado, la sesión simulada también se cierra", () => {
    bloquearAlmacenamiento();
    const sesion = montar();
    act(() => sesion().abrirSimulada("admin.demo", "Administrador"));
    act(() => sesion().cerrarSesion());
    expect(sesion().fase).toBe("cerrada");
  });
});
