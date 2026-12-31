import { createFileRoute } from "@tanstack/react-router";

import { Tablero } from "@/features/vuelos/Tablero";

export const Route = createFileRoute("/vuelos")({
  head: () => ({ meta: [{ title: "Panel de vuelos · Simulador de Gestión de Vuelos" }] }),
  component: Pagina,
});

function Pagina() {
  return <Tablero titulo="Panel de vuelos" />;
}
