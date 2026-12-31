import { act, render, screen } from "@testing-library/react";

import { SesionProvider, useSesion } from "@/features/acceso/sesion";
import {
  listarAerodromos,
  listarAerolineas,
  listarModelosAeronave,
} from "@/features/catalogos/api-catalogos";
import { type Catalogo, useAerodromos, useAerolineas } from "@/features/catalogos/useCatalogo";
import { borrarSesion } from "@/lib/sesion-guardada";

const SCTB = {
  code: "SCTB",
  name: "Eulogio Sánchez (Tobalaba)",
  city: "Santiago",
  timezone: "America/Santiago",
  active: true,
};

const fetchSimulado = vi.fn<typeof fetch>();
const json = (cuerpo: unknown, estado = 200) => Response.json(cuerpo, { status: estado });

beforeEach(() => {
  fetchSimulado.mockReset();
  vi.stubGlobal("fetch", fetchSimulado);
  borrarSesion();
});
afterEach(() => vi.unstubAllGlobals());

describe("peticiones", () => {
  test.each([
    ["aeródromos", listarAerodromos, "/api/aerodromos"],
    ["aerolíneas", listarAerolineas, "/api/aerolineas"],
    ["modelos de aeronave", listarModelosAeronave, "/api/modelos-aeronave"],
  ])("%s: con y sin el filtro active", async (_, listar, url) => {
    fetchSimulado.mockImplementation(async () => json({ items: [SCTB] }));
    expect(await listar()).toEqual([SCTB]);
    await listar({ active: true });
    await listar({ active: false });
    expect(fetchSimulado.mock.calls.map(([u]) => u)).toEqual([
      url,
      `${url}?active=true`,
      `${url}?active=false`,
    ]);
  });
});

describe("carga por sesión", () => {
  let sesion!: ReturnType<typeof useSesion>;
  let catalogo!: Catalogo<{ code: string }>;

  function Aerodromos() {
    catalogo = useAerodromos();
    const { datos, cargando, error } = catalogo;
    return (
      <p>
        {cargando ? "cargando" : error ? error.message : ""}{" "}
        {datos?.map((a) => a.code).join() ?? "—"}
      </p>
    );
  }
  function Aerolineas() {
    useAerolineas();
    return null;
  }
  function Prueba({ copias }: { copias: number }) {
    sesion = useSesion();
    return sesion.usuario
      ? Array.from({ length: copias }, (_, i) => <Aerodromos key={i} />)
      : "cerrada";
  }
  const abrir = (token = "t1") =>
    act(async () =>
      sesion.abrirSesion({
        token,
        expires_at_utc: "2099-01-01T00:00:00Z",
        user: { id: 1, full_name: "Q", username: "q", email: "q@x.test", role: "consulta" },
      }),
    );
  const montar = (copias = 1) =>
    render(
      <SesionProvider>
        <Prueba copias={copias} />
      </SesionProvider>,
    );

  test("pasa de cargando a los datos, y dos componentes comparten una sola petición", async () => {
    let responder!: (r: Response) => void;
    fetchSimulado.mockReturnValueOnce(new Promise((r) => (responder = r)));
    montar(2);
    await abrir();
    expect(screen.getAllByText("cargando —")).toHaveLength(2);
    await act(async () => responder(json({ items: [SCTB] })));
    expect(screen.getAllByText("SCTB")).toHaveLength(2);
    expect(fetchSimulado).toHaveBeenCalledTimes(1);
  });

  test("una lista vacía no es un error", async () => {
    fetchSimulado.mockResolvedValueOnce(json({ items: [] }));
    montar();
    await abrir();
    expect(catalogo).toMatchObject({ datos: [], cargando: false, error: null });
  });

  test("ante un error lo informa y permite volver a cargar", async () => {
    fetchSimulado.mockResolvedValueOnce(json({ code: "internal_error", message: "Falló" }, 500));
    montar();
    await abrir();
    expect(screen.getByText("Falló —")).toBeInTheDocument();
    fetchSimulado.mockResolvedValueOnce(json({ items: [SCTB] }));
    await act(async () => catalogo.recargar());
    expect(catalogo).toMatchObject({ datos: [SCTB], cargando: false, error: null });
  });

  test("al actualizar conserva los datos y gana la última respuesta", async () => {
    fetchSimulado.mockResolvedValueOnce(json({ items: [SCTB] }));
    montar();
    await abrir();
    const responder: ((r: Response) => void)[] = [];
    fetchSimulado.mockImplementation(() => new Promise((r) => responder.push(r)));
    await act(async () => {
      catalogo.recargar();
      catalogo.recargar();
    });
    expect(catalogo).toMatchObject({ datos: [SCTB], cargando: true });
    await act(async () => responder[1]!(json({ items: [{ ...SCTB, code: "SCLC" }] })));
    await act(async () => responder[0]!(json({ items: [] })));
    expect(catalogo).toMatchObject({ datos: [{ code: "SCLC" }], cargando: false });
  });

  test("otra sesión no recibe los datos de la anterior", async () => {
    fetchSimulado.mockImplementation(async () => json({ items: [SCTB] }));
    montar();
    await abrir();
    expect(screen.getByText("SCTB")).toBeInTheDocument();
    await act(async () => sesion.cerrarSesion());
    fetchSimulado.mockReset();
    fetchSimulado.mockReturnValue(new Promise(() => {}));
    await abrir("t2");
    expect(screen.getByText("cargando —")).toBeInTheDocument();
    expect(fetchSimulado).toHaveBeenCalledTimes(1);
  });

  test("cada catálogo se carga por separado", async () => {
    fetchSimulado.mockImplementation(async () => json({ items: [] }));
    render(
      <SesionProvider>
        <Prueba copias={1} />
        <Aerolineas />
      </SesionProvider>,
    );
    await abrir();
    expect(fetchSimulado.mock.calls.map(([u]) => u).sort()).toEqual([
      "/api/aerodromos",
      "/api/aerolineas",
    ]);
  });
});
