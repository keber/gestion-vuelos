// Peticiones de catálogos de la API. Los tipos siguen contracts/openapi.yaml.

import { pedir } from "@/lib/api";

export interface Aerodromo {
  code: string;
  name: string;
  city: string;
  timezone: string;
  active: boolean;
}

export interface Aerolinea {
  code: string;
  name: string;
  active: boolean;
}

export interface ModeloAeronave {
  id: number;
  model: string;
  active: boolean;
}

/** Sin `active`, entrega los registros activos e inactivos. */
export interface FiltroCatalogo {
  active?: boolean;
}

async function listar<T>(ruta: `/${string}`, { active }: FiltroCatalogo): Promise<T[]> {
  const consulta = active === undefined ? "" : `?active=${active}`;
  return (await pedir<{ items: T[] }>(`${ruta}${consulta}`)).items;
}

export const listarAerodromos = (filtro: FiltroCatalogo = {}) =>
  listar<Aerodromo>("/aerodromos", filtro);
export const listarAerolineas = (filtro: FiltroCatalogo = {}) =>
  listar<Aerolinea>("/aerolineas", filtro);
export const listarModelosAeronave = (filtro: FiltroCatalogo = {}) =>
  listar<ModeloAeronave>("/modelos-aeronave", filtro);
