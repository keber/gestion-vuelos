import { useSalud } from "@/features/version/salud";

const FONDOS = { dev: "bg-[#b45309]", qa: "bg-[#0f766e]" } as const;

/** Franja que distingue dev y qa de producción. Ocupa su lugar al final, así que no tapa contenido. */
export function BannerAmbiente() {
  const salud = useSalud();
  if (salud?.entorno !== "dev" && salud?.entorno !== "qa") return null;
  return (
    <p
      className={`pointer-events-none sticky bottom-0 z-[9999] p-1 text-center text-[13px] font-semibold text-white ${FONDOS[salud.entorno]}`}
    >
      Ambiente {salud.entorno.toUpperCase()} · {salud.version}
    </p>
  );
}
