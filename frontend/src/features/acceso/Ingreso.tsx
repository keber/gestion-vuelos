import { Navigate } from "@tanstack/react-router";
import { PlaneTakeoff } from "lucide-react";
import { useState } from "react";

import { EtiquetaProyecto } from "@/app/Marco";
import { CampoTexto } from "@/components/CampoTexto";
import { Button } from "@/components/ui/button";
import {
  BLOQUEO_MIN,
  INACTIVIDAD_MIN,
  MAX_INTENTOS,
  SESION_MAX_HORAS,
} from "@/features/acceso/acceso";
import { iniciarSesion } from "@/features/acceso/autenticacion";
import { useSesion } from "@/features/acceso/sesion";
import { useSalud } from "@/features/version/salud";
import { ErrorApi } from "@/lib/api";
import { erroresDeFormulario, type ErroresFormulario } from "@/lib/errores";
import { useFocoTrasEnvio } from "@/lib/foco";

type Errores = ErroresFormulario<"username" | "password">;
const SIN_ERRORES: Errores = { campos: {}, general: null };

export function Ingreso() {
  const sesion = useSesion();
  const salud = useSalud();
  const [usuario, setUsuario] = useState("");
  const [clave, setClave] = useState("");
  const [errores, setErrores] = useState(SIN_ERRORES);
  const [bloqueada, setBloqueada] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const formulario = useFocoTrasEnvio(errores, enviando);

  if (sesion.usuario) return <Navigate to="/vuelos" />;

  const entrar = async () => {
    if (enviando) return;
    setBloqueada(false);
    const campos: Errores["campos"] = {};
    if (!usuario.trim()) campos.username = "El nombre de usuario es obligatorio.";
    if (!clave) campos.password = "La contraseña es obligatoria.";
    setErrores({ campos, general: null });
    if (Object.keys(campos).length > 0) return;

    setEnviando(true);
    try {
      sesion.abrirSesion(await iniciarSesion({ username: usuario, password: clave }));
    } catch (error) {
      if (error instanceof ErrorApi && error.estado === 423) setBloqueada(true);
      else setErrores(erroresDeFormulario(error, ["username", "password"]));
    } finally {
      setEnviando(false);
    }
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
          ref={formulario}
          className="w-full max-w-sm"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void entrar();
          }}
        >
          <EtiquetaProyecto />
          <h2 className="mt-4 text-xl font-semibold">Inicio de sesión</h2>
          {sesion.avisoSesion ? (
            <p className="mt-2 text-sm text-muted-foreground">{sesion.avisoSesion}</p>
          ) : null}
          <fieldset disabled={enviando} className="mt-5 grid min-w-0 gap-4">
            <CampoTexto
              rotulo="Usuario"
              autoComplete="username"
              valor={usuario}
              alCambiar={setUsuario}
              error={errores.campos.username}
            />
            <CampoTexto
              rotulo="Contraseña"
              type="password"
              autoComplete="current-password"
              valor={clave}
              alCambiar={setClave}
              error={errores.campos.password}
            />
            {bloqueada ? (
              <div role="alert" className="rounded-md bg-destructive/10 p-3 text-sm">
                <p className="font-semibold text-destructive">Cuenta bloqueada</p>
                <p className="mt-1">
                  Se registraron {MAX_INTENTOS} intentos fallidos seguidos. El bloqueo dura{" "}
                  {BLOQUEO_MIN} minutos; después podrás volver a intentarlo.
                </p>
              </div>
            ) : errores.general ? (
              <p role="alert" className="text-sm text-destructive">
                {errores.general}
              </p>
            ) : null}
            <Button type="submit">Iniciar sesión</Button>
          </fieldset>

          <p className="mt-8 border-t pt-5 text-xs text-muted-foreground">
            La sesión se cierra tras {INACTIVIDAD_MIN} minutos sin actividad y dura como máximo{" "}
            {SESION_MAX_HORAS} horas. La cuenta se bloquea {BLOQUEO_MIN} minutos tras {MAX_INTENTOS}{" "}
            intentos fallidos.
          </p>
          {salud ? (
            <p className="mt-3 text-xs text-muted-foreground">{`Versión ${salud.version}`}</p>
          ) : null}
        </form>
      </div>
    </div>
  );
}
