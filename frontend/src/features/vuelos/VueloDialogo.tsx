import { useState } from "react";

import { CampoHorarioUtc } from "@/components/CampoHorarioUtc";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAerodromos, useAerolineas, useModelosAeronave } from "@/features/catalogos/useCatalogo";
import type { Vuelo } from "@/features/vuelos/vuelo";

interface Opcion {
  valor: string;
  texto: string;
}

/** Registros activos del catálogo, más el que ya tiene el vuelo aunque esté inactivo. */
const opciones = <T extends { active: boolean }>(
  datos: T[] | null,
  opcion: (registro: T) => Opcion,
  actual: string,
) =>
  (datos ?? [])
    .map((r) => ({ ...opcion(r), activo: r.active }))
    .filter((o) => o.activo || o.valor === actual);

/** Formulario para crear o editar un vuelo (solo Administrador). Todavía no guarda. */
export function VueloDialogo({ vuelo, alCerrar }: { vuelo?: Vuelo; alCerrar: () => void }) {
  const aerodromos = useAerodromos().datos;
  const aerolineas = useAerolineas().datos;
  const modelos = useModelosAeronave().datos;
  const [identificador, setIdentificador] = useState(vuelo?.operation_id ?? "");
  const [aerolinea, setAerolinea] = useState(vuelo?.airline.code ?? "");
  const [origen, setOrigen] = useState(vuelo?.origin.code ?? "");
  const [destino, setDestino] = useState(vuelo?.destination.code ?? "");
  const [salida, setSalida] = useState(vuelo?.departure_utc ?? "");
  const [llegada, setLlegada] = useState(vuelo?.arrival_utc ?? "");
  const [modelo, setModelo] = useState(String(vuelo?.aircraft_type?.id ?? ""));

  const codigoYNombre = (a: { code: string; name: string }) => ({
    valor: a.code,
    texto: `${a.code} · ${a.name}`,
  });
  const zona = (codigo: string) => aerodromos?.find((a) => a.code === codigo)?.timezone;

  return (
    <Dialog open onOpenChange={(o) => !o && alCerrar()}>
      <DialogContent aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>{vuelo ? "Editar vuelo" : "Nuevo vuelo"}</DialogTitle>
        </DialogHeader>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="grid gap-1.5">
            <Label htmlFor="identificador">Identificador</Label>
            <Input
              id="identificador"
              value={identificador}
              placeholder="AND-104"
              onChange={(e) => setIdentificador(e.target.value)}
            />
          </div>
          <Lista
            rotulo="Aerolínea"
            valor={aerolinea}
            alCambiar={setAerolinea}
            opciones={opciones(aerolineas, codigoYNombre, aerolinea)}
          />
          <Lista
            rotulo="Origen"
            valor={origen}
            alCambiar={setOrigen}
            opciones={opciones(aerodromos, codigoYNombre, origen)}
          />
          <Lista
            rotulo="Destino"
            valor={destino}
            alCambiar={setDestino}
            opciones={opciones(aerodromos, codigoYNombre, destino)}
          />
          <CampoHorarioUtc
            rotulo="Salida (UTC)"
            valor={salida}
            alCambiar={setSalida}
            zona={zona(origen)}
            codigo={origen}
          />
          <CampoHorarioUtc
            rotulo="Llegada (UTC)"
            valor={llegada}
            alCambiar={setLlegada}
            zona={zona(destino)}
            codigo={destino}
          />
          <Lista
            rotulo="Modelo"
            valor={modelo}
            alCambiar={setModelo}
            opciones={opciones(modelos, (m) => ({ valor: String(m.id), texto: m.model }), modelo)}
          />
        </div>
        <p id="aviso-guardar" className="text-sm text-muted-foreground">
          Guardar vuelos aún no está disponible.
        </p>
        <DialogFooter>
          <Button variant="outline" onClick={alCerrar}>
            Cancelar
          </Button>
          <Button disabled aria-describedby="aviso-guardar">
            {vuelo ? "Guardar cambios" : "Crear vuelo"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Lista({
  rotulo,
  valor,
  alCambiar,
  opciones,
}: {
  rotulo: string;
  valor: string;
  alCambiar: (valor: string) => void;
  opciones: Opcion[];
}) {
  return (
    <div className="grid min-w-0 grid-cols-1 gap-1.5">
      <Label>{rotulo}</Label>
      <Select value={valor} onValueChange={alCambiar}>
        <SelectTrigger aria-label={rotulo}>
          <SelectValue placeholder="Sin asignar" />
        </SelectTrigger>
        <SelectContent>
          {opciones.map((o) => (
            <SelectItem key={o.valor} value={o.valor}>
              {o.texto}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
