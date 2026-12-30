import type { Locator, Page } from "@playwright/test";

export class PaginaIngreso {
  readonly page: Page;
  readonly titulo: Locator;
  readonly usuario: Locator;
  readonly clave: Locator;
  readonly iniciarSesion: Locator;

  constructor(page: Page) {
    this.page = page;
    this.titulo = page.getByRole("heading", { name: "Inicio de sesión" });
    this.usuario = page.getByLabel("Usuario", { exact: true });
    this.clave = page.getByLabel("Contraseña", { exact: true });
    this.iniciarSesion = page.getByRole("button", { name: "Iniciar sesión" });
  }

  async abrir() {
    await this.page.goto("/");
  }

  /**
   * El reporte guarda lo que escribe fill() y, si la prueba falla, el texto de la pantalla.
   * Por eso la contraseña se asigna sin fill() y se borra apenas se envía el formulario.
   */
  async ingresar(usuario: string, clave: string) {
    await this.usuario.fill(usuario);
    try {
      await this.asignarClave(clave);
      await this.iniciarSesion.click();
    } finally {
      await this.asignarClave("");
    }
  }

  private async asignarClave(clave: string) {
    // evaluateAll no espera: tras un ingreso correcto, el campo ya no existe.
    await this.clave.evaluateAll((campos, valor) => {
      for (const campo of campos) {
        // React solo detecta el cambio si se usa el setter nativo.
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(
          campo,
          valor,
        );
        campo.dispatchEvent(new Event("input", { bubbles: true }));
      }
    }, clave);
  }
}
