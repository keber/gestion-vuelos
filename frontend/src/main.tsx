import { RouterProvider } from "@tanstack/react-router";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { BannerAmbiente } from "./features/version/BannerAmbiente";
import { SaludProvider } from "./features/version/salud";
import { crearRouter } from "./router";
import "./styles.css";

const raiz = document.getElementById("root");
if (!raiz) throw new Error("Falta el elemento #root en index.html");

createRoot(raiz).render(
  <StrictMode>
    <SaludProvider>
      <RouterProvider router={crearRouter()} />
      <BannerAmbiente />
    </SaludProvider>
  </StrictMode>,
);
