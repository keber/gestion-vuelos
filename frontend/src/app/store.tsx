import { createContext, type ReactNode, useContext, useMemo, useState } from "react";

import {
  type Acceso,
  ACCESO_INICIAL,
  estaBloqueada,
  registrarFallo,
  USUARIOS,
} from "@/features/acceso/acceso";
import { useSesion } from "@/features/acceso/sesion";
import { AEROLINEAS, AERONAVES } from "@/features/catalogos/catalogos";

type ResultadoIngreso = "ok" | "fallo" | "bloqueada";

interface Sim {
  ingresar: (usuario: string, clave: string) => ResultadoIngreso;
  acceso: (usuario: string) => Acceso;
  reiniciarAcceso: () => void;
  aerolineasActivas: Record<string, boolean>;
  aeronavesActivas: Record<string, boolean>;
  alternarAerolinea: (codigo: string, activo: boolean) => void;
  alternarAeronave: (modelo: string, activo: boolean) => void;
}

const Ctx = createContext<Sim | null>(null);

export function useSim(): Sim {
  const v = useContext(Ctx);
  if (!v) throw new Error("SimProvider ausente");
  return v;
}

const todas = (claves: string[]) => Object.fromEntries(claves.map((k) => [k, true]));

export function SimProvider({ children }: { children: ReactNode }) {
  const { abrirSimulada } = useSesion();
  const [accesos, setAccesos] = useState<Record<string, Acceso>>({});
  const [aerolineasActivas, setAl] = useState(() => todas(AEROLINEAS.map((a) => a.codigo)));
  const [aeronavesActivas, setAn] = useState(() => todas(AERONAVES.map((a) => a.modelo)));

  const value = useMemo<Sim>(
    () => ({
      acceso: (u) => accesos[u.trim().toLowerCase()] ?? ACCESO_INICIAL,
      reiniciarAcceso: () => setAccesos({}),
      ingresar: (u, clave) => {
        const nombre = u.trim().toLowerCase();
        const ahora = Date.now();
        const actual = accesos[nombre] ?? ACCESO_INICIAL;
        if (estaBloqueada(actual, ahora)) return "bloqueada";
        const cuenta = USUARIOS[nombre];
        if (!cuenta || cuenta.clave !== clave) {
          const nuevo = registrarFallo(actual, ahora);
          setAccesos({ ...accesos, [nombre]: nuevo });
          return estaBloqueada(nuevo, ahora) ? "bloqueada" : "fallo";
        }
        setAccesos({ ...accesos, [nombre]: ACCESO_INICIAL });
        abrirSimulada(nombre, cuenta.rol);
        return "ok";
      },
      aerolineasActivas,
      aeronavesActivas,
      alternarAerolinea: (codigo, activo) => setAl((m) => ({ ...m, [codigo]: activo })),
      alternarAeronave: (modelo, activo) => setAn((m) => ({ ...m, [modelo]: activo })),
    }),
    [abrirSimulada, accesos, aerolineasActivas, aeronavesActivas],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
