import { createFileRoute } from "@tanstack/react-router";

import { Tablero } from "@/features/vuelos/Tablero";

export const Route = createFileRoute("/salidas")({
  head: () => ({ meta: [{ title: "Salidas · Simulador de Gestión de Vuelos" }] }),
  component: Pagina,
});

function Pagina() {
  return <Tablero titulo="Salidas" direccion="salida" />;
}
