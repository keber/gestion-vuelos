import { expect, test } from "../fixtures/sesion.ts";

test.describe("Humo", { tag: "@humo" }, () => {
  test("la API responde y es la versión esperada", async ({ request }) => {
    const respuesta = await request.get("/api/health");

    expect(respuesta.status()).toBe(200);
    const salud = await respuesta.json();
    expect(salud.estado).toBe("ok");
    const version = process.env["VERSION_ESPERADA"];
    if (version) expect(salud.version).toBe(version);
  });

  test("la pantalla de ingreso pide usuario y contraseña", async ({ ingreso }) => {
    await ingreso.abrir();

    await expect(ingreso.titulo).toBeVisible();
    await expect(ingreso.usuario).toBeEditable();
    await expect(ingreso.clave).toBeEditable();
    await expect(ingreso.clave).toHaveAttribute("type", "password");
    await expect(ingreso.iniciarSesion).toBeEnabled();
  });

  test("Administrador ve el acceso a Administración", async ({ page, iniciarComo }) => {
    await iniciarComo("Administrador");

    const menu = page.getByRole("navigation", { name: "Principal" });
    await expect(menu.getByRole("link", { name: "Panel de vuelos" })).toBeVisible();
    await expect(menu.getByRole("link", { name: "Administración" })).toBeVisible();
  });

  test("Consulta no ve el acceso a Administración", async ({ page, iniciarComo }) => {
    await iniciarComo("Consulta");

    const menu = page.getByRole("navigation", { name: "Principal" });
    await expect(menu.getByRole("link", { name: "Panel de vuelos" })).toBeVisible();
    await expect(menu.getByRole("link", { name: "Administración" })).toHaveCount(0);
  });
});
