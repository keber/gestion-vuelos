import { createContext, type ReactNode, useContext } from "react";

import { pedir } from "@/lib/api";
import { useCarga } from "@/lib/useCarga";

export interface Salud {
  entorno: "local" | "dev" | "qa" | "prod";
  /** Candidato en dev y qa; versión final en prod. */
  version: string;
}

const Contexto = createContext<Salud | null>(null);

/** Consulta una vez qué versión está publicada. Es informativo: si falla, la aplicación sigue igual. */
export function SaludProvider({ children }: { children: ReactNode }) {
  const { datos } = useCarga("salud", (senal) =>
    pedir<Salud | null>("/health", { token: null, senal }),
  );
  return <Contexto value={datos?.version ? datos : null}>{children}</Contexto>;
}

/** `null` mientras no hay respuesta, si falló o sin proveedor. */
export const useSalud = () => useContext(Contexto);
