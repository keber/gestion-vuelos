import { createFileRoute } from "@tanstack/react-router";

import { leerFiltros } from "@/features/vuelos/filtros";
import { Tablero } from "@/features/vuelos/Tablero";

export const Route = createFileRoute("/salidas")({
  validateSearch: leerFiltros,
  head: () => ({ meta: [{ title: "Salidas · Simulador de Gestión de Vuelos" }] }),
  component: Pagina,
});

function Pagina() {
  const filtros = leerFiltros(Route.useSearch());
  const navigate = Route.useNavigate();
  return (
    <Tablero
      titulo="Salidas"
      direccion="salida"
      filtros={filtros}
      alFiltrar={(siguientes) =>
        navigate({ to: ".", search: (s) => siguientes(leerFiltros(s)), replace: true })
      }
    />
  );
}
