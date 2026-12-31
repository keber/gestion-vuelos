import { Link } from "@tanstack/react-router";

import { Codigo, EstadoChip } from "@/components/piezas";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Horario } from "@/features/vuelos/Horario";
import {
  type Estado,
  type Extremo,
  modeloTexto,
  TRANSICIONES,
  type Vuelo,
} from "@/features/vuelos/vuelo";

const COLUMNAS = [
  "Identificador",
  "Aerolínea",
  "Origen",
  "Destino",
  "Salida",
  "Llegada",
  "Estado",
  "Modelo",
];

/** Tabla de vuelos en el orden recibido. Con `vuelos` en `null` muestra que está cargando. */
export function TablaVuelos({
  nombre,
  vuelos,
  vacio,
  alElegirAccion,
}: {
  /** Nombre de la tabla para lectores de pantalla. */
  nombre: string;
  vuelos: Vuelo[] | null;
  /** Contenido cuando no hay vuelos. */
  vacio: React.ReactNode;
  /** Agrega la columna Acciones, con retrasar y cancelar. */
  alElegirAccion?: ((vuelo: Vuelo, estado: Estado) => void) | undefined;
}) {
  const columnas = COLUMNAS.length + (alElegirAccion ? 1 : 0);

  return (
    <Table
      aria-label={nombre}
      className="[&_th]:py-2 [&_tr>*:first-child]:pl-3 [&_tr>*:last-child]:pr-3"
    >
      <TableHeader>
        <TableRow>
          {COLUMNAS.map((c) => (
            <TableHead key={c}>{c}</TableHead>
          ))}
          {alElegirAccion ? <TableHead>Acciones</TableHead> : null}
        </TableRow>
      </TableHeader>
      <TableBody>
        {!vuelos ? (
          [0, 1, 2, 3].map((i) => (
            <TableRow key={i}>
              <TableCell colSpan={columnas}>
                <Skeleton className="h-9 w-full" />
              </TableCell>
            </TableRow>
          ))
        ) : vuelos.length === 0 ? (
          <TableRow>
            <TableCell colSpan={columnas} className="py-10 text-center">
              {vacio}
            </TableCell>
          </TableRow>
        ) : (
          vuelos.map((v) => (
            <TableRow key={v.operation_id}>
              <TableCell className="whitespace-nowrap">
                <Link
                  to="/vuelo/$id"
                  params={{ id: v.operation_id }}
                  className="font-mono font-semibold text-primary underline-offset-4 hover:underline"
                >
                  {v.operation_id}
                </Link>
              </TableCell>
              <TableCell>{v.airline.name}</TableCell>
              <TableCell>
                <Aerodromo extremo={v.origin} />
              </TableCell>
              <TableCell>
                <Aerodromo extremo={v.destination} />
              </TableCell>
              <TableCell>
                <Horario iso={v.departure_utc} extremo={v.origin} />
              </TableCell>
              <TableCell>
                <Horario iso={v.arrival_utc} extremo={v.destination} />
              </TableCell>
              <TableCell>
                <EstadoChip estado={v.status} />
              </TableCell>
              <TableCell>{modeloTexto(v)}</TableCell>
              {alElegirAccion ? (
                <TableCell>
                  <Acciones vuelo={v} alElegir={(estado) => alElegirAccion(v, estado)} />
                </TableCell>
              ) : null}
            </TableRow>
          ))
        )}
      </TableBody>
    </Table>
  );
}

function Aerodromo({ extremo }: { extremo: Extremo }) {
  return (
    <>
      <Codigo className="block font-semibold">{extremo.code}</Codigo>
      <span className="block text-xs text-muted-foreground">{extremo.name}</span>
    </>
  );
}

function Acciones({ vuelo, alElegir }: { vuelo: Vuelo; alElegir: (estado: Estado) => void }) {
  const posibles = TRANSICIONES[vuelo.status];
  if (!posibles.includes("Retrasado") && !posibles.includes("Cancelado"))
    return <span className="text-muted-foreground">—</span>;
  return (
    <div className="flex flex-col gap-1">
      {posibles.includes("Retrasado") ? (
        <Button
          size="sm"
          variant="outline"
          aria-label={`Retrasar ${vuelo.operation_id}`}
          onClick={() => alElegir("Retrasado")}
        >
          Retrasar
        </Button>
      ) : null}
      {posibles.includes("Cancelado") ? (
        <Button
          size="sm"
          variant="outline"
          className="text-destructive hover:text-destructive"
          aria-label={`Cancelar ${vuelo.operation_id}`}
          onClick={() => alElegir("Cancelado")}
        >
          Cancelar
        </Button>
      ) : null}
    </div>
  );
}
