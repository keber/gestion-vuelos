import { Link } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { aerodromoTexto, AEROLINEAS, extremo } from "@/features/catalogos/catalogos";
import { type Estado, ESTADOS, type Tipo, TRANSICIONES, type Vuelo } from "@/features/vuelos/vuelo";
import { ETIQUETA_HORA } from "@/lib/etiquetas";
import { fechaHoraCorta, mismoDia } from "@/lib/fechas";
import { useSim } from "@/app/store";
import { useSesion } from "@/features/acceso/sesion";

import { aFecha, Codigo, EstadoChip, hoyTexto } from "@/components/piezas";
import { MotivoDialogo } from "./MotivoDialogo";
import { VueloDialogo } from "./VueloDialogo";

export interface Filtros {
  ad?: string;
  fecha?: string;
  estado?: string;
}

/** Lee los filtros de la dirección; ignora lo que no sea texto. */
export function leerFiltros(s: Record<string, unknown>): Filtros {
  const f: Filtros = {};
  const ad = s["ad"];
  const fecha = s["fecha"];
  const estado = s["estado"];
  if (typeof ad === "string") f.ad = ad;
  if (typeof fecha === "string") f.fecha = fecha;
  if (typeof estado === "string") f.estado = estado;
  return f;
}

/** El tablero: la misma tabla para el panel general, las llegadas y las salidas. */
export function Tablero({
  titulo,
  tipo,
  filtros,
  alFiltrar,
}: {
  titulo: string;
  tipo?: Tipo;
  filtros: Filtros;
  alFiltrar: (f: Filtros) => void;
}) {
  const { vuelos } = useSim();
  const { rol } = useSesion();
  const [nuevo, setNuevo] = useState(false);
  const [accion, setAccion] = useState<{ vuelo: Vuelo; estado: Estado } | null>(null);
  const [cargando, setCargando] = useState(true);
  const [segundos, setSegundos] = useState<number | null>(null);

  const ad = filtros.ad === "SCTB" || filtros.ad === "SCLC" ? filtros.ad : "Todos";
  const fecha =
    filtros.fecha && /^\d{4}-\d{2}-\d{2}$/.test(filtros.fecha) ? filtros.fecha : hoyTexto();
  const estado = ESTADOS.find((e) => e === filtros.estado) ?? "Todos";

  const cambiar = (c: { ad?: string; fecha?: string; estado?: string }) => {
    const n = { ad, fecha, estado, ...c };
    const f: Filtros = {};
    if (n.ad !== "Todos") f.ad = n.ad;
    if (n.fecha !== hoyTexto()) f.fecha = n.fecha;
    if (n.estado !== "Todos") f.estado = n.estado;
    alFiltrar(f);
  };

  const clave = `${ad}|${fecha}|${estado}`;
  useEffect(() => {
    setCargando(true);
    const t0 = performance.now();
    const id = setTimeout(() => {
      setSegundos((performance.now() - t0) / 1000);
      setCargando(false);
    }, 350);
    return () => clearTimeout(id);
  }, [clave]);

  const lista = useMemo(() => {
    const dia = aFecha(fecha);
    return vuelos
      .filter(
        (v) =>
          (!tipo || v.tipo === tipo) &&
          (ad === "Todos" || v.aerodromo === ad) &&
          (estado === "Todos" || v.estado === estado) &&
          mismoDia(v.fechaHora, dia),
      )
      .sort((a, b) => a.fechaHora.localeCompare(b.fechaHora));
  }, [vuelos, tipo, ad, estado, fecha]);

  // Retrasar y cancelar desde el listado: solo en Llegadas y Salidas, y solo para el Administrador.
  const conAcciones = Boolean(tipo) && rol === "Administrador";
  const columnas = (tipo ? 7 : 8) + (conAcciones ? 1 : 0);

  return (
    <section>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight">{titulo}</h1>
          <p className="mt-1 text-sm text-muted-foreground">Fechas y horas en {ETIQUETA_HORA}</p>
        </div>
        {rol === "Administrador" ? (
          <Button onClick={() => setNuevo(true)}>
            <Plus className="size-4" aria-hidden />
            Nuevo vuelo
          </Button>
        ) : null}
      </div>

      <div className="mt-5 flex flex-wrap items-end gap-4">
        <div className="grid gap-1.5">
          <Label>Aeródromo</Label>
          <Select value={ad} onValueChange={(v) => cambiar({ ad: v })}>
            <SelectTrigger aria-label="Aeródromo" className="w-60 bg-card">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="Todos">Todos</SelectItem>
              <SelectItem value="SCTB">SCTB · Tobalaba (ficticio)</SelectItem>
              <SelectItem value="SCLC">SCLC · Vitacura (ficticio)</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="fecha">Fecha</Label>
          <Input
            id="fecha"
            type="date"
            className="w-44 bg-card"
            value={fecha}
            onChange={(e) => e.target.value && cambiar({ fecha: e.target.value })}
          />
        </div>
        <div className="grid gap-1.5">
          <Label>Estado</Label>
          <Select value={estado} onValueChange={(v) => cambiar({ estado: v })}>
            <SelectTrigger aria-label="Estado" className="w-44 bg-card">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="Todos">Todos</SelectItem>
              {ESTADOS.map((e) => (
                <SelectItem key={e} value={e}>
                  {e}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {rol === "Consulta" && !cargando && segundos !== null ? (
          <p className="pb-2 text-sm text-muted-foreground">
            Consulta simulada mostrada en {segundos.toFixed(2).replace(".", ",")} s (límite: 3 s)
          </p>
        ) : null}
      </div>

      <div className="mt-4 overflow-x-auto rounded-lg border bg-card">
        <Table className="[&_th]:py-2 [&_tr>*:first-child]:pl-4 [&_tr>*:last-child]:pr-4 xl:[&_td]:px-3 xl:[&_th]:whitespace-nowrap xl:[&_th]:px-3">
          <TableHeader>
            <TableRow>
              <TableHead>Fecha y hora</TableHead>
              <TableHead>N.º de vuelo</TableHead>
              {tipo ? null : <TableHead className="hidden xl:table-cell">Tipo</TableHead>}
              <TableHead>
                {tipo === "Llegada" ? "Llega a" : tipo === "Salida" ? "Sale de" : "Aeródromo"}
              </TableHead>
              <TableHead>
                {tipo === "Llegada" ? "Origen" : tipo === "Salida" ? "Destino" : "Origen / destino"}
              </TableHead>
              <TableHead>
                Aerolínea<span className="xl:hidden"> / aeronave</span>
              </TableHead>
              <TableHead className="hidden xl:table-cell">Aeronave</TableHead>
              <TableHead>Estado</TableHead>
              {conAcciones ? <TableHead className="text-right">Acciones</TableHead> : null}
            </TableRow>
          </TableHeader>
          <TableBody>
            {cargando ? (
              [0, 1, 2, 3].map((i) => (
                <TableRow key={i}>
                  <TableCell colSpan={columnas}>
                    <Skeleton className="h-5 w-full" />
                  </TableCell>
                </TableRow>
              ))
            ) : lista.length === 0 ? (
              <TableRow>
                <TableCell colSpan={columnas} className="py-10 text-center">
                  <p>No hay vuelos con estos filtros.</p>
                  <Button variant="link" onClick={() => alFiltrar({})}>
                    Ver todos los de hoy
                  </Button>
                </TableCell>
              </TableRow>
            ) : (
              lista.map((v) => (
                <TableRow key={v.id}>
                  <TableCell className="whitespace-nowrap">
                    <Codigo className="font-semibold">{fechaHoraCorta(v.fechaHora)}</Codigo>
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    <Link
                      to="/vuelo/$id"
                      params={{ id: v.id }}
                      className="font-mono font-semibold text-primary underline-offset-4 hover:underline"
                    >
                      {v.numero}
                    </Link>
                    {tipo ? null : (
                      <span className="block text-xs text-muted-foreground xl:hidden">
                        {v.tipo}
                      </span>
                    )}
                  </TableCell>
                  {tipo ? null : <TableCell className="hidden xl:table-cell">{v.tipo}</TableCell>}
                  <TableCell>{aerodromoTexto(v.aerodromo)}</TableCell>
                  <TableCell>
                    <Otro clave={v.otro} />
                  </TableCell>
                  <TableCell>
                    {AEROLINEAS.find((a) => a.codigo === v.aerolinea)?.nombre ?? v.aerolinea}
                    <span className="block text-xs text-muted-foreground xl:hidden">
                      {v.aeronave}
                    </span>
                  </TableCell>
                  <TableCell className="hidden xl:table-cell">{v.aeronave}</TableCell>
                  <TableCell>
                    <EstadoChip estado={v.estado} />
                  </TableCell>
                  {conAcciones ? (
                    <TableCell className="text-right">
                      <div className="flex flex-wrap justify-end gap-2">
                        {TRANSICIONES[v.estado].includes("Retrasado") ? (
                          <Button
                            size="sm"
                            variant="outline"
                            aria-label={`Retrasar ${v.numero}`}
                            onClick={() => setAccion({ vuelo: v, estado: "Retrasado" })}
                          >
                            Retrasar
                          </Button>
                        ) : null}
                        {TRANSICIONES[v.estado].includes("Cancelado") ? (
                          <Button
                            size="sm"
                            variant="outline"
                            className="text-destructive hover:text-destructive"
                            aria-label={`Cancelar ${v.numero}`}
                            onClick={() => setAccion({ vuelo: v, estado: "Cancelado" })}
                          >
                            Cancelar
                          </Button>
                        ) : null}
                        {TRANSICIONES[v.estado].includes("Retrasado") ||
                        TRANSICIONES[v.estado].includes("Cancelado") ? null : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </div>
                    </TableCell>
                  ) : null}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
      <p className="mt-3 text-xs text-muted-foreground">
        Todo vuelo sale de o llega a Tobalaba (SCTB) o Vitacura (SCLC). Aerolíneas, vuelos y
        horarios son ficticios. Pulse un número de vuelo para ver su detalle e historial.
      </p>
      {nuevo ? <VueloDialogo abierto alCerrar={() => setNuevo(false)} /> : null}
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

function Otro({ clave }: { clave: string }) {
  const e = extremo(clave);
  if (e.codigo) return <span>{aerodromoTexto(e.codigo)}</span>;
  return (
    <span>
      {e.nombre}
      {e.lugar ? <span className="text-muted-foreground"> — {e.lugar}</span> : null}
    </span>
  );
}
