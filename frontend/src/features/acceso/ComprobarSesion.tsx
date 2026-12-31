import { Button } from "@/components/ui/button";
import { useSesion } from "@/features/acceso/sesion";

/** Se muestra al recargar con un token guardado, mientras no se sabe si la sesión sigue vigente. */
export function ComprobarSesion() {
  const { fase, reintentar, cerrarSesion } = useSesion();

  return (
    <main className="flex min-h-screen flex-col items-center justify-center p-6 text-center">
      {fase === "comprobando" ? (
        <p role="status" className="text-sm text-muted-foreground">
          Comprobando tu sesión…
        </p>
      ) : (
        <>
          <div role="alert">
            <h1 className="text-xl font-semibold">No pudimos comprobar tu sesión</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              El servidor no respondió como se esperaba. Tu sesión sigue guardada: inténtalo de
              nuevo en unos momentos.
            </p>
          </div>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Button onClick={reintentar}>Reintentar</Button>
            <Button variant="ghost" onClick={cerrarSesion}>
              Ir al inicio de sesión
            </Button>
          </div>
        </>
      )}
    </main>
  );
}
