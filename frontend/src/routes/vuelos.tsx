import { createFileRoute } from "@tanstack/react-router";

import { leerFiltros, Tablero } from "@/features/vuelos/Tablero";

export const Route = createFileRoute("/vuelos")({
  validateSearch: leerFiltros,
  head: () => ({ meta: [{ title: "Panel de vuelos · Simulador de Gestión de Vuelos" }] }),
  component: Pagina,
});

function Pagina() {
  const filtros = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <Tablero
      titulo="Panel de vuelos"
      filtros={filtros}
      alFiltrar={(f) => navigate({ to: ".", search: f, replace: true })}
    />
  );
}
