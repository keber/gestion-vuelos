import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { type Estado, MOTIVO_PENDIENTE, type Vuelo } from "@/features/vuelos/vuelo";
import { useSim } from "@/app/store";

import { VERBO } from "@/components/piezas";

/** Pide el motivo antes de retrasar o cancelar un vuelo (solo Administrador). */
export function MotivoDialogo({
  vuelo,
  estado,
  alCerrar,
}: {
  vuelo: Vuelo;
  estado: Estado;
  alCerrar: () => void;
}) {
  const sim = useSim();
  const [motivo, setMotivo] = useState("");
  const confirmar = () => {
    if (!motivo) return;
    sim.cambiar(vuelo.id, estado, motivo);
    toast(`${vuelo.numero} pasó a ${estado}`);
    alCerrar();
  };
  return (
    <Dialog open onOpenChange={(o) => !o && alCerrar()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {VERBO[estado]}: {vuelo.numero}
          </DialogTitle>
          <DialogDescription>Para pasar a {estado} debe indicar el motivo.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-1.5">
          <Label>Motivo</Label>
          <Select value={motivo} onValueChange={setMotivo}>
            <SelectTrigger aria-label="Motivo">
              <SelectValue placeholder="Seleccione un motivo" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={MOTIVO_PENDIENTE}>{MOTIVO_PENDIENTE}</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={alCerrar}>
            Volver
          </Button>
          <Button disabled={!motivo} onClick={confirmar}>
            Confirmar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
