import { createFileRoute } from "@tanstack/react-router";

import { Administracion } from "@/features/catalogos/Administracion";

export const Route = createFileRoute("/admin")({
  head: () => ({ meta: [{ title: "Administración · Simulador de Gestión de Vuelos" }] }),
  component: Administracion,
});
