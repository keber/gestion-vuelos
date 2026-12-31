import { Codigo } from "@/components/piezas";
import type { Extremo } from "@/features/vuelos/vuelo";
import { horaLocal, horarioUtc } from "@/lib/fechas";

/** Un horario en UTC y en la hora local del aeródromo. */
export function Horario({ iso, extremo }: { iso: string; extremo: Extremo }) {
  const local = horaLocal(iso, extremo.timezone, extremo.code);
  return (
    <>
      <Codigo className="block font-semibold whitespace-nowrap">{horarioUtc(iso)}</Codigo>
      {local ? <span className="block text-xs text-muted-foreground">{local}</span> : null}
    </>
  );
}
