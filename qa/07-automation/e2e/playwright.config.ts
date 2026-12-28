import { defineConfig, devices } from "@playwright/test";

const enCI = Boolean(process.env["CI"]);
const chromium = process.env["CHROMIUM_PATH"];

export default defineConfig({
  testDir: "./pruebas",
  outputDir: "./test-results",
  forbidOnly: enCI,
  // Un reintento ocultaría pruebas inestables: se corrigen con qa-test-stabilization.
  retries: 0,
  reporter: [
    ["list"],
    ["html", { open: "never", outputFolder: "reportes/html" }],
    ["junit", { outputFile: "reportes/junit.xml" }],
  ],
  use: {
    baseURL: process.env["BASE_URL"] || "http://127.0.0.1:3000",
    locale: "es-CL",
    timezoneId: "America/Santiago",
    screenshot: "only-on-failure",
    // Las trazas y los videos guardarían la contraseña, y los artifacts de CI son públicos.
    trace: "off",
    video: "off",
  },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        launchOptions: chromium ? { executablePath: chromium } : {},
      },
    },
  ],
});
