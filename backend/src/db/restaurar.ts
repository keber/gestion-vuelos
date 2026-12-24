import { leerConfig } from "../config.ts";
import { restaurarBase } from "./base.ts";

const config = leerConfig();
restaurarBase(config.rutaBase, config.claveAdmin);
console.log(`Datos semilla restaurados en ${config.rutaBase}`);
