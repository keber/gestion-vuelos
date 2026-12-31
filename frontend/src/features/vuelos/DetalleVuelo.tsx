import { Link } from "@tanstack/react-router";
import { ArrowLeft, Pencil } from "lucide-react";
import { type ReactNode, useRef, useState } from "react";

import { ErrorCarga } from "@/components/ErrorCarga";
import { Codigo, EstadoChip, Ficticio, VERBO } from "@/components/piezas";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useSesion } from "@/features/acceso/sesion";
import { obtenerVuelo } from "@/features/vuelos/api-vuelos";
import { Horario } from "@/features/vuelos/Horario";
import { MotivoDialogo } from "@/features/vuelos/MotivoDialogo";
import {
  esFinal,
  type Estado,
  type Extremo,
  modeloTexto,
  requiereMotivo,
  TRANSICIONES,
  type Vuelo,
} from "@/features/vuelos/vuelo";
import { VueloDialogo } from "@/features/vuelos/VueloDialogo";
import { ErrorApi } from "@/lib/api";
import { useCarga } from "@/lib/useCarga";

export function DetalleVuelo({ id }: { id: string }) {
  const { datos: vuelo, error, reintentar } = useCarga(id, (senal) => obtenerVuelo(id, senal));

  const seccion = useRef<HTMLElement>(null);

  return (
    <section
      ref={seccion}
      tabIndex={-1}
      aria-label={`Vuelo ${vuelo?.operation_id ?? id}`}
      className="outline-hidden"
    >
      <Link
        to="/vuelos"
        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden />
        Panel de vuelos
      </Link>
      {vuelo ? (
        <Ficha vuelo={vuelo} />
      ) : error instanceof ErrorApi && (error.estado === 404 || error.estado === 400) ? (
        <div className="py-16 text-center">
          <div role="alert">
            <h1 className="text-xl font-semibold break-words">No encontramos el vuelo {id}</h1>
            {error.errors.map(({ field, message }) => (
              <p key={field} className="mt-2 text-sm text-muted-foreground">
                {field === "operation_id" ? "Identificador" : field}: {message}
              </p>
            ))}
          </div>
          <Button asChild className="mt-6">
            <Link to="/vuelos">Volver al panel de vuelos</Link>
          </Button>
        </div>
      ) : error ? (
        <ErrorCarga
          titulo="No pudimos cargar el vuelo"
          error={error}
          alReintentar={() => {
            reintentar();
            // El botón desaparece al cargar: el foco pasa a la sección, que sigue en pantalla.
            seccion.current?.focus();
          }}
        />
      ) : (
        <div className="mt-3">
          <p role="status" className="text-sm text-muted-foreground">
            Cargando vuelo…
          </p>
          <Skeleton className="mt-3 h-64 w-full" />
        </div>
      )}
    </section>
  );
}

function Aerodromo({ extremo }: { extremo: Extremo }) {
  return (
    <>
      <Codigo className="font-semibold">{extremo.code}</Codigo> {extremo.name}
    </>
  );
}

function Ficha({ vuelo }: { vuelo: Vuelo }) {
  const { rol } = useSesion();
  const [pendiente, setPendiente] = useState<Estado | null>(null);
  const [editando, setEditando] = useState(false);
  const admin = rol === "Administrador";

  const datos: [string, ReactNode][] = [
    [
      "Aerolínea",
      <span key="aerolinea" className="flex flex-wrap items-center gap-2">
        <Codigo className="font-semibold">{vuelo.airline.code}</Codigo>
        {vuelo.airline.name}
        <Ficticio />
      </span>,
    ],
    ["Origen", <Aerodromo key="origen" extremo={vuelo.origin} />],
    ["Destino", <Aerodromo key="destino" extremo={vuelo.destination} />],
    ["Salida", <Horario key="salida" iso={vuelo.departure_utc} extremo={vuelo.origin} />],
    ["Llegada", <Horario key="llegada" iso={vuelo.arrival_utc} extremo={vuelo.destination} />],
    ["Modelo", modeloTexto(vuelo)],
  ];

  return (
    <>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <h1 className="font-mono text-3xl font-bold tracking-tight">{vuelo.operation_id}</h1>
        <EstadoChip estado={vuelo.status} />
        {admin ? (
          <Button variant="outline" size="sm" className="ml-auto" onClick={() => setEditando(true)}>
            <Pencil className="size-4" aria-hidden />
            Editar vuelo
          </Button>
        ) : null}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <dl className="rounded-lg border bg-card px-4">
          {datos.map(([k, valor]) => (
            <div
              key={k}
              className="grid grid-cols-[6rem_minmax(0,1fr)] gap-3 border-b py-3 text-sm last:border-b-0"
            >
              <dt className="text-muted-foreground">{k}</dt>
              <dd>{valor}</dd>
            </div>
          ))}
        </dl>

        <div className="rounded-lg border bg-card p-4">
          <h2 className="font-semibold">Cambiar estado</h2>
          {!admin ? (
            <p className="mt-2 text-sm text-muted-foreground">
              Tu perfil es Consulta: puedes ver el vuelo, pero no cambiar su estado.
            </p>
          ) : esFinal(vuelo.status) ? (
            <p className="mt-2 text-sm text-muted-foreground">
              {vuelo.status} es un estado final: no admite más cambios.
            </p>
          ) : (
            <div className="mt-3 flex flex-col gap-2">
              {TRANSICIONES[vuelo.status].map((e) => (
                // Sin motivo que pedir, este botón confirmaría el cambio: queda deshabilitado.
                <Button
                  key={e}
                  variant={e === "Cancelado" ? "ghost" : "secondary"}
                  disabled={!requiereMotivo(e)}
                  onClick={() => setPendiente(e)}
                >
                  {VERBO[e]}
                </Button>
              ))}
              <p className="mt-1 text-xs text-muted-foreground">
                Guardar un cambio de estado aún no está disponible.
              </p>
            </div>
          )}
        </div>
      </div>

      {pendiente ? (
        <MotivoDialogo vuelo={vuelo} estado={pendiente} alCerrar={() => setPendiente(null)} />
      ) : null}
      {editando ? <VueloDialogo vuelo={vuelo} alCerrar={() => setEditando(false)} /> : null}
    </>
  );
}
