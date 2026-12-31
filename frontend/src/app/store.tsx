import { createContext, type ReactNode, useContext, useMemo, useState } from "react";

import { AEROLINEAS, AERONAVES } from "@/features/catalogos/catalogos";

interface Sim {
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
  const [aerolineasActivas, setAl] = useState(() => todas(AEROLINEAS.map((a) => a.codigo)));
  const [aeronavesActivas, setAn] = useState(() => todas(AERONAVES.map((a) => a.modelo)));

  const value = useMemo<Sim>(
    () => ({
      aerolineasActivas,
      aeronavesActivas,
      alternarAerolinea: (codigo, activo) => setAl((m) => ({ ...m, [codigo]: activo })),
      alternarAeronave: (modelo, activo) => setAn((m) => ({ ...m, [modelo]: activo })),
    }),
    [aerolineasActivas, aeronavesActivas],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
