import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { act, fireEvent, render, screen } from "@testing-library/react";

import { BannerAmbiente } from "@/features/version/BannerAmbiente";
import { SaludProvider } from "@/features/version/salud";
import { borrarSesion } from "@/lib/sesion-guardada";
import { routeTree } from "@/routeTree.gen";

const fetchSimulado = vi.fn<typeof fetch>();

const abrir = async () => {
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });
  render(
    <SaludProvider>
      <RouterProvider router={router} />
      <BannerAmbiente />
    </SaludProvider>,
  );
  await screen.findByLabelText("Usuario");
};

beforeEach(() => {
  fetchSimulado.mockReset();
  vi.stubGlobal("fetch", fetchSimulado);
  borrarSesion();
});
afterEach(() => vi.unstubAllGlobals());

test.each([
  ["prod", "v0.3.0", null],
  ["qa", "v0.3.0-rc.1", "Ambiente QA · v0.3.0-rc.1"],
  ["dev", "v0.3.0-rc.1", "Ambiente DEV · v0.3.0-rc.1"],
  ["local", "local", null],
])("en %s el ingreso muestra la versión %s", async (entorno, version, banner) => {
  fetchSimulado.mockResolvedValue(Response.json({ estado: "ok", entorno, version }));
  await abrir();

  expect(await screen.findByText(`Versión ${version}`)).toBeInTheDocument();
  if (banner) expect(screen.getByText(banner)).toBeInTheDocument();
  else expect(screen.queryByText(/Ambiente/)).not.toBeInTheDocument();

  expect(fetchSimulado).toHaveBeenCalledTimes(1);
  const [url, opciones] = fetchSimulado.mock.calls[0]!;
  expect(url).toBe("/api/health");
  expect(new Headers(opciones?.headers).has("Authorization")).toBe(false);
});

test.each<[string, () => Promise<Response>]>([
  ["no hay conexión", () => Promise.reject(new TypeError("Failed to fetch"))],
  [
    "la API falla",
    async () => Response.json({ code: "internal_error", message: "Falló" }, { status: 500 }),
  ],
  ["falta la versión", async () => Response.json({ estado: "ok", entorno: "qa" })],
  ["la respuesta es null", async () => Response.json(null)],
])("si %s, el ingreso funciona y no muestra la versión", async (_caso, responder) => {
  fetchSimulado.mockImplementation(responder);
  await abrir();
  await act(async () => {});

  expect(screen.queryByText(/Versión/)).not.toBeInTheDocument();
  expect(screen.queryByText(/Ambiente/)).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Iniciar sesión" })).toBeEnabled();
});

test("el ingreso se puede usar mientras no hay respuesta", async () => {
  fetchSimulado.mockReturnValue(new Promise(() => {}));
  await abrir();

  fireEvent.change(screen.getByLabelText("Usuario"), { target: { value: "admin.qa" } });
  expect(screen.getByLabelText("Usuario")).toHaveValue("admin.qa");
  expect(screen.queryByText(/Versión/)).not.toBeInTheDocument();
});
