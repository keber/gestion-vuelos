import { Codigo } from "@/components/piezas";
import type { Extremo } from "@/features/vuelos/vuelo";
import { horarioUtc, horarioUtcYLocal } from "@/lib/fechas";

/** Un horario en UTC y en la hora local del aeródromo. */
export function Horario({ iso, extremo }: { iso: string; extremo: Extremo }) {
  let local: string | null = null;
  try {
    local = horarioUtcYLocal(iso, extremo.timezone, extremo.code).local;
  } catch (error) {
    // El navegador puede no conocer una zona que la API sí acepta: queda solo UTC.
    if (!(error instanceof RangeError)) throw error;
  }
  return (
    <>
      <Codigo className="block font-semibold whitespace-nowrap">{horarioUtc(iso)}</Codigo>
      {local ? <span className="block text-xs text-muted-foreground">{local}</span> : null}
    </>
  );
}
