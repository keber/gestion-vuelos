import { Plus } from "lucide-react";
import { useState } from "react";

import { ErrorCarga } from "@/components/ErrorCarga";
import { Button } from "@/components/ui/button";
import { useSesion } from "@/features/acceso/sesion";
import { listarVuelos } from "@/features/vuelos/api-vuelos";
import { MotivoDialogo } from "@/features/vuelos/MotivoDialogo";
import { TablaVuelos } from "@/features/vuelos/TablaVuelos";
import type { Estado, Vuelo } from "@/features/vuelos/vuelo";
import { VueloDialogo } from "@/features/vuelos/VueloDialogo";
import { useCarga } from "@/lib/useCarga";

export type Direccion = "llegada" | "salida";

/** El tablero: la misma tabla para el panel general, las llegadas y las salidas. */
export function Tablero({ titulo, direccion }: { titulo: string; direccion?: Direccion }) {
  const { usuario, rol } = useSesion();
  const [nuevo, setNuevo] = useState(false);
  const [accion, setAccion] = useState<{ vuelo: Vuelo; estado: Estado } | null>(null);

  const consulta = direccion ? `?airport=SCTB&direction=${direccion}` : "";
  // Al cerrar la sesión, esta pantalla sigue montada un instante: sin usuario no consulta.
  const { datos, error, cargando, reintentar } = useCarga(usuario && consulta, (senal) =>
    listarVuelos(consulta, senal),
  );

  const admin = rol === "Administrador";

  return (
    <section>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight">{titulo}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Horarios en UTC y en la hora local de cada aeródromo.
          </p>
        </div>
        {admin ? (
          <Button onClick={() => setNuevo(true)}>
            <Plus className="size-4" aria-hidden />
            Nuevo vuelo
          </Button>
        ) : null}
      </div>

      <p role="status" className="mt-5 text-sm text-muted-foreground">
        {cargando
          ? "Cargando vuelos…"
          : datos
            ? `${datos.total} ${datos.total === 1 ? "vuelo" : "vuelos"}`
            : null}
      </p>
      <div className="mt-2 rounded-lg border bg-card">
        {error ? (
          <ErrorCarga
            titulo="No pudimos cargar los vuelos"
            error={error}
            alReintentar={reintentar}
          />
        ) : (
          <TablaVuelos
            vuelos={datos?.items ?? null}
            vacio={datos?.message}
            // Retrasar y cancelar desde el listado: solo en Llegadas y Salidas.
            alElegirAccion={
              admin && direccion ? (vuelo, estado) => setAccion({ vuelo, estado }) : undefined
            }
          />
        )}
      </div>
      <p className="mt-3 text-xs text-muted-foreground">
        Vuelos, aerolíneas y horarios son ficticios. Elige un identificador para ver el detalle.
      </p>
      {nuevo ? <VueloDialogo alCerrar={() => setNuevo(false)} /> : null}
      {accion ? (
        <MotivoDialogo
          vuelo={accion.vuelo}
          estado={accion.estado}
          alCerrar={() => setAccion(null)}
        />
      ) : null}
    </section>
  );
}
