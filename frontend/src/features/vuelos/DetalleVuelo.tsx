import { Link } from "@tanstack/react-router";
import { ArrowLeft, Pencil } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { MotivoDialogo } from "@/features/vuelos/MotivoDialogo";
import { Codigo, EstadoChip, Ficticio, VERBO } from "@/components/piezas";
import { VueloDialogo } from "@/features/vuelos/VueloDialogo";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  AERODROMOS,
  AEROLINEAS,
  CODIGO_DESTINO_PENDIENTE,
  extremo,
} from "@/features/catalogos/catalogos";
import { esFinal, type Estado, requiereMotivo, TRANSICIONES } from "@/features/vuelos/vuelo";
import { ETIQUETA_HORA } from "@/lib/etiquetas";
import { fechaHoraCorta } from "@/lib/fechas";
import { useSim } from "@/app/store";
import { useSesion } from "@/features/acceso/sesion";

function Aerodromo({ codigo }: { codigo: string }) {
  return (
    <span className="flex flex-wrap items-center gap-2">
      <Codigo className="font-semibold">{codigo}</Codigo>
      {AERODROMOS.find((a) => a.codigo === codigo)?.nombre}
      <Ficticio />
    </span>
  );
}

function Otro({ clave }: { clave: string }) {
  const e = extremo(clave);
  if (e.codigo) return <Aerodromo codigo={e.codigo} />;
  return (
    <span className="flex flex-wrap items-center gap-x-2">
      <span className="font-medium">{e.nombre}</span>
      {e.lugar ? <span className="text-muted-foreground">— {e.lugar}</span> : null}
      <span className="text-xs text-muted-foreground">{CODIGO_DESTINO_PENDIENTE}</span>
    </span>
  );
}

export function DetalleVuelo({ id }: { id: string }) {
  const sim = useSim();
  const { rol } = useSesion();
  const [pendiente, setPendiente] = useState<Estado | null>(null);
  const [editando, setEditando] = useState(false);
  const v = sim.vuelos.find((x) => x.id === id);

  if (!v) {
    return (
      <div className="py-16 text-center">
        <p>Este vuelo no está en el listado.</p>
        <Button asChild className="mt-4">
          <Link to="/vuelos">Volver al panel de vuelos</Link>
        </Button>
      </div>
    );
  }

  const admin = rol === "Administrador";
  const aplicar = (estado: Estado, m?: string) => {
    sim.cambiar(v.id, estado, m);
    setPendiente(null);
    toast(`${v.numero} pasó a ${estado}`);
  };
  const elegir = (estado: Estado) => {
    if (requiereMotivo(estado)) setPendiente(estado);
    else aplicar(estado);
  };
  const datos: [string, React.ReactNode][] = [
    ["Tipo", v.tipo],
    [v.tipo === "Llegada" ? "Llega a" : "Sale de", <Aerodromo key="a" codigo={v.aerodromo} />],
    [v.tipo === "Llegada" ? "Origen" : "Destino", <Otro key="b" clave={v.otro} />],
    [
      "Aerolínea",
      <span key="c" className="flex flex-wrap items-center gap-2">
        <Codigo className="font-semibold">{v.aerolinea}</Codigo>
        {AEROLINEAS.find((a) => a.codigo === v.aerolinea)?.nombre}
        <Ficticio />
      </span>,
    ],
    ["Aeronave", v.aeronave],
  ];

  return (
    <section>
      <Link
        to="/vuelos"
        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden />
        Panel de vuelos
      </Link>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <h1 className="font-mono text-3xl font-bold tracking-tight">{v.numero}</h1>
        <EstadoChip estado={v.estado} />
        {admin ? (
          <Button variant="outline" size="sm" className="ml-auto" onClick={() => setEditando(true)}>
            <Pencil className="size-4" aria-hidden />
            Editar vuelo
          </Button>
        ) : null}
      </div>
      <p className="mt-1 flex flex-wrap items-baseline gap-2">
        <Codigo className="text-xl font-semibold">{fechaHoraCorta(v.fechaHora)}</Codigo>
        <span className="text-sm text-muted-foreground">{ETIQUETA_HORA}</span>
      </p>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <dl className="rounded-lg border bg-card px-4">
          {datos.map(([k, valor]) => (
            <div
              key={k}
              className="grid grid-cols-[8rem_minmax(0,1fr)] gap-3 border-b py-3 text-sm last:border-b-0"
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
              Perfil Consulta: solo lectura. No puede cambiar el estado del vuelo.
            </p>
          ) : esFinal(v.estado) ? (
            <p className="mt-2 text-sm text-muted-foreground">
              {v.estado} es un estado final: no admite más cambios.
            </p>
          ) : (
            <div className="mt-3 flex flex-col gap-2">
              {TRANSICIONES[v.estado].map((e, i) => (
                <Button
                  key={e}
                  variant={e === "Cancelado" ? "ghost" : i === 0 ? "default" : "secondary"}
                  onClick={() => elegir(e)}
                >
                  {VERBO[e]}
                </Button>
              ))}
              <p className="mt-1 text-xs text-muted-foreground">
                Solo se muestran los cambios válidos desde {v.estado}.
              </p>
            </div>
          )}
        </div>
      </div>

      <h2 className="mt-8 font-semibold">Historial de cambios de estado</h2>
      <div className="mt-3 overflow-x-auto rounded-lg border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Fecha y hora</TableHead>
              <TableHead>Estado</TableHead>
              <TableHead>Usuario (ficticio)</TableHead>
              <TableHead>Motivo</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {[...v.historial].reverse().map((c, i) => (
              <TableRow key={`${c.fechaHora}-${i}`}>
                <TableCell>
                  <Codigo>{fechaHoraCorta(c.fechaHora)}</Codigo>
                </TableCell>
                <TableCell>
                  <EstadoChip estado={c.estado} />
                </TableCell>
                <TableCell>
                  <Codigo>{c.usuario}</Codigo>
                </TableCell>
                <TableCell>{c.motivo ?? "—"}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {pendiente ? (
        <MotivoDialogo vuelo={v} estado={pendiente} alCerrar={() => setPendiente(null)} />
      ) : null}
      {editando ? <VueloDialogo vuelo={v} abierto alCerrar={() => setEditando(false)} /> : null}
    </section>
  );
}
