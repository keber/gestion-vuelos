import { copyFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const SEMILLA = fileURLToPath(new URL("./db.seed.json", import.meta.url));

// Copia de trabajo que modifican las escrituras. No se versiona.
export const RUTA_DB = process.env.MOCK_DB ?? fileURLToPath(new URL("./db.json", import.meta.url));

export const reiniciar = () => copyFileSync(SEMILLA, RUTA_DB);
