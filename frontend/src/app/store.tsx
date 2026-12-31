import { createContext, type ReactNode, useContext, useMemo, useRef, useState } from "react";

import {
  type Acceso,
  ACCESO_INICIAL,
  estaBloqueada,
  registrarFallo,
  USUARIOS,
} from "@/features/acceso/acceso";
import { useSesion } from "@/features/acceso/sesion";
import { AEROLINEAS, AERONAVES } from "@/features/catalogos/catalogos";
import { generarVuelos } from "@/features/vuelos/datos-ejemplo";
import { cambiarEstado, type Estado, type Vuelo } from "@/features/vuelos/vuelo";

type ResultadoIngreso = "ok" | "fallo" | "bloqueada";
export type DatosVuelo = Pick<
  Vuelo,
  "numero" | "tipo" | "aerodromo" | "otro" | "aerolinea" | "aeronave" | "fechaHora"
>;

interface Sim {
  ingresar: (usuario: string, clave: string) => ResultadoIngreso;
  acceso: (usuario: string) => Acceso;
  reiniciarAcceso: () => void;
  vuelos: Vuelo[];
  crearVuelo: (d: DatosVuelo) => string;
  editarVuelo: (id: string, d: DatosVuelo) => void;
  cambiar: (id: string, estado: Estado, motivo?: string) => void;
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
  const { usuario, abrirSimulada, tocar } = useSesion();
  const autor = usuario?.username ?? "";
  const [accesos, setAccesos] = useState<Record<string, Acceso>>({});
  const [vuelos, setVuelos] = useState<Vuelo[]>(() => generarVuelos(new Date()));
  const [aerolineasActivas, setAl] = useState(() => todas(AEROLINEAS.map((a) => a.codigo)));
  const [aeronavesActivas, setAn] = useState(() => todas(AERONAVES.map((a) => a.modelo)));
  const siguiente = useRef(100);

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
      vuelos,
      crearVuelo: (d) => {
        const id = `v${siguiente.current++}`;
        const ahora = new Date().toISOString();
        setVuelos((vs) => [
          ...vs,
          {
            ...d,
            id,
            estado: "Programado",
            historial: [{ estado: "Programado", fechaHora: ahora, usuario: autor }],
          },
        ]);
        tocar();
        return id;
      },
      editarVuelo: (id, d) => {
        setVuelos((vs) => vs.map((v) => (v.id === id ? { ...v, ...d } : v)));
        tocar();
      },
      cambiar: (id, estado, motivo) => {
        setVuelos((vs) =>
          vs.map((v) => (v.id === id ? cambiarEstado(v, estado, autor, new Date(), motivo) : v)),
        );
        tocar();
      },
      aerolineasActivas,
      aeronavesActivas,
      alternarAerolinea: (codigo, activo) => setAl((m) => ({ ...m, [codigo]: activo })),
      alternarAeronave: (modelo, activo) => setAn((m) => ({ ...m, [modelo]: activo })),
    }),
    [autor, abrirSimulada, accesos, vuelos, aerolineasActivas, aeronavesActivas, tocar],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
