import { type ComponentProps, useId } from "react";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/** Campo de texto con su rótulo y, si corresponde, una ayuda y un error asociados. */
export function CampoTexto({
  rotulo,
  valor,
  alCambiar,
  ayuda,
  error,
  ...props
}: {
  rotulo: string;
  valor: string;
  alCambiar: (valor: string) => void;
  ayuda?: string;
  error?: string | undefined;
} & Pick<ComponentProps<"input">, "type" | "autoComplete">) {
  const id = useId();
  const idAyuda = `${id}-ayuda`;
  const idError = `${id}-error`;
  const descripcion = [ayuda && idAyuda, error && idError].filter(Boolean).join(" ");

  return (
    <div className="grid content-start gap-1.5">
      <Label htmlFor={id}>{rotulo}</Label>
      <Input
        {...props}
        id={id}
        value={valor}
        aria-invalid={error ? true : undefined}
        aria-describedby={descripcion || undefined}
        onChange={(e) => alCambiar(e.target.value)}
      />
      {ayuda ? (
        <p id={idAyuda} className="text-xs text-muted-foreground">
          {ayuda}
        </p>
      ) : null}
      {error ? (
        <p id={idError} role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
