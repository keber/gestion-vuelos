import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  type Acceso,
  ACCESO_INICIAL,
  estaBloqueada,
  registrarFallo,
  type Rol,
  sesionVencida,
  USUARIOS,
} from "@/features/acceso/acceso";
import { AEROLINEAS, AERONAVES } from "@/features/catalogos/catalogos";
import { generarVuelos } from "@/features/vuelos/datos-ejemplo";
import { cambiarEstado, type Estado, type Vuelo } from "@/features/vuelos/vuelo";

type ResultadoIngreso = "ok" | "fallo" | "bloqueada";
export type DatosVuelo = Pick<
  Vuelo,
  "numero" | "tipo" | "aerodromo" | "otro" | "aerolinea" | "aeronave" | "fechaHora"
>;

interface Sim {
  usuario: string | null;
  rol: Rol;
  setRol: (r: Rol) => void;
  ingresar: (usuario: string, clave: string) => ResultadoIngreso;
  acceso: (usuario: string) => Acceso;
  reiniciarAcceso: () => void;
  cerrarSesion: () => void;
  avisoSesion: string | null;
  tocar: () => void;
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
  const [usuario, setUsuario] = useState<string | null>(null);
  const [rol, setRol] = useState<Rol>("Administrador");
  const [accesos, setAccesos] = useState<Record<string, Acceso>>({});
  const [avisoSesion, setAvisoSesion] = useState<string | null>(null);
  const [vuelos, setVuelos] = useState<Vuelo[]>(() => generarVuelos(new Date()));
  const [aerolineasActivas, setAl] = useState(() => todas(AEROLINEAS.map((a) => a.codigo)));
  const [aeronavesActivas, setAn] = useState(() => todas(AERONAVES.map((a) => a.modelo)));
  const inicio = useRef(0);
  const actividad = useRef(0);
  const siguiente = useRef(100);

  const tocar = useCallback(() => {
    actividad.current = Date.now();
  }, []);

  useEffect(() => {
    if (!usuario) return;
    const id = setInterval(() => {
      if (sesionVencida(inicio.current, actividad.current, Date.now())) {
        setUsuario(null);
        setAvisoSesion("La sesión se cerró por inactividad o por superar el máximo de 8 horas.");
      }
    }, 20_000);
    return () => clearInterval(id);
  }, [usuario]);

  const value = useMemo<Sim>(
    () => ({
      usuario,
      rol,
      setRol,
      avisoSesion,
      tocar,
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
        inicio.current = ahora;
        actividad.current = ahora;
        setAvisoSesion(null);
        setRol(cuenta.rol);
        setUsuario(nombre);
        return "ok";
      },
      cerrarSesion: () => setUsuario(null),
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
            historial: [{ estado: "Programado", fechaHora: ahora, usuario: usuario ?? "" }],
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
          vs.map((v) =>
            v.id === id ? cambiarEstado(v, estado, usuario ?? "", new Date(), motivo) : v,
          ),
        );
        tocar();
      },
      aerolineasActivas,
      aeronavesActivas,
      alternarAerolinea: (codigo, activo) => setAl((m) => ({ ...m, [codigo]: activo })),
      alternarAeronave: (modelo, activo) => setAn((m) => ({ ...m, [modelo]: activo })),
    }),
    [usuario, rol, accesos, avisoSesion, vuelos, aerolineasActivas, aeronavesActivas, tocar],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
