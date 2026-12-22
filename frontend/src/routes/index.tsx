import { createFileRoute } from "@tanstack/react-router";

import { Ingreso } from "@/features/acceso/Ingreso";

export const Route = createFileRoute("/")({
  head: () => ({ meta: [{ title: "Inicio de sesión · Simulador de Gestión de Vuelos" }] }),
  component: Ingreso,
});
