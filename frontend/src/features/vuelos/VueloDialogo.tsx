import { useState } from "react";
import { toast } from "sonner";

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
import {
  AERODROMOS,
  aerodromoTexto,
  AEROLINEAS,
  AERONAVES,
  type CodigoAerodromo,
  contraparte,
  extremoTexto,
  opcionesOtro,
  rutaValida,
} from "@/features/catalogos/catalogos";
import { type Tipo, type Vuelo } from "@/features/vuelos/vuelo";
import { ETIQUETA_HORA } from "@/lib/etiquetas";
import { useSim } from "@/app/store";

const dos = (n: number) => String(n).padStart(2, "0");
const local = (d: Date) =>
  `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}T${dos(d.getHours())}:${dos(d.getMinutes())}`;

/** Crear o editar un vuelo (solo Administrador). */
export function VueloDialogo({
  vuelo,
  abierto,
  alCerrar,
}: {
  vuelo?: Vuelo;
  abierto: boolean;
  alCerrar: () => void;
}) {
  const sim = useSim();
  const lineas = AEROLINEAS.filter(
    (a) => sim.aerolineasActivas[a.codigo] || a.codigo === vuelo?.aerolinea,
  );
  const naves = AERONAVES.filter(
    (a) => sim.aeronavesActivas[a.modelo] || a.modelo === vuelo?.aeronave,
  );
  const [numero, setNumero] = useState(vuelo?.numero ?? "");
  const [tipo, setTipo] = useState<Tipo>(vuelo?.tipo ?? "Salida");
  const [aerodromo, setAerodromo] = useState<CodigoAerodromo>(vuelo?.aerodromo ?? "SCTB");
  const [otro, setOtro] = useState(vuelo?.otro ?? contraparte(vuelo?.aerodromo ?? "SCTB"));
  const [aerolinea, setAerolinea] = useState(vuelo?.aerolinea ?? lineas[0]?.codigo ?? "");
  const cambiarAerodromo = (a: CodigoAerodromo) => {
    setAerodromo(a);
    if (otro === a) setOtro(contraparte(a));
  };
  const [aeronave, setAeronave] = useState(vuelo?.aeronave ?? naves[0]?.modelo ?? "");
  const [cuando, setCuando] = useState(() => local(vuelo ? new Date(vuelo.fechaHora) : new Date()));
  const [error, setError] = useState<string | null>(null);

  const guardar = () => {
    const limpio = numero.trim().toUpperCase().replace(/\s+/g, " ");
    const fecha = new Date(cuando);
    if (!limpio) return setError("Escriba el número de vuelo.");
    if (!aerolinea || !aeronave)
      return setError("Active al menos una aerolínea y una aeronave en Administración.");
    if (Number.isNaN(fecha.getTime())) return setError("Indique la fecha y la hora.");
    if (!rutaValida(aerodromo, otro))
      return setError("El origen y el destino deben ser distintos.");
    const datos = {
      numero: limpio,
      tipo,
      aerodromo,
      otro,
      aerolinea,
      aeronave,
      fechaHora: fecha.toISOString(),
    };
    if (vuelo) sim.editarVuelo(vuelo.id, datos);
    else sim.crearVuelo(datos);
    toast(vuelo ? `${limpio} actualizado` : `${limpio} creado como Programado`);
    alCerrar();
  };

  return (
    <Dialog open={abierto} onOpenChange={(o) => !o && alCerrar()}>
      <DialogContent aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>{vuelo ? "Editar vuelo" : "Nuevo vuelo"}</DialogTitle>
        </DialogHeader>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="grid gap-1.5">
            <Label htmlFor="numero">Número de vuelo</Label>
            <Input
              id="numero"
              value={numero}
              placeholder="AFA 215"
              onChange={(e) => {
                setNumero(e.target.value);
                setError(null);
              }}
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="cuando">Fecha y hora</Label>
            <Input
              id="cuando"
              type="datetime-local"
              value={cuando}
              onChange={(e) => setCuando(e.target.value)}
            />
          </div>
          <div className="grid gap-1.5">
            <Label>Tipo</Label>
            <Select value={tipo} onValueChange={(v) => setTipo(v as Tipo)}>
              <SelectTrigger aria-label="Tipo">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="Salida">Salida</SelectItem>
                <SelectItem value="Llegada">Llegada</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-1.5">
            <Label>{tipo === "Salida" ? "Sale de" : "Llega a"}</Label>
            <Select value={aerodromo} onValueChange={(v) => cambiarAerodromo(v as CodigoAerodromo)}>
              <SelectTrigger aria-label="Aeródromo">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {AERODROMOS.map((a) => (
                  <SelectItem key={a.codigo} value={a.codigo}>
                    {aerodromoTexto(a.codigo)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-1.5 sm:col-span-2">
            <Label>{tipo === "Salida" ? "Destino" : "Origen"}</Label>
            <Select value={otro} onValueChange={setOtro}>
              <SelectTrigger aria-label={tipo === "Salida" ? "Destino" : "Origen"}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {opcionesOtro(aerodromo).map((o) => (
                  <SelectItem key={o.clave} value={o.clave}>
                    {extremoTexto(o.clave)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-1.5">
            <Label>Aerolínea</Label>
            <Select value={aerolinea} onValueChange={setAerolinea}>
              <SelectTrigger aria-label="Aerolínea">
                <SelectValue placeholder="Sin aerolíneas activas" />
              </SelectTrigger>
              <SelectContent>
                {lineas.map((a) => (
                  <SelectItem key={a.codigo} value={a.codigo}>
                    {a.codigo} · {a.nombre}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-1.5">
            <Label>Aeronave</Label>
            <Select value={aeronave} onValueChange={setAeronave}>
              <SelectTrigger aria-label="Aeronave">
                <SelectValue placeholder="Sin aeronaves activas" />
              </SelectTrigger>
              <SelectContent>
                {naves.map((a) => (
                  <SelectItem key={a.modelo} value={a.modelo}>
                    {a.modelo}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        <p className="text-xs text-muted-foreground">Hora en {ETIQUETA_HORA}</p>
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
        <DialogFooter>
          <Button variant="outline" onClick={alCerrar}>
            Cancelar
          </Button>
          <Button onClick={guardar}>{vuelo ? "Guardar cambios" : "Crear vuelo"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
