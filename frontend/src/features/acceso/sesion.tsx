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

import { type Rol, SESION_MAX_HORAS, sesionVencida } from "@/features/acceso/acceso";
import {
  obtenerSesion,
  type RespuestaLogin,
  revocarSesion,
  type Usuario,
} from "@/features/acceso/autenticacion";
import { ErrorApi, ErrorConexion } from "@/lib/api";
import { borrarSesion, esSesionValida, guardarSesion, leerSesion } from "@/lib/sesion-guardada";

const AVISO_VENCIDA =
  "La sesión se cerró por inactividad o por superar el máximo de 8 horas. Inicia sesión de nuevo.";
const AVISO_NO_VALIDA = "Tu sesión venció o se cerró. Inicia sesión de nuevo.";

type Estado =
  | { fase: "comprobando" }
  | { fase: "sin-comprobar" }
  | { fase: "cerrada"; aviso: string | null }
  | { fase: "abierta"; usuario: Usuario; simulada: boolean };

export interface Sesion {
  /**
   * `comprobando`: hay un token guardado y se espera la respuesta de la API.
   * `sin-comprobar`: la API no pudo responder; el token se conserva para reintentar.
   */
  fase: Estado["fase"];
  usuario: Usuario | null;
  rol: Rol | null;
  /** Motivo del último cierre automático, para mostrarlo en el ingreso. */
  avisoSesion: string | null;
  /**
   * Abre la sesión con la respuesta de `POST /auth/login`. Si trae un token o un vencimiento
   * inválido, lanza `ErrorConexion` y no abre nada.
   */
  abrirSesion: (respuesta: RespuestaLogin) => void;
  /** Borra el token de inmediato y pide a la API que lo revoque, sin esperar su respuesta. */
  cerrarSesion: () => void;
  /** Vuelve a consultar la API cuando la fase es `sin-comprobar`. */
  reintentar: () => void;
  /** Registra actividad del usuario. */
  tocar: () => void;

  // Ingreso simulado: se elimina al conectar el acceso real (GV-101).
  simulada: boolean;
  abrirSimulada: (username: string, rol: Rol) => void;
  cambiarRolSimulado: (rol: Rol) => void;
}

const Ctx = createContext<Sesion | null>(null);

export function useSesion(): Sesion {
  const v = useContext(Ctx);
  if (!v) throw new Error("SesionProvider ausente");
  return v;
}

const inicioSegun = (expires_at_utc: string) =>
  Date.parse(expires_at_utc) - SESION_MAX_HORAS * 3_600_000;

const usuarioSimulado = (username: string, rol: Rol): Usuario => ({
  id: 0,
  full_name: username,
  username,
  email: `${username}@simulador.test`,
  role: rol === "Administrador" ? "administrador" : "consulta",
});

export function SesionProvider({ children }: { children: ReactNode }) {
  const [estado, setEstado] = useState<Estado>(() =>
    leerSesion() ? { fase: "comprobando" } : { fase: "cerrada", aviso: null },
  );
  const inicio = useRef(0);
  const actividad = useRef(0);

  const tocar = useCallback(() => {
    actividad.current = Date.now();
  }, []);

  const abrir = useCallback((usuario: Usuario, desde: number, simulada = false) => {
    inicio.current = desde;
    actividad.current = Date.now();
    setEstado({ fase: "abierta", usuario, simulada });
  }, []);

  /** Cierra solo en esta pestaña. */
  const cerrar = useCallback((aviso: string | null) => {
    borrarSesion();
    setEstado({ fase: "cerrada", aviso });
  }, []);

  useEffect(() => {
    if (estado.fase !== "comprobando") return;
    const guardada = leerSesion();
    if (!guardada) return setEstado({ fase: "cerrada", aviso: null });
    const control = new AbortController();
    obtenerSesion(control.signal).then(
      (usuario) => {
        if (!control.signal.aborted) abrir(usuario, inicioSegun(guardada.expires_at_utc));
      },
      (error: unknown) => {
        if (control.signal.aborted) return;
        if (error instanceof ErrorApi && error.estado === 401) {
          // Si el token guardado cambió mientras tanto, el 401 no habla de él: se comprueba el nuevo.
          if (leerSesion()?.token === guardada.token) cerrar(AVISO_NO_VALIDA);
          else setEstado({ fase: "comprobando" });
        } else {
          // Sin red o con la API caída no se sabe si el token sirve: no se borra ni se deja entrar.
          setEstado({ fase: "sin-comprobar" });
        }
      },
    );
    return () => control.abort();
  }, [estado, abrir, cerrar]);

  useEffect(() => {
    if (estado.fase !== "abierta") return;
    const id = setInterval(() => {
      // No se revoca el token: una pestaña duplicada puede estar usándolo.
      if (sesionVencida(inicio.current, actividad.current, Date.now())) cerrar(AVISO_VENCIDA);
    }, 20_000);
    return () => clearInterval(id);
  }, [estado.fase, cerrar]);

  const value = useMemo<Sesion>(() => {
    const usuario = estado.fase === "abierta" ? estado.usuario : null;
    return {
      fase: estado.fase,
      usuario,
      rol: usuario && (usuario.role === "administrador" ? "Administrador" : "Consulta"),
      avisoSesion: estado.fase === "cerrada" ? estado.aviso : null,
      abrirSesion: (respuesta) => {
        if (!esSesionValida(respuesta)) throw new ErrorConexion("respuesta", 200);
        guardarSesion(respuesta);
        // Recién abierta, las 8 horas parten ahora: así no importa si el reloj está desfasado.
        abrir(respuesta.user, Date.now());
      },
      cerrarSesion: () => {
        const guardada = leerSesion();
        cerrar(null);
        // Si la API no responde, el token ya no está aquí y vence por su cuenta en el servidor.
        if (guardada) revocarSesion(guardada.token).catch(() => {});
      },
      reintentar: () => setEstado({ fase: "comprobando" }),
      tocar,
      simulada: estado.fase === "abierta" && estado.simulada,
      abrirSimulada: (username, rol) => abrir(usuarioSimulado(username, rol), Date.now(), true),
      cambiarRolSimulado: (rol) =>
        setEstado((e) =>
          e.fase === "abierta" && e.simulada
            ? { ...e, usuario: usuarioSimulado(e.usuario.username, rol) }
            : e,
        ),
    };
  }, [estado, abrir, cerrar, tocar]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
