import { test as base, expect } from "@playwright/test";

import { PaginaIngreso } from "../paginas/ingreso.ts";

export type Rol = "Administrador" | "Consulta";

// Por defecto se usan los usuarios de la semilla (backend/db/seed.sql).
// Las contraseñas llegan solo por variables de entorno.
const USUARIOS: Record<Rol, { usuario: string; variableClave: string }> = {
  Administrador: {
    usuario: process.env["QA_ADMIN_USUARIO"] || "admin.qa",
    variableClave: "QA_ADMIN_CLAVE",
  },
  Consulta: {
    usuario: process.env["QA_CONSULTA_USUARIO"] || "consulta.uno",
    variableClave: "QA_CONSULTA_CLAVE",
  },
};

interface Fixtures {
  ingreso: PaginaIngreso;
  /** Inicia sesión con el perfil indicado y espera el panel de vuelos. */
  iniciarComo: (rol: Rol) => Promise<void>;
}

export const test = base.extend<Fixtures>({
  ingreso: async ({ page }, use) => {
    await use(new PaginaIngreso(page));
  },
  iniciarComo: async ({ page, ingreso }, use) => {
    await use(async (rol) => {
      const { usuario, variableClave } = USUARIOS[rol];
      const clave = process.env[variableClave];
      if (!clave) throw new Error(`Define ${variableClave} con la contraseña de ${usuario}`);
      await ingreso.abrir();
      await ingreso.ingresar(usuario, clave);
      await expect(page).toHaveURL(/\/vuelos$/);
    });
  },
});

export { expect };
