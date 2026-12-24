import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

import bcrypt from "bcryptjs";

const CARPETA_SQL = path.join(import.meta.dirname, "../../db");

/** Debe coincidir con PRAGMA user_version de db/schema.sql. */
export const VERSION_ESQUEMA = 4;

/** Abre la base y, si todavía no existe, la crea con el esquema y la semilla. */
export function abrirBase(ruta: string, claveAdmin?: string): DatabaseSync {
  if (!fs.existsSync(ruta)) restaurarBase(ruta, claveAdmin);

  // node:sqlite activa las claves foráneas por defecto; se declara porque el modelo depende de ello.
  const db = new DatabaseSync(ruta, { enableForeignKeyConstraints: true });
  const version = versionEsquema(db);
  if (version !== VERSION_ESQUEMA) {
    db.close();
    throw new Error(
      `La base tiene el esquema ${version} y se esperaba el ${VERSION_ESQUEMA}. ` +
        "Restaura la semilla (borra los datos actuales) o migra la base.",
    );
  }
  return db;
}

/**
 * Reemplaza la base por una nueva con los datos semilla. El servidor debe estar detenido.
 * Se arma en un archivo temporal para que un fallo no deje una base a medio crear.
 */
export function restaurarBase(ruta: string, claveAdmin?: string): void {
  fs.mkdirSync(path.dirname(ruta), { recursive: true });
  const temporal = `${ruta}.nueva`;
  fs.rmSync(temporal, { force: true });

  const db = new DatabaseSync(temporal);
  try {
    db.exec(fs.readFileSync(path.join(CARPETA_SQL, "schema.sql"), "utf8"));
    db.exec(fs.readFileSync(path.join(CARPETA_SQL, "seed.sql"), "utf8"));
    if (claveAdmin) {
      const { changes } = db
        .prepare("UPDATE users SET password_hash = ? WHERE username = 'admin.qa'")
        .run(bcrypt.hashSync(claveAdmin, 12));
      if (changes !== 1) throw new Error("La semilla no contiene el usuario admin.qa");
    }
  } finally {
    db.close();
  }

  // Un journal de la base anterior dañaría la nueva.
  for (const sufijo of ["-journal", "-wal", "-shm"]) fs.rmSync(ruta + sufijo, { force: true });
  fs.renameSync(temporal, ruta);
}

export function versionEsquema(db: DatabaseSync): number {
  return Number(db.prepare("PRAGMA user_version").get()?.["user_version"]);
}
