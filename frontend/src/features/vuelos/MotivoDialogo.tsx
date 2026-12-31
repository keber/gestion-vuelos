import { useState } from "react";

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

import { VERBO } from "@/components/piezas";

/** Pide el motivo antes de retrasar o cancelar un vuelo (solo Administrador). Todavía no guarda. */
export function MotivoDialogo({
  vuelo,
  estado,
  alCerrar,
}: {
  vuelo: Vuelo;
  estado: Estado;
  alCerrar: () => void;
}) {
  const [motivo, setMotivo] = useState("");
  return (
    <Dialog open onOpenChange={(o) => !o && alCerrar()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {VERBO[estado]}: {vuelo.operation_id}
          </DialogTitle>
          <DialogDescription>Para pasar a {estado} debes indicar el motivo.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-1.5">
          <Label>Motivo</Label>
          <Select value={motivo} onValueChange={setMotivo}>
            <SelectTrigger aria-label="Motivo">
              <SelectValue placeholder="Selecciona un motivo" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={MOTIVO_PENDIENTE}>{MOTIVO_PENDIENTE}</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <p id="aviso-confirmar" className="text-sm text-muted-foreground">
          Cambiar el estado aún no está disponible.
        </p>
        <DialogFooter>
          <Button variant="outline" onClick={alCerrar}>
            Volver
          </Button>
          <Button disabled aria-describedby="aviso-confirmar">
            Confirmar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
