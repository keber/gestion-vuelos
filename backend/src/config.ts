import path from "node:path";

const ENTORNOS = ["local", "dev", "qa", "prod"] as const;
export type Entorno = (typeof ENTORNOS)[number];

export interface Config {
  entorno: Entorno;
  /** Nombre de lo que está corriendo: el candidato o, en prod, su versión final. */
  version: string;
  /** `null` si la imagen no salió del flujo de despliegue. */
  candidato: string | null;
  commit: string;
  host: string;
  puerto: number;
  rutaBase: string;
  /** Carpeta con el frontend compilado. Sin ella, el servidor solo expone la API. */
  carpetaWeb: string | undefined;
  /** Reemplaza la contraseña pública de admin.qa al cargar la semilla. */
  claveAdmin: string | undefined;
}

export function leerConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const entorno = ENTORNOS.find((nombre) => nombre === (env["ENTORNO"] || "local"));
  if (!entorno) throw new Error(`ENTORNO debe ser uno de: ${ENTORNOS.join(", ")}`);

  const puerto = Number(env["PORT"] || 3000);
  if (!Number.isInteger(puerto) || puerto < 0 || puerto > 65535) {
    throw new Error("PORT debe ser un número de puerto válido");
  }

  const claveAdmin = env["ADMIN_PASSWORD"] || undefined;
  if (entorno === "prod" && !claveAdmin) {
    throw new Error("ADMIN_PASSWORD es obligatoria en prod: la contraseña de seed.sql es pública");
  }
  if (claveAdmin && !cumplePolitica(claveAdmin)) {
    throw new Error(
      "ADMIN_PASSWORD no cumple AUT-01: de 10 a 64 caracteres, con mayúscula, minúscula y dígito",
    );
  }

  const candidato = env["CANDIDATO"] || null;
  if (candidato && !/^v\d+\.\d+\.\d+-rc\.\d+$/.test(candidato)) {
    throw new Error("CANDIDATO debe tener la forma vX.Y.Z-rc.N");
  }

  return {
    entorno,
    version: (entorno === "prod" ? candidato?.replace(/-rc\.\d+$/, "") : candidato) ?? "local",
    candidato,
    commit: env["COMMIT"] || "local",
    host: env["HOST"] || "127.0.0.1",
    puerto,
    rutaBase: path.resolve(
      env["DB_PATH"] || path.join(import.meta.dirname, "../data/gestion-vuelos.sqlite"),
    ),
    carpetaWeb: env["WEB_DIR"] ? path.resolve(env["WEB_DIR"]) : undefined,
    claveAdmin,
  };
}

function cumplePolitica(clave: string): boolean {
  return (
    clave.length >= 10 &&
    clave.length <= 64 &&
    /[A-Z]/.test(clave) &&
    /[a-z]/.test(clave) &&
    /\d/.test(clave) &&
    !clave.toLowerCase().includes("admin.qa")
  );
}
