import { useCallback, useEffect, useRef, useState } from "react";

export interface Carga<T> {
  /** `null` mientras se espera la respuesta o si hubo un error. */
  datos: T | null;
  error: Error | null;
  cargando: boolean;
  reintentar: () => void;
}

/**
 * Pide datos al montar y cada vez que cambia `clave`. Cancela la petición anterior y nunca entrega
 * datos de otra clave: con cambios seguidos solo se muestra la última respuesta.
 */
export function useCarga<T>(clave: string, pedirDatos: (senal: AbortSignal) => Promise<T>) {
  const [intento, setIntento] = useState(0);
  const [resultado, setResultado] = useState<{
    de: string;
    datos: T | null;
    error: Error | null;
  } | null>(null);
  const funcion = useRef(pedirDatos);
  funcion.current = pedirDatos;

  const de = `${intento} ${clave}`;
  useEffect(() => {
    const control = new AbortController();
    const terminar = (datos: T | null, error: Error | null) => {
      if (!control.signal.aborted) setResultado({ de, datos, error });
    };
    funcion.current(control.signal).then(
      (datos) => terminar(datos, null),
      (error: Error) => terminar(null, error),
    );
    return () => {
      control.abort();
      // Si se vuelve a esta clave, se pide de nuevo: lo anterior ya no vale como respuesta.
      setResultado(null);
    };
  }, [de]);

  const reintentar = useCallback(() => setIntento((n) => n + 1), []);
  const actual = resultado?.de === de ? resultado : null;
  return {
    datos: actual?.datos ?? null,
    error: actual?.error ?? null,
    cargando: actual === null,
    reintentar,
  } satisfies Carga<T>;
}
