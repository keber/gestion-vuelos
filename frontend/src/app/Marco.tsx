import { Link, Navigate, useLocation } from "@tanstack/react-router";
import { ClipboardList, LogOut, PlaneLanding, PlaneTakeoff, Settings } from "lucide-react";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { type Rol } from "@/features/acceso/acceso";
import { ComprobarSesion } from "@/features/acceso/ComprobarSesion";
import { useSesion } from "@/features/acceso/sesion";
import { ETIQUETA_PROYECTO } from "@/lib/etiquetas";
import { cn } from "@/lib/utils";

import { Ficticio } from "@/components/piezas";

const ENLACES = [
  { to: "/vuelos", texto: "Panel de vuelos", icono: ClipboardList, soloAdmin: false },
  { to: "/llegadas", texto: "Llegadas", icono: PlaneLanding, soloAdmin: false },
  { to: "/salidas", texto: "Salidas", icono: PlaneTakeoff, soloAdmin: false },
  { to: "/admin", texto: "Administración", icono: Settings, soloAdmin: true },
] as const;

export function EtiquetaProyecto() {
  return (
    <span className="inline-flex rounded-full bg-secondary px-3 py-1 text-xs font-medium text-muted-foreground">
      {ETIQUETA_PROYECTO}
    </span>
  );
}

/** Marco de la aplicación: navegación lateral, encabezado con el rótulo del proyecto y selector de rol. */
export function Marco({ children }: { children: ReactNode }) {
  const { fase, usuario, rol, simulada, cambiarRolSimulado, cerrarSesion, tocar } = useSesion();
  const { pathname } = useLocation();

  if (fase === "comprobando" || fase === "sin-comprobar") return <ComprobarSesion />;
  if (pathname === "/") return <>{children}</>;
  if (!usuario) return <Navigate to="/" />;

  const enlaces = ENLACES.filter((e) => !e.soloAdmin || rol === "Administrador");

  return (
    <div
      className="flex min-h-screen flex-col bg-background lg:flex-row"
      onPointerDown={tocar}
      onKeyDown={tocar}
    >
      <aside className="bg-sidebar text-sidebar-foreground lg:sticky lg:top-0 lg:h-screen lg:w-60 lg:shrink-0">
        <div className="flex items-center gap-2 px-4 py-4">
          <PlaneTakeoff className="size-5 shrink-0 text-sidebar-primary" aria-hidden />
          <div className="min-w-0">
            <p className="text-sm font-semibold leading-tight">Simulador de Gestión de Vuelos</p>
            <p className="font-mono text-xs text-sidebar-foreground/70">SCTB · Tobalaba</p>
          </div>
        </div>
        <nav
          aria-label="Principal"
          className="flex gap-1 overflow-x-auto px-2 pb-2 lg:flex-col lg:pb-0"
        >
          {enlaces.map((e) => (
            <Link
              key={e.to}
              to={e.to}
              className="flex shrink-0 items-center gap-2 rounded-md px-3 py-2 text-sm text-sidebar-foreground/85 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
              activeProps={{
                className: "bg-sidebar-accent font-semibold text-sidebar-accent-foreground",
              }}
            >
              <e.icono className="size-4 shrink-0" aria-hidden />
              {e.texto}
            </Link>
          ))}
        </nav>
      </aside>

      <div className="min-w-0 flex-1">
        <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b bg-card px-4 py-3 lg:px-8">
          <EtiquetaProyecto />
          <div className="ml-auto flex flex-wrap items-center gap-3">
            {simulada ? (
              <div
                role="group"
                aria-label="Rol"
                className="inline-flex rounded-md bg-secondary p-0.5"
              >
                {(["Administrador", "Consulta"] as Rol[]).map((r) => (
                  <button
                    key={r}
                    type="button"
                    aria-pressed={rol === r}
                    onClick={() => cambiarRolSimulado(r)}
                    className={cn(
                      "rounded px-3 py-1.5 text-sm",
                      rol === r
                        ? "bg-card font-semibold text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {r}
                  </button>
                ))}
              </div>
            ) : null}
            <span className="flex items-center gap-2 text-sm text-muted-foreground">
              <span className="font-mono">{usuario.username}</span>
              <Ficticio />
            </span>
            <Button variant="ghost" size="sm" onClick={cerrarSesion}>
              <LogOut className="size-4" aria-hidden />
              Cerrar sesión
            </Button>
          </div>
        </header>
        <main className="mx-auto w-full max-w-[1500px] px-4 py-6 lg:px-8">{children}</main>
      </div>
    </div>
  );
}
