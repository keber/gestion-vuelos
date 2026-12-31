import { createFileRoute } from "@tanstack/react-router";

import { Tablero } from "@/features/vuelos/Tablero";

export const Route = createFileRoute("/llegadas")({
  head: () => ({ meta: [{ title: "Llegadas · Simulador de Gestión de Vuelos" }] }),
  component: Pagina,
});

function Pagina() {
  return <Tablero titulo="Llegadas" direccion="llegada" />;
}
