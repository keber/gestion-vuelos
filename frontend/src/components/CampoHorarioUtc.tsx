import { useId, type Ref } from "react";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { horarioUtcYLocal } from "@/lib/fechas";

/** Lo que muestra `datetime-local`, con año de cuatro cifras y segundos opcionales. */
const FECHA_Y_HORA = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2})/;

/** Al reescribir el año, el navegador entrega valores intermedios, como 0202. */
const PRIMER_ANIO = "2000";

/**
 * Error del horario escrito en el campo, o `undefined` si está completo. El navegador entrega un
 * valor vacío tanto si no hay nada como si está a medias; `validity.badInput` los distingue. Como
 * no siempre avisa del cambio, consulta esta función al guardar.
 */
export const errorDeHorario = (entrada: HTMLInputElement) => {
  if (entrada.validity.badInput || entrada.validity.rangeUnderflow)
    return "Indica una fecha y hora válidas";
  if (!entrada.value) return "Es obligatorio";
  return undefined;
};

/** Campo de fecha y hora que se escribe en UTC y muestra al lado la hora local del aeródromo. */
export function CampoHorarioUtc({
  rotulo,
  valor,
  alCambiar,
  zona,
  codigo,
  error,
  ref,
}: {
  rotulo: string;
  /** `AAAA-MM-DDThh:mm:ssZ`, o vacío. */
  valor: string;
  /** Recibe `AAAA-MM-DDThh:mm:ssZ`, o vacío si no hay un horario completo. */
  alCambiar: (valor: string) => void;
  zona?: string | undefined;
  codigo?: string | undefined;
  error?: string | undefined;
  ref?: Ref<HTMLInputElement>;
}) {
  const id = useId();
  const idLocal = `${id}-local`;
  const idError = `${id}-error`;
  const local =
    valor >= PRIMER_ANIO && zona && codigo
      ? horarioUtcYLocal(valor, zona, codigo).local
      : undefined;
  const descripcion = [local && idLocal, error && idError].filter(Boolean).join(" ");

  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>{rotulo}</Label>
      <div className="flex flex-wrap items-center gap-2">
        <Input
          ref={ref}
          id={id}
          type="datetime-local"
          min={`${PRIMER_ANIO}-01-01T00:00`}
          max="9999-12-31T23:59"
          className="w-auto"
          value={valor.slice(0, 16)}
          aria-invalid={error ? true : undefined}
          aria-describedby={descripcion || undefined}
          onChange={(e) => {
            const completo = FECHA_Y_HORA.exec(e.target.value)?.[1];
            alCambiar(completo ? `${completo}:00Z` : "");
          }}
        />
        {local ? (
          <span id={idLocal} className="text-sm text-muted-foreground">
            {local}
          </span>
        ) : null}
      </div>
      {error ? (
        <p id={idError} role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
