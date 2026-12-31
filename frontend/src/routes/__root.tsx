import {
  createRootRoute,
  type ErrorComponentProps,
  HeadContent,
  Link,
  Outlet,
  useRouter,
} from "@tanstack/react-router";

import { Marco } from "@/app/Marco";
import { SimProvider } from "@/app/store";
import { Button } from "@/components/ui/button";
import { Toaster } from "@/components/ui/sonner";
import { SesionProvider } from "@/features/acceso/sesion";

export const Route = createRootRoute({
  component: Raiz,
  notFoundComponent: NoEncontrada,
  errorComponent: ErrorPagina,
});

function Raiz() {
  return (
    <SesionProvider>
      <SimProvider>
        <HeadContent />
        <Marco>
          <Outlet />
        </Marco>
        <Toaster position="bottom-right" />
      </SimProvider>
    </SesionProvider>
  );
}

function NoEncontrada() {
  return (
    <div className="py-16 text-center">
      <h1 className="text-xl font-semibold">Página no encontrada</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        La página que busca no existe o fue movida.
      </p>
      <Button asChild className="mt-6">
        <Link to="/">Ir al inicio</Link>
      </Button>
    </div>
  );
}

function ErrorPagina({ reset }: ErrorComponentProps) {
  const router = useRouter();
  return (
    <div className="py-16 text-center">
      <h1 className="text-xl font-semibold">No se pudo mostrar esta página</h1>
      <Button
        className="mt-6"
        onClick={() => {
          void router.invalidate();
          reset();
        }}
      >
        Reintentar
      </Button>
    </div>
  );
}
