import { createFileRoute } from "@tanstack/react-router";

import { leerFiltros, Tablero } from "@/features/vuelos/Tablero";

export const Route = createFileRoute("/salidas")({
  validateSearch: leerFiltros,
  head: () => ({ meta: [{ title: "Salidas · Simulador de Gestión de Vuelos" }] }),
  component: Pagina,
});

function Pagina() {
  const filtros = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <Tablero
      titulo="Salidas"
      tipo="Salida"
      filtros={filtros}
      alFiltrar={(f) => navigate({ to: ".", search: f, replace: true })}
    />
  );
}
