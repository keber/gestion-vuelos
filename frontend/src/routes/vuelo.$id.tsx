import { createFileRoute } from "@tanstack/react-router";

import { DetalleVuelo } from "@/features/vuelos/DetalleVuelo";

export const Route = createFileRoute("/vuelo/$id")({
  head: () => ({ meta: [{ title: "Detalle de vuelo · Simulador de Gestión de Vuelos" }] }),
  component: Pagina,
});

function Pagina() {
  return <DetalleVuelo id={Route.useParams().id} />;
}
