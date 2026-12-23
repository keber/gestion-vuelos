import { createFileRoute } from "@tanstack/react-router";

import { leerFiltros, Tablero } from "@/features/vuelos/Tablero";

export const Route = createFileRoute("/llegadas")({
  validateSearch: leerFiltros,
  head: () => ({ meta: [{ title: "Llegadas · Simulador de Gestión de Vuelos" }] }),
  component: Pagina,
});

function Pagina() {
  const filtros = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <Tablero
      titulo="Llegadas"
      tipo="Llegada"
      filtros={filtros}
      alFiltrar={(f) => navigate({ to: ".", search: f, replace: true })}
    />
  );
}
