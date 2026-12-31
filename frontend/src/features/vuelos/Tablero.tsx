import { Plus } from "lucide-react";
import { useRef, useState } from "react";

import { ErrorCarga } from "@/components/ErrorCarga";
import { Button } from "@/components/ui/button";
import { useSesion } from "@/features/acceso/sesion";
import { listarVuelos } from "@/features/vuelos/api-vuelos";
import { BarraFiltros } from "@/features/vuelos/BarraFiltros";
import {
  armarConsulta,
  type Direccion,
  type Filtros,
  idErrorFiltro,
  type NombreFiltro,
  NOMBRES_FILTRO,
} from "@/features/vuelos/filtros";
import { MotivoDialogo } from "@/features/vuelos/MotivoDialogo";
import { TablaVuelos } from "@/features/vuelos/TablaVuelos";
import type { Estado, Vuelo } from "@/features/vuelos/vuelo";
import { VueloDialogo } from "@/features/vuelos/VueloDialogo";
import { ErrorApi } from "@/lib/api";
import { useCarga } from "@/lib/useCarga";

const AERODROMO_PRINCIPAL = "SCTB";

/** El tablero: la misma tabla para el panel general, las llegadas y las salidas. */
export function Tablero({
  titulo,
  direccion,
  filtros: deLaDireccion,
  alFiltrar,
}: {
  titulo: string;
  direccion?: Direccion;
  filtros: Filtros;
  /** Recibe cómo obtener los filtros nuevos desde los vigentes, para no perder cambios seguidos. */
  alFiltrar: (siguientes: (vigentes: Filtros) => Filtros) => void;
}) {
  const { rol } = useSesion();
  const [nuevo, setNuevo] = useState(false);
  const [accion, setAccion] = useState<{ vuelo: Vuelo; estado: Estado } | null>(null);

  const filtros = direccion
    ? { ...deLaDireccion, airport: deLaDireccion.airport ?? AERODROMO_PRINCIPAL }
    : deLaDireccion;
  const consulta = armarConsulta(filtros, direccion);
  const { datos, error, cargando, reintentar } = useCarga(consulta, (senal) =>
    listarVuelos(consulta, senal),
  );

  const estado = useRef<HTMLParagraphElement>(null);

  const admin = rol === "Administrador";
  const rechazados = error instanceof ErrorApi && error.estado === 400 ? error.errors : [];

  return (
    <section>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight">{titulo}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Horarios en UTC y en la hora local de cada aeródromo. La fecha filtra por el día de
            salida en Chile.
          </p>
        </div>
        {admin ? (
          <Button onClick={() => setNuevo(true)}>
            <Plus className="size-4" aria-hidden />
            Nuevo vuelo
          </Button>
        ) : null}
      </div>

      <BarraFiltros
        filtros={filtros}
        exigeAerodromo={direccion !== undefined}
        conError={rechazados.map((e) => e.field)}
        alCambiar={(nombre, valor) => alFiltrar((vigentes) => ({ ...vigentes, [nombre]: valor }))}
        alLimpiar={() => alFiltrar(() => ({}))}
      />

      <p
        ref={estado}
        role="status"
        tabIndex={-1}
        className="mt-5 text-sm text-muted-foreground outline-hidden"
      >
        {cargando
          ? "Cargando vuelos…"
          : datos
            ? `${datos.total} ${datos.total === 1 ? "vuelo" : "vuelos"}`
            : null}
      </p>
      <div className="mt-2 rounded-lg border bg-card">
        {rechazados.length > 0 ? (
          <div role="alert" className="px-4 py-10 text-center">
            <p className="font-semibold">{error?.message}</p>
            <ul className="mt-1 text-sm break-words text-muted-foreground">
              {rechazados.map(({ field, message }) => (
                <li key={field} id={idErrorFiltro(field)}>
                  {field in NOMBRES_FILTRO
                    ? `${NOMBRES_FILTRO[field as NombreFiltro]} «${filtros[field as NombreFiltro]}»`
                    : field}
                  : {message}
                </li>
              ))}
            </ul>
          </div>
        ) : error ? (
          <ErrorCarga
            titulo="No pudimos cargar los vuelos"
            error={error}
            alReintentar={() => {
              reintentar();
              // El botón desaparece al cargar: el foco pasa a donde se anuncia el resultado.
              estado.current?.focus();
            }}
          />
        ) : (
          <TablaVuelos
            nombre={titulo}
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
