import { Button } from "@/components/ui/button";
import { mensajeDeError } from "@/lib/errores";

/** Aviso de que no se pudieron obtener datos, con el mensaje de la API y la opción de reintentar. */
export function ErrorCarga({
  titulo,
  error,
  alReintentar,
}: {
  titulo: string;
  error: Error;
  alReintentar: () => void;
}) {
  return (
    <div className="flex flex-col items-center gap-3 px-4 py-10 text-center">
      <div role="alert">
        <p className="font-semibold">{titulo}</p>
        <p className="mt-1 text-sm text-muted-foreground">{mensajeDeError(error)}</p>
      </div>
      <Button variant="outline" onClick={alReintentar}>
        Reintentar
      </Button>
    </div>
  );
}
