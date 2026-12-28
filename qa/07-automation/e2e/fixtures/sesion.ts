import { test as base, expect } from "@playwright/test";

import { PaginaIngreso } from "../paginas/ingreso.ts";

export type Rol = "Administrador" | "Consulta";

// Valores por defecto: usuarios de demostración que la pantalla de ingreso muestra a cualquiera.
// Cuando exista el acceso real (GV-26), las contraseñas llegarán solo por variables de entorno.
const USUARIOS: Record<Rol, { usuario: string; clave: string }> = {
  Administrador: {
    usuario: process.env["QA_ADMIN_USUARIO"] || "admin.demo",
    clave: process.env["QA_ADMIN_CLAVE"] || "Demo1234",
  },
  Consulta: {
    usuario: process.env["QA_CONSULTA_USUARIO"] || "consulta.demo",
    clave: process.env["QA_CONSULTA_CLAVE"] || "Demo1234",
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
      const { usuario, clave } = USUARIOS[rol];
      await ingreso.abrir();
      await ingreso.ingresar(usuario, clave);
      await expect(page).toHaveURL(/\/vuelos$/);
    });
  },
});

export { expect };
