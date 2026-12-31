import { iniciarSesion } from "@/features/acceso/autenticacion";
import { ErrorApi, ErrorConexion, pedir } from "@/lib/api";
import { borrarSesion, guardarSesion } from "@/lib/sesion-guardada";

const fetchSimulado = vi.fn<typeof fetch>();

const responder = (estado: number, cuerpo: unknown, headers: Record<string, string> = {}) =>
  fetchSimulado.mockResolvedValueOnce(Response.json(cuerpo, { status: estado, headers }));

/** Devuelve el error con que falla la petición. */
const fallo = (peticion: Promise<unknown>) =>
  peticion.then(
    () => {
      throw new Error("La petición debía fallar");
    },
    (e: unknown) => e,
  );

const enviado = () => {
  const [url, opciones] = fetchSimulado.mock.calls[0]!;
  return {
    url,
    metodo: opciones?.method,
    cuerpo: opciones?.body,
    encabezados: new Headers(opciones?.headers),
  };
};

beforeEach(() => {
  fetchSimulado.mockReset();
  vi.stubGlobal("fetch", fetchSimulado);
  borrarSesion();
});
afterEach(() => vi.unstubAllGlobals());

const conSesion = () => guardarSesion({ token: "abc123", expires_at_utc: "2026-12-28T20:00:00Z" });

describe("respuestas correctas", () => {
  test("200: pide a la URL base y entrega el JSON", async () => {
    responder(200, { items: [1] });
    expect(await pedir("/vuelos")).toEqual({ items: [1] });
    expect(enviado()).toMatchObject({ url: "/api/vuelos", metodo: "GET" });
    // Fastify rechaza con 400 un cuerpo vacío declarado como JSON.
    expect(enviado().encabezados.has("Content-Type")).toBe(false);
  });

  test("201: envía el cuerpo como JSON", async () => {
    responder(201, { id: 4 });
    const r = await pedir("/usuarios", { metodo: "POST", cuerpo: { username: "ana" } });
    expect(r).toEqual({ id: 4 });
    expect(enviado()).toMatchObject({ metodo: "POST", cuerpo: '{"username":"ana"}' });
    expect(enviado().encabezados.get("Content-Type")).toBe("application/json");
  });
});

describe("errores de la API", () => {
  test("400: incluye los errores por campo", async () => {
    const errors = [{ field: "name", message: "Es obligatorio" }];
    responder(400, { code: "validation_error", message: "Hay campos con errores", errors });
    const e = await fallo(pedir("/aerolineas", { metodo: "POST", cuerpo: {} }));
    expect(e).toBeInstanceOf(ErrorApi);
    expect(e).toMatchObject({
      estado: 400,
      code: "validation_error",
      message: "Hay campos con errores",
      errors,
      retryAfter: null,
    });
  });

  test.each([
    [401, "unauthenticated"],
    [409, "flight_changed"],
    [500, "internal_error"],
  ])("%i: conserva el estado y el código", async (estado, code) => {
    responder(estado, { code, message: "Texto de la API" });
    const e = await fallo(pedir("/vuelos"));
    expect(e).toBeInstanceOf(ErrorApi);
    expect(e).toMatchObject({ estado, code, message: "Texto de la API", errors: [] });
  });

  test("423: incluye los segundos de Retry-After", async () => {
    responder(423, { code: "account_locked", message: "Bloqueada" }, { "Retry-After": "900" });
    expect(await fallo(iniciarSesion({ username: "a", password: "b" }))).toMatchObject({
      estado: 423,
      code: "account_locked",
      retryAfter: 900,
    });
  });
});

describe("fallas de conexión", () => {
  test("falla de red", async () => {
    fetchSimulado.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    const e = await fallo(pedir("/vuelos"));
    expect(e).toBeInstanceOf(ErrorConexion);
    expect(e).toMatchObject({ motivo: "red", estado: null });
  });

  test.each([
    ["un proxy responde HTML con 502", 502, "<html>Bad Gateway</html>"],
    ["una respuesta 200 no es JSON", 200, "<!doctype html>"],
    ["un 500 llega vacío", 500, ""],
    ["un error no tiene el formato de la API", 404, '{"error":"otro"}'],
  ])("%s", async (_caso, estado, texto) => {
    fetchSimulado.mockResolvedValueOnce(new Response(texto, { status: estado }));
    const e = await fallo(pedir("/vuelos"));
    expect(e).toBeInstanceOf(ErrorConexion);
    expect(e).toMatchObject({ motivo: "respuesta", estado });
  });

  test("una petición cancelada no se informa como falla de red", async () => {
    const control = new AbortController();
    control.abort();
    const cancelada = new DOMException("Cancelada", "AbortError");
    fetchSimulado.mockRejectedValueOnce(cancelada);
    expect(await fallo(pedir("/vuelos", { senal: control.signal }))).toBe(cancelada);
  });
});

describe("token", () => {
  test("con sesión, se envía en Authorization", async () => {
    conSesion();
    responder(200, {});
    await pedir("/vuelos");
    expect(enviado().encabezados.get("Authorization")).toBe("Bearer abc123");
  });

  test("sin sesión, no se envía", async () => {
    responder(200, {});
    await pedir("/health");
    expect(enviado().encabezados.has("Authorization")).toBe(false);
  });

  test("el ingreso va sin token aunque haya uno guardado", async () => {
    conSesion();
    responder(200, {});
    await iniciarSesion({ username: "admin.qa", password: "x" });
    expect(enviado()).toMatchObject({ url: "/api/auth/login", metodo: "POST" });
    expect(enviado().encabezados.has("Authorization")).toBe(false);
  });
});
