import js from "@eslint/js";
import prettier from "eslint-config-prettier";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import globals from "globals";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["dist", "src/routeTree.gen.ts"] },
  {
    files: ["**/*.{ts,tsx}"],
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    languageOptions: { globals: globals.browser },
    plugins: { "react-hooks": reactHooks, "react-refresh": reactRefresh },
    rules: {
      ...reactHooks.configs.recommended.rules,
      "react-refresh/only-export-components": ["warn", { allowConstantExport: true }],
    },
  },
  {
    // Estos archivos exportan utilidades o rutas junto a sus componentes a propósito.
    files: [
      "src/routes/**",
      "src/components/**",
      "src/app/store.tsx",
      "src/features/acceso/sesion.tsx",
      "src/features/vuelos/Tablero.tsx",
    ],
    rules: { "react-refresh/only-export-components": "off" },
  },
  {
    // Toda petición pasa por el cliente HTTP, que agrega el token y unifica los errores.
    files: ["src/**"],
    ignores: ["src/lib/api.ts"],
    rules: {
      "no-restricted-globals": ["error", { name: "fetch", message: "Usa pedir() de @/lib/api." }],
    },
  },
  prettier,
);
