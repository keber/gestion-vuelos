import { createFileRoute } from "@tanstack/react-router";

import { leerFiltros } from "@/features/vuelos/filtros";
import { Tablero } from "@/features/vuelos/Tablero";

export const Route = createFileRoute("/llegadas")({
  validateSearch: leerFiltros,
  head: () => ({ meta: [{ title: "Llegadas · Simulador de Gestión de Vuelos" }] }),
  component: Pagina,
});

function Pagina() {
  const filtros = leerFiltros(Route.useSearch());
  const navigate = Route.useNavigate();
  return (
    <Tablero
      titulo="Llegadas"
      direccion="llegada"
      filtros={filtros}
      alFiltrar={(siguientes) =>
        navigate({ to: ".", search: (s) => siguientes(leerFiltros(s)), replace: true })
      }
    />
  );
}
