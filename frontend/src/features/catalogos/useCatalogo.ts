// Catálogos completos de la API, cargados una sola vez por sesión y compartidos entre pantallas.

import { useCallback, useEffect, useSyncExternalStore } from "react";

import type { Usuario } from "@/features/acceso/autenticacion";
import { useSesion } from "@/features/acceso/sesion";
import {
  listarAerodromos,
  listarAerolineas,
  listarModelosAeronave,
} from "@/features/catalogos/api-catalogos";

interface Estado<T> {
  /** Registros activos e inactivos. `null` hasta la primera respuesta correcta. */
  datos: T[] | null;
  cargando: boolean;
  error: Error | null;
}

export interface Catalogo<T> extends Estado<T> {
  /** Vuelve a pedir el catálogo. Mientras tanto se conservan los datos anteriores. */
  recargar: () => void;
}

const INICIAL: Estado<never> = { datos: null, cargando: true, error: null };

function crearAlmacen<T>(listar: () => Promise<T[]>) {
  let estado: Estado<T> = INICIAL;
  let ultima = 0;
  const oyentes = new Set<() => void>();
  const cambiar = (nuevo: Estado<T>) => {
    estado = nuevo;
    oyentes.forEach((avisar) => avisar());
  };

  const cargar = () => {
    const peticion = ++ultima;
    cambiar({ ...estado, cargando: true, error: null });
    listar().then(
      (datos) => {
        if (peticion === ultima) cambiar({ datos, cargando: false, error: null });
      },
      (error: Error) => {
        if (peticion === ultima) cambiar({ ...estado, cargando: false, error });
      },
    );
  };

  return {
    leer: () => estado,
    suscribir: (avisar: () => void) => {
      oyentes.add(avisar);
      return () => void oyentes.delete(avisar);
    },
    cargar,
    /** Pide el catálogo si nunca se pidió o si la última carga falló sin dejar datos. */
    asegurar: () => {
      if (ultima === 0 || (!estado.datos && !estado.cargando)) cargar();
    },
  };
}

function crearHook<T>(listar: () => Promise<T[]>) {
  // Cada sesión abierta tiene su propio objeto `usuario`: así una nunca ve los datos de otra.
  const porSesion = new WeakMap<Usuario, ReturnType<typeof crearAlmacen<T>>>();
  const sinSesion = crearAlmacen(listar);

  const almacenDe = (usuario: Usuario | null) => {
    if (!usuario) return sinSesion;
    let almacen = porSesion.get(usuario);
    if (!almacen) porSesion.set(usuario, (almacen = crearAlmacen(listar)));
    return almacen;
  };

  return function useCatalogo(): Catalogo<T> {
    const { usuario } = useSesion();
    const almacen = almacenDe(usuario);
    const estado = useSyncExternalStore(almacen.suscribir, almacen.leer);
    useEffect(() => {
      if (usuario) almacen.asegurar();
    }, [usuario, almacen]);
    const recargar = useCallback(() => {
      if (usuario) almacen.cargar();
    }, [usuario, almacen]);
    return { ...estado, recargar };
  };
}

export const useAerodromos = crearHook(() => listarAerodromos());
export const useAerolineas = crearHook(() => listarAerolineas());
export const useModelosAeronave = crearHook(() => listarModelosAeronave());
