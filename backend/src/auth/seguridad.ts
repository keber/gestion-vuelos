import bcrypt from "bcryptjs";
import { createHash, randomBytes } from "node:crypto";

const COSTO_BCRYPT = 12;

const HASH_FICTICIO = bcrypt.hashSync(randomBytes(32).toString("hex"), COSTO_BCRYPT);

export async function generarHashContrasena(password: string): Promise<string> {
  if (bcrypt.truncates(password)) {
    throw new Error("La contraseña supera el límite de bytes de bcrypt.");
  }

  return bcrypt.hash(password, COSTO_BCRYPT);
}

export async function verificarContrasena(password: string, hash: string): Promise<boolean> {
  if (bcrypt.truncates(password)) {
    await realizarVerificacionFicticia(password);
    return false;
  }

  return bcrypt.compare(password, hash);
}

export async function realizarVerificacionFicticia(password: string): Promise<void> {
  const valor = bcrypt.truncates(password)
    ? createHash("sha256").update(password).digest("hex")
    : password;

  await bcrypt.compare(valor, HASH_FICTICIO);
}

export function generarToken(): string {
  return randomBytes(32).toString("hex");
}

export function generarHashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
