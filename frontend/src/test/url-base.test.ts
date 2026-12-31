import { URL_BASE, urlBase } from "@/lib/url-base";

test("sin VITE_API_URL, la API se busca en /api", () => {
  expect(URL_BASE).toBe("/api");
  expect(urlBase(undefined)).toBe("/api");
  expect(urlBase("  ")).toBe("/api");
});

test("VITE_API_URL reemplaza la URL base, con o sin barra final", () => {
  expect(urlBase("https://ejemplo.test/api")).toBe("https://ejemplo.test/api");
  expect(urlBase("https://ejemplo.test/api/")).toBe("https://ejemplo.test/api");
});
