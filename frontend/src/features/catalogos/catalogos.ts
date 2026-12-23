// Catálogos de ejemplo y reglas de ruta. Todo es ficticio.

export type CodigoAerodromo = "SCTB" | "SCLC";

export const AERODROMOS: { codigo: CodigoAerodromo; nombre: string; papel: string }[] = [
  {
    codigo: "SCTB",
    nombre: "Tobalaba (Eulogio Sánchez)",
    papel: "Aeródromo principal del simulador",
  },
  { codigo: "SCLC", nombre: "Vitacura", papel: "Segundo aeródromo de referencia" },
];

/** Aeródromos de destino que definió el usuario. Sus códigos están pendientes: no inventarlos. */
export const DESTINOS: { nombre: string; lugar: string }[] = [
  { nombre: "Chacalluta", lugar: "Arica" },
  { nombre: "Diego Aracena", lugar: "Iquique" },
  { nombre: "Arturo Merino Benítez", lugar: "Pudahuel (Santiago)" },
  { nombre: "Carriel Sur", lugar: "Talcahuano" },
  { nombre: "El Tepual", lugar: "Puerto Montt" },
  { nombre: "Desierto de Atacama", lugar: "Caldera/Copiapó" },
  { nombre: "La Florida", lugar: "La Serena" },
  { nombre: "Mataveri", lugar: "Isla de Pascua" },
  { nombre: "Pichoy", lugar: "Mariquina" },
  { nombre: "Balmaceda", lugar: "Balmaceda" },
  { nombre: "Curacaví", lugar: "Región Metropolitana" },
  { nombre: "Robinson Crusoe", lugar: "Archipiélago Juan Fernández" },
];
export const CODIGO_DESTINO_PENDIENTE = "[Código: pendiente de definir]";

export const AEROLINEAS = [
  { codigo: "AFA", nombre: "Aerolínea Ficticia Alfa" },
  { codigo: "VDB", nombre: "Vuelos Demo Beta" },
  { codigo: "ESG", nombre: "Escuela Simulada Gamma" },
];

export const AERONAVES: { modelo: string; nota?: string }[] = [
  { modelo: "American Champion 8KCAB" },
  { modelo: "Beechcraft Mentor A45" },
  { modelo: "Cessna Skyhawk 172N" },
  { modelo: "Cessna Skylane 182T" },
  { modelo: "Cessna Skyhawl SP 172S", nota: "[confirmar nombre]" },
  { modelo: "Cessna Skyhawk 172P" },
  { modelo: "Cessna Skylane RG R182" },
  { modelo: "Diamond Eclipse DA20-C1" },
  { modelo: "Piper Archer III PA28-181" },
  { modelo: "Piper Archer II PA28-181" },
  { modelo: "Piper Cherokee PA28-180" },
  { modelo: "Piper Seneca II PA34-200T" },
];

export const contraparte = (a: CodigoAerodromo): CodigoAerodromo =>
  a === "SCTB" ? "SCLC" : "SCTB";

/** Un extremo de la ruta: un aeródromo del simulador (con código) o un destino (sin código aún). */
export interface Extremo {
  clave: string;
  codigo?: CodigoAerodromo;
  nombre: string;
  lugar?: string;
}

/** Extremos posibles para un vuelo que opera en `a`: el otro aeródromo del simulador y los destinos. */
export function opcionesOtro(a: CodigoAerodromo): Extremo[] {
  const base: Extremo[] = AERODROMOS.filter((x) => x.codigo !== a).map((x) => ({
    clave: x.codigo,
    codigo: x.codigo,
    nombre: x.nombre,
  }));
  return [...base, ...DESTINOS.map((d) => ({ clave: d.nombre, nombre: d.nombre, lugar: d.lugar }))];
}

/** Todo vuelo sale de o llega a SCTB o SCLC; el otro extremo debe estar en el catálogo y ser distinto. */
export const rutaValida = (a: string, otro: string) =>
  AERODROMOS.some((x) => x.codigo === a) &&
  opcionesOtro(a as CodigoAerodromo).some((o) => o.clave === otro);

export function extremo(clave: string): Extremo {
  const base = AERODROMOS.find((x) => x.codigo === clave);
  if (base) return { clave, codigo: base.codigo, nombre: base.nombre };
  const d = DESTINOS.find((x) => x.nombre === clave);
  return d ? { clave, nombre: d.nombre, lugar: d.lugar } : { clave, nombre: clave };
}
/** Nombre del recinto con su código, p. ej. "Tobalaba (SCTB)". */
export const aerodromoTexto = (codigo: string) => {
  const a = AERODROMOS.find((x) => x.codigo === codigo);
  return a ? `${a.nombre.split(" (")[0] ?? a.nombre} (${a.codigo})` : codigo;
};
/** Texto breve para listados: nombre y código si lo tiene, si no el nombre. */
export const extremoCorto = (clave: string) => {
  const e = extremo(clave);
  return e.codigo ? aerodromoTexto(e.codigo) : e.nombre;
};
/** Texto completo para selectores. */
export const extremoTexto = (clave: string) => {
  const e = extremo(clave);
  return e.codigo ? aerodromoTexto(e.codigo) : e.lugar ? `${e.nombre} — ${e.lugar}` : e.nombre;
};
