import { Navigate } from "@tanstack/react-router";
import { PlaneTakeoff } from "lucide-react";
import { useState } from "react";

import { EtiquetaProyecto } from "@/app/Marco";
import { Ficticio } from "@/components/piezas";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  BLOQUEO_MIN,
  estaBloqueada,
  INACTIVIDAD_MIN,
  MAX_INTENTOS,
  SESION_MAX_HORAS,
} from "@/features/acceso/acceso";
import { useSesion } from "@/features/acceso/sesion";
import { useSim } from "@/app/store";

export function Ingreso() {
  const sim = useSim();
  const sesion = useSesion();
  const [usuario, setUsuario] = useState("");
  const [clave, setClave] = useState("");
  const [error, setError] = useState<string | null>(null);

  if (sesion.usuario) return <Navigate to="/vuelos" />;

  const acceso = sim.acceso(usuario);
  const bloqueada = estaBloqueada(acceso, Date.now());

  const entrar = () => {
    if (!usuario.trim() || !clave) return setError("Escriba el usuario y la contraseña.");
    const r = sim.ingresar(usuario, clave);
    setError(r === "fallo" ? "Usuario o contraseña incorrectos." : null);
  };
  const usar = (u: string) => {
    setUsuario(u);
    setClave("Demo1234");
    setError(null);
  };

  return (
    <div className="grid min-h-screen bg-background md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <div className="flex flex-col justify-between gap-8 bg-sidebar p-8 text-sidebar-foreground md:p-12">
        <span className="inline-flex self-start rounded-full bg-sidebar-accent px-3 py-1 text-xs font-medium">
          Proyecto académico · Datos ficticios
        </span>
        <div>
          <PlaneTakeoff className="size-9 text-sidebar-primary" aria-hidden />
          <h1 className="mt-4 text-3xl font-bold leading-tight tracking-tight md:text-4xl">
            Simulador de Gestión de Vuelos
          </h1>
          <p className="mt-3 max-w-sm text-sm text-sidebar-foreground/75">
            Simulación de la gestión de un aeródromo para un proyecto de QA. No es un sistema real
            de control de tránsito aéreo.
          </p>
        </div>
        <p className="flex flex-wrap items-center gap-2 font-mono text-sm">
          SCTB · Tobalaba
          <span className="rounded border border-sidebar-foreground/50 px-1.5 font-sans text-[10px] font-semibold tracking-wide">
            FICTICIO
          </span>
        </p>
      </div>

      <div className="flex items-center justify-center p-6 md:p-12">
        <form
          className="w-full max-w-sm"
          onSubmit={(e) => {
            e.preventDefault();
            entrar();
          }}
        >
          <EtiquetaProyecto />
          <h2 className="mt-4 text-xl font-semibold">Inicio de sesión</h2>
          {sesion.avisoSesion ? (
            <p className="mt-2 text-sm text-muted-foreground">{sesion.avisoSesion}</p>
          ) : null}
          <div className="mt-5 grid gap-4">
            <div className="grid gap-1.5">
              <Label htmlFor="usuario">Usuario</Label>
              <Input
                id="usuario"
                autoComplete="username"
                value={usuario}
                onChange={(e) => setUsuario(e.target.value)}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="clave">Contraseña</Label>
              <Input
                id="clave"
                type="password"
                autoComplete="current-password"
                value={clave}
                onChange={(e) => setClave(e.target.value)}
              />
            </div>
            {bloqueada ? (
              <div role="alert" className="rounded-md bg-destructive/10 p-3 text-sm">
                <p className="font-semibold text-destructive">Cuenta bloqueada</p>
                <p className="mt-1">
                  Se registraron {MAX_INTENTOS} intentos fallidos. Podrá volver a intentarlo en{" "}
                  {BLOQUEO_MIN} minutos.
                </p>
              </div>
            ) : error ? (
              <p role="alert" className="text-sm text-destructive">
                {error}
                {acceso.fallos > 0 ? ` Intento fallido ${acceso.fallos} de ${MAX_INTENTOS}.` : ""}
              </p>
            ) : null}
            <Button type="submit" disabled={bloqueada}>
              Iniciar sesión
            </Button>
            {bloqueada ? (
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  sim.reiniciarAcceso();
                  setError(null);
                }}
              >
                Reiniciar bloqueo de la demostración
              </Button>
            ) : null}
          </div>

          <div className="mt-8 border-t pt-5">
            <p className="flex items-center gap-2 text-sm font-semibold">
              Usuarios de demostración <Ficticio />
            </p>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              <Button type="button" variant="secondary" onClick={() => usar("admin.demo")}>
                Usar admin.demo
              </Button>
              <Button type="button" variant="secondary" onClick={() => usar("consulta.demo")}>
                Usar consulta.demo
              </Button>
            </div>
            <p className="mt-4 text-xs text-muted-foreground">
              La sesión se cierra tras {INACTIVIDAD_MIN} minutos sin actividad y dura como máximo{" "}
              {SESION_MAX_HORAS} horas. La cuenta se bloquea {BLOQUEO_MIN} minutos tras{" "}
              {MAX_INTENTOS} intentos fallidos.
            </p>
          </div>
        </form>
      </div>
    </div>
  );
}
