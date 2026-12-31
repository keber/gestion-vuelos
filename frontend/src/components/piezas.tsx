import type { ReactNode } from "react";

import { cn } from "@/lib/utils";
import type { Estado } from "@/features/vuelos/vuelo";

const CLASES: Record<Estado, string> = {
  Programado: "bg-estado-programado text-estado-programado-fg",
  "En Horario": "bg-estado-en-horario text-estado-en-horario-fg",
  Retrasado: "bg-estado-retrasado text-estado-retrasado-fg",
  Cancelado: "bg-estado-cancelado text-estado-cancelado-fg",
  Aterrizado: "bg-estado-aterrizado text-estado-aterrizado-fg",
};

export function EstadoChip({ estado }: { estado: Estado }) {
  return (
    <span
      className={cn(
        "inline-flex whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold",
        CLASES[estado],
      )}
    >
      {estado}
    </span>
  );
}

/** Rótulo para todo dato inventado: aeródromos, aerolíneas, usuarios. */
export function Ficticio() {
  return (
    <span className="inline-flex rounded border border-muted-foreground/50 px-1.5 text-[10px] font-semibold tracking-wide text-muted-foreground">
      FICTICIO
    </span>
  );
}

export function Codigo({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={cn("font-mono tabular-nums", className)}>{children}</span>;
}

export const VERBO: Record<Estado, string> = {
  Programado: "Programar",
  "En Horario": "Marcar En Horario",
  Retrasado: "Retrasar",
  Cancelado: "Cancelar vuelo",
  Aterrizado: "Marcar Aterrizado",
};
