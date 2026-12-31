import path from "node:path";

import tailwindcss from "@tailwindcss/vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import react from "@vitejs/plugin-react";
import { loadEnv } from "vite";
import { defineConfig } from "vitest/config";

const API_REAL = "http://127.0.0.1:3000";

/** La API no tiene CORS: en desarrollo, Vite reenvía /api al servidor elegido en `.env.local`. */
function proxyApi(modo: string) {
  const env = loadEnv(modo, import.meta.dirname, "API_PROXY");
  return {
    // El mock responde 501 en estas rutas, por eso tienen destino propio. Va primero: gana la primera coincidencia.
    "^/api/(auth|usuarios)(/|\\?|$)": env["API_PROXY_ACCESO"] || API_REAL,
    "^/api(/|\\?|$)": env["API_PROXY"] || API_REAL,
  };
}

export default defineConfig(({ mode }) => ({
  // El plugin del router debe ir antes que el de React.
  plugins: [tanstackRouter({ target: "react", autoCodeSplitting: true }), react(), tailwindcss()],
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "./src") } },
  server: { proxy: proxyApi(mode) },
  test: {
    // Las pruebas no dependen del .env.local de cada persona.
    env: { VITE_API_URL: "" },
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/test/setup.ts"],
  },
}));
